import { useStudio } from '../../stores/studioStore'
import { useXray, XRAY_LAYERS, XRAY_REVEALS, type XrayFit, type XrayReveal } from '../../stores/xrayStore'
import { layoutFor } from '../scenes/scenes'
import { inputCls } from '../../components/ui'

const sec = 'text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase'
const STATUS: Record<string, string> = {
  off: 'Desligado', loading: 'Carregando rastreador facial e atlas…', searching: 'Procurando o rosto na câmera…', tracking: 'Rosto rastreado', error: 'Erro',
}

const FIT_SLIDERS: [keyof XrayFit, string, number, number, number, (v: number) => string][] = [
  ['scale', 'Tamanho', 0.7, 1.3, 0.01, (v) => `${Math.round(v * 100)}%`],
  ['width', 'Largura', 0.8, 1.2, 0.01, (v) => `${Math.round(v * 100)}%`],
  ['height', 'Altura', 0.8, 1.2, 0.01, (v) => `${Math.round(v * 100)}%`],
  ['depth', 'Profundidade', 0.8, 1.2, 0.01, (v) => `${Math.round(v * 100)}%`],
  ['x', 'Horizontal', -3, 3, 0.1, (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} cm`],
  ['y', 'Vertical', -3, 3, 0.1, (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} cm`],
  ['z', 'Frente / trás', -3, 3, 0.1, (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} cm`],
]

/** controls of the X-ray mode (anatomy over the presenter's face) */
export function XrayPanel({ cameraOn }: { cameraOn: boolean }) {
  const { enabled, settings: S, status, error, toggle, update, setLayer, setFit, resetFit } = useXray()
  const config = useStudio((s) => s.config)
  const hasCamera = layoutFor(config.scene, config).sources.some((s) => s.kind === 'camera')
  return (
    <div className="flex flex-col gap-2.5 text-xs" data-testid="xray-panel">
      <button onClick={toggle} className={`rounded-lg px-2 py-1.5 font-medium ${enabled ? 'bg-[#D7B77C] text-[#0B1422]' : 'border border-white/10 hover:bg-white/5'}`} data-testid="xray-toggle">
        {enabled ? 'Desativar Raio-X' : 'Ativar Raio-X'}
      </button>
      <div className={status === 'tracking' ? 'text-emerald-300' : status === 'error' ? 'text-red-300' : 'text-slate-400'} data-testid="xray-status" role="status">
        {status === 'error' ? error : STATUS[status]}
      </div>
      {enabled && !cameraOn && <div className="rounded border border-amber-300/30 p-2 text-amber-100">Ligue a câmera para ver a anatomia sobre o rosto.</div>}
      {enabled && !hasCamera && (
        <div className="rounded border border-amber-300/30 p-2 text-amber-100">
          A cena atual não mostra a câmera.{' '}
          <button className="underline" onClick={() => useStudio.getState().setScene('presenter')}>Usar a cena Presenter Only</button>
        </div>
      )}

      <div className={sec}>Camadas</div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        {XRAY_LAYERS.map(([id, label]) => (
          <label key={id} className="flex items-center gap-1.5"><input type="checkbox" checked={S.layers[id]} onChange={(e) => setLayer(id, e.target.checked)} data-xray-layer={id} />{label}</label>
        ))}
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={S.outline} onChange={(e) => update({ outline: e.target.checked })} />Contorno da pele</label>
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={S.highlight} onChange={(e) => update({ highlight: e.target.checked })} />Destacar em dourado a estrutura selecionada no atlas</label>

      <div className={sec}>Aparência</div>
      <div className="flex gap-1">
        {(['xray', 'solid'] as const).map((st) => (
          <button key={st} onClick={() => update({ style: st })} className={`flex-1 rounded-md px-2 py-1 text-[11px] ${S.style === st ? 'bg-[#23354B] text-[#D7B77C]' : 'text-slate-400 hover:bg-white/5'}`}>{st === 'xray' ? 'Raio-X' : 'Sólido'}</button>
        ))}
      </div>
      <label className="flex flex-col gap-1">Intensidade: {Math.round(S.intensity * 100)}%<input type="range" min={0.3} max={2} step={0.05} value={S.intensity} onChange={(e) => update({ intensity: Number(e.target.value) })} /></label>
      <label className="flex flex-col gap-1">Rosto real visível: {Math.round(S.face * 100)}%<input type="range" min={0} max={1} step={0.05} value={S.face} onChange={(e) => update({ face: Number(e.target.value) })} data-testid="xray-face" /></label>
      <label className="flex flex-col gap-1">Suavidade das bordas: {Math.round(S.feather * 100)}%<input type="range" min={0} max={1} step={0.05} value={S.feather} onChange={(e) => update({ feather: Number(e.target.value) })} /></label>

      <div className={sec}>Revelar</div>
      <select aria-label="Região revelada" className={inputCls} value={S.reveal} onChange={(e) => update({ reveal: e.target.value as XrayReveal, cut: 0.5 })}>
        {XRAY_REVEALS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
      </select>
      {S.reveal !== 'whole' && <label className="flex flex-col gap-1">Posição do corte<input type="range" min={0} max={1} step={0.01} value={S.cut} onChange={(e) => update({ cut: Number(e.target.value) })} /></label>}

      <div className={sec}>Ajuste fino ao rosto</div>
      {FIT_SLIDERS.map(([k, label, min, max, step, fmt]) => (
        <label key={k} className="flex flex-col gap-1">{label}: {fmt(S.fit[k])}<input type="range" min={min} max={max} step={step} value={S.fit[k]} onChange={(e) => setFit({ [k]: Number(e.target.value) })} /></label>
      ))}
      <button className="rounded border border-white/10 py-1 hover:bg-white/5" onClick={resetFit}>Restaurar ajuste</button>

      <p className="text-[11px] text-slate-500">
        O rastreamento do rosto roda no próprio computador (MediaPipe); o vídeo não é enviado a nenhum servidor. A anatomia sobreposta é uma
        representação didática aproximada, não uma imagem do paciente nem uma previsão clínica.
      </p>
      <p className="text-[11px] text-slate-500">
        Baseado no <a className="underline" href="https://github.com/Hashem-Al-Ghaili/xray-mirror" target="_blank" rel="noreferrer">X-Ray Mirror</a> de Hashem Al-Ghaili (licença MIT). Anatomia: Z-Anatomy / BodyParts3D (CC BY-SA 4.0).
      </p>
    </div>
  )
}
