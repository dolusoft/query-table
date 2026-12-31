<script setup lang="ts" generic="T extends object">
import { computed, onBeforeUpdate, useSlots } from 'vue'

import { useCellView } from '../body/use-cell-view'
import { sideOf } from '../columns/column-layout'
import type {
  CellContextMenuPayload,
  LoadMoreSlotProps,
  RowAttributes,
  TableSlots
} from '../contract'
import { detailsRow } from './details-row'
import { tableRow, type RowCell, type RowUtilities } from './table-row'
import { columnTypeOf } from '../core/column'
import type { ResolvedLabels } from '../core/labels'
import { useTableContext } from '../core/table-context'
import type { FlashView } from '../flash/use-change-flash'
import { pinAttrs, utilityKey } from '../pin/pin'
import type { RowDrag, RowHandleListeners } from '../reorder/use-row-reorder'
import type { ColumnEntry } from '../use-query-table'
import type {
  BodyItem,
  DrawnRow,
  GroupRow,
  SpacerRow
} from '../virtual/use-row-window'

const props = defineProps<{
  rows: T[]
  /**
   * The rows in drawing order: pinned top, the others, pinned bottom (C-74);
   * with `virtual` only the drawn ones, between spacers (C-83); with
   * `groupBy` a group row above the first row of each group (C-103).
   */
  bodyRows: Array<BodyItem<T>>
  /** Pin a row or unpin it (C-74). */
  pinRow: (row: T, index: number, position: 'top' | 'bottom' | false) => void
  /** The consumer is fetching: no empty row, the `loading` row instead (C-52). */
  loading: boolean
  /** The columns to draw, hidden ones already dropped. */
  entries: ColumnEntry[]
  /**
   * The `cell-<field>` and `details-<field>` slots the consumer gives, one per
   * line (a field name may hold a space, never a line break). Slots are not
   * reactive; a slot that comes or goes changes this text (K311-3).
   */
  slotNames: string
  /** A drawn column has a `details-<field>` slot: draw details rows (C-135). */
  hasDetails: boolean
  /** Cells a full-width row (subtable, empty) spans. */
  columnCount: number
  hasSubtable: boolean
  hasRightPanel: boolean
  /** Draw the row reorder column (C-133). */
  hasReorder: boolean
  /** The row being dragged by its handle, or `null` (C-133). */
  dragging: RowDrag | null
  /** Makes the listeners of a row's reorder handle; stable. */
  handle: (key: () => string | number) => RowHandleListeners
  /** Draw the selection checkbox column (C-59). */
  hasSelection: boolean
  isSelected: (row: T, index: number) => boolean
  /** The row can be selected: its checkbox is `disabled` otherwise (C-130). */
  canSelect: (row: T, index: number) => boolean
  toggleSelected: (row: T, index: number) => void
  /** Some column is pinned to the left: the utilities get `data-pinned` (C-46). */
  hasPinned: boolean
  /** `--qt-pin-left` or `--qt-pin-right` of each pinned cell, by key (C-47, C-71). */
  offsets: Readonly<Record<string, number>>
  keyOf: (row: T, index: number) => string | number
  /** The row can expand: no expand button otherwise (C-98). */
  canExpand: (row: T, index: number) => boolean
  isExpanded: (row: T, index: number) => boolean
  toggle: (row: T, index: number) => void
  /** `data-row-kind` of a row (C-97); absent, no row carries it. */
  rowKind?: (row: T, index: number) => string | null | undefined
  /** The consumer's `data-*` and `aria-*` attributes of a row (C-134). */
  rowAttributes?: (row: T, index: number) => RowAttributes | null | undefined
  labels: ResolvedLabels
  /** The consumer listens to `cellContextMenu` (C-28); read at event time. */
  hasContextMenuListener: () => boolean
  /** With `infinite`: what the `load-more` slot receives, else `null` (C-89). */
  loadMore: LoadMoreSlotProps | null
  /**
   * With `flash`: the marks and the binding hook (C-94), else `null`; off,
   * the body draws what it drew in 3.2 and calls nothing per row (C-95).
   */
  flash: FlashView | null
  /** With `scrollBody`: the ARIA table roles of C-102. */
  roles?: boolean
}>()

