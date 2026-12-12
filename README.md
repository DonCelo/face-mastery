# Mastery Face · Anatomy 3D & Virtual Teaching Studio

Interactive 3D head/face anatomy atlas (React + TypeScript + Vite, three.js, @react-three/fiber, drei, Zustand, Tailwind) plus the
**Mastery Face Virtual Teaching Studio**: a local-first recording studio to produce the course
**Método RoundBlock SMAS-Pexia® · Curso de Especialização em Facelift de Plano Profundo** (Prof. Dr. Marcelo Policarpo de Souza Assis).
No backend: all course data, scripts, recordings and materials stay in the browser (IndexedDB).

## Routes
| Route | Page |
|---|---|
| `/` | Original anatomy atlas (unchanged features) |
| `/studio` | Virtual Teaching Studio (`?lesson=l01` loads a lesson) |
| `/studio/dashboard` | Dashboard (stats, progress, list / cards / Kanban) |
| `/studio/course` | Curriculum editor (drag and drop, duplicate, archive, CSV/JSON export, versions) |
| `/studio/course/modules`, `/studio/course/modules/:moduleId` | Modules |
| `/studio/course/lesson/:id` | Lesson environment (overview, script, anatomy, slides, references, videos, cases, recordings, notes) |
| `/studio/course/progress` | Production progress |
| `/studio/library` | Recording library |
| `/studio/editor` | Basic editor (chapters, cover, real in/out trim export) |
| `/studio/teleprompter` | Teleprompter (`?window=1` independent window) |
| `/studio/assets` | Didactic materials |
| `/studio/references` | Scientific references |
| `/studio/settings` | Identity, logos, recording defaults, shortcuts, privacy |

Legacy links `?studio=1` and `?teleprompter=1` redirect to the new routes.

## How recording works
- The 16:9 stage is a canvas composed every frame at the chosen resolution (720p / 1080p / 4K) from: background, live WebGL atlas,
  camera, media, 2D annotations and institutional branding. `canvas.captureStream()` + Web Audio mix (microphone + imported video audio)
  feed `MediaRecorder`. Menus, panels and the teleprompter are not sources, so they can never appear in the recording.
- Chunks are written to IndexedDB every second (low RAM, crash recovery). Pause/resume use the native MediaRecorder API; the real
  duration (pauses excluded) is stored and written into the WebM header. The real file resolution is read back from the video.
- Alternative mode: tab capture with `getDisplayMedia` (the user must pick a browser tab; the whole screen is refused).
- Long lessons (e.g. Aula 21, 130 min) are recorded in segments; a reminder suggests a new segment after N minutes (Settings).

## Atlas features (preserved)
- Rotate / zoom / pan, view presets (front, left, right, back, top, ¾)
- 7 layers (skin, muscles, eyes & glands, vessels, nerves, bones & teeth, brain) with toggle + opacity
- Click a structure → highlight + info panel; isolate / isolate both sides / hide / show hidden / reset, search, focus
- Facial nerve (CN VII) split into clickable pieces per side (root & trunk, temporal, zygomatic, buccal, marginal mandibular, cervical,
  + chorda tympani). Z-Anatomy has no separate branch meshes, so the pieces are a **geometric split** of the source mesh
  (`split_facial()` in `pipeline/build_glb.py`); **boundaries are approximate**.
- Muscle origin/insertion markers, explode slider, auto-rotate, 8 facial-expression demos, High/Lite quality.
- The studio reuses the same `Viewer` (one WebGL context, works at any container size) with `preserveDrawingBuffer` for compositing,
  and handles WebGL context loss.

See `docs/anatomy-inventory.md` (`npm run inventory`) for the mesh inventory and the gap analysis (SMAS, fat compartments,
retaining ligaments, fasciae, spaces, planes and danger zones are **absent** and are not simulated).

## X-ray mode (Raio-X)
Studio → right panel **Raio-X** (or `Alt+Y`): the atlas anatomy (bones, muscles, nerves, vessels, eyes, brain) follows the
professor's face in the camera picture, with jaw opening, a dimmed-face veil, half-face reveals, a gold highlight of the structure
selected in the atlas, manual fit sliders and an X-ray or solid look. The overlay is composed into the recording with the camera's
crop, zoom and mirror. Face tracking runs locally (MediaPipe Face Landmarker 0.10.x, model and wasm served from this site, no
telemetry); no video leaves the browser. Adapted from **X-Ray Mirror** by Hashem Al-Ghaili (MIT). Details: `docs/xray-mode.md`.

