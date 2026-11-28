import { Link, useSearchParams } from 'react-router'
import CatalogViewNavigation from '../../catalog/CatalogViewNavigation'
import { readSongCatalogQuery, toCatalogParams } from '../../catalog/catalogQuery'
import { useState } from 'react'
import CreateSongDialog from '../CreateSongDialog'
import type { SongSearch } from './types'
import SongCatalogResults from './SongCatalogResults'


export default function SongCatalogPage({ token }: { token?: string }) {
  const [params, setParams] = useSearchParams()
  const parsed = readSongCatalogQuery(params)
  const [revision, setRevision] = useState(0)

  function handleCreated() {
    if (parsed.ok && parsed.mine && parsed.search.page === 1) {
      setRevision((value) => value + 1)
      return
    }

    const next = new URLSearchParams({ rodinys: 'mano' })
    if (parsed.ok && parsed.search.pageSize !== 10) {
      next.set('pageSize', String(parsed.search.pageSize))
    }

    setParams(next)
  }

  function navigate(next: SongSearch) {
    const nextParams = toCatalogParams(next)
    if (parsed.ok && parsed.mine) nextParams.set('rodinys', 'mano')
    setParams(nextParams)
  }

  return (
    <main className="mx-auto w-full max-w-308 flex-1 px-4 pt-6 pb-8 md:pt-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-accent md:text-3xl">
          Dainų katalogas
        </h1>

        {token && <CreateSongDialog token={token} onCreated={handleCreated} />}
      </div>

      {!parsed.ok ? (
        <>
          <p role="alert">Netinkama katalogo nuoroda. {parsed.message}</p>
          <Link to="/" className="mt-3 inline-block text-accent underline">
            Atverti viešų dainų katalogą
          </Link>
        </>
      ) : (
        <>
          {token && (
            <CatalogViewNavigation
              path="/"
              view={parsed.mine ? 'mine' : 'public'}
              publicLabel="Viešos"
            />
          )}

          {parsed.mine && !token ? (
            <p className="text-muted">
              Kad matytum savo dainas,{' '}
              <Link to="/prisijungti" className="text-ink underline underline-offset-4">
                prisijunk
              </Link>
              .
            </p>
          ) : (
            <SongCatalogResults
              key={parsed.mine ? 'mine' : 'public'}
              mine={parsed.mine}
              token={parsed.mine ? token : undefined}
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
