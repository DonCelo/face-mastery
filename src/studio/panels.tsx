import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useStudio } from '../stores/studioStore'
import { SCENES } from './scenes/scenes'
import { snapToCorner, FLOAT_CAMERA, layoutFor } from './scenes/scenes'
import type { AnatomyPreset, AnnotationTool, AssetMeta, BackgroundId, CameraShape } from '../types/studio'
import { LayerPanel } from '../App'
import { StructureSearch } from './StructureSearch'
import { inputCls, Pending } from '../components/ui'
import type { DeviceInfo, DeviceStatus } from './camera/useCamera'

export const TOOLS: [AnnotationTool, string, string][] = [
  ['pen', 'Caneta', '✎'], ['marker', 'Marcador', '▌'], ['laser', 'Laser', '✦'], ['line', 'Linha', '╱'], ['arrow', 'Seta', '→'], ['curved_arrow', 'Seta curva', '↷'],
  ['circle', 'Círculo', '◯'], ['rect', 'Retângulo', '▭'], ['text', 'Texto', 'T'], ['eraser', 'Borracha', '⌫'],
]
const COLORS = ['#D7B77C', '#F3F4F6', '#ff4d4d', '#38bdf8', '#34d399', '#facc15', '#a78bfa', '#0B1422']
const BACKGROUNDS: [BackgroundId, string][] = [['navy_studio', 'Estúdio azul-marinho'], ['black_minimal', 'Preto minimalista'], ['white_academic', 'Branco acadêmico'], ['auditorium', 'Auditório médico virtual'], ['anatomy_lab', 'Laboratório de anatomia'], ['custom', 'Fundo personalizado']]

const tabBtn = (on: boolean) => `rounded-md px-2 py-1 text-[11px] ${on ? 'bg-[#23354B] text-[#D7B77C]' : 'text-slate-400 hover:bg-white/5'}`
const sec = 'text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase'

export function ScenesPanel() {
  const scene = useStudio((s) => s.config.scene)
  const setScene = useStudio((s) => s.setScene)
  return (
    <div className="grid grid-cols-2 gap-1.5" data-testid="scenes">
      {SCENES.map((s, i) => (
        <button key={s.id} data-scene={s.id} onClick={() => setScene(s.id)} title={s.hint} className={`rounded-lg border px-2 py-1.5 text-left text-[11px] leading-tight ${scene === s.id ? 'border-[#D7B77C]/70 bg-[#23354B] text-[#F3F4F6]' : 'border-white/10 text-slate-300 hover:bg-white/5'}`}>
          <span className="mr-1 text-[10px] text-slate-500">{i + 1}</span>{s.label}
        </button>
      ))}
    </div>
  )
}

export function CameraPanel(p: { devices: DeviceInfo[]; deviceId: string; status: DeviceStatus; actual: { width: number; height: number; frameRate: number } | null; onChoose: (id: string) => void; onToggle: () => void }) {
  const cfg = useStudio((s) => s.config)
  const patch = useStudio((s) => s.patch)
  const setRect = useStudio((s) => s.setCameraRect)
  const reset = useStudio((s) => s.resetCameraRect)
  const cam = { ...cfg.camera }
  const set = (c: Partial<typeof cam>) => patch({ camera: { ...cfg.camera, ...c } })
  const rect = layoutFor(cfg.scene, cfg).sources.find((s) => s.kind === 'camera')?.rect
  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className={sec}>Dispositivo</div>
      <select aria-label="Câmera" className={inputCls} value={p.deviceId} onChange={(e) => p.onChoose(e.target.value)}>
        {!p.devices.length && <option value="">Câmera padrão</option>}
        {p.devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
      </select>
      <button className="rounded-lg border border-white/10 px-2 py-1.5 hover:bg-white/5" onClick={p.onToggle}>{p.status === 'on' ? 'Desligar câmera' : 'Ligar câmera'}</button>
      {p.actual && <div className="text-slate-400">Captura real: {p.actual.width}×{p.actual.height} @ {p.actual.frameRate} fps</div>}
      <div className={sec}>Formato</div>
      <div className="flex gap-1">{(['rect', 'rounded', 'circle'] as CameraShape[]).map((s) => <button key={s} onClick={() => set({ shape: s })} className={tabBtn(cam.shape === s)}>{s === 'rect' ? 'Retangular' : s === 'rounded' ? 'Arredondada' : 'Circular'}</button>)}</div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={cam.mirror} onChange={(e) => set({ mirror: e.target.checked })} />Espelhar</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={cam.frame} onChange={(e) => set({ frame: e.target.checked })} />Moldura institucional</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={cam.showName} onChange={(e) => set({ showName: e.target.checked })} />Nome e identificação profissional</label>
      <label className="flex flex-col gap-1">Opacidade<input type="range" min={0.2} max={1} step={0.05} value={cam.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} /></label>
      <label className="flex flex-col gap-1">Zoom / enquadramento<input type="range" min={1} max={2.5} step={0.05} value={cam.zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} /></label>
      {rect && rect.w < 0.999 && (
        <>
          <label className="flex flex-col gap-1">Tamanho<input type="range" min={0.1} max={0.6} step={0.01} value={rect.w} onChange={(e) => { const w = Number(e.target.value); setRect({ ...rect, w, h: rect.h * (w / rect.w) }) }} data-testid="camera-size" /></label>
          <div className="grid grid-cols-2 gap-1">
            {(['tl', 'tr', 'bl', 'br'] as const).map((c) => <button key={c} onClick={() => setRect(snapToCorner(rect, c))} className="rounded border border-white/10 py-1 hover:bg-white/5">{{ tl: '↖ Superior esq.', tr: '↗ Superior dir.', bl: '↙ Inferior esq.', br: '↘ Inferior dir.' }[c]}</button>)}
          </div>
        </>
      )}
      <div className="flex gap-1">
        <button className="flex-1 rounded border border-white/10 py-1 hover:bg-white/5" onClick={() => setRect({ x: 0, y: 0, w: 1, h: 1 })}>Tela cheia</button>
        <button className="flex-1 rounded border border-white/10 py-1 hover:bg-white/5" onClick={() => (cfg.cameraRects[cfg.scene] ? reset() : setRect(FLOAT_CAMERA))}>{cfg.cameraRects[cfg.scene] ? 'Posição padrão' : 'Flutuante'}</button>
      </div>
      <p className="text-[11px] text-slate-500">Arraste a câmera no palco para mover; use o canto inferior direito para redimensionar.</p>
    </div>
  )
}

