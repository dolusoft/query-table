import type {
  ColumnType,
  FilterCondition,
  FilterRule,
  PageCursors,
  Query,
  QueryChangeReason,
  SortDirection,
  TableQuery
} from '@dolusoft/query-protocol'
import type { RowsUpdate } from '@dolusoft/query-table-core/row-changes'
import type { Component } from 'vue'

/**
 * Public contract of `QueryTable`.
 *
 * Every type a consumer can touch lives in this file. The rendered component
 * is described by `TableProps`, `TableEmits`, `TableSlots` and
 * `QueryTableExpose`; `CONTRACT.md` is generated from this file and from
 * the component, and `contract/rules.md` holds the behavior rules.
 */

/**
 * The query types are the protocol's (`@dolusoft/query-protocol`), exported
 * again so a consumer of the Vue package imports them from here, as in 2.2.x.
 */
export type {
  ColumnType,
  CursorQuery,
  CursorRequest,
  FilterCondition,
  FilterRule,
  FilterValue,
  NoValueCondition,
  NoValueFilterRule,
  PageCursors,
  Query,
  QueryChangeReason,
  RangeCondition,
  RangeFilterRule,
  SortDirection,
  SortState,
  TableQuery,
  ValueCondition,
  ValueFilterRule
} from '@dolusoft/query-protocol'

/**
 * What produced the `rows` given with it (C-93), from the core's row-change
 * module (`@dolusoft/query-table-core/row-changes`).
 */
export type { RowsUpdate } from '@dolusoft/query-table-core/row-changes'

/**
 * Rows the user selected (`v-model:selection`), keyed by the row identity
 * (`rowKey`, as a string). Only `true` entries count.
 */
export type RowSelection = Record<string, boolean>

/**
 * Rows pinned to the top or the bottom of the page (`v-model:rowPinning`,
 * C-74): row keys (`rowKey` as a string) in the order they were pinned.
 */
export interface RowPinning {
  top: string[]
  bottom: string[]
}

/**
 * Column definition. Pure data: the table never writes to these objects.
 * Extend it with your own fields (`interface MyColumn extends Column {}`).
 */
export interface Column {
  /**
   * Row property shown in the column. A dotted path (`'a.b'`) reads nested
   * values. The same string is used as `field` in `query.sort` and
   * `query.filters`.
   */
  field: string
  /** Header text. */
  title?: string
  /** Defaults to `'string'`. Case-insensitive at runtime. */
  type?: ColumnType
  /**
   * Header width, any CSS length, written as the header cell's inline
   * `width`. A resizable column takes the pixel width of a `columnResize`
   * event back here (`${width}px`): the table keeps no width of its own.
   */
  width?: string
  /**
   * `'left'` draws the column before the others, `'right'` after them;
   * inside a side the order of `columns` holds. Their cells get
   * `data-pinned` and the measured offset. Sticky positioning is the
   * consumer's CSS.
   */
  pinned?: 'left' | 'right'
  /** Show a resize handle for this column (needs table `resizable`). Defaults to `true`. */
  resizable?: boolean
  /** Show a reorder handle for this column (needs table `reorderable`). Defaults to `true`. */
  reorderable?: boolean
  /**
   * Smallest width a resize gives, in pixels. Defaults to `40`. A value that
   * is not a finite number above `0` counts as unset.
   */
  minWidth?: number
  /**
   * Largest width a resize gives, in pixels. No limit by default. A value that
   * is not a finite number above `0` counts as unset; a `minWidth` above it wins.
   */
  maxWidth?: number
  /**
   * A weight, as in CSS `flex-grow` (C-132): in a container wider than the
   * table, the room goes to the columns with `grow`, divided by their
   * weights, on top of their width (`width`, else the automatic width, else
   * `minWidth`), up to `maxWidth`. The other columns and the utility
   * columns keep their width. Drawn as the header cell's width, never
   * emitted. Needs a width, given or automatic, on every visible column
   * that does not grow. Not a finite number above `0` counts as unset.
   */
  grow?: number
  /**
   * Not rendered in the header or the body; its rules in `query` still
   * apply. The table emits `update:columns` with `hide: true` when the user
   * hides it (`control.hide()`).
   */
  hide?: boolean
  /** Show a filter input for this column (needs table `filterable`). Defaults to `true`. */
  filterable?: boolean
  /**
   * The conditions the `filter-menu` slot offers for this column, in this
   * order, in place of the list of its type (C-112). It is how a column offers
   * `IsNull`, `IsNotNull` and `Between`, which the list of a type leaves
   * out. A condition the column type does not take is left out (`Between`
   * on `string`, `Contains` on `number`). Unset, the menu offers the list
   * of the type, as in 3.12. A `bool` column has no menu: it adds `IsNull`
   * and `IsNotNull` of the list to its select (C-120).
   */
  filterConditions?: FilterCondition[]
  /**
   * The condition of text typed without an operator, in place of the type's
   * default (C-117): with `'Equal'`, `abc` in a text column emits an `Equal`
   * rule; `*abc*` still emits `Contains`. One the column type does not offer
   * in `conditionOptions` counts as unset. Unset, text matches by `Contains`
   * and every other type by `Equal`, as in 3.15.
   */
  filterDefaultCondition?: FilterCondition
  /** Allow sorting by this column (needs table `sortable`). Defaults to `true`. */
  sortable?: boolean
  /**
   * With a `details-<field>` slot of another column: this column's cell
   * covers the data row and the details row under it (C-135). Defaults to
   * `false`.
   */
  spanDetails?: boolean
}

