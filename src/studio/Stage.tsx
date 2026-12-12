import { useEffect, useMemo, useRef } from 'react'
import type { PointerEvent as RPE } from 'react'
import Viewer, { registry } from '../Viewer'
import { useAtlas } from '../store'
import { useStudio, pruneLaser } from '../stores/studioStore'
import { useXray } from '../stores/xrayStore'
import { useXrayEngine } from './xray/useXrayEngine'
import { layoutFor, clampRect } from './scenes/scenes'
import { drawFrame, type Branding } from './compositor/compositor'
import { hitTest } from './annotations/annotations'
import { uid } from '../course/curriculum'
import content from '../data/structures.json'
import type { Annotation, Rect } from '../types/studio'

const CONTENT = content as Record<string, { name: string }>

export interface StageProps {
  width: number
  height: number
  camera: HTMLVideoElement | null
  media: HTMLImageElement | HTMLVideoElement | null
  customBackground: HTMLImageElement | null
  branding: Branding
  credit: boolean
  textValue: string
  onCanvas: (c: HTMLCanvasElement | null) => void
  onAtlasContextLost?: (lost: boolean) => void
  stageRef?: React.RefObject<HTMLDivElement | null>
}

const pct = (r: Rect) => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` })

/**
 * The 16:9 stage. The visible canvas IS the recording canvas: every frame is composed by drawFrame() at the
 * recording resolution and captureStream() records exactly this canvas. The interactive WebGL atlas sits *under*
 * the canvas (its pixels are copied into the composition) so orbit/zoom/select work while the composition is shown.
 * Teleprompter, menus and panels live outside this element and can never reach the recording.
 */
export default function Stage({ width, height, camera, media, customBackground, branding, credit, textValue, onCanvas, onAtlasContextLost, stageRef }: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const config = useStudio((s) => s.config)
  const drawMode = useStudio((s) => s.drawMode)
  const layout = useMemo(() => layoutFor(config.scene, config), [config])
  const atlasRect = layout.sources.find((s) => s.kind === 'atlas')?.rect
  const camRect = layout.sources.find((s) => s.kind === 'camera')?.rect
  const live = useRef({ camera, media, customBackground, branding, credit, layout, config })
  live.current = { camera, media, customBackground, branding, credit, layout, config }
  const drawing = useRef<Annotation | null>(null)
  const lastAtlasRect = useRef<Rect>({ x: 0, y: 0, w: 1, h: 1 })
  if (atlasRect) lastAtlasRect.current = atlasRect

  useEffect(() => { onCanvas(canvasRef.current); return () => onCanvas(null) }, [onCanvas])
  const xrayEngine = useXrayEngine()

  // compositor loop
  useEffect(() => {
    const c = canvasRef.current
    const ctx = c?.getContext('2d', { alpha: false })
    if (!c || !ctx) return
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const L = live.current
      const st = useStudio.getState()
      const atlas = useAtlas.getState()
      pruneLaser()
      const sel = atlas.selected ? atlas.meshes.find((m) => m.id === atlas.selected) : undefined
      const label = sel ? `${CONTENT[sel.structureId]?.name ?? sel.structureId}${sel.side !== 'midline' ? (sel.side === 'left' ? ' (E)' : ' (D)') : ''}` : null
      const items = drawing.current ? [...st.history.present, drawing.current] : st.history.present
      // X-ray: track the face in the current camera frame and redraw the anatomy over it
      let xray: HTMLCanvasElement | null = null
      const xe = xrayEngine.current
      if (xe && L.camera && L.layout.sources.some((s) => s.kind === 'camera')) {
        const xs = useXray.getState()
        const ids = [...(atlas.selected ? [atlas.selected] : []), ...(atlas.highlight ?? [])]
        const found = xe.process(L.camera, xs.settings, ids)
        if (found) xray = xe.canvas
        const status = found ? 'tracking' : 'searching'
        if (xs.status !== status && xs.enabled) xs.setStatus(status)
      }
      drawFrame(ctx, c.width, c.height, { layout: L.layout, background: L.config.background, camera: L.config.camera, branding: L.branding, annotations: items, atlasLabel: label, credit: L.credit },
        { camera: L.camera, atlas: registry.canvas, media: L.media, customBackground: L.customBackground, xray })
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [width, height, xrayEngine])

  const norm = (e: RPE<HTMLElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]
  }
  const down = (e: RPE<HTMLDivElement>) => {
    const s = useStudio.getState()
    const p = norm(e)
    if (s.tool === 'eraser') { const hit = hitTest(s.history.present, p); if (hit) s.removeAnnotation(hit.id); return }
    if (s.tool === 'text') { if (textValue.trim()) s.addAnnotation({ id: uid('ann'), tool: 'text', color: s.color, width: s.width, points: [p], text: textValue.trim(), createdAt: Date.now() }); return }
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = { id: uid('ann'), tool: s.tool, color: s.tool === 'laser' ? '#ff3b3b' : s.color, width: s.width, points: [p], createdAt: Date.now() }
  }
  const move = (e: RPE<HTMLDivElement>) => {
    const d = drawing.current
    if (!d) { if (useStudio.getState().tool === 'eraser' && e.buttons === 1) { const s = useStudio.getState(); const hit = hitTest(s.history.present, norm(e)); if (hit) s.removeAnnotation(hit.id) } return }
    const p = norm(e)
    if (d.tool === 'pen' || d.tool === 'marker' || d.tool === 'laser') d.points.push(p)
    else d.points = [d.points[0], p]
    if (d.tool === 'laser') d.createdAt = Date.now()
  }
  const up = () => {
    const d = drawing.current
    drawing.current = null
    if (!d) return
    if (d.tool !== 'pen' && d.tool !== 'marker' && d.tool !== 'laser' && d.points.length < 2) return
    useStudio.getState().addAnnotation({ ...d, points: d.points.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]) })
  }

  // floating camera drag / resize
  const camDrag = useRef<{ mode: 'move' | 'resize'; start: [number, number]; rect: Rect } | null>(null)
  const stageBox = useRef<HTMLDivElement>(null)
  const camDown = (mode: 'move' | 'resize') => (e: RPE<HTMLDivElement>) => {
    if (!camRect) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    camDrag.current = { mode, start: [e.clientX, e.clientY], rect: camRect }
  }
  const camMove = (e: RPE<HTMLDivElement>) => {
    const d = camDrag.current, box = stageBox.current?.getBoundingClientRect()
    if (!d || !box) return
    const dx = (e.clientX - d.start[0]) / box.width, dy = (e.clientY - d.start[1]) / box.height
    if (d.mode === 'move') useStudio.getState().setCameraRect(clampRect({ ...d.rect, x: d.rect.x + dx, y: d.rect.y + dy }))
    else { const w = Math.max(0.08, d.rect.w + dx); useStudio.getState().setCameraRect(clampRect({ ...d.rect, w, h: d.rect.h * (w / d.rect.w) })) }
  }
  const camUp = () => { camDrag.current = null }
  const camFull = camRect && camRect.w >= 0.999

  return (
    <div ref={(el) => { stageBox.current = el; if (stageRef) stageRef.current = el }} className="studio-stage relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/10" data-testid="stage">
      {/* live atlas (interactive) under the composition */}
      <div className="absolute" style={{ ...pct(lastAtlasRect.current), visibility: atlasRect ? 'visible' : 'hidden' }} aria-hidden={!atlasRect}>
        <Viewer preserveDrawingBuffer onContextLost={onAtlasContextLost} />
      </div>
      <canvas ref={canvasRef} width={width} height={height} className="pointer-events-none absolute inset-0 h-full w-full" data-testid="composition-canvas" aria-label="Composição da gravação" />
      {camRect && !camFull && !drawMode && (
        <div className="group absolute cursor-move rounded-lg ring-[#D7B77C]/0 hover:ring-2 hover:ring-[#D7B77C]/70" style={pct(camRect)} onPointerDown={camDown('move')} onPointerMove={camMove} onPointerUp={camUp} onPointerCancel={camUp} data-testid="camera-handle" title="Arraste para mover a câmera">
          <div className="absolute right-0 bottom-0 h-4 w-4 cursor-nwse-resize rounded-tl bg-[#D7B77C]/0 group-hover:bg-[#D7B77C]/80" onPointerDown={camDown('resize')} onPointerMove={camMove} onPointerUp={camUp} data-testid="camera-resize" title="Redimensionar" />
        </div>
      )}
      {drawMode && <div className="absolute inset-0 cursor-crosshair touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="draw-layer" />}
    </div>
  )
}
