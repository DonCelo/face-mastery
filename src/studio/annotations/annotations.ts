import type { Annotation } from '../../types/studio'

/** Undo/redo history over immutable annotation lists */
export interface History { past: Annotation[][]; present: Annotation[]; future: Annotation[][] }
export const emptyHistory = (items: Annotation[] = []): History => ({ past: [], present: items, future: [] })

const LIMIT = 200
export function commit(h: History, next: Annotation[]): History {
  return { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [] }
}
export const add = (h: History, a: Annotation) => commit(h, [...h.present, a])
export const remove = (h: History, id: string) => (h.present.some((a) => a.id === id) ? commit(h, h.present.filter((a) => a.id !== id)) : h)
export const clear = (h: History) => (h.present.length ? commit(h, []) : h)
export function undo(h: History): History {
  if (!h.past.length) return h
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] }
}
export function redo(h: History): History {
  if (!h.future.length) return h
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
}

export const LASER_TTL = 1500
/** laser strokes are transient: never persisted, fade out after LASER_TTL */
export const persistable = (items: Annotation[]) => items.filter((a) => a.tool !== 'laser')

function distToSegment(p: [number, number], a: [number, number], b: [number, number]) {
  const [px, py] = p, [ax, ay] = a, [bx, by] = b
  const dx = bx - ax, dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** returns the topmost annotation under p (normalised coords) for the eraser */
export function hitTest(items: Annotation[], p: [number, number], tol = 0.015): Annotation | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const a = items[i]
    const pts = a.points
    if (a.tool === 'text' && pts[0]) { if (Math.abs(p[0] - pts[0][0]) < 0.1 && Math.abs(p[1] - pts[0][1]) < 0.04) return a; continue }
    if ((a.tool === 'rect' || a.tool === 'circle') && pts.length >= 2) {
      const [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1]
      if (p[0] >= Math.min(x0, x1) - tol && p[0] <= Math.max(x0, x1) + tol && p[1] >= Math.min(y0, y1) - tol && p[1] <= Math.max(y0, y1) + tol) return a
      continue
    }
    const segs = a.tool === 'pen' || a.tool === 'marker' ? pts : [pts[0], pts[pts.length - 1]]
    for (let j = 1; j < segs.length; j++) if (distToSegment(p, segs[j - 1], segs[j]) < tol + a.width / 2000) return a
  }
  return null
}

/**
 * Draws annotations on a 2D context of size w×h. Used both for the on-screen overlay and the recording compositor,
 * so what the professor sees is exactly what is recorded.
 */
export function drawAnnotations(ctx: CanvasRenderingContext2D, items: Annotation[], w: number, h: number, now = Date.now()) {
  const sx = (v: number) => v * w, sy = (v: number) => v * h
  const scale = w / 1920
  for (const a of items) {
    let alpha = 1
    if (a.tool === 'laser') { alpha = 1 - (now - a.createdAt) / LASER_TTL; if (alpha <= 0) continue }
    const pts = a.points
    if (!pts.length) continue
    ctx.save()
    ctx.globalAlpha = a.tool === 'marker' ? 0.38 : alpha
    ctx.strokeStyle = a.color
    ctx.fillStyle = a.color
    ctx.lineWidth = (a.tool === 'marker' ? a.width * 4 : a.width) * scale
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (a.tool === 'laser') { ctx.shadowColor = a.color; ctx.shadowBlur = 18 * scale }
    const [x0, y0] = [sx(pts[0][0]), sy(pts[0][1])]
    const [x1, y1] = [sx(pts[pts.length - 1][0]), sy(pts[pts.length - 1][1])]
    switch (a.tool) {
      case 'pen': case 'marker': case 'laser':
        ctx.beginPath(); ctx.moveTo(x0, y0)
        for (let i = 1; i < pts.length; i++) ctx.lineTo(sx(pts[i][0]), sy(pts[i][1]))
        if (pts.length === 1) ctx.lineTo(x0 + 0.1, y0)
        ctx.stroke(); break
      case 'line':
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); break
      case 'arrow': {
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
        arrowHead(ctx, Math.atan2(y1 - y0, x1 - x0), x1, y1, ctx.lineWidth); break
      }
      case 'curved_arrow': {
        const [cx, cy] = curveControl(x0, y0, x1, y1)
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke()
        arrowHead(ctx, Math.atan2(y1 - cy, x1 - cx), x1, y1, ctx.lineWidth); break
      }
      case 'rect':
        ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); break
      case 'circle':
        ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2); ctx.stroke(); break
      case 'text': {
        const size = Math.max(14, a.width * 6) * scale
        ctx.font = `600 ${size}px Inter, ui-sans-serif, system-ui, sans-serif`
        ctx.textBaseline = 'middle'
        ctx.lineWidth = size / 6; ctx.strokeStyle = 'rgba(11,20,34,.85)'
        ctx.strokeText(a.text ?? '', x0, y0); ctx.fillText(a.text ?? '', x0, y0); break
      }
    }
    ctx.restore()
  }
}

export function curveControl(x0: number, y0: number, x1: number, y1: number): [number, number] {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2
  const dx = x1 - x0, dy = y1 - y0
  return [mx - dy * 0.3, my + dx * 0.3]
}

function arrowHead(ctx: CanvasRenderingContext2D, ang: number, x: number, y: number, lw: number) {
  const len = Math.max(12, lw * 4)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x - len * Math.cos(ang - 0.45), y - len * Math.sin(ang - 0.45))
  ctx.lineTo(x - len * Math.cos(ang + 0.45), y - len * Math.sin(ang + 0.45))
  ctx.closePath()
  ctx.fill()
}
