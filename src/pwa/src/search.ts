import type { Album, Catalog, Performer, Song } from './catalog.ts'
import { fold, parse, singular, suggestions, type Kind, type Field } from './query.ts'

export type Query = {
  q: string
  kind: Kind
  page: number
  sort: 'rank' | 'name' | 'year'
  scope?: 'all' | 'public' | 'mine'
}
export type Row = {
  kind: Kind
  id: number
  title: string
  subtitle: string
  year?: number | null
  place?: string | null
  audio?: boolean
  status?: NonNullable<Song['publication']>['status']
}
export type Detail =
  | { kind: 'songs', song: Song, performer?: Performer, albums: Row[] }
  | { kind: 'performers', performer: Performer, songs: Row[] }
  | { kind: 'albums', album: Album, songs: Row[] }

export type Results = {
  rows: Row[]
  total: number
  page: number
  pages: number
  suggestions: ReturnType<typeof suggestions>
}

type Entry = {
  row: Row
  title: string
  fields: Partial<Record<Field, string>>
  description: string
}
const alphabet = new Intl.Collator('lt', { numeric: true, sensitivity: 'base' })
const number = new Intl.PluralRules('lt')
export function songCount(n: number) {
  const ending = number.select(n)
  return n + (ending === 'one' ? ' daina' : ending === 'few' ? ' dainos' : ' dainų')
}

function score(entry: Entry, terms: ReturnType<typeof parse>, phrase: string) {
  const { title, fields, description } = entry
  let rank = 0
  for (const { field, value } of terms) {
    if (!value) continue
    if (field) {
      const match = fields[field]
      if (!match || (field === 'tipas' || field === 'metai' ? match !== value : !match.includes(value))) return -1
    } else if (title.includes(value)) rank = Math.max(rank, 2)
    else if (fields.pateikėjas?.includes(value)) rank = Math.max(rank, 3)
    else if (fields.vieta?.includes(value) || fields.metai === value || fields.albumas?.includes(value)
      || description.includes(value)) rank = Math.max(rank, 4)
    else if (fields.žodžiai?.includes(value)) rank = 5
    else return -1
  }
  if (phrase && title.startsWith(phrase)) return title === phrase ? 0 : 1
  return rank
}

