import type {
  FilterColumn,
  FilterCondition,
  FilterRule
} from '../protocol/types'

/** A key with line semantics supplied by the protocol. The list opts into each key. */
export type LineKey = 'source' | 'time' | 'type' | 'no' | 'has'

export interface LineColumn extends FilterColumn {
  filterable?: boolean
  /** The comparisons and ranges this column offers. */
  filterConditions?: readonly FilterCondition[]
}

export interface LineList {
  reservedKeys: readonly LineKey[]
  columns: readonly LineColumn[]
  /** Required to read or write the declared `time:` key. */
  timeReader?: TimeReader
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

export interface LineQuery {
  sources: string[]
  notSources?: string[]
  time: LineTime | null
  type: string | null
  filters: FilterRule[]
}

export interface LineTerm {
  /** Lowercase key, or an empty string for a term without a key. */
  key: string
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

export interface LineProblem {
  term: LineTerm
  reason: LineProblemReason
}

export interface ParsedLine {
  query: LineQuery
  terms: LineTerm[]
  problems: LineProblem[]
}
