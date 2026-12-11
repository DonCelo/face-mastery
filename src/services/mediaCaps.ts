/** Browser capability detection for recording. Never assume: always check MediaRecorder.isTypeSupported. */
export const WEBM_TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
export const MP4_TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4']

export function supportedMime(format: 'webm' | 'mp4'): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  const list = format === 'mp4' ? MP4_TYPES : WEBM_TYPES
  return list.find((t) => MediaRecorder.isTypeSupported(t)) ?? null
}

export interface Capabilities {
  mediaDevices: boolean
  getDisplayMedia: boolean
  mediaRecorder: boolean
  canvasCapture: boolean
  webm: string | null
  mp4: string | null
  storageEstimate: boolean
  opfs: boolean
  webAudio: boolean
}

export function detectCapabilities(): Capabilities {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
  return {
    mediaDevices: !!md?.getUserMedia,
    getDisplayMedia: !!md?.getDisplayMedia,
    mediaRecorder: typeof MediaRecorder !== 'undefined',
    canvasCapture: typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype,
    webm: supportedMime('webm'),
    mp4: supportedMime('mp4'),
    storageEstimate: !!navigator.storage?.estimate,
    opfs: !!navigator.storage && 'getDirectory' in navigator.storage,
    webAudio: typeof AudioContext !== 'undefined',
  }
}

/** human-readable message for getUserMedia / getDisplayMedia failures */
export function mediaErrorMessage(e: unknown, device: 'câmera' | 'microfone' | 'captura'): string {
  const name = (e as { name?: string })?.name ?? ''
  switch (name) {
    case 'NotAllowedError': case 'SecurityError': return `Permissão de ${device} negada. Libere o acesso no ícone de cadeado da barra de endereço do Chrome e tente novamente.`
    case 'NotFoundError': case 'OverconstrainedError': return `Nenhum dispositivo de ${device} compatível foi encontrado. Conecte o dispositivo ou escolha outro nas configurações.`
    case 'NotReadableError': case 'AbortError': return `O dispositivo de ${device} está em uso por outro aplicativo (Zoom, FaceTime, OBS...). Feche-o e tente novamente.`
    default: return `Não foi possível acessar ${device}: ${(e as Error)?.message ?? String(e)}`
  }
}
