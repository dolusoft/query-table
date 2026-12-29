import { columnTypeOf } from '../grammar/column-type'
import { draftFromRules, rulesFromDraft, textOf } from '../grammar/draft'
import { parseFilterInput } from '../grammar/parse-filter-input'
import { parseShortcuts, serializeFilterRules } from '../grammar/shortcuts'
import type { ColumnType, FilterRule } from '../protocol/types'
import { markOf, quoteLineValue, unmark } from './terms'
import type { LineColumn, LineKey } from './types'

const COMPARISONS = [
  ['>=', 'GreaterThanOrEqual'],
  ['<=', 'LessThanOrEqual'],
  ['>', 'GreaterThan'],
  ['<', 'LessThan']
] as const

// A dash can separate two numbers (including negatives) or two IP addresses.
// Dates have their own dashes and require the explicit two-dot separator.
const DASH_RANGE = /^(-?[^-,]+)-(-?[^-,]+)$/
const DASH_RANGE_TYPES = new Set(['number', 'integer', 'ip'])

export function rulesForColumn(
  column: LineColumn,
  value: string
): FilterRule[] {
  for (const [operator, condition] of COMPARISONS) {
    if (
      value.startsWith(operator) &&
      column.filterConditions?.includes(condition)
    ) {
      const rules = parseFilterInput(
        value.slice(operator.length),
        column,
        condition
      )
      return rules.length === 1 ? rules : []
    }
  }
  if (column.filterConditions?.includes('Between')) {
    // The comma, `!` and `*` are no operators in a bound.
    const bounds = unmark(value).split('..')
    if (bounds.length === 2) {
      return rulesFromDraft(column, {
        text: bounds[0],
        text2: bounds[1],
        condition: 'Between'
      })
    }
    const dashed = DASH_RANGE_TYPES.has(columnTypeOf(column))
      ? DASH_RANGE.exec(value)
      : null
    if (dashed) {
      const rules = rulesFromDraft(column, {
        text: dashed[1],
        text2: dashed[2],
        condition: 'Between'
      })
      if (rules.length > 0) {
        return rules
      }
    }
  }
  return parseFilterInput(value, column, null)
}

/**
 * A rule's value with its operator. In a text value that would read back as
 * another rule, every `,`, `!` and `*` is marked as literal (ADR 0027).
 */
function valueText(type: ColumnType, rule: FilterRule): string {
  const { condition } = rule
  const value = textOf(rule.value)
  const write = (text: string) =>
    serializeFilterRules([{ condition, value: text }])
  const text = write(value)
  const [read] = parseShortcuts(text, condition)
  return type !== 'string' ||
    (read?.value === value && read.condition === condition)
    ? text
    : write(value.replace(/[,!*]/g, markOf))
}

export function columnTerms(
  column: LineColumn,
  rules: readonly FilterRule[],
  keys: readonly LineKey[]
): string[] {
  const { field } = column
  const type = columnTypeOf(column)
  const listed = DASH_RANGE_TYPES.has(type)
  const terms: string[] = []
  const plain: string[] = []
  const flushPlain = () => {
    if (plain.length > 0) {
      terms.push(`${field}:${quoteLineValue(plain.join(','))}`)
      plain.length = 0
    }
  }
  let previousNegated = false
  for (const rule of rules) {
    if (rule.condition === 'IsNull' || rule.condition === 'IsNotNull') {
      const key = rule.condition === 'IsNull' ? 'no' : 'has'
      if (keys.includes(key)) {
        flushPlain()
        terms.push(`${key}:${field}`)
      }
      continue
    }
    if (rule.condition === 'Between') {
      let value: string | undefined
      if (column.filterConditions?.includes('Between')) {
        value = `${textOf(rule.value)}..${textOf(rule.value2)}`
      } else if (type === 'ip') {
        // A CIDR may have produced a range even without an explicit range operator.
        const draft = draftFromRules(column, [rule])
        if (draft.condition === null) {
          value = draft.text
        }
      }
      if (value !== undefined) {
        flushPlain()
        terms.push(`${field}:${quoteLineValue(value)}`)
      }
      continue
    }
    const comparison = COMPARISONS.find(
      ([, condition]) => condition === rule.condition
    )
    if (comparison) {
      if (column.filterConditions?.includes(rule.condition)) {
        flushPlain()
        terms.push(
          `${field}:${quoteLineValue(comparison[0] + valueText(type, rule))}`
        )
      }
      continue
    }
    const negated = rule.condition === 'NotEqual'
    if (
      (listed && negated !== previousNegated) ||
      (!listed && type !== 'string')
    ) {
      flushPlain()
    }
    plain.push(valueText(type, rule))
    previousNegated = negated
  }
  flushPlain()
  return terms
}
