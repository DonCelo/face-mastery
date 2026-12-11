import { useState } from 'react'
import { Link } from 'react-router'
import { LESSON_STATUSES, STATUS_COLOR, STATUS_LABEL, type Lesson, type LessonStatus, type Module } from '../types/course'
import { StatusBadge } from './ui'
import { formatClock, formatMinutes } from '../course/curriculum'
import { useCourseStore } from '../stores/courseStore'

export type ViewMode = 'list' | 'cards' | 'kanban'
interface Props { lessons: Lesson[]; modules: Module[]; numbers: Record<string, number>; recorded: Record<string, number> }

export function ViewSwitch({ value, onChange }: { value: ViewMode; onChange: (v: ViewMode) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-white/10 p-0.5 text-xs" role="tablist">
      {(['list', 'cards', 'kanban'] as ViewMode[]).map((v) => <button key={v} role="tab" aria-selected={value === v} onClick={() => onChange(v)} className={`rounded-md px-2.5 py-1 ${value === v ? 'bg-[#23354B] text-[#D7B77C]' : 'text-slate-400'}`}>{v === 'list' ? 'Lista' : v === 'cards' ? 'Cards' : 'Kanban'}</button>)}
    </div>
  )
}

const num = (n: number | undefined) => String(n ?? 0).padStart(2, '0')

export function LessonList({ lessons, modules, numbers, recorded }: Props) {
  const mod = Object.fromEntries(modules.map((m) => [m.id, m]))
  return (
    <div className="overflow-x-auto"><table className="w-full text-left text-sm" data-testid="lesson-list">
      <thead className="text-[11px] tracking-wider text-slate-400 uppercase"><tr><th className="py-2 pr-2">Aula</th><th className="pr-2">Título</th><th className="pr-2">Módulo</th><th className="pr-2">Formato</th><th className="pr-2 text-right">Planejado</th><th className="pr-2 text-right">Gravado</th><th>Status</th></tr></thead>
      <tbody>
        {lessons.map((l) => (
          <tr key={l.id} className="border-t border-white/5 hover:bg-white/[0.03]">
            <td className="py-2 pr-2 font-mono text-slate-400">{num(numbers[l.id])}</td>
            <td className="pr-2"><Link className="text-slate-100 hover:text-[#D7B77C]" to={`/studio/course/lesson/${l.id}`}>{l.title}</Link></td>
            <td className="pr-2 text-slate-400">M{mod[l.moduleId]?.order}</td>
            <td className="pr-2 text-slate-400">{l.format}</td>
            <td className="pr-2 text-right tabular-nums">{formatMinutes(l.plannedDuration)}</td>
            <td className="pr-2 text-right tabular-nums text-slate-300">{recorded[l.id] ? formatClock(recorded[l.id]) : '—'}</td>
            <td><StatusBadge status={l.status} /></td>
          </tr>
        ))}
      </tbody>
    </table></div>
  )
}

export function LessonCards({ lessons, modules, numbers, recorded }: Props) {
  const mod = Object.fromEntries(modules.map((m) => [m.id, m]))
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
      {lessons.map((l) => (
        <Link key={l.id} to={`/studio/course/lesson/${l.id}`} className="group flex flex-col gap-2 rounded-xl border border-white/[0.07] bg-[#0B1422]/60 p-3 hover:border-[#D7B77C]/40">
          <div className="flex items-center justify-between text-[11px] text-slate-400"><span>M{mod[l.moduleId]?.order} · Aula {num(numbers[l.id])}</span><span>{formatMinutes(l.plannedDuration)}</span></div>
          <div className="text-sm font-medium text-slate-100 group-hover:text-[#D7B77C]">{l.title}</div>
          <div className="text-[11px] text-slate-500">{l.format}</div>
          <div className="mt-auto flex items-center justify-between"><StatusBadge status={l.status} />{recorded[l.id] ? <span className="text-[11px] tabular-nums text-slate-400">{formatClock(recorded[l.id])}</span> : null}</div>
        </Link>
      ))}
    </div>
  )
}

/** Kanban by production status; dragging a card changes the lesson status */
export function LessonKanban({ lessons, numbers }: Props) {
  const setStatus = useCourseStore((s) => s.setStatus)
  const [over, setOver] = useState<LessonStatus | null>(null)
  return (
    <div className="scroll-thin flex gap-3 overflow-x-auto pb-2" data-testid="kanban">
      {LESSON_STATUSES.map((st) => {
        const col = lessons.filter((l) => l.status === st)
        return (
          <div key={st} className={`flex w-56 shrink-0 flex-col gap-2 rounded-xl border p-2 ${over === st ? 'border-[#D7B77C]/60 bg-[#23354B]/40' : 'border-white/[0.06] bg-[#0B1422]/50'}`}
            onDragOver={(e) => { e.preventDefault(); setOver(st) }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/lesson'); if (id) setStatus(id, st) }} data-column={st}>
            <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold text-slate-300"><span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[st] }} />{STATUS_LABEL[st]}<span className="ml-auto text-slate-500">{col.length}</span></div>
            {col.map((l) => (
              <div key={l.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/lesson', l.id)} className="cursor-grab rounded-lg border border-white/[0.06] bg-[#142338] p-2 text-xs active:cursor-grabbing">
                <div className="text-[10px] text-slate-500">Aula {num(numbers[l.id])} · {formatMinutes(l.plannedDuration)}</div>
                <Link to={`/studio/course/lesson/${l.id}`} className="text-slate-100 hover:text-[#D7B77C]">{l.title}</Link>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

export function LessonViews(props: Props & { mode: ViewMode }) {
  return props.mode === 'list' ? <LessonList {...props} /> : props.mode === 'cards' ? <LessonCards {...props} /> : <LessonKanban {...props} />
}
