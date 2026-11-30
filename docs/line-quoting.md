# Passing a filter line in a shell

Pass the line as one argument. The outer quotes belong to the shell. Quotes
after a filter key belong to the [filter line](guide/filter-line.md) and
must reach the program. The examples use the `gecko` native executable.

## Bash

Wrap the line in single quotes. For an apostrophe in its value, end the shell
quote, insert `\'`, and reopen the quote.

```bash
gecko dataview search --where 'srcip:10.0.0.* no:user'
gecko dataview search --where 'message:"disk full" user:"O'\''Brien"'
```

## PowerShell 7.3 and later

Use a single-quoted string and double any apostrophe inside it. In
`Standard` mode PowerShell preserves the inner double quotes when calling a
native executable. The default `Windows` mode does so for an `.exe`.

```powershell
$PSNativeCommandArgumentPassing = 'Standard'
gecko dataview search --where 'srcip:10.0.0.* no:user'
gecko dataview search --where 'message:"disk full" user:"O''Brien"'
```

## Windows PowerShell 5.1

For a literal line, use the stop-parsing token after the executable. Use
double quotes around the argument and `\"` for each double quote that
should reach the executable.

```powershell
gecko.exe --% dataview search --where "srcip:10.0.0.* no:user"
gecko.exe --% dataview search --where "message:\"disk full\" user:\"O'Brien\""
```

## cmd

Use double quotes around the argument and `\"` for each literal double
quote. Run with delayed expansion off (`cmd /v:off`) to preserve `!`.

```batch
gecko.exe dataview search --where "srcip:10.0.0.* no:user"
gecko.exe dataview search --where "source:!Edge-A,Edge-B time:2026-10-28T08:00..2026-10-28T12:00"
gecko.exe dataview search --where "message:\"disk full\" user:\"O'Brien\""
```

For the two legacy Windows examples, if a literal double quote follows
backslashes, double those backslashes before adding the backslash for the
quote. Double backslashes immediately before the closing outer quote as
well. Both `cmd` and Windows PowerShell's stop-parsing mode expand
`%NAME%`. Prefer direct process arguments or a file input supported by the
application for arbitrary text that could be interpreted by the shell.

References: [Bash quoting](https://www.gnu.org/software/bash/manual/html_node/Quoting.html),
[PowerShell native argument passing](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_parsing),
[cmd](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd),
and [Windows native argv rules](https://learn.microsoft.com/en-us/cpp/c-language/parsing-c-command-line-arguments).
