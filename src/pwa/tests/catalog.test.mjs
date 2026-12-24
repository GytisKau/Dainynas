import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, snapshot } from './fixture.mjs'
import { parseCatalog, parseManifest, decodeCatalog } from '../src/catalog.ts'
import { indexCatalog } from '../src/search.ts'
import { parse } from '../src/query.ts'
import { combined, personalRecords, reference } from '../src/personal.ts'

test('personal links, filters and paging stay distinct when public IDs overlap or disappear', () => {
  const published = catalog(25)
  const data = personalRecords({
    performers: [{ id: 1, name: 'Ieva' }],
    songs: [
      { id: 1, title: 'Vakaras', performer: reference(-1) },
      { id: 2, title: 'Aušra', performer: reference(1) },
    ],
    albums: [{ id: 1, title: 'Mano albumas', songs: [reference(1), reference(-1)] }],
  })
  const index = indexCatalog(combined(published, data))
  const search = (q, scope = 'mine') => index.search({ q, kind: 'songs', scope, page: 1, sort: 'name' })
  assert.equal(search('', 'all').total, 27)
  assert.deepEqual(search('').rows.map(s => s.id), [-2, -1])
  assert.deepEqual(search('albumas:mano').rows.map(s => s.id), [-1])
  assert.deepEqual(search('pateikejas:armonaite').rows.map(s => s.id), [-2])
  assert.equal(index.detail('songs', -1).performer.name, 'Ieva')
  assert.deepEqual(index.detail('albums', -1).songs.map(s => s.id), [1, -1])
  assert.equal(indexCatalog(published).search({ q: 'albumas:mano', kind: 'songs', page: 1, sort: 'name' }).total, 0)
  const missing = indexCatalog(data)
  assert.equal(missing.detail('songs', -2).performer, undefined)
  assert.equal(missing.detail('albums', -1).songs[0].title, 'Daina nepasiekiama')
})

test('a linked original replaces its public copy only in the combined song list', () => {
  const c = catalog()
  c.songs.push({ ...c.songs[0], id: -10, title: 'Mano originalas',
    publication: { status: 'Published', publicSongId: 1 } })
  const index = indexCatalog(c)
  const ids = scope => index.search({ q: '', kind: 'songs', scope, page: 1, sort: 'rank' }).rows.map(row => row.id)
  assert.deepEqual(ids('all'), [2, -10])
  assert.deepEqual(ids('public'), [1, 2])
  assert.deepEqual(ids('mine'), [-10])
  assert.equal(index.detail('songs', 1).song.title, 'Rūta 0')
})

test('validates hash, version, shape, IDs, origin and relationships', async () => {
  const { manifest, body } = snapshot(catalog())
  const bytes = new TextEncoder().encode(body)
  assert.deepEqual(await decodeCatalog(parseManifest(manifest), bytes.buffer), catalog())
  bytes[10] ^= 1
  await assert.rejects(decodeCatalog(manifest, bytes.buffer))
  assert.throws(() => parseManifest({ ...manifest, url: 'https://other.invalid/catalog.json' }))
  for (const mutate of [
    c => c.schemaVersion++, c => c.songs.push(c.songs[0]), c => c.performers.pop(),
    c => c.albums[0].songIds.push(1), c => c.albums[0].songIds.push(9),
    c => c.songs[0].lyrics = 42, c => c.songs[0].audioUrl = 'javascript:void(0)',
    c => c.songs[0].audioUrl = 'https://me:password@archive.invalid/recording',
    c => c.songs[0].ownerId = 11, c => c.comments = [],
  ]) {
    const c = catalog()
    mutate(c)
    assert.throws(() => parseCatalog(c))
  }
})

