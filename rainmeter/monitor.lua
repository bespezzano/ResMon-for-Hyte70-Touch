-- monitor.lua: the monitor input buttons either side of the page dots (e.g. LAPTOP left of the dots, PC right of
-- them). monitorinput.ps1 switches the input through Home Assistant; this shows one button per input in its setup file
-- (%LOCALAPPDATA%\ResMon\monitor-input.ini, in order), lit for the input the buttons last chose, and hides them all
-- when there's no setup file. Each button has an icon (Icon=laptop or monitor in its section; by default laptop when
-- the name says so) and its name.
-- Options: Slots (button meters monBg<i> / monIc<i> / monTx<i> / monTap<i>), Left0 / Left1 (the area left of the dots)
-- and Right0 / Right1 (right of them), W (a button's widest), Gap, IconW, IconGap (skin px), Icons (the folder
-- with icon_<name>.png), Run (the RunCommand measure), Script (monitorinput.ps1).
-- the dark theme's colours and the light one's (settings: DarkTheme): white like the page dots (black in the light
-- theme). Lit: filled; off: a faint outline; switching: a full outline.
local ON = { [1] = '255,255,255,255', [0] = '0,0,0,255' }
local OFF = { [1] = '255,255,255,80', [0] = '0,0,0,80' }
local TXT_ON = { [1] = '0,0,0,255', [0] = '255,255,255,255' }
local TXT_OFF = { [1] = '255,255,255,200', [0] = '0,0,0,200' }
local BAD = '255,77,77,255'

local function num(k) return tonumber(SELF:GetOption(k)) or 0 end

local function readState()
  local s = { current = '', busy = '', error = '' }
  local f = io.open(STATE, 'r')
  if f then
    for line in f:lines() do local k, v = line:match('^(%w+)=(.*)$'); if k then s[k] = v end end
    f:close()
  end
  return s
end

-- "<input>|<unix time>" marks: the input, if the mark is younger than secs
local function fresh(mark, secs)
  local n, t = (mark or ''):match('^(.-)|(%d+)$')
  if n and os.time() - tonumber(t) < secs then return n end
  return nil
end

-- places n buttons in the area a..b: as wide as W allows, the group against one end (toward = 1:
-- the right end, 0: the left end)
local function row(first, n, a, b, toward)
  if n == 0 then return end
  local gap = num('Gap')
  local w = math.min(num('W'), (b - a - gap * (n - 1)) / n)
  local start = toward == 1 and b - n * w - (n - 1) * gap or a
  for k = 0, n - 1 do POS[first + k] = { x = start + k * (w + gap), w = w } end
end

function Initialize()
  local dir = (os.getenv('LOCALAPPDATA') or '') .. '\\ResMon\\'
  CONFIG, STATE = dir .. 'monitor-input.ini', dir .. 'monitor-input.state'
  SLOTS = tonumber(SELF:GetOption('Slots', '4'))
  NAMES, ICONS = {}, {}
  local f = io.open(CONFIG, 'r')
  if f then
    local cur
    for line in f:lines() do
      local sec = line:match('^%s*%[([^%]]+)%]')
      if sec then
        cur = nil
        if sec:lower() ~= 'homeassistant' and #NAMES < SLOTS then
          NAMES[#NAMES + 1] = sec; cur = #NAMES
          ICONS[cur] = (sec:lower():find('laptop') or sec:lower():find('notebook')) and 'laptop' or 'monitor'
        end
      elseif cur then
        local icon = line:match('^%s*[Ii]con%s*=%s*(%w+)')
        if icon then ICONS[cur] = icon:lower() end
      end
    end
    f:close()
  end
  -- the first half left of the dots, the rest right of them, toward the screen's edges
  local n = #NAMES
  local nl = math.ceil(n / 2)
  POS = {}
  row(1, nl, num('Left0'), num('Left1'), 0)
  row(nl + 1, n - nl, num('Right0'), num('Right1'), 1)
  local iw, ig = num('IconW'), num('IconGap')
  for i = 1, SLOTS do
    local meters = { 'monBg' .. i, 'monIc' .. i, 'monTx' .. i, 'monTap' .. i }
    if NAMES[i] then
      local p = POS[i]
      SKIN:Bang('!SetOption', 'monTx' .. i, 'Text', NAMES[i]:upper())
      SKIN:Bang('!SetOption', 'monIc' .. i, 'ImageName', SELF:GetOption('Icons') .. 'icon_' .. ICONS[i] .. '.png')
      SKIN:Bang('!SetVariable', 'monW' .. i, string.format('%.1f', p.w))
      SKIN:Bang('!UpdateMeter', 'monTx' .. i)
      -- the icon and the name together, centred in the button
      local tw = SKIN:GetMeter('monTx' .. i):GetW()
      if not tw or tw <= 0 then tw = #NAMES[i] * iw * 0.6 end
      local left = p.x + (p.w - (iw + ig + tw)) / 2
      SKIN:Bang('!SetOption', 'monBg' .. i, 'X', string.format('%.1f', p.x))
      SKIN:Bang('!SetOption', 'monTap' .. i, 'X', string.format('%.1f', p.x))
      SKIN:Bang('!SetOption', 'monTap' .. i, 'W', string.format('%.1f', p.w))
      SKIN:Bang('!SetOption', 'monIc' .. i, 'X', string.format('%.1f', left))
      SKIN:Bang('!SetOption', 'monTx' .. i, 'X', string.format('%.1f', left + iw + ig))
      for _, m in ipairs(meters) do SKIN:Bang('!ShowMeter', m) end
    else
      for _, m in ipairs(meters) do SKIN:Bang('!HideMeter', m) end
    end
  end
  PRESSED, PRESSEDAT = nil, 0
end

local function paint(s)
  local th = (tonumber(SKIN:GetVariable('DarkTheme')) or 1) == 0 and 0 or 1
  local busy = fresh(s.busy, 20) or (PRESSED and os.time() - PRESSEDAT < 3 and PRESSED) or nil
  local bad = fresh(s.error, 4)
  for i, name in ipairs(NAMES) do
    local fill, stroke, txt = '0,0,0,1', OFF[th], TXT_OFF[th]
    if name == bad then stroke, txt = BAD, BAD
    elseif name == busy then stroke, txt = ON[th], ON[th]
    elseif name == s.current and not busy then fill, stroke, txt = ON[th], ON[th], TXT_ON[th] end
    SKIN:Bang('!SetVariable', 'monFill' .. i, fill)
    SKIN:Bang('!SetVariable', 'monStroke' .. i, stroke)
    SKIN:Bang('!SetVariable', 'monText' .. i, txt)
  end
  SKIN:Bang('!UpdateMeterGroup', 'MonInput')
end

function Update()
  if #NAMES > 0 then paint(readState()) end
  return 0
end

-- a button was tapped: switch, unless a switch is already running
function Tap(i)
  local name = NAMES[i]
  if not name then return end
  local s = readState()
  if fresh(s.busy, 20) or (PRESSED and os.time() - PRESSEDAT < 3) then return end
  PRESSED, PRESSEDAT = name, os.time()
  paint(s)
  SKIN:Bang('!Redraw')
  local run = SELF:GetOption('Run')
  SKIN:Bang('!SetOption', run, 'Parameter', '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "'
    .. SELF:GetOption('Script') .. '" -Target "' .. name .. '"')
  SKIN:Bang('!UpdateMeasure', run)
  SKIN:Bang('!CommandMeasure', run, 'Run')
end
