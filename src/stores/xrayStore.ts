import { create } from 'zustand'

export type XrayLayer = 'bones' | 'muscles' | 'nerves' | 'vessels' | 'eyes' | 'brain'
export const XRAY_LAYERS: [XrayLayer, string][] = [
  ['bones', 'Ossos e dentes'], ['muscles', 'Músculos'], ['nerves', 'Nervos'], ['vessels', 'Vasos'], ['eyes', 'Olhos e glândulas'], ['brain', 'Cérebro'],
]
export type XrayReveal = 'whole' | 'left' | 'right' | 'top' | 'bottom'
export const XRAY_REVEALS: [XrayReveal, string][] = [['whole', 'Rosto inteiro'], ['left', 'Lado esquerdo do paciente'], ['right', 'Lado direito do paciente'], ['top', 'Metade superior'], ['bottom', 'Metade inferior']]

export interface XrayFit { scale: number; width: number; height: number; depth: number; x: number; y: number; z: number }
export interface XraySettings {
  layers: Record<XrayLayer, boolean>
  /** skin contour line */
  outline: boolean
  style: 'xray' | 'solid'
  /** brightness of the glow, 0.3..2 */
  intensity: number
  /** how much of the real face shows through, 0..1 */
  face: number
  /** soft edges at the outline and at a cut, 0..1 */
  feather: number
  /** the structure selected in the atlas or search glows gold on the face */
  highlight: boolean
  reveal: XrayReveal
  /** cut position for half reveals, 0..1 */
  cut: number
  fit: XrayFit
}

export const DEFAULT_FIT: XrayFit = { scale: 1, width: 1, height: 1, depth: 1, x: 0, y: 0, z: 0 }
export const DEFAULT_XRAY: XraySettings = {
  layers: { bones: true, muscles: false, nerves: false, vessels: false, eyes: true, brain: false },
  outline: true, style: 'xray', intensity: 1, face: 0.2, feather: 0.2, highlight: true, reveal: 'whole', cut: 0.5, fit: DEFAULT_FIT,
}

const KEY = 'mastery-face:xray'
export function loadXray(): XraySettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<XraySettings>
    return { ...DEFAULT_XRAY, ...s, layers: { ...DEFAULT_XRAY.layers, ...(s.layers ?? {}) }, fit: { ...DEFAULT_FIT, ...(s.fit ?? {}) } }
  } catch { return { ...DEFAULT_XRAY } }
}

export type XrayStatus = 'off' | 'loading' | 'searching' | 'tracking' | 'error'

interface XrayState {
  /** off on every visit: turning it on downloads the face tracker (~20 MB, cached afterwards) */
  enabled: boolean
  settings: XraySettings
  status: XrayStatus
  error: string
  setEnabled: (v: boolean) => void
  toggle: () => void
  update: (p: Partial<XraySettings>) => void
  setLayer: (l: XrayLayer, v: boolean) => void
  setFit: (p: Partial<XrayFit>) => void
  resetFit: () => void
  setStatus: (s: XrayStatus, error?: string) => void
}

const persist = (s: XraySettings) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ } return s }

export const useXray = create<XrayState>((set) => ({
  enabled: false,
  settings: typeof localStorage === 'undefined' ? DEFAULT_XRAY : loadXray(),
  status: 'off',
  error: '',
  setEnabled: (enabled) => set({ enabled }),
  toggle: () => set((s) => ({ enabled: !s.enabled })),
  update: (p) => set((s) => ({ settings: persist({ ...s.settings, ...p }) })),
  setLayer: (l, v) => set((s) => ({ settings: persist({ ...s.settings, layers: { ...s.settings.layers, [l]: v } }) })),
  setFit: (p) => set((s) => ({ settings: persist({ ...s.settings, fit: { ...s.settings.fit, ...p } }) })),
  resetFit: () => set((s) => ({ settings: persist({ ...s.settings, fit: DEFAULT_FIT }) })),
  setStatus: (status, error = '') => set({ status, error }),
}))
