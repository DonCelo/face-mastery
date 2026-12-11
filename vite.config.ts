import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), {
    name: 'studio-static-route',
    closeBundle() {
      const html = readFileSync('dist/index.html', 'utf8')
      mkdirSync('dist/studio', { recursive: true })
      writeFileSync('dist/studio/index.html', html.replace('<head>', '<head><base href="../">'))
    },
  }],
  build: { chunkSizeWarningLimit: 2000 },
})
