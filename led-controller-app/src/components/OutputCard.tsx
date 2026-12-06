import type { IconKey } from '../lib/settings'
import { ICONS } from './icons'

interface Props {
  name: string
  icon: IconKey
  on: boolean
  busy: boolean
  stale: boolean
  onToggle: () => void
}

export function OutputCard({ name, icon, on, busy, stale, onToggle }: Props) {
  const { Icon } = ICONS[icon]
  return (
    <div className={`card output ${on ? 'is-on' : ''} ${stale ? 'is-stale' : ''}`}>
      <div className="output-icon"><Icon size={34} strokeWidth={1.8} /></div>
      <div className="output-meta">
        <h3>{name}</h3>
        <p>{on ? 'ON' : 'OFF'}</p>
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-label={name}
        className="switch"
        disabled={busy || stale}
        onClick={onToggle}
      >
        <span className="knob" />
      </button>
    </div>
  )
}
