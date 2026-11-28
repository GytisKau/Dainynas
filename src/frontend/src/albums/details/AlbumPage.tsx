import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useApiResource } from '../../hooks/useApiResource'
import type { Album } from '../types'
import AlbumContent from './AlbumContent'

export default function AlbumPage({ token }: { token?: string }) {
  const [revision, setRevision] = useState(0)

  return (
    <AlbumDetails
      key={revision}
      token={token}
      onReload={() => setRevision((value) => value + 1)}
    />
  )
}

type AlbumDetailsProps = {
  token?: string
  onReload: () => void
}

function AlbumDetails({ token, onReload }: AlbumDetailsProps) {
  const { albumId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const catalogSearch = location.state?.catalogSearch

  const catalogLink = {
    pathname: '/albumai',
    search: typeof catalogSearch === 'string' ? catalogSearch : '',
  }

  const result = useApiResource<Album>(
    `/api/Albums/${encodeURIComponent(albumId ?? '')}`,
    token,
  )

  return (
    <main className="mx-auto flex w-full max-w-308 flex-1 flex-col px-4 pt-6 pb-8 md:pt-8">
      <nav aria-label="Naršymo kelias" className="mb-5 text-sm">
        <ol className="flex flex-wrap items-baseline gap-2">
          <li>
            <Link to={catalogLink} className="text-accent underline underline-offset-4">
              Albumų katalogas
            </Link>
          </li>
          <li aria-hidden="true" className="text-muted">/</li>
          <li aria-current="page" className="wrap-anywhere text-muted">
            {result.status === 'ready' ? result.data.title : 'Albumas'}
          </li>
        </ol>
      </nav>

      {result.status === 'loading' && (
        <p role="status" className="text-muted">Įkeliamas albumas…</p>
      )}

      {result.status === 'error' && (
        <h1 className="text-2xl font-semibold">
          {result.statusCode === 404 ? 'Albumas nerastas' : 'Nepavyko įkelti albumo'}
        </h1>
      )}

      {result.status === 'ready' && (
        <AlbumContent
          key={result.data.id}
          initialAlbum={result.data}
          onReload={onReload}
          token={token}
          onDeleted={() => {
            void navigate(catalogLink, { replace: true })
          }}
        />
      )}
    </main>
  )
}