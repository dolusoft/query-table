// The default entries never reach the local evaluator (C-75, P1, P14), nor
// DataTable, which composes it with the table (ADR 0021, K319-7), nor the
// cell components (ADR 0022, K320-6) or the filter line (ADR 0026).
// The protocol's local entry also never reaches the filter line.
//   1. dist: from each default entry's file, follow its static and dynamic
//      imports through dist/*.js; no chunk on the way has a source map
//      `sources` entry under src/local/, src/data-table/, src/cells/ or src/line/,
//      and none names one of those entries.
//   2. fixtures: the size fixtures that use none of those entries bundle no
//      module of packages/*/dist/local.js, of packages/vue/dist/data-table.js
//      or packages/vue/dist/cells.js, packages/query-protocol/dist/line.js,
//      or of a chunk only they import.
// Run after `pnpm build`. Searching the output for the word "local" is not
// evidence; module ids and source maps are.
//
//   node scripts/check-entry-graph.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'

import { buildFixture } from './fixture-build.mjs'
import { specifiersOf } from './specifiers.mjs'

const root = join(import.meta.dirname, '..')
const rel = path => relative(root, path).split(sep).join('/')
const protocolDist = join(root, 'packages', 'query-protocol', 'dist')
const lineEntry = '@dolusoft/query-protocol/line'
const lineFile = join(protocolDist, 'line.js')

/** The opt-in entries: the evaluator, its binding, DataTable and the cells. */
const localEntries = [
  '@dolusoft/query-protocol/local',
  lineEntry,
  '@dolusoft/query-table/local',
  '@dolusoft/query-table/data-table',
  '@dolusoft/query-table/cells'
]

