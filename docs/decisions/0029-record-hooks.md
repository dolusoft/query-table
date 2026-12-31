# 0029 Attributes of a row, and a details row (3.28)

Status: Accepted (2026-12-31) by Enes, [query-table#313](https://github.com/dolusoft/query-table/issues/313) for [frontendx#5669](https://github.com/dolusoft/frontendx/issues/5669). Follows the extension order of P10; no principle changes. The fence of [ADR 0005](0005-composable-and-component.md) and [ADR 0021](0021-data-table.md) stays as it is.

## Context

frontendx draws 36 pages and panels with `AppDataTable`, a table of its own next to `QueryTable`. The plan is one engine: `AppDataTable` keeps its props, slots and events, and draws a `QueryTable` inside. The migration guide lists what has no counterpart. Two of those stop the change:

- **Nothing of the consumer reaches the `tr`.** The product finds a record by an attribute of its row: the terminal, the board agent and the end-to-end tests read `data-row-key`, and the row that is open in the side panel is marked. `rowKind` (C-97) writes one attribute, `data-row-kind`, and holds one value.
- **One `tr` per record.** Three pages (sources, pending sessions, administrators) show secondary fields in a second row under each record, always open, each field under a column of the table. `subtable` is one cell over every column and comes with an expand button.

`useQueryTable()` would answer both, and the fence forbids it in frontendx for a good reason: two ways to draw a table in one product.

## Decision

### 1. `rowAttributes`

```ts
rowAttributes?: (row: T, index: number) => Record<`data-${string}` | `aria-${string}`, string | number | undefined> | undefined
```

- Written on the data `tr`, and only there. `undefined` writes no attribute.
- Only `data-*` and `aria-*` names. `class` and `style` are not taken: the table has no styling props (P5), and CSS selects a data attribute as well as a class.
- An attribute the table writes itself (`contract/dom.ts`) wins over the consumer's.
- The names are the consumer's. They are not part of the DOM contract (P6), and a skin cannot rely on them.
- Compared by value for each row, so an equal answer draws no row again (C-106).

### 2. A details row: `details-<field>`

- With at least one `details-<field>` slot, each data row is followed by a `tr.qt-details-row`. It has one `td` per utility and per column, in the columns' order; the cell of a column with the slot draws it, the others are empty.
- `Column.spanDetails: true` lets the column's cell cover both rows (`rowspan="2"`). The details row then has no cell for it.
- The slot receives what `cell-<field>` receives (C-27).
- The row carries `data-selected`, `data-expanded` and `data-row-kind` of its record, so a skin can paint the two as one. It carries neither `data-row-index` nor `rowAttributes`: a record has one row that identifies it.
- Row navigation, row reorder and `scrollToIndex` go by the data row. With `virtual`, the height of a record includes its details row, and `aria-rowcount` and `aria-rowindex` count it, as they count the row of `subtable` (C-86).

## Not in this record

- **Open rows the consumer owns.** Decided against in [#97](https://github.com/dolusoft/query-table/issues/97): expansion is short-lived state of the table. A consumer that keeps rows open across pages, or opens one from outside, keeps the keys from `rowExpansionChange` (C-122) and gives them back as the `isExpanded` field of `rows` (C-26).
- **Tree rows** stay deferred ([#226](https://github.com/dolusoft/query-table/issues/226), D-01). `rowAttributes` closes the gap the guide names for a flattened tree, `aria-level`; the table still does not present itself as a `treegrid`.
- **A row click event.** The click bubbles (C-27), and `data-row-index` names the row.
- **Slots for the checkbox and the expand button.** The controls stay native and are styled by CSS; `icon-expand` exists.

## Principles

P5, P6 and P10 are read as they are: no styling prop, no new promise about the consumer's own attributes, and a slot before a prop.

## Consequences

- One optional prop, one optional column field and one slot family. A table that uses none of them draws the same DOM and does the same work (P8).
- `DataTable` passes them through (ADR 0021).
- The migration guide's "No counterpart yet" loses the details band, and `rowClass` gets a second way.

## Trade-off

The surface grows for one consumer. The alternatives are worse for that consumer's product: a second table engine that stays, or an exception to the fence. Each addition has a use outside `AppDataTable` as well: test hooks on rows, and records of two lines.
