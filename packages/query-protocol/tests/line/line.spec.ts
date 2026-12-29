import { describe, expect, it } from 'vitest'

import type { FilterRule } from '../../src'
import {
  formatLine,
  parseLine,
  quoteLineValue,
  tokenizeLine,
  type LineList,
  type LineQuery
} from '../../src/line'
import {
  presetAt,
  presetTexts,
  timeReader,
  wallClockToUtc
} from './time-reader'

const ordered = [
  'GreaterThan',
  'GreaterThanOrEqual',
  'LessThan',
  'LessThanOrEqual',
  'Between'
] as const
const list: LineList = {
  reservedKeys: ['source', 'time', 'type', 'no', 'has'],
  columns: [
    { field: 'srcip', type: 'ip', filterConditions: ordered },
    { field: 'dstport', type: 'integer', filterConditions: ordered },
    { field: 'bytes', type: 'integer', filterConditions: ordered },
    { field: 'message', type: 'string', filterDefaultCondition: 'Equal' },
    { field: 'username', type: 'string', filterDefaultCondition: 'Equal' },
    { field: 'ratio', type: 'number', filterConditions: ordered },
    { field: 'blocked', type: 'bool' },
    { field: 'g_datetime', type: 'datetime', filterable: false },
    { field: 'source', type: 'string', filterDefaultCondition: 'Equal' }
  ],
  timeReader
}

const parse = (text: string) => parseLine(text, list)
const format = (query: Partial<LineQuery>) =>
  formatLine(
    { sources: [], time: null, type: null, filters: [], ...query },
    list
  )

describe('tokenizeLine', () => {
  it('splits on whitespace and lower-cases the key', () => {
    expect(
      tokenizeLine('  Source:A   time:24h ').map(term => [
        term.key,
        term.value,
        term.start,
        term.end
      ])
    ).toEqual([
      ['source', 'A', 2, 10],
      ['time', '24h', 13, 21]
    ])
  })

  it('reads a quoted value with escapes, and marks an unclosed one', () => {
    const [quoted, open] = tokenizeLine('message:"a \\"b\\" c" message:"rest')
    expect(quoted.value).toBe('a "b" c')
    expect(quoted.raw).toBe('message:"a \\"b\\" c"')
    expect(open.unclosed).toBe(true)
  })

  it('ends a quoted value at its closing quote; text right after it is a term of its own', () => {
    const [quoted, rest] = tokenizeLine('message:"abc"def')
    expect(quoted).toMatchObject({
      key: 'message',
      value: 'abc',
      start: 0,
      end: 13
    })
    expect(rest).toMatchObject({ raw: 'def', start: 13, end: 16 })
  })

  it('keeps colons after the first in the value (IPv6, times)', () => {
    expect(tokenizeLine('srcip:fe80::1')[0]).toMatchObject({
      key: 'srcip',
      value: 'fe80::1'
    })
    expect(
      tokenizeLine('time:2026-10-28T08:00..2026-10-28T12:00')[0].value
    ).toBe('2026-10-28T08:00..2026-10-28T12:00')
  })

  it('gives a word without a key an empty key', () => {
    expect(tokenizeLine('hello')[0]).toMatchObject({ key: '', value: 'hello' })
  })
})

describe('quoteLineValue', () => {
  it.each([
    ['plain', 'plain'],
    ['Ana Bina', '"Ana Bina"'],
    ['a"b', '"a\\"b"'],
    ['a\\b', '"a\\\\b"'],
    ['', '""']
  ])('%s → %s', (value, expected) => {
    expect(quoteLineValue(value)).toBe(expected)
    expect(tokenizeLine(`message:${expected}`)[0].value).toBe(value)
  })
})

