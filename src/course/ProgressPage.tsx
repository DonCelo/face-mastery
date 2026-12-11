import { useMemo } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../components/Shell'
import { Card, Progress, Stat, StatusBadge } from '../components/ui'
import { useCourse, useRecordingStorage } from '../hooks/data'
import { computeStats, lessonProgress, recordedByLesson } from './progress'
import { formatClock, formatMinutes, lessonsOf } from './curriculum'
import { LESSON_STATUSES, STATUS_COLOR, STATUS_LABEL } from '../types/course'

export default function ProgressPage() {
  const { curriculum, modules, numbers, lessons } = useCourse()
  const [recordings] = useRecordingStorage()
  const stats = useMemo(() => computeStats(curriculum, recordings), [curriculum, recordings])
  const rec = useMemo(() => recordedByLesson(recordings), [recordings])
  const counts = Object.fromEntries(LESSON_STATUSES.map((s) => [s, lessons.filter((l) => l.status === s).length]))
  return (
    <div data-testid="progress-page">
      <PageHeader title="Progresso de produção" subtitle={`${Math.round(stats.progress * 100)}% do fluxo concluído · ${formatClock(stats.producedSeconds)} gravados de ${formatMinutes(stats.plannedMinutes)} planejados`} />
      <div className="flex flex-col gap-4 p-6">
        <div className="grid grid-cols-3 gap-3 md:grid-cols-5 xl:grid-cols-9">{LESSON_STATUSES.map((s) => <Stat key={s} label={STATUS_LABEL[s]} value={counts[s]} />)}</div>
        <div className="flex h-3 overflow-hidden rounded-full" aria-label="Distribuição por status">{LESSON_STATUSES.map((s) => counts[s] ? <div key={s} style={{ flex: counts[s], background: STATUS_COLOR[s] }} title={`${STATUS_LABEL[s]}: ${counts[s]}`} /> : null)}</div>
        {modules.map((m) => (
          <Card key={m.id} title={`Módulo ${m.order} · ${m.title}`}>
            <table className="w-full text-sm"><thead className="text-[11px] text-slate-400 uppercase"><tr><th className="py-1 text-left">Aula</th><th className="text-left">Título</th><th className="text-right">Planejado</th><th className="text-right">Gravado</th><th className="w-40 px-2">Progresso</th><th className="text-left">Status</th></tr></thead>
              <tbody>{lessonsOf(curriculum, m.id).map((l) => (
                <tr key={l.id} className="border-t border-white/5"><td className="py-1.5 font-mono text-slate-400">{String(numbers[l.id]).padStart(2, '0')}</td><td><Link className="hover:text-[#D7B77C]" to={`/studio/course/lesson/${l.id}`}>{l.title}</Link></td><td className="text-right tabular-nums">{l.plannedDuration} min</td><td className="text-right tabular-nums">{rec[l.id] ? formatClock(rec[l.id]) : '—'}</td><td className="px-2"><Progress value={lessonProgress(l)} /></td><td><StatusBadge status={l.status} /></td></tr>
              ))}</tbody>
            </table>
          </Card>
        ))}
      </div>
    </div>
  )
}
