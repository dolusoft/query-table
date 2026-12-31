<script
  setup
  lang="ts"
  generic="T extends object, Q extends Query = TableQuery"
>
import {
  computed,
  getCurrentInstance,
  onBeforeUpdate,
  shallowRef,
  useSlots
} from 'vue'

import { useRowNavigation } from './body/use-row-navigation'
import { applyWidth, sideOf, type PinSide } from './columns/column-layout'
import type {
  CellSlotProps,
  HeaderSlotProps,
  LoadMoreSlotProps,
  Query,
  QueryTableExpose,
  TableEmits,
  TableProps,
  TableQuery,
  TableSlots,
  ToolbarSlotProps
} from './contract'
import { resolveLabels } from './core/labels'
import { provideTableContext, type TableIcons } from './core/table-context'
import { focusFilterOf } from './filter/focus-filter'
import { useChangeFlash } from './flash/use-change-flash'
import { useHeaderContextMenu } from './header/use-header-context-menu'
import TableBody from './parts/table-body.vue'
import TableFooter from './parts/table-footer.vue'
import TableHeader from './parts/table-header.vue'
import TablePagination from './parts/table-pagination.vue'
import { utilityKey, type Utility } from './pin/pin'
import { useHeaderGeometry } from './pin/use-header-geometry'
import { useColumnReorder } from './reorder/use-column-reorder'
import { useRowReorder } from './reorder/use-row-reorder'
import { measureColumnWidths } from './resize/measure-widths'
import { useAutoWidth } from './resize/use-auto-width'
import { useColumnResize } from './resize/use-column-resize'
import { useGrowingColumns } from './resize/use-growing-columns'
import { useScrollBody } from './scroll/use-scroll-body'
import { useQueryTable } from './use-query-table'
import { useLoadMore } from './virtual/use-load-more'
import { useRowWindow } from './virtual/use-row-window'

defineOptions({ name: 'QueryTable' })

const props = withDefaults(defineProps<TableProps<T, Q>>(), {
  cursors: null,
  selection: undefined,
  rowSelectable: undefined,
  rowPinning: undefined,
  searchDebounce: 300,
  rows: () => [],
  totalRows: null,
  footerRows: () => [],
  loading: false,
  sortable: false,
  filterable: false,
  resizable: false,
  autoWidth: false,
  autoWidthMax: undefined,
  reorderable: false,
  rowReorderable: false,
  filterDebounce: 100,
  hasSubtable: false,
  rowExpandable: undefined,
  expandMode: 'multiple',
  rowKind: undefined,
  rowAttributes: undefined,
  groupBy: undefined,
  hasRightPanel: false,
  rowKey: undefined,
  labels: undefined,
  virtual: false,
  rowNavigation: false,
  scrollBody: false,
  header: true,
  infinite: false,
  flash: false,
  rowsUpdate: undefined
})

const emit = defineEmits<TableEmits<T, Q>>()

const slots = defineSlots<TableSlots<T>>()
const rawSlots = useSlots()

// C-131: the `icon-<name>` slots given, read again before every render, so
// the parts that draw an icon follow a slot given or removed later. A string,
// so an unchanged set triggers nothing.
const iconSlotNames = () =>
  Object.keys(rawSlots)
    .filter(name => name.startsWith('icon-'))
    .sort()
    .join('\n')
const givenIcons = shallowRef(iconSlotNames())
// C-135: the `details-<field>` slots given, followed the same way.
const detailsSlotNames = () =>
  Object.keys(rawSlots)
    .filter(name => name.startsWith('details-'))
    .sort()
    .join('\n')
const givenDetails = shallowRef(detailsSlotNames())
onBeforeUpdate(() => {
  givenIcons.value = iconSlotNames()
  givenDetails.value = detailsSlotNames()
})
const icons: TableIcons = {
  has: name => givenIcons.value.split('\n').includes(`icon-${name}`),
  slots: rawSlots
}

// Without the header nothing measures the pin offsets, the widths of the
// split tables or the automatic widths, so those are off (C-121). The columns
// go to the composable unpinned: they keep `columns` order. No layout update
// can come from them, since the controls that emit one sit in the header.
const split = () => props.header && props.scrollBody
/** Rows of the header in the row count (C-86): none without it. */
const headerRows = () => (props.header ? 1 : 0)
const unpinned = computed(() =>
  props.columns.map(column => {
    if (!column.pinned) {
      return column
    }
    const copy = { ...column }
    delete copy.pinned
    return copy
  })
)

