import { Link, Navigate, useSearchParams } from 'react-router'
import Pagination from '../catalog/Pagination'
import { useCatalogResults } from '../catalog/useCatalogResults'
import { entities, formatDate, requestsUrl, requestTypes, statuses, type ModerationRequest } from './moderation'

type RequestList = { items: ModerationRequest[]; totalPages: number; totalItems: number }

const selectClass = 'mt-1 block min-h-11 w-full rounded-lg border border-field-border bg-field px-3'

export default function ModerationPage({ token }: { token: string }) {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'Pending'
  const entityType = params.get('entityType') ?? ''
  const page = Number(params.get('page') ?? 1)
  const query = new URLSearchParams({ page: String(page), pageSize: '10' })
  if (status) query.set('status', status)
  if (entityType) query.set('entityType', entityType)

  const { catalog, retry } = useCatalogResults<RequestList>(`${requestsUrl}?${query}`, token)

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    next.set(key, value)
    next.delete('page')
    setParams(next)
  }

  function pageParams(number: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(number))
    return next
  }

  const data = catalog.status === 'ready' ? catalog.data : null
  if (data && page > Math.max(data.totalPages, 1)) {
    return <Navigate replace to={{ search: pageParams(Math.max(data.totalPages, 1)).toString() }} />
  }

  return (
    <main className="mx-auto w-full max-w-308 flex-1 px-4 py-8">
      <h1 className="text-3xl font-semibold">Moderavimo užklausos</h1>
      <div className="my-5 grid gap-4 sm:max-w-xl sm:grid-cols-2">
        <label>Būsena
          <select className={selectClass} value={status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Visos būsenos</option>
            {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label>Įrašo tipas
          <select className={selectClass} value={entityType} onChange={(e) => setFilter('entityType', e.target.value)}>
            <option value="">Visi įrašai</option>
            {Object.entries(entities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>

      {catalog.status === 'loading' && <p role="status">Įkeliamos užklausos…</p>}
      {catalog.status === 'error' && (
        <div role="alert">
          <p>{catalog.message}</p>
          <button className="mt-2 underline" onClick={retry}>Bandyti dar kartą</button>
        </div>
      )}
      {data && (data.items.length === 0 ? <p>Pagal pasirinktus filtrus užklausų nėra.</p> : (
        <>
          <p className="mb-2 text-sm text-muted">Rasta užklausų: {data.totalItems}</p>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.items.map((item) => (
              <li key={item.id}>
                <Link to={{ pathname: `/moderavimas/${item.id}`, search: params.toString() }}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-4 hover:bg-hover">
                  <span>
                    <span className="block font-semibold">{entities[item.entityType]} #{item.entityId} · {requestTypes[item.requestType]}</span>
                    <span className="text-sm text-muted">Užklausa #{item.id} · {formatDate(item.submittedAt)}</span>
                  </span>
                  <span className="text-sm">{statuses[item.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={page} totalPages={data.totalPages} onPageChange={(number) => setParams(pageParams(number))} />
        </>
      ))}
    </main>
  )
}
