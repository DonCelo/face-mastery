/**
 * Vercel Function: POST /api/lesson-script (see src/ai/proxyHandler.ts and docs/ai-scripts.md).
 * Set ANTHROPIC_API_KEY, STUDIO_ACCESS_TOKEN and ALLOWED_ORIGINS in the Vercel project settings.
 */
import { handleLessonScriptRequest } from '../src/ai/proxyHandler.js'

const env = () => ({ ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, STUDIO_ACCESS_TOKEN: process.env.STUDIO_ACCESS_TOKEN, ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS })
export function POST(request: Request) { return handleLessonScriptRequest(request, env()) }
export function OPTIONS(request: Request) { return handleLessonScriptRequest(request, env()) }
