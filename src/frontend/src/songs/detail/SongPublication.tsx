import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import RowActions, { type RowAction } from '../../components/RowActions'
import DeleteSongDialog from '../DeleteSongDialog'
import SongFormDialog from '../SongFormDialog'
import { songStatusLabels, type SongDetails } from '../types'
import { useSongPublication } from './useSongPublication'

type Props = {
  song: SongDetails
  token?: string
  onSongChanged: (updated: SongDetails) => void
}

export default function SongPublication({
  song: current, token, onSongChanged,
}: Props) {
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const location = useLocation()
  const navigate = useNavigate()

  const { busy, needsRefresh, publish, refreshSong } =
    useSongPublication(current, token, onSongChanged)

  const actions: RowAction[] = []

  if (token && current.links.update) {
    actions.push({
      icon: 'edit',
      label: current.publicationStatus === 'Published'
        ? 'Siūlyti pakeitimus'
        : 'Redaguoti dainą',
      onSelect: () => setDialog('edit')
    })
  }

  if (token && current.links.submit) {
    actions.push({
      icon: 'submit',
      label: 'Pateikti peržiūrai',
      onSelect: () => void publish('submit'),
    })
  }

  if (token && current.links.unpublish) {
    actions.push({
      icon: 'unpublish',
      label: 'Atšaukti paskelbimą',
      onSelect: () => void publish('unpublish'),
    })
  }

  if (token && current.links.delete) {
    actions.push({
      icon: 'delete',
      label: 'Pašalinti dainą',
      onSelect: () => setDialog('delete')
    })
  }

  const waitingForPerformer =
    !needsRefresh &&
    Boolean(token && current.links.update) &&
    current.publicationStatus === 'Draft' &&
    !current.links.submit

  return (
    <>
      {needsRefresh ? (
        <div className="mb-2 text-sm text-muted">
          {busy ? (
            <span role="status">Tikrinama dainos būsena…</span>
          ) : (
            <button
              type="button"
              onClick={() => void refreshSong()}
              className="cursor-pointer text-accent underline underline-offset-4"
            >
              Atnaujinti dainos būseną
            </button>
          )}
        </div>
      ) : (
        (actions.length > 0 || current.publicationStatus !== 'Published') && (
          <p role="status" className="mb-2 text-xs font-medium text-accent">
            {songStatusLabels[current.publicationStatus]}
          </p>
        )
      )}

      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 wrap-anywhere text-3xl font-semibold text-ink md:text-4xl">
          {current.title}
        </h1>

        {actions.length > 0 && !needsRefresh && (
          <div className="shrink-0">
            <RowActions
              label={`Dainos „${current.title}“ veiksmai`}
              actions={actions}
              disabled={busy}
            />
          </div>
        )}
      </div>

      {waitingForPerformer && (
        <p className="mt-2 max-w-prose text-sm text-muted">
          Kad galėtum pateikti dainą peržiūrai, jos pateikėjas turi būti paskelbtas.
          Jei pateikėjas dar yra juodraštis, pateik jį peržiūrai. Jei jau pateikei,
          palauk moderatoriaus patvirtinimo.{' '}
          <Link
            to="/pateikejai?rodinys=mano"
            className="font-medium text-ink underline underline-offset-4 hover:text-accent"
          >
            Mano pateikėjai
          </Link>
        </p>
      )}

      {dialog === 'edit' && token && (
        <SongFormDialog
          song={current}
          token={token}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            void refreshSong()
          }}
        />
      )}

      {dialog === 'delete' && token && current.links.delete && (
        <DeleteSongDialog
          title={current.title}
          href={current.links.delete.href}
          token={token}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            const search = location.state?.catalogSearch
            void navigate(
              {
                pathname: '/',
                search: typeof search === 'string' ? search : '?rodinys=mano',
              },
              { replace: true },
            )
          }}
        />
      )}
    </>
  )
}