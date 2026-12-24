import type { Album, Catalog, Performer, Song } from './catalog.ts'

type Reference = { source: 'public' | 'personal', id: number }
export type PersonalCatalog = {
  performers: Performer[]
  songs: (Omit<Song, 'performerId'> & { performer: Reference })[]
  albums: (Omit<Album, 'songIds'> & { songs: Reference[] })[]
}

// The public schema reserves positive IDs. Keep the two namespaces separate
// inside the in-memory index, and use explicit sources on the wire.
export function reference(id: number): Reference {
  return { source: id < 0 ? 'personal' : 'public', id: Math.abs(id) }
}

function key(ref: Reference) {
  return ref.source === 'personal' ? -ref.id : ref.id
}

export function personalRecords(data: PersonalCatalog): Catalog {
  return {
    schemaVersion: 1,
    performers: data.performers.map(p => ({ ...p, id: -p.id })),
    songs: data.songs.map(({ performer, ...s }) => ({ ...s, id: -s.id, performerId: key(performer) })),
    albums: data.albums.map(({ songs, ...a }) => ({ ...a, id: -a.id, songIds: songs.map(key) })),
  }
}

export function combined(publicData: Catalog, personal: Catalog): Catalog {
  return {
    schemaVersion: 1,
    performers: [...publicData.performers, ...personal.performers],
    songs: [...publicData.songs, ...personal.songs],
    albums: [...publicData.albums, ...personal.albums],
  }
}
