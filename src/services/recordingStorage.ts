import { getDB } from './db'
import { fixWebmDuration } from './webmDuration'
import { uid } from '../course/curriculum'
import type { RecordingMeta } from '../types/studio'

/** timeslice used by the recorder; chunk count × this ≈ recovered duration */
export const CHUNK_MS = 1000

export async function createRecording(init: Pick<RecordingMeta, 'lessonId' | 'title' | 'requested' | 'frameRate' | 'mimeType' | 'format' | 'language' | 'scene'> & { width: number; height: number }): Promise<RecordingMeta> {
  const db = await getDB()
  const segs = init.lessonId ? (await db.getAllFromIndex('recordings', 'lessonId', init.lessonId)).length : 0
  const t = new Date().toISOString()
  const meta: RecordingMeta = { id: uid('rec'), duration: 0, size: 0, storageKey: null, thumbnailKey: null, status: 'recording', segment: segs + 1, chapters: [], createdAt: t, updatedAt: t, ...init }
  await db.put('recordings', meta)
  return meta
}

/** called for every MediaRecorder dataavailable event: data is on disk within ~1 s, RAM stays flat */
export async function appendChunk(recordingId: string, seq: number, blob: Blob): Promise<void> {
  await (await getDB()).put('chunks', { recordingId, seq, blob })
}

export async function chunkCount(recordingId: string): Promise<number> {
  return (await getDB()).countFromIndex('chunks', 'recordingId', recordingId)
}

async function assemble(recordingId: string, mimeType: string): Promise<Blob> {
  const db = await getDB()
  const chunks = await db.getAll('chunks', IDBKeyRange.bound([recordingId, 0], [recordingId, Number.MAX_SAFE_INTEGER]))
  chunks.sort((a, b) => a.seq - b.seq)
  return new Blob(chunks.map((c) => c.blob), { type: mimeType })
}

async function dropChunks(recordingId: string) {
  const db = await getDB()
  const tx = db.transaction('chunks', 'readwrite')
  let cur = await tx.store.openCursor(IDBKeyRange.bound([recordingId, 0], [recordingId, Number.MAX_SAFE_INTEGER]))
  while (cur) { await cur.delete(); cur = await cur.continue() }
  await tx.done
}

export async function finalizeRecording(recordingId: string, patch: { duration: number; width?: number; height?: number; status?: RecordingMeta['status'] }): Promise<RecordingMeta> {
  const db = await getDB()
  const meta = await db.get('recordings', recordingId)
  if (!meta) throw new Error('Gravação não encontrada')
  let blob = await assemble(recordingId, meta.mimeType)
  if (!blob.size) {
    const failed = { ...meta, status: 'failed' as const, updatedAt: new Date().toISOString() }
    await db.put('recordings', failed)
    return failed
  }
  blob = await fixWebmDuration(blob, patch.duration * 1000)
  const storageKey = `rec:${recordingId}`
  await db.put('blobs', blob, storageKey)
  await dropChunks(recordingId)
  const next: RecordingMeta = { ...meta, duration: patch.duration, width: patch.width ?? meta.width, height: patch.height ?? meta.height, size: blob.size, storageKey, status: patch.status ?? 'complete', updatedAt: new Date().toISOString() }
  await db.put('recordings', next)
  return next
}

/** recordings left in "recording" state (tab closed / crash) that still have chunks on disk */
export async function findIncomplete(): Promise<RecordingMeta[]> {
  const all = await (await getDB()).getAll('recordings')
  return all.filter((r) => r.status === 'recording')
}

export async function recoverRecording(recordingId: string): Promise<RecordingMeta> {
  const n = await chunkCount(recordingId)
  return finalizeRecording(recordingId, { duration: (n * CHUNK_MS) / 1000, status: 'recovered' })
}

