import { useCallback, useEffect, useMemo, useState } from 'react'
import { useCourseStore } from '../stores/courseStore'
import { lessonNumbers, orderedLessons, sortedModules } from '../course/curriculum'
import { on, type BusTopic } from '../services/bus'
import { listLessonRecordings, listRecordings } from '../services/recordingStorage'
import { listAssets, listPresets, listReferences } from '../services/repository'
import type { RecordingMeta } from '../types/studio'

/** generic async loader that refreshes on a bus topic */
export function useLive<T>(topic: BusTopic, load: () => Promise<T>, initial: T, deps: unknown[] = []): [T, () => void, boolean] {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fn = useCallback(load, deps)
  const refresh = useCallback(() => { fn().then((d) => { setData(d); setLoading(false) }).catch((e) => { console.error(e); setLoading(false) }) }, [fn])
  useEffect(() => { refresh(); return on(topic, refresh) }, [refresh, topic])
  return [data, refresh, loading]
}

export function useCourse() {
  const curriculum = useCourseStore((s) => s.curriculum)
  const ready = useCourseStore((s) => s.ready)
  return useMemo(() => ({ ready, curriculum, modules: sortedModules(curriculum), lessons: orderedLessons(curriculum), numbers: lessonNumbers(curriculum) }), [curriculum, ready])
}

export function useLesson(id: string | undefined) {
  const { curriculum, numbers, lessons } = useCourse()
  return useMemo(() => {
    const lesson = curriculum.lessons.find((l) => l.id === id)
    const module = lesson ? curriculum.modules.find((m) => m.id === lesson.moduleId) : undefined
    const idx = lessons.findIndex((l) => l.id === id)
    return { lesson, module, number: lesson ? numbers[lesson.id] : undefined, prev: idx > 0 ? lessons[idx - 1] : undefined, next: idx >= 0 ? lessons[idx + 1] : undefined }
  }, [curriculum, numbers, lessons, id])
}

export const useRecordingStorage = (lessonId?: string) =>
  useLive<RecordingMeta[]>('recordings', () => (lessonId ? listLessonRecordings(lessonId) : listRecordings()), [], [lessonId])
export const useMediaLibrary = (lessonId?: string) => useLive('assets', () => listAssets(lessonId), [], [lessonId])
export const useReferences = () => useLive('references', listReferences, [])
export const useAnatomyPresets = (lessonId: string) => useLive('presets', () => listPresets(lessonId), [], [lessonId])

/** object URL for a stored blob, revoked on change/unmount */
export function useObjectUrl(blob: Blob | undefined | null) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return url
}
