import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { loadPerformerOptions } from '../performers/loadPerformerOptions'
import type { PerformerOption } from '../performers/types'
import { useToast } from '../components/useToast'
import type { SongDetails } from './types'
import { fieldClass, primaryButton } from './songFormStyles'
import { createPerformer } from '../performers/performerApi'
import { maxAudioSize, saveSong, uploadSongAudio } from './songApi'
import SongPerformerFields, { type OptionsState } from './SongPerformerFields'

type AudioMode = 'keep' | 'file' | 'url' | 'none'

type SongFormProps = {
  token: string
  song?: SongDetails
  onSaved: () => void
  onClose: () => void
}

export default function SongFormDialog({ token, song, onSaved, onClose }: SongFormProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const notify = useToast()
  const [options, setOptions] = useState<OptionsState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [audioMode, setAudioMode] = useState<AudioMode>(
    song?.audioMediaId ? 'keep' : song?.audioUrl ? 'url' : 'none',
  )

  const uploadedAudio = useRef<{ file: File; id: string } | null>(null)

  const [performerMode, setPerformerMode] = useState<'existing' | 'new'>('existing')
  const [createdPerformer, setCreatedPerformer] = useState<PerformerOption | null>(null)

  const proposing = song?.publicationStatus === 'Published'
  const [selectedPerformerId, setSelectedPerformerId] = useState(
    song ? String(song.performerId) : '',
  )

  const heading = proposing ? 'Siūlyti dainos pakeitimus' : song ? 'Redaguoti dainą' : 'Nauja daina'
  const submitLabel = proposing ? 'Pateikti pakeitimus' : song ? 'Išsaugoti pakeitimus' : 'Sukurti dainą'

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    async function loadOptions() {
      try {
        const [publicItems, myItems] = await Promise.all([
          loadPerformerOptions('public', controller.signal),
          proposing
            ? Promise.resolve([])
            : loadPerformerOptions('mine', controller.signal, token),
        ])

        if (controller.signal.aborted) return

        // Savo paskelbtą pateikėją gauname iš abiejų sąrašų.
        const byId = new Map<string, PerformerOption>()
        for (const person of [...publicItems, ...myItems]) {
          byId.set(String(person.id), person)
        }

        const items = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'lt'))
        setOptions({ status: 'ready', items })
      } catch {
        if (!controller.signal.aborted) setOptions({ status: 'error' })
      }
    }

    void loadOptions()
    return () => controller.abort()
  }, [token, attempt, proposing])

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const fields = new FormData(event.currentTarget)
    const text = (name: string) => String(fields.get(name) ?? '').trim()

    const title = text('title')
    const year = text('recordingYear')
    const newName = text('newPerformerName')
    let performerId = createdPerformer?.id ?? text('performerId')

    if (!title) {
      setError('Įrašyk dainos pavadinimą.')
      return
    }

    if (!performerId && performerMode === 'existing') {
      setError('Pasirink pateikėją.')
      return
    }

    if (!performerId && !newName) {
      setError('Įrašyk naujo pateikėjo vardą.')
      return
    }

    const update = song?.links.update

    if (song && !update) {
      setError('Šios dainos dabar redaguoti negalima.')
      return
    }

    if (
      performerMode === 'existing' &&
      !createdPerformer &&
      (options.status !== 'ready' ||
        !options.items.some((person) => String(person.id) === String(performerId)))
    ) {
      setError('Pasirink pasiekiamą pateikėją iš sąrašo.')
      return
    }

    const fileInput = event.currentTarget.elements.namedItem('audioFile') as HTMLInputElement | null
    const file = fileInput?.files?.[0]

    if (audioMode === 'file' && (!file || file.size === 0 || file.size > maxAudioSize)) {
      setError('Pasirink iki 25 MiB dydžio MP3 failą.')
      return
    }

    setSaving(true)
    setError('')

    try {
      if (!performerId) {
        const performer = await createPerformer(newName, token)
        performerId = performer.id

        // Jei dainos išsaugoti nepavyks, kitam bandymui jau turime pateikėjo ID.
        setCreatedPerformer(performer)
      }

      let audioMediaId = audioMode === 'keep' ? song?.audioMediaId ?? null : null

      if (audioMode === 'file' && file) {
        if (uploadedAudio.current?.file !== file) {
          const id = await uploadSongAudio(file, token)
          uploadedAudio.current = { file, id }
        }

        audioMediaId = uploadedAudio.current.id
      }

      const result = await saveSong(
        token,
        update 
          ? { kind: 'update', href: update.href } 
          : { kind: 'create' },
        {
          title,
          performerId: Number(performerId),
          lyrics: text('lyrics') || null,
          recordingYear: year ? Number(year) : null,
          recordingPlace: text('recordingPlace') || null,
          audioUrl: audioMode === 'url' ? text('audioUrl') : null,
          audioMediaId,
          externalArchiveUrl: text('externalArchiveUrl') || null,
        },
      )

      const messages = {
        created: `Daina „${title}“ išsaugota kaip juodraštis.`,
        updated: `Daina „${title}“ atnaujinta.`,
        submitted: 'Dainos pakeitimai pateikti moderatoriui.',
      }

      dialog.current?.close()
      notify('success', messages[result])
      onSaved()
    } catch (error) {
      if (error instanceof TypeError && !performerId) {
        // Serveris galėjo išsaugoti pateikėją, nors naršyklė negavo jo ID.
        setPerformerMode('existing')
        setAttempt((value) => value + 1)
        setError('Negautas pateikėjo kūrimo atsakymas. Patikrink atnaujintą pateikėjų sąrašą.')
      } else if (error instanceof TypeError) {
        setError('Negautas dainos išsaugojimo atsakymas. Prieš kartodamas patikrink dainos būseną.')
      } else {
        setError(error instanceof Error ? error.message : 'Dainos išsaugoti nepavyko.')
      }
    } finally {
      setSaving(false)
    }
  }

  function reloadPerformers() {
    setOptions({ status: 'loading' })
    setAttempt((value) => value + 1)
  }

  const canSave = !saving && (
    createdPerformer !== null ||
    performerMode === 'new' ||
    (options.status === 'ready' && options.items.length > 0)
  )

  return (
    <dialog
      ref={dialog}
      aria-labelledby={headingId}
      onClose={onClose}
      onCancel={(event) => {
        if (saving) event.preventDefault()
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl
                 overflow-y-auto rounded-xl border border-line bg-surface p-5
                 text-ink backdrop:bg-black/60 md:p-7"
    >
      <h2 id={headingId} className="text-xl font-semibold">{heading}</h2>

      {proposing && (
        <p className="mt-2 text-sm text-muted">
          Pakeitimai taps vieši, kai juos patvirtins moderatorius.
        </p>
      )}

      {!song && (
        <p className="mt-2 text-sm text-muted">Daina bus išsaugota kaip juodraštis.</p>
      )}

      <form onSubmit={handleSubmit} className="mt-5">
        <fieldset disabled={saving} className="grid min-w-0 gap-4">
          <label className="grid gap-1">
            Dainos pavadinimas (privaloma)
            <input name="title" required maxLength={200} autoFocus defaultValue={song?.title ?? ''} className={fieldClass} />
          </label>

          <SongPerformerFields
            song={song}
            options={options}
            performerMode={performerMode}
            selectedPerformerId={selectedPerformerId}
            createdPerformer={createdPerformer}
            onSelect={setSelectedPerformerId}
            onModeChange={(mode) => {
              setPerformerMode(mode)
              setError('')
            }}
            onChooseAnother={() => {
              setCreatedPerformer(null)
              setPerformerMode('existing')
              setError('')
              reloadPerformers()
            }}
            onRetry={reloadPerformers}
          />

          <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <label className="grid gap-1">
              Įrašymo metai
              <input
                name="recordingYear" type="number" min={1800} max={2100}
                step={1} defaultValue={song?.recordingYear ?? ''} className={fieldClass}
              />
            </label>
            <label className="grid gap-1">
              Įrašymo vieta
              <input name="recordingPlace" maxLength={200} defaultValue={song?.recordingPlace ?? ''} className={fieldClass} />
            </label>
          </div>

          <label className="grid gap-1">
            Dainos tekstas
            <textarea name="lyrics" rows={4} defaultValue={song?.lyrics ?? ''} className={`resize-y ${fieldClass}`} />
          </label>

          <label className="grid gap-1">
            Garso įrašas
            <select
              value={audioMode}
              onChange={(event) => setAudioMode(event.target.value as AudioMode)}
              className={fieldClass}
            >
              <option value="none">Be garso įrašo</option>
              {song?.audioMediaId && (
                <option value="keep">Palikti esamą garso įrašą</option>
              )}
              <option value="file">Įkelti MP3 failą</option>
              <option value="url">Naudoti išorinę nuorodą</option>
            </select>
          </label>

          {audioMode === 'file' && (
            <label className="grid gap-1">
              MP3 failas (iki 25 MiB)
              <input
                type="file"
                name="audioFile"
                accept=".mp3,audio/mpeg"
                required
                className={fieldClass}
              />
            </label>
          )}

          {audioMode === 'url' && (
            <label className="grid gap-1">
              Garso įrašo nuoroda
              <input
                name="audioUrl"
                type="url"
                required
                placeholder="https://…"
                defaultValue={song?.audioUrl ?? ''}
                className={fieldClass}
              />
            </label>
          )}

          <label className="grid gap-1">
            Nuoroda į archyvą
            <input name="externalArchiveUrl" type="url" defaultValue={song?.externalArchiveUrl ?? ''} className={fieldClass} />
          </label>

          {error && <p role="alert" className="text-sm">{error}</p>}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="min-h-11 cursor-pointer rounded-lg border border-field-border px-4 hover:bg-hover"
            >
              Atšaukti
            </button>
            <button type="submit" disabled={!canSave} className={primaryButton}>
              {saving ? 'Siunčiama…' : submitLabel}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  )
}