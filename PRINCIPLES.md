# Principles

Approved by Zahid on 2026-10-06 for 3.0.0 ([ADR 0006](docs/decisions/0006-release-3.md)). Against 2.2.x, P8, P9, P10 and P11 are rewritten and P14 and P15 are new; P1–P7, P12 and P13 keep their substance, and P5 and P6 belong to the Vue package ([docs/decisions/](docs/decisions/README.md)). P5, P9, P10 and P15 were amended for 3.1.0 on 2026-10-06 ([ADR 0007](docs/decisions/0007-column-layout-row-pinning.md)), and P1, P4, P9, P10 and P14 for the local evaluator ([ADR 0008](docs/decisions/0008-local-query-evaluation.md)). P5 was amended for 3.2.0 on 2026-10-07 ([ADR 0010](docs/decisions/0010-virtual-and-infinite-scroll.md)): the spacer row of a virtual body carries an inline `height`. P2, P5, P8, P9, P10, P14 and P15 were amended for 3.3.0 on 2026-10-07 ([ADR 0011](docs/decisions/0011-change-flash.md)): the change flash, its row-change module in the core and its marks. P5 was amended for 3.4.0 on 2026-10-09 ([ADR 0013](docs/decisions/0013-measuring-column-widths.md)): the styles a measure of column widths writes for one read. P2 and P5 were amended for 3.7.0 on 2026-10-13 ([ADR 0014](docs/decisions/0014-automatic-column-widths.md)): the automatic widths of columns without a width. P5, P7 and P13 were amended for 3.8.0 on 2026-10-16 ([ADR 0015](docs/decisions/0015-scrolling-body.md)): a body that scrolls under a header outside its scroll container. P1, P2, P9 and P14 were amended for 3.19.0 on 2026-11-17 ([ADR 0021](docs/decisions/0021-data-table.md)): `DataTable`, a table for rows held in the page. P6, P7, P8, P9 and P14 were amended for 3.20.0 on 2026-11-18 ([ADR 0022](docs/decisions/0022-cell-components.md)): cell components, one markup for the cells the product's tables share. P5, P8, P9 and P14 were amended for 3.20.0 on 2026-11-19 ([ADR 0023](docs/decisions/0023-skin-package.md)): the reference skin as a fourth package of CSS alone. P2 and P5 were amended for 3.21.0 on 2026-11-24 ([ADR 0024](docs/decisions/0024-growing-columns.md)): the shares of a wide container's room that growing columns are drawn with. P5, P8, P9 and P14 were amended for 3.23.0 on 2026-11-25 ([ADR 0025](docs/decisions/0025-skin-subpath.md)): the reference skin as `table.css` of the Vue package, a stylesheet no module imports. P4, P11 and P14 were amended for 3.25.0 on 2026-11-30 ([ADR 0026](docs/decisions/0026-filter-line.md)): the filter line as the `./line` entry of the protocol, an optional text form read into structured query input. P4 was amended for 3.27.0 on 2026-12-30 ([ADR 0028](docs/decisions/0028-line-group-keys.md)): the filter line also reads the grouping, measures, order and row count a list opts into.

These are the boundaries of Query Table. A change that crosses one needs the principle changed first, in its own discussion. Each principle names the check that holds it; where the check is a review, it says so.

The behavior rules (`C-nn`) are in [contract/rules.md](contract/rules.md); the generated contract is [CONTRACT.md](CONTRACT.md).

## P1 The table renders; the consumer supplies the data

The table renders the rows it is given, in the order given, and reports through `update:query` what the user asked for. The component, `useQueryTable` and the core features never filter, search, sort or page those rows. Fetching, query execution, caching, persistence, authorization and source context belong to the consumer's data source.

A consumer that already holds every row of the resolved source context may evaluate the query with the opt-in local evaluator (`@dolusoft/query-protocol/local`, bound to Vue by `@dolusoft/query-table/local`). Its meaning is a named, immutable semantics profile written in `docs/guide/semantics.md` and held by the conformance suite the protocol ships; a server that claims the profile passes the same suite for the same dataset contract. The table has no local or remote mode and cannot tell one source from the other.

