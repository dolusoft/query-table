import { type Component, defineComponent, h } from 'vue'

import type { Column } from '../contract'
import { columnName, type ResolvedLabels } from '../core/labels'
import IconFilter from '../parts/filter-icon.vue'

export interface FilterTriggerOptions {
  /** The column of this header cell, as the table has it now. */
  column: () => Column
  labels: () => ResolvedLabels
  isFiltered: () => boolean
}

/**
 * The filter button a `filter-menu` slot receives as `trigger` (C-34). It is
 * created once, so a popover wrapped around it does not remount the button on
 * every render. It reads reactive state when it renders, so it still updates:
 * the column and the labels come from getters on each render, not from a
 * capture, so a new title or label shows at once. Its name says when the
 * column is filtered: `data-filtered` and the filled icon reach no screen
 * reader.
 */
export const useFilterTrigger = (options: FilterTriggerOptions): Component =>
  defineComponent({
    name: 'FilterTrigger',
    setup: () => () => {
      const filtered = options.isFiltered()
      const name = options
        .labels()
        .filterOptions(columnName(options.column()), filtered)
      return h(
        'button',
        {
          type: 'button',
          class: 'qt-filter-button',
          title: name,
          'aria-label': name,
          'data-filtered': filtered ? '' : undefined
        },
        [h(IconFilter, { filled: filtered })]
      )
    }
  })
