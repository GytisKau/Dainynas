import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { testApi, testAdminRace } from './test-api.mjs'

// A separate database, signing key and port for every integration run.
const name = 'test_' + randomUUID().replaceAll('-', '')
const postgres = (...args) => execFileSync('docker',
  ['compose', '-f', 'compose.accounts.yml', 'exec', '-T', 'db', ...args], { stdio: 'inherit' })
const dll = 'src/Dainynas.Server/bin/Release/net10.0/Dainynas.Server.dll'
const env = {
  ...process.env,
  Catalog__Directory: mkdtempSync(join(tmpdir(), 'dainynas-public-')),
  ConnectionStrings__Catalog: 'Host=127.0.0.1;Port=55433;Database=' + name + '_catalog;Username=accounts;Password=local-accounts',
  ConnectionStrings__Accounts: 'Host=127.0.0.1;Port=55433;Database=' + name + ';Username=accounts;Password=local-accounts',
  Jwt__Key: randomBytes(32).toString('base64'),
  ASPNETCORE_URLS: 'http://127.0.0.1:0',
  Logging__LogLevel__Default: 'Warning',
  'Logging__LogLevel__Microsoft.Hosting.Lifetime': 'Information',
}
const credentials = { ADMIN_EMAIL: 'admin@example.test', ADMIN_PASSWORD: randomUUID(),
  REVIEWER_EMAIL: 'reviewer@example.test', REVIEWER_PASSWORD: randomUUID() }
postgres('createdb', '-U', 'accounts', name)
let server
try {
  postgres('createdb', '-U', 'accounts', name + '_catalog')
  execFileSync('dotnet', ['run', '--project', 'src/Dainynas.Catalog', '-c', 'Release', '--', env.Catalog__Directory], {
    stdio: 'inherit', env: { ...env, CATALOG_CONNECTION: env.ConnectionStrings__Catalog },
  })
  // Simulate upgrading a catalog initialized by the earlier CLI in this disposable database.
  postgres('psql', '-U', 'accounts', '-d', name + '_catalog', '-v', 'ON_ERROR_STOP=1', '-c',
    'ALTER TABLE "PublicationReceipts" RENAME TO "UnusedTestReceipts"')
  execFileSync('dotnet', [dll, 'init-admin'], {
    stdio: 'inherit', env: { ...env, ...credentials },
  })
  server = spawn('dotnet', [dll], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  let output = ''
  server.stdout.on('data', data => { output += data.toString(); process.stdout.write(data) })
  for (let i = 0; i < 100 && !output.includes('Now listening on:') && server.exitCode === null; i++) await sleep(100)
  const url = output.match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/)?.[1]
  assert.ok(url, 'Test server failed to start')
  await testApi(url, credentials, env.Jwt__Key, env.Catalog__Directory,
    sql => postgres('psql', '-U', 'accounts', '-d', name, '-v', 'ON_ERROR_STOP=1', '-c', sql))
  if (!process.argv.includes('--api-only')) {
    const browser = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', 'accounts.spec.mjs',
      ...process.argv.slice(2)], {
      cwd: 'src/pwa', stdio: 'inherit', env: {
        ...process.env, ...credentials, DAINYNAS_SERVER: url, DAINYNAS_ACCOUNT_TESTS: '1',
        DAINYNAS_CATALOG_DIRECTORY: env.Catalog__Directory,
      },
    })
    const [exit] = await once(browser, 'exit')
    assert.equal(exit, 0)
  }
  await testAdminRace(url, credentials)
} finally {
  if (server && server.exitCode === null) {
    const done = once(server, 'exit')
    server.kill()
    await done
  }
  postgres('dropdb', '-U', 'accounts', '--force', name)
  postgres('dropdb', '-U', 'accounts', '--force', '--if-exists', name + '_catalog')
  rmSync(env.Catalog__Directory, { recursive: true, force: true })
}
