import { Cpu, Fan, Lamp, Lightbulb, Plug, Zap, type LucideIcon } from 'lucide-react'
import type { IconKey } from '../lib/settings'

export const ICONS: Record<IconKey, { Icon: LucideIcon; label: string }> = {
  bulb: { Icon: Lightbulb, label: 'Bulb' },
  lamp: { Icon: Lamp, label: 'Lamp' },
  fan: { Icon: Fan, label: 'Fan' },
  plug: { Icon: Plug, label: 'Plug' },
  zap: { Icon: Zap, label: 'Zap' },
  cpu: { Icon: Cpu, label: 'Chip' },
}