export async function listRecordings(): Promise<RecordingMeta[]> {
  const all = await (await getDB()).getAllFromIndex('recordings', 'createdAt')
  return all.reverse()
}
export async function listLessonRecordings(lessonId: string): Promise<RecordingMeta[]> {
  const all = await (await getDB()).getAllFromIndex('recordings', 'lessonId', lessonId)
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}
export async function getRecording(id: string) { return (await getDB()).get('recordings', id) }
export async function updateRecording(id: string, patch: Partial<RecordingMeta>): Promise<RecordingMeta | undefined> {
  const db = await getDB()
  const m = await db.get('recordings', id)
  if (!m) return undefined
  const next = { ...m, ...patch, id, updatedAt: new Date().toISOString() }
  await db.put('recordings', next)
  return next
}
export async function getBlob(key: string | null): Promise<Blob | undefined> {
  if (!key) return undefined
  return (await getDB()).get('blobs', key)
}
export async function putBlob(key: string, blob: Blob) { await (await getDB()).put('blobs', blob, key) }

export async function deleteRecording(id: string): Promise<void> {
  const db = await getDB()
  const m = await db.get('recordings', id)
  if (!m) return
  if (m.storageKey) await db.delete('blobs', m.storageKey)
  if (m.thumbnailKey) await db.delete('blobs', m.thumbnailKey)
  await dropChunks(id)
  await db.delete('recordings', id)
}

export async function duplicateRecording(id: string): Promise<RecordingMeta | undefined> {
  const db = await getDB()
  const m = await db.get('recordings', id)
  if (!m || !m.storageKey) return undefined
  const blob = await db.get('blobs', m.storageKey)
  if (!blob) return undefined
  const nid = uid('rec')
  const storageKey = `rec:${nid}`
  await db.put('blobs', blob, storageKey)
  let thumbnailKey: string | null = null
  if (m.thumbnailKey) { const th = await db.get('blobs', m.thumbnailKey); if (th) { thumbnailKey = `thumb:${nid}`; await db.put('blobs', th, thumbnailKey) } }
  const t = new Date().toISOString()
  const copy: RecordingMeta = { ...m, id: nid, title: `${m.title} (cópia)`, storageKey, thumbnailKey, createdAt: t, updatedAt: t }
  await db.put('recordings', copy)
  return copy
}

/** total seconds of completed recordings per lesson */
export async function recordedSecondsByLesson(): Promise<Record<string, number>> {
  const all = await (await getDB()).getAll('recordings')
  const out: Record<string, number> = {}
  for (const r of all) if (r.lessonId && (r.status === 'complete' || r.status === 'recovered')) out[r.lessonId] = (out[r.lessonId] ?? 0) + r.duration
  return out
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const safeFileName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'gravacao'

/** reads real dimensions/duration from the stored file and grabs a JPEG thumbnail; never hangs (timeouts) */
export async function probeVideo(blob: Blob, timeoutMs = 8000): Promise<{ width: number; height: number; duration: number; thumbnail: Blob | null }> {
  const url = URL.createObjectURL(blob)
  const v = document.createElement('video')
  const wait = (ev: string, ms: number) => new Promise<boolean>((res) => {
    const t = setTimeout(() => { v.removeEventListener(ev, ok); res(false) }, ms)
    const ok = () => { clearTimeout(t); res(true) }
    v.addEventListener(ev, ok, { once: true })
  })
  try {
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    const meta = wait('loadeddata', timeoutMs)
    v.src = url
    v.load()
    if (!(await meta) && !v.videoWidth) return { width: 0, height: 0, duration: 0, thumbnail: null }
    const duration = Number.isFinite(v.duration) ? v.duration : 0
    const width = v.videoWidth, height = v.videoHeight
    let thumbnail: Blob | null = null
    try {
      const target = Math.min(1, duration ? duration / 2 : 0)
      if (target > 0) { const seeked = wait('seeked', 3000); v.currentTime = target; await seeked }
      const c = document.createElement('canvas')
      c.width = 384; c.height = Math.round((384 * height) / Math.max(1, width)) || 216
      c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
      thumbnail = await new Promise<Blob | null>((res) => { const t = setTimeout(() => res(null), 3000); c.toBlob((b) => { clearTimeout(t); res(b) }, 'image/jpeg', 0.8) })
    } catch { thumbnail = null }
    return { width, height, duration, thumbnail }
  } finally {
    v.removeAttribute('src'); v.load()
    URL.revokeObjectURL(url)
  }
}
