import { matchPath } from 'react-router'
import { kinds, type Kind } from './query.ts'
import type { Query } from './search.ts'
export const paths: Record<Kind, string> = { songs: '/dainos', performers: '/pateikejai', albums: '/albumai' }

export function catalogUrl(params: URLSearchParams, kind?: Kind, page = 1) {
  const next = new URLSearchParams(params)
  next.delete('page')
  if (page > 1) next.set('page', String(page))
  return (kind ? paths[kind] : '/') + (next.size ? '?' + next.toString() : '')
}

export function pageRequest(pathname: string, search: string) {
  const kind = kinds.find(k => matchPath(paths[k] + '/*', pathname))
  if (kind) {
    const match = matchPath(paths[kind] + '/:id', pathname)
    if (match) return { type: 'detail' as const, kind, itemId: Number(match.params.id) }
    if (!matchPath(paths[kind], pathname)) return
  } else if (pathname !== '/') return

  const params = new URLSearchParams(search)
  const sort = params.get('sort')
  const page = Number(params.get('page'))
  const query: Query = {
    q: params.get('q') ?? '', kind,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    sort: sort === 'name' || sort === 'year' ? sort : 'rank',
  }
  return { type: 'search' as const, query }
}