describe('parseLine', () => {
  it('reads sources, time and type', () => {
    const { query, problems } = parse(
      'source:RAMP50-008,ramp50-009 source:RAMP50-008 time:24h type:firewall'
    )
    expect(problems).toEqual([])
    expect(query.sources).toEqual(['RAMP50-008', 'ramp50-009'])
    expect(query.time).toEqual(presetAt('last24hours'))
    expect(query.type).toBe('firewall')
  })

  it('reads every Data View preset by its short name and by its catalog id', () => {
    for (const text of presetTexts) {
      expect(parse(`time:${text}`).problems).toEqual([])
    }
    expect(parse('time:last7days').query.time).toEqual(presetAt('last7days'))
    // A widget-only preset is not offered by the Data View picker.
    expect(parse('time:last2days').problems[0].reason).toBe('bad-value')
  })

  it('reads a custom range as wall clock in the given timezone', () => {
    const { query } = parse('time:2026-10-28T08:00..2026-10-28T12:30')
    expect(query.time).toEqual({
      startMs: wallClockToUtc({ year: 2026, month: 10, day: 28, hour: 8 }),
      endMs: wallClockToUtc({
        year: 2026,
        month: 10,
        day: 28,
        hour: 12,
        minute: 30
      })
    })
  })

  it('reads a whole day, month or year by its name', () => {
    const at = (year: number, month: number, day: number) =>
      wallClockToUtc({ year, month, day })
    expect(parse('time:2026-10-28').query.time).toEqual({
      startMs: at(2026, 10, 28),
      endMs: at(2026, 10, 29)
    })
    expect(parse('time:2026-10').query.time).toEqual({
      startMs: at(2026, 10, 1),
      endMs: at(2026, 11, 1)
    })
    expect(parse('time:2026').query.time).toEqual({
      startMs: at(2026, 1, 1),
      endMs: at(2027, 1, 1)
    })
  })

  it.each([
    '2026-10-28T12:00..2026-10-28T08:00',
    '2026-02-30..2026-03-01',
    '2026-02-30',
    '2026-13',
    '26-10',
    'yesterdayish'
  ])('rejects time:%s', value => {
    expect(parse(`time:${value}`).problems[0].reason).toBe('bad-value')
  })

  it('reads column values with the column filter grammar', () => {
    const { query, problems } = parse(
      'message:*fail* srcip:10.0.0.1,10.0.0.2 dstport:!80,!443'
    )
    expect(problems).toEqual([])
    expect(query.filters).toEqual<FilterRule[]>([
      { field: 'message', condition: 'Contains', value: 'fail' },
      { field: 'srcip', condition: 'Equal', value: '10.0.0.1' },
      { field: 'srcip', condition: 'Equal', value: '10.0.0.2' },
      { field: 'dstport', condition: 'NotEqual', value: 80 },
      { field: 'dstport', condition: 'NotEqual', value: 443 }
    ])
  })

  it('matches text exactly without an operator, as the column input does (fx#3313)', () => {
    expect(parse('message:"disk full"').query.filters).toEqual([
      { field: 'message', condition: 'Equal', value: 'disk full' }
    ])
  })

  it('reads comparisons, ranges and null checks the column menu offers', () => {
    const { query, problems } = parse(
      'dstport:>=1024 ratio:<0.5 bytes:100..500 no:username has:message'
    )
    expect(problems).toEqual([])
    expect(query.filters).toEqual<FilterRule[]>([
      { field: 'dstport', condition: 'GreaterThanOrEqual', value: 1024 },
      { field: 'ratio', condition: 'LessThan', value: 0.5 },
      { field: 'bytes', condition: 'Between', value: 100, value2: 500 },
      { field: 'username', condition: 'IsNull' },
      { field: 'message', condition: 'IsNotNull' }
    ])
  })

  it('reads a comparison on text as text: text has no comparisons', () => {
    expect(parse('message:>x').query.filters).toEqual([
      { field: 'message', condition: 'Equal', value: '>x' }
    ])
  })

  it('matches a column key case-insensitively and writes the column field', () => {
    expect(parse('SrcIP:10.0.0.1').query.filters[0].field).toBe('srcip')
  })

  it('reports the terms it cannot apply and applies the rest', () => {
    const { query, problems } = parse(
      'hello nope:1 g_datetime:2026-10-28 dstport:abc message:"open source:a type:a type:b time:1h time:24h no:source'
    )
    expect(problems.map(problem => [problem.term.raw, problem.reason])).toEqual(
      [
        ['hello', 'bare-text'],
        ['nope:1', 'unknown-key'],
        // `g_datetime` is a time-range field: the header range filters it.
        ['g_datetime:2026-10-28', 'not-filterable'],
        ['dstport:abc', 'bad-value'],
        [
          'message:"open source:a type:a type:b time:1h time:24h no:source',
          'unclosed-quote'
        ]
      ]
    )
    expect(query).toEqual({ sources: [], time: null, type: null, filters: [] })

    const repeated = parse('type:a type:b time:1h time:24h no:source')
    expect(
      repeated.problems.map(problem => [problem.term.raw, problem.reason])
    ).toEqual([
      ['type:b', 'repeated'],
      ['time:24h', 'repeated'],
      ['no:source', 'not-filterable']
    ])
    expect(repeated.query).toMatchObject({
      type: 'b',
      time: presetAt('last24hours')
    })
  })

  it('says a key without a value apart from a value it cannot read', () => {
    expect(
      parse('srcip: source: no: time:').problems.map(problem => problem.reason)
    ).toEqual([
      'missing-value',
      'missing-value',
      'missing-value',
      'missing-value'
    ])
    expect(parse('message:""').problems[0].reason).toBe('missing-value')
  })

  it('never throws', () => {
    for (const text of [
      '',
      ':',
      '"',
      'a:"',
      '::::',
      'source:',
      'time:..',
      'bytes:..',
      'no:',
      '\\"'
    ]) {
      expect(() => parse(text)).not.toThrow()
    }
  })
})

