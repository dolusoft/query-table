import { describe, expect, it } from 'vitest'

import {
  formatLine,
  parseLine,
  type FilterRule,
  type LineCondition,
  type LineList
} from '../../src/line'

const ordered = [
  'GreaterThan',
  'GreaterThanOrEqual',
  'LessThan',
  'LessThanOrEqual',
  'Between'
] as const
const before = {
  reservedKeys: ['source', 'no', 'has'],
  columns: [
    { field: 'user' },
    { field: 'app', filterDefaultCondition: 'Equal' },
    { field: 'port', type: 'integer', filterConditions: ordered },
    { field: 'active', type: 'bool' },
    { field: 'day', type: 'date', filterConditions: ordered },
    { field: 'at', type: 'datetime' },
    { field: 'ip', type: 'ip', filterConditions: ordered }
  ]
} satisfies LineList
const list: LineList = { ...before, grammar: 2 }

const read = (text: string) => parseLine(text, list)
const write = (where: LineCondition[], filters: FilterRule[] = []) =>
  formatLine({ sources: [], time: null, type: null, filters, where }, list)
/** `field Condition value` of every rule, one array per condition. */
const conditions = (text: string) =>
  (read(text).query.where ?? []).map(({ rules }) =>
    rules.map(rule =>
      [
        rule.field,
        rule.condition,
        ...('value' in rule ? [rule.value] : []),
        ...('value2' in rule ? [rule.value2] : [])
      ].join(' ')
    )
  )
const reasons = (text: string) =>
  read(text).problems.map(({ term, reason }) => [term.raw, reason])

