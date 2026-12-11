import { useCallback, useEffect, useRef, useState } from 'react'
import { mediaErrorMessage } from '../../services/mediaCaps'

export type DeviceStatus = 'off' | 'starting' | 'on' | 'error' | 'disconnected'
export interface DeviceInfo { deviceId: string; label: string }

export async function listDevices(kind: MediaDeviceKind): Promise<DeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return []
  const all = await navigator.mediaDevices.enumerateDevices()
  return all.filter((d) => d.kind === kind).map((d, i) => ({ deviceId: d.deviceId, label: d.label || `${kind === 'videoinput' ? 'Câmera' : 'Microfone'} ${i + 1}` }))
}

/** webcam capture with device selection; handles denied permission, missing devices and unplugged cameras */
export function useCamera(opts: { width?: number; height?: number } = {}) {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [status, setStatus] = useState<DeviceStatus>('off')
  const [error, setError] = useState('')
  const [devices, setDevices] = useState<DeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState<string>(() => localStorage.getItem('mastery-face:camera') ?? '')
  const [actual, setActual] = useState<{ width: number; height: number; frameRate: number } | null>(null)
  const ref = useRef<MediaStream | null>(null)
  const alive = useRef(true)

  const refreshDevices = useCallback(async () => setDevices(await listDevices('videoinput')), [])

  const stop = useCallback(() => {
    ref.current?.getTracks().forEach((t) => t.stop())
    ref.current = null
    setStream(null)
    setActual(null)
    setStatus('off')
  }, [])

  const start = useCallback(async (id = deviceId) => {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus('error'); setError('Este navegador não oferece acesso à câmera (use o Google Chrome atualizado, via HTTPS).'); return }
    ref.current?.getTracks().forEach((t) => t.stop())
    setStatus('starting'); setError('')
    const video: MediaTrackConstraints = { width: { ideal: opts.width ?? 1920 }, height: { ideal: opts.height ?? 1080 }, frameRate: { ideal: 30 } }
    try {
      let s: MediaStream
      try { s = await navigator.mediaDevices.getUserMedia({ video: id ? { ...video, deviceId: { exact: id } } : video, audio: false }) }
      catch (e) {
        // saved device unplugged: fall back to the default camera
        if (id && ['OverconstrainedError', 'NotFoundError'].includes((e as Error).name)) s = await navigator.mediaDevices.getUserMedia({ video, audio: false })
        else throw e
      }
      if (!alive.current) { s.getTracks().forEach((t) => t.stop()); return }
      ref.current = s
      const track = s.getVideoTracks()[0]
      const st = track?.getSettings() ?? {}
      setActual({ width: st.width ?? 0, height: st.height ?? 0, frameRate: Math.round(st.frameRate ?? 0) })
      track?.addEventListener('ended', () => { if (ref.current === s) { setStatus('disconnected'); setError('A câmera foi desconectada. Reconecte-a e clique em "Câmera".'); setStream(null); ref.current = null } })
      if (st.deviceId) { setDeviceId(st.deviceId); localStorage.setItem('mastery-face:camera', st.deviceId) }
      setStream(s)
      setStatus('on')
      void refreshDevices()
    } catch (e) {
      setStatus('error')
      setError(mediaErrorMessage(e, 'câmera'))
    }
  }, [deviceId, opts.width, opts.height, refreshDevices])

  const choose = useCallback((id: string) => { setDeviceId(id); localStorage.setItem('mastery-face:camera', id); if (ref.current) void start(id) }, [start])

  useEffect(() => {
    alive.current = true
    void refreshDevices()
    const md = navigator.mediaDevices
    md?.addEventListener?.('devicechange', refreshDevices)
    return () => { alive.current = false; md?.removeEventListener?.('devicechange', refreshDevices); ref.current?.getTracks().forEach((t) => t.stop()) }
  }, [refreshDevices])

  return { stream, status, error, devices, deviceId, actual, start, stop, choose, toggle: () => (ref.current ? stop() : void start()) }
}