const emit = defineEmits<{
  rowRightPanelClick: [row: T]
  cellContextMenu: [payload: CellContextMenuPayload<T>]
}>()

const slots = defineSlots<TableSlots<T>>()
/**
 * The body's slots object: the same object for the life of the body, whose
 * functions Vue replaces before each render. Every row gets it as a prop and
 * calls the latest `cell-<field>` function when it renders (K311-3).
 */
const rawSlots = useSlots()

const { onContextMenu } = useCellView<T>({
  rows: () => props.rows,
  entries: () => props.entries,
  listening: () => props.hasContextMenuListener(),
  onContextMenu: payload => emit('cellContextMenu', payload)
})

/** `role` of a row and of a cell with `scrollBody` (C-102). */
const rowRole = () => (props.roles ? 'row' : undefined)
const cellRole = () => (props.roles ? 'cell' : undefined)
/** A cell over every column; with `scrollBody` also its `aria-colspan`. */
const spanAttrs = () => ({
  colspan: props.columnCount,
  role: cellRole(),
  'aria-colspan': props.roles ? props.columnCount : undefined
})

/*
  The cells every row draws, kept by value (K311-2): `entries` is a new
  array of new entries after a change of `rows` (TanStack's column getters
  read its options), so a cell keeps its object while its column (by
  identity), place, type, pinning, slot and role are the same, and the
  array is the previous one when every cell is. A row compares this array
  by identity.
*/
const cells = computed<readonly RowCell[]>(previous => {
  const names = new Set(props.slotNames.split('\n'))
  const role = cellRole()
  let same = previous?.length === props.entries.length
  const next = props.entries.map((entry, i): RowCell => {
    const { column } = entry
    const field = column.field
    // The type of a column, read once per change of the columns (C-82).
    const type = columnTypeOf(column)
    const side = sideOf(column)
    const offset = props.offsets[field]
    const slot = names.has(`cell-${field}`) ? `cell-${field}` : null
    const details = names.has(`details-${field}`) ? `details-${field}` : null
    const spans = props.hasDetails && column.spanDetails === true
    const old = previous?.[i]
    if (
      old &&
      old.column === column &&
      old.type === type &&
      old.side === side &&
      old.offset === offset &&
      old.slot === slot &&
      old.details === details &&
      old.spans === spans &&
      old.role === role
    ) {
      return old
    }
    same = false
    return {
      field,
      column,
      type,
      side,
      offset,
      role,
      slot,
      details,
      spans,
      attrs: {
        role,
        rowspan: spans ? 2 : undefined,
        'data-field': field,
        'data-type': type,
        ...pinAttrs(side, offset)
      }
    }
  })
  return same && previous ? previous : next
})

// Utilities are pinned only with a left-pinned column (C-46, C-71); kept by
// value like the cells. Whether the consumer draws the row icons (C-131) is
// read here, so a row reads it from its props, not from shared state.
const { icons } = useTableContext()
const utilities = computed<RowUtilities>(previous => {
  const role = cellRole()
  const side = props.hasPinned ? 'left' : false
  const offsetOf = (utility: string) => props.offsets[utilityKey(utility)]
  const reorderSlot = props.hasReorder && icons.has('reorder')
  const panelSlot = props.hasRightPanel && icons.has('right-panel')
  const expandSlot = props.hasSubtable && icons.has('expand')
  const signature = [
    role,
    side,
    props.hasReorder && `r${offsetOf('reorder')}${reorderSlot ? 'i' : ''}`,
    props.hasRightPanel && `p${offsetOf('right-panel')}${panelSlot ? 'i' : ''}`,
    props.hasSubtable && `e${offsetOf('subtable')}${expandSlot ? 'i' : ''}`,
    props.hasSelection && `s${offsetOf('select')}`
  ].join('|')
  if (previous?.signature === signature) {
    return previous
  }
  const attrs = (on: boolean, utility: string) =>
    on ? { role, ...pinAttrs(side, offsetOf(utility)) } : null
  return {
    reorder: attrs(props.hasReorder, 'reorder'),
    panel: attrs(props.hasRightPanel, 'right-panel'),
    expand: attrs(props.hasSubtable, 'subtable'),
    select: attrs(props.hasSelection, 'select'),
    iconSlots: reorderSlot || panelSlot || expandSlot ? icons.slots : null,
    reorderSlot,
    panelSlot,
    expandSlot,
    signature
  }
})