// Every piece of state lives in the composable; the component draws it. The
// table never writes to its props.
const state = useQueryTable<T, Q>({
  query: () => props.query,
  columns: () => (props.header ? props.columns : unpinned.value),
  rows: () => props.rows,
  totalRows: () => props.totalRows,
  cursors: () => props.cursors,
  sortable: () => props.sortable,
  filterDebounce: () => props.filterDebounce,
  searchDebounce: () => props.searchDebounce,
  selection: () => props.selection,
  rowSelectable: () => props.rowSelectable,
  rowPinning: () => props.rowPinning,
  rowKey: () => props.rowKey,
  hasSubtable: () => props.hasSubtable,
  rowExpandable: () => props.rowExpandable,
  expandMode: () => props.expandMode,
  pageSizeOptions: () => props.pagination?.pageSizeOptions,
  onQueryChange: (query, reason) => emit('update:query', query, reason),
  onSelectionChange: selection => emit('update:selection', selection),
  onColumnsChange: (columns, reason) => emit('update:columns', columns, reason),
  onRowPinningChange: rowPinning => emit('update:rowPinning', rowPinning),
  // A press of a row's expand button (C-122).
  onRowExpansionChange: payload => emit('rowExpansionChange', payload)
})
const { filters, sort, search, expansion } = state
const rowSelection = state.selection
const paginationProps = state.pagination

const labels = computed(() => resolveLabels(props.labels))

// C-28 / C-96: the browser menu is suppressed only for a consumer that listens.
// The check runs when the event fires: a listener is not a prop, so adding one
// later does not re-render the table.
const instance = getCurrentInstance()
// A `.once` listener arrives as `onCellContextMenuOnce` / `onHeaderContextMenuOnce`.
const hasContextMenuListener = () => {
  const vnodeProps = instance?.vnode.props
  return !!(vnodeProps?.onCellContextMenu || vnodeProps?.onCellContextMenuOnce)
}
const hasHeaderContextMenuListener = () => {
  const vnodeProps = instance?.vnode.props
  return !!(
    vnodeProps?.onHeaderContextMenu || vnodeProps?.onHeaderContextMenuOnce
  )
}

const entries = state.columns
const visibleColumns = computed(() => entries.value.map(e => e.column))

const { onContextMenu: onHeaderContextMenu } = useHeaderContextMenu({
  columns: () => visibleColumns.value,
  indexOf: field => entries.value.find(e => e.column.field === field)?.index,
  listening: () => hasHeaderContextMenuListener(),
  onContextMenu: payload => emit('headerContextMenu', payload)
})
const hasPinned = state.hasPinned
/** Row handles need `rowKey` (C-133). */
const hasRowReorder = () => props.rowReorderable && props.rowKey !== undefined
/**
 * The row handle first, then right panel, subtable and selection (C-22: the
 * first hosts clear-all).
 */
const utilities = computed(() =>
  [
    hasRowReorder() ? 'reorder' : null,
    props.hasRightPanel ? 'right-panel' : null,
    props.hasSubtable ? 'subtable' : null,
    rowSelection.enabled.value ? 'select' : null
  ].filter((name): name is Utility => name !== null)
)
const utilityCount = computed(() => utilities.value.length)
const columnCount = computed(() => entries.value.length + utilityCount.value)

