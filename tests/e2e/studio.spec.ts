import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

/** no countdown, short segment reminder off; runs before app code */
async function prepare(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('mastery-face:settings')) localStorage.setItem('mastery-face:settings', JSON.stringify({ countdown: 0, segmentReminderMin: 0 }))
  })
}

test.describe.configure({ mode: 'serial' })

test('original atlas still works at /', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Human Atlas 3D')).toBeVisible()
  await page.waitForFunction(() => (window as unknown as { __atlasReady?: boolean }).__atlasReady === true, null, { timeout: 60_000 })
  await expect(page.locator('canvas').first()).toBeVisible()
  await page.getByPlaceholder('Search structures…').fill('platysma')
  await page.getByRole('button', { name: /Platysma \(left\)/ }).click()
  await expect(page.getByTestId('info-name')).toHaveText('Platysma')
  await expect(page.getByRole('link', { name: 'Mastery Face Studio' })).toBeVisible()
})

test('deep links load directly (static hosting)', async ({ page }) => {
  await prepare(page)
  for (const [path, testid] of [['/studio/dashboard', 'dashboard'], ['/studio/course', 'course-editor'], ['/studio/course/modules', 'modules-page'], ['/studio/course/lesson/l01', 'lesson-page'], ['/studio/course/progress', 'progress-page'], ['/studio/library', 'library-page'], ['/studio/editor', 'editor-page'], ['/studio/teleprompter', 'teleprompter'], ['/studio/assets', 'assets-page'], ['/studio/references', 'references-page'], ['/studio/settings', 'settings-page'], ['/studio', 'studio']] as const) {
    const res = await page.goto(path)
    expect(res?.status(), path).toBe(200)
    await expect(page.getByTestId(testid), path).toBeVisible({ timeout: 30_000 })
  }
})

test('dashboard shows the seeded curriculum (5 modules, 30 lessons, 24 h)', async ({ page }) => {
  await prepare(page)
  await page.goto('/studio/dashboard')
  const stats = page.getByTestId('stats')
  await expect(stats.getByText('Módulos').locator('..')).toContainText('5')
  await expect(stats.getByText('Aulas', { exact: true }).locator('..')).toContainText('30')
  await expect(stats).toContainText('24h')
  await expect(stats).toContainText('1440 min')
  await page.getByRole('tab', { name: 'Kanban' }).click()
  await expect(page.getByTestId('kanban')).toBeVisible()
})

test('script edits persist across reloads', async ({ page }) => {
  await prepare(page)
  await page.goto('/studio/course/lesson/l01')
  await page.getByRole('tab', { name: 'Script' }).click()
  const editor = page.getByTestId('script-editor')
  await expect(editor).toHaveValue(/AULA 01/)
  await editor.fill('Roteiro de teste E2E\nLinha 2')
  await expect(page.getByTestId('script-state')).toContainText('Salvo', { timeout: 10_000 })
  await page.reload()
  await page.getByRole('tab', { name: 'Script' }).click()
  await expect(page.getByTestId('script-editor')).toHaveValue('Roteiro de teste E2E\nLinha 2')
})

