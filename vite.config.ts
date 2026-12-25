import { cpSync, mkdirSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Ships the ONNX runtime from our own site, so the app makes no third-party requests. */
function localRuntime(): Plugin {
  return {
    name: 'local-onnx-runtime',
    buildStart() {
      mkdirSync('public/ort', { recursive: true })
      for (const kind of ['', '.asyncify', '.jsep'])
        for (const ext of ['mjs', 'wasm']) cpSync(`node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded${kind}.${ext}`, `public/ort/ort-wasm-simd-threaded${kind}.${ext}`)
    },
  }
}

// These two headers let the browser use several threads for the model.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }

export default defineConfig({
  // GitHub Pages serves the app from a folder named after the repository.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), localRuntime()],
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
  server: { headers },
  preview: { headers },
})