export function ScenePropsPanel({ credit, onCredit }: { credit: boolean; onCredit: (v: boolean) => void }) {
  const cfg = useStudio((s) => s.config)
  const patch = useStudio((s) => s.patch)
  const split = ['presenter_anatomy', 'presenter_slides', 'scientific', 'clinical_case', 'whiteboard'].includes(cfg.scene)
  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className={sec}>Cenário</div>
      <select aria-label="Cenário" className={inputCls} value={cfg.background} onChange={(e) => patch({ background: e.target.value as BackgroundId })}>{BACKGROUNDS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
      {cfg.background === 'custom' && <p className="text-[11px] text-slate-500">Envie o fundo personalizado em <Link className="underline" to="/studio/settings">Configurações</Link>.</p>}
      {split && <label className="flex flex-col gap-1">Proporção do professor: {Math.round(cfg.split * 100)}%<input type="range" min={0.15} max={0.5} step={0.01} value={cfg.split} onChange={(e) => patch({ split: Number(e.target.value), cameraRects: { ...cfg.cameraRects, [cfg.scene]: undefined } })} data-testid="split" /></label>}
      <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.showBranding} onChange={(e) => patch({ showBranding: e.target.checked })} />Identificação institucional</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={credit} onChange={(e) => onCredit(e.target.checked)} />Crédito Z-Anatomy (CC BY-SA) quando o atlas aparece</label>
      <Pending>Remoção de fundo, chroma key e professor dentro do cenário virtual são da Fase 2. Hoje o cenário é aplicado ao redor das fontes.</Pending>
    </div>
  )
}

