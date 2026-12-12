import type { Annotation, BackgroundId, CameraStyle, Rect, SceneLayout } from '../../types/studio'
import { drawAnnotations } from '../annotations/annotations'

export const PALETTE = { midnight: '#0B1422', deep: '#142338', gold: '#D7B77C', slate: '#23354B', pearl: '#F3F4F6' }
export const ATLAS_CREDIT = '3D anatomy: Z-Anatomy (based on BodyParts3D © DBCLS) · CC BY-SA 4.0'

export interface Branding {
  show: boolean
  platform: string
  course: string
  lessonLine: string
  professor: string
  professorTitle: string
  credentials: string
  institution: string
  logos: HTMLImageElement[]
}

export interface FrameSources {
  camera: HTMLVideoElement | null
  atlas: HTMLCanvasElement | null
  media: HTMLImageElement | HTMLVideoElement | null
  customBackground: HTMLImageElement | null
  /** X-ray overlay rendered at the camera's aspect ratio (null when the mode is off or no face is tracked) */
  xray?: HTMLCanvasElement | null
}

export interface FrameState {
  layout: SceneLayout
  background: BackgroundId
  camera: CameraStyle
  branding: Branding
  annotations: Annotation[]
  atlasLabel: string | null
  /** add the Z-Anatomy CC BY-SA credit whenever the atlas is visible */
  credit: boolean
}

const px = (r: Rect, W: number, H: number) => ({ x: r.x * W, y: r.y * H, w: r.w * W, h: r.h * H })

/** procedural backgrounds: no external images, so nothing is fetched while recording */
export function drawBackground(ctx: CanvasRenderingContext2D, id: BackgroundId, W: number, H: number, custom: HTMLImageElement | null) {
  const s = W / 1920
  if (id === 'custom' && custom && custom.naturalWidth) { drawCover(ctx, custom, custom.naturalWidth, custom.naturalHeight, 0, 0, W, H); return }
  if (id === 'black_minimal') { ctx.fillStyle = '#050608'; ctx.fillRect(0, 0, W, H); return }
  if (id === 'white_academic') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f6f7f9'); g.addColorStop(1, '#e3e6eb')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = PALETTE.gold; ctx.fillRect(0, H - 6 * s, W, 6 * s)
    return
  }
  // navy family: radial glow + indirect light + subtle gold lines
  const g = ctx.createRadialGradient(W * 0.5, H * 0.35, 0, W * 0.5, H * 0.5, W * 0.75)
  if (id === 'anatomy_lab') { g.addColorStop(0, '#1d3a44'); g.addColorStop(1, '#071317') }
  else if (id === 'auditorium') { g.addColorStop(0, '#22385a'); g.addColorStop(1, '#070d18') }
  else { g.addColorStop(0, PALETTE.slate); g.addColorStop(0.55, PALETTE.deep); g.addColorStop(1, PALETTE.midnight) }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.globalAlpha = 0.18
  ctx.strokeStyle = PALETTE.gold
  ctx.lineWidth = 1.5 * s
  if (id === 'auditorium') {
    // tiered seating arcs + large digital panel glow
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(W / 2, H * 1.25, W * (0.45 + i * 0.08), H * (0.35 + i * 0.07), 0, Math.PI, 2 * Math.PI); ctx.stroke() }
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#5b8fd6'; ctx.fillRect(W * 0.34, H * 0.08, W * 0.62, H * 0.66)
  } else if (id === 'anatomy_lab') {
    for (let x = 0; x < W; x += 80 * s) { ctx.beginPath(); ctx.moveTo(x, H * 0.82); ctx.lineTo(x + 40 * s, H); ctx.stroke() }
  } else {
    ctx.beginPath(); ctx.moveTo(0, H * 0.86); ctx.lineTo(W, H * 0.86); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(W * 0.06, 0); ctx.lineTo(W * 0.06, H); ctx.stroke()
  }
  ctx.restore()
}