/**
 * Attributes of a row's `tr` (`rowAttributes`, C-134): `data-*` and `aria-*`
 * names only; `undefined` writes no attribute.
 */
export type RowAttributes = Record<
  `data-${string}` | `aria-${string}`,
  string | number | undefined
>

/** One row of the totals block under the body. */
export interface FooterRow {
  cells: Array<{ field: string; text: string | number }>
}

export interface PaginationOptions {
  /** Offered page sizes, passed to the `pagination` slot. Defaults to `[10, 20, 30, 50, 100]`; `[]` offers none. */
  pageSizeOptions?: number[]
  /** Render the pagination block even when there are no rows and no total. Defaults to `false`. */
  alwaysShow?: boolean
}

export interface TableProps<
  T extends object = Record<string, unknown>,
  Q extends Query = TableQuery
> {
  /**
   * The table state, used with `v-model:query`. Required: the table is
   * always controlled. A `CursorQuery` (a `cursor` key) pages by cursor.
   */
  query: Q
  /**
   * Cursor mode: the cursors of the page shown (C-56). The next and previous
   * page controls step to them; without the one on a side there is no page
   * on that side.
   */
  cursors?: PageCursors | null
  /**
   * Rows the user selected, used with `v-model:selection`. Given, a column
   * of checkboxes is drawn after the other utility columns; absent, there is
   * no selection. Keys are the row identity (`rowKey`) as a string.
   */
  selection?: RowSelection
  /**
   * Which rows can be selected, with `selection` (C-130): called with the row
   * and its index in `rows`. A row it returns `false` for gets a `disabled`
   * checkbox, is skipped by the header checkbox and keeps its key in
   * `selection` as given: the table neither adds nor drops it. Absent, every
   * row can be selected.
   */
  rowSelectable?: (row: T, index: number) => boolean
  /**
   * Rows pinned to the top or the bottom of the page, used with
   * `v-model:rowPinning` (C-74). Keys are `rowKey` as a string; needs
   * `rowKey`. Keys of rows not in `rows` stay and are not drawn.
   */
  rowPinning?: RowPinning
  /**
   * Milliseconds between the last key of a search typed through the
   * `toolbar` slot and the search being applied (C-58). `0` applies every
   * call at once, for a consumer that debounces on its own. Defaults to `300`.
   */
  searchDebounce?: number
  /**
   * Column definitions, used with `v-model:columns` when the user may
   * change the layout. Never mutated.
   */
  columns: Column[]
  /**
   * Rows of the current page, drawn exactly as given.
   *
   * With `hasSubtable` a row may carry an optional `isExpanded` boolean to
   * seed its expansion state (for example a print or report view that opens
   * every row). Whenever `rows` changes, `isExpanded: true` opens the row,
   * `isExpanded: false` closes it, and a row without the field (or with any
   * other value) keeps what the state is. It is a seed, not a binding: the
   * table never writes it back, and the user's toggles stand until `rows`
   * changes again. The field is not part of `T`; it is read from the row
   * object as given.
   */
  rows?: T[]
  /**
   * Total number of rows on the server, `null` when unknown. It only feeds
   * the `pagination` slot; it never decides whether rows are drawn.
   */
  totalRows?: number | null
  /** Rows of totals drawn in a `tfoot`. */
  footerRows?: FooterRow[]
  /**
   * The consumer is fetching. The root gets `data-loading` and
   * `aria-busy="true"`, the rows given stay drawn, the empty state is not
   * shown and the `loading` slot is drawn as the last row of the body. The
   * table blocks no interaction. Defaults to `false`.
   */
  loading?: boolean
  /** Allow sorting from the headers (needs column `sortable`). Defaults to `false`. */
  sortable?: boolean
  /** Show the filter row. Defaults to `false`. */
  filterable?: boolean
  /**
   * Draw a resize handle in the header cells (needs column `resizable`).
   * Defaults to `false`. The table emits `columnResize`; the consumer writes
   * the width back to `Column.width`.
   */
  resizable?: boolean
  /**
   * Draw each visible column without `Column.width` at the width its content
   * needs (C-100): `measureColumnWidths` after the drawn rows change, clamped
   * as a resize is. The width is drawn, not emitted or written to `columns`;
   * a column with a `width` keeps it. Within one query (paging position,
   * page size and sort aside) the widths only grow. Defaults to `false`.
   */
  autoWidth?: boolean
  /**
   * With `autoWidth`, the widest automatic width of a column without
   * `maxWidth`, in pixels (C-100). Absent, there is no limit.
   */
  autoWidthMax?: number
  /**
   * Draw a reorder handle at the start of the header cells (needs column
   * `reorderable`): dragging it, or the arrow keys, Home and End on it, move
   * a column within its region and emit `update:columns`. Defaults to `false`.
   */
  reorderable?: boolean
  /**
   * Draw a reorder handle in a utility column before the others, on every
   * row that is not pinned (C-133); needs `rowKey`. Dragging it, or ↑, ↓,
   * Home and End on it, emits `rowReorder` with the row's key and the key of
   * the row it goes next to. The table moves no row: pass `rows` in the new
   * order. Defaults to `false`.
   */
  rowReorderable?: boolean
  /** Milliseconds between the last key and the filter being applied. `0` applies on every keystroke. Defaults to `100`. */
  filterDebounce?: number
  /** Options of the `pagination` slot. Paging itself is always on. */
  pagination?: PaginationOptions
  /**
   * Add a column with an expand button and render the `subtable` slot under
   * expanded rows. A row can start expanded with its `isExpanded` field (see
   * `rows`). Defaults to `false`.
   */
  hasSubtable?: boolean
  /**
   * Which rows can expand, with `hasSubtable` (C-98): called with the row and
   * its index in `rows`. A row it returns `false` for gets an empty expand
   * cell (no button), never draws the `subtable` slot, is skipped by
   * `expandAll()` and ignores its `isExpanded` field. Absent, every row can
   * expand.
   */
  rowExpandable?: (row: T, index: number) => boolean
  /**
   * How many rows may be open, with `hasSubtable` (C-123). `'single'` is an
   * accordion: opening a row closes the open one (`rowExpansionChange` tells
   * the closed row first), the `isExpanded` seed opens only the first row
   * that asks, and `expandAll()` does nothing. Defaults to `'multiple'`.
   */
  expandMode?: ExpandMode
  /**
   * A kind for a row, written as `data-row-kind` on its `tr` (C-97): called
   * with the row and its index in `rows`. Data, not styling: the table draws
   * nothing by it, and the consumer's CSS selects
   * `tr[data-row-kind="total"]`. An empty string, `null` or `undefined`
   * writes no attribute.
   */
  rowKind?: (row: T, index: number) => string | null | undefined
  /**
   * Attributes of your own on the row's `tr` (C-134): called with the row
   * and its index in `rows`. Only `data-*` and `aria-*` names are written, so
   * no class and no style; an attribute the table writes on the row itself
   * wins. For a test or an integration that has to find a record, and for
   * state your CSS reads (`tr[data-open]`).
   */
  rowAttributes?: (row: T, index: number) => RowAttributes | null | undefined
  /**
   * Group the rows (C-103): called with each row that is not pinned and its
   * index in `rows`, it returns the row's group key. A run of consecutive
   * rows with the same key is one group, drawn under one `tr.qt-group-row`
   * that holds the `group` slot; the table never reorders, so sort the rows
   * by group yourself. `null` or `undefined` puts a row in no group. Group
   * rows are not rows of `rows`: indexes, the selection and `scrollToIndex`
   * count only the rows given.
   */
  groupBy?: (row: T, index: number) => string | number | null | undefined
  /** Add a column with a button that emits `rowRightPanelClick`. Defaults to `false`. */
  hasRightPanel?: boolean
  /**
   * Identity of a row, for expansion state and for the rendered row (a row
   * keeps the state of its `subtable` components when `rows` reorder): a
   * property name or a function. A string is a direct property read, not a
   * dotted path; use the function form for a nested value. Keys must be
   * unique. Without it the row index is the identity and the expansion state
   * resets whenever `rows` changes.
   */
  rowKey?: (keyof T & string) | ((row: T, index: number) => string | number)
  /**
   * Text the table writes for people: accessible names and the options of a
   * bool filter. Give only the entries you want to change; the rest keep
   * their English defaults.
   */
  labels?: Partial<TableLabels>
  /**
   * Draw only the rows in view of the scroll container, between two spacer
   * rows (C-83). `true` takes the defaults. Give the table
   * `table-layout: fixed` (C-85). Defaults to `false`.
   */
  virtual?: boolean | VirtualOptions
  /**
   * Move the focus between rows with the keyboard (C-109, C-110): ↑ and ↓
   * to the previous and next row, Home and End to the first and last. The
   * keys act while the focus is on a row's focus target (`focus`, else its
   * first focusable element) and land on the next row's, with `virtual`
   * after the row is drawn; the row is shown whole, below a sticky header.
   * Group rows (C-103) and subtable rows are passed over, and so are the
   * rows `skip` names. Each move emits `rowFocus`. Defaults to `false`.
   */
  rowNavigation?: boolean | RowNavigationOptions<T>
  /**
   * Draw the header, the body and the footer as three tables in
   * `.qt-table-head`, `.qt-table-body` and `.qt-table-foot`, so the body
   * scrolls under a header that stays outside it (C-101, C-102). The columns
   * of the body and footer take the widths of the header cells, and the
   * three scroll sideways together. In your CSS give the three wrappers
   * `overflow-y: scroll`, the body a height and `overflow-x: auto`, the
   * header and footer `overflow-x: hidden` and a transparent scrollbar, and
   * the body and footer tables `table-layout: fixed`. Defaults to `false`.
   */
  scrollBody?: boolean
  /**
   * Draw the header row (C-121). With `false` the table draws no `thead`, so
   * nothing of it either: no sort by a click, no filter row, no resize or
   * reorder handle, no clear-all button, no `headerContextMenu`. The sort
   * and the filters of `query` still apply, and the `toolbar` slot still
   * clears filters. What is measured from the header cells is off:
   * `pinned` (columns are drawn unpinned, in `columns` order),
   * `scrollBody` (one table) and `autoWidth`; `Column.width` applies
   * through a `col`. Defaults to `true`.
   */
  header?: boolean
  /**
   * Ask for the next page (`update:query`, reason `page`) when the end of
   * `rows` comes into view (C-88); append the rows of a `page` answer and
   * replace them for any other reason. Needs `rowKey`. `true` takes the
   * defaults. Defaults to `false`.
   */
  infinite?: boolean | InfiniteOptions
  /**
   * Flash the rows that are new and the cells whose value changed while the
   * query stays the same (C-93, C-94). Off by default; needs `rowKey`, and a
   * changed row must be a new object. The table finds the change and marks
   * it with `data-flash`; the skin draws it and sets its length with
   * `--qt-flash-duration`. `true` flashes both; `{ rows, cells }` picks.
   */
  flash?: boolean | FlashOptions
  /**
   * What produced the current `rows`, read when `rows` changes (C-93):
   * `live` may flash; `snapshot` (an answer to a query), `append` (a page
   * added) and `reset` (another source) never do, and `snapshot` and
   * `reset` clear every flash. Without it the table tells an answer from a
   * live change by the query, `loading` and the first rows: a best effort.
   */
  rowsUpdate?: RowsUpdate
}

