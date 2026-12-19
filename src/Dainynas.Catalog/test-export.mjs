import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { createHash, randomUUID } from 'node:crypto'

// Run from the repository root with the isolated Compose service up.
const db = 'test_' + randomUUID().replaceAll('-', '')
const output = mkdtempSync(join(tmpdir(), 'dainynas-'))
const postgres = (...args) => execFileSync('docker',
  ['compose', '-f', 'compose.catalog.yml', 'exec', '-T', 'db', ...args], { stdio: 'inherit' })
function publish() {
  execFileSync('dotnet', ['run', '--project', 'src/Dainynas.Catalog', '-c', 'Release', '--', output], {
    stdio: 'inherit',
    env: { ...process.env, CATALOG_CONNECTION: 'Host=127.0.0.1;Port=55432;Database=' + db + ';Username=catalog;Password=local-catalog' },
  })
  const metadata = JSON.parse(readFileSync(join(output, 'latest.json')))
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
  assert.deepEqual(publish(), initial)
  assert.deepEqual(initial.albums[0].songIds, [1, 2, 3, 6])
  postgres('psql', '-U', 'catalog', '-d', db, '-v', 'ON_ERROR_STOP=1', '-c',
    'UPDATE "Performers" SET "Published" = false WHERE "Id" = 4; ' +
    'UPDATE "Songs" SET "Published" = false WHERE "Id" = 7; ' +
    'DELETE FROM "Songs" WHERE "Id" = 4;')
  const changed = publish()
  assert.notEqual(changed.metadata.revision, initial.metadata.revision)
  assert.deepEqual(changed.performers.map(p => p.id), [1, 2, 3, 5])
  assert.deepEqual(changed.songs.map(s => s.id), [1, 2, 3, 5])
  assert.deepEqual(changed.albums.map(a => a.id), [2])
  assert.equal(JSON.stringify(changed).includes('"published"'), false)
} finally {
  postgres('dropdb', '-U', 'catalog', db)
  rmSync(output, { recursive: true })
}
