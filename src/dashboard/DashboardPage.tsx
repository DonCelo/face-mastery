import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '../components/Shell'
import { Button, Card, Progress, Stat, StatusBadge, Empty } from '../components/ui'
import { LessonViews, ViewSwitch, type ViewMode } from '../components/LessonViews'
import { useCourse, useRecordingStorage } from '../hooks/data'
import { useSettings } from '../stores/settingsStore'
import { computeStats, recordedByLesson } from '../course/progress'
import { formatClock, formatMinutes } from '../course/curriculum'
import { formatBytes, storageEstimate } from '../services/db'
import { openTeleprompterWindow } from '../studio/teleprompter/TeleprompterPage'
import { RecordingThumb } from '../library/RecordingThumb'

export default function DashboardPage() {
  const { curriculum, modules, lessons, numbers } = useCourse()
  const [recordings] = useRecordingStorage()
  const settings = useSettings((s) => s.settings)
  const stats = useMemo(() => computeStats(curriculum, recordings), [curriculum, recordings])
  const rec = useMemo(() => recordedByLesson(recordings), [recordings])
  const [view, setView] = useState<ViewMode>(() => (localStorage.getItem('mastery-face:view') as ViewMode) || 'cards')
  const [storage, setStorage] = useState<Awaited<ReturnType<typeof storageEstimate>>>(null)
  const navigate = useNavigate()
  useEffect(() => { void storageEstimate().then(setStorage) }, [recordings])
  const next = stats.nextLesson
  const lastLesson = stats.lastRecording?.lessonId ? lessons.find((l) => l.id === stats.lastRecording!.lessonId) : undefined

  return (
    <div data-testid="dashboard">
      <PageHeader title={curriculum.course.title} subtitle={`${curriculum.course.subtitle} · ${settings.professorName} · ${settings.credentials}`}
        actions={<>
          <Button variant="gold" onClick={() => navigate(next ? `/studio/course/lesson/${next.id}` : '/studio/course/modules')}>Continue Course</Button>
          <Button variant="rec" onClick={() => navigate(`/studio${next ? `?lesson=${next.id}` : ''}`)}>● Start Recording</Button>
          <Button onClick={() => { window.location.href = import.meta.env.BASE_URL }}>Open Anatomy 3D</Button>
          <Button onClick={() => openTeleprompterWindow(next?.id)}>Open Teleprompter</Button>
          <Button onClick={() => navigate('/studio/library')}>Media Library</Button>
        </>} />
      <div className="flex flex-col gap-4 p-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8" data-testid="stats">
          <Stat label="Módulos" value={stats.modules} />
          <Stat label="Aulas" value={stats.lessons} />
          <Stat label="Gravadas" value={stats.recorded} />
          <Stat label="Pendentes" value={stats.pending} />
          <Stat label="Finalizadas" value={stats.finalized} />
          <Stat label="Publicadas" value={stats.published} />
          <Stat label="Horas planejadas" value={formatMinutes(stats.plannedMinutes)} hint={`${stats.plannedMinutes} min`} />
          <Stat label="Horas produzidas" value={formatClock(stats.producedSeconds)} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Progresso geral" className="lg:col-span-2">
            <div className="mb-3 flex items-baseline gap-3"><span className="text-3xl font-semibold text-[#F3F4F6] tabular-nums" data-testid="overall-progress">{Math.round(stats.progress * 100)}%</span><span className="text-xs text-slate-400">média do fluxo de produção (Não iniciada → Publicada)</span></div>
            <Progress value={stats.progress} />
            <div className="mt-4 flex flex-col gap-2.5">
              {stats.byModule.map((m) => (
                <Link key={m.id} to={`/studio/course/modules/${m.id}`} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-lg px-2 py-1 hover:bg-white/[0.03]">
                  <span className="truncate text-sm text-slate-200">Módulo {m.order} · {m.title}</span>
                  <span className="text-xs text-slate-400 tabular-nums">{m.recorded}/{m.lessons} gravadas · {formatMinutes(m.plannedMinutes)}</span>
                  <Progress value={m.progress} className="col-span-2" />
                </Link>
              ))}
            </div>
          </Card>
          <div className="flex flex-col gap-4">
            <Card title="Próxima aula">
              {next ? <div className="flex flex-col gap-2">
                <div className="text-xs text-slate-400">Aula {String(numbers[next.id]).padStart(2, '0')} · {formatMinutes(next.plannedDuration)} · {next.format}</div>
                <div className="text-base font-medium">{next.title}</div>
                <StatusBadge status={next.status} />
                <div className="flex gap-2"><Button variant="gold" onClick={() => navigate(`/studio/course/lesson/${next.id}`)}>Abrir aula</Button><Button variant="rec" onClick={() => navigate(`/studio?lesson=${next.id}`)}>Gravar</Button></div>
              </div> : <Empty>Todas as aulas já foram gravadas.</Empty>}
            </Card>
            <Card title="Última aula gravada">
              {stats.lastRecording ? <div className="text-sm"><div className="font-medium">{lastLesson?.title ?? stats.lastRecording.title}</div><div className="text-xs text-slate-400">{new Date(stats.lastRecording.createdAt).toLocaleString('pt-BR')} · {formatClock(stats.lastRecording.duration)}</div></div> : <Empty>Nenhuma gravação ainda.</Empty>}
            </Card>
            <Card title="Armazenamento local">
              {storage ? <div className="text-sm"><div className="tabular-nums">{formatBytes(storage.usage)} de {formatBytes(storage.quota)}</div><Progress value={storage.quota ? storage.usage / storage.quota : 0} className="mt-2" /><div className="mt-1 text-[11px] text-slate-500">{storage.persisted ? 'Armazenamento persistente concedido.' : <>Armazenamento pode ser limpo pelo navegador. <button className="underline" onClick={() => void navigator.storage.persist?.().then(() => storageEstimate().then(setStorage))}>Solicitar persistência</button></>}</div></div> : <div className="text-sm text-slate-400">Indisponível neste navegador.</div>}
            </Card>
          </div>
        </div>
        <Card title="Últimos vídeos" actions={<Link className="text-xs text-[#D7B77C] underline" to="/studio/library">Ver biblioteca</Link>}>
          {recordings.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">{recordings.slice(0, 6).map((r) => <Link key={r.id} to={`/studio/library?play=${r.id}`} className="flex flex-col gap-1 text-xs"><RecordingThumb rec={r} /><span className="truncate text-slate-200">{r.title}</span><span className="text-slate-500">{formatClock(r.duration)} · {r.width}×{r.height}</span></Link>)}</div> : <Empty>As gravações aparecerão aqui.</Empty>}
        </Card>
        <Card title="Aulas" actions={<ViewSwitch value={view} onChange={(v) => { setView(v); localStorage.setItem('mastery-face:view', v) }} />}>
          <LessonViews mode={view} lessons={lessons} modules={modules} numbers={numbers} recorded={rec} />
        </Card>
      </div>
    </div>
  )
}
