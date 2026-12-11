/** recording ↔ teleprompter sync across windows (BroadcastChannel; same origin only, never leaves the device) */
export type PrompterMsg = { type: 'recording'; state: 'idle' | 'recording' | 'paused' | 'stopping' } | { type: 'lesson'; lessonId: string } | { type: 'control'; action: 'play' | 'pause' | 'toggle' | 'restart' }
export function prompterChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mastery-face-teleprompter') : null
}
