import test from 'node:test'
import assert from 'node:assert/strict'
import { configuredApiOrigin, forwardParentCircle, knownApiPath } from '../lib/parentcircle-proxy.mjs'
import { parseParentChatReply } from '../lib/parentchat-reply.mjs'

const railOrigin = 'https://rails-qa.example.com'
const frontendOrigin = 'https://web-qa.example.com'
const setup = (path, body, init = {}) => new Request(frontendOrigin + '/api/v1/' + path, {
  method: 'POST',
  body: JSON.stringify(body),
  headers: { 'Content-Type': 'application/json', authorization: 'Bearer synthetic-fixture', ...init }
})

test('requires a configured server origin; loopback is explicit and local-only', () => {
  assert.equal(configuredApiOrigin(undefined, false), null)
  assert.equal(configuredApiOrigin('http://localhost:3003', false), null)
  assert.equal(configuredApiOrigin('http://127.0.0.1:3003', true), 'http://127.0.0.1:3003')
  assert.equal(configuredApiOrigin(railOrigin, false), railOrigin)
  assert.equal(configuredApiOrigin(railOrigin + '/api/v1', false), null)
})

test('only matches existing ParentCircle endpoint/method pairs', () => {
  assert.equal(knownApiPath(['chat', 'query'], 'POST'), 'chat/query')
  assert.equal(knownApiPath(['chat', 'query'], 'GET'), null)
  assert.equal(knownApiPath(['communities', '7', 'join'], 'POST'), 'communities/7/join')
  assert.equal(knownApiPath(['unmapped'], 'GET'), null)
})

test('missing configuration is unavailable and no request is sent', async () => {
  const fetchImpl = async () => assert.fail('unexpected fetch')
  const reply = await forwardParentCircle(setup('chat/query', { message: 'QA' }), ['chat', 'query'], { origin: null, fetchImpl })
  assert.equal(reply.status, 503)
  assert.match(reply.headers.get('cache-control'), /no-store/)
  const status = await forwardParentCircle(new Request(frontendOrigin + '/api/v1/chat/status'), ['chat', 'status'], { origin: null, fetchImpl })
  assert.deepEqual(await status.json(), { configured: false })
})

test('sends synthetic message to Rails without forwarding cookies; preserves response source', async () => {
  const incoming = setup('chat/query', { message: 'Fictional QA', session_id: 'qa-session' }, { cookie: 'qa_cookie=example' })
  const fixture = { data: { ai_response: 'Fixture reply', response_source: 'openai', response_model: 'gpt-6.2-sol' } }
  const response = await forwardParentCircle(incoming, ['chat', 'query'], {
    origin: railOrigin,
    fetchImpl: async (url, init) => {
      assert.equal(url.href, railOrigin + '/api/v1/chat/query')
      assert.equal(init.headers.get('authorization'), 'Bearer synthetic-fixture')
      assert.equal(init.headers.get('cookie'), null)
      assert.equal(init.redirect, 'error')
      assert.equal(init.cache, 'no-store')
      assert.equal(JSON.parse(init.body).message, 'Fictional QA')
      return Response.json(fixture)
    }
  })
  assert.equal(response.status, 200)
  assert.deepEqual(parseParentChatReply(await response.json()), { text: 'Fixture reply', source: 'openai' })
})

test('keeps unauthorized as 401 and rejects non-JSON upstream responses', async () => {
  const cases = [
    [Response.json({ error: 'fixture-only' }, { status: 401 }), 401],
    [new Response('<html>unavailable</html>'), 502]
  ]
  for (const [upstream, expected] of cases) {
    const reply = await forwardParentCircle(setup('chat/query', { message: 'QA' }), ['chat', 'query'], {
      origin: railOrigin, fetchImpl: async () => upstream
    })
    assert.equal(reply.status, expected)
    assert.equal((await reply.text()).includes('fixture-only'), false)
  }
})

test('fails closed when form origin does not match and does not call upstream', async () => {
  const reply = await forwardParentCircle(setup('chat/query', { message: 'QA' }, { origin: 'https://another.example.com' }), ['chat', 'query'], {
    origin: railOrigin, fetchImpl: async () => assert.fail('unexpected fetch')
  })
  assert.equal(reply.status, 403)
})

test('fallback is labeled and unknown provider-less replies are not placed in transcript', () => {
  assert.deepEqual(parseParentChatReply({ data: { ai_response: 'Template', response_source: 'fallback' } }),
    { text: 'Template', source: 'fallback' })
  assert.equal(parseParentChatReply({ data: { ai_response: 'Legacy' } }), null)
  assert.equal(parseParentChatReply({ data: { ai_response: 'Missing model', response_source: 'openai' } }), null)
  assert.equal(parseParentChatReply({ data: { ai_response: '  ', response_source: 'fallback' } }), null)
})
