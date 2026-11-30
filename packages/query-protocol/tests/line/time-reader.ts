import type {
  LinePeriod,
  LinePreset,
  LineWallClock,
  TimeReader
} from '../../src/line'

const hourMs = 3_600_000
const nowMs = Date.UTC(2026, 9, 28, 9)
const aliases = new Map([
  ['last15min', '15m'],
  ['last1hour', '1h'],
  ['last6hours', '6h'],
  ['last24hours', '24h'],
  ['last7days', '7d'],
  ['last30days', '30d'],
  ['last90days', '90d'],
  ['previousweek', 'prevweek'],
  ['previousmonth', 'prevmonth'],
  ['today', 'today'],
  ['thisweek', 'thisweek'],
  ['thismonth', 'thismonth'],
  ['thisyear', 'thisyear'],
  ['yesterday', 'yesterday']
])

export const presetTexts = [...aliases.values()]

export function presetAt(preset: string, now = nowMs): LinePreset {
  return {
    preset,
    startMs: now - (preset === 'last1hour' ? 1 : 24) * hourMs,
    endMs: now
  }
}

export function fixedZone(offsetMinutes: number) {
  const offset = offsetMinutes * 60_000
  return {
    wallClockToUtc(
      wall: Pick<LineWallClock, 'year' | 'month' | 'day'> &
        Partial<LineWallClock>
    ): number {
      const date = new Date(0)
      date.setUTCFullYear(wall.year, wall.month - 1, wall.day)
      date.setUTCHours(wall.hour ?? 0, wall.minute ?? 0, wall.second ?? 0, 0)
      return date.getTime() - offset
    },
    utcToWallClock(ms: number): LineWallClock {
      const date = new Date(ms + offset)
      return {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.getUTCDate(),
        hour: date.getUTCHours(),
        minute: date.getUTCMinutes(),
        second: date.getUTCSeconds()
      }
    },
    addPeriod(ms: number, unit: LinePeriod): number {
      const date = new Date(ms + offset)
      const advance: Record<LinePeriod, () => number> = {
        day: () => date.setUTCDate(date.getUTCDate() + 1),
        month: () => date.setUTCMonth(date.getUTCMonth() + 1),
        year: () => date.setUTCFullYear(date.getUTCFullYear() + 1)
      }
      return advance[unit]() - offset
    }
  }
}

const zone = fixedZone(180)
export const wallClockToUtc = zone.wallClockToUtc

export const timeReader: TimeReader = {
  ...zone,
  now: () => nowMs,
  resolvePreset: (name, now) => {
    for (const [preset, alias] of aliases) {
      if (preset === name || alias === name) {
        return presetAt(preset, now)
      }
    }
    return null
  },
  formatPreset: preset => aliases.get(preset) ?? preset
}
