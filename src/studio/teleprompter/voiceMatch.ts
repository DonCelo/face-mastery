/**
 * Voice-following teleprompter: aligns what the speech recognizer heard with the script.
 * Pure functions so the matching can be unit-tested without a microphone.
 */

export interface ScriptWord { norm: string; line: number }

/** lower-case, strip accents and punctuation ("Músculo," → "musculo") */
export function normalizeWord(w: string): string {
  return w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
}

/** splits a line into display tokens (words with their trailing punctuation/space kept for rendering) */
export function splitLineTokens(line: string): string[] {
  return line.match(/\S+\s*|\s+/g) ?? []
}

/** every speakable word of the script, in order, with its line number */
export function buildScriptIndex(text: string): ScriptWord[] {
  const out: ScriptWord[] = []
  text.split('\n').forEach((line, i) => {
    for (const tok of splitLineTokens(line)) {
      const norm = normalizeWord(tok)
      if (norm) out.push({ norm, line: i })
    }
  })
  return out
}

export function tokenizeSpeech(transcript: string): string[] {
  return transcript.split(/\s+/).map(normalizeWord).filter(Boolean)
}

function editDistanceAtMost1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0, j = 0, edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++edits > 1) return false
    if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else { i++; j++ }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}

/** tolerant word comparison: recognizers often drop accents, plurals or a letter */
export function wordsMatch(spoken: string, script: string): boolean {
  if (spoken === script) return true
  if (spoken.length >= 4 && script.length >= 4 && (spoken.startsWith(script) || script.startsWith(spoken))) return true
  return spoken.length >= 5 && script.length >= 5 && editDistanceAtMost1(spoken, script)
}

const TAIL = 6
const BEHIND = 4
const AHEAD = 40

/**
 * Given the index of the next word to be read (`cursor`) and the most recent spoken words,
 * returns the new cursor. Only moves forward, and only on a confident match, so a repeated
 * common word ("de", "a") cannot make the prompter jump.
 */
export function advanceCursor(words: ScriptWord[], cursor: number, spoken: string[]): number {
  const tail = spoken.slice(-TAIL)
  if (!tail.length || !words.length) return cursor
  let best = -1, bestScore = 0
  const from = Math.max(0, cursor - BEHIND)
  const to = Math.min(words.length - 1, cursor + AHEAD)
  for (let p = from; p <= to; p++) {
    // align the spoken tail so that its last word sits on script word p; allow one skipped word on either side
    let score = 0, si = tail.length - 1, wi = p, skips = 0
    while (si >= 0 && wi >= 0 && wi > p - TAIL - 2) {
      if (wordsMatch(tail[si], words[wi].norm)) { score += words[wi].norm.length > 2 ? 1 : 0.5; si--; wi-- }
      else if (skips < 2 && wi > 0 && wordsMatch(tail[si], words[wi - 1].norm)) { skips++; wi-- }
      else if (skips < 2 && si > 0 && wordsMatch(tail[si - 1], words[wi].norm)) { skips++; si-- }
      else break
    }
    if (si === tail.length - 1) continue // last spoken word must match p itself
    const adjusted = score - Math.max(0, p - cursor) * 0.03
    if (adjusted > bestScore + 1e-9) { bestScore = adjusted; best = p }
  }
  if (best < 0) return cursor
  // a single short match is too weak unless it is the very next word
  const strongEnough = bestScore >= 1.5 || (best <= cursor + 1 && bestScore >= 0.9 && words[best].norm.length >= 3)
  return strongEnough ? Math.max(cursor, best + 1) : cursor
}

/** first word index of a line (or the next line with words), used when the speaker scrolls by hand */
export function firstWordOfLine(words: ScriptWord[], line: number): number {
  const i = words.findIndex((w) => w.line >= line)
  return i < 0 ? words.length : i
}
