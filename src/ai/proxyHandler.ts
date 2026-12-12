import Anthropic from '@anthropic-ai/sdk'
import { parseLessonScriptRequest, streamLessonScript } from './lessonScript.js'

/**
 * Serverless proxy for lesson script drafts. The Anthropic API key lives only in the server environment
 * (ANTHROPIC_API_KEY) and never reaches the browser. The proxy does not accept free prompts: it takes the
 * structured lesson plan, re-validates it with the same whitelist as the app and builds the prompt itself.
 *
 * Environment:
 * - ANTHROPIC_API_KEY (required)
 * - STUDIO_ACCESS_TOKEN (recommended): shared secret the professor types once in Settings; requests without it get 401
 * - ALLOWED_ORIGINS (recommended): comma-separated origins allowed by CORS, e.g. https://doncelo.github.io
 *
 * Response: NDJSON lines {"t":"text","v":"..."} then {"t":"done","stop":"end_turn","model":"..."}
 * or {"t":"error","message":"..."}.
 */
export interface ProxyEnv { ANTHROPIC_API_KEY?: string; STUDIO_ACCESS_TOKEN?: string; ALLOWED_ORIGINS?: string }

const MAX_BODY = 64 * 1024

function corsHeaders(origin: string | null, env: ProxyEnv): Record<string, string> {
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const ok = origin && (allowed.includes('*') || allowed.includes(origin))
  return ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type, authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' } : { Vary: 'Origin' }
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

export async function handleLessonScriptRequest(request: Request, env: ProxyEnv, makeClient: (key: string) => Anthropic = (apiKey) => new Anthropic({ apiKey })): Promise<Response> {
  const cors = corsHeaders(request.headers.get('origin'), env)
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return json(405, { error: 'Método não permitido.' })
  if (!env.ANTHROPIC_API_KEY) return json(500, { error: 'Servidor sem ANTHROPIC_API_KEY configurada.' })
  if (env.STUDIO_ACCESS_TOKEN) {
    const got = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!safeEqual(got, env.STUDIO_ACCESS_TOKEN)) return json(401, { error: 'Código de acesso inválido.' })
  }
  const text = await request.text()
  if (text.length > MAX_BODY) return json(413, { error: 'Pedido grande demais.' })
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return json(400, { error: 'JSON inválido.' }) }
  const req = parseLessonScriptRequest(raw)
  if (!req) return json(400, { error: 'Plano da aula incompleto (título obrigatório).' })

  const client = makeClient(env.ANTHROPIC_API_KEY)
  const enc = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + '\n'))
      try {
        const out = await streamLessonScript(client, req, (v) => send({ t: 'text', v }), request.signal)
        send({ t: 'done', stop: out.stopReason, model: out.model })
      } catch (e) {
        console.error('lesson-script', e)
        const status = e instanceof Anthropic.APIError ? e.status : undefined
        send({ t: 'error', message: status === 429 ? 'Limite de uso da API atingido; tente novamente em instantes.' : status === 401 ? 'A chave da API no servidor foi recusada.' : 'Falha ao gerar o rascunho.' })
      } finally { controller.close() }
    },
  })
  return new Response(body, { status: 200, headers: { ...cors, 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } })
}
