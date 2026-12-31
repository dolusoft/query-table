import { describe, expect, it } from 'vitest'

import {
  formatLine,
  parseLine,
  type LineList,
  type LineMeasure,
  type LineQuery,
  type LineSort
} from '../../src/line'

const count: LineMeasure = { function: 'count' }
const sum: LineMeasure = { function: 'sum', field: 'Bytes' }

const list: LineList = {
  reservedKeys: ['no', 'group', 'measure', 'sort', 'limit'],
  columns: [
    { field: 'user', filterDefaultCondition: 'Equal', groupable: true },
    { field: 'src_ip', type: 'ip', groupable: true },
    { field: 'Source Country', groupable: true },
    { field: 'Bytes', type: 'integer', sortable: true, measures: ['sum'] },
    { field: 'count', type: 'integer', sortable: true, groupable: true },
    { field: 'note', type: 'string' }
  ],
  maxGroups: 3,
  maxMeasures: 2,
  maxLimit: 50
}
const queryOf = (parts: Partial<LineQuery>): LineQuery => ({
  sources: [],
  time: null,
  type: null,
  filters: [],
  ...parts
})
const format = (parts: Partial<LineQuery>, target = list) =>
  formatLine(queryOf(parts), target)
const by = (measure: LineMeasure): LineSort[] => [
  { measure, direction: 'desc' }
]

describe('writing the grouping keys', () => {
  it('writes them after the columns, in a fixed order', () => {
    const text = 'user:ada group:src_ip measure:count sort:-count limit:10'
    const { query, problems } = parseLine(
      'limit:10 sort:-count measure:count group:src_ip user:ada',
      list
    )
    expect(problems).toEqual([])
    expect(formatLine(query, list)).toBe(text)
  })

  it('reads back every query it writes', () => {
    const groupings = [undefined, ['user'], ['src_ip', 'Source Country']]
    const measureLists = [undefined, [count], [sum, count]]
    const sorts: (LineSort[] | undefined)[] = [
      undefined,
      by(count),
      by(sum),
      [{ measure: sum, direction: 'asc' }],
      [{ field: 'src_ip', direction: 'desc' }],
      [{ field: 'Source Country', direction: 'asc' }],
      [{ field: 'Bytes', direction: 'desc' }],
      [{ field: 'count', direction: 'asc' }]
    ]
    let complete = 0
    for (const groups of groupings) {
      for (const measures of measureLists) {
        for (const sort of sorts) {
          for (const limit of [undefined, 1, 50]) {
            const query = queryOf({
              ...(groups && { groups }),
              ...(measures && { measures }),
              ...(sort && { sort }),
              ...(limit && { limit })
            })
            const text = formatLine(query, list)
            const read = parseLine(text, list)
            // A part that cannot be read back is left out, never changed.
            expect(read.problems, text).toEqual([])
            expect(query, text).toMatchObject(read.query)
            expect(formatLine(read.query, list)).toBe(text)
            if (JSON.stringify(read.query) === JSON.stringify(query)) {
              complete++
            }
          }
        }
      }
    }
    // Three limits, times the orders the list can read: 3 without a group, then
    // 2, 2 and 4 by the measures, and 2 more each with the two sorted columns.
    expect(complete).toBe(3 * (3 + (2 + 2 + 4) + (4 + 4 + 6)))
  })

  it('writes the declared spelling', () => {
    expect(
      format({
        groups: ['SOURCE country'],
        measures: [{ function: 'sum', field: 'bytes' }],
        sort: by({ function: 'sum', field: 'BYTES' })
      })
    ).toBe('group:"Source Country" measure:sum(Bytes) sort:-sum(Bytes)')
    expect(
      format({
        groups: ['USER'],
        sort: [{ field: 'User', direction: 'asc' }]
      })
    ).toBe('group:user sort:user')
  })

  it.each<[string, Partial<LineQuery>, string]>([
    [
      'the measures and the order go with a group that cannot be written',
      { groups: ['gone'], measures: [count], sort: by(count), limit: 5 },
      'limit:5'
    ],
    [
      'one unknown column leaves out the whole group',
      { groups: ['user', 'gone'], sort: [{ field: 'user', direction: 'asc' }] },
      ''
    ],
    [
      'an order by a measure goes with the measures',
      {
        groups: ['user'],
        measures: [count, { function: 'avg', field: 'Bytes' }],
        sort: by(count)
      },
      'group:user'
    ],
    [
      'an order by a grouped column does not need the measures',
      {
        groups: ['user'],
        measures: [{ function: 'avg', field: 'Bytes' }],
        sort: [{ field: 'user', direction: 'asc' }]
      },
      'group:user sort:user'
    ],
    [
      'a column named count cannot be the order of groups',
      { groups: ['count'], sort: [{ field: 'count', direction: 'asc' }] },
      'group:count'
    ],
    ['a measure needs a group', { measures: [count], sort: by(count) }, ''],
    ['empty lists are nothing', { groups: [], measures: [], sort: [] }, ''],
    ['a limit above the maximum', { limit: 51 }, ''],
    ['a limit that is no whole number from 1', { limit: 0.5 }, '']
  ])('leaves out what would not read back: %s', (_, parts, text) => {
    expect(format(parts)).toBe(text)
  })

  it('leaves out a column whose name the grammar cannot hold', () => {
    const odd: LineList = {
      reservedKeys: ['group', 'sort'],
      columns: ['a', 'b', 'a,b', 'c(d)', '-a', ' e'].map(field => ({
        field,
        groupable: true,
        sortable: true
      }))
    }
    for (const field of ['a,b', 'c(d)', ' e']) {
      expect(format({ groups: [field] }, odd), field).toBe('')
    }
    // `-a` ascending would read back as `a` descending.
    expect(format({ sort: [{ field: '-a', direction: 'asc' }] }, odd)).toBe('')
    expect(format({ sort: [{ field: '-a', direction: 'desc' }] }, odd)).toBe(
      'sort:--a'
    )
  })

  it('leaves out a key the list does not declare', () => {
    const query = {
      groups: ['user'],
      measures: [count],
      sort: by(count),
      limit: 5
    }
    const without = (key: string): LineList => ({
      ...list,
      reservedKeys: list.reservedKeys.filter(item => item !== key)
    })
    expect(format(query, without('group'))).toBe('limit:5')
    expect(format(query, without('measure'))).toBe('group:user limit:5')
    expect(format(query, without('sort'))).toBe(
      'group:user measure:count limit:5'
    )
    expect(format(query, without('limit'))).toBe(
      'group:user measure:count sort:-count'
    )
  })
})

