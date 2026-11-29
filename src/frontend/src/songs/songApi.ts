import type { SongDetails } from './types'

export type SongPublicationAction = 'submit' | 'unpublish'

export type SongInput = {
  title: string
  performerId: number
  lyrics: string | null
  recordingYear: number | null
  recordingPlace: string | null
  audioUrl: string | null
  audioMediaId: string | null
  externalArchiveUrl: string | null
}

type SaveAction =
  | { kind: 'create' }
  | { kind: 'update'; href: string }

const conflictMessages: Record<string, string> = {
  'Song is awaiting moderation.': 'Daina jau laukia moderatoriaus sprendimo.',
  'A public song requires a published performer.':
    'Paskelbtai dainai pasirink paskelbtą pateikėją.',
  'A moderation request already exists.':
    'Šios dainos pakeitimai jau pateikti moderatoriui.',
}

export const maxAudioSize = 25 * 1024 * 1024

export async function uploadSongAudio(file: File, token: string): Promise<string> {
  const body = new FormData()
  body.append('file', file)

  let response: Response

  try {
    response = await fetch('/api/song-audio', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
    })
  } catch {
    throw new Error('Nepavyko įkelti MP3 failo. Patikrink ryšį ir bandyk dar kartą.')
  }

  if (response.status === 413) {
    throw new Error('MP3 failas negali būti didesnis nei 25 MiB.')
  }

  if (response.status === 401) {
    throw new Error('Sesija baigėsi. Prisijunk iš naujo.')
  }

  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new Error(problem?.message ?? `Garso įrašo įkelti nepavyko (HTTP ${response.status}).`)
  }

  const result: { id: string } = await response.json()
  return result.id
}

export async function saveSong(
  token: string,
  action: SaveAction,
  input: SongInput,
): Promise<'created' | 'updated' | 'submitted'> {
  const response = await fetch(
    action.kind === 'create' ? '/api/Songs' : action.href,
    {
      method: action.kind === 'create' ? 'POST' : 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    },
  )

  if (action.kind === 'create' && response.status === 201) return 'created'
  if (action.kind === 'update' && response.status === 204) return 'updated'
  if (action.kind === 'update' && response.status === 202) return 'submitted'

  switch (response.status) {
    case 400:
      throw new Error('Patikrink dainos laukus ir pasirinktą pateikėją.')
    case 401:
      throw new Error('Sesija baigėsi. Prisijunk iš naujo.')
    case 403:
      throw new Error('Neturi teisės redaguoti šios dainos.')
    case 404:
      throw new Error('Daina arba pasirinktas pateikėjas nebepasiekiamas.')
    case 409: {
      const problem = await response.json().catch(() => null)
      throw new Error(
        conflictMessages[problem?.message] ?? 'Dainos būsena pasikeitė. Atnaujink puslapį.',
      )
    }
    default:
      throw new Error(`Dainos išsaugoti nepavyko (HTTP ${response.status}).`)
  }
}

const publicationConflictMessages: Record<string, string> = {
  'Only drafts can be submitted.':
    'Peržiūrai galima pateikti tik juodraštį.',
  'Song has no valid performer.':
    'Dainai reikia priskirti pateikėją.',
  'Publish the performer before submitting this song.':
    'Pirmiausia turi būti paskelbtas pateikėjas. Jo profilį gali atidaryti kortelėje „Apie pateikėją“.',
  'A moderation request already exists.':
    'Ši daina jau turi nagrinėjamą prašymą.',
  'Only published songs can be unpublished.':
    'Paskelbimą galima atšaukti tik paskelbtai dainai.',
  'Resolve the pending moderation request first.':
    'Pirmiausia moderatorius turi išnagrinėti esamą dainos prašymą.',
  'Cannot unpublish a song used by a public album.':
    'Ši daina įtraukta į paskelbtą albumą, todėl jos paskelbimo atšaukti negalima.',
}

export async function getSongDetails(
  id: SongDetails['id'],
  token?: string,
): Promise<SongDetails> {
  const response = await fetch(`/api/Songs/${encodeURIComponent(String(id))}`, {
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  return response.json()
}

export async function changeSongPublication(
  href: string,
  action: SongPublicationAction,
  token: string,
): Promise<void> {
  const response = await fetch(href, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })

  const expectedStatus = action === 'submit' ? 202 : 204
  if (response.status === expectedStatus) return

  switch (response.status) {
    case 401:
      throw new Error('Sesija baigėsi. Prisijunk iš naujo.')
    case 403:
      throw new Error('Neturi teisės keisti šios dainos paskelbimo būsenos.')
    case 404:
      throw new Error('Daina nerasta.')
    case 409: {
      const problem = await response.json().catch(() => null)
      throw new Error(
        publicationConflictMessages[problem?.message] ??
        'Dabartinė dainos būsena neleidžia atlikti šio veiksmo.',
      )
    }
    default:
      throw new Error(`Dainos būsenos pakeisti nepavyko (HTTP ${response.status}).`)
  }
}