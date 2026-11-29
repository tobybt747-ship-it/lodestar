import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fmhyApiPlugin } from './src/server/vite-plugin.ts'

export default defineConfig({
  plugins: [react(), fmhyApiPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    host: '127.0.0.1',
    port: 8080,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 8080,
    strictPort: true,
  },
})
