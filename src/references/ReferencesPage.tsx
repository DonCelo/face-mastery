import { useState } from 'react'
import { PageHeader } from '../components/Shell'
import { Button, Card, Empty, inputCls, Pending } from '../components/ui'
import { useCourse, useReferences } from '../hooks/data'
import { deleteReference, saveReference } from '../services/repository'
import { emit } from '../services/bus'
import { CONTENT_KIND_LABEL, type ContentKind, type EvidenceLevel, type ScientificReference } from '../types/course'

const EVIDENCE: EvidenceLevel[] = ['not_rated', 'I', 'II', 'III', 'IV', 'V']
const doiUrl = (doi: string) => `https://doi.org/${encodeURIComponent(doi.trim()).replace(/%2F/g, '/')}`
const pubmedUrl = (pmid: string) => `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(pmid.trim())}/`
const safeUrl = (u: string) => (/^https?:\/\//i.test(u.trim()) ? u.trim() : '')

export function ReferenceRow({ r, lessonId }: { r: ScientificReference; lessonId?: string }) {
  const [edit, setEdit] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const { lessons, numbers } = useCourse()
  if (edit) return <li><ReferenceForm initial={r} lessonId={lessonId} onDone={() => setEdit(false)} /></li>
  return (
    <li className="rounded-lg border border-white/[0.06] bg-[#0B1422]/50 p-3 text-sm" data-reference={r.id}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-medium text-slate-100">{r.title}</div>
          <div className="text-xs text-slate-400">{[r.authors, r.source, r.edition && `${r.edition} ed.`, r.year, r.chapter && `cap. ${r.chapter}`, r.pages && `p. ${r.pages}`].filter(Boolean).join(' · ')}</div>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] ${r.verified ? 'bg-emerald-500/15 text-emerald-200' : 'bg-amber-500/15 text-amber-200'}`}>{r.verified ? 'Verificada pelo professor' : 'Pendente de verificação'}</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-400">
        <span>{CONTENT_KIND_LABEL[r.kind]}</span>{r.evidence !== 'not_rated' && <span>· Evidência nível {r.evidence}</span>}
        {r.doi && <a className="text-[#D7B77C] underline" href={doiUrl(r.doi)} target="_blank" rel="noreferrer noopener">DOI {r.doi}</a>}
        {r.pmid && <a className="text-[#D7B77C] underline" href={pubmedUrl(r.pmid)} target="_blank" rel="noreferrer noopener">PubMed {r.pmid}</a>}
        {safeUrl(r.url) && <a className="text-[#D7B77C] underline" href={safeUrl(r.url)} target="_blank" rel="noreferrer noopener">Link</a>}
        {r.lessonIds.length > 0 && <span>· Aulas: {r.lessonIds.map((id) => lessons.find((l) => l.id === id) ? String(numbers[id]).padStart(2, '0') : null).filter(Boolean).join(', ')}</span>}
      </div>
      {r.notes && <p className="mt-1 text-xs text-slate-300">{r.notes}</p>}
      <div className="mt-2 flex gap-3 text-xs">
        <button className="text-slate-300 underline" onClick={() => setEdit(true)}>Editar</button>
        {lessonId && <button className="text-slate-300 underline" onClick={() => void saveReference({ ...r, lessonIds: r.lessonIds.filter((x) => x !== lessonId) }).then(() => emit('references'))}>Desassociar desta aula</button>}
        {confirm ? <button className="text-red-300" onClick={() => void deleteReference(r.id).then(() => emit('references'))}>Confirmar exclusão</button> : <button className="text-red-300" onClick={() => setConfirm(true)}>Excluir</button>}
      </div>
    </li>
  )
}

export function ReferenceForm({ initial, lessonId, onDone }: { initial?: ScientificReference; lessonId?: string; onDone?: () => void }) {
  const blank = { title: '', authors: '', chapter: '', edition: '', year: '', pages: '', source: '', doi: '', pmid: '', url: '', notes: '', kind: 'published' as ContentKind, evidence: 'not_rated' as EvidenceLevel, verified: false }
  const [f, setF] = useState(initial ?? blank)
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const submit = async () => {
    if (!f.title.trim()) return
    await saveReference({ ...f, id: initial?.id, lessonIds: initial?.lessonIds ?? (lessonId ? [lessonId] : []) })
    emit('references'); setF(blank); onDone?.()
  }
  const inp = (k: keyof typeof blank, label: string, w = '') => <label className={`flex flex-col gap-0.5 text-[11px] text-slate-400 ${w}`}>{label}<input className={inputCls} value={String(f[k])} onChange={(e) => set({ [k]: e.target.value } as Partial<typeof f>)} /></label>
  return (
    <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/10 p-3 md:grid-cols-4">
      {inp('title', 'Título *', 'col-span-2 md:col-span-4')}
      {inp('authors', 'Autor(es)', 'col-span-2')}{inp('source', 'Editora / periódico', 'col-span-2')}
      {inp('chapter', 'Capítulo')}{inp('edition', 'Edição')}{inp('year', 'Ano')}{inp('pages', 'Páginas')}
      {inp('doi', 'DOI')}{inp('pmid', 'PMID')}{inp('url', 'URL (https)', 'col-span-2')}
      <label className="col-span-2 flex flex-col gap-0.5 text-[11px] text-slate-400">Natureza do conteúdo<select className={inputCls} value={f.kind} onChange={(e) => set({ kind: e.target.value as ContentKind })}>{Object.entries(CONTENT_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex flex-col gap-0.5 text-[11px] text-slate-400">Nível de evidência<select className={inputCls} value={f.evidence} onChange={(e) => set({ evidence: e.target.value as EvidenceLevel })}>{EVIDENCE.map((x) => <option key={x} value={x}>{x === 'not_rated' ? 'Não classificado' : x}</option>)}</select></label>
      <label className="flex items-end gap-1.5 pb-1.5 text-[11px] text-slate-300"><input type="checkbox" checked={f.verified} onChange={(e) => set({ verified: e.target.checked })} />Conferida na fonte</label>
      <label className="col-span-2 flex flex-col gap-0.5 text-[11px] text-slate-400 md:col-span-4">Comentários do professor<textarea className={inputCls} rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      <div className="col-span-2 flex gap-2 md:col-span-4"><Button variant="gold" onClick={() => void submit()} disabled={!f.title.trim()}>{initial ? 'Salvar' : 'Adicionar referência'}</Button>{onDone && <Button variant="ghost" onClick={onDone}>Cancelar</Button>}</div>
    </div>
  )
}

export default function ReferencesPage() {
  const [refs] = useReferences()
  const [q, setQ] = useState('')
  const shown = refs.filter((r) => `${r.title} ${r.authors} ${r.source} ${r.doi} ${r.pmid}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div data-testid="references-page">
      <PageHeader title="Referências científicas" subtitle="Somente referências verificadas. Não invente citações, páginas ou autores: deixe o campo vazio e marque como pendente." />
      <div className="grid gap-4 p-6 xl:grid-cols-[1fr_420px]">
        <Card title={`Biblioteca (${refs.length})`} actions={<input className={inputCls} placeholder="Pesquisar" value={q} onChange={(e) => setQ(e.target.value)} />}>
          {!shown.length ? <Empty>Nenhuma referência.</Empty> : <ul className="flex flex-col gap-2">{shown.map((r) => <ReferenceRow key={r.id} r={r} />)}</ul>}
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Nova referência"><ReferenceForm /></Card>
          <Pending>Importação de PDFs de artigos com marcações, organização por tema e integração com PubMed/Crossref (APIs oficiais) são da Fase 2. Links DOI e PubMed já abrem as páginas oficiais.</Pending>
        </div>
      </div>
    </div>
  )
}
