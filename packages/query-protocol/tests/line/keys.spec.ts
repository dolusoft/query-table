import { describe, expect, it } from 'vitest'

import {
  formatLine,
  parseLine,
  type LineColumn,
  type LineKey,
  type LineList
} from '../../src/line'
import { timeReader } from './time-reader'

const columns: readonly LineColumn[] = [
  { field: 'Source', filterDefaultCondition: 'Equal' },
  { field: 'User.Name', filterDefaultCondition: 'Equal' },
  { field: 'show', filterDefaultCondition: 'Equal' },
  { field: 'Secret', filterable: false }
]

describe('EC-29 declared keys and field names', () => {
  it('recognizes an absent reserved key only if the list declares it as a column', () => {
    const none: LineList = { reservedKeys: [], columns: [] }
    expect(parseLine('source:edge-1', none).problems[0]?.reason).toBe(
      'unknown-key'
    )
    expect(
      parseLine('SOURCE:Edge-1 show:json', { ...none, columns }).query.filters
    ).toEqual([
      { field: 'Source', condition: 'Equal', value: 'Edge-1' },
      { field: 'show', condition: 'Equal', value: 'json' }
    ])
  })

  it('gives an enabled reserved key precedence and preserves the declared field spelling', () => {
    const reservedKeys: LineKey[] = ['source', 'has', 'no']
    const list = { reservedKeys, columns }
    const result = parseLine(
      'SOURCE:Edge-1 has:USER.name no:SOURCE has:SECRET has:Missing',
      list
    )
    expect(result.query.sources).toEqual(['Edge-1'])
    expect(result.query.filters).toEqual([
      { field: 'User.Name', condition: 'IsNotNull' }
    ])
    expect(
      result.problems.map(({ term, reason }) => [term.raw, reason])
    ).toEqual([
      ['no:SOURCE', 'not-filterable'],
      ['has:SECRET', 'not-filterable'],
      ['has:Missing', 'unknown-key']
    ])
    result.query.filters.push({
      field: 'Source',
      condition: 'Equal',
      value: 'value from a form'
    })
    expect(formatLine(result.query, list)).toBe('source:Edge-1 has:User.Name')
  })

  it('supports a source/time-only list and withholds unsupported keys when formatting', () => {
    const narrow = {
      reservedKeys: ['source', 'time'],
      columns: [],
      timeReader
    } satisfies LineList
    const broad = {
      reservedKeys: ['source', 'time', 'type', 'has'],
      columns,
      timeReader
    } satisfies LineList
    const text = 'source:Edge-1 time:24h type:Log has:user.name'
    const result = parseLine(text, narrow)
    expect(result.problems.map(problem => problem.reason)).toEqual([
      'unknown-key',
      'unknown-key'
    ])
    expect(formatLine(parseLine(text, broad).query, narrow)).toBe(
      'source:Edge-1 time:24h'
    )
  })
})
