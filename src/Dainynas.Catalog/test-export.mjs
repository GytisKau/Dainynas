import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { createHash, randomUUID } from 'node:crypto'

// Run from the repository root with the isolated Compose service up.
const db = 'test_' + randomUUID().replaceAll('-', '')
const output = mkdtempSync(join(tmpdir(), 'dainynas-'))
const postgres = (...args) => execFileSync('docker',
  ['compose', '-f', 'compose.catalog.yml', 'exec', '-T', 'db', ...args], { stdio: 'inherit' })
const sql = command => postgres('psql', '-U', 'catalog', '-d', db, '-v', 'ON_ERROR_STOP=1', '-c', command)
function publish(stdio = 'inherit') {
  execFileSync('dotnet', ['run', '--project', 'src/Dainynas.Catalog', '-c', 'Release', '--', output], {
    stdio,
    env: { ...process.env, CATALOG_CONNECTION: 'Host=127.0.0.1;Port=55432;Database=' + db + ';Username=catalog;Password=local-catalog' },
  })
  const metadata = JSON.parse(readFileSync(join(output, 'latest.json')))
  assert.equal(metadata.url, '/catalog/' + metadata.revision + '.json')
  assert.equal(metadata.schemaVersion, 1)
  const path = join(output, metadata.revision + '.json')
  const bytes = readFileSync(path)
  assert.deepEqual(gunzipSync(readFileSync(path + '.gz')), bytes)
  assert.equal(bytes.length, metadata.size)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), metadata.revision)
  return { metadata, ...JSON.parse(bytes) }
}

postgres('createdb', '-U', 'catalog', db)
try {
  const initial = publish()
  assert.deepEqual([initial.performers.length, initial.songs.length, initial.albums.length], [5, 7, 3])
  assert.deepEqual(publish(), initial)
  assert.deepEqual(initial.albums[0].songIds, [1, 2, 3, 6])
  sql(`UPDATE "Songs" SET "AudioUrl" = 'https://name:secret@example.invalid/audio' WHERE "Id" = 7`)
  assert.throws(() => publish('pipe'), /HTTPS URLs without credentials/)
  assert.deepEqual(JSON.parse(readFileSync(join(output, 'latest.json'))), initial.metadata)
  sql(
    'UPDATE "Performers" SET "Published" = false WHERE "Id" = 4; ' +
    'UPDATE "Songs" SET "Published" = false WHERE "Id" = 7; ' +
    'UPDATE "Tracks" SET "Position" = 3 WHERE "AlbumId" = 2 AND "SongId" = 3; ' +
    'DELETE FROM "Songs" WHERE "Id" = 4;')
  const changed = publish()
  assert.notEqual(changed.metadata.revision, initial.metadata.revision)
  assert.deepEqual(changed.performers.map(p => p.id), [1, 2, 3, 5])
  assert.deepEqual(changed.songs.map(s => s.id), [1, 2, 3, 5])
  assert.deepEqual(changed.albums.map(a => a.id), [2])
  assert.deepEqual(changed.albums[0].songIds, [5, 3])
  assert.equal(JSON.stringify(changed).includes('secret'), false)
  assert.equal(JSON.stringify(changed).includes('"published"'), false)
  assert.deepEqual(readdirSync(output).sort(), [
    changed.metadata.revision + '.json', changed.metadata.revision + '.json.gz', 'latest.json',
  ])
  sql('UPDATE "Albums" SET "Published" = false WHERE "Id" = 2')
  assert.deepEqual(publish().albums, [])
} finally {
  postgres('dropdb', '-U', 'catalog', db)
  rmSync(output, { recursive: true })
}
