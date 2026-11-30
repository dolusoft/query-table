import type { LineTerm } from './types'

const KEY_PATTERN = /^[A-Za-z_@][\w.@-]*$/

/** Splits a line into its terms. A quote may open right after `key:`; it runs to the next `"`. */
export function tokenizeLine(text: string): LineTerm[] {
  const terms: LineTerm[] = []
  let index = 0
  while (index < text.length) {
    if (/\s/.test(text[index])) {
      index++
      continue
    }
    const start = index
    let key = ''
    let colon = -1
    let scan = index
    while (scan < text.length && !/\s/.test(text[scan]) && text[scan] !== '"') {
      if (text[scan] === ':') {
        colon = scan
        break
      }
      scan++
    }
    if (colon > start && KEY_PATTERN.test(text.slice(start, colon))) {
      key = text.slice(start, colon).toLowerCase()
      index = colon + 1
    }
    let value = ''
    let unclosed = false
    if (text[index] === '"') {
      index++
      let closed = false
      while (index < text.length) {
        const char = text[index]
        if (char === '\\' && index + 1 < text.length) {
          value += text[index + 1]
          index += 2
          continue
        }
        if (char === '"') {
          closed = true
          index++
          break
        }
        value += char
        index++
      }
      unclosed = !closed
    } else {
      while (index < text.length && !/\s/.test(text[index])) {
        value += text[index]
        index++
      }
    }
    const term: LineTerm = {
      key,
      value,
      raw: text.slice(start, index),
      start,
      end: index
    }
    if (unclosed) {
      term.unclosed = true
    }
    terms.push(term)
  }
  return terms
}

/** A value as the line writes it: quoted when it would not survive the split on whitespace. */
export function quoteLineValue(value: string): string {
  if (value !== '' && !/[\s"\\]/.test(value)) {
    return value
  }
  return `"${value.replace(/[\\"]/g, char => `\\${char}`)}"`
}