/** Utilities are pinned only with a left-pinned column (C-46, C-71). */
const utilitySide = (): PinSide => (hasPinned.value ? 'left' : false)
/** The table of the header: with `scrollBody` the first of three (C-101). */
const tableEl = shallowRef<HTMLTableElement | null>(null)
// With `scrollBody` the body rows have a table of their own, and the three
// tables a wrapper each; without it the one table holds every part.
const bodyTableEl = shallowRef<HTMLTableElement | null>(null)
const headWrap = shallowRef<HTMLElement | null>(null)
const bodyWrap = shallowRef<HTMLElement | null>(null)
const footWrap = shallowRef<HTMLElement | null>(null)
/** The table of the body rows. */
const bodyTable = computed(() => bodyTableEl.value ?? tableEl.value)
/** With `scrollBody`, the body table to measure apart from the header. */
const splitBody = () => (split() ? bodyTableEl.value : null)
const {
  widths,
  tableWidth,
  offsets,
  columns: cellWidths
} = useHeaderGeometry({
  table: tableEl,
  cells: () => [
    ...utilities.value.map(utility => ({
      key: utilityKey(utility),
      side: utilitySide()
    })),
    ...entries.value.map(({ column }) => ({
      key: column.field,
      side: sideOf(column)
    }))
  ],
  active: () =>
    split() ||
    entries.value.some(entry => sideOf(entry.column) !== false) ||
    (props.header &&
      props.resizable &&
      entries.value.some(entry => entry.column.resizable !== false))
})
/** The `col` widths of the body and footer tables (C-101), in pixels. */
const colWidths = computed(() =>
  Array.from({ length: columnCount.value }, (_, i) => cellWidths.value[i])
)
useScrollBody({
  enabled: split,
  wrappers: () => ({
    head: headWrap.value,
    body: bodyWrap.value,
    foot: footWrap.value
  }),
  headTable: () => tableEl.value,
  bodyTable: () => bodyTableEl.value,
  colWidths: () => colWidths.value,
  rows: () => props.rows
})
const resize = useColumnResize({
  resizable: () => props.resizable,
  measuredWidth: field => widths.value[field],
  tableWidth: () => tableWidth.value,
  body: splitBody,
  // C-68: the width goes back as `columnResize`, then as the new `columns`.
  emit: payload => {
    emit('columnResize', payload)
    const next = applyWidth(props.columns, payload.field, `${payload.width}px`)
    if (next) {
      emit('update:columns', next, 'resize')
    }
  },
  // C-132: growing columns take the room, and a growing column emits its
  // base (D-05). Read when a resize starts, after `grow` exists.
  growing: () => grow.active.value,
  emitted: (field, drawn) => grow.emitted(field, drawn)
})

// Automatic widths of the columns without a width (C-100): drawn on the
// header cells, never emitted.
const autoWidth = useAutoWidth({
  enabled: () => props.header && props.autoWidth,
  max: () => props.autoWidthMax,
  table: tableEl,
  body: splitBody,
  columns: () => visibleColumns.value,
  rows: () => props.rows,
  query: () => props.query,
  rowsUpdate: () => props.rowsUpdate
})

// Growing columns (C-132, ADR 0024): the room of a wider container goes to
// the columns with `grow`, drawn on the header cells, never emitted.
const grow = useGrowingColumns({
  enabled: () => props.header,
  table: tableEl,
  columns: () => visibleColumns.value,
  autoWidth: () => props.autoWidth,
  autoWidths: () => autoWidth.widths.value,
  utilities: () => utilities.value.join(' '),
  preview: () => resize.preview.value
})

// A details row under every data row, with a `details-<field>` slot of a
// drawn column (C-135).
const hasDetails = computed(() => {
  if (givenDetails.value === '') {
    return false
  }
  const names = new Set(givenDetails.value.split('\n'))
  return entries.value.some(e => names.has(`details-${e.column.field}`))
})

// The virtual body (C-83 to C-87) and infinite scroll (C-88 to C-90).
// Without `virtual` the body draws `bodyRows` as they are; without
// `infinite` nothing is asked for.
const rowWindow = useRowWindow<T>({
  virtual: () => props.virtual,
  table: bodyTable,
  bodyRows: () => state.rowPinning.rows.value,
  keyOf: expansion.keyOf,
  hasRowKey: () => props.rowKey !== undefined,
  isExpanded: expansion.isExpanded,
  hasDetails: () => hasDetails.value,
  groupBy: () => props.groupBy,
  headerRows: () => headerRows()
})
// Keyboard navigation between rows (C-109 to C-111). Off, no listener.
const navigation = useRowNavigation<T>({
  rowNavigation: () => props.rowNavigation,
  table: bodyTable,
  bodyRows: () => state.rowPinning.rows.value,
  keyOf: expansion.keyOf,
  hasRowKey: () => props.rowKey !== undefined,
  virtual: rowWindow.enabled,
  scrollToIndex: rowWindow.scrollToIndex,
  reveal: rowWindow.reveal,
  busy: rowWindow.busy,
  onFocus: payload => emit('rowFocus', payload)
})
// Reordering rows by their handle (C-133): one `rowReorder` per move.
const rowReorder = useRowReorder<T>({
  rowReorderable: () => props.rowReorderable,
  hasRowKey: () => props.rowKey !== undefined,
  table: bodyTable,
  rows: () => props.rows,
  bodyRows: () => state.rowPinning.rows.value,
  keyOf: expansion.keyOf,
  virtual: rowWindow.enabled,
  scrollToIndex: rowWindow.scrollToIndex,
  reveal: rowWindow.reveal,
  drawn: () => rowWindow.drawn.value,
  onMove: payload => emit('rowReorder', payload)
})
/** The `tbody` listener of the navigation: none while it is off (C-111). */
const navigationListeners = () =>
  navigation.enabled() ? { keydown: navigation.onKeyDown } : {}
