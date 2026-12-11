import { describe, expect, it } from 'vitest'
import * as A from '../../src/studio/annotations/annotations'
import type { Annotation } from '../../src/types/studio'

const ann = (id: string, tool: Annotation['tool'] = 'pen', points: [number, number][] = [[0.1, 0.1], [0.2, 0.2]]): Annotation => ({ id, tool, color: '#fff', width: 6, points, createdAt: Date.now() })

describe('2D annotations', () => {
  it('supports add, undo, redo and clear', () => {
    let h = A.emptyHistory()
    h = A.add(h, ann('a')); h = A.add(h, ann('b'))
    expect(h.present.map((x) => x.id)).toEqual(['a', 'b'])
    h = A.undo(h); expect(h.present.map((x) => x.id)).toEqual(['a'])
    h = A.redo(h); expect(h.present.map((x) => x.id)).toEqual(['a', 'b'])
    h = A.clear(h); expect(h.present).toEqual([])
    h = A.undo(h); expect(h.present).toHaveLength(2)
    expect(A.undo(A.emptyHistory())).toEqual(A.emptyHistory())
  })
  it('a new action clears the redo stack', () => {
    let h = A.add(A.add(A.emptyHistory(), ann('a')), ann('b'))
    h = A.undo(h); h = A.add(h, ann('c'))
    expect(h.future).toEqual([])
  })
  it('never persists laser strokes', () => {
    expect(A.persistable([ann('a'), ann('l', 'laser')]).map((x) => x.id)).toEqual(['a'])
  })
  it('eraser hit-test finds strokes and shapes', () => {
    const items = [ann('line', 'line', [[0, 0.5], [1, 0.5]]), ann('box', 'rect', [[0.6, 0.6], [0.8, 0.8]])]
    expect(A.hitTest(items, [0.5, 0.505])?.id).toBe('line')
    expect(A.hitTest(items, [0.7, 0.7])?.id).toBe('box')
    expect(A.hitTest(items, [0.3, 0.9])).toBeNull()
  })
})
