import { create } from 'zustand'
import type { Curriculum, CurriculumVersion, Lesson, LessonStatus, Module } from '../types/course'
import { seedCurriculum, lessonsOf, sortedModules, uid, validateCurriculum } from '../course/curriculum'
import { getDB, kvGet, kvSet } from '../services/db'

export const CURRICULUM_KEY = 'curriculum'

interface CourseState {
  ready: boolean
  curriculum: Curriculum
  load: () => Promise<void>
  updateCourse: (patch: Partial<Curriculum['course']>) => void
  addModule: (title: string) => string
  updateModule: (id: string, patch: Partial<Omit<Module, 'id' | 'courseId'>>) => void
  moveModule: (id: string, toIndex: number) => void
  addLesson: (moduleId: string, partial?: Partial<Lesson>) => string
  updateLesson: (id: string, patch: Partial<Omit<Lesson, 'id'>>) => void
  setStatus: (id: string, status: LessonStatus) => void
  /** move a lesson to another position (and possibly another module) */
  moveLesson: (id: string, moduleId: string, toIndex: number) => void
  duplicateLesson: (id: string) => string
  archiveLesson: (id: string, archived?: boolean) => void
  saveVersion: (label: string) => Promise<CurriculumVersion>
  listVersions: () => Promise<CurriculumVersion[]>
  restoreVersion: (id: string) => Promise<void>
  importCurriculum: (c: unknown) => Promise<void>
}

const now = () => new Date().toISOString()
let saveTimer: ReturnType<typeof setTimeout> | null = null
let pending: Curriculum | null = null

/** writes are debounced (300 ms); flushCurriculum() forces the pending write (used by tests and before unload) */
export async function flushCurriculum() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
  if (pending) { const c = pending; pending = null; await kvSet(CURRICULUM_KEY, c) }
}
function persist(c: Curriculum) {
  pending = c
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => { void flushCurriculum() }, 300)
}
if (typeof document !== 'undefined') {
  window.addEventListener('pagehide', () => { void flushCurriculum() })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flushCurriculum() })
}

function renumber(lessons: Lesson[], moduleId: string, ordered: Lesson[]): Lesson[] {
  const order = new Map(ordered.map((l, i) => [l.id, i]))
  return lessons.map((l) => (l.moduleId === moduleId && order.has(l.id) ? { ...l, order: order.get(l.id)! } : l))
}

