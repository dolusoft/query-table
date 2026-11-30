import { resolve } from 'node:path'

import { defineConfig } from 'vite'

// Zero dependencies: nothing is external, nothing is bundled but our code.
export default defineConfig({
  build: {
    // Not minified on purpose: the consumer's bundler minifies the app.
    minify: false,
    sourcemap: true,
    emptyOutDir: true,
    lib: {
      entry: {
        'query-protocol': resolve(import.meta.dirname, 'src/index.ts'),
        // The local evaluator: its own entry, never reached from the
        // default one (C-75).
        local: resolve(import.meta.dirname, 'src/local/index.ts'),
        line: resolve(import.meta.dirname, 'src/line/index.ts')
      },
      formats: ['es']
    }
  }
})
