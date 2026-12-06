import { useState } from 'react'
import { Loader2, Lock } from 'lucide-react'

interface Props {
  deviceName?: string
  demo: boolean
  onUnlock: (pin: string) => Promise<string | null>
}

export function PinLock({ deviceName, demo, onUnlock }: Props) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    const err = await onUnlock(pin)
    setBusy(false)
    if (err) { setError(err); setPin('') }
  }

  return (
    <main className="screen center">
      <div className="hero"><Lock size={40} strokeWidth={1.6} /></div>
      <h1>Enter PIN</h1>
      <p className="muted">{deviceName ? `Unlock ${deviceName}` : 'Unlock your device'}</p>
      <form className="card form" onSubmit={submit}>
        <input
          className="pin-input" aria-label="PIN" type="password" inputMode="numeric"
          autoComplete="off" autoFocus maxLength={8} value={pin} placeholder="••••"
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
        {error && <p role="alert" className="error">{error}</p>}
        <button className="btn primary" type="submit" disabled={pin.length < 4 || busy}>
          {busy && <Loader2 className="spin" size={18} />} Unlock
        </button>
      </form>
      {demo && <p className="hint">Demo mode PIN is <strong>1234</strong></p>}
    </main>
  )
}
