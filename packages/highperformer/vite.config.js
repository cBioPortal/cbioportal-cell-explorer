import { readFileSync } from 'fs'
import { execSync } from 'child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'))
const commitHash = execSync('git rev-parse --short=7 HEAD').toString().trim()

export default defineConfig({
  base: process.env.VITE_BASE_URL || '/',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __COMMIT_HASH__: JSON.stringify(commitHash),
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8001',
        changeOrigin: false,
      },
      // Operator-supplied brand assets are served by the backend, and the URLs
      // for them arrive from /api/info already resolved. Without this, a
      // branded deployment's logo 404s in dev and only the fallback mark shows.
      '/brand': {
        target: 'http://localhost:8001',
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // A file's first full antd page render computes component styles from
    // scratch (~4-5s in jsdom), which brushes the 5s default under load.
    testTimeout: 15000,
  },
})
