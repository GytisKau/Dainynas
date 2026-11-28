import { useState } from 'react'
import { useToast } from '../../components/useToast'
import {
  changeSongPublication,
  getSongDetails,
  type SongPublicationAction,
} from '../songApi'
import type { SongDetails } from '../types'

type Phase = 'idle' | 'publishing' | 'refreshing' | 'refreshNeeded'

export function useSongPublication(
  song: SongDetails,
  token: string | undefined,
  onSongChanged: (updated: SongDetails) => void,
) {
  const [phase, setPhase] = useState<Phase>('idle')
  const notify = useToast()

  const busy = phase === 'publishing' || phase === 'refreshing'
  const needsRefresh = phase === 'refreshing' || phase === 'refreshNeeded'

  async function loadLatestSong(): Promise<boolean> {
    setPhase('refreshing')

    try {
      const updated = await getSongDetails(song.id, token)
      onSongChanged(updated)
      setPhase('idle')
      return true
    } catch {
      setPhase('refreshNeeded')
      return false
    }
  }

  async function refreshSong() {
    if (busy) return

    const loaded = await loadLatestSong()
    if (!loaded) {
      notify('error', 'Dainos būsenos įkelti nepavyko. Patikrink ryšį.')
    }
  }

  async function publish(action: SongPublicationAction) {
    const link = song.links[action]
    if (!token || !link || phase !== 'idle') return

    setPhase('publishing')

    try {
      await changeSongPublication(link.href, action, token)
    } catch (error) {
      if (error instanceof TypeError) {
        // Nutrūkus ryšiui serveris jau galėjo įvykdyti POST.
        setPhase('refreshNeeded')
        notify('error', 'Negautas serverio atsakymas. Atnaujink dainos būseną.')
      } else {
        setPhase('idle')
        notify('error', error instanceof Error ? error.message : 'Veiksmas nepavyko.')
      }
      return
    }

    notify('success', action === 'submit'
      ? 'Daina pateikta moderatoriui peržiūrėti.'
      : 'Dainos paskelbimas atšauktas. Ji vėl yra juodraštis.')

    // POST jau patvirtintas. Jei GET nepavyks, naudotojas galės pakartoti tik GET.
    await loadLatestSong()
  }

  return { busy, needsRefresh, publish, refreshSong }
}