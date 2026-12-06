// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error plain JS module
import { startMockDevice } from '../../tools/mock-esp32.mjs'
import { AuthError, HttpTransport, LockedError, NetworkError, normalizeAddress } from './transport'

// Minimal sessionStorage for node
const store = new Map<string, string>()
;(globalThis as any).sessionStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
}

let dev: Awaited<ReturnType<typeof startMockDevice>>
let addr: string
beforeAll(async () => { dev = await startMockDevice({ port: 0, lockMs: 400 }); addr = `localhost:${dev.port}` })
afterAll(() => dev.close())

describe('normalizeAddress', () => {
  it('adds http and trims', () => {
    expect(normalizeAddress(' labdevice.local/ ')).toBe('http://labdevice.local')
    expect(normalizeAddress('https://x.io')).toBe('https://x.io')
    expect(normalizeAddress('')).toBe('')
  })
})

describe('HttpTransport against the mock ESP32 API', () => {
  it('reads device info without auth', async () => {
    const t = new HttpTransport(addr)
    expect(await t.info()).toMatchObject({ outputs: 2, authRequired: true })
  })

  it('rejects protected calls without a session', async () => {
    store.clear()
    const t = new HttpTransport(addr)
    await expect(t.getOutputs()).rejects.toBeInstanceOf(AuthError)
    await expect(t.setOutput(0, true)).rejects.toBeInstanceOf(AuthError)
  })

  it('rejects a wrong PIN and accepts the right one', async () => {
    const t = new HttpTransport(addr)
    await expect(t.login('0000')).rejects.toBeInstanceOf(AuthError)
    await t.login('1234')
    expect(t.hasSession()).toBe(true)
  })

  it('toggles outputs independently and reports real state', async () => {
    const t = new HttpTransport(addr)
    await t.login('1234')
    expect(await t.getOutputs()).toEqual([{ id: 0, state: false }, { id: 1, state: false }])
    await t.setOutput(0, true)
    expect(dev.state).toEqual([true, false]) // hardware state changed
    await t.setOutput(1, true)
    await t.setOutput(0, false)
    expect(await t.getOutputs()).toEqual([{ id: 0, state: false }, { id: 1, state: true }])
  })

  it('persists the session across instances (page reload)', async () => {
    const t2 = new HttpTransport(addr)
    expect(t2.hasSession()).toBe(true)
    expect((await t2.getOutputs())[1].state).toBe(true)
  })

  it('errors on an unknown output', async () => {
    const t = new HttpTransport(addr)
    await expect(t.setOutput(5, true)).rejects.toThrow(/no such output/)
  })

  it('locks out after 5 wrong PINs', async () => {
    const t = new HttpTransport(addr)
    for (let i = 0; i < 5; i++) await t.login('9999').catch(() => {})
    await expect(t.login('1234')).rejects.toBeInstanceOf(LockedError)
    await new Promise((r) => setTimeout(r, 450))
    await t.login('1234')
  })

  it('changes PIN: old PIN stops working, sessions are revoked', async () => {
    const t = new HttpTransport(addr)
    await t.login('1234')
    await expect(t.changePin('0000', '5678')).rejects.toBeInstanceOf(AuthError)
    await expect(t.changePin('1234', '12')).rejects.toThrow(/4-8 digits/)
    await t.changePin('1234', '5678')
    expect(t.hasSession()).toBe(false)
    await expect(t.login('1234')).rejects.toBeInstanceOf(AuthError)
    await t.login('5678')
  })

  it('reports a network error when the device is unreachable', async () => {
    const t = new HttpTransport('localhost:1', 800)
    await expect(t.info()).rejects.toBeInstanceOf(NetworkError)
  })
})
