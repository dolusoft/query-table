import axe from 'axe-core'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-vue'
import { h } from 'vue'

import QueryTable, {
  type CellSlotProps,
  type RowReorderPayload
} from '@dolusoft/query-table'

import { createCollector } from '../../support/dom-collector'
import { makeQuery } from '../../support/fixtures'
import {
  drawnIndexes,
  frames,
  ScrollHost,
  scrollRows,
  scrollTo,
  useFixedLayout,
  type HostApi,
  type ScrollRow
} from '../../support/scroll-host'

// C-134 and C-135 in a real browser: the details row lines up with the
// columns, is part of its row's item in a virtual body, and is not a row for
// the keyboard and the drag. Not compared with a 3.27 baseline
// (`ADDED_AFTER_BASELINE`).

let restoreLayout: () => void
beforeAll(() => {
  restoreLayout = useFixedLayout()
})
afterAll(() => restoreLayout())
afterEach(() => {
  cleanup()
  window.scrollTo(0, 0)
})

const line = (height: number) => (p: CellSlotProps<ScrollRow>) =>
  h('div', { style: `height: ${height}px` }, `second ${p.row.id}`)

const mountScroll = async (
  tableProps: Record<string, unknown>,
  slots: Record<string, unknown> = { 'details-name': line(20) },
  count = 1000
) => {
  let api: HostApi | null = null
  await render(ScrollHost as never, {
    props: {
      rows: scrollRows(count),
      tableProps,
      height: 300,
      slots,
      api: (given: HostApi) => {
        api = given
      }
    } as never
  })
  await frames(4)
  return api!
}

const bodyRows = () => [
  ...document.querySelectorAll<HTMLTableRowElement>('.qt-table tbody > tr')
]
const rowAt = (index: number) =>
  document.querySelector<HTMLTableRowElement>(
    `.qt-table tbody > tr[data-row-index="${index}"]`
  )!
const detailsOf = (index: number) => {
  const next = rowAt(index).nextElementSibling as HTMLTableRowElement
  expect(next.className).toBe('qt-details-row')
  return next
}
const lefts = (tr: HTMLTableRowElement) =>
  [...tr.cells].map(td => Math.round(td.getBoundingClientRect().left))

