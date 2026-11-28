import RowActions, { type RowAction } from '../../components/RowActions'
import type { SongDetails } from '../types'

type Props = {
  song: SongDetails
  disabled: boolean
  onEdit: () => void
  onDelete: () => void
}

export default function SongCatalogRowActions({
  song, disabled, onEdit, onDelete,
}: Props) {
  const actions: RowAction[] = []

  if (song.links.update) {
    actions.push({
      icon: 'edit',
      label: song.publicationStatus === 'Published'
        ? 'Siūlyti pakeitimus'
        : 'Redaguoti dainą',
      onSelect: onEdit,
    })
  }

  if (song.links.delete) {
    actions.push({
      icon: 'delete',
      label: 'Pašalinti dainą',
      onSelect: onDelete,
    })
  }

  if (actions.length === 0) return null

  return (
    <RowActions
      label={`Dainos „${song.title}“ veiksmai`}
      actions={actions}
      disabled={disabled}
    />
  )
}