describe('a line of grammar 2 (ADR 0030)', () => {
  it.each<[string, string[][]]>([
    ['app:a,b', [['app Equal a', 'app Equal b']]],
    ['app:a app:b', [['app Equal a'], ['app Equal b']]],
    ['port:>80 port:<443', [['port GreaterThan 80'], ['port LessThan 443']]],
    [
      'app:a port:80 app:b',
      [['app Equal a'], ['port Equal 80'], ['app Equal b']]
    ],
    ['app:!a,!b', [['app NotEqual a', 'app NotEqual b']]],
    ['app:!a app:!b', [['app NotEqual a'], ['app NotEqual b']]],
    ['user:a', [['user Equal a']]],
    ['user:*a*,b', [['user Contains a', 'user Equal b']]],
    ['active:true,false', [['active Equal true', 'active Equal false']]],
    [
      'day:2026-01-01,2026-02-01',
      [['day Equal 2026-01-01', 'day Equal 2026-02-01']]
    ],
    ['day:!2026-01-01', [['day NotEqual 2026-01-01']]],
    [
      'day:!2026-01-01,!2026-02-01',
      [['day NotEqual 2026-01-01', 'day NotEqual 2026-02-01']]
    ],
    [
      'at:2026-01-01T08:00,2026-01-02T08:00',
      [['at Equal 2026-01-01T08:00', 'at Equal 2026-01-02T08:00']]
    ],
    ['day:>2026-01-01', [['day GreaterThan 2026-01-01']]],
    ['day:2026-01-01..2026-02-01', [['day Between 2026-01-01 2026-02-01']]],
    [
      'ip:10.0.0.0/24 port:80..90',
      [['ip Between 10.0.0.0 10.0.0.255'], ['port Between 80 90']]
    ],
    ['no:app has:user', [['app IsNull'], ['user IsNotNull']]],
    [
      'app:"a\\,b,c" user:"\\!x"',
      [['app Equal a,b', 'app Equal c'], ['user Equal !x']]
    ]
  ])(
    '%s is read with one condition per term and written back',
    (text, expected) => {
      expect(read(text).problems).toEqual([])
      expect(conditions(text)).toEqual(expected)
      expect(formatLine(read(text).query, list)).toBe(
        text.replace('10.0.0.0/24', '10.0.0.0..10.0.0.255')
      )
    }
  )

  it.each([
    'app:a,!b',
    'port:80,!443',
    'port:>80,<443',
    'port:>0,5',
    'active:true,maybe',
    'active:yes',
    'day:2026-01-01,!2026-02-01',
    'day:>2026-01-01,2026-02-01',
    'day:2026-01-01..2026-02-01,2026-03-01',
    'ip:10.0.0.0/24,10.1.0.0/24',
    // One value of the list says nothing, so the list would lose it.
    'app:a,*'
  ])('%s is refused whole', text => {
    expect(conditions(text)).toEqual([])
    expect(reasons(text)).toEqual([[text, 'bad-value']])
  })

  it('skips a blank value, as a number list does', () => {
    expect(conditions('app:a, port:80, day:2026-01-01,')).toEqual([
      ['app Equal a'],
      ['port Equal 80'],
      ['day Equal 2026-01-01']
    ])
  })

  it('keeps the good terms beside a refused one', () => {
    expect(conditions('app:a app:b,!c app:d')).toEqual([
      ['app Equal a'],
      ['app Equal d']
    ])
  })

  it('leaves `where` out of a line without a condition, and `filters` empty', () => {
    expect(read('source:edge-1').query).toEqual({
      sources: ['edge-1'],
      time: null,
      type: null,
      filters: []
    })
    expect(read('app:a').query.filters).toEqual([])
  })

  it('writes the conditions in their order and never joins two', () => {
    const equal = (value: string): LineCondition => ({
      rules: [{ field: 'app', condition: 'Equal', value }]
    })
    expect(
      write([
        equal('a'),
        { rules: [{ field: 'user', condition: 'IsNull' }] },
        equal('b')
      ])
    ).toBe('app:a no:user app:b')
  })

  it('writes `Equal` on a column whose default is another condition', () => {
    expect(
      write([{ rules: [{ field: 'user', condition: 'Equal', value: 'a' }] }])
    ).toBe('user:a')
  })

  it('does not write `filters`', () => {
    expect(write([], [{ field: 'app', condition: 'Equal', value: 'a' }])).toBe(
      ''
    )
  })

  it.each<[string, FilterRule[]]>([
    [
      'a null check beside a value',
      [
        { field: 'app', condition: 'IsNull' },
        { field: 'app', condition: 'Equal', value: 'a' }
      ]
    ],
    [
      'two ranges',
      [
        { field: 'port', condition: 'Between', value: 1, value2: 5 },
        { field: 'port', condition: 'Between', value: 10, value2: 20 }
      ]
    ],
    [
      'a positive value beside a negative one',
      [
        { field: 'app', condition: 'Equal', value: 'a' },
        { field: 'app', condition: 'NotEqual', value: 'b' }
      ]
    ],
    [
      'two columns',
      [
        { field: 'app', condition: 'Equal', value: 'a' },
        { field: 'user', condition: 'Equal', value: 'b' }
      ]
    ],
    [
      'a comparison the column does not offer',
      [{ field: 'app', condition: 'GreaterThan', value: 'a' }]
    ],
    [
      'a value with a space at its end',
      [{ field: 'app', condition: 'Equal', value: 'a ' }]
    ],
    [
      'a column the list does not have',
      [{ field: 'other', condition: 'Equal', value: 'a' }]
    ],
    [
      'a column behind a reserved key',
      [{ field: 'source', condition: 'Equal', value: 'a' }]
    ],
    ['no rule', []]
  ])('leaves out %s whole', (_, rules) => {
    const kept: LineCondition = {
      rules: [{ field: 'app', condition: 'Equal', value: 'kept' }]
    }
    expect(write([{ rules }, kept])).toBe('app:kept')
  })

  it('writes a stored number that is text', () => {
    expect(
      write([{ rules: [{ field: 'port', condition: 'Equal', value: '80' }] }])
    ).toBe('port:80')
  })
})

describe('a list without `grammar`', () => {
  it.each(['app:a app:b', 'user:a', 'day:2026-01-01,2026-02-01', 'app:a,!b'])(
    'reads %s as before, without `where`',
    text => {
      const { query } = parseLine(text, before)
      expect(query).not.toHaveProperty('where')
      expect(query.filters).not.toEqual([])
    }
  )

  it('does not write `where`', () => {
    const where = [
      { rules: [{ field: 'app', condition: 'Equal', value: 'a' } as const] }
    ]
    expect(
      formatLine(
        { sources: [], time: null, type: null, filters: [], where },
        before
      )
    ).toBe('')
  })
})
