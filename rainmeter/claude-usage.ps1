# claude-usage.ps1: Claude plan usage -> claude-usage.json, for the ResMon skin's Claude values (CLAUDE_*).
#
# Asks Anthropic for the current session (5-hour) and weekly usage with the sign-in Claude Code (the terminal CLI)
# keeps in %USERPROFILE%\.claude\.credentials.json, and saves it in the same format as claude_usage.py (the status
# line), which claude.lua reads. The skin runs it every few minutes (claude.lua, FetchMinutes).
#
# It renews the sign-in the way the CLI does (its refresh token, at platform.claude.com) when the stored login has
# expired or is about to, and saves the new one back, so the CLI stays signed in and the panel keeps updating.
# Before each save it keeps a copy of the file as .credentials.json.resmon-bak and checks the new file reads back.
# A renewal spends the old refresh token: if the CLI renews at the same moment, one of them may need /login again.
# Tokens are never printed or logged. If the refresh token itself has expired or was revoked, "fetch" says to sign in
# again (run claude).
#
#   -Out <file>   where to save (the skin passes its claude-usage.json)
param([Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = 'Stop'
$ClientId = '9d1c250a-e61b-44d9-88ed-5944d1962f5e'    # Claude Code's own OAuth client (as in the CLI)
$TokenUrl = 'https://platform.claude.com/v1/oauth/token'

function Read-Usage {
    try { return Get-Content -LiteralPath $Out -Raw -Encoding UTF8 | ConvertFrom-Json } catch { return $null }
}

function Save-Usage($fields) {
    $rec = [ordered]@{}
    $old = Read-Usage
    if ($old) { foreach ($p in $old.PSObject.Properties) { $rec[$p.Name] = $p.Value } }
    foreach ($k in $fields.Keys) { $rec[$k] = $fields[$k] }
    $tmp = "$Out.tmp"
    [IO.File]::WriteAllText($tmp, ($rec | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
    Move-Item -LiteralPath $tmp -Destination $Out -Force
}

# saves why there are no new numbers (shown after the panel's last-updated time) and stops
function Stop-Fetch($why) { Save-Usage @{ fetch = $why; fetched = $now }; exit 1 }

# 429, too many requests: wait as long as the server asks (Retry-After, 1-60 min; 10 min if it doesn't say)
# before the next try (claude.lua reads retry_at)
function Stop-Busy($resp) {
    $after = 600
    try { $v = [int]$resp.Headers['Retry-After']; if ($v -gt 0) { $after = [math]::Min([math]::Max($v, 60), 3600) } } catch { }
    Save-Usage @{ fetch = 'rate limited'; fetched = $now; retry_at = $now + $after }; exit 1
}

function Get-Epoch($v) {
    if ($null -eq $v -or $v -eq '') { return $null }
    if ($v -is [double] -or $v -is [int] -or $v -is [long] -or $v -is [decimal]) { return [double]$v }
    return [double][DateTimeOffset]::Parse([string]$v, [Globalization.CultureInfo]::InvariantCulture).ToUnixTimeSeconds()
}

function Read-Creds { Get-Content -LiteralPath $credFile -Raw -Encoding UTF8 | ConvertFrom-Json }

# true while the access token has more than 5 minutes left
function Test-Fresh($o) { -not $o.expiresAt -or [double]$o.expiresAt / 1000 -gt $now + 300 }

# renews the sign-in with its refresh token and saves it back; returns the new claudeAiOauth
function Update-SignIn($used) {
    $creds = Read-Creds
    $o = $creds.claudeAiOauth
    # the CLI may have renewed it meanwhile
    if ($o.accessToken -ne $used -and (Test-Fresh $o)) { return $o }
    if (-not $o.refreshToken) { Stop-Fetch 'sign in again: run claude' }
    if ($o.refreshTokenExpiresAt -and [double]$o.refreshTokenExpiresAt / 1000 -le $now) { Stop-Fetch 'sign in again: run claude' }
    $body = @{ grant_type = 'refresh_token'; refresh_token = $o.refreshToken; client_id = $ClientId
               scope = (@($o.scopes) -join ' ') } | ConvertTo-Json -Compress
    try {
        $t = Invoke-RestMethod -Method Post -Uri $TokenUrl -Body $body -ContentType 'application/json' -TimeoutSec 20 `
            -UseBasicParsing -Headers @{ 'User-Agent' = 'ResMon' }
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        if (-not $code) { Stop-Fetch 'offline' }
        if ($code -in 400, 401, 403) { Stop-Fetch 'sign in again: run claude' }
        Stop-Fetch "renew error $code"
    }
    if (-not $t.access_token -or -not $t.expires_in) { Stop-Fetch 'renew error' }
    $ms = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $o.accessToken = $t.access_token
    if ($t.refresh_token) { $o.refreshToken = $t.refresh_token }
    $o.expiresAt = [long]($ms + [double]$t.expires_in * 1000)
    if ($t.refresh_token_expires_in) {
        $o | Add-Member -NotePropertyName refreshTokenExpiresAt -NotePropertyValue ([long]($ms + [double]$t.refresh_token_expires_in * 1000)) -Force
    }
    # save: a copy of the old file, the new one written beside it and read back, then put in place
    $json = $creds | ConvertTo-Json -Depth 20 -Compress
    $tmp = "$credFile.resmon-tmp"
    Copy-Item -LiteralPath $credFile -Destination "$credFile.resmon-bak" -Force
    [IO.File]::WriteAllText($tmp, $json, (New-Object Text.UTF8Encoding $false))
    $check = Get-Content -LiteralPath $tmp -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($check.claudeAiOauth.accessToken -ne $t.access_token) { Remove-Item -LiteralPath $tmp -Force; Stop-Fetch 'renew save failed' }
    Move-Item -LiteralPath $tmp -Destination $credFile -Force
    return $o
}

function Get-Usage($token) {
    Invoke-RestMethod -Uri 'https://api.anthropic.com/api/oauth/usage' -TimeoutSec 20 -UseBasicParsing -Headers @{
        'Authorization'  = "Bearer $token"
        'anthropic-beta' = 'oauth-2025-04-20'
        'User-Agent'     = 'ResMon'
    }
}

$now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$dir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $env:USERPROFILE '.claude' }
$credFile = Join-Path $dir '.credentials.json'
if (-not (Test-Path -LiteralPath $credFile)) { Stop-Fetch 'not signed in' }

$oauth = (Read-Creds).claudeAiOauth
if (-not $oauth -or -not $oauth.accessToken) { Stop-Fetch 'not signed in' }
$renewed = $false
if (-not (Test-Fresh $oauth)) { $oauth = Update-SignIn $oauth.accessToken; $renewed = $true }

try { $r = Get-Usage $oauth.accessToken } catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 429) { Stop-Busy $_.Exception.Response }
    if ($code -ne 401 -or $renewed) { Stop-Fetch $(if ($code) { "error $code" } else { 'offline' }) }
    # turned down although it looked valid (revoked or renewed elsewhere): renew once and try again
    $oauth = Update-SignIn $oauth.accessToken
    try { $r = Get-Usage $oauth.accessToken } catch {
        $code = $_.Exception.Response.StatusCode.value__
        if ($code -eq 429) { Stop-Busy $_.Exception.Response }
        Stop-Fetch $(if ($code) { "error $code" } else { 'offline' })
    }
}

$rec = [ordered]@{}
foreach ($w in @(@('five_hour', 'session'), @('seven_day', 'week'))) {
    $win = $r.($w[0])
    if ($win -and $null -ne $win.utilization) {
        $u = if ($null -ne $win.utilization_precise) { $win.utilization_precise } else { $win.utilization }
        $rec[$w[1]] = [math]::Round([double]$u, 1)
        $rec[$w[1] + '_resets'] = Get-Epoch $win.resets_at
    }
}
if ($rec.Count -eq 0) { Save-Usage @{ fetch = 'no limits'; fetched = $now }; exit 1 }
# the last 26 hours of readings, "time:session:week;…", for claude.lua's run-out forecast (the recent rate of use)
$old = Read-Usage
$hist = @(if ($old -and $old.hist) { ([string]$old.hist).Split(';') | Where-Object { $_ -match '^\d+:' -and [double]($_.Split(':')[0]) -ge $now - 93600 } })
$hist += '{0}:{1}:{2}' -f $now, $(if ($rec.Contains('session')) { $rec['session'] } else { '' }), $(if ($rec.Contains('week')) { $rec['week'] } else { '' })
$rec['hist'] = ($hist -join ';')
$rec['updated'] = $now
$rec['fetched'] = $now
$rec['fetch'] = 'ok'
$rec['retry_at'] = 0
Save-Usage $rec
