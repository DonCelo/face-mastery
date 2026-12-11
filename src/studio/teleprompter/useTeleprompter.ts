import { useCallback, useEffect, useRef, useState } from 'react'
import { prompterChannel, type PrompterMsg } from './channel'

export interface PrompterPrefs { speed: number; fontSize: number; lineHeight: number; mirror: boolean; highlight: boolean; sync: boolean; margin: number }
const KEY = 'mastery-face:prompter'
export const DEFAULT_PREFS: PrompterPrefs = { speed: 40, fontSize: 44, lineHeight: 1.5, mirror: false, highlight: true, sync: true, margin: 10 }
const loadPrefs = (): PrompterPrefs => { try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULT_PREFS } }

/** auto-scroll engine: speed in px/s at 1×; follows recording state when sync is on */
export function useTeleprompter(scroller: React.RefObject<HTMLElement | null>) {
  const [prefs, setPrefsState] = useState<PrompterPrefs>(loadPrefs)
  const [playing, setPlaying] = useState(false)
  const pos = useRef(0)
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const setPrefs = useCallback((p: Partial<PrompterPrefs>) => setPrefsState((cur) => { const n = { ...cur, ...p }; localStorage.setItem(KEY, JSON.stringify(n)); return n }), [])

  useEffect(() => {
    if (!playing) return
    let raf = 0, last = performance.now()
    pos.current = scroller.current?.scrollTop ?? 0
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick)
      const el = scroller.current
      if (!el) return
      const dt = (t - last) / 1000
      last = t
      // if the user scrolled manually, continue from there
      if (Math.abs(el.scrollTop - pos.current) > 4) pos.current = el.scrollTop
      pos.current += prefsRef.current.speed * dt
      el.scrollTop = pos.current
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) setPlaying(false)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, scroller])

  useEffect(() => {
    const ch = prompterChannel()
    if (!ch) return
    ch.onmessage = (e: MessageEvent<PrompterMsg>) => {
      const m = e.data
      if (m.type === 'recording' && prefsRef.current.sync) {
        if (m.state === 'recording') setPlaying(true)
        if (m.state === 'paused' || m.state === 'idle' || m.state === 'stopping') setPlaying(false)
      }
      if (m.type === 'control') {
        if (m.action === 'play') setPlaying(true)
        if (m.action === 'pause') setPlaying(false)
        if (m.action === 'toggle') setPlaying((p) => !p)
        if (m.action === 'restart' && scroller.current) { scroller.current.scrollTop = 0; pos.current = 0 }
      }
    }
    return () => ch.close()
  }, [scroller])

  const restart = useCallback(() => { if (scroller.current) scroller.current.scrollTop = 0; pos.current = 0 }, [scroller])
  return { prefs, setPrefs, playing, setPlaying, toggle: () => setPlaying((p) => !p), restart }
}