test('pilot lesson 01: camera + mic + atlas, annotate, record, pause, resume, stop, review, save, export', async ({ page }) => {
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[browser]', m.type(), m.text()) })
  page.on('pageerror', (e) => console.log('[pageerror]', e.message))
  await prepare(page)
  await page.goto('/studio/course/lesson/l01')
  await page.getByTestId('start-lesson-recording').click()
  await expect(page).toHaveURL(/\/studio\?lesson=l01/)
  // CI has no GPU (SwiftShader): use the Lite atlas to keep the software renderer responsive
  await page.goto('/studio?lesson=l01&quality=lite')
  await page.waitForFunction(() => (window as unknown as { __atlasReady?: boolean }).__atlasReady === true, null, { timeout: 60_000 })
  // pilot configuration: Presenter + Anatomy scene, Facial Layers preset
  await page.getByRole('button', { name: 'Scenes', exact: true }).click()
  await expect(page.locator('[data-scene="presenter_anatomy"]')).toHaveClass(/border-\[#D7B77C\]/)
  await page.getByRole('button', { name: 'Anatomy 3D', exact: true }).click()
  await expect(page.locator('[data-preset="Facial Layers"]')).toBeVisible()

  await page.getByTestId('camera-toggle').click()
  await expect(page.getByTestId('camera-toggle')).toHaveText('Camera On')
  await page.getByTestId('mic-toggle').click()
  await expect(page.getByTestId('mic-toggle')).toHaveText('Microphone On')
  // floating camera resize via the size slider in the camera panel
  await page.getByTestId('camera-size').first().fill('0.3')

  // 2D annotation: arrow
  await page.getByTestId('draw-toggle').click()
  await page.locator('[data-tool="arrow"]').click()
  const box = (await page.getByTestId('draw-layer').boundingBox())!
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5)
  await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.4, { steps: 5 }); await page.mouse.up()
  await page.getByTestId('draw-toggle').click()

  await page.getByTestId('start-recording').click()
  await expect(page.getByTestId('rec-indicator')).toHaveText(/REC/)
  const t0 = Date.now()
  await page.waitForTimeout(3000)
  // switch scene while recording (must not interrupt)
  await page.locator('select[aria-label="Cena"]').selectOption('anatomy_immersive')
  await page.waitForTimeout(1000)
  await page.getByTestId('pause').click()
  const tp = Date.now()
  await expect(page.getByTestId('rec-indicator')).toHaveText(/PAUSADO/)
  await page.waitForTimeout(3000)
  await page.getByTestId('resume').click()
  const tr = Date.now()
  await page.waitForTimeout(2000)
  await page.getByTestId('stop').click()
  const t1 = Date.now()

  const dialog = page.getByTestId('review-dialog')
  await expect(dialog).toBeVisible({ timeout: 90_000 })
  await expect(page.getByTestId('review-resolution')).toContainText('1920×1080')
  const dur = await page.getByTestId('review-duration').textContent()
  const secs = Number(dur!.split(':').pop())
  const active = (t1 - t0 - (tr - tp)) / 1000
  console.log('TIMING', JSON.stringify({ secs, active, wall: (t1 - t0) / 1000, pause: (tr - tp) / 1000 }))
  // recorded duration = active time; the ≥3 s pause is excluded (tolerance for click latency)
  expect(Math.abs(secs - active)).toBeLessThanOrEqual(3)
  expect(secs).toBeLessThan((t1 - t0) / 1000 - 2)

  // the produced file is a real, playable video with video + audio
  const media = await page.getByTestId('review-video').evaluate(async (v: HTMLVideoElement) => {
    if (v.readyState < 1) await new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true }))
    v.muted = true
    await v.play(); await new Promise((r) => setTimeout(r, 1200)); v.pause()
    const x = v as HTMLVideoElement & { webkitAudioDecodedByteCount?: number; webkitVideoDecodedByteCount?: number }
    return { w: v.videoWidth, h: v.videoHeight, duration: v.duration, audio: x.webkitAudioDecodedByteCount ?? -1, video: x.webkitVideoDecodedByteCount ?? -1 }
  })
  expect(media.w).toBe(1920)
  expect(media.h).toBe(1080)
  expect(Number.isFinite(media.duration)).toBe(true)
  // the file's own duration matches the measured recording time (audio/video timeline consistent)
  expect(Math.abs(media.duration - secs)).toBeLessThanOrEqual(1.5)
  expect(media.video).toBeGreaterThan(0)
  expect(media.audio).toBeGreaterThan(0)

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('review-export').click()])
  const file = await download.path()
  const head = readFileSync(file!).subarray(0, 4)
  expect(download.suggestedFilename()).toMatch(/\.(webm|mp4)$/)
  if (download.suggestedFilename().endsWith('.webm')) expect([...head]).toEqual([0x1a, 0x45, 0xdf, 0xa3])

  await expect(page.getByTestId('mark-recorded')).toBeChecked()
  await page.getByTestId('review-save').click()
  await expect(dialog).toBeHidden()

  // associated to the lesson, status updated, progress updated
  await page.goto('/studio/course/lesson/l01')
  await expect(page.locator('[data-status="recorded"]').first()).toBeVisible()
  await expect(page.getByTestId('lesson-recorded')).not.toHaveText('00:00')
  await page.goto('/studio/library')
  await expect(page.locator('[data-recording]')).toHaveCount(1)
  await expect(page.locator('[data-recording]').first()).toContainText('Aula 01')
  await page.goto('/studio/dashboard')
  await expect(page.getByTestId('stats').getByText('Gravadas').locator('..')).toContainText('1')
  await expect(page.getByTestId('overall-progress')).not.toHaveText('0%')
})

