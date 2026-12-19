import { createHash } from 'node:crypto'

export function catalog(count = 2) {
  return {
    schemaVersion: 1,
    performers: [{ id: 1, name: 'Ona Armonaitė', birthYear: 1892, residence: 'Alytus', photoUrl: null }],
    songs: Array.from({ length: count }, (_, i) => ({
      id: i + 1, title: 'Rūta ' + i, performerId: 1, recordingYear: 1960 + i % 20,
      recordingPlace: 'Dzūkija', audioUrl: null, externalArchiveUrl: null,
      lyrics: ('Žalia rūta, žalioj pievoj, gieda paukštis ' + i + '\n').repeat(18),
    })),
    albums: [{ id: 1, title: 'Pavasario dainos', songIds: [2, 1], description: null }],
  }
}

export function snapshot(data) {
  const body = JSON.stringify(data)
  const revision = createHash('sha256').update(body).digest('hex')
  return {
    body,
    manifest: { schemaVersion: 1, revision, size: Buffer.byteLength(body),
      url: '/catalog/' + revision + '.json', publishedAt: new Date().toISOString() },
  }
}

export async function serve(context, initial) {
  const server = { data: snapshot(initial), requests: [], interrupt: false }
  await context.route('**/catalog/*.json', async route => {
    const path = new URL(route.request().url()).pathname
    server.requests.push(path)
    if (path === '/catalog/latest.json') return route.fulfill({ json: server.data.manifest })
    await server.beforeDownload?.()
    if (path !== server.data.manifest.url || server.interrupt) return route.abort()
    return route.fulfill({ body: server.data.body, contentType: 'application/json' })
  })
  return server
}
