# Back up the already-deployed server. This script never deploys or pulls code.
$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
$identity = 'C:\OracleSSH\has-station\ssh-key-2026-11-08.key'
$server = 'ubuntu@159.54.164.192'
function Check-Command([string]$description) {
    if ($LASTEXITCODE -ne 0) { throw "$description failed (exit $LASTEXITCODE)." }
}

$health = Invoke-RestMethod -Uri 'https://has-station.com/api/ready' -TimeoutSec 20
if ($health.status -ne 'ready') { throw 'Server is not ready. Fix deployment before backing it up.' }
$snapshotText = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'package-server-backup.py') -Raw |
    & ssh -o BatchMode=yes -i $identity $server 'python3 -'
Check-Command 'Server snapshot'
$snapshot = ($snapshotText -join "`n") | ConvertFrom-Json
if ($snapshot.archive -notmatch '^/home/ubuntu/has-station-backups/source-[0-9TZ]+\.tar\.gz$') { throw 'Unexpected snapshot path.' }
$staging = Join-Path $workspace ('private-migration\github-backup-' + $snapshot.timestamp + '-' + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $staging -Force | Out-Null
try {
$archive = Join-Path $staging 'source.tar.gz'
& scp -i $identity "${server}:$($snapshot.archive)" $archive
Check-Command 'Downloading deployed snapshot'
$checkout = Join-Path $staging 'repository'
& gh repo clone hasstationadmin/has-station $checkout -- --branch main --single-branch --quiet
Check-Command 'Opening GitHub backup repository'
& git -C $checkout config core.autocrlf false
Check-Command 'Preserving deployed file bytes'

# Remove tracked files only in this newly-created staging checkout, preserving .git.
$checkoutRoot = [IO.Path]::GetFullPath($checkout) + [IO.Path]::DirectorySeparatorChar
$tracked = @(& git -C $checkout ls-files)
Check-Command 'Reading backup index'
foreach ($relative in $tracked) {
    # The iPhone app and its cloud build live only on GitHub, not on the server.
    if ($relative -match '^(mobile|\.github)/') { continue }
    $target = [IO.Path]::GetFullPath((Join-Path $checkout $relative))
    if (-not $target.StartsWith($checkoutRoot, [StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe staging file path.' }
    Remove-Item -LiteralPath $target -Force
}
& tar -xzf $archive -C $checkout
Check-Command 'Extracting deployed snapshot'
& git -C $checkout add --all
Check-Command 'Staging deployed source'
& git -C $checkout -c user.name=hasstationadmin -c user.email=hasstationadmin@users.noreply.github.com commit --quiet -m "Backup deployed server snapshot $($snapshot.timestamp)"
Check-Command 'Saving backup commit'
& git -C $checkout push origin main
Check-Command 'Uploading GitHub backup (no force push; retry if another backup advanced main)'
Write-Host "GitHub backup complete: $($snapshot.files) deployed files, $($snapshot.timestamp)."
} finally {
    # Staging holds a full clone; GitHub and the server keep the snapshot.
    $stagingRoot = [IO.Path]::GetFullPath((Join-Path $workspace 'private-migration')) + [IO.Path]::DirectorySeparatorChar
    if ([IO.Path]::GetFullPath($staging).StartsWith($stagingRoot, [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue
    }
}
