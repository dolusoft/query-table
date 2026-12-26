// `pnpm check:deps` (CI): the dependency allow-list of every package (P11,
// ADR 0003). Each package may depend on exactly the packages listed below,
// at an exact version or the workspace, and its source and built files may
// import nothing else. A new dependency is a change to this list, which is
// a fence file (CODEOWNERS).
import { existsSync, readFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'

import { packages, walk } from './lib/workspace.mjs'
import { specifiersOf } from './specifiers.mjs'

const root = join(import.meta.dirname, '..')

/** Allowed runtime dependencies and peers, per package directory. */
const allowed = {
  '.': { dependencies: {}, peerDependencies: {} },
  'packages/query-protocol': { dependencies: {}, peerDependencies: {} },
  'packages/query-table-core': {
    dependencies: {
      '@dolusoft/query-protocol': 'workspace:*',
      '@tanstack/table-core': '9.2.6'
    },
    peerDependencies: {}
  },
  'packages/vue': {
    dependencies: {
      '@dolusoft/query-protocol': 'workspace:*',
      '@dolusoft/query-table-core': 'workspace:*',
      '@tanstack/vue-table': '9.2.6'
    },
    peerDependencies: { vue: '^3.5.0' }
  }
}

const problems = []

for (const { name } of packages()) {
  const dir = `packages/${name}`
  if (!(dir in allowed)) {
    problems.push(`${dir} is not in the allow-list of scripts/check-deps.mjs`)
  }
}

const sourceFiles = dir =>
  [join(dir, 'src'), join(dir, 'dist')]
    .filter(path => existsSync(path))
    .flatMap(path =>
      walk(path, name => name !== 'node_modules' && name !== 'types')
    )
    .filter(
      file => /\.(ts|vue|js)$/.test(file) && !/\.spec\./.test(basename(file))
    )

const packageOf = specifier => {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

for (const [dir, allow] of Object.entries(allowed)) {
  const base = join(root, dir)
  const manifest = JSON.parse(readFileSync(join(base, 'package.json'), 'utf8'))
  for (const field of ['dependencies', 'peerDependencies']) {
    const actual = manifest[field] ?? {}
    const expected = allow[field]
    for (const [name, version] of Object.entries(actual)) {
      if (!(name in expected)) {
        problems.push(`${dir}: ${field} has ${name}, which is not allowed`)
      } else if (version !== expected[name]) {
        problems.push(
          `${dir}: ${field}.${name} is ${version}, the allow-list says ${expected[name]}`
        )
      }
    }
    for (const name of Object.keys(expected)) {
      if (!(name in actual)) {
        problems.push(`${dir}: ${field} misses ${name}`)
      }
    }
  }
  for (const field of ['optionalDependencies', 'bundleDependencies']) {
    if (Object.keys(manifest[field] ?? {}).length > 0) {
      problems.push(`${dir}: ${field} must be empty`)
    }
  }
  if (dir === '.') {
    continue
  }
  const imports = new Set([
    ...Object.keys(allow.dependencies),
    ...Object.keys(allow.peerDependencies)
  ])
  for (const file of sourceFiles(base)) {
    const code = readFileSync(file, 'utf8')
    for (const specifier of specifiersOf(code)) {
      if (specifier.startsWith('node:')) {
        problems.push(`${relative(root, file)} imports ${specifier}`)
      } else if (!imports.has(packageOf(specifier))) {
        problems.push(
          `${relative(root, file)} imports ${specifier}, which is not a dependency of ${dir}`
        )
      }
    }
  }
}

if (problems.length > 0) {
  console.error('[check:deps] the dependency allow-list is broken:')
  for (const problem of problems) {
    console.error(`  - ${problem}`)
  }
  process.exit(1)
}
console.log(
  `[check:deps] ${Object.keys(allowed).length} packages match the allow-list`
)
