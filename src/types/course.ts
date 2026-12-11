export type Language = 'pt-BR' | 'en' | 'es'
export const LANGUAGES: { id: Language; label: string }[] = [
  { id: 'pt-BR', label: 'Português (BR)' },
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
]

/** production status, in workflow order */
export const LESSON_STATUSES = [
  'not_started',
  'drafting',
  'script_ready',
  'ready_to_record',
  'recorded',
  'editing',
  'scientific_review',
  'finalized',
  'published',
] as const
export type LessonStatus = (typeof LESSON_STATUSES)[number]
export const STATUS_LABEL: Record<LessonStatus, string> = {
  not_started: 'Não iniciada',
  drafting: 'Em elaboração',
  script_ready: 'Roteiro preparado',
  ready_to_record: 'Pronta para gravação',
  recorded: 'Gravada',
  editing: 'Em edição',
  scientific_review: 'Em revisão científica',
  finalized: 'Finalizada',
  published: 'Publicada',
}
export const STATUS_COLOR: Record<LessonStatus, string> = {
  not_started: '#64748b',
  drafting: '#94a3b8',
  script_ready: '#7dd3fc',
  ready_to_record: '#38bdf8',
  recorded: '#D7B77C',
  editing: '#f59e0b',
  scientific_review: '#a78bfa',
  finalized: '#34d399',
  published: '#10b981',
}
export const statusRank = (s: LessonStatus) => LESSON_STATUSES.indexOf(s)

export interface Course {
  id: string
  title: string
  subtitle: string
  description: string
  language: Language
  professor: string
  version: number
  createdAt: string
  updatedAt: string
}

export interface Module {
  id: string
  courseId: string
  order: number
  title: string
  description: string
  /** minutes; the official module workload from the curriculum document */
  plannedDuration: number
}

export interface Lesson {
  id: string
  moduleId: string
  /** order inside the module (0-based) */
  order: number
  title: string
  description: string
  objectives: string[]
  format: string
  /** minutes */
  plannedDuration: number
  language: Language
  status: LessonStatus
  notes: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface Curriculum {
  course: Course
  modules: Module[]
  lessons: Lesson[]
}

export interface CurriculumVersion {
  id: string
  label: string
  createdAt: string
  data: Curriculum
}

export interface Script {
  /** `${lessonId}:${language}` */
  id: string
  lessonId: string
  language: Language
  content: string
  version: number
  updatedAt: string
}

export interface ScriptVersion {
  id: string
  scriptId: string
  version: number
  content: string
  savedAt: string
}

export type EvidenceLevel = 'not_rated' | 'I' | 'II' | 'III' | 'IV' | 'V'
export type ContentKind = 'published' | 'didactic' | 'clinical_experience' | 'roundblock_authorial'
export const CONTENT_KIND_LABEL: Record<ContentKind, string> = {
  published: 'Conteúdo científico publicado',
  didactic: 'Interpretação didática',
  clinical_experience: 'Experiência clínica do professor',
  roundblock_authorial: 'Conteúdo autoral RoundBlock SMAS-Pexia',
}

export interface ScientificReference {
  id: string
  /** empty = course-wide */
  lessonIds: string[]
  title: string
  authors: string
  chapter: string
  edition: string
  year: string
  pages: string
  source: string
  doi: string
  pmid: string
  url: string
  notes: string
  kind: ContentKind
  evidence: EvidenceLevel
  /** true only when the professor has checked the details against the source */
  verified: boolean
  createdAt: string
}