export function AnnotationPanel({ text, onText }: { text: string; onText: (t: string) => void }) {
  const { tool, color, width, drawMode, setTool, setColor, setWidth, setDrawMode, undo, redo, clear, history } = useStudio()
  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <button onClick={() => setDrawMode(!drawMode)} className={`rounded-lg px-2 py-1.5 font-medium ${drawMode ? 'bg-[#D7B77C] text-[#0B1422]' : 'border border-white/10 hover:bg-white/5'}`}>{drawMode ? 'Desenho ativo (clique para voltar ao atlas)' : 'Ativar desenho'}</button>
      <div className="grid grid-cols-5 gap-1">{TOOLS.map(([id, label, icon]) => <button key={id} title={label} aria-label={label} data-tool={id} onClick={() => setTool(id)} className={`rounded-md py-1.5 text-sm ${tool === id && drawMode ? 'bg-[#23354B] text-[#D7B77C] ring-1 ring-[#D7B77C]/50' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{icon}</button>)}</div>
      {tool === 'text' && <input className={inputCls} placeholder="Texto a inserir (clique no palco)" value={text} onChange={(e) => onText(e.target.value)} />}
      <div className="flex flex-wrap gap-1">{COLORS.map((c) => <button key={c} aria-label={`Cor ${c}`} onClick={() => setColor(c)} className={`h-6 w-6 rounded-full border-2 ${color === c ? 'border-white' : 'border-transparent'}`} style={{ background: c }} />)}<input type="color" aria-label="Cor personalizada" value={color} onChange={(e) => setColor(e.target.value)} className="h-6 w-8" /></div>
      <label className="flex flex-col gap-1">Espessura: {width}<input type="range" min={2} max={24} value={width} onChange={(e) => setWidth(Number(e.target.value))} /></label>
      <div className="flex gap-1">
        <button className="flex-1 rounded border border-white/10 py-1 disabled:opacity-40" disabled={!history.past.length} onClick={undo}>Desfazer</button>
        <button className="flex-1 rounded border border-white/10 py-1 disabled:opacity-40" disabled={!history.future.length} onClick={redo}>Refazer</button>
        <button className="flex-1 rounded border border-white/10 py-1 disabled:opacity-40" disabled={!history.present.length} onClick={clear}>Limpar</button>
      </div>
      <p className="text-[11px] text-slate-500">Anotações 2D sobre a composição, salvas por aula. Representações cirúrgicas são ferramentas didáticas definidas pelo professor, não previsões clínicas validadas.</p>
      <Pending>Anotações 3D vinculadas às estruturas e polígono: Fase 2.</Pending>
    </div>
  )
}

export function AudioPanel(p: { devices: DeviceInfo[]; deviceId: string; status: DeviceStatus; muted: boolean; level: number; clipping: boolean; micGain: number; mediaGain: number; echo: boolean; noise: boolean; agc: boolean; onChoose: (id: string) => void; onToggle: () => void; onMute: () => void; onMicGain: (v: number) => void; onMediaGain: (v: number) => void; onOpts: (o: { echoCancellation?: boolean; noiseSuppression?: boolean; autoGainControl?: boolean }) => void }) {
  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className={sec}>Microfone</div>
      <select aria-label="Microfone" className={inputCls} value={p.deviceId} onChange={(e) => p.onChoose(e.target.value)}>
        {!p.devices.length && <option value="">Microfone padrão</option>}
        {p.devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
      </select>
      <div className="flex gap-1">
        <button className="flex-1 rounded border border-white/10 py-1 hover:bg-white/5" onClick={p.onToggle}>{p.status === 'on' ? 'Desligar' : 'Ligar microfone'}</button>
        <button className="flex-1 rounded border border-white/10 py-1 hover:bg-white/5 disabled:opacity-40" disabled={p.status !== 'on'} onClick={p.onMute}>{p.muted ? 'Reativar' : 'Silenciar'}</button>
      </div>
      <div aria-label="Nível do microfone" className="relative h-2.5 overflow-hidden rounded-full bg-white/10" data-testid="mic-meter"><div className={`h-full ${p.clipping ? 'bg-red-500' : p.level > 0.7 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${p.level * 100}%` }} /></div>
      {p.clipping && <div className="text-red-300">Saturação detectada: reduza o ganho.</div>}
      <p className="text-[11px] text-slate-500">Teste de áudio: fale normalmente; o indicador deve ficar no verde/amarelo sem atingir o vermelho.</p>
      <label className="flex flex-col gap-1">Ganho do microfone: {p.micGain.toFixed(2)}×<input type="range" min={0} max={3} step={0.05} value={p.micGain} onChange={(e) => p.onMicGain(Number(e.target.value))} /></label>
      <label className="flex flex-col gap-1">Volume dos vídeos importados: {Math.round(p.mediaGain * 100)}%<input type="range" min={0} max={1.5} step={0.05} value={p.mediaGain} onChange={(e) => p.onMediaGain(Number(e.target.value))} /></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={p.echo} onChange={(e) => p.onOpts({ echoCancellation: e.target.checked })} />Cancelamento de eco</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={p.noise} onChange={(e) => p.onOpts({ noiseSuppression: e.target.checked })} />Redução de ruído (quando suportada)</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={p.agc} onChange={(e) => p.onOpts({ autoGainControl: e.target.checked })} />Controle automático de ganho</label>
      <p className="text-[11px] text-slate-500">O microfone nunca é enviado aos alto-falantes (sem microfonia). Use fones ao reproduzir vídeos com áudio.</p>
    </div>
  )
}

export function AnatomyPanel({ presets, onApply, onSave, missing }: { presets: AnatomyPreset[]; onApply: (p: AnatomyPreset) => void; onSave: (name: string) => void; missing: string[] }) {
  const [name, setName] = useState('')
  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <StructureSearch compact />
      <div className={sec}>Presets da aula</div>
      {!presets.length && <p className="text-slate-500">Nenhum preset para esta aula.</p>}
      {presets.map((p) => (
        <button key={p.id} onClick={() => onApply(p)} className="rounded-lg border border-white/10 px-2 py-1.5 text-left hover:bg-white/5" data-preset={p.name}>
          <div className="font-medium text-slate-100">{p.name}</div>
          {p.missing.length > 0 && <div className="mt-0.5 text-[10px] text-amber-200/80">Ausentes no atlas: {p.missing.join(', ')}</div>}
        </button>
      ))}
      {missing.length > 0 && <div className="rounded border border-amber-300/30 p-2 text-amber-100">Estruturas do preset não encontradas no atlas: {missing.join(', ')}</div>}
      <div className="flex gap-1"><input className={inputCls + ' min-w-0 flex-1'} placeholder="Nome do novo preset" value={name} onChange={(e) => setName(e.target.value)} /><button className="rounded border border-white/10 px-2" onClick={() => { onSave(name || 'Preset'); setName('') }}>Salvar vista</button></div>
      <p className="text-[11px] text-slate-500">Salva posição da câmera 3D, camadas, opacidades, seleção, isolamento e vista explodida.</p>
    </div>
  )
}

export function LayersPanel() { return <div className="[&_.glass]:bg-transparent [&_.glass]:p-0 [&_.glass]:shadow-none [&_.glass]:border-0"><LayerPanel /></div> }

export function MediaPanel({ assets, kind, selected, onSelect, onImport, mediaEl }: { assets: AssetMeta[]; kind: 'image' | 'video' | 'pdf'; selected: string | null; onSelect: (id: string | null) => void; onImport: (f: File) => void; mediaEl: HTMLImageElement | HTMLVideoElement | null }) {
  const list = assets.filter((a) => a.kind === kind)
  const [, force] = useState(0)
  useEffect(() => { if (!(mediaEl instanceof HTMLVideoElement)) return; const h = () => force((x) => x + 1); mediaEl.addEventListener('timeupdate', h); mediaEl.addEventListener('play', h); mediaEl.addEventListener('pause', h); return () => { mediaEl.removeEventListener('timeupdate', h); mediaEl.removeEventListener('play', h); mediaEl.removeEventListener('pause', h) } }, [mediaEl])
  return (
    <div className="flex flex-col gap-2 text-xs">
      <label className="cursor-pointer rounded-lg border border-dashed border-white/20 px-2 py-2 text-center hover:bg-white/5">Importar {kind === 'image' ? 'imagens / slides (PNG, JPEG, WebP, SVG)' : kind === 'video' ? 'vídeo (MP4, WebM)' : 'PDF'}<input type="file" className="hidden" accept={kind === 'image' ? '.png,.jpg,.jpeg,.webp,.svg' : kind === 'video' ? '.mp4,.webm,.m4v' : '.pdf'} multiple onChange={(e) => { for (const f of Array.from(e.target.files ?? [])) onImport(f); e.target.value = '' }} /></label>
      {kind === 'pdf' ? <Pending>Exibição de páginas de PDF no palco (PDF.js) é da Fase 2. Exporte os slides como imagens PNG para usá-los agora.</Pending> : null}
      {list.map((a) => (
        <button key={a.id} onClick={() => onSelect(selected === a.id ? null : a.id)} className={`truncate rounded-md px-2 py-1.5 text-left ${selected === a.id ? 'bg-[#23354B] text-[#D7B77C]' : 'hover:bg-white/5'}`} title={a.fileName}>{a.clinical ? '⚕ ' : ''}{a.fileName}</button>
      ))}
      {kind !== 'pdf' && !list.length && <p className="text-slate-500">Nenhum arquivo nesta aula.</p>}
      {mediaEl instanceof HTMLVideoElement && selected && list.some((a) => a.id === selected) && (
        <div className="flex flex-col gap-1 rounded-lg border border-white/10 p-2">
          <div className="flex gap-1">
            <button className="flex-1 rounded bg-white/5 py-1" onClick={() => (mediaEl.paused ? void mediaEl.play() : mediaEl.pause())}>{mediaEl.paused ? '▶ Reproduzir' : '❚❚ Pausar'}</button>
            <button className="rounded bg-white/5 px-2 py-1" onClick={() => { mediaEl.currentTime = 0 }}>⟲</button>
          </div>
          <input type="range" min={0} max={mediaEl.duration || 0} step={0.1} value={mediaEl.currentTime} onChange={(e) => { mediaEl.currentTime = Number(e.target.value) }} aria-label="Posição do vídeo" />
        </div>
      )}
    </div>
  )
}

export { tabBtn, sec }
