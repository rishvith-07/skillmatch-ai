[CmdletBinding()]
param([switch]$Baseline, [switch]$Check, [switch]$Install)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$venv = Join-Path $root '.venv\Scripts\python.exe'
$launch = Join-Path $PSScriptRoot 'dev.py'
$flags = @()
if ($Baseline) { $flags += '--baseline' }
if ($Check) { $flags += '--check' }
if ($Install) { $flags += '--install' }
if (Test-Path -LiteralPath $venv) {
    & $venv $launch @flags
} elseif (Get-Command py -ErrorAction SilentlyContinue) {
    & py -3.12 $launch @flags
} elseif (Get-Command python -ErrorAction SilentlyContinue) {
    & python $launch @flags
} else {
    throw 'Install Python 3.12 and Node.js 24, then restart this terminal.'
}
exit $LASTEXITCODE
