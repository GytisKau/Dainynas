import { openDB, type DBSchema } from 'idb'
import { decodeCatalog, parseManifest, type Catalog, type Manifest } from './catalog.ts'

type Metadata = { manifest: Manifest, checked: number, failedAt?: number }
interface Storage extends DBSchema {
  metadata: { key: string, value: Metadata }
  snapshots: { key: string, value: ArrayBuffer }
}
export type SyncState = {
  phase: 'loading' | 'checking' | 'downloading' | 'ready' | 'failed'
  failure?: 'download' | 'storage'
  revision?: string
  checked?: number
  saved: boolean
}

const interval = 15 * 60_000
const key = 'public'
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dainynas-catalog') : null
const connect = () => openDB<Storage>('dainynas-guest', 1, {
  upgrade(db) {
    db.createObjectStore('metadata')
    db.createObjectStore('snapshots')
  },
  terminated() { database = undefined },
})
let database: ReturnType<typeof connect> | undefined

async function getDatabase() {
  // Storage permissions and available space can change between retries.
  try {
    database ??= connect()
    return await database
  } catch {
    database = undefined
  }
}

async function readSaved(currentRevision?: string) {
  const db = await getDatabase()
  if (!db) return
  const tx = db.transaction(['metadata', 'snapshots'])
  const info = await tx.objectStore('metadata').get(key)
  if (!info) return
  const manifest = parseManifest(info.manifest)
  if (currentRevision === manifest.revision) return { info }
  const bytes = await tx.objectStore('snapshots').get(key)
  if (bytes) return { info, catalog: await decodeCatalog(manifest, bytes) }
}

async function save(info: Metadata, bytes?: ArrayBuffer) {
  const db = await getDatabase()
  if (!db) return false
  const tx = db.transaction(['metadata', 'snapshots'], 'readwrite')
  try {
    if (bytes) await tx.objectStore('snapshots').put(bytes, key)
    await tx.objectStore('metadata').put(info, key)
    await tx.done
    return true
  } catch {
    // A synchronous put() exception does not automatically roll back an
    // earlier successful request. Asynchronous quota errors can abort first.
    try { tx.abort() } catch { /* already aborted */ }
    await tx.done.catch(() => {})
    return false
  }
}

export function createSync(onState: (state: SyncState) => void, onCatalog: (data: Catalog) => void) {
  let state: SyncState = { phase: 'loading', saved: false }
  let pending: Promise<void> | undefined
  let current: Metadata | undefined
  let unsaved: ArrayBuffer | undefined
  let lastAttempt = 0

  function update(patch: Partial<SyncState>) {
    state = { ...state, ...patch }
    onState(state)
  }

  async function restore() {
    const saved = await readSaved(state.revision).catch(() => undefined)
    if (!saved) return
    const { info } = saved
    // Reading the same snapshot at the start of a retry doesn't resolve a failure.
    if (!saved.catalog && state.saved && info.checked === state.checked && info.failedAt === current?.failedAt) return
    if (saved.catalog) onCatalog(saved.catalog)
    current = info
    unsaved = undefined
    lastAttempt = info.failedAt ?? info.checked
    update({ phase: info.failedAt ? 'failed' : 'ready', failure: info.failedAt ? 'download' : undefined,
      saved: true, checked: info.checked, revision: info.manifest.revision })
  }

  async function download(force: boolean) {
    update({ phase: 'checking' })
    const priority = state.revision && !force ? 'low' : 'auto'
    const response = await fetch('/catalog/latest.json', {
      cache: 'no-cache', priority, signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error('Catalog unavailable')
    const manifest = parseManifest(await response.json())
    let bytes = unsaved
    let next: Catalog | undefined
    if (manifest.revision !== state.revision) {
      update({ phase: 'downloading' })
      const snapshot = await fetch(manifest.url, {
        priority, signal: AbortSignal.timeout(90_000), cache: state.failure === 'download' ? 'reload' : 'default',
      })
      if (!snapshot.ok) throw new Error('Snapshot unavailable')
      bytes = await snapshot.arrayBuffer()
      next = await decodeCatalog(manifest, bytes)
    } else if (manifest.size !== current?.manifest.size) {
      throw new Error('Unexpected size for the current revision')
    }
    const checked = Date.now()
    const saved = await save({ manifest, checked }, bytes).catch(() => false)
    // Keep an existing offline revision intact when storage is full.
    if (!saved && state.saved) {
      update({ phase: 'failed', failure: 'storage' })
      return
    }
    if (next) onCatalog(next)
    current = { manifest, checked }
    lastAttempt = checked
    unsaved = saved ? undefined : bytes
    update({ phase: 'ready', failure: saved ? undefined : 'storage', saved, checked, revision: manifest.revision })
    if (saved) channel?.postMessage(manifest.revision)
  }

  async function refresh(force: boolean, localOnly: boolean) {
    // Re-read under the lock in case another tab just published a snapshot.
    await restore()
    if (localOnly) return
    if (!navigator.onLine && !force) {
      if (!current) update({ phase: 'failed', failure: 'download' })
      return
    }
    const now = Date.now()
    const age = now - lastAttempt
    if (!force && age >= 0 && age < interval) return
    lastAttempt = now
    try {
      await download(force)
    } catch {
      // Share a failed background attempt across launches without advancing
      // the last successful check or touching the snapshot.
      if (current && state.saved) {
        const info = { ...current, failedAt: now }
        if (await save(info).catch(() => false)) current = info
      }
      update({ phase: 'failed', failure: 'download' })
    }
  }

  function run(force = false, localOnly = false) {
    if (pending) return pending
    const work = async () => {
      // A slow check in another tab must never block startup from disk.
      if (!state.revision) await restore()
      const task = () => refresh(force, localOnly)
      if (!navigator.locks) return task()
      try {
        await navigator.locks.request('dainynas-sync', task)
      } catch (error) {
        // Browsers can deny both storage and locks in restricted contexts.
        if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
        await task()
      }
    }
    pending = work().catch(() => update({ phase: 'failed', failure: 'download' })).finally(() => { pending = undefined })
    return pending
  }

  if (channel) channel.onmessage = () => void run(false, true)
  return run
}
