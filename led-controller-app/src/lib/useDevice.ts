import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AuthError, DemoTransport, HttpTransport, LockedError,
  type DeviceInfo, type Transport,
} from './transport'
import type { Settings } from './settings'

export type Phase = 'idle' | 'connecting' | 'locked' | 'ready' | 'error'

const POLL_MS = 3000

export function useDevice(settings: Pick<Settings, 'mode' | 'address'>) {
  const { mode, address } = settings
  const transport: Transport | null = useMemo(() => {
    if (mode === 'demo') return new DemoTransport()
    if (mode === 'device' && address.trim()) return new HttpTransport(address)
    return null
  }, [mode, address])

  const [phase, setPhase] = useState<Phase>('idle')
  const [info, setInfo] = useState<DeviceInfo | null>(null)
  const [states, setStates] = useState<boolean[]>([])
  const [online, setOnline] = useState(true)
  const [busy, setBusy] = useState<Record<number, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const refresh = useCallback(async (t: Transport) => {
    try {
      const outs = await t.getOutputs()
      if (!alive.current) return
      setStates(outs.map((o) => o.state))
      setOnline(true)
      setPhase('ready')
    } catch (e) {
      if (!alive.current) return
      if (e instanceof AuthError) { setPhase('locked'); return }
      setOnline(false)
    }
  }, [])

  const connect = useCallback(async () => {
    if (!transport) { setPhase('idle'); return }
    setPhase('connecting'); setError(null)
    try {
      const i = await transport.info()
      if (!alive.current) return
      setInfo(i)
      if (i.authRequired && !transport.hasSession()) { setPhase('locked'); return }
      await refresh(transport)
    } catch (e) {
      if (!alive.current) return
      setError(e instanceof Error ? e.message : 'Connection failed')
      setPhase('error')
    }
  }, [transport, refresh])

  useEffect(() => { void connect() }, [connect])

  // Poll so the UI always shows the real state reported by the board.
  useEffect(() => {
    if (phase !== 'ready' || !transport) return
    const id = setInterval(() => void refresh(transport), POLL_MS)
    return () => clearInterval(id)
  }, [phase, transport, refresh])

  const unlock = useCallback(async (pin: string): Promise<string | null> => {
    if (!transport) return 'Not connected'
    try {
      await transport.login(pin)
      await refresh(transport)
      return null
    } catch (e) {
      if (e instanceof AuthError) return 'Wrong PIN'
      if (e instanceof LockedError) return e.message
      return 'Cannot reach the device'
    }
  }, [transport, refresh])

  const toggle = useCallback(async (id: number) => {
    if (!transport || busy[id]) return
    const next = !states[id]
    setBusy((b) => ({ ...b, [id]: true }))
    setStates((s) => s.map((v, i) => (i === id ? next : v))) // optimistic
    try {
      const res = await transport.setOutput(id, next)
      if (alive.current) setStates((s) => s.map((v, i) => (i === id ? res.state : v)))
      setOnline(true)
    } catch (e) {
      if (!alive.current) return
      setStates((s) => s.map((v, i) => (i === id ? !next : v))) // roll back
      if (e instanceof AuthError) setPhase('locked')
      else setOnline(false)
    } finally {
      if (alive.current) setBusy((b) => ({ ...b, [id]: false }))
    }
  }, [transport, states, busy])

  const lock = useCallback(() => { transport?.logout(); setPhase('locked') }, [transport])

  const changePin = useCallback(async (oldPin: string, newPin: string): Promise<string | null> => {
    if (!transport) return 'Not connected'
    try {
      await transport.changePin(oldPin, newPin)
      setPhase('locked')
      return null
    } catch (e) {
      if (e instanceof AuthError) return 'Current PIN is wrong'
      return e instanceof Error ? e.message : 'Could not change PIN'
    }
  }, [transport])

  return { transport, phase, info, states, online, busy, error, connect, unlock, toggle, lock, changePin }
}
