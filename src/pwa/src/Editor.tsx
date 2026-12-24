import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { Link, useBlocker, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, LockKeyhole, Plus } from 'lucide-react'
import { api, ApiError } from './auth.ts'
import type { Catalog, Performer } from './catalog.ts'
import { personalChanged } from './client.ts'
import { reference } from './personal.ts'
import type { Kind } from './query.ts'
import { detailUrl, returnUrl } from './routes.ts'
import { sectionUrl } from './sections.ts'
import { useToast } from './Toast.tsx'
import { AlbumTracks } from './AlbumTracks.tsx'
import { objectNames } from './RecordActions.tsx'
import { Modal } from './Modal.tsx'

function Field({ name, label, value, type = 'text', required = false }: {
  name: string, label: string, value?: string | number | null,
  type?: 'text' | 'url' | 'number' | 'textarea', required?: boolean
}) {
  const id = useId()
  const common = { id, name, defaultValue: value ?? '', required }
  return <div>
    <label htmlFor={id}>{label}{required && ' *'}</label>
    {type === 'textarea'
      ? <textarea {...common} rows={name === 'lyrics' ? 8 : 4} maxLength={name === 'lyrics' ? 50000 : 2000}/>
      : <input {...common} type={type}
        {...(type === 'number' ? { min: 1800, max: 2100, inputMode: 'numeric' as const }
          : { maxLength: type === 'url' ? 2048 : 200 })}
        placeholder={type === 'url' ? 'https://' : undefined}
        onInput={event => {
          const field = event.currentTarget
          const text = field.value.trim()
          let message = required && !text ? 'Užpildykite šį lauką.' : ''
          if (type === 'url' && text) {
            const url = URL.canParse(text) && new URL(text)
            if (!url || !/^https:\/\//i.test(text) || /[\s\\]/.test(text) || url.username || url.password) {
              message = 'Įveskite galiojančią HTTPS nuorodą be prisijungimo duomenų.'
            }
          }
          field.setCustomValidity(message)
        }}/>}
  </div>
}

function PerformerFields({ item }: { item?: Performer }) {
  return <>
    <Field name="name" label="Vardas ir pavardė" value={item?.name} required/>
    <div className="field-pair">
      <Field name="birthYear" label="Gimimo metai" type="number" value={item?.birthYear}/>
      <Field name="residence" label="Gyvenamoji vieta" value={item?.residence}/>
    </div>
    <Field name="photoUrl" label="Nuotraukos nuoroda" type="url" value={item?.photoUrl}/>
  </>
}

function performerInput(form: FormData) {
  return {
    name: form.get('name'), birthYear: Number(form.get('birthYear')) || null,
    residence: form.get('residence'), photoUrl: form.get('photoUrl'),
  }
}

function failure(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 400) return 'Patikrinkite laukus, nuorodas ir pasirinktus įrašus.'
    if (error.status === 404) return 'Įrašo nebėra. Atnaujinkite katalogą.'
    if (error.status === 409) return 'Įrašas įtrauktas į aktyvų viešinimo prašymą.'
    if (error.status === 503) return 'Nepavyko patikrinti viešo katalogo įrašų. Bandykite vėliau.'
  }
  return 'Nepavyko išsaugoti įrašo. Patikrinkite ryšį ir bandykite dar kartą.'
}

const warning = 'Neišsaugoti pakeitimai bus prarasti. Ar tęsti?'

function InlinePerformer({ cancel, created, changed }: {
  cancel: () => void, created: (id: number, name: string) => void, changed: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  function dismiss() {
    if (!busy && (!dirty || window.confirm(warning))) cancel()
  }
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = performerInput(new FormData(event.currentTarget))
    setBusy(true)
    try {
      const result = await api<{ id: number }>('me/performers', 'POST', body)
      await personalChanged()
      created(-result.id, String(body.name).trim())
    } catch (reason) {
      setError(failure(reason))
      setBusy(false)
    }
  }

  return <Modal title="Pridėti pateikėją" cancel={dismiss}>
    <p>Pateikėjas bus išsaugotas atskirai ir pasirinktas šiai dainai.</p>
    <form method="post" autoComplete="off" onSubmit={submit} onChange={() => { setDirty(true); changed() }}>
      <PerformerFields/>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="secondary" disabled={busy} onClick={dismiss}>Atšaukti</button>
        <button type="submit" className="primary" disabled={busy}>Išsaugoti pateikėją</button>
      </div>
    </form>
  </Modal>
}

