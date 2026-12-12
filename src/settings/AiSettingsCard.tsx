import { Button, Card, Field, inputCls } from '../components/ui'
import { aiReady, useAiConfig, type AiMode } from '../ai/aiClient'
import { AI_MODELS } from '../ai/lessonScript'

/** where AI drafts are generated; the key is never part of the built site */
export default function AiSettingsCard() {
  const { config: c, update, forgetKey } = useAiConfig()
  return (
    <Card title="IA para rascunhos de roteiro">
      <div className="grid gap-2 text-sm" data-testid="ai-settings">
        <p className="text-xs text-slate-400">Gera rascunhos das aulas com Claude (Anthropic) no modelo pedagógico de 5 partes. O texto é sempre um rascunho para sua revisão; a IA não cria referências bibliográficas e só recebe o plano da aula, nunca materiais clínicos.</p>
        <Field label="Forma de acesso">
          <select aria-label="Forma de acesso à IA" className={inputCls} value={c.mode} onChange={(e) => update({ mode: e.target.value as AiMode })}>
            <option value="proxy">Servidor seguro (recomendado: a chave fica no servidor)</option>
            <option value="browser">Minha chave neste navegador</option>
          </select>
        </Field>
        {c.mode === 'proxy' ? (
          <>
            <Field label="Endereço do servidor de IA"><input className={inputCls} value={c.proxyUrl} onChange={(e) => update({ proxyUrl: e.target.value.trim() })} placeholder="https://seu-projeto.vercel.app/api/lesson-script" /></Field>
            <Field label="Código de acesso (STUDIO_ACCESS_TOKEN do servidor)"><input type="password" autoComplete="off" className={inputCls} value={c.accessToken} onChange={(e) => update({ accessToken: e.target.value })} /></Field>
          </>
        ) : (
          <>
            <Field label="Chave da API Anthropic"><input type="password" autoComplete="off" className={inputCls} value={c.apiKey} onChange={(e) => update({ apiKey: e.target.value })} placeholder="sk-ant-…" data-testid="ai-api-key" /></Field>
            <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-2 text-[11px] text-amber-100">Atenção: a chave fica salva apenas neste navegador (localStorage) e é enviada diretamente à Anthropic. Qualquer pessoa com acesso a este navegador ou uma extensão maliciosa pode lê-la. Use uma chave exclusiva com limite de gastos baixo, não use em computadores compartilhados e apague-a quando não precisar mais.</p>
          </>
        )}
        <Field label="Modelo padrão"><select className={inputCls} value={c.model} onChange={(e) => update({ model: e.target.value as typeof c.model })}>{AI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
        <div className="flex items-center gap-2 text-xs">
          <span className={aiReady(c) ? 'text-emerald-300' : 'text-slate-400'}>{aiReady(c) ? 'Pronto para gerar rascunhos.' : 'Ainda não configurado.'}</span>
          <Button variant="ghost" className="ml-auto" onClick={forgetKey}>Apagar chave e código</Button>
        </div>
      </div>
    </Card>
  )
}
