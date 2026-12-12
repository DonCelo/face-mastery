/**
 * X-ray mode: the atlas anatomy follows the presenter's face in the camera picture.
 *
 * Tracking runs on the device (MediaPipe Face Landmarker, Apache-2.0, model and wasm served from this site): no video
 * leaves the browser. The overlay is rendered into its own transparent canvas at the camera's aspect ratio; the
 * compositor draws it over the camera with the same crop, zoom and mirror, so it lands in the recording.
 *
 * Adapted from "X-Ray Mirror" by Hashem Al-Ghaili (https://github.com/Hashem-Al-Ghaili/xray-mirror), MIT licence:
 * the x-ray shader, the face veil, the screen-space pinning and the jaw hinge follow that project. The anatomy is
 * Mastery Face's own Z-Anatomy atlas (CC BY-SA 4.0). See THIRD_PARTY_LICENSES.md.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { FaceLandmarker } from '@mediapipe/tasks-vision'
// pinned to 0.10.x: from 1.0 the library sends usage statistics to a Google endpoint, which the studio must not do
import wasmLoaderPath from 'mediapipe-wasm/vision_wasm_internal.js?url'
import wasmBinaryPath from 'mediapipe-wasm/vision_wasm_internal.wasm?url'
import { ATLAS_TO_FACE, FIT_POINTS, JAW_IDS, JAW_MAX_ANGLE, JAW_PIVOT } from './alignment'
import { approach, jawOpenScore, solveScreenFit, toColumnMajor, xrayShare } from './xrayMath'
import { colorFor, type LayerId } from '../../layers'
import type { XrayLayer, XraySettings } from '../../stores/xrayStore'

const BASE = import.meta.env.BASE_URL
const MODEL_URL = `${BASE}models/head-lite.glb`
const DRACO_URL = `${BASE}draco/`
const FACE_MODEL_URL = `${BASE}models/face_landmarker.task`
/** overlay resolution cap (the compositor scales it like the camera picture) */
const MAX_W = 1280

const VERT = /* glsl */ `
uniform mat4 uToHead;
varying vec3 vN; varying vec3 vV; varying vec3 vL;
void main() {
  vL = (uToHead * vec4(position, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`
const FRAG = /* glsl */ `
uniform vec3 uColor; uniform vec3 uSolidColor;
uniform float uOpacity, uGain, uMode, uClipOn, uFeather, uCutSoft; uniform vec4 uClip;
varying vec3 vN; varying vec3 vV; varying vec3 vL;
void main() {
  float soft = 1.0;
  if (uClipOn > 0.5) {
    float dcut = dot(uClip.xyz, vL) - uClip.w;           // cm inside the cut
    if (dcut < 0.0) discard;
    if (uCutSoft > 0.001) soft *= smoothstep(0.0, uCutSoft, dcut);
  }
  vec3 n = normalize(vN);
  float ndv = abs(dot(n, normalize(vV)));
  if (uFeather > 0.001) soft *= smoothstep(0.0, uFeather, ndv);
  float fade = smoothstep(-12.4, -9.2, vL.y);              // the neck fades out instead of ending in a hard edge
  if (uMode > 1.5) {                                       // flat veil that dims the real face
    gl_FragColor = vec4(uColor, uOpacity * fade * soft);
  } else if (uMode > 0.5) {                                // solid, lit
    vec3 fn = gl_FrontFacing ? n : -n;
    float d = max(dot(fn, normalize(vec3(0.35, 0.55, 0.76))), 0.0);
    float rim = pow(1.0 - ndv, 2.5);
    gl_FragColor = vec4(uSolidColor * (0.28 + 0.78 * d) * uGain + vec3(0.25) * rim, uOpacity * fade * soft);
  } else {                                                 // x-ray: edges glow, flat areas stay see-through
    float rim = pow(1.0 - ndv, 2.1);
    float a = clamp((0.035 + 0.95 * rim) * uGain * uOpacity * fade, 0.0, 1.0);
    gl_FragColor = vec4(uColor, a * soft);
  }
}`

type Kind = XrayLayer | 'veil' | 'outline' | 'highlight'
interface Part { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; kind: Kind; jaw: boolean; fixedMode?: number; gain: number }

