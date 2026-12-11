import { useEffect, useRef, useState } from 'react'
import { useTeleprompter } from './useTeleprompter'
import { isTypingTarget } from '../../hooks/useShortcuts'

/**
 * Teleprompter view. Rendered only in admin UI / its own window, never on the recording stage.
 * Keyboard: Space play/pause · ↑/↓ speed · +/- font size · Home restart · M mirror.
 */
export default function Teleprompter({ text, compact = false }: { text: string; compact?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const { prefs, setPrefs, playing, toggle, restart } = useTeleprompter(box)
  const [current, setCurrent] = useState(0)
  const lines = text.split('\n')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.code === 'Space') { e.preventDefault(); toggle() }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setPrefs({ speed: Math.min(300, prefs.speed + 5) }) }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setPrefs({ speed: Math.max(5, prefs.speed - 5) }) }
      else if (e.key === '+' || e.key === '=') setPrefs({ fontSize: Math.min(120, prefs.fontSize + 2) })
      else if (e.key === '-') setPrefs({ fontSize: Math.max(16, prefs.fontSize - 2) })
      else if (e.key === 'Home') restart()
      else if (e.key.toLowerCase() === 'm') setPrefs({ mirror: !prefs.mirror })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prefs, setPrefs, toggle, restart])

  // current line = the one crossing the reading guide (35% from the top)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onScroll = () => {
      const guide = el.getBoundingClientRect().top + el.clientHeight * 0.35
      const kids = Array.from(el.querySelectorAll<HTMLElement>('[data-line]'))
      let idx = 0
      for (const k of kids) { if (k.getBoundingClientRect().top <= guide) idx = Number(k.dataset.line) }
      setCurrent(idx)
    }
    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [text, prefs.fontSize, prefs.lineHeight])

  return (
    <div className="flex h-full min-h-0 flex-col bg-black text-white" data-testid="teleprompter">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#0B1422] p-2 text-xs">
        <button onClick={toggle} className="rounded bg-[#D7B77C] px-3 py-1 font-semibold text-[#0B1422]">{playing ? '❚❚ Pausar' : '▶ Rolar'}</button>
        <button onClick={restart} className="rounded border border-white/15 px-2 py-1">⟲ Início</button>
        <label className="flex items-center gap-1">Velocidade<input type="range" min={5} max={300} value={prefs.speed} onChange={(e) => setPrefs({ speed: Number(e.target.value) })} /><span className="w-8 tabular-nums">{prefs.speed}</span></label>
        <label className="flex items-center gap-1">Fonte<input type="range" min={16} max={120} value={prefs.fontSize} onChange={(e) => setPrefs({ fontSize: Number(e.target.value) })} /></label>
        {!compact && <label className="flex items-center gap-1">Espaçamento<input type="range" min={1} max={2.5} step={0.1} value={prefs.lineHeight} onChange={(e) => setPrefs({ lineHeight: Number(e.target.value) })} /></label>}
        {!compact && <label className="flex items-center gap-1">Margem<input type="range" min={0} max={30} value={prefs.margin} onChange={(e) => setPrefs({ margin: Number(e.target.value) })} /></label>}
        <label className="flex items-center gap-1"><input type="checkbox" checked={prefs.mirror} onChange={(e) => setPrefs({ mirror: e.target.checked })} />Espelhar</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={prefs.highlight} onChange={(e) => setPrefs({ highlight: e.target.checked })} />Destacar linha</label>
        <label className="flex items-center gap-1" title="Rola automaticamente ao iniciar a gravação e pausa junto com ela"><input type="checkbox" checked={prefs.sync} onChange={(e) => setPrefs({ sync: e.target.checked })} />Sincronizar com gravação</label>
      </div>
      <div className="relative min-h-0 flex-1">
        <div className="pointer-events-none absolute right-0 left-0 z-10 border-y border-[#D7B77C]/40 bg-[#D7B77C]/[0.07]" style={{ top: '35%', height: prefs.fontSize * prefs.lineHeight }} />
        <div ref={box} className="scroll-thin absolute inset-0 overflow-y-auto" style={{ transform: prefs.mirror ? 'scaleX(-1)' : undefined }}>
          <div style={{ padding: `35vh ${prefs.margin}% 70vh`, fontSize: prefs.fontSize, lineHeight: prefs.lineHeight }}>
            {lines.map((l, i) => (
              <p key={i} data-line={i} className="m-0 min-h-[1em] whitespace-pre-wrap" style={{ opacity: prefs.highlight ? (i === current ? 1 : 0.45) : 0.95, color: i === current && prefs.highlight ? '#fff' : undefined }}>{l || ' '}</p>
            ))}
          </div>
        </div>
      </div>
      <div className="bg-[#0B1422] px-2 py-1 text-[10px] text-slate-500">Espaço: rolar/pausar · ↑↓ velocidade · +/- fonte · Home: início · M: espelhar. Esta janela nunca entra na gravação por composição.</div>
    </div>
  )
}
