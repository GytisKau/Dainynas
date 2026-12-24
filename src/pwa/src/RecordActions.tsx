import { useState } from 'react'
import { Modal } from './Modal.tsx'
import { Link, useLocation, useNavigate } from 'react-router'
import { LockKeyhole, Pencil, Trash2 } from 'lucide-react'
import { api, ApiError } from './auth.ts'
import { personalChanged } from './client.ts'
import type { Kind } from './query.ts'
import { useToast } from './Toast.tsx'
import type { Detail } from './search.ts'
import { SongPublication } from './SongPublication.tsx'

export const objectNames = { songs: 'dainą', performers: 'pateikėją', albums: 'albumą' }

export function RecordActions({ kind, id, back, title, detail }: {
  kind: Kind, id: number, back: string, title: string, detail: Detail
}) {
  const status = detail.kind === 'songs' ? detail.song.publication?.status : undefined
  const locked = status === 'Pending' || status === 'Approved' ||
    (detail.kind === 'performers' && detail.performer.proposal?.locked)
  const { pathname, search } = useLocation()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const toast = useToast()
  async function remove() {
    setBusy(true)
    try {
      await api('me/' + kind + '/' + -id, 'DELETE')
      await personalChanged()
      toast.success({ id: 'record', title: 'Įrašas ištrintas.', duration: 3000 })
      void navigate(back, { replace: true })
    } catch (reason) {
      setBusy(false)
      if (reason instanceof ApiError && reason.status === 409) {
        setError(kind === 'performers' ? 'Pateikėjas turi dainų. Pirmiausia pakeiskite jų pateikėją arba ištrinkite dainas.'
          : 'Daina yra albume. Pirmiausia pašalinkite ją iš visų albumų.')
      } else setError('Nepavyko ištrinti įrašo. Atnaujinkite katalogą ir bandykite dar kartą.')
    }
  }

  return <div className="account record-actions">
    {detail.kind === 'songs' ? <SongPublication song={detail.song} performer={detail.performer} back={back}/>
      : <span className="private"><LockKeyhole size={16} aria-hidden="true"/>Privatus įrašas</span>}
    {locked && detail.kind === 'performers' && <p>Pateikėjas įtrauktas į aktyvų viešinimo prašymą.</p>}
    {!locked && <>
    <Link className="secondary" to={pathname + '/redaguoti' + search} state={{ back }}>
      <Pencil size={16} aria-hidden="true"/>Redaguoti</Link>
    <button className="secondary danger" onClick={() => { setError(''); setConfirming(true) }}>
      <Trash2 size={16} aria-hidden="true"/>Ištrinti</button>
    </>}
    {confirming && <Modal title={'Ištrinti ' + objectNames[kind] + '?'} cancel={() => { if (!busy) setConfirming(false) }}>
      <p>„{title}“ bus ištrinta visam laikui.{kind === 'albums' && ' Dainos išliks kataloge.'}</p>
      {status === 'Published' && <p>Vieša dainos kopija išliks kataloge.</p>}
      <div className="flex flex-wrap gap-2 justify-end">
        <button className="secondary" disabled={busy} onClick={() => setConfirming(false)}>Atšaukti</button>
        <button className="primary delete" disabled={busy} onClick={remove}>Ištrinti</button>
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
    </Modal>}
  </div>
}
