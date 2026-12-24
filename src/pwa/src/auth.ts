export const roles = { User: 'Registruotas naudotojas', Moderator: 'Moderatorius', Admin: 'Administratorius' }
export type Role = keyof typeof roles
export type User = { id: number, email: string, role: Role }
type Session = { accessToken: string, expiresAt: string, sessionExpiresAt: string, user: User }
type State =
  | { status: 'guest' | 'restoring' | 'offline' | 'expired' | 'signingOut', user?: undefined }
  | { status: 'authenticated', user: User }

const marker = 'dainynas:account'
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(marker) : null
const listeners = new Set<() => void>()
let fallback = ''
function readHint() {
  try { return localStorage.getItem(marker) ?? '' } catch { return fallback }
}

// Only a login generation or a pending logout is shared. Never share credentials.
let hint = readHint()
let state: State = initial()
let session: Session | undefined
let pending: Promise<void> | undefined
let timer: number | undefined

function initial(): State {
  if (!hint) return { status: 'guest' }
  if (hint === 'logout') return { status: 'signingOut' }
  return { status: navigator.onLine ? 'restoring' : 'offline' }
}

function writeHint(value: string) {
  hint = fallback = value
  try {
    if (value) localStorage.setItem(marker, value)
    else localStorage.removeItem(marker)
  } catch { /* Memory and the broadcast channel still work for open tabs. */ }
  channel?.postMessage(value)
}

function publish(next: State, credentials?: Session) {
  window.clearTimeout(timer)
  session = credentials
  state = next
  for (const listener of listeners) listener()
  if (!navigator.onLine || !hint) return
  if (credentials) {
    const expires = Date.parse(credentials.expiresAt)
    const deadline = Date.parse(credentials.sessionExpiresAt)
    // In the final minute the access and session expiry coincide. Don't rotate in a loop.
    const renewal = expires >= deadline ? deadline : expires - 60_000
    timer = window.setTimeout(() => {
      if (Date.now() >= deadline) check()
      else if (!document.hidden) void synchronize()
      else timer = window.setTimeout(check, deadline - Date.now())
    }, Math.max(0, renewal - Date.now()))
  } else if (next.status === 'offline' || next.status === 'signingOut') {
    timer = window.setTimeout(() => void synchronize(), 15_000)
  }
}

function save(result: Session) {
  publish({ status: 'authenticated', user: result.user }, result)
}

function expire() {
  writeHint('')
  publish({ status: 'expired' })
}

// Serialize cookie writes across tabs. Each tab gets its own JWT for the same stable session.
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request(marker, work) : work()
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number) {
    super('HTTP ' + status)
    this.status = status
  }
}

async function send(path: string, method: string, body?: unknown, token?: string) {
  const response = await fetch('/api/' + path, {
    method, cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(15_000),
    headers: {
      'X-Dainynas-Request': '1',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) throw new ApiError(response.status)
  return response
}

async function completeLogout() {
  if (readHint() !== 'logout') return
  await send('auth/logout', 'POST')
  if (readHint() === 'logout') {
    writeHint('')
    publish({ status: 'guest' })
  }
}

function synchronize(): Promise<void> {
  if (pending) return pending
  if (!hint || !navigator.onLine) return Promise.resolve()
  const generation = hint
  pending = exclusive(async () => {
    if (generation !== readHint()) return
    if (generation === 'logout') return completeLogout()
    const result: Session = await (await send('auth/refresh', 'POST')).json()
    if (generation === readHint() && navigator.onLine) save(result)
  }).catch(error => {
    if (generation !== readHint()) return
    if (generation !== 'logout' && error instanceof ApiError && error.status === 401) expire()
    else publish({ status: generation === 'logout' ? 'signingOut' : 'offline' })
  }).finally(() => {
    pending = undefined
    if (generation !== hint && hint && !session) void synchronize()
  })
  return pending
}

function check() {
  const current = readHint()
  if (current !== hint) {
    hint = current
    publish(initial())
  }
  if (!hint) return
  if (session && Date.parse(session.sessionExpiresAt) <= Date.now()) expire()
  else if (!navigator.onLine) publish(initial())
  else if (!session || Date.parse(session.expiresAt) - Date.now() <= 60_000) void synchronize()
}

export const auth = {
  snapshot: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
  start() {
    const visible = () => { if (!document.hidden) check() }
    const changed = (event: StorageEvent) => { if (!event.key || event.key === marker) check() }
    const received = (event: MessageEvent<string>) => { fallback = event.data; check() }
    channel?.addEventListener('message', received)
    window.addEventListener('storage', changed)
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    window.addEventListener('pageshow', check)
    document.addEventListener('visibilitychange', visible)
    check()
    return () => {
      channel?.removeEventListener('message', received)
      window.removeEventListener('storage', changed)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
      window.removeEventListener('pageshow', check)
      document.removeEventListener('visibilitychange', visible)
    }
  },
  async login(mode: 'login' | 'register', email: string, password: string) {
    await exclusive(async () => {
      await completeLogout()
      const response = await send('auth/' + mode, 'POST', { email, password })
      const result: Session = await response.json()
      writeHint('active-' + Date.now())
      save(result)
    })
  },
  logout() {
    if (!window.dispatchEvent(new Event('dainynas:logout', { cancelable: true }))) return
    writeHint('logout')
    publish({ status: 'signingOut' })
    void synchronize()
  },
  retry: synchronize,
  async changePassword(currentPassword: string, newPassword: string) {
    await api('auth/change-password', 'POST', { currentPassword, newPassword })
    writeHint('')
    publish({ status: 'guest' })
  },
}

export async function api<T = void>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const generation = hint
  const original = session
  if (!original) throw new ApiError(401)
  const request = async (value: Session) => {
    const response = await send(path, method, body, value.accessToken)
    const result = response.status === 204 ? undefined : await response.json()
    if (generation !== readHint() || !session) throw new ApiError(401)
    return result
  }
  try {
    return await request(original)
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || generation !== readHint()) throw error
    if (original === session) await synchronize()
    if (!session || generation !== readHint() || session.user.id !== original.user.id) throw error
    return request(session)
  }
}
