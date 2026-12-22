import { indexCatalog, type Query, type Detail, type Results } from './search.ts'
import { createSync, type SyncState } from './sync.ts'
import type { Kind } from './query.ts'

export type Request =
  | { type: 'refresh', force: boolean }
  | { type: 'search', query: Query, id: number }
  | { type: 'detail', kind: Kind, itemId: number, id: number }

export type Reply =
  | { type: 'state', state: SyncState }
  | { type: 'results', results: Results, id: number }
  | { type: 'detail', detail?: Detail, id: number }

const reply = (message: Reply) => self.postMessage(message)
let index: ReturnType<typeof indexCatalog> | undefined
const sync = createSync(state => reply({ type: 'state', state }), catalog => {
  const start = performance.now()
  index = indexCatalog(catalog)
  performance.clearMeasures('catalog-index')
  performance.measure('catalog-index', { start })
})

self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.type === 'refresh') void sync(data.force)
  else if (index && data.type === 'search') reply({ type: 'results', id: data.id, results: index.search(data.query) })
  else if (index && data.type === 'detail') reply({ type: 'detail', id: data.id, detail: index.detail(data.kind, data.itemId) })
}
