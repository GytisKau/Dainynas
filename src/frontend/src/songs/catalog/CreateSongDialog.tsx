import { useState } from 'react'
import SongFormDialog from '../SongFormDialog'
import { primaryButton } from '../songFormStyles'

type Props = {
  token: string
  onCreated: () => void
}

export default function CreateSongDialog({ token, onCreated }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={primaryButton}>
        Sukurti dainą
      </button>

      {open && (
        <SongFormDialog
          token={token}
          onSaved={onCreated}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}