import type { SubmitEvent } from "react"
import { useLocation } from "react-router"
import Pagination from "../../catalog/Pagination"
import { useCatalogResults } from "../../catalog/useCatalogResults"
import AlbumCatalogRow from "./AlbumCatalogRow"
import type { AlbumPageData } from "../types"
import { toAlbumParams, type AlbumSearch } from "./albumQuery"

type ResultsProps = {
  mine: boolean
  token?: string
  search: AlbumSearch
  revision: number
  onNavigate: (next: AlbumSearch) => void
}

export default function AlbumCatalogResults({
  mine, token, search, revision, onNavigate,
}: ResultsProps) {
  const location = useLocation()
  const query = toAlbumParams(search).toString()
  const endpoint = mine ? '/api/Albums/mine' : '/api/Albums'
  const url = query ? `${endpoint}?${query}` : endpoint

  const { catalog, showLoading, retry } = useCatalogResults<AlbumPageData>(url, token, revision)
  const { data, status } = catalog

  function handleSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const next = { ...search, title, page: 1 }

    if (toAlbumParams(next).toString() === query) {
      retry()
    } else {
      onNavigate(next)
    }
  }

  function handleDeleted() {
    if (data?.items.length === 1 && search.page > 1) {
      onNavigate({ ...search, page: search.page - 1 })
      return
    }

    retry()
  }

  let statusText = ''

  if (showLoading) {
    statusText = data ? 'Atnaujinamas sąrašas…' : 'Įkeliami albumai…'
  } else if (data?.items.length) {
    statusText = mine
      ? `Tavo albumų: ${data.totalItems}`
      : `Rasta albumų: ${data.totalItems}`
  } else if (data && Number(data.page) > 1) {
    statusText = 'Šiame puslapyje albumų nėra.'
  } else if (data) {
    statusText = mine
      ? 'Dar nesukūrei nė vieno albumo.'
      : 'Albumų pagal šią paiešką nerasta.'
  }

  return (
    <>
      {!mine && (
        <form
          onSubmit={handleSearch}
          className="grid max-full grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1"
        >
          <label htmlFor="album-title" className="col-span-2">
            Albumo pavadinimas
          </label>
          <input
            key={search.title}
            id="album-title"
            name="title"
            type="search"
            defaultValue={search.title}
            className="min-h-11 min-w-0 rounded-lg border border-field-border bg-field px-3"
          />
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-on-accent transition-colors hover:bg-accent-hover"
          >
            Ieškoti
          </button>
        </form>
      )}

      {status === 'error' ? (
        <div className="my-3">
          <p role="alert">{catalog.message}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 text-accent underline"
          >
            Bandyti dar kartą
          </button>
        </div>
      ) : (
        <p role="status" className="my-3 min-h-6 text-sm text-muted">
          {statusText}
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <ul
            aria-busy={status === 'loading'}
            className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface"
          >
            {data.items.map((album) => (
              <AlbumCatalogRow
                key={album.id}
                album={album}
                token={token}
                catalogSearch={location.search}
                loading={status === 'loading'}
                showStatus={mine}
                onChanged={retry}
                onDeleted={handleDeleted}
              />
            ))}
          </ul>

          <Pagination
            page={Number(data.page)}
            totalPages={Number(data.totalPages)}
            onPageChange={(page) => onNavigate({ ...search, page })}
          />
        </>
      )}

      {data && data.items.length === 0 && Number(data.page) > 1 && (
        <button
          type="button"
          onClick={() => onNavigate({ ...search, page: 1 })}
          className="text-accent underline"
        >
          Grįžti į pirmą puslapį
        </button>
      )}
    </>
  )
}