## Data
- `public/models/head.glb` — ~410 meshes (327 with anatomy IDs, left/right separate, plus attachment markers), Draco (~3.4 MB).
- `public/models/head-lite.glb` — simplified version for Lite quality (~2.0 MB).
  Every glTF node carries `extras` with a stable anatomical ID (`anatomyId`, e.g. `muscle.zygomaticus_major.l`), `structureId`,
  `layer`, `side`, `sourceNames`. The app never relies on three.js UUIDs.
- `src/data/structures.json` — static content keyed by `structureId`.
- `src/course/data/course-curriculum.json` — the 5 modules / 30 lessons / 1,440 min initial curriculum (editable in the app).

## Development
```bash
npm ci
npm run dev           # http://localhost:5173/ and /studio/dashboard
npm run typecheck     # tsc -b
npm run lint          # oxlint
npm test              # vitest unit/integration tests
npm run test:e2e      # Playwright, Chrome with simulated camera/microphone (CHROME_PATH or channel chrome)
npm run build         # dist/ for root hosting
npm run build:pages   # dist/ for https://<user>.github.io/face-mastery/
```

## Deploy
- **GitHub Pages**: `.github/workflows/ci.yml` runs typecheck, lint, tests and build, then deploys with `actions/deploy-pages`
  on pushes to `main`. In the repository settings, Pages → Source must be **GitHub Actions**. The build copies `index.html` to every
  route folder and to `404.html` so deep links work.
- **Hostinger / Apache**: `npm run build` (or `BASE_PATH=/subfolder/ npm run build`) and upload `dist/` (includes `.htaccess` with
  SPA rewrite, HTTPS redirect and `.glb`/`.wasm` MIME types). Camera and microphone require HTTPS.
- **Vercel**: `vercel.json` rewrites routes to `index.html` and hosts `api/lesson-script.ts`, the optional AI proxy
  (`ANTHROPIC_API_KEY`, `STUDIO_ACCESS_TOKEN`, `ALLOWED_ORIGINS`). See `docs/ai-scripts.md`.

## AI script drafts
Lesson page → Script → "Rascunho com IA" drafts the spoken script with Claude in the 5-part template, tagged as draft with
plan-derived vs. AI-suggested paragraphs, no generated references, and inserts it into the script and teleprompter.
Only the lesson plan and reference metadata are sent. Setup and key handling: `docs/ai-scripts.md`.

## Pipeline (`pipeline/`)
1. Download Z-Anatomy FBX files (https://github.com/LluisV/Z-Anatomy/tree/PC-Version/Resources/Models/FBX).
2. `blender -b -P pipeline/build_glb.py -- head_raw.glb` (structure list in `pipeline/config.py`).
3. `gltf-transform weld head_raw.glb w.glb && gltf-transform draco w.glb public/models/head.glb`
   Lite: `gltf-transform simplify w.glb lo.glb --ratio 0.4 --error 0.004 && gltf-transform draco lo.glb public/models/head-lite.glb`
4. `python pipeline/content.py` regenerates `src/data/structures.json`.

## Licence / attribution
3D models: **Z-Anatomy** (based on BodyParts3D, © DBCLS), **CC BY-SA 4.0**. The derived `head.glb` is shared under CC BY-SA 4.0
(see `public/models/ATTRIBUTION.txt`). The viewer originates from the **human-atlas-face** prototype. Recordings that show the atlas
carry the credit line automatically. The X-ray mode adapts **X-Ray Mirror** © 2026 Hashem Al-Ghaili (MIT) and uses
**MediaPipe** (Apache-2.0). Dependency licences: `THIRD_PARTY_LICENSES.md`.
Educational tool — not for clinical use. Surgical drawings are didactic tools defined by the professor, not validated clinical predictions.

## Privacy (LGPD)
No automatic capture, upload or publication. AI drafts send only the lesson plan, and only when the professor clicks generate. Camera/microphone/tab capture only after explicit user action and browser permission. The X-ray face tracking runs on the device and sends nothing.
Clinical images and surgical videos must never be committed to this public repository; they live only in the browser's local storage.
Settings → "Excluir todos os dados locais" removes everything.
