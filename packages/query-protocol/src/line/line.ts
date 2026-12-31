import type { FilterRule } from '../protocol/types'
import { textOf } from '../grammar/draft'
import {
  columnTerms,
  findColumn,
  rulesForColumn,
  rulesOfCondition
} from './columns'
import { groupingTerms, readGrouping, type GroupingKey } from './grouping'
import {
  lineName,
  markedValue,
  markOf,
  quoteLineValue,
  tokenizeLine,
  unmark
} from './terms'
import { formatTime, parseTime } from './time'
import type {
  LineCondition,
  LineKey,
  LineList,
  LineProblem,
  LineProblemReason,
  LineQuery,
  LineTerm,
  LineWord,
  ParsedLine
} from './types'

/**
 * The words of every list with `grammar: 2`: the keys of the language, then the
 * names kept for keys that are decided but not built (ADR 0031).
 */
const LANGUAGE_WORDS: readonly LineWord[] = [
  'source',
  'time',
  'type',
  'no',
  'has',
  'group',
  'measure',
  'sort',
  'limit',
  'nonempty',
  'alert',
  'window',
  'cooldown',
  'threshold'
].map(name => ({ name }))

const findWord = (list: LineList, key: string): LineWord | undefined =>
  [...(list.words ?? []), ...LANGUAGE_WORDS].find(
    ({ name }) => name.toLowerCase() === key.toLowerCase()
  )

/** Read the declared list's line, keeping the usable query and diagnostics in text order. */
export function parseLine(text: string, list: LineList): ParsedLine {
  const query: LineQuery = { sources: [], time: null, type: null, filters: [] }
  const terms = tokenizeLine(text, list)
  const problems: LineProblem[] = []
  const report = (term: LineTerm, reason: LineProblemReason) =>
    problems.push({ term, reason })
  const keys = new Set<string>(list.reservedKeys)
  const readRules = list.grammar === 2 ? rulesOfCondition : rulesForColumn
  const keep = (rules: FilterRule[]) => {
    if (list.grammar === 2) {
      ;(query.where ??= []).push({ rules })
    } else {
      query.filters.push(...rules)
    }
  }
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

    const reserved =
      keys.has(term.key) && !term.quotedKey ? (term.key as LineKey) : undefined
    const word =
      list.grammar === 2 &&
      !reserved &&
      !term.quotedKey &&
      findWord(list, term.key)
    if (word) {
      if (!word.offered) {
        report(term, 'not-here')
        continue
      }
      query.words ??= {}
      if (word.name in query.words) {
        report(term, 'repeated')
      }
      query.words[word.name] = term.value
      continue
    }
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
        const column = findColumn(list, field)
        if (!column) {
          report(term, 'unknown-key')
        } else if (
          column.filterable === false ||
          (list.grammar !== 2 && keys.has(field))
        ) {
          report(term, 'not-filterable')
        } else {
          keep([
            {
              field: column.field,
              condition: reserved === 'no' ? 'IsNull' : 'IsNotNull'
            }
          ])
        }
        break
      }
      default: {
        const column = findColumn(list, term.key)
        if (!column) {
          report(term, 'unknown-key')
        } else if (column.filterable === false) {
          report(term, 'not-filterable')
        } else {
          const rules = readRules(column, markedValue(term))
          if (rules.length === 0) {
            report(term, 'bad-value')
            break
          }
          for (const rule of rules) {
            if (typeof rule.value === 'string') {
              rule.value = unmark(rule.value)
            }
          }
          keep(rules)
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

const upperOf = (rule: FilterRule): string =>
  'value2' in rule ? textOf(rule.value2) : ''

const sameRule = (a: FilterRule, b: FilterRule): boolean =>
  a.field.toLowerCase() === b.field.toLowerCase() &&
  a.condition === b.condition &&
  textOf(a.value) === textOf(b.value) &&
  upperOf(a) === upperOf(b)

/** The term of a condition, or none when no one term reads back as all of it. */
function conditionTerm({ rules }: LineCondition, list: LineList): string[] {
  const column = rules.length > 0 && findColumn(list, rules[0].field)
  if (!column) {
    return []
  }
  const terms = columnTerms(
    { ...column, filterDefaultCondition: 'Equal' },
    rules,
    list.reservedKeys,
    lineName(column.field, findWord(list, column.field) !== undefined)
  )
  const { where = [] } = parseLine(terms.join(' '), list).query
  return where.length === 1 &&
    where[0].rules.length === rules.length &&
    where[0].rules.every((rule, index) => sameRule(rule, rules[index]))
    ? terms
    : []
}

/** Write the declared keys, then the conditions, or the columns in first-occurrence order, then the grouping. */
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
  if (list.grammar === 2) {
    for (const { name, offered } of list.words ?? []) {
      const text = query.words?.[name]
      if (offered && text) {
        terms.push(`${name}:${quoteLineValue(text)}`)
      }
    }
    for (const condition of query.where ?? []) {
      terms.push(...conditionTerm(condition, list))
    }
  }
  const byField = new Map<string, FilterRule[]>()
  for (const rule of list.grammar === 2 ? [] : query.filters) {
    const field = rule.field.toLowerCase()
    const rules = byField.get(field)
    if (rules) {
      rules.push(rule)
    } else {
      byField.set(field, [rule])
    }
  }
  for (const [field, rules] of byField) {
    const column = findColumn(list, field)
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
