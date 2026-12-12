import content from './data/structures.json'
import { STRUCTURES_PT } from './data/structuresPt'
import { useAtlas, type MeshInfo } from './store'
import type { LayerId } from './layers'

const CONTENT = content as Record<string, { name: string; latin?: string; group?: string }>

/** lowercase, no accents, punctuation and hyphens become spaces ("Milo-hióideo" -> "milo hioideo") */
export const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const compact = (s: string) => s.replace(/ /g, '')

/** generic heads stripped so "masseter" ranks "Músculo masseter" as a starts-with match */
const HEAD = /^(musculo|musculos|osso|nervo|arteria|veia|veias|ramo|ramos|glandula|regiao|trigono|seio|ducto|cartilagem)\s+/

export const ptName = (structureId: string) => STRUCTURES_PT[structureId]?.pt ?? CONTENT[structureId]?.name ?? structureId
export const enName = (structureId: string) => CONTENT[structureId]?.name ?? structureId

interface Field { text: string; core: string; weight: number; label: string; synonym: boolean }
const index = new Map<string, Field[]>()
function fieldsFor(id: string): Field[] {
  let f = index.get(id)
  if (f) return f
  const c = CONTENT[id]
  const pt = STRUCTURES_PT[id]
  const raw: [string | undefined, number, boolean][] = [[pt?.pt, 0, false], [c?.name, 1, false], ...(pt?.syn ?? []).map((s) => [s, 1, true] as [string, number, boolean]), [c?.latin, 2, false], [c?.group, 4, false]]
  f = raw.filter((r): r is [string, number, boolean] => !!r[0]).map(([t, weight, synonym]) => { const text = normalize(t); return { text, core: text.replace(HEAD, ''), weight, label: t, synonym } })
  index.set(id, f)
  return f
}

/** 0 = name starts with the query, 1 = every word starts a word, 2 = every word appears somewhere, -1 = no match */
function tier(f: Field, q: string, tokens: string[]): number {
  if (f.text.startsWith(q) || f.core.startsWith(q)) return 0
  const words = f.text.split(' ')
  if (tokens.every((t) => words.some((w) => w.startsWith(t)))) return 1
  if (tokens.every((t) => f.text.includes(t)) || compact(f.text).includes(compact(q))) return 2
  return -1
}

export interface StructureHit {
  structureId: string
  pt: string
  en: string
  latin?: string
  layer: LayerId
  meshIds: string[]
  /** a synonym that matched when the official names did not (e.g. "pé de galinha") */
  via?: string
  score: number
}

/** ranks atlas structures (one hit per structure, both sides together) for a Portuguese or English query */
export function searchStructures(query: string, meshes: MeshInfo[], limit = 12): StructureHit[] {
  const q = normalize(query)
  if (!q) return []
  const tokens = q.split(' ').filter((t) => t.length > 0)
  const byStructure = new Map<string, MeshInfo[]>()
  for (const m of meshes) { const l = byStructure.get(m.structureId); if (l) l.push(m); else byStructure.set(m.structureId, [m]) }
  const hits: StructureHit[] = []
  for (const [sid, ms] of byStructure) {
    let best = Infinity, via: string | undefined
    for (const f of fieldsFor(sid)) {
      const t = tier(f, q, tokens)
      if (t < 0) continue
      const score = t * 10 + f.weight
      if (score < best) { best = score; via = f.synonym ? f.label : undefined }
    }
    if (best === Infinity) continue
    const sides = ms.slice().sort((a, b) => order(a.side) - order(b.side))
    hits.push({ structureId: sid, pt: ptName(sid), en: enName(sid), latin: CONTENT[sid]?.latin, layer: ms[0].layer, meshIds: sides.map((m) => m.id), via, score: best })
  }
  hits.sort((a, b) => a.score - b.score || a.pt.length - b.pt.length || a.pt.localeCompare(b.pt, 'pt'))
  return hits.slice(0, limit)
}
const order = (s: MeshInfo['side']) => (s === 'left' ? 0 : s === 'midline' ? 1 : 2)

/** structure ids whose names / synonyms match, best first (used by the English atlas search) */
export const matchingStructureIds = (query: string, meshes: MeshInfo[]) => searchStructures(query, meshes, 999).map((h) => h.structureId)

export const LAYER_PT: Record<LayerId, string> = { skin: 'Pele', muscles: 'Músculo', eyes: 'Órgão / glândula', vessels: 'Vaso', nerves: 'Nervo', bones: 'Osso', brain: 'Encéfalo' }

/**
 * Shows a structure on the 3D atlas: makes its layer visible, selects it (the recording shows its name),
 * makes both sides glow and flies the camera to it. `isolate` hides everything else.
 */
export function showStructure(hit: Pick<StructureHit, 'meshIds' | 'layer'>, isolate = false) {
  const s = useAtlas.getState()
  const id = hit.meshIds[0]
  if (!id) return
  if (s.expression) s.setExpression(null)
  s.setAutoRotate(false)
  if (isolate) s.isolate(hit.meshIds)
  else {
    if (s.isolated && !hit.meshIds.some((m) => s.isolated!.includes(m))) s.showAll()
    const l = s.layers[hit.layer]
    if (!l.visible || l.opacity < 0.3) s.setOpacity(hit.layer, hit.layer === 'skin' ? 0.6 : 1)
  }
  s.select(id)
  s.setHighlight(hit.meshIds)
  s.focus(id)
}
