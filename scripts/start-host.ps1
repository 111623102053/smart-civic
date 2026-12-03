#requires -Version 5.1
<#
  Starts the SMART CIVIC production stack on this machine:
    - PostgreSQL (local cluster in .pgdata, port 5433)
    - NestJS API                (port 4000, proxied by the web server)
    - FastAPI AI service        (port 8001, called by the API)
    - Built React web app       (0.0.0.0:4173, the LAN-facing entry point)

  Run from anywhere:
    powershell -ExecutionPolicy Bypass -File scripts/start-host.ps1
#>
[CmdletBinding()]
param(
  [switch]$Build,
  [int]$WebPort = 4173
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'
$pgData = Join-Path $root '.pgdata'
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Test-Port([int]$Port) {
  return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Port([int]$Port, [int]$Seconds = 45) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-Port $Port) { return $true }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Start-Background([string]$Name, [string]$WorkDir, [string]$Command) {
  $out = Join-Path $logDir "$Name.log"
  # Redirection happens inside cmd.exe, so Start-Process returns immediately.
  $wrapped = "cd /d `"$WorkDir`" && $Command >> `"$out`" 2>&1"
  $process = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', $wrapped) -WindowStyle Hidden -PassThru
  Write-Host "  started $Name (PID $($process.Id))"
}

if ($Build) {
  Write-Host 'Stopping any running instance before rebuilding...'
  & (Join-Path $PSScriptRoot 'stop-host.ps1') -WebPort $WebPort | Out-Host
  Write-Host 'Building API and web...'
  npm run build -w @smartcivic/api | Out-Host
  npm run build -w @smartcivic/web | Out-Host
}

if (-not (Test-Path (Join-Path $root 'apps/api/dist/main.js'))) {
  throw 'apps/api/dist/main.js is missing. Run this script with -Build first.'
}
if (-not (Test-Path (Join-Path $root 'apps/web/dist/index.html'))) {
  throw 'apps/web/dist is missing. Run this script with -Build first.'
}

Write-Host 'PostgreSQL'
if (Test-Port 5433) {
  Write-Host '  already running on port 5433'
} else {
  # Do not pipe pg_ctl: the postgres child inherits handles and keeps the
  # pipeline open forever. A direct call returns as soon as pg_ctl exits.
  & $pgCtl -D $pgData -o '"-p 5433"' -l (Join-Path $pgData 'server.log') start
  if ($LASTEXITCODE -ne 0 -or -not (Wait-Port 5433 45)) {
    throw 'PostgreSQL did not become ready. See .pgdata/server.log.'
  }
  Write-Host '  ready on port 5433'
}

$node = (Get-Command node).Source
$python = (Get-Command python).Source
$vite = Join-Path $root 'node_modules/vite/bin/vite.js'

Write-Host 'API'
if (Test-Port 4000) {
  Write-Host '  already running on port 4000'
} else {
  Start-Background 'api' (Join-Path $root 'apps/api') "`"$node`" `"dist/main.js`""
  if (-not (Wait-Port 4000)) { throw 'API did not start. See logs/api.log.' }
  Write-Host '  ready on port 4000'
}

Write-Host 'AI service'
if (Test-Port 8001) {
  Write-Host '  already running on port 8001'
} else {
  Start-Background 'ai' $root "`"$python`" -m uvicorn main:app --host 127.0.0.1 --port 8001 --app-dir apps/ai"
  if (-not (Wait-Port 8001)) { throw 'AI service did not start. See logs/ai.log.' }
  Write-Host '  ready on port 8001'
}

Write-Host 'Web'
if (Test-Port $WebPort) {
  Write-Host "  already running on port $WebPort"
} else {
  Start-Background 'web' (Join-Path $root 'apps/web') "`"$node`" `"$vite`" preview --host 0.0.0.0 --port $WebPort"
  if (-not (Wait-Port $WebPort)) { throw "Web server did not start. See logs/web.log." }
  Write-Host "  ready on port $WebPort"
}

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' } |
  Select-Object -First 1 -ExpandProperty IPAddress)

Write-Host ''
Write-Host 'SMART CIVIC is running.'
Write-Host "  This machine : http://localhost:$WebPort"
if ($lanIp) {
  Write-Host "  Local network: http://${lanIp}:$WebPort"
  Write-Host "  (Allow TCP port $WebPort through Windows Firewall if other devices cannot connect.)"
}
Write-Host "  Logs         : $logDir"
