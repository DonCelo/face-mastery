import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/**
 * BASE_PATH: '/' for Vercel / root hosting, '/face-mastery/' for GitHub Pages (set by the deploy workflow),
 * or any sub-folder for Hostinger. Absolute asset URLs let deep links such as /studio/course/lesson/l01 load directly.
 */
const base = process.env.BASE_PATH ?? '/'

/** static hosting: copy index.html to every route folder and to 404.html (GitHub Pages SPA fallback) */
export const STATIC_ROUTES = ['studio', 'studio/dashboard', 'studio/course', 'studio/course/modules', 'studio/course/progress', 'studio/library', 'studio/editor', 'studio/teleprompter', 'studio/assets', 'studio/references', 'studio/settings']

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), {
    name: 'static-routes',
    apply: 'build',
    closeBundle() {
      const index = 'dist/index.html'
      if (!existsSync(index)) return
      for (const r of STATIC_ROUTES) { const target = join('dist', r, 'index.html'); mkdirSync(dirname(target), { recursive: true }); copyFileSync(index, target) }
      copyFileSync(index, 'dist/404.html')
    },
  }],
  // MediaPipe's wasm files are not in its package exports: alias the folder so they are bundled and served from this site
  resolve: { alias: { 'mediapipe-wasm': resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm') } },
  build: { chunkSizeWarningLimit: 2000 },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/unit/setup.ts'],
  },
})
