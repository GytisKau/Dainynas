import { Link } from 'react-router'
import AlbumActions from '../AlbumActions'
import AlbumStatus from '../AlbumStatus'
import { useAlbumPublication } from '../useAlbumPublication'
import type { Album } from '../types'

type AlbumCatalogRowProps = {
  album: Album
  token?: string
  catalogSearch: string
  loading: boolean
  showStatus: boolean
  onChanged: () => void
  onDeleted: () => void
}

export default function AlbumCatalogRow({
  album, token, catalogSearch, loading, onChanged, showStatus, onDeleted
}: AlbumCatalogRowProps) {
  const { actions, publishing } = useAlbumPublication(album, token, loading, onChanged)

  return (
    <li
      className="relative isolate grid grid-cols-[minmax(0,1fr)_auto] items-center
                 transition-colors has-[a:hover]:bg-hover has-[a:focus-visible]:bg-hover"
    >
      <Link
        to={`/albumai/${album.id}`}
        state={{ catalogSearch }}
        className="grid min-w-0 gap-1 px-4 py-3 wrap-anywhere
                   after:absolute after:inset-0 after:content-['']
                   focus-visible:outline-none focus-visible:after:outline-2
                   focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
      >
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {showStatus && <AlbumStatus status={album.publicationStatus} />}
          <span className="text-xs text-muted">Dainų: {album.songs.length}</span>
        </span>

        <span className="font-semibold text-ink">{album.title}</span>

        {album.description && (
          <span className="line-clamp-2 text-sm text-muted">{album.description}</span>
        )}
      </Link>

      {token && (
        <div className="relative z-10 mr-1">
          <AlbumActions
            album={album}
            token={token}
            publicationActions={actions}
            disabled={loading || publishing}
            onChanged={onChanged}
            onDeleted={onDeleted}
          />
        </div>
      )}
    </li>
  )
}