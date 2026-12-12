# Third-party licences

## 3D anatomy data
- **Z-Anatomy** models (https://www.z-anatomy.com/, https://github.com/LluisV/Z-Anatomy), based on **BodyParts3D** © The Database Center for Life Science (DBCLS). Licence: **CC BY-SA 4.0**. The derived `public/models/head.glb` and `head-lite.glb` are shared under the same licence (see `public/models/ATTRIBUTION.txt`). Mastery Face claims no exclusive ownership over this content.
- Original viewer: **human-atlas-face** prototype (React/three.js atlas this project extends).
- Draco decoder (`public/draco/`): Google Draco, Apache-2.0.

## X-ray mode
- **X-Ray Mirror** (https://github.com/Hashem-Al-Ghaili/xray-mirror), adapted in `src/studio/xray/` (x-ray shader, face veil,
  screen-space pinning, jaw hinge, fit points) and used as the reference skull for `scripts/xray-align.mjs`. No file of it is
  redistributed; its meshes are not used (the mode uses the Z-Anatomy atlas above). Licence: MIT.

  ```
  MIT License

  Copyright (c) 2026 Hashem Al-Ghaili

  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:

  The above copyright notice and this permission notice shall be included in all
  copies or substantial portions of the Software.

  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  SOFTWARE.
  ```
- **MediaPipe Face Landmarker** model (`public/models/face_landmarker.task`, from
  https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task), © Google,
  Apache-2.0 (https://www.apache.org/licenses/LICENSE-2.0). Model card: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker

## Runtime dependencies
| Package | Licence | Added in Phase 1 |
|---|---|---|
| react, react-dom | MIT | |
| three | MIT | |
| @react-three/fiber, @react-three/drei, @react-three/postprocessing | MIT | |
| three-stdlib | MIT | |
| postprocessing | Zlib | |
| n8ao | ISC | |
| zustand | MIT | |
| react-router | MIT | yes |
| idb | ISC | yes |
| @mediapipe/tasks-vision (pinned 0.10.35, the last release without usage telemetry) | Apache-2.0 | X-ray mode |

## Development / test dependencies
| Package | Licence | Added in Phase 1 |
|---|---|---|
| vite, @vitejs/plugin-react, tailwindcss, @tailwindcss/vite | MIT | |
| typescript | Apache-2.0 | |
| oxlint | MIT | |
| @gltf-transform/cli | MIT | |
| vitest | MIT | yes |
| jsdom | MIT | yes |
| fake-indexeddb | Apache-2.0 | yes |
| @testing-library/react, @testing-library/dom | MIT | yes |
| @playwright/test | Apache-2.0 | yes |

## Course content
Scripts, the Método RoundBlock SMAS-Pexia® and teaching material authored by Prof. Dr. Marcelo Policarpo de Souza Assis remain his property. Third-party material (books, figures, articles) keeps its own licence and must not be reproduced in full.
