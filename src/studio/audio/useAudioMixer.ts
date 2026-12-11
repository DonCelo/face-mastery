import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Web Audio mixer: microphone (gain + meter + clipping detection) and imported-video audio (independent gain) are
 * mixed into one MediaStream for the recorder. The microphone is NEVER routed to the speakers (no acoustic feedback);
 * imported videos are routed to the speakers so the professor can hear them, and to the recording.
 */
export class AudioMixer {
  ctx: AudioContext
  out: MediaStreamAudioDestinationNode
  micGain: GainNode
  mediaGain: GainNode
  analyser: AnalyserNode
  private micSrc: MediaStreamAudioSourceNode | null = null
  private mediaNodes = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>()
  private buf: Float32Array<ArrayBuffer>

  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 })
    this.out = this.ctx.createMediaStreamDestination()
    this.micGain = this.ctx.createGain()
    this.mediaGain = this.ctx.createGain()
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 1024
    this.buf = new Float32Array(this.analyser.fftSize)
    this.micGain.connect(this.analyser)
    this.micGain.connect(this.out)
    this.mediaGain.connect(this.out)
    this.mediaGain.connect(this.ctx.destination)
  }
  setMic(stream: MediaStream | null) {
    this.micSrc?.disconnect()
    this.micSrc = null
    if (stream && stream.getAudioTracks().length) { this.micSrc = this.ctx.createMediaStreamSource(stream); this.micSrc.connect(this.micGain) }
  }
  attachMedia(el: HTMLMediaElement) {
    if (this.mediaNodes.has(el)) return
    const n = this.ctx.createMediaElementSource(el)
    n.connect(this.mediaGain)
    this.mediaNodes.set(el, n)
  }
  /** rms level 0..1 and peak (clipping when ≥ 0.99) */
  level(): { rms: number; peak: number } {
    this.analyser.getFloatTimeDomainData(this.buf)
    let sum = 0, peak = 0
    for (const v of this.buf) { sum += v * v; peak = Math.max(peak, Math.abs(v)) }
    return { rms: Math.sqrt(sum / this.buf.length), peak }
  }
  async resume() { if (this.ctx.state !== 'running') await this.ctx.resume() }
  close() { void this.ctx.close() }
}

export function useAudioMixer(mic: MediaStream | null) {
  const mixer = useRef<AudioMixer | null>(null)
  const [level, setLevel] = useState(0)
  const [clipping, setClipping] = useState(false)
  const [micGain, setMicGainState] = useState(1)
  const [mediaGain, setMediaGainState] = useState(0.8)
  const get = useCallback(() => {
    if (!mixer.current && typeof AudioContext !== 'undefined') mixer.current = new AudioMixer()
    return mixer.current
  }, [])
  useEffect(() => { const m = get(); if (!m) return; m.setMic(mic); if (mic) void m.resume() }, [mic, get])
  useEffect(() => {
    let raf = 0, last = 0, clipUntil = 0
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick)
      if (t - last < 80 || !mixer.current) return
      last = t
      const { rms, peak } = mixer.current.level()
      setLevel(Math.min(1, rms * 4))
      if (peak >= 0.99) clipUntil = t + 1200
      setClipping(t < clipUntil)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  useEffect(() => () => { mixer.current?.close(); mixer.current = null }, [])
  return {
    level, clipping, micGain, mediaGain,
    setMicGain: (v: number) => { setMicGainState(v); const m = get(); if (m) m.micGain.gain.value = v },
    setMediaGain: (v: number) => { setMediaGainState(v); const m = get(); if (m) m.mediaGain.gain.value = v },
    outputStream: () => get()?.out.stream ?? null,
    attachMedia: (el: HTMLMediaElement) => get()?.attachMedia(el),
    resume: () => get()?.resume(),
  }
}
