import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const windows = process.platform === 'win32'
// On Windows use Git Bash even if the WSL launcher is earlier on PATH.
const bash = windows
  ? resolve(
      execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(),
      '../../../bin/bash.exe'
    )
  : 'bash'
const cwd = import.meta.dirname
const command = 'node argv.mjs --where'
const samples = [
  'srcip:10.0.0.* no:user',
  'source:!Edge-A,Edge-B time:2026-10-28T08:00..2026-10-28T12:00',
  `message:"disk full" user:"O'Brien"`,
  String.raw`message:"a \"b\" in C:\\Logs" user:"O'Brien"`,
  String.raw`message:"Login failed\, user admin" source:"\!lab"`
]

const run = (
  file: string,
  args: string[],
  options: { windowsVerbatimArguments?: boolean; input?: string } = {}
): unknown =>
  JSON.parse(
    execFileSync(file, args, {
      cwd,
      encoding: 'utf8',
      timeout: 15_000,
      ...options
    })
  )

const powershell = (file: string, script: string) =>
  run(file, [
    '-NoLogo',
    '-NoProfile',
    '-NonInteractive',
    '-EncodedCommand',
    Buffer.from(script, 'utf16le').toString('base64')
  ])

// Windows native argv quoting: double the slashes before a literal quote and
// add the slash that quotes it. Double trailing slashes before the end quote.
const windowsArgument = (line: string) =>
  `"${line.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/, '$&$&')}"`

describe('EC-47 filter line argv', () => {
  it.each(samples)('bash delivers %s as one unchanged argument', line => {
    const argument = `'${line.replaceAll("'", "'\\''")}'`
    expect(
      run(bash, ['--noprofile', '--norc', '-s'], {
        input: `${command} ${argument}\n`
      })
    ).toEqual(['--where', line])
  })

  it.skipIf(!windows).each(samples)(
    'PowerShell 7 delivers %s as one unchanged argument',
    line => {
      const argument = `'${line.replaceAll("'", "''")}'`
      expect(
        powershell(
          'pwsh.exe',
          `$PSNativeCommandArgumentPassing = 'Standard'; ${command} ${argument}`
        )
      ).toEqual(['--where', line])
    }
  )

  it.skipIf(!windows).each(samples)(
    'Windows PowerShell 5.1 delivers %s as one unchanged argument',
    line => {
      expect(
        powershell(
          'powershell.exe',
          `node --% argv.mjs --where ${windowsArgument(line)}`
        )
      ).toEqual(['--where', line])
    }
  )

  it.skipIf(!windows).each(samples)(
    'cmd delivers %s as one unchanged argument',
    line => {
      expect(
        run(
          'cmd.exe',
          ['/d', '/v:off', '/s', '/c', `"${command} ${windowsArgument(line)}"`],
          { windowsVerbatimArguments: true }
        )
      ).toEqual(['--where', line])
    }
  )
})