test('teleprompter is outside the recorded stage', async ({ page }) => {
  await prepare(page)
  await page.goto('/studio?lesson=l01')
  await page.getByRole('button', { name: 'Teleprompter', exact: true }).click()
  await page.getByRole('button', { name: /Mostrar teleprompter/ }).click()
  await expect(page.getByTestId('teleprompter')).toBeVisible()
  const inside = await page.getByTestId('stage').evaluate((stage) => !!stage.querySelector('[data-testid="teleprompter"]'))
  expect(inside).toBe(false)
})

test('structure search on the stage: Portuguese, synonyms, Alt+B, isolate, never inside the recording', async ({ page }) => {
  await prepare(page)
  await page.goto('/studio?lesson=l01&quality=lite')
  await page.waitForFunction(() => (window as unknown as { __atlasReady?: boolean }).__atlasReady === true, null, { timeout: 60_000 })
  const search = page.getByTestId('stage-search').getByRole('combobox', { name: 'Buscar estrutura anatômica' })
  await expect(search).toBeVisible()
  const inside = await page.getByTestId('stage').evaluate((stage) => !!stage.querySelector('[data-testid="structure-search"]'))
  expect(inside).toBe(false)
  // Alt+B focuses the search from anywhere in the studio
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Alt+B')
  await expect(search).toBeFocused()
  await page.keyboard.type('pe de galinha')
  await expect(page.locator('[data-result="muscle.orbicularis_oculi_orbital"]')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('search-current')).toHaveText('Músculo orbicular do olho (parte orbital)')
  await expect(search).not.toBeFocused()
  // Shift+Enter isolates; "Mostrar tudo" brings everything back
  await search.fill('masseter')
  await page.keyboard.press('Shift+Enter')
  await expect(page.getByTestId('search-current')).toContainText('masseter')
  await page.getByRole('button', { name: 'Mostrar tudo' }).click()
  await expect(page.getByRole('button', { name: 'Isolar', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Limpar' }).click()
  await expect(page.getByTestId('search-current')).toHaveCount(0)
})

test('original atlas still works after using the studio', async ({ page }) => {
  await page.goto('/studio/dashboard')
  await page.goto('/')
  await page.waitForFunction(() => (window as unknown as { __atlasReady?: boolean }).__atlasReady === true, null, { timeout: 60_000 })
  await page.getByRole('button', { name: 'Front' }).click()
})

test('AI draft: generate via the secure proxy, insert into the script and the teleprompter', async ({ page }) => {
  await prepare(page)
  await page.addInitScript(() => localStorage.setItem('mastery-face:ai', JSON.stringify({ mode: 'proxy', proxyUrl: 'https://ai.test/api/lesson-script', accessToken: 'segredo' })))
  let sent: Record<string, unknown> = {}
  await page.route('https://ai.test/api/lesson-script', async (route) => {
    expect(route.request().headers()['authorization']).toBe('Bearer segredo')
    sent = route.request().postDataJSON()
    const lines = [{ t: 'text', v: '# INTRODUÇÃO\n[PLANO DA AULA] Texto de teste da IA.\n' }, { t: 'text', v: '# CONCLUSÃO\n[SUGESTÃO IA] Fim.' }, { t: 'done', stop: 'end_turn', model: 'claude-opus-5-5' }]
    await route.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson', 'access-control-allow-origin': '*' }, body: lines.map((l) => JSON.stringify(l)).join('\n') + '\n' })
  })
  await page.goto('/studio/course/lesson/l03')
  await page.getByRole('tab', { name: 'Script' }).click()
  await page.getByTestId('ai-instructions').fill('tom direto')
  await page.getByTestId('ai-generate').click()
  await expect(page.getByTestId('ai-draft')).toHaveValue(/RASCUNHO GERADO POR IA[\s\S]*Texto de teste da IA/)
  expect(JSON.stringify(sent)).toContain('tom direto')
  expect(sent).not.toHaveProperty('notes')
  await page.getByTestId('ai-insert-replace').click()
  await expect(page.getByTestId('script-editor')).toHaveValue(/REVISÃO OBRIGATÓRIA[\s\S]*\[SUGESTÃO IA\] Fim\./)
  // the toast appears only after the script is written to IndexedDB; a full navigation before that would drop the write
  await expect(page.getByText('Rascunho inserido')).toBeVisible()
  await page.goto('/studio/teleprompter?lesson=l03')
  await expect(page.getByTestId('teleprompter')).toContainText('Texto de teste da IA')
})

test('teleprompter follows the voice (simulated speech recognition)', async ({ page }) => {
  await prepare(page)
  // fake Web Speech API: window.__speak(text) delivers a final result to the running recognizer
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    class FakeSR {
      lang = ''; continuous = false; interimResults = false; maxAlternatives = 1
      onresult: ((e: unknown) => void) | null = null; onerror: unknown = null; onend: (() => void) | null = null
      start() { w.__sr = this; w.__srLang = this.lang }
      stop() { this.onend?.() }
      abort() { w.__sr = null }
    }
    w.webkitSpeechRecognition = FakeSR
    w.SpeechRecognition = FakeSR
    w.__speak = (text: string) => {
      const sr = w.__sr as FakeSR | null
      sr?.onresult?.({ resultIndex: 0, results: { length: 1, 0: Object.assign([{ transcript: text }], { isFinal: true }) } })
    }
  })
  await page.goto('/studio/teleprompter?lesson=l05')
  const lines = Array.from({ length: 40 }, (_, i) => `Linha número ${i + 1} fala do músculo ${['frontal', 'temporal', 'masseter', 'bucinador', 'zigomático'][i % 5]} e da camada ${i + 1}.`)
  await page.getByLabel('Roteiro', { exact: true }).fill(lines.join('\n'))
  await page.getByLabel('Modo de rolagem').selectOption('voice')
  await page.getByRole('button', { name: /Seguir voz/ }).click()
  await expect(page.getByTestId('voice-status')).toContainText('Ouvindo')
  expect(await page.evaluate(() => (window as unknown as { __srLang: string }).__srLang)).toBe('pt-BR')
  const box = page.getByTestId('teleprompter').locator('.overflow-y-auto')
  expect(await box.evaluate((el) => el.scrollTop)).toBeLessThan(100) // starts at the top
  // read the first 20 lines aloud
  for (let i = 0; i < 20; i++) await page.evaluate((t) => (window as unknown as { __speak: (s: string) => void }).__speak(t), lines[i])
  // line 21 is now on the reading guide
  await expect.poll(async () => box.evaluate((el) => {
    const guide = el.getBoundingClientRect().top + el.clientHeight * 0.35
    const p = el.querySelector('[data-line="20"]')!.getBoundingClientRect()
    return Math.abs(p.top - guide) < p.height * 1.5
  }), { timeout: 5000 }).toBe(true)
  // off-script talk does not move it
  await page.waitForTimeout(800) // let the easing settle
  const before = await box.evaluate((el) => el.scrollTop)
  await page.evaluate(() => (window as unknown as { __speak: (s: string) => void }).__speak('espera um pouco vou beber água'))
  await page.waitForTimeout(500)
  expect(Math.abs((await box.evaluate((el) => el.scrollTop)) - before)).toBeLessThan(2)
  await page.getByRole('button', { name: /Pausar/ }).click()
  await expect(page.getByTestId('voice-status')).toHaveCount(0)
})
