import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../components/Shell'
import { Button, Card, inputCls, StatusBadge } from '../components/ui'
import { useCourse } from '../hooks/data'
import { useCourseStore } from '../stores/courseStore'
import { curriculumToCsv, curriculumToJson, formatMinutes, lessonsOf, modulePlannedMinutes, totalPlannedMinutes } from './curriculum'
import { downloadBlob } from '../services/recordingStorage'
import { toast } from '../components/toast'
import type { CurriculumVersion } from '../types/course'

/** curriculum editor: add/edit/reorder (drag and drop)/duplicate/archive lessons, modules, export, versions */
export default function CoursePage() {
  const { curriculum, modules, numbers } = useCourse()
  const st = useCourseStore.getState()
  const [showArchived, setShowArchived] = useState(false)
  const [drag, setDrag] = useState<string | null>(null)
  const [versions, setVersions] = useState<CurriculumVersion[]>([])
  const [versionLabel, setVersionLabel] = useState('')
  const refreshVersions = () => void st.listVersions().then(setVersions)
  useEffect(refreshVersions, []) // eslint-disable-line react-hooks/exhaustive-deps
  const total = totalPlannedMinutes(curriculum)
  const stamp = new Date().toISOString().slice(0, 10)

  const drop = (moduleId: string, index: number) => { if (drag) st.moveLesson(drag, moduleId, index); setDrag(null) }
  const importJson = async (f: File | undefined) => {
    if (!f) return
    try { await st.importCurriculum(JSON.parse(await f.text())); toast('Currículo importado (backup salvo nas versões).', 'success'); refreshVersions() }
    catch (e) { toast(String((e as Error).message ?? e), 'error') }
  }

  return (
    <div data-testid="course-editor">
      <PageHeader title="Curso · Editor de currículo" subtitle={`${curriculum.course.title} · ${modules.length} módulos · ${Object.keys(numbers).length} aulas ativas · ${total} min (${formatMinutes(total)}) · versão ${curriculum.course.version}`}
        actions={<>
          <Button onClick={() => downloadBlob(new Blob([curriculumToCsv(curriculum)], { type: 'text/csv;charset=utf-8' }), `curriculo-roundblock-${stamp}.csv`)}>Exportar CSV</Button>
          <Button onClick={() => downloadBlob(new Blob([curriculumToJson(curriculum)], { type: 'application/json' }), `curriculo-roundblock-${stamp}.json`)}>Exportar JSON</Button>
          <label className="inline-flex cursor-pointer items-center rounded-lg border border-white/10 px-3 py-1.5 text-sm hover:bg-white/10">Importar JSON<input type="file" accept=".json,application/json" className="hidden" onChange={(e) => void importJson(e.target.files?.[0])} /></label>
        </>} />
      <div className="grid gap-4 p-6 xl:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-4">
          <Card title="Identificação do curso">
            <div className="grid gap-2 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs text-slate-400">Título<input className={inputCls} value={curriculum.course.title} onChange={(e) => st.updateCourse({ title: e.target.value })} /></label>
              <label className="flex flex-col gap-1 text-xs text-slate-400">Subtítulo<input className={inputCls} value={curriculum.course.subtitle} onChange={(e) => st.updateCourse({ subtitle: e.target.value })} /></label>
              <label className="flex flex-col gap-1 text-xs text-slate-400 md:col-span-2">Descrição<textarea className={inputCls} rows={2} value={curriculum.course.description} onChange={(e) => st.updateCourse({ description: e.target.value })} /></label>
            </div>
          </Card>
          <label className="flex items-center gap-2 text-sm text-slate-400"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Mostrar aulas arquivadas</label>
          {modules.map((m, mi) => {
            const ls = lessonsOf(curriculum, m.id, showArchived)
            const sum = modulePlannedMinutes(curriculum, m.id)
            return (
              <Card key={m.id} title={<span className="flex items-center gap-2">Módulo {m.order}</span>} actions={<>
                <span className={`text-xs tabular-nums ${m.plannedDuration && sum !== m.plannedDuration ? 'text-amber-300' : 'text-slate-400'}`} title="Soma das aulas / carga horária do módulo">{sum} / {m.plannedDuration} min</span>
                <button className="rounded px-1.5 text-slate-400 hover:bg-white/10 disabled:opacity-30" disabled={mi === 0} onClick={() => st.moveModule(m.id, mi - 1)} aria-label="Mover módulo para cima">↑</button>
                <button className="rounded px-1.5 text-slate-400 hover:bg-white/10 disabled:opacity-30" disabled={mi === modules.length - 1} onClick={() => st.moveModule(m.id, mi + 1)} aria-label="Mover módulo para baixo">↓</button>
              </>}>
                <div className="mb-2 grid gap-2 md:grid-cols-[1fr_140px]">
                  <input aria-label="Título do módulo" className={inputCls} value={m.title} onChange={(e) => st.updateModule(m.id, { title: e.target.value })} />
                  <label className="flex items-center gap-1 text-xs text-slate-400">Carga (min)<input type="number" min={0} className={inputCls + ' w-20'} value={m.plannedDuration} onChange={(e) => st.updateModule(m.id, { plannedDuration: Math.max(0, Number(e.target.value)) })} /></label>
                </div>
                <ol className="flex flex-col gap-1" onDragOver={(e) => e.preventDefault()} onDrop={() => drop(m.id, ls.length)}>
                  {ls.map((l, i) => (
                    <li key={l.id} draggable onDragStart={() => setDrag(l.id)} onDragEnd={() => setDrag(null)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); drop(m.id, i) }}
                      className={`grid grid-cols-[20px_36px_1fr_190px_70px_auto] items-center gap-2 rounded-lg border px-2 py-1.5 max-lg:grid-cols-[20px_36px_1fr_70px] ${drag === l.id ? 'opacity-40' : ''} ${l.archived ? 'border-dashed border-white/10 opacity-60' : 'border-white/[0.05] bg-[#0B1422]/50'}`} data-lesson={l.id}>
                      <span className="cursor-grab text-slate-500" title="Arraste para reordenar" aria-hidden>⋮⋮</span>
                      <span className="font-mono text-xs text-slate-400">{l.archived ? '—' : String(numbers[l.id]).padStart(2, '0')}</span>
                      <input aria-label="Título da aula" className={inputCls + ' min-w-0'} value={l.title} onChange={(e) => st.updateLesson(l.id, { title: e.target.value })} />
                      <input aria-label="Formato" className={inputCls + ' min-w-0 max-lg:hidden'} value={l.format} onChange={(e) => st.updateLesson(l.id, { format: e.target.value })} />
                      <input aria-label="Duração (min)" type="number" min={1} className={inputCls + ' w-full'} value={l.plannedDuration} onChange={(e) => st.updateLesson(l.id, { plannedDuration: Math.max(1, Number(e.target.value)) })} />
                      <span className="flex items-center gap-1 max-lg:col-span-4 max-lg:justify-end">
                        <StatusBadge status={l.status} />
                        <Link className="rounded px-1.5 py-0.5 text-xs text-[#D7B77C] hover:bg-white/10" to={`/studio/course/lesson/${l.id}`}>Abrir</Link>
                        <button className="rounded px-1.5 py-0.5 text-xs text-slate-300 hover:bg-white/10" onClick={() => st.duplicateLesson(l.id)}>Duplicar</button>
                        <button className="rounded px-1.5 py-0.5 text-xs text-slate-300 hover:bg-white/10" onClick={() => st.archiveLesson(l.id, !l.archived)}>{l.archived ? 'Restaurar' : 'Arquivar'}</button>
                      </span>
                    </li>
                  ))}
                </ol>
                <Button variant="ghost" className="mt-2" onClick={() => st.addLesson(m.id)}>+ Adicionar aula</Button>
              </Card>
            )
          })}
          <Button variant="ghost" onClick={() => st.addModule(`Novo módulo ${modules.length + 1}`)}>+ Adicionar módulo</Button>
        </div>
        <div className="flex flex-col gap-4">
          <Card title="Versões do currículo">
            <div className="mb-3 flex gap-2"><input className={inputCls + ' min-w-0 flex-1'} placeholder="Descrição da versão" value={versionLabel} onChange={(e) => setVersionLabel(e.target.value)} /><Button variant="gold" onClick={async () => { await st.saveVersion(versionLabel); setVersionLabel(''); refreshVersions(); toast('Versão salva.', 'success') }}>Salvar</Button></div>
            <ul className="flex flex-col gap-1.5 text-xs">
              {versions.map((v) => (
                <li key={v.id} className="flex items-center gap-2 rounded-lg bg-[#0B1422]/50 px-2 py-1.5">
                  <span className="min-w-0 flex-1"><span className="block truncate text-slate-200">{v.label}</span><span className="text-slate-500">{new Date(v.createdAt).toLocaleString('pt-BR')} · v{v.data.course.version} · {v.data.lessons.filter((l) => !l.archived).length} aulas</span></span>
                  <button className="rounded px-1.5 py-0.5 text-[#D7B77C] hover:bg-white/10" onClick={async () => { await st.restoreVersion(v.id); refreshVersions(); toast('Versão restaurada.', 'success') }}>Restaurar</button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Observações"><p className="text-xs leading-relaxed text-slate-400">A estrutura dos cinco módulos deriva do documento curricular do professor. A distribuição das 30 aulas e suas durações é o planejamento inicial editável. Todas as alterações são salvas automaticamente neste navegador; use "Salvar" para criar um ponto de restauração.</p></Card>
        </div>
      </div>
    </div>
  )
}