describe('C-135 Details row in the browser [own]', () => {
  test('its cells sit under their columns, with utilities and a spanning column', async () => {
    const columns = [
      { field: 'id', title: 'ID', pinned: 'left' },
      { field: 'name', title: 'Name' },
      { field: 'age', title: 'Age', spanDetails: true }
    ]
    await mountScroll(
      { columns, selection: {}, hasSubtable: true, rowReorderable: true },
      undefined,
      3
    )
    const data = rowAt(0)
    const details = detailsOf(0)
    expect(lefts(details)).toEqual(lefts(data).slice(0, -1))
    expect(details.cells[3].dataset.pinned).toBe(data.cells[3].dataset.pinned)
    const span = data.cells[5].getBoundingClientRect()
    expect(Math.round(span.bottom)).toBe(
      Math.round(details.getBoundingClientRect().bottom)
    )
  })

  test.each([{ scrollBody: false }, { scrollBody: true }])(
    'draws only contract DOM, one table for the reader, and no axe violation, %o',
    async ({ scrollBody }) => {
      const dom = createCollector()
      await mountScroll(
        {
          scrollBody,
          virtual: true,
          selection: { 1: true },
          hasSubtable: true,
          rowPinning: { top: ['3'], bottom: [] },
          rowKind: () => 'plain'
        },
        { 'details-name': line(20), subtable: () => 'open' },
        5
      )
      await userEvent.click(rowAt(0).querySelector('.qt-expand')!)
      await frames(2)
      dom.collect()
      dom.expectNothingOutsideContract()
      expect(detailsOf(0).getAttribute('role')).toBe(scrollBody ? 'row' : null)
      const result = await axe.run('.qt-datatable', {
        // The scroll box and the colours are this test's, not the table's.
        rules: {
          'color-contrast': { enabled: false },
          'scrollable-region-focusable': { enabled: false }
        }
      })
      expect(result.violations.map(v => v.id)).toEqual([])
    }
  )

  test('a virtual body measures it with its row and counts it', async () => {
    const api = await mountScroll({ virtual: true, hasSubtable: true })
    const table = document.querySelector('.qt-table')!
    // The header, 1000 rows and 1000 details rows.
    expect(table.getAttribute('aria-rowcount')).toBe('2001')
    const item =
      rowAt(0).getBoundingClientRect().height +
      detailsOf(0).getBoundingClientRect().height
    const body = table.querySelector('tbody')!
    expect(body.getBoundingClientRect().height).toBeCloseTo(item * 1000, -1)
    api.table().scrollToIndex(500, { align: 'start' })
    await frames(6)
    expect(drawnIndexes()).toContain(500)
    expect(rowAt(500).getAttribute('aria-rowindex')).toBe('1002')
    expect(detailsOf(500).getAttribute('aria-rowindex')).toBe('1003')
    // `end` shows the whole record, details included.
    api.table().scrollToIndex(700, { align: 'end' })
    await frames(6)
    const box = api.box().getBoundingClientRect()
    expect(
      Math.abs(detailsOf(700).getBoundingClientRect().bottom - box.bottom)
    ).toBeLessThanOrEqual(1.5)
    await userEvent.click(rowAt(700).querySelector('.qt-expand')!)
    await frames(3)
    expect(table.getAttribute('aria-rowcount')).toBe('2002')
    expect(
      document.querySelector('.qt-subtable-row')!.getAttribute('aria-rowindex')
    ).toBe('1404')
    expect(rowAt(701).getAttribute('aria-rowindex')).toBe('1405')
  })

  test('a focused control in it keeps its record drawn while it scrolls away', async () => {
    const api = await mountScroll(
      { virtual: true },
      {
        'details-name': (p: CellSlotProps<ScrollRow>) =>
          h('button', { type: 'button' }, `more ${p.row.id}`)
      }
    )
    const button = detailsOf(2).querySelector('button')!
    button.focus()
    await scrollTo(api.box(), 20_000)
    await frames(4)
    expect(document.activeElement).toBe(button)
    expect(drawnIndexes()).toContain(2)
  })

  test('the arrow keys pass over it', async () => {
    await mountScroll(
      { rowNavigation: true },
      {
        'cell-id': (p: CellSlotProps<ScrollRow>) =>
          h('button', { type: 'button', class: 'open' }, String(p.row.id)),
        'details-name': () => h('button', { type: 'button' }, 'more')
      },
      4
    )
    rowAt(0).querySelector<HTMLElement>('.open')!.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(rowAt(1).querySelector('.open'))
  })

  test('a row dropped on it goes after its record', async () => {
    const moves: Array<RowReorderPayload<ScrollRow>> = []
    await mountScroll(
      {
        rowReorderable: true,
        onRowReorder: (move: RowReorderPayload<ScrollRow>) => moves.push(move)
      },
      undefined,
      4
    )
    const handle = rowAt(0).querySelector<HTMLElement>(
      '.qt-row-reorder-handle'
    )!
    const from = handle.getBoundingClientRect()
    const to = detailsOf(2).getBoundingClientRect()
    const at = (type: string, y: number) =>
      handle.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          button: 0,
          buttons: 1,
          isPrimary: true,
          clientX: from.left + 4,
          clientY: y
        })
      )
    handle.setPointerCapture = () => {}
    at('pointerdown', from.top + 4)
    at('pointermove', to.top + 3)
    await frames(1)
    expect(rowAt(2).dataset.drop).toBe('after')
    at('pointerup', to.top + 3)
    expect(moves).toMatchObject([{ rowKey: 1, target: 3, place: 'after' }])
  })
})

test('C-134 a virtual body writes the attributes on the rows it draws [own]', async () => {
  const api = await mountScroll(
    {
      virtual: true,
      rowAttributes: (row: ScrollRow) => ({ 'data-row-key': row.id })
    },
    {}
  )
  api.table().scrollToIndex(499, { align: 'center' })
  await frames(4)
  const rows = bodyRows().filter(tr => tr.dataset.rowIndex !== undefined)
  expect(rows.length).toBeGreaterThan(0)
  for (const tr of rows) {
    expect(tr.dataset.rowKey).toBe(String(Number(tr.dataset.rowIndex) + 1))
  }
})

test('C-135 the reference markup without the slot has no details row [own]', async () => {
  await render(QueryTable as never, {
    props: {
      columns: [{ field: 'name', title: 'Name', spanDetails: true }],
      rows: [{ id: 1, name: 'alice' }],
      totalRows: 1,
      query: makeQuery()
    } as never
  })
  expect(document.querySelector('.qt-details-row, td[rowspan]')).toBeNull()
})
