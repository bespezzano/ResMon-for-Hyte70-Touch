-- claude.lua: Claude plan usage for the CLAUDE_* values. claude-usage.ps1 (run from here every FetchMinutes, with the
-- terminal CLI's sign-in) and claude_usage.py (Claude Code's status line) save the session (5-hour) and weekly limits
-- to claude-usage.json; this reads it on every update (UpdateDivider).
--   CLAUDE_SESSION, CLAUDE_WEEK                 % used (0 once the window's reset time has passed)
--   CLAUDE_SESSION_RESET, CLAUDE_WEEK_RESET     time left until it resets: "2h 10m", "3d 4h" ("--" when unknown)
--   CLAUDE_SESSION_RESET_AT, CLAUDE_WEEK_RESET_AT  when it resets: "14:30", "Fri 09:00"
--   CLAUDE_UPDATED                              how old the numbers are: "now", "5 min ago", "2 h ago", "never",
--                                               with why the last fetch failed: "3 h ago (sign-in expired)"
-- The forecast, from the rate of use (the readings of the last hour for the session, the last day for the week, from
-- the "hist" the fetcher keeps; else the average since the window started):
--   CLAUDE_SESSION_OUT, CLAUDE_WEEK_OUT         when it runs out at that rate: "in 2h 10m", "after reset", "out now",
--                                               "--" (too early in the window to tell)
--   CLAUDE_SESSION_OUT_AT, CLAUDE_WEEK_OUT_AT   the same as a time: "14:20", "Fri 14:20"
--   CLAUDE_SESSION_PROJ, CLAUDE_WEEK_PROJ       % it will be at the reset at that rate (the % used until it can tell)
--   CLAUDE_SESSION_PACE, CLAUDE_WEEK_PACE       % of the window gone by: where usage would be if spread evenly
function Initialize()
  FILE = SELF:GetOption('File')
  FETCH = SELF:GetNumberOption('FetchMinutes', 0)   -- 0: don't fetch (status line only)
  NEXT = 0
  LAST = {}
end

local function num(s, k)
  return tonumber(s:match('"' .. k .. '"%s*:%s*(%-?[%d%.]+)'))
end

local function set(k, v)
  if LAST[k] ~= v then SKIN:Bang('!SetVariable', k, v); LAST[k] = v end
end

local function left(s)
  local d, h, m = math.floor(s / 86400), math.floor(s % 86400 / 3600), math.floor(s % 3600 / 60)
  if d > 0 then return d .. 'd ' .. h .. 'h' end
  if h > 0 then return h .. 'h ' .. m .. 'm' end
  return math.max(m, 1) .. 'm'
end

-- the readings: { {time, session %, week %}, ... }, oldest first
local function readings(s)
  local out = {}
  for t, a, b in (s:match('"hist"%s*:%s*"([^"]*)"') or ''):gmatch('(%d+):([%d%.]*):([%d%.]*)') do
    out[#out + 1] = { tonumber(t), tonumber(a), tonumber(b) }
  end
  return out
end

-- % per second: from the oldest reading within the look-back (if it spans long enough), else the window's average
local function rate(H, col, pct, up, start, look, span)
  for _, h in ipairs(H) do
    if h[1] >= start and h[1] >= up - look and h[col] then
      if up - h[1] >= span then return math.max(0, (pct - h[col]) / (up - h[1])) end
      break
    end
  end
  if up - start >= span then return pct / (up - start) end
  return nil
end

local function ago(s)
  if s < 90 then return 'now' end
  if s < 5400 then return math.floor(s / 60 + 0.5) .. ' min ago' end
  if s < 172800 then return math.floor(s / 3600 + 0.5) .. ' h ago' end
  return math.floor(s / 86400 + 0.5) .. ' days ago'
end

function Update()
  local f = io.open(FILE, 'r')
  local s = f and f:read('*a') or ''
  if f then f:close() end
  local now = os.time()
  -- every page has its own copy of this measure and a swipe loads a fresh one, so the schedule goes by the last
  -- fetch saved in the file (any page's), not just this page's own; after a 429 it also waits until retry_at
  local last, wait = num(s, 'fetched') or 0, num(s, 'retry_at') or 0
  if FETCH > 0 and now >= NEXT and now >= last + FETCH * 60 - 5 and now >= wait then
    NEXT = now + FETCH * 60
    SKIN:Bang('!CommandMeasure', 'mClaudeFetch', 'Run')   -- its FinishAction updates this measure again
  end
  local up = num(s, 'updated')
  local H = readings(s)
  -- name, key, time format, window length, hist column, look-back, shortest span to judge a rate by
  for _, w in ipairs({ { 'SESSION', 'session', '%H:%M', 5 * 3600, 2, 3600, 1200 },
                       { 'WEEK', 'week', '%a %H:%M', 7 * 86400, 3, 86400, 3 * 3600 } }) do
    local K = 'CLAUDE_' .. w[1]
    local pct, rs = num(s, w[2]), num(s, w[2] .. '_resets')
    local open = rs and rs > now
    if rs and not open then pct = 0 end            -- the window has reset since the last update
    set(K, pct and string.format('%d', math.floor(pct + 0.5)) or '0')
    set(K .. '_RESET', open and left(rs - now) or '--')
    set(K .. '_RESET_AT', open and os.date(w[3], math.floor(rs)) or '--')
    local start = open and rs - w[4]
    set(K .. '_PACE', start and string.format('%.1f', math.min(100, math.max(0, (now - start) / w[4] * 100))) or '0')
    -- the forecast
    local out, at, proj = '--', '--', pct or 0
    local r = open and pct and up and up > start and rate(H, w[5], pct, up, start, w[6], w[7])
    if open and pct and pct >= 100 then
      out, at, proj = 'out now', 'now', pct
    elseif r then
      proj = pct + r * (rs - up)
      local t = r > 0 and up + (100 - pct) / r
      if t and t < rs then
        out, at = t <= now and 'out now' or 'in ' .. left(t - now), t <= now and 'now' or os.date(w[3], math.floor(t))
      else
        out, at = 'after reset', 'after reset'
      end
    end
    set(K .. '_OUT', out)
    set(K .. '_OUT_AT', at)
    set(K .. '_PROJ', string.format('%d', math.floor(proj + 0.5)))
  end
  local why = s:match('"fetch"%s*:%s*"([^"]*)"')
  local txt = up and ago(now - up) or 'never'
  if why and why ~= 'ok' then txt = txt .. ' (' .. why .. ')' end
  set('CLAUDE_UPDATED', txt)
  return 0
end
