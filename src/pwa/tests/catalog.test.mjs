import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, snapshot } from './fixture.mjs'
import { parseCatalog, parseManifest, decodeCatalog } from '../src/catalog.ts'
import { indexCatalog } from '../src/search.ts'
import { parse } from '../src/query.ts'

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

test('only the selected section supplies results, filters, places and years', () => {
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
