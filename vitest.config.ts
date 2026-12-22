import { defineConfig, configDefaults } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { fileURLToPath } from 'node:url'

// Page tests run on the in-memory Firebase that `yarn screenshot` uses;
// nuxt.config.ts reads this when the pages project loads it.
process.env.NUXT_PUBLIC_SCREENSHOT_MODE = 'true'

export default defineConfig(async () => ({
  test: {
    projects: [
      {
        plugins: [vue(), vuetify({ autoImport: true })],
        test: {
          name: 'unit',
          environment: 'jsdom',
          globals: true,
          // rules tests need the RTDB emulator — run them via `yarn test:rules`
          exclude: [
            ...configDefaults.exclude,
            'test/rules/**',
            'test/pages/**',
          ],
          server: {
            deps: {
              inline: ['vuetify'],
            },
          },
        },
        resolve: {
          alias: {
            '~/': fileURLToPath(new URL('./', import.meta.url)),
            '@/': fileURLToPath(new URL('./', import.meta.url)),
          },
        },
      },
      // Whole pages in a real Nuxt app: router, middleware, plugins, Vuetify
      await defineVitestProject({
        test: {
          name: 'pages',
          include: ['test/pages/**/*.spec.ts'],
          setupFiles: ['test/pages/setup.ts'],
          testTimeout: 20_000, // a whole app per test, on slow CI machines
          environment: 'nuxt',
          environmentOptions: { nuxt: { domEnvironment: 'jsdom' } },
        },
      }),
    ],
  },
}))
