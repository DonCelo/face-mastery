import { describe, expect, it } from 'vitest'
import { drawFrame, ATLAS_CREDIT, type Branding } from '../../src/studio/compositor/compositor'
import { layoutFor, DEFAULT_CAMERA } from '../../src/studio/scenes/scenes'

/** records every draw call made on a fake 2D context */
function fakeCtx() {
  const calls: { fn: string; args: unknown[] }[] = []
  const grad = { addColorStop() {} }
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(t, p: string) {
      if (p in t) return t[p]
      if (p === 'measureText') return (s: string) => ({ width: s.length * 8 })
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad
      return (...args: unknown[]) => { calls.push({ fn: p, args }) }
    },
    set(t, p: string, v) { t[p] = v; return true },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
}
const branding: Branding = { show: true, platform: 'Mastery Face', course: 'Método RoundBlock SMAS-Pexia®', lessonLine: 'Módulo 1 · Aula 01 · Anatomia facial em camadas', professor: 'Prof. Dr. Marcelo Policarpo de Souza Assis', professorTitle: 'Plastic Surgeon', credentials: 'CRM/SP 93.498', institution: 'Aesthetic Global Training', logos: [] }
const video = () => Object.assign(document.createElement('video'), {}) as HTMLVideoElement

describe('recording compositor', () => {
  it('draws the camera, atlas, branding and the Z-Anatomy credit when the atlas is visible', () => {
    const { ctx, calls } = fakeCtx()
    const cam = video(); Object.defineProperty(cam, 'videoWidth', { value: 1280 }); Object.defineProperty(cam, 'videoHeight', { value: 720 })
    const atlas = Object.assign(document.createElement('canvas'), { width: 800, height: 600 })
    drawFrame(ctx, 1920, 1080, { layout: layoutFor('presenter_anatomy', { split: 0.25, cameraRects: {} }), background: 'navy_studio', camera: DEFAULT_CAMERA, branding, annotations: [], atlasLabel: 'Platysma (E)', credit: true }, { camera: cam, atlas, media: null, customBackground: null })
    const drawn = calls.filter((c) => c.fn === 'drawImage').map((c) => c.args[0])
    expect(drawn).toContain(cam)
    expect(drawn).toContain(atlas)
    const texts = calls.filter((c) => c.fn === 'fillText').map((c) => String(c.args[0]))
    expect(texts).toContain(ATLAS_CREDIT)
    expect(texts).toContain('Prof. Dr. Marcelo Policarpo de Souza Assis')
    expect(texts.some((t) => t.includes('Aula 01'))).toBe(true)
    expect(texts).toContain('Platysma (E)')
  })
  it('draws the X-ray overlay over the camera, after the picture, and credits the anatomy', () => {
    const { ctx, calls } = fakeCtx()
    const cam = video(); Object.defineProperty(cam, 'videoWidth', { value: 1280 }); Object.defineProperty(cam, 'videoHeight', { value: 720 })
    const xray = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 })
    drawFrame(ctx, 1920, 1080, { layout: layoutFor('presenter', { split: 0.25, cameraRects: {} }), background: 'navy_studio', camera: DEFAULT_CAMERA, branding, annotations: [], atlasLabel: null, credit: true }, { camera: cam, atlas: null, media: null, customBackground: null, xray })
    const drawn = calls.filter((c) => c.fn === 'drawImage').map((c) => c.args[0])
    expect(drawn.indexOf(xray)).toBeGreaterThan(drawn.indexOf(cam))
    expect(calls.filter((c) => c.fn === 'fillText').map((c) => String(c.args[0]))).toContain(ATLAS_CREDIT)
  })
  it('teleprompter privacy: script text never reaches the composition', () => {
    const { ctx, calls } = fakeCtx()
    const SECRET = 'TEXTO PRIVADO DO TELEPROMPTER'
    // the compositor API has no input for the script: whatever the scene, only sources/branding/annotations are drawn
    for (const scene of ['presenter', 'masterclass', 'whiteboard', 'anatomy_only'] as const)
      drawFrame(ctx, 1280, 720, { layout: layoutFor(scene, { split: 0.25, cameraRects: {} }), background: 'black_minimal', camera: DEFAULT_CAMERA, branding, annotations: [], atlasLabel: null, credit: false }, { camera: null, atlas: null, media: null, customBackground: null })
    expect(calls.some((c) => c.args.some((a) => String(a).includes(SECRET)))).toBe(false)
    expect(calls.filter((c) => c.fn === 'fillText').every((c) => !String(c.args[0]).toLowerCase().includes('teleprompter'))).toBe(true)
  })
  it('omits the credit when the atlas is not on screen', () => {
    const { ctx, calls } = fakeCtx()
    drawFrame(ctx, 1280, 720, { layout: layoutFor('presenter', { split: 0.25, cameraRects: {} }), background: 'white_academic', camera: DEFAULT_CAMERA, branding: { ...branding, show: false }, annotations: [], atlasLabel: null, credit: true }, { camera: null, atlas: null, media: null, customBackground: null })
    expect(calls.filter((c) => c.fn === 'fillText').map((c) => c.args[0])).not.toContain(ATLAS_CREDIT)
  })
})
