import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
// @ts-expect-error plain ESM helper without types
import { readGlbJson, anatomyNodes } from '../../scripts/glb-utils.mjs'
import { SEED_PRESETS } from '../../src/course/presets/seedPresets'
import { missingIds } from '../../src/services/atlasPresets'
import structures from '../../src/data/structures.json'
import { ATLAS_CREDIT } from '../../src/studio/compositor/compositor'

type Extras = { anatomyId: string; structureId: string; layer: string; side: string }
const head = readGlbJson('public/models/head.glb') as { version: number; json: { nodes: unknown[]; extensionsUsed: string[] } }
const lite = readGlbJson('public/models/head-lite.glb') as typeof head
const ids = new Set((anatomyNodes(head.json) as Extras[]).map((e) => e.anatomyId))

describe('original atlas models (GLB) are preserved', () => {
  it('both GLB files are valid glTF 2.0 binaries with Draco compression', () => {
    for (const g of [head, lite]) { expect(g.version).toBe(2); expect(g.json.extensionsUsed).toContain('KHR_draco_mesh_compression') }
    expect(existsSync('public/draco/draco_decoder.wasm')).toBe(true)
  })
  it('keep the 327 stable anatomical ids in glTF extras (high and lite identical)', () => {
    expect(ids.size).toBe(327)
    expect(new Set((anatomyNodes(lite.json) as Extras[]).map((e) => e.anatomyId))).toEqual(ids)
    expect(ids.has('nerve.facial_marginal_mandibular_branch.l')).toBe(true)
    expect(ids.has('muscle.platysma.r')).toBe(true)
  })
  it('every structureId has static content (name, latin)', () => {
    const content = structures as Record<string, { name: string }>
    for (const e of anatomyNodes(head.json) as Extras[]) expect(content[e.structureId]?.name, e.structureId).toBeTruthy()
  })
  it('seed presets only reference ids that exist in the atlas', () => {
    for (const p of SEED_PRESETS) expect(missingIds(p, ids), p.name).toEqual([])
    expect(SEED_PRESETS.find((p) => p.lessonId === 'l01')?.name).toBe('Facial Layers')
  })
  it('missingIds reports absent structures instead of inventing them', () => {
    expect(missingIds({ selected: 'smas.superficial', isolated: ['muscle.platysma.l'], hidden: [] }, ids)).toEqual(['smas.superficial'])
  })
})

describe('licences and credits', () => {
  it('model attribution file keeps Z-Anatomy, BodyParts3D and CC BY-SA 4.0', () => {
    const t = readFileSync('public/models/ATTRIBUTION.txt', 'utf8')
    for (const s of ['Z-Anatomy', 'BodyParts3D', 'CC BY-SA 4.0', 'DBCLS']) expect(t).toContain(s)
  })
  it('README credits the atlas sources and documents third-party licences', () => {
    const r = readFileSync('README.md', 'utf8')
    for (const s of ['Z-Anatomy', 'BodyParts3D', 'CC BY-SA 4.0', 'human-atlas-face']) expect(r).toContain(s)
    expect(existsSync('THIRD_PARTY_LICENSES.md')).toBe(true)
  })
  it('recordings that show the atlas carry the licence credit', () => {
    expect(ATLAS_CREDIT).toMatch(/Z-Anatomy.*BodyParts3D.*CC BY-SA 4\.0/)
  })
})