test('filters, Lithuanian folding, ranking, stable order and paging', () => {
  const c = catalog(25)
  c.songs[1].title = 'Žalia rūta'
  c.songs[2].title = 'Žalia rūta auga'
  const index = indexCatalog(c)
  const run = (q, sort = 'rank', page = 1) =>
    index.search({ q, kind: 'songs', page, sort })
  assert.deepEqual(run('zalia ruta').rows.slice(0, 3).map(s => s.id), [2, 3, 1])
  assert.equal(run('tipas:daina pateikejas:"ona armonaite" vieta:dzukija metai:1961').total, 2)
  assert.equal(run('albumas:"pavasario dainos"').total, 2)
  assert.equal(run('zodziai:"paukstis 23"').total, 1)
  assert.equal(run('zodziai:"rūta auga"').total, 0)
  assert.equal(run('tipas:albumas').total, 0)
  assert.equal(run('', 'rank', 2).rows.length, 5)
  assert.equal(run('', 'year').rows[1].year, 1960)
  assert.equal(run('', 'name').rows[1].title, 'Rūta 3')
  assert.deepEqual(index.detail('albums', 1).songs.map(s => s.id), [2, 1])
  assert.equal(index.detail('performers', 1).songs.length, 25)
  assert.equal(index.detail('songs', 2).albums.length, 1)
  assert.equal(index.detail('songs', 200), undefined)
  assert.equal(parse('pateikėjas:"Ona A')[0].value, 'ona a')
  assert.equal(run('pateikejas:ona').suggestions[0].value, 'pateikėjas:"Ona Armonaitė" ')
})

test('scoped worker queries use the selected section’s results, filters, places and years', () => {
  const c = catalog()
  c.performers[0].birthYear = 1920
  c.performers[0].residence = 'Vilnius'
  const index = indexCatalog(c)
  const run = (kind, q = '') => index.search({ kind, q, page: 1, sort: 'rank' })
  const labels = (kind, q) => run(kind, q).suggestions.map(s => s.label)
  assert.deepEqual(labels('songs'), ['pateikėjas:', 'metai:', 'vieta:', 'albumas:', 'žodžiai:'])
  assert.deepEqual(labels('performers'), ['pateikėjas:', 'metai:', 'vieta:'])
  assert.deepEqual(labels('albums'), ['albumas:'])
  assert.deepEqual(labels('albums', 'pateikėjas:'), [])
  assert.deepEqual(labels('songs', 'tipas:'), [])
  assert.deepEqual(labels('performers', 'metai:'), ['1920'])
  assert.deepEqual(labels('songs', 'vieta:'), ['Dzūkija'])
  for (const kind of ['songs', 'performers', 'albums']) {
    assert.deepEqual(run(kind).rows.map(r => r.kind), c[kind].map(() => kind))
  }
})

test('the same query stays within its section and ranks song matches only once', () => {
  const c = catalog(68)
  c.performers.push({ ...c.performers[0], id: 2, name: 'Mūsų Žalia rūta' })
  c.songs[0].performerId = 2
  c.songs[1].title = 'Žalia rūta pievoje'
  c.songs[2].title = 'Žalia pievoje rūta'
  c.songs[3].recordingPlace = 'Žalia rūta'
  c.albums[0].title = 'Žalia rūta'
  c.albums[0].description = 'Vasaros giesmės'
  c.albums[0].songIds = [32, 33, 64, 65, 68]
  const index = indexCatalog(c)
  const run = (kind, q) => index.search({ q, kind, page: 1, sort: 'rank' })
  for (const [kind, count] of [['songs', 68], ['performers', 1], ['albums', 1]]) {
    const found = run(kind, 'zalia ruta')
    assert.equal(found.total, count)
    assert.ok(found.rows.every(r => r.kind === kind))
  }
  assert.deepEqual(run('songs', 'zalia ruta').rows.slice(0, 4).map(r => r.id), [2, 3, 1, 4])
  assert.equal(run('performers', 'metai:1892 vieta:alytus').total, 2)
  assert.equal(run('albums', 'vasaros giesmes').total, 1)
  assert.equal(run('albums', 'albumas:"zalia ruta"').total, 1)
  assert.deepEqual(run('songs', 'albumas:"zalia ruta"').rows.map(s => s.id), [32, 33, 64, 65, 68])
  assert.equal(run('songs', 'zodziai:"paukstis 67 zalia"').rows[0].id, 68)
})