/** Options of `flash` (C-93). */
export interface FlashOptions {
  /** Flash a row whose key is new. Defaults to `true`. */
  rows?: boolean
  /** Flash a cell whose value changed. Defaults to `true`. */
  cells?: boolean
}

/** Options of `virtual` (C-83 to C-87). */
export interface VirtualOptions {
  /** Height of every row in pixels: nothing is measured (C-84). */
  rowHeight?: number
  /** Height counted for a row not measured yet. Defaults to the first measured row, else `32`. */
  estimateRowHeight?: number
  /**
   * With `rowHeight` and `groupBy`: height of a group row in pixels (C-104).
   * Defaults to `rowHeight`.
   */
  groupRowHeight?: number
  /** Rows drawn beyond each edge of the view. Defaults to `10`. */
  overscan?: number
  /**
   * The scroll container. Defaults to the nearest scrolling ancestor of the
   * table, else the window (C-85).
   */
  scrollElement?: () => HTMLElement | null
  /**
   * When `rows` change, keep the first row wholly in view where it is, found
   * by `rowKey`, unless the first row is in view (C-119). Needs `rowKey`.
   * Defaults to `false`.
   */
  keepAnchor?: boolean
}

/** Options of `rowNavigation` (C-109). */
export interface RowNavigationOptions<T> {
  /**
   * A CSS selector for the element of a row that takes the focus: the first
   * element of the row that matches; it must take the focus. Defaults to
   * the first link, button, checkbox or element with a `tabindex` of the
   * row (a utility button or checkbox included); text fields, selects and
   * radio buttons keep their arrow keys and are not a default target.
   */
  focus?: string
  /**
   * The rows the keys pass over, such as heading rows of a kind (C-97):
   * called with the row and its index in `rows` when a key is pressed.
   */
  skip?: (row: T, index: number) => boolean
}

