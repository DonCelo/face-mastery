import type Anthropic from '@anthropic-ai/sdk'
import type { Language, Lesson, Module, ScientificReference } from '../types/course.js'

/**
 * AI-assisted lesson script drafts (shared by the browser and the serverless proxy).
 *
 * Safety rules from the course brief, enforced here and not left to the UI:
 * - only the lesson plan (title, description, objectives, format, duration, module, course) and the
 *   bibliographic metadata of references the professor linked to the lesson are sent. Private notes,
 *   clinical cases, photos, videos and any other asset are never part of the request;
 * - the model must not invent references, citations, page numbers, statistics or author names;
 * - every paragraph is tagged so the professor can tell plan-derived content from AI suggestions;
 * - the output is always a draft that requires the professor's review before publication.
 */

export const AI_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (mais capaz, padrão)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (mais rápido e econômico)' },
] as const
export type AiModel = (typeof AI_MODELS)[number]['id']
export const DEFAULT_MODEL: AiModel = 'claude-opus-5-5'
export const isAiModel = (m: unknown): m is AiModel => AI_MODELS.some((x) => x.id === m)

/** paragraph tags the model must use; also shown as a legend in the UI */
export const TAGS = {
  plan: '[PLANO DA AULA]',
  suggestion: '[SUGESTÃO IA]',
  verify: '[VERIFICAR]',
  refNeeded: '[REFERÊNCIA NECESSÁRIA]',
} as const

export interface ReferenceMeta {
  title: string
  authors: string
  chapter: string
  edition: string
  year: string
  pages: string
  verified: boolean
}

/** everything the model receives. Built with `toLessonScriptRequest`, validated with `parseLessonScriptRequest`. */
export interface LessonScriptRequest {
  language: Language
  model: AiModel
  course: { title: string; professor: string }
  module: { order: number; title: string; description: string }
  lesson: { number: number; title: string; description: string; objectives: string[]; format: string; plannedDuration: number }
  references: ReferenceMeta[]
  /** optional guidance typed by the professor (didactic focus, tone); no patient data */
  instructions: string
}

const LIMITS = { short: 300, long: 4000, objectives: 20, references: 20 }
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')

/** strict whitelist: anything not listed here (notes, assets, ids, blobs) is dropped */
export function parseLessonScriptRequest(raw: unknown): LessonScriptRequest | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const c = (r.course ?? {}) as Record<string, unknown>
  const m = (r.module ?? {}) as Record<string, unknown>
  const l = (r.lesson ?? {}) as Record<string, unknown>
  const language = r.language === 'en' || r.language === 'es' ? r.language : 'pt-BR'
  const title = clip(l.title, LIMITS.short).trim()
  if (!title) return null
  return {
    language,
    model: isAiModel(r.model) ? r.model : DEFAULT_MODEL,
    course: { title: clip(c.title, LIMITS.short), professor: clip(c.professor, LIMITS.short) },
    module: { order: Number(m.order) || 0, title: clip(m.title, LIMITS.short), description: clip(m.description, LIMITS.long) },
    lesson: {
      number: Number(l.number) || 0,
      title,
      description: clip(l.description, LIMITS.long),
      objectives: (Array.isArray(l.objectives) ? l.objectives : []).slice(0, LIMITS.objectives).map((o) => clip(o, LIMITS.short)).filter((o) => o.trim()),
      format: clip(l.format, LIMITS.short),
      plannedDuration: Math.min(240, Math.max(1, Number(l.plannedDuration) || 30)),
    },
    references: (Array.isArray(r.references) ? r.references : []).slice(0, LIMITS.references).map((x) => {
      const o = (x ?? {}) as Record<string, unknown>
      return { title: clip(o.title, LIMITS.short), authors: clip(o.authors, LIMITS.short), chapter: clip(o.chapter, LIMITS.short), edition: clip(o.edition, 40), year: clip(o.year, 10), pages: clip(o.pages, 40), verified: o.verified === true }
    }).filter((x) => x.title.trim()),
    instructions: clip(r.instructions, 1500),
  }
}

