import { create } from 'zustand'
import type { Annotation, AnnotationTool, LessonSceneConfig, Rect, SceneId } from '../types/studio'
import { defaultSceneConfig, SCENE_BY_ID } from '../studio/scenes/scenes'
import * as A from '../studio/annotations/annotations'

/** scene & annotation state of the studio (separate from the atlas, curriculum and recording state) */
interface StudioState {
  config: LessonSceneConfig
  history: A.History
  drawMode: boolean
  tool: AnnotationTool
  color: string
  width: number
  dirty: boolean
  setConfig: (c: LessonSceneConfig) => void
  patch: (p: Partial<LessonSceneConfig>) => void
  setScene: (s: SceneId) => void
  setCameraRect: (r: Rect) => void
  resetCameraRect: () => void
  loadAnnotations: (items: Annotation[]) => void
  addAnnotation: (a: Annotation) => void
  removeAnnotation: (id: string) => void
  undo: () => void
  redo: () => void
  clear: () => void
  setDrawMode: (v: boolean) => void
  setTool: (t: AnnotationTool) => void
  setColor: (c: string) => void
  setWidth: (w: number) => void
  markSaved: () => void
}

export const useStudio = create<StudioState>((set, get) => ({
  config: defaultSceneConfig(''),
  history: A.emptyHistory(),
  drawMode: false,
  tool: 'pen',
  color: '#D7B77C',
  width: 6,
  dirty: false,
  setConfig: (config) => set({ config, dirty: false }),
  patch: (p) => set((s) => ({ config: { ...s.config, ...p }, dirty: true })),
  setScene: (scene) => set((s) => ({ config: { ...s.config, scene, background: s.config.background === SCENE_BY_ID[s.config.scene].background ? SCENE_BY_ID[scene].background : s.config.background }, dirty: true })),
  setCameraRect: (r) => set((s) => ({ config: { ...s.config, cameraRects: { ...s.config.cameraRects, [s.config.scene]: r } }, dirty: true })),
  resetCameraRect: () => set((s) => { const cameraRects = { ...s.config.cameraRects }; delete cameraRects[s.config.scene]; return { config: { ...s.config, cameraRects }, dirty: true } }),
  loadAnnotations: (items) => set({ history: A.emptyHistory(items) }),
  addAnnotation: (a) => set((s) => (a.tool === 'laser' ? { history: { ...s.history, present: [...s.history.present, a] } } : { history: A.add(s.history, a), dirty: true })),
  removeAnnotation: (id) => set((s) => ({ history: A.remove(s.history, id), dirty: true })),
  undo: () => set((s) => ({ history: A.undo(s.history), dirty: true })),
  redo: () => set((s) => ({ history: A.redo(s.history), dirty: true })),
  clear: () => set((s) => ({ history: A.clear(s.history), dirty: true })),
  setDrawMode: (drawMode) => set({ drawMode }),
  setTool: (tool) => set({ tool, drawMode: true }),
  setColor: (color) => set({ color }),
  setWidth: (width) => set({ width }),
  markSaved: () => { if (get().dirty) set({ dirty: false }) },
}))

/** drop faded laser strokes */
export function pruneLaser(now = Date.now()) {
  const s = useStudio.getState()
  const keep = s.history.present.filter((a) => a.tool !== 'laser' || now - a.createdAt < A.LASER_TTL)
  if (keep.length !== s.history.present.length) useStudio.setState({ history: { ...s.history, present: keep } })
}
