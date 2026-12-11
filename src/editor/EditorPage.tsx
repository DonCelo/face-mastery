import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../components/Shell'
import { Button, Card, Empty, inputCls, Pending } from '../components/ui'
import { useObjectUrl, useRecordingStorage } from '../hooks/data'
import { downloadBlob, getBlob, putBlob, safeFileName, updateRecording } from '../services/recordingStorage'
import { supportedMime } from '../services/mediaCaps'
import { emit } from '../services/bus'
import { formatClock } from '../course/curriculum'
import { toast } from '../components/toast'

/**
 * Basic editor: player, timeline, chapters, cover frame, rename, export, and a real in/out trim that re-records the
 * selected range in real time (HTMLMediaElement.captureStream + MediaRecorder). Internal cuts, joining segments,
 * silence removal, subtitles and transitions are marked as pending (Phase 2/3).
 */
export default function EditorPage() {
  const [params, setParams] = useSearchParams()
  const [recordings] = useRecordingStorage()
  const rec = recordings.find((r) => r.id === params.get('rec')) ?? null
  const [blob, setBlob] = useState<Blob | undefined>()
  const url = useObjectUrl(blob)
  const video = useRef<HTMLVideoElement>(null)
  const [t, setT] = useState(0)
  const [dur, setDur] = useState(0)
  const [inP, setIn] = useState(0)
  const [outP, setOut] = useState(0)
  const [chapter, setChapter] = useState('')
  const [title, setTitle] = useState('')
  const [trimming, setTrimming] = useState(0)
  useEffect(() => { setBlob(undefined); if (rec) { void getBlob(rec.storageKey).then(setBlob); setTitle(rec.title) } }, [rec?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const v = video.current; if (!v) return; const u = () => setT(v.currentTime); const m = () => { const d = Number.isFinite(v.duration) ? v.duration : rec?.duration ?? 0; setDur(d); setIn(0); setOut(d) }; v.addEventListener('timeupdate', u); v.addEventListener('loadedmetadata', m); return () => { v.removeEventListener('timeupdate', u); v.removeEventListener('loadedmetadata', m) } }, [url, rec?.duration])

  const addChapter = async () => { if (!rec) return; const chapters = [...rec.chapters, { t: Math.round(t * 10) / 10, title: chapter || `Capítulo ${rec.chapters.length + 1}` }].sort((a, b) => a.t - b.t); await updateRecording(rec.id, { chapters }); emit('recordings'); setChapter('') }
  const setCover = async () => {
    const v = video.current
    if (!v || !rec) return
    const c = document.createElement('canvas'); c.width = 384; c.height = Math.round(384 * v.videoHeight / Math.max(1, v.videoWidth))
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85))
    if (!b) return
    const key = `thumb:${rec.id}`; await putBlob(key, b); await updateRecording(rec.id, { thumbnailKey: key }); emit('recordings'); toast('Capa atualizada.', 'success')
  }
  const exportTrim = async () => {
    const v = video.current as (HTMLVideoElement & { captureStream?: () => MediaStream }) | null
    const mime = supportedMime(rec?.format ?? 'webm') ?? supportedMime('webm')
    if (!v || !rec || !mime || !v.captureStream) { toast('Recorte indisponível neste navegador.', 'error'); return }
    if (outP - inP < 0.5) { toast('Defina um trecho válido.', 'error'); return }
    setTrimming(0.001)
    v.currentTime = inP
    await new Promise((r) => v.addEventListener('seeked', r, { once: true }))
    const stream = v.captureStream()
    const chunks: Blob[] = []
    const mr = new MediaRecorder(stream, { mimeType: mime })
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    const done = new Promise<void>((r) => { mr.onstop = () => r() })
    mr.start(1000)
    await v.play()
    const tick = setInterval(() => { setTrimming(Math.max(0.001, (v.currentTime - inP) / (outP - inP))); if (v.currentTime >= outP || v.ended) { v.pause(); if (mr.state !== 'inactive') mr.stop() } }, 100)
    await done
    clearInterval(tick)
    setTrimming(0)
    downloadBlob(new Blob(chunks, { type: mime }), `${safeFileName(title)}-recorte.${mime.includes('mp4') ? 'mp4' : 'webm'}`)
  }

  return (
    <div data-testid="editor-page">
      <PageHeader title="Editor audiovisual" subtitle="Edição básica local. Recursos não implementados estão identificados como pendentes." />
      <div className="grid gap-4 p-6 xl:grid-cols-[1fr_320px]">
        <Card title="Player">
          <select aria-label="Gravação" className={inputCls + ' mb-3 w-full'} value={rec?.id ?? ''} onChange={(e) => setParams({ rec: e.target.value })}><option value="">Selecione uma gravação…</option>{recordings.filter((r) => r.storageKey).map((r) => <option key={r.id} value={r.id}>{r.title} · {formatClock(r.duration)}</option>)}</select>
          {!rec ? <Empty>Escolha uma gravação na <Link className="underline" to="/studio/library">biblioteca</Link>.</Empty> : (
            <>
              {url ? <video ref={video} src={url} controls className="aspect-video w-full rounded-lg bg-black" /> : <div className="aspect-video animate-pulse rounded-lg bg-white/5" />}
              <div className="relative mt-3 h-10 rounded-lg bg-white/5" aria-label="Linha do tempo" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (video.current && dur) video.current.currentTime = ((e.clientX - r.left) / r.width) * dur }}>
                {dur > 0 && <div className="absolute inset-y-0 bg-[#D7B77C]/20" style={{ left: `${(inP / dur) * 100}%`, width: `${((outP - inP) / dur) * 100}%` }} />}
                {dur > 0 && rec.chapters.map((c, i) => <div key={i} className="absolute inset-y-0 w-0.5 bg-sky-400" style={{ left: `${(c.t / dur) * 100}%` }} title={c.title} />)}
                {dur > 0 && <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${(t / dur) * 100}%` }} />}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-mono tabular-nums">{formatClock(t)} / {formatClock(dur)}</span>
                <Button onClick={() => setIn(t)}>Marcar início ({formatClock(inP)})</Button>
                <Button onClick={() => setOut(t)}>Marcar fim ({formatClock(outP)})</Button>
                <Button variant="gold" disabled={!!trimming} onClick={() => void exportTrim()}>{trimming ? `Processando ${Math.round(trimming * 100)}%` : 'Exportar trecho recortado'}</Button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">O recorte é processado em tempo real (leva o mesmo tempo do trecho) e baixado como novo arquivo; o original é preservado.</p>
            </>
          )}
        </Card>
        <div className="flex flex-col gap-4">
          {rec && <Card title="Metadados">
            <div className="flex flex-col gap-2 text-sm">
              <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Título" />
              <div className="flex gap-2"><Button onClick={() => void updateRecording(rec.id, { title }).then(() => { emit('recordings'); toast('Renomeado.', 'success') })}>Renomear</Button><Button onClick={() => void setCover()}>Usar quadro como capa</Button></div>
              <Button onClick={() => blob && downloadBlob(blob, `${safeFileName(title)}.${rec.format}`)}>Exportar original</Button>
            </div>
          </Card>}
          {rec && <Card title="Capítulos">
            <div className="flex gap-2"><input className={inputCls + ' min-w-0 flex-1'} placeholder={`Título em ${formatClock(t)}`} value={chapter} onChange={(e) => setChapter(e.target.value)} /><Button onClick={() => void addChapter()}>Adicionar</Button></div>
            <ul className="mt-2 flex flex-col gap-1 text-xs">{rec.chapters.map((c, i) => <li key={i} className="flex gap-2"><button className="font-mono text-[#D7B77C]" onClick={() => { if (video.current) video.current.currentTime = c.t }}>{formatClock(c.t)}</button><span className="flex-1">{c.title}</span><button className="text-red-300" onClick={() => void updateRecording(rec.id, { chapters: rec.chapters.filter((_, j) => j !== i) }).then(() => emit('recordings'))}>×</button></li>)}</ul>
          </Card>}
          <Pending>Cortes internos, combinação de segmentos, remoção de silêncios, abertura/encerramento institucional, correção de áudio, legendas e transições (WebCodecs / FFmpeg WASM): Fases 2 e 3.</Pending>
        </div>
      </div>
    </div>
  )
}
