import {
  CellAction,
  CellActions,
  CellBadge,
  CellCopy,
  CellPreview,
  CellStack,
  CellValue
} from '@dolusoft/query-table/cells'
import axe from 'axe-core'
import { afterEach, describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-vue'
import { h } from 'vue'

import QueryTable from '@dolusoft/query-table'

import {
  setTheme,
  themeFromUrl,
  type Theme
} from '../../../apps/playground/harness/theme'
import { makeQuery, rows } from '../../support/fixtures'
import { columns, renderTable, rule } from '../../support/helpers'

// PRINCIPLES.md P7: an automated accessibility scan (axe-core) of the table in
// the states a user meets: filtered and sorted, a row expanded, no rows. The
// scan covers the table root only; the playground skin supplies the colours,
// so a contrast finding belongs to the skin, and it is checked here too
// because the skin is what the playground shows.

// A failing scan must not leave its table mounted for the next test.
afterEach(() => {
  cleanup()
})

const violationsIn = async (selector: string) => {
  const root = document.querySelector(selector)
  expect(root).not.toBeNull()
  const result = await axe.run(root!, { resultTypes: ['violations'] })
  return result.violations.map(
    violation =>
      `${violation.id}: ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`
  )
}

const everything = {
  hasSubtable: true,
  hasRightPanel: true,
  columns: [...columns(), { field: 'active', title: 'Active', type: 'bool' }]
}

describe.each<Theme>(['light', 'dark'])(
  'C-45 accessibility scan (axe), %s theme',
  theme => {
    test('finds no violation in a filtered, sorted table with an expanded row', async () => {
      await renderTable({
        ...everything,
        theme,
        query: makeQuery({
          sort: { field: 'age', direction: 'desc' },
          filters: [rule('name', 'Contains', 'Name')]
        })
      })
      await userEvent.click(document.querySelector('.qt-expand')!)
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })

    test('finds no violation without rows', async () => {
      await renderTable({ ...everything, theme, rows: [], totalRows: 0 })
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })

    test('finds no violation while loading, with rows and without (C-52)', async () => {
      const { rerender } = await renderTable({
        ...everything,
        theme,
        loading: true
      })
      expect(document.querySelector('.qt-loading-row')).not.toBeNull()
      expect(await violationsIn('.qt-datatable')).toEqual([])
      await rerender({ rows: [], totalRows: 0 })
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)

describe.each<Theme>(['light', 'dark'])(
  'C-71 accessibility scan (axe) with both sides pinned, %s theme',
  theme => {
    test('finds no violation with a left- and a right-pinned column', async () => {
      await renderTable({
        ...everything,
        theme,
        columns: everything.columns.map(column =>
          column.field === 'id'
            ? { ...column, pinned: 'left' }
            : column.field === 'age'
              ? { ...column, pinned: 'right' }
              : column
        )
      })
      expect(document.querySelector('[data-pinned="right"]')).not.toBeNull()
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)

describe.each<Theme>(['light', 'dark'])(
  'C-74 accessibility scan (axe) with pinned rows, %s theme',
  theme => {
    test('finds no violation with rows pinned to the top and the bottom, one expanded', async () => {
      await renderTable({
        ...everything,
        theme,
        rowKey: 'id',
        rowPinning: { top: ['2'], bottom: ['4'] }
      })
      await userEvent.click(document.querySelector('.qt-expand')!)
      expect(
        document.querySelectorAll('tbody > tr[data-pinned-row="top"]')
      ).toHaveLength(2)
      expect(
        document.querySelector('tbody > tr[data-pinned-row="bottom"]')
      ).not.toBeNull()
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)

describe.each<Theme>(['light', 'dark'])(
  'C-73 accessibility scan (axe) with reorder handles, %s theme',
  theme => {
    test('finds no violation with reorder and resize handles and a pinned column', async () => {
      await renderTable({
        ...everything,
        theme,
        reorderable: true,
        resizable: true,
        columns: everything.columns.map(column =>
          column.field === 'age' ? { ...column, pinned: 'right' } : column
        )
      })
      expect(document.querySelector('.qt-reorder-handle')).not.toBeNull()
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)

// 3.9 (C-103, C-104): not in a 3.8 baseline (`ADDED_AFTER_BASELINE`).
describe.each<Theme>(['light', 'dark'])(
  'C-103 accessibility scan (axe) of grouped rows, %s theme',
  theme => {
    const groupBy = (row: { id: number }) => `g${Math.floor(row.id / 40)}`
    test('finds no violation with group rows in a plain body', async () => {
      await renderTable({ ...everything, theme, rowKey: 'id', groupBy })
      expect(document.querySelector('.qt-group-row')).not.toBeNull()
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })

    test('finds no violation with group rows in a virtual body', async () => {
      await renderTable({
        ...everything,
        theme,
        rowKey: 'id',
        rows: rows(300),
        totalRows: 300,
        query: makeQuery({ pageSize: 300 }),
        virtual: { overscan: 5 },
        groupBy
      })
      expect(document.querySelector('.qt-group-row')).not.toBeNull()
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)

// 3.2 (C-83, C-86, C-89): not in a 3.1 baseline (`ADDED_AFTER_BASELINE`).
describe.each<Theme>(['light', 'dark'])(
  'C-86 accessibility scan (axe) of a virtual infinite list, %s theme',
  theme => {
    test('finds no violation with spacers, row indexes and an open row', async () => {
      await renderTable({
        ...everything,
        theme,
        rowKey: 'id',
        rows: rows(300),
        totalRows: null,
        query: makeQuery({ pageSize: 300 }),
        virtual: { overscan: 5 },
        infinite: true
      })
      await userEvent.click(document.querySelector('.qt-expand')!)
      expect(document.querySelector('.qt-virtual-spacer')).not.toBeNull()
      expect(
        document.querySelector('.qt-table')!.getAttribute('aria-rowcount')
      ).toBe('-1')
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)

// 3.19 (C-121), 3.20 (C-128) and 3.22 (C-133): `ADDED_AFTER_BASELINE`.
describe.each<Theme>(['light', 'dark'])(
  'C-121 accessibility scan (axe) without a header, %s theme',
  theme => {
    test('finds no violation in a table with `header: false`', async () => {
      await renderTable({ ...everything, theme, header: false })
      expect(document.querySelector('.qt-table tbody tr')).not.toBeNull()
      expect(document.querySelector('.qt-table thead')).toBeNull()
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)

describe.each<Theme>(['light', 'dark'])(
  'C-133 accessibility scan (axe) with row reorder handles, %s theme',
  theme => {
    test('finds no violation with a handle on every row', async () => {
      await renderTable({
        ...everything,
        theme,
        rowKey: 'id',
        rowReorderable: true
      })
      expect(document.querySelectorAll('.qt-row-reorder-handle')).toHaveLength(
        5
      )
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)

describe.each<Theme>(['light', 'dark'])(
  'C-128 accessibility scan (axe) of the cell components, %s theme',
  theme => {
    afterEach(() => setTheme(themeFromUrl()))

    test('finds no violation with every cell component, tone and kind', async () => {
      // The harness of the other scans passes no cell slots on.
      setTheme(theme)
      const tones = ['neutral', 'info', 'success', 'warning', 'danger'] as const
      await render(QueryTable as never, {
        props: {
          columns: [
            'stack',
            'copy',
            'preview',
            'badge',
            'empty',
            'actions'
          ].map(field => ({ field, title: field })),
          rows: [{ id: 1 }],
          totalRows: 1,
          query: makeQuery()
        } as never,
        slots: {
          'cell-stack': () =>
            h(CellStack, { primary: 'Main office', secondary: 'Ground floor' }),
          'cell-copy': () => h(CellCopy, { value: 'eeba5a76' }),
          'cell-preview': () => h(CellPreview, { text: 'Default' }),
          'cell-badge': () =>
            tones.map(tone => h(CellBadge, { tone }, () => tone)),
          'cell-empty': () => h(CellValue, { value: null }),
          'cell-actions': () =>
            h(CellActions, null, () => [
              h(CellAction, null, () => 'Open'),
              h(CellAction, { kind: 'primary' }, () => 'Edit'),
              h(CellAction, { kind: 'danger' }, () => 'Delete')
            ])
        }
      })
      expect(document.querySelectorAll('.qt-cell-copy-button')).toHaveLength(1)
      expect(document.querySelectorAll('.qt-cell-preview-button')).toHaveLength(
        1
      )
      expect(document.querySelectorAll('.qt-cell-badge')).toHaveLength(5)
      expect(document.querySelectorAll('.qt-cell-action')).toHaveLength(3)
      expect(await violationsIn('.qt-datatable')).toEqual([])
    })
  }
)
