-- monitor.lua: the monitor input buttons left of the page dots (e.g. PC / LAPTOP). monitorinput.ps1 switches the input
-- through Home Assistant; this shows one button per input in its setup file (%LOCALAPPDATA%\ResMon\monitor-input.ini),
-- lit for the input the buttons last chose, and hides them all when there's no setup file.
-- Options: Slots (button meters monBg<i> / monTx<i> / monTap<i>), Right (the buttons' right edge), Y, W, H, Gap
-- (skin px), Run (the RunCommand measure), Script (monitorinput.ps1).
-- the dark theme's colours and the light one's (settings: DarkTheme), as in settings.lua
local ON = { [1] = '61,224,255,255', [0] = '0,163,194,255' }
local OFF = { [1] = '58,74,98,255', [0] = '150,165,188,255' }
local TXT_ON = { [1] = '10,14,22,255', [0] = '255,255,255,255' }
local TXT_OFF = { [1] = '150,165,188,255', [0] = '70,84,108,255' }
local BAD = '255,77,77,255'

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

function Initialize()
  local dir = (os.getenv('LOCALAPPDATA') or '') .. '\\ResMon\\'
  CONFIG, STATE = dir .. 'monitor-input.ini', dir .. 'monitor-input.state'
  SLOTS = tonumber(SELF:GetOption('Slots', '3'))
  NAMES = {}
  local f = io.open(CONFIG, 'r')
  if f then
    for line in f:lines() do
      local sec = line:match('^%s*%[([^%]]+)%]')
      if sec and sec:lower() ~= 'homeassistant' and #NAMES < SLOTS then NAMES[#NAMES + 1] = sec end
    end
    f:close()
  end
  -- right-aligned against the page dots; narrower when there are more buttons than fit
  local right, w, gap = tonumber(SELF:GetOption('Right')), tonumber(SELF:GetOption('W')), tonumber(SELF:GetOption('Gap'))
  local n = #NAMES
  if n > 0 then w = math.min(w, (right - gap * 2) / n - gap) end
  for i = 1, SLOTS do
    if NAMES[i] then
      local x = right - (n - i + 1) * (w + gap) + gap
      for _, m in ipairs({ 'monBg', 'monTx', 'monTap' }) do
        SKIN:Bang('!SetOption', m .. i, 'X', string.format('%.1f', m == 'monTx' and x + w / 2 or x))
        SKIN:Bang('!ShowMeter', m .. i)
      end
      SKIN:Bang('!SetOption', 'monTap' .. i, 'W', string.format('%.1f', w))
      SKIN:Bang('!SetVariable', 'monW', string.format('%.1f', w))
      SKIN:Bang('!SetOption', 'monTx' .. i, 'Text', NAMES[i]:upper())
    else
      for _, m in ipairs({ 'monBg', 'monTx', 'monTap' }) do SKIN:Bang('!HideMeter', m .. i) end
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
