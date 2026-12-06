/**
 * Transport layer. The UI only talks to the `Transport` interface, so a future
 * cloud/MQTT transport (remote control) can be added without touching any screen.
 */
export interface DeviceInfo {
  name: string
  version: string
  /** Number of physical outputs the board exposes. */
  outputs: number
  authRequired: boolean
}

export interface OutputStatus {
  id: number
  state: boolean
}

export class AuthError extends Error {
  constructor(message = 'Wrong PIN') { super(message); this.name = 'AuthError' }
}
export class LockedError extends Error {
  retryInSec: number
  constructor(retryInSec = 30) { super(`Too many attempts. Try again in ${retryInSec}s`); this.name = 'LockedError'; this.retryInSec = retryInSec }
}
export class NetworkError extends Error {
  constructor(message = 'Cannot reach the device') { super(message); this.name = 'NetworkError' }
}

export interface Transport {
  readonly kind: 'http' | 'demo'
  info(): Promise<DeviceInfo>
  login(pin: string): Promise<void>
  hasSession(): boolean
  logout(): void
  getOutputs(): Promise<OutputStatus[]>
  setOutput(id: number, on: boolean): Promise<OutputStatus>
  changePin(oldPin: string, newPin: string): Promise<void>
}

/** "labdevice.local", "192.168.1.50:80", "http://x" -> "http://x" */
export function normalizeAddress(addr: string): string {
  const a = addr.trim().replace(/\/+$/, '')
  if (!a) return ''
  return /^https?:\/\//i.test(a) ? a : `http://${a}`
}

const tokenKey = (base: string) => `lab.token.${base}`

export class HttpTransport implements Transport {
  readonly kind = 'http' as const
  private base: string
  private token: string | null
  constructor(address: string, private timeoutMs = 4000) {
    this.base = normalizeAddress(address)
    this.token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(tokenKey(this.base)) : null
  }

  private async req<T>(path: string, init: RequestInit = {}): Promise<T> {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs)
    let res: Response
    try {
      res = await fetch(this.base + path, {
        ...init,
        signal: ctl.signal,
        headers: {
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        },
      })
    } catch {
      throw new NetworkError()
    } finally {
      clearTimeout(timer)
    }
    const body = await res.json().catch(() => ({}))
    if (res.status === 429) throw new LockedError(body.retryInSec)
    if (res.status === 401) {
      if (path !== '/api/auth' && path !== '/api/pin') this.logout()
      throw new AuthError()
    }
    if (!res.ok) throw new Error(body.error || `Device error ${res.status}`)
    return body as T
  }

  info() { return this.req<DeviceInfo>('/api/info') }
  hasSession() { return !!this.token }
  logout() {
    this.token = null
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(tokenKey(this.base))
  }
  async login(pin: string) {
    const { token } = await this.req<{ token: string }>('/api/auth', { method: 'POST', body: JSON.stringify({ pin }) })
    this.token = token
    sessionStorage.setItem(tokenKey(this.base), token)
  }
  async getOutputs() { return (await this.req<{ outputs: OutputStatus[] }>('/api/outputs')).outputs }
  setOutput(id: number, on: boolean) {
    return this.req<OutputStatus>(`/api/outputs/${id}`, { method: 'POST', body: JSON.stringify({ state: on ? 'on' : 'off' }) })
  }
  async changePin(oldPin: string, newPin: string) {
    await this.req('/api/pin', { method: 'PUT', body: JSON.stringify({ oldPin, newPin }) })
    this.logout()
  }
}

/** In-memory simulated board so the app can be explored without hardware. */
export class DemoTransport implements Transport {
  readonly kind = 'demo' as const
  private state = [false, false]
  private pin = '1234'
  private authed = false
  constructor(private latencyMs = 120) {}
  private wait() { return new Promise((r) => setTimeout(r, this.latencyMs)) }

  async info() { await this.wait(); return { name: 'Demo Board', version: 'demo', outputs: 2, authRequired: true } }
  hasSession() { return this.authed }
  logout() { this.authed = false }
  async login(pin: string) {
    await this.wait()
    if (pin !== this.pin) throw new AuthError()
    this.authed = true
  }
  async getOutputs() {
    await this.wait()
    if (!this.authed) throw new AuthError()
    return this.state.map((state, id) => ({ id, state }))
  }
  async setOutput(id: number, on: boolean) {
    await this.wait()
    if (!this.authed) throw new AuthError()
    this.state[id] = on
    return { id, state: on }
  }
  async changePin(oldPin: string, newPin: string) {
    await this.wait()
    if (oldPin !== this.pin) throw new AuthError()
    this.pin = newPin
    this.authed = false
  }
}
