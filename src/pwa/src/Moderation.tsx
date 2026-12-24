import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ArrowLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { api, ApiError } from './auth.ts'
import type { Performer, PerformerFields, PublicationStatus } from './catalog.ts'
import { checkPublished } from './client.ts'
import { PerformerPreview, SongPreview, Status, When, type SongFields } from './PublicationView.tsx'
import { fold } from './query.ts'
import { useToast } from './Toast.tsx'

type Item = {
  id: number, title: string, performerName: string, submittedAt: string, status: PublicationStatus,
  newPerformer: boolean, failed: boolean, publicSongId: number | null
}

type Review = {
  request: Item, song: SongFields, performer: PerformerFields, publicPerformerId: number | null,
  canMatch: boolean, performers: Performer[] | null, note: string | null, decidedAt: string | null,
  failures: number | null, nextAttempt: string | null
}

function useReviews<T extends Item[] | Review>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const seen = useRef(new Set<number>())
  function reload() { setVersion(v => v + 1) }
  useEffect(() => {
    let current = true
    let timer: number | undefined
    const load = async (attempt = 0) => {
      try {
        const response = await api<T>('moderation/requests' + path)
        if (!current) return
        setData(response)
        setError('')
        const rows = Array.isArray(response) ? response : [response.request]
        for (const row of rows) {
          if (row.publicSongId && !seen.current.has(row.publicSongId)) {
            seen.current.add(row.publicSongId)
            checkPublished(row.publicSongId)
          }
        }
        // Briefly follow an approval through export. No continuous polling.
        if (attempt < 3 && rows.some(r => r.status === 'Approved' && !r.failed)) {
          timer = window.setTimeout(() => void load(attempt + 1), 1000 * 2 ** attempt)
        }
      } catch (reason) {
        if (current) setError(reason instanceof ApiError && reason.status === 404
          ? 'Prašymas nepasiekiamas arba atšauktas.' : 'Nepavyko gauti prašymų. Bandykite dar kartą.')
      }
    }
    const visible = () => { if (!document.hidden) reload() }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('dainynas:refresh', reload)
    void load()
    return () => {
      current = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('dainynas:refresh', reload)
    }
  }, [path, version])
  return { data, error, reload }
}

const tabs = { laukiantys: 'Laukiantys', patvirtinti: 'Patvirtinti', atmesti: 'Atmesti' }
function tabFor(status: PublicationStatus) {
  return status === 'Pending' ? 'laukiantys' : status === 'Rejected' ? 'atmesti' : 'patvirtinti'
}

export function Moderator({ requestId }: { requestId?: string }) {
  // Keep private search text in memory while switching between the list and a request.
  const [query, setQuery] = useState('')
  return requestId ? <ReviewPage key={requestId} requestId={requestId}/> : <RequestList q={query} onQuery={setQuery}/>
}

function RequestList({ q, onQuery }: { q: string, onQuery: (value: string) => void }) {
  const { data, error, reload } = useReviews<Item[]>('')
  const [params] = useSearchParams()
  const tab = params.get('rodinys') ?? 'laukiantys'
  const rows = data?.filter(item => tabFor(item.status) === tab &&
    fold(item.title + ' ' + item.performerName).includes(fold(q))) ?? []
  const pending = data?.filter(r => r.status === 'Pending').length ?? 0
  useEffect(() => { document.title = 'Moderavimas · Dainynas' }, [])
  return <section className="moderation">
    <div className="review-heading">
      <h1>Moderavimas</h1>
      <button className="secondary" onClick={reload}><RefreshCw size={16} aria-hidden="true"/>Atnaujinti sąrašą</button>
    </div>
    <h2>Publikavimo prašymai</h2>
    <nav className="review-tabs" aria-label="Prašymų būsenos">
      {Object.entries(tabs).map(([key, title]) =>
        <Link key={key} to={'?rodinys=' + key} aria-current={tab === key ? 'page' : undefined}>
          {title}{key === 'laukiantys' && ' (' + pending + ')'}
        </Link>
      )}
    </nav>
    <label htmlFor="review-search">Ieškoti pagal dainą arba pateikėją</label>
    <input id="review-search" type="search" autoComplete="off" value={q} onChange={event => onQuery(event.target.value)}/>
    {error ? <p role="alert" className="notice">{error}</p> : !data ? <p role="status">Įkeliama…</p>
      : !rows.length ? <p role="status">{q ? 'Prašymų nerasta.' : 'Publikavimo prašymų nėra.'}</p>
      : <ul>{rows.map(item => <li key={item.id}>
        <Link className="review-item" to={'/moderavimas/' + item.id + (params.size ? '?' + params : '')}>
          <div>
            <strong>{item.title}</strong>
            <span>{item.performerName}{item.newPerformer && <b> · Naujas pateikėjas</b>}</span>
          </div>
          <div>
            {item.failed ? <b className="danger">Nepavyko paskelbti</b> : <Status status={item.status}/>}
            <When date={item.submittedAt}/>
          </div>
          <ChevronRight size={18} aria-hidden="true"/>
        </Link>
      </li>)}</ul>}
  </section>
}

