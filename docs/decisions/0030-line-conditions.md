# 0030 One term of the filter line is one condition

Status: Accepted (2026-12-31) by Enes, who owns the query language. The meaning was decided before ([frontendx#4751](https://github.com/dolusoft/frontendx/issues/4751#issuecomment-8249315255), D-07: a comma means "or", separate terms mean "and", a bare value means "equal"). This record says how the package carries it. Extends [ADR 0026](0026-filter-line.md). No principle changes.

## Context

`parseLine` returns the rules of all terms in one flat list, so a consumer cannot tell `app:a,b` from `app:a app:b`. The rules of one field then combine as in [C-17](../../contract/rules.md#c-17-several-rules-for-one-field): with OR, or with AND when all are negative. Measured on 3.27.0, on a list where `user` has the default `Contains`, `app` has the default `Equal`, and `port` offers comparisons:

| Line                       | Read today                         | Written back          |
| -------------------------- | ---------------------------------- | --------------------- |
| `app:a app:b`              | `Equal a`, `Equal b`: a or b       | `app:a,b`             |
| `port:>80 port:<443`       | both rules: above 80 or below 443  | the same text         |
| `active:true,false`        | `bad-value`                        |                       |
| `day:2026-01-01,2026-02-01` | one date with a comma in it       | the same text         |
| `day:!2026-01-01`          | the date text `!2026-01-01`        | the same text         |
| `user:a`                   | `Contains a`                       | `user:*a*`            |
| the rule `Equal a` on `user` |                                  | `user:a`, which reads back as `Contains a` |

`frontendx` already works around the first two in its command line by reading every term again on its own. Its screen does not, so one text has two meanings.

## Decision

### 1. A list opts in

```ts
interface LineList {
  /** `2` reads and writes the line as ADR 0030 says. Absent: as before. */
  grammar?: 2
}
```

A list without it reads and writes every line as before, byte for byte. The changes below come together: a list with only some of them would be one more meaning for the same text.

### 2. The result has one condition per term

```ts
interface LineCondition {
  rules: FilterRule[]
}
interface LineQuery {
  // the fields of today, then:
  where?: LineCondition[]
}
```

- **Conditions combine with AND**, on the same column too. `port:>80 port:<443` is both bounds, and `app:a app:b` is both values. No condition replaces another.
- **Inside a condition**, all rules are positive and combine with OR, or all are negative and combine with AND ("none of these"). A term that mixes them, `app:a,!b`, is `bad-value`, as it already is for numbers. So is a text list with a value that says nothing, `app:a,*`: the value was dropped without a message before.
- `no:` and `has:` are a condition with one rule.
- `where` holds the conditions in text order, and is absent when the line has none. `filters` is `[]` on such a list: two copies of the same conditions could disagree after a caller changes one.

`LineCondition` is an object and not a bare array because its shape cannot change later ([ADR 0019](0019-release-version-policy.md)).

### 3. A bare value is `Equal`

`user:a` is `Equal a` on every column, whatever its `filterDefaultCondition`. Contains is written `user:*a*`. The default condition of a column still applies to the table's filter input, which this record does not touch.

### 4. `bool`, `date` and `datetime` take a list and `!`, as numbers do

`active:true,false` and `day:2026-01-01,2026-02-01` are two values each. Without this, "either of two dates" would have no text once separate terms mean AND. The rules of a number list hold: a blank segment is skipped, and one value that does not read refuses the term. `day:!2026-01-01` is `NotEqual`; today the `!` is read as part of the date, and `frontendx` corrects that in its command line.

### 5. Writing

`formatLine` writes the conditions of `where` in their order, one term each, and never joins two of them. On such a list it does not read `filters`.

Every condition `parseLine` returns can be written. A condition a caller builds itself may have no one-term form, such as `IsNull` together with `Equal a`. It is left out whole, since a part of it would be another filter. A caller that shows its own conditions as a line compares them with what the written line reads back as, and says which one the line cannot hold.

## Stored filters

A stored view holds flat rules and keeps its meaning. The consumer turns them into conditions, because it knows how it evaluated them: the package does not guess. In `frontendx`:

| Stored rules of one field                 | Evaluated today as             | Conditions                      |
| ----------------------------------------- | ------------------------------ | ------------------------------- |
| values only                               | OR                             | one, written with commas        |
| all negative                              | AND                            | one, written with commas        |
| comparisons in one direction              | the loosest bound              | one, with that bound            |
| any with `IsNull`, `IsNotNull`, `Between` | AND                            | one per rule                    |
| positive mixed with negative, or opposite bounds | refused, or an error    | stays refused, with a reason    |

Stored or shared **text** changes where it repeats a column. `app:a app:b` becomes AND, and so do the `active:true active:false` and `day:… day:…` links the formatter itself wrote. This is accepted in D-07.

## Examples

These become conformance cases for a list with `grammar: 2`. `,` stands between the rules of one condition and `;` between conditions.

| #  | Line                         | `where`                                        | Written back    |
| -- | ---------------------------- | ---------------------------------------------- | --------------- |
| 1  | `app:a,b`                    | `Equal a, Equal b`                             | the same        |
| 2  | `app:a app:b`                | `Equal a; Equal b`                             | the same        |
| 3  | `port:>80 port:<443`         | `GreaterThan 80; LessThan 443`                 | the same        |
| 4  | `app:a port:80 app:b`        | `Equal a; Equal 80; Equal b`                   | the same        |
| 5  | `app:!a,!b`                  | `NotEqual a, NotEqual b`                       | the same        |
| 6  | `app:!a app:!b`              | `NotEqual a; NotEqual b`                       | the same        |
| 7  | `app:a,!b`                   | none, `bad-value`                              |                 |
| 8  | `user:a`                     | `Equal a`                                      | the same        |
| 9  | `user:*a*,b`                 | `Contains a, Equal b`                          | the same        |
| 10 | `active:true,false`          | `Equal true, Equal false`                      | the same        |
| 11 | `active:true,maybe`          | none, `bad-value`                              |                 |
| 12 | `day:2026-01-01,2026-02-01`  | `Equal 2026-01-01, Equal 2026-02-01`           | the same        |
| 13 | `day:!2026-01-01`            | `NotEqual 2026-01-01`                          | the same        |
| 14 | `no:app has:user`            | `IsNull; IsNotNull`                            | the same        |
| 15 | `port:>80,<443`              | none, `bad-value`                              |                 |

## Options considered

- **A term number on each `FilterRule`.** It puts a fact of the line into the type every table and backend uses.
- **`where` for every list, beside `filters`.** Two copies of one truth. A caller that replaces `filters` and formats the query would get the old conditions back without a message.
- **The new meaning for every list, without an opt-in.** Every consumer would change on an upgrade that is a minor version.
- **A separate option per change.** One text would have as many readings as there are combinations.

## Limits

- **A list of ranges or comparisons is still refused** (example 15, and `ip:10.0.0.0/24,10.1.0.0/24`), so "in either of two networks" has no text. Text that is refused can be given a meaning later. With `>`, a list would also hide a decimal comma, as C-16 explains.
- `app:a app:b` on a column with one value matches nothing. The package accepts it; an editor can suggest the comma.
- The other limits of [ADR 0027](0027-line-escape.md) stand, except two that now have a form: `Equal` on a column whose default is `Contains`, and `NotEqual` on a date.
- New reserved words, and a way to name a column that is called like one, are a separate record.

## Implementation plan

| PR | Content | Needs |
| -- | ------- | ----- |
| A1 | Types, parser, formatter, conformance cases, API report, guide, changelog | this record |
| A2 | The next minor release, together with the reserved words | A1 |

**P8.** `protocol-line` is 5993 B with a budget of 6292 B and a ceiling of 6500 B. A1 measures it and raises a number only with a reason.

## Trade-off

A consumer declares one more property, maps `where` in place of `filters`, and converts its stored views once. A consumer that opts in and keeps reading `filters` would show unfiltered rows, so both changes belong in one pull request with a test. In return the screen, the command line and later the alert rules read one text the same way, and the workaround in `frontendx` can go.
