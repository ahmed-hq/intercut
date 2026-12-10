import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// One codebase, two hosts. `npm run build` makes dist/ for Cloudflare;
// `npm run build:artifact` makes the same app in dist-artifact/ with relative
// asset paths, so it can be published as a Claude artifact (which serves the
// page's files from its own sandboxed origin, not from the site root).
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'artifact' ? './' : '/',
  build: {
    target: 'es2022',
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}))