function Decision({ data, reload }: { data: Review, reload: () => void }) {
  const id = useId()
  const [match, setMatch] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const { request: item, performers, performer, canMatch } = data
  const target = canMatch ? Number(match) || null : data.publicPerformerId
  const selected = performers?.find(p => p.id === target)
  const differs = selected && (selected.name !== performer.name || selected.birthYear !== performer.birthYear ||
    selected.residence !== performer.residence || selected.photoUrl !== performer.photoUrl)
  const surname = fold(performer.name).split(' ').at(-1)!
  const similar = (p: Performer) => fold(p.name).includes(surname)
  const candidates = performers?.filter(similar) ?? []
  const approval = target && canMatch ? 'Susieti ir patvirtinti' : item.newPerformer ? 'Patvirtinti abu' : 'Patvirtinti'

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const action = (event.nativeEvent.submitter as HTMLButtonElement | null)?.value
    if (!action || busy) return
    if (action === 'reject' && !note.trim()) {
      setError('Atmesdami prašymą nurodykite priežastį.')
      document.getElementById(id + 'note')?.focus()
      return
    }
    setBusy(true)
    try {
      await api('moderation/requests/' + item.id + '/' + action, 'POST',
        action === 'retry' ? undefined : { publicPerformerId: target, note: note.trim() || null })
      toast.success({ id: 'moderation', title: action === 'reject' ? 'Prašymas atmestas.'
        : action === 'approve' ? 'Prašymas patvirtintas.' : 'Skelbiama iš naujo.', duration: 3000 })
      setError('')
      reload()
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        setError('Prašymas pasikeitė. Patikrinkite naujausią būseną.')
        reload()
      } else setError('Nepavyko išsaugoti sprendimo. Patikrinkite duomenis ir ryšį.')
      setBusy(false)
    }
  }

  return <form className="decision" method="post" onSubmit={submit}>
    {item.status === 'Pending' && <>
      {canMatch && <div>
        {candidates.length > 0 && <p>Rasta panašių viešų pateikėjų. Patikrinkite, ar tai tas pats žmogus.</p>}
        <label htmlFor={id + 'match'}>Pateikėjas viešame kataloge</label>
        <select id={id + 'match'} value={match} onChange={event => setMatch(event.target.value)}>
          <option value="">Kurti naują pateikėją</option>
          {[candidates, performers?.filter(p => !similar(p)) ?? []].map((group, i) => group.length > 0 &&
            <optgroup key={i} label={i ? 'Kiti pateikėjai' : 'Panašūs pateikėjai'}>
              {group.map(p => <option key={p.id} value={p.id}>{p.name} · #{p.id}</option>)}
            </optgroup>)}
        </select>
      </div>}
      {(!performers || (target && !selected)) && <p className="notice">Viešas katalogas arba pateikėjas nepasiekiamas.</p>}
    </>}
    {selected && (canMatch || differs) && <div>
      <h2>Viešas pateikėjas #{selected.id}</h2>
      <PerformerPreview performer={selected}/>
    </div>}
    {item.status === 'Pending' && <>
      <div>
        <label htmlFor={id + 'note'}>Pastaba naudotojui (privaloma atmetant)</label>
        <textarea id={id + 'note'} rows={4} maxLength={2000} value={note} onChange={e => setNote(e.target.value)}/>
      </div>
      <div className="form-actions">
        <button className="secondary danger" type="submit" value="reject" disabled={busy}>Atmesti</button>
        <button className="primary" type="submit" value="approve"
          disabled={busy || !performers || (!!target && !selected)}>{approval}</button>
      </div>
    </>}
    {data.decidedAt && <div>
      <h2>Sprendimas</h2>
      <When date={data.decidedAt}/>
      {data.note && <p>{data.note}</p>}
    </div>}
    {item.failed ? <>
      <p className="notice">Nepavyko paskelbti katalogo. Automatiniai bandymai baigti.</p>
      <button className="primary" type="submit" value="retry" disabled={busy}>Bandyti dar kartą</button>
    </> : item.status === 'Approved' && <p role="status">
      {data.failures && data.nextAttempt
        ? <>Kitas bandymas – <When date={data.nextAttempt}/></> : 'Atnaujinamas viešas katalogas…'}
    </p>}
    {item.publicSongId && <Link className="back" to={'/dainos/' + item.publicSongId}>Atverti viešą versiją</Link>}
    {error && <p className="notice" role="alert">{error}</p>}
  </form>
}

function ReviewPage({ requestId }: { requestId: string }) {
  const { search } = useLocation()
  const { data, error, reload } = useReviews<Review>('/' + requestId)
  useEffect(() => { document.title = 'Prašymo peržiūra · Dainynas' }, [])
  return <section className="moderation review-page">
    <Link className="back" to={'/moderavimas' + search}><ArrowLeft size={16} aria-hidden="true"/>Grįžti į prašymus</Link>
    <div className="review-heading">
      <h1>Prašymas #{requestId}</h1>
      <button className="secondary" onClick={reload}><RefreshCw aria-hidden="true" size={16}/>Atnaujinti būseną</button>
    </div>
    {error ? <p role="alert" className="notice">{error}</p> : !data ? <p role="status">Įkeliama…</p> :
      <div className="review-card">
        <Status status={data.request.status}/>
        <p>Pateikta <When date={data.request.submittedAt}/></p>
        <h2>Daina</h2>
        <SongPreview song={data.song}/>
        <h2>{data.request.newPerformer ? 'Naujas pateikėjas' : 'Pateikėjas'}</h2>
        <PerformerPreview performer={data.performer}/>
        <Decision key={data.request.status + String(data.request.failed)} data={data} reload={reload}/>
      </div>}
  </section>
}
