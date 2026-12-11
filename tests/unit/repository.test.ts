// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { resetDB } from '../../src/services/db'
import { seedContent, getScript, saveScript, listScriptVersions, listPresets, listReferences, saveSceneConfig, getSceneConfig, saveAnnotations, getAnnotations, saveAsset, listAssets, deleteAsset } from '../../src/services/repository'
import { defaultSceneConfig } from '../../src/studio/scenes/scenes'

beforeEach(async () => { await resetDB() })

describe('pilot lesson and local repository', () => {
  it('seeds the Aula 01 pilot (script template, Facial Layers preset, main reference) idempotently', async () => {
    await seedContent(); await seedContent()
    const s = await getScript('l01', 'pt-BR')
    expect(s?.content).toMatch(/AULA 01 · ANATOMIA FACIAL EM CAMADAS/)
    expect(s?.content).toMatch(/RASCUNHO ESTRUTURAL/)
    expect((await listPresets('l01')).map((p) => p.name)).toEqual(['Facial Layers'])
    const refs = await listReferences()
    expect(refs).toHaveLength(1)
    expect(refs[0]).toMatchObject({ authors: 'Kevin C. Chung (Editor-in-Chief)', year: '2019', verified: false, pages: '', doi: '' })
  })
  it('edits scripts with autosave and version history, per language', async () => {
    await saveScript('l02', 'pt-BR', 'v1', true)
    await saveScript('l02', 'pt-BR', 'v1 editado')
    await saveScript('l02', 'en', 'english draft')
    expect((await getScript('l02', 'pt-BR'))?.content).toBe('v1 editado')
    expect((await getScript('l02', 'en'))?.content).toBe('english draft')
    await saveScript('l02', 'pt-BR', 'v3', true)
    expect((await listScriptVersions('l02', 'pt-BR')).map((v) => v.content)).toEqual(['v3', 'v1'])
  })
  it('saves scene configuration and annotations per lesson', async () => {
    await saveSceneConfig({ ...defaultSceneConfig('l01'), scene: 'anatomy_immersive', split: 0.3 })
    expect(await getSceneConfig('l01')).toMatchObject({ scene: 'anatomy_immersive', split: 0.3 })
    expect(await getSceneConfig('l02')).toBeUndefined()
    await saveAnnotations({ lessonId: 'l01', items: [{ id: 'a', tool: 'arrow', color: '#fff', width: 4, points: [[0, 0], [1, 1]], createdAt: 1 }], updatedAt: '' })
    expect((await getAnnotations('l01'))?.items).toHaveLength(1)
  })
  it('imports and deletes lesson materials locally', async () => {
    const a = await saveAsset({ lessonId: 'l01', moduleId: 'm1', fileName: 'slide.png', mimeType: 'image/png', kind: 'image', size: 3, tags: ['slides'], clinical: false }, new Blob([new Uint8Array(3)]))
    expect((await listAssets('l01')).map((x) => x.id)).toEqual([a.id])
    await deleteAsset(a.id)
    expect(await listAssets()).toHaveLength(0)
  })
})
