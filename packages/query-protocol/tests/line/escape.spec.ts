import { describe, expect, it } from 'vitest'

import type { FilterRule, ValueCondition } from '../../src'
import {
  formatLine,
  parseLine,
  quoteLineValue,
  tokenizeLine,
  type LineList,
  type LineQuery
} from '../../src/line'

const list: LineList = {
  reservedKeys: ['source'],
  columns: [
    { field: 'message', type: 'string', filterDefaultCondition: 'Equal' },
    { field: 'path', type: 'string', filterDefaultCondition: 'Equal' },
    { field: 'note', type: 'string' },
    { field: 'dstport', type: 'integer' },
    { field: 'day', type: 'date' }
  ]
}
const parse = (text: string) => parseLine(text, list)
const format = (query: Partial<LineQuery>) =>
  formatLine(
    { sources: [], time: null, type: null, filters: [], ...query },
    list
  )
const message = (condition: ValueCondition, value: string): FilterRule => ({
  field: 'message',
  condition,
  value
})

const conditions = [
  'Equal',
  'NotEqual',
  'Contains',
  'NotContains',
  'StartsWith',
  'EndsWith'
] as const

const alphabet = ['a', ',', '!', '*', '\\', '"', ' ', '>', '<', '=', '.', ':']

/** Every text of one to three characters, then longer ones from a fixed seed. */
const texts = (() => {
  const one = alphabet
  const two = one.flatMap(head => alphabet.map(char => head + char))
  const three = two.flatMap(head => alphabet.map(char => head + char))
  let seed = 20261228
  const next = (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * limit)
  }
  const long = Array.from({ length: 2000 }, () =>
    Array.from(
      { length: 4 + next(12) },
      () => alphabet[next(alphabet.length)]
    ).join('')
  )
  return [...one, ...two, ...three, ...long]
})()
/** The grammar trims a value, so outer whitespace is outside the promise. */
const trimmed = texts.filter(text => text === text.trim())

describe('reading an escape', () => {
  it.each<[string, FilterRule[]]>([
    [
      String.raw`message:"Login failed\, user admin"`,
      [message('Equal', 'Login failed, user admin')]
    ],
    [String.raw`message:"\!important"`, [message('Equal', '!important')]],
    [String.raw`message:"\*.exe"`, [message('Equal', '*.exe')]],
    [String.raw`message:"\*"`, [message('Equal', '*')]],
    [String.raw`message:"!\!a"`, [message('NotEqual', '!a')]],
    [String.raw`message:"*\**"`, [message('Contains', '*')]],
    [
      String.raw`message:"a\,b,!*c\,d*"`,
      [message('Equal', 'a,b'), message('NotContains', 'c,d')]
    ],
    // A backslash written as `\\` does not escape what follows it.
    [
      String.raw`message:"a\\,b"`,
      [message('Equal', 'a\\'), message('Equal', 'b')]
    ],
    // Any other character keeps the meaning it has without the backslash.
    [String.raw`message:"\a\"b"`, [message('Equal', 'a"b')]]
  ])('reads %s', (text, filters) => {
    expect(parse(text)).toMatchObject({ query: { filters }, problems: [] })
  })

  it('keeps the operators of quoted text without an escape', () => {
    expect(parse('message:"!disk full,*a b*"').query.filters).toEqual([
      message('NotEqual', 'disk full'),
      message('Contains', 'a b')
    ])
  })

  it('does not read an escape outside quotes', () => {
    expect(parse(String.raw`path:C:\temp*`).query.filters).toEqual([
      { field: 'path', condition: 'StartsWith', value: String.raw`C:\temp` }
    ])
    expect(parse(String.raw`message:a\,b\*`).query.filters).toEqual([
      message('Equal', 'a\\'),
      message('StartsWith', 'b\\')
    ])
    expect(parse('dstport:80,443').query.filters).toHaveLength(2)
    expect(parse(String.raw`source:a\,b`).query.sources).toEqual(['a\\', 'b'])
  })

  it('reads an escaped comma as text on a column of another type', () => {
    expect(parse(String.raw`dstport:"80\,443"`).problems).toMatchObject([
      { reason: 'bad-value' }
    ])
    expect(parse('dstport:"80,443"').query.filters).toHaveLength(2)
    expect(parse(String.raw`day:"a\,b"`).query.filters).toEqual([
      { field: 'day', condition: 'Equal', value: 'a,b' }
    ])
  })

  it.each<[string, Partial<LineQuery>]>([
    [String.raw`source:"a\,b"`, { sources: ['a,b'] }],
    [String.raw`source:"a\,b,c"`, { sources: ['a,b', 'c'] }],
    [String.raw`source:"\!a"`, { sources: ['!a'] }],
    [String.raw`source:"!a\,b,\!c"`, { sources: [], notSources: ['a,b', '!c'] }]
  ])('reads the source names of %s', (text, query) => {
    expect(parse(text)).toMatchObject({ query, problems: [] })
  })

  it('leaves the value of a token as it was, the text without its backslashes', () => {
    expect(tokenizeLine(String.raw`message:"a\,b"`)[0].value).toBe('a,b')
  })
})

