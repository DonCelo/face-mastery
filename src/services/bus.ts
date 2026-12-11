/** in-app change notifications (and across tabs, e.g. the teleprompter window) */
export type BusTopic = 'recordings' | 'assets' | 'references' | 'presets' | 'scripts'
const target = new EventTarget()
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mastery-face-data') : null
channel?.addEventListener('message', (e) => target.dispatchEvent(new Event(String(e.data))))
export function emit(topic: BusTopic) { target.dispatchEvent(new Event(topic)); channel?.postMessage(topic) }
export function on(topic: BusTopic, fn: () => void) { target.addEventListener(topic, fn); return () => target.removeEventListener(topic, fn) }
