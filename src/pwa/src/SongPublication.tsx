import { useEffect, useId, useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { Send } from 'lucide-react'
import { api, ApiError } from './auth.ts'
import type { Performer, PerformerFields, Song } from './catalog.ts'
import { personalChanged } from './client.ts'
import { reference } from './personal.ts'
import { detailUrl } from './routes.ts'
import { Modal } from './Modal.tsx'
import { PerformerPreview, SongPreview, Status, When } from './PublicationView.tsx'
import { useToast } from './Toast.tsx'

function SubmitSong({ song: original, performer: artist, close }: { song: Song, performer?: Performer, close: () => void }) {
  // A background reload must not change the preview after the user has confirmed consent.
  const [{ song, performer }] = useState({ song: original, performer: artist })
  const toast = useToast()
  const id = useId()
  const privateArtist = performer && performer.id < 0 ? performer : undefined
  const shared = privateArtist?.proposal
  const [together, setTogether] = useState(!!privateArtist && !shared?.publicId)
  const [choices, setChoices] = useState<Performer[]>([])
  const [selected, setSelected] = useState(shared?.publicId ?? 0)
  const [fields, setFields] = useState<PerformerFields | undefined>(shared?.fields ?? (privateArtist && {
    name: privateArtist.name, birthYear: null, residence: null, photoUrl: null,
  }))
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const selectedPerformer = privateArtist ? choices.find(p => p.id === selected) : performer
  const { title, recordingPlace, recordingYear, audioUrl, externalArchiveUrl, lyrics } = song
  const content = { title, recordingPlace, recordingYear, audioUrl, externalArchiveUrl, lyrics }
  useEffect(() => {
    if (!privateArtist || together) return
    let current = true
    void api<Performer[]>('me/publication-requests/performers').then(list => {
      if (current) setChoices(list)
    }).catch(() => { if (current) setError('Nepavyko gauti viešų pateikėjų.') })
    return () => { current = false }
  }, [privateArtist, together])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !confirmed || (!together && !selectedPerformer)) return
    setBusy(true)
    try {
      await api('me/songs/' + -song.id + '/publication-requests', 'POST', {
        confirmed, song: content, performer: reference(together ? song.performerId : selectedPerformer!.id),
        proposed: together ? fields : null,
      })
      close()
      toast.success({ id: 'submission', title: 'Prašymas pateiktas moderatoriui.', duration: 3500 })
      await personalChanged()
    } catch (reason) {
      setBusy(false)
      setError(reason instanceof ApiError && reason.status === 409
        ? 'Įrašas arba prašymas pasikeitė. Atnaujinkite katalogą ir patikrinkite duomenis.'
        : 'Nepavyko pateikti prašymo. Patikrinkite ryšį ir bandykite dar kartą.')
    }
  }

  return <Modal title="Dainos viešinimas" cancel={() => { if (!busy) close() }}>
    <form className="publication-form" method="post" onSubmit={submit}>
      <SongPreview song={content}/>
      {privateArtist && !shared?.publicId && <fieldset>
        <legend>Pateikėjas dar neviešas</legend>
        {[true, false].map((value, i) => <div key={i} className="option-line">
          <input id={id + i} type="radio" name="source" checked={together === value}
            onChange={() => { setConfirmed(false); setTogether(value); setError('') }}/>
          <label htmlFor={id + i}>{value ? 'Pateikti dainą ir pateikėją kartu' : 'Pasirinkti viešą pateikėją'}</label>
        </div>)}
      </fieldset>}
      {together && fields && privateArtist ? <fieldset>
        <legend>Vieši pateikėjo duomenys</legend>
        {!shared && <strong>{fields.name}</strong>}
        {shared ? <>
          <p>Šis pateikėjas jau pateiktas kartu su kita daina. Bus naudojami tie patys duomenys.</p>
          <PerformerPreview performer={fields}/>
        </> : (['birthYear', 'residence', 'photoUrl'] as const).map(key => {
          const label = { birthYear: 'Gimimo metai', residence: 'Gyvenamoji vieta', photoUrl: 'Nuotrauka' }[key]
          return privateArtist[key] != null && <div key={key} className="option-line">
            <input id={id + key} type="checkbox" checked={fields[key] != null} onChange={event => {
              setConfirmed(false)
              setFields({ ...fields, [key]: event.target.checked ? privateArtist[key] : null })
            }}/>
            <label htmlFor={id + key}>{label} – {privateArtist[key]}</label>
          </div>
        })}
      </fieldset> : <div>
        {privateArtist && <>
          <label htmlFor={id + 'public'}>Viešas pateikėjas</label>
          <select id={id + 'public'} required value={selected || ''} onChange={event => {
            setConfirmed(false)
            setSelected(Number(event.target.value))
          }}>
            <option value="">Pasirinkite pateikėją</option>
            {choices.map(p => <option key={p.id} value={p.id}>{p.name} · #{p.id}</option>)}
          </select>
        </>}
        {selectedPerformer && <PerformerPreview performer={selectedPerformer}/>}
      </div>}
      <div className="option-line">
        <input id={id + 'consent'} type="checkbox" required checked={confirmed}
          onChange={event => setConfirmed(event.target.checked)}/>
        <label htmlFor={id + 'consent'}>Patvirtinu, kad turiu teisę viešinti pasirinktą medžiagą ir pateikėjo duomenis.</label>
      </div>
      <small>Viešą katalogą lankytojai gali išsaugoti savo įrenginiuose. Kol laukiama sprendimo, prieš redaguodami atšaukite prašymą.</small>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="secondary" type="button" disabled={busy} onClick={close}>Atšaukti</button>
        <button className="primary" type="submit" disabled={busy || (!together && !selectedPerformer)}>Pateikti prašymą</button>
      </div>
    </form>
  </Modal>
}

export function SongPublication({ song, performer, back }: { song: Song, performer?: Performer, back: string }) {
  const [dialog, setDialog] = useState<'submit' | 'cancel'>()
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const pub = song.publication
  const status = pub?.status
  const canSubmit = !status || status === 'Rejected' || status === 'Cancelled'
  async function cancel() {
    if (!pub || busy) return
    setBusy(true)
    try {
      await api('me/publication-requests/' + pub.id + '/cancel', 'POST')
      toast.info({ id: 'submission', title: 'Prašymas atšauktas.', duration: 3000 })
    } catch {
      toast.error({ id: 'submission', title: 'Prašymo atšaukti nepavyko. Patikrinkite būseną.' })
    } finally {
      setDialog(undefined)
      setBusy(false)
      await personalChanged()
    }
  }
  return <>
    <div className="publication-state">
      <Status status={status}/>
      {pub && status !== 'Cancelled' && <>
        <When date={pub.publishedAt ?? pub.decidedAt ?? pub.submittedAt}/>
        {pub.note && <p>Moderatoriaus pastaba – {pub.note}</p>}
        {status === 'Approved' && <p>Laukiama viešo katalogo atnaujinimo.</p>}
        {status === 'Published' && <p>Asmeninės kopijos pakeitimai nepakeis viešos dainos.</p>}
      </>}
    </div>
    {canSubmit && performer && <button className="primary" onClick={() => setDialog('submit')}>
      <Send size={16} aria-hidden="true"/>{status === 'Rejected' ? 'Pateikti iš naujo' : 'Pateikti viešinimui'}
    </button>}
    {status === 'Pending' && <button className="secondary" onClick={() => setDialog('cancel')}>Atšaukti prašymą</button>}
    {pub?.publicSongId && <Link className="primary" to={detailUrl('songs', pub.publicSongId, back)}
      state={{ back }}>Atverti viešą versiją</Link>}
    {dialog === 'submit' && canSubmit && <SubmitSong song={song} performer={performer} close={() => setDialog(undefined)}/>}
    {dialog === 'cancel' && status === 'Pending' && <Modal title="Atšaukti prašymą?" cancel={() => setDialog(undefined)}>
      <p>Daina liks privati. Vėliau galėsite ją pateikti iš naujo.</p>
      <div className="flex flex-wrap gap-2 justify-end">
        <button className="secondary" disabled={busy} onClick={() => setDialog(undefined)}>Grįžti</button>
        <button className="primary" disabled={busy} onClick={cancel}>Atšaukti prašymą</button>
      </div>
    </Modal>}
  </>
}
