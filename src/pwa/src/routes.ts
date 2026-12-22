import { matchPath } from 'react-router'
import { kinds, type Kind } from './query.ts'
import type { Query } from './search.ts'
export const paths: Record<Kind, string> = { songs: '/dainos', performers: '/pateikejai', albums: '/albumai' }

// Keep the familiar detail paths. Carry search context through copied links,
// including links to related records in a different section.
export function detailUrl(kind: Kind, id: number, back: string) {
  const [path, search] = back.split('?')
  const target = paths[kind] + '/' + id
  if (!search) return target
  const params = new URLSearchParams(search)
  const origin = kinds.find(k => paths[k] === path)
  if (origin && origin !== kind) params.set('from', origin)
  return target + '?' + params
}

export function returnUrl(kind: Kind, search: string) {
  const params = new URLSearchParams(search)
  const origin = kinds.find(k => k === params.get('from')) ?? kind
  params.delete('from')
  return paths[origin] + (params.size ? '?' + params : '')
}

export function catalogUrl(params: URLSearchParams, kind: Kind, page: number) {
  const next = new URLSearchParams(params)
  next.delete('page')
  if (page > 1) next.set('page', String(page))
  return paths[kind] + (next.size ? '?' + next.toString() : '')
}

export function catalogSort(kind: Kind, params: URLSearchParams): Query['sort'] {
  const sort = params.get('sort')
  return sort === 'name' || (sort === 'year' && kind !== 'albums') ? sort : 'rank'
}

export function pageRequest(pathname: string, search: string) {
  const kind = kinds.find(k => matchPath(paths[k] + '/*', pathname))
  if (!kind) return
  const match = matchPath(paths[kind] + '/:id', pathname)
  if (match) return { type: 'detail' as const, kind, itemId: Number(match.params.id) }
  if (!matchPath(paths[kind], pathname)) return

  const params = new URLSearchParams(search)
  const page = Number(params.get('page'))
  const query: Query = {
    q: params.get('q') ?? '', kind,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    sort: catalogSort(kind, params),
  }
  return { type: 'search' as const, query }
}
