# monitorinput.ps1: switches the monitor's input through Home Assistant (the input buttons by the page dots; monitor.lua
# runs it). Optional: without the setup file the buttons stay hidden.
#
# Setup file (default %LOCALAPPDATA%\ResMon\monitor-input.ini, kept outside the skin so it's never packaged):
#   [HomeAssistant]
#   Url=http://homeassistant.local:8123
#   [PC]                                   one section per button, in order; the section name is the label
#   Remote=remote.my_monitor               send remote keys (remote.send_command) ...
#   Keys=KEY_SOURCE,KEY_RIGHT,KEY_ENTER
#   Delay=1                                ... with this many seconds between them
#   From=Laptop                            only from these inputs (comma separated); from any other, nothing is sent
#   [Laptop]
#   MediaPlayer=media_player.my_monitor    or pick a source (media_player.select_source)
#   Source=HDMI
# The token is a Home Assistant long-lived access token in the HA_TOKEN user environment variable.
#
# The state file remembers the input the buttons last chose (current=), and marks a switch in progress
# (busy=<input>|<unix time>) so another tap waits; error=<input>|<unix time> when Home Assistant refused or wasn't there.
param(
  [Parameter(Mandatory = $true)][string]$Target,
  [string]$Config = (Join-Path $env:LOCALAPPDATA 'ResMon\monitor-input.ini'),
  [string]$State = (Join-Path $env:LOCALAPPDATA 'ResMon\monitor-input.state')
)
$ErrorActionPreference = 'Stop'

function Read-Ini([string]$path) {
  $ini, $sec = [ordered]@{}, $null
  foreach ($line in Get-Content -LiteralPath $path -Encoding UTF8) {
    $l = $line.Trim()
    if ($l -eq '' -or $l.StartsWith(';') -or $l.StartsWith('#')) { continue }
    if ($l -match '^\[(.+)\]$') { $sec = $Matches[1].Trim(); $ini[$sec] = @{}; continue }
    if ($sec -and $l -match '^([^=]+?)\s*=\s*(.*)$') { $ini[$sec][$Matches[1]] = $Matches[2].Trim() }
  }
  $ini
}

function Read-State {
  $s = @{ current = ''; busy = ''; error = '' }
  if (Test-Path -LiteralPath $State) {
    foreach ($line in Get-Content -LiteralPath $State) { if ($line -match '^(\w+)=(.*)$') { $s[$Matches[1]] = $Matches[2] } }
  }
  $s
}

function Write-State($s) {
  $tmp = "$State.tmp"
  Set-Content -LiteralPath $tmp -Value ("current=$($s.current)", "busy=$($s.busy)", "error=$($s.error)") -Encoding ASCII
  Move-Item -LiteralPath $tmp -Destination $State -Force
}

$now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
if (-not (Test-Path -LiteralPath $Config)) { exit 1 }
$ini = Read-Ini $Config
$btn = $ini[$Target]
if (-not $btn) { exit 1 }
New-Item -ItemType Directory -Force -Path (Split-Path $State) | Out-Null
$s = Read-State

# a switch already running (a stale mark, from a run that was stopped, doesn't count after 20 s)
if ($s.busy -match '\|(\d+)$' -and $now - [long]$Matches[1] -lt 20) { exit 0 }

# a key sequence that only works from certain inputs (e.g. Source, Right, Enter from HDMI 1): from anywhere else,
# send nothing. Already there (or not known yet, when the screen most likely shows this input): just note it.
if ($btn.From) {
  $from = $btn.From -split ',' | ForEach-Object { $_.Trim() }
  if ($from -notcontains $s.current) { $s.current = $Target; $s.busy = ''; $s.error = ''; Write-State $s; exit 0 }
}

$s.busy = "$Target|$now"; $s.error = ''; Write-State $s
try {
  $url = ($ini['HomeAssistant'].Url).TrimEnd('/')
  $token = (Get-ItemProperty 'HKCU:\Environment' -Name HA_TOKEN -ErrorAction SilentlyContinue).HA_TOKEN
  if (-not $token) { $token = $env:HA_TOKEN }
  if (-not $url -or -not $token) { throw 'no Home Assistant address or token' }
  $h = @{ Authorization = "Bearer $token" }
  if ($btn.Remote -and $btn.Keys) {
    $keys = @($btn.Keys -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    $delay = 1.0; if ($btn.Delay) { $delay = [double]::Parse($btn.Delay, [Globalization.CultureInfo]::InvariantCulture) }
    $body = @{ entity_id = $btn.Remote; command = $keys; delay_secs = $delay } | ConvertTo-Json -Compress
    Invoke-RestMethod -Method Post -Uri "$url/api/services/remote/send_command" -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 30 | Out-Null
  } elseif ($btn.MediaPlayer -and $btn.Source) {
    $body = @{ entity_id = $btn.MediaPlayer; source = $btn.Source } | ConvertTo-Json -Compress
    Invoke-RestMethod -Method Post -Uri "$url/api/services/media_player/select_source" -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 30 | Out-Null
  } else { throw "[$Target] has neither Remote/Keys nor MediaPlayer/Source" }
  $s.current = $Target; $s.busy = ''
} catch {
  $s.busy = ''; $s.error = "$Target|$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())"
}
Write-State $s
