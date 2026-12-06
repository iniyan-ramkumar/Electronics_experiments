// A software stand-in for the ESP32 firmware. Same REST API, same rules.
// Run:  npm run mock   (listens on :8080, PIN 1234)
import http from 'node:http'
import { randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'

export function startMockDevice({ port = 8080, pin = '1234', outputs = 2, lockMs = 30000 } = {}) {
  let currentPin = pin
  const state = Array.from({ length: outputs }, () => false)
  const tokens = new Set()
  let fails = 0
  let lockedUntil = 0

  const send = (res, code, body) => {
    res.writeHead(code, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Private-Network': 'true',
    })
    res.end(JSON.stringify(body))
  }
  const readBody = (req) =>
    new Promise((resolve) => {
      let s = ''
      req.on('data', (c) => (s += c))
      req.on('end', () => { try { resolve(JSON.parse(s || '{}')) } catch { resolve({}) } })
    })
  const authed = (req) => tokens.has((req.headers.authorization || '').replace('Bearer ', ''))
  const list = () => state.map((on, i) => ({ id: i, state: on }))

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    if (req.method === 'OPTIONS') return send(res, 204, {})
    if (url.pathname === '/api/info' && req.method === 'GET')
      return send(res, 200, { name: 'Mock ESP32', version: '1.0.0', outputs, authRequired: true })

    if (url.pathname === '/api/auth' && req.method === 'POST') {
      if (Date.now() < lockedUntil) return send(res, 429, { error: 'locked', retryInSec: Math.ceil((lockedUntil - Date.now()) / 1000) })
      const body = await readBody(req)
      if (body.pin === currentPin) {
        fails = 0
        const token = randomBytes(8).toString('hex')
        tokens.add(token)
        return send(res, 200, { token })
      }
      if (++fails >= 5) { lockedUntil = Date.now() + lockMs; fails = 0 }
      return send(res, 401, { error: 'bad pin' })
    }

    if (!authed(req)) return send(res, 401, { error: 'unauthorized' })

    if (url.pathname === '/api/outputs' && req.method === 'GET') return send(res, 200, { outputs: list() })
    const m = url.pathname.match(/^\/api\/outputs\/(\d+)$/)
    if (m && req.method === 'POST') {
      const id = Number(m[1])
      if (id >= outputs) return send(res, 404, { error: 'no such output' })
      const body = await readBody(req)
      if (body.state !== 'on' && body.state !== 'off') return send(res, 400, { error: 'state must be on|off' })
      state[id] = body.state === 'on'
      return send(res, 200, { id, state: state[id] })
    }
    if (url.pathname === '/api/pin' && req.method === 'PUT') {
      const body = await readBody(req)
      if (body.oldPin !== currentPin) return send(res, 401, { error: 'bad pin' })
      if (!/^\d{4,8}$/.test(body.newPin || '')) return send(res, 400, { error: 'PIN must be 4-8 digits' })
      currentPin = body.newPin
      tokens.clear()
      return send(res, 200, { ok: true })
    }
    send(res, 404, { error: 'not found' })
  })

  return new Promise((resolve) =>
    server.listen(port, () =>
      resolve({
        port: server.address().port,
        state,
        close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r) }),
      }),
    ),
  )
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const d = await startMockDevice({ port: 8080 })
  console.log(`Mock ESP32 running on http://localhost:${d.port}  (PIN 1234)`)
}
