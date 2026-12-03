#requires -Version 5.1
<#
  Stops the SMART CIVIC processes started by scripts/start-host.ps1.
  Run from anywhere:
    powershell -ExecutionPolicy Bypass -File scripts/stop-host.ps1
#>
[CmdletBinding()]
param(
  [int]$WebPort = 4173
)

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$pgCtl = 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe'
$pgData = Join-Path $root '.pgdata'

foreach ($port in @($WebPort, 4000, 8001)) {
  $connections = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($processId in ($connections | Select-Object -ExpandProperty OwningProcess -Unique)) {
    if ($processId) {
      try {
        Stop-Process -Id $processId -Force -ErrorAction Stop
        Write-Host "  stopped PID $processId on port $port"
      } catch {
        Write-Host "  could not stop PID ${processId} on port ${port}: $($_.Exception.Message)"
      }
    }
  }
}

if (Test-Path $pgCtl) {
  & $pgCtl -D $pgData status *> $null
  if ($LASTEXITCODE -eq 0) {
    & $pgCtl -D $pgData stop -m fast
    if ($LASTEXITCODE -eq 0) { Write-Host '  PostgreSQL stopped' }
  } else {
    Write-Host '  PostgreSQL is not running'
  }
}

Write-Host 'SMART CIVIC is stopped.'
