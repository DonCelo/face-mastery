import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import Stage from './Stage'
import { useCamera } from './camera/useCamera'
import { useMicrophone } from './audio/useMicrophone'
import { useAudioMixer } from './audio/useAudioMixer'
import { RecorderEngine, type RecorderState } from './recorder/RecorderEngine'
import { prompterChannel } from './teleprompter/channel'
import { openTeleprompterWindow } from './teleprompter/TeleprompterPage'
import Teleprompter from './teleprompter/Teleprompter'
import { AnatomyPanel, AnnotationPanel, AudioPanel, CameraPanel, LayersPanel, MediaPanel, ScenePropsPanel, ScenesPanel, tabBtn } from './panels'
import ReviewDialog from './ReviewDialog'
import { useStudio } from '../stores/studioStore'
import { useSettings, parseResolution } from '../stores/settingsStore'
import { useAtlas } from '../store'
import { useAnatomyPresets, useCourse, useLesson, useMediaLibrary } from '../hooks/data'
import { useShortcuts } from '../hooks/useShortcuts'
import { useScript } from '../course/scripts/useScript'
import { defaultSceneConfig, sceneForFormat, SCENES, SCENE_BY_ID, layoutFor } from './scenes/scenes'
import { persistable } from './annotations/annotations'
import { getAnnotations, getAssetBlob, getSceneConfig, saveAnnotations, saveAsset, savePreset, saveSceneConfig } from '../services/repository'
import { applyAtlasPreset, captureAtlasPreset } from '../services/atlasPresets'
import { detectCapabilities, mediaErrorMessage, supportedMime } from '../services/mediaCaps'
import { findIncomplete, recoverRecording, getBlob, deleteRecording, probeVideo, putBlob, updateRecording } from '../services/recordingStorage'
import { validateFile } from '../services/fileValidation'
import { pdfToPngPages } from '../services/pdfToImages'
import { emit } from '../services/bus'
import { formatClock, formatMinutes } from '../course/curriculum'
import { toast } from '../components/toast'
import { statusRank, type Lesson } from '../types/course'
import type { AnatomyPreset, RecordingMeta } from '../types/studio'
import type { Branding } from './compositor/compositor'

type LeftTab = 'anatomy' | 'camera' | 'slides' | 'images' | 'videos' | 'papers' | 'whiteboard' | 'teleprompter' | 'scenes' | 'library'
type RightTab = 'camera' | 'layers' | 'scene' | 'annotations' | 'audio'
const LEFT: [LeftTab, string][] = [['anatomy', 'Anatomy 3D'], ['camera', 'Camera'], ['slides', 'Slides'], ['images', 'Images'], ['videos', 'Videos'], ['papers', 'Scientific Papers'], ['whiteboard', 'Whiteboard'], ['teleprompter', 'Teleprompter'], ['scenes', 'Scenes'], ['library', 'Media Library']]
const RIGHT: [RightTab, string][] = [['camera', 'Câmera'], ['layers', 'Camadas'], ['scene', 'Cena'], ['annotations', 'Anotações'], ['audio', 'Áudio']]

function useImage(src: string | null) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  useEffect(() => { if (!src) { setImg(null); return } const i = new Image(); i.onload = () => setImg(i); i.src = src }, [src])
  return img
}

function nextLessonToRecord(lessons: Lesson[]) { return lessons.find((l) => statusRank(l.status) < statusRank('recorded')) ?? lessons[0] }

