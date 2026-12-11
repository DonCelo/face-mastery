import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getBlob, updateRecording, deleteRecording, downloadBlob, safeFileName } from '../services/recordingStorage'
import { useCourseStore, flushCurriculum } from '../stores/courseStore'
import { useCourse, useObjectUrl } from '../hooks/data'
import { emit } from '../services/bus'
import { formatClock } from '../course/curriculum'
import { formatBytes } from '../services/db'
import { statusRank, STATUS_LABEL, type Lesson } from '../types/course'
import type { RecordingMeta } from '../types/studio'
import { Button, inputCls } from '../components/ui'
import { toast } from '../components/toast'

/** shown after Stop: review, rename, associate, confirm status update, export */
export default function ReviewDialog({ rec, lesson, onClose }: { rec: RecordingMeta; lesson: Lesson | undefined; onClose: () => void }) {
  const [blob, setBlob] = useState<Blob | undefined>()
  const url = useObjectUrl(blob)
  const [title, setTitle] = useState(rec.title)
  const [lessonId, setLessonId] = useState(rec.lessonId ?? '')
  const { lessons, numbers } = useCourse()
  const target = lessons.find((l) => l.id === lessonId) ?? lesson
  const canMark = !!target && statusRank(target.status) < statusRank('recorded')
  const [mark, setMark] = useState(canMark)
  const [confirmDelete, setConfirmDelete] = useState(false)
  useEffect(() => { void getBlob(rec.storageKey).then(setBlob) }, [rec.storageKey])
  const requested = rec.requested
  const actual = `${rec.width}x${rec.height}`

  const save = async () => {
    await updateRecording(rec.id, { title: title.trim() || rec.title, lessonId: lessonId || null })
    if (mark && target && canMark) { useCourseStore.getState().setStatus(target.id, 'recorded'); await flushCurriculum() }
    emit('recordings')
    toast('Gravação salva na biblioteca.', 'success')
    onClose()
  }
  const exportFile = () => { if (blob) downloadBlob(blob, `${safeFileName(title)}.${rec.format}`) }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal aria-label="Revisão da gravação" data-testid="review-dialog">
      <div className="flex max-h-full w-full max-w-3xl flex-col gap-3 overflow-y-auto rounded-2xl border border-white/10 bg-[#142338] p-5 shadow-2xl">
        <h2 className="text-lg font-semibold text-[#D7B77C]">Revisar gravação</h2>
        {url ? <video src={url} controls className="aspect-video w-full rounded-lg bg-black" data-testid="review-video" /> : <div className="aspect-video w-full animate-pulse rounded-lg bg-black/40" />}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
          <div><dt className="text-[11px] text-slate-400">Duração efetiva</dt><dd className="tabular-nums" data-testid="review-duration">{formatClock(rec.duration)}</dd></div>
          <div><dt className="text-[11px] text-slate-400">Resolução do arquivo</dt><dd data-testid="review-resolution">{rec.width}×{rec.height}{actual !== requested && <span className="ml-1 text-amber-300" title={`Solicitado ${requested}`}>(solicitado {requested})</span>}</dd></div>
          <div><dt className="text-[11px] text-slate-400">Formato</dt><dd>{rec.format.toUpperCase()} · {rec.frameRate} fps</dd></div>
          <div><dt className="text-[11px] text-slate-400">Tamanho</dt><dd>{formatBytes(rec.size)}</dd></div>
        </dl>
        <label className="flex flex-col gap-1 text-sm"><span className="text-[12px] text-slate-400">Título</span><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-sm"><span className="text-[12px] text-slate-400">Aula associada (segmento {rec.segment})</span>
          <select className={inputCls} value={lessonId} onChange={(e) => setLessonId(e.target.value)}><option value="">Sem aula (avulsa)</option>{lessons.map((l) => <option key={l.id} value={l.id}>Aula {String(numbers[l.id]).padStart(2, '0')} · {l.title}</option>)}</select>
        </label>
        {target && canMark && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mark} onChange={(e) => setMark(e.target.checked)} data-testid="mark-recorded" />Atualizar status da aula de "{STATUS_LABEL[target.status]}" para "Gravada"</label>}
        <div className="flex flex-wrap gap-2">
          <Button variant="gold" onClick={() => void save()} data-testid="review-save">Salvar na biblioteca</Button>
          <Button onClick={exportFile} disabled={!blob} data-testid="review-export">Exportar arquivo</Button>
          <Link to={`/studio/editor?rec=${rec.id}`} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm hover:bg-white/5" onClick={() => void save()}>Abrir no editor</Link>
          <span className="flex-1" />
          {!confirmDelete ? <Button variant="ghost" onClick={() => setConfirmDelete(true)}>Descartar</Button>
            : <Button variant="danger" onClick={async () => { await deleteRecording(rec.id); emit('recordings'); onClose() }}>Confirmar exclusão</Button>}
        </div>
      </div>
    </div>
  )
}
