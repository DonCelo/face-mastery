/** Pure helpers for the X-ray mode (no three.js, no DOM), so they can be unit tested. */

/**
 * MediaPipe returns the 4x4 facial transformation matrix as 16 numbers. Depending on the build the translation is
 * in elements 12..14 (column-major, what THREE.Matrix4.fromArray expects) or in 3, 7, 11 (row-major).
 * Returns a column-major copy.
 */
export function toColumnMajor(data: ArrayLike<number>): number[] {
  const m = Array.from(data)
  const colT = Math.abs(m[12]) + Math.abs(m[13]) + Math.abs(m[14])
  const rowT = Math.abs(m[3]) + Math.abs(m[7]) + Math.abs(m[11])
  if (colT < 1e-6 && rowT > 1e-3) return [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3].map((r) => m[r * 4 + c]))
  return m
}

export interface ScreenFit { s: number; x: number; y: number }

/**
 * Least-squares scale + shift (in clip space) that moves the projected model points P onto the tracked points Q.
 * The scale is clamped so one bad frame can't blow the model up.
 */
export function solveScreenFit(P: [number, number][], Q: [number, number][], min = 0.6, max = 1.6): ScreenFit {
  const n = Math.min(P.length, Q.length)
  if (!n) return { s: 1, x: 0, y: 0 }
  let pmx = 0, pmy = 0, qmx = 0, qmy = 0
  for (let i = 0; i < n; i++) { pmx += P[i][0]; pmy += P[i][1]; qmx += Q[i][0]; qmy += Q[i][1] }
  pmx /= n; pmy /= n; qmx /= n; qmy /= n
  let num = 0, den = 0
  for (let i = 0; i < n; i++) {
    const ax = P[i][0] - pmx, ay = P[i][1] - pmy
    num += ax * (Q[i][0] - qmx) + ay * (Q[i][1] - qmy)
    den += ax * ax + ay * ay
  }
  const s = Math.max(min, Math.min(max, den > 1e-9 ? num / den : 1))
  return { s, x: qmx - s * pmx, y: qmy - s * pmy }
}

/** exponential smoothing toward a target; k = share of the gap closed per frame */
export const approach = (cur: number, target: number, k: number) => cur + (target - cur) * k

/** jawOpen blendshape score from a Face Landmarker result's categories */
export function jawOpenScore(categories: { categoryName: string; score: number }[] | undefined): number {
  return categories?.find((c) => c.categoryName === 'jawOpen')?.score ?? 0
}

/** several glowing layers at once wash out to white: each gets a lower share of the light */
export function xrayShare(heavyLayers: number): number {
  return 1 / (0.4 + 0.6 * Math.max(1, heavyLayers))
}
