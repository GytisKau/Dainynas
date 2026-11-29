import { useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useCatalogResults } from '../../catalog/useCatalogResults'
import { removePerformer } from '../performerApi'
import { useToast } from '../../components/useToast'
import Pagination from '../../catalog/Pagination'
import PerformerDialog, { type EditablePerformer } from '../PerformerDialog'
import PerformerRowActions from './PerformerRowActions'
import DeleteDialog from '../../components/DeleteDialog'

type MyPerformersData = {
  items: EditablePerformer[]
  page: number | string
  totalItems: number | string
  totalPages: number | string
}

type MyPerformerResultsProps = {
  token: string
  page: number
  onPageChange: (page: number) => void
  revision: number
}

const publicationLabels: Record<string, string> = {
  Draft: 'Juodraštis',
  Pending: 'Laukia peržiūros',
  Published: 'Paskelbtas',
}

export default function MyPerformerResults({
  token,
  page,
  onPageChange,
  revision,
}: MyPerformerResultsProps) {
  const location = useLocation()
  const { catalog, showLoading, retry } = useCatalogResults<MyPerformersData>(
    `/api/Performers/mine?page=${page}&pageSize=10`,
    token,
    revision,
  )

  const deleteDialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState<EditablePerformer | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const notify = useToast()

  function confirmDelete(performer: EditablePerformer) {
    setSelected(performer)
    setDeleteError('')
    deleteDialog.current?.showModal()
  }

  const { data, status } = catalog

  async function deletePerformer() {
    if (!selected || deleting) return

    setDeleting(true)
    setDeleteError('')

    try {
      const result = await removePerformer(selected.id, token)

      deleteDialog.current?.close()

      notify(
        'success',
        result === 'deleted'
          ? `Pateikėjas „${selected.name}“ pašalintas.`
          : 'Šio pateikėjo sąraše jau nebėra.',
      )

      // Jei rodyta vienintelė eilutė dingo, grįžtame į galiojantį puslapį.
      const lastRow = data?.items.length === 1
      const lastPage = data && Number(data.page) === Number(data.totalPages)

      if (page > 1 && lastRow && (lastPage || result === 'already-missing')) {
        onPageChange(page - 1)
      } else {
        retry()
      }
    } catch (error) {
      setDeleteError(
        error instanceof TypeError
          ? 'Nepavyko gauti serverio atsakymo. Prieš kartodamas veiksmą atnaujink sąrašą.'
          : error instanceof Error
            ? error.message
            : 'Pateikėjo pašalinti nepavyko.',
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      {status === 'error' ? (
        <div className="my-3">
          <p role="alert">{catalog.message}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 text-accent underline"
          >
            Bandyti dar kartą
          </button>
        </div>
      ) : (
        <p role="status" className="my-3 min-h-6 text-sm text-muted">
          {showLoading
            ? 'Įkeliami pateikėjai…'
            : data && Number(data.totalItems) === 0
              ? 'Dar nesukūrei nė vieno pateikėjo.'
              : data && `Tavo pateikėjų: ${data.totalItems}`}
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <ul
            aria-busy={status === 'loading'}
            className="divide-y divide-line rounded-xl border border-line bg-surface"
          >
            {data.items.map((performer) => (
              <li
                key={performer.id}
                className="relative isolate grid grid-cols-[minmax(0,1fr)_auto] items-center
                          rounded-lg transition-colors
                          has-[a:hover]:bg-hover has-[a:focus-visible]:bg-hover"
              >
                <Link
                  to={`/pateikejai/${performer.id}`}
                  state={{ catalogSearch: location.search }}
                  className="grid min-w-0 self-stretch content-center gap-0.5 px-4 py-3 wrap-anywhere
                            after:absolute after:inset-0 after:z-0 after:rounded-lg after:content-['']
                            focus-visible:outline-none focus-visible:after:outline-2
                            focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
                >
                  <span className="text-xs font-medium text-accent">
                    {publicationLabels[performer.publicationStatus] ?? performer.publicationStatus}
                  </span>

                  <span className="font-semibold text-ink">{performer.name}</span>

                  {performer.residence && (
                    <span className="text-muted">{performer.residence}</span>
                  )}
                </Link>

                <div className="mr-2 [&_button]:relative [&_button]:z-10">
                  <PerformerDialog
                    token={token}
                    performer={performer}
                    onSaved={retry}
                    renderTrigger={(openEdit) => (
                      <PerformerRowActions
                        performer={performer}
                        token={token}
                        disabled={status === 'loading'}
                        onEdit={openEdit}
                        onDelete={() => confirmDelete(performer)}
                        onChanged={retry}
                      />
                    )}
                  />
                </div>
              </li>
            ))}
          </ul>

          <Pagination
            page={Number(data.page)}
            totalPages={Number(data.totalPages)}
            onPageChange={onPageChange}
          />
        </>
      )}

      <DeleteDialog
        dialogRef={deleteDialog}
        title="Pašalinti pateikėją?"
        description={`Ar pašalinti pateikėją „${selected?.name ?? ''}“?`}
        deleting={deleting}
        error={deleteError}
        onConfirm={deletePerformer}
        onClose={() => setSelected(null)}
      />
    </>
  )
}