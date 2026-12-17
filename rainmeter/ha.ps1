# ha.ps1: Home Assistant tiles for the HA<n>_* values (ha.lua runs it). Reads each tile's entity and saves what the
# page shows; with -Toggle <n>, first switches tile n on or off.
#
# Setup file (ha-tiles.ini next to the other data files, never packaged or committed):
#   [HomeAssistant]
#   Url=http://homeassistant.local:8123     optional: else the Url in %LOCALAPPDATA%\ResMon\monitor-input.ini
#   [1]                                     one section per tile, numbered like the page's HA1_, HA2_ ...
#   Entity=climate.living_room              a climate, switch, light, fan or input_boolean entity
#   Name=Living room                        optional: else the entity's own name
# The token is a Home Assistant long-lived access token in the HA_TOKEN user environment variable.
#
# The output file has one line per value (UTF-8):
#   HA<n>_NAME   the name                    HA<n>_STATE  "On", "Off", "Cool", "Heat", "Auto", "Dry", "Fan", "--"
#   HA<n>_ON     1 on, 0 off (bars)          HA<n>_TEMP   a climate's room temperature   HA<n>_SET  its target
#   HA<n>_STEP / _MIN / _MAX   a climate's target step and range (for the page's + / −)
#   HA_OK        1 when Home Assistant answered, else 0 (the values keep their last state)
param(
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$Config = (Join-Path (Split-Path $Out) 'ha-tiles.ini'),
  [int]$Toggle = 0,
  [int]$SetTile = 0,     # with -Temp: sets climate tile n's target temperature (its + / − on the page)
  [string]$Temp = ''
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

function Save([string[]]$lines) {
  $tmp = "$Out.tmp"
  [IO.File]::WriteAllLines($tmp, $lines, [Text.UTF8Encoding]::new($false))
  Move-Item -LiteralPath $tmp -Destination $Out -Force
}

if (-not (Test-Path -LiteralPath $Config)) { Save @('HA_OK=0'); exit 1 }
$ini = Read-Ini $Config
$url = if ($ini['HomeAssistant']) { $ini['HomeAssistant'].Url } else { $null }
if (-not $url) {
  $mi = Join-Path $env:LOCALAPPDATA 'ResMon\monitor-input.ini'
  if (Test-Path -LiteralPath $mi) { $m = Read-Ini $mi; if ($m['HomeAssistant']) { $url = $m['HomeAssistant'].Url } }
}
$token = (Get-ItemProperty 'HKCU:\Environment' -Name HA_TOKEN -ErrorAction SilentlyContinue).HA_TOKEN
if (-not $token) { $token = $env:HA_TOKEN }
if (-not $url -or -not $token) { Save @('HA_OK=0'); exit 1 }
$url = $url.TrimEnd('/')
$h = @{ Authorization = "Bearer $token" }
$tiles = @($ini.Keys | Where-Object { $_ -match '^\d+$' -and $ini[$_].Entity } | Sort-Object { [int]$_ })

function Get-State([string]$entity) {
  Invoke-RestMethod -Uri "$url/api/states/$entity" -Headers $h -TimeoutSec 10
}

try {
  if ($Toggle -gt 0 -and $ini["$Toggle"].Entity) {
    $e = $ini["$Toggle"].Entity
    $domain = $e.Split('.')[0]
    $service = if ($domain -eq 'climate') {
      if ((Get-State $e).state -eq 'off') { 'turn_on' } else { 'turn_off' }
    } else { 'toggle' }
    $body = @{ entity_id = $e } | ConvertTo-Json -Compress
    $was = (Get-State $e).state -eq 'off'
    Invoke-RestMethod -Method Post -Uri "$url/api/services/$domain/$service" -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 15 | Out-Null
    # wait for the device to report its new state (an aircon can take several seconds), up to 10 s
    for ($i = 0; $i -lt 20; $i++) {
      Start-Sleep -Milliseconds 500
      try { if (((Get-State $e).state -eq 'off') -ne $was) { break } } catch { }
    }
  }
  if ($SetTile -gt 0 -and $Temp -and $ini["$SetTile"].Entity -like 'climate.*') {
    $t = [double]::Parse($Temp, [Globalization.CultureInfo]::InvariantCulture)
    $body = @{ entity_id = $ini["$SetTile"].Entity; temperature = $t } | ConvertTo-Json -Compress
    Invoke-RestMethod -Method Post -Uri "$url/api/services/climate/set_temperature" -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 15 | Out-Null
    Start-Sleep -Milliseconds 800
  }
  $lines = @('HA_OK=1')
  $ti = [Globalization.CultureInfo]::InvariantCulture.TextInfo
  foreach ($n in $tiles) {
    $t = $ini[$n]
    try { $s = Get-State $t.Entity } catch { $s = $null }
    $name = if ($t.Name) { $t.Name } elseif ($s) { $s.attributes.friendly_name } else { $t.Entity }
    $st = if ($s) { [string]$s.state } else { 'unavailable' }
    $on = if ($st -in @('off', 'unavailable', 'unknown')) { 0 } else { 1 }
    $show = switch ($st) {
      'unavailable' { '--' } 'unknown' { '--' } 'heat_cool' { 'Auto' } 'fan_only' { 'Fan' }
      default { $ti.ToTitleCase($st) }
    }
    $lines += "HA${n}_NAME=$name", "HA${n}_STATE=$show", "HA${n}_ON=$on"
    if ($s -and $t.Entity.StartsWith('climate.')) {
      $cur, $set = $s.attributes.current_temperature, $s.attributes.temperature
      $lines += "HA${n}_TEMP=$(if ($null -ne $cur) { [math]::Round([double]$cur) } else { '--' })"
      $inv = [Globalization.CultureInfo]::InvariantCulture
      $lines += "HA${n}_SET=$(if ($null -ne $set) { ([double]$set).ToString($inv) } else { '--' })"
      # what + / − may do: the thermostat's step (Home Assistant's own default: 0.5 °C, 1 °F) and its range
      $a = $s.attributes
      $step = if ($a.target_temp_step) { [double]$a.target_temp_step } elseif ($a.temperature_unit -eq '°F') { 1 } else { 0.5 }
      $lines += "HA${n}_STEP=$($step.ToString($inv))"
      if ($null -ne $a.min_temp) { $lines += "HA${n}_MIN=$(([double]$a.min_temp).ToString($inv))" }
      if ($null -ne $a.max_temp) { $lines += "HA${n}_MAX=$(([double]$a.max_temp).ToString($inv))" }
    }
  }
  Save $lines
} catch {
  # keep the last values; only mark that Home Assistant didn't answer
  $old = if (Test-Path -LiteralPath $Out) { @(Get-Content -LiteralPath $Out -Encoding UTF8 | Where-Object { $_ -notlike 'HA_OK=*' }) } else { @() }
  Save (@('HA_OK=0') + $old)
}
