import { startTransition, useEffect, useEffectEvent, useLayoutEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { pageRequest } from './routes.ts'
import type { Kind } from './query.ts'
import type { Detail, Results } from './search.ts'
import type { Request, Reply } from './data.worker.ts'
import type { SyncState } from './sync.ts'
import type { Catalog } from './catalog.ts'
import { api, auth } from './auth.ts'
import { useAuth } from './AuthProvider.tsx'
import { personalRecords, type PersonalCatalog } from './personal.ts'
import { useToast } from './Toast.tsx'

const worker = new Worker(new URL('./data.worker.ts', import.meta.url), { type: 'module' })

function send(request: Request) {
  worker.postMessage(request)
}

export function refresh() {
  send({ type: 'refresh', force: true })
  void reloadPersonal()
  window.dispatchEvent(new Event('dainynas:refresh'))
}

export function checkPublished(songId: number) {
  send({ type: 'published', songId })
}

const changes = typeof BroadcastChannel === 'function' ? new BroadcastChannel('dainynas:changes') : null
let reloadPersonal: () => Promise<void> = async () => {}

export async function personalChanged() {
  changes?.postMessage('refresh')
  await reloadPersonal()
}

export function usePersonalCatalog() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const owner = user?.role === 'User' ? user.id : undefined
  const toast = useToast()
  const [snapshot, setSnapshot] = useState<{ owner: number, version: number, failed: boolean }>()
  useLayoutEffect(() => {
    if (!owner) return
    let version = 0
    const seen = new Set<number>()
    const current = (v: number) => version === v && auth.snapshot().user?.id === owner
    const load = async () => {
      const request = ++version
      try {
        const data = await api<PersonalCatalog>('me/catalog')
        if (!current(request)) return
        send({ type: 'personal', snapshot: { owner, records: personalRecords(data) } })
        for (const song of data.songs) {
          const id = song.publication?.publicSongId
          if (id && !seen.has(id)) {
            seen.add(id)
            checkPublished(id)
          }
        }
        setSnapshot({ owner, version, failed: false })
        toast.dismiss('personal')
      } catch {
        if (!current(request)) return
        send({ type: 'personal' })
        setSnapshot({ owner, version, failed: true })
        toast.warning({
          id: 'personal', title: 'Nepavyko atnaujinti asmeninio katalogo.',
          message: 'Pasiekiamas viešas katalogas.', action: { label: 'Bandyti dar kartą', onClick: load },
        })
      }
    }
    reloadPersonal = load
    const visible = () => { if (!document.hidden) void load() }
    document.addEventListener('visibilitychange', visible)
    changes?.addEventListener('message', load)
    void load()
    return () => {
      version++
      reloadPersonal = async () => {}
      changes?.removeEventListener('message', load)
      document.removeEventListener('visibilitychange', visible)
      send({ type: 'personal' })
      setSnapshot(undefined)
      toast.dismiss('personal')
    }
  }, [owner, toast])
  useEffect(() => {
    if (pathname === '/dainos' || /^\/dainos\/mano\/\d+$/.test(pathname)) void reloadPersonal()
  }, [pathname])
  return owner && snapshot?.owner === owner ? snapshot : undefined
}

export function useCatalog() {
  const [sync, setSync] = useState<SyncState>({ phase: 'loading', saved: false })
  const [online, setOnline] = useState(navigator.onLine)
  const [shell, setShell] = useState(false)
  const [crashed, setCrashed] = useState(false)

  useEffect(() => {
    const receive = (e: MessageEvent<Reply>) => {
      if (e.data.type === 'state') setSync(e.data.state)
    }
    const check = () => {
      setOnline(navigator.onLine)
      if (!document.hidden) send({ type: 'refresh', force: false })
    }
    const offline = () => setOnline(false)
    const crash = () => setCrashed(true)
    worker.addEventListener('message', receive)
    worker.addEventListener('error', crash)
    window.addEventListener('online', check)
    window.addEventListener('offline', offline)
    document.addEventListener('visibilitychange', check)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)
        .then(() => setShell(true)).catch(() => setShell(false))
    }
    send({ type: 'refresh', force: false })
    return () => {
      worker.removeEventListener('message', receive)
      worker.removeEventListener('error', crash)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  return { sync, online, shell, crashed }
}

let sequence = 0
type Page = { owner?: number } & (
  | { type: 'results', entryKey: string, pathname: string, kind: Kind, results: Results, search: string }
  | { type: 'detail', entryKey: string, pathname: string, kind: Kind, detail?: Detail }
  | { type: 'editor', entryKey: string, pathname: string, kind: Kind, itemId?: number, records?: Catalog }
)

// Keep the old page visible until the worker has filled the destination.
export function usePage(revision: string | undefined, personal: ReturnType<typeof usePersonalCatalog>) {
  const owner = personal?.failed ? undefined : personal?.owner
  const { pathname, search, key } = useLocation()
  const [page, setPage] = useState<Page | null>()
  // A failed refresh must not discard a draft. Only keep it for the same
  // authenticated owner on the same form, until the next successful refresh.
  const preserveDraft = personal?.failed && page?.type === 'editor'
    && page.owner === personal.owner && pathname === page.pathname
  const display = useEffectEvent((next: Page) => {
    if (page && page.pathname !== next.pathname) startTransition(() => setPage(next))
    else setPage(next)
  })
  useLayoutEffect(() => {
    if (!revision || preserveDraft) return
    const request = pageRequest(pathname, search)
    if (!request) {
      setPage(null)
      return
    }
    const id = ++sequence
    const receive = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'state' || data.id !== id) return
      if (request.type === 'search' && data.type === 'results') {
        display({ ...data, owner, entryKey: key, pathname, search, kind: request.query.kind })
      } else if (request.type === 'detail' && data.type === 'detail') {
        display({ ...data, owner, entryKey: key, pathname, kind: request.kind })
      } else if (request.type === 'editor' && data.type === 'editor') {
        display({ ...data, owner, entryKey: key, pathname, kind: request.kind, itemId: request.itemId })
      }
    }
    worker.addEventListener('message', receive)
    send({ ...request, id, owner })
    return () => worker.removeEventListener('message', receive)
  }, [pathname, search, key, revision, owner, personal, preserveDraft])
  // Never retain an old account's rendered rows while awaiting a worker response.
  return page?.owner && page.owner !== owner && !preserveDraft ? undefined : page
}
