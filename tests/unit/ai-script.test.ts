// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type Anthropic from '@anthropic-ai/sdk'
import { buildSystemPrompt, buildUserPrompt, draftHeader, parseLessonScriptRequest, toLessonScriptRequest, TAGS } from '../../src/ai/lessonScript'
import { handleLessonScriptRequest } from '../../src/ai/proxyHandler'
import { generateLessonScript, DEFAULT_AI } from '../../src/ai/aiClient'
import type { Lesson, Module, ScientificReference } from '../../src/types/course'

const lesson: Lesson = { id: 'l02', moduleId: 'm1', order: 1, title: 'Envelhecimento facial', description: 'Mecanismos do envelhecimento', objectives: ['Compreender as camadas', ''], format: 'Presenter + Anatomy', plannedDuration: 45, language: 'pt-BR', status: 'not_started', notes: 'PACIENTE SIGILOSO: Maria, 54 anos', archived: false, createdAt: '', updatedAt: '' }
const module: Module = { id: 'm1', courseId: 'c', order: 1, title: 'Fundamentos', description: 'Bases anatômicas', plannedDuration: 300 }
const ref = { id: 'r1', lessonIds: ['l02'], title: 'Plastic Surgery Vol. 2', authors: 'Chung', chapter: '6', edition: '4', year: '2019', pages: '', source: '', doi: '', pmid: '', url: 'https://x', notes: 'nota interna', kind: 'published', evidence: 'not_rated', verified: false, createdAt: '' } as ScientificReference
const build = () => toLessonScriptRequest({ course: { title: 'Mastery Face', professor: 'Prof.' }, module, lesson, number: 2, references: [ref], language: 'pt-BR', model: 'claude-opus-5-5', instructions: 'tom direto' })!

describe('lesson script request and prompt', () => {
  it('sends only the lesson plan and reference metadata, never private notes or extra fields', () => {
    const req = build()
    const wire = JSON.stringify(req)
    expect(wire).not.toContain('SIGILOSO')
    expect(wire).not.toContain('nota interna')
    expect(wire).not.toContain('https://x')
    expect(req.lesson.objectives).toEqual(['Compreender as camadas'])
    expect(parseLessonScriptRequest({ ...req, assets: ['blob'], lesson: { ...req.lesson, notes: 'x' } })).toEqual(req)
  })
  it('rejects requests without a title and falls back to the default model', () => {
    expect(parseLessonScriptRequest({ lesson: { title: ' ' } })).toBeNull()
    expect(parseLessonScriptRequest({ model: 'gpt-x', lesson: { title: 'A' } })?.model).toBe('claude-opus-5-5')
  })
  it('asks for the 5-part template, source tags and no invented references', () => {
    const sys = buildSystemPrompt()
    for (const h of ['# INTRODUÇÃO', '# FUNDAMENTAÇÃO CIENTÍFICA', '# DEMONSTRAÇÃO', '# APLICAÇÃO CIRÚRGICA', '# CONCLUSÃO']) expect(sys).toContain(h)
    for (const t of Object.values(TAGS)) expect(sys).toContain(t)
    expect(sys).toMatch(/Nunca invente referências/)
    const user = buildUserPrompt(build())
    expect(user).toContain('Aula 02: Envelhecimento facial')
    expect(user).toContain('- Compreender as camadas')
    expect(user).toContain('Plastic Surgery Vol. 2')
    expect(user).toContain('não conferidos')
    expect(user).toContain('tom direto')
    expect(draftHeader(build(), 'claude-opus-5-5')).toMatch(/RASCUNHO GERADO POR IA.*REVISÃO OBRIGATÓRIA/)
  })
})

function fakeClient(chunks: string[], stop = 'end_turn') {
  const stream = vi.fn((params: Record<string, unknown>) => {
    void params
    const handlers: ((t: string) => void)[] = []
    return {
      on(ev: string, fn: (t: string) => void) { if (ev === 'text') handlers.push(fn); return this },
      async finalMessage() { for (const c of chunks) handlers.forEach((h) => h(c)); return { stop_reason: stop, model: 'claude-opus-5-5' } },
    }
  })
  return { client: { beta: { messages: { stream } } } as unknown as Anthropic, stream }
}
const post = (body: unknown, headers: Record<string, string> = {}) => new Request('https://p.example/api/lesson-script', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://doncelo.github.io', ...headers }, body: JSON.stringify(body) })
const env = { ANTHROPIC_API_KEY: 'sk-ant-test', STUDIO_ACCESS_TOKEN: 'segredo', ALLOWED_ORIGINS: 'https://doncelo.github.io' }

describe('serverless proxy', () => {
  it('requires the access code and validates the body', async () => {
    const { client } = fakeClient([])
    expect((await handleLessonScriptRequest(post(build()), env, () => client)).status).toBe(401)
    expect((await handleLessonScriptRequest(post({ lesson: {} }, { authorization: 'Bearer segredo' }), env, () => client)).status).toBe(400)
    expect((await handleLessonScriptRequest(post(build(), { authorization: 'Bearer x' }), { ...env, ANTHROPIC_API_KEY: '' }, () => client)).status).toBe(500)
  })
  it('streams NDJSON with CORS for the allowed origin and calls Claude with fallbacks', async () => {
    const { client, stream } = fakeClient(['# INTRO', 'DUÇÃO\n'])
    const res = await handleLessonScriptRequest(post(build(), { authorization: 'Bearer segredo' }), env, () => client)
    expect(res.headers.get('access-control-allow-origin')).toBe('https://doncelo.github.io')
    const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l))
    expect(lines).toEqual([{ t: 'text', v: '# INTRO' }, { t: 'text', v: 'DUÇÃO\n' }, { t: 'done', stop: 'end_turn', model: 'claude-opus-5-5' }])
    const params = stream.mock.calls[0][0]
    expect(params).toMatchObject({ model: 'claude-opus-5-5', fallbacks: 'default', betas: ['server-side-fallback-2026-07-01'] })
    expect(JSON.stringify(params)).not.toContain('SIGILOSO')
  })
  it('does not allow other origins', async () => {
    const { client } = fakeClient([])
    const res = await handleLessonScriptRequest(new Request('https://p.example', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }), env, () => client)
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })
  it('the app client reads the proxy stream', async () => {
    const { client } = fakeClient(['Olá ', 'mundo'])
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => handleLessonScriptRequest(new Request(url, init), { ANTHROPIC_API_KEY: 'k' }, () => client))
    let text = ''
    const out = await generateLessonScript(build(), { ...DEFAULT_AI, proxyUrl: 'https://p.example/api/lesson-script' }, (t) => { text += t })
    expect(text).toBe('Olá mundo')
    expect(out).toMatchObject({ stopReason: 'end_turn', refused: false })
    vi.unstubAllGlobals()
  })
})
