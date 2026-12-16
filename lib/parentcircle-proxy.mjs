const STATIC_ROUTES = Object.freeze({
  login: 'POST', register: 'POST', logout: 'POST',
  'forgot-password': 'POST', 'reset-password': 'POST', 'change-password': 'PUT',
  profile: 'GET PUT DELETE',
  notifications: 'GET', 'notifications/mark_all_as_read': 'PATCH', 'notifications/unread_count': 'GET',
  communities: 'GET POST', posts: 'GET POST', 'posts/my_posts': 'GET',
  'chat/query': 'POST',
  family_events: 'GET POST', tasks: 'GET POST', 'tasks/bulk_update': 'PATCH',
  marketplace_items: 'GET POST', users: 'GET', 'users/me': 'GET PUT',
  dashboard: 'GET', 'dashboard/engagement': 'GET', 'dashboard/stats': 'GET'
})

const RESOURCE_ROUTES = [
  [/^notifications\/\d+$/, 'GET PATCH DELETE'],
  [/^communities\/\d+$/, 'GET PUT DELETE'],
  [/^communities\/\d+\/join$/, 'POST'],
  [/^communities\/\d+\/leave$/, 'DELETE'],
  [/^communities\/\d+\/(members|posts)$/, 'GET'],
  [/^posts\/\d+$/, 'GET PUT DELETE'],
  [/^posts\/\d+\/by_community$/, 'GET'],
  [/^family_events\/\d+$/, 'GET PUT DELETE'],
  [/^tasks\/\d+$/, 'GET PUT DELETE'],
  [/^tasks\/\d+\/toggle_completed$/, 'PATCH'],
  [/^marketplace_items\/\d+$/, 'GET PUT DELETE'],
  [/^users\/\d+$/, 'GET PUT']
]

const LIMIT = 64 * 1024
const RESPONSE_LIMIT = 2 * 1024 * 1024
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const ERROR_TEXT = {
  400: 'Yêu cầu chưa hợp lệ.',
  401: 'Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu.',
  409: 'Dữ liệu đã thay đổi. Vui lòng thử lại.',
  413: 'Yêu cầu quá dài.',
  415: 'Chỉ nhận dữ liệu JSON.',
  422: 'Dữ liệu chưa hợp lệ.',
  429: 'Bạn gửi quá nhanh. Vui lòng đợi rồi thử lại.',
  502: 'Chưa nhận được phản hồi hợp lệ từ ParentCircle.',
  503: 'ParentCircle chưa kết nối được với máy chủ.'
}

/** @param {string[]} segments @param {string} method */
export function knownApiPath(segments, method) {
  if (!segments.length || segments.some(part => !/^[a-z0-9_-]+$/.test(part))) return null
  const path = segments.join('/')
  const fixed = Object.hasOwn(STATIC_ROUTES, path) ? STATIC_ROUTES[path] : undefined
  const methods = fixed ?? RESOURCE_ROUTES.find(([pattern]) => pattern.test(path))?.[1]
  return methods?.split(' ').includes(method) ? path : null
}

/** @param {string | undefined} value @param {boolean} localDevelopment */
export function configuredApiOrigin(value, localDevelopment) {
  if (!value?.trim()) return null
  try {
    const candidate = new URL(value.trim())
    if (candidate.username || candidate.password || candidate.search || candidate.hash || candidate.pathname !== '/') return null
    if (localDevelopment && candidate.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(candidate.hostname)) {
      return candidate.origin
    }
    if (candidate.protocol !== 'https:' ||
        !/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(candidate.hostname) ||
        /(?:^|\.)(?:localhost|local|internal)$/.test(candidate.hostname)) return null
    return candidate.origin
  } catch {
    return null
  }
}

function problem(status) {
  return Response.json({ error: ERROR_TEXT[status] ?? ERROR_TEXT[502] }, { status, headers: PRIVATE_HEADERS })
}

async function boundedText(body, maxBytes) {
  if (!body) return ''
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let total = 0
  let result = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return result + decoder.decode()
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel()
        return null
      }
      result += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}

/**
 * @param {Request} request
 * @param {string[]} segments
 * @param {{ origin: string | null, fetchImpl?: typeof fetch }} options
 */
export async function forwardParentCircle(request, segments, { origin, fetchImpl = fetch }) {
  const browserUrl = new URL(request.url)
  if (request.method === 'GET' && segments.join('/') === 'chat/status') {
    return Response.json({ configured: Boolean(origin) }, { headers: PRIVATE_HEADERS })
  }
  const path = knownApiPath(segments, request.method)
  if (!path) return problem(404)
  if (!origin) return problem(503)

  const sending = request.method !== 'GET'
  const browserOrigin = request.headers.get('origin')
  if (sending && browserOrigin && browserOrigin !== browserUrl.origin) return problem(403)
  const headers = new Headers({ Accept: 'application/json' })
  const authorization = request.headers.get('authorization')
  if (authorization) headers.set('Authorization', authorization)

  let body
  if (sending && request.body) {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return problem(415)
    const size = Number(request.headers.get('content-length'))
    if (size > LIMIT) return problem(413)
    try {
      body = await boundedText(request.body, LIMIT)
      if (body === null) return problem(413)
      JSON.parse(body)
    } catch {
      return problem(400)
    }
    headers.set('Content-Type', 'application/json')
  }

  try {
    const target = new URL('/api/v1/' + path, origin)
    target.search = browserUrl.search
    const upstream = await fetchImpl(target, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(24000)
    })
    if (!upstream.ok) return problem(upstream.status in ERROR_TEXT && upstream.status < 500 ? upstream.status : 502)
    if (upstream.status === 204) return new Response(null, { status: 204, headers: PRIVATE_HEADERS })
    if (!/^application\/json(?:\s*;|$)/i.test(upstream.headers.get('content-type') ?? '')) return problem(502)

    const payload = await boundedText(upstream.body, RESPONSE_LIMIT)
    if (payload === null) return problem(502)
    JSON.parse(payload)
    return new Response(payload, { status: upstream.status, headers: { ...PRIVATE_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } })
  } catch {
    return problem(502)
  }
}
