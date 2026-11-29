import { Fragment, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import Pagination from '../catalog/Pagination'
import { useCatalogResults } from '../catalog/useCatalogResults'
import { useToast } from '../components/useToast'
import {
  entities, formatDate, requestsUrl, statuses, type ModerationRequest,
} from './moderation'
import RowActions from '../components/RowActions'

type RequestList = { items: ModerationRequest[]; totalPages: number; totalItems: number }

const selectClass = 'mt-1 block min-h-11 w-full rounded-lg border border-field-border bg-field px-3'
const cellClass = 'px-2 py-2 text-left'
const actionClass = 'relative z-10 min-h-11 cursor-pointer rounded-lg border border-field-border px-3 font-medium hover:bg-hover disabled:cursor-wait disabled:opacity-60'

export default function ModerationPage({ token }: { token: string }) {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'Pending'
  const entityType = params.get('entityType') ?? ''
  const page = Number(params.get('page') ?? 1)
  const query = new URLSearchParams({ page: String(page), pageSize: '10' })
  if (status) query.set('status', status)
  if (entityType) query.set('entityType', entityType)

  const { catalog, retry } = useCatalogResults<RequestList>(`${requestsUrl}?${query}`, token)
  const notify = useToast()
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [rejectingId, setRejectingId] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')

  function closeRejection() {
    setRejectingId(null)
    setReason('')
    setReasonError('')
  }

  function openRejection(id: number) {
    setRejectingId(id)
    setReason('')
    setReasonError('')
  }

  async function decide(item: ModerationRequest, action: 'approve' | 'reject') {
    if (saving.current || item.status !== 'Pending') return

    const trimmed = reason.trim()
    if (action === 'reject' && (trimmed.length < 5 || trimmed.length > 1000)) {
      setReasonError('Atmetimo priežastį turi sudaryti nuo 5 iki 1000 simbolių.')
      return
    }

    saving.current = true
    setBusy(true)

    try {
      const headers = new Headers({ Authorization: `Bearer ${token}` })
      if (action === 'reject') headers.set('Content-Type', 'application/json')

      const response = await fetch(`${requestsUrl}/${item.id}/${action}`, {
        method: 'POST',
        headers,
        body: action === 'reject' ? JSON.stringify({ reason: trimmed }) : undefined,
      })

      if (response.status === 204) {
        closeRejection()
        notify('success', action === 'approve'
          ? `Užklausa #${item.id} patvirtinta.`
          : `Užklausa #${item.id} atmesta.`)
        retry()
        return
      }

      if (response.status === 404 || response.status === 409) {
        const problem = await response.json().catch(() => null)
        const message = response.status === 404
          ? 'Užklausa arba susijęs įrašas nerastas.'
          : problem?.message === 'Request has already been reviewed.'
            ? 'Kitas moderatorius jau peržiūrėjo šią užklausą.'
            : 'Dabartinė įrašo būsena neleidžia priimti šio sprendimo.'

        notify('error', message)
        retry()
        return
      }

      notify('error', `Sprendimo išsaugoti nepavyko (HTTP ${response.status}).`)
    } catch {
      notify('error', 'Nepavyko gauti serverio atsakymo. Patikrink užklausos būseną.')
      retry()
    } finally {
      saving.current = false
      setBusy(false)
    }
  }


  function setFilter(key: string, value: string) {
    closeRejection()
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
      <h1 className="text-3xl font-semibold text-moderator">Moderavimo užklausos</h1>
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
            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Moderavimo užklausos</caption>

                <thead className="border-b border-line bg-chrome text-muted">
                  <tr>
                    {[
                      'Nr',
                      'Įrašas',
                      'Pavadinimas',
                      'Pateikta',
                      'Patvirtinta',
                      'Būsena',
                      '',
                    ].map((heading) => (
                      <th key={heading} scope="col" className={cellClass}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-line">
                  {data.items.map((item) => (
                    <Fragment key={item.id}>
                      <tr className="relative hover:bg-hover focus-within:bg-hover has-[button:hover]:bg-surface">
                        <th scope="row" className={cellClass}>
                          <Link
                            to={{ pathname: `/moderavimas/${item.id}`, search: params.toString() }}
                            aria-label={`Atverti užklausą #${item.id}`}
                            className="rounded font-semibold text-blue-700 underline-offset-4
                                      after:absolute after:inset-0 hover:underline dark:text-blue-300"
                          >
                            #{item.id}
                          </Link>
                        </th>

                        <td className={cellClass}>{entities[item.entityType]}</td>
                        <td className={`${cellClass} wrap-anywhere font-medium`}>
                          {item.entityName ?? 'Įrašas nerastas'}
                        </td>
                        <td className={`${cellClass} whitespace-nowrap`}>
                          {formatDate(item.submittedAt)}
                        </td>
                        <td className={`${cellClass} whitespace-nowrap`}>
                          {item.status === 'Approved' && item.reviewedAt
                            ? formatDate(item.reviewedAt)
                            : '—'}
                        </td>
                        <td className={cellClass}>{statuses[item.status]}</td>

                        <td className={`${cellClass} text-right`}>
                          {item.status === 'Pending' ? (
                            <div className="w-fit [&_button]:relative [&_button]:z-10">
                              <RowActions
                                label={`Užklausos #${item.id} veiksmai`}
                                disabled={busy}
                                actions={[
                                  {
                                    icon: 'approve',
                                    label: 'Patvirtinti',
                                    onSelect: () => void decide(item, 'approve'),
                                  },
                                  {
                                    icon: 'reject',
                                    label: 'Atmesti…',
                                    onSelect: () => openRejection(item.id),
                                  },
                                ]}
                              />
                            </div>
                          ) : '—'}
                        </td>
                      </tr>

                      {item.status === 'Pending' && rejectingId === item.id && (
                        <tr>
                          <td colSpan={7} className="bg-page px-4 py-4">
                            <form
                              className="max-w-xl"
                              onSubmit={(event) => {
                                event.preventDefault()
                                void decide(item, 'reject')
                              }}
                            >
                              <label className="block font-medium" htmlFor={`reason-${item.id}`}>
                                Užklausos #{item.id} atmetimo priežastis (5–1000 simbolių)
                              </label>
                              <textarea
                                id={`reason-${item.id}`}
                                autoFocus
                                required
                                minLength={5}
                                maxLength={1000}
                                rows={3}
                                value={reason}
                                disabled={busy}
                                aria-invalid={Boolean(reasonError)}
                                aria-describedby={reasonError ? `reason-error-${item.id}` : undefined}
                                onChange={(event) => {
                                  setReason(event.target.value)
                                  setReasonError('')
                                }}
                                className="mt-2 block w-full rounded-lg border border-field-border
                                          bg-field px-3 py-2"
                              />
                              {reasonError && (
                                <p id={`reason-error-${item.id}`} role="alert" className="mt-2">
                                  {reasonError}
                                </p>
                              )}
                              <div className="mt-3 flex gap-2">
                                <button type="submit" disabled={busy} className={actionClass}>
                                  Patvirtinti atmetimą
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  className={actionClass}
                                  onClick={closeRejection}
                                >
                                  Atšaukti
                                </button>
                              </div>
                            </form>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          <Pagination
            page={page}
            totalPages={data.totalPages}
            onPageChange={(number) => {
              closeRejection()
              setParams(pageParams(number))
            }}
          />
        </>
      ))}
    </main>
  )
}
