import seed from './data/course-curriculum.json'
import type { Curriculum, Lesson, Module } from '../types/course'

interface SeedLesson { id: string; number: number; title: string; plannedDuration: number; format: string }
interface SeedModule { id: string; order: number; title: string; plannedDuration: number; lessons: SeedLesson[] }
interface Seed { course: { id: string; title: string; subtitle: string; description: string; language: 'pt-BR'; version: number; professor: string }; modules: SeedModule[] }

/** Builds the initial curriculum (5 modules, 30 lessons, 1,440 planned minutes) from course-curriculum.json */
export function seedCurriculum(now = new Date().toISOString()): Curriculum {
  const s = seed as Seed
  const modules: Module[] = s.modules.map((m) => ({ id: m.id, courseId: s.course.id, order: m.order, title: m.title, description: '', plannedDuration: m.plannedDuration }))
  const lessons: Lesson[] = s.modules.flatMap((m) =>
    m.lessons.map((l, i) => ({
      id: l.id, moduleId: m.id, order: i, title: l.title, description: '', objectives: [], format: l.format,
      plannedDuration: l.plannedDuration, language: 'pt-BR' as const, status: 'not_started' as const, notes: '', archived: false, createdAt: now, updatedAt: now,
    })),
  )
  return { course: { ...s.course, createdAt: now, updatedAt: now }, modules, lessons }
}

export const sortedModules = (c: Curriculum) => [...c.modules].sort((a, b) => a.order - b.order)
export const lessonsOf = (c: Curriculum, moduleId: string, includeArchived = false) =>
  c.lessons.filter((l) => l.moduleId === moduleId && (includeArchived || !l.archived)).sort((a, b) => a.order - b.order)

/** all active lessons in course sequence (module order, then lesson order) */
export function orderedLessons(c: Curriculum): Lesson[] {
  return sortedModules(c).flatMap((m) => lessonsOf(c, m.id))
}

/** sequential lesson number across the course (1-based), computed from current order */
export function lessonNumbers(c: Curriculum): Record<string, number> {
  return Object.fromEntries(orderedLessons(c).map((l, i) => [l.id, i + 1]))
}

export const totalPlannedMinutes = (c: Curriculum) => orderedLessons(c).reduce((s, l) => s + l.plannedDuration, 0)
export const modulePlannedMinutes = (c: Curriculum, moduleId: string) => lessonsOf(c, moduleId).reduce((s, l) => s + l.plannedDuration, 0)

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h}h${m ? ` ${String(m).padStart(2, '0')}min` : ''}` : `${m} min`
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '')
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function curriculumToCsv(c: Curriculum): string {
  const nums = lessonNumbers(c)
  const mods = Object.fromEntries(c.modules.map((m) => [m.id, m]))
  const header = ['modulo_ordem', 'modulo', 'aula_numero', 'aula_id', 'titulo', 'formato', 'duracao_planejada_min', 'status', 'idioma', 'objetivos']
  const rows = orderedLessons(c).map((l) => [mods[l.moduleId].order, mods[l.moduleId].title, nums[l.id], l.id, l.title, l.format, l.plannedDuration, l.status, l.language, l.objectives.join(' | ')])
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
}

export function curriculumToJson(c: Curriculum): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), format: 'mastery-face-curriculum@1', ...c }, null, 2)
}

/** structural validation used before importing / restoring a version */
export function validateCurriculum(c: unknown): c is Curriculum {
  if (!c || typeof c !== 'object') return false
  const x = c as Curriculum
  if (!x.course || !Array.isArray(x.modules) || !Array.isArray(x.lessons)) return false
  const modIds = new Set(x.modules.map((m) => m.id))
  return x.lessons.every((l) => typeof l.id === 'string' && modIds.has(l.moduleId) && typeof l.title === 'string' && Number.isFinite(l.plannedDuration))
}

export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