// Relative specifiers of the built ES modules: `import … from './x.js'`,
// `export … from './x.js'`, `import './x.js'` and `import('./x.js')`. The
// dist is our own unminified Rolldown output, so a pattern is enough.
const relativePattern =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"](\.{1,2}\/[^'"]+)['"]/g

/** A built file that is only import and export statements (no code of its own). */
const onlyModuleSyntax = code =>
  code
    .replace(/\/\/#.*$/gm, '')
    .replace(/(?:import|export)\s*(?:[^;'"]*?\bfrom\s*)?['"][^'"]+['"];?/g, '')
    .replace(/export\s*\{[^}]*\};?/g, '')
    .trim() === ''

const problems = []

/** Sources of opt-in modules in the source map, or `null` without one. */
const localSources = (file, blockedSource) => {
  const map = `${file}.map`
  if (!existsSync(map)) {
    return null
  }
  const { sources = [] } = JSON.parse(readFileSync(map, 'utf8'))
  return sources.filter(source => blockedSource.test(source))
}

const packages = readdirSync(join(root, 'packages'), { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => join(root, 'packages', entry.name))

// 1. The built module graphs of the default entries and the protocol evaluator.
let visitedFiles = 0
const graphs = packages.flatMap(dir => {
  const { name, exports } = JSON.parse(
    readFileSync(join(dir, 'package.json'), 'utf8')
  )
  const entries = [
    {
      dir,
      name,
      target: exports['.'],
      blockedEntries: localEntries,
      blockedSource: /(^|\/)src\/(local|data-table|cells|line)\//
    }
  ]
  if (name === '@dolusoft/query-protocol') {
    entries.push({
      dir,
      name,
      target: exports['./local'],
      blockedEntries: [lineEntry],
      blockedSource: /(^|\/)src\/line\//
    })
  }
  return entries
})
for (const { dir, name, target, blockedEntries, blockedSource } of graphs) {
  const entry = join(dir, typeof target === 'string' ? target : target.default)
  if (!existsSync(entry)) {
    problems.push(`${rel(entry)} is missing: run pnpm build first`)
    continue
  }
  const seen = new Set()
  const queue = [entry]
  while (queue.length > 0) {
    const file = queue.shift()
    if (seen.has(file)) {
      continue
    }
    seen.add(file)
    const code = readFileSync(file, 'utf8')
    const via = `${name} (${rel(entry)} → ${rel(file)})`
    for (const specifier of specifiersOf(code)) {
      if (blockedEntries.includes(specifier)) {
        problems.push(`${via} imports ${specifier}`)
      }
    }
    const sources = localSources(file, blockedSource)
    if (sources === null) {
      if (!onlyModuleSyntax(code)) {
        problems.push(
          `${via} has code and no source map: its sources cannot be checked`
        )
      }
    } else if (sources.length > 0) {
      problems.push(`${via} bundles ${sources.join(', ')}`)
    }
    for (const [, specifier] of code.matchAll(relativePattern)) {
      const next = join(dirname(file), specifier)
      if (!existsSync(next)) {
        problems.push(`${via} imports ${specifier}, which is missing`)
        continue
      }
      queue.push(next)
    }
  }
  visitedFiles += seen.size
}

// 2. The size fixtures that use only default entries.
const localFiles = packages
  .flatMap(dir => [
    join(dir, 'dist', 'local.js'),
    join(dir, 'dist', 'data-table.js'),
    join(dir, 'dist', 'cells.js')
  ])
  .filter(file => existsSync(file))
/** The chunks of the dist that only the opt-in entries import. */
const localOnly = new Set([...localFiles, lineFile])
for (const dir of packages) {
  const dist = join(dir, 'dist')
  if (!existsSync(dist)) {
    continue
  }
  const importers = new Map()
  const files = readdirSync(dist)
    .filter(name => name.endsWith('.js'))
    .map(name => join(dist, name))
  for (const file of files) {
    for (const [, specifier] of readFileSync(file, 'utf8').matchAll(
      relativePattern
    )) {
      const imported = join(dirname(file), specifier)
      importers.set(imported, [...(importers.get(imported) ?? []), file])
    }
  }
  let grew = true
  while (grew) {
    grew = false
    for (const [file, from] of importers) {
      if (!localOnly.has(file) && from.every(f => localOnly.has(f))) {
        localOnly.add(file)
        grew = true
      }
    }
  }
}

/** The local-only dist files among the modules of a fixture's build. */
const localModulesOf = async (name, directory) => {
  const chunks = await buildFixture(name, directory)
  const moduleIds = chunks.flatMap(chunk => chunk.moduleIds)
  if (moduleIds.length === 0) {
    problems.push(`fixture ${name} has no module ids`)
  }
  return moduleIds
    .map(id => resolve(id.split('?')[0]))
    .filter(id => localOnly.has(id))
}

const fixtures = [
  'protocol',
  'server-query',
  'filter-input',
  'row-changes',
  'core'
]
for (const name of fixtures) {
  for (const id of await localModulesOf(name)) {
    problems.push(`fixture ${name} bundles ${rel(id)}`)
  }
}
for (const name of ['composable', 'component']) {
  for (const id of await localModulesOf(name, 'consumer')) {
    problems.push(`fixture ${name} bundles ${rel(id)}`)
  }
}
// The control: a fixture that does use /local must show it, or the check
// above could pass by not seeing the module ids at all.
const control = await localModulesOf('protocol-local')
if (!control.includes(join(protocolDist, 'local.js'))) {
  problems.push(
    'fixture protocol-local bundles no dist/local.js: the module ids are not read right'
  )
}
if (control.includes(lineFile)) {
  problems.push('fixture protocol-local bundles the filter line')
}
const lineControl = await localModulesOf('protocol-line')
if (
  !lineControl.includes(lineFile) ||
  lineControl.includes(join(protocolDist, 'local.js'))
) {
  problems.push(
    'fixture protocol-line must bundle the filter line and keep the evaluator out'
  )
}

// The binding's code is in dist/local.js, or, since DataTable shares it, in a
// chunk that only dist/local.js and dist/data-table.js import; a re-export
// file such as dist/local.js then leaves no module of its own in a bundle.
const vueDist = join(root, 'packages', 'vue', 'dist')
const dataTableFile = join(vueDist, 'data-table.js')
const cellsFile = join(vueDist, 'cells.js')
const bindingFile = file =>
  file !== dataTableFile && file !== cellsFile && dirname(file) === vueDist
const bindingControl = await localModulesOf('local-composable', 'consumer')
if (!bindingControl.some(bindingFile)) {
  problems.push(
    'fixture local-composable bundles no Vue binding file: the binding control is missing'
  )
}
for (const file of [dataTableFile, cellsFile]) {
  if (bindingControl.includes(file)) {
    problems.push(`fixture local-composable bundles ${rel(file)}`)
  }
}

// DataTable reaches both: its own entry and the binding.
const dataTableControl = await localModulesOf('data-table', 'consumer')
if (
  !dataTableControl.includes(dataTableFile) ||
  !dataTableControl.some(bindingFile)
) {
  problems.push(
    'fixture data-table bundles no Vue dist/data-table.js and binding chunk: the DataTable control is missing'
  )
}
if (dataTableControl.includes(cellsFile)) {
  problems.push('fixture data-table bundles Vue dist/cells.js')
}

// The cell components reach their own entry and nothing of the evaluator.
const cellsControl = await localModulesOf('cells', 'consumer')
if (!cellsControl.includes(cellsFile)) {
  problems.push(
    'fixture cells bundles no Vue dist/cells.js: the cells control is missing'
  )
}
for (const file of cellsControl.filter(id => id !== cellsFile)) {
  problems.push(`fixture cells bundles ${rel(file)}`)
}
// Nor the protocol: their labels come from a module that imports only types
// (K320-6). The layer rule sees direct imports only, so the bundle is read.
const cellsModules = (await buildFixture('cells', 'consumer'))
  .flatMap(chunk => chunk.moduleIds)
  .map(moduleId => resolve(moduleId.split('?')[0]))
for (const id of cellsModules.filter(file => file.startsWith(protocolDist))) {
  problems.push(`fixture cells bundles ${rel(id)} of the protocol`)
}
if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`check-entry-graph: ${problem}`)
  }
  console.error(
    'check-entry-graph: opt-in entry isolation failed (C-75, ADR 0026).'
  )
  process.exit(1)
}
console.log(
  `check-entry-graph: ${graphs.length} entry graphs (${visitedFiles} built files) and ${fixtures.length + 2} default fixtures keep opt-in entries isolated (${localOnly.size} opt-in files).`
)
