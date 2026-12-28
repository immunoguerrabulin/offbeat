import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx', 'src/**/*.test.ts', 'src/**/*.test.tsx'],
      exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
      environment: 'node',
      // jsdom 31 has matchMedia; the UI tests run without it, as docs/UI_BRIEF.md 6.2 assumes.
      setupFiles: ['tests/setup.ts'],
    },
  }),
)
