import react from '@vitejs/plugin-react'
import { defineConfig, type PluginOption } from 'vite'

export default defineConfig(async ({ command }) => {
  const plugins: PluginOption[] = [react()]

  // Vercel/build environments must not import the SQLite/Hono dev server.
  if (command === 'serve') {
    const { fmhyApiPlugin } = await import('./src/server/vite-plugin.ts')
    plugins.push(fmhyApiPlugin())
  }

  return {
    plugins,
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
  }
})
