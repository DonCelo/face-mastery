import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/Shell'
import { Button, Card, Field, inputCls } from '../components/ui'
import { useSettings, SHORTCUT_LABEL, DEFAULT_SHORTCUTS, type ShortcutAction, type Resolution } from '../stores/settingsStore'
import { detectCapabilities } from '../services/mediaCaps'
import { validateFile } from '../services/fileValidation'
import { putBlob, getBlob } from '../services/recordingStorage'
import { resetDB, storageEstimate, formatBytes } from '../services/db'
import { comboFromEvent } from '../hooks/useShortcuts'
import { toast } from '../components/toast'
import { useObjectUrl } from '../hooks/data'
import { ATLAS_CREDIT } from '../studio/compositor/compositor'
import AiSettingsCard from './AiSettingsCard'

const MAX_LOGO = 400 * 1024

export default function SettingsPage() {
  const { settings: s, update, reset } = useSettings()
  const caps = useMemo(detectCapabilities, [])
  const [capturing, setCapturing] = useState<ShortcutAction | null>(null)
  const [confirmText, setConfirmText] = useState('')
  const [bg, setBg] = useState<Blob | undefined>()
  const bgUrl = useObjectUrl(bg)
  const [usage, setUsage] = useState('')
  useEffect(() => { void getBlob('bg:custom').then(setBg); void storageEstimate().then((e) => e && setUsage(`${formatBytes(e.usage)} usados de ${formatBytes(e.quota)}`)) }, [])
  useEffect(() => {
    if (!capturing) return
    const h = (e: KeyboardEvent) => { e.preventDefault(); if (e.key === 'Escape') { setCapturing(null); return } const c = comboFromEvent(e); if (!c || ['Mod', 'Alt', 'Shift', 'Ctrl'].includes(c.split('+').pop()!)) return; update({ shortcuts: { ...s.shortcuts, [capturing]: c } }); setCapturing(null) }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [capturing, s.shortcuts, update])
  const conflicts = Object.entries(s.shortcuts).filter(([a, c], _, all) => all.some(([b, d]) => b !== a && d === c)).map(([a]) => a)

  const addLogo = async (f: File | undefined) => {
    if (!f) return
    const v = await validateFile(f)
    if (!v.ok || v.kind !== 'image') { toast(v.ok ? 'Envie uma imagem.' : v.reason, 'error'); return }
    if (v.blob.size > MAX_LOGO) { toast('Logotipo deve ter até 400 KB.', 'error'); return }
    const data = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(v.blob) })
    update({ logos: [...s.logos, data] })
  }
  const setBackground = async (f: File | undefined) => {
    if (!f) return
    const v = await validateFile(f)
    if (!v.ok || v.kind !== 'image') { toast(v.ok ? 'Envie uma imagem.' : v.reason, 'error'); return }
    await putBlob('bg:custom', v.blob); setBg(v.blob); toast('Fundo personalizado salvo. Selecione "Fundo personalizado" na cena.', 'success')
  }
  const res: [Resolution, string][] = [['1280x720', 'HD 1280×720'], ['1920x1080', 'Full HD 1920×1080'], ['3840x2160', '4K 3840×2160 (opcional, depende do hardware)']]

  return (
    <div data-testid="settings-page">
      <PageHeader title="Configurações" subtitle={usage} />
      <div className="grid gap-4 p-6 xl:grid-cols-2">
        <Card title="Identidade institucional">
          <div className="grid gap-2">
            <Field label="Professor"><input className={inputCls} value={s.professorName} onChange={(e) => update({ professorName: e.target.value })} /></Field>
            <Field label="Título profissional"><input className={inputCls} value={s.professorTitle} onChange={(e) => update({ professorTitle: e.target.value })} /></Field>
            <Field label="Registro"><input className={inputCls} value={s.credentials} onChange={(e) => update({ credentials: e.target.value })} /></Field>
            <Field label="Instituições (uma por linha; a primeira aparece na gravação)"><textarea className={inputCls} rows={3} value={s.institutions.join('\n')} onChange={(e) => update({ institutions: e.target.value.split('\n') })} /></Field>
            <Field label="Local"><input className={inputCls} value={s.location} onChange={(e) => update({ location: e.target.value })} /></Field>
            <div className="text-[12px] text-slate-400">Logotipos institucionais (PNG/SVG/JPEG/WebP até 400 KB, armazenados localmente)</div>
            <div className="flex flex-wrap items-center gap-2">
              {s.logos.map((l, i) => <span key={i} className="relative rounded bg-white/5 p-1"><img src={l} alt={`Logotipo ${i + 1}`} className="h-8" /><button className="absolute -top-1 -right-1 rounded-full bg-red-800 px-1 text-[10px]" onClick={() => update({ logos: s.logos.filter((_, j) => j !== i) })} aria-label="Remover logotipo">×</button></span>)}
              <label className="cursor-pointer rounded border border-dashed border-white/20 px-2 py-1 text-xs">+ Logotipo<input type="file" accept=".png,.jpg,.jpeg,.webp,.svg" className="hidden" onChange={(e) => void addLogo(e.target.files?.[0])} /></label>
            </div>
            <div className="text-[12px] text-slate-400">Fundo personalizado do cenário</div>
            <div className="flex items-center gap-2">{bgUrl && <img src={bgUrl} alt="Fundo" className="h-12 rounded" />}<label className="cursor-pointer rounded border border-dashed border-white/20 px-2 py-1 text-xs">Escolher imagem<input type="file" accept=".png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => void setBackground(e.target.files?.[0])} /></label></div>
          </div>
        </Card>
        <Card title="Gravação">
          <div className="grid gap-2">
            <Field label="Resolução da composição"><select className={inputCls} value={s.resolution} onChange={(e) => update({ resolution: e.target.value as Resolution })}>{res.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Taxa de quadros"><select className={inputCls} value={s.frameRate} onChange={(e) => update({ frameRate: Number(e.target.value) as 24 | 30 | 60 })}><option value={24}>24 fps</option><option value={30}>30 fps (padrão)</option><option value={60}>60 fps (opcional)</option></select></Field>
            <Field label="Formato" hint={`Suporte detectado: WebM ${caps.webm ? '✓ ' + caps.webm : '✗'} · MP4 ${caps.mp4 ? '✓ ' + caps.mp4 : '✗ (será usado WebM)'}`}><select className={inputCls} value={s.format} onChange={(e) => update({ format: e.target.value as 'webm' | 'mp4' })}><option value="webm">WebM</option><option value="mp4">MP4 (quando suportado nativamente)</option></select></Field>
            <Field label="Contagem regressiva (s)"><input type="number" min={0} max={10} className={inputCls} value={s.countdown} onChange={(e) => update({ countdown: Math.max(0, Math.min(10, Number(e.target.value))) })} /></Field>
            <Field label="Lembrete de novo segmento após (min, 0 = desligado)"><input type="number" min={0} max={180} className={inputCls} value={s.segmentReminderMin} onChange={(e) => update({ segmentReminderMin: Math.max(0, Number(e.target.value)) })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.creditsInRecording} onChange={(e) => update({ creditsInRecording: e.target.checked })} />Incluir crédito do atlas nas gravações</label>
            <p className="text-[11px] text-slate-500">A resolução real de cada arquivo é lida do vídeo gravado e exibida na revisão e na biblioteca.</p>
          </div>
        </Card>
        <Card title="Atalhos de teclado">
          <p className="mb-2 text-[11px] text-slate-500">Ficam desativados enquanto você digita em campos de texto. Clique em um atalho e pressione a nova combinação (Esc cancela). Mod = ⌘ no macOS.</p>
          <ul className="grid gap-1 text-sm">
            {(Object.keys(SHORTCUT_LABEL) as ShortcutAction[]).map((a) => (
              <li key={a} className="flex items-center gap-2"><span className="flex-1 text-slate-300">{SHORTCUT_LABEL[a]}</span>
                <button onClick={() => setCapturing(a)} className={`min-w-28 rounded border px-2 py-0.5 font-mono text-xs ${capturing === a ? 'border-[#D7B77C] text-[#D7B77C]' : conflicts.includes(a) ? 'border-red-400 text-red-300' : 'border-white/15'}`}>{capturing === a ? 'pressione…' : s.shortcuts[a]}</button></li>
            ))}
          </ul>
          <Button variant="ghost" className="mt-2" onClick={() => update({ shortcuts: DEFAULT_SHORTCUTS })}>Restaurar padrões</Button>
        </Card>
        <Card title="Capacidades deste navegador">
          <ul className="grid grid-cols-2 gap-1 text-xs">
            {Object.entries({ 'Câmera/microfone (getUserMedia)': caps.mediaDevices, 'Captura de aba (getDisplayMedia)': caps.getDisplayMedia, 'MediaRecorder': caps.mediaRecorder, 'Canvas captureStream': caps.canvasCapture, 'Web Audio': caps.webAudio, 'Estimativa de armazenamento': caps.storageEstimate, 'OPFS': caps.opfs, 'WebM': !!caps.webm, 'MP4 nativo': !!caps.mp4 }).map(([k, v]) => <li key={k} className={v ? 'text-emerald-300' : 'text-slate-500'}>{v ? '✓' : '✗'} {k}</li>)}
          </ul>
        </Card>
        <Card title="Licenças e créditos">
          <ul className="flex flex-col gap-1.5 text-xs text-slate-300">
            <li>{ATLAS_CREDIT}. Modelo derivado distribuído sob a mesma licença (CC BY-SA 4.0). <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">Licença</a> · <a className="underline" href="https://www.z-anatomy.com/" target="_blank" rel="noreferrer">Z-Anatomy</a></li>
            <li>Visualizador original: projeto human-atlas-face (protótipo educacional, não destinado a uso clínico).</li>
            <li>Ramos do nervo facial: segmentação geométrica aproximada da malha do Z-Anatomy (não há malhas separadas por ramo).</li>
            <li>Conteúdo autoral do Método RoundBlock SMAS-Pexia® e roteiros: direitos do Prof. Dr. Marcelo Policarpo de Souza Assis. Conteúdos de terceiros mantêm suas licenças.</li>
            <li>Dependências de software: ver THIRD_PARTY_LICENSES.md no repositório.</li>
          </ul>
        </Card>
        <AiSettingsCard />
        <Card title="Privacidade e dados locais">
          <p className="text-xs text-slate-400">Tudo (currículo, roteiros, gravações, materiais) fica somente neste navegador. Não há upload, captura ou publicação automática. A única exceção é a geração de rascunhos com IA, que envia apenas o plano da aula, e só quando você clica em gerar. Exporte suas gravações antes de limpar os dados.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input className={inputCls} placeholder='Digite "EXCLUIR" para confirmar' value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
            <Button variant="danger" disabled={confirmText !== 'EXCLUIR'} onClick={async () => { await resetDB(); reset(); localStorage.clear(); toast('Dados locais excluídos.', 'success'); setTimeout(() => window.location.reload(), 600) }}>Excluir todos os dados locais</Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