/** Payload of the `rowFocus` event (C-109). */
export interface RowFocusPayload<T> {
  /** The row that has the focus now. */
  row: T
  /** The row's index in `rows`. */
  rowIndex: number
  /** The key that moved the focus. */
  key: 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'
}

/** How many rows may be open at once (C-123). */
export type ExpandMode = 'multiple' | 'single'

/** Payload of the `rowExpansionChange` event (C-122). */
export interface RowExpansionPayload<T> {
  /** The row the user opened or closed. */
  row: T
  /** The row's index in `rows`. */
  rowIndex: number
  /** The row's identity in the expansion state: `rowKey`, else its index (C-26). */
  rowKey: string | number
  /** The row is open now. */
  expanded: boolean
}

/** Payload of the `rowReorder` event (C-133). */
export interface RowReorderPayload<T> {
  /** The row the user moved. */
  row: T
  /** The row's index in `rows`. */
  rowIndex: number
  /** The moved row's `rowKey`. */
  rowKey: string | number
  /** `rowKey` of the row it goes next to. */
  target: string | number
  /** Whether it goes before or after `target`. */
  place: 'before' | 'after'
}

/** Options of `infinite` (C-88). */
export interface InfiniteOptions {
  /** Ask for the next page when the last this many rows come near. Defaults to `5`. */
  threshold?: number
}