export function indexCatalog(catalog: Catalog) {
  const groups: Record<Kind, Entry[]> = { songs: [], performers: [], albums: [] }
  const performers = new Map(catalog.performers.map(p => [p.id, p]))
  const songs = new Map(catalog.songs.map(s => [s.id, s]))
  const albums = new Map(catalog.albums.map(a => [a.id, a]))
  const byPerformer = new Map<number, Row[]>()
  const songRows = new Map<number, Row>()
  const songAlbums = new Map<number, Row[]>()
  const ownPublicSongs = new Set(catalog.songs.flatMap(s =>
    s.id < 0 && s.publication?.publicSongId ? [s.publication.publicSongId] : []))

  function add(row: Row, extra: Entry['fields'], description?: string | null) {
    const year = row.year?.toString()
    const title = fold(row.title)
    const fields = { tipas: fold(singular[row.kind]), metai: year, vieta: fold(row.place), ...extra }
    groups[row.kind].push({ row, title, description: fold(description), fields })
  }
  for (const a of catalog.albums) {
    const row: Row = { kind: 'albums', id: a.id, title: a.title, subtitle: songCount(a.songIds.length) }
    add(row, { albumas: fold(a.title) }, a.description)
    for (const id of a.songIds) {
      const list = songAlbums.get(id) ?? []
      list.push(row)
      songAlbums.set(id, list)
    }
  }
  for (const s of catalog.songs) {
    const performer = performers.get(s.performerId)
    const row: Row = {
      kind: 'songs', id: s.id, title: s.title, year: s.recordingYear,
      place: s.recordingPlace, subtitle: performer?.name ?? 'Pateikėjas nepasiekiamas', audio: Boolean(s.audioUrl),
      status: s.publication?.status,
    }
    songRows.set(s.id, row)
    const list = byPerformer.get(s.performerId) ?? []
    list.push(row)
    byPerformer.set(s.performerId, list)
    add(row, {
      pateikėjas: fold(performer?.name), žodžiai: fold(s.lyrics),
      albumas: songAlbums.get(s.id)?.map(a => fold(a.title)).join('\n'),
    })
  }
  for (const p of catalog.performers) {
    add({ kind: 'performers', id: p.id, title: p.name, subtitle: songCount(byPerformer.get(p.id)?.length ?? 0),
      year: p.birthYear, place: p.residence }, { pateikėjas: fold(p.name) })
  }
  function locationsAndYears(rows: Entry[]) {
    const years = new Set<string>()
    const places = new Set<string>()
    for (const { row } of rows) {
      if (row.year) years.add(String(row.year))
      if (row.place) places.add(row.place)
    }
    return { metai: [...years].sort(), vieta: [...places] }
  }
  const names = catalog.performers.map(p => p.name)
  const titles = catalog.albums.map(a => a.title)
  const values = {
    songs: { ...locationsAndYears(groups.songs), pateikėjas: names, albumas: titles },
    performers: { ...locationsAndYears(groups.performers), pateikėjas: names },
    albums: { albumas: titles },
  }
  const personalSongs = catalog.songs.filter(s => s.id < 0)
  const mine = {
    songs: {
      ...locationsAndYears(groups.songs.filter(e => e.row.id < 0)),
      pateikėjas: personalSongs.flatMap(s => performers.get(s.performerId)?.name ?? []),
      albumas: personalSongs.flatMap(s => songAlbums.get(s.id)?.map(a => a.title) ?? []),
    },
    performers: {
      ...locationsAndYears(groups.performers.filter(e => e.row.id < 0)),
      pateikėjas: catalog.performers.filter(p => p.id < 0).map(p => p.name),
    },
    albums: { albumas: catalog.albums.filter(a => a.id < 0).map(a => a.title) },
  }

  function search(query: Query): Results {
    const terms = parse(query.q)
    const phrase = terms.filter(t => !t.field).map(t => t.value).join(' ')
    const hits: { row: Row, rank: number }[] = []
    for (const entry of groups[query.kind]) {
      if (query.scope === 'mine' && entry.row.id > 0) continue
      if (query.scope === 'public' && entry.row.id < 0) continue
      if (query.scope !== 'public' && query.kind === 'songs' && ownPublicSongs.has(entry.row.id)) continue
      const rank = score(entry, terms, phrase)
      if (rank >= 0) hits.push({ row: entry.row, rank })
    }
    if (query.sort === 'name') hits.sort((a, b) => alphabet.compare(a.row.title, b.row.title))
    else if (query.sort === 'year') hits.sort((a, b) => (a.row.year ?? Infinity) - (b.row.year ?? Infinity))
    else if (phrase) hits.sort((a, b) => a.rank - b.rank)
    const size = 20
    const pages = Math.ceil(hits.length / size)
    const page = Math.max(1, Math.min(pages, query.page))
    const rows = hits.slice((page - 1) * size, page * size).map(h => h.row)
    const choices = query.scope === 'mine' ? mine : values
    return { rows, total: hits.length, page, pages, suggestions: suggestions(query.q, query.kind, choices[query.kind]) }
  }

  function detail(kind: Kind, id: number): Detail | undefined {
    if (kind === 'songs') {
      const song = songs.get(id)
      if (song) return { kind, song, performer: performers.get(song.performerId), albums: songAlbums.get(id) ?? [] }
    } else if (kind === 'performers') {
      const performer = performers.get(id)
      if (performer) return { kind, performer, songs: byPerformer.get(id) ?? [] }
    } else {
      const album = albums.get(id)
      if (album) return { kind, album, songs: album.songIds.map(songId => songRows.get(songId) ?? {
        kind: 'songs', id: songId, title: 'Daina nepasiekiama', subtitle: 'Pašalinta iš viešo katalogo',
      }) }
    }
  }
  return { search, detail }
}
