import { describe, expect, it, beforeEach } from 'vitest'
import { jawOpenScore, solveScreenFit, toColumnMajor, xrayShare } from '../../src/studio/xray/xrayMath'
import { DEFAULT_XRAY, loadXray, useXray } from '../../src/stores/xrayStore'
import { ATLAS_TO_FACE, FIT_POINTS, JAW_IDS } from '../../src/studio/xray/alignment'
import { DEFAULT_SHORTCUTS } from '../../src/stores/settingsStore'

describe('x-ray math', () => {
  it('keeps a column-major matrix and transposes a row-major one', () => {
    const col = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 4, -50, 1]
    expect(toColumnMajor(col)).toEqual(col)
    const row = [1, 0, 0, 3, 0, 1, 0, 4, 0, 0, 1, -50, 0, 0, 0, 1]
    expect(toColumnMajor(row)).toEqual(col)
  })

  it('recovers scale and shift between projected and tracked points', () => {
    const P: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1]]
    const Q = P.map(([x, y]) => [1.2 * x + 0.1, 1.2 * y - 0.3] as [number, number])
    const f = solveScreenFit(P, Q)
    expect(f.s).toBeCloseTo(1.2)
    expect(f.x).toBeCloseTo(0.1)
    expect(f.y).toBeCloseTo(-0.3)
  })

  it('clamps the scale so one bad frame cannot blow the model up', () => {
    const P: [number, number][] = [[0, 0], [1, 0]]
    expect(solveScreenFit(P, [[0, 0], [10, 0]]).s).toBe(1.6)
    expect(solveScreenFit(P, [[0, 0], [0.01, 0]]).s).toBe(0.6)
    expect(solveScreenFit([], [])).toEqual({ s: 1, x: 0, y: 0 })
  })

  it('reads jawOpen from the blendshapes and shares light between layers', () => {
    expect(jawOpenScore([{ categoryName: 'mouthSmile', score: 0.4 }, { categoryName: 'jawOpen', score: 0.7 }])).toBe(0.7)
    expect(jawOpenScore(undefined)).toBe(0)
    expect(xrayShare(1)).toBe(1)
    expect(xrayShare(3)).toBeLessThan(xrayShare(2))
  })

  it('maps the atlas eyes in front of the face centre, at eye level (face space, cm)', () => {
    const M = ATLAS_TO_FACE
    const apply = (p: number[]) => [0, 1, 2].map((r) => M[r * 4] * p[0] + M[r * 4 + 1] * p[1] + M[r * 4 + 2] * p[2] + M[r * 4 + 3])
    // atlas left eyeball centre (metres)
    const [x, y, z] = apply([0.0305, 1.5907, 0.0645])
    expect(x).toBeGreaterThan(2.5); expect(x).toBeLessThan(4)
    expect(Math.abs(y - FIT_POINTS[33][1])).toBeLessThan(1.5)
    expect(z).toBeGreaterThan(1); expect(z).toBeLessThan(5)
    expect(JAW_IDS.has('bone.mandible')).toBe(true)
  })
})

describe('x-ray settings', () => {
  beforeEach(() => localStorage.clear())

  it('starts off and persists settings, not the on/off state', () => {
    useXray.getState().setEnabled(true)
    useXray.getState().setLayer('nerves', true)
    useXray.getState().setFit({ scale: 1.1 })
    const saved = loadXray()
    expect(saved.layers.nerves).toBe(true)
    expect(saved.fit.scale).toBe(1.1)
    expect('enabled' in saved).toBe(false)
    useXray.getState().resetFit()
    expect(loadXray().fit).toEqual(DEFAULT_XRAY.fit)
    useXray.getState().setEnabled(false)
  })

  it('fills in defaults for older or broken saved settings', () => {
    localStorage.setItem('mastery-face:xray', JSON.stringify({ layers: { brain: true } }))
    const s = loadXray()
    expect(s.layers.brain).toBe(true)
    expect(s.layers.bones).toBe(true)
    expect(s.fit).toEqual(DEFAULT_XRAY.fit)
    localStorage.setItem('mastery-face:xray', '{oops')
    expect(loadXray()).toEqual(DEFAULT_XRAY)
  })

  it('has a shortcut that does not clash with the others', () => {
    const combos = Object.values(DEFAULT_SHORTCUTS)
    expect(DEFAULT_SHORTCUTS.xray).toBe('Alt+Y')
    expect(new Set(combos).size).toBe(combos.length)
  })
})
