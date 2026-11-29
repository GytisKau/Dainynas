import { useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useCatalogResults } from '../catalog/useCatalogResults'
import { entities, entityPaths, formatDate, requestsUrl, requestTypes, statuses, type ModerationRequest } from './moderation'

import type { Album } from '../albums/types'
import type { PerformerDetails } from '../performers/types'
import { ArchiveMedia } from '../songs/ArchiveMedia'
import SongList from '../songs/SongList'
import type { SongDetails } from '../songs/types'

const fieldLabels: Record<string, string> = {
  title: 'Pavadinimas', lyrics: 'Dainos tekstas', recordingYear: 'Įrašymo metai',
  recordingPlace: 'Įrašymo vieta', externalArchiveUrl: 'Nuoroda į archyvą',
  audioUrl: 'Garso įrašo nuoroda', performerId: 'Pateikėjas', name: 'Vardas',
  birthYear: 'Gimimo metai', residence: 'Gyvenamoji vieta', photoUrl: 'Nuotraukos nuoroda',
  description: 'Aprašymas', songIds: 'Dainų ID eilės tvarka',
}
const buttonClass = 'min-h-11 rounded-lg border border-field-border px-4 font-semibold enabled:hover:bg-hover disabled:opacity-50'

const entityApiPaths = {
  Performer: '/api/Performers',
  Album: '/api/Albums',
  Song: '/api/Songs',
} satisfies Record<ModerationRequest['entityType'], string>

type ReviewedEntity = PerformerDetails | Album | SongDetails

function EntityContent({ entity }: { entity: ReviewedEntity }) {
  if ('name' in entity) {
    return (
      <div className="space-y-3">
        {entity.photoUrl && (
          <div className="max-w-xs">
            <ArchiveMedia
              key={entity.photoUrl}
              kind="photo"
              src={entity.photoUrl}
              label={entity.name}
            />
          </div>
        )}

        <dl className="space-y-2">
          <div>
            <dt className="text-sm text-muted">Gimimo metai</dt>
            <dd>{entity.birthYear ?? 'Nenurodyta'}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Gyvenamoji vieta</dt>
            <dd className="wrap-anywhere">{entity.residence || 'Nenurodyta'}</dd>
          </div>
        </dl>
      </div>
    )
  }

  if ('songs' in entity) {
    return (
      <div className="space-y-4">
        {entity.description && (
          <p className="wrap-anywhere whitespace-pre-line">{entity.description}</p>
        )}

        <div>
          <h3 className="mb-2 font-semibold">Albumo dainos ({entity.songs.length})</h3>
          {entity.songs.length > 0 ? (
            <SongList songs={entity.songs} loading={false} numbered compact />
          ) : (
            <p className="text-muted">Šiame albume dainų kol kas nėra.</p>
          )}
        </div>
      </div>
    )
  }

  const recording = [entity.recordingPlace, entity.recordingYear]
    .filter((value) => value != null && value !== '')
    .join(' · ')

  const archiveUrl = entity.externalArchiveUrl?.trim()

  return (
    <div className="space-y-4">
      <div>
        <p>Pateikėjas – {entity.performerName}</p>
        {recording && <p className="mt-1 text-sm text-muted">Įrašyta: {recording}</p>}
      </div>

      {entity.audioUrl ? (
        <ArchiveMedia
          key={entity.audioUrl}
          kind="audio"
          src={entity.audioUrl}
          label={`Dainos „${entity.title}“ garso įrašas`}
        />
      ) : (
        <p className="text-sm text-muted">Garso įrašo nėra.</p>
      )}

      <div>
        <h3 className="font-semibold">Dainos tekstas</h3>
        {entity.lyrics?.trim() ? (
          <p className="mt-2 wrap-anywhere whitespace-pre-line leading-7">{entity.lyrics}</p>
        ) : (
          <p className="mt-2 text-muted">Dainos tekstas nepateiktas.</p>
        )}
      </div>

      {archiveUrl && /^https?:\/\//i.test(archiveUrl) && (
        <a href={archiveUrl} className="inline-block underline underline-offset-4">
          Atverti dainos įrašą archyve
        </a>
      )}
    </div>
  )
}

function EntityPreview({ item, token }: { item: ModerationRequest; token: string }) {
  const url = `${entityApiPaths[item.entityType]}/${item.entityId}`
  const { catalog, retry } = useCatalogResults<ReviewedEntity>(url, token)
  const entity = catalog.status === 'ready' ? catalog.data : null
  const name = entity
    ? ('name' in entity ? entity.name : entity.title)
    : item.entityName

  return (
    <section className="mt-5 min-w-0 space-y-4 rounded-xl border border-line bg-surface p-5">
      <header>
        <p className="text-sm text-muted">Dabartinė įrašo versija · {entities[item.entityType]}</p>
        <h2 className="mt-1 wrap-anywhere text-2xl font-semibold">
          {name || `${entities[item.entityType]} #${item.entityId}`}
        </h2>
      </header>

      {catalog.status === 'loading' && (
        <p role="status" className="text-muted">Įkeliama įrašo informacija…</p>
      )}

      {catalog.status === 'error' && (
        <div role="alert">
          <p>Nepavyko įkelti įrašo informacijos.</p>
          <button type="button" onClick={retry} className="mt-2 underline underline-offset-4">
            Bandyti dar kartą
          </button>
        </div>
      )}

      {entity && <EntityContent entity={entity} />}

      <Link
        to={`${entityPaths[item.entityType]}/${item.entityId}`}
        className="inline-block font-medium text-blue-700 underline underline-offset-4 dark:text-blue-300"
      >
        Atverti įrašo puslapį
      </Link>
    </section>
  )
}

