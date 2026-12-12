import { describe, it, expect } from 'vitest'
import content from '../../src/data/structures.json'
import { STRUCTURES_PT } from '../../src/data/structuresPt'
import { searchStructures, normalize } from '../../src/atlasSearch'
import type { MeshInfo } from '../../src/store'

const layerOf = (sid: string): MeshInfo['layer'] => (({ bone: 'bones', muscle: 'muscles', nerve: 'nerves', vessel: 'vessels', organ: 'eyes', skin: 'skin', brain: 'brain' }) as Record<string, MeshInfo['layer']>)[sid.split('.')[0]]
// one left + one right mesh per structure, like the real atlas for paired structures
const meshes: MeshInfo[] = Object.keys(content).flatMap((sid) => (['left', 'right'] as const).map((side) => ({ id: `${sid}.${side}`, structureId: sid, layer: layerOf(sid), side, sourceNames: '' })))
const top = (q: string) => searchStructures(q, meshes)[0]?.structureId

describe('atlas structure search', () => {
  it('has a Portuguese name for every structure', () => {
    const missing = Object.keys(content).filter((id) => !STRUCTURES_PT[id]?.pt)
    expect(missing).toEqual([])
    expect(Object.keys(STRUCTURES_PT).filter((id) => !(id in content))).toEqual([])
  })
  it('normalizes accents, case and hyphens', () => {
    expect(normalize('Milo-Hióideo')).toBe('milo hioideo')
  })
  it('finds Portuguese names without accents', () => {
    expect(top('zigomatico maior')).toBe('muscle.zygomaticus_major')
    expect(top('Mandíbula')).toBe('bone.mandible')
    expect(top('mandibula')).toBe('bone.mandible')
    expect(top('arteria facial')).toBe('vessel.facial_artery')
    expect(top('orbicular da boca')).toBe('muscle.orbicularis_oris')
  })
  it('finds English and Latin names', () => {
    expect(top('zygomaticus major')).toBe('muscle.zygomaticus_major')
    expect(top('masseter')).toMatch(/^muscle\.masseter_/)
    expect(top('musculus procerus')).toBe('muscle.procerus')
  })
  it('finds clinical synonyms and says which one matched', () => {
    const h = searchStructures('pé de galinha', meshes)[0]
    expect(h.structureId).toBe('muscle.orbicularis_oculi_orbital')
    expect(h.via).toBe('pé de galinha')
    expect(top('DAO')).toBe('muscle.depressor_anguli_oris')
    expect(top('mentoniano')).toBeDefined()
  })
  it('returns one hit per structure with both sides, left first', () => {
    const h = searchStructures('platisma', meshes)[0]
    expect(h.structureId).toBe('muscle.platysma')
    expect(h.meshIds).toEqual(['muscle.platysma.left', 'muscle.platysma.right'])
    expect(h.pt).toBe('Músculo platisma')
  })
  it('returns nothing for an empty or unknown query', () => {
    expect(searchStructures('  ', meshes)).toEqual([])
    expect(searchStructures('xyzzy', meshes)).toEqual([])
  })
})
