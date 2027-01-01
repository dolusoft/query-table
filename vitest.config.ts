import { resolve } from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import { playwright } from '@vitest/browser-playwright'
import vueDevTools from 'vite-plugin-vue-devtools'
import { defineConfig, mergeConfig } from 'vitest/config'

import viteConfig from './packages/vue/vite.config.ts'
import { ariaCommands } from './tests/support/aria-commands.ts'
import { mediaCommands } from './tests/support/media-commands.ts'
import { touchCommands } from './tests/support/touch-commands.ts'

// `vitest --mode inspect` (see the `test:browser:inspect` script) keeps a
// headed browser and the dev server up, with Vue DevTools and Vite DevTools
// attached. Nothing here reaches the library build: `vite build` only reads
// vite.config.ts.
export default defineConfig(({ mode }) => {
  const inspect = mode === 'inspect'

  // Tests import the package by its name. By default the name answers with
  // the source; QT_TARGET points it at a built entry instead (a `dist/*.js`
  // of a packed tarball), so `scripts/equivalence.mjs` can run the same
  // contract specs against two builds.
  const packageEntry = process.env.QT_TARGET
    ? resolve(process.env.QT_TARGET)
    : resolve(import.meta.dirname, 'packages/vue/src/index.ts')
  // The v3 workspace packages answer with their source too (the same map as
  // the `paths` of tsconfig.json).
  const packages = resolve(import.meta.dirname, 'packages')
  const packageAlias = [
    { find: /^@dolusoft\/query-table$/, replacement: packageEntry },
    {
      find: /^@dolusoft\/query-table\/local$/,
      replacement: resolve(packages, 'vue/src/local/index.ts')
    },
    {
      find: /^@dolusoft\/query-table\/data-table$/,
      replacement: resolve(packages, 'vue/src/data-table/index.ts')
    },
    {
      find: /^@dolusoft\/query-table\/cells$/,
      replacement: resolve(packages, 'vue/src/cells/index.ts')
    },
    {
      find: /^@dolusoft\/query-protocol$/,
      replacement: resolve(packages, 'query-protocol/src/index.ts')
    },
    {
      find: /^@dolusoft\/query-protocol\/local$/,
      replacement: resolve(packages, 'query-protocol/src/local/index.ts')
    },
    {
      find: /^@dolusoft\/query-protocol\/query\.schema\.json$/,
      replacement: resolve(packages, 'query-protocol/query.schema.json')
    },
    {
      find: /^@dolusoft\/query-table-core$/,
      replacement: resolve(packages, 'query-table-core/src/index.ts')
    },
    {
      find: /^@dolusoft\/query-table-core\/row-changes$/,
      replacement: resolve(
        packages,
        'query-table-core/src/row-changes/index.ts'
      )
    },
    {
      find: /^@dolusoft\/query-table-core\/([\w-]+)$/,
      replacement: resolve(
        packages,
        'query-table-core/src/features/$1/index.ts'
      )
    }
  ]
  const skinAlias = {
    find: '@',
    replacement: resolve(import.meta.dirname, 'apps/playground/skin')
  }

  // The real-browser projects share everything but their name and files:
  // `browser` holds the tests, `measure` the render counting behind
  // `pnpm measure:renders` (not a test run, so `pnpm test:browser` skips it).
  const browserProject = (
    name: string,
    include: string[],
    touchInclude: string[] = []
  ) => ({
    extends: true as const,
    // Tailwind builds the test skin (apps/playground/skin/test-skin.css); the
    // library build never loads it.
    plugins: [tailwindcss(), ...(inspect ? [vueDevTools()] : [])],
    resolve: {
      alias: [...packageAlias, skinAlias]
    },
    // Inspect mode only: no one-time code to paste for a local session.
    // The dev server stays bound to loopback.
    devtools: inspect ? { clientAuth: false } : false,
    // Vitest adds its `ssr` and `__vitest__` environments ahead of the
    // `client` one, and the Vite DevTools UI reads the first environment
    // in the list. Without this line its module graph shows "0 of 0"
    // while the browser tests run in `client`.
    environments: { client: {} },
    test: {
      name,
      include,
      // One page at a time. Several pages opening at once burst ~30
      // loopback connections within 130ms, which made the dropped-SYN hang
      // described at `api` below more likely. It also keeps the
      // debounce-timing tests from competing for CPU.
      maxWorkers: 1,
      testTimeout: 15_000,
      hookTimeout: 15_000,
      teardownTimeout: 10_000,
      setupFiles: ['tests/support/setup.ts', 'tests/support/trace.ts'],
      // Browser mode serves on this port. The default (63315) falls inside
      // a range Windows reserves for Hyper-V on some machines, and a fixed
      // port gives the inspect mode a stable URL.
      // VITEST_BROWSER_PORT lets two clones run browser tests at once.
      // It listens on 127.0.0.1, not localhost. On Windows a loopback SYN
      // is now and then left unanswered for a second (os error 10060). The
      // server bound to localhost listened on [::1] only, so the backup
      // connection Chromium opens for a slow one went to 127.0.0.1, was
      // refused, and a test module failed to load. On one address the backup
      // reaches the server. A WebSocket has no backup connection: a dropped
      // one is reconnected (patches/@vitest__browser@*.patch).
      api: {
        host: '127.0.0.1',
        port: Number(process.env.VITEST_BROWSER_PORT ?? 51315),
        strictPort: true
      },
      browser: {
        enabled: true,
        // In inspect mode the headed Chromium also exposes CDP on 9333, so an
        // agent (or chrome://inspect) can attach to the very page under test.
        // `colorScheme: null` turns off Playwright's default light emulation,
        // so the headed page follows the OS theme like a real browser does.
        provider: playwright({
          contextOptions: { colorScheme: null },
          ...(inspect
            ? { launchOptions: { args: ['--remote-debugging-port=9333'] } }
            : {})
        }),
        // Headed by default so a developer sees the page under test.
        // Headless in CI (GitHub Actions sets CI=true) or on request
        // (`pnpm test:browser:headless`, or HEADLESS=1).
        headless:
          !inspect &&
          (process.env.CI === 'true' || process.env.HEADLESS === '1'),
        ui: false,
        commands: { ...touchCommands, ...mediaCommands, ...ariaCommands },
        screenshotDirectory: 'tests/contract/browser/__screenshots__',
        // A desktop-sized viewport: the default is phone-sized, which
        // squeezes the table and distorts geometry assertions.
        viewport: { width: 1280, height: 800 },
        instances: [
          { browser: 'chromium', name },
          // A phone: a touch screen (Playwright can tap, the page sees a
          // coarse pointer) at 390x844. Its specs are `*.touch.spec.ts`.
          ...(touchInclude.length > 0
            ? [
                {
                  browser: 'chromium' as const,
                  name: `${name}-touch`,
                  include: touchInclude,
                  // Inspect mode: CDP on 9334, beside the desktop's 9333.
                  provider: playwright({
                    contextOptions: { colorScheme: null, hasTouch: true },
                    ...(inspect
                      ? {
                          launchOptions: {
                            args: ['--remote-debugging-port=9334']
                          }
                        }
                      : {})
                  }),
                  viewport: { width: 390, height: 844 }
                }
              ]
            : [])
        ]
      }
    }
  })

  // Vue files tested mostly in a real browser (coverage below). Each name is
  // a prefix: a file whose name starts with it belongs to that group and to no
  // other, as `!(name)` in a glob leaves out every name that starts with it.
  const browserTested = [
    'use-row-window',
    'use-load-more',
    'use-growing-columns'
  ]

  return mergeConfig(viteConfig, {
    test: {
      // A test that checks nothing fails: a rule's test must verify it (P12).
      expect: { requireAssertions: true },
      coverage: {
        provider: 'v8',
        include: [
          'packages/query-protocol/src/**',
          'packages/query-table-core/src/**',
          'packages/vue/src/**'
        ],
        exclude: ['packages/*/src/**/*.spec.ts'],
        reporter: ['text', 'json-summary', 'html'],
        reportsDirectory: 'coverage',
        // A floor per package (#268), so a package that loses tests fails on
        // its own. Each floor is half a point under its measure, rounded
        // down: measured 2026-11-27 (unit project), the lower of main and
        // next. The Vue files tested mostly in a real browser, which this run
        // does not measure, have their own floor, so the floor of the rest of
        // the package follows its unit tests.
        thresholds: {
          'packages/query-protocol/src/**': {
            lines: 98,
            statements: 98,
            branches: 98,
            functions: 99
          },
          'packages/query-table-core/src/**': {
            lines: 97,
            statements: 97,
            branches: 94,
            functions: 98
          },
          [`packages/vue/src/**/!(${browserTested.join('|')}).{ts,vue}`]: {
            lines: 98,
            statements: 98,
            branches: 94,
            functions: 97
          },
          [`packages/vue/src/**/{${browserTested.join(',')}}*.{ts,vue}`]: {
            lines: 93,
            statements: 93,
            branches: 86,
            functions: 97
          }
        }
      },
      projects: [
        {
          extends: true,
          // apps/playground/skin/parity.spec.ts imports the shadcn-vue Button and
          // Badge variants; their components import `@/lib/utils`.
          resolve: {
            alias: [...packageAlias, skinAlias]
          },
          test: {
            name: 'unit',
            setupFiles: ['tests/support/trace.ts'],
            environment: 'happy-dom',
            // Unit specs sit next to the code they test (src/<feature>/);
            // the behavior specs that use only the public API sit in tests/contract/unit,
            // the repository checks in tests/repo, the playground ones in playground/.
            include: [
              'packages/vue/src/**/*.spec.ts',
              'tests/**/*.spec.ts',
              'apps/playground/**/*.spec.ts',
              // The v3 packages: pure unit tests, no DOM needed.
              'packages/*/src/**/*.spec.ts',
              'packages/*/tests/**/*.spec.ts',
              // The guides: their code samples are compiled by `pnpm
              // typecheck` and run here (docs/guide/guide.spec.ts).
              'docs/guide/**/*.spec.ts'
            ],
            exclude: ['tests/contract/browser/**', 'tests/scenarios/**'],
            css: false,
            // `pnpm bench` runs the benchmarks of the packages only: the
            // default glob also finds the copies `pnpm equivalence` leaves
            // under .equivalence/, which have no dist/ and fail to load.
            benchmark: { include: ['packages/*/bench/**/*.bench.ts'] }
          }
        },
        // tests/scenarios: long user flows across rules (no contract
        // comparison: `scripts/equivalence.mjs` runs tests/contract only).
        browserProject(
          'browser',
          [
            'tests/contract/browser/**/*.browser.spec.ts',
            'tests/scenarios/**/*.browser.spec.ts'
          ],
          [
            'tests/contract/browser/**/*.touch.spec.ts',
            'tests/scenarios/**/*.touch.spec.ts'
          ]
        ),
        browserProject('measure', ['tests/measure/**/*.measure.ts'])
      ]
    }
  })
})
