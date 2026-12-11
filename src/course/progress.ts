import type { Curriculum, Lesson } from '../types/course'
import { LESSON_STATUSES, statusRank } from '../types/course'
import { lessonsOf, orderedLessons, sortedModules } from './curriculum'
import type { RecordingMeta } from '../types/studio'

/** production progress of one lesson: status position in the 9-step workflow (0 = not started, 1 = published) */
export const lessonProgress = (l: Lesson) => statusRank(l.status) / (LESSON_STATUSES.length - 1)
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export interface CourseStats {
  modules: number
  lessons: number
  recorded: number
  pending: number
  finalized: number
  published: number
  plannedMinutes: number
  producedSeconds: number
  progress: number
  byModule: { id: string; order: number; title: string; lessons: number; recorded: number; plannedMinutes: number; producedSeconds: number; progress: number }[]
  lastRecording: RecordingMeta | null
  nextLesson: Lesson | null
}

export function computeStats(c: Curriculum, recordings: RecordingMeta[]): CourseStats {
  const lessons = orderedLessons(c)
  const done = (r: RecordingMeta) => r.status === 'complete' || r.status === 'recovered'
  const activeIds = new Set(lessons.map((l) => l.id))
  const secBy: Record<string, number> = {}
  for (const r of recordings) if (r.lessonId && done(r) && activeIds.has(r.lessonId)) secBy[r.lessonId] = (secBy[r.lessonId] ?? 0) + r.duration
  const isRecorded = (l: Lesson) => statusRank(l.status) >= statusRank('recorded')
  const sorted = [...recordings].filter(done).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return {
    modules: c.modules.length,
    lessons: lessons.length,
    recorded: lessons.filter(isRecorded).length,
    pending: lessons.filter((l) => !isRecorded(l)).length,
    finalized: lessons.filter((l) => statusRank(l.status) >= statusRank('finalized')).length,
    published: lessons.filter((l) => l.status === 'published').length,
    plannedMinutes: lessons.reduce((s, l) => s + l.plannedDuration, 0),
    producedSeconds: Object.values(secBy).reduce((a, b) => a + b, 0),
    progress: avg(lessons.map(lessonProgress)),
    byModule: sortedModules(c).map((m) => {
      const ls = lessonsOf(c, m.id)
      return { id: m.id, order: m.order, title: m.title, lessons: ls.length, recorded: ls.filter(isRecorded).length, plannedMinutes: ls.reduce((s, l) => s + l.plannedDuration, 0), producedSeconds: ls.reduce((s, l) => s + (secBy[l.id] ?? 0), 0), progress: avg(ls.map(lessonProgress)) }
    }),
    lastRecording: sorted.find((r) => r.lessonId) ?? sorted[0] ?? null,
    nextLesson: lessons.find((l) => !isRecorded(l)) ?? null,
  }
}

/** seconds recorded per lesson (completed/recovered recordings) */
export function recordedByLesson(recordings: RecordingMeta[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of recordings) if (r.lessonId && (r.status === 'complete' || r.status === 'recovered')) out[r.lessonId] = (out[r.lessonId] ?? 0) + r.duration
  return out
}
