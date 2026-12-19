import { execFileSync } from 'node:child_process'

const run = (file, args) => execFileSync(file, args, { stdio: 'inherit' })
const compose = (...args) => run('docker', ['compose', '-f', 'compose.catalog.yml', ...args])

// The local database is only needed while taking the snapshot.
try {
  compose('up', '-d', '--wait', 'db')
  run('dotnet', ['run', '--project', 'src/Dainynas.Catalog', '-c', 'Release', '--', 'src/pwa/public/catalog'])
} finally {
  compose('stop', 'db')
}
