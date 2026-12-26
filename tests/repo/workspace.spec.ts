import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, describe, expect, it } from 'vitest'

// scripts/lib/workspace.mjs: the package list and the file walk the scripts
// share. `packedFiles` runs pnpm on a built package, so `pnpm check:package`
// and `pnpm check:no-css-leak` cover it, not this spec.

const root = join(import.meta.dirname, '..', '..')
const { packages, walk } = (await import(
  pathToFileURL(join(root, 'scripts', 'lib', 'workspace.mjs')).href
)) as {
  packages: (
    from?: string
  ) => { name: string; dir: string; manifest: { name: string } }[]
  walk: (dir: string, enter?: (name: string) => boolean) => string[]
}

describe('packages()', () => {
  it('lists the three packages, sorted by directory name', () => {
    expect(
      packages().map(({ name, manifest }) => [name, manifest.name])
    ).toEqual([
      ['query-protocol', '@dolusoft/query-protocol'],
      ['query-table-core', '@dolusoft/query-table-core'],
      ['vue', '@dolusoft/query-table']
    ])
  })
})

describe('packages() without a package', () => {
  const empty = mkdtempSync(join(tmpdir(), 'query-table-empty-'))
  afterAll(() => rmSync(empty, { recursive: true, force: true }))

  it('throws, so no check passes on an empty list', () => {
    expect(() => packages(empty)).toThrow('no package found')
  })
})

describe('walk()', () => {
  const dir = mkdtempSync(join(tmpdir(), 'query-table-walk-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'a', 'types'), { recursive: true })
  for (const file of ['x.js', 'a/y.js', 'a/types/z.d.ts']) {
    writeFileSync(join(dir, file), '')
  }
  const found = (enter?: (name: string) => boolean) =>
    walk(dir, enter)
      .map(file => relative(dir, file).split(sep).join('/'))
      .sort()

  it('returns the files at any depth', () => {
    expect(found()).toEqual(['a/types/z.d.ts', 'a/y.js', 'x.js'])
  })

  it('leaves out the directories `enter` refuses', () => {
    expect(found(name => name !== 'types')).toEqual(['a/y.js', 'x.js'])
  })
})
