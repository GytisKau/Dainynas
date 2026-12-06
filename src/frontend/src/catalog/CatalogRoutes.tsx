import { Activity, ViewTransition, type ReactNode } from 'react'
import { matchPath, Routes, useLocation } from 'react-router'

const catalogs = [
  { list: '/', detail: '/dainos/:songId' },
  { list: '/pateikejai', detail: '/pateikejai/:performerId' },
  { list: '/albumai', detail: '/albumai/:albumId' },
]

export default function CatalogRoutes({ children }: { children: ReactNode }) {
  const location = useLocation()
  const catalog = catalogs.find(({ list, detail }) =>
    matchPath(list, location.pathname) || matchPath(detail, location.pathname),
  )

  if (!catalog) return <Routes>{children}</Routes>

  const inList = Boolean(matchPath(catalog.list, location.pathname))
  const search = location.state?.catalogSearch
  const listLocation = inList
    ? location
    : { pathname: catalog.list, search: typeof search === 'string' ? search : '' }

  return (
    <div key={catalog.list} className="flex min-w-0 flex-1 flex-col">
      <Activity mode={inList ? 'visible' : 'hidden'}>
        <ViewTransition default="none" enter="catalog-list" exit="catalog-list">
          <div className="flex flex-1 flex-col bg-page">
            <Routes location={listLocation}>{children}</Routes>
          </div>
        </ViewTransition>
      </Activity>

      {!inList && (
        <ViewTransition default="none" enter="catalog-detail" exit="catalog-detail">
          <div className="flex flex-1 flex-col bg-page">
            <Routes>{children}</Routes>
          </div>
        </ViewTransition>
      )}
    </div>
  )
}