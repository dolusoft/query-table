# Decisions

Architecture decision records (ADRs) for Query Table v3. Each record states the context, the decision, its consequences and the trade-off that was accepted. A record is not edited to change its decision: a new record supersedes it and says so.

Changing a record, or adding one, needs the approval of a code owner (`.github/CODEOWNERS`).

| ID                                          | Title                                                                           | Status   |
| ------------------------------------------- | ------------------------------------------------------------------------------- | -------- |
| [0001](0001-tanstack-v9.md)                 | Build v3 on TanStack Table v9                                                   | Accepted |
| [0002](0002-three-packages.md)              | Three packages: protocol, core, vue                                             | Accepted |
| [0003](0003-two-plugins-shared-contract.md) | Two independent plugins and a shared action contract                            | Accepted |
| [0004](0004-state-ownership.md)             | The consumer owns lasting state; TanStack holds projections                     | Accepted |
| [0005](0005-composable-and-component.md)    | `useQueryTable` and `QueryTable`, and the consumer fence                        | Accepted |
| [0006](0006-release-3.md)                   | Releasing 3.0.0: the `next` branch and the equivalence gate                     | Accepted |
| [0007](0007-column-layout-row-pinning.md)   | Column layout and row pinning (3.1)                                             | Accepted |
| [0008](0008-local-query-evaluation.md)      | Local query evaluation as a data source                                         | Accepted |
| [0009](0009-npm-distribution.md)            | npm as the only package distribution channel                                    | Accepted |
| [0010](0010-virtual-and-infinite-scroll.md) | Virtual rows and infinite scroll (3.2)                                          | Accepted |
| [0011](0011-change-flash.md)                | Change flash (3.3)                                                              | Accepted |
| [0012](0012-change-flash-boundaries.md)     | Change flash: the query boundary with a hint, and cells bound under a row (3.3) | Accepted |
| [0013](0013-measuring-column-widths.md)     | Measuring column widths (3.6)                                                   | Accepted |
| [0014](0014-automatic-column-widths.md)     | Automatic column widths (3.7)                                                   | Accepted |
| [0015](0015-scrolling-body.md)              | A scrolling body under a fixed header (3.8)                                     | Accepted |
| [0016](0016-grouped-rows.md)                | Grouped rows and the sticky group header (3.9)                                  | Accepted |
| [0017](0017-row-component.md)               | One component per data row (3.11)                                               | Accepted |
| [0018](0018-row-navigation.md)              | Keyboard navigation between rows (3.12)                                         | Accepted |
| [0019](0019-release-version-policy.md)      | Release versions: the next minor or the next patch, never a major               | Accepted |
| [0020](0020-null-and-range-conditions.md)   | Conditions without a value and with two: IsNull, IsNotNull, Between (3.13)      | Accepted |
| [0021](0021-data-table.md)                  | A table for rows held in the page: `DataTable`, and one row open at a time (3.19) | Accepted |
| [0022](0022-cell-components.md)             | Cell components: one markup for the cells the product's tables share (3.20)     | Accepted |
| [0023](0023-skin-package.md)                | A fourth package for the reference skin: `@dolusoft/query-table-skin` (3.20)    | Superseded by [0025](0025-skin-subpath.md) |
| [0024](0024-growing-columns.md)             | Growing columns: the room of a wide container goes where the consumer says (3.21) | Accepted |
| [0025](0025-skin-subpath.md)                | The reference skin as a subpath of the Vue package: `@dolusoft/query-table/table.css` (3.23) | Accepted |
| [0026](0026-filter-line.md)                | The filter line as a protocol subpath                                            | Accepted |
| [0027](0027-line-escape.md)                 | An escape for a comma, `!` and `*` in the filter line                           | Accepted |
| [0028](0028-line-group-keys.md)             | Group, measure, sort and limit in the filter line                                | Accepted |
| [0029](0029-record-hooks.md)              | Attributes of a row, and a details row (3.28)                                   | Accepted |
| [0030](0030-line-conditions.md)                | One term of the filter line is one condition                                    | Accepted |
| [0031](0031-line-words.md)                  | Words of a list, and quoted column names in the filter line                     | Accepted |

Decided on 2026-10-06: K0–K5 with Zahid, D1–D9 after two independent reviews. These records are the version of those decisions that lives with the code. Later records number their decisions after their minor version, so they do not collide with these: K32-n in ADR 0010, K33-n in ADR 0011 and 0012, K36-n in ADR 0013, K37-n in ADR 0014, K38-n in ADR 0015, K39-n in ADR 0016, K311-n in ADR 0017, K312-n in ADR 0018, K313-n in ADR 0020, K319-n in ADR 0021, K320-n in ADR 0022 and 0023, K321-n in ADR 0024, K323-n in ADR 0025.