const isSpacer = (item: BodyItem<T>): item is SpacerRow => 'spacer' in item
const isGroup = (item: BodyItem<T>): item is GroupRow<T> => 'group' in item
/** A data row: neither a spacer nor a group row. */
const isRow = (item: BodyItem<T>): item is DrawnRow<T> =>
  !isSpacer(item) && !isGroup(item)
/** The identity of a body item in the `v-for`. */
const itemKey = (item: BodyItem<T>) =>
  isRow(item) ? props.keyOf(item.row, item.index) : item.key
/**
 * The details row under a body item, if any (C-135). Drawn with a `v-for`:
 * off, a `v-if` would leave a comment that 3.10 did not draw (C-108).
 */
const detailsUnder = (item: BodyItem<T>) =>
  props.hasDetails && isRow(item) ? [item] : []
/** `data-row-kind` of a drawn row (C-97): no attribute for an empty kind. */
const kindOf = (item: DrawnRow<T>) =>
  props.rowKind ? props.rowKind(item.row, item.index) || undefined : undefined
/** `rowAttributes` of a drawn row as JSON (C-134), `data-*` and `aria-*` only. */
const attributesOf = (item: DrawnRow<T>) =>
  props.rowAttributes &&
  JSON.stringify(
    Object.fromEntries(
      Object.entries(props.rowAttributes(item.row, item.index) ?? {}).filter(
        ([name, value]) => /^(data|aria)-/.test(name) && value !== undefined
      )
    )
  )
/** The row is the one dragged by its handle (C-133). */
const isDragged = (item: DrawnRow<T>) =>
  props.dragging !== null &&
  props.dragging.key === props.keyOf(item.row, item.index)
/** `before` or `after` on the row the dragged one would go next to (C-133). */
const dropOf = (item: DrawnRow<T>) =>
  props.dragging !== null &&
  props.dragging.target === props.keyOf(item.row, item.index)
    ? props.dragging.place
    : undefined
/** `aria-rowindex` of the row `after` rows under a drawn data row (C-86). */
const nextIndex = (aria: number | undefined, after: number) =>
  aria === undefined ? undefined : aria + after

/*
  Snapshot expansion once per body render (not a live computed). A row's
  `expanded` prop is computed before the subtable `v-if`, and the `group`
  and `subtable` slots run in this render: a consumer slot that writes
  reactive state mid-render can clear TanStack's `expanded` atom before the
  subtable `v-if` runs — chevron flips, detail row never mounts. A computed
  would re-read the cleared atom; this map is filled on first use in the
  render and kept until the next update (K311-7).
*/
let expandedSnapshot: Map<string, boolean> | null = null
onBeforeUpdate(() => {
  expandedSnapshot = null
})
const isRowExpanded = (item: BodyItem<T>) => {
  if (!isRow(item)) {
    return false
  }
  if (!expandedSnapshot) {
    const open = new Map<string, boolean>()
    if (props.hasSubtable) {
      for (const row of props.bodyRows) {
        if (isRow(row)) {
          open.set(
            String(props.keyOf(row.row, row.index)),
            props.isExpanded(row.row, row.index)
          )
        }
      }
    }
    expandedSnapshot = open
  }
  return (
    expandedSnapshot.get(String(props.keyOf(item.row, item.index))) === true
  )
}
</script>

