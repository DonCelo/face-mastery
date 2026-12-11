// Generates docs/anatomy-inventory.md from the real meshes in public/models/head.glb.
// Usage: npm run inventory
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { readGlbJson, anatomyNodes } from './glb-utils.mjs'

const { json } = readGlbJson('public/models/head.glb')
const nodes = anatomyNodes(json)
const content = JSON.parse(readFileSync('src/data/structures.json', 'utf8'))
const markers = (json.nodes ?? []).filter((n) => n.extras?.markerFor).length
const byLayer = {}
for (const n of nodes) (byLayer[n.layer] ??= new Map()).set(n.structureId, [...((byLayer[n.layer].get(n.structureId)) ?? []), n.side])
const has = (re) => nodes.some((n) => re.test(n.structureId))
const list = (re) => [...new Set(nodes.filter((n) => re.test(n.structureId)).map((n) => n.structureId))]

// course categories (brief §16) → availability in the atlas
const CATS = [
  ['Pele', /^skin\./, 'available', '21 regiões cutâneas (Z-Anatomy), subdivididas.'],
  ['Tecido subcutâneo', null, 'missing', 'Sem malha no Z-Anatomy.'],
  ['Compartimentos adiposos', null, 'missing', 'Sem malhas de compartimentos de gordura superficial/profunda.'],
  ['SMAS', null, 'missing', 'Não há malha do SMAS. Não simular: exige modelo validado e revisão do professor.'],
  ['Platisma', /^muscle\.platysma$/, 'available', 'muscle.platysma (E/D).'],
  ['Músculos faciais', /^muscle\./, 'available', 'Mímica, mastigação, extraoculares e supra-hióideos.'],
  ['Fáscia temporal', null, 'missing', 'Somente a aponeurose epicraniana (muscle.epicranial_aponeurosis) existe.'],
  ['Fáscia parotídeo-massetérica', null, 'missing', 'Há a região cutânea parotideomassetérica (skin.parotideomasseteric_region), não a fáscia.'],
  ['Nervo facial', /^nerve\.facial_nerve$/, 'approximate', 'Tronco e raiz; ramos obtidos por segmentação geométrica da malha original.'],
  ['Ramos temporais', /^nerve\.facial_temporal_branches$/, 'approximate', 'Segmentação geométrica aproximada.'],
  ['Ramos zigomáticos', /^nerve\.facial_zygomatic_branches$/, 'approximate', 'Segmentação geométrica aproximada.'],
  ['Ramos bucais', /^nerve\.facial_buccal_branches$/, 'approximate', 'Segmentação geométrica aproximada.'],
  ['Ramo marginal mandibular', /^nerve\.facial_marginal_mandibular_branch$/, 'approximate', 'Segmentação geométrica aproximada.'],
  ['Ramos cervicais', /^nerve\.facial_cervical_branch$/, 'approximate', 'Segmentação geométrica aproximada.'],
  ['Artérias', /^vessel\..*artery|^vessel\..*arteries/, 'available', ''],
  ['Veias', /^vessel\..*(vein|veins|_sinus)$/, 'available', 'Inclui seios venosos durais.'],
  ['Ligamentos de retenção', null, 'missing', 'Ligamentos zigomático, mandibular, massetérico etc. ausentes.'],
  ['Espaços anatômicos', null, 'missing', 'Espaços pré-massetérico, pré-zigomático etc. ausentes.'],
  ['Planos de dissecção', null, 'missing', 'Representação esquemática futura deve ser identificada como tal.'],
  ['Zonas de risco', null, 'missing', 'Representação esquemática pendente de definição e revisão do professor.'],
]
const label = { available: 'Disponível', approximate: 'Aproximada', missing: 'Ausente' }
let md = `# Inventário anatômico do atlas (gerado)

Fonte: \`public/models/head.glb\` (Z-Anatomy / BodyParts3D, CC BY-SA 4.0). Gerado por \`npm run inventory\` em ${new Date().toISOString().slice(0, 10)}.

- Nós anatômicos com ID estável: **${nodes.length}** (lados esquerdo/direito separados)
- Estruturas distintas (\`structureId\`): **${new Set(nodes.map((n) => n.structureId)).size}**
- Marcadores de origem/inserção muscular: **${markers}**

## Categorias do curso × disponibilidade

| Categoria | Situação | Estruturas | Observação |
|---|---|---|---|
`
for (const [name, re, st, note] of CATS) {
  const ids = re ? list(re) : []
  const status = re && !ids.length ? 'missing' : st
  md += `| ${name} | ${label[status]} | ${ids.length ? ids.length + ' (' + ids.slice(0, 6).map((i) => '`' + i + '`').join(', ') + (ids.length > 6 ? ', …' : '') + ')' : '—'} | ${note} |\n`
}
md += `
**Regras:** nenhuma geometria nova é apresentada como cientificamente validada. Estruturas ausentes são informadas ao professor nos presets (campo \`missing\`). Novas estruturas exigem revisão médica do professor. A segmentação dos ramos do nervo facial permanece identificada como aproximação.

## Estruturas por camada
`
for (const [layer, m] of Object.entries(byLayer)) {
  md += `\n### ${layer} (${m.size})\n\n| structureId | Nome | Lados |\n|---|---|---|\n`
  for (const [sid, sides] of m) md += `| \`${sid}\` | ${content[sid]?.name ?? '—'} | ${[...new Set(sides)].join(', ')} |\n`
}
void has
mkdirSync('docs', { recursive: true })
writeFileSync('docs/anatomy-inventory.md', md)
console.log(`docs/anatomy-inventory.md: ${nodes.length} nodes`)