const infinite = useLoadMore({
  infinite: () => props.infinite,
  rowKey: () => props.rowKey,
  rows: () => props.rows,
  query: () => props.query,
  totalRows: () => props.totalRows,
  cursors: () => props.cursors,
  loading: () => props.loading,
  nextPage: () => paginationProps.value.nextPage(),
  table: bodyTable,
  virtual: rowWindow.enabled,
  window: () =>
    rowWindow.ready.value
      ? { end: rowWindow.range.value.end, count: rowWindow.centerCount() }
      : null
})
const loadMoreProps = computed<LoadMoreSlotProps | null>(() =>
  infinite.enabled.value
    ? {
        loadMore: infinite.loadMore,
        canLoadMore: infinite.canLoadMore.value,
        loading: props.loading
      }
    : null
)
const footerCount = computed(() => props.footerRows.length)
/** More to load in an infinite list: the count is not the rows given (C-86). */
const growing = () => infinite.enabled.value && infinite.canLoadMore.value
const ariaRowCount = computed(() => {
  if (!rowWindow.enabled()) {
    return undefined
  }
  const total = props.totalRows
  // The group rows of the pages still to load are unknown (C-104).
  if (growing() && (total === null || rowWindow.groupCount() > 0)) {
    return -1
  }
  const rows = growing() && total !== null ? total : props.rows.length
  return (
    headerRows() +
    rows +
    rowWindow.partCount() +
    rowWindow.groupCount() +
    footerCount.value
  )
})
/** `aria-rowindex` of the first footer row, or `undefined` (C-86). */
const footerRowIndex = computed(() =>
  !rowWindow.enabled() || growing()
    ? undefined
    : 1 +
      headerRows() +
      props.rows.length +
      rowWindow.partCount() +
      rowWindow.groupCount()
)

// The change flash (C-93 to C-95). Off, one watcher of `flash` and nothing
// else; the body gets `null` and draws what it drew in 3.2.
const flashView = useChangeFlash<T>({
  flash: () => props.flash,
  rowsUpdate: () => props.rowsUpdate,
  rows: () => props.rows,
  query: () => props.query,
  loading: () => props.loading,
  fields: () => entries.value.map(entry => entry.column.field),
  rowKey: () => props.rowKey,
  table: bodyTable
})

const reorder = useColumnReorder({
  reorderable: () => props.reorderable,
  table: tableEl,
  layout: state.layout,
  columns: () => props.columns
})

provideTableContext({
  filters,
  sort,
  layout: state.layout,
  resize,
  reorder,
  selection: rowSelection,
  labels: () => labels.value,
  icons,
  grow
})

const showPagination = computed(
  () =>
    !!slots.pagination &&
    (props.rows.length > 0 ||
      (props.totalRows ?? 0) > 0 ||
      (props.pagination?.alwaysShow ?? false))
)

// A computed, so a pending filter draft re-renders the root only when the
// answer changes, not with every key typed.
const canClearFilters = computed(() => filters.canClearAll())

const toolbarProps = (): ToolbarSlotProps => ({
  canClearFilters: canClearFilters.value,
  clearFilters: () => {
    filters.clearAll()
  },
  search: search.text.value,
  setSearch: search.set,
  applySearch: () => {
    search.apply()
  }
})

// The slots `table-body` draws: only the ones the consumer gave are passed on,
// so the body can tell whether a `cell-<field>` or `empty` slot exists.
const bodySlotNames = () =>
  Object.keys(rawSlots).filter(
    name =>
      name.startsWith('cell-') ||
      name.startsWith('details-') ||
      name === 'subtable' ||
      name === 'empty' ||
      name === 'loading' ||
      name === 'load-more' ||
      name === 'group'
  )
// A string, so the header sees a changed prop only when the set changes;
// one name per line, since a field name may hold a space.
const headerSlotNames = () =>
  Object.keys(rawSlots)
    .filter(
      name =>
        name.startsWith('header-') ||
        name === 'filter-datetime' ||
        name === 'filter-menu'
    )
    .sort()
    .join('\n')
// The `cell-<field>` and `details-<field>` slots the rows call, as one string:
// the body's cells change only when the set changes (K311-3).
const cellSlotNames = () =>
  Object.keys(rawSlots)
    .filter(name => name.startsWith('cell-') || name.startsWith('details-'))
    .sort()
    .join('\n')

