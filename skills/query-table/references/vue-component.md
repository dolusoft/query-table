# QueryTable and useQueryTable()

Everything here is from `packages/vue/src/contract.ts` and `use-query-table.ts`; `CONTRACT.md` is the full generated list.

## Props that matter

| Prop | Meaning |
| --- | --- |
| `query` (required) | The query, with `v-model:query`. A `CursorQuery` (a `cursor` key) pages by cursor. |
| `columns` (required) | `Column[]`: `field`, `title`, `type`, `width`, `pinned: 'left' \| 'right'`, `resizable`, `minWidth`, `maxWidth`, `grow` (a weight, as in `flex-grow`: the room of a wider container goes to the growing columns on top of their width; every other visible column needs a width, given or automatic, C-132), `hide`, `filterable`, `sortable`, `filterConditions` (the conditions its filter menu offers, in place of its type's; the way to offer `IsNull`, `IsNotNull` and `Between`, which draws two inputs named by `labels.filterInputFrom` and `labels.filterInputTo`; on a `bool` column `IsNull` and `IsNotNull` become options of its select). With `v-model:columns` when the user may change the layout. |
| `rows`, `totalRows` | Rows of the current page; the total on the server, `null` when unknown. |
| `sortable`, `filterable`, `resizable` | Turn on the sort buttons, the filter row, the resize handles (each also needs the column to allow it). |
| `filterDebounce` | ms before typed filter text applies (default 100; `0` applies every key). |
| `searchDebounce` | ms before typed search text applies (default 300). |
| `selection` | `v-model:selection`; adds a checkbox column. |
| `rowSelectable` | `(row, index) => boolean`, with `selection`: a row it returns `false` for has a `disabled` checkbox and select all skips it; its key stays in `selection` as given, so leave such rows out of a bulk action yourself (C-130). |
| `rowReorderable` | Draw a `button.qt-row-reorder-handle` in a first utility column, on every row that is not pinned; needs `rowKey`. Dragging it, or ↑ ↓ Home End on it, emits `rowReorder`; the table moves no row, so put it in its place in `rows` yourself (C-133). |
| `cursors` | `{ next, prev }` of the page shown, cursor mode only. |
| `rowPinning` | `v-model:rowPinning`: `{ top, bottom }` row keys pinned to the top or the bottom of the page. Needs `rowKey`. |
| `rowKey` | Property name, or `(row, index) => key`. Needed for expansion and selection across pages, and for row pinning. |
| `hasSubtable`, `hasRightPanel` | Expand button with the `subtable` slot; a button that emits `rowRightPanelClick`. |
| `rowExpandable` | `(row, index) => boolean`, with `hasSubtable`: a row it returns `false` for has no expand button and never opens (C-98). |
| `expandMode` | `'multiple'` (default) or `'single'`, with `hasSubtable`: `'single'` is an accordion, opening a row closes the open one and `rowExpansionChange` tells the closed row first; `expandAll()` does nothing (C-123). |
| `rowKind` | `(row, index) => string \| null \| undefined`: written as `data-row-kind` on the row, for your CSS (a totals or "Others" row); the table takes no row class or style (C-97). |
| `rowAttributes` | `(row, index) => RowAttributes \| null \| undefined`: your own `data-*` and `aria-*` attributes on the row's `tr` (a key a test finds it by, a mark your CSS reads); other names are dropped (C-134). |
| `loading` | You are fetching: rows stay, `data-loading` and `aria-busy` are set, no empty state. |
| `footerRows`, `pagination`, `labels` | Totals row, pager options, replaceable texts. `labels.filterCondition(condition, type)` names a condition: the label under a filter input and each `label` of the `filter-menu` slot's `conditions` (default: the English names of the protocol's `conditionOptions`). |
| `virtual` | `true` or `{ rowHeight, estimateRowHeight, overscan, scrollElement, keepAnchor }`: draw only the rows in view of the scroll container (C-83). |
| `scrollBody` | Draw header, body and footer as three tables in `.qt-table-head`, `.qt-table-body`, `.qt-table-foot`, so only the body scrolls and the vertical scrollbar starts below the header. Give the three `overflow-y: scroll`, the body `overflow-x: auto` and a height, head and foot `overflow-x: hidden; scrollbar-color: transparent transparent` (with `overflow: hidden` their columns end shifted by the scrollbar's width), and the body and footer tables `table-layout: fixed` (C-101, C-102). |
| `header` | `false` draws no `thead`: no sort click, filter row, resize or reorder handle or clear-all button; `pinned`, `scrollBody` and `autoWidth` are off; a column `width` goes on a `col`; name the table with `aria-label` (C-121). Defaults to `true`. |
| `infinite` | `true` or `{ threshold }`: emit the next page action as the end of `rows` comes near; you append the rows (C-88). Needs `rowKey`. |
| `flash` | `true` or `{ rows, cells }`: mark a new row and a changed cell with `data-flash` while the query stays the same; the skin draws it (C-93, C-94). Off by default. Needs `rowKey`. |
| `rowsUpdate` | What produced `rows`: `live` may flash; `snapshot`, `append` and `reset` never do (C-93). Without it the table guesses from the query and `loading`. |

Events: `update:query (query, reason)`, `update:selection`, `update:columns (columns, reason)`, `update:rowPinning`, `rowRightPanelClick`, `cellContextMenu`, `columnResize { field, width }`, `rowExpansionChange { row, rowIndex, rowKey, expanded }` (one per press of an expand button only; `expandAll`, `collapseAll`, `isExpanded`, pruning and a virtual row leaving the view emit nothing, C-122), `rowReorder { row, rowIndex, rowKey, target, place }` (one per drop or key of a row handle: put the row `before` or `after` the row whose key is `target`, C-133). The table keeps no width: write `columnResize` back to `Column.width` (`'180px'`), or the column returns to its old width; with `v-model:columns` the `update:columns` that follows does it for you.

Slots: `toolbar`, `filter-menu`, `filter-datetime`, `subtable`, `empty`, `loading`, `pagination`, `load-more`, `header-<field>`, `cell-<field>`, `details-<field>` (a second, always open row under every record, with a cell per column; `Column.spanDetails` lets a column cover both rows, C-135), and the icon slots `icon-sort` (`{ direction }`), `icon-filter` (`{ filled }`), `icon-clear-all`, `icon-reorder`, `icon-expand` (`{ expanded }`), `icon-right-panel`, `icon-copy` and `icon-preview`: each replaces one built-in `svg` and nothing else, the button keeps its name from `labels`, so give your icon `aria-hidden="true"` (C-131). The pager is drawn only when you give the `pagination` slot. A `filter-menu` slot is how a filter button exists at all; its `trigger` component goes in your popover trigger.

Template ref methods: `focusFilter(field)`, `expandAll()`, `collapseAll()`, `flushPendingFilters()`, `scrollToIndex(index, { align })`, `loadMore()`.

## Column layout

Your `columns` owns the layout: `hide`, the order of the array and `pinned: 'left' | 'right'`. The `header-<field>` and `filter-menu` slots receive `control`: `pinned`, `pin(side)` (`'left'`, `'right'` or `false`), `hide()`, `canMoveLeft`, `canMoveRight` and `move('left' | 'right')`. Each action emits `update:columns (columns, reason)` once, `reason` being a `ColumnChangeReason`: `visibility`, `order`, `pin` or `resize`. The array is new, a changed column is a new object with your other fields kept, the others are your objects, and a default is removed (`hide`, `pinned`), never written as `false`.

```vue
<script setup lang="ts">
const columns = shallowRef<Column[]>(initialColumns)
</script>

<QueryTable v-model:query="query" v-model:columns="columns" ...>
  <template #filter-menu="menu">
    <button @click="menu.control.pin(menu.control.pinned ? false : 'left')">Pin</button>
    <button :disabled="!menu.control.canMoveLeft" @click="menu.control.move('left')">←</button>
    <button @click="menu.control.hide()">Hide</button>
  </template>
</QueryTable>
```

- A consumer that does not write back sees the old layout, and nothing is emitted on mount or when you change `columns` yourself.
- Moving stays inside the column's region (pinned left, not pinned, pinned right); changing the region is pinning.
- With `reorderable` every header cell starts with a `button.qt-reorder-handle` (opt a column out with `reorderable: false`, name it with `labels.moveColumn`). Drag it, or focus it and press ArrowLeft/ArrowRight (one position), Home or End (the region's ends): one `update:columns` with reason `order` per drop or key. While dragging, the table only sets `data-dragging` on the dragged header and `data-drop="before|after"` on the target; Escape cancels. Give the handle `touch-action: none` in your CSS. The focus stays on the moved handle after you write back; the table draws no live region, so announce the new position from `update:columns` yourself.
- Showing a hidden column again is yours: write `columns` without `hide` from your own column picker.
- Keep `columns` in a `shallowRef`: the table emits a new array for every change, so nothing needs to watch its inside.
- The sides are physical (`left`, `right`): an LTR layout is assumed.
- None of these emits `update:query`.

For a source with all rows already loaded, see [local query evaluation](local-query.md) (`useLocalQuery` from the opt-in `/local` entry).

## Page mode, with a pager

```vue
<QueryTable v-model:query="query" :columns="columns" :rows="rows" :total-rows="total" sortable filterable>
  <template #pagination="{ page, pageCount, canPrevious, canNext, previousPage, nextPage }">
    <button :disabled="!canPrevious" @click="previousPage()">Previous</button>
    {{ page }} / {{ pageCount }}
    <button :disabled="!canNext" @click="nextPage()">Next</button>
  </template>
</QueryTable>
```

## Cursor mode

```ts
import type { CursorQuery, PageCursors } from '@dolusoft/query-table'

const query = ref<CursorQuery>({ cursor: null, pageSize: 20, sort: null, filters: [] })
const cursors = ref<PageCursors>({ next: null, prev: null })
```

```vue
<QueryTable v-model:query="query" :cursors="cursors" :total-rows="null" ... />
```

`nextPage` and `previousPage` emit reason `page` with the cursor of that side and do nothing without one; `setPage` does nothing. `prev` may come from your server or from your own stack of visited tokens; the table cannot tell.

## Search and selection

```vue
<QueryTable v-model:query="query" v-model:selection="selected" row-key="id" :search-debounce="300" ...>
  <template #toolbar="{ search, setSearch, applySearch }">
    <input :value="search" aria-label="Search"
      @input="setSearch(($event.target as HTMLInputElement).value)"
      @keydown.enter="applySearch()" />
  </template>
</QueryTable>
```

`selected` is `Record<string, boolean>`; keys of rows on other pages stay in it.

## Row pinning

```vue
<QueryTable v-model:query="query" v-model:rowPinning="pinning" row-key="id" ...>
  <template #cell-name="{ row, rowPinned, pinRow }">
    {{ row.name }}
    <button type="button" @click="pinRow(rowPinned === 'top' ? false : 'top')">Pin</button>
  </template>
</QueryTable>
```

`pinning` is `{ top: string[]; bottom: string[] }`, row keys (`rowKey` as a string) in the order they were pinned. The rows of `rows` in `top` are drawn first and those in `bottom` last, with `data-pinned-row="top|bottom"` (on the subtable row too); `data-row-index` stays the index in `rows`. `pinRow(position)` from a `cell-<field>` slot emits `update:rowPinning` once (`false` unpins; the position the row has emits nothing). Limits (C-74):

- Without `rowKey` the prop is ignored and `pinRow` does nothing.
- Keys of rows on other pages stay in the map and are not drawn: the table never asks for a row. To show a pinned row on every page, add it to `rows` yourself, once per key.
- With an unknown total (`totalRows: null`) such an added row counts for `canNext` (C-23): a page that is full only because of it shows a next page.
- The rows stay in the flow; sticky top or bottom rows are your CSS.

## Virtual and infinite scroll

```vue
<div style="max-height: 28rem; overflow-y: auto">
  <QueryTable v-model:query="query" :rows="rows" row-key="id" virtual infinite @update:query="onQuery" ...>
    <template #load-more="{ loadMore, canLoadMore }">
      <button v-if="canLoadMore" type="button" @click="loadMore()">Load more</button>
    </template>
  </QueryTable>
</div>
```

- `virtual` draws the rows in view and `overscan` more (default 10) between two `tr.qt-virtual-spacer` rows that carry an inline `height`. A row, its details row and its open subtable row are one item. `data-row-index` and the slots' `rowIndex` stay the index in `rows`. Pinned rows are always drawn (C-83).
- Heights are measured per key unless `rowHeight` is given; the table moves the scroll position so rows in view do not jump (C-84).
- `keepAnchor` (with `rowKey`): rows that come in above the view (polling, live rows) leave the first row in view where it is; at the top the new rows show (C-119).
- The scroll container is `scrollElement()`, else the nearest scrolling ancestor, else the window. Set `table-layout: fixed` or widths on every column; a development build warns otherwise (C-85).
- `aria-rowcount`/`aria-rowindex` are written; a focused row stays drawn; printing draws every row (C-86, C-87).
- `infinite` emits `update:query` with reason `page` once per query and row count. Append on `page`, replace on every other reason. More to load: `cursors.next`, or `page < pageCount`, or a full last page with an unknown total (C-90). An empty body draws only the `empty` row, no `load-more` row (C-38, C-89).
- On an error keep the rows and **put back the query of those rows**; `loadMore()` then asks for the same page again (C-88, C-89). If the failed query stays, the next request is for the page after it and the failed page is skipped without a warning:

```ts
let shown = query.value // the query of the rows in `rows`
async function onQuery(next: TableQuery, reason: QueryChangeReason) {
  query.value = next
  try {
    const page = await fetchPage(next)
    rows.value = reason === 'page' ? [...rows.value, ...page.rows] : page.rows
    shown = next
  } catch {
    query.value = shown // keep the rows, put back their query
  }
}
```

## Change flash

```vue
<QueryTable :rows="rows" row-key="id" flash :rows-update="update" ... />
```

- The table compares each new `rows` with the one before by `rowKey` and marks a new row and a cell whose column `field` value changed with `data-flash` (`a` or `b`; it switches when a flash starts again). Only drawn columns are compared; a slot that shows other fields is not covered (C-93).
- A changed row must be a **new object**, with new objects along the changed branch; a value changed in place is not seen. Unchanged rows may stay the same objects, and those are not compared (C-92).
- A sort, a filter or a page answer never flashes: the first rows after a query change are a baseline. Pass `rowsUpdate` (`live` for a push, `snapshot` for an answer, `append` for an infinite page) to make it exact; without it an answer that arrives late without `loading`, after a live change, may flash (C-93).
- The table writes no CSS. The skin sets the length with `--qt-flash-duration` on `.qt-datatable` (`0ms` under `prefers-reduced-motion` turns it off) and draws the animation, keyed on the `data-flash` value, with `animation-delay: calc(var(--qt-flash-elapsed, 0ms) * -1)` so a row that scrolls back into the window flashes only for the time it has left (C-94).
- Off, the table runs nothing but one watcher of `flash` and the DOM is unchanged (C-95).

## Live rows

```ts
rows.value = rows.value.map(row => (row.id === changed.id ? changed : row))
```

- Every data row is its own component (`TableRow` in Vue DevTools). It is drawn again only when its row object, its own state (selection, expansion, flash) or an input every row draws (columns, the set of cell slots) changes (C-106). Keep unchanged rows by reference; a new object for every row draws every row; a plain row changed in place is not seen.
- A cell slot's reactive reads belong to its row: a clock read in a few cells draws those rows. A value every row's slot reads draws every row; read the clock only in the cells that show it.
- A row inserted above, or with `virtual` expanded above, draws the rows below (their `data-row-index`, `aria-rowindex` change).
- A cell slot is called again only when its row is drawn again or a reactive value it read changes, not when its owner renders (C-107; a change of 3.11). Slot props, reactive state read inside the slot and `$attrs` stay current. Stale until the row redraws: non-reactive values (`Date.now()`, plain variables, a plain row mutated in place), values captured from an outer scope (`v-for`, an outer `v-slot`), a `v-if`/`v-else` switch between two `<template #cell-x>` of one name, and handlers closing over such values. Fix: read state inside the slot, keep the condition inside one slot, read current state in the handler at click time.

## Keyboard navigation

```vue
<QueryTable :rows="rows" row-key="id" virtual :row-navigation="{ focus: '[data-row]', skip: row => row.kind === 'note' }" @row-focus="({ row }) => select(row.id)">
  <template #cell-title="{ row }"><button type="button" data-row>{{ row.title }}</button></template>
</QueryTable>
```

- `rowNavigation`: ↑/↓ to the previous/next row, Home/End to the first/last. The keys act only on a row's focus target (`focus` selector, else the row's first link, button, checkbox or `tabindex` element; text fields, selects and radios keep their keys) and without modifiers; they prevent the default (C-109).
- Group rows, subtable rows and the rows `skip` names are passed over; pinned rows come in drawing order.
- With `virtual` the table scrolls an undrawn row in, focuses it by key (by object without `rowKey`) once drawn and puts back a focus that moving nodes dropped; the row is shown whole below a sticky header and a sticky group row (C-110). Remove a consumer `keydown` + `requestAnimationFrame` focus loop.
- `rowFocus` (`row`, `rowIndex`, `key`): once per key press that moved the focus; not for a click or Tab. No `tabindex`, no listener when off (C-111).

## useQueryTable()

`QueryTable` is a thin view over it. Options take refs or getters; `onQueryChange(query, reason)` is called once per user action.

```ts
import { ref } from 'vue'
import { useQueryTable, type TableQuery } from '@dolusoft/query-table'

const query = ref<TableQuery>({ page: 1, pageSize: 10, sort: null, filters: [] })
const qt = useQueryTable({
  query,
  columns: [{ field: 'name', title: 'Name', sortable: true }],
  rows,
  totalRows: total,
  sortable: true,
  onQueryChange: next => {
    query.value = next
  }
})

qt.columns.value // columns to draw, hidden dropped, pinned left first, pinned right last
qt.layout.controlOf('name').hide() // calls onColumnsChange(columns, 'visibility')
qt.sort.sortBy(column) // a header click
qt.filters.setInput('name', text) // typed filter text, debounced
qt.search.set(text) // typed search, debounced
qt.pagination.value.nextPage()
qt.table // the TanStack table
```

Also on the result: `filters` (`draftOf`, `apply`, `flushAll`, `setCondition`, `clear`, `clearAll`, `canClearAll`, `labelOf`), `layout` (`controlOf`, `regionOf`, `moveColumn`; give `onColumnsChange(columns, reason)` to receive them), `expansion`, `selection`, `rowPinning` (`enabled`, `rows` in drawing order, `pin(row, index, position)`; give `rowPinning` and `onRowPinningChange(map)`), `baseQuery()`. The scope disposal is automatic.

## Styling

The product's table design is the reference skin, one stylesheet that comes with `@dolusoft/query-table` (ADR 0025): `import '@dolusoft/query-table/table.css'` once. It is always the table's version; no module imports it, so without the import there is no CSS. Up to 3.23.0 it was also the package `@dolusoft/query-table-skin`: remove that package and change the import. It dresses `QueryTable`, `DataTable` and the cell components in a light and a dark theme (by `prefers-color-scheme`, or `data-theme="light|dark"` on `<html>`). Change its look by setting its `--qt-*` tokens (listed in `packages/vue/etc/tokens.md`), not by overriding its rules: on `:root`, and a dark color also under both `@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) }` and `:root[data-theme='dark']`, loaded after the skin. It does not draw the toolbar or the pager's controls: what a slot draws is yours.

The table's scripts carry no CSS and there are no styling props. Without the skin, select the `qt-*` classes and the `data-*` attributes listed in `contract/dom.ts` (`data-pinned`, `data-sort`, `data-loading`, ...). Inline styles: `width` on a header cell (and, with `scrollBody`, on the `col`s of the body and footer tables), `--qt-pin-left` on cells pinned to the left, `--qt-pin-right` on cells pinned to the right (`data-pinned="right"`) and `height` on a `tr.qt-virtual-spacer` (give its cell `padding: 0; border: 0`); sticky positioning is your CSS. One rule serves both sides, since the unset property leaves the other side `auto` (LTR layout): `.qt-table [data-pinned] { position: sticky; left: var(--qt-pin-left); right: var(--qt-pin-right) }`. The utility cells are pinned only with a column pinned to the left. Every header, body and footer cell of a column carries `data-type` (`string`, `number`, `integer`, `date`, `datetime`, `bool`; C-82); alignment is yours, by it: `.qt-table :is([data-type='number'], [data-type='integer']) { text-align: end; font-variant-numeric: tabular-nums }`. For large tables set `table-layout: fixed` and give every column a `width`.

## Cell components

`@dolusoft/query-table/cells` (ADR 0022) draws the common cell patterns as unstyled components for a `cell-<field>` slot; their hooks are `qt-cell-*`, `data-tone` and `data-kind` in `contract/dom.ts` (C-128).

| Component | Props | Draws |
| --- | --- | --- |
| `CellStack` | `primary`, `secondary` (or slots) | `span.qt-cell-stack` > `.qt-cell-primary` and, when given, `.qt-cell-secondary` |
| `CellCopy` | `value`; emits `copy(value)` | `code.qt-cell-copy-text` and `button.qt-cell-copy-button` |
| `CellPreview` | `text`; emits `preview(text)` | `span.qt-cell-preview-text` and `button.qt-cell-preview-button` |
| `CellBadge` | `text` (or slot), `tone`: `neutral`, `info`, `success`, `warning`, `danger` | `span.qt-cell-badge[data-tone]` |
| `CellValue` | `value` | the value as text, or `span.qt-cell-empty` with `labels.emptyValue` for `null`, `undefined`, `''` |
| `CellActions` / `CellAction` | `kind`: `default`, `primary`, `danger` | `span.qt-cell-actions` > `button.qt-cell-action[data-kind]`; attributes and `@click` go to the button |

- The components only emit: write the clipboard in your `@copy` handler, open the preview in `@preview` (C-129).
- Button names and the empty text come from the table's `labels` (`copyValue`, `previewValue`, `emptyValue`), so a localised table localises its cells. Give a `CellAction` an `aria-label` that names the row (`Edit AnaOfis`): every row has the same text.
- `tone` and `kind` are meanings; the skin picks the colours.

## Rules to remember

- A page outside `[1, pageCount]` is drawn as given, never corrected (C-01).
- An action whose query equals the current one emits nothing (C-04).
- A pending filter is applied before a page-size change or a sort; a page action is dropped when applying the pending filter changed the filters (C-14).
- If you ignore an emit, the table keeps drawing the old query and the typed text stays (C-19).
- Several rules on a non-text column make its input read-only with a count (C-42).
