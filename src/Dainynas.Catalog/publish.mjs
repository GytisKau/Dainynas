import { execFileSync } from 'node:child_process'

const run = (file, args) => execFileSync(file, args, { stdio: 'inherit' })
const compose = (...args) => run('docker', ['compose', '-f', 'compose.catalog.yml', ...args])

// Leave the database running if the moderation service was already using it.
const running = execFileSync('docker',
  ['compose', '-f', 'compose.catalog.yml', 'ps', '--services', '--status', 'running'],
  { encoding: 'utf8' }).trim().split(/\s+/).includes('db')
try {
  compose('up', '-d', '--wait', 'db')
  run('dotnet', ['run', '--project', 'src/Dainynas.Catalog', '-c', 'Release', '--', 'src/pwa/public/catalog'])
} finally {
  if (!running) compose('stop', 'db')
}