export default function StudioPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { lessons, numbers, curriculum } = useCourse()
  const lessonId = params.get('lesson') ?? nextLessonToRecord(lessons)?.id ?? ''
  const { lesson, module, number } = useLesson(lessonId)
  const settings = useSettings((s) => s.settings)
  const updateSettings = useSettings((s) => s.update)
  const { w: W, h: H } = parseResolution(settings.resolution)
  const caps = useMemo(detectCapabilities, [])

  const cam = useCamera({ width: Math.min(1920, W), height: Math.min(1080, H) })
  const mic = useMicrophone({ echoCancellation: settings.echoCancellation, noiseSuppression: settings.noiseSuppression, autoGainControl: settings.autoGainControl })
  const mixer = useAudioMixer(mic.stream)
  const camVideo = useRef<HTMLVideoElement>(null)
  const [camEl, setCamEl] = useState<HTMLVideoElement | null>(null)
  useEffect(() => { const v = camVideo.current; if (!v) return; v.srcObject = cam.stream; if (cam.stream) void v.play().catch(() => {}); setCamEl(cam.stream ? v : null) }, [cam.stream])

  const config = useStudio((s) => s.config)
  const drawMode = useStudio((s) => s.drawMode)
  const [left, setLeft] = useState<LeftTab>('anatomy')
  const [right, setRight] = useState<RightTab>('camera')
  const [text, setText] = useState('')
  const [credit, setCredit] = useState(settings.creditsInRecording)
  const [ctxLost, setCtxLost] = useState(false)
  const [loadedLesson, setLoadedLesson] = useState('')
  const [presetMissing, setPresetMissing] = useState<string[]>([])
  const [showPrompter, setShowPrompter] = useState(false)
  const [mode, setMode] = useState<'composition' | 'tab'>('composition')
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const onCanvas = useCallback((c: HTMLCanvasElement | null) => { canvas.current = c }, [])
  const script = useScript(lessonId)
  const [presets, refreshPresets] = useAnatomyPresets(lessonId)
  const [assets] = useMediaLibrary(lessonId)

  /* ---------- lesson scene + annotations load / autosave ---------- */
  useEffect(() => {
    if (!lesson) return
    let cancelled = false
    void (async () => {
      const [cfg, ann] = await Promise.all([getSceneConfig(lesson.id), getAnnotations(lesson.id)])
      if (cancelled) return
      useStudio.getState().setConfig(cfg ?? defaultSceneConfig(lesson.id, sceneForFormat(lesson.format)))
      useStudio.getState().loadAnnotations(ann?.items ?? [])
      setLoadedLesson(lesson.id)
    })()
    return () => { cancelled = true }
  }, [lesson?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loadedLesson) return
    const unsub = useStudio.subscribe((s, prev) => {
      if (!s.dirty) return
      if (s.config === prev.config && s.history.present === prev.history.present) return
      clearTimeout(saveT.current)
      saveT.current = setTimeout(() => {
        const st = useStudio.getState()
        void saveSceneConfig({ ...st.config, lessonId: loadedLesson })
        void saveAnnotations({ lessonId: loadedLesson, items: persistable(st.history.present), updatedAt: '' })
        st.markSaved()
      }, 700)
    })
    return unsub
  }, [loadedLesson])
  const saveT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  /* ---------- restore first preset once the atlas is loaded ---------- */
  const meshesReady = useAtlas((s) => s.meshes.length > 0)
  const appliedFor = useRef('')
  useEffect(() => {
    if (!meshesReady || !loadedLesson || appliedFor.current === loadedLesson || !presets.length || presets[0].lessonId !== loadedLesson) return
    appliedFor.current = loadedLesson
    setPresetMissing(applyAtlasPreset(presets[0]))
  }, [meshesReady, loadedLesson, presets])
  const applyPreset = (p: AnatomyPreset) => setPresetMissing(applyAtlasPreset(p))
  const savePresetNow = async (name: string) => { if (!lesson) return; await savePreset(captureAtlasPreset(lesson.id, name)); emit('presets'); refreshPresets(); toast('Preset salvo na aula.', 'success') }

  /* ---------- media slot ---------- */
  const [mediaEl, setMediaEl] = useState<HTMLImageElement | HTMLVideoElement | null>(null)
  useEffect(() => {
    const a = assets.find((x) => x.id === config.mediaAssetId)
    if (!a) { setMediaEl(null); return }
    let url = ''
    let alive = true
    void getAssetBlob(a).then((b) => {
      if (!b || !alive) return
      url = URL.createObjectURL(b)
      if (a.kind === 'video') {
        const v = document.createElement('video')
        v.src = url; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'
        mixer.attachMedia(v)
        setMediaEl(v)
      } else { const i = new Image(); i.onload = () => alive && setMediaEl(i); i.src = url }
    })
    return () => { alive = false; setMediaEl((m) => { if (m instanceof HTMLVideoElement) m.pause(); return null }); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000) }
  }, [config.mediaAssetId, assets]) // eslint-disable-line react-hooks/exhaustive-deps
  const importAsset = async (f: File) => {
    if (!lesson) return
    const v = await validateFile(f)
    if (!v.ok) { toast(v.reason, 'error'); return }
    const a = await saveAsset({ lessonId: lesson.id, moduleId: lesson.moduleId, fileName: f.name, mimeType: v.mime, kind: v.kind, size: v.blob.size, tags: [], clinical: false }, v.blob)
    emit('assets')
    useStudio.getState().patch({ mediaAssetId: a.id })
  }
  /** slides/images tab: a PDF is split into one PNG asset per page so it can be shown on the stage */
  const importSlides = async (f: File) => {
    if (!lesson) return
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { await importAsset(f); return }
    const v = await validateFile(f)
    if (!v.ok) { toast(v.reason, 'error'); return }
    try {
      const pages = await pdfToPngPages(f)
      const base = f.name.replace(/\.pdf$/i, '')
      let firstId: string | null = null
      for (let i = 0; i < pages.length; i++) {
        const a = await saveAsset({ lessonId: lesson.id, moduleId: lesson.moduleId, fileName: `${base} - p${String(i + 1).padStart(2, '0')}.png`, mimeType: 'image/png', kind: 'image', size: pages[i].size, tags: [], clinical: false }, pages[i])
        firstId ??= a.id
      }
      emit('assets')
      if (firstId) useStudio.getState().patch({ mediaAssetId: firstId })
      toast(`PDF importado: ${pages.length} página(s) como slides`, 'success')
    } catch {
      toast('Não foi possível ler este PDF.', 'error')
    }
  }

  /* ---------- custom background and logos ---------- */
  const [bgUrl, setBgUrl] = useState<string | null>(null)
  useEffect(() => { let u = ''; void getBlob('bg:custom').then((b) => { if (b) { u = URL.createObjectURL(b); setBgUrl(u) } }); return () => { if (u) URL.revokeObjectURL(u) } }, [])
  const customBg = useImage(bgUrl)
  const [logos, setLogos] = useState<HTMLImageElement[]>([])
  useEffect(() => { const imgs = settings.logos.map((src) => { const i = new Image(); i.src = src; return i }); setLogos(imgs) }, [settings.logos])
  const branding: Branding = useMemo(() => ({
    show: config.showBranding, platform: settings.platformName, course: curriculum.course.title,
    lessonLine: lesson ? `${module ? `Módulo ${module.order}` : ''} · Aula ${String(number).padStart(2, '0')} · ${lesson.title}` : '',
    professor: settings.professorName, professorTitle: settings.professorTitle, credentials: settings.credentials, institution: settings.institutions[0] ?? '', logos,
  }), [config.showBranding, settings, curriculum.course.title, lesson, module, number, logos])

  /* ---------- recording ---------- */
  const [recState, setRecState] = useState<RecorderState>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [countdown, setCountdown] = useState(0)
  const [review, setReview] = useState<RecordingMeta | null>(null)
  const [incomplete, setIncomplete] = useState<RecordingMeta[]>([])
  const display = useRef<MediaStream | null>(null)
  const channel = useMemo(prompterChannel, [])
  const engine = useMemo(() => new RecorderEngine({ onChange: () => setRecState(engine.state), onError: (m) => { console.error('[recorder]', m); toast(m, 'error', 10000) } }), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { channel?.postMessage({ type: 'recording', state: recState }) }, [recState, channel])
  useEffect(() => { if (recState === 'idle') return; const t = setInterval(() => setElapsed(engine.elapsedMs() / 1000), 250); return () => clearInterval(t) }, [recState, engine])
  useEffect(() => { void findIncomplete().then(setIncomplete) }, [])
  useEffect(() => () => { void engine.stop(); channel?.close() }, [engine, channel])
  useEffect(() => {
    if (recState === 'idle') return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [recState])
  const countdownTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  const mime = supportedMime(settings.format) ?? supportedMime('webm')

  async function begin() {
    const c = canvas.current
    if (!c || !mime) { toast('Este navegador não suporta gravação com MediaRecorder. Use o Google Chrome atualizado.', 'error'); return }
    await mixer.resume()
    let video: MediaStreamTrack | undefined
    if (mode === 'composition') {
      video = c.captureStream(settings.frameRate).getVideoTracks()[0]
    } else {
      try {
        const opts = { video: { frameRate: { ideal: settings.frameRate }, width: { ideal: W }, height: { ideal: H } }, audio: false, preferCurrentTab: false, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude' }
        const d = await navigator.mediaDevices.getDisplayMedia(opts as DisplayMediaStreamOptions)
        if (d.getVideoTracks()[0]?.getSettings().displaySurface !== 'browser') { d.getTracks().forEach((t) => t.stop()); toast('Selecione uma aba do navegador (não a tela inteira nem uma janela).', 'error'); return }
        display.current = d
        video = d.getVideoTracks()[0]
        video.addEventListener('ended', () => { void stop() })
      } catch (e) { toast(mediaErrorMessage(e, 'captura'), 'error'); return }
    }
    if (!video) { toast('Não foi possível obter o vídeo da composição.', 'error'); return }
    const audio = mixer.outputStream()?.getAudioTracks() ?? []
    const stream = new MediaStream([video, ...audio])
    const title = lesson ? `Aula ${String(number).padStart(2, '0')} · ${lesson.title}` : 'Gravação avulsa'
    try {
      await engine.start({ stream, mimeType: mime, lessonId: lesson?.id ?? null, title, width: mode === 'composition' ? W : video.getSettings().width ?? W, height: mode === 'composition' ? H : video.getSettings().height ?? H, frameRate: settings.frameRate, language: lesson?.language ?? 'pt-BR', scene: config.scene })
      if (!mic.stream) toast('Gravando sem microfone: a narração não será registrada.', 'info', 6000)
    } catch (e) { toast('Falha ao iniciar a gravação: ' + String(e), 'error'); display.current?.getTracks().forEach((t) => t.stop()) }
  }
  function startWithCountdown() {
    if (engine.state !== 'idle' || countdown) return
    if (mime && settings.format === 'mp4' && !mime.includes('mp4')) toast('MP4 não suportado neste navegador; gravando em WebM.', 'info')
    let n = settings.countdown
    if (!n) { void begin(); return }
    setCountdown(n)
    countdownTimer.current = setInterval(() => { n -= 1; setCountdown(n); if (n <= 0) { clearInterval(countdownTimer.current); void begin() } }, 1000)
  }
  function cancelCountdown() { clearInterval(countdownTimer.current); setCountdown(0) }
  async function stop() {
    const meta = await engine.stop()
    display.current?.getTracks().forEach((t) => t.stop()); display.current = null
    setElapsed(0)
    if (!meta) return
    if (meta.status === 'failed') { toast('A gravação não gerou dados.', 'error'); return }
    // read the real resolution from the file and create the thumbnail
    const blob = await getBlob(meta.storageKey)
    let final = meta
    if (blob) {
      try {
        const p = await probeVideo(blob)
        let thumbnailKey: string | null = null
        if (p.thumbnail) { thumbnailKey = `thumb:${meta.id}`; await putBlob(thumbnailKey, p.thumbnail) }
        final = (await updateRecording(meta.id, { width: p.width || meta.width, height: p.height || meta.height, thumbnailKey })) ?? meta
      } catch (e) { console.warn('probe failed', e) }
    }
    emit('recordings')
    setReview(final)
  }
  async function cancelRecording() { await engine.cancel(); display.current?.getTracks().forEach((t) => t.stop()); display.current = null; setElapsed(0); emit('recordings'); toast('Gravação cancelada e descartada.') }
  const togglePause = () => (engine.state === 'recording' ? engine.pause() : engine.state === 'paused' ? engine.resume() : undefined)

  const sceneIdx = SCENES.findIndex((s) => s.id === config.scene)
  const fullscreen = () => { const el = stageRef.current; if (!el) return; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen() }
  useShortcuts({
    record: () => (engine.state === 'idle' ? startWithCountdown() : undefined), pause: togglePause, stop: () => void stop(),
    camera: cam.toggle, mic: mic.toggleMute, draw: () => useStudio.getState().setDrawMode(!useStudio.getState().drawMode),
    undo: useStudio.getState().undo, redo: useStudio.getState().redo, clear: useStudio.getState().clear, fullscreen,
    teleprompter: () => openTeleprompterWindow(lessonId),
    nextScene: () => useStudio.getState().setScene(SCENES[(sceneIdx + 1) % SCENES.length].id), prevScene: () => useStudio.getState().setScene(SCENES[(sceneIdx - 1 + SCENES.length) % SCENES.length].id),
  })

  const recording = recState === 'recording' || recState === 'paused'
  const segReminder = settings.segmentReminderMin > 0 && elapsed > settings.segmentReminderMin * 60
  const needs = layoutFor(config.scene, config).sources.map((s) => s.kind)
  const pill = (ok: boolean, label: string) => <span className={`rounded-full px-2 py-0.5 text-[11px] ${ok ? 'bg-emerald-500/15 text-emerald-200' : 'bg-white/5 text-slate-400'}`}>{label}</span>

  if (!lesson && lessons.length) return <div className="p-8 text-slate-300">Aula não encontrada. <Link className="text-[#D7B77C] underline" to="/studio/course/modules">Escolher aula</Link></div>

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0B1422] text-slate-100" data-testid="studio">
      {/* top bar */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-white/[0.06] px-3 py-2">
        <Link to="/studio/dashboard" className="flex items-center gap-2" title="Dashboard"><span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D7B77C]/50 text-xs font-bold text-[#D7B77C]">MF</span><span className="text-xs font-semibold tracking-[0.2em] text-[#D7B77C] max-lg:hidden">MASTERY FACE</span></Link>
        <select aria-label="Aula" className="max-w-[340px] rounded-lg border border-white/10 bg-[#142338] px-2 py-1 text-sm" value={lessonId} disabled={recording} onChange={(e) => setParams({ lesson: e.target.value })}>
          {lessons.map((l) => <option key={l.id} value={l.id}>M{curriculum.modules.find((m) => m.id === l.moduleId)?.order} · Aula {String(numbers[l.id]).padStart(2, '0')} · {l.title}</option>)}
        </select>
        {module && <span className="text-xs text-slate-400 max-xl:hidden">Módulo {module.order} · {formatMinutes(lesson?.plannedDuration ?? 0)} planejados</span>}
        <div className="ml-auto flex items-center gap-2">
          {recState !== 'idle' && <span className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-bold ${recState === 'paused' ? 'bg-amber-500/20 text-amber-200' : 'bg-red-600/90 text-white'}`} data-testid="rec-indicator"><span className={`h-2 w-2 rounded-full bg-white ${recState === 'recording' ? 'rec-dot' : ''}`} />{recState === 'paused' ? 'PAUSADO' : recState === 'stopping' ? 'SALVANDO' : 'REC'}</span>}
          <span className="font-mono text-sm tabular-nums" data-testid="rec-timer">{formatClock(elapsed)}</span>
          <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-slate-300" title="Resolução da composição gravada">{W}×{H} · {settings.frameRate} fps · {mime?.includes('mp4') ? 'MP4' : 'WebM'}</span>
          {pill(cam.status === 'on', cam.status === 'on' ? 'Câmera' : cam.status === 'error' ? 'Câmera: erro' : cam.status === 'disconnected' ? 'Câmera desconectada' : 'Câmera off')}
          {pill(mic.status === 'on' && !mic.muted, mic.status === 'on' ? (mic.muted ? 'Mic mudo' : 'Mic') : 'Mic off')}
          <Link to="/studio/settings" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-white/5" title="Configurações">⚙</Link>
        </div>
      </header>
      {(cam.error || mic.error) && <div role="alert" className="border-b border-red-400/20 bg-red-950/60 px-4 py-1.5 text-sm text-red-100">{cam.error} {mic.error}</div>}
      {!caps.mediaRecorder && <div role="alert" className="bg-red-950/60 px-4 py-1.5 text-sm">Gravação indisponível neste navegador (MediaRecorder ausente).</div>}
      {incomplete.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-amber-300/20 bg-amber-900/30 px-4 py-1.5 text-sm text-amber-50">
          {incomplete.length} gravação(ões) interrompida(s) encontrada(s).
          <button className="rounded border border-amber-200/40 px-2 py-0.5" onClick={async () => { for (const r of incomplete) await recoverRecording(r.id); setIncomplete([]); emit('recordings'); toast('Gravações parciais recuperadas na biblioteca.', 'success') }}>Recuperar</button>
          <button className="rounded px-2 py-0.5 text-amber-200/80" onClick={async () => { for (const r of incomplete) await deleteRecording(r.id); setIncomplete([]) }}>Descartar</button>
        </div>
      )}
      {segReminder && recState !== 'idle' && <div className="bg-[#23354B] px-4 py-1 text-xs text-[#D7B77C]">Este segmento passou de {settings.segmentReminderMin} min. Considere encerrar e iniciar um novo segmento para reduzir o risco de perda.</div>}
      {ctxLost && <div role="alert" className="bg-red-950/60 px-4 py-1.5 text-sm">O contexto WebGL do atlas foi perdido (memória de GPU). O navegador tentará restaurá-lo automaticamente.</div>}

      <div className="flex min-h-0 flex-1">
        {/* left panel */}
        <aside className="scroll-thin flex w-64 shrink-0 flex-col overflow-y-auto border-r border-white/[0.06] max-lg:w-52">
          <nav className="flex flex-wrap gap-1 border-b border-white/[0.06] p-2" aria-label="Fontes">{LEFT.map(([id, l]) => <button key={id} onClick={() => { setLeft(id); if (id === 'whiteboard') useStudio.getState().setScene('whiteboard') }} className={tabBtn(left === id)}>{l}</button>)}</nav>
          <div className="p-3">
            {left === 'anatomy' && <AnatomyPanel presets={presets} onApply={applyPreset} onSave={(n) => void savePresetNow(n)} missing={presetMissing} />}
            {left === 'camera' && <CameraPanel devices={cam.devices} deviceId={cam.deviceId} status={cam.status} actual={cam.actual} onChoose={cam.choose} onToggle={cam.toggle} />}
            {(left === 'slides' || left === 'images') && <MediaPanel assets={assets} kind="image" selected={config.mediaAssetId} onSelect={(id) => { useStudio.getState().patch({ mediaAssetId: id }); if (id && !needs.includes('media')) useStudio.getState().setScene(left === 'slides' ? 'presenter_slides' : 'clinical_case') }} onImport={(f) => void importSlides(f)} mediaEl={mediaEl} />}
            {left === 'videos' && <MediaPanel assets={assets} kind="video" selected={config.mediaAssetId} onSelect={(id) => { useStudio.getState().patch({ mediaAssetId: id }); if (id && !needs.includes('media')) useStudio.getState().setScene('presenter_video') }} onImport={(f) => void importAsset(f)} mediaEl={mediaEl} />}
            {left === 'papers' && <MediaPanel assets={assets} kind="pdf" selected={null} onSelect={() => {}} onImport={(f) => void importAsset(f)} mediaEl={null} />}
            {left === 'whiteboard' && <div className="flex flex-col gap-2 text-xs"><p className="text-slate-400">Cena Whiteboard ativa. Use as ferramentas de anotação à direita.</p><button className="rounded border border-white/10 py-1.5" onClick={() => { useStudio.getState().setDrawMode(true); setRight('annotations') }}>Abrir ferramentas de desenho</button></div>}
            {left === 'teleprompter' && (
              <div className="flex flex-col gap-2 text-xs">
                <button className="rounded-lg bg-[#D7B77C] py-1.5 font-semibold text-[#0B1422]" onClick={() => openTeleprompterWindow(lessonId)}>Abrir teleprompter em janela independente</button>
                <button className="rounded-lg border border-white/10 py-1.5" onClick={() => setShowPrompter((v) => !v)}>{showPrompter ? 'Ocultar' : 'Mostrar'} teleprompter ao lado do palco</button>
                <p className="text-slate-500">O teleprompter não é uma fonte da composição: nunca aparece no vídeo gravado. No modo de captura de aba, use somente a janela independente.</p>
                <Link className="text-[#D7B77C] underline" to={`/studio/teleprompter?lesson=${lessonId}`}>Editar roteiro</Link>
              </div>
            )}
            {left === 'scenes' && <ScenesPanel />}
            {left === 'library' && <div className="flex flex-col gap-2 text-xs"><Link className="rounded border border-white/10 px-2 py-1.5 hover:bg-white/5" to="/studio/library">Biblioteca de gravações</Link><Link className="rounded border border-white/10 px-2 py-1.5 hover:bg-white/5" to="/studio/assets">Materiais didáticos</Link></div>}
          </div>
          <div className="mt-auto border-t border-white/[0.06] p-3"><div className="mb-1.5 text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase">Cena atual</div><ScenesQuick /></div>
        </aside>

        {/* center stage */}
        <section className="flex min-w-0 flex-1 flex-col items-center justify-center gap-2 overflow-hidden bg-[#070d16] p-3">
          <div className="relative w-full max-w-[min(100%,calc((100vh-190px)*16/9))]">
            <Stage width={W} height={H} camera={camEl} media={mediaEl} customBackground={config.background === 'custom' ? customBg : null} branding={branding} credit={credit} textValue={text} onCanvas={onCanvas} onAtlasContextLost={setCtxLost} stageRef={stageRef} />
            {countdown > 0 && <button onClick={cancelCountdown} className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white" data-testid="countdown"><span className="text-8xl font-bold tabular-nums">{countdown}</span><span className="text-sm">clique para cancelar</span></button>}
            {!meshesReady && needs.includes('atlas') && <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-slate-300">Carregando atlas 3D…</div>}
          </div>
          <p className="text-[11px] text-slate-500">{SCENE_BY_ID[config.scene].label}: {SCENE_BY_ID[config.scene].hint}. {drawMode ? 'Modo desenho: o atlas fica bloqueado até você desativar o desenho.' : 'Manipule o atlas diretamente no palco.'}</p>
        </section>

        {showPrompter && <aside className="w-80 shrink-0 border-l border-white/[0.06]" aria-label="Teleprompter (fora da gravação)"><Teleprompter text={script.content} compact /></aside>}

        {/* right panel */}
        <aside className="scroll-thin flex w-72 shrink-0 flex-col overflow-y-auto border-l border-white/[0.06] max-lg:w-60">
          <nav className="flex flex-wrap gap-1 border-b border-white/[0.06] p-2" aria-label="Propriedades">{RIGHT.map(([id, l]) => <button key={id} onClick={() => setRight(id)} className={tabBtn(right === id)}>{l}</button>)}</nav>
          <div className="p-3">
            {right === 'camera' && <CameraPanel devices={cam.devices} deviceId={cam.deviceId} status={cam.status} actual={cam.actual} onChoose={cam.choose} onToggle={cam.toggle} />}
            {right === 'layers' && <LayersPanel />}
            {right === 'scene' && <ScenePropsPanel credit={credit} onCredit={setCredit} />}
            {right === 'annotations' && <AnnotationPanel text={text} onText={setText} />}
            {right === 'audio' && <AudioPanel devices={mic.devices} deviceId={mic.deviceId} status={mic.status} muted={mic.muted} level={mixer.level} clipping={mixer.clipping} micGain={mixer.micGain} mediaGain={mixer.mediaGain} echo={settings.echoCancellation} noise={settings.noiseSuppression} agc={settings.autoGainControl} onChoose={mic.choose} onToggle={mic.toggle} onMute={mic.toggleMute} onMicGain={mixer.setMicGain} onMediaGain={mixer.setMediaGain} onOpts={(o) => { updateSettings(o); if (mic.stream) setTimeout(() => void mic.start(), 0) }} />}
          </div>
        </aside>
      </div>

      {/* bottom bar */}
      <footer className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] px-3 py-2">
        {recState === 'idle'
          ? <button className="rounded-lg bg-red-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-40" onClick={startWithCountdown} disabled={!caps.mediaRecorder || countdown > 0} data-testid="start-recording">● Start Recording</button>
          : <>
            {recState === 'recording' && <button className="rounded-lg border border-white/15 px-3 py-1.5 text-sm" onClick={togglePause} data-testid="pause">❚❚ Pause</button>}
            {recState === 'paused' && <button className="rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-semibold text-black" onClick={togglePause} data-testid="resume">▶ Resume</button>}
            <button className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-black disabled:opacity-40" onClick={() => void stop()} disabled={recState === 'stopping'} data-testid="stop">■ Stop</button>
            <button className="rounded-lg px-2 py-1.5 text-sm text-red-300 hover:bg-red-950/50" onClick={() => void cancelRecording()} disabled={recState === 'stopping'}>Cancelar</button>
          </>}
        <span className="mx-1 h-6 w-px bg-white/10" />
        <button className={`rounded-lg px-3 py-1.5 text-sm ${cam.status === 'on' ? 'bg-[#23354B] text-[#D7B77C]' : 'border border-white/15'}`} onClick={cam.toggle} data-testid="camera-toggle">{cam.status === 'on' ? 'Camera On' : 'Camera Off'}</button>
        <button className={`rounded-lg px-3 py-1.5 text-sm ${mic.status === 'on' && !mic.muted ? 'bg-[#23354B] text-[#D7B77C]' : 'border border-white/15'}`} onClick={() => (mic.status === 'on' ? mic.toggleMute() : void mic.start())} data-testid="mic-toggle">{mic.status !== 'on' ? 'Microphone Off' : mic.muted ? 'Mic Muted' : 'Microphone On'}</button>
        <span className="mx-1 h-6 w-px bg-white/10" />
        <button className={`rounded-lg px-3 py-1.5 text-sm ${drawMode ? 'bg-[#D7B77C] text-[#0B1422]' : 'border border-white/15'}`} onClick={() => { useStudio.getState().setDrawMode(!drawMode); setRight('annotations') }} data-testid="draw-toggle">✎ Draw</button>
        <button className="rounded-lg border border-white/15 px-2.5 py-1.5 text-sm" onClick={useStudio.getState().undo}>Undo</button>
        <button className="rounded-lg border border-white/15 px-2.5 py-1.5 text-sm" onClick={useStudio.getState().redo}>Redo</button>
        <button className="rounded-lg border border-white/15 px-2.5 py-1.5 text-sm" onClick={useStudio.getState().clear}>Clear</button>
        <button className="rounded-lg border border-white/15 px-2.5 py-1.5 text-sm" onClick={fullscreen}>⛶ Full Screen</button>
        <span className="mx-1 h-6 w-px bg-white/10" />
        <select aria-label="Modo de captura" className="rounded-lg border border-white/10 bg-[#142338] px-2 py-1.5 text-xs" value={mode} disabled={recState !== 'idle'} onChange={(e) => setMode(e.target.value as 'composition' | 'tab')}>
          <option value="composition">Gravação limpa (composição)</option>
          {caps.getDisplayMedia && <option value="tab">Captura de aba (alternativa)</option>}
        </select>
        <button className="ml-auto rounded-lg border border-white/15 px-3 py-1.5 text-sm" onClick={() => navigate(`/studio/course/lesson/${lessonId}`)}>Ambiente da aula</button>
      </footer>
      <video ref={camVideo} muted playsInline className="hidden" aria-hidden />
      {review && lesson !== undefined && <ReviewDialog rec={review} lesson={lesson} onClose={() => setReview(null)} />}
    </div>
  )
}

function ScenesQuick() {
  const scene = useStudio((s) => s.config.scene)
  const setScene = useStudio((s) => s.setScene)
  return <select aria-label="Cena" className="w-full rounded-lg border border-white/10 bg-[#142338] px-2 py-1 text-xs" value={scene} onChange={(e) => setScene(e.target.value as typeof scene)}>{SCENES.map((s, i) => <option key={s.id} value={s.id}>{i + 1}. {s.label}</option>)}</select>
}