describe('source:! — every source but', () => {
  it('reads the names after the `!` as the ones left out, and writes them back so', () => {
    expect(parse('source:!a,b').query).toMatchObject({
      sources: [],
      notSources: ['a', 'b']
    })
    expect(parse('source:!').problems.map(problem => problem.reason)).toEqual([
      'missing-value'
    ])
    expect(format({ notSources: ['a', 'b'] })).toBe('source:!a,b')
  })

  it('writes named and left-out sources as two terms, the named ones first', () => {
    expect(format({ sources: ['c'], notSources: ['a'] })).toBe(
      'source:c source:!a'
    )
  })

  it.each([
    ['source:c source:!a', 'source:c source:!a'],
    ['source:!a source:c', 'source:c source:!a'],
    [
      'source:"Ana Bina,c" source:"!Edge 1,b" type:firewall',
      'source:"Ana Bina,c" source:"!Edge 1,b" type:firewall'
    ]
  ])('keeps the exclusion of %s through parse and format', (text, expected) => {
    const { query, problems } = parse(text)
    expect(problems).toEqual([])
    const line = format(query)
    expect(line).toBe(expected)
    expect(parse(line).query).toEqual(query)
  })
})

describe('formatLine', () => {
  it('writes sources, time, type, then columns in rule order', () => {
    expect(
      format({
        sources: ['RAMP50-008', 'Ana Bina'],
        time: presetAt('last24hours'),
        type: 'firewall',
        filters: [
          { field: 'srcip', condition: 'Equal', value: '10.0.0.1' },
          { field: 'message', condition: 'NotContains', value: 'debug' },
          { field: 'srcip', condition: 'Equal', value: '10.0.0.2' }
        ]
      })
    ).toBe(
      'source:"RAMP50-008,Ana Bina" time:24h type:firewall srcip:10.0.0.1,10.0.0.2 message:!*debug*'
    )
  })

  it('leaves sources out when every source is meant, and writes a catalog id without a short name', () => {
    expect(format({ time: presetAt('thisweek') })).toBe('time:thisweek')
  })

  it('writes a custom range in the given timezone', () => {
    const startMs = wallClockToUtc({ year: 2026, month: 10, day: 28, hour: 8 })
    const endMs = wallClockToUtc({
      year: 2026,
      month: 10,
      day: 28,
      hour: 12,
      minute: 30,
      second: 15
    })
    expect(format({ time: { startMs, endMs } })).toBe(
      'time:2026-10-28T08:00..2026-10-28T12:30:15'
    )
  })

  it('writes a range that is exactly one day, month or year by its name, and reads it back', () => {
    const at = (year: number, month: number, day: number, hour = 0) =>
      wallClockToUtc({ year, month, day, hour })
    for (const [startMs, endMs, text] of [
      [at(2026, 10, 28), at(2026, 10, 29), 'time:2026-10-28'],
      [at(2026, 10, 1), at(2026, 11, 1), 'time:2026-10'],
      [at(2026, 1, 1), at(2027, 1, 1), 'time:2026'],
      // Not a whole period: written as the range it is.
      [
        at(2026, 10, 28),
        at(2026, 10, 30),
        'time:2026-10-28T00:00..2026-10-30T00:00'
      ],
      [
        at(2026, 10, 28, 1),
        at(2026, 10, 29, 1),
        'time:2026-10-28T01:00..2026-10-29T01:00'
      ],
      [
        at(2026, 10, 2),
        at(2026, 11, 2),
        'time:2026-10-02T00:00..2026-11-02T00:00'
      ]
    ] as const) {
      expect(format({ time: { startMs, endMs } })).toBe(text)
      expect(parse(text).query.time).toEqual({ startMs, endMs })
    }
  })

  it('leaves out the rules of a column named like a reserved key', () => {
    expect(
      format({ filters: [{ field: 'source', condition: 'Equal', value: 'x' }] })
    ).toBe('')
  })

  it.each<[string, FilterRule[]]>([
    [
      'message:*fail*',
      [{ field: 'message', condition: 'Contains', value: 'fail' }]
    ],
    [
      'message:"disk full"',
      [{ field: 'message', condition: 'Equal', value: 'disk full' }]
    ],
    [
      'message:fail*,!*debug*',
      [
        { field: 'message', condition: 'StartsWith', value: 'fail' },
        { field: 'message', condition: 'NotContains', value: 'debug' }
      ]
    ],
    [
      'dstport:80,443',
      [
        { field: 'dstport', condition: 'Equal', value: 80 },
        { field: 'dstport', condition: 'Equal', value: 443 }
      ]
    ],
    [
      'dstport:>=1024',
      [{ field: 'dstport', condition: 'GreaterThanOrEqual', value: 1024 }]
    ],
    [
      'bytes:100..500',
      [{ field: 'bytes', condition: 'Between', value: 100, value2: 500 }]
    ],
    [
      'srcip:10.0.0.0..10.0.0.255',
      [
        {
          field: 'srcip',
          condition: 'Between',
          value: '10.0.0.0',
          value2: '10.0.0.255'
        }
      ]
    ],
    [
      'no:username has:message',
      [
        { field: 'username', condition: 'IsNull' },
        { field: 'message', condition: 'IsNotNull' }
      ]
    ],
    ['blocked:true', [{ field: 'blocked', condition: 'Equal', value: true }]]
  ])('round-trips %s', (text, filters) => {
    expect(format({ filters })).toBe(text)
    expect(parse(text)).toMatchObject({
      query: { sources: [], time: null, type: null, filters },
      problems: []
    })
  })

  it('reads a range typed with a dash on numbers and addresses, and writes it back with `..`', () => {
    const rules = (text: string) => parse(text).query.filters
    expect(rules('bytes:12-123')).toEqual([
      { field: 'bytes', condition: 'Between', value: 12, value2: 123 }
    ])
    expect(rules('bytes:-5-10')).toEqual([
      { field: 'bytes', condition: 'Between', value: -5, value2: 10 }
    ])
    expect(rules('srcip:10.0.0.12-10.0.0.123')).toEqual([
      {
        field: 'srcip',
        condition: 'Between',
        value: '10.0.0.12',
        value2: '10.0.0.123'
      }
    ])
    expect(format({ filters: rules('bytes:12-123') })).toBe('bytes:12..123')
    // A dash that is no range stays what it was: a bad address, a negative number.
    expect(
      parse('srcip:12-123').problems.map(problem => problem.reason)
    ).toEqual(['bad-value'])
    expect(rules('bytes:-5')).toEqual([
      { field: 'bytes', condition: 'Equal', value: -5 }
    ])
  })

  it('round-trips a whole line', () => {
    const text =
      'source:RAMP50-008 time:2026-10-28T08:00..2026-10-29T08:00 type:firewall srcip:!10.0.0.1 dstport:>=1024'
    expect(format(parse(text).query)).toBe(text)
  })

  it('writes numbers in accepted decimal notation for lists, comparisons and bounds', () => {
    const text =
      'ratio:0.0000005,1000000000000000000000 ratio:>=-0.0000005 ratio:-0.0000005..0.0000005'
    const { query, problems } = parse(text)
    expect(problems).toEqual([])
    expect(query.filters).toEqual([
      { field: 'ratio', condition: 'Equal', value: 5e-7 },
      { field: 'ratio', condition: 'Equal', value: 1e21 },
      { field: 'ratio', condition: 'GreaterThanOrEqual', value: -5e-7 },
      { field: 'ratio', condition: 'Between', value: -5e-7, value2: 5e-7 }
    ])
    expect(format(query)).toBe(text)
    expect(parse('ratio:5e-7').problems[0].reason).toBe('bad-value')
  })

  it('keeps opposite numeric signs in separate terms and retains repeated boolean terms', () => {
    const text = 'dstport:80,443 dstport:!8080 blocked:true blocked:false'
    const { query, problems } = parse(text)
    expect(problems).toEqual([])
    expect(format(query)).toBe(text)
    expect(parse('dstport:80,!443').problems[0].reason).toBe('bad-value')
  })

  it('reads a CIDR prefix as its address range and writes the range back', () => {
    const { query, problems } = parse('srcip:10.0.0.0/24')
    expect(problems).toEqual([])
    expect(format(query)).toBe('srcip:10.0.0.0..10.0.0.255')
    // An address column has no wildcard: `10.0.0.*` is not an address.
    expect(parse('srcip:10.0.0.*').problems[0].reason).toBe('bad-value')
  })

  it('keeps an IPv6 CIDR when a column does not offer explicit ranges', () => {
    const cidrList: LineList = {
      columns: [{ field: 'ip', type: 'ip' }],
      reservedKeys: []
    }
    const parsed = parseLine('ip:2001:db8::/126', cidrList)
    expect(parsed.problems).toEqual([])
    expect(parsed.query.filters).toEqual([
      {
        field: 'ip',
        condition: 'Between',
        value: '2001:db8::',
        value2: '2001:db8::3'
      }
    ])
    expect(formatLine(parsed.query, cidrList)).toBe('ip:2001:db8::/126')
  })

  it('reports a comparison operand that gives no single rule', () => {
    const result = parse('dstport:>=80,443 dstport:>=abc dstport:<=443')
    expect(result.problems.map(problem => problem.reason)).toEqual([
      'bad-value',
      'bad-value'
    ])
    expect(result.query.filters).toEqual([
      { field: 'dstport', condition: 'LessThanOrEqual', value: 443 }
    ])
  })

  it('does not write structured-only conditions when the list lacks their operators', () => {
    const narrow: LineList = {
      reservedKeys: [],
      columns: [
        { field: 'ip', type: 'ip' },
        { field: 'port', type: 'integer' }
      ]
    }
    const filters: FilterRule[] = [
      {
        field: 'ip',
        condition: 'Between',
        value: '10.0.0.3',
        value2: '10.0.0.5'
      },
      { field: 'port', condition: 'IsNull' },
      { field: 'port', condition: 'GreaterThan', value: 80 },
      { field: 'port', condition: 'Between', value: 80, value2: 443 }
    ]
    expect(
      formatLine({ sources: [], time: null, type: null, filters }, narrow)
    ).toBe('')
  })

  it('uses dots for date bounds and leaves a single hyphenated date atomic', () => {
    const dates: LineList = {
      reservedKeys: [],
      columns: [{ field: 'date', type: 'date', filterConditions: ['Between'] }]
    }
    const text = 'date:2026-10-28 date:2026-10-28..2026-10-29'
    const result = parseLine(text, dates)
    expect(result.problems).toEqual([])
    expect(result.query.filters).toEqual([
      { field: 'date', condition: 'Equal', value: '2026-10-28' },
      {
        field: 'date',
        condition: 'Between',
        value: '2026-10-28',
        value2: '2026-10-29'
      }
    ])
    expect(formatLine(result.query, dates)).toBe(text)
  })

  it('diagnoses a source term with only list separators', () => {
    const result = parse('source:,,, source:edge')
    expect(result.problems.map(problem => problem.reason)).toEqual([
      'bad-value'
    ])
    expect(result.query.sources).toEqual(['edge'])
  })
})
