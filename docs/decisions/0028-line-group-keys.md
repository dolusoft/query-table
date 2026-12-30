# 0028 Group, measure, sort and limit in the filter line

Status: Accepted (2026-12-29) by Enes, who owns the query language. `group`, `measure`, `sort` and `limit` join the filter line; the alert words wait ([frontendx#4751](https://github.com/dolusoft/frontendx/issues/4751), D-03). Extends [ADR 0026](0026-filter-line.md) and needs a wording change to P4. What `limit` means is amended on 2026-12-30 (amendment below).

## Context

The filter line says which rows are wanted. It cannot say what to count, per what, in which order, or how many. A consumer that shows grouped results on a screen and in a command line has no text to share between the two. This line should mean the same in both:

```text
time:24h g_type:authentication g_outcome:failure group:src_ip measure:count sort:-count limit:10
```

## Decision

### 1. Grammar

Keys, functions and column names match without case. The structured value carries the declared column spelling.

| Key       | Value                                                                                  | Examples                                     |
| --------- | -------------------------------------------------------------------------------------- | -------------------------------------------- |
| `group`   | column names, comma separated, in order                                                | `group:src_ip`, `group:src_ip,g_type`        |
| `measure` | `count`, or `function(column)` with `count`, `sum`, `avg`, `min`, `max`; comma separated | `measure:count`, `measure:sum(bytes),count`  |
| `sort`    | one name; a leading `-` is descending                                                  | `sort:-count`, `sort:-sum(bytes)`, `sort:src_ip` |
| `limit`   | a whole number from 1, digits only                                                     | `limit:10`                                   |

- A name given twice in one value counts once. One bad name refuses the whole term: half a grouping is a different question.
- `count` counts rows. `count(column)` counts the rows where the column has a value, and works only where the column offers it (point 2).
- A bare name other than `count` is `bad-value`. That keeps the form free for named measures such as `event_count`, should they be added. A list that wants named measures can declare their names later, beside the function form.
- **What `sort` may name.** With `group`: a grouped column or a selected measure, written as in `measure:`. `count` means the measure, also when a column has that name. Without `group`: a column the list offers for sorting.
- **What a missing key means**, so that both consumers give one answer. No `measure` is `count`. No `sort` with a `group` is the first measure, largest first. Equal values follow the grouped columns in ascending order. No `limit` is the caller's own page size (amended below). The parser does not fill these in: the value holds what was written, so it can be written back.

Why several measures: a screen can hold several, and its line is the text of its state. With one measure such a state could not be written as a line. Rejected: `measure:sum:bytes`, which reads as a second key; `top:10`, a second word for two keys; `sort:count desc`, which needs quotes.

### 2. How a list opts in

`LineKey` gains the four words. A list that does not put them in `reservedKeys` parses and formats exactly as today. A list that does also says what it offers:

```ts
interface LineColumn {
  groupable?: boolean
  measures?: readonly LineMeasureFunction[]
  sortable?: boolean // for a line without `group`
}
interface LineList {
  maxGroups?: number
  maxMeasures?: number
  maxLimit?: number
}
```

A missing column property means "not offered". A missing maximum means no maximum. `measure:count` needs no column. A value above a maximum is refused, never lowered.

Why on the column: the list already declares filters there. The package does not judge by column type, because a backend can send numbers in text columns that it still sums. Rejected: one `grouping` object with lists of names, which repeats every column name.

### 3. A column with the name of a new key

ADR 0026 already decides it: a declared key wins over a like-named column. This record keeps that rule for the new keys.

- **When it happens.** A column list that comes from a server can hold any name, so a list can have a `group` column.
- **Rules stored as structured filters** keep working, and the line does not show them, as for a column named `source` today.
- **Stored or shared text** changes. An old `group:admins` becomes `unknown-key` once the list declares `group`. Only a value that is itself a groupable column name changes meaning without a message. This is accepted.
- `no:group` and `has:group` become `not-filterable`, by the existing rule.
- **The way out** is a structured filter on the column, which does not read reserved keys.
- A name in a value always means a column. `group:group` works, and `group:type` groups by a column called `type`, not by what the `type:` key filters.

Rejected: the column wins where it exists. The same text would then group on one list and filter on another.

### 4. The structured result

```ts
type LineMeasureFunction = 'count' | 'sum' | 'avg' | 'min' | 'max'
type LineMeasure =
  | { function: 'count'; field?: string }
  | { function: Exclude<LineMeasureFunction, 'count'>; field: string }
type LineSort =
  | { field: string; direction: SortDirection }
  | { measure: LineMeasure; direction: SortDirection }

interface LineQuery {
  // the fields of today, then:
  groups?: string[]
  measures?: LineMeasure[]
  sort?: LineSort[] // one entry for now
  limit?: number
}
```

- **Absent when not written**, as `notSources` is, so today's results stay equal. `sort` is an array because the type cannot change later (no major releases, [ADR 0019](0019-release-version-policy.md)).
- **Write order:** `source`, `time`, `type`, columns, then `group`, `measure`, `sort`, `limit`. The target line comes back unchanged. A key the list does not declare is left out, as today. A term with a column the list does not have is left out whole, together with the terms that need it.
- **Repeated keys:** `repeated`, and the last valid term counts, as for `time` and `type`.
- **Problem reasons.** `unknown-key`, `bad-value`, `missing-value` and `repeated` keep their meaning. Four are new:

| Reason         | When                                                                                  |
| -------------- | ------------------------------------------------------------------------------------- |
| `not-offered`  | the column exists, but the list does not offer it for this key or function            |
| `too-many`     | more groups or measures, or a higher limit, than the list allows                      |
| `needs-group`  | `measure`, or a `sort` that names a measure, in a line without a valid `group`        |
| `not-selected` | with `group`: `sort` names a column that is not grouped or a measure that is not selected |

**Does it break consumers?** Not at run time: the new reasons appear only on lists that declare the new keys. A consumer that maps every `LineKey` or every problem reason exhaustively gets a type error on upgrade and adds the new entries. The changelog names both widened unions.

### 5. Combinations that make no sense

The package refuses what is wrong on every list. The caller refuses what is wrong on its page.

| Line                                         | Refused by | Reason                                    |
| -------------------------------------------- | ---------- | ----------------------------------------- |
| `measure` without `group`                    | package    | `needs-group`                             |
| `sort` on something not selected             | package    | `not-selected`                            |
| `sort` on a column in a line without `group` | package    | `not-offered`, unless the column is `sortable` |
| `limit` without `group`                      | caller     | the package accepts it: a plain search can have a limit. A view that scrolls its rows refuses it with a reason of its own (amended below) |
| `group` in a live view                       | caller     | a reason of its own |

These checks run after every term is read, so the order of the terms does not matter. Every term that is not applied gets one problem, its own reading first. After `group:nope`, a `measure:count` is therefore reported too.

Applying a line should not stop a live stream as a side effect, so a caller refuses the group there and does not leave the live view.

### 6. What a consumer does with it

- **A screen** maps the groups, measures, order and limit to the state its own controls edit, and writes that state back as a line. `limit` is the page size, so paging past it stays possible (amended below). Removing `group:` returns to the plain rows.
- **A command line** may keep its flags and map them to the same structure. Flags avoid shell quoting for `sum(bytes)`, and a second text input would be a second validation path.
- **The promise is tested.** A consumer with both has one test that the line and its flags give the same request. A maximum that differs between the two is a refusal with a reason, never a different answer.

### 7. Room for the alert keys

`alert`, `window`, `cooldown` and `threshold` stay ordinary names: today's `unknown-key`, or a column. Nothing here blocks them. A threshold compares a measure, so it can reuse `LineMeasure`. An alert may count without grouping, so `needs-group` must be able to give way when `threshold` is present; accepting a line that was refused before is an addition. They will also need a duration value, which no key here uses, and point 3 will apply to their names again.

## Examples

These become conformance cases. The list `logs` declares `time`, `no` and the four new keys, `maxGroups: 2`, `maxMeasures: 2`, `maxLimit: 50`, and these columns: `g_type`, `g_outcome`, `group` (text, default `Equal`, groupable), `src_ip` (`ip`, groupable), `Bytes` (integer, sortable, measures `sum`, `avg`, `min`, `max`) and `note` (text, nothing offered). The clock stands at `172800000`. Fields not shown are `sources: []`, `time: null`, `type: null`, `filters: []`; new fields not shown are absent. Problems are `start-end reason`. A throwaway script that applies the rules above, with the package's own tokenizer and filter parser, gave exactly these values.

| # | Line | Query | Problems |
| - | ---- | ----- | -------- |
| 1 | the target line | `time: { preset: 'last24hours', startMs: 86400000, endMs: 172800000 }`, `filters: [{ field: 'g_type', condition: 'Equal', value: 'authentication' }, { field: 'g_outcome', condition: 'Equal', value: 'failure' }]`, `groups: ['src_ip']`, `measures: [{ function: 'count' }]`, `sort: [{ measure: { function: 'count' }, direction: 'desc' }]`, `limit: 10` | none |
| 2 | `group:SRC_IP,g_type,src_ip` | `groups: ['src_ip', 'g_type']` | none |
| 3 | `sort:-sum(BYTES) measure:sum(bytes),COUNT group:src_ip` | `groups: ['src_ip']`, `measures: [{ function: 'sum', field: 'Bytes' }, { function: 'count' }]`, `sort: [{ measure: { function: 'sum', field: 'Bytes' }, direction: 'desc' }]` | none |
| 4 | `group:src_ip sort:-count` | `groups: ['src_ip']`, `sort: [{ measure: { function: 'count' }, direction: 'desc' }]` | none |
| 5 | `group:src_ip sort:src_ip limit:5` | `groups: ['src_ip']`, `sort: [{ field: 'src_ip', direction: 'asc' }]`, `limit: 5` | none |
| 6 | `sort:-bytes limit:20` | `sort: [{ field: 'Bytes', direction: 'desc' }]`, `limit: 20` | none |
| 7 | `group:src_ip limit:10 group:g_type limit:20` | `groups: ['g_type']`, `limit: 20` | `22-34 repeated`, `35-43 repeated` |
| 8 | `group:admins no:group`, on a list without the new keys | `filters: [{ field: 'group', condition: 'Equal', value: 'admins' }, { field: 'group', condition: 'IsNull' }]` | none |
| 9 | `group:admins no:group` | nothing | `0-12 unknown-key`, `13-21 not-filterable` |
| 10 | `group:group` | `groups: ['group']` | none |
| 11 | `measure:count sort:-count` | nothing | `0-13 needs-group`, `14-25 needs-group` |
| 12 | `group:nope measure:count` | nothing | `0-10 unknown-key`, `11-24 needs-group` |
| 13 | `group:src_ip sort:g_type sort:-sum(bytes)` | `groups: ['src_ip']` | `13-24 not-selected`, `25-41 not-selected` |
| 14 | `group:note measure:sum(note) sort:note` | nothing | `0-10 not-offered`, `11-28 not-offered`, `29-38 not-offered` |
| 15 | `group:src_ip measure:sum measure:median(bytes) measure:event_count` | `groups: ['src_ip']` | `13-24 bad-value`, `25-46 bad-value`, `47-66 bad-value` |
| 16 | `group:src_ip,g_type,g_outcome limit:500` | nothing | `0-29 too-many`, `30-39 too-many` |
| 17 | `limit:0 limit:-5 limit:1e2 limit:` | nothing | `0-7 bad-value`, `8-16 bad-value`, `17-26 bad-value`, `27-33 missing-value` |
| 18 | `group:src_ip sort:-count,src_ip` | `groups: ['src_ip']` | `13-31 bad-value` |
| 19 | `group:src_ip threshold:100` | `groups: ['src_ip']` | `13-26 unknown-key` |

## Principles

- **P4** speaks of "filter text". Proposed wording, in its own change before the implementation: "The optional `./line` entry of `@dolusoft/query-protocol` reads filter text, and the grouping, measures, order and row count a list opts into, into structured query input using the consumer's list declaration." The next sentence, that the consumer owns evaluation, stays. `TableQuery` does not change.
- **P8.** The `protocol-line` fixture is close to its ceiling. The new code will probably exceed it. The implementation raises the budget and the ceiling with a reason, as P8 allows.
- **P11** and **P14** stand: no dependency, no new import path.

## Limits

- The escape rule for values ([ADR 0027](0027-line-escape.md)) does not touch these keys. A column name that holds a comma or a parenthesis cannot be named in them.

## Implementation plan

Each row is one pull request. Adoption by a consumer follows in its own repository.

| PR | Content | Needs |
| -- | ------- | ----- |
| A1 | The P4 wording | this record |
| A2 | Types, parser, formatter, conformance cases and their schema, API report, size budget, guide, changelog | A1 |
| A3 | The next minor release | A2 |

## Trade-off

The line grows from a filter into a small query. In return one text can be shared between a screen and a terminal, and one parser says why it is refused. The cost is four more words that hide a like-named column, four more reasons to translate, and a rule for missing keys that both consumers must follow.

## Amendment: `limit` is the total everywhere (2026-12-30)

Point 6 made `limit` the page size on a screen. The same text then gave two answers: `limit:10` was ten rows per page there, and ten rows in all for a consumer without pages. That breaks the reason for the line, one text with one meaning. Decided by Enes ([frontendx#4751](https://github.com/dolusoft/frontendx/issues/4751#issuecomment-8218783268), D-06), before any implementation.

- **`limit` is the most rows the whole result holds**, on every consumer: groups with `group`, plain rows without it. The order comes first, so `sort:-count limit:10` is the ten largest groups. A result with fewer rows is not an error.
- **The page size is not in the line.** It stays a setting of the consumer. A screen may show the rows of a limited result in pages, but no page goes past the limit, and the total it shows is the limited one. Changing the page size does not change the line.
- **No `limit` means the line sets no maximum.** The consumer pages or caps as it does today.
- **`limit` without `group`** stays valid in the package. A view refuses it with a reason of its own when it cannot stop at that many rows, not because it scrolls.

The grammar, the structured result, `maxLimit`, the problem reasons and the examples do not change.
