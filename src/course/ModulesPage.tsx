import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { PageHeader } from '../components/Shell'
import { Card, Progress } from '../components/ui'
import { LessonViews, ViewSwitch, type ViewMode } from '../components/LessonViews'
import { useCourse, useRecordingStorage } from '../hooks/data'
import { computeStats, recordedByLesson } from './progress'
import { formatClock, formatMinutes, lessonsOf } from './curriculum'

/** /studio/course/modules (all) and /studio/course/modules/:moduleId (independent module environment) */
export default function ModulesPage() {
  const { moduleId } = useParams()
  const { curriculum, modules, numbers } = useCourse()
  const [recordings] = useRecordingStorage()
  const stats = useMemo(() => computeStats(curriculum, recordings), [curriculum, recordings])
  const rec = useMemo(() => recordedByLesson(recordings), [recordings])
  const [view, setView] = useState<ViewMode>('list')
  const shown = moduleId ? modules.filter((m) => m.id === moduleId) : modules
  return (
    <div data-testid="modules-page">
      <PageHeader title={moduleId && shown[0] ? `Módulo ${shown[0].order} · ${shown[0].title}` : 'Módulos'} subtitle={moduleId ? undefined : `${modules.length} módulos · ${stats.lessons} aulas · ${formatMinutes(stats.plannedMinutes)}`} actions={<>{moduleId && <Link className="rounded-lg border border-white/10 px-3 py-1.5 text-sm" to="/studio/course/modules">Todos os módulos</Link>}<ViewSwitch value={view} onChange={setView} /></>} />
      <div className="flex flex-col gap-4 p-6">
        {shown.map((m) => {
          const ms = stats.byModule.find((x) => x.id === m.id)!
          return (
            <Card key={m.id} title={moduleId ? 'Aulas do módulo' : <Link to={`/studio/course/modules/${m.id}`} className="hover:underline">Módulo {m.order} · {m.title}</Link>} actions={<span className="text-xs text-slate-400 tabular-nums">{ms.recorded}/{ms.lessons} gravadas · {formatMinutes(ms.plannedMinutes)} planejados · {formatClock(ms.producedSeconds)} produzidos</span>}>
              <Progress value={ms.progress} className="mb-3" />
              <LessonViews mode={view} lessons={lessonsOf(curriculum, m.id)} modules={modules} numbers={numbers} recorded={rec} />
            </Card>
          )
        })}
      </div>
    </div>
  )
}
