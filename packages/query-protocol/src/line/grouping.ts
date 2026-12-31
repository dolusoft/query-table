import { quoteLineValue } from './terms'
import type {
  LineColumn,
  LineKey,
  LineList,
  LineMeasure,
  LineMeasureFunction,
  LineProblemReason,
  LineQuery,
  LineSort,
  LineTerm
} from './types'

// The keys that say what to count, per what, in which order and how many (ADR 0028).

export type GroupingKey = Extract<
  LineKey,
  'group' | 'measure' | 'sort' | 'limit'
>

type Report = (term: LineTerm, reason: LineProblemReason) => void
/** What a value stands for, or why the list refuses it. */
type Read<T extends object | number> = T | LineProblemReason

const CALL = /^(count|sum|avg|min|max)\((.+)\)$/i
const COUNT: LineMeasure = { function: 'count' }

const sameName = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase()

const measureName = ({ function: name, field }: LineMeasure): string =>
  field === undefined ? name : `${name}(${field})`

const findColumn = (list: LineList, name: string): LineColumn | undefined =>
  list.columns.find(column => sameName(column.field, name))

function readColumn(
  list: LineList,
  name: string,
  offered: (column: LineColumn) => boolean | undefined
): Read<LineColumn> {
  // A name with one of these characters cannot be told from the grammar.
  if (name === '' || /[,()]/.test(name)) {
    return 'bad-value'
  }
  const column = findColumn(list, name)
  if (!column) {
    return 'unknown-key'
  }
  return offered(column) ? column : 'not-offered'
}

function readMeasure(list: LineList, name: string): Read<LineMeasure> {
  if (sameName(name, 'count')) {
    return { function: 'count' }
  }
  const call = CALL.exec(name)
  if (!call) {
    return 'bad-value'
  }
  const measure = call[1].toLowerCase() as LineMeasureFunction
  const column = readColumn(list, call[2].trim(), ({ measures }) =>
    measures?.includes(measure)
  )
  return typeof column === 'string'
    ? column
    : { function: measure, field: column.field }
}

/** Read every name of a list, once each. One bad name refuses them all. */
function readNames<T extends object>(
  value: string,
  read: (name: string) => Read<T>,
  nameOf: (item: T) => string,
  max = Infinity
): Read<T[]> {
  const items = new Map<string, T>()
  for (const name of value.split(',')) {
    const item = read(name.trim())
    if (typeof item === 'string') {
      return item
    }
    if (!items.has(nameOf(item))) {
      items.set(nameOf(item), item)
    }
  }
  return items.size > max ? 'too-many' : [...items.values()]
}

function readGroups(value: string, list: LineList): Read<string[]> {
  const columns = readNames(
    value,
    name => readColumn(list, name, ({ groupable }) => groupable),
    ({ field }) => field,
    list.maxGroups
  )
  return typeof columns === 'string'
    ? columns
    : columns.map(({ field }) => field)
}

function readMeasures(
  value: string,
  list: LineList,
  groups: string[] | undefined
): Read<LineMeasure[]> {
  const measures = readNames(
    value,
    name => readMeasure(list, name),
    measureName,
    list.maxMeasures
  )
  return typeof measures === 'string' || groups ? measures : 'needs-group'
}

function readSort(
  value: string,
  list: LineList,
  groups: string[] | undefined,
  measures: LineMeasure[] = [COUNT]
): Read<LineSort> {
  const direction = value.startsWith('-') ? 'desc' : 'asc'
  const name = (direction === 'desc' ? value.slice(1) : value).trim()
  // With a group `count` is the measure, also when a column has that name.
  const isMeasure =
    CALL.test(name) ||
    (sameName(name, 'count') && (groups || !findColumn(list, name)))
  if (isMeasure) {
    const measure = readMeasure(list, name)
    if (typeof measure === 'string') {
      return measure
    }
    if (!groups) {
      return 'needs-group'
    }
    return measures.some(item => measureName(item) === measureName(measure))
      ? { measure, direction }
      : 'not-selected'
  }
  const column = readColumn(
    list,
    name,
    ({ sortable }) => groups !== undefined || sortable
  )
  if (typeof column === 'string') {
    return column
  }
  return groups && !groups.includes(column.field)
    ? 'not-selected'
    : { field: column.field, direction }
}

