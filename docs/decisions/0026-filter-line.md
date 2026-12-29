# 0026 The filter line as a protocol subpath

Status: Accepted (2026-11-30). Zahid approved the decision on Enes's behalf after Enes was informed verbally. Amends P4, P11 and P14. How the formatter writes a line that both includes and excludes sources is amended on 2026-12-28 (amendment below). [ADR 0027](0027-line-escape.md) adds an escape for a comma, `!` and `*` inside quotes.

## Context

Data View, logs and audits use a line such as `source:edge-1 time:24h action:deny`. The line is parsed in `frontendx`. Its column values already use the grammar of `@dolusoft/query-protocol`, but the surrounding keys, quoting and time handling are available only to the application. The terminal currently builds a line and asks a Data View tab to validate it. Sharing the grammar lets both callers read the same text with the same list capabilities and time inputs.

The inventory also found a consumer that has a smaller vocabulary. Backup Forensic Signing uses `source:` and `time:` to select one source and a period. Data View is therefore one declaration of a list, alongside other lists with their own capabilities.

## Decision

- **An opt-in protocol entry.** Publish the parser, formatter, tokenizer and value quoting helper at `@dolusoft/query-protocol/line`. The `./line` entry reuses the protocol's rule types and column grammar. The default entry and `./local` have no import path to it. Like the evaluator in [ADR 0008](0008-local-query-evaluation.md), this is a language facility for consumers. The plugins in [ADR 0003](0003-two-plugins-shared-contract.md) and the table composition in [ADR 0021](0021-data-table.md) keep consuming structured queries.
- **Capabilities come from the list.** `parseLine(text, list)` takes a `LineList` that declares the available reserved keys and filterable columns, their types, default conditions and offered operators. The consumer chooses which of `source`, `time`, `type`, `no` and `has` it supports. A declared reserved key takes precedence over a like-named column. A list with neither a `source` key nor a `source` column reports `unknown-key` for `source:edge-1`. Key and column matching remain case-insensitive, and a column rule carries the declared field spelling. Source and type catalogues, live-view restrictions and single-source selection belong to the caller. Columns hidden by a reserved key can still be set and preserved through the consumer's structured query path.
- **Time comes from the caller.** A `TimeReader` resolves and formats preset names, converts wall-clock text to UTC and back, and provides the calendar-period conversions used by the line. The caller supplies the clock when a relative preset is resolved, along with the time zone, locale and preset catalogue. The application adapter can keep using its date helpers and `dayjs`. The protocol package adds zero dependencies and relies only on the supplied time inputs. Preserve the current preset aliases, localised and ISO wall-clock input, whole day/month/year forms and the exclusive upper bound of an explicit range. Shared links can keep using the ISO form.
- **The line produces structured data and diagnostics.** Preserve the existing term order and offsets, quoting and escaping, source inclusion and exclusion, column shortcuts, offered comparisons and ranges, and `no:`/`has:` null checks. Column values continue through `parseFilterInput` or the existing two-bound grammar. Parsing returns the successfully read terms and ordered problems with the original term spans. The parser reports `bare-text`, `unknown-key`, `not-filterable`, `bad-value`, `missing-value`, `unclosed-quote` and `repeated`. A repeated valid `time` or `type` reports the repetition and uses the last valid value. The UI can apply the valid subset. The command caller can refuse a line with problems before issuing a request. When one line both includes and excludes sources, as in `source:c source:!a`, formatting the query writes both terms, the included sources first (amended below). Backend grouping and the translation to operators such as `In` and `Matches` remain with the backend adapter.
- **One structured command declaration.** `frontendx` keeps the pilot's `QueryDeclaration` and its structured request validation. The integration derives the line's columns from the existing capability declaration and supplies the list's reserved line keys and time interface. Command flags and structured-query reserved names keep their own namespace. Both input forms reach the same validation and request mapping. The application retains its URL binding, labels, icons, colours and editor interactions. The pure token and suggestion data can be shared through the line entry.

## Compatibility and checks

- Port the existing line cases and publish conformance cases that pair input text with a list declaration and expected structured values or problems. Include absent keys, collisions, case matching, negative and mixed lists, quoting, ranges, IPv4/IPv6 and caller-provided time. Keep the screen and command cases over the same declared capabilities. Cover Backup Forensic Signing's source/time subset through the consumer adapter.
- Pin formatter/parser round trips for values the line can express. The 3.18.0 to 3.24.1 upgrade measurement reproduced exponent spellings generated by the old formatter that the newer decimal grammar rejects. Use accepted decimal spellings for numeric rules and suggestions, including lists, comparisons and range bounds. Preserve the older saved-filter migration in the consumer and verify it independently during the pin upgrade.
- Exercise the documented line examples through argument round trips in PowerShell 5.1, PowerShell 7, bash and cmd. Shell argument handling belongs to the caller, and the parser receives the resulting string.
- Give the new entry its own API report and size fixture. Export from `./line` every protocol type its signatures expose, such as `FilterRule`, `FilterColumn` and `FilterCondition`, so its report has no `ae-forgotten-export` warning. Verify its export, dependency and entry graphs and the published conformance assets. The public addition ships in the next minor under [ADR 0019](0019-release-version-policy.md).

## Principles

The following amendments precede implementation.

- **P4.** Describe the line as an optional text form that is read into structured query input. Transport, storage, request mapping and evaluation remain consumer concerns.
- **P11.** State that `./line` uses the same zero-dependency protocol package, with time supplied through `TimeReader`.
- **P14.** Give `./line` access to protocol types and the column grammar. Keep the default entry and `./local` independent of it.

## Alternatives and trade-off

A separate package would add a release to coordinate with each change in the column grammar. Keeping the parser in `frontendx` would require headless callers to depend on its application helpers or duplicate the grammar. A subpath keeps one version for the language and adds a surface that needs its own API and conformance checks. Consumers supply the context that gives the same text the same meaning across the screen and terminal.

## Scope

This record defines the boundary and compatibility requirements. Implementation, release and `frontendx` adoption follow in their respective changes.

## Amendment: formatting keeps the source exclusion (2026-12-28)

This record said that formatting a query with both included and excluded sources writes only the included ones: `source:c source:!a` came back as `source:c`, so an exclusion the user typed disappeared without a message when the line was written again.

Decided on 2026-12-01 ([query-table#292](https://github.com/dolusoft/query-table/issues/292)): formatting keeps the exclusion. The included sources are written first and the excluded ones as a second `source:` term, so `source:c source:!a` stays the same through parsing and formatting, and `source:!a source:c` is written in that order too. Refusing such a line with a problem was rejected as needless friction. Parsing does not change: it already read both.
