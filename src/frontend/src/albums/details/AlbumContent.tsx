import { useState } from "react"
import type { Album, AlbumSong } from "../types"
import { useAlbumPublication } from "../useAlbumPublication"
import { useToast } from "../../components/useToast"
import AlbumStatus from "../AlbumStatus"
import AlbumActions from "../AlbumActions"
import AlbumSongPicker from "./AlbumSongPicker"
import { changeAlbumSong, saveAlbum } from "../albumApi"
import AlbumSongList from "./AlbumSongList"

const cardClass = 'min-w-0 rounded-xl border border-line bg-surface p-5 md:p-6'

type AlbumContentProps = {
  initialAlbum: Album
  token?: string
  onReload: () => void
  onDeleted: () => void
}

export default function AlbumContent({ initialAlbum, token, onReload, onDeleted }: AlbumContentProps) {
  const notify = useToast()
  const [album, setAlbum] = useState(initialAlbum)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [savingId, setSavingId] = useState<string | null>(null)
  const { actions: albumActions, publishing } = useAlbumPublication(
    album,
    token,
    savingId !== null,
    onReload,
  )
  
  const busy = publishing || savingId !== null

  const songs = [...album.songs].sort((a, b) => Number(a.position) - Number(b.position))
  const canEdit = Boolean(token && album.publicationStatus === 'Draft' && album.links.update)
  const showPicker = canEdit && pickerOpen

  async function changeSong(song: Pick<AlbumSong, 'id' | 'title'>, add: boolean) {
    if (!token || !canEdit || busy) return

    setSavingId(String(song.id))
    try {
      const updated = await changeAlbumSong(album.id, song.id, add, token)
      setAlbum(updated)
      notify('success', add
        ? `Daina „${song.title}“ pridėta į albumą.`
        : `Daina „${song.title}“ pašalinta iš albumo.`)
    } catch (error) {
      notify('error', error instanceof TypeError
        ? 'Nepavyko gauti serverio atsakymo. Patikrink ryšį ir pakartok veiksmą.'
        : error instanceof Error ? error.message : 'Albumo atnaujinti nepavyko.')
    } finally {
      setSavingId(null)
    }
  }

  async function moveSong(index: number, direction: -1 | 1) {
    if (!token || !canEdit || busy) return

    const nextIndex = index + direction
    const song = songs[index]
    const neighbour = songs[nextIndex]
    if (!song || !neighbour) return

    const reordered = [...songs]
    reordered[index] = neighbour
    reordered[nextIndex] = song

    const updatedSongs = reordered.map((item, i) => ({
      ...item,
      position: i + 1,
    }))

    setSavingId(String(song.id))

    try {
      const result = await saveAlbum(
        token,
        album.title,
        album.description ?? '',
        { ...album, songs: updatedSongs },
      )

      if (result === 'proposed') {
        notify('success', 'Albumo pakeitimai pateikti moderatoriui peržiūrėti.')
        return
      }

      setAlbum((current) => ({ ...current, songs: updatedSongs }))
      notify('success', `Daina „${song.title}“ perkelta į ${nextIndex + 1} vietą.`)
    } catch (error) {
      notify('error', error instanceof TypeError
        ? 'Nepavyko gauti serverio atsakymo. Atnaujink puslapį ir patikrink dainų tvarką.'
        : error instanceof Error ? error.message : 'Dainų tvarkos išsaugoti nepavyko.')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div
      className={`grid min-w-0 gap-5 ${
        showPicker ? 'lg:flex-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''
      }`}
    >
      <div className="grid min-w-0 content-start gap-5">
      <section aria-labelledby="album-title" className={cardClass}>
        <p role="status" className="mb-2 text-sm text-muted">
          {publishing
            ? 'Keičiama albumo būsena…'
            : <AlbumStatus status={album.publicationStatus} />}
        </p>

        <div className="flex items-center justify-between gap-3">
          <h1 id="album-title" className="min-w-0 wrap-anywhere text-3xl font-semibold md:text-4xl">
            {album.title}
          </h1>

          {token && (
            <div className="shrink-0">
              <AlbumActions
                album={album}
                token={token}
                publicationActions={albumActions}
                disabled={busy}
                onChanged={onReload}
                onDeleted={onDeleted}
              />
            </div>
          )}
        </div>
        {album.description && (
          <p className="mt-3 max-w-prose wrap-anywhere whitespace-pre-line text-muted">
            {album.description}
          </p>
        )}
      </section>

      <section aria-label="Albumo dainos" className="grid min-w-0 gap-3">
        {canEdit && (
          <button
            type="button"
            aria-expanded={showPicker}
            onClick={() => setPickerOpen((open) => !open)}
            className="min-h-11 cursor-pointer justify-self-end rounded-lg bg-accent
                      px-4 font-semibold text-on-accent transition-colors hover:bg-accent-hover"
          >
            {showPicker ? 'Užverti pasirinkimą' : 'Pridėti dainą'}
          </button>
        )}

        <AlbumSongList
          songs={songs}
          canEdit={canEdit}
          busy={busy}
          saving={savingId !== null}
          onMove={(index, direction) => void moveSong(index, direction)}
          onRemove={(song) => void changeSong(song, false)}
        />
      </section>
    </div>

    {showPicker && token && (
      <aside aria-labelledby="picker-title" inert={publishing} className={`${cardClass} h-fit`}>
        <h2 id="picker-title" className="mb-4 text-xl font-semibold">
          Pridėti dainą
        </h2>
        <AlbumSongPicker
          token={token}
          album={album}
          savingId={savingId}
          onChangeSong={changeSong}
        />
      </aside>
    )}
    </div>
  )
}