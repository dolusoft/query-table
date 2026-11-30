import { describe, expect, it, vi } from 'vitest'

import {
  formatLine,
  parseLine,
  type LineList,
  type LinePeriod,
  type LineWallClock
} from '../../src/line'
import { presetAt, timeReader, wallClockToUtc } from './time-reader'

const list: LineList = { columns: [], reservedKeys: ['time'], timeReader }

describe('EC-35 caller time', () => {
  it('samples a relative clock once and keeps the final resolved window and preset', () => {
    const nowMs = Date.UTC(2026, 9, 28, 21, 59, 59)
    const now = vi.fn(() => nowMs)
    const resolvePreset = vi.fn(timeReader.resolvePreset)
    const timed = { ...list, timeReader: { ...timeReader, now, resolvePreset } }
    const result = parseLine('time:1H time:24H time:invalid', timed)
    expect(now).toHaveBeenCalledTimes(1)
    expect(resolvePreset.mock.calls).toEqual([
      ['1h', nowMs],
      ['24h', nowMs],
      ['invalid', nowMs]
    ])
    expect(result.query.time).toEqual(presetAt('last24hours', nowMs))
    expect(result.problems.map(problem => problem.reason)).toEqual([
      'repeated',
      'bad-value'
    ])
    expect(formatLine(result.query, timed)).toBe('time:24h')
    expect(now).toHaveBeenCalledTimes(1)
  })

  it('uses the caller calendar for a 23-hour day and leaves its end exclusive', () => {
    const startMs = wallClockToUtc({ year: 2026, month: 3, day: 29 })
    const endMs = startMs + 23 * 3_600_000
    const now = vi.fn(timeReader.now)
    const addPeriod = vi.fn((ms: number, unit: LinePeriod) =>
      unit === 'day' ? ms + 23 * 3_600_000 : timeReader.addPeriod(ms, unit)
    )
    const calendar = { ...list, timeReader: { ...timeReader, now, addPeriod } }
    const result = parseLine('time:2026-03-29', calendar)
    expect(result.query.time).toEqual({ startMs, endMs })
    expect(addPeriod).toHaveBeenCalledWith(startMs, 'day')
    expect(formatLine(result.query, calendar)).toBe('time:2026-03-29')
    expect(now).not.toHaveBeenCalled()
  })

  it.each([
    ['02.11.2026', '11.2026', '02.11.2026 08:00', '02.11.2026 12:30'],
    ['11/02/2026', '11/2026', '11/02/2026 8:00 AM', '11/02/2026 12:30 PM'],
    ['02/11/2026', '11/2026', '02/11/2026 08:00', '02/11/2026 12:30'],
    ['2026.11.02.', '2026.11.', '2026.11.02. 08:00', '2026.11.02. 12:30']
  ])(
    'round-trips localized periods and range endpoints starting with %s',
    (day, month, start, end) => {
      const midnight: LineWallClock = {
        year: 2026,
        month: 11,
        day: 2,
        hour: 0,
        minute: 0,
        second: 0
      }
      const values = [
        { precision: 'day', text: day, wall: midnight },
        { precision: 'month', text: month, wall: { ...midnight, day: 1 } },
        { precision: 'clock', text: start, wall: { ...midnight, hour: 8 } },
        {
          precision: 'clock',
          text: end,
          wall: { ...midnight, hour: 12, minute: 30 }
        }
      ] as const
      const local = {
        ...list,
        timeReader: {
          ...timeReader,
          parseLocalized: vi.fn(
            (text: string, precision: string) =>
              values.find(
                value => text === value.text && precision === value.precision
              )?.wall ?? null
          ),
          formatLocalized: (wall: LineWallClock, precision: string) =>
            values.find(
              value =>
                precision === value.precision &&
                wallClockToUtc(wall) === wallClockToUtc(value.wall)
            )?.text ?? null
        }
      }
      for (const [iso, localized] of [
        ['2026-11-02', day],
        ['2026-11', month],
        ['2026', '2026'],
        ['2026-11-02T08:00..2026-11-02T12:30', `"${start}..${end}"`]
      ]) {
        const expected = parseLine(`time:${iso}`, local)
        expect(expected.problems).toEqual([])
        const parsed = parseLine(`time:${localized}`, local)
        expect(parsed.query).toEqual(expected.query)
        expect(parsed.problems).toEqual([])
        expect(formatLine(parsed.query, local)).toBe(`time:${localized}`)
      }
      expect(parseLine('time:2026-31-11', local).problems[0]?.reason).toBe(
        'bad-value'
      )
      expect(parseLine('time:invalid-locale', local).problems[0]?.reason).toBe(
        'bad-value'
      )
    }
  )

  it('reports a declared time key without a reader or a wall clock the reader refuses', () => {
    const { columns, reservedKeys } = list
    expect(
      parseLine('time:24h', { columns, reservedKeys }).problems[0]?.reason
    ).toBe('bad-value')
    const reader = { ...timeReader, wallClockToUtc: () => null }
    expect(
      parseLine('time:2026-03-29', { ...list, timeReader: reader }).problems[0]
        ?.reason
    ).toBe('bad-value')
  })

  it('rejects a calendar date that the zone conversion rolls into the next day', () => {
    const reader = {
      ...timeReader,
      wallClockToUtc: (wall: LineWallClock) => wallClockToUtc(wall) + 86_400_000
    }
    expect(
      parseLine('time:2026-03-29', { ...list, timeReader: reader }).problems[0]
        ?.reason
    ).toBe('bad-value')
  })

  it('validates Gregorian leap years before calling the zone adapter', () => {
    const convert = vi.fn(wallClockToUtc)
    const gregorian = {
      ...list,
      timeReader: { ...timeReader, wallClockToUtc: convert }
    }
    const result = parseLine('time:1900-02-29 time:2000-02-29', gregorian)
    expect(result.problems.map(problem => problem.reason)).toEqual([
      'bad-value'
    ])
    expect(result.query.time?.startMs).toBe(
      wallClockToUtc({ year: 2000, month: 2, day: 29 })
    )
    expect(convert).toHaveBeenCalledOnce()
  })

  it.each([
    [-Infinity, 1000],
    [0, Infinity],
    [1000, 0]
  ])('rejects an invalid preset window from %s to %s', (startMs, endMs) => {
    const reader = {
      ...timeReader,
      resolvePreset: () => ({ preset: 'today', startMs, endMs })
    }
    const result = parseLine('time:today', { ...list, timeReader: reader })
    expect(result.problems.map(problem => problem.reason)).toEqual([
      'bad-value'
    ])
    expect(result.query.time).toBeNull()
  })

  it('accepts a to-date preset at the first instant of its period', () => {
    const preset = { preset: 'today', startMs: 1000, endMs: 1000 }
    const reader = { ...timeReader, resolvePreset: () => preset }
    const result = parseLine('time:today', { ...list, timeReader: reader })
    expect(result.problems).toEqual([])
    expect(result.query.time).toEqual(preset)
  })
})
