import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import Teleprompter from './Teleprompter'
import { useCourse } from '../../hooks/data'
import { useScript } from '../../course/scripts/useScript'
import { LANGUAGES, type Language } from '../../types/course'
import { inputCls } from '../../components/ui'
import { Logo } from '../../components/Shell'
import { toast } from '../../components/toast'

export function openTeleprompterWindow(lessonId?: string) {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const url = `${base}/studio/teleprompter?window=1${lessonId ? `&lesson=${encodeURIComponent(lessonId)}` : ''}`
  return window.open(url, 'mastery-face-teleprompter', 'popup,width=900,height=640')
}

export default function TeleprompterPage() {
  const [params, setParams] = useSearchParams()
  const { lessons, numbers } = useCourse()
  const lessonId = params.get('lesson') ?? lessons[0]?.id
  const [lang, setLang] = useState<Language>('pt-BR')
  const windowMode = params.get('window') === '1'
  const { content, update, saveNow, state, version } = useScript(lessonId, lang)
  const [editing, setEditing] = useState(!windowMode)
  const lesson = lessons.find((l) => l.id === lessonId)

  const importTxt = async (f: File | undefined) => {
    if (!f) return
    if (!/\.txt$/i.test(f.name) || f.size > 2_000_000) { toast('Importe um arquivo .txt de até 2 MB.', 'error'); return }
    update(await f.text())
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0B1422] text-slate-100">
      <header className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2">
        {!windowMode && <Logo compact />}
        <span className="text-xs font-semibold tracking-wider text-[#D7B77C] uppercase">Teleprompter privado</span>
        <select aria-label="Aula" className={inputCls} value={lessonId} onChange={(e) => setParams((p) => { p.set('lesson', e.target.value); return p })}>
          {lessons.map((l) => <option key={l.id} value={l.id}>Aula {String(numbers[l.id]).padStart(2, '0')} · {l.title}</option>)}
        </select>
        <select aria-label="Idioma do roteiro" className={inputCls} value={lang} onChange={(e) => setLang(e.target.value as Language)}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
        <button className="rounded border border-white/15 px-2 py-1 text-xs" onClick={() => setEditing((v) => !v)}>{editing ? 'Ocultar editor' : 'Editar roteiro'}</button>
        {!windowMode && <button className="rounded border border-white/15 px-2 py-1 text-xs" onClick={() => openTeleprompterWindow(lessonId)}>Abrir em janela independente</button>}
        <span className="ml-auto text-[11px] text-slate-500" data-testid="script-save-state">{state === 'saving' ? 'Salvando…' : state === 'saved' ? `Salvo automaticamente · v${version}` : state === 'error' ? 'Erro ao salvar' : version ? `v${version}` : ''}</span>
        {!windowMode && lesson && <Link className="text-xs text-[#D7B77C] underline" to={`/studio/course/lesson/${lesson.id}`}>Abrir aula</Link>}
      </header>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        {editing && (
          <div className="flex w-[42%] min-w-0 flex-col gap-2 border-r border-white/10 p-3 max-md:h-1/2 max-md:w-full">
            <div className="flex flex-wrap gap-2 text-xs">
              <label className="cursor-pointer rounded border border-white/15 px-2 py-1">Importar TXT<input type="file" accept=".txt,text/plain" className="hidden" onChange={(e) => void importTxt(e.target.files?.[0])} /></label>
              <button className="rounded border border-white/15 px-2 py-1" onClick={() => void saveNow(true)}>Salvar versão</button>
            </div>
            <textarea aria-label="Roteiro" className="scroll-thin min-h-0 flex-1 resize-none rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-sm leading-relaxed text-slate-100 outline-none focus:border-[#D7B77C]/50" value={content} onChange={(e) => update(e.target.value)} placeholder="Cole ou escreva o roteiro da aula…" />
          </div>
        )}
        <div className="min-h-0 min-w-0 flex-1"><Teleprompter text={content || '(roteiro vazio)'} lang={lang} /></div>
      </div>
    </div>
  )
}
