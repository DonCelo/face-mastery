import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PageHeader } from '../components/Shell'
import { Button, Card, Empty, Field, inputCls, Pending, Progress, StatusBadge } from '../components/ui'
import { useAnatomyPresets, useLesson, useMediaLibrary, useRecordingStorage, useReferences } from '../hooks/data'
import { useCourseStore } from '../stores/courseStore'
import { useScript } from './scripts/useScript'
import { PEDAGOGICAL_TEMPLATE } from './scripts/templates'
import AiDraftPanel from './scripts/AiDraftPanel'
import { listScriptVersions, saveReference, deletePreset } from '../services/repository'
import { emit } from '../services/bus'
import { formatClock, formatMinutes } from './curriculum'
import { LANGUAGES, LESSON_STATUSES, STATUS_LABEL, type Language, type LessonStatus, type ScriptVersion } from '../types/course'
import { openTeleprompterWindow } from '../studio/teleprompter/TeleprompterPage'
import AssetList from '../assets/AssetList'
import { RecordingThumb } from '../library/RecordingThumb'
import { ReferenceForm, ReferenceRow } from '../references/ReferencesPage'
import { SCENE_BY_ID, sceneForFormat } from '../studio/scenes/scenes'

const TABS = ['Lesson Overview', 'Script', 'Anatomy 3D', 'Slides', 'Scientific References', 'Surgical Videos', 'Clinical Cases', 'Recordings', 'Notes'] as const
type Tab = (typeof TABS)[number]

