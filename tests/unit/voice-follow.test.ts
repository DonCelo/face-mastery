import { describe, expect, it } from 'vitest'
import { advanceCursor, buildScriptIndex, firstWordOfLine, normalizeWord, tokenizeSpeech, wordsMatch } from '../../src/studio/teleprompter/voiceMatch'

const SCRIPT = `Olá, sejam bem-vindos à aula de anatomia facial.
Hoje vamos estudar o músculo orbicular dos olhos e a sua relação com o nervo facial.

O orbicular tem uma porção palpebral e uma porção orbital.`

/** feeds speech in chunks, like the recognizer does, returning the cursor after each */
function read(text: string, chunks: string[]) {
  const words = buildScriptIndex(text)
  let cursor = 0
  const heard: string[] = []
  const out: number[] = []
  for (const c of chunks) { heard.push(...tokenizeSpeech(c)); cursor = advanceCursor(words, cursor, heard); out.push(cursor) }
  return { words, cursor, out }
}

describe('voice-following teleprompter matching', () => {
  it('normalizes accents and punctuation', () => {
    expect(normalizeWord('Músculo,')).toBe('musculo')
    expect(normalizeWord('à')).toBe('a')
    expect(tokenizeSpeech('Olá  sejam bem-vindos')).toEqual(['ola', 'sejam', 'bemvindos'])
  })

  it('indexes words with their line numbers', () => {
    const w = buildScriptIndex(SCRIPT)
    expect(w[0]).toEqual({ norm: 'ola', line: 0 })
    expect(firstWordOfLine(w, 1)).toBe(8)
    expect(w[firstWordOfLine(w, 2)].line).toBe(3) // blank line 2 skips to line 3
  })

  it('tolerates small recognition differences', () => {
    expect(wordsMatch('orbiculares', 'orbicular')).toBe(true)
    expect(wordsMatch('palpebal', 'palpebral')).toBe(true)
    expect(wordsMatch('de', 'do')).toBe(false)
  })

  it('advances as the script is read', () => {
    const { words, out } = read(SCRIPT, ['olá sejam bem-vindos', 'à aula de anatomia facial', 'hoje vamos estudar o músculo'])
    expect(out[0]).toBe(3)
    expect(out[1]).toBe(8)
    expect(words[out[2] - 1].norm).toBe('musculo')
  })

  it('follows across a skipped or misheard word', () => {
    const { words, cursor } = read(SCRIPT, ['olá sejam bem-vindos à aula de anatomia facial', 'hoje vamos estudar o músculo orbicular dos olhos e a sua relação', 'com o nervo facial', 'o orbicular tem uma porção palpebral'])
    expect(words[cursor - 1].norm).toBe('palpebral')
  })

  it('does not jump on a lone common word', () => {
    const words = buildScriptIndex(SCRIPT)
    expect(advanceCursor(words, 0, ['de'])).toBe(0)
    expect(advanceCursor(words, 0, ['e', 'a'])).toBe(0)
  })

  it('never moves backwards and ignores off-script talk', () => {
    const words = buildScriptIndex(SCRIPT)
    expect(advanceCursor(words, 20, tokenizeSpeech('olá sejam bem-vindos'))).toBe(20)
    expect(advanceCursor(words, 5, tokenizeSpeech('desculpa vou repetir isso'))).toBe(5)
  })

  it('catches up when the speaker skips a sentence ahead', () => {
    const words = buildScriptIndex(SCRIPT)
    const c = advanceCursor(words, 0, tokenizeSpeech('hoje vamos estudar o músculo orbicular'))
    expect(words[c - 1].norm).toBe('orbicular')
  })
})
