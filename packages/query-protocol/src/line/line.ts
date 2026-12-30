import type { FilterRule } from '../protocol/types'
import { columnTerms, rulesForColumn } from './columns'
import { groupingTerms, readGrouping, type GroupingKey } from './grouping'
import {
  markedValue,
  markOf,
  quoteLineValue,
  tokenizeLine,
  unmark
} from './terms'
import { formatTime, parseTime } from './time'
import type {
  LineKey,
  LineList,
  LineProblem,
  LineProblemReason,
  LineQuery,
  LineTerm,
  ParsedLine
} from './types'

/** Read the declared list's line, keeping the usable query and diagnostics in text order. */
export function parseLine(text: string, list: LineList): ParsedLine {
  const query: LineQuery = { sources: [], time: null, type: null, filters: [] }
  const terms = tokenizeLine(text)
  const problems: LineProblem[] = []
  const report = (term: LineTerm, reason: LineProblemReason) =>
    problems.push({ term, reason })
  const keys = new Set<string>(list.reservedKeys)
  const { timeReader } = list
  let nowMs: number | undefined
  const grouping: Record<GroupingKey, LineTerm[]> = {
    group: [],
    measure: [],
    sort: [],
    limit: []
  }

  for (const term of terms) {
    if (term.key === '') {
      report(term, 'bare-text')
      continue
    }
    if (term.unclosed) {
      report(term, 'unclosed-quote')
      continue
    }
    if (term.value === '') {
      report(term, 'missing-value')
      continue
    }

    const reserved = keys.has(term.key) ? (term.key as LineKey) : undefined
    switch (reserved) {
      case 'source': {
        const value = markedValue(term)
        const negated = value.startsWith('!')
        const names = (negated ? value.slice(1) : value)
          .split(',')
          .map(name => unmark(name).trim())
          .filter(Boolean)
        if (names.length === 0) {
          report(term, negated ? 'missing-value' : 'bad-value')
          break
        }
        const sources = negated ? (query.notSources ??= []) : query.sources
        for (const name of names) {
          if (
            !sources.some(source => source.toLowerCase() === name.toLowerCase())
          ) {
            sources.push(name)
          }
        }
        break
      }
      case 'time': {
        const time =
          timeReader &&
          parseTime(term.value, timeReader, () => (nowMs ??= timeReader.now()))
        if (!time) {
          report(term, 'bad-value')
          break
        }
        if (query.time !== null) {
          report(term, 'repeated')
        }
        query.time = time
        break
      }
      case 'type':
        if (query.type !== null) {
          report(term, 'repeated')
        }
        query.type = term.value
        break
      case 'group':
      case 'measure':
      case 'sort':
      case 'limit':
        grouping[reserved].push(term)
        break
      case 'no':
      case 'has': {
        const field = term.value.toLowerCase()
        const column = list.columns.find(
          candidate => candidate.field.toLowerCase() === field
        )
        if (!column) {
          report(term, 'unknown-key')
        } else if (column.filterable === false || keys.has(field)) {
          report(term, 'not-filterable')
        } else {
          query.filters.push({
            field: column.field,
            condition: reserved === 'no' ? 'IsNull' : 'IsNotNull'
          })
        }
        break
      }
      default: {
        const column = list.columns.find(
          candidate => candidate.field.toLowerCase() === term.key
        )
        if (!column) {
          report(term, 'unknown-key')
        } else if (column.filterable === false) {
          report(term, 'not-filterable')
        } else {
          const rules = rulesForColumn(column, markedValue(term))
          if (rules.length === 0) {
            report(term, 'bad-value')
          }
          for (const rule of rules) {
            if (typeof rule.value === 'string') {
              rule.value = unmark(rule.value)
            }
            query.filters.push(rule)
          }
        }
      }
    }
  }
  readGrouping(grouping, list, query, report)
  problems.sort((a, b) => a.term.start - b.term.start)
  return { query, terms, problems }
}

/** A `source:` term. A comma in a name, or a `!` before the first one, is literal. */
const sourceTerm = (names: readonly string[], negated: boolean): string => {
  const text = names.map(name => name.replace(/,/g, markOf)).join(',')
  return `source:${quoteLineValue(negated ? `!${text}` : text.replace(/^!/, markOf))}`
}

/** Write the declared keys, then columns in first-occurrence order, then the grouping. */
export function formatLine(query: LineQuery, list: LineList): string {
  const terms: string[] = []
  const keys = list.reservedKeys
  if (keys.includes('source')) {
    if (query.sources.length > 0) {
      terms.push(sourceTerm(query.sources, false))
    }
    if (query.notSources?.length) {
      terms.push(sourceTerm(query.notSources, true))
    }
  }
  if (query.time && list.timeReader && keys.includes('time')) {
    terms.push(
      `time:${quoteLineValue(formatTime(query.time, list.timeReader))}`
    )
  }
  if (query.type && keys.includes('type')) {
    terms.push(`type:${quoteLineValue(query.type)}`)
  }
  const byField = new Map<string, FilterRule[]>()
  for (const rule of query.filters) {
    const field = rule.field.toLowerCase()
    const rules = byField.get(field)
    if (rules) {
      rules.push(rule)
    } else {
      byField.set(field, [rule])
    }
  }
  for (const [field, rules] of byField) {
    const column = list.columns.find(
      candidate => candidate.field.toLowerCase() === field
    )
    if (
      column &&
      column.filterable !== false &&
      !keys.some(key => key === field)
    ) {
      terms.push(...columnTerms(column, rules, keys))
    }
  }
  return [...terms, ...groupingTerms(query, list)].join(' ')
}
