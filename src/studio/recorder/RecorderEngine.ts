import { appendChunk, CHUNK_MS, createRecording, finalizeRecording } from '../../services/recordingStorage'
import type { RecordingMeta, SceneId } from '../../types/studio'

export type RecorderState = 'idle' | 'recording' | 'paused' | 'stopping'
export interface StartOptions {
  stream: MediaStream
  mimeType: string
  lessonId: string | null
  title: string
  width: number
  height: number
  frameRate: number
  language: string
  scene: SceneId | null
  videoBitsPerSecond?: number
}

/** monotonic clock that excludes paused intervals */
export class PausableClock {
  private startedAt: number | null = null
  private pausedAt: number | null = null
  private pausedTotal = 0
  private now: () => number
  constructor(now: () => number = () => performance.now()) { this.now = now }
  start() { this.startedAt = this.now(); this.pausedTotal = 0; this.pausedAt = null }
  pause() { if (this.pausedAt === null) this.pausedAt = this.now() }
  resume() { if (this.pausedAt !== null) { this.pausedTotal += this.now() - this.pausedAt; this.pausedAt = null } }
  /** elapsed ms of active recording */
  elapsed() { if (this.startedAt === null) return 0; const end = this.pausedAt ?? this.now(); return Math.max(0, end - this.startedAt - this.pausedTotal) }
}

/**
 * Wraps MediaRecorder: chunks are written to IndexedDB as they arrive (incremental storage, crash recovery),
 * pause/resume use the native MediaRecorder API so the file contains no paused footage,
 * and the real duration (pauses excluded) is recorded in the metadata and the WebM header.
 */
export class RecorderEngine {
  state: RecorderState = 'idle'
  meta: RecordingMeta | null = null
  private rec: MediaRecorder | null = null
  private seq = 0
  private writes: Promise<void> = Promise.resolve()
  private clock: PausableClock
  private onChange: () => void
  private onError: (msg: string) => void
  private stopResolve: ((m: RecordingMeta | null) => void) | null = null
  bytes = 0

  constructor(opts: { onChange?: () => void; onError?: (m: string) => void; now?: () => number } = {}) {
    this.onChange = opts.onChange ?? (() => {})
    this.onError = opts.onError ?? ((m) => console.error(m))
    this.clock = new PausableClock(opts.now)
  }

  elapsedMs() { return this.clock.elapsed() }

  async start(o: StartOptions): Promise<RecordingMeta> {
    if (this.state !== 'idle') throw new Error('Já existe uma gravação em andamento')
    const format = o.mimeType.includes('mp4') ? 'mp4' : 'webm'
    this.meta = await createRecording({ lessonId: o.lessonId, title: o.title, requested: `${o.width}x${o.height}`, width: o.width, height: o.height, frameRate: o.frameRate, mimeType: o.mimeType, format, language: o.language, scene: o.scene })
    const rec = new MediaRecorder(o.stream, { mimeType: o.mimeType, videoBitsPerSecond: o.videoBitsPerSecond ?? bitrateFor(o.width, o.frameRate), audioBitsPerSecond: 160_000 })
    this.rec = rec
    this.seq = 0
    this.bytes = 0
    const id = this.meta.id
    rec.ondataavailable = (e) => {
      if (!e.data.size) return
      const seq = this.seq++
      this.bytes += e.data.size
      this.writes = this.writes.then(() => appendChunk(id, seq, e.data)).catch((err) => this.onError('Falha ao salvar trecho da gravação: ' + String(err)))
      this.onChange()
    }
    rec.onerror = (e) => { this.onError('Erro do gravador: ' + String((e as unknown as { error?: Error }).error ?? e)); if (rec.state !== 'inactive') rec.stop() }
    rec.onstop = () => { void this.finish() }
    rec.start(CHUNK_MS)
    this.clock.start()
    this.state = 'recording'
    this.onChange()
    return this.meta
  }

  pause() {
    if (this.state !== 'recording' || !this.rec) return
    this.rec.pause(); this.clock.pause(); this.state = 'paused'; this.onChange()
  }
  resume() {
    if (this.state !== 'paused' || !this.rec) return
    this.rec.resume(); this.clock.resume(); this.state = 'recording'; this.onChange()
  }

  /** stops and finalises: resolves with the stored recording metadata */
  stop(): Promise<RecordingMeta | null> {
    if (!this.rec || this.state === 'idle') return Promise.resolve(null)
    if (this.state === 'stopping') return new Promise((r) => { const prev = this.stopResolve; this.stopResolve = (m) => { prev?.(m); r(m) } })
    this.clock.pause()
    this.state = 'stopping'
    this.onChange()
    return new Promise((resolve) => {
      this.stopResolve = resolve
      if (this.rec!.state !== 'inactive') this.rec!.stop()
      else void this.finish()
    })
  }

  /** stop and discard the take */
  async cancel(): Promise<void> {
    const m = await this.stop()
    if (m) { const { deleteRecording } = await import('../../services/recordingStorage'); await deleteRecording(m.id) }
  }

  private async finish() {
    const meta = this.meta
    const duration = this.clock.elapsed() / 1000
    await this.writes
    let result: RecordingMeta | null = null
    try { if (meta) result = await finalizeRecording(meta.id, { duration }) }
    catch (e) { this.onError('Falha ao finalizar gravação: ' + String(e)) }
    this.rec = null
    this.meta = null
    this.state = 'idle'
    this.onChange()
    const r = this.stopResolve
    this.stopResolve = null
    r?.(result)
  }
}

export function bitrateFor(width: number, fps: number): number {
  const base = width >= 3840 ? 35_000_000 : width >= 1920 ? 10_000_000 : 5_000_000
  return Math.round(base * (fps >= 60 ? 1.5 : fps <= 24 ? 0.85 : 1))
}
