import { useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useCatalogResults } from '../catalog/useCatalogResults'
import ReviewTables from './ReviewTables'
import { entities, entityPaths, formatDate, requestsUrl, requestTypes, statuses, type ModerationRequestDetails } from './moderation'

const buttonClass = 'min-h-11 rounded-lg border border-field-border px-4 font-semibold enabled:cursor-pointer enabled:hover:bg-hover disabled:opacity-50'

export default function ModerationRequestPage({ token }: { token: string }) {
  const { requestId } = useParams()
  const { search } = useLocation()
  return (
    <main className="mx-auto w-full max-w-308 flex-1 px-4 py-8">
      <Link className="underline underline-offset-4" to={{ pathname: '/moderavimas', search }}>Grįžti į moderavimo eilę</Link>
      <h1 className="my-4 text-3xl font-semibold text-accent">Užklausa #{requestId}</h1>
      <RequestDetails key={requestId} token={token} id={requestId ?? ''} />
    </main>
  )
}

function RequestDetails({ token, id }: { token: string; id: string }) {
  const url = `${requestsUrl}/${encodeURIComponent(id)}`
  const { catalog, retry } = useCatalogResults<ModerationRequestDetails>(url, token)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function decide(action: 'approve' | 'reject') {
    const trimmed = reason.trim()
    if (pending.current || catalog.data?.status !== 'Pending') return
    if (action === 'reject' && (trimmed.length < 5 || trimmed.length > 1000)) {
      setError('Atmetimo priežastį turi sudaryti nuo 5 iki 1000 simbolių.')
      return
    }

    pending.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const headers = new Headers({ Authorization: `Bearer ${token}` })
      if (action === 'reject') headers.set('Content-Type', 'application/json')
      const response = await fetch(`${url}/${action}`, {
        method: 'POST', headers,
        body: action === 'reject' ? JSON.stringify({ reason: trimmed }) : undefined,
      })
      if (response.status === 204) {
        setNotice(action === 'approve' ? 'Užklausa patvirtinta.' : 'Užklausa atmesta.')
        setRejecting(false)
        retry()
      } else {
        const problem = await response.json().catch(() => null)
        const message = problem?.message === 'Request has already been reviewed.'
          ? 'Kitas moderatorius jau peržiūrėjo šią užklausą.'
          : problem?.message ?? problem?.detail
        setError(message || `Sprendimo išsaugoti nepavyko (HTTP ${response.status}).`)
        if ([404, 409].includes(response.status)) retry()
      }
    } catch {
      setError('Nepavyko gauti serverio atsakymo. Patikrink užklausos būseną prieš bandydamas dar kartą.')
      retry()
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const item = catalog.status === 'ready' ? catalog.data : null
  return (
    <>
      {notice && <p role="status" className="mb-3">{notice}</p>}
      {error && <p role="alert" className="mb-3">{error}</p>}
      {catalog.status === 'loading' && <p role="status">Įkeliama užklausa…</p>}
      {catalog.status === 'error' && <div role="alert">
        <p>Nepavyko įkelti užklausos.</p>
        <button className="mt-2 underline" onClick={retry}>Bandyti dar kartą</button>
      </div>}
      {item && (
        <div>
          <section className="space-y-2 rounded-xl border border-line bg-surface p-5">
            <h2 className="text-xl font-semibold">{requestTypes[item.requestType]} · {entities[item.entityType]} · {statuses[item.status]}</h2>
            
            <p>Pateikta {formatDate(item.submittedAt)}{item.submittedByUserId != null && ` · Naudotojas #${item.submittedByUserId}`}</p>
            {item.reviewedAt && <p>Peržiūrėta {formatDate(item.reviewedAt)}{item.reviewedByUserId != null && ` · Naudotojas #${item.reviewedByUserId}`}</p>}
            {item.rejectionReason && <p className="wrap-anywhere whitespace-pre-line"><strong>Atmetimo priežastis:</strong> {item.rejectionReason}</p>}
          </section>
          <ReviewTables item={item} />
          <Link
            to={`${entityPaths[item.entityType]}/${item.entityId}`}
            className="mt-4 inline-block font-medium text-accent underline underline-offset-4"
          >
            Atverti įrašo puslapį
          </Link>
          {item.status === 'Pending' && (
            <section className="mt-5">
              <h2 className="mb-3 text-xl font-semibold">Sprendimas</h2>
              {rejecting ? (
                <form onSubmit={(event) => { event.preventDefault(); void decide('reject') }}>
                  <label className="block">Atmetimo priežastis (5–1000 simbolių)
                    <textarea autoFocus required minLength={5} maxLength={1000} rows={3} value={reason}
                      onChange={(event) => setReason(event.target.value)} disabled={busy}
                      className="mt-1 block w-full rounded-lg border border-field-border bg-field p-3" />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className={buttonClass} disabled={busy}>Patvirtinti atmetimą</button>
                    <button className={buttonClass} type="button" disabled={busy}
                      onClick={() => { setRejecting(false); setError('') }}>Atšaukti</button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button className={buttonClass} disabled={busy} onClick={() => void decide('approve')}>Patvirtinti užklausą</button>
                  <button className={buttonClass} disabled={busy} onClick={() => setRejecting(true)}>Atmesti…</button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </>
  )
}
