// Computes the fixed transform that places the atlas (public/models/head-lite.glb, metres, +x = anatomical left)
// in the face space of the X-Ray Mirror (Hashem Al-Ghaili, MIT): centimetres, aligned to MediaPipe's canonical face.
// Both skulls come from BodyParts3D, so a similarity fit (scale + rotation + translation) of the cranium and
// mandible point clouds, refined by trimmed ICP, lines them up closely.
//
// Usage: node scripts/xray-align.mjs "/path/to/xray-mirror/index.html"
// Paste the printed matrix into src/studio/xray/alignment.ts (ATLAS_TO_FACE).
import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco3d from 'draco3dgltf'

const htmlPath = process.argv[2]
if (!htmlPath) { console.error('usage: node scripts/xray-align.mjs <xray-mirror index.html>'); process.exit(1) }

// ---- X-Ray Mirror meshes (quantised uint16 positions, base64 in the page) ----
const html = readFileSync(htmlPath, 'utf8')
const meta = JSON.parse(html.match(/<script id="meshmeta" type="application\/json">([\s\S]*?)<\/script>/)[1])
const bin = Buffer.from(html.match(/<script id="meshdata" type="application\/octet-stream">([\s\S]*?)<\/script>/)[1].trim(), 'base64')
const u8 = new Uint8Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength))
function xrayPoints(name) {
  const m = meta.meshes.find((x) => x.name === name)
  const q = new Uint16Array(u8.buffer, m.offV, m.nv * 3), out = []
  for (let i = 0; i < m.nv; i++) out.push([0, 1, 2].map((k) => m.min[k] + (q[i * 3 + k] / 65535) * m.size[k]))
  return out
}
const target = [...xrayPoints('cranium'), ...xrayPoints('jaw')]

// ---- atlas bones ----
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() })
const doc = await io.read(new URL('../public/models/head-lite.glb', import.meta.url).pathname)
const SKIP = /cartilage|hyoid|atlas_c1|axis_c2/
const source = []
for (const n of doc.getRoot().listNodes()) {
  const ex = n.getExtras()
  if (ex.layer !== 'bones' || SKIP.test(String(ex.anatomyId))) continue
  const pos = n.getMesh()?.listPrimitives()[0]?.getAttribute('POSITION')
  if (!pos) continue
  const v = [0, 0, 0]
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); source.push([...v]) }
}

// ---- helpers ----
const sample = (pts, n) => { const step = Math.max(1, Math.floor(pts.length / n)); return pts.filter((_, i) => i % step === 0) }
const S = sample(source, 2500), T = sample(target, 9000)
const mean = (P) => P.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map((x) => x / P.length)
const apply = (M, p) => [0, 1, 2].map((r) => M[r][0] * p[0] + M[r][1] * p[1] + M[r][2] * p[2] + M[r][3])

// 3x3 SVD through Jacobi eigen-decomposition of A^T A (good enough for a 3x3 cross-covariance)
function jacobiEigen(A) {
  const a = A.map((r) => [...r]), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (let sweep = 0; sweep < 60; sweep++) {
    for (let p = 0; p < 2; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-15) continue
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q])
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk }
      for (let k = 0; k < 3; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq }
    }
  }
  return { values: [a[0][0], a[1][1], a[2][2]], vectors: V }
}
const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]))
const tr = (A) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[j][i]))
const det = (A) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0])

/** Umeyama: similarity transform mapping P onto Q */
function umeyama(P, Q) {
  const mp = mean(P), mq = mean(Q)
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  let varP = 0
  for (let i = 0; i < P.length; i++) {
    const a = [P[i][0] - mp[0], P[i][1] - mp[1], P[i][2] - mp[2]], b = [Q[i][0] - mq[0], Q[i][1] - mq[1], Q[i][2] - mq[2]]
    varP += a[0] * a[0] + a[1] * a[1] + a[2] * a[2]
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r][c] += b[r] * a[c]
  }
  // C = U S V^T ; R = U D V^T
  const { values, vectors: V } = jacobiEigen(mul(tr(C), C))
  const order = [0, 1, 2].sort((i, j) => values[j] - values[i])
  const Vs = V.map((r) => order.map((k) => r[k]))
  const sv = order.map((k) => Math.sqrt(Math.max(values[k], 0)))
  const CV = mul(C, Vs)
  const U = CV.map((r) => r.map((x, k) => (sv[k] > 1e-12 ? x / sv[k] : 0)))
  if (sv[2] < 1e-9 * sv[0]) {
    // degenerate (flat) cloud: complete U with a cross product
    const u0 = [U[0][0], U[1][0], U[2][0]], u1 = [U[0][1], U[1][1], U[2][1]]
    const u2 = [u0[1] * u1[2] - u0[2] * u1[1], u0[2] * u1[0] - u0[0] * u1[2], u0[0] * u1[1] - u0[1] * u1[0]]
    for (let r = 0; r < 3; r++) U[r][2] = u2[r]
  }
  const d = det(U) * det(Vs) < 0 ? -1 : 1
  const D = [[1, 0, 0], [0, 1, 0], [0, 0, d]]
  const R = mul(mul(U, D), tr(Vs))
  const scale = (sv[0] + sv[1] + d * sv[2]) / varP
  const t = [0, 1, 2].map((r) => mq[r] - scale * (R[r][0] * mp[0] + R[r][1] * mp[1] + R[r][2] * mp[2]))
  return R.map((row, r) => [...row.map((x) => x * scale), t[r]])
}

// initial guess: metres -> cm and centroids together
const ms = mean(S), mt = mean(T)
let M = [[100, 0, 0, mt[0] - 100 * ms[0]], [0, 100, 0, mt[1] - 100 * ms[1]], [0, 0, 100, mt[2] - 100 * ms[2]]]
let err = 0
const nearest = (p, Q) => {
  let best = Infinity, bi = 0
  for (let j = 0; j < Q.length; j++) { const dx = Q[j][0] - p[0], dy = Q[j][1] - p[1], dz = Q[j][2] - p[2], dd = dx * dx + dy * dy + dz * dz; if (dd < best) { best = dd; bi = j } }
  return { j: bi, d: best }
}
const T2 = sample(target, 2500)
for (let it = 0; it < 40; it++) {
  // symmetric matching (atlas -> X-Ray and X-Ray -> atlas) so the fit cannot shrink into the denser parts
  const moved = S.map((p) => apply(M, p))
  const fwd = moved.map((p, i) => { const n = nearest(p, T); return { a: S[i], b: T[n.j], d: n.d } })
  const bwd = T2.map((q) => { const n = nearest(q, moved); return { a: S[n.j], b: q, d: n.d } })
  const trim = (L) => L.sort((x, y) => x.d - y.d).slice(0, Math.floor(L.length * 0.85))
  const keep = [...trim(fwd), ...trim(bwd)]
  err = Math.sqrt(keep.reduce((a, k) => a + k.d, 0) / keep.length)
  M = umeyama(keep.map((k) => k.a), keep.map((k) => k.b))
}
const scale = Math.cbrt(det(M.map((r) => r.slice(0, 3))))
console.log(`trimmed RMS ${err.toFixed(3)} cm, scale ${scale.toFixed(2)}`)
// three.js Matrix4.set() takes row-major arguments
console.log(`export const ATLAS_TO_FACE = [\n${[...M, [0, 0, 0, 1]].map((r) => '  ' + r.map((x) => +x.toFixed(5)).join(', ')).join(',\n')},\n] as const`)
