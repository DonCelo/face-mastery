import { describe, expect, it } from 'vitest'
import { seedCurriculum } from '../../src/course/curriculum'
import { computeStats } from '../../src/course/progress'
import type { RecordingMeta } from '../../src/types/studio'

const rec = (p: Partial<RecordingMeta>): RecordingMeta => ({ id: 'r', lessonId: 'l01', title: 't', duration: 60, width: 1920, height: 1080, requested: '1920x1080', frameRate: 30, mimeType: 'video/webm', format: 'webm', size: 1, storageKey: 'k', thumbnailKey: null, status: 'complete', segment: 1, language: 'pt-BR', chapters: [], scene: null, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...p })

describe('dashboard statistics reflect persisted data', () => {
  it('counts statuses, planned and produced time', () => {
    const c = seedCurriculum()
    c.lessons = c.lessons.map((l) => (l.id === 'l01' ? { ...l, status: 'recorded' } : l.id === 'l02' ? { ...l, status: 'published' } : l))
    const s = computeStats(c, [rec({ id: 'a', duration: 600 }), rec({ id: 'b', duration: 300, createdAt: '2026-02-01' }), rec({ id: 'c', status: 'failed', duration: 999 }), rec({ id: 'd', lessonId: null, duration: 50 })])
    expect(s).toMatchObject({ modules: 5, lessons: 30, recorded: 2, pending: 28, finalized: 1, published: 1, plannedMinutes: 1440, producedSeconds: 900 })
    expect(s.nextLesson?.id).toBe('l03')
    expect(s.lastRecording?.id).toBe('b')
    expect(s.byModule[0]).toMatchObject({ lessons: 7, recorded: 2, producedSeconds: 900 })
    expect(s.progress).toBeCloseTo((4 / 8 + 1) / 30)
  })
})