describe('reading the grouping keys', () => {
  const read = (text: string) => {
    const { query, problems } = parseLine(text, list)
    return {
      groups: query.groups,
      sort: query.sort,
      reasons: problems.map(({ reason }) => reason)
    }
  }

  it('takes `count` as the measure with a group and as a column without one', () => {
    expect(read('group:count sort:-count')).toEqual({
      groups: ['count'],
      sort: by(count),
      reasons: []
    })
    expect(read('sort:-count')).toEqual({
      sort: [{ field: 'count', direction: 'desc' }],
      reasons: []
    })
  })

  it('counts the values of a column only where the column offers it', () => {
    expect(read('group:user measure:count(note)').reasons).toEqual([
      'not-offered'
    ])
  })

  it('refuses a term whole for one bad name', () => {
    expect(read('group:user,note')).toEqual({ reasons: ['not-offered'] })
    expect(read('group:user,')).toEqual({ reasons: ['bad-value'] })
  })

  it('applies no maximum the list does not state', () => {
    const open: LineList = { ...list }
    delete open.maxGroups
    delete open.maxLimit
    const { query, problems } = parseLine(
      'group:"user,src_ip,count,source country" limit:9000000000000000',
      open
    )
    expect(problems).toEqual([])
    expect(query.groups).toHaveLength(4)
    expect(query.limit).toBe(9000000000000000)
    expect(parseLine('limit:9007199254740993', open).problems).toHaveLength(1)
  })

  it('reports every problem in text order', () => {
    const { problems } = parseLine(
      'sort:-sum(bytes) nope:1 measure:count group:gone',
      list
    )
    expect(problems.map(({ term, reason }) => [term.key, reason])).toEqual([
      ['sort', 'needs-group'],
      ['nope', 'unknown-key'],
      ['measure', 'needs-group'],
      ['group', 'unknown-key']
    ])
  })
})
