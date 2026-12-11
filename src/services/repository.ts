/**
 * Data-access layer. Every page goes through these functions instead of touching IndexedDB directly, so a future
 * cloud backend (e.g. Supabase with auth + row-level security) can implement the same interface. The MVP is
 * 100 % local: nothing here performs network requests.
 */
import { getDB } from './db'
import { uid } from '../course/curriculum'
import type { Language, Script, ScriptVersion, ScientificReference } from '../types/course'
import type { AnatomyPreset, AssetMeta, LessonAnnotations, LessonSceneConfig } from '../types/studio'
import { SEED_PRESETS } from '../course/presets/seedPresets'
import { SEED_REFERENCES } from '../course/references/seedReferences'
import { PILOT_SCRIPT } from '../course/scripts/templates'

const now = () => new Date().toISOString()
const MAX_SCRIPT_VERSIONS = 50

/* ---------- scripts (one per lesson × language, with version history) ---------- */
export const scriptId = (lessonId: string, language: Language) => `${lessonId}:${language}`
export async function getScript(lessonId: string, language: Language): Promise<Script | undefined> {
  return (await getDB()).get('scripts', scriptId(lessonId, language))
}
export async function listLessonScripts(lessonId: string): Promise<Script[]> {
  return (await getDB()).getAllFromIndex('scripts', 'lessonId', lessonId)
}
/** saves the script; a history entry is written when `snapshot` is true (manual save) or every 10th autosave */
export async function saveScript(lessonId: string, language: Language, content: string, snapshot = false): Promise<Script> {
  const db = await getDB()
  const id = scriptId(lessonId, language)
  const prev = await db.get('scripts', id)
  if (prev && prev.content === content && !snapshot) return prev
  const version = (prev?.version ?? 0) + 1
  const s: Script = { id, lessonId, language, content, version, updatedAt: now() }
  await db.put('scripts', s)
  if (snapshot || version % 10 === 1) {
    await db.put('scriptVersions', { id: `${id}#${version}`, scriptId: id, version, content, savedAt: s.updatedAt })
    const versions = await db.getAllFromIndex('scriptVersions', 'scriptId', id)
    versions.sort((a, b) => a.version - b.version)
    for (const v of versions.slice(0, Math.max(0, versions.length - MAX_SCRIPT_VERSIONS))) await db.delete('scriptVersions', v.id)
  }
  return s
}
export async function listScriptVersions(lessonId: string, language: Language): Promise<ScriptVersion[]> {
  const v = await (await getDB()).getAllFromIndex('scriptVersions', 'scriptId', scriptId(lessonId, language))
  return v.sort((a, b) => b.version - a.version)
}

/* ---------- scientific references ---------- */
export async function listReferences(): Promise<ScientificReference[]> {
  return (await (await getDB()).getAll('references')).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}
export async function saveReference(r: Partial<ScientificReference> & { title: string }): Promise<ScientificReference> {
  const full: ScientificReference = { id: r.id ?? uid('ref'), lessonIds: [], authors: '', chapter: '', edition: '', year: '', pages: '', source: '', doi: '', pmid: '', url: '', notes: '', kind: 'published', evidence: 'not_rated', verified: false, createdAt: now(), ...r }
  await (await getDB()).put('references', full)
  return full
}
export async function deleteReference(id: string) { await (await getDB()).delete('references', id) }

/* ---------- assets (didactic materials) ---------- */
export async function listAssets(lessonId?: string): Promise<AssetMeta[]> {
  const db = await getDB()
  const all = lessonId ? await db.getAllFromIndex('assets', 'lessonId', lessonId) : await db.getAll('assets')
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
export async function saveAsset(meta: Omit<AssetMeta, 'id' | 'storageKey' | 'createdAt'>, blob: Blob): Promise<AssetMeta> {
  const db = await getDB()
  const id = uid('asset')
  const full: AssetMeta = { ...meta, id, storageKey: `asset:${id}`, createdAt: now() }
  const tx = db.transaction(['assets', 'blobs'], 'readwrite')
  await tx.objectStore('blobs').put(blob, full.storageKey)
  await tx.objectStore('assets').put(full)
  await tx.done
  return full
}
export async function updateAsset(id: string, patch: Partial<AssetMeta>) {
  const db = await getDB()
  const a = await db.get('assets', id)
  if (a) await db.put('assets', { ...a, ...patch, id })
}
export async function deleteAsset(id: string) {
  const db = await getDB()
  const a = await db.get('assets', id)
  if (!a) return
  await db.delete('blobs', a.storageKey)
  await db.delete('assets', id)
}
export async function getAssetBlob(a: AssetMeta) { return (await getDB()).get('blobs', a.storageKey) }

/* ---------- anatomy presets ---------- */
export async function listPresets(lessonId: string): Promise<AnatomyPreset[]> {
  return (await (await getDB()).getAllFromIndex('presets', 'lessonId', lessonId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}
export async function savePreset(p: AnatomyPreset) { await (await getDB()).put('presets', p) }
export async function deletePreset(id: string) { await (await getDB()).delete('presets', id) }

/* ---------- per-lesson scene configuration & 2D annotations ---------- */
export async function getSceneConfig(lessonId: string) { return (await getDB()).get('scenes', lessonId) }
export async function saveSceneConfig(c: LessonSceneConfig) { await (await getDB()).put('scenes', { ...c, updatedAt: now() }) }
export async function getAnnotations(lessonId: string) { return (await getDB()).get('annotations', lessonId) }
export async function saveAnnotations(a: LessonAnnotations) { await (await getDB()).put('annotations', { ...a, updatedAt: now() }) }

/* ---------- first-run seeding (idempotent) ---------- */
export async function seedContent(): Promise<void> {
  const db = await getDB()
  if (await db.get('kv', 'seeded:v1')) return
  for (const p of SEED_PRESETS) if (!(await db.get('presets', p.id))) await db.put('presets', p)
  for (const r of SEED_REFERENCES) if (!(await db.get('references', r.id))) await db.put('references', r)
  if (!(await db.get('scripts', scriptId('l01', 'pt-BR')))) await saveScript('l01', 'pt-BR', PILOT_SCRIPT, true)
  await db.put('kv', true, 'seeded:v1')
}
