import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useToast } from '../components/useToast'
import { saveAlbum } from './albumApi'
import type { Song } from '../songs/types'
import AlbumSongList from './details/AlbumSongList'
import AlbumSongPicker from './details/AlbumSongPicker'
import type { Album, AlbumSong } from './types'

const primaryButton =
  'min-h-11 cursor-pointer rounded-lg bg-accent px-4 font-semibold text-on-accent ' +
  'transition-colors hover:bg-accent-hover disabled:cursor-wait disabled:opacity-60'

const fieldClass =
  'w-full rounded-lg border border-field-border bg-field px-3 py-2 text-ink'

type CreateProps = {
  token: string
  onCreated: () => void
}

export default function CreateAlbumDialog({ token, onCreated }: CreateProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={primaryButton}>
        Sukurti albumą
      </button>

      {open && (
        <AlbumFormDialog
          token={token}
          onClose={() => setOpen(false)}
          onSaved={onCreated}
        />
      )}
    </>
  )
}

type FormProps = {
  token: string
  album?: Album
  onClose: () => void
  onSaved: () => void
}

export function AlbumFormDialog({ token, album, onClose, onSaved }: FormProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const notify = useToast()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const proposing = album?.publicationStatus === 'Published'
  const formId = useId()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [songs, setSongs] = useState<AlbumSong[]>(() =>
    [...(album?.songs ?? [])].sort((a, b) => Number(a.position) - Number(b.position)),
  )
  const heading = proposing ? 'Siūlyti pakeitimus' : album ? 'Redaguoti albumą' : 'Naujas albumas'
  const submitLabel = proposing ? 'Pateikti pakeitimus' : album ? 'Išsaugoti' : 'Sukurti albumą'

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  function changeSong(song: Song, add: boolean) {
    const id = String(song.id)

    setSongs((current) => {
      if (!add) return current.filter((item) => String(item.id) !== id)
      if (current.some((item) => String(item.id) === id)) return current

      return [...current, { ...song, position: current.length + 1 }]
    })
  }

  function moveSong(index: number, direction: -1 | 1) {
    setSongs((current) => {
      const target = index + direction
      const song = current[index]
      const neighbor = current[target]
      if (!song || !neighbor) return current

      const next = [...current]
      next[index] = neighbor
      next[target] = song
      return next
    })
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title') ?? '').trim()
    const description = String(fields.get('description') ?? '').trim()

    if (!title) {
      setError('Įrašyk albumo pavadinimą.')
      return
    }

    setSaving(true)
    setError('')

    try {
      const editedAlbum = proposing && album
        ? { ...album, songs: songs.map((song, index) => ({ ...song, position: index + 1 }))}
        : album

      const result = await saveAlbum(token, title, description, editedAlbum)
      const message = {
        created: `Albumas „${title}“ sukurtas.`,
        updated: `Albumas „${title}“ atnaujintas.`,
        proposed: 'Albumo pakeitimai pateikti moderatoriui peržiūrėti.',
      }

      dialog.current?.close()
      notify('success', message[result])
      onSaved()
    } catch (error) {
      setError(error instanceof TypeError
        ? 'Nepavyko gauti serverio atsakymo. Prieš kartodamas patikrink albumo būseną.'
        : error instanceof Error ? error.message : 'Albumo išsaugoti nepavyko.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={headingId}
      onClose={onClose}
      onCancel={(event) => {
        if (saving) event.preventDefault()
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md
                 overflow-y-auto rounded-xl border border-line bg-surface p-5
                 text-ink backdrop:bg-black/60 md:p-7"
    >
      <h2 id={headingId} className="text-xl font-semibold">{heading}</h2>

      {proposing && (
        <p className="mt-2 text-sm text-muted">
          Pakeitimai taps vieši, kai juos patvirtins moderatorius.
        </p>
      )}
      {!album && <p className="mt-2 text-sm text-muted">Albumas bus išsaugotas kaip juodraštis.</p>}

      <form id={formId} onSubmit={handleSubmit} className="mt-5">
        <fieldset disabled={saving} className="grid min-w-0 gap-4">
          <label className="grid gap-1">
            Pavadinimas (privaloma)
            <input
              name="title"
              required
              maxLength={200}
              defaultValue={album?.title ?? ''}
              autoFocus
              className={`min-h-11 ${fieldClass}`}
            />
          </label>

          <label className="grid gap-1">
            Aprašymas (nebūtina)
            <textarea
              name="description"
              rows={4}
              maxLength={2000}
              defaultValue={album?.description ?? ''}
              className={`resize-y ${fieldClass}`}
            />
          </label>

        </fieldset>
      </form>

      {proposing && album && (
        <section className="mt-5 grid min-w-0 gap-3" inert={saving}>
          <h3 className="font-semibold">Albumo dainos</h3>

          <AlbumSongList
            songs={songs}
            canEdit
            busy={saving}
            saving={saving}
            onMove={moveSong}
            onRemove={(song) => changeSong(song, false)}
          />

          <button
            type="button"
            aria-expanded={pickerOpen}
            onClick={() => setPickerOpen((open) => !open)}
            className="min-h-11 cursor-pointer justify-self-start rounded-lg border
                      border-field-border px-4 font-medium hover:bg-hover"
          >
            {pickerOpen ? 'Užverti dainų pasirinkimą' : 'Pridėti dainą'}
          </button>

          {pickerOpen && (
            <AlbumSongPicker
              album={{ ...album, songs }}
              token={token}
              savingId={null}
              onChangeSong={changeSong}
            />
          )}
        </section>
      )}

      {error && <p role="alert" className="mt-4 text-sm">{error}</p>}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => dialog.current?.close()}
          className="min-h-11 cursor-pointer rounded-lg border border-field-border
                    px-4 hover:bg-hover disabled:cursor-wait"
        >
          Atšaukti
        </button>

        <button type="submit" form={formId} disabled={saving} className={primaryButton}>
          {saving ? 'Siunčiama…' : submitLabel}
        </button>
      </div>
    </dialog>
  )
}