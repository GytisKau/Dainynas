import assert from 'node:assert/strict'
import { mkdirSync, rmdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

export async function testPublication({ url, request, author, admin, moderator, login, role, adminEnv, output, sql }) {
  const creds = { email: adminEnv.REVIEWER_EMAIL, password: adminEnv.REVIEWER_PASSWORD }
  const user = await request('auth/register', 201, { body: creds })
  const post = (who, path, body, status = 204) => request(path, status, { token: who.token, method: 'POST', body })
  const load = () => request('me/catalog', 200, author)
  const review = 'moderation/requests'
  const own = 'me/publication-requests/'
  const snapshot = () => {
    const manifest = JSON.parse(readFileSync(join(output, 'latest.json')))
    return JSON.parse(readFileSync(join(output, manifest.revision + '.json')))
  }
  await request(review, 401)
  await request(review, 403, author)
  await request(review, 403, admin)
  await request('me/publication-requests', 403, moderator)
  const proposed = { name: 'Bendra dainininkė', birthYear: 1905 }
  const p = await post(author, 'me/performers', { ...proposed, residence: 'Privatus kaimas',
    photoUrl: 'https://example.test/hidden.jpg' }, 201)
  const performer = { source: 'personal', id: p.id }
  const create = async title => {
    const song = { title, performer }
    const { id } = await post(author, 'me/songs', song, 201)
    const path = 'me/songs/' + id + '/publication-requests'
    const body = { song: { title }, performer, proposed, confirmed: true }
    const submit = (status = 201, extra = {}) => post(author, path, { ...body, ...extra }, status)
    return { id, song, submit }
  }

  const a = await create('Viena daina')
  await a.submit(400, { confirmed: false })
  await a.submit(409, { proposed: { name: 'Svetimas' } })
  const first = await a.submit()
  await a.submit(409)
  await request(own + first.id, 404, user)
  await post(user, own + first.id + '/cancel', undefined, 404)
  await request('me/songs/' + a.id, 409, { token: author.token, method: 'PUT', body: a.song })
  await request('me/songs/' + a.id, 409, { token: author.token, method: 'DELETE' })
  await request('me/performers/' + p.id, 409, { token: author.token, method: 'PUT', body: proposed })
  await post(author, own + first.id + '/cancel')
  await post(moderator, review + '/' + first.id + '/approve', {}, 409)
  const second = await a.submit()
  const details = await request(review + '/' + second.id, 200, moderator)
  assert.equal(details.performer.photoUrl, null)
  assert.equal(details.performer.residence, null)
  assert.equal(details.ownerId, undefined)
  await post(moderator, review + '/' + second.id + '/reject', { note: ' ' }, 400)
  await post(moderator, review + '/' + second.id + '/reject', { note: 'Patikslinkite vietą' })
  const rejected = (await load()).songs[0].publication
  assert.equal(rejected.status, 'Rejected')
  assert.equal(rejected.note, 'Patikslinkite vietą')
  assert.ok(rejected.decidedAt)
  const third = await a.submit()
  const b = await create('Kita daina')
  const fourth = await b.submit()
  assert.equal(snapshot().songs.length, 7)
  const privateSong = await post(user, 'me/songs', { title: 'Savo daina', performer: { source: 'public', id: 1 } }, 201)
  const self = await post(user, 'me/songs/' + privateSong.id + '/publication-requests',
    { song: { title: 'Savo daina' }, performer: { source: 'public', id: 1 }, confirmed: true }, 201)
  await role(user.user.id, 'Moderator', 204)
  const other = await login(creds)
  await post(other, review + '/' + self.id + '/approve', { publicPerformerId: 1 }, 403)
  await post(moderator, review + '/' + self.id + '/reject', { note: 'Atmesta' })

  const waitFor = async (id, condition) => {
    for (let i = 0; i < 80; i++) {
      const result = await request(review + '/' + id, 200, moderator)
      if (condition(result)) return result
      await sleep(150)
    }
    assert.fail('Timed out waiting for publication ' + id)
  }
  const approve = who => fetch(url + '/api/' + review + '/' + third.id + '/approve', {
    method: 'POST', headers: { authorization: 'Bearer ' + who.token, 'X-Dainynas-Request': '1',
      'content-type': 'application/json' }, body: JSON.stringify({ note: 'Tik autoriui' }),
  })
  // Fail after database commit. Use only this test run's private export directory.
  const blocker = join(output, 'latest.json.tmp')
  const before = readdirSync(output).sort()
  console.log('Simulating a denied manifest write. One publication error from the server is expected.')
  mkdirSync(blocker)
  try {
    const results = await Promise.all([approve(moderator), approve(other)])
    assert.deepEqual(results.map(r => r.status).sort(), [204, 409])
    const failure = await waitFor(third.id, r => r.failures === 1)
    assert.ok(failure.nextAttempt)
    assert.equal(failure.request.status, 'Approved')
    assert.equal(snapshot().songs.length, 7)
  } finally { rmdirSync(blocker) }
  assert.deepEqual(readdirSync(output).sort(), before)
  // Simulate exhausted retries without waiting 21 minutes.
  sql('UPDATE "PublicationJobs" SET "NextAttempt" = NULL, "Failures" = 4 WHERE "Id" = ' + third.id)
  await post(moderator, review + '/' + third.id + '/retry')
  const done = r => r.request.status === 'Published'
  await waitFor(third.id, done)
  const next = await request(review + '/' + fourth.id, 200, moderator)
  assert.ok(next.publicPerformerId)
  assert.equal(next.canMatch, false)
  await post(other, review + '/' + fourth.id + '/approve', { publicPerformerId: next.publicPerformerId })
  await waitFor(fourth.id, done)
  const published = snapshot()
  assert.equal(published.songs.length, 9)
  assert.equal(published.performers.length, 6)
  assert.deepEqual(published.songs.slice(-2).map(s => s.performerId), [next.publicPerformerId, next.publicPerformerId])
  assert.doesNotMatch(JSON.stringify(published), /Privatus kaimas|hidden.jpg|Tik autoriui|ownerId|publication/i)
  assert.equal((await load()).songs[0].publication.publicSongId, published.songs[7].id)
  await a.submit(409)
  await request('me/songs/' + a.id, 204, { token: author.token, method: 'DELETE' })
  assert.equal(snapshot().songs.length, 9)

  // An existing public performer can be selected by the submitter or matched by the reviewer.
  const publicRef = { source: 'public', id: 1 }
  const candidate = await post(author, 'me/performers', { name: 'Kitas vardo variantas' }, 201)
  const personalRef = { source: 'personal', id: candidate.id }
  for (const [title, source, target] of [
    ['Viešas pateikėjas', publicRef, publicRef],
    ['Pasirinko savininkas', personalRef, publicRef],
    ['Susiejo moderatorius', personalRef, personalRef],
  ]) {
    const song = await post(author, 'me/songs', { title, performer: source }, 201)
    const match = target === personalRef
    const submission = await post(author, 'me/songs/' + song.id + '/publication-requests', {
      song: { title }, performer: target, confirmed: true, proposed: match ? { name: 'Kitas vardo variantas' } : null,
    }, 201)
    const path = review + '/' + submission.id
    const reviewItem = await request(path, 200, moderator)
    assert.equal(reviewItem.canMatch, match)
    if (!match) {
      assert.equal(reviewItem.performer.name, published.performers[0].name)
      await post(moderator, path + '/approve', { publicPerformerId: 2 }, 409)
    }
    await post(moderator, path + '/approve', match ? { publicPerformerId: 1 } : {})
    await waitFor(submission.id, done)
    const catalog = snapshot()
    assert.equal(catalog.performers.length, published.performers.length)
    assert.equal(catalog.songs.at(-1).title, title)
    assert.equal(catalog.songs.at(-1).performerId, 1)
  }
  console.log('Submission, consent, ownership, shared performer, moderation race, export recovery and privacy passed.')
}
