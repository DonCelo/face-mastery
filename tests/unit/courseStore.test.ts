// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { useCourseStore, flushCurriculum, CURRICULUM_KEY } from '../../src/stores/courseStore'
import { kvGet, resetDB } from '../../src/services/db'
import { lessonsOf, orderedLessons, totalPlannedMinutes } from '../../src/course/curriculum'
import type { Curriculum } from '../../src/types/course'

const S = () => useCourseStore.getState()
beforeEach(async () => { await resetDB(); useCourseStore.setState({ ready: false }); await S().load() })

describe('curriculum persistence & editing', () => {
  it('seeds and persists the curriculum on first load', async () => {
    const stored = await kvGet<Curriculum>(CURRICULUM_KEY)
    expect(stored?.lessons).toHaveLength(30)
    expect((await S().listVersions())[0].label).toMatch(/inicial/)
  })
  it('persists edits to IndexedDB and reloads them', async () => {
    S().updateLesson('l01', { title: 'Anatomia facial em camadas (rev.)', plannedDuration: 45 })
    await flushCurriculum()
    useCourseStore.setState({ ready: false, curriculum: { ...S().curriculum, lessons: [] } })
    await S().load()
    expect(S().curriculum.lessons.find((l) => l.id === 'l01')).toMatchObject({ title: 'Anatomia facial em camadas (rev.)', plannedDuration: 45 })
    expect(totalPlannedMinutes(S().curriculum)).toBe(1445)
  })
  it('reorders lessons inside a module (drag and drop)', () => {
    S().moveLesson('l03', 'm1', 0)
    expect(lessonsOf(S().curriculum, 'm1').map((l) => l.id).slice(0, 3)).toEqual(['l03', 'l01', 'l02'])
    expect(orderedLessons(S().curriculum)[0].id).toBe('l03')
  })
  it('moves a lesson to another module', () => {
    S().moveLesson('l08', 'm1', 7)
    expect(lessonsOf(S().curriculum, 'm1').map((l) => l.id).at(-1)).toBe('l08')
    expect(lessonsOf(S().curriculum, 'm2')).toHaveLength(4)
    expect(lessonsOf(S().curriculum, 'm2').map((l) => l.order)).toEqual([0, 1, 2, 3])
  })
  it('duplicates right after the original and archives lessons', () => {
    const id = S().duplicateLesson('l02')
    expect(lessonsOf(S().curriculum, 'm1').map((l) => l.id).slice(1, 3)).toEqual(['l02', id])
    S().archiveLesson(id)
    expect(orderedLessons(S().curriculum)).toHaveLength(30)
    expect(lessonsOf(S().curriculum, 'm1', true)).toHaveLength(8)
  })
  it('adds modules and lessons', () => {
    const m = S().addModule('Módulo bônus')
    S().addLesson(m, { title: 'Aula extra', plannedDuration: 20 })
    expect(S().curriculum.modules).toHaveLength(6)
    expect(orderedLessons(S().curriculum).at(-1)?.title).toBe('Aula extra')
  })
  it('versions the curriculum and restores a version', async () => {
    const v = await S().saveVersion('antes da mudança')
    expect(S().curriculum.course.version).toBe(2)
    S().updateLesson('l05', { title: 'mudado' })
    await S().restoreVersion(v.id)
    expect(S().curriculum.lessons.find((l) => l.id === 'l05')?.title).toBe('Vascularização e segurança cirúrgica')
    const labels = (await S().listVersions()).map((x) => x.label)
    expect(labels).toContain('Backup automático antes de restaurar')
  })
  it('updates lesson status', () => {
    S().setStatus('l01', 'recorded')
    expect(S().curriculum.lessons.find((l) => l.id === 'l01')?.status).toBe('recorded')
  })
})
