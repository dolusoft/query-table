import type {
  LinePeriod,
  LineTime,
  LineTimeRange,
  LineWallClock,
  TimeReader
} from './types'

const ISO_WALL = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/
const ISO_PERIOD = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/
const PERIODS = ['day', 'month', 'year'] as const

function toWall(match: RegExpExecArray): LineWallClock {
  return {
    year: Number(match[1]),
    month: Number(match[2] ?? 1),
    day: Number(match[3] ?? 1),
    hour: Number(match[4] ?? 0),
    minute: Number(match[5] ?? 0),
    second: Number(match[6] ?? 0)
  }
}

function toMs(wall: LineWallClock, reader: TimeReader): number | null {
  const leap =
    wall.year % 4 === 0 && (wall.year % 100 !== 0 || wall.year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  const lastDay = days[wall.month - 1]
  if (
    !lastDay ||
    wall.day < 1 ||
    wall.day > lastDay ||
    wall.hour < 0 ||
    wall.hour > 23 ||
    wall.minute < 0 ||
    wall.minute > 59 ||
    wall.second < 0 ||
    wall.second > 59
  ) {
    return null
  }
  const ms = reader.wallClockToUtc(wall)
  if (ms === null || !Number.isFinite(ms)) {
    return null
  }
  const resolved = reader.utcToWallClock(ms)
  return resolved.year === wall.year &&
    resolved.month === wall.month &&
    resolved.day === wall.day
    ? ms
    : null
}

function rangeOf(
  startMs: number | null,
  endMs: number | null
): LineTimeRange | null {
  return startMs !== null &&
    endMs !== null &&
    Number.isFinite(endMs) &&
    startMs < endMs
    ? { startMs, endMs }
    : null
}

function periodFrom(
  wall: LineWallClock,
  unit: LinePeriod,
  reader: TimeReader
): LineTimeRange | null {
  const startMs = toMs(wall, reader)
  return startMs === null
    ? null
    : rangeOf(startMs, reader.addPeriod(startMs, unit))
}

export function parseTime(
  value: string,
  reader: TimeReader,
  now: () => number
): LineTime | null {
  const endpoints = value.split('..')
  if (endpoints.length === 2) {
    const readEnd = (text: string) => {
      const endpoint = text.trim()
      const iso = ISO_WALL.exec(endpoint)
      const wall = iso
        ? toWall(iso)
        : reader.parseLocalized?.(endpoint, 'clock')
      return wall ? toMs(wall, reader) : null
    }
    return rangeOf(readEnd(endpoints[0]), readEnd(endpoints[1]))
  }
  const iso = ISO_PERIOD.exec(value)
  if (iso) {
    return periodFrom(
      toWall(iso),
      iso[3] ? 'day' : iso[2] ? 'month' : 'year',
      reader
    )
  }
  const preset = reader.resolvePreset(value.toLowerCase(), now())
  // A current-period preset can have zero elapsed time at its first instant.
  if (preset) {
    return Number.isFinite(preset.startMs) &&
      Number.isFinite(preset.endMs) &&
      preset.startMs <= preset.endMs
      ? preset
      : null
  }
  for (const unit of PERIODS) {
    const wall = reader.parseLocalized?.(value, unit)
    if (wall) {
      return periodFrom(wall, unit, reader)
    }
  }
  return null
}

const pad = (value: number, length = 2): string =>
  String(value).padStart(length, '0')

function isoPeriod(wall: LineWallClock, unit: LinePeriod): string {
  const year = pad(wall.year, 4)
  if (unit === 'year') {
    return year
  }
  const month = `${year}-${pad(wall.month)}`
  return unit === 'month' ? month : `${month}-${pad(wall.day)}`
}

function isoClock(wall: LineWallClock): string {
  const seconds = wall.second === 0 ? '' : `:${pad(wall.second)}`
  return `${isoPeriod(wall, 'day')}T${pad(wall.hour)}:${pad(wall.minute)}${seconds}`
}

function periodOf(
  time: LineTimeRange,
  wall: LineWallClock,
  reader: TimeReader
): LinePeriod | undefined {
  if (
    wall.hour !== 0 ||
    wall.minute !== 0 ||
    wall.second !== 0 ||
    time.startMs % 1000 !== 0
  ) {
    return undefined
  }
  const starts = {
    day: true,
    month: wall.day === 1,
    year: wall.day === 1 && wall.month === 1
  }
  return PERIODS.find(
    unit => starts[unit] && reader.addPeriod(time.startMs, unit) === time.endMs
  )
}

export function formatTime(time: LineTime, reader: TimeReader): string {
  if ('preset' in time) {
    return reader.formatPreset(time.preset)
  }
  const start = reader.utcToWallClock(time.startMs)
  const period = periodOf(time, start, reader)
  if (period) {
    const localized =
      period === 'year' ? null : reader.formatLocalized?.(start, period)
    return localized ?? isoPeriod(start, period)
  }
  const end = reader.utcToWallClock(time.endMs)
  const display = (wall: LineWallClock) =>
    reader.formatLocalized?.(wall, 'clock') ?? isoClock(wall)
  return `${display(start)}..${display(end)}`
}
