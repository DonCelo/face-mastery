import type { AnatomyPreset } from '../../types/studio'
import type { LayerId } from '../../layers'

/**
 * Initial anatomy presets. They reference ONLY anatomyId / layer values that exist in public/models/head.glb
 * (verified by tests/presets.test.ts against the GLB JSON). Structures the course needs but the atlas lacks are
 * listed in `missing` so the professor sees the limitation instead of a fabricated model.
 */
const L = (o: Partial<Record<LayerId, [boolean, number]>>) => Object.fromEntries(Object.entries(o).map(([k, [visible, opacity]]) => [k, { visible, opacity }]))
const OBLIQUE = { position: [0.388, 0.085, 0.6] as [number, number, number], target: [0, 0, 0] as [number, number, number] }
const LEFT = { position: [0.7, 0.04, 0.12] as [number, number, number], target: [0, 0, 0] as [number, number, number] }
const FRONT = { position: [0, 0.04, 0.72] as [number, number, number], target: [0, 0, 0] as [number, number, number] }
const t = '2026-01-01T00:00:00.000Z'

const facialNerveLeft = ['nerve.facial_nerve', 'nerve.facial_temporal_branches', 'nerve.facial_zygomatic_branches', 'nerve.facial_buccal_branches', 'nerve.facial_marginal_mandibular_branch', 'nerve.facial_cervical_branch'].map((s) => `${s}.l`)

export const SEED_PRESETS: AnatomyPreset[] = [
  {
    id: 'preset_l01_facial_layers', lessonId: 'l01', name: 'Facial Layers', camera: OBLIQUE,
    layers: L({ skin: [true, 0.35], muscles: [true, 1], eyes: [true, 1], vessels: [true, 1], nerves: [true, 1], bones: [true, 1], brain: [false, 1] }),
    selected: null, isolated: null, hidden: [], explode: 0.35,
    missing: ['Tecido subcutâneo', 'Compartimentos adiposos', 'SMAS', 'Fáscia temporal', 'Fáscia parotídeo-massetérica', 'Ligamentos de retenção'],
    notes: 'Camadas disponíveis no atlas: pele, músculos, glândulas, vasos, nervos e ossos. Vista explodida separa as camadas. As camadas de partes moles listadas como ausentes não existem no modelo Z-Anatomy e não foram simuladas.',
    createdAt: t,
  },
  {
    id: 'preset_l03_facial_muscles', lessonId: 'l03', name: 'Facial Muscles', camera: FRONT,
    layers: L({ skin: [false, 0.3], muscles: [true, 1], eyes: [true, 1], vessels: [false, 1], nerves: [false, 1], bones: [true, 1], brain: [false, 1] }),
    selected: 'muscle.platysma.l', isolated: null, hidden: [], explode: 0, missing: [], notes: 'Músculos da mímica e platisma (estrutura muscle.platysma).', createdAt: t,
  },
  {
    id: 'preset_l04_facial_nerve', lessonId: 'l04', name: 'Facial Nerve Branches', camera: LEFT,
    layers: L({ skin: [true, 0.15], muscles: [true, 0.25], eyes: [true, 1], vessels: [false, 1], nerves: [true, 1], bones: [true, 1], brain: [false, 1] }),
    selected: 'nerve.facial_nerve.l', isolated: null, hidden: [], explode: 0, missing: ['Zonas de risco (representação esquemática pendente de definição pelo professor)'],
    notes: 'ATENÇÃO: os ramos do nervo facial são uma segmentação geométrica aproximada do nervo do Z-Anatomy (não existem malhas separadas por ramo). Limites entre ramos são aproximados.', createdAt: t,
  },
  {
    id: 'preset_l05_vascular', lessonId: 'l05', name: 'Vascular Anatomy', camera: OBLIQUE,
    layers: L({ skin: [true, 0.12], muscles: [true, 0.3], eyes: [true, 1], vessels: [true, 1], nerves: [false, 1], bones: [true, 1], brain: [false, 1] }),
    selected: 'vessel.facial_artery.l', isolated: null, hidden: [], explode: 0, missing: [], notes: 'Artérias e veias faciais disponíveis no atlas.', createdAt: t,
  },
  {
    id: 'preset_l18_platysma_neck', lessonId: 'l18', name: 'Platysma and Neck Anatomy', camera: LEFT,
    layers: L({ skin: [true, 0.2], muscles: [true, 1], eyes: [true, 1], vessels: [true, 1], nerves: [true, 1], bones: [true, 1], brain: [false, 1] }),
    selected: 'muscle.platysma.l', isolated: null, hidden: [], explode: 0, missing: ['SMAS cervical', 'Planos de dissecção'], notes: '', createdAt: t,
  },
  {
    id: 'preset_l23_nerve_risk', lessonId: 'l23', name: 'Facial Nerve Risk Review', camera: LEFT,
    layers: L({ skin: [true, 0.2], muscles: [true, 0.4], eyes: [true, 1], vessels: [false, 1], nerves: [true, 1], bones: [true, 1], brain: [false, 1] }),
    selected: null, isolated: [...facialNerveLeft, 'organ.parotid_gland.l', 'bone.mandible', 'bone.zygomatic_bone.l'], hidden: [], explode: 0,
    missing: ['Zonas de risco (representação esquemática pendente)'], notes: 'Ramos do nervo facial: segmentação geométrica aproximada.', createdAt: t,
  },
]
