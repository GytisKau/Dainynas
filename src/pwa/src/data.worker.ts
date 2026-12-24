import { indexCatalog, type Query, type Detail, type Results } from './search.ts'
import { createSync, type SyncState } from './sync.ts'
import type { Kind } from './query.ts'
import type { Catalog } from './catalog.ts'
import { combined } from './personal.ts'

export type Request =
  | { type: 'refresh', force: boolean }
  | { type: 'published', songId: number }
  | { type: 'personal', snapshot?: { owner: number, records: Catalog } }
  | { type: 'editor', kind: Kind, itemId?: number, id: number, owner?: number }
  | { type: 'search', query: Query, id: number, owner?: number }
  | { type: 'detail', kind: Kind, itemId: number, id: number, owner?: number }

export type Reply =
  | { type: 'state', state: SyncState }
  | { type: 'editor', records?: Catalog, id: number }
  | { type: 'results', results: Results, id: number }
  | { type: 'detail', detail?: Detail, id: number }

const reply = (message: Reply) => self.postMessage(message)
let published: Catalog | undefined
let personal: { owner: number, records: Catalog } | undefined
let merged: Catalog | undefined
let publicIndex: ReturnType<typeof indexCatalog> | undefined
let index: ReturnType<typeof indexCatalog> | undefined

// Only createSync owns durable storage. Private data lives in this tab.
function rebuild() {
  merged = published && personal ? combined(published, personal.records) : undefined
  index = merged ? indexCatalog(merged) : publicIndex
}
const sync = createSync(state => reply({ type: 'state', state }), catalog => {
  const start = performance.now()
  published = catalog
  publicIndex = indexCatalog(catalog)
  rebuild()
  performance.clearMeasures('catalog-index')
  performance.measure('catalog-index', { start })
})

self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.type === 'refresh') void sync(data.force)
  else if (data.type === 'published') {
    // Let a concurrent startup restore finish before bypassing the 15 minute interval.
    void sync(false, true).then(() => {
      if (!publicIndex?.detail('songs', data.songId)) void sync(true)
    })
  }
  else if (data.type === 'personal') {
    personal = data.snapshot
    rebuild()
  } else if (index && publicIndex) {
    const mine = personal && data.owner === personal.owner
    const active = mine ? index : publicIndex
    if (data.type === 'search') {
      const results = !mine || data.query.scope === 'public'
        ? publicIndex.search({ ...data.query, scope: 'public' }) : index.search(data.query)
      reply({ type: 'results', id: data.id, results })
    } else if (data.type === 'editor') {
      reply({ type: 'editor', id: data.id, records: mine ? merged : undefined })
    } else reply({ type: 'detail', id: data.id, detail: active.detail(data.kind, data.itemId) })
  }
}