export function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, x: number, y: number, w: number, h: number, zoom = 1, mirror = false) {
  if (!sw || !sh) return
  const scale = Math.max(w / sw, h / sh) * zoom
  const cw = w / scale, ch = h / scale
  const cx = (sw - cw) / 2, cy = (sh - ch) / 2
  ctx.save()
  if (mirror) { ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(src, cx, cy, cw, ch, 0, 0, w, h) }
  else ctx.drawImage(src, cx, cy, cw, ch, x, y, w, h)
  ctx.restore()
}

export function drawContain(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, x: number, y: number, w: number, h: number) {
  if (!sw || !sh) return
  const scale = Math.min(w / sw, h / sh)
  const dw = sw * scale, dh = sh * scale
  ctx.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function shapePath(ctx: CanvasRenderingContext2D, style: CameraStyle, x: number, y: number, w: number, h: number, full: boolean) {
  if (style.shape === 'circle' && !full) { const d = Math.min(w, h); ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, d / 2, 0, Math.PI * 2); return { x: x + (w - d) / 2, y: y + (h - d) / 2, w: d, h: d } }
  roundedPath(ctx, x, y, w, h, style.shape === 'rounded' && !full ? Math.min(w, h) * 0.08 : 0)
  return { x, y, w, h }
}

export function drawFrame(ctx: CanvasRenderingContext2D, W: number, H: number, st: FrameState, src: FrameSources, now = Date.now()) {
  const s = W / 1920
  drawBackground(ctx, st.background, W, H, src.customBackground)
  let atlasShown = false
  for (const { kind, rect } of st.layout.sources) {
    const r = px(rect, W, H)
    const full = rect.w >= 0.999 && rect.h >= 0.999
    if (kind === 'atlas') {
      atlasShown = true
      ctx.save()
      roundedPath(ctx, r.x, r.y, r.w, r.h, full ? 0 : 14 * s)
      ctx.clip()
      ctx.fillStyle = '#0d141d'; ctx.fillRect(r.x, r.y, r.w, r.h)
      if (src.atlas && src.atlas.width) drawCover(ctx, src.atlas, src.atlas.width, src.atlas.height, r.x, r.y, r.w, r.h)
      ctx.restore()
      if (!full) { ctx.strokeStyle = 'rgba(215,183,124,.35)'; ctx.lineWidth = 2 * s; roundedPath(ctx, r.x, r.y, r.w, r.h, 14 * s); ctx.stroke() }
      if (st.atlasLabel) chip(ctx, st.atlasLabel, r.x + 18 * s, r.y + 18 * s, s)
    } else if (kind === 'media') {
      ctx.save()
      roundedPath(ctx, r.x, r.y, r.w, r.h, 14 * s); ctx.fillStyle = '#0a0f17'; ctx.fill(); ctx.clip()
      const m = src.media
      if (m instanceof HTMLVideoElement && m.videoWidth) drawContain(ctx, m, m.videoWidth, m.videoHeight, r.x, r.y, r.w, r.h)
      else if (m instanceof HTMLImageElement && m.naturalWidth) drawContain(ctx, m, m.naturalWidth, m.naturalHeight, r.x, r.y, r.w, r.h)
      else { ctx.fillStyle = 'rgba(243,244,246,.35)'; ctx.font = `${22 * s}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Selecione um material da aula', r.x + r.w / 2, r.y + r.h / 2) }
      ctx.restore()
    } else if (kind === 'whiteboard') {
      ctx.save(); roundedPath(ctx, r.x, r.y, r.w, r.h, 14 * s); ctx.fillStyle = '#fbfbf8'; ctx.fill(); ctx.restore()
    } else if (kind === 'camera') {
      const v = src.camera
      if (!v || !v.videoWidth) continue
      ctx.save()
      ctx.globalAlpha = st.camera.opacity
      const box = shapePath(ctx, st.camera, r.x, r.y, r.w, r.h, full)
      ctx.clip()
      drawCover(ctx, v, v.videoWidth, v.videoHeight, box.x, box.y, box.w, box.h, st.camera.zoom, st.camera.mirror)
      // same crop, zoom and mirror as the picture, so the anatomy stays on the face
      if (src.xray && src.xray.width > 2) { drawCover(ctx, src.xray, src.xray.width, src.xray.height, box.x, box.y, box.w, box.h, st.camera.zoom, st.camera.mirror); atlasShown = true }
      ctx.restore()
      if (st.camera.frame && !full) { ctx.save(); ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3 * s; shapePath(ctx, st.camera, r.x, r.y, r.w, r.h, full); ctx.stroke(); ctx.restore() }
      if (st.camera.showName && st.branding.show) nameplate(ctx, st.branding, box.x, box.y + box.h, box.w, s, full)
    }
  }
  drawAnnotations(ctx, st.annotations, W, H, now)
  if (st.branding.show) brandingBar(ctx, st.branding, W, H, s)
  if (st.credit && atlasShown) {
    ctx.save(); ctx.font = `${12 * s}px Inter, sans-serif`; ctx.fillStyle = 'rgba(243,244,246,.6)'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'
    ctx.fillText(ATLAS_CREDIT, W - 16 * s, H - 8 * s); ctx.restore()
  }
}

function chip(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, s: number) {
  ctx.save()
  ctx.font = `600 ${18 * s}px Inter, sans-serif`
  const w = ctx.measureText(text).width + 24 * s
  ctx.fillStyle = 'rgba(11,20,34,.82)'; roundedPath(ctx, x, y, w, 34 * s, 17 * s); ctx.fill()
  ctx.strokeStyle = 'rgba(125,211,252,.5)'; ctx.lineWidth = 1.5 * s; ctx.stroke()
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 12 * s, y + 17 * s)
  ctx.restore()
}

function nameplate(ctx: CanvasRenderingContext2D, b: Branding, x: number, bottom: number, w: number, s: number, full: boolean) {
  ctx.save()
  const h = 58 * s
  const pw = full ? 640 * s : Math.max(w, 300 * s)
  const py = full ? bottom - h - 90 * s : bottom - h * 0.5
  const pxx = full ? 60 * s : x
  ctx.fillStyle = 'rgba(11,20,34,.9)'; roundedPath(ctx, pxx, py, pw, h, 8 * s); ctx.fill()
  ctx.fillStyle = PALETTE.gold; ctx.fillRect(pxx, py, 4 * s, h)
  ctx.fillStyle = PALETTE.pearl; ctx.font = `600 ${17 * s}px Inter, sans-serif`; ctx.textBaseline = 'top'
  ctx.fillText(b.professor, pxx + 14 * s, py + 9 * s, pw - 22 * s)
  ctx.fillStyle = PALETTE.gold; ctx.font = `${13 * s}px Inter, sans-serif`
  ctx.fillText(`${b.professorTitle} · ${b.credentials}`, pxx + 14 * s, py + 33 * s, pw - 22 * s)
  ctx.restore()
}

function brandingBar(ctx: CanvasRenderingContext2D, b: Branding, W: number, H: number, s: number) {
  ctx.save()
  const top = 0, h = 44 * s
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(11,20,34,.85)'); g.addColorStop(1, 'rgba(11,20,34,0)')
  ctx.fillStyle = g; ctx.fillRect(0, top, W, h)
  let x = 24 * s
  for (const logo of b.logos) {
    if (!logo.naturalWidth) continue
    const lh = 28 * s, lw = (logo.naturalWidth / logo.naturalHeight) * lh
    ctx.drawImage(logo, x, 8 * s, lw, lh); x += lw + 12 * s
  }
  ctx.textBaseline = 'middle'
  ctx.fillStyle = PALETTE.gold; ctx.font = `700 ${16 * s}px Inter, sans-serif`
  ctx.fillText('MASTERY FACE', x, 22 * s)
  x += ctx.measureText('MASTERY FACE').width + 14 * s
  ctx.fillStyle = 'rgba(243,244,246,.85)'; ctx.font = `${14 * s}px Inter, sans-serif`
  ctx.fillText(`${b.course}  ·  ${b.lessonLine}`, x, 22 * s, W - x - 300 * s)
  ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(243,244,246,.6)'; ctx.font = `${13 * s}px Inter, sans-serif`
  ctx.fillText(b.institution, W - 24 * s, 22 * s)
  ctx.restore()
  void H
}
