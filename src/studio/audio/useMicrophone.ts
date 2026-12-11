import { useCallback, useEffect, useRef, useState } from 'react'
import { mediaErrorMessage } from '../../services/mediaCaps'
import { listDevices, type DeviceInfo, type DeviceStatus } from '../camera/useCamera'

export interface MicOptions { echoCancellation: boolean; noiseSuppression: boolean; autoGainControl: boolean }

export function useMicrophone(opts: MicOptions) {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [status, setStatus] = useState<DeviceStatus>('off')
  const [error, setError] = useState('')
  const [devices, setDevices] = useState<DeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState(() => localStorage.getItem('mastery-face:mic') ?? '')
  const [muted, setMuted] = useState(false)
  const ref = useRef<MediaStream | null>(null)
  const alive = useRef(true)
  const refreshDevices = useCallback(async () => setDevices(await listDevices('audioinput')), [])

  const stop = useCallback(() => { ref.current?.getTracks().forEach((t) => t.stop()); ref.current = null; setStream(null); setStatus('off') }, [])

  const start = useCallback(async (id = deviceId) => {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus('error'); setError('Este navegador não oferece acesso ao microfone.'); return }
    ref.current?.getTracks().forEach((t) => t.stop())
    setStatus('starting'); setError('')
    const audio: MediaTrackConstraints = { echoCancellation: opts.echoCancellation, noiseSuppression: opts.noiseSuppression, autoGainControl: opts.autoGainControl, channelCount: { ideal: 1 }, sampleRate: { ideal: 48000 } }
    try {
      let s: MediaStream
      try { s = await navigator.mediaDevices.getUserMedia({ audio: id ? { ...audio, deviceId: { exact: id } } : audio, video: false }) }
      catch (e) { if (id && ['OverconstrainedError', 'NotFoundError'].includes((e as Error).name)) s = await navigator.mediaDevices.getUserMedia({ audio, video: false }); else throw e }
      if (!alive.current) { s.getTracks().forEach((t) => t.stop()); return }
      ref.current = s
      const track = s.getAudioTracks()[0]
      track.enabled = !muted
      track.addEventListener('ended', () => { if (ref.current === s) { setStatus('disconnected'); setError('O microfone foi desconectado.'); setStream(null); ref.current = null } })
      const did = track.getSettings().deviceId
      if (did) { setDeviceId(did); localStorage.setItem('mastery-face:mic', did) }
      setStream(s); setStatus('on'); void refreshDevices()
    } catch (e) { setStatus('error'); setError(mediaErrorMessage(e, 'microfone')) }
  }, [deviceId, opts.echoCancellation, opts.noiseSuppression, opts.autoGainControl, muted, refreshDevices])

  const choose = useCallback((id: string) => { setDeviceId(id); localStorage.setItem('mastery-face:mic', id); if (ref.current) void start(id) }, [start])
  const toggleMute = useCallback(() => { setMuted((m) => { ref.current?.getAudioTracks().forEach((t) => { t.enabled = m }); return !m }) }, [])

  useEffect(() => {
    alive.current = true
    void refreshDevices()
    const md = navigator.mediaDevices
    md?.addEventListener?.('devicechange', refreshDevices)
    return () => { alive.current = false; md?.removeEventListener?.('devicechange', refreshDevices); ref.current?.getTracks().forEach((t) => t.stop()) }
  }, [refreshDevices])

  return { stream, status, error, devices, deviceId, muted, start, stop, choose, toggleMute, toggle: () => (ref.current ? stop() : void start()) }
}
