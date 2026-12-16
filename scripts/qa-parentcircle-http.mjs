import assert from 'node:assert/strict'

const [mode, port] = process.argv.slice(2)
assert.ok(['unavailable', 'integrated'].includes(mode))
assert.match(port, /^[0-9]{1,5}$/)
const origin = 'http://127.0.0.1:' + port
const endpoint = (path, init = {}) => fetch(origin + '/api/v1/' + path, { ...init, redirect: 'error', signal: AbortSignal.timeout(30000) })
const post = (path, data, token) => endpoint(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(data)
})

const status = await endpoint('chat/status')
assert.equal(status.status, 200)
assert.deepEqual(await status.json(), { configured: mode === 'integrated' })
if (mode === 'unavailable') {
  const missing = await endpoint('profile')
  assert.equal(missing.status, 503)
  assert.equal(missing.headers.get('cache-control'), 'private, no-store')
  assert.match((await missing.json()).error, /chưa kết nối/)
  console.log('PASS: without backend Next reports unavailable and does not proxy.')
} else {
  assert.equal((await endpoint('profile')).status, 401)
  const noAuth = await post('chat/query', { message: 'Fictional QA unauthenticated', session_id: 'parentcircle-offline-qa' })
  assert.equal(noAuth.status, 401)

  for (const fixture of ['one', 'two']) {
    const email = 'parentcircle-qa-' + fixture + '@example.test'
    const login = await post('login', { email, password: 'local-fixture-only-123' })
    assert.equal(login.status, 200)
    const { token } = await login.json()
    assert.ok(typeof token === 'string' && token.length > 30, 'missing fixture token')
    const profile = await endpoint('profile', { headers: { Authorization: 'Bearer ' + token } })
    assert.equal(profile.status, 200)
    assert.equal((await profile.json()).user.email, email)
    const invalid = await post('chat/query', { message: 'a'.repeat(2001), session_id: 'parentcircle-offline-qa' }, token)
    assert.equal(invalid.status, 422)
    const response = await post('chat/query', {
      message: 'Fictional QA prompt ' + fixture, session_id: 'parentcircle-offline-qa'
    }, token)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    const { data } = await response.json()
    assert.equal(data.response_source, 'fallback')
    assert.equal(data.response_model, null)
    assert.match(data.ai_response, /gợi ý có sẵn/)
  }
  console.log('PASS: both synthetic accounts authenticated and received marked fallback through Next to Rails.')
}
