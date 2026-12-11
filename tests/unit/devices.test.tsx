import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useCamera } from '../../src/studio/camera/useCamera'
import { useMicrophone } from '../../src/studio/audio/useMicrophone'

function fakeTrack(kind: 'video' | 'audio') {
  const listeners: Record<string, (() => void)[]> = {}
  return { kind, enabled: true, stop: vi.fn(), getSettings: () => ({ width: 1280, height: 720, frameRate: 30, deviceId: `${kind}-1` }), addEventListener: (n: string, f: () => void) => { (listeners[n] ??= []).push(f) }, fire: (n: string) => listeners[n]?.forEach((f) => f()) }
}
function fakeStream(kind: 'video' | 'audio') {
  const t = fakeTrack(kind)
  return { track: t, stream: { getTracks: () => [t], getVideoTracks: () => (kind === 'video' ? [t] : []), getAudioTracks: () => (kind === 'audio' ? [t] : []) } as unknown as MediaStream }
}
let gum: ReturnType<typeof vi.fn>
beforeEach(() => {
  localStorage.clear()
  gum = vi.fn()
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: gum, enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'video-1', label: 'FaceTime HD Camera' }, { kind: 'audioinput', deviceId: 'audio-1', label: 'MacBook Pro Microphone' }], addEventListener: () => {}, removeEventListener: () => {} } })
})

describe('camera (simulated devices)', () => {
  it('starts, reports the real capture resolution, lists devices and stops', async () => {
    const { stream, track } = fakeStream('video')
    gum.mockResolvedValue(stream)
    const { result } = renderHook(() => useCamera())
    await act(async () => { await result.current.start() })
    expect(result.current.status).toBe('on')
    expect(result.current.actual).toEqual({ width: 1280, height: 720, frameRate: 30 })
    await waitFor(() => expect(result.current.devices.map((d) => d.label)).toEqual(['FaceTime HD Camera']))
    act(() => result.current.stop())
    expect(track.stop).toHaveBeenCalled()
    expect(result.current.status).toBe('off')
  })
  it('handles denied permission', async () => {
    gum.mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' }))
    const { result } = renderHook(() => useCamera())
    await act(async () => { await result.current.start() })
    expect(result.current.status).toBe('error')
    expect(result.current.error).toMatch(/Permissão de câmera negada/)
  })
  it('detects a disconnected camera', async () => {
    const { stream, track } = fakeStream('video')
    gum.mockResolvedValue(stream)
    const { result } = renderHook(() => useCamera())
    await act(async () => { await result.current.start() })
    act(() => track.fire('ended'))
    expect(result.current.status).toBe('disconnected')
  })
  it('falls back to the default camera when the saved one is gone', async () => {
    localStorage.setItem('mastery-face:camera', 'old-cam')
    const { stream } = fakeStream('video')
    gum.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'OverconstrainedError' })).mockResolvedValueOnce(stream)
    const { result } = renderHook(() => useCamera())
    await act(async () => { await result.current.start() })
    expect(result.current.status).toBe('on')
    expect(gum).toHaveBeenCalledTimes(2)
  })
})

describe('microphone (simulated devices)', () => {
  it('applies audio processing constraints and mutes/unmutes', async () => {
    const { stream, track } = fakeStream('audio')
    gum.mockResolvedValue(stream)
    const { result } = renderHook(() => useMicrophone({ echoCancellation: true, noiseSuppression: true, autoGainControl: false }))
    await act(async () => { await result.current.start() })
    expect(gum.mock.calls[0][0].audio).toMatchObject({ echoCancellation: true, noiseSuppression: true, autoGainControl: false })
    expect(result.current.status).toBe('on')
    act(() => result.current.toggleMute())
    expect(track.enabled).toBe(false)
    expect(result.current.muted).toBe(true)
  })
})
