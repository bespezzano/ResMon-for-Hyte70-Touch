-- ha.lua: Home Assistant tiles for the HA<n>_* values. ha.ps1 (run from here every FetchSeconds, and after a tap)
-- saves each tile's state to File; this reads it on every update and sets the variables the page shows:
--   HA<n>_NAME, HA<n>_STATE ("On", "Off", "Cool" ...), HA<n>_TEMP, HA<n>_SET (climate), HA<n>_ON (1/0, for bars)
-- Toggle(n), from a tap on a tile: shows the change at once, then has ha.ps1 switch it and read everything again.
-- Tap(n, d): d 0 toggles; d 1 / -1 (a climate tile's + / −) moves its target by HA<n>_STEP, within HA<n>_MIN..MAX.
-- The new target shows at once; taps in quick succession are sent as one change, a second after the last.
function Initialize()
  FILE = SELF:GetOption('File')
  FETCH = SELF:GetNumberOption('FetchSeconds', 30)
  NEXT = 0
  LAST = {}
  PEND = {}      -- tile -> target not sent yet
  DUE = {}       -- tile -> when to send it
  HOLD = {}      -- 'HA<n>_SET' -> until when the file's (older) value doesn't replace the one shown
end

local function set(k, v)
  if LAST[k] ~= v then SKIN:Bang('!SetVariable', k, v); LAST[k] = v end
end

-- the 30 s read runs on mHAFetch, a tap on mHAToggle, so a tap still gets through while a read is running
local function fetch(tile, extra)
  local m = (tile or extra) and 'mHAToggle' or 'mHAFetch'
  if not SKIN:GetMeasure(m) then return end
  SKIN:Bang('!SetOption', m, 'Parameter', SELF:GetOption('Params') .. (tile and (' -Toggle ' .. tile) or '') .. (extra or ''))
  SKIN:Bang('!UpdateMeasure', m)
  SKIN:Bang('!CommandMeasure', m, 'Run')
end

function Update()
  local f = io.open(FILE, 'r')
  if f then
    for line in f:lines() do
      local k, v = line:gsub('^\239\187\191', ''):match('^(HA[%w_]+)=(.*)$')
      if HOLD[k] and v == LAST[k] then HOLD[k] = nil end   -- the file caught up with what's shown
      if k and not (HOLD[k] and os.time() < HOLD[k]) then set(k, v) end
    end
    f:close()
  end
  local now = os.time()
  -- a new target, a second after the last + / − tap on that tile
  for n, t in pairs(PEND) do
    if now >= DUE[n] then
      PEND[n] = nil
      HOLD['HA' .. n .. '_SET'] = now + 15   -- until ha.ps1 has set it and read it back
      NEXT = now + FETCH
      fetch(nil, string.format(' -SetTile %d -Temp %s', n, t))
      return 0                             -- one at a time: another tile's goes on the next update
    end
  end
  if now >= NEXT then NEXT = now + FETCH; fetch() end
  return 0
end

-- 22 -> "22", 21.5 -> "21.5"
local function fmt(v)
  v = math.floor(v * 10 + 0.5) / 10
  return (v == math.floor(v)) and string.format('%d', v) or string.format('%.1f', v)
end

local function adjust(n, d)
  local k = 'HA' .. n .. '_SET'
  local cur = tonumber(PEND[n] or LAST[k])
  if not cur then return end               -- not a climate tile, or no target yet
  local step = tonumber(LAST['HA' .. n .. '_STEP']) or 0.5
  local v = cur + d * step
  local lo, hi = tonumber(LAST['HA' .. n .. '_MIN']), tonumber(LAST['HA' .. n .. '_MAX'])
  if lo and v < lo then v = lo end
  if hi and v > hi then v = hi end
  PEND[n] = fmt(v)
  DUE[n] = os.time() + 1
  HOLD[k] = os.time() + 15
  set(k, PEND[n])
  SKIN:Bang('!UpdateMeter', '*')
  SKIN:Bang('!Redraw')
end

function Tap(n, d)
  if d == 0 then Toggle(n) else adjust(n, d) end
end

function Toggle(n)
  local k = 'HA' .. n .. '_ON'
  set(k, (LAST[k] == '1') and '0' or '1')
  HOLD[k] = os.time() + 20   -- show the tap's result until ha.ps1 reads it back (a slow aircon takes seconds)
  SKIN:Bang('!UpdateMeasure', 'v_' .. k)
  SKIN:Bang('!UpdateMeter', '*')
  SKIN:Bang('!Redraw')
  NEXT = os.time() + FETCH
  fetch(n)
end