export function Editor({ records, kind, itemId }: { records: Catalog, kind: Kind, itemId?: number }) {
  const { search, state } = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const back: string = state?.back ?? (search ? returnUrl(kind, search) : sectionUrl(kind))
  const cancel = itemId ? detailUrl(kind, itemId, back) : back
  const heading = (itemId ? 'Redaguoti ' : 'Pridėti ') + objectNames[kind]
  const song = kind === 'songs' ? records.songs.find(s => s.id === itemId) : undefined
  const performer = kind === 'performers' ? records.performers.find(p => p.id === itemId) : undefined
  const album = kind === 'albums' ? records.albums.find(a => a.id === itemId) : undefined
  const [selected, setSelected] = useState(song?.performerId ?? 0)
  const [tracks, setTracks] = useState(album?.songIds ?? [])
  const [inline, setInline] = useState(false)
  const [created, setCreated] = useState<Pick<Performer, 'id' | 'name'>[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const saved = useRef(false)
  const blocker = useBlocker(() => dirty && !saved.current)
  const selectId = useId()

  useEffect(() => { document.title = heading + ' · Dainynas' }, [heading])
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      if (!saved.current) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    const logout = (event: Event) => { if (!window.confirm(warning)) event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('dainynas:logout', logout)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('dainynas:logout', logout)
    }
  }, [dirty])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const title = form.get('title')
    const body = kind === 'performers' ? performerInput(form) : kind === 'albums'
      ? { title, description: form.get('description'), songs: tracks.map(reference) }
      : {
        title, performer: reference(selected), lyrics: form.get('lyrics'),
        recordingYear: Number(form.get('recordingYear')) || null, recordingPlace: form.get('recordingPlace'),
        audioUrl: form.get('audioUrl'), externalArchiveUrl: form.get('externalArchiveUrl'),
      }
    setBusy(true)
    setError('')
    try {
      const path = 'me/' + kind + (itemId ? '/' + -itemId : '')
      const result = await api<{ id: number }>(path, itemId ? 'PUT' : 'POST', body)
      await personalChanged()
      saved.current = true
      toast.success({ id: 'record', title: 'Įrašas išsaugotas.', duration: 3000 })
      void navigate(detailUrl(kind, -result.id, back), { replace: true, state: { back } })
    } catch (reason) {
      setError(failure(reason))
      setBusy(false)
    }
  }

  const missing = itemId && !song && !album && !performer
  if (song?.publication?.status === 'Pending' || song?.publication?.status === 'Approved' || performer?.proposal?.locked) {
    return <section className="account wrap"><Link to={cancel} className="back">Grįžti į įrašą</Link>
      <h1>Įrašas įtrauktas į aktyvų viešinimo prašymą.</h1></section>
  }
  return <section className="account wrap editor">
    <Link className="back" to={cancel} replace state={itemId ? { back } : undefined}>
      <ArrowLeft size={17} aria-hidden="true"/>{itemId ? 'Grįžti į įrašą' : 'Grįžti į katalogą'}
    </Link>
    <div className="account-panel">
      <h1>{missing ? 'Įrašo kataloge nėra' : heading}</h1>
      {!missing && <>
        <p className="private"><LockKeyhole size={16} aria-hidden="true"/>
          {song?.publication?.status === 'Published' || performer?.proposal?.publicId
            ? 'Redaguojate asmeninę kopiją. Viešas įrašas nepasikeis.' : 'Įrašą matysite tik jūs.'}
        </p>
        <p>* Privalomi laukai</p>
        <form method="post" autoComplete="off" onSubmit={submit} onChange={() => setDirty(true)}>
          {kind === 'performers' ? <PerformerFields item={performer}/> : <>
            <Field name="title" label="Pavadinimas" value={song?.title ?? album?.title} required/>
            {kind === 'songs' ? <>
              <div>
                <label htmlFor={selectId}>Pateikėjas *</label>
                <div className="performer-choice">
                  <select id={selectId} name="performer" value={selected || ''} required
                    onChange={event => setSelected(Number(event.target.value))}>
                    <option value="">Pasirinkite pateikėją</option>
                    {[...records.performers, ...created.filter(p => !records.performers.some(r => r.id === p.id))]
                      .map(p => <option key={p.id} value={p.id}>
                      {p.name}{p.id < 0 && ' (mano)'}
                    </option>)}
                  </select>
                  <button type="button" className="secondary" onClick={() => setInline(true)}>
                    <Plus size={16} aria-hidden="true"/>Pridėti pateikėją</button>
                </div>
              </div>
              <Field name="lyrics" label="Dainos žodžiai" type="textarea" value={song?.lyrics}/>
              <div className="field-pair">
                <Field name="recordingYear" label="Įrašymo metai" type="number" value={song?.recordingYear}/>
                <Field name="recordingPlace" label="Įrašymo vieta" value={song?.recordingPlace}/>
              </div>
              <Field name="audioUrl" label="Garso įrašo nuoroda" type="url" value={song?.audioUrl}/>
              <Field name="externalArchiveUrl" label="Archyvo nuoroda" type="url" value={song?.externalArchiveUrl}/>
            </> : <>
              <Field name="description" label="Aprašymas" type="textarea" value={album?.description}/>
              <AlbumTracks records={records} ids={tracks} change={ids => { setTracks(ids); setDirty(true) }}/>
            </>}
          </>}
          {error && <p className="notice" role="alert">{error}</p>}
          <div className="form-actions">
            <Link className="secondary" to={cancel} replace state={itemId ? { back } : undefined}>Atšaukti</Link>
            <button type="submit" className="primary" disabled={busy}>{busy ? 'Saugoma…' : 'Išsaugoti'}</button>
          </div>
        </form>
      </>}
    </div>
    {inline && <InlinePerformer changed={() => setDirty(true)} cancel={() => setInline(false)} created={(id, name) => {
      setCreated(items => [...items, { id, name }])
      setSelected(id)
      setDirty(true)
      setInline(false)
    }}/>}
    {blocker.state === 'blocked' && <Modal title="Palikti puslapį?" cancel={blocker.reset}>
      <p>Neišsaugoti pakeitimai bus prarasti.</p>
      <div className="flex flex-wrap gap-2 justify-end">
        <button className="secondary" onClick={blocker.reset}>Likti</button>
        <button className="primary" onClick={blocker.proceed}>Palikti</button>
      </div>
    </Modal>}
  </section>
}