/** builds the request from the lesson plan only: notes, assets and clinical material are never included */
export function toLessonScriptRequest(a: { course: { title: string; professor: string }; module: Module; lesson: Lesson; number: number; references: ScientificReference[]; language: Language; model: string; instructions: string }): LessonScriptRequest | null {
  return parseLessonScriptRequest({
    language: a.language,
    model: a.model,
    course: { title: a.course.title, professor: a.course.professor },
    module: { order: a.module.order, title: a.module.title, description: a.module.description },
    lesson: { number: a.number, title: a.lesson.title, description: a.lesson.description, objectives: a.lesson.objectives, format: a.lesson.format, plannedDuration: a.lesson.plannedDuration },
    references: a.references.map((r) => ({ title: r.title, authors: r.authors, chapter: r.chapter, edition: r.edition, year: r.year, pages: r.pages, verified: r.verified })),
    instructions: a.instructions,
  })
}

const LANG_NAME: Record<Language, string> = { 'pt-BR': 'português do Brasil', en: 'inglês (English)', es: 'espanhol (Español)' }

export function buildSystemPrompt(): string {
  return `Você é um assistente de redação didática que ajuda um cirurgião plástico e professor universitário a preparar o roteiro falado de uma videoaula para médicos, no curso de facelift de plano profundo. O texto será lido em um teleprompter pelo professor e revisado por ele antes de qualquer gravação ou publicação. Você escreve um rascunho; quem decide o conteúdo científico é o professor.

Estrutura obrigatória, exatamente com estes cinco títulos de primeiro nível e nesta ordem:
# INTRODUÇÃO (apresentação do tema, relevância clínica, objetivos de aprendizagem)
# FUNDAMENTAÇÃO CIENTÍFICA (anatomia, fisiologia, conceitos essenciais)
# DEMONSTRAÇÃO (o que mostrar no atlas 3D, nas ilustrações e nos vídeos, com marcações de cena)
# APLICAÇÃO CIRÚRGICA (relação com a técnica e a prática cirúrgica, limitações e segurança)
# CONCLUSÃO (pontos principais, mensagens essenciais, preparação para a próxima aula)
Use subtítulos "## " dentro de cada parte. Escreva em frases curtas e naturais para leitura em voz alta. Ajuste o tamanho à duração planejada (aproximadamente 120 a 130 palavras faladas por minuto).

Marcação obrigatória de origem, no início de cada parágrafo ou item:
- ${TAGS.plan} quando o trecho apenas reformula o título, a descrição ou os objetivos informados no plano da aula;
- ${TAGS.suggestion} para qualquer conteúdo que você acrescentou (explicações, exemplos, transições, analogias);
- acrescente ${TAGS.verify} logo após uma afirmação anatômica, fisiológica, numérica ou clínica específica que o professor precisa conferir;
- acrescente ${TAGS.refNeeded} onde uma afirmação precisaria de fonte bibliográfica.

Regras de integridade, sem exceção:
- Nunca invente referências, citações, autores, anos, títulos, DOIs, números de página, estatísticas, percentuais ou resultados de estudos. Não cite nenhuma fonte por nome.
- As referências fornecidas são apenas metadados que o professor associou à aula; você não conhece o conteúdo delas. Não atribua a elas nenhuma afirmação. Você pode sugerir "${TAGS.refNeeded} (conferir em: <título fornecido>)" quando for natural.
- Não descreva pacientes, casos clínicos ou resultados de pacientes. Na demonstração, indique apenas onde o professor pode inserir material autorizado, como "[INSERIR: vídeo cirúrgico autorizado pelo professor]".
- A técnica autoral do professor (RoundBlock SMAS-Pexia®) é conteúdo dele: não descreva seus passos; deixe "[CONTEÚDO AUTORAL DO PROFESSOR]" onde ele deve explicar a técnica.
- Na dúvida entre ser específico e ser correto, seja geral e marque ${TAGS.verify}.
- Não use travessões (—); use vírgulas, dois-pontos ou frases separadas.

Responda somente com o roteiro, sem comentários antes ou depois.`
}

