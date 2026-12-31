import { describe, expect, it } from 'vitest'

import {
  formatLine,
  parseLine,
  tokenizeLine,
  type LineCondition,
  type LineList,
  type LineQuery
} from '../../src/line'

const before = {
  reservedKeys: ['source', 'type', 'no', 'has', 'group', 'sort'],
  columns: [
    { field: 'title', groupable: true },
    { field: 'source' },
    { field: 'window', type: 'bool' },
    { field: 'user', groupable: true },
    { field: 'Client Name' },
    { field: 'a"b\\c' },
    { field: 'port', type: 'integer', filterConditions: ['GreaterThan'] }
  ],
  words: [{ name: 'title', offered: true }, { name: 'read' }]
} satisfies LineList
const list: LineList = { ...before, grammar: 2 }

const reasons = (text: string, of: LineList = list) =>
  parseLine(text, of).problems.map(({ term, reason }) => [term.raw, reason])
const write = (query: Partial<LineQuery>) =>
  formatLine(
    { sources: [], time: null, type: null, filters: [], ...query },
    list
  )
const equal = (field: string, ...values: string[]): LineCondition => ({
  rules: values.map(value => ({ field, condition: 'Equal', value }))
})

describe('words of a list (ADR 0031)', () => {
  it.each([
    ['title:x', 'x'],
    ['title:"Failed, last day"', 'Failed, last day'],
    ['title:!*a*,b', '!*a*,b'],
    ['title:"a\\\\b \\"c\\""', 'a\\b "c"']
  ])('%s gives one text and is written back', (text, title) => {
    const { query, problems } = parseLine(text, list)
    expect(problems).toEqual([])
    expect(query.words).toEqual({ title })
    expect(query).not.toHaveProperty('where')
    expect(formatLine(query, list)).toBe(text)
  })

  it('takes the declared spelling and the last value', () => {
    const { query } = parseLine('TITLE:a title:b', list)
    expect(query.words).toEqual({ title: 'b' })
    expect(reasons('TITLE:a title:b')).toEqual([['title:b', 'repeated']])
  })

  it.each([
    // Words of the list and of the language, with and without a column of that name.
    'read:logins',
    'time:24h',
    'measure:count',
    'limit:10',
    'window:true',
    'nonempty:user',
    'alert:x',
    'cooldown:5m',
    'threshold:5'
  ])('%s is not here, and never a column', text => {
    const { query } = parseLine(text, list)
    expect(reasons(text)).toEqual([[text, 'not-here']])
    expect(query).not.toHaveProperty('where')
    expect(query).not.toHaveProperty('words')
  })

  it('keeps a word it refuses out of the line, and an empty one', () => {
    expect(write({ words: { read: 'logins', title: 'x' } })).toBe('title:x')
    expect(write({ words: { title: '' } })).toBe('')
  })

  it('writes the words after `type` and before the conditions', () => {
    const text = 'source:edge-1 type:log title:x user:a group:user'
    const { query, problems } = parseLine(
      'group:user user:a title:x type:log source:edge-1',
      list
    )
    expect(problems).toEqual([])
    expect(formatLine(query, list)).toBe(text)
  })
})

describe('a quoted column name (ADR 0031)', () => {
  it.each<[string, LineCondition[]]>([
    ['"title":x', [equal('title', 'x')]],
    ['"source":a,b', [equal('source', 'a', 'b')]],
    ['"Client Name":"a\\,b,c d"', [equal('Client Name', 'a,b', 'c d')]],
    ['"a\\"b\\\\c":x', [equal('a"b\\c', 'x')]],
    [
      '"window":true',
      [{ rules: [{ field: 'window', condition: 'Equal', value: true }] }]
    ],
    ['no:source', [{ rules: [{ field: 'source', condition: 'IsNull' }] }]],
    ['has:title', [{ rules: [{ field: 'title', condition: 'IsNotNull' }] }]],
    [
      'no:"Client Name"',
      [{ rules: [{ field: 'Client Name', condition: 'IsNull' }] }]
    ]
  ])('%s names a column and is written back', (text, where) => {
    const { query, problems } = parseLine(text, list)
    expect(problems).toEqual([])
    expect(query.where).toEqual(where)
    expect(formatLine(query, list)).toBe(text)
  })

  it('matches without case and drops quotes that are not needed', () => {
    const { query } = parseLine('"USER":a "Port":>80', list)
    expect(formatLine(query, list)).toBe('user:a port:>80')
  })

  it('stands beside the word of that name', () => {
    const { query } = parseLine('title:a "title":b', list)
    expect(query.words).toEqual({ title: 'a' })
    expect(query.where).toEqual([equal('title', 'b')])
    expect(formatLine(query, list)).toBe('title:a "title":b')
  })

  it('names a column in `group` and `sort` without quotes', () => {
    const text = 'group:title sort:title'
    expect(reasons(text)).toEqual([])
    expect(formatLine(parseLine(text, list).query, list)).toBe(text)
  })

  it.each([
    ['"nope":x', [['"nope":x', 'unknown-key']]],
    ['"title":', [['"title":', 'missing-value']]],
    ['"title":"x', [['"title":"x', 'unclosed-quote']]],
    [
      '"title" :x',
      [
        ['"title"', 'bare-text'],
        [':x', 'bare-text']
      ]
    ],
    [
      '"":x',
      [
        ['""', 'bare-text'],
        [':x', 'bare-text']
      ]
    ],
    ['"title', [['"title', 'bare-text']]],
    ['"port":>x', [['"port":>x', 'bad-value']]]
  ])('%s is refused with its reason', (text, expected) => {
    expect(reasons(text)).toEqual(expected)
  })

  it('is a term of its own for an editor', () => {
    const text = 'user:a  "Client \\"N\\"":"x y" b'
    expect(tokenizeLine(text, { grammar: 2 })[1]).toEqual({
      key: 'client "n"',
      quotedKey: true,
      value: 'x y',
      raw: '"Client \\"N\\"":"x y"',
      start: 8,
      end: 28
    })
    expect(tokenizeLine('title:x', { grammar: 2 })[0]).not.toHaveProperty(
      'quotedKey'
    )
  })
})

describe('a list without `grammar`', () => {
  it('reads and writes words and quoted names as before', () => {
    expect(parseLine('title:x', before).query.filters).toHaveLength(1)
    expect(reasons('read:x', before)).toEqual([['read:x', 'unknown-key']])
    expect(reasons('no:source', before)).toEqual([
      ['no:source', 'not-filterable']
    ])
    expect(reasons('"title":x', before)).toEqual([
      ['"title"', 'bare-text'],
      [':x', 'bare-text']
    ])
    expect(tokenizeLine('"title":x')).toHaveLength(2)
    expect(
      formatLine(
        {
          sources: [],
          time: null,
          type: null,
          filters: [],
          words: { title: 'x' }
        },
        before
      )
    ).toBe('')
  })
})
