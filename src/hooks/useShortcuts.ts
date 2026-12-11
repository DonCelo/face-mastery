import { useEffect, useRef } from 'react'
import { useSettings, type ShortcutAction } from '../stores/settingsStore'

/** "Alt+Shift+R" style combo for a keyboard event; Mod = Cmd on macOS, Ctrl elsewhere */
export function comboFromEvent(e: Pick<KeyboardEvent, 'key' | 'code' | 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey'>, mac = isMac()): string {
  const parts: string[] = []
  if (mac ? e.metaKey : e.ctrlKey) parts.push('Mod')
  if (mac && e.ctrlKey) parts.push('Ctrl')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')
  // use the physical key for letters/digits so Alt combos work on macOS (Alt+R produces "®")
  let key = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.key
  if (key.length === 1) key = key.toUpperCase()
  if (['Control', 'Meta', 'Alt', 'Shift'].includes(key)) return parts.join('+')
  parts.push(key)
  return parts.join('+')
}
export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

/** shortcuts are ignored while the user types in a field */
export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  if (!el || !el.tagName) return false
  const tag = el.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true
}

export function useShortcuts(handlers: Partial<Record<ShortcutAction, () => void>>, enabled = true) {
  const map = useSettings((s) => s.settings.shortcuts)
  const ref = useRef(handlers)
  useEffect(() => { ref.current = handlers })
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.repeat) return
      const combo = comboFromEvent(e)
      const action = (Object.keys(map) as ShortcutAction[]).find((a) => map[a] === combo)
      const h = action && ref.current[action]
      if (h) { e.preventDefault(); h() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [map, enabled])
}