function ProposedPerformer({ id, token }: { id: number | string; token: string }) {
  const { catalog, retry } = useCatalogResults<PerformerDetails>(
    `${entityApiPaths.Performer}/${id}`,
    token,
  )

  if (catalog.status === 'loading') {
    return <span role="status" className="text-muted">Įkeliamas pateikėjas…</span>
  }

  if (catalog.status === 'error' || !catalog.data) {
    return (
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span>Pateikėjas #{id}. Vardo įkelti nepavyko.</span>
        <button type="button" onClick={retry} className="underline underline-offset-4">
          Bandyti dar kartą
        </button>
      </div>
    )
  }

  return (
    <Link
      to={`${entityPaths.Performer}/${id}`}
      className="font-medium text-blue-700 underline underline-offset-4 dark:text-blue-300"
    >
      {catalog.data.name}
    </Link>
  )
}

function ProposedPerformer({ id, token }: { id: number | string; token: string }) {
  const { catalog, retry } = useCatalogResults<PerformerDetails>(
    `${entityApiPaths.Performer}/${id}`,
    token,
  )

  if (catalog.status === 'loading') {
    return <span role="status" className="text-muted">Įkeliamas pateikėjas…</span>
  }

  if (catalog.status === 'error' || !catalog.data) {
    return (
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span>Pateikėjas #{id}. Vardo įkelti nepavyko.</span>
        <button type="button" onClick={retry} className="underline underline-offset-4">
          Bandyti dar kartą
        </button>
      </div>
    )
  }

  return (
    <Link
      to={`${entityPaths.Performer}/${id}`}
      className="font-medium text-blue-700 underline underline-offset-4 dark:text-blue-300"
    >
      {catalog.data.name}
    </Link>
  )
}

function Proposal({ data, token }: {
  data: NonNullable<ModerationRequest['proposedData']>
  token: string
}) {
  return (
    <section className="mt-5 rounded-xl border border-line bg-surface p-5">
      <h2 className="text-xl font-semibold">Siūloma įrašo versija</h2>
      <dl className="mt-3 divide-y divide-line">
        {Object.entries(data).map(([field, value]) => (
          <div key={field} className="grid gap-1 py-2 sm:grid-cols-[12rem_1fr]">
            <dt className="font-semibold">{fieldLabels[field] ?? field}</dt>
            <dd className="min-w-0 space-y-2 wrap-anywhere whitespace-pre-line">
              {field === 'performerId' && (typeof value === 'number' || typeof value === 'string') ? (
                <ProposedPerformer id={value} token={token} />
              ) : (
                <span>
                  {Array.isArray(value) ? value.join(', ') || 'Dainų nėra' : value ?? 'Nenurodyta'}
                </span>
              )}

              {(field === 'audioUrl' || field === 'photoUrl') &&
                typeof value === 'string' && /^https?:\/\//i.test(value) && (
                  <div className={field === 'photoUrl' ? 'max-w-xs' : undefined}>
                    <ArchiveMedia
                      key={value}
                      kind={field === 'audioUrl' ? 'audio' : 'photo'}
                      src={value}
                      label={field === 'audioUrl' ? 'Siūlomas garso įrašas' : 'Siūloma pateikėjo nuotrauka'}
                    />
                  </div>
                )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default function ModerationRequestPage({ token }: { token: string }) {
  const { requestId } = useParams()
  const { search } = useLocation()
  return (
    <main className="mx-auto w-full max-w-308 flex-1 px-4 py-8">
      <Link className="underline underline-offset-4" to={{ pathname: '/moderavimas', search }}>Grįžti į moderavimo eilę</Link>
      <h1 className="my-4 text-3xl font-semibold text-moderator">Užklausa #{requestId}</h1>
      <RequestDetails key={requestId} token={token} id={requestId ?? ''} />
    </main>
  )
}

function RequestDetails({ token, id }: { token: string; id: string }) {
  const url = `${requestsUrl}/${encodeURIComponent(id)}`
  const { catalog, retry } = useCatalogResults<ModerationRequest>(url, token)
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
        <div className="max-w-3xl">
          <section className="space-y-2 rounded-xl border border-line bg-surface p-5">
            <h2 className="text-xl font-semibold">{requestTypes[item.requestType]} · {statuses[item.status]}</h2>
            
            <p>Pateikta {formatDate(item.submittedAt)}{item.submittedByUserId != null && ` · Naudotojas #${item.submittedByUserId}`}</p>
            {item.reviewedAt && <p>Peržiūrėta {formatDate(item.reviewedAt)}{item.reviewedByUserId != null && ` · Naudotojas #${item.reviewedByUserId}`}</p>}
            {item.rejectionReason && <p className="wrap-anywhere whitespace-pre-line"><strong>Atmetimo priežastis:</strong> {item.rejectionReason}</p>}
          </section>
          <EntityPreview item={item} token={token} />
          {item.proposedData && <Proposal data={item.proposedData} token={token} />}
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
