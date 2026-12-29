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

/**
 * Inside the line module an escaped `,`, `!` or `*` is held as a mark, so the
 * grammar does not read it as an operator. A mark is the character moved by this
 * offset, onto a Unicode noncharacter (U+FDDC, U+FDD1, U+FDDA): those are
 * reserved for internal use and stand for no text.
 */
const MARK_OFFSET = 0xfdb0

export const markOf = (char: string): string =>
  String.fromCharCode(char.charCodeAt(0) + MARK_OFFSET)

/** `text` with its marks as the characters they stand for. */
export const unmark = (text: string): string =>
  text.replace(/[\uFDD1\uFDDA\uFDDC]/g, mark =>
    String.fromCharCode(mark.charCodeAt(0) - MARK_OFFSET)
  )

/** The value of a term with `\,`, `\!` and `\*` inside quotes as marks (ADR 0027). */
export function markedValue(term: LineTerm): string {
  const written = term.raw.slice(term.key.length + 1)
  return written.startsWith('"')
    ? written
        .slice(1, -1)
        .replace(/\\(.)/gs, (_, char: string) => char.replace(/[,!*]/g, markOf))
    : written
}

/** A value as the line writes it: quoted when it would not survive the split on whitespace. */
export function quoteLineValue(value: string): string {
  // A mark is written as the escape it stands for.
  const escaped = value.replace(
    /[\\"\uFDD1\uFDDA\uFDDC]/g,
    char => `\\${unmark(char)}`
  )
  return value !== '' && value === escaped && !/\s/.test(value)
    ? value
    : `"${escaped}"`
}
