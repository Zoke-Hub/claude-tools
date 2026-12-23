// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Windows' tar reads the names in a list in its own old character set, so a
// file with an accent or another alphabet in its name isn't found; and zipping
// a folder, it spoils an accent and crashes on another alphabet. Such a list or
// folder is zipped by this script instead, run by the PowerShell every Windows
// has. It reads the list as tar does: a path a line, from the folder it runs
// in, and "-C" on a line of its own before a folder to go on from; or takes
// every file of -Folder, a folder in the one it runs in. A file it can't read
// is named and the zip isn't left behind.
export const ZIP_SCRIPT = `param([string]$Zip, [string]$List, [string]$Folder)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$from = (Get-Location).ProviderPath
if ($Folder) {
  $cut = $from.TrimEnd('\\').Length + 1
  $lines = [IO.Directory]::GetFiles([IO.Path]::Combine($from, $Folder), '*', 'AllDirectories') | ForEach-Object { $_.Substring($cut) }
} else { $lines = [IO.File]::ReadAllLines($List, [Text.Encoding]::UTF8) }
$bad = @()
$out = [IO.File]::Open($Zip, 'Create')
$pack = New-Object IO.Compression.ZipArchive($out, [IO.Compression.ZipArchiveMode]::Create, $false, [Text.Encoding]::UTF8)
try {
  $isFolder = $false
  foreach ($line in $lines) {
    if ($line -eq '') { continue }
    if ($isFolder) { $from = $line; $isFolder = $false; continue }
    if ($line -ceq '-C') { $isFolder = $true; continue }
    try {
      $path = [IO.Path]::GetFullPath([IO.Path]::Combine($from, $line))
      $in = [IO.File]::Open($path, 'Open', 'Read', 'ReadWrite')
      try {
        $entry = $pack.CreateEntry($line.Replace('\\', '/'), [IO.Compression.CompressionLevel]::Fastest)
        $when = [IO.File]::GetLastWriteTime($path)
        if ($when.Year -ge 1980 -and $when.Year -lt 2108) { $entry.LastWriteTime = $when }
        $to = $entry.Open()
        try { $in.CopyTo($to, 1048576) } finally { $to.Dispose() }
      } finally { $in.Dispose() }
    } catch { $bad += $line + ': ' + $_.Exception.Message }
  }
} finally { $pack.Dispose(); $out.Dispose() }
if ($bad.Count) { Remove-Item -LiteralPath $Zip; $bad | ForEach-Object { Write-Output $_ }; exit 1 }
`

// Unpacking has the same trouble on Windows, so Claude is told what to use.
export const UNZIP_WINDOWS = "on Windows with PowerShell's `Expand-Archive -LiteralPath`: its tar and Git Bash's unzip spoil names with accents"

// Names Windows' tar can't read: one goes beyond plain ASCII.
export const isBeyondTar = (names: readonly string[]) => names.some(n => /[^\x20-\x7e]/.test(n))
