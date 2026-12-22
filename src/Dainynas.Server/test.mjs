import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { testApi, testAdminRace } from './test-api.mjs'

// A separate database, signing key and port for every integration run.
const name = 'test_' + randomUUID().replaceAll('-', '')
const postgres = (...args) => execFileSync('docker',
  ['compose', '-f', 'compose.accounts.yml', 'exec', '-T', 'db', ...args], { stdio: 'inherit' })
const dll = 'src/Dainynas.Server/bin/Debug/net10.0/Dainynas.Server.dll'
const env = {
  ...process.env,
  ConnectionStrings__Accounts: 'Host=127.0.0.1;Port=55433;Database=' + name + ';Username=accounts;Password=local-accounts',
  Jwt__Key: randomBytes(32).toString('base64'),
  ASPNETCORE_URLS: 'http://127.0.0.1:0',
  Logging__LogLevel__Default: 'Warning',
  'Logging__LogLevel__Microsoft.Hosting.Lifetime': 'Information',
}
const credentials = { ADMIN_EMAIL: 'admin@example.test', ADMIN_PASSWORD: randomUUID() }
postgres('createdb', '-U', 'accounts', name)
let server
try {
  execFileSync('dotnet', ['run', '--no-build', '--project', 'src/Dainynas.Server', '--', 'init-admin'], {
    stdio: 'inherit', env: { ...env, ...credentials },
  })
  server = spawn('dotnet', [dll], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  let output = ''
  server.stdout.on('data', data => { output += data.toString(); process.stdout.write(data) })
  for (let i = 0; i < 100 && !output.includes('Now listening on:') && server.exitCode === null; i++) await sleep(100)
  const url = output.match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/)?.[1]
  assert.ok(url, 'Test server failed to start')
  await testApi(url, credentials, env.Jwt__Key)
  if (!process.argv.includes('--api-only')) {
    const browser = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', 'accounts.spec.mjs'], {
      cwd: 'src/pwa', stdio: 'inherit', env: {
        ...process.env, ...credentials, DAINYNAS_SERVER: url, DAINYNAS_ACCOUNT_TESTS: '1',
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
}
