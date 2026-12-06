// Live validation against a real ESP32 running lab_controller.ino
// Usage: node tools/live-test.mjs <ip-or-host> [pin]
const host = process.argv[2]
const pin = process.argv[3] || '1234'
if (!host) { console.error('usage: node tools/live-test.mjs <ip-or-host> [pin]'); process.exit(1) }
const base = `http://${host}`
let pass = 0, fail = 0
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`) }

async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
  const t0 = performance.now()
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(5000),
  })
  const ms = Math.round(performance.now() - t0)
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json, ms, headers: res.headers }
}

const info = await call('/api/info')
check('GET /api/info (public)', info.status === 200 && info.json.authRequired === true, JSON.stringify(info.json))
const n = info.json.outputs

check('CORS header on responses', info.headers.get('access-control-allow-origin') === '*')
const pre = await call('/api/outputs/0', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } })
check('CORS preflight (OPTIONS) -> 204', pre.status === 204 && /authorization/i.test(pre.headers.get('access-control-allow-headers') || ''))

check('Outputs rejected without token', (await call('/api/outputs')).status === 401)
check('Toggle rejected without token', (await call('/api/outputs/0', { method: 'POST', body: { state: 'on' } })).status === 401)
check('Bogus token rejected', (await call('/api/outputs', { token: 'deadbeef' })).status === 401)

const bad = await call('/api/auth', { method: 'POST', body: { pin: '0000' } })
check('Wrong PIN -> 401', bad.status === 401)
const good = await call('/api/auth', { method: 'POST', body: { pin } })
check('Correct PIN -> token', good.status === 200 && /^[0-9a-f]{16}$/.test(good.json.token || ''))
const token = good.json.token
if (!token) { console.log('Cannot continue without a token (is the PIN right?)'); process.exit(1) }

const o = await call('/api/outputs', { token })
check(`GET /api/outputs returns ${n} outputs`, o.status === 200 && o.json.outputs?.length === n, JSON.stringify(o.json.outputs))
check('Outputs are OFF at boot', o.json.outputs.every((x) => x.state === false))

const times = []
for (let id = 0; id < n; id++) {
  const on = await call(`/api/outputs/${id}`, { method: 'POST', body: { state: 'on' }, token }); times.push(on.ms)
  const r1 = await call('/api/outputs', { token })
  check(`Output ${id} ON, read back true, others unchanged`, on.json.state === true && r1.json.outputs.every((x) => (x.id === id ? x.state : !x.state || x.id < id)), `(${on.ms} ms)`)
  await sleep(1200) // watch the LED
  const off = await call(`/api/outputs/${id}`, { method: 'POST', body: { state: 'off' }, token }); times.push(off.ms)
  const r2 = await call('/api/outputs', { token })
  check(`Output ${id} OFF, read back false`, off.json.state === false && r2.json.outputs[id].state === false, `(${off.ms} ms)`)
  await sleep(500)
}
check('Toggle latency < 500 ms (avg)', times.reduce((a, b) => a + b, 0) / times.length < 500, `avg ${Math.round(times.reduce((a, b) => a + b, 0) / times.length)} ms`)

check('Invalid state -> 400', (await call('/api/outputs/0', { method: 'POST', body: { state: 'blink' }, token })).status === 400)
check('Unknown output -> 404', (await call('/api/outputs/9', { method: 'POST', body: { state: 'on' }, token })).status === 404)
check('Weak new PIN rejected -> 400', (await call('/api/pin', { method: 'PUT', body: { oldPin: pin, newPin: '12' }, token })).status === 400)
check('Wrong old PIN rejected -> 401', (await call('/api/pin', { method: 'PUT', body: { oldPin: '0000', newPin: '5678' }, token })).status === 401)

// Rate limiting: 5 wrong PINs lock for 30 s
let last
for (let i = 0; i < 5; i++) last = await call('/api/auth', { method: 'POST', body: { pin: '9999' } })
const locked = await call('/api/auth', { method: 'POST', body: { pin } })
check('Lockout after 5 wrong PINs -> 429', locked.status === 429, JSON.stringify(locked.json))
console.log('...waiting 31s for lockout to expire')
await sleep(31000)
check('Login works again after lockout', (await call('/api/auth', { method: 'POST', body: { pin } })).status === 200)

// Final safety: everything OFF
const t2 = (await call('/api/auth', { method: 'POST', body: { pin } })).json.token
for (let id = 0; id < n; id++) await call(`/api/outputs/${id}`, { method: 'POST', body: { state: 'off' }, token: t2 })
console.log(`\nResult: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
