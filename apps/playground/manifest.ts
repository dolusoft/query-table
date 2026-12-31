// Which playground page shows which part of the public contract. Every prop,
// event, slot, exposed member and public type of contract/api.json and every behavior rule
// of contract/rules.md must appear on at least one page;
// playground/manifest.spec.ts fails otherwise. Each page lists the members
// in its API panel and the rules under "Covered rules".

export interface PageApi {
  props?: string[]
  emits?: string[]
  slots?: string[]
  exposed?: string[]
  /** Functions exported from the default and opt-in local entries. */
  functions?: string[]
  /** Components of the opt-in entries (`DataTable`). */
  components?: string[]
  /** Exported types of src/contract.ts. */
  types?: string[]
}

export interface PlaygroundPage {
  /** Route path segment, also the page id. */
  id: string
  title: string
  /** Short sidebar label; page, search and pager titles stay descriptive. */
  navTitle?: string
  summary: string
  /** File name in apps/playground/examples, without `.vue`. */
  example: string
  api: PageApi
  rules: string[]
}

export const pages: PlaygroundPage[] = [
  {
    id: 'overview',
    title: 'Overview',
    summary:
      'A server-backed list with sorting, filters and paging. The page owns the query; a fake server answers each change.',
    example: 'Overview',
    api: {
      props: [
        'query',
        'columns',
        'rows',
        'totalRows',
        'sortable',
        'filterable',
        'pagination',
        'rowKey'
      ],
      emits: ['update:query'],
      slots: ['toolbar', 'filter-menu', 'empty', 'pagination'],
      types: ['TableProps', 'TableEmits', 'TableSlots', 'Column', 'TableQuery']
    },
    rules: [
      'C-01',
      'C-02',
      'C-03',
      'C-30',
      'C-31',
      'C-32',
      'C-39',
      'C-40',
      'C-41',
      'C-82'
    ]
  },
  {
    id: 'local-query',
    title: 'Local query',
    summary:
      'All rows in memory: opt-in tr-1 filtering, search, sorting and paging, with an unpaged print view.',
    example: 'LocalQuery',
    api: { functions: ['useLocalQuery'] },
    rules: ['C-75', 'C-76', 'C-77', 'C-78', 'C-79', 'C-80', 'C-81']
  },
  {
    id: 'data-table',
    title: 'DataTable',
    summary:
      'Every row in the page, no query to wire: DataTable builds the dataset from the columns, holds the query and draws the DOM of QueryTable, here with a search, a filter menu, an accordion and a print view.',
    example: 'DataTable',
    api: {
      components: ['DataTable'],
      types: [
        'DataTableProps',
        'DataTableEmits',
        'DataTableSlots',
        'DataTableOmittedProp',
        'ErrorSlotProps'
      ]
    },
    rules: ['C-124', 'C-125', 'C-126', 'C-127']
  },
  {
    id: 'data-table-variations',
    title: 'DataTable variations',
    navTitle: 'Variations',
    summary:
      'The forms a table of rows already in the page takes, one select per axis: paging, expanding rows, selection, sort and filter, columns, rows, header, state and texts. Each is a prop or a slot, and QueryTable with useLocalQuery draws the same table.',
    example: 'DataTableVariations',
    // Each prop of a variation has its own page; listing them here too would
    // put this page first in the search for every one of them.
    api: { components: ['DataTable'], functions: ['useLocalQuery'] },
    rules: ['C-124', 'C-127']
  },
  {
    id: 'cell-components',
    title: 'Cell components',
    navTitle: 'Cells',
    summary:
      'Unstyled components for what a cell draws: two lines, a value to copy, a text to preview, a status badge, an empty value and the row actions, each with qt-cell-* hooks for the skin and its texts from the table labels.',
    example: 'CellComponents',
    api: {
      components: [
        'CellStack',
        'CellCopy',
        'CellPreview',
        'CellBadge',
        'CellValue',
        'CellActions',
        'CellAction'
      ],
      types: [
        'CellBadgeTone',
        'CellActionKind',
        'CellStackProps',
        'CellCopyProps',
        'CellPreviewProps',
        'CellBadgeProps',
        'CellValueProps',
        'CellActionProps'
      ]
    },
    rules: ['C-128', 'C-129']
  },
  {
    id: 'filtering',
    title: 'Filtering',
    summary:
      'One column per filter type (string, integer, number, date, bool), operator shortcuts, the condition menu, outside changes and a hidden column.',
    example: 'Filtering',
    api: {
      props: ['filterable', 'filterDebounce', 'columns', 'hasRightPanel'],
      slots: ['filter-menu', 'filter-datetime'],
      types: [
        'ColumnType',
        'FilterCondition',
        'FilterValue',
        'FilterRule',
        'FilterMenuSlotProps',
        'FilterConditionOption',
        'FilterDatetimeSlotProps'
      ]
    },
    rules: [
      'C-09',
      'C-10',
      'C-11',
      'C-12',
      'C-15',
      'C-16',
      'C-17',
      'C-18',
      'C-20',
      'C-21',
      'C-22',
      'C-29',
      'C-34',
      'C-35',
      'C-42',
      'C-43',
      'C-117'
    ]
  },
  {
    id: 'sorting',
    title: 'Sorting',
    summary:
      'Header clicks cycle ascending, descending, none; the filter menu sets a direction; a column can opt out with `sortable: false`.',
    example: 'Sorting',
    api: {
      props: ['sortable', 'columns'],
      emits: ['update:query'],
      slots: ['filter-menu'],
      types: ['SortState', 'SortDirection']
    },
    rules: ['C-04', 'C-07', 'C-08']
  },
  {
    id: 'pagination',
    title: 'Pagination',
    summary:
      'The paging controls live in the `pagination` slot. The total can be known or unknown.',
    example: 'Pagination',
    api: {
      props: ['totalRows', 'pagination'],
      slots: ['pagination'],
      types: ['PaginationOptions', 'PaginationSlotProps']
    },
    rules: ['C-05', 'C-06', 'C-23', 'C-25']
  },
  {
    id: 'row-expansion',
    title: 'Row expansion & nested table',
    navTitle: 'Row expansion',
    summary:
      "Expandable rows with a nested table in the `subtable` slot, kept by `rowKey`; `collapseAll()` closes them. `rowExpansionChange` tells the page about each press of an expand button, so it keeps the list of open rows itself. `expandMode: 'single'` makes it an accordion.",
    example: 'RowExpansion',
    api: {
      props: ['hasSubtable', 'rowKey', 'expandMode'],
      emits: ['rowExpansionChange'],
      slots: ['subtable'],
      exposed: ['collapseAll'],
      types: [
        'SubtableSlotProps',
        'QueryTableExpose',
        'RowExpansionPayload',
        'ExpandMode'
      ]
    },
    rules: ['C-26', 'C-122', 'C-123']
  },
  {
    id: 'row-kind',
    title: 'Row kinds & rows that cannot expand',
    navTitle: 'Row kinds',
    summary:
      'A grouped report with an "Others" row: `rowKind` writes `data-row-kind` on a row so the page CSS gives it its look, and `rowExpandable` keeps it closed, with no expand button.',
    example: 'RowKind',
    api: {
      props: ['rowKind', 'rowExpandable', 'hasSubtable']
    },
    rules: ['C-97', 'C-98']
  },
  {
    id: 'row-pinning',
    title: 'Row pinning',
    summary:
      'Pin rows to the top or the bottom of the page from a cell slot (`pinRow`). The page owns the map of pinned keys with `v-model:rowPinning`; keys of other pages stay in it, and showing a pinned row on every page is the page adding it to `rows`.',
    example: 'RowPinning',
    api: {
      props: ['rowPinning', 'rowKey'],
      emits: ['update:rowPinning'],
      slots: ['cell-<field>'],
      types: ['RowPinning', 'CellSlotProps']
    },
    rules: ['C-72', 'C-74']
  },
  {
    id: 'virtual-scroll',
    title: 'Virtual scroll',
    summary:
      'Thousands of rows in one scroll box: `virtual` draws the rows in view and `overscan` more between two spacer rows, measures their heights, keeps the focused row drawn and prints every row. `scrollToIndex` brings any row into view.',
    example: 'VirtualScroll',
    api: {
      props: ['virtual', 'rowKey', 'hasSubtable'],
      exposed: ['scrollToIndex'],
      slots: ['subtable'],
      types: ['VirtualOptions', 'ScrollToIndexOptions', 'QueryTableExpose']
    },
    rules: ['C-83', 'C-84', 'C-85', 'C-86', 'C-87', 'C-91', 'C-119']
  },
  {
    id: 'scroll-body',
    title: 'Scrolling body',
    summary:
      '`scrollBody` draws the header, the body and the footer as three tables, so the body scrolls under a header that stays outside it and the vertical scrollbar starts below the header. The columns keep the header widths and the three scroll sideways together; pinning, resizing and `virtual` work as in one table.',
    example: 'ScrollBody',
    api: {
      props: ['scrollBody']
    },
    rules: ['C-101', 'C-102']
  },
  {
    id: 'grouped-rows',
    title: 'Grouped rows',
    summary:
      'A live task monitor grouped by category: `groupBy` draws a group row above each run of one key, with the `group` slot for its name and count. The group rows are not rows: the selection, the indexes and `scrollToIndex` count tasks only. With `virtual` the group row of the top group stays drawn, so the page CSS can make it sticky.',
    example: 'GroupedRows',
    api: {
      props: ['groupBy', 'virtual', 'flash', 'rowsUpdate', 'selection'],
      slots: ['group'],
      exposed: ['scrollToIndex'],
      types: ['GroupSlotProps', 'VirtualOptions']
    },
    rules: ['C-103', 'C-104', 'C-105']
  },
  {
    id: 'headerless-list',
    title: 'Without a header',
    summary:
      'A message list grouped by day that needs no column titles: `header: false` draws no `thead`, so the sticky group row is the only heading. The sort and filters of the query still apply; pinning, `scrollBody` and `autoWidth` are off, a column width goes on a `col`, and with `virtual` the row count has no header row.',
    example: 'HeaderlessList',
    api: {
      props: ['header']
    },
    rules: ['C-121']
  },
  {
    id: 'infinite-scroll',
    title: 'Infinite scroll',
    summary:
      'The next page is asked for when the end of the rows comes near; the page appends it. A sort or a filter starts the list over, and the `load-more` row offers a retry after an error.',
    example: 'InfiniteScroll',
    api: {
      props: ['infinite', 'virtual', 'loading'],
      exposed: ['loadMore'],
      slots: ['load-more', 'loading'],
      types: ['InfiniteOptions', 'LoadMoreSlotProps']
    },
    rules: ['C-86', 'C-88', 'C-89', 'C-90', 'C-91']
  },
  {
    id: 'change-flash',
    title: 'Change flash',
    summary:
      'With `flash` the table compares each new `rows` with the one before and marks a new row and a changed cell with `data-flash` while the query stays the same; the skin draws it for `--qt-flash-duration`. A sort, a filter or an answer never flashes, `rowsUpdate` tells an answer from a live change exactly, and a row that scrolls back into view flashes for the time it has left.',
    example: 'ChangeFlash',
    api: {
      props: ['flash', 'rowsUpdate', 'rowKey', 'virtual', 'rowPinning'],
      types: ['FlashOptions', 'RowsUpdate']
    },
    rules: ['C-92', 'C-93', 'C-94', 'C-95']
  },
  {
    id: 'row-rendering',
    title: 'Live rows',
    summary:
      'Every data row is a component of its own: a row is drawn again only when its row object, its own state or something every row draws changes. Keep unchanged rows by reference and give a changed row a new object; the reactive reads of a cell slot belong to its row, so a clock redraws only the rows whose slot reads it.',
    example: 'RowRendering',
    api: {
      props: ['rowKey', 'flash', 'rowsUpdate', 'groupBy', 'virtual']
    },
    rules: ['C-106', 'C-107', 'C-108']
  },
  {
    id: 'row-navigation',
    title: 'Row navigation',
    summary:
      'With `rowNavigation` ↑ and ↓ move the focus to the previous and next row, Home and End to the first and last, passing over group rows and the rows `skip` names. The focus lands on the focus target of the row; with `virtual` a row out of view is drawn first and focused by its key, and it is shown whole below a sticky header. Each move emits `rowFocus`.',
    example: 'RowNavigation',
    api: {
      props: ['rowNavigation', 'virtual', 'groupBy', 'rowKind'],
      emits: ['rowFocus'],
      types: ['RowNavigationOptions', 'RowFocusPayload']
    },
    rules: ['C-109', 'C-110', 'C-111']
  },
  {
    id: 'footer-rows',
    title: 'Footer rows',
    summary:
      'Totals rows in a `tfoot`; the server computes them over every matching row.',
    example: 'FooterRows',
    api: { props: ['footerRows'], types: ['FooterRow'] },
    rules: ['C-37', 'C-47']
  },
  {
    id: 'column-pinning',
    title: 'Column pinning',
    summary:
      "Columns with `pinned: 'left'` are drawn first and carry `data-pinned` and the measured `--qt-pin-left` offset; columns with `pinned: 'right'` are drawn last and carry `data-pinned=\"right\"` and `--qt-pin-right`. The skin makes both sticky while the table scrolls sideways.",
    example: 'ColumnPinning',
    api: { props: ['columns', 'hasSubtable'], types: ['Column'] },
    rules: ['C-31', 'C-32', 'C-46', 'C-47', 'C-71', 'C-72']
  },
  {
    id: 'column-layout',
    title: 'Column layout',
    summary:
      'Hide, show, move and pin columns; drag a header handle or press the arrow keys on it to reorder. The table emits a new `columns` array with `update:columns`; the page writes it back with `v-model:columns` and announces the new position itself.',
    example: 'ColumnLayout',
    api: {
      props: ['columns', 'reorderable', 'labels'],
      emits: ['update:columns'],
      slots: ['header-<field>', 'filter-menu'],
      types: [
        'ColumnControl',
        'ColumnChangeReason',
        'HeaderSlotProps',
        'FilterMenuSlotProps'
      ]
    },
    rules: ['C-67', 'C-68', 'C-69', 'C-70', 'C-72', 'C-73']
  },
  {
    id: 'column-resizing',
    title: 'Column resizing',
    summary:
      'A resize handle per header: drag, arrow keys or autofit emit `columnResize`; the page stores the widths and writes them back to `Column.width`. `measureColumnWidths()` fits every column at once.',
    example: 'ColumnResizing',
    api: {
      props: ['resizable', 'columns', 'labels'],
      emits: ['columnResize'],
      exposed: ['measureColumnWidths'],
      types: ['ColumnResizePayload']
    },
    rules: ['C-48', 'C-49', 'C-50', 'C-99']
  },
  {
    id: 'column-auto-width',
    title: 'Automatic column widths',
    navTitle: 'Automatic widths',
    summary:
      '`autoWidth` draws every column without a width at the width its content needs, measured after each page arrives and never written back. Within one query the widths only grow; `autoWidthMax` caps a long text column.',
    example: 'ColumnAutoWidth',
    api: {
      props: ['autoWidth', 'autoWidthMax']
    },
    rules: ['C-100']
  },
  {
    id: 'growing-columns',
    title: 'Growing columns',
    navTitle: 'Growing columns',
    summary:
      '`Column.grow` sends the room of a wide container to the columns you name, by weight, on top of their width; the short columns and the expand column keep theirs. A dragged growing column stays where it is left.',
    example: 'GrowingColumns',
    api: { types: ['Column'] },
    rules: ['C-132']
  },
  {
    id: 'header-slot',
    title: 'Header slot',
    summary:
      '`header-<field>` replaces the label of one header; the cell, its sort state, the filter row and the resize handle stay.',
    example: 'HeaderSlot',
    api: { slots: ['header-<field>'], types: ['HeaderSlotProps'] },
    rules: ['C-51']
  },
  {
    id: 'icon-slots',
    title: 'Icon slots',
    navTitle: 'Icons',
    summary:
      'The table’s icons from your own set: one `icon-*` slot per icon replaces the built-in svg and nothing else. Sort, filter, clear-all, reorder, expand and right panel, and the icons of `CellCopy` and `CellPreview`, here from lucide.',
    example: 'IconSlots',
    api: {
      slots: [
        'icon-sort',
        'icon-filter',
        'icon-clear-all',
        'icon-reorder',
        'icon-expand',
        'icon-right-panel',
        'icon-copy',
        'icon-preview'
      ]
    },
    rules: ['C-131']
  },
  {
    id: 'header-context-menu',
    title: 'Header context menu',
    summary:
      'Right-click a data-column header to receive `headerContextMenu`; the filter row and utility headers keep the browser menu.',
    example: 'HeaderContextMenu',
    api: {
      emits: ['headerContextMenu'],
      types: ['HeaderContextMenuPayload']
    },
    rules: ['C-96']
  },
  {
    id: 'custom-cells',
    title: 'Slots & custom cells',
    summary:
      'Cell slots with a checkbox, a link and a badge; the context menu and right-panel events.',
    example: 'CustomCells',
    api: {
      props: ['hasRightPanel'],
      emits: ['cellContextMenu', 'rowRightPanelClick'],
      slots: ['cell-<field>'],
      types: ['CellSlotProps', 'CellContextMenuPayload']
    },
    rules: ['C-27', 'C-28', 'C-36']
  },
  {
    id: 'row-media',
    title: 'Logos & icons in rows',
    summary:
      'A logo, a picture or an icon at the start of each row, in the `cell-<field>` slot next to a `CellStack`. The page sets the size (40 × 40 here) and the shape in its own CSS; a row without media gets a default icon in the same box. The same slot draws the table and, with `header: false`, a list.',
    example: 'RowMedia',
    api: {
      props: ['header'],
      slots: ['cell-<field>'],
      components: ['DataTable', 'CellStack']
    },
    rules: ['C-121', 'C-128']
  },
  {
    id: 'empty-state',
    title: 'Empty state',
    summary:
      'The `empty` slot shows when there are no rows and the table is not loading, whatever the total says.',
    example: 'EmptyState',
    api: { props: ['rows', 'totalRows'], slots: ['empty'] },
    rules: ['C-24', 'C-38']
  },
  {
    id: 'loading-state',
    title: 'Loading state',
    summary:
      'A slow fake server: while it answers, `loading` keeps the rows on screen, marks the root `data-loading` and `aria-busy`, and the `loading` slot is drawn over the body by the skin.',
    example: 'LoadingState',
    api: { props: ['loading', 'rows'], slots: ['loading', 'empty'] },
    rules: ['C-38', 'C-52']
  },
  {
    id: 'loading-skeleton',
    title: 'Loading & skeleton',
    summary:
      'Skeleton rows for a first load, dimmed rows for a refetch, and a switch that keeps `loading` on to look at them.',
    example: 'LoadingSkeleton',
    api: {
      props: ['loading', 'rows', 'rowKey'],
      slots: ['loading', 'empty']
    },
    rules: ['C-38', 'C-52']
  },
  {
    id: 'programmatic-control',
    title: 'Programmatic control',
    summary:
      'Methods on the template ref: `focusFilter(field)` puts the caret in a filter, `expandAll()` and `collapseAll()` open and close the rows given.',
    example: 'ProgrammaticControl',
    api: {
      props: ['hasSubtable', 'rowKey', 'filterable'],
      exposed: ['focusFilter', 'expandAll', 'collapseAll'],
      types: ['QueryTableExpose']
    },
    rules: ['C-26', 'C-33', 'C-54', 'C-55']
  },
  {
    id: 'filter-parser',
    title: 'Filter parser',
    summary:
      '`parseFilterInput(text, column)` returns the rules the table would emit for a typed text, without a table: the same shortcuts and the same coercion per column type.',
    example: 'FilterParser',
    api: {
      functions: ['parseFilterInput'],
      types: ['FilterRule', 'FilterCondition', 'Column', 'ColumnType']
    },
    rules: ['C-15', 'C-16', 'C-53', 'C-118']
  },
  {
    id: 'nulls-and-ranges',
    title: 'No value and ranges',
    summary:
      'A column that lists `IsNull`, `IsNotNull` and `Between` in `filterConditions` offers them (a bool column in its select): a condition without a value applies when it is picked, `Between` draws a lower and an upper input and emits one rule once both read. `useLocalQuery` evaluates them with the profile `tr-2`.',
    example: 'NullsAndRanges',
    api: {
      props: ['columns', 'labels'],
      slots: ['filter-menu', 'filter-datetime'],
      types: [
        'FilterRule',
        'ValueFilterRule',
        'RangeFilterRule',
        'NoValueFilterRule',
        'ValueCondition',
        'RangeCondition',
        'NoValueCondition',
        'FilterBound',
        'FilterDatetimeSlotProps'
      ]
    },
    rules: ['C-112', 'C-113', 'C-114', 'C-115', 'C-116', 'C-120']
  },
  {
    id: 'query-model',
    title: 'Query v-model',
    summary:
      'Every `update:query` with its reason, live. Ignore updates, flush pending filters, or reset the query from outside.',
    example: 'QueryModel',
    api: {
      props: ['query', 'filterDebounce'],
      emits: ['update:query'],
      exposed: ['flushPendingFilters'],
      types: ['TableQuery', 'QueryChangeReason', 'QueryTableExpose']
    },
    rules: ['C-01', 'C-02', 'C-04', 'C-13', 'C-14', 'C-19', 'C-33']
  },
  {
    id: 'search-selection-cursors',
    title: 'Search, selection & cursor paging',
    navTitle: 'Search & selection',
    summary:
      'A cursor-paged query (`cursor` key) with the server’s `cursors` passed back, a toolbar search applied after `searchDebounce`, and a checkbox column bound to `v-model:selection`.',
    example: 'SearchSelectionCursors',
    api: {
      props: ['cursors', 'searchDebounce', 'selection', 'query'],
      emits: ['update:selection', 'update:query'],
      slots: ['toolbar', 'pagination'],
      types: [
        'CursorQuery',
        'CursorRequest',
        'PageCursors',
        'Query',
        'RowSelection',
        'ToolbarSlotProps',
        'PaginationSlotProps'
      ]
    },
    rules: ['C-56', 'C-57', 'C-58', 'C-59', 'C-63', 'C-64', 'C-65', 'C-66']
  },
  {
    id: 'row-selectable',
    title: 'Rows that cannot be selected',
    navTitle: 'Locked rows',
    summary:
      'Administrators with locked accounts: `rowSelectable` gives a locked row a disabled checkbox and select all skips it. Locking a selected account keeps its key in the selection, so the bulk action leaves locked rows out itself.',
    example: 'RowSelectable',
    api: { props: ['rowSelectable'] },
    rules: ['C-130']
  },
  {
    id: 'details-row',
    title: 'Details row and row attributes',
    navTitle: 'Details row',
    summary:
      'Log sources with a second line: a `details-<field>` slot draws a row under every record whose cells follow the columns, and `spanDetails` lets the status cover both. `rowAttributes` writes the record’s key as `data-row-key` and marks the one open in the side panel, which the page’s CSS reads.',
    example: 'DetailsRow',
    api: {
      props: ['rowAttributes'],
      slots: ['details-<field>'],
      types: ['RowAttributes']
    },
    rules: ['C-134', 'C-135']
  },
  {
    id: 'row-reorder',
    title: 'Reordering rows',
    navTitle: 'Row order',
    summary:
      'NTP servers tried in order: `rowReorderable` draws a handle on every row. Dragging it, or ↑ ↓ Home End on it, emits `rowReorder` with the row’s key and the key of the row it goes next to; the page puts the row there and numbers the order again. Sorted by the server name, the page turns the handles off.',
    example: 'RowReorder',
    api: {
      props: ['rowReorderable'],
      emits: ['rowReorder'],
      types: ['RowReorderPayload']
    },
    rules: ['C-133']
  },
  {
    id: 'tanstack-path',
    title: 'TanStack path',
    summary:
      'No `QueryTable`: shadcn-vue’s Table drawn from `useTable` with `serverQueryFeature` and `filterInputFeature`. The plugins own the query handlers; the markup is the page’s. `useQueryTable()` is the step between: the same state without the markup.',
    example: 'TanstackPath',
    api: {
      functions: ['useQueryTable'],
      types: ['Query', 'QueryChangeReason']
    },
    rules: ['C-60', 'C-61', 'C-62']
  },
  {
    id: 'labels',
    title: 'Labels & accessibility',
    summary:
      'Every text the table writes comes from `labels`. Header cells are column headers, and a sort button without a title is named by its field. The toolbar clears the filters in a table without utility columns.',
    example: 'Labels',
    api: {
      props: ['labels', 'filterable', 'sortable'],
      slots: ['toolbar'],
      types: ['TableLabels', 'ToolbarSlotProps']
    },
    rules: ['C-22', 'C-44', 'C-45']
  }
]
