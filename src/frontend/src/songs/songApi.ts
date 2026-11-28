type SongInput = {
  title: string
  performerId: number
  lyrics: string | null
  recordingYear: number | null
  recordingPlace: string | null
  audioUrl: string | null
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