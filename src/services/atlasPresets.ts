import { useAtlas } from '../store'
import { registry } from '../Viewer'
import { uid } from '../course/curriculum'
import type { AnatomyPreset } from '../types/studio'
import type { LayerId } from '../layers'

/** ids requested by a preset that are not present in the loaded atlas */
export function missingIds(p: Pick<AnatomyPreset, 'selected' | 'isolated' | 'hidden'>, available: Set<string>): string[] {
  const ids = [p.selected, ...(p.isolated ?? []), ...p.hidden].filter((x): x is string => !!x)
  return ids.filter((id) => !available.has(id))
}

export function captureAtlasPreset(lessonId: string, name: string): AnatomyPreset {
  const s = useAtlas.getState()
  const cam = registry.camera, ctl = registry.controls
  return {
    id: uid('preset'), lessonId, name,
    camera: cam && ctl ? { position: cam.position.toArray() as [number, number, number], target: ctl.target.toArray() as [number, number, number] } : null,
    layers: JSON.parse(JSON.stringify(s.layers)) as AnatomyPreset['layers'],
    selected: s.selected, isolated: s.isolated ? [...s.isolated] : null, hidden: Object.keys(s.hidden), explode: s.explode,
    missing: [], notes: '', createdAt: new Date().toISOString(),
  }
}

/** applies a preset; ids missing from the atlas are skipped and returned so the UI can warn the professor */
export function applyAtlasPreset(p: AnatomyPreset): string[] {
  const s = useAtlas.getState()
  const available = new Set(s.meshes.map((m) => m.id))
  const missing = s.meshes.length ? missingIds(p, available) : []
  const ok = (id: string) => !s.meshes.length || available.has(id)
  const layers = { ...s.layers }
  for (const [k, v] of Object.entries(p.layers)) if (v && k in layers) layers[k as LayerId] = { ...v }
  useAtlas.setState({
    layers,
    hidden: Object.fromEntries(p.hidden.filter(ok).map((id) => [id, true as const])),
    isolated: p.isolated ? p.isolated.filter(ok) : null,
    selected: p.selected && ok(p.selected) ? p.selected : null,
    selectedPoint: null,
    highlight: null,
    expression: null,
    explode: p.explode,
    autoRotate: false,
  })
  const cam = registry.camera, ctl = registry.controls
  if (p.camera && cam && ctl) {
    cam.position.set(...p.camera.position)
    ctl.target.set(...p.camera.target)
    ctl.update()
  }
  return missing
}
