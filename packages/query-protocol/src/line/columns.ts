import { columnTypeOf } from '../grammar/column-type'
import { draftFromRules, rulesFromDraft, textOf } from '../grammar/draft'
import { parseFilterInput } from '../grammar/parse-filter-input'
import { parseShortcuts, serializeFilterRules } from '../grammar/shortcuts'
import type { ColumnType, FilterRule } from '../protocol/types'
import { markOf, quoteLineValue, unmark } from './terms'
import type { LineColumn, LineKey, LineList } from './types'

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
// The filter input of these types takes one value; a condition takes a list.
const SINGLE_VALUE_TYPES = new Set(['bool', 'date', 'datetime'])

export function findColumn(
  list: LineList,
  name: string
): LineColumn | undefined {
  const field = name.toLowerCase()
  return list.columns.find(column => column.field.toLowerCase() === field)
}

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

const isNegative = ({ condition }: FilterRule): boolean =>
  condition === 'NotEqual' || condition === 'NotContains'

/** The values of a type whose filter input takes one: a list, and `!`, as numbers have. */
function rulesOfList(column: LineColumn, segments: string[]): FilterRule[] {
  if (segments.length === 1 && !segments[0].startsWith('!')) {
    return rulesForColumn(column, segments[0])
  }
  return segments.flatMap(segment => {
    const negated = segment.startsWith('!')
    const rules = rulesForColumn(column, negated ? segment.slice(1) : segment)
    // A comparison or a range is no value of a list.
    return rules.flatMap(({ field, condition, value }): FilterRule[] =>
      condition === 'Equal' && value !== undefined
        ? [{ field, condition: negated ? 'NotEqual' : 'Equal', value }]
        : []
    )
  })
}

/**
 * The rules of one condition (ADR 0030), or none when a value does not read
 * or when positive and negative values stand together.
 */
export function rulesOfCondition(
  column: LineColumn,
  value: string
): FilterRule[] {
  const target: LineColumn = { ...column, filterDefaultCondition: 'Equal' }
  const segments = value
    .split(',')
    .map(segment => segment.trim())
    .filter(Boolean)
  const rules = SINGLE_VALUE_TYPES.has(columnTypeOf(column))
    ? rulesOfList(target, segments)
    : rulesForColumn(target, value)
  const negative = rules.filter(isNegative).length
  return rules.length === segments.length &&
    (negative === 0 || negative === rules.length)
    ? rules
    : []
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
  keys: readonly LineKey[],
  /** Of a condition: the column name as its term starts. Every type then takes a list. */
  name?: string
): string[] {
  const { field } = column
  const type = columnTypeOf(column)
  const listed = DASH_RANGE_TYPES.has(type)
  const start = name ?? field
  const terms: string[] = []
  const plain: string[] = []
  const flushPlain = () => {
    if (plain.length > 0) {
      terms.push(`${start}:${quoteLineValue(plain.join(','))}`)
      plain.length = 0
    }
  }
  let previousNegated = false
  for (const rule of rules) {
    if (rule.condition === 'IsNull' || rule.condition === 'IsNotNull') {
      const key = rule.condition === 'IsNull' ? 'no' : 'has'
      if (keys.includes(key)) {
        flushPlain()
        terms.push(
          `${key}:${name === undefined ? field : quoteLineValue(field)}`
        )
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
        terms.push(`${start}:${quoteLineValue(value)}`)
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
          `${start}:${quoteLineValue(comparison[0] + valueText(type, rule))}`
        )
      }
      continue
    }
    const negated = rule.condition === 'NotEqual'
    if (
      (listed && negated !== previousNegated) ||
      (!listed && name === undefined && type !== 'string')
    ) {
      flushPlain()
    }
    plain.push(valueText(type, rule))
    previousNegated = negated
  }
  flushPlain()
  return terms
}
