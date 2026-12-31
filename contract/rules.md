Each rule has a stable ID. Every ID is covered by at least one test whose name contains it, and a test that names an unknown ID fails the build (`tests/repo/contract-traceability.spec.ts`).

"Applied" below means the table emitted `update:query` for it. The consumer decides whether to apply the emitted query.

A `Source:` line under a rule says where its behavior comes from in v3 (ADR 0004): `tanstack` when TanStack Table does it through its options, `own` when the core plugins or the Vue layer do it, both when an override adjusts TanStack. A test may carry the matching `[tanstack]` or `[own]` tag. Where TanStack's default differs from a rule, the override is:

| Rule                        | TanStack default                                                                                                                          | Override                                                                                                                                                                                                                                |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C-05 paging                 | 0-based `pageIndex`; next page allowed when the row count is unknown                                                                      | 1-based `page` ↔ 0-based index; `pageCount` from the total, or from a full page when it is unknown (C-23)                                                                                                                               |
| C-06 page size              | `setPageSize` keeps the top row and lifts sizes below 1 to 1                                                                              | the plugin's action sets `pageSize` and `page: 1` and ignores sizes that are not whole; the Vue layer validates `setPageSize(n)` before calling TanStack                                                                                |
| C-07 header sort            | `sortDescFirst` can start descending; `toggleSorting` reads the next direction from the drawn state                                       | `sortDescFirst: false`, single sort; `column.toggleQuerySorting()` steps asc → desc → none from the base query, so two toggles in a tick are two steps                                                                                  |
| C-03, C-10, C-17 rule order | one value per column                                                                                                                      | the filter value is the field's `FilterRule[]` with a no-op `filterFn`; `replaceRules` keeps rule order and unknown fields                                                                                                              |
| server data                 | client-side row models                                                                                                                    | `manualSorting`, `manualPagination`, `manualFiltering: true` (C-61)                                                                                                                                                                     |
| C-56 cursor paging          | `pageIndex` and `pageCount` count pages                                                                                                   | the position is always "here": `pageIndex` 1 or 0 by the previous cursor, `pageCount` one more by the next one; a ±1 step becomes a cursor request                                                                                      |
| C-58 global search          | the global filter filters rows on the client                                                                                              | `globalFilteringFeature` in manual mode; its slice is projected from `query.search` and a change emits the query                                                                                                                        |
| C-59 row selection          | the table keeps the selection                                                                                                             | the slice is controlled: `state.rowSelection` is the consumer's, `onRowSelectionChange` tells the consumer                                                                                                                              |
| C-67 column visibility      | TanStack keeps `columnVisibility`                                                                                                         | the slice is `{ [field]: !hide }` of `columns`; `onColumnVisibilityChange` emits `update:columns`                                                                                                                                       |
| C-69 column order           | TanStack keeps `columnOrder`; `column.pin('end')` appends to the region                                                                   | the slices are projected from `columns` (order, `pinned`); `onColumnOrderChange` / `onColumnPinningChange` emit `update:columns`; inside a region the array order wins                                                                  |
| C-71 right pinning          | `columnPinningFeature` computes offsets from `getSize()`                                                                                  | the `end` region gives the order only; `--qt-pin-right` is measured like `--qt-pin-left` (ADR 0004, D3)                                                                                                                                 |
| C-74 row pinning            | TanStack keeps `rowPinning`; `keepPinnedRows` shows pinned rows of other pages; `row.pin` moves a row already at that position to the end | the slice is controlled (`state.rowPinning` is the consumer's, `onRowPinningChange` tells it); in server mode the row models hold only `rows`, so a key outside `rows` is not drawn; pinning a row to the position it has emits nothing |

### C-01 The table is controlled

The table reads `query` and keeps no state of its own for `page`, `pageSize`, `sort` or `filters`. The only thing it holds is the query it last emitted, and only until the consumer's update arrives or the current tick ends, so that two updates of one action stack (C-14). When the consumer changes `query` from outside (route restore, a "reset" button), the table redraws to match and emits nothing. A `page` outside `[1, pageCount]`, or a `sort` or filter `field` that matches no column, is drawn as given and never corrected.

Source: own

### C-02 Quiet by default

Nothing is emitted on mount. Changing `rows`, `totalRows`, `columns` or `query` emits nothing and does not change the page.

Source: own

### C-03 Inputs are never mutated

The table never writes to `query`, `columns` or `rows`. The query it emits is a new object whose `filters` array and rule objects are new too; none of them is shared with the props.

Source: own

### C-04 One action, one update

A user action produces at most one `update:query` of its own. A pending filter applied first is a separate update that the action causes (C-14), so an action can be preceded by one `filter` update; that is the only case of two. Text pending in several inputs is applied together, in that one `filter` update. An action that would produce a query deeply equal to the current one (the same sort chosen again, the same page size, `foo` retyped as `foo,`) emits nothing.

Source: own

### C-05 Paging

`setPage`, `nextPage` and `previousPage` emit reason `page` and change only `page`. When the total is known the page is clamped to `[1, pageCount]`; `nextPage` does nothing on the last page and `previousPage` does nothing on page 1.

Source: tanstack, own

### C-06 Page size

`setPageSize(n)` emits one update with reason `pageSize`, `pageSize: n` and `page: 1`. Values below 1 or not whole numbers are ignored.

Source: own

### C-07 Header sort

A header click on a sortable column emits reason `sort`. The click cycles ascending, descending, none: the first click sorts ascending, the next on the same column descending, the next removes the sort: `sort: null` means no sort at all, since the query holds a single sort. A click on a column that is not the sorted one starts at ascending. The page is kept. A click does nothing when the table or the column is not sortable.

Source: tanstack, own

### C-08 Sort from the filter menu

`setSort(direction)` from the `filter-menu` slot emits reason `sort` with that direction, and keeps the page. It does nothing under the same condition as a header click (C-07): when the table or the column is not sortable, which the slot's `sortable` flag reports.

Source: tanstack, own

### C-09 Typing applies a filter after the debounce

Text typed into a filter input is applied `filterDebounce` milliseconds after the last key: reason `filter`, `page: 1`, and only the rules of that column are replaced. Several keystrokes make one update.

Source: own

### C-10 Other rules pass through

Rules of other columns, of hidden columns and of fields that match no column are kept as they are when one column's filter changes.

Source: own

### C-11 Emptying an input applies at once

Emptying a filter input does not wait for the debounce. The rules of that column are removed. Under `Between` the column is emptied when both bounds are (C-114).

Source: own

### C-12 Enter and zero debounce

Enter in a filter input applies that input now. With `filterDebounce: 0` every keystroke applies synchronously.

Source: own

### C-13 flushPendingFilters

`flushPendingFilters()` applies every typed-but-pending filter in one `filter` update, on page 1; an input whose text changes no rule is left out of it. The update is emitted before the call returns.

Source: own

### C-14 Pending filters go first

A pending filter is applied before a page size change or a sort. The action is built on the result, so the consumer sees a `filter` update followed by the action's update, the second one containing the first one's filters. A page action (`setPage`, `nextPage`, `previousPage`) is dropped when applying the pending filter changed the filters: the page asked for belongs to the old filters, so the consumer sees one `filter` update, on page 1. A pending text that changes no filter does not drop it. Clear all does not apply what is pending, it discards it (C-22).

Source: own

### C-15 Operator shortcuts

In a text column the table turns shortcuts into clean rules: `*foo*` Contains, `foo*` StartsWith, `*foo` EndsWith, `!foo` NotEqual, `!*foo*` NotContains, `!foo*` and `!*foo` NotContains, `a,b` two rules. `*`, `!`, `!*` and empty segments make no rule. A segment without an operator uses the condition picked in the menu, else the column's `filterDefaultCondition` (C-117), else `Contains`. The text in the input is never rewritten while the user types, and shortcuts never reach `query`.

Source: own

### C-16 Value types

Number and integer columns give number values, bool columns give boolean values, date and datetime columns give string values. Their default condition is `Equal`. A bool column is a select, and picking an option applies at once. Number and integer inputs read decimal notation only: an optional sign, digits, and an optional fraction after a dot (`-3`, `+4`, `2.5`). The other notations a JavaScript number reads (`1e3`, `0x10`, `0b11`, `.5`, `5.`) make no rule, so the value of a rule is the number written. Text that is not a number makes no rule, and in an integer column neither does a number with a fraction (`2.5`, or `1.0000000000000001`, which a JavaScript number would round to `1`) or a whole number beyond the safe range, ±(2⁵³ − 1), which a JavaScript number cannot hold exactly (`9007199254740993` would become `9007199254740992`); `2.0` is the whole number `2`. A number from outside shows in decimal notation too (`5e-7` as `0.0000005`), so its text reads back. A number or integer input also reads a list and negation: `80,443` is one rule per value with the picked condition (`Equal` by default), and a value after `!` is `NotEqual` (`!80`, `!80,!443`). A blank segment is skipped. The list is all or nothing: when one value does not read (`80,abc`, `1.5,2` in an integer column), or when some values carry `!` and others do not (`80,!443`, whose OR reading is almost never what was meant), there is no rule, whatever condition was picked. A `!` value is `NotEqual` whatever condition was picked. A list without `!` takes `Equal` or `NotEqual` only: with a comparison (`>`, `>=`, `<`, `<=`) it gives no rule. One value with a blank segment (`80,`) is not a list and takes any condition. An OR of bounds is its loosest bound, so such a list says nothing one bound does not, and it would hide a decimal comma: `0,5` typed for 0.5 with `>` would filter `> 0`. The comma always separates values, in every locale; a decimal is written with a dot (`0.5`). The number and integer inputs are text inputs without `inputmode`: the number keypads of phones have no `!`, and some have no `-` or `,`, so they could not type every form above. Date, datetime and bool columns read one value. An `ip` column reads lists and negation the same way, with addresses for numbers (C-118).

Source: own

### C-17 Several rules for one field

Rules of one `field` combine with OR, or with AND when all of them are negative (`NotEqual`, `NotContains`). Rules of different fields combine with AND. `IsNull`, `IsNotNull` and `Between` are positive: `IsNotNull` is not negative because of its name. The table only produces the rules; evaluating them is the server's job.

Source: own

### C-18 The input follows outside changes

When `query.filters` changes from outside, the input and the condition label show the new rules. A change the table itself emitted (the echo) leaves the input text untouched, so the caret and the typed shortcut stay. This holds when the consumer answers late: an echo of an earlier emit never overwrites what the user has typed since. The table remembers the last eight emits of a column and only counts the older ones that are still unanswered: answers come in order, so the first answers that match nothing remembered are taken as those, and neither they nor the emits still in flight touch the input. Any other change is an outside change. Removing the rules from outside empties the input and removes the label.

Source: own

### C-19 An ignored update changes nothing

If the consumer does not apply an emitted query, the table keeps drawing the old one and the text typed in the input stays. The table remembers its own last emit only until the tick ends (C-01); after that every action builds on the `query` the consumer holds. A consumer that applies an emit late, after an `await` for example, makes the next action build on the old query and lose the earlier change. Apply the emitted query to your own copy in the same tick, which `v-model:query` does, and fetch with it afterwards.

Source: own

### C-20 Picking a condition

`setCondition(condition)` from the `filter-menu` slot applies the filter when the input has a value. Without a value the pick only waits for one and emits nothing. A condition without a value applies at once (C-113); `Between` keeps the typed text as its lower bound and waits for the upper one (C-114). `setCondition(null)` clears the filter.

Source: own

### C-21 Clearing one column

`clear()` from the `filter-menu` slot removes the rules of that column only (reason `filter`, `page: 1`). The sort is left alone.

Source: own

### C-22 Clearing all filters

The clear-all button removes every rule and nothing else: reason `reset`, `page: 1`, `pageSize` and `sort` kept. It is disabled while there is no filter and nothing typed. Text typed into a column that then leaves `columns` goes with it: it no longer enables the button and does not come back when the column does. The button sits in the first utility column of the header (the row reorder column, C-133, else the right panel column, else the subtable column), so a table with none of them has no such button. The action does not depend on those columns: the `toolbar` slot always receives `canClearFilters` (the button's enabled state) and `clearFilters()` (the button's click). A disabled button cannot keep the focus: when the button holds it, is activated by a click with `detail` 0 (a key, `element.click()`, some assistive technologies) and the update that clear causes disables it, the focus moves to the first filter of the header that can take it, in column order, the way `focusFilter` finds one (C-54); with none, it stays where the browser puts it. A pointer click moves no focus, so a touch screen does not open its keyboard, and a button that the consumer's query keeps enabled keeps the focus. `clearFilters()` from the `toolbar` slot moves no focus, nor does a later update that disables the button: that clear is the consumer's (P13).

Source: own

### C-23 Page count and neighbours

`pageCount` is `ceil(totalRows / pageSize)` (at least 1), or `null` when `totalRows` is unknown. `canPrevious` is `page > 1`. `canNext` is `page < pageCount`, or `rows.length >= pageSize` when the total is unknown.

Source: tanstack, own

### C-24 Rows do not depend on the total

Rows are drawn whatever `totalRows` says. The empty state (`data-empty`, the `empty` slot) comes from `rows.length === 0` and `loading` (C-38), never from `totalRows`.

Source: own

### C-25 Pagination block

The `qt-pagination` block is drawn when the `pagination` slot is given and there are rows, a positive `totalRows` or `pagination.alwaysShow`. Without the slot nothing is drawn, and the page actions have nobody to call them.

Source: own

### C-26 Row expansion

With `hasSubtable` a button per row shows the `subtable` slot under it. The state is keyed by `rowKey`, or by row index when there is none, and then resets when `rows` changes. With `rowKey`, only keys of the rows currently in `rows` are kept: a row that leaves `rows` (another page) and comes back is closed. The same key identifies the row in the DOM, so with `rowKey` a row keeps the state of the components in its `subtable` slot when `rows` reorder; without it rows are matched by index. With `virtual` (C-83) a row that leaves the drawn window unmounts the content of its `subtable` slot; its expansion state stays, by key. A string `rowKey` is a direct property read (`row[rowKey]`), not a dotted path: use the function form for a nested value. Keys must be unique among the rows. A row may carry an optional boolean `isExpanded` field (documented on `rows` in `TableProps`) that seeds the state every time `rows` changes, on mount included: `true` opens the row, `false` closes it, and a row without the field, or with a value that is not a boolean, keeps its state. The table never writes the field and never reads it again until `rows` changes; the user's toggles stand in between. The seed applies only with `hasSubtable`, and is read after the pruning above, so a row that leaves `rows` and comes back with `isExpanded: true` is open. `collapseAll()` closes every row and `expandAll()` opens the rows given (C-55). The button works for every row that can expand (every row without `rowExpandable`, C-98); the row needs no `id`.

Source: tanstack, own

### C-27 Cell slots

`cell-<field>` renders the cells of one column and receives `row`, `rowIndex`, `column` and `cellValue`, and `rowPinned` and `pinRow` (C-74). A column without that slot draws its value as text (C-30). The table cancels no click inside a row, so a checkbox or a link in a cell slot keeps its default action, and the click still bubbles to the consumer.

Source: own

### C-28 Context menu

When the consumer listens to `cellContextMenu` (with or without the `.once` modifier, which Vue passes as `onCellContextMenuOnce`), right-clicking a cell emits it with `event`, `row`, `column`, `cellValue`, `rowIndex` and `columnIndex` (an index into `columns`), and suppresses the browser menu. Without a listener the table emits nothing and the browser menu opens. One listener on the `tbody` serves every cell, so `event.currentTarget` is the `tbody`: the payload has no cell element. To find it, walk up from `event.target` through `closest('td')` until the `td`'s row is a direct child of this table's `tbody`; a plain `event.target.closest('td')` is wrong when slot content holds a nested table, because it returns the inner `td`. Only data cells count; the utility cells, the `subtable` row and the `empty` row emit nothing and keep the browser menu. A table nested in a `subtable` slot emits for its own cells only. A table nested in a `cell-<field>` slot emits for its own cell, and then the outer table emits for the outer cell that holds it (the same event, so two `cellContextMenu` events in all).

Source: own

### C-29 Hidden columns

A column with `hide` is neither in the header nor in the body or footer. Its rules in `query` still apply. In v3 the hiding is TanStack's column visibility, projected from `hide` (C-67).

Source: tanstack, own

### C-30 Cell text

Cell text is the value as a string, whole: the table never cuts it and sets no `title`. A missing value draws nothing. The text is escaped: the table never renders a value as HTML. Values are read from dotted paths.

Source: own

### C-31 No styling

The table ships no CSS and takes no styling props. It writes six inline styles and no other: `width` on the header cell of a column that defines it (or of the column being dragged, C-49, or of a column drawn at its automatic width, C-100, or of a growing column drawn at its base and its share of the room, C-132), the custom property `--qt-pin-left` on a cell pinned to the left (C-47), `--qt-pin-right` on a cell pinned to the right (C-71), `height` on a `tr.qt-virtual-spacer` (C-83), `--qt-flash-elapsed` on a flashing row or cell bound after its flash began (C-94) and, with `scrollBody`, `width` on a `col` of the body and footer tables (C-101). The pin offsets and the `col` widths carry a measured number, the spacer's height the height of the rows it stands for and `--qt-flash-elapsed` a time, not geometry. For the flash the table reads one style value, `--qt-flash-duration` (C-94). `position: sticky`, `z-index`, backgrounds and the look of a flash are the consumer's CSS. Measuring column widths (C-99) and reading the width of a table whose columns grow (C-132) are the two moments the table writes other declarations. Measuring: for one synchronous read it sets `table-layout`, `width` and `min-width` on the table, `width` on the header cells and `display: none` on the parts that do not count (with `autoWidth`, C-100, and for autofit, C-50, also `position`, `container-type`, `contain`, `box-sizing` and `width` on a `.qt-filter`, `flex`, `min-width`, `width` and `box-sizing` on its `.qt-filter-input` and `flex` and `position` on its `.qt-filter-button`), and puts every `style` attribute back as it was, absent included, before the call returns, so none of it is painted or seen by the skin. Reading a growing table: `width` and `min-width` on the table and `width` on the growing header cells, put back the same way.

Source: own

### C-32 State attributes

State is exposed as `data-*` attributes (the full list is in the DOM contract below): `data-empty` and `data-loading` on the root; `data-field`, `data-sort`, `data-sortable`, `data-filtered` on header cells; `data-field` on body and footer cells; `data-pinned` on the cells of a pinned column (`right` for the right side) and on the utility cells while some column is pinned to the left; `data-dragging` and `data-drop` on header cells while a column is dragged (C-73) and on body rows while a row is dragged (C-133); `data-row-index`, `data-expanded` on rows; `data-pinned-row` on a pinned row and on its subtable row (C-74); `data-row-kind` on a body row with a kind (C-97); `data-type` on the header, body and footer cells of a column (C-82); `data-flash` on a flashing body row and data cell (C-94). `aria-sort` follows the sorted header.

Source: own

### C-33 Exposed surface

A template ref exposes `collapseAll`, `expandAll` (C-55), `focusFilter` (C-54), `flushPendingFilters` (C-13), `scrollToIndex` (C-87), `loadMore` (C-89) and `measureColumnWidths` (C-99) and nothing else. Each one is an action that state cannot express (P10): none of them emits `update:query`, except `flushPendingFilters`, which applies what was typed, and `loadMore`, which asks for the next page.

Source: own

### C-34 Filter menu slot

The table draws no popover and no tooltip. The `filter-menu` slot renders right after the filter input, as its sibling, and receives `column`, `rules`, `condition`, `conditions` (the conditions of the column type in menu order, or the column's own `filterConditions` (C-112), each `label` from `labels.filterCondition`, C-44), `setCondition`, `clear`, `sortable`, `sortDirection`, `setSort` and `trigger`. `trigger` is a component that renders one `button.qt-filter-button` and merges the attributes it is given, so it can sit inside a popover trigger. The component stays the same across renders, and its name (`aria-label` and `title`, from `labels.filterOptions`) follows the current `title` of the column and whether the column is filtered: `labels.filterOptions` receives both, and its default adds `, filtered` while the button has `data-filtered`, so a screen reader hears the state the icon shows. Without the slot there is no filter button. A `bool` column does not render the slot at all: its filter is a select (C-16, C-120), so it has no filter button and no menu (the header click still sorts it).

Source: own

### C-35 Date filter slot

The `filter-datetime` slot replaces the date input. Its `updateValue(text)` applies like typing does. Its `bound` is `null` for the one input of a column; under `Between` the slot is drawn twice, with `bound` `'lower'` and then `'upper'`, and each `updateValue` sets its own bound (C-114).

Source: own

### C-36 Right panel

With `hasRightPanel` a button per row emits `rowRightPanelClick` with the row.

Source: own

### C-37 Footer rows

`footerRows` are drawn in a `tfoot`, one cell per visible column, whatever `totalRows` is.

Source: own

### C-38 Empty and loading

The empty state (`data-empty` on the root, the `empty` slot in a `tr.qt-empty-row`) is shown when there are no rows and `loading` is off. While `loading` is on it is not shown, with rows or without: a table that is fetching is not empty yet. The `loading` slot (C-52) takes its place. With `infinite` an empty body draws no `load-more` row (C-89): the empty state is the only row.

Source: own

### C-39 Column types

`type` is read case-insensitively and defaults to `string`.

Source: own

### C-40 DOM contract

Every class the table renders and every `data-*` attribute, `aria-sort`, `aria-rowcount` and `aria-rowindex` it sets is listed in the DOM contract below, and each listed entry is rendered by some state of the table; the entries marked `addedBy` in the list need the `selection` prop (`C-64`, checked by C-66), a 3.1 feature (checked by C-72), a 3.2 feature (checked by C-91), the change flash of 3.3 (`C-94`, checked by C-95) or `scrollBody` (`C-101` and `C-102`, checked by C-102), `data-type` is checked by C-82 and `data-row-kind` by C-97. Plain HTML and ARIA attributes (`type`, `scope`, `colspan`, `disabled`, `aria-label`, `aria-expanded`) are not part of the list: a skin must not select them.

Source: own

### C-41 Skin selectors

The test skin selects only classes and attributes of the DOM contract (besides shadcn and Tailwind classes it applies through `@apply`).

Source: own

### C-42 Several rules on a column that is not text

A number, integer, date, datetime or bool column has one input and the input holds one value, or for a number or integer column the list of C-16. Several rules that list can write (number values of `Equal` or of `NotEqual`) show as its text, `80,443` or `!80,!443`, and the input stays editable; picking `Equal` or `NotEqual` then is the condition of the values without `!`, and picking a comparison or `Between` keeps the first rule's value, as the bound or the lower bound. A list of `!` values stays as it is under a comparison, since its values are `NotEqual` whatever is picked (C-16). Typed text that gives no rule (`0,5` with `>`) stays as typed when another condition is picked, so a decimal comma can be corrected. When `query.filters` holds any other set of rules for such a column (`age > 20` and `age < 40`), the input is read-only and shows the count, `(2)`, and the condition label shows the first condition with the same count. A bool select is disabled. Nothing is emitted and no rule is dropped. The clear action of the column and clear all remove the rules. Picking a condition from the menu, or an `updateValue` of the `filter-datetime` slot, is an explicit edit: it replaces the rules with one (the first rule's value for a pick), and `filter-datetime` receives an empty `value` while the rules stand. Text columns write several rules as `a,b` and are not affected. One `Between` rule is one rule: it fills the two inputs of C-114, not the count.

Source: own

### C-43 A rule the shortcuts cannot say

The input shows an outside rule as the text that reads back as it. A rule whose value has a star, a comma or a leading `!` and whose condition is `Equal` (or another condition without a shortcut) has no such text: the input shows the value as it is (`a*`), and nothing is emitted. This is a known limit, kept on purpose: there is no escape syntax. The rule stays in `query` until the user edits the input, and the text is then read as shortcuts (`a*` is `StartsWith` `a`), so it replaces the rule.

Source: own

### C-44 Labels

Every text the table writes for people comes from the `labels` prop: the names of the clear-all, expand, right panel and filter buttons, the names of the filter inputs and of the two bounds of a range, resize handles, column and row reorder handles and selection checkboxes, the options of a bool filter and the condition label under a filter input. An entry left out keeps its English default (`'Clear all filters'`, `'Expand row'`, `'Open right panel'`, `` `Filter ${name}` ``, `` `Filter ${name} from` ``, `` `Filter ${name} to` ``, `` `Filter options for ${name}` `` with `, filtered` after it while the column is filtered, `` `Resize ${name}` ``, `` `Move ${name}` ``, `'Move row'`, `'All'`, `'True'`, `'False'`, `'Select row'`, `'Select all rows'`, and for a condition its label in the protocol's `conditionOptions`, such as `'Contains'` or `'Greater Than (>)'`, and `'Is Null'`, `'Is Not Null'` and `'Between'` for the conditions of C-112). A label function receives the column name: its `title`, else its `field`; `filterOptions` also receives whether the column is filtered (C-34). `filterCondition` receives the condition and the column type instead, since one condition reads differently by type (`GreaterThan` is `'After (>)'` on a date); the table adds the rule count of C-42 after its text. The same text is the `label` of each entry of `conditions` in the `filter-menu` slot (C-34), so a menu and the label under the input agree. The cell components read three more entries, `copyValue`, `previewValue` and `emptyValue`, from the `labels` of the table they sit in (C-129). No component template holds a literal `aria-label`.

Source: own

### C-45 Header semantics

Every header cell of a column is a `th` with `scope="col"`, and so is the utility cell that holds the clear-all button. A utility header cell with nothing in it (the row reorder, right panel or subtable column without that button) is an empty `td`: an empty `th` would be a header without a name. A sortable header is a `button` inside the `th` whose text is the column `title`; a column without a `title` gives the button its `field` as `aria-label`, so the button always has a name.

Source: own

### C-46 Pinned columns come first

A visible column with `pinned: 'left'` is drawn before the columns that are not pinned, in the header, the body and the footer. Pinned columns keep their order among themselves, and so do the others. A hidden pinned column is not drawn (C-29). `columnIndex` of `cellContextMenu` stays the index into `columns`. The utility cells (row reorder, right panel, expand) stay in front of every column, and while some visible column is pinned to the left they are pinned too. Columns with `pinned: 'right'` are drawn after every other column (C-69).

Source: tanstack, own

### C-47 Pin offsets

Every cell of a column pinned to the left (header, body, footer) and, while some column is pinned to the left, every utility cell (the footer's cell that spans them included) carries `data-pinned` and the inline custom property `--qt-pin-left`: the sum, in pixels, of the rendered widths of the pinned header cells before it, so the first is `0px`. The sum is not rounded: a cell drawn at a fractional width (a percentage, a collapsed border) moves the cells after it by that fraction, so neighbouring pinned cells meet with no gap or overlap. The widths are measured, not read from `Column.width`. They are measured again, in one batch after layout, whenever a header cell changes size (a resize, a font that loads, a container that narrows) and after the drawn columns change (order, visibility, pinning on either side, utilities). The table measures nothing while no column is pinned (either side) or resizable, and stops on unmount. It writes no `position`, `left`, `z-index` or background: with `position: sticky; left: var(--qt-pin-left)` in the consumer's CSS the pinned cells of header, body and footer stay in line while the table scrolls sideways.

Source: own

### C-48 Resize handle

With the table's `resizable` and the column's `resizable` not `false`, the header cell ends with a `div.qt-resize-handle`, outside the sort button and the filter row. It is focusable (`tabindex="0"`), `role="separator"` with `aria-orientation="vertical"`, named by `labels.resizeColumn`, and reports the width in pixels: `aria-valuenow` is the rendered width (during a drag, the width the preview draws), `aria-valuemin` the column's `minWidth` (default 40), `aria-valuemax` its `maxWidth` or, without one, the larger of the width and the table's width. Nothing on the handle sorts: pointer, click and keys on it never emit `update:query`. The reorder handle (C-73) is the first child of the header cell; the resize handle stays the last.

Source: own

### C-49 Dragging a handle

Pressing the primary button on a handle focuses it and captures the pointer. While it moves, the header cell's inline `width` shows the preview, at most once per animation frame; nothing is emitted. The rendered width follows the pointer: the column is drawn as much wider or narrower as the pointer moved, wider to the right, except on a right-pinned column, where moving it to the left widens it (C-71). The preview and the emitted width are the declared width that draws the column so. With the CSS of C-50 in a container wider than the columns, the browser spreads the rest of the container over the columns by their declared widths, so a column is drawn wider than its declared width: the table reads that stretch from the layout when the drag starts, drawing the column at its rendered width and, when that is not stretched, once more at its minimum width, and puts every style back before it paints (as C-99 does). A layout that draws a column at its declared width, or that the stretch does not describe (a column without a width that takes what is left, a layout that spreads the space otherwise), takes the declared width as the rendered one. In a stretched table the columns before the dragged one share the stretch, so they narrow as it widens: only the first column's handle stays exactly under the pointer. In a table whose columns grow (C-132) nothing is stretched: the dragged column is drawn at its declared width, the growing columns take the difference while the pointer moves, and a growing column emits the base that keeps it where it is left (C-132). Releasing emits one `columnResize` with `field` and the new `width`: whole pixels, clamped to `minWidth` and `maxWidth`. A `minWidth` or `maxWidth` that is not a finite number above `0` (`''`, `NaN`, `0`, a negative) counts as unset: the minimum is then 40 and there is no maximum, so a bad value never clamps a width to 0. The default minimum gives way to a smaller `maxWidth`; an explicit `minWidth` above `maxWidth` wins, so the column keeps its `minWidth`. `aria-valuemin` and `aria-valuemax` (C-48) follow the same limits. A release at the starting width emits nothing. Escape, or a lost pointer capture, ends the drag without an event and drops the preview. The table keeps no width after the drag: the column shows `Column.width`, so a consumer that does not write the width back sees the column return.

Source: own

### C-50 Keyboard and autofit

On a focused handle, ArrowRight and ArrowLeft emit `columnResize` with the width that draws the column 10 pixels wider or narrower than its rendered width, 50 with Shift, declared and clamped as in C-49, and at least one declared pixel away from the column's declared width however stretched the table is; on a right-pinned column the two keys swap (C-71). Enter and a double click emit the autofit width: the column's width as `measureColumnWidths` measures it (C-99), the header label and its cells in the rows drawn (not the server's other rows), with the cell's padding and border, and never less than the width of the column's filter controls (the floor of C-100; a column without a filter row measures as C-99 measures it), rounded up and clamped: a `maxWidth` below the floor wins. A width equal to the column's declared one emits nothing, and so does a column that measures nothing (the table not displayed). Enter departs from the WAI-ARIA window splitter pattern, where Enter collapses the pane and restores it: a column has no collapsed state to restore (hiding is `Column.hide`, the consumer's), and fitting to content is what a double click on a column edge does in spreadsheets, so Enter is its keyboard equivalent. The table recommends `table-layout: fixed` with a table width (for example `width: max-content; min-width: 100%`): with the automatic layout the browser may draw a column wider than its header width.

Source: own

### C-51 Header slot

The `header-<field>` slot replaces the label of one column header: the sort button or the title. It receives `column`, `sortDirection`, `sortable` and `toggleSort`, which sorts as a header click does (C-07) and does nothing when `sortable` is false. The `th` stays with its attributes (`data-sort`, `aria-sort`, `data-pinned`, the width), and so do the filter row and the resize handle. The slot is not drawn inside a `button`, so a control in it is never a nested button.

Source: own

### C-52 Loading state

`loading` tells the table that the consumer is fetching; the table never sets it. While it is on, the root carries `data-loading` and `aria-busy="true"`, and both are absent otherwise. The rows given stay drawn as they are: nothing is cleared, remounted or reordered, so focus and the state of slot content are kept. The empty state is not shown (C-38). With a `loading` slot the body ends with one `tr.qt-loading-row` whose single cell spans every column, utilities included, and holds the slot; without the slot nothing is drawn. While `loading` is on the `load-more` row (C-89) is not drawn, so the two never show together. The row is ordinary table markup in the body: placing it over the rows (for example `position: absolute` inside a `tbody` with `position: relative`) is the consumer's CSS, and the table writes no inline style for it. The table blocks no interaction while loading: sorting, filtering, paging and the row buttons work and emit as usual, and a consumer that wants to block them does so in its CSS or its handlers. Turning `loading` on or off emits nothing and re-renders only the root and the body.

Source: own

### C-53 Filter parser

`parseFilterInput(text, column, condition?)`, exported from the package entry, returns the `FilterRule[]` the table emits when `text` is typed into the filter input of `column` and applied: the shortcuts of C-15 for a text column, the addresses and CIDR prefixes of C-118 for an `ip` column, the coercion of C-16 for the others (with its number lists and negation), and `condition` (the menu pick; when left out, the column's `filterDefaultCondition` of C-117, else the type's default) for a segment without an operator. Input that gives no rule returns `[]` and never throws: blank text, only operators (`*`, `!`, `!*`), a number column's text that is not a finite number, an integer column's text that is not a whole number in the safe range, a bool column's text other than `true` and `false`, an `ip` column's text that is not an address or, with `Equal`, a CIDR prefix. With `condition` `IsNull` or `IsNotNull` it returns that rule, without a value and whatever the text; with `Between` it returns `[]`, since one text holds one bound (C-114). Date text is not validated. The function is pure: it imports no Vue and no DOM, and it does not write to `column`.

Source: own

### C-54 focusFilter

`focusFilter(field)` moves focus to the filter of the column with that `field` in this table's header: its filter input or select, or with a `filter-datetime` slot the first focusable element the slot draws. It returns `true` when that element took focus, and `false` when there is none (the table or the column is not filterable, the column is hidden, no column has that `field`, the slot draws nothing focusable) or it cannot take focus (a disabled bool select, C-42). It emits nothing and opens no menu. A table nested in a slot is not searched.

Source: own

### C-55 expandAll

`expandAll()` opens the rows currently in `rows` that can expand (C-98), by their key (C-26), and does nothing without `hasSubtable` or with `expandMode: 'single'` (C-123). It never asks for other rows: rows that arrive later (another page, a new answer) are not opened, and with `rowKey` the rows that leave `rows` are dropped as usual. It emits nothing.

Source: tanstack, own

### C-56 Cursor paging

A query with a `cursor` key is in cursor mode: the server pages by opaque cursors and the total may be unknown. `cursor: null` asks for the first page, `{ token, direction }` for the page on that side of the one shown. The consumer passes the cursors of the page shown (`{ next, prev }`, `null` where there is no page): `next` from its server, `prev` from its server or from its own stack of earlier cursors; the table does not tell them apart. A token is opaque: it may hold JSON or base64 and has no length limit, and only the server reads inside it. `direction: 'prev'` means the consumer asks for the page before the one shown with that cursor; mapping the direction to the server's is the consumer's. `nextPage` and `previousPage` emit reason `page` with the cursor on that side and change nothing else; they do nothing when that side has no cursor, and so does a jump to a page number. `canNext` and `canPrevious` say whether that side has a cursor.

Source: tanstack, own

### C-57 Cursor mode starts over

In cursor mode a sort, a filter change, a page size change, a search and clearing all filters emit `cursor: null`: a cursor belongs to the order, filters and size it was answered for. In page mode the same actions go to `page: 1`, except a sort, which keeps the page (C-07). Other inputs that invalidate a cursor (a time range, a set of sources) are outside the query: the consumer sets `cursor: null` itself when they change. A server that fixes the order of a cursor may ignore `sort`; the consumer then marks the columns `sortable: false`, so no header offers a sort that does nothing.

Source: own

### C-58 Global search

`search` is the text of a global search; the server decides what it matches. Setting it emits reason `search` with the text as given, spaces included, and `page: 1` (C-57 in cursor mode). Empty text removes the `search` key: an emitted query never holds `search: ''`, and an absent key and `''` mean the same. Setting the text the query already has emits nothing. A pending filter is applied first (C-14). The core emits each text it is given; debouncing typed text is the Vue layer's, with a configurable delay, and a delay of `0` turns it off for a consumer that debounces on its own, so the text is never debounced twice.

Source: tanstack, own

### C-59 Controlled row selection

The selection is the consumer's: a map of row key to `true`, passed in and drawn as given. Selecting or unselecting a row tells the consumer the new map and changes nothing until the consumer passes it back. Keys of rows that are not shown stay in the map. Selection never emits a query.

Source: tanstack

### C-60 Unknown query keys pass through

Keys of the query the protocol does not know, and properties of a rule besides `field`, `condition` and `value`, are kept as they are in every query the table emits, and they count when two queries are compared (C-04). The JSON Schema of the query (`@dolusoft/query-protocol/query.schema.json`) allows them.

Source: own

### C-61 The plugin owns the query handlers

`serverQueryFeature` owns TanStack's `onSortingChange`, `onColumnFiltersChange`, `onPaginationChange` and `onGlobalFilterChange`, and pins `manualSorting`, `manualFiltering`, `manualPagination` (all `true`), `sortDescFirst: false` and `enableMultiSort: false`. Table options that replace any of them make the table throw when it is built, naming them: the query would otherwise stop being the consumer's.

Source: own

### C-62 Dispose and isolation

Each table keeps its plugin state to itself: an action on one table never flushes, stacks on or emits for another. Disposing a table clears its pending debounce timers and makes it inert: nothing it does later, a late timer included, emits an update or brings its state back.

Source: own

### C-63 Typed search is debounced

The `toolbar` slot receives the search text to show (`search`: the text being typed, else `query.search`, else `''`), `setSearch` and `applySearch`. Text set with `setSearch` is applied `searchDebounce` milliseconds after the last call (default `300`), in one `search` update (C-58); blank text and a `searchDebounce` of `0` apply at once, so a consumer that debounces on its own is not debounced twice. `applySearch` applies a pending text now (Enter). A pending text is applied before a sort or page action, and a page action that it changed the query for is dropped, as with a pending filter (C-14). The typed text stays shown until the query answers with a new search.

Source: own

### C-64 Selection column

With a `selection` prop the table draws a column of checkboxes after the other utility columns: one per row (`qt-select-row`, its row carrying `data-selected` when selected) and one in the header (`qt-select-all`) that is checked when every row given is selected and indeterminate when some are. Toggling a checkbox emits `update:selection` with the new map (C-59); the header checkbox selects or deselects the rows given and keeps the keys of other pages. The rows given are the page, or with infinite scroll (C-88) every row loaded so far. With `rowSelectable` some rows cannot be selected, and the header checkbox works on the others only (C-130). The row key is `rowKey` as a string, else the row index. Without `selection` there is no column and no event.

Source: tanstack, own

### C-65 Cursor paging controls

With a `CursorQuery` the `pagination` slot receives `cursorMode: true`, `page: 1` and `pageCount: null`; `canPrevious` and `canNext` say whether `cursors` hold a cursor on that side. `nextPage` and `previousPage` emit a `page` update with the cursor of that side (C-56) and do nothing without one; `setPage` does nothing. `setPageSize` goes back to the first page (C-57).

Source: tanstack, own

### C-66 DOM contract of the selection column

With a `selection` prop the rendered DOM still uses only the classes and attributes of the DOM contract, and the entries the contract marks `addedBy: 'C-64'` (`qt-select-row`, `qt-select-all`, `data-selected`) are rendered, each on its element. C-40 checks the same without `selection` for the entries without `addedBy`, which the 2.2.x baseline renders; the entries other rules add are checked by those rules (C-72 for 3.1, C-82 for `data-type`), and together they cover the whole list.

Source: own

### C-67 Column visibility

A column with `hide` is drawn nowhere (C-29); its rules in `query` still apply. `control.hide()` from the `header-<field>` or `filter-menu` slot emits one `update:columns` with reason `visibility`: a new array in which that column is a new object with `hide: true` and every other column is the consumer's object. Showing a column again is the consumer's: it writes `columns` without `hide`. Text typed into the filter of a column that is hidden stays and shows again in its input when the column comes back; text of a column that leaves `columns` goes with it (C-22). Hiding never emits `update:query`.

Source: tanstack, own

### C-68 Columns are controlled

The table never writes to `columns`. A change of visibility, order, pinning or width made in the table emits one `update:columns(columns, reason)` per user action, `reason` being `visibility`, `order`, `pin` or `resize`: the array is new, a changed column is a new object that keeps the consumer's other fields, unchanged columns are the consumer's objects, and a field set back to its default is removed (`hide`, `pinned`), never written as `false`. Nothing is emitted on mount or when `columns` changes from outside, and an action whose result equals the current columns emits nothing. A resize emits `columnResize` (C-49) and then `update:columns` with reason `resize` and the width as `${width}px`. A consumer that does not write the array back sees the old layout. None of these emits `update:query`.

Source: tanstack, own

### C-69 Column order

Columns are drawn in three regions: pinned left, not pinned, pinned right; inside each region in the order of `columns`. `control.move('left' | 'right')` moves the column one visible position inside its region and emits `update:columns` with reason `order`; at the edge of the region it does nothing, and `canMoveLeft` / `canMoveRight` say whether there is a visible column on that side in the region. A moved column is placed right before (left) or right after (right) its visible neighbour, so hidden columns keep their place among the others: `[a, h (hidden), b]` with `b` moved left gives `[b, a, h]`. Moving never changes the region; that is pinning (C-70).

Source: tanstack, own

### C-70 Column controls in slots

The `header-<field>` and `filter-menu` slots receive `control`: `pinned` (`'left'`, `'right'` or `false`), `pin(side)`, `hide()`, `canMoveLeft`, `canMoveRight` and `move(direction)`. `pin(side)` emits one `update:columns` with reason `pin` (`false` unpins); pinning to the side the column already has emits nothing. `pinned`, `canMoveLeft` and `canMoveRight` are read from the current layout when they are read: drawing a slot never computes them, and a control kept past a re-render reports the layout of now. The slots never receive a TanStack object.

Source: tanstack, own

### C-71 Right pinning

A visible column with `pinned: 'right'` is drawn after every other column, in the header, the body and the footer, in the order of `columns` (C-69). Every cell of it carries `data-pinned="right"` and the inline custom property `--qt-pin-right`: the sum, in pixels, of the rendered widths of the right-pinned header cells after it, so the last is `0px`. The widths are measured as in C-47, by the same observer, and the sum is not rounded either. The utility cells are pinned only while some visible column is pinned to the left; with only right-pinned columns they stay in the flow. `control.pin('right')` pins a column (C-70). With `position: sticky; right: var(--qt-pin-right)` in the consumer's CSS the right-pinned cells stay at the right edge while the table scrolls sideways; one rule `[data-pinned] { left: var(--qt-pin-left); right: var(--qt-pin-right) }` serves both sides, since an unset custom property leaves the other side `auto`. A right-pinned column stays at the right edge, so it grows to the left: its resize handle (C-48) stands for its left edge. Moving the pointer to the left widens it (C-49), ArrowLeft widens and ArrowRight narrows it (C-50), as a window splitter moves. The handle stays the last child of the header cell; the consumer's CSS draws it over the cell's left edge. An LTR layout is assumed.

Source: tanstack, own

### C-72 DOM contract of 3.1

With the 3.1 features on, the rendered DOM still uses only the classes, attributes and inline styles of the DOM contract, and the entries the contract marks `addedBy: 'C-71'`, `'C-73'` and `'C-74'` are rendered, each on its element, by the state that adds it. With every 3.1 feature off the DOM is the one C-40 checks.

Source: own

### C-73 Reorder handle

With the table's `reorderable` and the column's `reorderable` not `false`, the header cell starts with a `button.qt-reorder-handle` (`type="button"`), named by `labels.moveColumn` and carrying `aria-keyshortcuts="ArrowLeft ArrowRight Home End"`. Pressing the primary button on it focuses it and captures the pointer; while it moves, the dragged header cell carries `data-dragging` and the visible header cell of the same region under the pointer carries `data-drop` (`before` or `after`, by the half the pointer is over). Nothing is emitted and nothing is moved in the DOM during the drag. Releasing emits one `update:columns` with reason `order` that places the column before or after that cell (C-69); a release where the order stays emits nothing. Escape, a `pointercancel`, a lost pointer capture or a change of `columns` from outside ends the drag without an event and drops the attributes. On a focused handle, ArrowLeft and ArrowRight move the column one visible position in its region (C-69), Home and End to the start and the end of the region; each key is one `update:columns`, and a key at the edge does nothing. A key held with Alt, Ctrl or Meta is left to the browser. When the consumer writes the new order back and the handle had the focus, the focus returns to the handle of the same column. Nothing on the handle sorts: pointer, click and keys on it never emit `update:query`. The table draws no live region: announcing the new position is the consumer's, from `update:columns`.

Source: tanstack, own

### C-74 Row pinning

The pinned rows are the consumer's: `rowPinning` is `{ top, bottom }`, row keys (`rowKey` as a string) in the order they were pinned, used with `v-model:rowPinning`. With `rowPinning` and `rowKey` given, the rows of `rows` whose key is in `top` are drawn first and those in `bottom` last, in map order, the others between them in the order of `rows`; a pinned row carries `data-pinned-row` (`top` or `bottom`), and so does its `qt-subtable-row`, which follows it. `data-row-index` stays the row's index in `rows` (C-28). A key whose row is not in `rows` is not drawn and stays in the map: the table never asks for a row. The `cell-<field>` slot receives `rowPinned` (`'top'`, `'bottom'` or `false`) and `pinRow(position)`, which emits one `update:rowPinning` with the new map (`false` unpins) and changes nothing until the consumer passes it back; pinning to the position the row has emits nothing. Without `rowKey` the prop is ignored and `pinRow` does nothing: an index is not a row identity across pages. Missing `top` or `bottom` arrays are read as empty arrays without writing to the map. A key must belong to only one region (`top` or `bottom`); otherwise the result is undefined. Row pinning never emits `update:query`. A consumer that wants a pinned row on every page adds it to `rows` itself, once (keys stay unique, C-26); with an unknown total such a row counts for `canNext` (C-23).

Source: tanstack, own

### C-75 The local evaluator is separate

The local evaluator comes only from `@dolusoft/query-protocol/local`, and its Vue binding only from `@dolusoft/query-table/local`. The default entries of the three packages neither export nor import it, and no path in their built module graph reaches it. The table never filters, searches, sorts or slices the rows it is given, and it cannot tell a local source from a remote one (P1, ADR 0008).

Source: own

### C-76 Pipeline, page mode and result

`applyQuery` validates the query, validates the row values it uses, filters and searches, counts, sorts and slices. Its inputs are never written: the rows returned are the objects given, always in a new array. `totalRows` is the count after the rules and the search, independent of the page. A page past the end is empty with the same total, and the page is not corrected. `paginate: false` returns the whole ordered list and still validates `cursor`, `page` and `pageSize`. `sort: null` keeps the order of `allRows`; ties break by `key` ascending in both directions (`integer` numerically, `string` by the ordinal order of the raw value). Only page mode is evaluated: a `cursor` key, even `null`, is `cursor-not-supported`; `page` and `pageSize` are safe integers of at least 1, and the slice is computed without overflow. `slicePage` validates the paging part of a query the same way and slices rows that are already in order.

Source: own

### C-77 Structural errors

A query the evaluator does not support, or data that does not fit the dataset, is returned as a value, `{ ok: false, error }`, with one of the codes of `semantics.md` and its location fields (`path`, `field`, `rule`, `row`, `name`). The error is the first one in the validation order of the profile; query errors are found before any row is read, and there is no partial result. A query, a sort or a rule that is not a plain object is `invalid-query`. A malformed definition passed to `defineDataset`, and a broken precondition of `applyQuery` (a dataset not made by `defineDataset`, options that are not an object, a `paginate` that is not a boolean), throw `TypeError`. Unknown top-level keys that are not reserved, and extra properties of a rule, are ignored. `sorts`, `any`, `group`, `aggregates` and, under `tr-1`, the conditions `IsNull` and `IsNotNull` are `unsupported-extension` (`tr-2` evaluates them, C-115). A read that throws (a `get`, or a getter met by a path read), or a value that does not fit the field type, is `invalid-data`; values are never converted. A repeated key is `duplicate-key`, even on a row that is filtered out or off the page.

Source: own

### C-78 Semantics profile

Every evaluation names a semantics profile, and there is no default: a missing or unknown profile is the error `unknown-profile`, not a throw. `tr-1` is the meaning written in `semantics.md` and never changes; a new meaning is a new profile. `tr-2` (3.13) is `tr-1` plus `IsNull`, `IsNotNull` and `Between` (C-115). `profiles` lists the profiles of the build, `['tr-1', 'tr-2']`.

Source: own

### C-79 The conformance suite ships

`@dolusoft/query-protocol` publishes its conformance suite under `conformance/`: a manifest with `fixtureFormat`, `revision`, the profiles, the SHA-256 of the query schema it was written against, the SHA-256 of each data file, and for each case file its counts of active cases, withdrawn cases and runs and the SHA-256 of its bytes. A runner refuses an unknown `fixtureFormat`, a broken reference and a hash that does not match. The expected result of a case never changes while its profile lives: a wrong case is withdrawn, not edited, and every semantic change raises `revision`.

Source: own

### C-80 Filters and search

Rules are grouped by field: a group whose rules are all negative (`NotEqual`, `NotContains`) combines with AND, any other group with OR, and groups combine with AND (C-17); the order of groups and rules, and a repeated rule, do not change the result. Each condition is allowed only on the types of `semantics.md#condition-by-type`; any other pair is `unsupported-operator`. A rule value is never converted: a value that does not fit the field type, an empty text or a malformed one is `invalid-value`. Text conditions compare the match fold of both sides ordinally and have no wildcards. A positive condition is false on null; a negative one is the exact complement of its positive pair and true on null. A day-only value on a `datetime` field means the half-open day in the field's `offset`. The search is one needle: trimmed of the listed units only, then composed and folded; a row matches when one of its `search` fields contains it, and the search combines with the rules by AND; a blank search is no search and no error; an active search without a search field is `search-not-supported`.

Source: own

### C-81 useLocalQuery

`useLocalQuery` from `@dolusoft/query-table/local` gives `rows`, `totalRows` and `error` equal at every moment to `applyQuery(allRows, query, dataset, { profile, paginate })` (`[]` and `0` while there is an error; an invalid page or a cursor comes before a data error found earlier). A change of only `page`, `pageSize` or `paginate` does not evaluate again: with the same `allRows` and `dataset` objects, the same profile, equal rules (`sameRules`), an equal sort field and direction and an equal search, filtering, search and sorting do not run again, even for a new query object. It reads the rows as the consumer gives them (no `toRaw`), so a change inside a deeply reactive array evaluates again; it returns the given row objects; it never writes the query, emits nothing and does not correct the page. In a development build (`process.env.NODE_ENV !== 'production'`) each new error (`code`, `path`, `field`) is logged once with `console.error`; in production it is only returned. An error that clears and returns is logged again.

Source: own

### C-82 Column type on cells

Every header, body and footer cell of a column carries `data-type`: the column's type as C-39 reads it, one of `string`, `number`, `integer`, `date`, `datetime` and `bool`, so a missing or unknown type is `string`. The utility cells, the subtable row and the empty and loading rows carry none. A change of the column's type changes the attribute. It is the hook for styling by type, alignment included: the table has no alignment option and draws no alignment (P5), and the type never changes what a cell shows (C-30), so the table adds no placeholder for an empty value and no icon.

Source: own

### C-83 Virtual rows

With `virtual` the body draws only the rows that fall in the visible part of the scroll container (C-85) and `overscan` rows on each side (default `10`). A row, its details row (C-135) and its open `qt-subtable-row` are one item. One `tr.qt-virtual-spacer` above the drawn rows and one below hold the height of the items left out: it is `aria-hidden="true"`, has one empty cell spanning every column, carries its height as an inline `height` and is not drawn while that height is `0`. The drawn rows keep their index in `rows`: `data-row-index`, the `rowIndex` of the `cell-<field>` and `subtable` slots and of `cellContextMenu` (C-28) are the same as without `virtual`, and a row keeps its key (C-26). Pinned rows (C-74) are always drawn, the top ones before the upper spacer and the bottom ones after the lower spacer, and the `loading`, `empty` and `load-more` rows follow them. There is no threshold: with `virtual` the table always draws a window, whatever the number of rows. The options of `virtual` are compared by value: a new object with the same values draws nothing again. The selection (C-64) is over the rows given, drawn or not. Without `virtual` the body is the one of 3.1. Nothing here emits `update:query`.

Source: own

### C-84 Row heights

With `virtual.rowHeight` every item is that many pixels tall and nothing is measured. Without it every drawn item is measured (one `ResizeObserver` for the drawn rows) and the height is kept by the row's key; an item not measured yet counts as `virtual.estimateRowHeight`, else the first item measured, else `32`. The spacers hold the sum of the heights of the items they stand for. When items drawn above the first visible one come in with a height other than the one counted for them, the first visible row would move; the table moves the scroll position of the container by the same amount, so the rows in view stay where they were. Heights of keys that leave `rows` are dropped.

Source: own

### C-85 Scroll element

The scroll container of a virtual body is `virtual.scrollElement()` when it returns an element; else the nearest ancestor of the table whose `overflow-y` is `auto` or `scroll` and whose content is taller than it (the `qt-table-responsive` element included, and with `scrollBody` the `qt-table-body` element, C-101); else the window. The table writes no style, no `tabindex` and no attribute to it, and sets its scroll position only for the correction of C-84, for `scrollToIndex` (C-87) and to undo the browser's own scroll anchoring when the drawn rows change (the position goes back to the one the window was computed for). Each of these writes is instant (`behavior: 'instant'`), also under `scroll-behavior: smooth`. A table mounted where it has no size (inside `display: none`) looks for its container again once it has one. While the table has no size (a tab that is not shown, a detached element) nothing is measured and the drawn window stays; it is computed again once the table has a size. While the page itself is hidden the browser draws no frames, and a `scrollToIndex` still draws its row. Making the container focusable and naming it, so the keyboard can scroll it, is the consumer's. The table recommends `table-layout: fixed` (or a `width` on every column): with the automatic layout the column widths follow the drawn rows and change as the window moves. A development build logs one `console.warn` when a virtual table has the automatic layout.

Source: own

### C-86 Virtual accessibility

With `virtual` the `table` carries `aria-rowcount` (with `scrollBody` the `role="table"` element does, C-102) and every drawn row of the header, the body (data rows and subtable rows) and the footer carries `aria-rowindex`, its position counted from 1 among all of them, the rows left out included. The count is the header rows, the rows given, the open subtable rows and the footer rows. With `infinite` (C-88) while there is more to load, a known total counts as `totalRows` rows instead of the rows given, and an unknown total makes the count `-1`; while there is more to load the footer rows carry no `aria-rowindex`. The spacers are `aria-hidden`; the `loading`, `empty` and `load-more` rows carry no index. While the focus is inside a drawn item (a data row or its subtable row), the item stays drawn after it leaves the window, between spacers of its own, until the focus leaves it. Without `virtual` neither attribute is written.

Source: own

### C-87 Print and scrollToIndex

With `virtual` every row is drawn and no spacer while the page prints: from `beforeprint` to `afterprint`, and while the `print` media query matches. `scrollToIndex(index, { align })` scrolls the row with that index in `rows` into view: `align` is `start`, `center`, `end` or `auto` (the default: the nearest edge, nothing when the row is in view already). With `virtual` it sets the container's scroll position from the counted heights and, once the row is drawn, corrects it once from the row's measured position, below a sticky header that covers the top of the container; without `virtual`, and for a pinned row, it calls `scrollIntoView` on the row (`block` is the `align`, `nearest` for `auto`). An index outside `rows` does nothing. A correction still waiting when `rows` change, or whose row is not drawn within a few frames, is dropped, and the correction of C-84 works again. Neither emits anything.

Source: own

### C-88 Infinite scroll trigger

With `infinite` and `rowKey`, the table asks for the next page when the end of `rows` comes near: with `virtual` when the drawn window (C-83) reaches one of the last `threshold` rows (default `5`); without it when the row `threshold` rows before the last one (the first row when there are fewer), counted among the rows that are not pinned (C-74), intersects the viewport, watched by an `IntersectionObserver` on that row. The first check runs once the table is laid out, never while it mounts (C-02). It asks only while there is more to load (C-90) and `loading` is off, and only once for the same `query` and number of rows. On an error the consumer keeps its rows and puts back the query of those rows: the table then does not ask again by itself, and `loadMore` (C-89) asks for the same page again. A consumer that keeps the failed query instead skips that page: the next request is for the page after it. The request is the next page action (C-05, C-56): one `update:query` with reason `page`, `page + 1` in page mode, the `next` cursor in cursor mode, a pending filter applied first (C-14). The table never adds rows: the consumer appends the rows of a `page` answer to `rows` and replaces `rows` for every other reason, so a sort, a filter, a search or a page size change starts the list over (C-57). Without `rowKey`, `infinite` is ignored, and a development build logs one `console.warn`.

Source: own

### C-89 Load-more slot and method

With `infinite` (and `rowKey`) and a `load-more` slot, while `loading` is off and `rows` is not empty (an empty body draws the empty state of C-38 alone), the body ends with one `tr.qt-load-more-row` whose single cell spans every column and holds the slot. The slot receives `loadMore`, `canLoadMore` and `loading`; a retry button or an error message in it is the consumer's. While `loading` is on the `loading` row (C-52) is drawn instead. `loadMore()`, exposed and given to the slot, asks for the next page as C-88 does, without the threshold and without the once rule; it does nothing without `infinite` and `rowKey`, while `loading` is on, or when there is nothing more to load.

Source: own

### C-90 End of an infinite list

There is more to load (`canLoadMore`) in cursor mode when `cursors.next` is given (C-56); in page mode when `page < pageCount` with a known total (C-23), and when `rows.length >= page * pageSize` with an unknown one: a short last page ends the list. The `canNext` of the `pagination` slot stays the one of C-23.

Source: own

### C-91 DOM contract of 3.2

With `virtual` and `infinite` on, the rendered DOM still uses only the classes, attributes and inline styles of the DOM contract, and the entries the contract marks `addedBy: 'C-83'` (`qt-virtual-spacer` and its `height`), `'C-86'` (`aria-rowcount`, `aria-rowindex`) and `'C-89'` (`qt-load-more-row`) are rendered, each on its element, by the state that adds it. With both off the DOM is the one C-40 and C-72 check.

Source: own

### C-92 Row-change tracker

`createRowChangeTracker(keyOf)` of `@dolusoft/query-table-core/row-changes` compares consecutive inputs: `update({ rows, query, loading, fields, hint, quiet })` returns the keys that are new (`added`), the changed fields of each key that was there before (`changed`), the fields no longer given (`droppedFields`), `reset` when the context changed and `badKeys` when a row had no key or shared one; `clear()` makes the next update a baseline. Only `fields` given both before and now are compared, by `sameValue`: primitives by SameValueZero (`NaN` equals `NaN`, `0` equals `-0`, `null` is not `undefined`), dates by their time, arrays item by item in order, plain objects by their keys in any order, anything else (maps, sets, class instances, functions) and a cycle by reference; it is symmetric. A row given as the same object as before is not compared, so a change must be a new row object with new objects along the changed branch; a value changed in place is not seen. A dotted field reads a nested value, and a missing path reads as `undefined`. Keys are compared as `Map` keys: `1` and `"1"` are two rows.

Nothing is reported, and the rows only become the ones compared against, on the first update, for the first non-empty rows, and when `quiet` is set (a hidden document: nothing replays later). A query that is not `sameQuery` to the previous one (kept as a clone) starts over: without a `hint` it sets `reset` at once; with one, `reset` waits for the rows that answer it and comes with them unless they are tagged `append`, so the next page of an infinite list keeps what runs (rows that answer without a hint set it too). The first rows after a query change are a baseline whatever `hint` says. With a `hint`, read when `rows` changes, `live` reports changes, `append` is a baseline, `snapshot` and `reset` are a baseline and set `reset`. So a consumer that always passes `live` sees no sort or filter answer flash; but when rows for the old query arrive first, they are taken as the answer and the real answer reports changes: only rows tagged `snapshot`, `append` or `reset` are never reported. Without a hint the split is a best effort: rows that arrive while `loading` is on are a baseline, and after a query change so are the rows until some arrive with `loading` off, or `loading` turns off after they arrived. The module keeps its state in the tracker it returns; it has no DOM, no Vue, no clock, no timer and no module-level state, and imports only the protocol (ADR 0011; the query boundary with a hint, ADR 0012).

Source: own

### C-93 Change flash: what flashes

With `flash` and `rowKey`, every new `rows` is compared with the one before through the tracker of C-92, and while the query stays the same the table flashes a row whose key is new (`flash.rows`, default on) and a cell of a drawn column whose `field` value changed (`flash.cells`, default on); `true` turns both on, and `flash` is off by default. The first rows are a baseline, and so are the first rows after the query changed (C-92, whatever `rowsUpdate` says), rows tagged `snapshot`, `append` or `reset` by `rowsUpdate`, and rows that come while the document is hidden: a hidden document flashes nothing and nothing replays when it shows again. A query change, a `snapshot` or `reset` and a new `rowKey` clear every flash; with `rowsUpdate` a query change clears them when its answer arrives, and an answer tagged `append` (the next page of an infinite list) clears nothing and flashes nothing; a `rowKey` function given anew on every render is a new `rowKey` each time, so it must be stable. Without `rowsUpdate` the split of an answer from a live change is the best effort of C-92: a consumer that sets `rows` for a new query without `loading`, after a live update for the old one, may see the answer flash; `rowsUpdate` makes it exact, and dropping a late answer is the consumer's (a request counter). Only the column's own `field` is watched: a slot that shows other fields is not covered. A changed row must be a new object, with new objects along the changed branch. A hidden column drops its cell flashes and a column shown again is a quiet baseline. Turning `flash`, `flash.rows` or `flash.cells` off drops the flashes of that kind at once. Without `rowKey`, `flash` is ignored and a development build logs one `console.warn`; rows without a key, or two rows with one key, log one `console.warn` and are never told apart by their index. A `KeepAlive` deactivation drops every flash and its activation takes the current rows as a baseline. Nothing runs on the server. The table emits nothing for a flash and changes no order, focus, window or infinite request.

Source: own

### C-94 Change flash: marks and timing

A flashing data row carries `data-flash` and so does a flashing data cell (a cell with `data-field`); a cell flash and the flash of its row are independent. The value is `a` or `b`: a flash that starts again before it ended switches it, so a CSS animation keyed on the value starts again, and the starts within one animation frame switch it once. The length is the skin's: `--qt-flash-duration` on `.qt-datatable` or an ancestor, in `ms` or `s`. The table reads it with `getComputedStyle` at most once a frame and only for an update that flashes something; a missing, invalid or zero length (a reduced-motion skin) flashes nothing, and the rows compared against move all the same. A flash ends that long after the change was found (`performance.now()`): one timer wakes at the nearest end, and a flash whose time is up is never drawn, even when the timer runs late. Animation events are not listened to: an animation inside a cell cannot end a flash. A row or a cell bound after its flash began (it entered the window of a virtual body, it was mounted again, or the flash that governs it changed) gets the inline `--qt-flash-elapsed`, the time gone since the flash began in `ms`, written once when it is bound and not when it is under `1ms`; the skin moves the start of its animation by it (`animation-delay: calc(var(--qt-flash-elapsed, 0ms) * -1)`), so a flash that comes back into view runs for the time it has left. A cell without a flash of its own inherits the value of its row, except one mounted after its row was bound (a column shown, a slot that changed what it renders), which is bound to the row's flash and carries its own value; a cell flash that starts in a row that carries one writes `0ms`. A cell that moves without being mounted again (its column becomes pinned or is moved) is not bound again: if the browser restarts its animation on the move, the animation runs from the value written at its last bind. The subtable, spacer, empty, loading and load-more rows, the utility cells, the header and the footer carry no `data-flash`. The table writes no `aria-live` and announces nothing.

Source: own

### C-95 Change flash off and DOM contract of 3.3

With `flash` absent or `false` the table sets up one watcher of `flash` and nothing else: no tracker, comparison, timer, animation frame, listener, style read or clock read, no memory per row, and the DOM is the one C-40, C-72 and C-91 check. With `flash` on the table adds no listener anywhere and keeps no module-level state, and the rendered DOM still uses only the classes, attributes and inline styles of the DOM contract; the entries the contract marks `addedBy: 'C-94'` (`data-flash` on a row and on a data cell, `--qt-flash-elapsed`) are rendered, each on its element, by the state that adds them. An unmount and a `KeepAlive` deactivation leave no timer and no animation frame.

Source: own

### C-96 Header context menu

When the consumer listens to `headerContextMenu` (with or without the `.once` modifier, which Vue passes as `onHeaderContextMenuOnce`), right-clicking a data-column header emits it with `event`, `column` and `columnIndex` (an index into `columns`), and suppresses the browser menu. Without a listener the table emits nothing and the browser menu opens. One listener on the `thead` serves every header cell, so `event.currentTarget` is the `thead`. Only a header cell with `data-field` counts; the utility headers (clear-all, selection) emit nothing and keep the browser menu. A right-click inside the filter row (`.qt-filter`) emits nothing and keeps the browser menu, so paste and spell-check stay. The event does not replace `header-<field>` (C-51): that slot still draws the label.

Source: own

### C-97 Row kind

With `rowKind` the table calls it with each drawn row and its index in `rows`, and writes the string it returns as `data-row-kind` on that row's `tr` (a pinned row included, C-74, and a row of a virtual body when it is drawn, C-83). An empty string, `null` or `undefined` writes no attribute; without `rowKind` no row carries it. The kind is data: the table draws nothing by it and its value changes nothing else, so a skin gives a row of a kind its look (`tr[data-row-kind="total"]`). The details row of a row carries it too (C-135), its subtable row does not. The table takes no class or style per row (P5); this attribute is the hook.

Source: own

### C-98 Rows that cannot expand

With `hasSubtable` and `rowExpandable`, a row for which `rowExpandable(row, index)` (its index in `rows`) returns `false` cannot expand: its expand cell is drawn empty, without a `qt-expand` button, so the columns stay aligned; the `subtable` slot is never drawn under it and it never carries `data-expanded`. `expandAll()` skips it (C-55), an `isExpanded: true` field does not open it (C-26) and a key it held is dropped the next time `rows` changes. This holds for a pinned row (C-74) and in a virtual body (C-83). Without `rowExpandable` every row can expand; without `hasSubtable` the function is not called. In the composable, `expansion.canExpand(row, index)` answers the same question, `expansion.toggle` does nothing for such a row, and TanStack's `getRowCanExpand` gives the same answer.

Source: tanstack, own

### C-99 Measuring column widths

`measureColumnWidths(fields?)` on the template ref returns, by `field`, the width each drawn column needs for its content: the browser's max-content width of the column with its header label (what comes before the filter row and the resize handle) and its cells in the drawn data rows (`tr[data-row-index]`, pinned rows included), padding and border included, in whole pixels rounded up. The filter row, the resize handle, the footer and the other body rows (subtable, virtual spacer, loading, empty, load-more) do not count, nor do `Column.width` and a width or a fixed layout the consumer's CSS gives the table. Content is measured as drawn, slot content included: a `header-<field>` or `cell-<field>` slot that draws a block or a flex box counts with the width its content needs, not the width its cell gives it. For the read the table lays itself out once with the automatic layout and no widths, and puts every style back before returning (C-31): nothing is painted, nothing is emitted and no width is kept (P15). The widths are not clamped to `minWidth` and `maxWidth`: what to write back as `Column.width`, and when, is the consumer's; `autoWidth` (C-100) draws them without writing them. With `fields` only those columns are in the result; a hidden column, an unknown field and a table that is not displayed (a column with no box) are left out. With `virtual` only the drawn rows count. With `scrollBody` (C-101) the data rows are in the body table: it is laid out the same way for the read, its `col` widths left out, and a column takes the wider of its header cell and its data cells. Autofit (C-50) uses the same measure with the filter floor of C-100 on top, so for a column with a filter row the width it emits can be wider than what `measureColumnWidths` returns, by as much as the floor exceeds the content; `measureColumnWidths` itself never counts the filter row.

Source: own

### C-100 Automatic column widths

With `autoWidth`, a visible column without `Column.width` is drawn at its automatic width: what `measureColumnWidths` measures for it (C-99), clamped as a resize is (C-49), with `autoWidthMax` standing in for a missing `maxWidth`. The filter row is a floor: unlike `measureColumnWidths`, which leaves it out (autofit, C-50, takes the same floor), the automatic width is at least the width of the column's filter controls side by side: the children of its `.qt-filter` that are `.qt-filter-input` (a text or number input six characters, `6ch`, wide plus its padding and border; a select and a date or time input as wide as they draw themselves) or `.qt-filter-button` (at its own width, back in the row's flow when a skin laid it `absolute`), with the row's gap between them, the row's and the header cell's padding and border. A control `fixed` over the page (a panel) does not count, and nothing else does: slot content in the row (`filter-menu`, `filter-datetime`) other than those children, by its own width or by a width it takes from the column, so a measure never feeds on the width it gave. A percentage padding is solved at the width the column is drawn at. For that read the row is out of the cell's flow (`position: absolute`) and no size container. So a column without `Column.width` is not drawn narrower than its filter, except that a `maxWidth` or `autoWidthMax` below the floor wins; a column with no filter row is measured as C-99 measures it. The width is the header cell's inline `width` (C-31), as a `Column.width` would be. It is not emitted and not written to `columns`; the slot props carry the column as given. A column with a `width` keeps it, so a column the user resized (C-49, C-50) leaves the automatic width when the consumer writes the width back. The table measures after the drawn rows change (`rows`), after the set of visible columns without a width changes and once it is displayed, each time after the DOM update; with no data row it measures nothing and keeps the widths it has. A table that is not displayed keeps its widths and measures when it is displayed again. While the query stays the same apart from its paging position (`page` or `cursor`), `pageSize` and `sort`, the widths only grow: a page, a sort, `append` and `live` rows never make a column narrower. A query that differs in anything else, `rowsUpdate: 'reset'`, a new `autoWidthMax` and `autoWidth` turned on measure from scratch. Turned off, the automatic widths go. Off by default.

Source: own

### C-101 Scrolling body

With `scrollBody` the table draws its parts as three tables in `.qt-table-responsive`: `div.qt-table-head > table.qt-table` with the `thead`, `div.qt-table-body > table.qt-table` with the `tbody` and, while there are footer rows, `div.qt-table-foot > table.qt-table` with the `tfoot`. The body and footer tables start with a `colgroup` of one `col` per header cell (the utilities, then the visible columns, in their order) whose inline `width` is the rendered width of that header cell in pixels, fractions kept. The widths are measured as the pin offsets are (C-47): one observer, again whenever a header cell changes size and after the drawn columns change. With `table-layout: fixed` and a width that is a length or a percentage on the body and footer tables (the consumer's CSS) their columns are as wide as the header cells, whatever their rows hold; under `width: auto` or an intrinsic width such as `max-content` the browser lays a table out automatically whatever `table-layout` reads, and a cell wider than its column widens it. A development build logs one `console.warn` when the body table has the automatic layout: when its `table-layout` is not `fixed`, or when, after its rows or the `col` widths change and with `col` widths that match the header cells, it is drawn wider than the header table. The table sets no `overflow`, size or position on the wrappers: the consumer's CSS gives the three wrappers a vertical scrollbar (`overflow-y: scroll`), makes `.qt-table-body` scroll (`overflow-x: auto` and a height) and gives `.qt-table-head` and `.qt-table-foot` `overflow-x: hidden` and a transparent `scrollbar-color`, so the vertical scrollbar starts below the header and the three are equally wide and scroll sideways equally far. With `overflow: hidden` alone a header or footer stops short of the body at the right end, a reserved `scrollbar-gutter` included, and a development build logs one `console.warn` the first time the body takes it to a position it cannot reach. When one wrapper scrolls sideways (the body by the user, the header when a filter input out of view takes the focus) the table sets the `scrollLeft` of the others to its own, from one passive `scroll` listener on each; a position it wrote does not echo back, and a wrapper drawn later starts at the body's position. Pin offsets (C-47, C-71), resizing (C-48 to C-50), reordering (C-73) and `focusFilter` (C-54) work on the header table; the virtual body (C-83 to C-87) and infinite scroll (C-88 to C-90) on the body table, whose scroll container (C-85) is `.qt-table-body` once it scrolls, and `scrollToIndex` aligns a row to the top of the body; `measureColumnWidths` counts both tables (C-99). Without `scrollBody` the table draws the one table of C-40, measures nothing and listens to nothing for it. Off by default.

Source: own

### C-102 Scrolling body: accessibility and DOM contract

With `scrollBody` the three tables are one table for assistive technology: `.qt-table-responsive` carries `role="table"` and, with `virtual`, the `aria-rowcount` of C-86; the three `table` elements carry `role="presentation"`, the `thead`, `tbody` and `tfoot` `role="rowgroup"`, every row `role="row"` (the spacers of C-83 too, which stay `aria-hidden`), every `th` `role="columnheader"` and every `td` `role="cell"`, and a cell with `colspan` also carries `aria-colspan` with the same number. The accessibility tree holds one table whose column headers are the header cells, and an axe-core scan finds no violation. The rendered DOM still uses only the classes, attributes and inline styles of the DOM contract, and the entries the contract marks `addedBy: 'C-101'` (`qt-table-head`, `qt-table-body`, `qt-table-foot`, the `width` of a `col`) and `'C-102'` (`aria-rowcount` on the `role="table"` element) are rendered, each on its element, by the state that adds them. Without `scrollBody` no `role` is written.

Source: own

### C-103 Grouped rows

With `groupBy` the table calls it with every row that is not pinned (C-74) and its index in `rows`; a run of consecutive rows for which it returns the same key (`string` or `number`, compared with `===`) is one group, and `null`, `undefined` or `NaN` puts a row in no group. The table never reorders the rows (P1): a key that comes back after another key starts a new group, and sorting the rows by group is the consumer's. Above the first row of each group the body draws one `tr.qt-group-row` with one `th scope="row"` that spans every column (the utility columns included) and holds the `group` slot, which receives `groupKey`, `count` (the rows of the group), `row` (its first row) and `rowIndex` (that row's index in `rows`); without the slot the cell shows the key. The slot content is for reading: the table keeps no focus inside a group row (an interactive group row is #134). A group row is not a row of `rows`: it has no `data-row-index`, `data-row-kind`, `data-selected`, `data-expanded` or `data-flash`, no utility cell, no checkbox and no expand button, and `rows.length`, the `rowIndex` of every slot and event, the selection (C-64), `expandAll`, `rowKind` (C-97), the change flash (C-93) and the infinite trigger (C-88) count only the rows given. Pinned rows are drawn without a group row. With `scrollBody` (C-101) the group rows are rows of the body table and take the roles of C-102: `role="row"` on the `tr`, `role="rowheader"` with `aria-colspan` on its cell. Without `virtual`, `scrollToIndex` (C-87) scrolls the row itself, not its group row. Without `groupBy` no group row is drawn.

Source: own

### C-104 Grouped rows in a virtual body

With `virtual` and `groupBy` a group row is part of the item of the first row of its group (C-83): the spacers count it. Without `virtual.rowHeight` it is measured, and every group row counts as tall as the last group row measured (the estimate of C-84 until one is); with `rowHeight` nothing is measured and a group row is `virtual.groupRowHeight` tall, `rowHeight` when that is not given. When the first row drawn after a spacer is not the first row of its group and no row of its group is drawn before it, the group row of its group is drawn right before it and its height is taken from that spacer, so the scroll height does not change and a group row made sticky by the consumer's CSS stays while its group is in view; a group never has two group rows in the DOM. While the page prints every group row is drawn above its first row. `aria-rowcount` counts the group rows and a group row carries `aria-rowindex`, its position among all rows (C-86): it comes right before the first row of its group, also when it is drawn above a later row; with `infinite` while there is more to load the count is `-1` when there is a group, since the group rows of the pages to come are unknown. `scrollToIndex` (C-87) shows the first row of a group with its group row above it, and aligns any other row of a group below a group row the consumer's CSS made sticky, as it does below a sticky header. Sticky goes on the group row's cell (`tr.qt-group-row > th`), not on the `tr`: the window reads the row's place in the flow.

Source: own

### C-105 Grouping off and DOM contract of 3.9

With `groupBy` absent the body is the one of 3.7: no group row, no extra measure, and the DOM is the one C-40, C-72, C-91 and C-95 check. With `groupBy` the rendered DOM still uses only the classes, attributes and inline styles of the DOM contract, and the entry the contract marks `addedBy: 'C-103'` (`qt-group-row`) is rendered by the state that adds it.

Source: own

### C-106 A row is drawn again only for its own inputs

A data row is drawn again only when its row object (by reference) or its key, its index in `rows`, its `aria-rowindex`, its pinned position, its `rowKind`, whether it is selected, expanded or can expand, whether it is the dragged row or the drop target (C-133), or its live flash marks change, or when an input every row draws changes: the drawn columns (order, type, pinning and its offsets), which `cell-<field>` slots exist, the utility columns, the four row labels, `scrollBody`, and `flash` turned on or off. Its index and `aria-rowindex` change when a row is added or removed above it, when a group run above it splits or merges, and with `virtual` when a row above it expands or collapses; it is then drawn again. A new `rows` array that holds the same row objects in the same order draws no row again and mounts none. A `cell-<field>` slot of a row that is not drawn again is not called. Group rows, spacers and the subtable row are drawn by the body, as in 3.10.

Source: own

### C-107 A cell slot is called again with its row only

A `cell-<field>` slot runs in the render of its row: a reactive value it read during its last call draws that row again, and no other row and not the body. A cell slot is called again only then or when its row is drawn again (C-106); a render of the component that gives the slot does not call it. So a value the slot shows that is neither in its slot props nor read reactively inside the slot (a non-reactive value, a value or object captured from an outer `v-for` or `v-slot` scope, a choice between two same-name slot definitions made outside the slot) is not refreshed until the row is drawn again, and handlers in the slot keep the values they captured. The `group` and `subtable` slots run in the body's render.

Source: own

### C-108 Row component and DOM contract of 3.11

The body's markup is the one of 3.10 for every state and every transition: the same elements, attributes, text and comment placeholders. The table adds no listener to a row or a cell, with `flash` on too; `contextmenu`, `focusin` and `focusout` stay on the `tbody` (C-28, C-86).

Source: own

### C-109 Row navigation

With `rowNavigation` the keyboard moves the focus between the data rows: `ArrowDown` to the next row, `ArrowUp` to the previous one, `Home` to the first and `End` to the last, in the order the body draws them (the top-pinned rows, the others, the bottom-pinned rows, C-74), the rows out of a virtual window included (C-83). Group rows (C-103) and subtable rows are not rows and are passed over, and so is every row for which `rowNavigation.skip(row, index)` returns `true` (a heading row of a kind, C-97). A row's focus target is the first element of the row that matches `rowNavigation.focus`, else its first link, enabled button, enabled checkbox or element with a `tabindex` other than `-1` (a utility button or checkbox included); controls that use the arrow keys themselves (text fields, `select`, radio buttons, editable content, a row's reorder handle, C-133) are not a default target and keep their keys. The target must take the focus. A key acts only when the focus is on a row's focus target and no modifier key is held, the event is not composing and its default is not prevented already; it then prevents the default (the container does not scroll by the key), also at the first or last row, where nothing moves. The focus lands on the target row's focus target (`focus({ preventScroll: true })`), and once it is there the table emits `rowFocus` with `row`, `rowIndex` and `key`: one event per key press that moved the focus, none when nothing moved, none for a click or Tab, and none when the focus is put back (C-110). A row with no focus target ends the move where it is, without an event. The table writes no `tabindex` and no attribute for it, and nothing emits `update:query`.

Source: own

### C-110 Row navigation: drawing and showing the row

The row a key moves to is shown whole in its scroll container, below a sticky header that covers the top of the container and below a group row whose cell the consumer's CSS made sticky (C-104); the first row of a group is shown with its group row above it. With `virtual` the container is the one of C-85; without it, the nearest scrolling ancestor of the table, else the window. The row is shown in the vertical direction only, and the row alone: an open subtable row below it does not count, so a tall one cannot push the row out of view. A `scrollToIndex` still waiting (C-87) is dropped once the row is shown. With `virtual`, a row out of the window is not drawn: the table scrolls to it as `scrollToIndex` does (C-87, `align: 'auto'`, asked again when a change of `rows` dropped it), waits until the window has drawn and aligned it, and focuses it by its key (`rowKey`), or by its row object without `rowKey`, not by its index, so a change of `rows` in between does not land on another row; a key pressed while a move waits moves on from the row it waits for. When moving DOM nodes takes the focus off the target in the frames after it landed (the focus is on no element), the table puts it back; those frames are counted while the window has nothing left to draw. A move ends when its row leaves `rows`, when the focus goes to another element, on a `pointerdown` anywhere, or after 30 frames.

Source: own

### C-111 Row navigation off and DOM contract of 3.12

Without `rowNavigation` the table adds no `keydown` listener and reads nothing on a key, and the DOM is the one of 3.11. With it, the one listener is on the `tbody` (C-28, C-108), never on a row or a cell (while a move runs, one `pointerdown` listener on the window ends it on a click), and the DOM contract gains no entry: the table writes no `tabindex`, no class and no attribute for the navigation.

Source: own

### C-112 Column filterConditions

`filterConditions` on a column replaces the conditions its menu offers (`conditions` of the `filter-menu` slot, C-34), in the order given and without repeats. A condition the column type does not take is left out: `IsNull` and `IsNotNull` go with every type, `Between` with `number`, `integer`, `date`, `datetime` and `ip` (C-118), the others as in `conditionOptions`. Without it the menu is the one of the type, as in 3.12, and the table never emits a rule without a value, nor one with two except the `Between` rule of a CIDR prefix typed into an `ip` column (C-118). A `bool` column has no menu (C-34): of the list it takes only `IsNull` and `IsNotNull`, as options of its select (C-120). The list only drives the menu: `setCondition` of the slot, `setFilterCondition` of the core and `parseFilterInput` take any condition, so calling them with one of the 3.13 conditions is an explicit opt-in.

Source: own

### C-113 A condition without a value in the filter row

Picking `IsNull` or `IsNotNull` applies at once, without debounce and without text: it emits one rule `{ field, condition }`, with no `value` key, that replaces the rules of the column. The input is hidden and the typed text goes; the condition label and the clear action stay. An outside rule of such a condition shows the same way. Picking another condition shows the input again, empty.

Source: own

### C-114 Between in the filter row

Under `Between` a column draws two `.qt-filter-input` elements in place of one, the lower bound first, named by `labels.filterInputFrom` and `labels.filterInputTo` (date inputs on a date column, number inputs on a number one, or the `filter-datetime` slot twice, C-35). Typing in either bound applies like typing does (C-09); once both bounds read, the column emits one `Between` rule, `value` the lower bound and `value2` the upper one, that replaces its rules. The bounds are not swapped. A range with one bound, or with a bound that does not read, is no change: the last applied rules stay and nothing is emitted, and its `getFilterLabel()` has `count: 0`. Emptying both bounds is an empty input: it removes the rules of the column (C-11). Picking a one-value condition keeps the lower bound as the text and drops the upper one. An outside `Between` rule fills both inputs; its echo leaves them untouched (C-18). `value2` on a rule of any other condition is an extra property (C-60). The DOM contract gains no entry.

Source: own

### C-115 Profile tr-2

`applyQuery` with `profile: 'tr-2'` evaluates `IsNull` (true only on a missing, `undefined` or `null` value), `IsNotNull` (its complement) and `Between` (`GreaterThanOrEqual` the lower bound and `LessThanOrEqual` the upper one, on `number`, `integer`, `date` and `datetime`; nothing when the lower bound is above the upper one), as `semantics.md` writes them. A query whose rules use only the ten conditions of `tr-1` gives the result of `tr-1`; the three new conditions have their own error order, so a query with one of them can get another error than under `tr-1`. A value on a condition without one, or a bound missing or not a string, number or boolean, is `invalid-query` at `/filters/i/value` or `/filters/i/value2`, checked where `tr-1` checks its one value; a bound that does not fit the field is `invalid-value` at its own pointer. Under `tr-1` the three conditions keep their 3.12 errors.

Source: own

### C-116 Text that gives no rule

When the text typed into a text or number filter input gives no rule (`abc` or `80,abc` in a number column, `2.5` in an integer column, a mixed list such as `80,!443`, a list with a comparison such as `0,5` with `>`, or only operators such as `*`), the input carries `aria-invalid="true"` until the text reads again or is emptied, so a skin can mark it. The text applies as before: it removes the rules of the column (C-16), and the mark shows once they are gone. While the column has rules the input is not marked, even when its text does not read back, such as an outside `2.5` in an integer column. A read-only input with a count (C-42), a range with one bound (C-114) and a condition without a value (C-113) are not marked. This is the only DOM contract entry 3.14 adds.

Source: own

### C-117 Column filterDefaultCondition

`filterDefaultCondition` on a column is the condition of text typed without an operator when no condition is picked in the menu: with `'Equal'` on a text column, `abc` emits `{ condition: 'Equal', value: 'abc' }`. The shortcuts of C-15 keep their conditions (`*abc*` is still `Contains`, `!abc` still `NotEqual`), and a condition picked in the menu wins over it. The condition label under the input (C-44) names it, and a rule of it from outside shows as plain text, as a `Contains` rule does without the option. A condition the column type does not offer in `conditionOptions` counts as unset, and so do `IsNull`, `IsNotNull` and `Between`. `parseFilterInput` (C-53) reads it from the column it is given. Unset, text matches by `Contains` and every other type by `Equal`, and `update:query` is the one of 3.15.

Source: own

### C-118 IP column type

A column of type `ip` holds IPv4 or IPv6 addresses, which the server compares as addresses, not as text. Its menu offers `Equal` and `NotEqual`; a `filterConditions` list (C-112) adds `IsNull`, `IsNotNull` and `Between`, and the text conditions are left out of it. Its input reads text like a number list (C-16): one address is an `Equal` rule (or the picked `NotEqual`), `a,b` one `Equal` rule each, `!a,!b` one `NotEqual` rule each, and the values must all carry `!` or none. An address is dotted IPv4 (no leading zero, no short form such as `10.1`) or IPv6 in any RFC 4291 text form, without a zone id; the rule value is the address as typed, trimmed. A CIDR prefix typed alone, such as `10.1.0.0/16`, is one `Between` rule from its first to its last address (`10.1.0.0`, `10.1.255.255`), the host bits masked and IPv6 written in RFC 5952 form; the condition label names `Between` and the input keeps the typed text. A prefix in a list, after `!` or under `NotEqual`, an address that does not read, and the shortcuts of C-15 (`*a*`, `a*`, `*a`) give no rule, and the input is marked (C-116). Under `Between` the two bounds are text inputs (C-114) and must both be addresses of one family. An outside `Between` rule whose bounds are exactly one prefix shows as its CIDR text; any other shows its two bounds. `parseFilterInput` (C-53) reads an `ip` column the same way. `defineDataset` refuses an `ip` field: the local evaluator compares no addresses. A column without the type keeps the behavior of 3.16.

Source: own

### C-119 Keeping the anchor

With `virtual.keepAnchor` and `rowKey`, rows that come in above the view, or leave it, do not move the rows in view. When `rows` change, the table reads the anchor in the drawn body before the update: the first data row that is not pinned and whose top is at or below the top of the scroll container (C-85), below a sticky header that covers it, and the distance of its top from the top of the container. After the update it finds the row with the anchor's key in `rows` and moves the scroll position of the container by as much as the row moved, so the row keeps its distance. A row that is not drawn at its new place is scrolled to from the counted heights (C-84) and, once drawn, corrected once from its measured position, as `scrollToIndex` is (C-87). Nothing is kept while the first row that is not pinned is the anchor, so rows added above it are shown; nor when the anchor's key left `rows`, while the page prints, without `rowKey` (an index names another row after the change) or without `virtual`. A `scrollToIndex` called after the change wins. Off by default: without it a change of `rows` moves the rows in view as in 3.17. Nothing here emits `update:query`.

Source: own

### C-120 No value on a bool column

A `bool` column whose `filterConditions` (C-112) lists `IsNull` or `IsNotNull` offers them in its select after `All`, `True` and `False`, in the order of the list, each named by `labels.filterCondition` (C-44). Picking one applies at once, as in a menu (C-113): one rule `{ field, condition }`, with no `value` key, that replaces the rules of the column. Picking `True` or `False` after it emits one `Equal` rule, and `All` removes the rules of the column, each in one update. An outside rule of such a condition shows as picked; the select draws its option even when the column does not list it. The other conditions of the list change nothing on a `bool` column, and it still renders no `filter-menu` slot (C-34). Without the list the select is the one of 3.18. The DOM contract gains no entry.

Source: own

### C-121 A table without a header

With `header: false` the table draws no `thead`, and nothing that sits in it: no sort by a click on a header (C-07), no filter row, no resize or reorder handle, no clear-all button (C-22) and no `headerContextMenu` (C-96). The sort and the filters of `query` still apply, `toolbar` still receives `clearFilters()`, and `focusFilter` finds no input. What is measured from the header cells is off: a column's `pinned` is ignored and the columns are drawn unpinned, in the order of `columns` (C-47, C-71); `scrollBody` is ignored and the table is one table, not three (C-101); `autoWidth` draws no width (C-100), and `measureColumnWidths` returns an empty map. A `Column.width` applies through a `colgroup` with one `col` per utility column and per visible column, in drawing order; the `col` of a column without a width has no style. No cell is a column header: a name for the table is the consumer's `aria-label`. With `virtual` the row count has no header row: the first body row is `aria-rowindex` 1 and `aria-rowcount` counts the body and footer rows only (C-86), and `scrollToIndex` and `keepAnchor` align to the top of the view, with no header to cover it (C-87, C-119). Defaults to `true`: with it the table is the one of 3.18. The DOM contract gains no entry.

Source: own

### C-122 Telling the consumer about expansion

With `hasSubtable`, a press of a row's expand button emits `rowExpansionChange` once, after the state changed (with `expandMode: 'single'` a press that also closes the open row emits for that row first, C-123), with `{ row, rowIndex, rowKey, expanded }`: the row, its index in `rows`, its identity in the expansion state (`rowKey`, else its index, C-26) and whether it is open now. The state stays the table's (C-26); the event tells, it does not ask, and nothing waits for the consumer. Nothing else emits it: the `isExpanded` seed, the pruning when `rows` change, `expandAll()` and `collapseAll()` (C-55), and with `virtual` a row that leaves the drawn window and unmounts its `subtable` content (C-83), whose state does not change. A row that cannot expand has no button (C-98) and emits nothing. Without `rowKey` the key is the row's index and every change of `rows` closes every row without an event (C-26), so a list kept from the events holds only until `rows` change. `useQueryTable` calls its `onRowExpansionChange` option the same way, once per `expansion.toggle` that opened or closed a row; the component's `rowExpansionChange` is that call. Without a listener nothing changes.

Source: own

### C-123 One row open at a time

With `hasSubtable` and `expandMode: 'single'` at most one row is open. A press of a closed row's expand button opens it and closes the open row, in one change of the expansion state; a press of the open row closes it. `rowExpansionChange` (C-122) is emitted for the row that closed, with `expanded: false`, and then for the row that opened, so a list kept from the events never holds two rows. The `isExpanded` seed (C-26) opens the first row of `rows`, in their order, that asks for it, and that row replaces the one that was open; when no row asks, the open row stays open if it is still in `rows`. `expandAll()` does nothing; `collapseAll()` closes the open row (C-55). Turning `expandMode` to `'single'` while several rows are open keeps the first of them in the order of `rows` and closes the others, and emits nothing. A row that leaves `rows` closes as in C-26 and no other row opens in its place. The button, `aria-expanded`, `data-expanded`, the `subtable` slot and the keys are those of C-26, and the DOM contract gains no entry. `useQueryTable` takes the same `expandMode` option. Defaults to `'multiple'`: with it expansion is the one of 3.18.

Source: own

### C-124 DataTable: the rows it draws

`DataTable`, from `@dolusoft/query-table/data-table`, draws `QueryTable` with the page that `useLocalQuery` (C-81) evaluates from its `rows`, its query (C-125), its dataset (C-126), `profile` (default `'tr-2'`) and `paginate` (default `true`), and with the total of that evaluation as `totalRows`. It takes the props, events, slots and exposed methods of `QueryTable`, with these differences: `rows` is every row of the source; `rowKey` is required and names a top-level field; `query` is optional (C-125); `totalRows`, `cursors`, `infinite` and `rowsUpdate` are not props; `profile`, `search`, `paginate` and `dataset` are new; the slot `error` is new. A prop, listener, class or attribute the consumer gives reaches `QueryTable` as given, under the name it was given (`data-testid`, `aria-label`), and one it leaves out is left out, so `QueryTable` applies its own default. `update:query` and `update:columns`, `.once` listeners included, are emitted by `DataTable` itself, once per user action. `rowsUpdate` is `'snapshot'` when the query (compared by value, as `sameQuery` does), the dataset object, `profile` or `paginate` changed since the page last drawn, and `'live'` when only the source changed, so the flash (C-94) marks rows that changed in the source and not rows a sort or a page moved. While the evaluator reports an error the body has no rows, `totalRows` is `0` and the empty row draws the `error` slot with `{ error }`, or the `empty` slot when there is no `error` slot. `paginate: false` draws every matching row and passes no `pagination` slot, so no pagination block is drawn. The exposed methods are those of `QueryTable` (C-33); `scrollToIndex` takes an index into the drawn rows. `DataTable` never filters, searches, sorts or pages on its own: the evaluator does, with the meaning of the profile (P1, C-76).

Source: own

### C-125 DataTable: the query it holds

With `query` given (`v-model:query`) the query is the consumer's, as with `QueryTable`: an `update:query` the consumer does not apply changes nothing (C-19). Without it `DataTable` holds the query. It starts at `{ page: 1, pageSize, sort: null, filters: [] }`, where `pageSize` is the first of `pagination.pageSizeOptions` or `10`, read again while the start query is held (options that arrive after the mount count), and each `update:query` replaces it with the query emitted. `update:query` is emitted in both cases, once per user action. The held query lives as long as the component and is written nowhere (P2). A `query` given later is used from then on and the held query is dropped; when `query` is taken away again, the held query starts again from the start query. The page is never corrected: a page past the end draws no rows (C-76).

Source: own

### C-126 DataTable: the dataset from the columns

Without `dataset`, `DataTable` builds one with `defineDataset`. `key` is `rowKey`. Each column of `columns`, hidden ones included, is a field named by its `field`, with the column type as C-39 reads it, `sortable` only while the table's `sortable` is on and the column's is not `false`, `filterable` only while the table's `filterable` is on and the column's is not `false`, and the default reader of the dotted path (C-30). The fields named in `search` are the fields of the global search. A second column with the same `field` adds nothing. An `ip` column is not a field, since the local profiles give it no meaning (C-118), so `DataTable` draws it with `sortable: false` and `filterable: false`: its header offers no sort and no filter. `update:columns` (C-68) gives such a column back with the consumer's own `sortable` and `filterable`, so the change never reaches the consumer's columns. A rule or a sort on it in a given `query` is `unsupported-field`. The dataset is built again only when `rowKey`, `search`, the table's `sortable` or `filterable`, or the `field`, type, `sortable` or `filterable` of a column changes; reordering, resizing, hiding or renaming a column keeps it. A `dataset` prop replaces the built one whole. A `rowKey` that is a dotted path or not a column of type `string` or `integer`, and a `search` field that is not a `string` column, throw a `TypeError`, as `defineDataset` does for a malformed definition.

Source: own

### C-127 DataTable: the DOM of QueryTable

For the same columns, the same page of rows, the same total and the same other props, `DataTable` renders the markup `QueryTable` renders, root included; an `ip` column is drawn as `QueryTable` draws it with `sortable: false` and `filterable: false` (C-126). It adds no element, class, attribute or inline style, and the DOM contract gains no entry.

Source: own

### C-128 Cell components: markup and DOM

`@dolusoft/query-table/cells` exports `CellStack`, `CellCopy`, `CellPreview`, `CellBadge`, `CellValue`, `CellActions` and `CellAction`: unstyled components for a `cell-<field>` slot of `QueryTable` or `DataTable`, or for any other place. Each draws only what its props and slots give it; none reads a row, holds table state or writes an inline style. `CellStack` draws `span.qt-cell-stack` holding `span.qt-cell-primary` and, when `secondary` or the `secondary` slot is given, `span.qt-cell-secondary`. `CellCopy` draws `span.qt-cell-copy` holding `code.qt-cell-copy-text` with the value and `button.qt-cell-copy-button` with an `svg.qt-cell-icon`. `CellPreview` draws `span.qt-cell-preview` holding `span.qt-cell-preview-text` with the text and `button.qt-cell-preview-button` with an `svg.qt-cell-icon`. `CellBadge` draws `span.qt-cell-badge` with its text or default slot and `data-tone`: `neutral` by default, `info`, `success`, `warning` or `danger`, what the status means and not how it looks. `CellValue` draws the value as C-30 draws a cell (the value as a string, escaped, whole), or, when the value is `null`, `undefined` or `''`, `span.qt-cell-empty` with the empty-value label (C-129); it takes no attributes, so its markup is the same for every row. The table's own cells keep C-30 and C-82. `CellActions` draws `span.qt-cell-actions` around its slot; `CellAction` draws `button.qt-cell-action` with `type="button"`, `data-kind` (`default` by default, `primary` or `danger`) and its slot, and passes its attributes and listeners to the button. Every class and attribute named here is in the DOM contract. The default entry, `/local` and `/data-table` do not import the cell components (ADR 0022).

Source: own

### C-129 Cell components: events and labels

A press of the button of `CellCopy` emits `copy` with the value as a string, and a press of the button of `CellPreview` emits `preview` with the text as a string. Neither writes the clipboard, opens anything or stops the click: it bubbles from the cell as any control in a cell slot does (C-27). The name (`aria-label` and `title`) of the copy button is `labels.copyValue(value)` and of the preview button `labels.previewValue(text)`, and the text of an empty `CellValue` is `labels.emptyValue`. Inside a `QueryTable` or a `DataTable` these come from that table's `labels` and follow it when it changes, and an entry left out or given as `undefined` is the default; outside one they are the English defaults (`` `Copy ${value}` ``, `` `Preview ${value}` `` and `'-'`). The three entries are optional in `TableLabels`, so a complete `TableLabels` of 3.19 still type-checks. No cell component takes a prop for these texts.

Source: own

### C-130 Rows that cannot be selected

With `selection` and `rowSelectable`, a row for which `rowSelectable(row, index)` (its index in `rows`) returns `false` cannot be selected: its `qt-select-row` checkbox is `disabled`, and checked when the row's key is in `selection`, so the row shows both that it is left out and whether it is selected. The header checkbox (C-64) works on the rows given that can be selected: it is checked when every one of them is selected and there is one, indeterminate when some are, and selecting or deselecting with it adds or removes only their keys. A key of a row that cannot be selected stays in `selection` as given: the table never adds it and never drops it, whatever the user does on the other rows (C-59). While no row given can be selected, an empty page too, the header checkbox is `disabled`. This holds for a pinned row (C-74), in a virtual body (C-83) and with infinite scroll, where the rows given are every row loaded (C-88). Without `rowSelectable` every row can be selected and the markup is the one of 3.20; without `selection` the function is not called. In the composable, `selection.canSelect(row, index)` answers the same question, `selection.toggle` does nothing for such a row, `selection.canToggleAll` says whether the header checkbox can be used, and TanStack's `getCanSelect` gives the answer of `canSelect`. The DOM contract gains no entry: `disabled` is plain HTML (C-41).

Source: tanstack, own

### C-131 Icon slots

The table draws its icons as inline `svg`, and a slot named after each one replaces it: `icon-sort` the icon of a sort button (`svg.qt-sort-icon`), with `{ direction }`, `'asc'`, `'desc'` or `false` while the column is not sorted; `icon-filter` the funnel of the filter button a `filter-menu` slot receives as `trigger` (C-34), with `{ filled }`, `true` while the column has a rule; `icon-clear-all` the cross of the clear-all button (C-22); `icon-reorder` the grip of a column's or a row's reorder handle (C-73, C-133); `icon-expand` the chevron of a row's expand button (C-26), with `{ expanded }`; `icon-right-panel` the plus sign of a row's right panel button; `icon-copy` and `icon-preview` the icons of the buttons of `CellCopy` and `CellPreview` (C-128) inside that table, which read them from the table they sit in as they read their labels (C-129); outside a table they draw their own. A slot replaces the `svg` only: the button keeps its element, class, attributes, listeners and the name `labels` gives it (C-44), so what the slot draws is decoration and carries no name. A slot given or removed after the table is mounted replaces the icons or brings the built-in ones back. Without these slots the markup is the one of 3.20. `DataTable` passes them on (C-124). The DOM contract gains no entry.

Source: own

### C-132 Growing columns

A visible column whose `grow` is a finite number above `0` grows (ADR 0024). In a container wider than the table its room goes to the growing columns. The container is the table's parent (with `scrollBody` the header's wrapper, C-101), measured inside its scrollbar and padding; the room is its width minus the table's width with every column at its declared width and every growing column at its base: its `width`, a width the user gave it included, else its automatic width (C-100), else its minimum width as a resize clamps it (C-49). The room is divided by the weights in whole pixels, the pixels of the rounding going to the last growing column in drawing order; a column stops at its `maxWidth` and the others divide what it leaves, and when every growing column is at its `maxWidth` the rest is not given out. Each growing column is drawn at its base plus its share as its header cell's inline `width` (C-31), so the table is as wide as its container and the columns that do not grow and the utility columns keep their width. Without room there are no shares. The shares are never emitted and never written to `columns`, and the slot props carry the column as given (P2). While a visible column that does not grow has neither a `width` nor an automatic width there are no shares, and a development build warns once. The table reads its width at the bases in one synchronous read (C-31) after the drawn columns change (their fields, widths, weights, limits and automatic widths, and the utility columns) and once it is displayed; a change of the container's width only divides the room again. With `header: false` there are no shares (C-121). A drag on a resize handle (C-49) draws the dragged column at the width the pointer gives and divides the room again among the other growing columns while the pointer moves; on release a column that does not grow emits that width, and a growing column emits the base that keeps it there once the room is divided again with it growing (the amendment of ADR 0024), so a single growing column narrowed below the room fills it again. The arrow keys step the drawn width and emit the same way; autofit (C-50) emits the content's width as the base. `DataTable` passes `columns` on (C-124).

Source: own

### C-133 Row reorder handle

With `rowReorderable` and `rowKey` the table draws a utility column before the other utility columns (C-46): in every data row that is not pinned (C-74) it holds a `button.qt-row-reorder-handle` (`type="button"`), named by `labels.moveRow` and carrying `aria-keyshortcuts="ArrowUp ArrowDown Home End"`; a pinned row's cell is empty, and so is the column's header cell unless it holds the clear-all button (C-22, C-45). Without `rowKey` the prop is ignored and a development build warns once: an index is not a row identity across pages. A handle moves its row among the rows that are not pinned, in the order of `rows`; group rows (C-103) and subtable rows are not targets. Pressing the primary button on it focuses it and captures the pointer; while it moves, the dragged row carries `data-dragging` and the row under the pointer, at the place the handle was pressed, carries `data-drop` (`before` or `after`, by the half the pointer is over; over a row's subtable row, `after` on that row). Nothing is emitted and nothing is moved in the DOM during the drag. Releasing emits one `rowReorder` with `row`, `rowIndex` (its index in `rows`), `rowKey`, `target` (the key of the row under the pointer) and `place`; a release over no such row, or where the order stays, emits nothing, and so does one whose row or target left `rows` during the drag. Escape, a `pointercancel` or a lost pointer capture ends the drag without an event and drops the attributes; with `virtual` a dragged row that leaves the window does not end it. On a focused handle, ArrowUp and ArrowDown move the row one position, Home and End to the first and the last of those rows; each key is one `rowReorder`, and a key at the edge does nothing. The four keys are the handle's: their default is prevented, so the container does not scroll and the row navigation does not move (C-109). A key held with Alt, Ctrl or Meta is left to the browser. When the consumer writes back the order a key asked for, the focus returns to the handle of the same row while the focus is on no element, with `virtual` once the row is drawn (the window scrolls to it as `scrollToIndex` does, C-87); a click anywhere or the focus moved to another element ends that. The first order written back after the key also shows the row whole in its scroll container, as a key of the row navigation does (C-110). The table moves no row and keeps no order (P2): without a write-back the row stays where it was. The table draws no live region: announcing the new position is the consumer's, from `rowReorder`. Nothing on the handle emits `update:query`. `DataTable` passes the prop and the event on (C-124); `rowIndex` is then the index in the rows it draws. Without `rowReorderable` the body draws nothing for it: its markup is the one of 3.21 (C-108).

Source: own

### C-134 Row attributes

With `rowAttributes` the table calls it with each drawn row and its index in `rows`, and writes what it returns on that row's `tr` (a pinned row included, C-74, and a row of a virtual body when it is drawn, C-83). Only names that start with `data-` or `aria-` are written: a `class`, a `style`, an `id`, a `role` or a listener is dropped, since the table takes no class or style per row (P5). `undefined` writes no attribute, and `null` or `undefined` in place of the object writes none at all. An attribute the table can write on a data row itself (`data-row-index`, `aria-rowindex`, `data-pinned-row`, `data-row-kind`, `data-expanded`, `data-selected`, `data-flash`, `data-dragging`, `data-drop`) is always the table's, also while the table does not write it. The attributes are compared by value: an equal answer draws no row again (C-106). The details row (C-135) and the subtable row of a record do not carry them, so an attribute that names a record names one row. The names are the consumer's: they are not in the DOM contract, and a skin made for the table does not select them. Without `rowAttributes` the markup is the one of 3.27.

Source: own

### C-135 Details row

With a `details-<field>` slot of a drawn column every data row is followed by one `tr.qt-details-row`, always open, before its subtable row. It has one empty `td` per utility column and one `td` per drawn column in drawing order, with the `data-field`, `data-type` and pinning attributes of the column's cell; a column with the slot shows it, the others are empty. The slot receives what `cell-<field>` receives (C-27), and is called again only when its record's values change or something it read changes (C-106, C-107). A column with `spanDetails` has one cell over both rows (`rowspan="2"`), and none in the details row. The details row carries `data-selected`, `data-expanded`, `data-row-kind` and `data-pinned-row` of its record, so a skin can paint the two as one, and no `data-row-index`: it is not a row of `rows`. So row navigation passes over it (C-109), `cellContextMenu` is not emitted for it (C-28), a row dropped on it goes after its record (C-133), and it does not count for column widths (C-99). With `virtual` it is part of the item of its row (C-83): it is measured with it, `virtual.rowHeight` is the height of the whole item, and `aria-rowcount` and `aria-rowindex` count it as they count a subtable row (C-86). `DataTable` passes the slots on (C-124). Without a `details-<field>` slot of a drawn column there is no details row, `spanDetails` does nothing and the markup is the one of 3.27.

Source: own