/** x-ray glow colour per group, tuned for a dark veil */
const XRAY_COLOR: Record<string, string> = {
  bones: '#bfe3ff', muscles: '#ff6b5e', nerves: '#ffd84a', arteries: '#ff4d6d', veins: '#6f9bff', eyes: '#fff3a8', brain: '#ff9fc0',
}
/** layers with many overlapping surfaces get less light each */
const XRAY_GAIN: Record<string, number> = { bones: 0.7, muscles: 0.5, nerves: 0.9, arteries: 0.7, veins: 0.7, eyes: 0.9, brain: 0.4 }
const HEAVY: XrayLayer[] = ['bones', 'muscles', 'brain', 'vessels']
const XRAY_LAYERS = new Set<string>(['bones', 'muscles', 'nerves', 'vessels', 'eyes', 'brain'])
const IDENTITY = new THREE.Matrix4()

function makeMat(xray: string, solid: string, mode = 0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(xray) }, uSolidColor: { value: new THREE.Color(solid) }, uOpacity: { value: 1 }, uGain: { value: 1 },
      uMode: { value: mode }, uFeather: { value: 0 }, uCutSoft: { value: 0 }, uClipOn: { value: 0 }, uClip: { value: new THREE.Vector4(1, 0, 0, 0) },
      uToHead: { value: new THREE.Matrix4() },
    },
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
    blending: mode === 2 ? THREE.NormalBlending : THREE.AdditiveBlending,
  })
}

/** keep only what the shader reads, so geometries from different meshes can be merged */
function slim(g: THREE.BufferGeometry) {
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', g.getAttribute('position'))
  if (g.index) out.setIndex(g.index)
  return out
}