describe('writing an escape', () => {
  it.each<[FilterRule[], string]>([
    [
      [message('Equal', 'Login failed, user admin')],
      String.raw`message:"Login failed\, user admin"`
    ],
    [[message('Equal', '!important')], String.raw`message:"\!important"`],
    [[message('Equal', '*.exe')], String.raw`message:"\*.exe"`],
    [[message('StartsWith', '!a')], String.raw`message:"\!a*"`],
    // Only the value that needs it is escaped; the quotes are the term's.
    [
      [message('Equal', 'a,b'), message('NotContains', String.raw`C:\c`)],
      String.raw`message:"a\,b,!*C:\\c*"`
    ],
    [[message('Equal', 'a, b*c! d')], String.raw`message:"a\, b\*c\! d"`]
  ])('writes %j', (filters, text) => {
    expect(format({ filters })).toBe(text)
    expect(parse(text)).toMatchObject({ query: { filters }, problems: [] })
  })

  it.each<[Partial<LineQuery>, string]>([
    [{ sources: ['a,b', 'c'] }, String.raw`source:"a\,b,c"`],
    [{ sources: ['!a'] }, String.raw`source:"\!a"`],
    [{ sources: [], notSources: ['a,b', 'c'] }, String.raw`source:"!a\,b,c"`]
  ])('writes the source names of %j', (query, text) => {
    expect(format(query)).toBe(text)
    expect(parse(text)).toMatchObject({ query, problems: [] })
  })

  it.each<[Partial<LineQuery>, string]>([
    [{ filters: [message('Equal', 'a*b!c')] }, 'message:a*b!c'],
    [{ filters: [message('NotEqual', '!a')] }, 'message:!!a'],
    [{ filters: [message('Contains', '*a')] }, 'message:**a*'],
    [{ filters: [message('Contains', '!a')] }, 'message:*!a*'],
    [{ filters: [message('Equal', 'a b!')] }, 'message:"a b!"'],
    [{ filters: [message('EndsWith', 'C:\\a')] }, 'message:"*C:\\\\a"'],
    [{ sources: ['a', '!b'] }, 'source:a,!b'],
    [{ sources: ['*a*'] }, 'source:*a*'],
    [{ sources: [], notSources: ['!a'] }, 'source:!!a']
  ])('adds no escape to %j, which reads back without one', (query, text) => {
    expect(format(query)).toBe(text)
    expect(parse(text)).toMatchObject({ query, problems: [] })
  })

  it('keeps a value literal when its condition has no operator of its own', () => {
    // `Equal` on a column that reads plain text as `Contains` has no written
    // form: the condition is lost, the text is not.
    const text = format({
      filters: [{ field: 'note', condition: 'Equal', value: '!a,b' }]
    })
    expect(text).toBe(String.raw`note:"\!a\,b"`)
    expect(parse(text).query.filters).toEqual([
      { field: 'note', condition: 'Contains', value: '!a,b' }
    ])
  })

  it('escapes the operand of a comparison offered on text', () => {
    const versions: LineList = {
      reservedKeys: [],
      columns: [{ field: 'v', filterConditions: ['GreaterThan'] }]
    }
    const filters: FilterRule[] = [
      { field: 'v', condition: 'GreaterThan', value: '!a,b' }
    ]
    const text = formatLine(
      { sources: [], time: null, type: null, filters },
      versions
    )
    expect(text).toBe(String.raw`v:">\!a\,b"`)
    expect(parseLine(text, versions).query.filters).toEqual(filters)
  })

  it('leaves quoteLineValue as it was: it quotes text, operators included', () => {
    expect(quoteLineValue('a,b*')).toBe('a,b*')
    expect(quoteLineValue(String.raw`a\,b`)).toBe(String.raw`"a\\,b"`)
  })
})

