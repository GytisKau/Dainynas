import type { PerformerOption } from '../performers/types'
import { fieldClass } from './songFormStyles'
import type { SongDetails } from './types'

export type OptionsState =
  | { status: 'loading' }
  | { status: 'ready'; items: PerformerOption[] }
  | { status: 'error' }

type Props = {
  song?: SongDetails
  options: OptionsState
  performerMode: 'existing' | 'new'
  selectedPerformerId: string
  createdPerformer: PerformerOption | null
  onModeChange: (mode: 'existing' | 'new') => void
  onSelect: (id: string) => void
  onChooseAnother: () => void
  onRetry: () => void
}

export default function SongPerformerFields({
  song,
  options,
  performerMode,
  selectedPerformerId,
  createdPerformer,
  onModeChange,
  onSelect,
  onChooseAnother,
  onRetry,
}: Props) {
  const proposing = song?.publicationStatus === 'Published'

  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-2 font-medium">Pateikėjas (privaloma)</legend>

      {createdPerformer ? (
        <div className="grid gap-1">
          <p className="text-sm">
            Pateikėjas <strong>{createdPerformer.name}</strong> jau išsaugotas.
            Daina bus priskirta šiam pateikėjui.
          </p>
          <button
            type="button"
            className="cursor-pointer justify-self-start text-sm text-accent underline"
            onClick={onChooseAnother}
          >
            Pasirinkti kitą pateikėją
          </button>
        </div>
      ) : (
        <>
          {!proposing && (
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="performerMode"
                checked={performerMode === 'existing'}
                onChange={() => onModeChange('existing')}
                className="accent-accent"
              />
              Pasirinkti esamą
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="performerMode"
                checked={performerMode === 'new'}
                onChange={() => onModeChange('new')}
                className="accent-accent"
              />
              Įvesti naują
            </label>
          </div>
          )}

          {performerMode === 'new' ? (
            <label className="grid gap-1">
              Naujo pateikėjo vardas ir pavardė
              <input
                name="newPerformerName"
                type="text"
                required
                maxLength={200}
                className={fieldClass}
              />
            </label>
          ) : (
            <>
              <label className="grid gap-1">
                Pasirink pateikėją
                <select
                  name="performerId"
                  required
                  value={selectedPerformerId}
                  onChange={(event) => onSelect(event.currentTarget.value)}
                  disabled={options.status !== 'ready' || options.items.length === 0}
                  className={fieldClass}
                >
                  <option value="">
                    {options.status === 'loading' ? 'Įkeliami pateikėjai…' : 'Pasirink iš sąrašo'}
                  </option>
                  {song && options.status === 'ready' &&
                    !options.items.some((person) => String(person.id) === String(song.performerId)) && (
                      <option value={String(song.performerId)} disabled>
                        {song.performerName} (nepasiekiamas – pasirink kitą)
                      </option>
                    )
                  }
                  {options.status === 'ready' && options.items.map((person) => (
                    <option key={person.id} value={String(person.id)}>{person.name}</option>
                  ))}
                </select>
              </label>

              {options.status === 'ready' && options.items.length === 0 && (
                <p className="text-sm text-muted">
                  Pateikėjų dar nėra. Pasirink „Įvesti naują“.
                </p>
              )}

              {options.status === 'error' && (
                <div>
                  <p role="alert" className="text-sm">Nepavyko įkelti pateikėjų.</p>
                  <button
                    type="button"
                    className="mt-1 cursor-pointer text-sm underline"
                    onClick={onRetry}
                  >
                    Bandyti dar kartą
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </fieldset>
  )
}