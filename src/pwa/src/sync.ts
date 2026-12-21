import { openDB, type DBSchema } from 'idb'
import { decodeCatalog, parseManifest, type Catalog, type Manifest } from './catalog.ts'

type Metadata = { manifest: Manifest, checked: number }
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
const database = Promise.resolve().then(() => openDB<Storage>('dainynas-guest', 1, {
  upgrade(db) {
    db.createObjectStore('metadata')
    db.createObjectStore('snapshots')
  },
})).catch(() => null)

async function readSaved(currentRevision?: string) {
  const db = await database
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
  const db = await database
  if (!db) return false
  const tx = db.transaction(['metadata', 'snapshots'], 'readwrite')
  await Promise.all([
    tx.objectStore('metadata').put(info, key),
    bytes && tx.objectStore('snapshots').put(bytes, key),
    tx.done,
  ])
  return true
}

export function createSync(onState: (state: SyncState) => void, onCatalog: (data: Catalog) => void) {
  let state: SyncState = { phase: 'loading', saved: false }
  let pending: Promise<void> | undefined

  function update(patch: Partial<SyncState>) {
    state = { ...state, ...patch }
    onState(state)
  }

  async function restore() {
    const saved = await readSaved(state.revision).catch(() => undefined)
    // Reading the same snapshot at the start of a retry doesn't resolve a failure.
    if (!saved || (!saved.catalog && state.saved && saved.info.checked === state.checked)) return
    if (saved.catalog) onCatalog(saved.catalog)
    update({ phase: 'ready', failure: undefined, saved: true, checked: saved.info.checked, revision: saved.info.manifest.revision })
  }

  async function refresh(force: boolean, localOnly: boolean) {
    // Re-read under the lock in case another tab just published a snapshot.
    await restore()
    const age = Date.now() - (state.checked ?? 0)
    if (localOnly || (!force && state.revision && (!navigator.onLine || (age >= 0 && age < interval)))) return
    update({ phase: 'checking' })
    const priority = state.revision && !force ? 'low' : 'auto'
    const response = await fetch('/catalog/latest.json', {
      cache: 'no-cache', priority, signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error('Catalog unavailable')
    const manifest = parseManifest(await response.json())
    let bytes: ArrayBuffer | undefined
    let next: Catalog | undefined
    if (manifest.revision !== state.revision || !state.saved) {
      update({ phase: 'downloading' })
      const snapshot = await fetch(manifest.url, { priority, signal: AbortSignal.timeout(90_000) })
      if (!snapshot.ok) throw new Error('Snapshot unavailable')
      bytes = await snapshot.arrayBuffer()
      next = await decodeCatalog(manifest, bytes)
    }
    const checked = Date.now()
    const saved = await save({ manifest, checked }, bytes).catch(() => false)
    // Keep an existing offline revision intact when storage is full.
    if (!saved && state.saved) {
      update({ phase: 'failed', failure: 'storage' })
      return
    }
    if (next) onCatalog(next)
    update({ phase: 'ready', failure: saved ? undefined : 'storage', saved, checked, revision: manifest.revision })
    if (saved) channel?.postMessage(manifest.revision)
  }

  function run(force = false, localOnly = false) {
    if (pending) return pending
    const work = async () => {
      // A slow check in another tab must never block startup from disk.
      if (!state.revision) await restore()
      const task = () => refresh(force, localOnly)
      if (navigator.locks) await navigator.locks.request('dainynas-sync', task)
      else await task()
    }
    pending = work().catch(() => update({ phase: 'failed', failure: 'download' })).finally(() => { pending = undefined })
    return pending
  }

  if (channel) channel.onmessage = () => void run(false, true)
  return run
}
