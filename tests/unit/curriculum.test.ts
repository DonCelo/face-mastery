import { describe, expect, it } from 'vitest'
import seed from '../../src/course/data/course-curriculum.json'
import { curriculumToCsv, curriculumToJson, lessonNumbers, modulePlannedMinutes, orderedLessons, seedCurriculum, totalPlannedMinutes, validateCurriculum } from '../../src/course/curriculum'
import { sceneForFormat, SCENE_BY_ID } from '../../src/studio/scenes/scenes'

describe('initial curriculum (course-curriculum.json)', () => {
  const c = seedCurriculum('2026-01-01T00:00:00.000Z')
  it('has exactly 5 modules', () => expect(c.modules).toHaveLength(5))
  it('has exactly 30 lessons', () => expect(orderedLessons(c)).toHaveLength(30))
  it('sums to exactly 1,440 planned minutes', () => expect(totalPlannedMinutes(c)).toBe(1440))
  it('module workloads match the official hours (5h, 3h, 8h, 4h, 4h)', () => {
    expect(c.modules.map((m) => m.plannedDuration)).toEqual([300, 180, 480, 240, 240])
    for (const m of c.modules) expect(modulePlannedMinutes(c, m.id)).toBe(m.plannedDuration)
  })
  it('lessons per module are 7, 5, 9, 5, 4', () => expect(seed.modules.map((m) => m.lessons.length)).toEqual([7, 5, 9, 5, 4]))
  it('numbers lessons 1..30 in sequence with unique ids', () => {
    const nums = lessonNumbers(c)
    expect(orderedLessons(c).map((l) => nums[l.id])).toEqual(Array.from({ length: 30 }, (_, i) => i + 1))
    expect(new Set(c.lessons.map((l) => l.id)).size).toBe(30)
  })
  it('keeps titles, durations and formats exactly as specified', () => {
    const l = orderedLessons(c)
    expect(l[0]).toMatchObject({ id: 'l01', title: 'Anatomia facial em camadas', plannedDuration: 40, format: 'Professor + Atlas 3D' })
    expect(l[20]).toMatchObject({ title: 'Cirurgia ao vivo comentada', plannedDuration: 130, format: 'Cirurgia integral comentada' })
    expect(l[29]).toMatchObject({ title: 'Masterclass: discussão de casos complexos', plannedDuration: 90, format: 'Masterclass interativa' })
    expect(l[16]).toMatchObject({ title: 'Sutura RoundBlock e vetores de tração', plannedDuration: 60 })
  })
  it('starts every lesson as "not_started" in pt-BR', () => {
    for (const l of c.lessons) { expect(l.status).toBe('not_started'); expect(l.language).toBe('pt-BR') }
  })
  it('maps every lesson format to an existing scene', () => {
    for (const l of c.lessons) expect(SCENE_BY_ID[sceneForFormat(l.format)]).toBeDefined()
    expect(sceneForFormat('Professor + Atlas 3D')).toBe('presenter_anatomy')
  })
  it('exports CSV with a header and 30 rows', () => {
    const lines = curriculumToCsv(c).trim().split('\n')
    expect(lines).toHaveLength(31)
    expect(lines[0]).toContain('duracao_planejada_min')
    expect(lines[1]).toContain('Anatomia facial em camadas')
  })
  it('exports JSON that validates and round-trips', () => {
    const parsed = JSON.parse(curriculumToJson(c))
    expect(validateCurriculum(parsed)).toBe(true)
    expect(parsed.lessons).toHaveLength(30)
  })
  it('rejects invalid curricula', () => {
    expect(validateCurriculum(null)).toBe(false)
    expect(validateCurriculum({ course: {}, modules: [], lessons: [{ id: 'x', moduleId: 'nope', title: 't', plannedDuration: 1 }] })).toBe(false)
  })
})
