import { WifiOff } from 'lucide-react'
import type { Settings } from '../lib/settings'
import { OutputCard } from './OutputCard'

interface Props {
  settings: Settings
  states: boolean[]
  busy: Record<number, boolean>
  online: boolean
  boardOutputs: number
  onToggle: (id: number) => void
}

export function Home({ settings, states, busy, online, boardOutputs, onToggle }: Props) {
  const count = Math.min(settings.outputCount, Math.max(boardOutputs, 1))
  return (
    <section className="screen">
      {!online && (
        <div className="banner" role="status"><WifiOff size={16} /> Device offline. Retrying…</div>
      )}
      <div className="grid">
        {Array.from({ length: count }, (_, i) => (
          <OutputCard
            key={i}
            name={settings.names[i]}
            icon={settings.icons[i]}
            on={!!states[i]}
            busy={!!busy[i]}
            stale={!online}
            onToggle={() => onToggle(i)}
          />
        ))}
      </div>
      <p className="hint">Tip: change how many outputs you see, their names and icons in Settings.</p>
    </section>
  )
}