describe('what a line cannot write back (ADR 0027)', () => {
  const versions: LineList = {
    reservedKeys: [],
    columns: [
      {
        field: 'v',
        filterDefaultCondition: 'Equal',
        filterConditions: ['GreaterThanOrEqual', 'Between']
      }
    ]
  }
  const again = (value: string) => {
    const filters: FilterRule[] = [{ field: 'v', condition: 'Equal', value }]
    return parseLine(
      formatLine({ sources: [], time: null, type: null, filters }, versions),
      versions
    )
  }

  it('loses the whitespace around a value, not its meaning', () => {
    expect(again(' !a,b ').query.filters).toEqual([
      { field: 'v', condition: 'Equal', value: '!a,b' }
    ])
  })

  it('reads a comparison or a range the column offers, quoted or not', () => {
    expect(again('>=5').query.filters).toEqual([
      { field: 'v', condition: 'GreaterThanOrEqual', value: '5' }
    ])
    // Text has no ranges, so the text of one gives no rule.
    expect(again('1..2').problems).toMatchObject([{ reason: 'bad-value' }])
  })
})

describe('round trip of generated values', () => {
  /** The queries that do not come back the same, as readable text. */
  const broken = (queries: Partial<LineQuery>[]) =>
    queries.flatMap(query => {
      const text = format(query)
      const read = parse(text)
      const same =
        read.problems.length === 0 &&
        JSON.stringify(read.query.filters) ===
          JSON.stringify(query.filters ?? []) &&
        JSON.stringify(read.query.sources) ===
          JSON.stringify(query.sources ?? []) &&
        JSON.stringify(read.query.notSources ?? []) ===
          JSON.stringify(query.notSources ?? [])
      return same ? [] : [`${JSON.stringify(query)} -> ${text}`]
    })

  it.each(conditions)('keeps one %s rule', condition => {
    expect(
      broken(trimmed.map(text => ({ filters: [message(condition, text)] })))
    ).toEqual([])
  })

  it('keeps several rules of one column', () => {
    const at = (index: number) => trimmed[index % trimmed.length]
    expect(
      broken(
        trimmed.map((text, index) => ({
          filters: [
            message(conditions[index % 6], text),
            message(conditions[(index >> 1) % 6], at(index * 7 + 3)),
            message(conditions[(index >> 2) % 6], at(index * 13 + 5))
          ]
        }))
      )
    ).toEqual([])
  })

  it('keeps source names, included and excluded', () => {
    expect(
      broken(
        trimmed.flatMap((text, index) => {
          const other = trimmed[(index * 7 + 3) % trimmed.length]
          const names = text === other ? [text] : [text, other]
          return [
            { sources: names },
            { sources: [], notSources: names },
            { sources: [text], notSources: [other] }
          ]
        })
      )
    ).toEqual([])
  })
})