/** Options of `scrollToIndex` (C-87). */
export interface ScrollToIndexOptions {
  /** Where the row ends up in the container. Defaults to `'auto'`: the nearest edge, nothing when in view. */
  align?: 'start' | 'center' | 'end' | 'auto'
}

/** What the `group` slot receives (C-103). */
export interface GroupSlotProps<T> {
  /**
   * The group key `groupBy` returned (not `key`: Vue keeps `key` off slot
   * props).
   */
  groupKey: string | number
  /** The rows in the group. */
  count: number
  /** The first row of the group. */
  row: T
  /** Index of the first row in `rows` (named as in the cell slot). */
  rowIndex: number
}

/** What the `load-more` slot receives (C-89). */
export interface LoadMoreSlotProps {
  /** Ask for the next page now; nothing while `loading` or when `canLoadMore` is false. */
  loadMore: () => void
  /** There is a next page (C-90). */
  canLoadMore: boolean
  loading: boolean
}

/**
 * Every human-readable text the table renders itself. A function receives
 * the column name: its `title`, else its `field`.
 */
export interface TableLabels {
  /** Name and tooltip of the clear-all button. Default `'Clear all filters'`. */
  clearAllFilters: string
  /** Name of a row's expand button. Default `'Expand row'`. */
  expandRow: string
  /** Name of a row's right panel button. Default `'Open right panel'`. */
  openRightPanel: string
  /** Name of a filter input. Default `` name => `Filter ${name}` ``. */
  filterInput: (column: string) => string
  /**
   * Name of the lower bound input of a `Between` filter. Default
   * `` name => `Filter ${name} from` ``. Optional (3.13), so a complete
   * `TableLabels` of 3.12 still type-checks.
   */
  filterInputFrom?: (column: string) => string
  /**
   * Name of the upper bound input of a `Between` filter. Default
   * `` name => `Filter ${name} to` ``. Optional (3.13), like `filterInputFrom`.
   */
  filterInputTo?: (column: string) => string
  /**
   * Name and tooltip of a filter button. `filtered` (3.26) says whether the
   * column is filtered. It is optional: a function that takes the column
   * alone, and a call with the column alone, stay valid, but such a name
   * does not say the state. The table always passes it. Default
   * `` name => `Filter options for ${name}` ``, and
   * `` name => `Filter options for ${name}, filtered` `` while filtered.
   */
  filterOptions: (column: string, filtered?: boolean) => string
  /** Name of a column's resize handle. Default `` name => `Resize ${name}` ``. */
  resizeColumn: (column: string) => string
  /** Name of a column's reorder handle. Default `` name => `Move ${name}` ``. */
  moveColumn: (column: string) => string
  /**
   * Name of a row's reorder handle (C-133). Default `'Move row'`. Optional
   * (3.22), so a complete `TableLabels` of 3.21 still type-checks.
   */
  moveRow?: string
  /**
   * The condition label under a filter input, and the `label` of each entry of
   * `conditions` in the `filter-menu` slot. Receives the condition and the
   * column type: one condition can read differently by type (`GreaterThan` is
   * `'After (>)'` on a date). Default: the label in the protocol's
   * `conditionOptions`, such as `'Contains'` or `'Greater Than (>)'`.
   */
  filterCondition: (condition: FilterCondition, type: ColumnType) => string
  /** Bool filter option that removes the filter. Default `'All'`. */
  boolAll: string
  /** Bool filter option for `true`. Default `'True'`. */
  boolTrue: string
  /** Bool filter option for `false`. Default `'False'`. */
  boolFalse: string
  /** Name of a row's selection checkbox. Default `'Select row'`. */
  selectRow: string
  /** Name of the checkbox that selects every row of the page. Default `'Select all rows'`. */
  selectAllRows: string
  /**
   * Name of the copy button of `CellCopy` (`/cells`, C-129). Default
   * `` value => `Copy ${value}` ``. Optional (3.20), so a complete
   * `TableLabels` of 3.19 still type-checks.
   */
  copyValue?: (value: string) => string
  /**
   * Name of the preview button of `CellPreview` (`/cells`, C-129). Default
   * `` text => `Preview ${text}` ``. Optional (3.20), like `copyValue`.
   */
  previewValue?: (text: string) => string
  /**
   * The text `CellValue` (`/cells`, C-129) draws for an empty value. Default
   * `'-'`. Optional (3.20), like `copyValue`.
   */
  emptyValue?: string
}