<template>
  <tbody :role="roles ? 'rowgroup' : undefined" @contextmenu="onContextMenu">
    <!--
      Flat `template v-for` children (no nested `<template v-else>` Fragment).
      A nested Fragment left the subtable `tr` vnode created but not inserted
      into `tbody` — chevron flipped, detail row never appeared in the DOM.
      A data row is one `TableRow` (ADR 0017): every prop is a value, so Vue
      skips a row whose values did not change (C-106). No children and no
      directive on it: either would update every row on every render.
    -->
    <template v-for="item in bodyRows" :key="itemKey(item)">
      <tr
        v-if="isSpacer(item)"
        class="qt-virtual-spacer"
        aria-hidden="true"
        :role="rowRole()"
        :style="{ height: `${item.spacer}px` }"
      >
        <td v-bind="spanAttrs()" />
      </tr>
      <tr
        v-else-if="isGroup(item)"
        class="qt-group-row"
        :role="rowRole()"
        :aria-rowindex="item.aria"
      >
        <th
          scope="row"
          :colspan="columnCount"
          :role="roles ? 'rowheader' : undefined"
          :aria-colspan="roles ? columnCount : undefined"
        >
          <slot
            name="group"
            :group-key="item.group.key"
            :count="item.group.count"
            :row="item.group.row"
            :row-index="item.group.index"
            >{{ item.group.key }}</slot
          >
        </th>
      </tr>
      <table-row
        v-else
        :row="item.row"
        :row-key="keyOf(item.row, item.index)"
        :index="item.index"
        :aria="item.aria"
        :pinned="item.pinned"
        :kind="kindOf(item)"
        :attributes="attributesOf(item)"
        :selected="hasSelection && isSelected(item.row, item.index)"
        :selectable="!hasSelection || canSelect(item.row, item.index)"
        :expanded="isRowExpanded(item)"
        :expandable="hasSubtable && canExpand(item.row, item.index)"
        :flash="flash ? flash.of(keyOf(item.row, item.index)) : undefined"
        :dragging="isDragged(item)"
        :drop="dropOf(item)"
        :cells="cells"
        :utilities="utilities"
        :label-move="labels.moveRow"
        :label-panel="labels.openRightPanel"
        :label-expand="labels.expandRow"
        :label-select="labels.selectRow"
        :roles="roles"
        :slots="rawSlots"
        :flash-bind="flash ? flash.bind : undefined"
        :pin-row="
          pinRow as (
            row: object,
            index: number,
            position: 'top' | 'bottom' | false
          ) => void
        "
        :handle="handle"
        @toggle="toggle(item.row, item.index)"
        @toggle-selected="toggleSelected(item.row, item.index)"
        @right-panel="emit('rowRightPanelClick', item.row)"
      />
      <details-row
        v-for="record in detailsUnder(item)"
        :key="0"
        :row="record.row"
        :index="record.index"
        :aria="nextIndex(record.aria, 1)"
        :pinned="record.pinned"
        :kind="kindOf(record)"
        :selected="hasSelection && isSelected(record.row, record.index)"
        :expanded="isRowExpanded(record)"
        :cells="cells"
        :utilities="utilities"
        :roles="roles"
        :slots="rawSlots"
        :pin-row="
          pinRow as (
            row: object,
            index: number,
            position: 'top' | 'bottom' | false
          ) => void
        "
      />
      <tr
        v-if="isRow(item) && isRowExpanded(item)"
        class="qt-subtable-row"
        :role="rowRole()"
        :aria-rowindex="nextIndex(item.aria, hasDetails ? 2 : 1)"
        :data-pinned-row="item.pinned || undefined"
      >
        <td v-bind="spanAttrs()">
          <slot name="subtable" :row="item.row" :row-index="item.index" />
        </td>
      </tr>
    </template>
    <tr
      v-if="loading && slots.loading"
      class="qt-loading-row"
      :role="rowRole()"
    >
      <td v-bind="spanAttrs()"><slot name="loading" /></td>
    </tr>
    <tr
      v-else-if="!loading && rows.length === 0 && slots.empty"
      class="qt-empty-row"
      :role="rowRole()"
    >
      <td v-bind="spanAttrs()"><slot name="empty" /></td>
    </tr>
    <tr
      v-if="!loading && rows.length > 0 && loadMore && slots['load-more']"
      class="qt-load-more-row"
      :role="rowRole()"
    >
      <td v-bind="spanAttrs()">
        <slot name="load-more" v-bind="loadMore" />
      </td>
    </tr>
  </tbody>
</template>
