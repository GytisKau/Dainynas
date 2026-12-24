import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { testPublication } from './test-publication.mjs'

export async function testApi(url, adminEnv, signingKey, output, sql) {
  const request = async (path, status, { token, cookie, body, method = body ? 'POST' : 'GET', header = true } = {}) => {
    const response = await fetch(url + '/api/' + path, { method, headers: {
      ...(header && { 'X-Dainynas-Request': '1' }),
      ...(token && { authorization: 'Bearer ' + token }),
      ...(cookie && { cookie }), ...(body && { 'Content-Type': 'application/json' }),
    }, body: JSON.stringify(body) })
    assert.equal(response.status, status, method + ' ' + path + ' returned ' + response.status)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const set = response.headers.get('set-cookie')
    const data = await response.text()
    const result = data && JSON.parse(data)
    if (result?.accessToken) {
      assert.match(set, /httponly/i)
      assert.match(set, /secure/i)
      assert.match(set, /samesite=strict/i)
      assert.match(set, /path=\/api\/auth/i)
      assert.equal(result.refreshToken, undefined)
    }
    return { ...result, token: result?.accessToken, cookie: set?.split(';')[0] }
  }
  const doc = await (await fetch(url + '/openapi/v1.json')).json()
  assert.equal(doc.components.securitySchemes.Bearer.scheme, 'bearer')
  assert.ok(doc.paths['/api/auth/me'].get.security[0].Bearer)
  const login = body => request('auth/login', 200, { body })
  const me = (session, status) => request('auth/me', status, { token: session.token })
  const refresh = (session, status) => request('auth/refresh', status, { cookie: session.cookie, method: 'POST' })
  const admin = await login({ email: adminEnv.ADMIN_EMAIL, password: adminEnv.ADMIN_PASSWORD })
  const credentials = { email: 'member@example.test', password: randomUUID() }
  await request('admin/users', 401)
  await request('auth/register', 400, { body: credentials, header: false })
  await request('auth/register', 400, { body: { ...credentials, password: 'short' } })
  const first = await request('auth/register', 201, { body: { ...credentials, role: 'Admin' } })
  assert.equal(first.user.role, 'User')
  await request('auth/register', 409, { body: { ...credentials, email: credentials.email.toUpperCase() } })
  await request('admin/users', 403, first)
  await request('moderation', 403, first)
  await request('moderation', 403, admin)
  await me(first, 200)
  const author = await testPersonalCatalog(request, first, admin)
  const [header, payload] = first.token.split('.')
  const claims = JSON.parse(Buffer.from(payload, 'base64url'))
  assert.equal(claims.exp - claims.iat, 600)
  for (const change of [{ iss: 'other' }, { aud: 'other' }, { exp: claims.iat - 1 }, { role: 'Admin' }]) {
    const value = header + '.' + Buffer.from(JSON.stringify({ ...claims, ...change })).toString('base64url')
    const signature = createHmac('sha256', Buffer.from(signingKey, 'base64')).update(value).digest('base64url')
    await me({ token: value + '.' + signature }, 401)
  }
  await me({ token: first.token + 'a' }, 401)
  const next = await refresh(first, 200)
  assert.notEqual(next.cookie, first.cookie)
  assert.equal(next.sessionExpiresAt, first.sessionExpiresAt)
  await me(first, 200) // Other tabs may still hold their own JWT.
  await refresh(first, 401)
  await me(next, 401)
  await refresh(next, 401)

  const path = 'admin/users/' + first.user.id
  const post = (action, status = 204) => request(action, status, { ...admin, method: 'POST' })
  const role = (id, value, status) => request('admin/users/' + id + '/role', status,
    { ...admin, method: 'PUT', body: { role: value } })
  await role(admin.user.id, 'User', 403)
  await post('admin/users/' + admin.user.id + '/block', 403)
  await role(first.user.id, 'Root', 400)
  const second = await login(credentials)
  const search = await request('admin/users?email=MEMBER&role=User&isBlocked=false&pageSize=1', 200, admin)
  assert.equal(search.total, 1)
  assert.equal(search.items[0].id, first.user.id)
  await request('admin/users?page=0', 400, admin)
  await request('admin/users?role=unknown', 400, admin)
  await role(first.user.id, 'Moderator', 204)
  await me(second, 401)
  await refresh(second, 401)
  const moderator = await login(credentials)
  await request('moderation', 204, moderator)
  await request('me/catalog', 403, moderator)
  await request('admin/users', 403, moderator)
  await testPublication({ url, request, author, admin, moderator, login, role, adminEnv, output, sql })
  await post(path + '/block')
  await me(moderator, 401)
  await request('auth/login', 401, { body: credentials })
  await post(path + '/unblock')
  const fresh = await login(credentials)
  await post(path + '/revoke-sessions')
  await me(fresh, 401)
  const current = await login(credentials)
  const other = await login(credentials)
  assert.equal((await request(path, 200, admin)).activeSessions, 2)
  await request('auth/change-password', 204, { ...current, body: {
    currentPassword: credentials.password, newPassword: randomUUID(),
  } })
  await me(current, 401)
  await refresh(other, 401)
  const logout = await login({ email: adminEnv.ADMIN_EMAIL, password: adminEnv.ADMIN_PASSWORD })
  await request('auth/logout', 204, { method: 'POST', cookie: logout.cookie })
  await me(logout, 401)
  await refresh(logout, 401)
  await me(admin, 200)
  await request('auth/logout', 204, { method: 'POST', token: admin.token })
  await me(admin, 401)
  await refresh(admin, 401)
  console.log('Account API, JWT validation, rotation and role tests passed.')
}