const exposed: QueryTableExpose = {
  collapseAll: expansion.collapseAll,
  expandAll: expansion.expandAll,
  focusFilter: field => focusFilterOf(tableEl.value, field),
  flushPendingFilters: () => {
    filters.flushAll()
  },
  scrollToIndex: rowWindow.scrollToIndex,
  loadMore: infinite.loadMore,
  measureColumnWidths: fields =>
    measureColumnWidths(tableEl.value, fields, splitBody())
}
defineExpose(exposed)
</script>

<template>
  <div
    class="qt-datatable"
    :data-empty="!loading && rows.length === 0 ? '' : undefined"
    :data-loading="loading ? '' : undefined"
    :aria-busy="loading ? 'true' : undefined"
  >
    <slot name="toolbar" v-bind="toolbarProps()" />
    <div
      class="qt-table-responsive"
      :role="split() ? 'table' : undefined"
      :aria-rowcount="split() ? ariaRowCount : undefined"
    >
      <!-- C-101: three tables, so the body scrolls under the header; the
           body and footer columns take the widths of the header cells. -->
      <template v-if="split()">
        <div ref="headWrap" class="qt-table-head">
          <table ref="tableEl" class="qt-table" role="presentation">
            <thead role="rowgroup" @contextmenu="onHeaderContextMenu">
              <table-header
                :columns="visibleColumns"
                :query="query"
                :filterable="filterable"
                :utilities="utilities"
                :has-pinned="hasPinned"
                :offsets="offsets"
                :auto-widths="autoWidth.widths.value"
                :slot-names="headerSlotNames()"
                :aria-rowindex="rowWindow.enabled() ? 1 : undefined"
                roles
              >
                <!-- Stable slots: the header re-renders only when its props
                     change, not with every render of the root (`loading`,
                     `rows`). `slot-names` says which ones the consumer gave. -->
                <template #header="p">
                  <!-- Names are dynamic (header-<field>); the types only widen here. -->
                  <slot
                    :name="`header-${p.column.field}` as 'header-x'"
                    v-bind="p as HeaderSlotProps"
                  />
                </template>
                <template #filter-datetime="p">
                  <slot name="filter-datetime" v-bind="p" />
                </template>
                <template #filter-menu="p">
                  <slot name="filter-menu" v-bind="p" />
                </template>
              </table-header>
            </thead>
          </table>
        </div>
        <div ref="bodyWrap" class="qt-table-body">
          <table ref="bodyTableEl" class="qt-table" role="presentation">
            <colgroup>
              <col
                v-for="(width, i) in colWidths"
                :key="i"
                :style="
                  width === undefined ? undefined : { width: `${width}px` }
                "
              />
            </colgroup>
            <table-body
              :rows="rows"
              :body-rows="rowWindow.drawn.value"
              :pin-row="state.rowPinning.pin"
              :loading="loading"
              :entries="entries"
              :slot-names="cellSlotNames()"
              :has-details="hasDetails"
              :column-count="columnCount"
              :has-subtable="hasSubtable"
              :has-right-panel="hasRightPanel"
              :has-reorder="hasRowReorder()"
              :dragging="rowReorder.dragging.value"
              :handle="rowReorder.listeners"
              :has-selection="rowSelection.enabled.value"
              :is-selected="rowSelection.isSelected"
              :can-select="rowSelection.canSelect"
              :toggle-selected="rowSelection.toggle"
              :has-pinned="hasPinned"
              :offsets="offsets"
              :key-of="expansion.keyOf"
              :can-expand="expansion.canExpand"
              :is-expanded="expansion.isExpanded"
              :toggle="expansion.toggle"
              :row-kind="rowKind"
              :row-attributes="rowAttributes"
              :labels="labels"
              :has-context-menu-listener="hasContextMenuListener"
              :load-more="loadMoreProps"
              :flash="flashView"
              roles
              @row-right-panel-click="row => emit('rowRightPanelClick', row)"
              @cell-context-menu="payload => emit('cellContextMenu', payload)"
              @focusin="rowWindow.onFocusIn"
              @focusout="rowWindow.onFocusOut"
              v-on="navigationListeners()"
            >
              <template v-for="name in bodySlotNames()" :key="name" #[name]="p">
                <!-- Names are dynamic (cell-<field>); the types only widen here. -->
                <slot :name="name as 'cell-x'" v-bind="p as CellSlotProps<T>" />
              </template>
            </table-body>
          </table>
        </div>
        <div v-if="footerRows.length > 0" ref="footWrap" class="qt-table-foot">
          <table class="qt-table" role="presentation">
            <colgroup>
              <col
                v-for="(width, i) in colWidths"
                :key="i"
                :style="
                  width === undefined ? undefined : { width: `${width}px` }
                "
              />
            </colgroup>
            <table-footer
              :footer-rows="footerRows"
              :entries="entries"
              :utility-count="utilityCount"
              :has-pinned="hasPinned"
              :offsets="offsets"
              :first-row-index="footerRowIndex"
              roles
            />
          </table>
        </div>
      </template>
      <table
        v-else
        ref="tableEl"
        class="qt-table"
        :aria-rowcount="ariaRowCount"
      >
        <!-- C-121: without the header a column width has no header cell to
             sit on; a `col` carries it. -->
        <colgroup v-if="!header">
          <col v-for="utility in utilities" :key="utility" />
          <col
            v-for="entry in entries"
            :key="entry.column.field"
            :style="
              entry.column.width ? { width: entry.column.width } : undefined
            "
          />
        </colgroup>
        <thead v-else @contextmenu="onHeaderContextMenu">
          <table-header
            :columns="visibleColumns"
            :query="query"
            :filterable="filterable"
            :utilities="utilities"
            :has-pinned="hasPinned"
            :offsets="offsets"
            :auto-widths="autoWidth.widths.value"
            :slot-names="headerSlotNames()"
            :aria-rowindex="rowWindow.enabled() ? 1 : undefined"
          >
            <!-- Stable slots: the header re-renders only when its props
                 change, not with every render of the root (`loading`,
                 `rows`). `slot-names` says which ones the consumer gave. -->
            <template #header="p">
              <!-- Names are dynamic (header-<field>); the types only widen here. -->
              <slot
                :name="`header-${p.column.field}` as 'header-x'"
                v-bind="p as HeaderSlotProps"
              />
            </template>
            <template #filter-datetime="p">
              <slot name="filter-datetime" v-bind="p" />
            </template>
            <template #filter-menu="p">
              <slot name="filter-menu" v-bind="p" />
            </template>
          </table-header>
        </thead>
        <table-body
          :rows="rows"
          :body-rows="rowWindow.drawn.value"
          :pin-row="state.rowPinning.pin"
          :loading="loading"
          :entries="entries"
          :slot-names="cellSlotNames()"
          :has-details="hasDetails"
          :column-count="columnCount"
          :has-subtable="hasSubtable"
          :has-right-panel="hasRightPanel"
          :has-reorder="hasRowReorder()"
          :dragging="rowReorder.dragging.value"
          :handle="rowReorder.listeners"
          :has-selection="rowSelection.enabled.value"
          :is-selected="rowSelection.isSelected"
          :can-select="rowSelection.canSelect"
          :toggle-selected="rowSelection.toggle"
          :has-pinned="hasPinned"
          :offsets="offsets"
          :key-of="expansion.keyOf"
          :can-expand="expansion.canExpand"
          :is-expanded="expansion.isExpanded"
          :toggle="expansion.toggle"
          :row-kind="rowKind"
          :row-attributes="rowAttributes"
          :labels="labels"
          :has-context-menu-listener="hasContextMenuListener"
          :load-more="loadMoreProps"
          :flash="flashView"
          @row-right-panel-click="row => emit('rowRightPanelClick', row)"
          @cell-context-menu="payload => emit('cellContextMenu', payload)"
          @focusin="rowWindow.onFocusIn"
          @focusout="rowWindow.onFocusOut"
          v-on="navigationListeners()"
        >
          <template v-for="name in bodySlotNames()" :key="name" #[name]="p">
            <!-- Names are dynamic (cell-<field>); the types only widen here. -->
            <slot :name="name as 'cell-x'" v-bind="p as CellSlotProps<T>" />
          </template>
        </table-body>
        <table-footer
          v-if="footerRows.length > 0"
          :footer-rows="footerRows"
          :entries="entries"
          :utility-count="utilityCount"
          :has-pinned="hasPinned"
          :offsets="offsets"
          :first-row-index="footerRowIndex"
        />
      </table>
    </div>
    <table-pagination v-if="showPagination" :pagination-props="paginationProps">
      <template #pagination="p">
        <slot name="pagination" v-bind="p" />
      </template>
    </table-pagination>
  </div>
</template>
