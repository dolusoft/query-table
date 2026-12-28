# Filter lines

Use `@dolusoft/query-protocol/line` to read and write the same filter text in a
screen and a command. A list declares which reserved keys and columns it
understands. Column values use the existing column grammar.

```ts
import { formatLine, parseLine, type LineList } from '@dolusoft/query-protocol/line'

const list = {
  reservedKeys: ['source', 'no'],
  columns: [
    { field: 'port', type: 'integer', filterConditions: ['GreaterThanOrEqual'] },
    { field: 'user', filterDefaultCondition: 'Equal' }
  ]
} satisfies LineList

const { query, problems } = parseLine('source:edge-1 port:>=1024 no:user', list)
const text = formatLine(query, list)
```

Available reserved keys are `source` (inclusion or exclusion), `time`, `type`,
`no` (null) and `has` (non-null). An enabled reserved key takes precedence over
a column with the same name. Other column keys are matched case-insensitively,
and the structured rule carries the declared field spelling. Comparisons and
`..` ranges use the conditions offered by the column. Use decimal notation
for numbers, including numbers in lists and range bounds.

## A comma, `!` or `*` in a value

A comma ends a value, and `!` and `*` are operators, inside quotes too. To
write one as a character, quote the value and put a backslash before it:

| Text                                  | Meaning                            |
| ------------------------------------- | ---------------------------------- |
| `message:"Login failed\, user admin"` | one value with a comma             |
| `message:"\!important"`               | the text `!important`              |
| `message:"\*.exe"`                    | the text `*.exe`                   |
| `message:"*a\,b*,c"`                  | contains `a,b`, or `c`             |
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