/** Payload of the `cellContextMenu` event. */
export interface CellContextMenuPayload<T> {
  event: MouseEvent
  row: T
  /** The column definition the consumer passed. */
  column: Column
  /** Value of the cell (`field` read from `row`). */
  cellValue: unknown
  rowIndex: number
  /** Index into `columns`, hidden columns included. */
  columnIndex: number
}

/** Payload of the `headerContextMenu` event (C-96). */
export interface HeaderContextMenuPayload {
  event: MouseEvent
  /** The column definition the consumer passed. */
  column: Column
  /** Index into `columns`, hidden columns included. */
  columnIndex: number
}

/** Payload of the `columnResize` event. */
export interface ColumnResizePayload {
  /** `field` of the resized column. */
  field: string
  /** New width in whole pixels, within the column's `minWidth` and `maxWidth`. */
  width: number
}

/** What changed the layout in an `update:columns` event (C-68). */
export type ColumnChangeReason = 'visibility' | 'order' | 'pin' | 'resize'

/**
 * Column actions handed to the `header-<field>` and `filter-menu` slots
 * (C-70). Each action emits `update:columns`; the table changes nothing
 * until the consumer writes the new `columns` back.
 */
export interface ColumnControl {
  /** Side the column is pinned to, `false` when it is not pinned. */
  pinned: 'left' | 'right' | false
  /** Pin to a side or unpin: one `update:columns` with reason `pin`. */
  pin: (side: 'left' | 'right' | false) => void
  /** Hide the column: one `update:columns` with reason `visibility`. */
  hide: () => void
  /** There is a visible column on the left within the column's region. */
  canMoveLeft: boolean
  /** There is a visible column on the right within the column's region. */
  canMoveRight: boolean
  /**
   * Move one visible position within the region (C-69): one
   * `update:columns` with reason `order`; nothing at the region's edge.
   */
  move: (direction: 'left' | 'right') => void
}

/** Events of the table. */
export type TableEmits<T, Q extends Query = TableQuery> = {
  /**
   * The user changed the query. `reason` says how. The query is a new object
   * with new `filters` and rule objects; apply it with `v-model:query`.
   */
  'update:query': [query: Q, reason: QueryChangeReason]
  /**
   * The user changed the selection: a new object holding the `true` entries
   * (C-59). Apply it with `v-model:selection`.
   */
  'update:selection': [selection: RowSelection]
  /** The right-panel button of a row was clicked. */
  rowRightPanelClick: [row: T]
  /**
   * A cell was right-clicked. With a listener the browser menu is
   * suppressed; without one the table emits nothing and keeps it.
   */
  cellContextMenu: [payload: CellContextMenuPayload<T>]
  /**
   * A data-column header was right-clicked (C-96). With a listener the
   * browser menu is suppressed; without one the table emits nothing and
   * keeps it. The filter row and utility headers keep the browser menu.
   */
  headerContextMenu: [payload: HeaderContextMenuPayload]
  /**
   * The user resized a column: on release of a drag, on an arrow key or on
   * autofit. Write `width` back to the column (`Column.width`), or the column
   * keeps its old width.
   */
  columnResize: [payload: ColumnResizePayload]
  /**
   * The user changed the layout: visibility, order, pinning or a width
   * (C-68). A new array; changed columns are new objects, the others are
   * yours. Apply it with `v-model:columns`, or the table draws the old one.
   */
  'update:columns': [columns: Column[], reason: ColumnChangeReason]
  /**
   * The user pinned or unpinned a row (C-74): a new map. Apply it with
   * `v-model:rowPinning`, or the table draws the old order.
   */
  'update:rowPinning': [rowPinning: RowPinning]
  /**
   * With `rowNavigation`: a key moved the focus to another row (C-109),
   * once the focus is there. Once per key press; a click or Tab does not
   * emit it.
   */
  rowFocus: [payload: RowFocusPayload<T>]
  /**
   * With `hasSubtable`: the user opened or closed a row with its expand
   * button (C-122), once per press; with `expandMode: 'single'` a press
   * that closes the open row emits for it first (C-123). The state stays
   * the table's (C-26):
   * `isExpanded`, the pruning when `rows` change, `expandAll()`,
   * `collapseAll()` and a row leaving the window of a `virtual` body emit
   * nothing.
   */
  rowExpansionChange: [payload: RowExpansionPayload<T>]
  /**
   * With `rowReorderable`: the user moved a row with its handle (C-133), on
   * the release of a drag or on a key, once per move. Put the row before or
   * after `target` in `rows`, or the table draws the old order.
   */
  rowReorder: [payload: RowReorderPayload<T>]
}

