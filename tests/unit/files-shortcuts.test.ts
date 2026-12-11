import { describe, expect, it } from 'vitest'
import { validateFile, sanitizeSvg } from '../../src/services/fileValidation'
import { comboFromEvent, isTypingTarget } from '../../src/hooks/useShortcuts'
import { mediaErrorMessage } from '../../src/services/mediaCaps'

const file = (bytes: number[] | string, name: string, type: string) => new File([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], name, { type })

describe('material import validation', () => {
  it('accepts a real PNG', async () => { expect((await validateFile(file([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0], 'a.png', 'image/png'))).ok).toBe(true) })
  it('rejects disallowed extensions', async () => { const r = await validateFile(file('MZ', 'virus.exe', 'application/octet-stream')); expect(r.ok).toBe(false) })
  it('rejects content that does not match the declared format', async () => { const r = await validateFile(file('not a pdf', 'x.pdf', 'application/pdf')); expect(r).toMatchObject({ ok: false }) })
  it('rejects empty files', async () => { expect((await validateFile(file([], 'e.txt', 'text/plain'))).ok).toBe(false) })
  it('sanitises SVG (scripts, handlers, external refs removed)', () => {
    const out = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><image href="https://evil.example/x.png"/><a href="javascript:alert(3)"><rect width="1" height="1"/></a></svg>')!
    expect(out).not.toMatch(/onload|<script|evil\.example|javascript:/)
    expect(out).toContain('<rect')
    expect(sanitizeSvg('<html></html>')).toBeNull()
  })
})

describe('keyboard shortcuts', () => {
  const ev = (o: Partial<KeyboardEvent>) => ({ key: '', code: '', altKey: false, shiftKey: false, ctrlKey: false, metaKey: false, ...o }) as KeyboardEvent
  it('builds combos from physical keys (Alt+R works on macOS)', () => {
    expect(comboFromEvent(ev({ key: '®', code: 'KeyR', altKey: true }), true)).toBe('Alt+R')
    expect(comboFromEvent(ev({ key: 'z', code: 'KeyZ', metaKey: true, shiftKey: true }), true)).toBe('Mod+Shift+Z')
    expect(comboFromEvent(ev({ key: 'z', code: 'KeyZ', ctrlKey: true }), false)).toBe('Mod+Z')
    expect(comboFromEvent(ev({ key: 'ArrowRight', code: 'ArrowRight', altKey: true }), false)).toBe('Alt+ArrowRight')
  })
  it('is disabled while typing in text fields', () => {
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true)
    expect(isTypingTarget(document.createElement('input'))).toBe(true)
    expect(isTypingTarget(document.createElement('div'))).toBe(false)
  })
})

describe('device error handling', () => {
  it('explains denied permissions, missing and busy devices', () => {
    expect(mediaErrorMessage({ name: 'NotAllowedError' }, 'câmera')).toMatch(/Permissão de câmera negada/)
    expect(mediaErrorMessage({ name: 'NotFoundError' }, 'microfone')).toMatch(/Nenhum dispositivo/)
    expect(mediaErrorMessage({ name: 'NotReadableError' }, 'câmera')).toMatch(/em uso/)
  })
})
