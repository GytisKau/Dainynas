import { validateCatalogParams } from '../../catalog/catalogQuery'

export type AlbumSearch = {
  title: string
  page: number
  pageSize: number
}

type AlbumQueryResult =
  | { ok: true; mine: boolean; search: AlbumSearch }
  | { ok: false; message: string }

const publicKeys = new Set(['title', 'page', 'pageSize'])
const mineKeys = new Set(['page', 'pageSize'])

export function readAlbumQuery(params: URLSearchParams): AlbumQueryResult {
  const views = params.getAll('rodinys')

  if (views.length > 1) {
    return { ok: false, message: 'Parametras „rodinys“ nuorodoje pakartotas.' }
  }

  if (views.length === 1 && views[0] !== 'mano') {
    return { ok: false, message: 'Nežinomas albumų katalogo rodinys.' }
  }

  const mine = views[0] === 'mano'
  const filters = new URLSearchParams(params)
  filters.delete('rodinys')

  if (mine && filters.has('title')) {
    return {
      ok: false,
      message: 'Paieška pagal pavadinimą galima viešame albumų kataloge.',
    }
  }

  const message = validateCatalogParams(filters, mine ? mineKeys : publicKeys)
  if (message !== null) return { ok: false, message }

  return {
    ok: true,
    mine,
    search: {
      title: filters.get('title')?.trim() ?? '',
      page: Number(filters.get('page') ?? '1'),
      pageSize: Number(filters.get('pageSize') ?? '10'),
    },
  }
}

export function toAlbumParams(search: AlbumSearch): URLSearchParams {
  const params = new URLSearchParams()

  if (search.title) params.set('title', search.title)
  if (search.page !== 1) params.set('page', String(search.page))
  if (search.pageSize !== 10) params.set('pageSize', String(search.pageSize))

  return params
}