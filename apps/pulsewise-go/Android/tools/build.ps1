# Builds PulseWise Go for Android and keeps a numbered copy in Builds\, logged in Builds\BUILDS.md.
# It takes JAVA_HOME (17), ANDROID_HOME, and GRADLE (gradle.bat 8.9) where they are set, else what lies in D:\Android. The key it signs with is this
# computer's own (ANDROID_USER_HOME\debug.keystore): it must not be lost, or an installed app can't be updated, and it goes in no repository.
param([string]$Note = "", [switch]$Offline)
$ErrorActionPreference = "Stop"
$tools = "D:\Android"
foreach ($one in @(("JAVA_HOME", "jdk17"), ("ANDROID_HOME", "sdk"), ("ANDROID_USER_HOME", "user-home"), ("GRADLE_USER_HOME", "gradle-home"), ("GRADLE", "gradle-8.9\bin\gradle.bat"))) {
    if (-not [Environment]::GetEnvironmentVariable($one[0])) { [Environment]::SetEnvironmentVariable($one[0], (Join-Path $tools $one[1])) }
}
$proj = Split-Path $PSScriptRoot -Parent
Push-Location $proj
try {
    $more = @(); if ($Offline) { $more += "--offline" }
    & $env:GRADLE --console=plain --warning-mode=summary @more assembleRelease
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $version = [regex]::Match((Get-Content "app\build.gradle" -Raw), "versionName\s+'([^']+)'").Groups[1].Value
    New-Item -ItemType Directory -Force "Builds" | Out-Null
    $name = "PulseWise-Go-$version-b{0:D2}.apk" -f (@(Get-ChildItem "Builds" -Filter "*.apk").Count + 1)
    Copy-Item "app\build\outputs\apk\release\app-release.apk" "Builds\$name"
    if (-not (Test-Path "Builds\BUILDS.md")) { "# PulseWise Go for Android, builds`n`n| Build | Date | Size | Notes |`n|---|---|---|---|" | Out-File "Builds\BUILDS.md" -Encoding utf8 }
    $kb = [math]::Round((Get-Item "Builds\$name").Length / 1KB)
    "| $name | $(Get-Date -Format 'yyyy-MM-dd HH:mm') | $kb KB | $Note |" | Out-File "Builds\BUILDS.md" -Append -Encoding utf8
    # (The page offers it to Android phones from there; PulseWise Go's install takes it along.)
    Copy-Item "Builds\$name" "..\App\page\pulsewise-go.apk"
    [IO.File]::WriteAllText((Join-Path $proj "..\App\page\pulsewise-go.version"), $version)
    Write-Output "BUILT $name ($kb KB)"
} finally { Pop-Location }
