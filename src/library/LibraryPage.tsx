import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../components/Shell'
import { Button, Card, Empty, inputCls } from '../components/ui'
import { useCourse, useObjectUrl, useRecordingStorage } from '../hooks/data'
import { RecordingThumb } from './RecordingThumb'
import { deleteRecording, downloadBlob, duplicateRecording, getBlob, safeFileName, updateRecording } from '../services/recordingStorage'
import { formatBytes } from '../services/db'
import { emit } from '../services/bus'
import { formatClock } from '../course/curriculum'
import type { RecordingMeta } from '../types/studio'

const STATUS: Record<RecordingMeta['status'], string> = { recording: 'Em gravação / interrompida', complete: 'Concluída', recovered: 'Recuperada', failed: 'Falhou' }

function Player({ rec, onClose }: { rec: RecordingMeta; onClose: () => void }) {
  const [blob, setBlob] = useState<Blob | undefined>()
  useEffect(() => { void getBlob(rec.storageKey).then(setBlob) }, [rec.storageKey])
  const url = useObjectUrl(blob)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal aria-label={rec.title} onClick={onClose}>
      <div className="w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center gap-2 text-sm"><span className="flex-1 truncate text-slate-200">{rec.title}</span><Button variant="ghost" onClick={onClose}>Fechar</Button></div>
        {url ? <video src={url} controls autoPlay className="aspect-video w-full rounded-lg bg-black" data-testid="library-player" /> : <div className="aspect-video animate-pulse rounded-lg bg-white/5" />}
      </div>
    </div>
  )
}

export default function LibraryPage() {
  const [recordings] = useRecordingStorage()
  const { modules, lessons, numbers } = useCourse()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [moduleId, setModuleId] = useState('')
  const [lessonFilter, setLessonFilter] = useState('')
  const [format, setFormat] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const playing = recordings.find((r) => r.id === params.get('play'))
  const lessonBy = useMemo(() => Object.fromEntries(lessons.map((l) => [l.id, l])), [lessons])
  const modBy = useMemo(() => Object.fromEntries(modules.map((m) => [m.id, m])), [modules])
  const shown = recordings.filter((r) => {
    const l = r.lessonId ? lessonBy[r.lessonId] : undefined
    return (!moduleId || l?.moduleId === moduleId) && (!lessonFilter || (lessonFilter === '_none' ? !r.lessonId : r.lessonId === lessonFilter)) && (!format || r.format === format) && `${r.title} ${l?.title ?? ''}`.toLowerCase().includes(q.toLowerCase())
  })
  const total = shown.reduce((s, r) => s + r.size, 0)
  const exp = async (r: RecordingMeta) => { const b = await getBlob(r.storageKey); if (b) downloadBlob(b, `${safeFileName(r.title)}.${r.format}`) }

  return (
    <div data-testid="library-page">
      <PageHeader title="Biblioteca de gravações" subtitle={`${recordings.length} vídeo(s) · ${formatBytes(total)} exibidos · armazenamento local, privado por padrão`} />
      <div className="p-6">
        <Card actions={<>
          <input className={inputCls} placeholder="Pesquisar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar gravações" />
          <select aria-label="Módulo" className={inputCls} value={moduleId} onChange={(e) => setModuleId(e.target.value)}><option value="">Todos os módulos</option>{modules.map((m) => <option key={m.id} value={m.id}>Módulo {m.order}</option>)}</select>
          <select aria-label="Aula" className={inputCls} value={lessonFilter} onChange={(e) => setLessonFilter(e.target.value)}><option value="">Todas as aulas</option><option value="_none">Sem aula</option>{lessons.map((l) => <option key={l.id} value={l.id}>Aula {String(numbers[l.id]).padStart(2, '0')}</option>)}</select>
          <select aria-label="Formato" className={inputCls} value={format} onChange={(e) => setFormat(e.target.value)}><option value="">WebM e MP4</option><option value="webm">WebM</option><option value="mp4">MP4</option></select>
        </>}>
          {!shown.length ? <Empty>Nenhuma gravação encontrada. <Link className="text-[#D7B77C] underline" to="/studio">Abrir estúdio</Link></Empty> : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
              {shown.map((r) => {
                const l = r.lessonId ? lessonBy[r.lessonId] : undefined
                const m = l ? modBy[l.moduleId] : undefined
                return (
                  <article key={r.id} className="flex flex-col gap-2 rounded-xl border border-white/[0.07] bg-[#0B1422]/60 p-2.5 text-xs" data-recording={r.id}>
                    <button onClick={() => setParams({ play: r.id })} disabled={!r.storageKey} aria-label={`Reproduzir ${r.title}`}><RecordingThumb rec={r} /></button>
                    {renaming === r.id
                      ? <input autoFocus className={inputCls} defaultValue={r.title} onBlur={(e) => { void updateRecording(r.id, { title: e.target.value || r.title }).then(() => emit('recordings')); setRenaming(null) }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
                      : <h3 className="truncate text-sm font-medium text-slate-100" title={r.title}>{r.title}</h3>}
                    <dl className="grid grid-cols-2 gap-x-2 text-slate-400">
                      <dt>Módulo / aula</dt><dd className="truncate text-slate-300">{m ? `M${m.order} · Aula ${String(numbers[l!.id]).padStart(2, '0')}` : 'Avulsa'}{r.lessonId ? ` · seg. ${r.segment}` : ''}</dd>
                      <dt>Data</dt><dd className="text-slate-300">{new Date(r.createdAt).toLocaleString('pt-BR')}</dd>
                      <dt>Duração</dt><dd className="text-slate-300 tabular-nums">{formatClock(r.duration)}</dd>
                      <dt>Resolução</dt><dd className="text-slate-300">{r.width}×{r.height} · {r.frameRate} fps</dd>
                      <dt>Formato / tamanho</dt><dd className="text-slate-300">{r.format.toUpperCase()} · {formatBytes(r.size)}</dd>
                      <dt>Status</dt><dd className="text-slate-300">{STATUS[r.status]}</dd>
                    </dl>
                    <select aria-label="Associar à aula" className={inputCls + ' text-xs'} value={r.lessonId ?? ''} onChange={(e) => void updateRecording(r.id, { lessonId: e.target.value || null }).then(() => emit('recordings'))}>
                      <option value="">Sem aula</option>{lessons.map((x) => <option key={x.id} value={x.id}>Aula {String(numbers[x.id]).padStart(2, '0')} · {x.title}</option>)}
                    </select>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <button className="text-[#D7B77C] underline" onClick={() => setParams({ play: r.id })}>Reproduzir</button>
                      <button className="underline" onClick={() => setRenaming(r.id)}>Renomear</button>
                      <Link className="underline" to={`/studio/editor?rec=${r.id}`}>Editar</Link>
                      <button className="underline" onClick={() => void exp(r)}>Exportar</button>
                      <button className="underline" onClick={() => void duplicateRecording(r.id).then(() => emit('recordings'))}>Duplicar</button>
                      {confirm === r.id ? <button className="rounded bg-red-800 px-1.5" onClick={() => void deleteRecording(r.id).then(() => { emit('recordings'); setConfirm(null) })}>Confirmar exclusão</button> : <button className="text-red-300" onClick={() => setConfirm(r.id)}>Excluir</button>}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </Card>
      </div>
      {playing && <Player rec={playing} onClose={() => setParams({})} />}
    </div>
  )
}
