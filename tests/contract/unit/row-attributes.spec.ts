import { afterEach, describe, expect, it } from 'vitest'

import {
  makeRows,
  mountTable,
  type Mounted,
  type Row
} from '../../support/mount-table'

// C-134: `rowAttributes` writes the consumer's `data-*` and `aria-*`
// attributes on a row's `tr`, and nothing else.

let mounted: Mounted | null = null
const mountIt = (...args: Parameters<typeof mountTable>) => {
  mounted = mountTable(...args)
  return mounted
}

afterEach(() => {
  mounted?.wrapper.unmount()
  mounted = null
})

const dataRows = (m: Mounted) => m.wrapper.findAll('tbody > tr[data-row-index]')
const values = (m: Mounted, name: string) =>
  dataRows(m).map(tr => tr.attributes(name) ?? null)

describe('C-134 Row attributes [own]', () => {
  it('writes what rowAttributes returns on each data row, by row and index', () => {
    const m = mountIt({
      rowAttributes: (row: Row, index: number) => ({
        'data-row-key': row.id,
        'aria-level': index + 1,
        'data-open': row.id === 2 ? '' : undefined
      })
    })
    expect(values(m, 'data-row-key')).toEqual(['1', '2', '3', '4', '5'])
    expect(values(m, 'aria-level')).toEqual(['1', '2', '3', '4', '5'])
    expect(values(m, 'data-open')).toEqual([null, '', null, null, null])
  })

  it('takes nothing but data-* and aria-* names', () => {
    const m = mountIt({
      rowAttributes: () => ({
        class: 'mine',
        style: 'color: red',
        id: 'row',
        role: 'none',
        onclick: 'alert(1)',
        'data-mine': 'yes'
      })
    })
    const tr = dataRows(m)[0]
    expect(tr.attributes()).toEqual({
      'data-row-index': '0',
      'data-mine': 'yes'
    })
  })

  it('leaves an attribute the table writes to the table, also while it is off', () => {
    const m = mountIt({
      rowKey: 'id',
      selection: { 1: true },
      rowAttributes: () => ({
        'data-row-index': 99,
        'data-selected': 'mine',
        'data-expanded': 'mine'
      })
    })
    expect(values(m, 'data-row-index')).toEqual(['0', '1', '2', '3', '4'])
    expect(values(m, 'data-selected')).toEqual(['', null, null, null, null])
    expect(values(m, 'data-expanded')).toEqual([null, null, null, null, null])
  })

  it('follows the function, and brings the markup back without it', async () => {
    const m = mountIt({ rowKey: 'id' })
    const before = m.wrapper.find('tbody').html()
    await m.wrapper.setProps({
      rowAttributes: (row: Row) => (row.id > 3 ? { 'data-a': 'x' } : null)
    })
    expect(values(m, 'data-a')).toEqual([null, null, null, 'x', 'x'])
    await m.wrapper.setProps({
      rowAttributes: (row: Row) => (row.id === 4 ? { 'data-b': 'y' } : {})
    })
    expect(values(m, 'data-a')).toEqual([null, null, null, null, null])
    expect(values(m, 'data-b')).toEqual([null, null, null, 'y', null])
    await m.wrapper.setProps({ rows: [...makeRows()].reverse() })
    expect(values(m, 'data-b')).toEqual([null, 'y', null, null, null])
    await m.wrapper.setProps({ rowAttributes: undefined, rows: makeRows() })
    expect(m.wrapper.find('tbody').html()).toBe(before)
  })

  it('writes them on a pinned row, and not on the subtable or details row', async () => {
    const m = mountIt(
      {
        rowKey: 'id',
        hasSubtable: true,
        rowPinning: { top: ['4'], bottom: [] },
        rowAttributes: (row: Row) => ({ 'data-row-key': row.id })
      },
      {
        slots: {
          subtable: '<b>detail</b>',
          'details-name': '<i>second</i>'
        }
      }
    )
    expect(values(m, 'data-row-key')).toEqual(['4', '1', '2', '3', '5'])
    await m.wrapper.find('.qt-expand').trigger('click')
    expect(m.wrapper.find('.qt-subtable-row').exists()).toBe(true)
    expect(m.wrapper.findAll('[data-row-key]')).toHaveLength(5)
  })
})
