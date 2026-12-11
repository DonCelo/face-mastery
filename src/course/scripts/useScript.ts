import { useCallback, useEffect, useRef, useState } from 'react'
import { getScript, saveScript } from '../../services/repository'
import { emit, on } from '../../services/bus'
import type { Language } from '../../types/course'

/** loads a lesson script and autosaves edits (800 ms debounce); `saveNow(true)` creates a history version */
export function useScript(lessonId: string | undefined, language: Language = 'pt-BR') {
  const [content, setContent] = useState('')
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [loaded, setLoaded] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef('')
  const dirty = useRef(false)

  const load = useCallback(async () => {
    if (!lessonId) return
    const s = await getScript(lessonId, language)
    if (dirty.current) return
    latest.current = s?.content ?? ''
    setContent(latest.current); setVersion(s?.version ?? 0); setLoaded(true)
  }, [lessonId, language])
  useEffect(() => { setLoaded(false); dirty.current = false; void load(); return on('scripts', () => { void load() }) }, [load])

  const saveNow = useCallback(async (snapshot = false) => {
    if (!lessonId) return
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    setState('saving')
    try {
      const s = await saveScript(lessonId, language, latest.current, snapshot)
      dirty.current = false
      setVersion(s.version); setState('saved'); emit('scripts')
    } catch (e) { console.error(e); setState('error') }
  }, [lessonId, language])

  const update = useCallback((text: string) => {
    latest.current = text
    dirty.current = true
    setContent(text)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void saveNow(false) }, 800)
  }, [saveNow])

  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); if (dirty.current && lessonId) void saveScript(lessonId, language, latest.current) } }, [lessonId, language])
  return { content, update, saveNow, version, state, loaded }
}