export class XrayEngine {
  readonly canvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(63, 16 / 9, 1, 10000)
  private baseProj = new THREE.Matrix4()
  private headGroup = new THREE.Group()
  private jawPivot = new THREE.Group()
  private parts: Part[] = []
  /** face-space geometry per anatomy id (jaw structures relative to the hinge) */
  private byId = new Map<string, { geo: THREE.BufferGeometry; jaw: boolean }>()
  private highlightKey = ''
  private tracker: FaceLandmarker | null = null
  private lastVideoTime = -1
  private lastTs = 0
  private lostAt = 0
  private head = { found: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scl: new THREE.Vector3(1, 1, 1), fitS: 1, fitX: 0, fitY: 0, jaw: 0 }
  private tmp = { m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), v: new THREE.Vector3(), fit: new THREE.Matrix4(), corr: new THREE.Matrix4() }
  private disposed = false

  private constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.width = 2; this.canvas.height = 2
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.renderer.setClearColor(0x000000, 0)
    this.headGroup.matrixAutoUpdate = false
    this.headGroup.visible = false
    this.scene.add(this.headGroup)
    this.jawPivot.position.fromArray(JAW_PIVOT)
    this.headGroup.add(this.jawPivot)
  }

  /** loads the face tracker and the atlas; rejects with a readable message */
  static async create(): Promise<XrayEngine> {
    const e = new XrayEngine()
    try {
      await Promise.all([e.loadTracker(), e.loadAnatomy()])
    } catch (err) {
      e.dispose()
      throw err
    }
    return e
  }

  private async loadTracker() {
    const { FaceLandmarker } = await import('@mediapipe/tasks-vision')
    const fileset = { wasmLoaderPath, wasmBinaryPath }
    const opts = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate }, runningMode: 'VIDEO' as const, numFaces: 1,
      outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    })
    try { this.tracker = await FaceLandmarker.createFromOptions(fileset, opts('GPU')) }
    catch { this.tracker = await FaceLandmarker.createFromOptions(fileset, opts('CPU')) }
  }

  private async loadAnatomy() {
    const draco = new DRACOLoader().setDecoderPath(DRACO_URL)
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(MODEL_URL)
    draco.dispose()
    const toFace = new THREE.Matrix4().set(...ATLAS_TO_FACE)
    const unpivot = new THREE.Matrix4().makeTranslation(-JAW_PIVOT[0], -JAW_PIVOT[1], -JAW_PIVOT[2])
    const groups = new Map<string, { geos: THREE.BufferGeometry[]; layer: LayerId; group: string; jaw: boolean; sid: string }>()
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      const ud = o.userData as Record<string, string>
      if (!mesh.isMesh || !ud.anatomyId) return
      const layer = ud.layer as LayerId
      const jaw = JAW_IDS.has(ud.anatomyId)
      const g = slim(mesh.geometry).applyMatrix4(mesh.matrixWorld).applyMatrix4(toFace)
      if (jaw) g.applyMatrix4(unpivot)
      g.computeVertexNormals()
      this.byId.set(ud.anatomyId, { geo: g, jaw })
      const group = layer === 'vessels' ? (colorFor(ud.structureId ?? ud.anatomyId, layer).startsWith('#d9') ? 'arteries' : 'veins') : layer
      const key = `${group}|${jaw ? 'jaw' : 'head'}`
      if (!groups.has(key)) groups.set(key, { geos: [], layer, group, jaw, sid: ud.structureId ?? ud.anatomyId })
      groups.get(key)!.geos.push(g)
    })
    if (!this.byId.size) throw new Error('O atlas 3D não trouxe estruturas anatômicas.')
    for (const { geos, layer, group, jaw, sid } of groups.values()) {
      const merged = mergeGeometries(geos, false)
      if (!merged) continue
      if (layer === 'skin') {
        this.add(merged, 'veil', '#04070d', '#04070d', -10, false, 2)
        this.add(merged, 'outline', '#6fb6ff', '#6fb6ff', 1, false, 0)
        continue
      }
      const order = { brain: 2, vessels: 3, muscles: 4, nerves: 5, bones: 6, eyes: 7, skin: 0 }[layer]
      const solid = layer === 'eyes' ? colorFor('organ.eyeball', layer) : colorFor(sid, layer)
      const p = this.add(merged, layer as XrayLayer, XRAY_COLOR[group] ?? '#ffffff', solid, order, jaw)
      p.gain = XRAY_GAIN[group] ?? 1
    }
    for (const jaw of [false, true]) this.add(new THREE.BufferGeometry(), 'highlight', '#ffd36b', '#ffd36b', 20, jaw)
  }

  private add(geo: THREE.BufferGeometry, kind: Kind, xray: string, solid: string, order: number, jaw: boolean, mode?: number): Part {
    const mesh = new THREE.Mesh(geo, makeMat(xray, solid, mode))
    mesh.renderOrder = order
    mesh.frustumCulled = false
    ;(jaw ? this.jawPivot : this.headGroup).add(mesh)
    const part: Part = { mesh, kind, jaw, fixedMode: mode, gain: 1 }
    this.parts.push(part)
    return part
  }

  /** run the tracker on a new camera frame and redraw the overlay; returns whether a face is being tracked */
  process(video: HTMLVideoElement, S: XraySettings, selected: string[]): boolean {
    if (this.disposed || !this.tracker || !video.videoWidth || video.readyState < 2) return false
    this.resize(video.videoWidth, video.videoHeight)
    const now = performance.now()
    if (video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime
      const ts = Math.max(now, this.lastTs + 1)
      this.lastTs = ts
      const r = this.tracker.detectForVideo(video, ts)
      const mat = r.facialTransformationMatrixes?.[0]
      const lms = r.faceLandmarks?.[0]
      if (mat && lms) { this.updateHead(mat.data, lms, jawOpenScore(r.faceBlendshapes?.[0]?.categories), S); this.lostAt = 0 }
      else if (this.head.found) {
        if (!this.lostAt) this.lostAt = now
        else if (now - this.lostAt > 400) { this.head.found = false; this.headGroup.visible = false }
      }
    }
    this.setHighlight(S.highlight ? selected : [])
    this.applyLayers(S)
    this.renderer.clear()
    if (this.head.found) this.renderer.render(this.scene, this.cam)
    return this.head.found
  }

  private resize(vw: number, vh: number) {
    const w = Math.min(MAX_W, vw), h = Math.round((w * vh) / vw)
    if (this.canvas.width === w && this.canvas.height === h) return
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(w, h, false)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
    this.baseProj.copy(this.cam.projectionMatrix)
  }

  private updateHead(data: ArrayLike<number>, lms: { x: number; y: number }[], jawOpen: number, S: XraySettings) {
    const { m, p, q, s, v, fit, corr } = this.tmp
    const h = this.head
    m.fromArray(toColumnMajor(data))
    m.decompose(p, q, s)
    if (!h.found) { h.pos.copy(p); h.quat.copy(q); h.scl.copy(s); h.fitS = 1; h.fitX = h.fitY = 0 }
    else { h.pos.lerp(p, 0.6); h.quat.slerp(q, 0.55); h.scl.lerp(s, 0.5) }
    h.found = true
    h.jaw = approach(h.jaw, jawOpen, 0.6)
    m.compose(h.pos, h.quat, h.scl)

    // pin the model to the face on screen: compare where key points project with where the tracker saw them
    const P: [number, number][] = [], Q: [number, number][] = []
    for (const [id, pt] of Object.entries(FIT_POINTS)) {
      const l = lms[Number(id)]
      if (!l) continue
      v.fromArray(pt).applyMatrix4(m).applyMatrix4(this.baseProj)
      P.push([v.x, v.y]); Q.push([l.x * 2 - 1, 1 - l.y * 2])
    }
    const f = solveScreenFit(P, Q)
    h.fitS = approach(h.fitS, f.s, 0.5)
    h.fitX = approach(h.fitX, f.x, 0.7)
    h.fitY = approach(h.fitY, f.y, 0.7)
    corr.set(h.fitS, 0, 0, h.fitX, 0, h.fitS, 0, h.fitY, 0, 0, 1, 0, 0, 0, 0, 1)
    this.cam.projectionMatrix.copy(this.baseProj).premultiply(corr)
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert()

    // the professor's manual fit: size, per-axis stretch and position (cm)
    const F = S.fit
    fit.makeScale(F.scale * F.width, F.scale * F.height, F.scale * F.depth).setPosition(-F.x, F.y, F.z)
    this.headGroup.matrix.copy(m).multiply(fit)
    this.headGroup.matrixWorldNeedsUpdate = true
    this.headGroup.visible = true
    this.jawPivot.rotation.x = Math.min(1, Math.max(0, h.jaw)) * JAW_MAX_ANGLE
  }

  private setHighlight(ids: string[]) {
    const key = ids.join('|')
    if (key === this.highlightKey) return
    this.highlightKey = key
    for (const jaw of [false, true]) {
      const part = this.parts.find((p) => p.kind === 'highlight' && p.jaw === jaw)!
      const geos = ids.map((id) => this.byId.get(id)).filter((x): x is { geo: THREE.BufferGeometry; jaw: boolean } => !!x && x.jaw === jaw).map((x) => x.geo)
      part.mesh.geometry.dispose()
      part.mesh.geometry = (geos.length ? mergeGeometries(geos, false) : null) ?? new THREE.BufferGeometry()
    }
  }

  private applyLayers(S: XraySettings) {
    let clipOn = 0, cx = 1, cy = 0, cw = 0
    if (S.reveal === 'left') { clipOn = 1; cx = 1; cw = (S.cut - 0.5) * 16 }
    if (S.reveal === 'right') { clipOn = 1; cx = -1; cw = (S.cut - 0.5) * 16 }
    if (S.reveal === 'top') { clipOn = 1; cx = 0; cy = 1; cw = -9 + (1 - S.cut) * 22 }
    if (S.reveal === 'bottom') { clipOn = 1; cx = 0; cy = -1; cw = -(-9 + S.cut * 22) }
    this.jawPivot.updateMatrix()
    const heavy = HEAVY.filter((l) => S.layers[l]).length
    const share = xrayShare(heavy)
    const solid = S.style === 'solid'
    for (const part of this.parts) {
      const { mesh, kind } = part
      const u = mesh.material.uniforms
      const fixed = part.fixedMode !== undefined
      if (!fixed) {
        const mode = solid && kind !== 'highlight' ? 1 : 0
        if (u.uMode.value !== mode) {
          u.uMode.value = mode
          mesh.material.blending = mode ? THREE.NormalBlending : THREE.AdditiveBlending
          mesh.material.depthTest = mesh.material.depthWrite = !!mode
          mesh.material.needsUpdate = true
        }
      }
      mesh.visible = kind === 'veil' || kind === 'highlight' ? true : kind === 'outline' ? S.outline : XRAY_LAYERS.has(kind) && S.layers[kind as XrayLayer]
      if (kind === 'veil') u.uOpacity.value = 1 - S.face
      else if (kind === 'highlight') u.uGain.value = 2.2 * S.intensity
      else if (kind === 'outline') u.uGain.value = S.intensity * 0.35
      else u.uGain.value = solid ? Math.min(1.25, 0.6 + 0.4 * S.intensity) : S.intensity * part.gain * share
      u.uClipOn.value = clipOn
      ;(u.uClip.value as THREE.Vector4).set(cx, cy, 0, cw)
      u.uFeather.value = S.feather * 0.75
      u.uCutSoft.value = S.feather * 5
      ;(u.uToHead.value as THREE.Matrix4).copy(part.jaw ? this.jawPivot.matrix : IDENTITY)
    }
  }

  dispose() {
    this.disposed = true
    this.tracker?.close()
    this.tracker = null
    for (const p of this.parts) { p.mesh.material.dispose() }
    for (const { geo } of this.byId.values()) geo.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
