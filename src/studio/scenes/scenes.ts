import type { BackgroundId, CameraStyle, LessonSceneConfig, Rect, SceneId, SceneLayout, SourceKind } from '../../types/studio'

export interface SceneDef { id: SceneId; label: string; hint: string; needs: SourceKind[]; background: BackgroundId }
export const SCENES: SceneDef[] = [
  { id: 'presenter', label: 'Presenter Only', hint: 'Professor em tela cheia', needs: ['camera'], background: 'navy_studio' },
  { id: 'presenter_anatomy', label: 'Presenter + Anatomy', hint: 'Professor ~25% · Atlas ~75% (ajustável)', needs: ['camera', 'atlas'], background: 'navy_studio' },
  { id: 'anatomy_immersive', label: 'Anatomy Immersive', hint: 'Atlas em tela cheia, professor flutuante', needs: ['atlas', 'camera'], background: 'navy_studio' },
  { id: 'presenter_slides', label: 'Presenter + Slides', hint: 'Professor apresentando slides', needs: ['camera', 'media'], background: 'navy_studio' },
  { id: 'presenter_video', label: 'Presenter + Surgical Video', hint: 'Professor comentando vídeo cirúrgico', needs: ['camera', 'media'], background: 'black_minimal' },
  { id: 'scientific', label: 'Scientific Discussion', hint: 'Artigos, gráficos e tabelas', needs: ['camera', 'media'], background: 'white_academic' },
  { id: 'whiteboard', label: 'Whiteboard', hint: 'Quadro de desenho', needs: ['whiteboard', 'camera'], background: 'navy_studio' },
  { id: 'anatomy_only', label: 'Anatomy Only', hint: 'Atlas com narração, sem câmera', needs: ['atlas'], background: 'navy_studio' },
  { id: 'classroom', label: 'Virtual Classroom', hint: 'Sala virtual com painel anatômico', needs: ['atlas', 'camera'], background: 'auditorium' },
  { id: 'clinical_case', label: 'Clinical Case Review', hint: 'Fotografias clínicas autorizadas', needs: ['camera', 'media'], background: 'navy_studio' },
  { id: 'cadaver_lab', label: 'Cadaver Lab', hint: 'Demonstração anatômica em cadáver', needs: ['camera', 'media'], background: 'anatomy_lab' },
  { id: 'masterclass', label: 'Masterclass', hint: 'Professor, atlas e materiais alternáveis', needs: ['atlas', 'media', 'camera'], background: 'navy_studio' },
]
export const SCENE_BY_ID = Object.fromEntries(SCENES.map((s) => [s.id, s])) as Record<SceneId, SceneDef>

const M = 0.025 // stage margin
/** floating camera default: 22% of the stage width, 16:9 box (in a 16:9 stage a 16:9 box has w == h numerically) */
export const FLOAT_CAMERA: Rect = { x: 0.755, y: 0.71, w: 0.22, h: 0.22 }

const clampSplit = (s: number) => Math.min(0.5, Math.max(0.15, s))

