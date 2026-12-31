import { afterEach, describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'

import type { CellSlotProps } from '@dolusoft/query-table'

import {
  makeColumns,
  makeRows,
  mountTable,
  type Mounted,
  type Row
} from '../../support/mount-table'

// C-135: with a `details-<field>` slot every data row is followed by a row
// whose cells follow the columns.

let mounted: Mounted | null = null
const mountIt = (...args: Parameters<typeof mountTable>) => {
  mounted = mountTable(...args)
  return mounted
}

afterEach(() => {
  mounted?.wrapper.unmount()
  mounted = null
})

const detailsRows = (m: Mounted) =>
  m.wrapper.findAll('tbody > tr.qt-details-row')
/** Each body row as `data`, `details` or `subtable`. */
const kindsOfRows = (m: Mounted) =>
  m.wrapper
    .findAll('tbody > tr')
    .map(tr =>
      tr.classes('qt-details-row')
        ? 'details'
        : tr.classes('qt-subtable-row')
          ? 'subtable'
          : 'data'
    )
const slotOf =
  (seen: Array<CellSlotProps<Row>> = []) =>
  (p: CellSlotProps<Row>) => {
    seen.push(p)
    return h('i', `born ${p.row.joined}`)
  }

describe('C-135 Details row [own]', () => {
  it('draws one under every data row, with a cell under each column', () => {
    const seen: Array<CellSlotProps<Row>> = []
    const m = mountIt({}, { slots: { 'details-name': slotOf(seen) } })
    expect(kindsOfRows(m)).toEqual(
      makeRows().flatMap(() => ['data', 'details'])
    )
    const cells = detailsRows(m)[1].findAll('td')
    expect(cells.map(td => td.attributes('data-field'))).toEqual(
      makeColumns().map(column => column.field)
    )
    expect(cells.map(td => td.text())).toEqual(['', 'born 2024-02-15', '', ''])
    expect(seen[1]).toMatchObject({
      row: makeRows()[1],
      rowIndex: 1,
      column: { field: 'name' },
      cellValue: 'alice',
      rowPinned: false
    })
    expect(typeof seen[1].pinRow).toBe('function')
  })

  it('draws an empty cell per utility column, so the columns line up', () => {
    const m = mountIt(
      {
        rowKey: 'id',
        selection: {},
        hasSubtable: true,
        hasRightPanel: true,
        rowReorderable: true
      },
      { slots: { 'details-name': slotOf() } }
    )
    const cells = detailsRows(m)[0].findAll('td')
    expect(cells).toHaveLength(4 + makeColumns().length)
    expect(cells.slice(0, 4).map(td => td.html())).toEqual(
      Array.from({ length: 4 }, () => '<td></td>')
    )
  })

  it('lets a column with spanDetails cover both rows', async () => {
    const columns = makeColumns()
    columns[3].spanDetails = true
    const m = mountIt({ columns }, { slots: { 'details-name': slotOf() } })
    const cells = m.wrapper.find('tbody > tr').findAll('td')
    expect(cells.map(td => td.attributes('rowspan') ?? null)).toEqual([
      null,
      null,
      null,
      '2'
    ])
    expect(
      detailsRows(m)[0]
        .findAll('td')
        .map(td => td.attributes('data-field'))
    ).toEqual(['id', 'name', 'age'])
    await m.wrapper.setProps({ columns: makeColumns() })
    expect(m.wrapper.find('td[rowspan]').exists()).toBe(false)
    expect(detailsRows(m)[0].findAll('td')).toHaveLength(4)
  })

  it('draws none without the slot of a drawn column, and spans nothing', () => {
    const columns = makeColumns()
    columns[1].hide = true
    columns[3].spanDetails = true
    const m = mountIt({ columns }, { slots: { 'details-name': slotOf() } })
    expect(detailsRows(m)).toHaveLength(0)
    expect(m.wrapper.find('td[rowspan]').exists()).toBe(false)
  })

  it('carries the state of its record, and does not count as a row', async () => {
    const m = mountIt(
      {
        rowKey: 'id',
        hasSubtable: true,
        selection: { 4: true },
        rowPinning: { top: ['4'], bottom: [] },
        rowKind: (row: Row) => (row.id === 4 ? 'others' : null)
      },
      { slots: { 'details-name': slotOf(), subtable: '<b>open</b>' } }
    )
    await m.wrapper.find('.qt-expand').trigger('click')
    expect(kindsOfRows(m).slice(0, 4)).toEqual([
      'data',
      'details',
      'subtable',
      'data'
    ])
    expect(detailsRows(m)[0].attributes()).toEqual({
      class: 'qt-details-row',
      'data-pinned-row': 'top',
      'data-row-kind': 'others',
      'data-expanded': '',
      'data-selected': ''
    })
    expect(detailsRows(m)[1].attributes()).toEqual({ class: 'qt-details-row' })
    expect(m.wrapper.findAll('[data-row-index]')).toHaveLength(5)
  })

  it('draws a details row again for its own record and its own reads only', async () => {
    const calls: number[] = []
    const mark = ref('a')
    const m = mountIt(
      { rowKey: 'id', selection: {} },
      {
        slots: {
          'details-name': (p: CellSlotProps<Row>) => {
            calls.push(p.row.id)
            return h('i', p.row.id === 3 ? mark.value : '')
          }
        }
      }
    )
    calls.length = 0
    await m.wrapper.setProps({ selection: { 2: true } })
    expect(calls).toEqual([2])
    calls.length = 0
    mark.value = 'b'
    await nextTick()
    expect(calls).toEqual([3])
    expect(detailsRows(m)[2].text()).toBe('b')
  })
})
