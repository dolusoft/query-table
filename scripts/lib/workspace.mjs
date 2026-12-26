// The packages of the workspace and their files, for the scripts that check,
// measure or pack them. The package list is the packages/ directory: a
// package is added or removed there, not in the scripts. The one list to
// write by hand is the allow-list of check-deps.mjs, a fence that fails
// until a new package is named in it (P11).
import { execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', '..')

/**
 * The packages in packages/, sorted by directory name: the directory name,
 * its absolute path and its package.json.
 */
export const packages = () =>
  readdirSync(join(root, 'packages'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
    .map(name => {
      const dir = join(root, 'packages', name)
      return {
        name,
        dir,
        manifest: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      }
    })

/** The files under `dir`, at any depth; `enter` says which directories count. */
export const walk = (dir, enter = () => true) =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (!entry.isDirectory()) {
      return [path]
    }
    return enter(entry.name) ? walk(path, enter) : []
  })

/**
 * The files in the tarball of the package in `dir`, listed by `pnpm pack`,
 * the tool the release packs with: `path` in the tarball, `file` on disk.
 * pnpm adds the LICENSE.md of the workspace root to a package without one.
 */
export const packedFiles = dir =>
  JSON.parse(
    execSync('pnpm pack --dry-run --json', { cwd: dir, encoding: 'utf8' })
  ).files.map(({ path }) => {
    const own = join(dir, path)
    return { path, file: existsSync(own) ? own : join(root, path) }
  })