/** Layout for a scene. Teleprompter and admin panels are never sources: only these kinds are ever composited. */
export function layoutFor(scene: SceneId, cfg: Pick<LessonSceneConfig, 'split' | 'cameraRects'>): SceneLayout {
  const split = clampSplit(cfg.split)
  const cam = (fallback: Rect) => cfg.cameraRects[scene] ?? fallback
  const full: Rect = { x: 0, y: 0, w: 1, h: 1 }
  const leftMain: Rect = { x: M, y: M * 1.78, w: 1 - split - M * 3, h: 1 - M * 1.78 * 2 - 0.06 }
  const rightCam: Rect = { x: 1 - split - M, y: 0.18, w: split, h: split * 1.33 }
  switch (scene) {
    case 'presenter': return { sources: [{ kind: 'camera', rect: cam(full) }] }
    case 'presenter_anatomy': return { sources: [{ kind: 'atlas', rect: leftMain }, { kind: 'camera', rect: cam(rightCam) }] }
    case 'anatomy_immersive': return { sources: [{ kind: 'atlas', rect: full }, { kind: 'camera', rect: cam(FLOAT_CAMERA) }] }
    case 'presenter_slides':
    case 'clinical_case':
    case 'scientific': return { sources: [{ kind: 'media', rect: leftMain }, { kind: 'camera', rect: cam(rightCam) }] }
    case 'presenter_video':
    case 'cadaver_lab': return { sources: [{ kind: 'media', rect: { x: M, y: M * 1.78, w: 1 - M * 2, h: 1 - M * 1.78 * 2 - 0.06 } }, { kind: 'camera', rect: cam(FLOAT_CAMERA) }] }
    case 'whiteboard': return { sources: [{ kind: 'whiteboard', rect: leftMain }, { kind: 'camera', rect: cam(rightCam) }] }
    case 'anatomy_only': return { sources: [{ kind: 'atlas', rect: full }] }
    case 'classroom': return { sources: [{ kind: 'atlas', rect: { x: 0.36, y: 0.1, w: 0.58, h: 0.62 } }, { kind: 'camera', rect: cam({ x: 0.03, y: 0.22, w: 0.36, h: 0.72 }) }] }
    case 'masterclass': return { sources: [{ kind: 'atlas', rect: { x: M, y: M * 1.78, w: 0.6, h: 0.82 } }, { kind: 'media', rect: { x: 0.65, y: M * 1.78, w: 0.325, h: 0.4 } }, { kind: 'camera', rect: cam({ x: 0.65, y: 0.5, w: 0.325, h: 0.38 }) }] }
  }
}

export const DEFAULT_CAMERA: CameraStyle = { shape: 'rounded', mirror: true, opacity: 1, frame: true, showName: true, zoom: 1 }

export function defaultSceneConfig(lessonId: string, scene: SceneId = 'presenter_anatomy'): LessonSceneConfig {
  return { lessonId, scene, split: 0.25, cameraRects: {}, camera: { ...DEFAULT_CAMERA }, background: SCENE_BY_ID[scene].background, showBranding: true, mediaAssetId: null, updatedAt: new Date().toISOString() }
}

/** best default scene for a lesson format from the curriculum ("Professor + Atlas 3D", "Vídeo cirúrgico", ...) */
export function sceneForFormat(format: string): SceneId {
  const f = format.toLowerCase()
  if (f.includes('masterclass')) return 'masterclass'
  if (f.includes('cadáver') || f.includes('prático')) return 'cadaver_lab'
  if (f.includes('cirurgia integral')) return 'presenter_video'
  if (f.includes('atlas') && f.includes('professor')) return 'presenter_anatomy'
  if (f.includes('atlas') && f.includes('anota')) return 'anatomy_immersive'
  if (f.includes('atlas') && f.includes('vídeo')) return 'masterclass'
  if (f.includes('atlas')) return 'anatomy_immersive'
  if (f.includes('vídeo')) return 'presenter_video'
  if (f.includes('caso') || f.includes('fotografia')) return 'clinical_case'
  if (f.includes('slide')) return 'presenter_slides'
  return 'presenter_anatomy'
}

/** corner snapping for the floating camera */
export function snapToCorner(r: Rect, corner: 'tl' | 'tr' | 'bl' | 'br', margin = 0.025): Rect {
  const mx = margin, my = margin * (16 / 9)
  return { ...r, x: corner.endsWith('l') ? mx : 1 - r.w - mx, y: corner.startsWith('t') ? my : 1 - r.h - my }
}
export function clampRect(r: Rect): Rect {
  const w = Math.min(1, Math.max(0.08, r.w)), h = Math.min(1, Math.max(0.08, r.h))
  return { w, h, x: Math.min(1 - w, Math.max(0, r.x)), y: Math.min(1 - h, Math.max(0, r.y)) }
}
