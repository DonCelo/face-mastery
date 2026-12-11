import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { CurriculumVersion, Script, ScriptVersion, ScientificReference } from '../types/course'
import type { AssetMeta, RecordingMeta, RecordingChunk, AnatomyPreset, LessonSceneConfig, LessonAnnotations } from '../types/studio'

/**
 * Local-first persistence (IndexedDB). Large binaries (recordings, assets) are stored as Blobs, which Chromium keeps
 * on disk rather than in RAM. Recording chunks are appended every second while recording so that a crash or a
 * closed tab can be recovered (see recordingStorage.ts). OPFS was evaluated; IndexedDB Blob storage gives the same
 * disk-backed behaviour with transactional metadata and works in every target browser, so it is used for the MVP.
 */
export interface MasteryDB extends DBSchema {
  kv: { key: string; value: unknown }
  versions: { key: string; value: CurriculumVersion; indexes: { createdAt: string } }
  scripts: { key: string; value: Script; indexes: { lessonId: string } }
  scriptVersions: { key: string; value: ScriptVersion; indexes: { scriptId: string } }
  references: { key: string; value: ScientificReference }
  assets: { key: string; value: AssetMeta; indexes: { lessonId: string } }
  recordings: { key: string; value: RecordingMeta; indexes: { lessonId: string; createdAt: string } }
  chunks: { key: [string, number]; value: RecordingChunk; indexes: { recordingId: string } }
  blobs: { key: string; value: Blob }
  presets: { key: string; value: AnatomyPreset; indexes: { lessonId: string } }
  scenes: { key: string; value: LessonSceneConfig }
  annotations: { key: string; value: LessonAnnotations }
}

export const DB_NAME = 'mastery-face-studio'
export const DB_VERSION = 1
let dbp: Promise<IDBPDatabase<MasteryDB>> | null = null

export function getDB(): Promise<IDBPDatabase<MasteryDB>> {
  if (!dbp) {
    dbp = openDB<MasteryDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('kv')
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('createdAt', 'createdAt')
        db.createObjectStore('scripts', { keyPath: 'id' }).createIndex('lessonId', 'lessonId')
        db.createObjectStore('scriptVersions', { keyPath: 'id' }).createIndex('scriptId', 'scriptId')
        db.createObjectStore('references', { keyPath: 'id' })
        db.createObjectStore('assets', { keyPath: 'id' }).createIndex('lessonId', 'lessonId')
        const rec = db.createObjectStore('recordings', { keyPath: 'id' })
        rec.createIndex('lessonId', 'lessonId')
        rec.createIndex('createdAt', 'createdAt')
        db.createObjectStore('chunks', { keyPath: ['recordingId', 'seq'] }).createIndex('recordingId', 'recordingId')
        db.createObjectStore('blobs')
        db.createObjectStore('presets', { keyPath: 'id' }).createIndex('lessonId', 'lessonId')
        db.createObjectStore('scenes', { keyPath: 'lessonId' })
        db.createObjectStore('annotations', { keyPath: 'lessonId' })
      },
      blocked() { console.warn('[mastery] database upgrade blocked by another tab') },
    })
  }
  return dbp
}

/** test helper / "delete all local data" */
export async function resetDB(): Promise<void> {
  if (dbp) { (await dbp).close(); dbp = null }
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    req.onblocked = () => resolve()
  })
}

export async function kvGet<T>(key: string): Promise<T | undefined> { return (await (await getDB()).get('kv', key)) as T | undefined }
export async function kvSet(key: string, value: unknown): Promise<void> { await (await getDB()).put('kv', value, key) }

export async function storageEstimate(): Promise<{ usage: number; quota: number; persisted: boolean } | null> {
  if (!navigator.storage?.estimate) return null
  const e = await navigator.storage.estimate()
  const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false
  return { usage: e.usage ?? 0, quota: e.quota ?? 0, persisted }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  const u = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024, i = 0
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${u[i]}`
}
