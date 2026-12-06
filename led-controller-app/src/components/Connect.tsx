import { useState } from 'react'
import { CircuitBoard, Loader2, PlayCircle, RefreshCw, Wifi } from 'lucide-react'

interface Props {
  address: string
  connecting: boolean
  error: string | null
  onConnect: (address: string) => void
  onDemo: () => void
  onRetry?: () => void
}

export function Connect({ address, connecting, error, onConnect, onDemo, onRetry }: Props) {
  const [value, setValue] = useState(address)
  return (
    <main className="screen center">
      <div className="hero"><CircuitBoard size={44} strokeWidth={1.6} /></div>
      <h1>Home Electronics Lab</h1>
      <p className="muted">Connect to your ESP32 on the same Wi-Fi network.</p>

      <form className="card form" onSubmit={(e) => { e.preventDefault(); onConnect(value.trim()) }}>
        <label htmlFor="addr">Device address</label>
        <div className="input-row">
          <Wifi size={18} />
          <input
            id="addr" value={value} onChange={(e) => setValue(e.target.value)}
            placeholder="labdevice.local or 192.168.1.50"
            autoCapitalize="off" autoCorrect="off" spellCheck={false}
          />
        </div>
        {error && <p role="alert" className="error">{error}. Check the address and Wi-Fi.</p>}
        <button className="btn primary" type="submit" disabled={!value.trim() || connecting}>
          {connecting ? <Loader2 className="spin" size={18} /> : <Wifi size={18} />} Connect
        </button>
        {onRetry && (
          <button type="button" className="btn ghost" onClick={onRetry}><RefreshCw size={16} /> Retry</button>
        )}
      </form>

      <button className="btn ghost" onClick={onDemo}><PlayCircle size={18} /> Try demo mode (no hardware)</button>
    </main>
  )
}
