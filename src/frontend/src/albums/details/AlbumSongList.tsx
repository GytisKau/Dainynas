import RowActions, { type RowAction } from '../../components/RowActions'
import SongList from '../../songs/SongList'
import type { AlbumSong } from '../types'

type Props = {
  songs: AlbumSong[]
  canEdit: boolean
  busy: boolean
  saving: boolean
  onMove: (index: number, direction: -1 | 1) => void
  onRemove: (song: AlbumSong) => void
}

export default function AlbumSongList({
  songs, canEdit, busy, saving, onMove, onRemove,
}: Props) {
  if (songs.length === 0) {
    return <p className="text-muted">Šiame albume dainų kol kas nėra.</p>
  }

  function rowActions(song: AlbumSong, index: number): RowAction[] {
    const actions: RowAction[] = []

    if (index > 0) {
      actions.push({
        icon: 'moveUp',
        label: 'Perkelti aukštyn',
        onSelect: () => onMove(index, -1),
      })
    }

    if (index < songs.length - 1) {
      actions.push({
        icon: 'moveDown',
        label: 'Perkelti žemyn',
        onSelect: () => onMove(index, 1),
      })
    }

    actions.push({
      icon: 'delete',
      label: 'Pašalinti iš albumo',
      onSelect: () => onRemove(song),
    })

    return actions
  }

  return (
    <SongList
      songs={songs}
      loading={saving}
      numbered
      renderAction={canEdit ? (song, index) => (
        <RowActions
          label={`Dainos „${song.title}“ veiksmai`}
          disabled={busy}
          actions={rowActions(song, index)}
        />
      ) : undefined}
    />
  )
}