export function buildUserPrompt(req: LessonScriptRequest): string {
  const { course, module: mod, lesson, references } = req
  const lines = [
    `Idioma do roteiro: ${LANG_NAME[req.language]}.`,
    '',
    'PLANO DA AULA (fornecido pelo professor):',
    `Curso: ${course.title}${course.professor ? ` · Professor: ${course.professor}` : ''}`,
    `Módulo ${mod.order}: ${mod.title}`,
    mod.description ? `Descrição do módulo: ${mod.description}` : null,
    `Aula ${String(lesson.number).padStart(2, '0')}: ${lesson.title}`,
    lesson.description ? `Descrição da aula: ${lesson.description}` : null,
    `Formato: ${lesson.format || 'não informado'} · Duração planejada: ${lesson.plannedDuration} minutos`,
    lesson.objectives.length ? `Objetivos de aprendizagem:\n${lesson.objectives.map((o) => `- ${o}`).join('\n')}` : 'Objetivos de aprendizagem: não informados (sugira objetivos e marque-os como sugestão).',
    '',
    references.length
      ? `REFERÊNCIAS ASSOCIADAS PELO PROFESSOR (somente metadados; você não conhece o conteúdo):\n${references.map((r) => `- ${[r.title, r.authors, r.chapter && `cap. ${r.chapter}`, r.edition && `${r.edition} ed.`, r.year, r.pages && `p. ${r.pages}`].filter(Boolean).join(' · ')}${r.verified ? '' : ' (dados ainda não conferidos pelo professor)'}`).join('\n')}`
      : 'REFERÊNCIAS: nenhuma associada. Não cite fontes; use as marcações de referência necessária.',
    req.instructions.trim() ? `\nORIENTAÇÕES DO PROFESSOR PARA ESTE RASCUNHO:\n${req.instructions.trim()}` : null,
    '',
    'Escreva agora o rascunho do roteiro falado seguindo a estrutura e as regras.',
  ]
  return lines.filter((l): l is string => l !== null).join('\n')
}

/** prepended by the app (never by the model), so the draft status can't be lost */
export function draftHeader(req: LessonScriptRequest, model: string, date = new Date()): string {
  return [
    `AULA ${String(req.lesson.number).padStart(2, '0')} · ${req.lesson.title.toUpperCase()}`,
    `RASCUNHO GERADO POR IA (${model}, ${date.toLocaleDateString('pt-BR')}): REVISÃO OBRIGATÓRIA DO PROFESSOR ANTES DE GRAVAR OU PUBLICAR.`,
    `Legenda: ${TAGS.plan} vem do plano da aula · ${TAGS.suggestion} texto sugerido pela IA · ${TAGS.verify} conferir · ${TAGS.refNeeded} associar fonte. Nenhuma referência foi gerada pela IA.`,
    '',
  ].join('\n')
}

export type StreamOutcome = { stopReason: string | null; model: string; refused: boolean }

/**
 * Streams a draft. Thinking is adaptive (always on for Opus 5.5) and refusals fall back server-side,
 * because medical anatomy text can occasionally trip a safety classifier.
 */
export async function streamLessonScript(client: Anthropic, req: LessonScriptRequest, onText: (delta: string) => void, signal?: AbortSignal): Promise<StreamOutcome> {
  const stream = client.beta.messages.stream({
    model: req.model,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'high' },
    system: buildSystemPrompt(),
    messages: [{ role: 'user', content: buildUserPrompt(req) }],
  }, { signal })
  stream.on('text', (t) => onText(t))
  const msg = await stream.finalMessage()
  return { stopReason: msg.stop_reason, model: msg.model, refused: msg.stop_reason === 'refusal' }
}
