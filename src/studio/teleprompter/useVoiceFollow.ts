import { useEffect, useRef, useState } from 'react'
import { advanceCursor, tokenizeSpeech, type ScriptWord } from './voiceMatch'

/* minimal typing for the (still prefixed in Chrome) Web Speech API */
interface SRAlternative { transcript: string }
interface SRResult { isFinal: boolean; 0: SRAlternative; length: number }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SRErrorEvent { error: string }
interface SR {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  onresult: ((e: SREvent) => void) | null; onerror: ((e: SRErrorEvent) => void) | null; onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type SRCtor = new () => SR

export function speechRecognitionCtor(): SRCtor | null {
  const w = globalThis as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}
export const voiceFollowSupported = () => speechRecognitionCtor() !== null

export type VoiceStatus = 'off' | 'listening' | 'unsupported' | 'denied' | 'error'

/**
 * Listens to the speaker (in the script's language) and moves `cursor` (index of the next word to read).
 * Runs only while `active`. Chrome's recognizer opens its own microphone stream, separate from
 * the recording's, so the recorded audio is not affected.
 */
export function useVoiceFollow(active: boolean, lang: string, words: ScriptWord[], cursorRef: React.RefObject<number>, onCursor: (c: number) => void) {
  const [status, setStatus] = useState<VoiceStatus>('off')
  const wordsRef = useRef(words)
  wordsRef.current = words
  const onCursorRef = useRef(onCursor)
  onCursorRef.current = onCursor

  useEffect(() => {
    if (!active) { setStatus('off'); return }
    const Ctor = speechRecognitionCtor()
    if (!Ctor) { setStatus('unsupported'); return }
    let stopped = false
    let rec: SR | null = null
    let restartTimer: ReturnType<typeof setTimeout> | undefined
    let heard: string[] = [] // final words of the current recognition session

    const start = () => {
      if (stopped) return
      rec = new Ctor()
      rec.lang = lang
      rec.continuous = true
      rec.interimResults = true
      rec.maxAlternatives = 1
      heard = []
      rec.onresult = (e) => {
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]
          if (r.isFinal) heard.push(...tokenizeSpeech(r[0].transcript))
          else interim += ' ' + r[0].transcript
        }
        if (heard.length > 40) heard = heard.slice(-40)
        const spoken = [...heard, ...tokenizeSpeech(interim)]
        const next = advanceCursor(wordsRef.current, cursorRef.current ?? 0, spoken)
        if (next !== cursorRef.current) onCursorRef.current(next)
      }
      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stopped = true; setStatus('denied') }
        else if (e.error === 'network' || e.error === 'language-not-supported') { stopped = true; setStatus('error') }
        // 'no-speech' and 'aborted' just end the session; onend restarts it
      }
      // Chrome ends continuous recognition after a silence or ~60 s; keep listening while active
      rec.onend = () => { if (!stopped) restartTimer = setTimeout(start, 150) }
      try { rec.start(); setStatus('listening') } catch { stopped = true; setStatus('error') }
    }
    start()
    return () => {
      stopped = true
      clearTimeout(restartTimer)
      if (rec) { rec.onend = null; rec.onresult = null; rec.onerror = null; try { rec.abort() } catch { /* already stopped */ } }
    }
  }, [active, lang, cursorRef])

  return status
}
