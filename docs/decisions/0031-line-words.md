# 0031 Words of a list, and quoted column names in the filter line

Status: Proposed (2026-12-31). Decided by Enes, who owns the query language: every place declares its own words and refuses the others with a reason, a declared word is reserved everywhere, and a column with that name is written `"title":x` ([frontendx#5652](https://github.com/dolusoft/frontendx/issues/5652#issuecomment-8249315711), D-11 and D-13). How the package carries it is proposed here. Applies to `grammar: 2` of [ADR 0030](0030-line-conditions.md), which is not released yet. For that grammar it replaces the name rules of [ADR 0026](0026-filter-line.md) and point 3 of [ADR 0028](0028-line-group-keys.md). No principle changes.

## Context

The words of the line are a closed list in the package. A place that needs one of its own, such as `title:` for a widget or `read:` for a prepared read, cannot declare it. Which names are words also depends on the list: `group:admins` filters a column on one list and groups on another. Measured on `next` with `grammar: 2`, on a list with the keys `source`, `no` and `has`:

| Line               | Read today                             |
| ------------------ | -------------------------------------- |
| `title:x`          | the column `title`                     |
| `group:a`          | the column `group`                     |
| `type:log`         | `unknown-key`                          |
| `no:source`        | `not-filterable`, although the column exists |
| `"title":x`        | two `bare-text` problems, so the form is free |
| `"Client Name":x`  | the same                               |

A rule on a column called `source` or `Client Name` cannot be written: `formatLine` leaves it out. This is not rare. The product's 80 standard columns are free of these names, but its vendor catalogue lists raw log fields called `time`, `type`, `source` and `group`.

## Decision

All of it holds for `grammar: 2` only.

### 1. A list declares words

```ts
interface LineWord {
  name: string
  /** Whether this list takes the word. Without it the word is only reserved. */
  offered?: boolean
}
interface LineList {
  words?: readonly LineWord[]
}
interface LineQuery {
  /** The text of every word in the line, by its declared name. */
  words?: Record<string, string>
}
```

- **A word has one text.** `title:"Failed, last day"` is that text; `,`, `!` and `*` are ordinary characters in it. The caller gives the text its meaning and refuses a value it does not know.
- **A repeated word** is `repeated` and the last one counts, as for `type`. A word without a value is `missing-value`.
- `words` is absent when the line has none.
- A consumer keeps one list of all its words and marks the ones each place takes. That is what makes a word reserved everywhere.

### 2. A word is a word on every list

An unquoted name is looked up as a word first. These are words on every list:

- the keys of the language: `source`, `time`, `type`, `no`, `has`, `group`, `measure`, `sort`, `limit`;
- names kept for keys that are decided but not built: `nonempty`, `alert`, `window`, `cooldown`, `threshold`;
- the names in `words`.

A word the list does not take is refused with a new problem reason, `not-here`, also when a column has that name. It never falls back to the column: that fallback is what gives one text two meanings.

The second group is reserved now because grammar 2 has no users yet. Reserving `window` later would change what a stored `window:x` means. If one of them is never built, the cost is a pair of quotes around a like-named column.

### 3. A quoted name is always a column

`"title":x` filters the column `title`. The quote opens the term and the colon follows the closing quote directly. `\"` and `\\` work as in a value. It also names a column that has a space or another character an unquoted name cannot hold: `"Client Name":x`.

A name **in a value** is a column already, so it needs no quotes: `no:source`, `has:title` and `group:group` name columns. This changes `no:source` from `not-filterable` to a null check.

`LineTerm` gets `quotedKey?: true`, so an editor can tell the two apart. `tokenizeLine(text, { grammar: 2 })` reads quoted names; without the option it splits as before.

### 4. Writing

`formatLine` quotes a column name only when it has to: when it is a word, or when an unquoted name cannot hold it. Words are written after `type`, in the order the list declares them. A word the list does not take is left out, as an undeclared key is today.

## Examples

These become conformance cases. The list has `grammar: 2`, the keys `source` and `no`, the words `title` (offered) and `read` (not offered), and the text columns `title`, `source`, `window`, `user` and `Client Name`.

| #  | Line                        | Query                              | Problems        |
| -- | --------------------------- | ---------------------------------- | --------------- |
| 1  | `title:"Failed, last day"`  | `words: { title: 'Failed, last day' }` | none        |
| 2  | `"title":x`                 | `title Equal x`                    | none            |
| 3  | `title:a "title":b`         | `words: { title: 'a' }`, `title Equal b` | none      |
| 4  | `title:a TITLE:b`           | `words: { title: 'b' }`            | `repeated`      |
| 5  | `title:`                    | nothing                            | `missing-value` |
| 6  | `read:logins user:a`        | `user Equal a`                     | `not-here`      |
| 7  | `group:a`                   | nothing                            | `not-here`      |
| 8  | `window:x`                  | nothing                            | `not-here`      |
| 9  | `"window":x`                | `window Equal x`                   | none            |
| 10 | `"Client Name":a,b`         | `Client Name Equal a, Equal b`     | none            |
| 11 | `"source":x source:edge-1`  | `sources: ['edge-1']`, `source Equal x` | none       |
| 12 | `no:source`                 | `source IsNull`                    | none            |
| 13 | `"user":a`                  | `user Equal a`, written back `user:a` | none         |
| 14 | `"nope":x`                  | nothing                            | `unknown-key`   |
| 15 | `"title" :x`                | nothing                            | `bare-text` twice |

## Options considered

- **The column wins where it exists.** One text would name a widget in one place and filter in another. Rejected in ADR 0028 for the same reason.
- **Only the offered words are declared.** Then `title:x` would still be a column wherever no widget is involved.
- **A prefix for columns, `@title:x` or `col.title:x`.** Both can be the start of a real column name today, and a prefix does not help a name with a space.
- **A list or a parser per word.** No word in sight needs one, and a property on `LineWord` can add it later.
- **Quoted names for lists without `grammar`.** They keep reading as before, as ADR 0030 promises.

## Limits

- A word added after this release takes its name from a like-named column. A stored line with that column is then refused with `not-here`, or read as the word where the list takes it.
- A column name with a comma or a parenthesis still cannot be named in `group`, `measure` and `sort`.
- `url~:"…"`, the form chosen for a regular expression (frontendx#4751, D-08), stays free: `~` is no character of an unquoted name.

## Implementation plan

| PR | Content | Needs |
| -- | ------- | ----- |
| A1 | Types, tokenizer, parser, formatter, conformance cases, API report, guide, changelog | this record |
| A2 | The next minor release, with ADR 0030 | A1 |

**P8.** `protocol-line` is 6349 B, 151 B under its budget and ceiling of 6500 B. A1 will probably pass it. This record allows A1 to raise the ceiling once, to 7000 B at most, with the measurement written beside it.

**P9.** `LineProblemReason` gets one more member, so a consumer that maps every reason gets a type error until it adds a text. The reason appears only with `grammar: 2`.

## Trade-off

A column called like a word needs quotes, and a person has to learn that. The refusal can say so: `not-here` on a name that is also a column is where an editor offers the quoted form. In return a word means the same in every place, a place adds its own without a change to the package, and every column can be named.
