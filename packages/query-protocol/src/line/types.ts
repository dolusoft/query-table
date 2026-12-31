import type {
  FilterColumn,
  FilterCondition,
  FilterRule,
  SortDirection
} from '../protocol/types'

/** A key with line semantics supplied by the protocol. The list opts into each key. */
export type LineKey =
  | 'source'
  | 'time'
  | 'type'
  | 'no'
  | 'has'
  | 'group'
  | 'measure'
  | 'sort'
  | 'limit'

export type LineMeasureFunction = 'count' | 'sum' | 'avg' | 'min' | 'max'

/** `count` alone counts rows; with a field, the rows where that column has a value. */
export type LineMeasure =
  | { function: 'count'; field?: string }
  | { function: Exclude<LineMeasureFunction, 'count'>; field: string }

export type LineSort =
  | { field: string; direction: SortDirection }
  | { measure: LineMeasure; direction: SortDirection }

export interface LineColumn extends FilterColumn {
  filterable?: boolean
  /** The comparisons and ranges this column offers. */
  filterConditions?: readonly FilterCondition[]
  /** `group:` can name this column. */
  groupable?: boolean
  /** The functions `measure:` can apply to this column. */
  measures?: readonly LineMeasureFunction[]
  /** `sort:` can name this column in a line without `group:`. */
  sortable?: boolean
}

/**
 * A word a place adds to the line, such as `title:`. Its value is one text that
 * the caller gives a meaning. Declared, it is no column on this list any more;
 * a column of that name is written in quotes.
 */
export interface LineWord {
  name: string
  /** Whether this list takes the word. Without it the word is refused as `not-here`. */
  offered?: boolean
}

export interface LineList {
  /**
   * `2` gives every term its own condition in `where` and leaves `filters`
   * empty; a bare value is `Equal` on every column, and a `bool`, `date` or
   * `datetime` column takes a list and `!`. Absent, the line is read as before.
   */
  grammar?: 2
  reservedKeys: readonly LineKey[]
  columns: readonly LineColumn[]
  /** Read with `grammar: 2` only. */
  words?: readonly LineWord[]
  /** Required to read or write the declared `time:` key. */
  timeReader?: TimeReader
  /** The most columns `group:` takes. No maximum when absent. */
  maxGroups?: number
  /** The most measures `measure:` takes. No maximum when absent. */
  maxMeasures?: number
  /** The highest `limit:`. A higher one is refused, never lowered. */
  maxLimit?: number
}

export type LinePeriod = 'day' | 'month' | 'year'

/** Local calendar fields. Month and day start at one. */
export interface LineWallClock {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

/** UTC epoch milliseconds, with an exclusive end. */
export interface LineTimeRange {
  startMs: number
  endMs: number
}

/** A preset keeps its catalogue id and the window resolved for this parse. */
export interface LinePreset extends LineTimeRange {
  preset: string
}

export type LineTime = LineTimeRange | LinePreset

/** Time operations bound to the caller's clock, zone, locale and preset catalogue. */
export interface TimeReader {
  now(): number
  resolvePreset(name: string, nowMs: number): LinePreset | null
  formatPreset(preset: string): string
  wallClockToUtc(wall: LineWallClock): number | null
  utcToWallClock(ms: number): LineWallClock
  /** Advance by one calendar period in the caller's zone. */
  addPeriod(ms: number, unit: LinePeriod): number
  /** Read a localized endpoint or the start of a localized calendar period. */
  parseLocalized?(
    text: string,
    precision: 'clock' | LinePeriod
  ): LineWallClock | null
  formatLocalized?(
    wall: LineWallClock,
    precision: 'clock' | LinePeriod
  ): string | null
}

/**
 * What one term says. Its rules combine with OR, or with AND when all of them
 * are negative (`NotEqual`, `NotContains`).
 */
export interface LineCondition {
  rules: FilterRule[]
}

export interface LineQuery {
  sources: string[]
  notSources?: string[]
  time: LineTime | null
  type: string | null
  filters: FilterRule[]
  /**
   * The conditions of a list with `grammar: 2`, in text order. They combine
   * with AND, on one column too. Absent when the line has none.
   */
  where?: LineCondition[]
  /** The text of each word in the line, by its declared name. Absent when there is none. */
  words?: Record<string, string>
  /** The grouped columns, in order. Like the fields below, absent when the line does not say it. */
  groups?: string[]
  /** What each group is measured by. Groups without measures are counted. */
  measures?: LineMeasure[]
  /** One entry for now. */
  sort?: LineSort[]
  /** The most rows of the whole result: groups with `groups`, plain rows without. */
  limit?: number
}

export interface LineTerm {
  /** Lowercase key, or an empty string for a term without a key. */
  key: string
  /** The key was written in quotes, so it names a column and never a word. */
  quotedKey?: true
  value: string
  raw: string
  /** UTF-16 offsets in the input, with an exclusive end. */
  start: number
  end: number
  unclosed?: boolean
}

export type LineProblemReason =
  | 'bare-text'
  | 'unknown-key'
  | 'not-filterable'
  | 'bad-value'
  | 'missing-value'
  | 'unclosed-quote'
  | 'repeated'
  /** The column exists, but the list does not offer it for this key or function. */
  | 'not-offered'
  /** More groups or measures, or a higher limit, than the list allows. */
  | 'too-many'
  /** A measure, or an order by one, without a valid `group:`. */
  | 'needs-group'
  /** With a group, an order by something that is not grouped or measured. */
  | 'not-selected'
  /** A word this list does not take. Only with `grammar: 2`. */
  | 'not-here'

export interface LineProblem {
  term: LineTerm
  reason: LineProblemReason
}

export interface ParsedLine {
  query: LineQuery
  terms: LineTerm[]
  problems: LineProblem[]
}