export interface CellSlotProps<T> {
  row: T
  rowIndex: number
  column: Column
  cellValue: unknown
  /** Where the row is pinned (C-74): `'top'`, `'bottom'` or `false`. */
  rowPinned: 'top' | 'bottom' | false
  /**
   * Pin the row to the top or the bottom, or unpin it with `false`: one
   * `update:rowPinning`; nothing for the position the row has, and nothing
   * without `rowKey` and `rowPinning` (C-74).
   */
  pinRow: (position: 'top' | 'bottom' | false) => void
}

export interface HeaderSlotProps {
  column: Column
  /** Direction this column is sorted in, `null` when it is not the sorted one. */
  sortDirection: SortDirection | null
  /** Sorting by this column is possible (table and column `sortable`). */
  sortable: boolean
  /** Sort by this column as a header click does (C-07); does nothing when not `sortable`. */
  toggleSort: () => void
  /** Layout actions of this column (C-70). */
  control: ColumnControl
}

export interface SubtableSlotProps<T> {
  row: T
  rowIndex: number
}

/** Which bound of a `Between` filter an input holds (C-114). */
export type FilterBound = 'lower' | 'upper'

export interface FilterDatetimeSlotProps {
  column: Column
  /** Text currently in the filter input. */
  value: string | undefined
  /** Replace the input text; the filter is applied after the debounce. */
  updateValue: (value: string) => void
  /**
   * The bound this input holds when the column's condition is `Between`:
   * the slot is then drawn twice, `'lower'` first. `null` for a filter of
   * one value (C-114).
   */
  bound: FilterBound | null
}

/** One entry of the condition list offered for a column. */
export interface FilterConditionOption {
  value: FilterCondition
  /** English label, for example `'Starts With'`. */
  label: string
}

export interface FilterMenuSlotProps {
  column: Column
  /** Rules of this column currently in `query.filters`. */
  rules: FilterRule[]
  /** Condition shown for the column: the first rule's, else the one picked, else `null`. */
  condition: FilterCondition | null
  /**
   * Conditions offered for the column, labelled by `labels.filterCondition`:
   * the column's `filterConditions`, else those of its type (C-112).
   */
  conditions: FilterConditionOption[]
  /**
   * Pick a condition. With a value typed the filter is applied; otherwise the
   * pick waits for a value. `null` clears the filter. `IsNull` and
   * `IsNotNull` apply at once (C-113); `Between` waits for both bounds
   * (C-114). Any condition is taken, also one outside `conditions`: the
   * column's `filterConditions` only drives the menu (C-112).
   */
  setCondition: (condition: FilterCondition | null) => void
  /** Remove the rules of this column. Sort is left alone. */
  clear: () => void
  /** Sorting by this column is possible (table and column `sortable`). */
  sortable: boolean
  /** Direction this column is sorted in, `null` when it is not the sorted one. */
  sortDirection: SortDirection | null
  /** Sort by this column. */
  setSort: (direction: SortDirection) => void
  /**
   * The filter button, as a component to place in your popover trigger:
   * `<PopoverTrigger as-child><trigger /></PopoverTrigger>`. It renders a
   * single `button.qt-filter-button` and merges the attributes it receives.
   */
  trigger: Component
  /** Layout actions of this column (C-70). */
  control: ColumnControl
}

export interface ToolbarSlotProps {
  /** There is a filter rule or typed filter text to clear. */
  canClearFilters: boolean
  /** Remove every filter rule, the same as the clear-all button (C-22). */
  clearFilters: () => void
  /** Search text to show: the text being typed, else `query.search`, else `''`. */
  search: string
  /**
   * The search input changed: the text is applied after `searchDebounce`,
   * at once when it is `0` (C-58).
   */
  setSearch: (text: string) => void
  /** Apply a typed search now (Enter). Does nothing when nothing is pending. */
  applySearch: () => void
}

export interface PaginationSlotProps {
  page: number
  pageSize: number
  /** `null` when `totalRows` is unknown. */
  pageCount: number | null
  totalRows: number | null
  pageSizeOptions: number[]
  canPrevious: boolean
  /** `page < pageCount` when the total is known, else `rows.length >= pageSize`. */
  canNext: boolean
  /** Go to a page; clamped to `[1, pageCount]` when the total is known. */
  setPage: (page: number) => void
  nextPage: () => void
  previousPage: () => void
  /** Change the page size and return to page 1 in one update. */
  setPageSize: (size: number) => void
  /**
   * The query pages by cursor (C-56). There is no page number then: `page`
   * is `1`, `pageCount` is `null`, and `canPrevious` / `canNext` say whether
   * `cursors` hold a cursor on that side.
   */
  cursorMode: boolean
}

