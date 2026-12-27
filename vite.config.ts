import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset paths, so the built folder can be served from any sub-path.
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    // three.js alone is larger than the default warning threshold.
    chunkSizeWarningLimit: 900,
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
})