function readLimit(value: string, { maxLimit }: LineList): Read<number> {
  const limit = Number(value)
  if (!/^\d+$/.test(value) || limit < 1 || !Number.isSafeInteger(limit)) {
    return 'bad-value'
  }
  return maxLimit !== undefined && limit > maxLimit ? 'too-many' : limit
}

/** The last valid term of a key counts, as for `time` and `type`. */
function lastValid<T extends object | number>(
  terms: readonly LineTerm[],
  read: (value: string) => Read<T>,
  report: Report
): T | undefined {
  let last: T | undefined
  for (const term of terms) {
    const value = read(term.value)
    if (typeof value === 'string') {
      report(term, value)
      continue
    }
    if (last !== undefined) {
      report(term, 'repeated')
    }
    last = value
  }
  return last
}

/** Read the terms once the whole line is known, so their order does not matter. */
export function readGrouping(
  terms: Readonly<Record<GroupingKey, LineTerm[]>>,
  list: LineList,
  query: LineQuery,
  report: Report
): void {
  const groups = lastValid(
    terms.group,
    value => readGroups(value, list),
    report
  )
  const measures = lastValid(
    terms.measure,
    value => readMeasures(value, list, groups),
    report
  )
  const sort = lastValid(
    terms.sort,
    value => readSort(value, list, groups, measures),
    report
  )
  const limit = lastValid(terms.limit, value => readLimit(value, list), report)
  if (groups) {
    query.groups = groups
  }
  if (measures) {
    query.measures = measures
  }
  if (sort) {
    query.sort = [sort]
  }
  if (limit !== undefined) {
    query.limit = limit
  }
}

const sortName = (item: LineSort): string =>
  (item.direction === 'desc' ? '-' : '') +
  ('field' in item ? item.field : measureName(item.measure))

/** What the list reads for `names`, if it is the same names in its spelling. */
function readBack<T>(
  names: readonly string[],
  read: Read<T[]>,
  nameOf: (item: T) => string
): T[] | undefined {
  return typeof read !== 'string' &&
    names.every(name => read.some(item => sameName(nameOf(item), name)))
    ? read
    : undefined
}

/**
 * Write the grouping terms of a query. A term the list would not read back as
 * the same value is left out, together with the terms that need it.
 */
export function groupingTerms(query: LineQuery, list: LineList): string[] {
  const { groups = [], measures = [], sort = [], limit } = query
  const declares = (key: GroupingKey) => list.reservedKeys.includes(key)
  const terms: string[] = []
  const write = (key: GroupingKey, value: string) => {
    terms.push(`${key}:${quoteLineValue(value)}`)
  }

  const writtenGroups =
    groups.length > 0 && declares('group')
      ? readBack(groups, readGroups(groups.join(','), list), name => name)
      : undefined
  if (writtenGroups) {
    write('group', writtenGroups.join(','))
  }

  const measureNames = measures.map(measureName)
  const writtenMeasures =
    measures.length > 0 && declares('measure')
      ? readBack(
          measureNames,
          readMeasures(measureNames.join(','), list, writtenGroups),
          measureName
        )
      : undefined
  if (writtenMeasures) {
    write('measure', writtenMeasures.map(measureName).join(','))
  }

  // The order of groups means nothing for the rows that are left without them.
  const sortable = groups.length === 0 || writtenGroups !== undefined
  if (sort.length === 1 && sortable && declares('sort')) {
    const name = sortName(sort[0])
    // A measure that was not written cannot be named; without any, `count` can.
    const selected = measures.length > 0 ? (writtenMeasures ?? []) : undefined
    const read = readSort(name, list, writtenGroups, selected)
    // `count` is a column or the measure, and a column name can start with `-`.
    if (
      typeof read !== 'string' &&
      'field' in read === 'field' in sort[0] &&
      read.direction === sort[0].direction &&
      sameName(sortName(read), name)
    ) {
      write('sort', sortName(read))
    }
  }

  if (
    limit !== undefined &&
    declares('limit') &&
    readLimit(String(limit), list) === limit
  ) {
    write('limit', String(limit))
  }
  return terms
}