`DataTable` (`@dolusoft/query-table/data-table`) is that binding and `QueryTable` side by side: a data source and a table, not a mode of the table ([ADR 0021](docs/decisions/0021-data-table.md)). It evaluates only through the local evaluator and hands the evaluated page to `QueryTable`; `QueryTable`, `useQueryTable` and the core features still never filter, search, sort or page.

Why: data logic inside the table would become a second source of truth next to the data source. A separate evaluator with a written, tested meaning lets a table move between the browser and a server without changing what it shows.

Check: oxlint forbids `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `localStorage`, `sessionStorage` and `indexedDB` in `src/`; C-61 pins the manual row-model settings; `layers/boundaries` and the built entry graph keep the evaluator out of the default entries; `packages/query-protocol/tests/conformance.spec.ts` runs the suite; C-127 (added with the implementation of ADR 0021) holds that `DataTable` draws the DOM `QueryTable` draws for the same page.

## P2 Lasting state is controlled; internal state is short-lived

Lasting state comes in as props: the query, and later column widths and pinning. The table keeps only UI state with a clear lifetime: typed filter text, focus, a drag preview, row expansion, a change flash (its marks, which last as long as `--qt-flash-duration`, and the rows it compares against), the automatic widths of `autoWidth` (which last while their column has no `width`), the shares of growing columns (what a column with `grow` is drawn wider than its base, which last while it grows and its container is wider than the columns, [ADR 0024](docs/decisions/0024-growing-columns.md)). It never writes to its inputs. One query has a lifetime of its own: a `DataTable` given no `query` holds its query while it is mounted, applies its own updates and still emits them; given `v-model:query`, the query is the consumer's, as above ([ADR 0021](docs/decisions/0021-data-table.md)).

Why: two owners of one state drift apart. A consumer restoring a route or a saved view must be able to set everything that matters.

Check: C-01 and C-03; the C-03 test mounts the table with deeply frozen `query`, `columns` and `rows` and drives every action; C-125 (added with the implementation of ADR 0021) for the query of a `DataTable`; C-132 (added with the implementation of ADR 0024) for the shares of growing columns, never emitted and never written to `columns`.

## P3 Every emitted update is defined

One user action gives one `update:query` of its own; nothing is emitted on mount; the order of updates and their `reason` are specified. The only case of two updates is a pending filter applied before the action that needs it.

Why: every update is a request to the consumer's server. An extra or reordered update is a wasted or wrong request.

Check: C-02, C-04, C-13 and C-14 and their tests.

## P4 The query is a typed, transport-free protocol

`TableQuery` is plain JSON: numbers, strings, booleans, arrays and objects. It says nothing about HTTP, URLs or a backend, and the table never evaluates it. Where a consumer evaluates it locally, its meaning is a semantics profile (`docs/guide/semantics.md`); the profile is not part of the JSON.

The optional `./line` entry of `@dolusoft/query-protocol` reads filter text, and the grouping, measures, order and row count a list opts into, into structured query input using the consumer's list declaration. The consumer owns transport, storage, request mapping and evaluation ([ADR 0026](docs/decisions/0026-filter-line.md), [ADR 0028](docs/decisions/0028-line-group-keys.md)).

Why: the query is the API between the consumer and its backend, not only between the consumer and the table. It must survive a URL, a storage entry or a message unchanged.

Check: the C-03 test that sends every emitted query through a JSON round trip; `pnpm api:check` for the type.

## P5 No styles in the scripts, no styling props

The scripts of the table packages carry no styles, and the table takes no styling props. The look ships in one file only: the reference skin, `table.css` of the Vue package (`@dolusoft/query-table/table.css`), a stylesheet a consumer opts into by importing it and that no module of any package imports; an app that does not import it gets no CSS and the same JavaScript ([ADR 0025](docs/decisions/0025-skin-subpath.md)). The inline styles are listed: `width` on a header cell (its column's width, its automatic width with `autoWidth`, its base and its share of the room with `grow`, or the preview of a drag), `--qt-pin-left` on a cell pinned to the left, `--qt-pin-right` on a cell pinned to the right, `height` on the spacer row of a virtual body (`tr.qt-virtual-spacer`: the height of the rows it stands for), `--qt-flash-elapsed` on a flashed row or cell bound after its flash began (time, not geometry: the time already gone as a value in `ms`, such as `900ms`, so the skin's animation goes on from there), and, with `scrollBody`, `width` on a `col` of the body and footer tables (the measured width of its header cell, so the three tables keep one set of columns). Any other geometry or time value is only added as a listed `--qt-*` custom property that carries data, as the pin offset is; positioning, z-index and backgrounds stay in the consumer's CSS. The spacer's `height` is the one exception, because the scroll position depends on it: a consumer rule that left it out would break scrolling, not only look different. The flash reads one style value, and only while `flash` is on: `--qt-flash-duration` on `.qt-datatable`, so a mark lives as long as the skin's animation and the duration has one source. It is the only style value the table reads that is not a measurement; the measurements of column resizing, of a virtual body (padding, border, `overflowY`, `tableLayout`) and of `scrollBody` (`tableLayout`) are unchanged. Two actions write more than the list, and only for the length of one synchronous read: measuring column widths (C-99) sets `table-layout`, `width` and `min-width` on the table, `width` on the header cells and `display: none` on the parts that do not count, so the browser lays the columns out at their content's width, and puts every `style` attribute back as it was, absent included, before it returns; reading the natural width of a table with growing columns (ADR 0024) draws the growing columns at their base and the table at its columns' width, and puts every `style` attribute back the same way. Nothing of it is painted, and no skin can select it.

Why: every product has its own design system. A library that owns any of the look forces overrides.

Check: `pnpm check:package` fails when a `.css` file other than the Vue package's `table.css` is in the `dist/` or the tarball of a table package, when that file is not byte for byte `packages/vue/styles/table.css` (so it does not come out of the script build), and when a `.js` of a `dist/` or a `.d.ts` of a `dist/types/` names a `.css` specifier (added with the implementation of ADR 0025); every fixture of `pnpm check:size` and `pnpm check:package-size` builds without a CSS asset (added with the implementation of ADR 0025); the CSS leak scan (`pnpm check:no-css-leak`, run after the build; its marks are checked by `tests/repo/no-css-leak.spec.ts`; added with the implementation of ADR 0011) fails when `@keyframes`, `<style`, `insertRule`, `adoptedStyleSheets`, `CSSStyleSheet`, `.animate(` or a `qt-flash-row-`/`qt-flash-cell-` keyframe name is in the `dist/` or the tarball of any table package, except in the Vue package's `table.css` (the stylesheet is where a flash's keyframes belong); C-31 asserts the only inline styles; `contract/dom.ts` lists the inline style the DOM test allows; the C-99 test asserts that every `style` attribute and the table's markup are the same after a measure as before it, and the C-132 test the same after a read of the natural width (added with the implementation of ADR 0024).

## P6 The DOM is public API

The classes in `contract/dom.ts` (all `qt-*`), its `data-*` attributes and `aria-sort` are the only hooks a skin may select. Each one is rendered by some state of the table or, for the `qt-cell-*` classes and their `data-tone` and `data-kind`, by a cell component of `/cells` ([ADR 0022](docs/decisions/0022-cell-components.md)).

Why: consumer CSS depends on them. Markup that is not listed is markup nobody promised.

Check: C-40 (`tests/contract/browser/dom-contract.browser.spec.ts`) and C-41 (`apps/playground/skin/skin.spec.ts`); C-128 (added with the implementation of ADR 0022) renders each cell component and compares its DOM with the list.

## P7 Native semantics first, then ARIA; no hardcoded text

The table uses real `table`, `th scope="col"` and `button` elements before ARIA. Where one table is drawn as three (`scrollBody`), ARIA table roles make them one table again: the native semantics cannot span three tables. Every text it writes for people comes from the `labels` prop, with English defaults. A cell component of `/cells` takes the text it writes (the names of its buttons, the empty-value text) from the `labels` of the table it sits in, with the same defaults outside one; the text of a badge or an action is the consumer's content, as a cell's value is ([ADR 0022](docs/decisions/0022-cell-components.md)). A control always has a name: a sort button without a title is named by its field.

Why: products are localised, and accessibility that only works in English is not accessibility.

Check: C-44 (a test fails on a literal `aria-label="` in any `packages/vue/src/**/*.vue`, `packages/vue/src/core/labels.spec.ts`) and C-45; C-129 (added with the implementation of ADR 0022) for the labels of the cell components; an axe-core scan of the table in light and dark themes, with and without `scrollBody` (`tests/contract/browser/accessibility.browser.spec.ts`); C-102 for the roles of `scrollBody`.

## P8 Performance is a budget, per consumer fixture

Every package has a size budget, measured the way a consumer pays for it: a built application that imports the package by name, minus the same application without it, minified and gzipped, transitive code (TanStack included) counted. The fixtures are: protocol only, each core entry (`/server-query`, `/filter-input`, `/row-changes`), the composable, and the component; each opt-in entry of the Vue package has its own (`/local`, `/data-table` and `/cells`), so the default entry never pays for one. The reference skin's budget is the gzip size of its stylesheet, `table.css` of the Vue package, and no fixture of a script entry builds a CSS asset ([ADR 0025](docs/decisions/0025-skin-subpath.md)). A complete application is measured on its own; budgets are not summed. The render budget stays: component updates per fixed scenario. There is no listener per row or cell, and kept state is bounded: expansion keys are pruned to the supplied rows; flash marks are pruned to the supplied rows, the drawn columns and `--qt-flash-duration`; the flash compares against the previous `rows` (references only, pruned to the supplied rows and the drawn columns) and one clone of the previous query. A feature that is off costs nothing: the same DOM, no comparison, no timer or animation frame, no listener, no style read, no extra memory and no global state (ADR 0011).

Size is not a goal in itself: a useful library may grow. A budget is the last measure plus 5%; a fixture can also have a ceiling. Both guard against silent drift. A deliberate growth raises the budget, and the ceiling when needed, in the same change, with a one-line reason in the budget's history; it needs no separate approval.

Why: tables with thousands of rows on a page are a real use, and TanStack moves the size of the package (ADR 0001). A regression that nobody measures ships; a budget measured on a different thing than the consumer pays is not a budget.

Check: `pnpm check:package-size` (`scripts/package-size-budget.json`, one entry per fixture of the protocol and core packages, `protocol-local` for the local evaluator included, and `skin` for the reference skin's stylesheet, `packages/vue/dist/table.css` since the implementation of ADR 0025); `pnpm check:size` (`scripts/consumer-size-budget.json`, one entry per Vue fixture: the composable, the component, `local-composable` for the local binding, `data-table` for `DataTable` and `cells` for the cell components, added with the implementation of ADR 0022); both fail when the build of a fixture gives a CSS asset (added with the implementation of ADR 0025); `pnpm check:renders` (`scripts/render-budget.json`, re-baselined for v3); C-26 for the pruning and C-28 for the single `tbody` listener; for the flash when off, the C-95 spy tests (no timer, animation frame, listener, style read or clock call) and the equivalence gate (`pnpm equivalence`: with `flash` off the existing tests pass unchanged).

## P9 One small, typed surface per package

Every published TypeScript API surface is covered by a reviewed API report; independently exposed surfaces receive separate reports. A new capability goes into the core plugins first, or, when it is logic over consecutive inputs that TanStack offers no hook for, into a pure core module (defined in P10); the Vue package exposes what the core provides. New surface is a minor release and fixes are patch releases, within a major; the packages are versioned together; a breaking change is decided explicitly before it is made. The reference skin ships in the Vue package and is versioned with it: its surface is its path, `@dolusoft/query-table/table.css`, and its `--qt-*` tokens, and a token is never renamed or removed ([ADR 0023](docs/decisions/0023-skin-package.md), [ADR 0025](docs/decisions/0025-skin-subpath.md)). A data-source helper that is not table behavior (the local evaluator) lives in the protocol, with a thin binding in the Vue package; it is not a plugin and the core does not know it. `DataTable`, that binding composed with `QueryTable`, lives behind its own entry of the Vue package (`/data-table`) and adds no table behavior: its surface is that of `QueryTable` with a listed difference (C-124, ADR 0021). The cell components, unstyled markup for what a cell draws, live behind their own entry (`/cells`); they hold no table state and add no table behavior ([ADR 0022](docs/decisions/0022-cell-components.md)).

Why: a version number only means something when the surface it versions is enumerable, and three packages released together must agree on one surface.

Check: `pnpm api:check` (api-extractor, one report per published TypeScript entry: `packages/<name>/etc/*.api.md`) and `pnpm contract:check`; the token report of the reference skin (`packages/vue/etc/tokens.md`, moved there with the implementation of ADR 0025; the check reads the report of each release at that release's path) for its tokens.

## P10 Extension order: slot, event, prop, method; inside, plugin first

For the public API of `QueryTable`: a slot when the consumer draws something, an event when the consumer reacts, a prop when the table needs data or configuration, and a method only for an action that cannot be expressed as state. A new prop or method rests on a rule in `contract/rules.md`. Inside the packages, a behavior is first a TanStack option, then a TanStack plugin of ours, then a pure core module, and only then Vue code. A pure core module uses no DOM and no Vue, reads no clock, starts no timer and keeps no module-level state: its state lives only in the instance it returns. It imports only the protocol, sits behind its own entry of `@dolusoft/query-table-core`, and each one is named by an ADR (the row-change tracker, `/row-changes`, ADR 0011). The local evaluator is not table behavior; TanStack's client row models stay unused (ADR 0008).

Why: slots and events keep the table thin; props and methods grow it. A behavior that lives in a plugin is usable without our component.

Check: review, backed by the playground manifest: `apps/playground/manifest.spec.ts` fails when an API member has no page, and a page lists the rules it covers. A C-rule names its source (`tanstack` or `own`) in `contract/rules.md`: every rule except C-24 to C-52, C-54 and C-55 does; `tests/repo/contract-traceability.spec.ts` checks every source named but does not yet require one (`requireSource`).

## P11 Dependencies are few, pinned and layered

`@dolusoft/query-protocol` has no dependencies. `@dolusoft/query-table-core` depends on the protocol and `@tanstack/table-core` only; `@dolusoft/query-table` adds `@tanstack/vue-table` and has `vue` as its only peer. TanStack is pinned to an exact version (`@tanstack/store` comes with it); an upgrade runs the whole test suite and the equivalence gate. Nothing else is added. The playground and its skin are never part of a package.

Why: every dependency lands in the consumer's bundle and is a supply-chain risk. TanStack is accepted for one reason (ADR 0001) and only where it is used.

The `./line` entry has the same zero-dependency boundary. Its clock, time zone, locale and presets come from the caller through `TimeReader` ([ADR 0026](docs/decisions/0026-filter-line.md)).

Check: `tests/repo/package-manifest.spec.ts` (each of the three packages: its allow-listed dependencies, TanStack at an exact version, only `dist` published, `vue` the only peer of the Vue package; the workspace root: private, no dependencies); `scripts/check-deps.mjs` allow-list in CI (`pnpm check:deps`); `pnpm knip`.

## P12 Rule, test, code and generated docs move together

A behavior change starts as a rule in `contract/rules.md`, gets a test that asserts the behavior, then the code, then the generated `CONTRACT.md` and the playground page. A rule ID in a test name is traceability, not coverage: the test must assert the behavior.

Why: a rule without a test rots, and a hand-edited document lies.

Check: `tests/repo/contract-traceability.spec.ts`, `pnpm contract:check` and `apps/playground/manifest.spec.ts`.

## P13 Page layout is out of scope

Panes, menus, popovers, tooltips and scroll containers belong to the consumer. The table hands out what they need (the `filter-menu` slot, its `trigger`), never draws them. The wrappers the table renders around its parts (`.qt-table-responsive`, and with `scrollBody` `.qt-table-head`, `.qt-table-body` and `.qt-table-foot`) scroll only by the consumer's CSS; the table sets no `overflow` or size on them. It writes a scroll position only where it keeps what it draws in place: the corrections of a virtual body, `scrollToIndex`, and with `scrollBody` the sideways position of header and footer, kept at the body's.

Why: layout is where products differ most, and a table that draws overlays fights the page it sits in.

Check: review; C-34 states that the table draws no popover and no tooltip, C-101 that it sets no `overflow` on the wrappers of `scrollBody`.

## P14 Layers point one way

protocol → core → vue → playground. A package imports only from the layers before it; inside core, a feature (`serverQueryFeature`, `filterInputFeature`) imports only `shared/` and the protocol, never another feature, and the row-change module imports only the protocol. The protocol's local evaluator depends on the protocol types, never the other way; the Vue binding depends on the evaluator, never the table. In the Vue package, `data-table/` may import the main part, `local/` and the evaluator, and neither of them imports it, so the binding still never depends on the table ([ADR 0021](docs/decisions/0021-data-table.md)). `cells/` may import only `vue` and, from the main part, the module that resolves the labels of the table a cell sits in; the main part, `local/` and `data-table/` never import it ([ADR 0022](docs/decisions/0022-cell-components.md)). The reference skin, `table.css` of the Vue package, is outside the layers: it imports nothing, and no module imports it ([ADR 0025](docs/decisions/0025-skin-subpath.md)).

Why: a layer that imports upward cannot be used without the one above it, and two features that import each other are one feature.

The protocol's `./line` entry can use protocol types and the column grammar. The default entry and `./local` have no import path to `./line` ([ADR 0026](docs/decisions/0026-filter-line.md)).

Check: the oxlint layer rule `layers/boundaries` (`oxlint-plugins/layers.mjs`, tested in `tests/repo/layers.spec.ts`, extended to the row-change module with the implementation of ADR 0011, to `data-table/` with the implementation of ADR 0021, to `cells/` with the implementation of ADR 0022, and to the protocol's `./line` entry with the implementation of ADR 0026) over imports, re-exports, dynamic imports, type imports and package sub-paths; `scripts/check-deps.mjs`; `scripts/check-entry-graph.mjs` over the built entries; `pnpm check:package` over the built scripts and declarations, which name no `.css` specifier (added with the implementation of ADR 0025).

## P15 TanStack holds the table; we add only what it lacks

Table state that TanStack models (sorting, pagination, column filters, column visibility, column order, column and row pinning, expansion) lives in TanStack, as a projection of the consumer's props (P2), and is never kept a second time. What TanStack does is not rewritten; what it lacks is a plugin that implements the `TableFeature` interface, with its own state only for transient UI (drafts, drag preview, echo history, measured geometry), or a pure core module (P10) when it is logic over consecutive inputs that TanStack offers no hook for. Plugins communicate through `shared/` (the `beforeAction` hooks, the dispatcher, `dispose`), never through each other.

Why: two copies of one state drift apart. A plugin keeps our behavior usable by any TanStack table, not only ours.

Check: the plugin-level unit tests, one per C-rule, tagged `tanstack` or `own` (`packages/query-table-core/tests/`); the same-tick double update and consumer rejection tests, C-14 and C-19, in the core (`packages/query-table-core/tests/server-query.spec.ts`) and in the Vue layer (`tests/contract/unit/filter.spec.ts`, `tests/contract/unit/query-model.spec.ts`); review against ADR 0003 and ADR 0004.
