import { defineComponent, h, renderSlot, type PropType, type Slots } from 'vue'

import type { CellSlotProps } from '../contract'
import { valueAt } from '../core/column'
import type { RowCell, RowUtilities } from './table-row'

type RowPinned = CellSlotProps<object>['rowPinned']

// Any value, no runtime type check: the body is the only caller.
const value = <V>() => ({ type: null as unknown as PropType<V> })
const needed = <V>() => ({
  type: null as unknown as PropType<V>,
  required: true as const
})

/**
 * The second row of a record (ADR 0029, C-135): one cell per utility and per
 * column that does not span it, with the `details-<field>` slots. Internal:
 * not exported from the package.
 *
 * As in `tableRow`, every prop is a value the body computed, and the slots
 * are called here: it is drawn again only for its own row (C-106, C-107).
 */
export const detailsRow = defineComponent({
  name: 'DetailsRow',
  inheritAttrs: false,
  props: {
    row: needed<object>(),
    /** The row's index in `rows`, for the slots. */
    index: needed<number>(),
    /** `aria-rowindex`, with `virtual` only (C-86). */
    aria: value<number | undefined>(),
    pinned: needed<RowPinned>(),
    kind: value<string | undefined>(),
    selected: needed<boolean>(),
    expanded: needed<boolean>(),
    /** The cells of the data row: the same columns, places and pinning. */
    cells: needed<readonly RowCell[]>(),
    utilities: needed<RowUtilities>(),
    /** `scrollBody`: the ARIA roles of C-102. */
    roles: value<boolean | undefined>(),
    slots: needed<Slots>(),
    pinRow:
      needed<
        (row: object, index: number, position: 'top' | 'bottom' | false) => void
      >()
  },
  setup(props) {
    return () => {
      const { row, index, pinned, cells, utilities, slots } = props
      const { reorder, panel, expand, select } = utilities
      return h(
        'tr',
        {
          class: 'qt-details-row',
          role: props.roles ? 'row' : undefined,
          'aria-rowindex': props.aria,
          'data-pinned-row': pinned || undefined,
          'data-row-kind': props.kind,
          'data-expanded': props.expanded ? '' : undefined,
          'data-selected': props.selected ? '' : undefined
        },
        [
          Object.entries({ reorder, panel, expand, select }).map(
            ([key, attrs]) => attrs && h('td', { key, ...attrs })
          ),
          cells.map(
            cell =>
              !cell.spans &&
              h(
                'td',
                { key: cell.field, ...cell.attrs },
                cell.details
                  ? [
                      renderSlot(slots, cell.details, {
                        row,
                        rowIndex: index,
                        column: cell.column,
                        cellValue: valueAt(row, cell.field),
                        rowPinned: pinned,
                        pinRow: position => props.pinRow(row, index, position)
                      } satisfies CellSlotProps<object>)
                    ]
                  : undefined
              )
          )
        ]
      )
    }
  }
})
