import { create } from 'zustand'
import { DEFAULT_MODEL, isAiModel, streamLessonScript, type AiModel, type LessonScriptRequest, type StreamOutcome } from './lessonScript'

/**
 * How the static app reaches Claude without shipping a key in the bundle:
 * - 'proxy' (recommended): POST to a serverless function that holds ANTHROPIC_API_KEY (api/lesson-script.ts).
 * - 'browser': the professor's own key, typed in Settings and kept only in this browser's localStorage.
 *   Anyone with access to this browser profile can read it; use a key with a low spending limit.
 * Stored under its own key, separate from the studio settings, so a settings export never carries it.
 */
export type AiMode = 'proxy' | 'browser'
export interface AiConfig { mode: AiMode; proxyUrl: string; accessToken: string; apiKey: string; model: AiModel }

const KEY = 'mastery-face:ai'
const envProxy = (import.meta.env?.VITE_AI_PROXY_URL as string | undefined) ?? ''
export const DEFAULT_AI: AiConfig = { mode: 'proxy', proxyUrl: envProxy, accessToken: '', apiKey: '', model: DEFAULT_MODEL }

function load(): AiConfig {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    if (!raw) return DEFAULT_AI
    const s = JSON.parse(raw) as Partial<AiConfig>
    return { ...DEFAULT_AI, ...s, mode: s.mode === 'browser' ? 'browser' : 'proxy', model: isAiModel(s.model) ? s.model : DEFAULT_MODEL, proxyUrl: s.proxyUrl || envProxy }
  } catch { return DEFAULT_AI }
}

interface AiState { config: AiConfig; update: (p: Partial<AiConfig>) => void; forgetKey: () => void }
export const useAiConfig = create<AiState>((set, get) => ({
  config: load(),
  update(p) {
    const config = { ...get().config, ...p }
    set({ config })
    try { localStorage.setItem(KEY, JSON.stringify(config)) } catch (e) { console.warn('ai config not saved', e) }
  },
  forgetKey() { get().update({ apiKey: '', accessToken: '' }) },
}))

export const aiReady = (c: AiConfig) => (c.mode === 'proxy' ? /^https?:\/\//.test(c.proxyUrl) || c.proxyUrl.startsWith('/') : c.apiKey.trim().length > 10)

export async function generateLessonScript(req: LessonScriptRequest, cfg: AiConfig, onText: (t: string) => void, signal?: AbortSignal): Promise<StreamOutcome> {
  if (cfg.mode === 'browser') {
    const { default: Anthropic } = await import('@anthropic-ai/sdk')
    const client = new Anthropic({ apiKey: cfg.apiKey.trim(), dangerouslyAllowBrowser: true })
    try { return await streamLessonScript(client, req, onText, signal) } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error('Chave da API recusada. Confira em Configurações.')
      if (e instanceof Anthropic.RateLimitError) throw new Error('Limite de uso da API atingido; tente novamente em instantes.')
      if (e instanceof Anthropic.APIUserAbortError) throw new Error('Geração cancelada.')
      throw e
    }
  }
  const res = await fetch(cfg.proxyUrl, {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', ...(cfg.accessToken ? { authorization: `Bearer ${cfg.accessToken}` } : {}) },
    body: JSON.stringify(req),
  })
  if (!res.ok || !res.body) {
    const msg = await res.json().then((j: { error?: string }) => j.error).catch(() => undefined)
    throw new Error(msg ?? `Servidor de IA respondeu ${res.status}.`)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  let outcome: StreamOutcome | null = null
  for (;;) {
    const { value, done } = await reader.read()
    if (value) buf += value
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1)
      if (!line) continue
      const ev = JSON.parse(line) as { t: string; v?: string; stop?: string | null; model?: string; message?: string }
      if (ev.t === 'text' && ev.v) onText(ev.v)
      else if (ev.t === 'error') throw new Error(ev.message ?? 'Falha ao gerar o rascunho.')
      else if (ev.t === 'done') outcome = { stopReason: ev.stop ?? null, model: ev.model ?? req.model, refused: ev.stop === 'refusal' }
    }
    if (done) break
  }
  if (!outcome) throw new Error('A conexão com o servidor de IA foi interrompida.')
  return outcome
}
