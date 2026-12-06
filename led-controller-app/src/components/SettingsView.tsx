import { useState } from 'react'
import { KeyRound, Link2Off, Lock, Moon, Palette, Plug, SlidersHorizontal, Sun, SunMoon } from 'lucide-react'
import { ACCENTS, type IconKey, type Settings, type ThemeMode } from '../lib/settings'
import { ICONS } from './icons'

interface Props {
  settings: Settings
  update: (p: Partial<Settings>) => void
  boardOutputs: number
  deviceLabel: string
  onLock: () => void
  onDisconnect: () => void
  onChangePin: (oldPin: string, newPin: string) => Promise<string | null>
}

const THEMES: { key: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { key: 'auto', label: 'Auto', Icon: SunMoon },
  { key: 'light', label: 'Light', Icon: Sun },
  { key: 'dark', label: 'Dark', Icon: Moon },
]

export function SettingsView({ settings, update, boardOutputs, deviceLabel, onLock, onDisconnect, onChangePin }: Props) {
  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const setName = (i: number, v: string) => {
    const names = [...settings.names] as Settings['names']; names[i] = v; update({ names })
  }
  const setIcon = (i: number, v: IconKey) => {
    const icons = [...settings.icons] as Settings['icons']; icons[i] = v; update({ icons })
  }
  const submitPin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{4,8}$/.test(newPin)) { setPinMsg({ ok: false, text: 'New PIN must be 4 to 8 digits' }); return }
    const err = await onChangePin(oldPin, newPin)
    setPinMsg(err ? { ok: false, text: err } : { ok: true, text: 'PIN changed' })
    setOldPin(''); setNewPin('')
  }

  return (
    <section className="screen">
      <div className="card group">
        <h2><SlidersHorizontal size={18} /> Outputs</h2>
        <p className="muted">How many LEDs / relays to show (your board has {boardOutputs}).</p>
        <div className="segmented" role="radiogroup" aria-label="Number of outputs">
          {([1, 2] as const).map((n) => (
            <button
              key={n} role="radio" aria-checked={settings.outputCount === n}
              className={settings.outputCount === n ? 'active' : ''}
              disabled={n > boardOutputs}
              onClick={() => update({ outputCount: n })}
            >{n}</button>
          ))}
        </div>
        {Array.from({ length: settings.outputCount }, (_, i) => (
          <div className="out-edit" key={i}>
            <input aria-label={`Name of output ${i + 1}`} value={settings.names[i]} maxLength={16}
              onChange={(e) => setName(i, e.target.value)} />
            <div className="icon-pick" role="radiogroup" aria-label={`Icon for output ${i + 1}`}>
              {(Object.keys(ICONS) as IconKey[]).map((k) => {
                const { Icon, label } = ICONS[k]
                return (
                  <button key={k} role="radio" aria-checked={settings.icons[i] === k} aria-label={`${label} icon for output ${i + 1}`}
                    className={settings.icons[i] === k ? 'active' : ''} onClick={() => setIcon(i, k)}>
                    <Icon size={18} />
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="card group">
        <h2><Palette size={18} /> Appearance</h2>
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {THEMES.map(({ key, label, Icon }) => (
            <button key={key} role="radio" aria-checked={settings.theme === key}
              className={settings.theme === key ? 'active' : ''} onClick={() => update({ theme: key })}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
        <div className="swatches" role="radiogroup" aria-label="Accent colour">
          {ACCENTS.map((a) => (
            <button key={a.key} role="radio" aria-checked={settings.accent === a.key} aria-label={a.label}
              title={a.label} className={settings.accent === a.key ? 'active' : ''}
              style={{ background: a.color }} onClick={() => update({ accent: a.key })} />
          ))}
        </div>
      </div>

      <div className="card group">
        <h2><Plug size={18} /> Connection</h2>
        <p className="muted">{deviceLabel}</p>
        <button className="btn ghost" onClick={onDisconnect}><Link2Off size={16} /> Change device / disconnect</button>
      </div>

      <form className="card group" onSubmit={submitPin}>
        <h2><KeyRound size={18} /> Security</h2>
        <input aria-label="Current PIN" type="password" inputMode="numeric" placeholder="Current PIN" maxLength={8}
          value={oldPin} onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))} />
        <input aria-label="New PIN" type="password" inputMode="numeric" placeholder="New PIN (4-8 digits)" maxLength={8}
          value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} />
        {pinMsg && <p role="status" className={pinMsg.ok ? 'ok' : 'error'}>{pinMsg.text}</p>}
        <div className="row">
          <button className="btn primary" type="submit" disabled={!oldPin || !newPin}>Change PIN</button>
          <button className="btn ghost" type="button" onClick={onLock}><Lock size={16} /> Lock now</button>
        </div>
      </form>
    </section>
  )
}
