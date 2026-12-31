# Filter lines

Use `@dolusoft/query-protocol/line` to read and write the same filter text in a
screen and a command. A list declares which reserved keys and columns it
understands. Column values use the existing column grammar.

```ts
import {
  formatLine,
  parseLine,
  type LineList
} from '@dolusoft/query-protocol/line'

const list = {
  reservedKeys: ['source', 'no'],
  columns: [
    {
      field: 'port',
      type: 'integer',
      filterConditions: ['GreaterThanOrEqual']
    },
    { field: 'user', filterDefaultCondition: 'Equal' }
  ]
} satisfies LineList

const { query, problems } = parseLine('source:edge-1 port:>=1024 no:user', list)
const text = formatLine(query, list)
```

Available reserved keys are `source` (inclusion or exclusion), `time`, `type`,
`no` (null), `has` (non-null), and `group`, `measure`, `sort` and `limit`
([below](#group-measure-sort-and-limit)). An enabled reserved key takes precedence over
a column with the same name; with `grammar: 2` every word does
([below](#words-of-a-list-and-quoted-column-names)). Other column keys are matched case-insensitively,
and the structured rule carries the declared field spelling. Comparisons and
`..` ranges use the conditions offered by the column. Use decimal notation
for numbers, including numbers in lists and range bounds.

## A comma, `!` or `*` in a value

A comma ends a value, and `!` and `*` are operators, inside quotes too. To
write one as a character, quote the value and put a backslash before it:

| Text                                  | Meaning                                |
| ------------------------------------- | -------------------------------------- |
| `message:"Login failed\, user admin"` | one value with a comma                 |
| `message:"\!important"`               | the text `!important`                  |
| `message:"\*.exe"`                    | the text `*.exe`                       |
| `message:"*a\,b*,c"`                  | contains `a,b`, or `c`                 |
| `source:"Edge\, West,edge-2"`         | two sources, `Edge, West` and `edge-2` |

`\\` and `\"` are a backslash and a quote. Outside quotes a backslash is an
ordinary character: `path:C:\temp*` is every path that starts with `C:\temp`.

`formatLine` adds the escapes a value needs, and only those, so a rule built
from a cell value reads back as the same rule. To write one literal value or
source name, for example in an editor's suggestions, format a query that holds
only it:

```ts
formatLine(
  { sources: ['Edge, West'], time: null, type: null, filters: [] },
  { reservedKeys: ['source'], columns: [] }
) // source:"Edge\, West"
```

A line cannot carry whitespace at the start or end of a value, or a text value
such as `>=5` or `1..2` on a column that offers that comparison or `Between`.
[ADR 0027](../decisions/0027-line-escape.md) lists these limits. The filter
inputs of the table have no escape.

## One condition per term

A list with `grammar: 2` keeps the terms apart. The query then has `where`,
with one condition per term, and `filters` stays empty:

```ts
const events = {
  grammar: 2,
  reservedKeys: ['no'],
  columns: [
    { field: 'user' },
    {
      field: 'port',
      type: 'integer',
      filterConditions: ['GreaterThan', 'LessThan']
    }
  ]
} satisfies LineList

const { query } = parseLine('user:ali,veli port:>80 port:<443', events)
// where: [
//   { rules: [Equal ali, Equal veli] },
//   { rules: [GreaterThan 80] },
//   { rules: [LessThan 443] }
// ]
```

- **Conditions combine with AND**, on one column too. No condition replaces
  another.
- **A comma is OR** inside a condition, or "none of these" when every value has
  `!`. A list that mixes the two is `bad-value`.
- **A bare value is `Equal`** on every column, whatever its
  `filterDefaultCondition`. Contains is `user:*ali*`.
- `bool`, `date` and `datetime` columns take a list and `!`, as numbers do:
  `active:true,false`, `day:!2026-01-01`.

`formatLine` writes `where` in its order, one term per condition, and does not
read `filters`. It leaves out a condition that no one term can say, such as a
null check together with a value, or two ranges. When you build conditions
yourself, read the written line back to see whether one is missing, and tell the
user.

Rules stored as a flat list have no such boundaries. Turn them into conditions
in the way you evaluated them: rules of one column were alternatives
([C-17](../../contract/rules.md#c-17-several-rules-for-one-field)), so
`{ rules }` with all of them is one condition.

A list without `grammar` reads and writes its lines as before.
[ADR 0030](../decisions/0030-line-conditions.md) has the reasons and the limits.

### Words of a list, and quoted column names

A list with `grammar: 2` can add words of its own. Keep one list of all your
words, and mark the ones each place takes:

```ts
const widget = {
  grammar: 2,
  reservedKeys: ['source'],
  columns: [{ field: 'title' }, { field: 'Client Name' }],
  words: [{ name: 'title', offered: true }, { name: 'read' }]
} satisfies LineList

parseLine('title:"Failed, last day" "title":x', widget).query
// words: { title: 'Failed, last day' }
// where: [{ rules: [Equal x on the column title] }]
```

- **A word has one text.** `,`, `!` and `*` are ordinary characters in it. You
  give the text its meaning and check it.
- **A word is never a column.** One the list does not take is refused as
  `not-here`, also when a column has that name. This holds for the words you
  declare, for every reserved key, declared or not, and for the names kept for
  later keys: `nonempty`, `alert`, `window`, `cooldown` and `threshold`.
- **A quoted name is always a column**: `"title":x`, and `"Client Name":x` for a
  name with a space. The colon follows the quote directly. `formatLine` adds the
  quotes where a name needs them.
- **A name in a value is a column already**: `no:title`, `group:title`.

When a refused word is also a column of the list, offer the quoted form. Pass
`{ grammar: 2 }` to `tokenizeLine` in an editor; `quotedKey` marks such a term.
[ADR 0031](../decisions/0031-line-words.md) has the reasons.

## Group, measure, sort and limit

A list can also let its line say what to count, per what, in which order and
how many:

```ts
const logs = {
  reservedKeys: ['group', 'measure', 'sort', 'limit'],
  columns: [
    { field: 'src_ip', type: 'ip', groupable: true },
    {
      field: 'bytes',
      type: 'integer',
      measures: ['sum', 'avg'],
      sortable: true
    }
  ],
  maxGroups: 2,
  maxMeasures: 2,
  maxLimit: 50
} satisfies LineList

const { query } = parseLine(
  'group:src_ip measure:sum(bytes),count sort:-count limit:10',
  logs
)
// groups: ['src_ip']
// measures: [{ function: 'sum', field: 'bytes' }, { function: 'count' }]
// sort: [{ measure: { function: 'count' }, direction: 'desc' }]
// limit: 10
```

| Key       | Value                                                                       | Needs on the list                                                  |
| --------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `group`   | column names, comma separated                                               | `groupable` on the column                                          |
| `measure` | `count`, or `count`, `sum`, `avg`, `min`, `max` with a column: `sum(bytes)` | the function in the column's `measures`; nothing for `count` alone |
| `sort`    | one name, with `-` for descending: a grouped column or a selected measure   | without `group`: `sortable` on the column                          |
| `limit`   | a whole number from 1                                                       | nothing                                                            |

A value above `maxGroups`, `maxMeasures` or `maxLimit` is refused, never
lowered. A maximum that is absent means no maximum.

The parser returns what was written and fills nothing in. The consumer applies
the same meaning to a missing key everywhere:

- no `measure`: `count`;
- no `sort` with a `group`: the first measure, largest first, and equal values
  by the grouped columns, ascending;
- no `limit`: the line sets no maximum.

**`limit` is the most rows of the whole result**, groups or plain rows, after
the order is applied. It is not a page size: a screen may show a limited result
in pages, but no page goes past the limit.

Four problem reasons belong to these keys: `not-offered` (the list does not
offer the column for this use), `too-many` (above a maximum), `needs-group` (a
measure, or an order by one, without a valid `group`) and `not-selected` (an
order by something that is not grouped or measured).

A declared key hides a column with the same name, so `group:admins` no longer
filters a column called `group`; filter it with a structured rule. A column
name with a comma or a parenthesis cannot be named in these keys.
[ADR 0028](../decisions/0028-line-group-keys.md) has the reasons and more
examples.

## Reading the result

The parser returns the query, all tokens, and problems in their original
order. Every problem contains its token with UTF-16 offsets into the input.
Unusable terms leave the query empty or partial. A repeated valid time or
type adds a problem and the last valid term supplies the value. A screen may
use the valid subset. A command may require an empty problem list before it
maps the query to a request.

Provide a `TimeReader` to enable `time:`. Bind it to the caller's time zone,
locale and preset catalogue. It resolves case-folded preset aliases such as
`24h` using a clock sampled once per parse and returns the catalogue id
together with the resolved window. ISO calendar periods (`YYYY`, `YYYY-MM`,
`YYYY-MM-DD`) and explicit ranges use local wall-clock time, and the upper
bound of every window is exclusive. Use the optional locale methods to read
and write localized dates. Omit them for a shared ISO link.

`tokenizeLine` provides the raw term and unquoted value for an editor.
`quoteLineValue` adds filter-line quotes around one value for insertion; it
keeps the operators in it and adds no escape for them.
See [shell quoting](../line-quoting.md) when passing a complete line as an
argument. The caller supplies catalogue validation, backend query mapping and
execution. See [ADR 0026](../decisions/0026-filter-line.md).
