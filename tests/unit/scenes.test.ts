import { describe, expect, it } from 'vitest'
import { SCENES, layoutFor, defaultSceneConfig, clampRect, snapToCorner, FLOAT_CAMERA } from '../../src/studio/scenes/scenes'

describe('scenes and layouts', () => {
  it('defines the 12 presentation scenes', () => {
    expect(SCENES.map((s) => s.id)).toEqual(['presenter', 'presenter_anatomy', 'anatomy_immersive', 'presenter_slides', 'presenter_video', 'scientific', 'whiteboard', 'anatomy_only', 'classroom', 'clinical_case', 'cadaver_lab', 'masterclass'])
  })
  it('only composites camera, atlas, media and whiteboard (never teleprompter or admin UI)', () => {
    const cfg = defaultSceneConfig('l01')
    for (const s of SCENES) for (const src of layoutFor(s.id, cfg).sources) expect(['camera', 'atlas', 'media', 'whiteboard']).toContain(src.kind)
  })
  it('Presenter + Anatomy is ~25% presenter / ~75% atlas and adjustable', () => {
    const l = layoutFor('presenter_anatomy', { split: 0.25, cameraRects: {} })
    const cam = l.sources.find((s) => s.kind === 'camera')!.rect
    const atlas = l.sources.find((s) => s.kind === 'atlas')!.rect
    expect(cam.w).toBeCloseTo(0.25)
    expect(atlas.w).toBeGreaterThan(0.65)
    const wide = layoutFor('presenter_anatomy', { split: 0.4, cameraRects: {} })
    expect(wide.sources.find((s) => s.kind === 'camera')!.rect.w).toBeCloseTo(0.4)
  })
  it('Anatomy Only has no camera; Anatomy Immersive has full atlas + floating camera', () => {
    expect(layoutFor('anatomy_only', { split: 0.25, cameraRects: {} }).sources.map((s) => s.kind)).toEqual(['atlas'])
    const imm = layoutFor('anatomy_immersive', { split: 0.25, cameraRects: {} })
    expect(imm.sources[0].rect).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    expect(imm.sources[1].rect).toEqual(FLOAT_CAMERA)
  })
  it('uses the user-adjusted camera rect per scene (drag/resize)', () => {
    const r = { x: 0.1, y: 0.1, w: 0.3, h: 0.3 }
    expect(layoutFor('anatomy_immersive', { split: 0.25, cameraRects: { anatomy_immersive: r } }).sources[1].rect).toEqual(r)
    expect(layoutFor('presenter_video', { split: 0.25, cameraRects: { anatomy_immersive: r } }).sources[1].rect).not.toEqual(r)
  })
  it('clamps and snaps the floating camera to the four corners', () => {
    expect(clampRect({ x: 0.95, y: -1, w: 0.2, h: 0.2 })).toEqual({ x: 0.8, y: 0, w: 0.2, h: 0.2 })
    expect(clampRect({ x: 0, y: 0, w: 0.01, h: 0.01 }).w).toBe(0.08)
    const br = snapToCorner(FLOAT_CAMERA, 'br')
    expect(br.x + br.w).toBeCloseTo(0.975)
    expect(snapToCorner(FLOAT_CAMERA, 'tl').x).toBeCloseTo(0.025)
  })
})
