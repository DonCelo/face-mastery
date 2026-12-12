import { create } from 'zustand'

export type ShortcutAction =
  | 'record' | 'pause' | 'stop' | 'camera' | 'mic' | 'draw' | 'undo' | 'redo' | 'clear' | 'fullscreen' | 'teleprompter' | 'nextScene' | 'prevScene' | 'search'
export const SHORTCUT_LABEL: Record<ShortcutAction, string> = {
  record: 'Iniciar gravação', pause: 'Pausar / retomar', stop: 'Encerrar gravação', camera: 'Alternar câmera', mic: 'Silenciar microfone',
  draw: 'Ativar desenho', undo: 'Desfazer', redo: 'Refazer', clear: 'Limpar anotações', fullscreen: 'Tela cheia', teleprompter: 'Teleprompter',
  nextScene: 'Próxima cena', prevScene: 'Cena anterior', search: 'Buscar estrutura',
}
/** combos avoid common browser shortcuts (no Ctrl/Cmd + letter except undo/redo inside the stage) */
export const DEFAULT_SHORTCUTS: Record<ShortcutAction, string> = {
  record: 'Alt+R', pause: 'Alt+P', stop: 'Alt+S', camera: 'Alt+C', mic: 'Alt+M', draw: 'Alt+D', undo: 'Mod+Z', redo: 'Mod+Shift+Z',
  clear: 'Alt+X', fullscreen: 'Alt+F', teleprompter: 'Alt+T', nextScene: 'Alt+ArrowRight', prevScene: 'Alt+ArrowLeft', search: 'Alt+B',
}

export type Resolution = '1280x720' | '1920x1080' | '3840x2160'
export interface Settings {
  professorName: string
  professorTitle: string
  credentials: string
  platformName: string
  institutions: string[]
  location: string
  /** data URLs of logos uploaded in settings (kept locally) */
  logos: string[]
  resolution: Resolution
  frameRate: 24 | 30 | 60
  format: 'webm' | 'mp4'
  countdown: number
  /** segment length safeguard: suggest a new segment after N minutes (0 = off) */
  segmentReminderMin: number
  echoCancellation: boolean
  noiseSuppression: boolean
  autoGainControl: boolean
  shortcuts: Record<ShortcutAction, string>
  creditsInRecording: boolean
}
export const DEFAULT_SETTINGS: Settings = {
  professorName: 'Prof. Dr. Marcelo Policarpo de Souza Assis',
  professorTitle: 'Plastic Surgeon & Medical Professor',
  credentials: 'CRM/SP 93.498 · RQE 22.824',
  platformName: 'Mastery Face Virtual Teaching Studio',
  institutions: ['Aesthetic Global Training', 'Instituto Doutor Opera', 'Doutor Opera Day Hospital'],
  location: 'Campinas, São Paulo, Brasil',
  logos: [],
  resolution: '1920x1080',
  frameRate: 30,
  format: 'webm',
  countdown: 3,
  segmentReminderMin: 30,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: false,
  shortcuts: DEFAULT_SHORTCUTS,
  creditsInRecording: true,
}

const KEY = 'mastery-face:settings'
function load(): Settings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    if (!raw) return DEFAULT_SETTINGS
    const s = JSON.parse(raw) as Partial<Settings>
    return { ...DEFAULT_SETTINGS, ...s, shortcuts: { ...DEFAULT_SHORTCUTS, ...(s.shortcuts ?? {}) } }
  } catch { return DEFAULT_SETTINGS }
}

interface SettingsState { settings: Settings; update: (p: Partial<Settings>) => void; reset: () => void }
export const useSettings = create<SettingsState>((set, get) => ({
  settings: load(),
  update(p) {
    const settings = { ...get().settings, ...p }
    set({ settings })
    try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch (e) { console.warn('settings not saved', e) }
  },
  reset() { localStorage.removeItem(KEY); set({ settings: DEFAULT_SETTINGS }) },
}))

export const parseResolution = (r: Resolution) => { const [w, h] = r.split('x').map(Number); return { w, h } }