export default function LessonPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { lesson, module, number, prev, next } = useLesson(id)
  const [tab, setTab] = useState<Tab>('Lesson Overview')
  const st = useCourseStore.getState()
  const [recordings] = useRecordingStorage(id)
  const [assets] = useMediaLibrary(id)
  const [presets] = useAnatomyPresets(id ?? '')
  const [refs] = useReferences()
  const [lang, setLang] = useState<Language>('pt-BR')
  const script = useScript(id, lang)
  const [versions, setVersions] = useState<ScriptVersion[] | null>(null)
  const recordedSec = useMemo(() => recordings.filter((r) => r.status === 'complete' || r.status === 'recovered').reduce((s, r) => s + r.duration, 0), [recordings])

  if (!lesson || !module) return <div className="p-8 text-slate-300">Aula não encontrada. <Link className="text-[#D7B77C] underline" to="/studio/course/modules">Ver módulos</Link></div>
  const lessonRefs = refs.filter((r) => r.lessonIds.includes(lesson.id))
  const courseRefs = refs.filter((r) => !r.lessonIds.includes(lesson.id))

  return (
    <div data-testid="lesson-page">
      <PageHeader title={`Aula ${String(number).padStart(2, '0')} · ${lesson.title}`} subtitle={`Módulo ${module.order} · ${module.title} · ${formatMinutes(lesson.plannedDuration)} planejados · ${lesson.format}`}
        actions={<>
          {prev && <Button variant="ghost" onClick={() => navigate(`/studio/course/lesson/${prev.id}`)}>← Anterior</Button>}
          {next && <Button variant="ghost" onClick={() => navigate(`/studio/course/lesson/${next.id}`)}>Próxima →</Button>}
          <Button variant="rec" className="px-4 py-2 tracking-wide" onClick={() => navigate(`/studio?lesson=${lesson.id}`)} data-testid="start-lesson-recording">● START LESSON RECORDING</Button>
        </>} />
      <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.06] px-6 py-3 text-sm">
        <StatusBadge status={lesson.status} />
        <select aria-label="Status" className={inputCls} value={lesson.status} onChange={(e) => st.setStatus(lesson.id, e.target.value as LessonStatus)}>{LESSON_STATUSES.map((s, i) => <option key={s} value={s}>{i + 1}. {STATUS_LABEL[s]}</option>)}</select>
        <span className="text-slate-400">Gravado: <span className="tabular-nums text-slate-200" data-testid="lesson-recorded">{formatClock(recordedSec)}</span> de {lesson.plannedDuration} min · {recordings.length} segmento(s)</span>
        <Progress value={recordedSec / 60 / lesson.plannedDuration} className="w-40" />
      </div>
      <nav className="scroll-thin flex gap-1 overflow-x-auto border-b border-white/[0.06] px-6 py-2" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1 text-sm whitespace-nowrap ${tab === t ? 'bg-[#23354B] text-[#D7B77C]' : 'text-slate-400 hover:bg-white/5'}`}>{t}</button>)}</nav>
      <div className="p-6">
        {tab === 'Lesson Overview' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Informações">
              <div className="grid gap-3">
                <Field label="Título"><input className={inputCls} value={lesson.title} onChange={(e) => st.updateLesson(lesson.id, { title: e.target.value })} /></Field>
                <Field label="Descrição"><textarea className={inputCls} rows={3} value={lesson.description} onChange={(e) => st.updateLesson(lesson.id, { description: e.target.value })} /></Field>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Duração planejada (min)"><input type="number" min={1} className={inputCls} value={lesson.plannedDuration} onChange={(e) => st.updateLesson(lesson.id, { plannedDuration: Math.max(1, Number(e.target.value)) })} /></Field>
                  <Field label="Idioma principal"><select className={inputCls} value={lesson.language} onChange={(e) => st.updateLesson(lesson.id, { language: e.target.value as Language })}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
                  <Field label="Formato"><input className={inputCls} value={lesson.format} onChange={(e) => st.updateLesson(lesson.id, { format: e.target.value })} /></Field>
                </div>
                <div className="text-xs text-slate-400">ID: <span className="font-mono">{lesson.id}</span> · cena padrão: {SCENE_BY_ID[sceneForFormat(lesson.format)].label}</div>
              </div>
            </Card>
            <Card title="Objetivos pedagógicos">
              <ul className="flex flex-col gap-1.5">
                {lesson.objectives.map((o, i) => (
                  <li key={i} className="flex gap-2"><input className={inputCls + ' flex-1'} value={o} onChange={(e) => st.updateLesson(lesson.id, { objectives: lesson.objectives.map((x, j) => (j === i ? e.target.value : x)) })} /><button className="text-xs text-red-300" onClick={() => st.updateLesson(lesson.id, { objectives: lesson.objectives.filter((_, j) => j !== i) })}>Remover</button></li>
                ))}
              </ul>
              <Button variant="ghost" className="mt-2" onClick={() => st.updateLesson(lesson.id, { objectives: [...lesson.objectives, ''] })}>+ Objetivo</Button>
              <p className="mt-3 text-[11px] text-slate-500">Os objetivos e o conteúdo científico são definidos pelo professor; a plataforma não gera conteúdo clínico.</p>
            </Card>
          </div>
        )}
        {tab === 'Script' && (
          <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
            <div className="flex min-w-0 flex-col gap-4">
            <Card title="Roteiro" actions={<>
              <select aria-label="Idioma do roteiro" className={inputCls} value={lang} onChange={(e) => setLang(e.target.value as Language)}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
              <span className="text-[11px] text-slate-500" data-testid="script-state">{script.state === 'saving' ? 'Salvando…' : script.state === 'saved' ? `Salvo · v${script.version}` : script.version ? `v${script.version}` : 'Novo'}</span>
            </>}>
              <textarea aria-label="Roteiro da aula" className="scroll-thin h-[60vh] w-full resize-y rounded-lg border border-white/10 bg-black/30 p-3 font-mono text-sm leading-relaxed outline-none focus:border-[#D7B77C]/50" value={script.content} onChange={(e) => script.update(e.target.value)} placeholder="Escreva o roteiro ou insira o modelo pedagógico…" data-testid="script-editor" />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={() => script.update((script.content ? script.content + '\n\n' : '') + PEDAGOGICAL_TEMPLATE)}>Inserir modelo pedagógico</Button>
                <label className="inline-flex cursor-pointer items-center rounded-lg border border-white/10 px-3 py-1.5 text-sm hover:bg-white/10">Importar TXT<input type="file" accept=".txt,text/plain" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f && f.size < 2_000_000) script.update(await f.text()) }} /></label>
                <Button onClick={() => void script.saveNow(true)}>Salvar versão</Button>
                <Button onClick={() => openTeleprompterWindow(lesson.id)}>Abrir teleprompter</Button>
              </div>
            </Card>
            <AiDraftPanel lesson={lesson} module={module} number={number ?? 0} references={lessonRefs} language={lang} current={script.content}
              apply={async (text) => {
                if (script.content.trim()) await script.saveNow(true)
                script.update(text)
                await script.saveNow(true)
                if (lesson.status === 'not_started') st.setStatus(lesson.id, 'drafting')
              }} />
            </div>
            <Card title="Histórico de versões" actions={<button className="text-xs text-[#D7B77C] underline" onClick={() => void listScriptVersions(lesson.id, lang).then(setVersions)}>Carregar</button>}>
              {versions === null ? <p className="text-xs text-slate-500">Clique em carregar.</p> : !versions.length ? <p className="text-xs text-slate-500">Sem versões salvas.</p> : (
                <ul className="flex flex-col gap-1 text-xs">{versions.map((v) => <li key={v.id} className="flex items-center gap-2"><span className="flex-1">v{v.version} · {new Date(v.savedAt).toLocaleString('pt-BR')}</span><button className="text-[#D7B77C] underline" onClick={() => script.update(v.content)}>Restaurar</button></li>)}</ul>
              )}
            </Card>
          </div>
        )}
        {tab === 'Anatomy 3D' && (
          <Card title="Presets anatômicos">
            {!presets.length ? <Empty>Nenhum preset. No estúdio, ajuste o atlas e use "Salvar vista" no painel Anatomy 3D.</Empty> : (
              <ul className="flex flex-col gap-2">{presets.map((p) => (
                <li key={p.id} className="rounded-lg border border-white/[0.06] bg-[#0B1422]/50 p-3 text-sm">
                  <div className="flex items-center gap-2"><span className="font-medium">{p.name}</span><span className="text-xs text-slate-500">explosão {Math.round(p.explode * 100)}% · {Object.values(p.layers).filter((l) => l?.visible).length} camadas visíveis{p.isolated ? ` · ${p.isolated.length} estruturas isoladas` : ''}</span><button className="ml-auto text-xs text-red-300" onClick={() => void deletePreset(p.id).then(() => emit('presets'))}>Excluir</button></div>
                  {p.notes && <p className="mt-1 text-xs text-slate-400">{p.notes}</p>}
                  {p.missing.length > 0 && <p className="mt-1 text-xs text-amber-200/90">Não disponível no atlas: {p.missing.join(', ')}</p>}
                </li>
              ))}</ul>
            )}
            <div className="mt-3"><Button variant="gold" onClick={() => navigate(`/studio?lesson=${lesson.id}`)}>Abrir no estúdio</Button></div>
            <div className="mt-3"><Pending>Anotações 3D vinculadas às estruturas, vetores RoundBlock e zonas de risco esquemáticas: Fase 2 (exigem definição e revisão do professor).</Pending></div>
          </Card>
        )}
        {tab === 'Slides' && <Card title="Slides e imagens"><p className="mb-3 text-xs text-slate-400">Para PowerPoint, exporte os slides como PNG (Arquivo → Exportar) e importe aqui; cada imagem pode ser exibida no palco. Visualização de PDF por páginas é da Fase 2.</p><AssetList assets={assets} lessonId={lesson.id} moduleId={lesson.moduleId} kinds={['image', 'pdf']} /></Card>}
        {tab === 'Surgical Videos' && <Card title="Vídeos cirúrgicos"><p className="mb-3 text-xs text-slate-400">Os vídeos ficam apenas neste navegador. Nunca os envie ao repositório público.</p><AssetList assets={assets} lessonId={lesson.id} moduleId={lesson.moduleId} kinds={['video']} clinicalDefault /></Card>}
        {tab === 'Clinical Cases' && <Card title="Casos clínicos (fotografias autorizadas)"><AssetList assets={assets.filter((a) => a.clinical)} lessonId={lesson.id} moduleId={lesson.moduleId} kinds={['image', 'pdf', 'video']} clinicalDefault /></Card>}
        {tab === 'Scientific References' && (
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Referências desta aula">
              {!lessonRefs.length ? <Empty>Nenhuma referência associada.</Empty> : <ul className="flex flex-col gap-2">{lessonRefs.map((r) => <ReferenceRow key={r.id} r={r} lessonId={lesson.id} />)}</ul>}
              <div className="mt-4"><ReferenceForm lessonId={lesson.id} /></div>
            </Card>
            <Card title="Associar referência existente">
              <ul className="flex flex-col gap-2">{courseRefs.map((r) => (
                <li key={r.id} className="flex items-center gap-2 rounded-lg bg-[#0B1422]/50 p-2 text-sm"><span className="min-w-0 flex-1 truncate">{r.title}</span><button className="text-xs text-[#D7B77C] underline" onClick={() => void saveReference({ ...r, lessonIds: [...r.lessonIds, lesson.id] }).then(() => emit('references'))}>Associar</button></li>
              ))}</ul>
            </Card>
          </div>
        )}
        {tab === 'Recordings' && (
          <Card title={`Gravações (${recordings.length} segmento(s))`} actions={<Link className="text-xs text-[#D7B77C] underline" to="/studio/library">Biblioteca</Link>}>
            {!recordings.length ? <Empty>Nenhuma gravação. Use START LESSON RECORDING; é possível gravar a aula em vários segmentos.</Empty> : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">{recordings.map((r) => (
                <Link key={r.id} to={`/studio/library?play=${r.id}`} className="flex flex-col gap-1 text-xs"><RecordingThumb rec={r} /><span className="text-slate-200">Segmento {r.segment} · {r.title}</span><span className="text-slate-500">{new Date(r.createdAt).toLocaleString('pt-BR')} · {r.width}×{r.height} · {r.format.toUpperCase()}</span></Link>
              ))}</div>
            )}
          </Card>
        )}
        {tab === 'Notes' && <Card title="Anotações do professor (privadas)"><textarea className="h-64 w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm outline-none" value={lesson.notes} onChange={(e) => st.updateLesson(lesson.id, { notes: e.target.value })} placeholder="Notas de produção, lembretes, pendências…" /></Card>}
      </div>
    </div>
  )
}
