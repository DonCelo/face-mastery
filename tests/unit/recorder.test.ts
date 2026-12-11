// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RecorderEngine, PausableClock } from '../../src/studio/recorder/RecorderEngine'
import { resetDB, getDB } from '../../src/services/db'
import { findIncomplete, recoverRecording, createRecording, appendChunk, getBlob, listLessonRecordings, deleteRecording, duplicateRecording, recordedSecondsByLesson } from '../../src/services/recordingStorage'

/** fake MediaRecorder: emits a chunk on each tick(); supports pause/resume/stop like the real API */
class FakeRecorder {
  static instances: FakeRecorder[] = []
  state: 'inactive' | 'recording' | 'paused' = 'inactive'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onerror: ((e: unknown) => void) | null = null
  mimeType: string
  constructor(_s: MediaStream, o: { mimeType: string }) { this.mimeType = o.mimeType; FakeRecorder.instances.push(this) }
  start() { this.state = 'recording' }
  pause() { this.state = 'paused' }
  resume() { this.state = 'recording' }
  tick(bytes = 100) { if (this.state === 'recording') this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)], { type: this.mimeType }) }) }
  stop() { this.tick(10); this.state = 'inactive'; setTimeout(() => this.onstop?.(), 0) }
  static isTypeSupported() { return true }
}

let now = 0
beforeEach(async () => {
  await resetDB()
  FakeRecorder.instances = []
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  now = 0
})
const start = (e: RecorderEngine) => e.start({ stream: {} as MediaStream, mimeType: 'video/mp4', lessonId: 'l01', title: 'Aula 01', width: 1920, height: 1080, frameRate: 30, language: 'pt-BR', scene: 'presenter_anatomy' })

describe('PausableClock', () => {
  it('excludes paused intervals', () => {
    let t = 0
    const c = new PausableClock(() => t)
    c.start(); t = 10_000; c.pause(); t = 25_000; expect(c.elapsed()).toBe(10_000); c.resume(); t = 31_000
    expect(c.elapsed()).toBe(16_000)
  })
})

describe('RecorderEngine (record, pause, resume, stop, persist)', () => {
  it('stores chunks incrementally and finalises with the real duration', async () => {
    const e = new RecorderEngine({ now: () => now })
    const meta = await start(e)
    const r = FakeRecorder.instances[0]
    now = 5000; r.tick(); r.tick()
    await new Promise((res) => setTimeout(res, 10))
    expect(await (await getDB()).countFromIndex('chunks', 'recordingId', meta.id)).toBe(2) // written to disk while recording
    e.pause(); expect(e.state).toBe('paused'); expect(r.state).toBe('paused')
    now = 65_000; r.tick() // ignored while paused
    e.resume(); expect(e.state).toBe('recording')
    now = 75_000; r.tick()
    const done = await e.stop()
    expect(done?.status).toBe('complete')
    expect(done?.duration).toBeCloseTo(15) // 5 s + 10 s, the 60 s pause excluded
    expect(done?.size).toBe(310)
    expect(done?.lessonId).toBe('l01')
    expect(done?.segment).toBe(1)
    expect(await (await getDB()).countFromIndex('chunks', 'recordingId', meta.id)).toBe(0)
    expect((await getBlob(done!.storageKey))?.size).toBe(310)
    expect(e.state).toBe('idle')
  })
  it('numbers multiple segments of the same lesson', async () => {
    for (let i = 0; i < 2; i++) { const e = new RecorderEngine({ now: () => now }); await start(e); FakeRecorder.instances.at(-1)!.tick(); await e.stop() }
    const segs = await listLessonRecordings('l01')
    expect(segs.map((s) => s.segment)).toEqual([1, 2])
    expect((await recordedSecondsByLesson()).l01).toBeGreaterThanOrEqual(0)
  })
  it('cancel discards the take', async () => {
    const e = new RecorderEngine({ now: () => now })
    await start(e); FakeRecorder.instances[0].tick()
    await e.cancel()
    expect(await listLessonRecordings('l01')).toHaveLength(0)
  })
  it('recovers a recording interrupted by a crash', async () => {
    const m = await createRecording({ lessonId: 'l21', title: 'Aula 21', requested: '1920x1080', width: 1920, height: 1080, frameRate: 30, mimeType: 'video/webm', format: 'webm', language: 'pt-BR', scene: null })
    for (let i = 0; i < 3; i++) await appendChunk(m.id, i, new Blob([new Uint8Array(50)]))
    expect((await findIncomplete()).map((x) => x.id)).toEqual([m.id])
    const rec = await recoverRecording(m.id)
    expect(rec).toMatchObject({ status: 'recovered', duration: 3, size: 150 })
    expect(await findIncomplete()).toHaveLength(0)
  })
  it('duplicates and deletes recordings with their files', async () => {
    const e = new RecorderEngine({ now: () => now }); await start(e); FakeRecorder.instances[0].tick(); const m = (await e.stop())!
    const copy = (await duplicateRecording(m.id))!
    expect(copy.storageKey).not.toBe(m.storageKey)
    await deleteRecording(m.id)
    expect(await getBlob(m.storageKey)).toBeUndefined()
    expect(await getBlob(copy.storageKey)).toBeDefined()
  })
})
