import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, inputCls } from '../../components/ui'
import { toast } from '../../components/toast'
import { aiReady, generateLessonScript, useAiConfig } from '../../ai/aiClient'
import { AI_MODELS, draftHeader, TAGS, toLessonScriptRequest } from '../../ai/lessonScript'
import { useCourseStore } from '../../stores/courseStore'
import type { Language, Lesson, Module, ScientificReference } from '../../types/course'

interface Props {
  lesson: Lesson
  module: Module
  number: number
  references: ScientificReference[]
  language: Language
  current: string
  /** writes into the lesson script (and so into the teleprompter); `snapshot` keeps the previous text in history */
  apply: (text: string) => Promise<void>
}

export default function AiDraftPanel({ lesson, module, number, references, language, current, apply }: Props) {
  const { config, update } = useAiConfig()
  const course = useCourseStore((s) => s.curriculum.course)
  const [instructions, setInstructions] = useState('')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)
  const ready = aiReady(config)

  const run = async () => {
    const req = toLessonScriptRequest({ course, module, lesson, number, references, language, model: config.model, instructions })
    if (!req) { setError('A aula precisa de um título.'); return }
    setError(''); setBusy(true)
    const ctrl = new AbortController(); abort.current = ctrl
    let body = ''
    setDraft('')
    try {
      const out = await generateLessonScript(req, config, (t) => { body += t; setDraft(body) }, ctrl.signal)
      if (out.refused && !body.trim()) { setError('O modelo recusou este pedido. Reformule as orientações e tente novamente.'); setDraft(''); return }
      const note = out.stopReason === 'max_tokens' ? '\n\n[RASCUNHO INCOMPLETO: limite de tamanho atingido]\n' : out.refused ? '\n\n[RASCUNHO INTERROMPIDO PELO FILTRO DE SEGURANÇA]\n' : ''
      setDraft(draftHeader(req, out.model) + '\n' + body.trim() + note + '\n')
    } catch (e) {
      if (ctrl.signal.aborted) { setError('Geração cancelada.'); setDraft(''); return }
      setError(e instanceof Error ? e.message : 'Falha ao gerar o rascunho.')
    } finally { setBusy(false); abort.current = null }
  }

  const insert = async (how: 'replace' | 'append') => {
    await apply(how === 'replace' || !current.trim() ? draft : current.trimEnd() + '\n\n' + draft)
    toast(how === 'replace' ? 'Rascunho inserido. O texto anterior ficou no histórico de versões.' : 'Rascunho adicionado ao final do roteiro.', 'success')
    setDraft('')
  }

  return (
    <Card title="Rascunho com IA" actions={<span className="rounded bg-amber-400/15 px-2 py-0.5 text-[10px] tracking-wide text-amber-200">RASCUNHO · REVISÃO OBRIGATÓRIA</span>}>
      <div data-testid="ai-draft-panel" className="flex flex-col gap-2 text-sm">
        <p className="text-[12px] text-slate-400">A IA recebe apenas o plano desta aula (título, descrição, objetivos, formato, duração e módulo) e os dados bibliográficos das referências associadas. Notas privadas, casos clínicos, fotos e vídeos nunca são enviados. Não cole dados de pacientes nas orientações.</p>
        {!ready ? (
          <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-2 text-[12px] text-amber-100" data-testid="ai-not-configured">Configure o acesso à IA em <Link className="text-[#D7B77C] underline" to="/studio/settings">Configurações</Link> (servidor seguro ou chave própria).</p>
        ) : (
          <>
            <label className="text-[12px] text-slate-400">Orientações para este rascunho (opcional)
              <textarea className={inputCls + ' mt-1 w-full'} rows={2} maxLength={1500} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Ex.: enfatizar a relação entre camadas e planos de dissecção; tom mais direto" data-testid="ai-instructions" />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Modelo de IA" className={inputCls} value={config.model} onChange={(e) => update({ model: e.target.value as typeof config.model })}>{AI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
              {busy ? <Button variant="danger" onClick={() => abort.current?.abort()}>Cancelar</Button> : <Button variant="gold" onClick={() => void run()} data-testid="ai-generate">Gerar rascunho com IA</Button>}
              {busy && <span className="text-[12px] text-slate-400" data-testid="ai-busy">Gerando… ({draft.length} caracteres)</span>}
            </div>
          </>
        )}
        {error && <p className="text-[12px] text-red-300" role="alert" data-testid="ai-error">{error}</p>}
        {draft && (
          <>
            <textarea aria-label="Rascunho gerado pela IA" readOnly={busy} className="scroll-thin h-72 w-full resize-y rounded-lg border border-amber-300/20 bg-black/30 p-3 font-mono text-xs leading-relaxed outline-none" value={draft} onChange={(e) => setDraft(e.target.value)} data-testid="ai-draft" />
            <p className="text-[11px] text-slate-500">Legenda: {TAGS.plan} do plano da aula · {TAGS.suggestion} sugerido pela IA · {TAGS.verify} conferir · {TAGS.refNeeded} associar fonte. Você pode editar aqui antes de inserir.</p>
            {!busy && (
              <div className="flex flex-wrap gap-2">
                <Button variant="gold" onClick={() => void insert('replace')} data-testid="ai-insert-replace">Inserir no roteiro e teleprompter</Button>
                <Button onClick={() => void insert('append')} data-testid="ai-insert-append">Adicionar ao final do roteiro</Button>
                <Button variant="ghost" onClick={() => setDraft('')}>Descartar</Button>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  )
}