async function testPersonalCatalog(request, owner, admin) {
  const other = await request('auth/register', 201, { body: { email: 'another@example.test', password: randomUUID() } })
  const save = (path, body, status = 201, session = owner) => request('me/' + path, status,
    { token: session.token, body, method: path.includes('/') ? 'PUT' : 'POST' })
  const remove = (path, status = 204, session = owner) =>
    request('me/' + path, status, { token: session.token, method: 'DELETE' })
  const load = (session = owner) => request('me/catalog', 200, session)
  await request('me/catalog', 401)
  await request('me/catalog', 403, admin)
  await save('performers', { name: 'Test' }, 403, admin)
  for (const photoUrl of ['http://example.test', 'https://user:pass@example.test', 'javascript:void(0)']) {
    await save('performers', { name: 'Test', photoUrl }, 400)
  }
  await save('performers', { name: '  ' }, 400)
  const p = await save('performers', { name: ' Ona ', ownerId: other.user.id, birthYear: 1920 })
  const performer = { source: 'personal', id: p.id }
  const published = { source: 'public', id: 1 }
  const body = { title: 'Daina', performer, audioUrl: 'https://example.test/1.mp3' }
  await save('songs', { title: 'Daina' }, 400)
  await save('songs', { ...body, recordingYear: 5000 }, 400)
  await save('songs', { ...body, performer: { ...published, id: 999999 } }, 400)
  await save('songs', { ...body, performer: { ...published, source: 'unknown' } }, 400)
  await save('songs', body, 400, other)
  const song = await save('songs', body)
  const mine = { source: 'personal', id: song.id }
  const album = { title: 'Rinkinys', songs: [mine, published] }
  await save('albums', album, 400, other)
  await save('albums', { ...album, songs: [mine, mine] }, 400)
  await save('albums', { ...album, songs: [null] }, 400)
  await save('albums', { ...album, songs: [{ ...published, id: 999999 }] }, 400)
  const a = await save('albums', album)
  assert.deepEqual((await load(other)).performers, [])
  assert.deepEqual((await load(other)).songs, [])
  assert.deepEqual((await load(other)).albums, [])
  for (const [path, data] of [['performers/' + p.id, { name: 'Jonas' }], ['songs/' + song.id, body], ['albums/' + a.id, album]]) {
    await save(path, data, 404, other)
    await remove(path, 404, other)
  }
  const before = await load()
  assert.equal(before.performers[0].name, 'Ona')
  assert.deepEqual(before.songs[0].performer, performer)
  assert.deepEqual(before.albums[0].songs, album.songs)
  await remove('performers/' + p.id, 409)
  await remove('songs/' + song.id, 409)
  await save('performers/' + p.id, { name: 'Jonas' }, 200)
  await save('songs/' + song.id, { ...body, performer: published }, 200)
  await save('albums/' + a.id, { ...album, songs: [published, mine] }, 200)
  const after = await load()
  assert.equal(after.performers[0].name, 'Jonas')
  assert.deepEqual(after.songs[0].performer, published)
  assert.deepEqual(after.albums[0].songs, [published, mine])
  await remove('performers/' + p.id)
  await remove('albums/' + a.id)
  assert.equal((await load()).songs.length, 1)
  await remove('songs/' + song.id)
  const empty = await save('albums', { title: 'Tuščias' })
  assert.deepEqual((await load()).albums[0].songs, [])
  await remove('albums/' + empty.id)
  console.log('Personal catalog ownership, validation, references and track ordering passed.')
  return other
}

// Run last so the two admins may try to block each other without affecting browser scenarios.
export async function testAdminRace(url, { ADMIN_EMAIL, ADMIN_PASSWORD }) {
  const post = (path, body, token, method = 'POST') => fetch(url + '/api/' + path, {
    method, headers: {
      'X-Dainynas-Request': '1', 'Content-Type': 'application/json',
      ...(token && { authorization: 'Bearer ' + token }),
    }, body: JSON.stringify(body),
  })
  const login = async credentials => {
    const response = await post('auth/login', credentials)
    assert.equal(response.status, 200)
    return response.json()
  }
  const first = await login({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
  const credentials = { email: 'second-admin@example.test', password: randomUUID() }
  const user = await (await post('auth/register', credentials)).json()
  const change = await post('admin/users/' + user.user.id + '/role', { role: 'Admin' }, first.accessToken, 'PUT')
  assert.equal(change.status, 204)
  const second = await login(credentials)
  const block = (actor, target) => post('admin/users/' + target.user.id + '/block', undefined, actor.accessToken)
  const results = await Promise.all([block(first, second), block(second, first)])
  assert.deepEqual(results.map(r => r.status).sort(), [204, 401])
  console.log('Concurrent blocking preserves an active administrator.')
}
