import { useEffect, useRef } from 'react'
import { useXray } from '../../stores/xrayStore'
import type { XrayEngine } from './XrayEngine'

/**
 * Creates the X-ray engine while the mode is on and frees it (tracker + WebGL context) when it is turned off.
 * The engine module and MediaPipe are loaded only on first use, so the studio does not pay for them otherwise.
 */
export function useXrayEngine() {
  const enabled = useXray((s) => s.enabled)
  const ref = useRef<XrayEngine | null>(null)
  useEffect(() => {
    if (!enabled) { if (useXray.getState().status !== 'error') useXray.getState().setStatus('off'); return }
    let alive = true
    useXray.getState().setStatus('loading')
    import('./XrayEngine')
      .then(({ XrayEngine }) => XrayEngine.create())
      .then((e) => {
        if (!alive) { e.dispose(); return }
        ref.current = e
        useXray.getState().setStatus('searching')
      })
      .catch((err: unknown) => {
        if (!alive) return
        console.error('[xray]', err)
        useXray.getState().setStatus('error', 'Não foi possível iniciar o Raio-X neste navegador (WebGL ou WebAssembly indisponível, ou falha ao baixar o rastreador facial).')
        useXray.getState().setEnabled(false)
      })
    return () => {
      alive = false
      ref.current?.dispose()
      ref.current = null
    }
  }, [enabled])
  return ref
}
