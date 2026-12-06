import { useEffect, useState } from 'react'
import { CircuitBoard, Home as HomeIcon, Settings as SettingsIcon } from 'lucide-react'
import { useSettings } from './lib/settings'
import { useDevice } from './lib/useDevice'
import { Connect } from './components/Connect'
import { PinLock } from './components/PinLock'
import { Home } from './components/Home'
import { SettingsView } from './components/SettingsView'

type Tab = 'home' | 'settings'

function useTheme(theme: 'auto' | 'light' | 'dark', accent: string) {
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && !!mq?.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    mq?.addEventListener?.('change', apply)
    return () => mq?.removeEventListener?.('change', apply)
  }, [theme])
  useEffect(() => { document.documentElement.dataset.accent = accent }, [accent])
}

export default function App() {
  const [settings, update] = useSettings()
  const dev = useDevice(settings)
  const [tab, setTab] = useState<Tab>('home')
  useTheme(settings.theme, settings.accent)
  // After locking / reconnecting, always land back on Home
  useEffect(() => { if (dev.phase === 'locked') setTab('home') }, [dev.phase])

  const disconnect = () => { dev.transport?.logout(); update({ mode: 'none' }); setTab('home') }

  if (dev.phase === 'idle' || dev.phase === 'error' || (dev.phase === 'connecting' && !dev.info)) {
    return (
      <Connect
        address={settings.address}
        connecting={dev.phase === 'connecting'}
        error={dev.phase === 'error' ? dev.error : null}
        onConnect={(address) => (address === settings.address && settings.mode === 'device' ? dev.connect() : update({ mode: 'device', address }))}
        onDemo={() => update({ mode: 'demo' })}
        onRetry={dev.phase === 'error' ? dev.connect : undefined}
      />
    )
  }

  if (dev.phase === 'locked') {
    return <PinLock deviceName={dev.info?.name} demo={settings.mode === 'demo'} onUnlock={dev.unlock} />
  }

  const deviceLabel = settings.mode === 'demo'
    ? 'Demo board (simulated)'
    : `${dev.info?.name ?? 'Device'} · ${settings.address}`

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><CircuitBoard size={22} /> <span>{tab === 'home' ? (dev.info?.name ?? 'Lab') : 'Settings'}</span></div>
        <span className={`chip ${dev.online ? 'online' : 'offline'}`} data-testid="status">
          <i /> {dev.online ? (settings.mode === 'demo' ? 'Demo' : 'Online') : 'Offline'}
        </span>
      </header>

      {tab === 'home' ? (
        <Home
          settings={settings} states={dev.states} busy={dev.busy} online={dev.online}
          boardOutputs={dev.info?.outputs ?? 2} onToggle={dev.toggle}
        />
      ) : (
        <SettingsView
          settings={settings} update={update} boardOutputs={dev.info?.outputs ?? 2}
          deviceLabel={deviceLabel} onLock={dev.lock} onDisconnect={disconnect} onChangePin={dev.changePin}
        />
      )}

      <nav className="tabbar" aria-label="Main">
        <button className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')} aria-current={tab === 'home' ? 'page' : undefined}>
          <HomeIcon size={22} /><span>Home</span>
        </button>
        <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')} aria-current={tab === 'settings' ? 'page' : undefined}>
          <SettingsIcon size={22} /><span>Settings</span>
        </button>
      </nav>
    </div>
  )
}
