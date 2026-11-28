import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import CatalogViewNavigation from '../../catalog/CatalogViewNavigation'
import AlbumCatalogResults from './AlbumCatalogResults'
import CreateAlbumDialog from '../CreateAlbumDialog'
import { readAlbumQuery, toAlbumParams, type AlbumSearch } from './albumQuery'

export default function AlbumCatalogPage({ token }: { token?: string }) {
  const [params, setParams] = useSearchParams()
  const parsed = readAlbumQuery(params)
  const [revision, setRevision] = useState(0)

  function handleCreated() {
    if (parsed.ok && parsed.mine && parsed.search.page === 1) {
      setRevision((previous) => previous + 1)
      return
    }

    const next = new URLSearchParams({ rodinys: 'mano' })

    if (parsed.ok && parsed.search.pageSize !== 10) {
      next.set('pageSize', String(parsed.search.pageSize))
    }

    setParams(next)
  }

  function navigate(search: AlbumSearch) {
    const next = toAlbumParams(search)
    if (parsed.ok && parsed.mine) next.set('rodinys', 'mano')
    setParams(next)
  }

  return (
    <main className="mx-auto w-full max-w-308 flex-1 px-4 pt-6 pb-8 md:pt-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-accent md:text-3xl">
          Albumų katalogas
        </h1>

        {token && <CreateAlbumDialog token={token} onCreated={handleCreated} />}
      </div>

      {!parsed.ok ? (
        <>
          <p role="alert">{parsed.message}</p>
          <Link to="/albumai" className="mt-3 inline-block text-accent underline">
            Išvalyti parametrus
          </Link>
        </>
      ) : (
        <>
          {token && (
            <CatalogViewNavigation
              path="/albumai"
              view={parsed.mine ? 'mine' : 'public'}
            />
          )}

          {parsed.mine && !token ? (
            <p className="text-muted">
              Kad matytum savo albumus,{' '}
              <Link to="/prisijungti" className="text-ink underline underline-offset-4">
                prisijunk
              </Link>
              .
            </p>
          ) : (
            <AlbumCatalogResults
              key={parsed.mine ? 'mine' : 'public'}
              mine={parsed.mine}
              token={token}
              search={parsed.search}
              revision={revision}
              onNavigate={navigate}
            />
          )}
        </>
      )}
    </main>
  )
}