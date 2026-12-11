import type { LayerId } from '../layers'

/** normalised rectangle inside the 16:9 stage (0..1) */
export interface Rect { x: number; y: number; w: number; h: number }

export type SceneId =
  | 'presenter' | 'presenter_anatomy' | 'anatomy_immersive' | 'presenter_slides' | 'presenter_video' | 'scientific'
  | 'whiteboard' | 'anatomy_only' | 'classroom' | 'clinical_case' | 'cadaver_lab' | 'masterclass'

export type SourceKind = 'camera' | 'atlas' | 'media' | 'whiteboard'
export type CameraShape = 'rect' | 'rounded' | 'circle'
export type BackgroundId = 'navy_studio' | 'black_minimal' | 'white_academic' | 'auditorium' | 'anatomy_lab' | 'custom'

export interface CameraStyle {
  shape: CameraShape
  mirror: boolean
  opacity: number
  frame: boolean
  showName: boolean
  /** digital zoom 1..2.5 */
  zoom: number
}

export interface SceneLayout {
  /** sources in draw order (first = bottom) */
  sources: { kind: SourceKind; rect: Rect }[]
}

export interface LessonSceneConfig {
  lessonId: string
  scene: SceneId
  /** presenter share for split layouts (0.15..0.5) */
  split: number
  /** user-adjusted floating camera rect per scene */
  cameraRects: Partial<Record<SceneId, Rect>>
  camera: CameraStyle
  background: BackgroundId
  showBranding: boolean
  /** asset id displayed in the media slot */
  mediaAssetId: string | null
  updatedAt: string
}

export type AnnotationTool = 'pen' | 'marker' | 'laser' | 'line' | 'arrow' | 'curved_arrow' | 'circle' | 'rect' | 'text' | 'eraser'
export interface Annotation {
  id: string
  tool: Exclude<AnnotationTool, 'eraser'>
  color: string
  width: number
  /** normalised stage points */
  points: [number, number][]
  text?: string
  /** laser strokes fade; ms timestamp */
  createdAt: number
}
export interface LessonAnnotations { lessonId: string; items: Annotation[]; updatedAt: string }

export interface AtlasCameraState { position: [number, number, number]; target: [number, number, number] }
export interface AnatomyPreset {
  id: string
  lessonId: string
  name: string
  camera: AtlasCameraState | null
  layers: Partial<Record<LayerId, { visible: boolean; opacity: number }>>
  selected: string | null
  isolated: string[] | null
  hidden: string[]
  explode: number
  /** structure ids requested by the preset that do not exist in the atlas */
  missing: string[]
  notes: string
  createdAt: string
}

export type RecordingStatus = 'recording' | 'complete' | 'recovered' | 'failed'
export interface RecordingMeta {
  id: string
  lessonId: string | null
  title: string
  /** seconds of recorded content (pauses excluded) */
  duration: number
  width: number
  height: number
  /** requested resolution label, e.g. 1920x1080 */
  requested: string
  frameRate: number
  mimeType: string
  format: 'webm' | 'mp4'
  size: number
  storageKey: string | null
  thumbnailKey: string | null
  status: RecordingStatus
  /** segment number within the lesson */
  segment: number
  language: string
  chapters: { t: number; title: string }[]
  scene: SceneId | null
  createdAt: string
  updatedAt: string
}
export interface RecordingChunk { recordingId: string; seq: number; blob: Blob }

export type AssetKind = 'image' | 'pdf' | 'video' | 'audio' | 'text'
export interface AssetMeta {
  id: string
  lessonId: string | null
  moduleId: string | null
  fileName: string
  mimeType: string
  kind: AssetKind
  size: number
  storageKey: string
  tags: string[]
  /** true if marked as containing patient / clinical material */
  clinical: boolean
  createdAt: string
}
