// The CSS leak scan (P5): the scripts of the table packages carry no styles
// in any form, not only as a `.css` file (scripts/check-no-css.mjs). One
// file is left out: the reference skin, `table.css` of the Vue package
// (ADR 0025), which is the stylesheet. Every other file of each table
// package's `dist/` and of its tarball is searched for the marks of a
// stylesheet or an animation written by script: a keyframes block, a style
// element, a rule inserted into a sheet, a constructed sheet, a Web
// Animations call and the keyframe names of the test skin's flash. The look
// of a flash, a pin or anything else lives in a skin (ADR 0011).
//
//   node scripts/check-css-leak.mjs   (after `pnpm build`; `pnpm
//   check:no-css-leak` checks first that dist/ is fresh)
//
// tests/repo/no-css-leak.spec.ts checks the marks on sample text.
import { existsSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { packages, packedFiles, walk } from './lib/workspace.mjs'

/** The marks of a stylesheet or a scripted animation; the name is reported. */
const marks = [
  ['@keyframes', /@keyframes/i],
  ['<style', /<style[\s>]/i],
  ['insertRule', /\binsertRule\b/],
  ['adoptedStyleSheets', /\badoptedStyleSheets\b/],
  ['CSSStyleSheet', /\bCSSStyleSheet\b/],
  ['.animate(', /\.animate\s*\(/],
  ['qt-flash keyframes', /\bqt-flash-(?:row|cell)-/]
]

/** The marks found in `text`. */
export const leaksIn = text =>
  marks.filter(([, pattern]) => pattern.test(text)).map(([name]) => name)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(import.meta.dirname, '..')
  const rel = path => relative(root, path).split(sep).join('/')
  const workspace = packages()
  // The reference skin in the Vue package (ADR 0025): the one stylesheet,
  // where a flash's keyframes belong, byte for byte its source
  // (check-no-css.mjs).
  const stylesheet = join(root, 'packages', 'vue', 'dist', 'table.css')
  const leaks = []
  let checked = 0
  for (const { dir } of workspace) {
    const dist = join(dir, 'dist')
    if (!existsSync(dist)) {
      console.error(`[check-css-leak] ${rel(dist)} is missing: run pnpm build`)
      process.exit(1)
    }
    const files = new Set([
      ...walk(dist),
      ...packedFiles(dir).map(({ file }) => file)
    ])
    for (const file of files) {
      if (
        /\.(png|jpe?g|gif|webp|ico|woff2?)$/i.test(file) ||
        file === stylesheet
      ) {
        continue
      }
      checked++
      for (const mark of leaksIn(readFileSync(file, 'utf8'))) {
        leaks.push(`${rel(file)}: ${mark}`)
      }
    }
  }
  if (leaks.length > 0) {
    console.error(
      `[check-css-leak] the packages must write no styles, but contain:\n  ${leaks.join('\n  ')}`
    )
    process.exit(1)
  }
  console.log(
    `[check-css-leak] no stylesheet or scripted animation in dist or in the tarballs (${workspace.length} packages, ${checked} files)`
  )
}
