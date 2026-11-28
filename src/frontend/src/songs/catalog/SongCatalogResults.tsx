import { useState } from "react"
import { useLocation } from "react-router"
import { toCatalogParams } from "../../catalog/catalogQuery"
import Pagination from "../../catalog/Pagination"
import { useCatalogResults } from "../../catalog/useCatalogResults"
import DeleteSongDialog from "../DeleteSongDialog"
import SongFormDialog from "../SongFormDialog"
import SongList from "../SongList"
import { type SongDetails, songStatusLabels } from "../types"
import SongSearchForm from "./SongSearchForm"
import type { SongSearch, SongPage, SongFilters } from "./types"
import SongCatalogRowActions from "./SongCatalogRowActions"

type SelectedSong = {
  mode: 'edit' | 'delete'
  song: SongDetails
}

type ResultsProps = {
  mine: boolean
  token?: string
  search: SongSearch
  revision: number
  onNavigate: (next: SongSearch) => void
}

export default function SongCatalogResults({ 
  mine, token, search, revision, onNavigate 
}: ResultsProps) {
  const location = useLocation()
  const query = toCatalogParams(search).toString()
  const endpoint = mine ? '/api/Songs/mine' : '/api/Songs'
  const url = query ? `${endpoint}?${query}` : endpoint
  const [selected, setSelected] = useState<SelectedSong | null>(null)

  const { catalog, showLoading, retry } =
    useCatalogResults<SongPage<SongDetails>>(url, token, revision)

  const { data, status } = catalog

  function handleSearch(filters: SongFilters) {
    const next = { ...search, ...filters, page: 1 }

    if (toCatalogParams(next).toString() === query) {
      retry()
    } else {
      onNavigate(next)
    }
  }

  function handleDeleted() {
    setSelected(null)

    if (data?.items.length === 1 && search.page > 1) {
      onNavigate({ ...search, page: search.page - 1 })
    } else {
      retry()
    }
  }

  let statusText = ''

  if (showLoading) {
    statusText = data ? 'Atnaujinamas sąrašas…' : 'Įkeliamos dainos…'
  } else if (data?.items.length) {
    statusText = mine
      ? `Tavo dainų: ${data.totalItems}`
      : `Rasta dainų: ${data.totalItems}`
  } else if (data && Number(data.page) > 1) {
    statusText = 'Šiame puslapyje dainų nėra.'
  } else if (data) {
    statusText = mine ? 'Dar nesukūrei nė vienos dainos.' : 'Dainų pagal šią paiešką nerasta.'
  }

  return (
    <>
      {!mine && (
        <SongSearchForm
          initialFilters={{
            title: search.title,
            year: search.year,
            performerId: search.performerId,
          }}
          activeFilterCount={[search.year, search.performerId].filter(Boolean).length}
          onSearch={handleSearch}
        />
      )}

      {status === 'error' ? (
        <div className="my-3">
          <p role="alert">{catalog.message}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 cursor-pointer text-accent underline"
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
        <SongList
          songs={data.items}
          loading={status === 'loading'}
          catalogSearch={location.search}
          getStatusLabel={mine
            ? (song) => songStatusLabels[song.publicationStatus]
            : undefined}
          renderAction={mine && token ? (song) => (
            <SongCatalogRowActions
              song={song}
              disabled={status === 'loading'}
              onEdit={() => setSelected({ mode: 'edit', song })}
              onDelete={() => setSelected({ mode: 'delete', song })}
            />
          ) : undefined}
        />
      )}

      {data && (
        <Pagination
          page={Number(data.page)}
          totalPages={Number(data.totalPages)}
          onPageChange={(page) => onNavigate({ ...search, page })}
        />
      )}

      {data && data.items.length === 0 && Number(data.page) > 1 && (
        <button
          type="button"
          onClick={() => onNavigate({ ...search, page: 1 })}
          className="cursor-pointer text-accent underline"
        >
          Grįžti į pirmą puslapį
        </button>
      )}

      {selected?.mode === 'edit' && token && (
        <SongFormDialog
          song={selected.song}
          token={token}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null)
            retry()
          }}
        />
      )}

      {selected?.mode === 'delete' && token && selected.song.links.delete && (
        <DeleteSongDialog
          title={selected.song.title}
          href={selected.song.links.delete.href}
          token={token}
          onClose={() => setSelected(null)}
          onDeleted={handleDeleted}
        />
      )}
    </>
  )
}