/** Slots of the table. Slot names are kebab-case. */
export interface TableSlots<T> {
  /** Content above the table. */
  toolbar?(props: ToolbarSlotProps): unknown
  /** Replaces the date input of `date` and `datetime` filters. */
  'filter-datetime'?(props: FilterDatetimeSlotProps): unknown
  /**
   * Content of the filter menu of a column; see `FilterMenuSlotProps`.
   * Without it there is no filter button. A `bool` column does not render it:
   * its select has no condition to pick.
   */
  'filter-menu'?(props: FilterMenuSlotProps): unknown
  /** Content of an expanded row (needs `hasSubtable`). */
  subtable?(props: SubtableSlotProps<T>): unknown
  /** Shown when there are no rows and `loading` is off. */
  empty?(): unknown
  /**
   * Drawn while `loading` is on, in a `tr.qt-loading-row` that is the last
   * row of the body. The rows stay; place the row over them in your CSS.
   */
  loading?(): unknown
  /** Paging controls. The block is drawn only when this slot is given. */
  pagination?(props: PaginationSlotProps): unknown
  /**
   * With `infinite`: the last row of the body while `loading` is off, in a
   * `tr.qt-load-more-row`, for a "load more" or "try again" control (C-89).
   */
  'load-more'?(props: LoadMoreSlotProps): unknown
  /**
   * With `groupBy`: the content of a group row, one `th` that spans every
   * column above the rows of the group (C-103). Without it the cell shows
   * the key.
   */
  group?(props: GroupSlotProps<T>): unknown
  /**
   * The sort icon of a sortable header, for its direction; `false` when the
   * column is not sorted (C-131). Each `icon-*` slot replaces the built-in
   * `svg` only: the button keeps its class, attributes and its name from
   * `labels`, so draw decoration with no name of its own.
   */
  'icon-sort'?(props: { direction: SortDirection | false }): unknown
  /**
   * The funnel of the filter button a `filter-menu` slot receives; `filled`
   * while the column has a rule (C-131).
   */
  'icon-filter'?(props: { filled: boolean }): unknown
  /** The cross of the clear-all button (C-131). */
  'icon-clear-all'?(): unknown
  /** The grip of a column's or a row's reorder handle (C-131). */
  'icon-reorder'?(): unknown
  /** The chevron of a row's expand button (C-131). */
  'icon-expand'?(props: { expanded: boolean }): unknown
  /** The plus sign of a row's right panel button (C-131). */
  'icon-right-panel'?(): unknown
  /** The icon of `CellCopy`'s button inside this table (C-131). */
  'icon-copy'?(): unknown
  /** The icon of `CellPreview`'s button inside this table (C-131). */
  'icon-preview'?(): unknown
  /**
   * Header content of one column: `header-${column.field}`. It replaces the
   * sort button or the title only; the header cell, its filter row and its
   * resize handle stay. Draw a sort control with `toggleSort` if you want one.
   */
  [key: `header-${string}`]: ((props: HeaderSlotProps) => unknown) | undefined
  /** Cell content of one column: `cell-${column.field}`. */
  [key: `cell-${string}`]: ((props: CellSlotProps<T>) => unknown) | undefined
  /**
   * Second line of a record under one column: `details-${column.field}`
   * (C-135). With at least one of a drawn column every data row is followed
   * by a `tr.qt-details-row`, always open, whose cells follow the columns.
   */
  [key: `details-${string}`]: ((props: CellSlotProps<T>) => unknown) | undefined
}

/** What a template ref to the table exposes. */
export interface QueryTableExpose {
  /** Close every expanded row. */
  collapseAll(): void
  /**
   * Open every row in `rows` (needs `hasSubtable`). Rows that arrive later
   * are not opened, and nothing is fetched.
   */
  expandAll(): void
  /**
   * Move focus to the filter of a column: its filter input, or the first
   * focusable element the `filter-datetime` slot draws. Returns `false` when
   * nothing took focus (no filter drawn for the field, a disabled select).
   */
  focusFilter(field: string): boolean
  /**
   * Apply typed-but-not-yet-applied filter text now, in one `update:query`
   * that has been emitted when the call returns.
   */
  flushPendingFilters(): void
  /**
   * Scroll the row with this index in `rows` into view (C-87). Emits
   * nothing; an index outside `rows` does nothing.
   */
  scrollToIndex(index: number, options?: ScrollToIndexOptions): void
  /**
   * With `infinite`: ask for the next page now (C-89), as a retry after an
   * error. Nothing while `loading` or when there is no next page.
   */
  loadMore(): void
  /**
   * The width each drawn column needs for its content (C-99), by `field`:
   * the header label and the cells of the drawn data rows, padding and
   * border included, in whole pixels rounded up, as the browser lays them
   * out without widths. The filter row and the resize handle do not count.
   * Not clamped to `minWidth` and `maxWidth`. Only `fields`, when given; a
   * hidden column, or a table that is not displayed, is left out. Emits
   * nothing and keeps no width: writing one back as `Column.width` is the
   * consumer's.
   */
  measureColumnWidths(fields?: readonly string[]): Record<string, number>
}
