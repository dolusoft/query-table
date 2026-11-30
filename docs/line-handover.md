# Filter line handover

[ADR 0026](decisions/0026-filter-line.md) sets the protocol boundary.
[Filter lines](guide/filter-line.md) describes the public entry and
[Passing a filter line in a shell](line-quoting.md) records the argument
forms the shell tests cover.

- Derive the list's columns from the existing `QueryDeclaration` and
  declare the reserved keys separately. A source-and-time picker can
  declare those two keys with no columns.
- Bind `TimeReader` to the existing clock, zone, locale and preset
  catalogue. Keep the preset id for the picker and use its resolved
  bounds for the request. Keep ISO for shared URLs. Reuse the existing
  locale fallback if its meridiem text does not round-trip.
- Send parsed and structured queries through the same validation and
  mapping. The source and type catalogues, live-view restrictions,
  one-source selection, and backend grouping are consumer decisions.
  Retain structured-only column rules when applying text to the screen.
- Recheck saved filters, screen and terminal parity, and the source/time
  picker against the exact published package version during adoption.
  Conformance cases `L01`–`L15` pin the shared grammar and diagnostics.
