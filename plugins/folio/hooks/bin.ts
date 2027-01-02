// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import type { EngineInterface } from 'claude-code'

// Moves files Folio no longer needs to the Recycle Bin or the Trash, where the
// person can still get them back. Never a hard delete: where the bin can't take
// a file (none found, it deletes at once, the file is too big for it), the
// file is left where it is.

type Platform = 'windows' | 'macos' | 'linux' | 'unknown'

export async function platformOf($: EngineInterface): Promise<Platform> {
  try {
    const p = (await $.session.info()).platform
    if (p === 'windows' || p === 'macos' || p === 'linux') return p
    if (p === 'wsl') return 'linux'
  } catch {
    // No session yet: the environment says.
  }
  try {
    if ((await $.env.get('OS')) === 'Windows_NT') return 'windows'
    const ran = await $.process.run(['uname', '-s'], { timeoutMs: 5000 })
    const name = ran.stdout.trim()
    if (name === 'Darwin') return 'macos'
    if (name === 'Linux') return 'linux'
  } catch {
    // Nothing to ask.
  }

  return 'unknown'
}

// A PowerShell single-quoted string.
const quoted = (s: string) => `'${s.replace(/'/g, "''")}'`

// What PowerShell runs: each file to the Recycle Bin of its drive, only where
// that bin keeps files (not set to delete at once, no policy against it) and
// the file is well within its size, since Windows deletes a file too big for
// the bin outright, with no question when asked for no dialogs. One line back
// per file: "binned", or "keep" and why.
function windowsScript(paths: readonly string[]): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName Microsoft.VisualBasic',
    "$policy = Get-ItemProperty -LiteralPath 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer' -ErrorAction SilentlyContinue",
    '$volumes = Get-CimInstance Win32_Volume',
    `foreach ($p in @(${paths.map(p => quoted(p.replace(/\//g, '\\'))).join(', ')})) {`,
    '  try {',
    "    if ($policy -and $policy.NoRecycleFiles -eq 1) { \"keep`t$p`tthe bin is turned off\"; continue }",
    '    $f = Get-Item -LiteralPath $p',
    '    $root = [System.IO.Path]::GetPathRoot($f.FullName)',
    '    $vol = $volumes | Where-Object { $_.Name -eq $root } | Select-Object -First 1',
    "    $guid = [regex]::Match([string]$vol.DeviceID, '\\{[^}]+\\}').Value",
    "    if ($guid -eq '') { \"keep`t$p`tno bin found for the drive\"; continue }",
    '    $bin = Get-ItemProperty -LiteralPath "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\$guid"',
    "    if ($bin.NukeOnDelete -eq 1) { \"keep`t$p`tthe bin deletes at once\"; continue }",
    "    if ([double]$f.Length -ge [double]$bin.MaxCapacity * 1MB * 0.9) { \"keep`t$p`ttoo big for the bin\"; continue }",
    "    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($f.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')",
    '    "binned`t$p"',
    '  } catch { "keep`t$p`t$($_.Exception.Message)" }',
    '}',
  ].join('\n')
}

// PowerShell's -EncodedCommand: the script as UTF-16LE, in base64.
export function encoded(script: string): string {
  let bytes = ''
  for (let i = 0; i < script.length; i++) {
    const c = script.charCodeAt(i)
    bytes += String.fromCharCode(c & 255, c >> 8)
  }

  return btoa(bytes)
}

async function binOnWindows($: EngineInterface, paths: readonly string[]): Promise<void> {
  await $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded(windowsScript(paths))], {
    timeoutMs: 120_000,
  })
}

// The Trash of the person's home: a file moved there in one step (the same
// disk), else Finder's own delete, which moves it there too.
async function binOnMac($: EngineInterface, home: string, path: string): Promise<void> {
  const name = path.split('/').pop() ?? 'file'
  const trash = `${home}/.Trash`
  const free = async (n: string) => !(await $.fs.exists(`${trash}/${n}`).catch(() => true))
  let target = name
  for (let i = 2; !(await free(target)) && i < 100; i++) target = name.replace(/(\.[^.]*)?$/, ` ${i}$1`)
  try {
    if (await free(target)) {
      await $.fs.rename(path, `${trash}/${target}`)

      return
    }
  } catch {
    // Not on the same disk, or not allowed: Finder moves it.
  }
  await $.process.run(['osascript', '-e', 'on run argv', '-e', 'tell application "Finder" to delete (POSIX file (item 1 of argv))', '-e', 'end run', path], { timeoutMs: 30_000 })
}

// Moves `paths` to the bin, as far as the computer allows; answers the ones
// that are gone from where they were (each checked after).
export async function moveToBin($: EngineInterface, home: string, paths: readonly string[]): Promise<string[]> {
  if (paths.length === 0) return []
  const platform = await platformOf($)
  if (platform === 'unknown') return []
  try {
    if (platform === 'windows') await binOnWindows($, paths)
    for (const path of platform === 'windows' ? [] : paths) {
      if (platform === 'macos') await binOnMac($, home, path).catch(() => {})
      else await $.process.run(['gio', 'trash', path], { timeoutMs: 30_000 }).catch(() => {})
    }
  } catch {
    // Whatever moved is found below; the rest stays.
  }
  const gone: string[] = []
  for (const path of paths) if (!(await $.fs.exists(path).catch(() => true))) gone.push(path)

  return gone
}
