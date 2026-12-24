export type PublicationStatus = 'Pending' | 'Rejected' | 'Approved' | 'Published' | 'Cancelled'
export type Publication = {
  id: number
  status: PublicationStatus
  submittedAt: string
  note: string | null
  decidedAt: string | null
  publicSongId: number | null
  publishedAt: string | null
  revision: string | null
}

export type PerformerFields = Pick<Performer, 'name' | 'birthYear' | 'residence' | 'photoUrl'>
export type Performer = {
  proposal?: { fields: PerformerFields, publicId: number | null, locked: boolean } | null
  id: number
  name: string
  birthYear: number | null
  residence: string | null
  photoUrl: string | null
}

export type Song = {
  publication?: Publication | null
  id: number
  title: string
  performerId: number
  recordingYear: number | null
  recordingPlace: string | null
  lyrics: string | null
  audioUrl: string | null
  externalArchiveUrl: string | null
}

export type Album = {
  id: number
  title: string
  description: string | null
  songIds: number[]
}

export type Catalog = {
  schemaVersion: 1
  performers: Performer[]
  songs: Song[]
  albums: Album[]
}

export type Manifest = {
  schemaVersion: 1
  revision: string
  size: number
  url: string
  publishedAt: string
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid catalog')
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function parseManifest(value: unknown): Manifest {
  check(record(value) && value.schemaVersion === 1)
  check(typeof value.revision === 'string' && /^[a-f0-9]{64}$/.test(value.revision))
  check(value.url === '/catalog/' + value.revision + '.json')
  check(typeof value.size === 'number' && Number.isSafeInteger(value.size) && value.size > 0)
  check(typeof value.publishedAt === 'string' && Number.isFinite(Date.parse(value.publishedAt)))
  return value as Manifest
}

function optionalText(value: unknown) {
  return value === null || typeof value === 'string'
}

function link(value: unknown) {
  if (value === null) return true
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password
}

function ids(items: unknown, validate: (item: Record<string, unknown>) => boolean) {
  check(Array.isArray(items))
  const seen = new Set<number>()
  for (const item of items) {
    check(record(item) && typeof item.id === 'number' && Number.isSafeInteger(item.id) && item.id > 0)
    check(!seen.has(item.id) && validate(item))
    seen.add(item.id)
  }
  return seen
}

export function parseCatalog(value: unknown): Catalog {
  check(record(value) && value.schemaVersion === 1 && Object.keys(value).length === 4)
  const performers = ids(value.performers, p =>
    Object.keys(p).length === 5 && typeof p.name === 'string' && p.name.trim().length > 0 && optionalText(p.residence)
    && (p.birthYear === null || Number.isInteger(p.birthYear)) && link(p.photoUrl))
  const songs = ids(value.songs, s =>
    Object.keys(s).length === 8 && typeof s.title === 'string' && s.title.trim().length > 0 && optionalText(s.lyrics)
    && (s.recordingYear === null || Number.isInteger(s.recordingYear)) && optionalText(s.recordingPlace)
    && typeof s.performerId === 'number' && performers.has(s.performerId)
    && link(s.audioUrl) && link(s.externalArchiveUrl))
  ids(value.albums, a =>
    Object.keys(a).length === 4 && typeof a.title === 'string' && a.title.trim().length > 0 && optionalText(a.description)
    && Array.isArray(a.songIds) && new Set(a.songIds).size === a.songIds.length
    && a.songIds.every(id => songs.has(id)))
  return value as Catalog
}

export async function decodeCatalog(manifest: Manifest, bytes: ArrayBuffer) {
  check(bytes.byteLength === manifest.size)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const revision = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  check(revision === manifest.revision)
  return parseCatalog(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
}
