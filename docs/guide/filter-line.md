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
`quoteLineValue` adds filter-line quotes around one value for insertion.
See [shell quoting](../line-quoting.md) when passing a complete line as an
argument. The caller supplies catalogue validation, backend query mapping and
execution. See [ADR 0026](../decisions/0026-filter-line.md).
