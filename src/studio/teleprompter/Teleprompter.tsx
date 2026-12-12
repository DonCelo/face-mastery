import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTeleprompter, type ScrollMode } from './useTeleprompter'
import { useVoiceFollow, voiceFollowSupported, type VoiceStatus } from './useVoiceFollow'
import { buildScriptIndex, firstWordOfLine, normalizeWord, splitLineTokens } from './voiceMatch'
import { isTypingTarget } from '../../hooks/useShortcuts'

const GUIDE = 0.35 // reading guide, fraction of the viewport height from the top

const VOICE_MSG: Record<VoiceStatus, string> = {
  off: '',
  listening: 'Ouvindo sua leitura…',
  unsupported: 'Este navegador não reconhece voz (use o Google Chrome). Rolando em velocidade fixa.',
  denied: 'Microfone bloqueado para o reconhecimento de voz. Rolando em velocidade fixa.',
  error: 'O reconhecimento de voz não está disponível agora (precisa de internet). Rolando em velocidade fixa.',
}

/**
 * Teleprompter view. Rendered only in admin UI / its own window, never on the recording stage.
 * Keyboard: Space play/pause · ↑/↓ speed · +/- font size · Home restart · M mirror.
 */
export default function Teleprompter({ text, compact = false, lang = 'pt-BR' }: { text: string; compact?: boolean; lang?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const words = useMemo(() => buildScriptIndex(text), [text])
  // each line as display tokens; idx = global word index (-1 for bare whitespace/punctuation)
  const lines = useMemo(() => {
    let n = 0
    return text.split('\n').map((l) => splitLineTokens(l).map((tok) => ({ tok, idx: normalizeWord(tok) ? n++ : -1 })))
  }, [text])
  // voice follow: index of the next word to be read, and the scrollTop that puts it on the guide
  const cursorRef = useRef(0)
  const [cursor, setCursorState] = useState(0)
  const voiceActive = useRef(false)
  const voiceTarget = useRef<number | null>(null)
  const setCursor = useCallback((c: number) => {
    cursorRef.current = c
    setCursorState(c)
    const el = box.current
    const span = el?.querySelector<HTMLElement>(`[data-w="${Math.min(c, words.length - 1)}"]`)
    if (el && span) voiceTarget.current = Math.max(0, span.offsetTop - el.clientHeight * GUIDE)
  }, [words.length])
  const onRestart = useCallback(() => { cursorRef.current = 0; setCursorState(0); voiceTarget.current = 0 }, [])
  const { prefs, setPrefs, playing, toggle, restart } = useTeleprompter(box, { active: voiceActive, target: voiceTarget, onRestart })
  const [current, setCurrent] = useState(0)
  const voiceMode = prefs.mode === 'voice'
  const voiceStatus = useVoiceFollow(playing && voiceMode, lang, words, cursorRef, setCursor)
  const voiceFailed = voiceStatus === 'unsupported' || voiceStatus === 'denied' || voiceStatus === 'error'
  const following = voiceMode && !voiceFailed
  voiceActive.current = following

  // a new script starts from the top
  useEffect(() => { onRestart() }, [text, onRestart])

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
  const lineAtGuide = useCallback(() => {
    const el = box.current
    if (!el) return 0
    const guide = el.getBoundingClientRect().top + el.clientHeight * GUIDE
    let idx = 0
    for (const k of Array.from(el.querySelectorAll<HTMLElement>('[data-line]'))) { if (k.getBoundingClientRect().top <= guide) idx = Number(k.dataset.line) }
    return idx
  }, [])
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onScroll = () => setCurrent(lineAtGuide())
    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [text, prefs.fontSize, prefs.lineHeight, lineAtGuide])

  // in voice mode, scrolling by hand tells the follower where you are reading from
  useEffect(() => {
    const el = box.current
    if (!el) return
    let t: ReturnType<typeof setTimeout> | undefined
    const onManual = () => {
      if (!voiceActive.current) return
      voiceTarget.current = null
      clearTimeout(t)
      t = setTimeout(() => setCursor(firstWordOfLine(words, lineAtGuide())), 400)
    }
    el.addEventListener('wheel', onManual, { passive: true })
    el.addEventListener('touchmove', onManual, { passive: true })
    return () => { clearTimeout(t); el.removeEventListener('wheel', onManual); el.removeEventListener('touchmove', onManual) }
  }, [words, lineAtGuide, setCursor])

  // keep the target right when the layout changes (font size, spacing, window size)
  useEffect(() => { if (voiceTarget.current != null) setCursor(cursorRef.current) }, [prefs.fontSize, prefs.lineHeight, prefs.margin, setCursor])


  return (
    <div className="flex h-full min-h-0 flex-col bg-black text-white" data-testid="teleprompter">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#0B1422] p-2 text-xs">
        <button onClick={toggle} className="rounded bg-[#D7B77C] px-3 py-1 font-semibold text-[#0B1422]">{playing ? '❚❚ Pausar' : voiceMode ? '🎙 Seguir voz' : '▶ Rolar'}</button>
        <button onClick={restart} className="rounded border border-white/15 px-2 py-1">⟲ Início</button>
        <label className="flex items-center gap-1" title="Seguir minha voz: o texto avança conforme você lê em voz alta (Google Chrome). O áudio é enviado ao serviço de reconhecimento de voz do navegador; a gravação da aula não é afetada.">Rolagem<select aria-label="Modo de rolagem" className="rounded border border-white/15 bg-[#0B1422] px-1 py-0.5" value={prefs.mode} onChange={(e) => setPrefs({ mode: e.target.value as ScrollMode })}><option value="speed">Velocidade fixa</option><option value="voice">Seguir minha voz{voiceFollowSupported() ? '' : ' (indisponível)'}</option></select></label>
        <label className={`flex items-center gap-1 ${following ? 'opacity-40' : ''}`}>Velocidade<input type="range" min={5} max={300} value={prefs.speed} disabled={following} onChange={(e) => setPrefs({ speed: Number(e.target.value) })} /><span className="w-8 tabular-nums">{prefs.speed}</span></label>
        <label className="flex items-center gap-1">Fonte<input type="range" min={16} max={120} value={prefs.fontSize} onChange={(e) => setPrefs({ fontSize: Number(e.target.value) })} /></label>
        {!compact && <label className="flex items-center gap-1">Espaçamento<input type="range" min={1} max={2.5} step={0.1} value={prefs.lineHeight} onChange={(e) => setPrefs({ lineHeight: Number(e.target.value) })} /></label>}
        {!compact && <label className="flex items-center gap-1">Margem<input type="range" min={0} max={30} value={prefs.margin} onChange={(e) => setPrefs({ margin: Number(e.target.value) })} /></label>}
        <label className="flex items-center gap-1"><input type="checkbox" checked={prefs.mirror} onChange={(e) => setPrefs({ mirror: e.target.checked })} />Espelhar</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={prefs.highlight} onChange={(e) => setPrefs({ highlight: e.target.checked })} />Destacar linha</label>
        <label className="flex items-center gap-1" title="Rola automaticamente ao iniciar a gravação e pausa junto com ela"><input type="checkbox" checked={prefs.sync} onChange={(e) => setPrefs({ sync: e.target.checked })} />Sincronizar com gravação</label>
      </div>
      {voiceMode && voiceStatus !== 'off' && <div data-testid="voice-status" className={`px-2 py-1 text-[11px] ${voiceFailed ? 'bg-amber-900/60 text-amber-100' : 'bg-[#0B1422] text-emerald-300'}`}>{voiceStatus === 'listening' ? '● ' : ''}{VOICE_MSG[voiceStatus]}</div>}
      <div className="relative min-h-0 flex-1">
        <div className="pointer-events-none absolute right-0 left-0 z-10 border-y border-[#D7B77C]/40 bg-[#D7B77C]/[0.07]" style={{ top: `${GUIDE * 100}%`, height: prefs.fontSize * prefs.lineHeight }} />
        <div ref={box} className="scroll-thin absolute inset-0 overflow-y-auto" style={{ transform: prefs.mirror ? 'scaleX(-1)' : undefined }}>
          <div style={{ padding: `35vh ${prefs.margin}% 70vh`, fontSize: prefs.fontSize, lineHeight: prefs.lineHeight }}>
            {lines.map((l, i) => (
              <p key={i} data-line={i} className="m-0 min-h-[1em] whitespace-pre-wrap" style={{ opacity: prefs.highlight ? (i === current ? 1 : 0.45) : 0.95, color: i === current && prefs.highlight ? '#fff' : undefined }}>
                {l.length ? l.map(({ tok, idx }, k) => idx < 0 ? <span key={k}>{tok}</span>
                  // in voice mode, words already read fade so you can see where the follower is
                  : <span key={k} data-w={idx} style={following && playing && idx < cursor ? { opacity: 0.5 } : undefined}>{tok}</span>) : ' '}
              </p>
            ))}
          </div>
        </div>
      </div>
      <div className="bg-[#0B1422] px-2 py-1 text-[10px] text-slate-500">Espaço: rolar/pausar · Rolagem “Seguir minha voz”: o texto acompanha sua leitura · ↑↓ velocidade · +/- fonte · Home: início · M: espelhar. Esta janela nunca entra na gravação por composição.</div>
    </div>
  )
}