export const useCourseStore = create<CourseState>((set, get) => {
  const mutate = (fn: (c: Curriculum) => Curriculum) => {
    const next = fn(get().curriculum)
    next.course = { ...next.course, updatedAt: now() }
    set({ curriculum: next })
    persist(next)
  }
  return {
    ready: false,
    curriculum: seedCurriculum(),
    async load() {
      const stored = await kvGet<Curriculum>(CURRICULUM_KEY)
      if (stored && validateCurriculum(stored)) { set({ curriculum: stored, ready: true }); return }
      const fresh = seedCurriculum()
      await kvSet(CURRICULUM_KEY, fresh)
      await (await getDB()).put('versions', { id: uid('v'), label: 'Currículo inicial (5 módulos, 30 aulas)', createdAt: now(), data: fresh })
      set({ curriculum: fresh, ready: true })
    },
    updateCourse: (patch) => mutate((c) => ({ ...c, course: { ...c.course, ...patch } })),
    addModule(title) {
      const id = uid('m')
      mutate((c) => ({ ...c, modules: [...c.modules, { id, courseId: c.course.id, order: Math.max(0, ...c.modules.map((m) => m.order)) + 1, title, description: '', plannedDuration: 0 }] }))
      return id
    },
    updateModule: (id, patch) => mutate((c) => ({ ...c, modules: c.modules.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
    moveModule: (id, toIndex) => mutate((c) => {
      const list = sortedModules(c).filter((m) => m.id !== id)
      const mod = c.modules.find((m) => m.id === id)
      if (!mod) return c
      list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, mod)
      return { ...c, modules: list.map((m, i) => ({ ...m, order: i + 1 })) }
    }),
    addLesson(moduleId, partial = {}) {
      const id = uid('l')
      mutate((c) => {
        const t = now()
        const order = lessonsOf(c, moduleId, true).length
        const lesson: Lesson = { id, moduleId, order, title: 'Nova aula', description: '', objectives: [], format: 'Professor + Atlas 3D', plannedDuration: 30, language: 'pt-BR', status: 'not_started', notes: '', archived: false, createdAt: t, updatedAt: t, ...partial }
        return { ...c, lessons: [...c.lessons, lesson] }
      })
      return id
    },
    updateLesson: (id, patch) => mutate((c) => ({ ...c, lessons: c.lessons.map((l) => (l.id === id ? { ...l, ...patch, updatedAt: now() } : l)) })),
    setStatus: (id, status) => get().updateLesson(id, { status }),
    moveLesson: (id, moduleId, toIndex) => mutate((c) => {
      const lesson = c.lessons.find((l) => l.id === id)
      if (!lesson) return c
      const fromModule = lesson.moduleId
      let lessons = c.lessons.map((l) => (l.id === id ? { ...l, moduleId } : l))
      const tmp = { ...c, lessons }
      const target = lessonsOf(tmp, moduleId, true).filter((l) => l.id !== id)
      target.splice(Math.max(0, Math.min(toIndex, target.length)), 0, lessons.find((l) => l.id === id)!)
      lessons = renumber(lessons, moduleId, target)
      if (fromModule !== moduleId) lessons = renumber(lessons, fromModule, lessonsOf({ ...c, lessons }, fromModule, true))
      return { ...c, lessons }
    }),
    duplicateLesson(id) {
      const src = get().curriculum.lessons.find((l) => l.id === id)
      if (!src) return ''
      const copyId = uid('l')
      mutate((c) => {
        const t = now()
        const siblings = lessonsOf(c, src.moduleId, true)
        const idx = siblings.findIndex((l) => l.id === id)
        const copy: Lesson = { ...src, id: copyId, title: `${src.title} (cópia)`, status: 'not_started', createdAt: t, updatedAt: t }
        siblings.splice(idx + 1, 0, copy)
        return { ...c, lessons: renumber([...c.lessons, copy], src.moduleId, siblings) }
      })
      return copyId
    },
    archiveLesson: (id, archived = true) => get().updateLesson(id, { archived }),
    async saveVersion(label) {
      await flushCurriculum()
      const c = get().curriculum
      const data: Curriculum = { ...c, course: { ...c.course, version: c.course.version + 1 } }
      const v: CurriculumVersion = { id: uid('v'), label: label || `Versão ${data.course.version}`, createdAt: now(), data }
      await (await getDB()).put('versions', v)
      set({ curriculum: data })
      await kvSet(CURRICULUM_KEY, data)
      return v
    },
    async listVersions() {
      const all = await (await getDB()).getAllFromIndex('versions', 'createdAt')
      return all.reverse()
    },
    async restoreVersion(id) {
      const v = await (await getDB()).get('versions', id)
      if (!v || !validateCurriculum(v.data)) throw new Error('Versão inválida')
      await get().saveVersion('Backup automático antes de restaurar')
      const restored = { ...v.data, course: { ...v.data.course, version: get().curriculum.course.version + 1, updatedAt: now() } }
      set({ curriculum: restored })
      await kvSet(CURRICULUM_KEY, restored)
    },
    async importCurriculum(raw) {
      const c = (raw && typeof raw === 'object' && 'course' in raw ? raw : null) as Curriculum | null
      if (!validateCurriculum(c)) throw new Error('Arquivo de currículo inválido')
      await get().saveVersion('Backup automático antes de importar')
      const { course, modules, lessons } = c
      set({ curriculum: { course, modules, lessons } })
      await kvSet(CURRICULUM_KEY, { course, modules, lessons })
    },
  }
})
