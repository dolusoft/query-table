# 0027 An escape for a comma, `!` and `*` in the filter line

Status: Accepted (2026-12-28), decided by Enes ([frontendx#4751](https://github.com/dolusoft/frontendx/issues/4751) D-02). Extends the quoting of [ADR 0026](0026-filter-line.md). No principle changes.

## Context

A filter built from a cell value is written as a filter line, shared as a link and read again. The line reads a comma as the end of a value and `!` and `*` as operators, inside quotes too, so three filters came back as other filters, without a problem being reported ([frontendx#5521](https://github.com/dolusoft/frontendx/issues/5521)):

| Rule                             | Written as                           | Read back as                               |
| -------------------------------- | ------------------------------------ | ------------------------------------------ |
| `Equal` `Login failed, user admin` | `message:"Login failed, user admin"` | `Equal` `Login failed`, `Equal` `user admin` |
| `Equal` `!important`             | `message:!important`                 | `NotEqual` `important`                     |
| `Equal` `*.exe`                  | `message:*.exe`                      | `EndsWith` `.exe`                          |

Source names had the same problem. `frontendx` solved it for them outside the package, with `\,` and `\!` inside quotes.

## Decision

- **The rule.** Inside a quoted value of the line, `\,`, `\!` and `\*` are the characters themselves, not operators. It holds for the values of a column and for the names of `source:`. `\\` and `\"` keep their meaning, and a backslash before any other character is dropped, as before. An operator and an escaped character can stand in one value: `message:"!*a\,b*"` is `NotContains` `a,b`.
- **Only inside quotes.** A backslash outside quotes is an ordinary character, and people type it: `path:C:\temp*` is every path that starts with `C:\temp`. An escape there would change lines, links and saved filters that work today. `dstport:80,443` stays two values.
- **Writing.** `formatLine` escapes a value only when it would otherwise read back as something else. Then every comma, `!` and `*` of that value is escaped and the term is quoted; the other values of the term are written as they are. In a source name only a comma, and a `!` that would start the term, are escaped. A line that already came back the same is written byte for byte as before.
- **On a column that is not text** an escaped comma is a character of the value too, so `dstport:"80\,443"` is no number and is reported as `bad-value`.
- **The API does not change.** `LineTerm.value` is still the text without its quotes and backslashes; the escapes are read from `LineTerm.raw`. `quoteLineValue` still quotes text whose operators are meant. To write one literal value or source name, format a query that holds only it.

## Compatibility

The meaning changes for one kind of text: a quoted value, written by hand, that already holds `\,`, `\!` or `\*`. The backslash was dropped there and the character read as an operator; now it is literal. The formatter never wrote such text: it writes a backslash as `\\`, and `"a\\,b"` is still `a\` and `b`.

A reader of an older version reads an escaped line as it read the unescaped one: as another filter, without a problem.

## What a line still cannot carry

The rule covers the three characters and nothing else. These rules still do not come back the same, and no further syntax is added for them:

- A value with whitespace at its start or end: the grammar trims it.
- On a text column that offers comparisons or `Between`, a value whose written form starts with an offered `>`, `>=`, `<` or `<=`, or holds one `..`: `>=5`, `1..2`. Quotes do not change that. `GreaterThan` `=5` is likewise read as `>=` `5`.
- A condition the line has no form for: `Equal` on a column whose default is `Contains`, which has no operator, and `NotEqual` on a `date` or `datetime` column, whose `!` is read as text.
- An empty value, and source names that differ only in case, which are one source.
- The noncharacters U+FDD1, U+FDDA and U+FDDC, which the line module uses inside itself to hold an escaped character. Unicode reserves them for such use.

## The table's filter inputs keep no escape

The text typed into a column's filter input has no escape syntax, on purpose: a comma always splits, and a leading or trailing star is an operator (`grammar/shortcuts.ts`). This record does not change it. The input is short text a person types and sees, with a condition menu beside it; the line is the form that is stored and shared, and has quotes to hold the rule. `parseFilterInput` and the default entry of the package are as they were.

## Options considered

- **An escape outside quotes too.** One rule everywhere, but `C:\*` and every other path in a saved line would change its meaning.
- **Quotes that make the whole value literal.** `message:"*disk full*"` is `Contains` `disk full` today, and quotes are the only way to write a value with a space.
- **The escape in `parseShortcuts`.** It would give the filter inputs an escape as well, and its size to every table.

## Trade-off

Text with a comma is a little harder to read in the line: `message:"Login failed\, user admin"`. In return a filter made from a cell is the same filter for whoever opens the link.
