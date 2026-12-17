/* maker.js: the panel maker's editor (index.html). page.js reads and writes the designs; serve.py saves them. */
'use strict';

const $ = s => document.querySelector(s);
const S = {
  page: null, opened: null, sel: null, designs: [], order: { pages: [], default: null }, library: [],
  tapView: 1,   // tap groups in the preview: 1 as they start, 2 as after their tap
  zoom: +(localStorage.getItem('mk-zoom') || 0.25), hist: [], fut: [], dirty: false, saved: null, lastKey: null, lastAt: 0,
};
const FORMATS = {
  TIME: ['h:m:s', 'h:m', 'h_24', 'h_12', 'm', 's'],
  DATE: ['Y-M-D', 'Y', 'M', 'D', 'D_num', 'M_en', 'M_full'],
  DAY: ['', 'Day_full', 'Num'],
};
// what each format shows: an example (from now) and its name
function formatLabel(sen, o) {
  const n = new Date(), p = v => String(v).padStart(2, '0'), h12 = n.getHours() % 12 || 12;
  const day = n.toLocaleDateString('en-GB', { weekday: 'long' }), mon = n.toLocaleDateString('en-GB', { month: 'long' });
  const ex = {
    TIME: { 'h:m:s': [`${p(n.getHours())}:${p(n.getMinutes())}:${p(n.getSeconds())}`, 'hours, minutes and seconds'],
      'h:m': [`${p(n.getHours())}:${p(n.getMinutes())}`, 'hours and minutes'], h_24: [p(n.getHours()), 'hour, 24-hour'],
      h_12: [p(h12), 'hour, 12-hour'], m: [p(n.getMinutes()), 'minutes'], s: [p(n.getSeconds()), 'seconds'] },
    DATE: { 'Y-M-D': [`${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`, 'full date'], Y: [n.getFullYear(), 'year'],
      M: [p(n.getMonth() + 1), 'month number'], D: [p(n.getDate()), 'day of the month, 2 digits'],
      D_num: [n.getDate(), 'day of the month'], M_en: [mon.slice(0, 3), 'month, short'], M_full: [mon, 'month'] },
    DAY: { '': [day.slice(0, 3), 'weekday, short'], Day_full: [day, 'weekday'], Num: [n.getDay(), 'weekday number, Sunday 0'] },
  }[sen][o];
  return ex ? `${ex[0]}  ·  ${ex[1]}` : o;
}
const KNOWN = ['CPULOAD', 'CPUTEMP', 'CPUPWR', 'CPUCLOCK', 'CPUCLOCK_G', 'CPUFAN', 'CPUMODEL', 'GPULOAD', 'GPUTEMP',
  'GPUHOTSPOT', 'GPUMEMTEMP', 'GPUPWR', 'GPUCLOCK', 'GPUCLOCK_G', 'GPUFAN', 'GPUFAN2', 'GPURAMLOAD', 'GPUMODEL', 'RAMLOAD',
  'RAM_GB', 'RAMTOTAL_GB', 'DOWNSPEED', 'DOWNSPEED_UNIT', 'UPSPEED', 'UPSPEED_UNIT', 'FPS', 'TIME', 'DATE', 'DAY', 'APM', 'TZ_CITY',
  'TEMP_UNIT', 'CLAUDE_SESSION', 'CLAUDE_WEEK', 'CLAUDE_SESSION_RESET', 'CLAUDE_WEEK_RESET', 'CLAUDE_SESSION_RESET_AT',
  'CLAUDE_WEEK_RESET_AT', 'CLAUDE_UPDATED', 'CLAUDE_SESSION_OUT', 'CLAUDE_WEEK_OUT', 'CLAUDE_SESSION_OUT_AT',
  'CLAUDE_WEEK_OUT_AT', 'CLAUDE_SESSION_PROJ', 'CLAUDE_WEEK_PROJ', 'CLAUDE_SESSION_PACE', 'CLAUDE_WEEK_PACE', 'HW:'];
// the Sensor list: what each sensor shows, in groups (numbered families, like WX_H3_TEMP, are matched below)
const SENSOR_GROUPS = [
  ['CPU', {
    CPULOAD: 'Load, %', CPUTEMP: 'Temperature (in the unit the settings pick)', CPUTEMP_F: 'Temperature, always °F',
    CPUPWR: 'Power, W', CPUCLOCK: 'Clock, MHz', CPUCLOCK_G: 'Clock, GHz', CPUFAN: 'Fan, RPM', CPUMODEL: 'Name' }],
  ['GPU', {
    GPULOAD: 'Load, %', GPUTEMP: 'Temperature (in the unit the settings pick)', GPUTEMP_F: 'Temperature, always °F',
    GPUHOTSPOT: 'Hot spot temperature', GPUMEMTEMP: 'Memory temperature', GPUPWR: 'Power, W', GPUCLOCK: 'Clock, MHz',
    GPUCLOCK_G: 'Clock, GHz', GPUFAN: 'Fan, RPM', GPUFAN2: 'Second fan, RPM', GPURAMLOAD: 'Memory used, %',
    GPURAM: 'Memory used, MB', GPUMODEL: 'Name' }],
  ['Memory', { RAMLOAD: 'RAM used, %', RAM_GB: 'RAM used, GB', RAMVALID_GB: 'RAM free, GB', RAMTOTAL_GB: 'RAM installed, GB' }],
  ['Network', { DOWNSPEED: 'Download speed', DOWNSPEED_UNIT: 'Download speed unit (KB/s, MB/s…)', UPSPEED: 'Upload speed',
    UPSPEED_UNIT: 'Upload speed unit (KB/s, MB/s…)' }],
  ['Units', { TEMP_UNIT: 'CPU/GPU temperature unit (°C or °F)', WX_TEMP_UNIT: 'Weather temperature unit', WIND_UNIT: 'Wind speed unit' }],
  ['Time', { TIME: 'Clock (pick the format)', DATE: 'Date (pick the format)', DAY: 'Weekday (pick the format)', APM: 'AM or PM',
    TZ_CITY: 'Second clock city (while a clock tap shows it; empty otherwise)' }],
  ['Game', { FPS: 'Frames per second', GAME_NAME: 'Name', GAME_SOURCE: 'Where it was found (Steam)', GAME_LOGO: 'Logo (image)',
    GAME_HERO: 'Banner (image)', GAME_SESSION: 'Time played this session', GAME_TOTAL: 'Total hours played',
    GAME_RECENT: 'Hours in the last 2 weeks', GAME_ACH: 'Achievements (12 / 40)', GAME_ACH_PCT: 'Achievements unlocked, %',
    GAME_ACH_NEXT: 'Next achievement to get' }],
  ['Music', { NP_TITLE: 'Song title', NP_ARTIST: 'Artist', NP_ALBUM: 'Album', NP_ART: 'Album art (image)',
    NP_SOURCE: 'App or site playing', NP_DEVICE: 'Audio output device', NP_POS: 'Position in the song', NP_DUR: 'Song length',
    NP_PROGRESS: 'Progress through the song, %', NP_PLAYICON: 'Play/pause icon', NP_VOL: 'Volume', NP_VOLPCT: 'Volume, %',
    NP_VOLICON: 'Volume icon', NP_THUMB: 'Volume slider knob' }],
  ['Weather', { WX_PLACE: 'Place name', WX_TEMP: 'Temperature now', WX_FEELS: 'Feels like', WX_COND: 'Conditions (e.g. Light drizzle)',
    WX_ICON: 'Icon for now', WX_HIGH: "Today's high", WX_LOW: "Today's low", WX_POP: 'Chance of rain, %', WX_HUM: 'Humidity, %',
    WX_WIND: 'Wind speed', WX_SUNRISE: 'Sunrise', WX_SUNSET: 'Sunset', WX_UV: 'UV index now', WX_UV_LABEL: 'UV level now (Low, High…)',
    WX_UV_PEAK: 'Highest UV in the next 24 h', WX_UV_PEAK_TIME: 'Time of the highest UV', WX_UV_POS: 'UV dot on the 0–11 scale' }],
  ['Claude', {
    CLAUDE_SESSION: 'Current session used, %', CLAUDE_SESSION_RESET: 'Session resets in…', CLAUDE_SESSION_RESET_AT: 'Session reset time',
    CLAUDE_SESSION_OUT: 'Session runs out in… (at the current rate)', CLAUDE_SESSION_OUT_AT: 'Time the session runs out',
    CLAUDE_SESSION_PROJ: 'Session % at reset (at the current rate)', CLAUDE_SESSION_PACE: 'Share of the session gone by, %',
    CLAUDE_WEEK: 'This week used, %', CLAUDE_WEEK_RESET: 'Week resets in…', CLAUDE_WEEK_RESET_AT: 'Week reset day and time',
    CLAUDE_WEEK_OUT: 'Week runs out in… (at the current rate)', CLAUDE_WEEK_OUT_AT: 'Time the week runs out',
    CLAUDE_WEEK_PROJ: 'Week % at reset (at the current rate)', CLAUDE_WEEK_PACE: 'Share of the week gone by, %',
    CLAUDE_UPDATED: 'When the numbers were last updated' }],
  // Home Assistant tiles: which entity each number is lives in ha-tiles.ini (rainmeter/ha.ps1); filled in below
  ['Home Assistant', {}],
  // the settings page's choices (settings.inc): SET_TempUnits is the one built for the page's °C/°F switch
  ['Settings', { SET_DarkTheme: 'Dark theme (1) or light (0)', SET_Transparency: 'See-through background (1 on, 0 off)',
    SET_BgOpacity: 'Page background, % solid', SET_PanelOpacity: 'Panels, % solid', SET_AnimWeather: 'Animated weather icons (1/0)',
    SET_AnimGaming: 'Animated gaming banner (1/0)', SET_AnimMusic: 'Music spectrum (1/0)', SET_TempUnits: 'Temperature units (°C / °F)',
    SET_TempF: 'Weather in °F (1) or °C (0)', SET_SysTempF: 'CPU/GPU in °F (1), °C (0), or as the weather (-1)',
    SET_WindMph: 'Wind in mph (1) or km/h (0)', SET_Clock12: '12-hour clock (1) or 24-hour (0)',
    SET_AltCity: 'The city tapping the clock shows', SET_WxCity: 'Weather location', SET_GpuLoad: 'Game detection: GPU load, %' }],
  ['HWiNFO', { 'HW:': 'Any HWiNFO value: add its HWiNFO label after HW: (e.g. HW:GPU Hot Spot Temperature)' }],
];
// the numbered families: the weather's 8 forecast columns and 5 days, and the last 6 songs played
const upTo = (k, i) => Array.from({ length: k }, (_, j) => j + 1).flatMap(i);
upTo(8, i => ['TIME', 'ICON', 'TEMP', 'POP'].map(f => `WX_H${i}_${f}`)).forEach(k => { SENSOR_GROUPS[8][1][k] = ''; });
upTo(5, i => ['DAY', 'ICON', 'HIGH', 'LOW', 'POP'].map(f => `WX_D${i}_${f}`)).forEach(k => { SENSOR_GROUPS[8][1][k] = ''; });
upTo(6, i => ['TITLE', 'ARTIST', 'ART', 'AGO'].map(f => `NP_H${i}_${f}`)).forEach(k => { SENSOR_GROUPS[7][1][k] = ''; });
const HA_GROUP = SENSOR_GROUPS.find(g => g[0] === 'Home Assistant')[1];
upTo(6, i => ['NAME', 'STATE', 'ON', 'TEMP', 'SET'].map(f => `HA${i}_${f}`)).forEach(k => { HA_GROUP[k] = ''; });
const SENSOR_INFO = {}, SENSOR_GROUP = {};
SENSOR_GROUPS.forEach(([g, o]) => Object.keys(o).forEach(k => { SENSOR_INFO[k] = o[k]; SENSOR_GROUP[k] = g; }));
function sensorInfo(s) {
  if (SENSOR_INFO[s]) return SENSOR_INFO[s];
  let m;
  if ((m = /^WX_H(\d)_(TIME|ICON|TEMP|POP)$/.exec(s)))
    return `Forecast ${m[1]} (every 3 h): ${{ TIME: 'time', ICON: 'icon', TEMP: 'temperature', POP: 'chance of rain' }[m[2]]}`;
  if ((m = /^WX_D(\d)_(DAY|ICON|HIGH|LOW|POP)$/.exec(s)))
    return `Day ${m[1]}: ${{ DAY: 'weekday', ICON: 'icon', HIGH: 'high', LOW: 'low', POP: 'chance of rain' }[m[2]]}`;
  if ((m = /^NP_H(\d)_(TITLE|ARTIST|ART|AGO)$/.exec(s)))
    return `Played ${m[1]} ${m[1] === '1' ? 'song' : 'songs'} ago: ${{ TITLE: 'title', ARTIST: 'artist', ART: 'album art (image)', AGO: 'how long ago' }[m[2]]}`;
  if ((m = /^HA(\d+)_(NAME|STATE|ON|TEMP|SET)$/.exec(s)))
    return `Home Assistant tile ${m[1]}: ${{ NAME: 'name', STATE: 'state (On, Off, Cool…)', ON: 'on (1) or off (0), for a strip',
      TEMP: 'room temperature (climate)', SET: 'target temperature (climate)' }[m[2]]}`;
  if (s.startsWith('SET_')) return `The ${s.slice(4)} setting`;
  if (s.startsWith('HW:')) return 'HWiNFO value';
  return '';
}
function sensorGroup(s) {
  return SENSOR_GROUP[s] || (s.startsWith('HW:') ? 'HWiNFO' : s.startsWith('SET_') ? 'Settings' : s.startsWith('WX_') ? 'Weather'
    : s.startsWith('NP_') ? 'Music' : s.startsWith('GAME_') ? 'Game' : s.startsWith('CLAUDE_') ? 'Claude'
    : /^HA\d+_/.test(s) ? 'Home Assistant' : 'Other');
}
const GROUP_ORDER = [...SENSOR_GROUPS.map(g => g[0]), 'Other'];
// the list, in group order: each group's own order, then any other sensor the saved pages use (refreshPages)
function sortSensors(names) {
  const at = Object.keys(SENSOR_INFO);
  const rank = s => (at.includes(s) ? at.indexOf(s) : 1e6);
  return [...new Set(names)].sort((a, b) => GROUP_ORDER.indexOf(sensorGroup(a)) - GROUP_ORDER.indexOf(sensorGroup(b))
    || rank(a) - rank(b) || a.localeCompare(b, 'en', { numeric: true }));
}
let SENSORS = sortSensors([...KNOWN, ...Object.keys(SENSOR_INFO)]);

const PAGE_END = 3700;   // the page dots sit at y 3790: keep panels above this

// ---------- small DOM helper ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}

// ---------- history ----------
// key: edits of the same field in quick succession are one undo step
function edit(fn, key) {
  const now = Date.now();
  if (!(key && key === S.lastKey && now - S.lastAt < 1500)) { S.hist.push(JSON.stringify(S.page)); S.fut = []; }
  if (S.hist.length > 200) S.hist.shift();
  S.lastKey = key; S.lastAt = now;
  fn();
  S.dirty = true;
  render(key ? { keepInspector: true } : {});
}
function undo() {
  if (!S.hist.length) return;
  S.fut.push(JSON.stringify(S.page)); S.page = JSON.parse(S.hist.pop()); S.lastKey = null; S.dirty = true; render();
}
function redo() {
  if (!S.fut.length) return;
  S.hist.push(JSON.stringify(S.page)); S.page = JSON.parse(S.fut.pop()); S.lastKey = null; S.dirty = true; render();
}

// ---------- lookups ----------
// a panel's drawer (panel.drawer, its expanded part) is found like a panel: drawerOf is the panel it opens from
function findPanel(id) {
  const i = S.page.panels.findIndex(p => p.id === id);
  if (i >= 0) return { panel: S.page.panels[i], index: i };
  const j = S.page.panels.findIndex(p => p.drawer && p.drawer.id === id);
  return j < 0 ? null : { panel: S.page.panels[j].drawer, index: j, drawerOf: S.page.panels[j] };
}
// every panel and drawer, for "Move to"
const allBoxes = () => S.page.panels.flatMap(p => p.drawer ? [p, p.drawer] : [p]);
const boxName = q => { const f = findPanel(q.id); return f.drawerOf ? `${short(f.drawerOf.name)} › expanded` : short(q.name); };
function findBlock(id) {
  for (const p of allBoxes()) { const i = p.blocks.findIndex(b => b.id === id); if (i >= 0) return { panel: p, block: p.blocks[i], index: i }; }
  const i = S.page.free.findIndex(b => b.id === id);
  return i < 0 ? null : { panel: null, block: S.page.free[i], index: i };
}
// a group: the pieces of one toolbar item share data-item="<id>" on their outer element, and move and scale together
const itemOf = html => (/^\s*<[a-z][\w-]*\b[^>]*?\sdata-item="([^"]+)"/i.exec(html || '') || [])[1] || null;
function groupMates(id) {
  const f = findBlock(id);
  if (!f) return [];
  const g = itemOf(f.block.html);
  return g ? (f.panel ? f.panel.blocks : S.page.free).filter(b => itemOf(b.html) === g) : [f.block];
}
// a block's group (its pieces), or null when it stands alone
function groupOf(id) { const m = groupMates(id); return m.length > 1 ? m : null; }
// a group's name: the comment before its first piece (the toolbar writes "CPU temperature (arc)"), else "Group of N"
function groupName(mates) {
  const c = mates.map(b => (b.comments || [])[0]).find(Boolean);
  return (c && c.replace(/^<!--\s*|\s*-->$/g, '').trim()) || `Group of ${mates.length}`;
}
function setGroupName(mates, v) {
  // not "--" (it would end the comment) and no "=" at the ends (that's a panel banner)
  const t = v.replace(/--+/g, '-').replace(/^[\s=]+|[\s=]+$/g, '');
  const b = mates.find(x => (x.comments || []).length) || mates[0];
  b.comments = b.comments || [];
  if (t) b.comments[0] = `<!-- ${t} -->`;
  else b.comments.shift();
}
const slotsOf = el => [el, ...el.querySelectorAll('*')].filter(x => x.dataset && x.dataset.lc);
const textsOf = el => [el, ...el.querySelectorAll('*')].filter(x => !x.dataset.lc && !x.closest('[data-lc]') &&
  !x.children.length && x.textContent.trim());
function accentOf(html) {
  const el = MK.toEl(html), acc = MK.accents(S.page.css).map(a => a.name);
  return [...el.classList].find(c => acc.includes(c)) || null;
}
function accentColor(name) { return (MK.accents(S.page.css).find(a => a.name === name) || {}).color || '#3DE0FF'; }
// a panel's name to show: without its (SIZE), and in normal case when the banner is all capitals ("Home Assistant", "CPU")
const nice = n => (/[a-z]/.test(n) ? n : n.toLowerCase().replace(/[a-z]+/g, w => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))));
const short = n => nice((n || '').replace(/\s*[(:].*$/, '') || n || '');
// what kind of piece an element is, in plain words
const SLOT_KIND = { text: 'Live text', label: 'Label', bar: 'Bar', arc: 'Gauge', chart: 'Chart', icon: 'Icon', image: 'Picture',
  button: 'Tap area', marker: 'Marker', needle: 'Needle', toggle: 'Switch' };
const SLOT_WORD = { bar: 'Bar', arc: 'Gauge', chart: 'Chart', icon: 'Icon', image: 'Picture', marker: 'Marker', needle: 'Needle', toggle: 'Switch' };
// a sensor in a few words: "CPU temperature", "Clock", "Day 2: high"
function sensorWords(sen) {
  if (!sen) return '';
  if (sen.startsWith('HW:')) return sen.slice(3);
  const u = sen.toUpperCase(), info = sensorInfo(u) || sensorInfo(sen);
  if (!info) return sen;
  const g = sensorGroup(u);
  const w = info.replace(/\s*\(.*?\)/g, '').replace(/,\s*(%|W|MHz|GHz|RPM|MB|GB)$/, '').trim();
  if (['Units', 'Time', 'Other', 'Settings'].includes(g) || /^(Day \d|Forecast|Played|Home Assistant tile|The )/.test(w)) return w;
  return w.toLowerCase().startsWith(g.toLowerCase()) ? w : `${g} ${w.charAt(0).toLowerCase()}${w.slice(1)}`;
}
// an element's name in the outline and the properties: what it shows
function describe(b) {
  const el = MK.toEl(b.html), s = slotsOf(el)[0];
  if (s) {
    const t = s.dataset.lc, sen = s.dataset.sensor;
    if (t === 'label' || (t === 'text' && !sen)) return `“${s.textContent.trim().slice(0, 24)}”`;
    if (t === 'button' && s.dataset.action === 'page') return `Tap: opens ${(s.dataset.page || '?').replace(/\.html$/, '')}`;
    if (t === 'button' && s.dataset.action === 'timezone') return 'Tap: second clock';
    if (t === 'button' && s.dataset.action === 'ha') return `Tap: Home Assistant tile ${s.dataset.tile || ''}`.trim();
    if (t === 'button') return `Tap: ${s.dataset.action || s.dataset.var || 'button'}`;
    const w = sensorWords(sen);
    // a gauge with a second one inside: both sensors
    const inner = el.dataset.el === 'gauge' && ELS.part(el, 'inner');
    if (inner) return `Gauge · ${w} + ${sensorWords(inner.dataset.sensor)}`;
    return SLOT_WORD[t] ? `${SLOT_WORD[t]}${w ? ' · ' + w : ''}` : (w || SLOT_KIND[t] || t);
  }
  const tx = el.textContent.trim().replace(/\s+/g, ' ');
  if (tx) return `“${tx.slice(0, 26)}”`;
  if (el.classList.contains('divider') || (!el.children.length && (MK.px(MK.styleGet(el, 'height')) ?? 99) <= 6)) return 'Divider';
  return 'Box';
}

// ---------- preview ----------
// the designs hide the pointer (cursor:none, for the touch screen): the preview shows it again
const SEL_CSS = '<style>html, body, * { cursor:default !important } [data-mk^="b"], [data-mk^="b"] * { cursor:move !important }' +
  '[data-mk-sel]{outline:6px solid #FFFFFF !important; outline-offset:3px}' +
  // the selected panel isn't outlined (it would hide the design): the other panels dim instead
  '[data-mk-sel="p"]{outline:0 !important}' +
  // (a panel's elements sit beside its frame, not inside it, so they're marked data-mk-in)
  '[data-mk]{transition:opacity .15s}' +
  '[data-mk-focus] [data-mk]:not([data-mk-sel="p"]):not([data-mk-in]){opacity:.28}' +
  '@media (prefers-reduced-motion:reduce){[data-mk]{transition:none}}' +
  // one box around a group: solid when the group is selected, dashed when one of its elements is
  '#mk-gbox{position:absolute; pointer-events:none; z-index:99999; outline:3px dashed #FFFFFF99; outline-offset:10px}' +
  '#mk-gbox.on{outline:6px solid #FFFFFF}</style>';
// the preview is drawn twice over: each change loads in the hidden frame (back), which is shown once it has drawn
let renderTimer = 0, front = document.querySelectorAll('.pv')[0], back = document.querySelectorAll('.pv')[1];
function renderPreview() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => {
    const html = MK.withBase(MK.write(S.page, true)).replace(/<\/head>/i, SEL_CSS + '</head>')
      .replace(/<html\b/i, `<html data-no-taps="${S.tapView}"`);
    back.srcdoc = html;
    tapTabs(html);
  }, 120);
}
function sizePreview() {
  const f = $('#frames');
  f.style.width = `${Math.round(1100 * S.zoom)}px`;
  f.style.height = `${Math.round(3840 * S.zoom)}px`;
  $('#zval').textContent = `${Math.round(S.zoom * 100)} %`;
}
function pdoc() { try { return front.contentDocument; } catch (e) { return null; } }
function markSelection() {
  const d = pdoc();
  if (!d) return;
  d.querySelectorAll('[data-mk-sel]').forEach(e => e.removeAttribute('data-mk-sel'));
  d.querySelectorAll('[data-mk-in]').forEach(e => e.removeAttribute('data-mk-in'));
  // the selected panel (or the one holding the selected element) stays bright; the others dim
  const pid = S.sel && selPanelId();
  const pe = pid && d.querySelector(`[data-mk="p${pid}"]`);
  d.documentElement.toggleAttribute('data-mk-focus', !!pe);
  if (pe) (findPanel(pid)?.panel.blocks || []).forEach(b =>
    d.querySelector(`[data-mk="b${b.id}"]`)?.setAttribute('data-mk-in', ''));
  d.getElementById('mk-gbox')?.remove();
  if (!S.sel) return;
  if (pe) pe.setAttribute('data-mk-sel', 'p');
  if (S.sel.t === 'panel') return;
  const mates = groupOf(S.sel.id);
  if (mates) groupBox(d, mates, S.sel.t === 'group');
  // picked something the other tap view shows (in the tree): switch to that view
  const picked = (S.sel.t === 'block' ? [{ id: S.sel.id }] : mates || [])
    .map(m => d.querySelector(`[data-mk="b${m.id}"]`)).filter(Boolean);
  if (picked.length && picked.every(x => x.closest('[data-in]') && d.defaultView.getComputedStyle(x).visibility === 'hidden')) {
    setTapView(3 - S.tapView);
    return;
  }
  if (S.sel.t !== 'block') return;
  const e = d.querySelector(`[data-mk="b${S.sel.id}"]`);
  if (e) e.setAttribute('data-mk-sel', 'b');
}
// tap groups (data-in): the preview shows them as they start (1) or as after their tap (2), never on top of each other
function setTapView(v) { S.tapView = v; renderPreview(); }
function tapTabs(html) {
  const t = $('#tapview');
  t.hidden = !/\bdata-in="\w+"/.test(html);
  t.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === S.tapView));
}
// a box drawn around all of a group's pieces, in the stage's own coordinates
function groupBox(d, mates, on) {
  const st = d.getElementById('stage');
  if (!st) return;
  const sr = st.getBoundingClientRect(), k = sr.width / 1100 || 1;
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  mates.forEach(m => {
    const q = d.querySelector(`[data-mk="b${m.id}"]`)?.getBoundingClientRect();
    if (!q || (!q.width && !q.height)) return;
    l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
  });
  if (l === Infinity) return;
  const box = d.createElement('div');
  box.id = 'mk-gbox';
  if (on) box.className = 'on';
  box.style.cssText = `left:${(l - sr.left) / k}px; top:${(t - sr.top) / k}px; width:${(r - l) / k}px; height:${(b - t) / k}px`;
  st.append(box);
}
// the panel that's selected, or that holds the selected element
function selPanelId() {
  if (!S.sel) return null;
  return S.sel.t === 'panel' ? S.sel.id : (findBlock(S.sel.id) || {}).panel?.id || null;
}
// the element as drawn in the preview (for the values a class gives it)
function previewEl(blockId, slot) {
  const d = pdoc();
  const b = d && d.querySelector(`[data-mk="b${blockId}"]`);
  if (!b || slot === undefined) return b;
  return slotsOf(b)[slot];
}

// ---------- text sized by its box ----------
// a text element (every live slot in it is text or a label) is sized by the box its text takes, not by a font size
function isTextual(el) {
  const sl = slotsOf(el);
  return sl.length > 0 && sl.every(x => ['text', 'label'].includes(x.dataset.lc));
}
// the box the text itself takes in the preview (all its letters), in page px
function textBox(pv) {
  const d = pv.ownerDocument, st = d.getElementById('stage');
  const sr = st.getBoundingClientRect(), k = sr.width / 1100 || 1;
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  const walk = d.createTreeWalker(pv, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent.trim()) continue;
    const rg = d.createRange();
    rg.selectNodeContents(n);
    for (const q of rg.getClientRects()) {
      if (!q.width) continue;
      l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    }
  }
  return l === Infinity ? null : { w: (r - l) / k, h: (b - t) / k };
}
// the text's size: as measured in the preview, or, until the preview has redrawn after a resize, what it was made
const FITTED = {};   // block id -> { html, w, h } after its last resize
function measureText(id) {
  const c = FITTED[id], b = findBlock(id)?.block;
  if (c && b && c.html === b.html) return c;
  const pv = previewEl(id);
  return pv ? textBox(pv) : null;
}
// which side of a text element stays put when it grows: 0 left, 0.5 centre, 1 right (as the skin anchors it)
function textAnchor(pv) {
  const cs = pv.ownerDocument.defaultView.getComputedStyle(pv);
  const al = pv.dataset.align;   // a live value's own anchor (on the element itself)
  if (al) return { right: 1, center: 0.5 }[al] || 0;
  if (/right|end/.test(cs.textAlign) || cs.justifyContent === 'flex-end') return 1;
  if (cs.textAlign === 'center' || cs.justifyContent === 'center') return 0.5;
  return 0;
}
// sizes a text element so its text is v px wide (dim 'w') or tall ('h'): its font, spacing and box grow or shrink
// together, so the text keeps its shape, and its anchored side stays where it is
function fitText(id, dim, v) {
  const pv = previewEl(id), tb = measureText(id);
  if (!pv || !tb || !(v > 0)) return;
  const k = v / (dim === 'w' ? tb.w : tb.h);
  if (!isFinite(k) || Math.abs(k - 1) < 0.002) return;
  const b = findBlock(id).block, cs = pv.ownerDocument.defaultView.getComputedStyle(pv);
  const c = FITTED[id] && FITTED[id].html === b.html ? FITTED[id] : null;   // a resize the preview hasn't drawn yet
  const w0 = c ? c.boxW : parseFloat(cs.width) || 0, l0 = MK.px(MK.styleGet(MK.toEl(b.html), 'left')) ?? (parseFloat(cs.left) || 0);
  const a = textAnchor(pv);
  edit(() => {
    const e = MK.toEl(b.html), top = MK.styleGet(e, 'top');
    scaleEl(e, k);
    MK.styleSet(e, 'left', `${Math.round(l0 + (w0 - w0 * k) * a)}px`);
    MK.styleSet(e, 'top', top);
    b.html = e.outerHTML;
    FITTED[id] = { html: b.html, w: tb.w * k, h: tb.h * k, boxW: w0 * k };
  });
}
// a Width or Height field of a text element: applied on Enter or leaving the field; it shows the text's size in
// the preview as drawn (showPreview fills it in after each redraw)
function textDimField(id, dim) {
  const tb = measureText(id);
  return h('input', { type: 'number', min: 1, step: 1, value: tb ? Math.round(tb[dim]) : '', 'data-textbox': `${id}:${dim}`,
    title: `The text's ${dim === 'w' ? 'width' : 'height'}: the font grows or shrinks to it (Enter)`,
    onchange: e => fitText(id, dim, +e.target.value) });
}

let click = { x: -99, y: -99 }, drag = null;
document.querySelectorAll('.pv').forEach(f => f.addEventListener('load', () => {
  if (f !== back) return;
  const d = f.contentDocument;
  if (!d || !d.getElementById('stage')) return;   // the empty page a new frame starts with
  // shown once lc-live.js has drawn it (two frames later)
  const w = f.contentWindow;
  w.requestAnimationFrame(() => w.requestAnimationFrame(() => {
    if (f !== back || f.contentDocument !== d) return;
    stretchBoxes(d);
    [front, back] = [back, front];
    front.classList.remove('back');
    back.classList.add('back');
    showPreview(d);
  }));
}));
// stretched text (transform: scale) is drawn bigger than the box it takes up; in the preview only (not the saved
// design), margins make its box as big as it looks, so the outline, the group box and clicks follow the stretch.
// The extra goes on the side away from where it's stretched from (its transform-origin) and below it.
function stretchBoxes(d) {
  d.querySelectorAll('[data-lc="text"], [data-lc="label"]').forEach(el => {
    const cs = d.defaultView.getComputedStyle(el);
    if (cs.transform === 'none') return;
    const m = new DOMMatrix(cs.transform);
    if (m.b || m.c) return;
    const w = el.offsetWidth, h = el.offsetHeight, a = w ? parseFloat(cs.transformOrigin) / w : 0;
    const dw = w * (m.a - 1), dh = h * (m.d - 1);
    el.style.marginLeft = `${dw * a}px`;
    el.style.marginRight = `${dw * (1 - a)}px`;
    el.style.marginBottom = `${dh}px`;
  });
}
function showPreview(d) {
  markSelection();
  // the clock fields in the inspector: what the preview shows now (after a format change)
  document.querySelectorAll('[data-shows]').forEach(i => {
    const [bid, j] = i.dataset.shows.split(':'), el = previewEl(bid, +j);
    if (el) i.value = el.textContent;
  });
  document.querySelectorAll('[data-textbox]').forEach(i => {
    const [bid, dim] = i.dataset.textbox.split(':'), el = previewEl(bid), tb = el && textBox(el);
    if (FITTED[bid] && findBlock(bid)?.block.html === FITTED[bid].html && tb) Object.assign(FITTED[bid], tb);
    if (tb && document.activeElement !== i) i.value = Math.round(tb[dim]);
  });
  d.addEventListener('mousedown', e => {
    e.preventDefault();
    const hits = [];
    for (const el of d.elementsFromPoint(e.clientX, e.clientY)) {
      const m = el.closest('[data-mk]');
      if (m && !hits.includes(m.dataset.mk)) hits.push(m.dataset.mk);
    }
    // what's under the pointer, top first: each element's group just before it, then the panel
    // (keys: g<id of the group's first piece>, b<element id>, p<panel id>)
    const order = [];
    hits.filter(k => k[0] === 'b').forEach(k => {
      const g = groupOf(k.slice(1));
      if (g && !order.includes('g' + g[0].id)) order.push('g' + g[0].id);
      order.push(k);
    });
    order.push(...hits.filter(k => k[0] === 'p'));
    const cur = selKey();
    const same = Math.abs(e.clientX - click.x) < 4 && Math.abs(e.clientY - click.y) < 4;
    click = { x: e.clientX, y: e.clientY };
    const top = order.find(k => k[0] === 'b'), topGroup = top && groupOf(top.slice(1));
    let pick, under = null;
    // double-click: into the group, the element itself
    if (e.detail >= 2 && top) pick = top;
    // the same spot again: what's underneath, but only on release without moving (a drag moves what's selected)
    else if (same && order.includes(cur)) { pick = cur; under = order[(order.indexOf(cur) + 1) % order.length]; }
    // already in this group (it, or one of its elements): stay at that level
    else if (topGroup && cur === 'g' + topGroup[0].id) pick = cur;
    else if (topGroup && S.sel && S.sel.t === 'block' && topGroup.some(b => b.id === S.sel.id)) pick = top;
    else pick = order[0];
    if (!pick) { select(null); return; }
    const toSel = k => ({ t: { p: 'panel', g: 'group', b: 'block' }[k[0]], id: k.slice(1) });
    if (pick !== cur) select(toSel(pick));
    const st = d.getElementById('stage');
    drag = { els: [], under: under && toSel(under), x0: e.clientX, y0: e.clientY,
             k: st.getBoundingClientRect().width / 1100, moved: false };
    if (pick[0] !== 'p') {
      // a group moves as one; a selected element moves on its own
      const alone = pick[0] === 'b', id = pick.slice(1);
      const els = (alone ? [{ id }] : groupMates(id)).map(b => {
        const el = d.querySelector(`[data-mk="b${b.id}"]`), cs = el && d.defaultView.getComputedStyle(el);
        return el && { id: b.id, el, l0: parseFloat(cs.left) || 0, t0: parseFloat(cs.top) || 0 };
      }).filter(Boolean);
      Object.assign(drag, { id, els, alone });
    }
  });
  d.addEventListener('mousemove', e => {
    if (!drag) return;
    const dx = (e.clientX - drag.x0) / drag.k, dy = (e.clientY - drag.y0) / drag.k;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 3) return;
    drag.moved = true;
    drag.els.forEach(x => { x.el.style.left = `${x.l0 + dx}px`; x.el.style.top = `${x.t0 + dy}px`; });
  });
  const end = e => {
    if (!drag) return;
    const g = drag; drag = null;
    if (!g.moved) { if (g.under && e.type === 'mouseup') select(g.under); return; }
    if (!g.els.length) return;
    moveBlock(g.id, Math.round((e.clientX - g.x0) / g.k), Math.round((e.clientY - g.y0) / g.k), g.alone,
      Object.fromEntries(g.els.map(x => [x.id, x.l0])));
  };
  d.addEventListener('mouseup', end);
  d.addEventListener('mouseleave', end);
  d.addEventListener('keydown', onKey);
}

// moves an element, with the rest of its group unless alone; lefts0: where the preview drew them (block id -> px)
function moveBlock(id, dx, dy, alone, lefts0) {
  const f = findBlock(id);
  if (!f) return;
  const blocks = alone ? [f.block] : groupMates(id);
  edit(() => blocks.forEach(b => {
    const el = MK.toEl(b.html);
    if (dx) MK.styleSet(el, 'left', `${Math.round(leftOf(b, el, lefts0) + dx)}px`);
    if (f.panel) b.rel += dy;
    else if (dy) MK.styleSet(el, 'top', `${Math.round((MK.px(MK.styleGet(el, 'top')) || 0) + dy)}px`);
    b.html = el.outerHTML;
  }));
}
// an element's left: its own style, else where the preview draws it
function leftOf(b, el, lefts0) {
  const l = MK.px(MK.styleGet(el || MK.toEl(b.html), 'left'));
  if (l !== null) return l;
  if (lefts0 && lefts0[b.id] !== undefined) return lefts0[b.id];
  const pv = previewEl(b.id);
  return pv ? parseFloat(pv.ownerDocument.defaultView.getComputedStyle(pv).left) || 0 : 0;
}

// scales a group by k around its top-left corner: positions, and every px size inside its pieces (fonts, widths,
// heights, letter-spacing, borders), and the px-valued settings of meters (arc thickness, bar and spectrum gaps…)
const PX_ATTRS = ['data-thickness', 'data-gap', 'data-line-width', 'data-step', 'data-range'];
function scaleEl(root, k) {
  const r = v => String(+(v * k).toFixed(1));
  [root, ...root.querySelectorAll('*')].forEach(x => {
    const st = x.getAttribute('style');
    if (st) x.setAttribute('style', st.replace(/(-?\d*\.?\d+)px/g, (m, n) => `${r(+n)}px`));
    PX_ATTRS.forEach(a => { const v = x.getAttribute(a); if (v && /^\d*\.?\d+$/.test(v)) x.setAttribute(a, r(+v)); });
  });
}
// a group's size against how it was added (1 = 100 %), kept as data-scale on its pieces' outer elements
const groupScale = mates => parseFloat(MK.toEl(mates[0].html).getAttribute('data-scale')) || 1;
function scaleGroup(id, k) {
  const f = findBlock(id);
  if (!f || !(k > 0) || Math.abs(k - 1) < 1e-6) return;
  const blocks = groupMates(id);
  const s = +(groupScale(blocks) * k).toFixed(4);
  const lefts = blocks.map(b => leftOf(b));
  const tops = blocks.map(b => (f.panel ? b.rel : MK.px(MK.styleGet(MK.toEl(b.html), 'top')) || 0));
  const hs = blocks.map(b => { const pv = previewEl(b.id); return pv ? pv.offsetHeight : 0; });
  const L0 = Math.min(...lefts), T0 = Math.min(...tops);
  edit(() => {
    blocks.forEach((b, i) => {
      const el = MK.toEl(b.html);
      scaleEl(el, k);
      if (Math.abs(s - 1) < 1e-4) el.removeAttribute('data-scale'); else el.setAttribute('data-scale', String(s));
      MK.styleSet(el, 'left', `${Math.round(L0 + (lefts[i] - L0) * k)}px`);
      const t = Math.round(T0 + (tops[i] - T0) * k);
      if (f.panel) b.rel = t; else MK.styleSet(el, 'top', `${t}px`);
      b.html = el.outerHTML;
    });
    // the panel grows if the group no longer fits
    if (f.panel) {
      const need = Math.max(...blocks.map((b, i) => b.rel + hs[i] * k)) + 50;
      if (f.panel.height < need) f.panel.height = Math.round(need);
    }
  });
}
function ungroup(id) {
  const blocks = groupMates(id);
  edit(() => blocks.forEach(b => { const el = MK.toEl(b.html); el.removeAttribute('data-item'); el.removeAttribute('data-scale'); b.html = el.outerHTML; }));
}
function delGroup(id) {
  const f = findBlock(id), mates = groupMates(id), list = f.panel ? f.panel.blocks : S.page.free;
  edit(() => mates.forEach(b => list.splice(list.indexOf(b), 1)));
  select(f.panel ? { t: 'panel', id: f.panel.id } : null);
}

// ---------- selection ----------
// S.sel: null (the page), { t:'panel', id }, { t:'group', id: any piece's id }, { t:'block', id }
const selKey = () => S.sel ? { panel: 'p', group: 'g', block: 'b' }[S.sel.t] + S.sel.id : null;
function select(sel) {
  // a group is named by its first piece, so the same group is always the same key
  if (sel && sel.t === 'group') { const g = groupOf(sel.id); sel = g ? { t: 'group', id: g[0].id } : { t: 'block', id: sel.id }; }
  S.sel = sel;
  openDrawers();
  revealSelection();
  markSelection();
  closeMenu();
  renderTree();
  renderSide();
  renderTools();
  $('#tree .row.sel')?.scrollIntoView({ block: 'nearest' });
}
// the preview shows a drawer open while it, or one of its elements, is selected (and keeps it open while its
// panel is); "Show it open" on the panel opens it by hand
function openDrawers() {
  if (!S.page) return;
  const pid = selPanelId();
  let changed = false;
  S.page.panels.forEach(p => {
    if (!p.drawer) return;
    const want = pid === p.drawer.id ? true : pid === p.id ? !!p.drawer.open : false;
    if (!!p.drawer.open !== want) { p.drawer.open = want; changed = true; }
  });
  if (changed) renderPreview();
}
// one level up: element → its group → panel → page
function selectUp() {
  if (!S.sel) return;
  const pid = selPanelId();
  if (S.sel.t === 'block' && groupOf(S.sel.id)) return select({ t: 'group', id: S.sel.id });
  const dr = S.sel.t === 'panel' && findPanel(pid)?.drawerOf;   // a drawer: up to its panel
  select(dr ? { t: 'panel', id: dr.id } : S.sel.t !== 'panel' && pid ? { t: 'panel', id: pid } : null);
}

// ---------- the tree: page › panel › group › element ----------
// Rows open on their own along the selection's path; a chevron opens or closes one by hand (kept for the session).
const opened = new Set(), closed = new Set();
let dragIndex = -1, pageDrag = -1;
function isOpen(key, auto) { return closed.has(key) ? false : opened.has(key) || auto; }
function toggle(key, now) {
  if (now) { opened.delete(key); closed.add(key); } else { closed.delete(key); opened.add(key); }
  renderTree();
}
// a selection made in the preview opens its path, even where a row was closed by hand
function revealSelection() {
  if (!S.sel || !S.page) return;
  const pid = selPanelId();
  if (pid) closed.delete('p' + pid);
  else if (S.sel.t !== 'panel') closed.delete('free');
  if (S.sel.t === 'block') { const g = groupOf(S.sel.id); if (g) closed.delete('g' + g[0].id); }
}
// one row; kids: a function returning the child rows (only called when open)
function treeRow({ key, level, cls, label, after, sel, path, kids, auto, onclick, onchev, drag }) {
  const has = !!kids, open = has && !onchev && isOpen(key, auto);
  const chev = onchev || (() => toggle(key, open));
  const row = h('div', Object.assign({
    className: `row l${level} ${cls || ''}${sel ? ' sel' : ''}${path ? ' path' : ''}`, role: 'treeitem',
    'aria-level': level, 'aria-selected': sel ? 'true' : 'false', 'aria-expanded': has ? String(open) : null,
    tabindex: sel ? 0 : -1, 'data-key': key,
    onclick: e => { if (!e.target.closest('label, input, .chev')) onclick ? onclick() : has && toggle(key, open); },
    onkeydown: e => treeKey(e, key, has, open, onclick, chev),
  }, drag || {}),
  h('span', { className: 'chev' + (has ? '' : ' none'), onclick: has ? chev : null, 'aria-hidden': 'true' }),
  label, after);
  return h('div', { className: 'node' }, row, open ? h('div', { className: 'kids', role: 'group' }, kids()) : null);
}
// arrows move through the visible rows, Right/Left open and close, Enter selects
function treeKey(e, key, has, open, onclick, chev) {
  const rows = [...document.querySelectorAll('#tree .row')], i = rows.indexOf(e.currentTarget);
  const go = r => { if (r) { rows.forEach(x => x.tabIndex = -1); r.tabIndex = 0; r.focus(); } };
  if (e.key === 'ArrowDown') { e.preventDefault(); go(rows[i + 1]); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); go(rows[i - 1]); }
  else if (e.key === 'ArrowRight' && has && !open) { e.preventDefault(); chev(); $(`#tree [data-key="${key}"]`)?.focus(); }
  else if (e.key === 'ArrowLeft' && has && open) { e.preventDefault(); toggle(key, true); $(`#tree [data-key="${key}"]`)?.focus(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); go(e.currentTarget.parentElement.parentElement.closest('.node')?.firstElementChild); }
  else if ((e.key === 'Enter' || e.key === ' ') && onclick) { e.preventDefault(); onclick(); $(`#tree [data-key="${key}"]`)?.focus(); }
}
const dropZone = (ok, onDrop) => ({
  ondragover: e => { if (ok()) { e.preventDefault(); e.currentTarget.classList.add('over'); } },
  ondragleave: e => e.currentTarget.classList.remove('over'),
  ondrop: e => { e.preventDefault(); e.currentTarget.classList.remove('over'); onDrop(); },
});

function renderTree() {
  const box = $('#tree');
  if (!box) return;
  box.innerHTML = '';
  renderSwitcher();
  if (!S.page) return;
  const n = S.page.panels.length, tops = MK.tops(S.page);
  const bottom = n ? tops[n - 1] + Math.round(S.page.panels[n - 1].height) : 0;
  $('#olHead').replaceChildren(h('span', {}, `${n} panel${n === 1 ? '' : 's'}`),
    n ? h('span', { className: bottom > PAGE_END ? 'warn' : '', title: `Keep panels above ${PAGE_END}: the page dots sit at 3790` },
      `ends at ${bottom}`) : '');
  const rows = pageKids();
  box.append(...(rows.length ? rows : [h('div', { className: 'ol-empty' }, 'No panels yet. Use + Add under the preview.')]));
}
// a panel's size in the outline: small (left or right), medium, large
function panelSize(p) {
  const sz = libSize(p).toLowerCase();
  return sz === 'small' ? `small · ${boxOf(p).x < 300 ? 'left' : 'right'}` : sz;
}

// ---------- the page switcher (top bar): the open page, and a menu of all of them ----------
const pageOrder = () => S.order.pages.filter(p => S.designs.includes(p));
// without a default= line Rainmeter starts on the first page
const homeOf = order => (order.includes(S.order.default) ? S.order.default : order[0]);
const pageLabel = f => f.replace(/\.html$/, '');
function renderSwitcher() {
  const order = pageOrder(), home = homeOf(order), f = S.opened, i = f ? order.indexOf(f) : -1;
  const sw = $('#sw');
  sw.querySelector('.num').textContent = !S.page ? '' : i >= 0 ? i + 1 : f === 'settings.html' ? '↑' : '–';
  sw.querySelector('.nm').textContent = S.page ? (S.name || S.page.name) : 'Loading…';
  sw.querySelector('.tag').textContent = !S.page ? '' : !f ? 'not saved yet' : f === home ? 'Home'
    : f === 'settings.html' ? 'swipe up' : i < 0 ? 'hidden' : '';
  if (!$('#menu').hidden) renderPageList();
}
function renderPageList() {
  const order = pageOrder(), home = homeOf(order);
  const rest = S.designs.filter(d => !order.includes(d) && d !== 'settings.html');
  const row = (f, i) => {
    const on = i >= 0, cur = f === S.opened;
    return h('div', Object.assign({
      className: `pg${cur ? ' cur' : ''}${on ? '' : ' off'}`, role: 'option', tabindex: 0, 'aria-selected': cur ? 'true' : 'false',
      title: on ? 'Drag to change the swipe order' : '',
      onclick: () => { closeMenu(); if (!cur) openDesign(f); },
      onkeydown: e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); }
        const all = [...document.querySelectorAll('#pageList .pg[tabindex]')], k = all.indexOf(e.currentTarget);
        if (e.key === 'ArrowDown') { e.preventDefault(); all[k + 1]?.focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); all[k - 1]?.focus(); }
      },
    }, on ? Object.assign({ draggable: true,
      ondragstart: e => { pageDrag = i; e.dataTransfer.effectAllowed = 'move'; },
      ondragend: () => { pageDrag = -1; } }, dropZone(() => pageDrag >= 0, () => { movePage(pageDrag, i); pageDrag = -1; })) : {}),
    h('span', { className: 'num' }, on ? i + 1 : f === 'settings.html' ? '↑' : '–'),
    h('span', { className: 'nm', title: `screens\\${f}` }, pageLabel(f)),
    h('small', {}, f === 'settings.html' ? 'swipe up' : !on ? 'hidden' : f === home ? 'Home' : ''));
  };
  const unsaved = S.page && !S.opened ? [h('div', { className: 'pg cur off' }, h('span', { className: 'num' }, '–'),
    h('span', { className: 'nm' }, S.name || S.page.name), h('small', {}, 'not saved yet'))] : [];
  const others = [...rest, ...(S.designs.includes('settings.html') ? ['settings.html'] : [])];
  $('#pageList').replaceChildren(...order.map(row), ...unsaved,
    ...(others.length ? [h('div', { className: 'sub' }, 'Not in the swipe order')] : []), ...others.map(f => row(f, -1)));
}
function openMenu() {
  renderPageList();
  $('#menu').hidden = false;
  $('#sw').setAttribute('aria-expanded', 'true');
  ($('#pageList .pg.cur[tabindex]') || $('#pageList .pg[tabindex]'))?.focus();
}
function closeMenu() { $('#menu').hidden = true; $('#sw').setAttribute('aria-expanded', 'false'); }

// the open page's rows: its panels, then the pieces outside them
function pageKids() {
  const tops = MK.tops(S.page), pid = selPanelId();
  const out = S.page.panels.map((p, i) => treeRow({
    key: 'p' + p.id, level: 1, cls: 'panel',
    label: [h('span', { className: 'sw', style: `background:${accentColor(accentOf(p.html))}` }),
      h('span', { className: 'nm', title: p.name }, short(p.name))],
    after: h('span', { className: 'meta', title: `y ${tops[i]}–${tops[i] + Math.round(p.height)}` }, panelSize(p)),
    sel: S.sel && S.sel.t === 'panel' && S.sel.id === p.id,
    path: S.sel && ((S.sel.t !== 'panel' && pid === p.id) || (p.drawer && pid === p.drawer.id)),
    kids: p.blocks.length || p.drawer ? () => [...blockRows(p.blocks, 2), ...(p.drawer ? [drawerRow(p)] : [])] : null,
    auto: pid === p.id || (p.drawer && pid === p.drawer.id),
    onclick: () => select({ t: 'panel', id: p.id }),
    drag: Object.assign({ draggable: true,
      ondragstart: e => { dragIndex = i; pageDrag = -1; e.dataTransfer.effectAllowed = 'move'; },
      ondragend: () => { dragIndex = -1; } }, dropZone(() => dragIndex >= 0, () => { movePanel(dragIndex, i); dragIndex = -1; })),
  }));
  if (S.page.free.length) {
    const inFree = S.sel && S.sel.t !== 'panel' && !pid;
    out.push(treeRow({ key: 'free', level: 1, cls: 'free', label: h('span', { className: 'nm' }, 'Outside the panels'),
      after: h('span', { className: 'meta' }, S.page.free.length), path: inFree,
      kids: () => blockRows(S.page.free, 2), auto: inFree }));
  }
  return out;
}
// a panel's drawer: the part that opens on a tap
function drawerRow(p) {
  const d = p.drawer, pid = selPanelId();
  return treeRow({
    key: 'p' + d.id, level: 2, cls: 'panel drawer',
    label: [h('span', { className: 'gm', 'aria-hidden': 'true' }, '▾'), h('span', { className: 'nm' }, 'Expanded')],
    after: h('span', { className: 'meta' }, `+${Math.round(d.height)}`),
    sel: S.sel && S.sel.t === 'panel' && S.sel.id === d.id, path: S.sel && S.sel.t !== 'panel' && pid === d.id,
    kids: d.blocks.length ? () => blockRows(d.blocks, 3) : null, auto: pid === d.id,
    onclick: () => select({ t: 'panel', id: d.id }),
  });
}
// a panel's pieces, in page order: each group once (where its first piece is), with its elements under it
function blockRows(blocks, level) {
  const seen = new Set();
  return blocks.map(b => {
    const g = groupOf(b.id);
    if (!g) return elementRow(b, level);
    if (seen.has(g[0].id)) return null;
    seen.add(g[0].id);
    const isSel = S.sel && S.sel.t === 'group' && S.sel.id === g[0].id;
    const inside = S.sel && S.sel.t === 'block' && g.some(x => x.id === S.sel.id);
    return treeRow({
      key: 'g' + g[0].id, level, cls: 'group',
      label: [h('span', { className: 'gm', 'aria-hidden': 'true' }), h('span', { className: 'nm' }, groupName(g))],
      after: h('span', { className: 'meta' }, g.length),
      sel: isSel, path: inside, kids: () => g.map(x => elementRow(x, level + 1)), auto: inside,
      onclick: () => select({ t: 'group', id: g[0].id }),
    });
  });
}
function elementRow(b, level) {
  return treeRow({
    key: 'b' + b.id, level, cls: 'el', label: h('span', { className: 'nm' }, describe(b)),
    sel: S.sel && S.sel.t === 'block' && S.sel.id === b.id, onclick: () => select({ t: 'block', id: b.id }),
  });
}
function movePanel(from, to) {
  if (from < 0 || from === to || to < 0 || to >= S.page.panels.length) return;
  edit(() => {
    // the spacing stays where it was (each place keeps its gap and side by side); then the panels that moved
    // into or out of a row are paired again where two small ones fit
    const ps = S.page.panels, slots = ps.map(p => [p.gap, !!p.beside]);
    const [p] = ps.splice(from, 1);
    ps.splice(to, 0, p);
    ps.forEach((x, i) => { [x.gap, x.beside] = slots[i]; });
    tidyRows(ps, [p, ps[to + 1], ps[from]]);
  });
}
// ---------- side to side: a small panel moves left or right in its row ----------
// The page has two columns of small panels (x 50 and 570, 520 apart). The panel moves one column over, with
// everything on it (and its drawer); a small panel already there swaps over to its old place. The row keeps its
// spacing; its panels are put in order left to right (the first one starts the row, the next sit beside it).
const COL = 520;
function sideways(index, dir) {
  const ps = S.page.panels, p = ps[index], b = boxOf(p);
  const to = b.x + dir * COL;
  if (b.w > COL || to < 50 || to + b.w > 1050) return false;
  let s = index, e = index;                         // the row: p and the panels beside it
  while (s > 0 && ps[s].beside) s--;
  while (e + 1 < ps.length && ps[e + 1].beside) e++;
  const row = ps.slice(s, e + 1);
  const there = row.find(q => q !== p && (() => { const a = boxOf(q); return !(to >= a.x + a.w || a.x >= to + b.w); })());
  if (there && boxOf(there).w > COL) return false;
  return { ps, p, s, row, there };
}
function movePanelSide(index, dir) {
  const m = sideways(index, dir);
  if (!m) return;
  edit(() => {
    shiftPanelX(m.p, dir * COL);
    if (m.there) shiftPanelX(m.there, -dir * COL);
    const slots = m.row.map(q => [q.gap, !!q.beside]);
    m.row.sort((a, c) => boxOf(a).x - boxOf(c).x).forEach((q, k) => { [q.gap, q.beside] = slots[k]; });
    m.ps.splice(m.s, m.row.length, ...m.row);
    tidyRows(m.ps);
  });
}
// moves a panel (its box, everything on it, its drawer) dx px sideways
function shiftPanelX(p, dx) {
  const box = q => { const el = MK.toEl(q.html); MK.styleSet(el, 'left', `${Math.round((MK.px(MK.styleGet(el, 'left')) ?? 50) + dx)}px`); q.html = el.outerHTML; };
  const blocks = list => list.forEach(b => {
    const el = MK.toEl(b.html);
    MK.styleSet(el, 'left', `${Math.round(leftOf(b, el) + dx)}px`);
    b.html = el.outerHTML;
  });
  box(p); blocks(p.blocks);
  if (p.drawer) { box(p.drawer); blocks(p.drawer.blocks); }
}

// ---------- rows: small panels side by side ----------
// can panel i sit beside the one before it: nothing in that row covers its side
function rowFree(ps, i) {
  if (i <= 0) return false;
  const b = boxOf(ps[i]);
  for (let j = i - 1; j >= 0; j--) {
    const a = boxOf(ps[j]);
    if (!(b.x >= a.x + a.w || a.x >= b.x + b.w)) return false;
    if (!ps[j].beside) break;
  }
  return true;
}
// a panel beside one it no longer fits next to goes to a row of its own; the panels in pair are put beside the
// one before them where they fit
function tidyRows(ps, pair = []) {
  ps.forEach((p, i) => {
    if (p.beside && !rowFree(ps, i)) { p.beside = false; p.gap = 40; }
    else if (!p.beside && pair.includes(p) && boxOf(p).w < 1000 && rowFree(ps, i)) { p.beside = true; p.gap = 0; }
  });
}

// ---------- inspector ----------
function field(label, input) { return [h('label', {}, label), input]; }
function num(value, placeholder, onchange) {
  return h('input', { type: 'number', value: value ?? '', placeholder: placeholder ?? '', step: 1,
    oninput: e => onchange(e.target.value === '' ? null : +e.target.value, e) });
}
function text(value, onchange, attrs) {
  return h('input', Object.assign({ value: value ?? '', spellcheck: false, oninput: e => onchange(e.target.value) }, attrs || {}));
}
// a sensor name: a text box, and a list of the known sensors with what each shows, in groups. The arrow shows the
// groups folded (the current sensor's group open), whatever is typed; a click on a group opens or folds it. Typing
// narrows the list (by name, description or group) with every group open.
const SENSOR_OPEN = new Set();   // groups left open in the whole list (kept while the maker is open)
function sensorField(value, onchange, onsettle) {
  const inp = h('input', { value: value ?? '', spellcheck: false, autocomplete: 'off' });
  const list = h('div', { className: 'sensor-list', hidden: true });
  let hi = -1, all = false, openG = new Set();   // all: showing the whole list (the arrow); openG: its unfolded groups
  // what the keys move through: the group headers and the sensors of the open groups
  const shown = () => [...list.children].filter(x => !x.hidden);
  const mark = i => { const r = shown(); hi = Math.max(-1, Math.min(i, r.length - 1));
    r.forEach((x, j) => x.classList.toggle('hi', j === hi)); if (r[hi]) r[hi].scrollIntoView({ block: 'nearest' }); };
  let settled = false;   // once: the properties may be redrawn, which takes this box away
  const settle = () => { if (onsettle && !settled) settled = !!onsettle(inp.value); };   // true: it redrew
  const pick = s => { inp.value = s; close(); onchange(s); settle(); };
  const fold = () => [...list.children].forEach(x => {
    if (x.classList.contains('group')) x.classList.toggle('open', openG.has(x.dataset.g));
    else x.hidden = !openG.has(x.dataset.g);
  });
  function toggle(g) {
    const head = list.querySelector(`.group[data-g="${g}"]`), keep = shown()[hi];
    if (openG.has(g)) openG.delete(g); else openG.add(g);
    if (all) { if (openG.has(g)) SENSOR_OPEN.add(g); else SENSOR_OPEN.delete(g); }
    fold();
    mark(shown().indexOf(keep && !keep.hidden ? keep : head));
    // an opened group scrolls into view as far as it fits
    if (openG.has(g)) { const last = [...list.querySelectorAll(`.opt[data-g="${g}"]`)].pop();
      if (last) { last.scrollIntoView({ block: 'nearest' }); head.scrollIntoView({ block: 'nearest' }); } }
  }
  function open(whole) {
    all = whole;
    const q = all ? '' : inp.value.trim().toLowerCase();
    const names = SENSORS.filter(s => !q || [s, sensorInfo(s), sensorGroup(s)].some(t => t.toLowerCase().includes(q)));
    if (!names.length) { close(); return; }
    const count = {};
    names.forEach(s => { const g = sensorGroup(s); count[g] = (count[g] || 0) + 1; });
    const rows = [];
    names.forEach((s, i) => {
      const g = sensorGroup(s);
      if (!i || g !== sensorGroup(names[i - 1]))
        rows.push(h('div', { className: 'group', 'data-g': g, onmousedown: e => { e.preventDefault(); toggle(g); } },
          h('i', {}, '▸'), g, h('small', {}, String(count[g]))));
      rows.push(h('div', { className: 'opt' + (s === inp.value ? ' cur' : ''), 'data-g': g,
        onmousedown: e => { e.preventDefault(); pick(s); } }, h('b', {}, s), h('span', {}, sensorInfo(s))));
    });
    list.replaceChildren(...rows);
    // the whole list: the groups left open, and the current sensor's; typed: every group with a match
    openG = all ? new Set([...SENSOR_OPEN, ...(SENSORS.includes(inp.value) ? [sensorGroup(inp.value)] : [])])
      : new Set(Object.keys(count));
    fold();
    const r = inp.getBoundingClientRect();
    const lw = Math.min(Math.max(r.width + 26, 340), innerWidth - 16);   // kept inside the window
    // below the box, or above it when there's more room there
    const below = innerHeight - r.bottom - 10, above = r.top - 10, up = below < 200 && above > below;
    list.style.cssText = `left:${Math.max(8, Math.min(r.left, innerWidth - lw - 8))}px; width:${lw}px; ` +
      (up ? `bottom:${innerHeight - r.top + 2}px; max-height:${Math.min(360, above)}px`
          : `top:${r.bottom + 2}px; max-height:${Math.min(360, below)}px`);
    list.hidden = false;
    list.scrollTop = 0;
    mark(all ? shown().findIndex(x => x.classList.contains('cur')) : -1);
    removeEventListener('scroll', onScroll, true);
    addEventListener('scroll', onScroll, true);
  }
  // it's placed on the screen, so a scroll of the inspector (not of the list itself) closes it
  const onScroll = e => { if (e.target !== list) close(); };
  function close() { list.hidden = true; hi = -1; removeEventListener('scroll', onScroll, true); }
  inp.addEventListener('input', () => { onchange(inp.value); open(false); });
  inp.addEventListener('blur', () => { close(); settle(); });
  inp.addEventListener('keydown', e => {
    const cur = list.hidden ? null : shown()[hi];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      if (list.hidden) open(true); else mark(hi + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' && cur) {
      e.preventDefault();
      if (cur.classList.contains('group')) toggle(cur.dataset.g); else pick(cur.firstChild.textContent);
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && cur && cur.classList.contains('group')
      && openG.has(cur.dataset.g) === (e.key === 'ArrowLeft')) { e.preventDefault(); toggle(cur.dataset.g); }
    else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
  });
  const arrow = h('button', { className: 'sensor-arrow', type: 'button', tabIndex: -1, title: 'All sensors',
    onmousedown: e => { e.preventDefault(); if (list.hidden || !all) { inp.focus(); open(true); } else close(); } }, '▾');
  return h('div', { className: 'sensor-field' }, inp, arrow, list);
}

// ---------- fonts ----------
// the Font list: Windows' own fonts, every font the saved pages use (refreshPages), and, once asked for, all the
// fonts installed on this PC. Live text is drawn by Rainmeter, so its font has to be installed where the skin runs.
const WIN_FONTS = ['Bahnschrift', 'Segoe UI', 'Segoe UI Variable Display', 'Segoe UI Variable Text', 'Segoe Print',
  'Segoe Script', 'Arial', 'Arial Black', 'Calibri', 'Cambria', 'Candara', 'Comic Sans MS', 'Consolas', 'Constantia',
  'Corbel', 'Courier New', 'Franklin Gothic Medium', 'Gabriola', 'Georgia', 'Impact', 'Ink Free', 'Lucida Console',
  'Palatino Linotype', 'Sitka Text', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
let PAGE_FONTS = [], PC_FONTS = null;   // PC_FONTS: every installed font, after "All installed fonts…"
const WEIGHTS = [['100', 'Thin'], ['200', 'Extra light'], ['300', 'Light'], ['400', 'Regular'], ['500', 'Medium'],
  ['600', 'Semibold'], ['700', 'Bold'], ['800', 'Extra bold'], ['900', 'Black']];
// the font shorthand the designs use: [italic] [weight] size[/line-height] family
const FONT_RE = /^\s*((?:italic|oblique)\s+)?(?:(\d{3}|normal|bold)\s+)?([\d.]+px(?:\/\S+)?)\s+(.+)$/i;
const firstFont = f => (f || '').split(',')[0].replace(/["']/g, '').trim();
// the family and weight an element's style gives it, or the nearest element around it that sets them
function fontOf(el) {
  const r = { family: '', weight: '' };
  for (let x = el; x && x.nodeType === 1 && !(r.family && r.weight); x = x.parentElement) {
    const m = FONT_RE.exec(MK.styleGet(x, 'font') || '');
    r.family ||= m ? firstFont(m[4]) : firstFont(MK.styleGet(x, 'font-family'));
    const wv = (m && m[2]) || MK.styleGet(x, 'font-weight') || '';
    r.weight ||= ({ normal: '400', bold: '700' })[wv] || (/^\d{3}$/.test(wv) ? wv : '');
    if (m && !r.weight) r.weight = '400';   // a shorthand without a weight means 400
  }
  return r;
}
// sets an element's font family and/or weight: inside its font shorthand when it has one, else on their own
function setFont(x, family, weight) {
  const q = f => `'${f.replace(/'/g, '')}'`;
  const sh = MK.styleGet(x, 'font'), m = sh && FONT_RE.exec(sh);
  if (m) MK.styleSet(x, 'font', `${m[1] || ''}${weight || m[2] || '400'} ${m[3]} ${family ? q(family) : m[4]}`);
  else {
    if (family) MK.styleSet(x, 'font-family', q(family));
    if (weight) MK.styleSet(x, 'font-weight', weight);
  }
}
// an element's stretch, [x, y], from its transform: scale(x[, y]) (1, 1: none)
function stretchOf(el) {
  const m = /scale\(\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/.exec(MK.styleGet(el, 'transform') || '');
  return m ? [+m[1], +(m[2] ?? m[1])] : [1, 1];
}
// a menu of fonts, each written in itself; value: the font the element shows now
function fontPicker(value, onchange) {
  const sel = h('select', { className: 'font-pick', style: `font-family:'${value}'` });
  function fill() {
    const names = [...new Set([...(PC_FONTS || [...WIN_FONTS, ...PAGE_FONTS]), value].filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    sel.replaceChildren(...names.map(f => h('option', { value: f, selected: f === value, style: `font-family:'${f}'` }, f)));
    if (!PC_FONTS && 'queryLocalFonts' in window) sel.append(h('option', { value: '*' }, 'All installed fonts…'));
  }
  sel.addEventListener('change', async () => {
    if (sel.value !== '*') { value = sel.value; sel.style.fontFamily = `'${value}'`; onchange(value); return; }
    try {   // the browser asks once whether the maker may see the installed fonts
      PC_FONTS = [...new Set((await window.queryLocalFonts()).map(f => f.family))];
    } catch (e) { status('The browser didn\'t allow the list of installed fonts'); }
    fill();
  });
  fill();
  return sel;
}
function rgbHex(v) {
  const m = (v || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
  if (!m) return v || '';
  const x = n => (+n).toString(16).padStart(2, '0').toUpperCase();
  return '#' + x(m[1]) + x(m[2]) + x(m[3]) + (m[4] !== undefined && +m[4] < 1 ? x(Math.round(+m[4] * 255)) : '');
}
// a colour: the text (any CSS colour, #RRGGBBAA too) and a picker for the RGB part
function color(value, placeholder, onchange) {
  const t = h('input', { value: value || '', placeholder: placeholder || '', spellcheck: false });
  const base = v => { const m = (v || placeholder || '').match(/^#([0-9a-f]{6})/i); return m ? '#' + m[1] : '#ffffff'; };
  const p = h('input', { type: 'color', value: base(value) });
  t.oninput = () => { p.value = base(t.value); onchange(t.value || null); };
  p.oninput = () => {
    const alpha = (t.value.match(/^#[0-9a-f]{6}([0-9a-f]{2})$/i) || [])[1] || '';
    t.value = p.value.toUpperCase() + alpha;
    onchange(t.value);
  };
  return h('div', { className: 'color' }, t, p);
}

// the properties pane: a breadcrumb up the hierarchy, then the properties of the selected level only
// a folding section of the properties; each one stays open or closed as it was last left (by its title)
const SEC_OPEN = {};
function sec(title, sum, open, ...kids) {
  return h('details', { className: 'sec', open: title in SEC_OPEN ? SEC_OPEN[title] : open,
    ontoggle: e => { SEC_OPEN[title] = e.target.open; } },
  h('summary', {}, title, sum !== '' && sum !== null && sum !== undefined ? h('span', { className: 'sum' }, sum) : ''),
  h('div', { className: 'sb' }, kids));
}
// the properties' header: where the selection is, its name, what it is, and what can be done to it
function ph(title, what, ...acts) {
  const a = acts.flat().filter(Boolean);
  return h('div', { className: 'ph' }, h('nav', { className: 'crumb', id: 'crumbs', 'aria-label': 'Selection' }),
    h('h2', {}, title), what ? h('div', { className: 'what' }, what) : '', a.length ? h('div', { className: 'acts' }, a) : '');
}
function renderSide() {
  const box = $('#inspector');
  box.innerHTML = '';
  // a selection the last change removed (or a group that's been taken apart)
  if (S.sel && S.page) {
    const t = S.sel.t;
    if (t === 'panel' ? !findPanel(S.sel.id) : !findBlock(S.sel.id)) S.sel = null;
    else if (t === 'group' && !groupOf(S.sel.id)) S.sel = { t: 'block', id: S.sel.id };
  }
  if (!S.page) return;
  const pid = selPanelId();
  const parts = !S.sel ? pageInspector()
    : S.sel.t === 'panel' ? (findPanel(pid).drawerOf ? drawerProps(pid) : panelProps(pid))
    : S.sel.t === 'group' ? groupInspector(S.sel.id)
    : blockInspector(S.sel.id);
  box.append(...parts.flat().filter(Boolean));
  renderCrumbs();
}
function renderCrumbs() {
  const nav = $('#crumbs');
  if (!nav || !S.page) return;
  nav.innerHTML = '';
  const pid = selPanelId(), p = pid && findPanel(pid).panel;
  const g = S.sel && S.sel.t !== 'panel' ? groupOf(S.sel.id) : null;
  const trail = [[S.name || S.page.name, null]];
  if (S.sel && S.sel.t !== 'panel' && !p) trail.push(['Outside the panels', undefined]);
  const dOf = pid && findPanel(pid).drawerOf;
  if (dOf) trail.push([short(dOf.name), { t: 'panel', id: dOf.id }]);
  if (p) trail.push([dOf ? 'Expanded' : short(p.name), { t: 'panel', id: p.id }]);
  if (g) trail.push([groupName(g), { t: 'group', id: g[0].id }]);
  if (S.sel && S.sel.t === 'block') trail.push([describe(findBlock(S.sel.id).block), S.sel]);
  trail.forEach(([label, sel], i) => {
    const last = i === trail.length - 1;
    nav.append(last || sel === undefined
      ? h('span', { 'aria-current': last ? 'location' : null }, label)
      : h('button', { onclick: () => select(sel) }, label));
  });
}

// the page's own settings (nothing selected, or "Page settings" in the page menu)
function pageInspector() {
  const tops = MK.tops(S.page), last = S.page.panels.length - 1;
  const bottom = last >= 0 ? tops[last] + Math.round(S.page.panels[last].height) : 0;
  const f = S.opened, order = pageOrder(), on = !!f && order.includes(f), home = homeOf(order);
  const plain = f && f !== 'settings.html';
  return [
    ph(S.name || S.page.name, f ? `Page · screens\\${f}` : 'Page · not saved yet',
      plain ? h('button', { className: 'danger', onclick: () => deletePage(f) }, 'Delete page') : ''),
    sec('Page', !f ? 'not saved yet' : f === 'settings.html' ? 'swipe up' : on ? `page ${order.indexOf(f) + 1} of ${order.length}` : 'hidden', true,
      h('div', { className: 'grid' },
        field('Name', text(S.name, v => { S.name = v.trim(); renderSwitcher(); renderStatus(); },
          { title: 'Its file in screens\\ (letters, numbers, - and _). Save to use the new name; the old file stays.' })),
        plain ? field('Show', h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: on,
          onchange: e => showPage(f, e.target.checked) }), on ? `page ${order.indexOf(f) + 1} of ${order.length}` : 'not in the swipe order')) : '',
        plain ? field('Home', h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: f === home, disabled: !on || f === home,
          onchange: () => saveOrder(order, f) }), f === home ? 'shown when Rainmeter starts' : 'show it when Rainmeter starts')) : ''),
      !f ? h('p', { className: 'hint' }, 'Save it to put it in the swipe order.')
        : f === 'settings.html' ? h('p', { className: 'hint' }, 'The settings page opens with a swipe up, not in the swipe order.') : '',
      plain ? h('p', { className: 'hint' }, 'Drag pages in the page menu (top left) to change their order.') : ''),
    sec('Room', `ends at ${bottom}`, true,
      h('p', {}, `${S.page.panels.length} panels; the last one ends at y ${bottom} of 3840.`),
      bottom > PAGE_END ? h('p', { className: 'warn' }, `That's past ${PAGE_END}: the page dots and the input buttons sit at the bottom (y 3790).`) : ''),
    sec('Saving and installing', '', false, h('p', { className: 'hint' },
      'Save keeps the previous version in maker\\backups\\. Install rebuilds the skin from the saved pages. ' +
      'Designs (in the page menu) keeps a snapshot of all your pages.')),
  ];
}

// a group's top-left corner: the leftmost left and the topmost top of its pieces (top: in its panel, or on the page)
function groupPos(id) {
  const f = findBlock(id), mates = groupMates(id);
  return {
    left: Math.round(Math.min(...mates.map(b => leftOf(b)))),
    top: Math.round(Math.min(...mates.map(b => (f.panel ? b.rel : MK.px(MK.styleGet(MK.toEl(b.html), 'top')) || 0)))),
  };
}
// moves a group so its corner is at left / top (null: leave that one), inside an edit()
function moveGroupTo(id, left, top) {
  const f = findBlock(id), pos = groupPos(id);
  const dx = left === null ? 0 : left - pos.left, dy = top === null ? 0 : top - pos.top;
  groupMates(id).forEach(b => {
    const el = MK.toEl(b.html);
    if (dx) MK.styleSet(el, 'left', `${Math.round(leftOf(b, el) + dx)}px`);
    if (f.panel) b.rel += dy;
    else if (dy) MK.styleSet(el, 'top', `${Math.round((MK.px(MK.styleGet(el, 'top')) || 0) + dy)}px`);
    b.html = el.outerHTML;
  });
}

// a group: the pieces of one ready-made item, which move and scale together
function groupInspector(id) {
  const mates = groupMates(id), f = findBlock(id), p = f.panel;
  const named = mates.some(b => (b.comments || []).length);
  const by = k => scaleGroup(id, k);
  const others = p ? allBoxes().filter(x => x !== p) : [];
  const pos = groupPos(id), sc = Math.round(groupScale(mates) * 100);
  return [
    ph(groupName(mates), `Group of ${mates.length} elements${p ? '' : ' · outside the panels'}`,
      h('button', { title: 'Make its elements separate', onclick: () => ungroup(id) }, 'Ungroup'),
      others.length ? h('select', { title: 'Move it to another panel', onchange: e => e.target.value && moveToPanel(id, e.target.value) },
        h('option', { value: '' }, 'Move to…'), others.map(o => h('option', { value: o.id }, boxName(o)))) : '',
      h('button', { className: 'danger', onclick: () => delGroup(id) }, 'Delete')),
    sec('Place', `${pos.left}, ${pos.top} · ${sc} %`, true,
      h('div', { className: 'grid' },
        field('Name', text(named ? groupName(mates) : '', v => edit(() => setGroupName(mates, v), `g${id}n`), { placeholder: `Group of ${mates.length}` })),
        // its top-left corner (the leftmost and topmost of its pieces); the pieces keep their places in it
        field('Left', num(pos.left, '', v => v !== null && edit(() => moveGroupTo(id, v, null), `g${id}x`))),
        field(p ? 'Top (in panel)' : 'Top', num(pos.top, '', v => v !== null && edit(() => moveGroupTo(id, null, v), `g${id}y`))),
        // its size against how it was added (the buttons change it too); applied on Enter or leaving the field
        field('Size %', h('div', { className: 'stretch' },
          h('input', { type: 'number', value: sc, step: 1, min: 10, title: 'Type a size, then Enter',
            onchange: e => { const v = +e.target.value; if (v > 0) by(v / 100 / groupScale(groupMates(id))); } }),
          h('button', { className: 'small', onclick: () => by(0.9) }, '−10'),
          h('button', { className: 'small', onclick: () => by(1 / 0.9) }, '+10')))),
      h('p', { className: 'hint' }, 'Drag it in the preview, or nudge it with the arrow keys (Shift: 10 px). ' +
        'Double-click one of its elements to change just that one.')),
    tapSec(mates, `g${id}tap`),
  ];
}

// ---------- tap groups: a tap on one element shows, hides or toggles a group of others ----------
// data-in="<group>" on the elements that come and go; data-tap="<group>" (+ data-tap-do, data-tap-seconds) on the
// one that's tapped. On a ready-made group, the fields set all its pieces (the tap on the first one).
const tapGroupNames = () => [...new Set([...MK.write(S.page).matchAll(/data-(?:in|tap)="(\w+)"/g)].map(m => m[1]))].sort();
const cleanGroup = v => v.trim().replace(/\W+/g, '_');
function tapProps(blocks, k) {
  const els = blocks.map(b => MK.toEl(b.html)), first = els[0];
  const setAll = (kk, fn, which) => edit(() => blocks.forEach((b, i) => {
    if (which !== undefined && i !== which) return;
    const e = MK.toEl(b.html); fn(e); b.html = e.outerHTML;
  }), `${k}${kk}`);
  const attr = (e, name, v) => (v === '' || v === null ? e.removeAttribute(name) : e.setAttribute(name, v));
  const inG = first.getAttribute('data-in') || '', tapG = first.getAttribute('data-tap') || '';
  const list = 'tapgroups';
  const names = h('datalist', { id: list }, tapGroupNames().map(n => h('option', { value: n })));
  const doV0 = tapG ? (first.getAttribute('data-tap-do') || 'toggle') : '';
  // "hides or shows": a toggle on a group that starts shown (data-tap-start="shown")
  const doV = doV0 === 'toggle' && first.getAttribute('data-tap-start') === 'shown' ? 'toggle-shown' : doV0;
  return [names, h('div', { className: 'grid' },
    field('A tap on it', h('select', { onchange: e => {
      const d = e.target.value;
      setAll('do', x => {
        if (!d) { ['data-tap', 'data-tap-do', 'data-tap-seconds', 'data-tap-start'].forEach(a => x.removeAttribute(a)); return; }
        x.setAttribute('data-tap-do', d === 'toggle-shown' ? 'toggle' : d);
        attr(x, 'data-tap-start', d === 'toggle-shown' ? 'shown' : '');
        if (!x.getAttribute('data-tap')) x.setAttribute('data-tap', tapGroupNames().find(n => n !== inG) || 'controls');
      }, 0);
      renderSide();
    } }, [['', 'does nothing'], ['toggle', 'shows or hides'], ['toggle-shown', 'hides or shows (starts shown)'],
      ['show', 'shows'], ['hide', 'hides']]
      .map(([v, t]) => h('option', { value: v, selected: v === doV }, t)))),
    doV ? field('Group', text(tapG, v => setAll('tg', e => attr(e, 'data-tap', cleanGroup(v)), 0), { placeholder: 'controls', list })) : '',
    doV ? field('Back after s', num(MK.px(first.getAttribute('data-tap-seconds')), 'stays',
      v => setAll('ts', e => attr(e, 'data-tap-seconds', v ? String(v) : ''), 0))) : '',
    field('It comes and goes with', text(inG, v => setAll('in', e => attr(e, 'data-in', cleanGroup(v))),
      { placeholder: 'no group', list, title: 'A group of elements a tap on another element shows or hides (hidden until then)' })),
  ), h('details', { className: 'more' }, h('summary', {}, 'How taps work'), h('p', { className: 'hint' },
    'Put the elements that come and go in a group (It comes and goes with), then pick what a tap on another element ' +
    'does to that group. A group starts hidden unless every tap on it hides it or it starts shown. "Taps" under the ' +
    'preview shows the groups as they start or after the tap. To swap two groups, put two taps on the same spot: one ' +
    '"shows or hides" the new group, the other "hides or shows" the old one.'))];
}
// what a tap does, in a few words (the section's summary)
function tapSum(blocks) {
  const e = MK.toEl(blocks[0].html), inG = e.getAttribute('data-in'), tg = e.getAttribute('data-tap');
  const parts = [];
  if (tg) parts.push(`${{ toggle: 'shows or hides', show: 'shows', hide: 'hides' }[e.getAttribute('data-tap-do') || 'toggle']} ${tg}`);
  if (inG) parts.push(`comes with ${inG}`);
  return parts.join(' · ') || 'nothing';
}
const tapSec = (blocks, k) => { const sum = tapSum(blocks); return sec('Show or hide on a tap', sum, sum !== 'nothing', ...tapProps(blocks, k)); };

function panelProps(id) {
  const { panel: p, index } = findPanel(id);
  const tops = MK.tops(S.page);
  const accs = MK.accents(S.page.css);
  const cur = accentOf(p.html);
  const key = k => `p${id}${k}`;
  const pe = MK.toEl(p.html);
  // the panel as drawn (its colours may come from the page's .panel rule)
  const d = pdoc(), pv = d && d.querySelector(`[data-mk="p${id}"]`);
  const pcs = pv ? pv.ownerDocument.defaultView.getComputedStyle(pv) : null;
  const pst = (k, prop, v) => edit(() => { const e = MK.toEl(p.html); MK.styleSet(e, prop, v); p.html = e.outerHTML; }, key(k));
  const bg = MK.styleGet(pe, 'background') || MK.styleGet(pe, 'background-color');
  const small = boxOf(p).w <= COL && !findPanel(id).drawerOf;
  return [
    ph(short(p.name), `${libSize(p)} panel · y ${tops[index]}–${tops[index] + Math.round(p.height)}`,
      h('button', { onclick: () => dupPanel(index) }, 'Duplicate'),
      h('button', { title: 'Keep a copy in Saved panels, to add to any page from + Add', onclick: () => saveToLibrary(p) }, 'Save as ready-made'),
      h('button', { className: 'danger', onclick: () => delPanel(index) }, 'Delete')),
    p.blocks.length ? '' : h('p', { className: 'hint', style: 'margin:10px 16px' }, 'It\'s empty: use + Add under the preview to put something in it.'),
    sec('Place', `${Math.round(p.height)} tall${p.beside ? ' · beside the one before' : ''}`, true,
      h('div', { className: 'grid' },
        field('Height', num(Math.round(p.height), '', v => v !== null && v > 20 && edit(() => { p.height = v; }, key('h')))),
        p.beside && index ? '' :
          field(index ? 'Gap above' : 'Top', num(Math.round(p.gap), '', v => v !== null && edit(() => { p.gap = v; }, key('g'))))),
      // small panels: side by side with the one before, in the same row
      index && (p.beside || (boxOf(p).w < 1000 && rowFree(S.page.panels, index))) ? h('label', { className: 'check' },
        h('input', { type: 'checkbox', checked: !!p.beside,
          onchange: e => edit(() => { p.beside = e.target.checked; p.gap = p.beside ? 0 : 40; }) }),
        ` Beside "${short(S.page.panels[index - 1].name)}" (same row)`) : '',
      h('div', { className: 'row' },
        h('button', { className: 'small', onclick: () => movePanel(index, index - 1), disabled: index === 0 }, 'Move up'),
        h('button', { className: 'small', onclick: () => movePanel(index, index + 1), disabled: index === S.page.panels.length - 1 }, 'Move down'),
        ...(small ? [
          h('button', { className: 'small', onclick: () => movePanelSide(index, -1), disabled: !sideways(index, -1) }, 'Move left'),
          h('button', { className: 'small', onclick: () => movePanelSide(index, 1), disabled: !sideways(index, 1) }, 'Move right')] : []))),
    sec('Look', cur || 'no accent', true, h('div', { className: 'grid' },
      field('Name', text(p.name, v => edit(() => { p.name = v; }, key('n')))),
      field('Accent', h('select', { onchange: e => setAccent(p, cur, e.target.value) },
        [h('option', { value: '' }, '(none)')].concat(accs.map(a => h('option', { value: a.name, selected: a.name === cur }, a.name))))),
      field('Background', color(bg, bg ? '' : 'page default', v => pst('bg', 'background', v))),
      field('Edge colour', color(MK.styleGet(pe, 'border-color'), pcs ? rgbHex(pcs.borderTopColor) : '', v => pst('bc', 'border-color', v))),
      field('Edge width', num(MK.px(MK.styleGet(pe, 'border-width')), pcs ? Math.round(parseFloat(pcs.borderTopWidth)) : '',
        v => pst('bw', 'border-width', v === null ? null : `${v}px`))))),
    sec('Expands on a tap', p.drawer ? 'yes' : 'no', !!p.drawer, ...expandProps(p)),
  ];
}
// ---------- expandable panels: a tap on the panel opens its drawer over the panels below ----------
function expandProps(p) {
  const d = p.drawer;
  return [
    h('div', { className: 'grid' },
      field('Expands', h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !!d,
        onchange: e => e.target.checked ? addDrawer(p) : delDrawer(p) }),
        d ? 'a tap opens its expanded part' : 'add a part that opens on a tap')),
      d ? field('Show it', h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !!d.open,
        onchange: e => { d.open = e.target.checked; renderPreview(); } }), 'open in the preview')) : ''),
    d ? h('div', { className: 'row' }, h('button', { className: 'small', onclick: () => select({ t: 'panel', id: d.id }) }, 'Edit the expanded part')) : '',
    h('p', { className: 'hint' }, 'A tap opens it over the panels below. Another tap, a tap anywhere else, or 30 seconds close it.'),
  ];
}
function addDrawer(p) {
  // a group name no other part of the page uses
  const used = MK.write(S.page).match(/data-group="[^"]+"/g) || [];
  let n = 1;
  while (used.includes(`data-group="x${n}"`)) n++;
  const pane = emptyPanel('Expanded');
  // solid (it covers the panels below) and lifted by a deeper shadow
  const e = MK.toEl(pane.html);
  MK.styleSet(e, 'background', '#0E1828');
  MK.styleSet(e, 'box-shadow', '0 30px 80px #000C');
  const d = { id: MK.newId(), group: `x${n}`, name: 'Expanded', comments: [], html: e.outerHTML, height: 400, gap: 20,
              blocks: [], open: true };
  edit(() => {
    const pe = MK.toEl(p.html);
    pe.setAttribute('data-expands', d.group);
    p.html = pe.outerHTML;
    p.drawer = d;
  });
  select({ t: 'panel', id: d.id });
}
function delDrawer(p) {
  const d = p.drawer;
  if (!d) return;
  if (d.blocks.length && !confirm(`Remove the expanded part of "${p.name}" and the ${d.blocks.length} elements in it?`)) return renderSide();
  edit(() => {
    const pe = MK.toEl(p.html);
    pe.removeAttribute('data-expands');
    p.html = pe.outerHTML;
    delete p.drawer;
  });
  select({ t: 'panel', id: p.id });
}
function drawerProps(id) {
  const { panel: d, drawerOf: p } = findPanel(id);
  const top = MK.tops(S.page)[S.page.panels.indexOf(p)] + Math.round(p.height + d.gap);
  const key = k => `p${id}${k}`;
  const de = MK.toEl(d.html);
  const bg = MK.styleGet(de, 'background') || MK.styleGet(de, 'background-color');
  return [
    ph('Expanded', `Opens from ${short(p.name)} · y ${top}–${top + Math.round(d.height)}`,
      h('button', { onclick: () => select({ t: 'panel', id: p.id }) }, 'Back to the panel'),
      h('button', { className: 'danger', onclick: () => delDrawer(p) }, 'Remove')),
    sec('Place', `${Math.round(d.height)} tall`, true, h('div', { className: 'grid' },
      field('Background', color(bg, '', v => edit(() => { const e = MK.toEl(d.html); MK.styleSet(e, 'background', v); d.html = e.outerHTML; }, key('bg')))),
      field('Height', num(Math.round(d.height), '', v => v !== null && v > 20 && edit(() => { d.height = v; }, key('h')))),
      // below the panel's bottom edge (negative: over the panel)
      field('Gap', num(Math.round(d.gap), '', v => v !== null && edit(() => { d.gap = v; }, key('g'))))),
      h('p', { className: 'hint' }, 'Shown here while it or one of its elements is picked. It opens over the panels below, so give it a solid background.')),
  ];
}
function setAccent(p, from, to) {
  if (from === to || (!from && !to)) return;
  edit(() => {
    // (none): the class comes off; what used the accent falls back to its own colour
    const swap = html => {
      const el = MK.toEl(html);
      [el, ...el.querySelectorAll('[class]')].forEach(e => {
        if (!from || !e.classList.contains(from)) return;
        if (to) e.classList.replace(from, to);
        else { e.classList.remove(from); if (!e.classList.length) e.removeAttribute('class'); }
      });
      return el;
    };
    const pe = swap(p.html);
    if (!from) pe.classList.add(to);
    p.html = pe.outerHTML;
    p.blocks.forEach(b => { b.html = swap(b.html).outerHTML; });
  });
}
// an empty frame, below the selected panel (or at the end)
function newPanel() {
  if (!S.page) return;
  const pid = selPanelId(), f = pid && findPanel(pid);
  const p = emptyPanel('New panel');
  edit(() => S.page.panels.splice(f ? f.index + 1 : S.page.panels.length, 0, p));
  select({ t: 'panel', id: p.id });
}
// accent: a class the page defines (.cyan { --acc:… }), if any
function emptyPanel(name, accent) {
  // the page's .panel rule places and shapes it; a page without one gets that inline
  const own = MK.rules(S.page.css).some(r => /(^|[\s,])\.panel(?![\w-])/.test(r.sel));
  const style = (own ? '' : 'position:absolute; left:50px; width:1000px; border-radius:28px; border:2px solid #1A2840; ') +
    'background:#0C1424E6; border-color:#1A2840';
  const cls = accent && MK.accents(S.page.css).some(a => a.name === accent) ? ` ${accent}` : '';
  return { id: MK.newId(), name, html: `<div class="panel${cls}" style="${style}"></div>`, height: 400,
           gap: S.page.panels.length ? 40 : 60, notes: [], blocks: [] };
}

// ---------- the toolbar: ready-made items (presets.js), added as a group of separate elements ----------
const CONTENT_W = 900;   // panels span x 50–1050; their content x 100–1000
let lastGroup = null;    // where the last group went: the next one goes beside it if it fits
const OPEN_SECS = new Set();   // ready-made sections left open (kept while the maker is open)
function openAdd(on = $('#drawer').hidden) {
  $('#drawer').hidden = !on;
  $('#add').setAttribute('aria-expanded', String(on));
  if (on) { renderTools(); $('#find').focus(); }
}
// where Add puts things: the selected panel (or the one holding the selection)
function addTarget() { const pid = selPanelId(); return pid ? findPanel(pid)?.panel || null : null; }
function renderTools() {
  if ($('#drawer').hidden || !S.page) return;
  const box = $('#toolList'), q = $('#find').value.trim().toLowerCase();
  const p = addTarget(), dOf = p && findPanel(p.id).drawerOf;
  $('#into').replaceChildren(...(p ? ['Adds to ', h('b', {}, dOf ? `${short(dOf.name)} › expanded` : short(p.name)), '. Pick another panel to add there.']
    : ['No panel picked: what you add goes in a new panel at the end.']));
  const hit = (...words) => !q || words.some(w => (w || '').toLowerCase().includes(q));
  const out = [];
  const basics = Object.entries(ELEMENTS).filter(([k, e]) => hit(k, e.tip));
  if (basics.length) out.push(h('h4', {}, 'Basics'), h('div', { className: 'chips' }, basics.map(([k, e]) =>
    h('button', { title: e.tip, onclick: () => addBasic(k) }, k))));
  const panels = [
    ['Empty panel', 'An empty frame, below the selected panel', () => newPanel()],
    ['Saved panel…', 'One of your saved panels (a panel\'s "Save as ready-made")', () => { S.libTab = 'lib'; openLibrary(); }],
    ['From a page…', 'A copy of a panel that\'s on one of your pages', () => { S.libTab = 'pages'; openLibrary(); }],
  ].filter(([k, t]) => hit(k, t, 'panel'));
  if (panels.length) out.push(h('h4', {}, 'Panels'), h('div', { className: 'chips' }, panels.map(([k, t, fn]) => h('button', { title: t, onclick: fn }, k))));
  const secs = PRESETS.SECTIONS.map(sec => [sec, sec.items.filter(it => hit(sec.name, it.name, ...it.styles))]).filter(([, its]) => its.length);
  if (secs.length) out.push(h('h4', {}, 'Ready-made'));
  secs.forEach(([sec, its]) => {
    const sw = (MK.accents(S.page.css).find(a => a.name === sec.accent) || {}).color || '#555';
    out.push(h('details', { open: !!q || OPEN_SECS.has(sec.name), style: `--sw:${sw}`,
      ontoggle: e => { if (!q) (e.target.open ? OPEN_SECS.add(sec.name) : OPEN_SECS.delete(sec.name)); } },
    h('summary', {}, h('i'), sec.name, h('span', { className: 'n' }, its.length)),
    its.map(it => h('div', { className: 'item' }, h('div', { className: 'nm' }, it.name),
      h('div', { className: 'chips' }, it.styles.map(st => h('button', {
        title: `Add ${sec.name} ${it.name.toLowerCase()}${it.styles.length > 1 ? ` as ${st.toLowerCase()}` : ''}`,
        onclick: () => addPreset(sec, it, st),
      }, it.styles.length > 1 ? st : 'Add')))))));
  });
  if (!out.length) out.push(h('p', { className: 'none' }, `Nothing matches "${q}". Try a sensor (temperature, fan, clock) or "panel".`));
  box.replaceChildren(...out);
}
// a basic element goes in the selected panel; with none picked, in a new one
function addBasic(kind) {
  if (!addTarget()) newPanel();
  addElement(addTarget(), kind);
}
// how far down a panel's elements reach (from its top), as drawn in the preview
function contentBottom(p) {
  let y = 0;
  for (const b of p.blocks) {
    const el = previewEl(b.id);
    const hgt = el ? el.offsetHeight : (MK.px(MK.styleGet(MK.toEl(b.html), 'height')) ?? 60);
    y = Math.max(y, b.rel + hgt);
  }
  return y;
}
function addPreset(sec, item, style) {
  if (!S.page) return;
  const pid = selPanelId();
  let p = pid && findPanel(pid) && findPanel(pid).panel, made = false;
  if (!p) { p = emptyPanel(sec.name, sec.accent); made = true; }
  const acc = accentOf(p.html);
  const c = { name: acc, acc: accentColor(acc) };
  const { w, h: gh } = PRESETS.size(item, style);
  // beside the last group if there's room, else under everything in the panel
  let X = 0, Y = 50;
  if (!made && lastGroup && lastGroup.pid === p.id && p.blocks.length && lastGroup.x + lastGroup.w + 40 + w <= CONTENT_W) {
    X = lastGroup.x + lastGroup.w + 40; Y = lastGroup.y;
  } else if (!made && p.blocks.length) {
    // the preview may not have drawn the last group yet: its own size counts too
    const last = lastGroup && lastGroup.pid === p.id ? lastGroup.y + lastGroup.h : 0;
    Y = Math.max(contentBottom(p), last) + 40;
  }
  const g = PRESETS.build(item, style, 100 + X, c);
  // the pieces share data-item, so they move and scale as one group
  const gid = g.pieces.length > 1 ? MK.newId() : null;
  const blocks = g.pieces.map((pc, i) => ({
    id: MK.newId(), html: pc.html.replace(/ class=""/, '').replace(/^\s*<([a-z][\w-]*)/i, gid ? `<$1 data-item="${gid}"` : '<$1'),
    rel: Y + pc.y, before: false,
    comments: i ? [] : [`<!-- ${sec.name} ${item.name.toLowerCase()}${item.styles.length > 1 ? ` (${style.toLowerCase()})` : ''} -->`],
  }));
  edit(() => {
    if (made) S.page.panels.push(p);
    // a script the items need (the weather icons)
    if (sec.script) MK.ensureScript(S.page, sec.script);
    p.blocks.push(...blocks);
    const need = Y + gh + 50;
    if (made || p.height < need) p.height = need;
  });
  lastGroup = { pid: p.id, x: X, y: Y, w, h: gh };
  select({ t: 'panel', id: p.id });
}
function dupPanel(index) {
  const src = S.page.panels[index];
  const c = JSON.parse(JSON.stringify(src));
  c.id = MK.newId(); c.blocks.forEach(b => { b.id = MK.newId(); }); c.name = src.name + ' copy';
  if (c.drawer) {
    const used = MK.write(S.page).match(/data-group="[^"]+"/g) || [];
    let n = 1;
    while (used.includes(`data-group="x${n}"`)) n++;
    c.drawer.id = MK.newId(); c.drawer.group = `x${n}`; c.drawer.open = false;
    c.drawer.blocks.forEach(b => { b.id = MK.newId(); });
    const pe = MK.toEl(c.html); pe.setAttribute('data-expands', c.drawer.group); c.html = pe.outerHTML;
  }
  c.gap = 40; c.beside = false;
  edit(() => { S.page.panels.splice(index + 1, 0, c); tidyRows(S.page.panels, [c]); });
  select({ t: 'panel', id: c.id });
}
function delPanel(index) {
  const p = S.page.panels[index];
  if (!confirm(`Delete the panel "${p.name}" and everything in it?`)) return;
  edit(() => {
    const [gone] = S.page.panels.splice(index, 1);
    const next = S.page.panels[index];
    // the one beside it takes its place in the row (or the page's first place)
    if (next && next.beside && !gone.beside) { next.beside = false; next.gap = gone.gap; }
    if (index === 0 && S.page.panels[0]) { S.page.panels[0].gap = gone.gap; S.page.panels[0].beside = false; }
    tidyRows(S.page.panels);
  });
  select(null);
}

// what "Add" puts in a panel (a: the panel's accent: name and colour)
const ELEMENTS = {
  'Label': { tip: 'Fixed text',
    html: a => `<div style="position:absolute; left:100px; top:0px"><span data-lc="label" style="font:400 34px 'Bahnschrift'; color:#E8F1FF">Label</span></div>` },
  'Title': { tip: 'Fixed text in the accent colour, spaced out',
    html: a => `<div class="${a.name || ''}" style="position:absolute; left:100px; top:0px"><span data-lc="label" style="font:600 34px 'Bahnschrift'; letter-spacing:8px; color:var(--acc, ${a.color})">TITLE</span></div>` },
  'Sensor value': { tip: 'A sensor\'s value with its unit, and a label above, below or beside it (or none); the clock and date too',
    html: a => ELS.value({ sensor: 'CPULOAD', sample: 32, unit: '%', label: 'Load', pos: 'above' }) },
  'Bar': { tip: 'A sensor as a segmented bar',
    html: a => `<div data-lc="bar" data-sensor="RAMLOAD" data-segments="40" data-gap="5" data-on="${a.color}" data-off="#1A2436" data-sample="42" style="position:absolute; left:100px; top:0px; width:800px; height:44px"></div>` },
  'Gauge': { tip: 'A sensor as a round gauge, its value inside and a label; a second gauge inside it if you want one',
    html: a => ELS.gauge({ sensor: 'CPULOAD', sample: 40, unit: '%', label: 'Load', on: a.color, max: 100 }) },
  'Chart': { tip: 'A sensor\'s history as a line chart',
    html: a => `<div data-lc="chart" data-sensor="CPULOAD" data-step="6" data-color="${a.color}" data-fill-color="${a.color}26" data-line-width="3" style="position:absolute; left:100px; top:0px; width:800px; height:120px; border-bottom:2px solid #1A2840"></div>` },
  'Divider': { tip: 'A thin line',
    html: a => `<div style="position:absolute; left:100px; top:0px; width:800px; height:2px; background:#1A2840"></div>` },
  // an invisible touch area over the whole panel (size it to the part that should react): opens a page, or the second clock
  'Tap area': { tip: 'An invisible area a tap acts on: open another page, or show the second clock', top: 0,
    html: a => `<div data-lc="button" data-action="page" data-page="${TAP_PAGES()[0] || ''}" style="position:absolute; left:${a.box.x}px; top:0px; width:${a.box.w}px; height:${a.height}px"></div>` },
};
// the pages a tap area can open: the swipe order, without this page
const TAP_PAGES = () => S.order.pages.filter(f => S.designs.includes(f) && f !== S.opened);
// what a tap area does (data-action): the ones the inspector can set, and how they read
const TAP_ACTIONS = { page: 'Open a page', timezone: 'Second clock' };
function addElement(p, kind) {
  const acc = accentOf(p.html);
  const html = ELEMENTS[kind].html({ name: acc, color: accentColor(acc), box: boxOf(p), height: Math.round(p.height) }).replace(' class=""', '');
  const rel = ELEMENTS[kind].top ?? Math.round(Math.min(p.height - 60, Math.max(40, p.height / 2 - 40)));
  const b = { id: MK.newId(), html, comments: [], rel };
  edit(() => p.blocks.push(b));
  select({ t: 'block', id: b.id });
}

// the page's second-clock taps (tap areas with data-action="timezone"), in panels, drawers or outside the panels
const clockTaps = () => [...allBoxes().flatMap(p => p.blocks), ...S.page.free]
  .filter(b => slotsOf(MK.toEl(b.html)).some(z => z.dataset.lc === 'button' && z.dataset.action === 'timezone'));
// a tap area's action: its own attributes, and the other action's taken away
function setTapAction(x, act) {
  ['data-page', 'data-tz', 'data-tz-name', 'data-seconds'].forEach(a => x.removeAttribute(a));
  x.setAttribute('data-action', act);
  if (act === 'page') x.setAttribute('data-page', TAP_PAGES()[0] || '');
  // the builder's fallback if Windows' time zone data can't be read (the city itself comes from the settings page)
  if (act === 'timezone') {
    // the page's Seconds (shared by its second-clock taps), else 5
    const other = clockTaps().map(b => slotsOf(MK.toEl(b.html)).find(z => z.dataset.action === 'timezone').dataset.seconds).find(Boolean);
    x.setAttribute('data-tz', '-3'); x.setAttribute('data-tz-name', 'Buenos Aires'); x.setAttribute('data-seconds', other || '5');
  }
}

// ---------- the combined elements (elements.js): their own section ----------
const EL_KIND = { value: 'Sensor value', gauge: 'Gauge' };
const EL_PART = { value: 'Value', unit: 'Unit', outer: 'Gauge', inner: 'Second gauge' };
function elSection(el, upd) {
  const kind = el.dataset.el, P = x => ELS.part(el, x);
  if (kind === 'value') {
    const lb = ELS.labelOf(el), u = P('unit'), live = !!(u && u.dataset.lc);
    return sec('Sensor value', `${lb.pos ? `“${lb.text}” ${lb.pos}` : 'no label'}${u ? ` · ${u.textContent}` : ''}`, true, h('div', { className: 'grid' },
      field('Label', h('select', { onchange: e => { upd('elpos', x => ELS.setLabel(x, e.target.value)); renderSide(); } },
        Object.entries(ELS.POS).map(([v, n]) => h('option', { value: v, selected: v === lb.pos }, n)))),
      lb.pos ? field('Label text', text(lb.text, v => upd('eltext', x => ELS.setLabel(x, ELS.labelOf(x).pos, v)))) : '',
      field('Unit', text(live ? '' : u ? u.textContent : '', v => upd('elunit', x => ELS.setUnit(x, v, false)),
        { placeholder: live ? '°C / °F' : 'none', disabled: live })),
      field('°C / °F', h('input', { type: 'checkbox', checked: live, title: 'The unit follows the temperature setting (°C or °F)',
        onchange: e => { upd('ellive', x => ELS.setUnit(x, e.target.checked ? '' : '°C', e.target.checked)); renderSide(); } })),
    ));
  }
  if (kind === 'gauge') {
    const l1 = P('label'), inner = P('inner'), l2 = P('label2'), mid = P('mid');
    const check = (k, on, fn) => h('input', { type: 'checkbox', checked: on, onchange: e => { upd(k, x => fn(x, e.target.checked)); renderSide(); } });
    return sec('Gauge', [mid ? 'value inside' : '', l1 ? `“${l1.textContent}”` : '', inner ? `second gauge · ${sensorWords(inner.dataset.sensor)}` : ''].filter(Boolean).join(' · ') || 'just the ring', true,
      h('div', { className: 'grid' },
        field('Value inside', check('elmid', !!mid, (x, on) => ELS.setMid(x, on))),
        field('Label', check('ell1', !!l1, (x, on) => ELS.setGaugeLabel(x, 'label', on))),
        l1 ? field('Label text', text(l1.textContent, v => upd('ell1t', x => ELS.setGaugeLabel(x, 'label', true, v)))) : '',
        field('Second gauge', check('elin', !!inner, (x, on) => ELS.setInner(x, on))),
        inner ? field('Its label', check('ell2', !!l2, (x, on) => ELS.setGaugeLabel(x, 'label2', on))) : '',
        inner && l2 ? field('Its label text', text(l2.textContent, v => upd('ell2t', x => ELS.setGaugeLabel(x, 'label2', true, v)))) : ''),
      inner ? h('p', { className: 'hint' }, 'The second gauge\'s sensor and colours are under Shows.') : '');
  }
  return null;
}
function blockInspector(id) {
  const f = findBlock(id);
  const { block: b, panel: p } = f;
  const el = MK.toEl(b.html);
  const key = k => `b${id}${k}`;
  const pv = previewEl(id);
  const pcs = pv ? pv.ownerDocument.defaultView.getComputedStyle(pv) : null;
  // a change to the block's element (or one of its slots), as one undo step per field
  const upd = (k, fn) => edit(() => { const e = MK.toEl(b.html); fn(e); b.html = e.outerHTML; }, key(k));
  const pxField = (prop, ph) => num(MK.px(MK.styleGet(el, prop)), ph, v => upd(prop, e => MK.styleSet(e, prop, v === null ? null : `${v}px`)));
  const textual = isTextual(el);   // text: Width and Height size its font
  const place = (h('div', { className: 'grid' },
    field('Left', pxField('left', pcs ? Math.round(parseFloat(pcs.left)) : '')),
    p ? field('Top (in panel)', num(Math.round(b.rel), '', v => v !== null && edit(() => { b.rel = v; }, key('rel'))))
      : field('Top', pxField('top', '')),
    ...(el.dataset.el === 'gauge' ? [field('Size', num(MK.px(MK.styleGet(el, 'width')), '', v => v > 0 && upd('gsize', e => {
      const l = MK.styleGet(e, 'left'), tp = MK.styleGet(e, 'top');
      scaleEl(e, v / (MK.px(MK.styleGet(e, 'width')) || v));
      MK.styleSet(e, 'left', l); MK.styleSet(e, 'top', tp);
    })))]
      : textual ? [field('Width', textDimField(id, 'w')), field('Height', textDimField(id, 'h'))]
      : [field('Width', pxField('width', pcs ? Math.round(parseFloat(pcs.width)) : '')),
        field('Height', pxField('height', pcs ? Math.round(parseFloat(pcs.height)) : ''))]),
  ));

  const shows = [], nSlots = slotsOf(el).length;
  // the live slots (data-lc) in it
  slotsOf(el).forEach((s, j) => {
    const t = s.dataset.lc, sen = (s.dataset.sensor || '').toUpperCase();
    const ps = previewEl(id, j), cs = ps ? ps.ownerDocument.defaultView.getComputedStyle(ps) : null;
    const us = (k, fn) => upd(`s${j}${k}`, e => fn(slotsOf(e)[j]));
    const attr = (name, ph) => text(s.getAttribute(name), v => us(name, x => (v === '' ? x.removeAttribute(name) : x.setAttribute(name, v))), { placeholder: ph || '' });
    const attrColor = (name, ph) => color(s.getAttribute(name), ph, v => us(name, x => (v ? x.setAttribute(name, v) : x.removeAttribute(name))));
    const rows = [];
    if (!['label', 'button', 'toggle'].includes(t) || s.hasAttribute('data-sensor'))
      // a sensor with other choices (the clock's Format) redraws the properties once it's picked or left
      rows.push(field('Sensor', sensorField(s.dataset.sensor, v => us('sensor', x => {
        x.setAttribute('data-sensor', v);
        const f = FORMATS[v.toUpperCase()];   // a format the new sensor doesn't have goes
        if (x.hasAttribute('data-sub') && !(f && f.includes(x.dataset.sub))) x.removeAttribute('data-sub');
      }), v => { const k = x => (FORMATS[x] || x === 'APM' ? x : ''); if (k(v.toUpperCase()) === k(sen)) return false; renderSide(); return true; })));
    if (FORMATS[sen]) rows.push(field('Format', h('select', { onchange: e => us('sub', x => (e.target.value ? x.setAttribute('data-sub', e.target.value) : x.removeAttribute('data-sub'))) },
      FORMATS[sen].map(o => h('option', { value: o, selected: (s.dataset.sub || '') === o }, formatLabel(sen, o))))));
    // the clock, date and day always show the real time (in the preview and on the screen): no sample to set
    if (t === 'text' && (FORMATS[sen] || sen === 'APM'))
      rows.push(field('Shows', h('input', { value: ps ? ps.textContent : '', disabled: true, 'data-shows': `${id}:${j}`, title: 'The live clock: set what it shows with Format' })));
    else if (['text', 'label'].includes(t) && !s.children.length)
      rows.push(field(t === 'label' ? 'Text' : 'Sample', text(s.textContent, v => us('txt', x => { x.textContent = v; }))));
    if (['bar', 'arc', 'chart', 'marker', 'needle'].includes(t)) rows.push(field('Sample', attr('data-sample', '0–100')));
    // a Home Assistant tap area: which tile (ha-tiles.ini) it switches
    if (t === 'button' && s.dataset.action === 'ha') rows.push(field('Tile', attr('data-tile', '1–6')));
    // a tap area (the Tap area tool): what a tap does, and its settings
    if (t === 'button' && (TAP_ACTIONS[s.dataset.action] || !s.dataset.action)) {
      const act = s.dataset.action || 'page';
      rows.push(field('Action', h('select', { onchange: e => { us('act', x => setTapAction(x, e.target.value)); renderSide(); } },
        Object.entries(TAP_ACTIONS).map(([v, l]) => h('option', { value: v, selected: v === act }, l)))));
      if (act === 'page') {
        const cur = s.dataset.page || '', opts = TAP_PAGES();
        if (cur && !opts.includes(cur)) opts.unshift(cur);
        rows.push(field('Page', h('select', { onchange: e => us('page', x => x.setAttribute('data-page', e.target.value)) },
          opts.map(f => h('option', { value: f, selected: f === cur },
            f.replace(/\.html$/, '') + (S.order.pages.includes(f) ? '' : ' (not in the swipe order: the tap does nothing)'))))));
      } else if (act === 'timezone') {
        // the skin has one Seconds per page (every clock switches together), so it's set on all of the page's
        // second-clock taps at once
        const n = clockTaps().length;
        rows.push(field('Seconds', num(MK.px(s.dataset.seconds), '5', v => edit(() => clockTaps().forEach(tb => {
          const e = MK.toEl(tb.html), x = slotsOf(e).find(z => z.dataset.action === 'timezone');
          if (v) x.setAttribute('data-seconds', String(v)); else x.removeAttribute('data-seconds');
          tb.html = e.outerHTML;
        }), key('secs')))));
        rows.push(h('p', { className: 'hint', style: 'grid-column:1 / -1; margin:0' }, 'Every clock and date on the page shows the ' +
          'Second clock city (settings page) for these seconds.' + (n > 1 ? ` The page has ${n} second-clock taps: they share this value.` : '')));
      }
    }
    if (['text', 'label'].includes(t)) {
      // as the element shows now: its own font, or the one it inherits
      const own = fontOf(s);
      rows.push(field('Font', fontPicker(own.family || (cs ? firstFont(cs.fontFamily) : 'Bahnschrift'), v => us('font', x => setFont(x, v, null)))));
      const wt = own.weight || (cs ? String(cs.fontWeight) : '400');
      rows.push(field('Weight', h('select', { onchange: e => us('weight', x => setFont(x, null, e.target.value)) },
        WEIGHTS.map(([w, n]) => h('option', { value: w, selected: w === wt }, `${n} (${w})`)))));
      // stretch: the letters drawn wider or taller than the font makes them (transform: scale on the element),
      // from the side the text is anchored to and its top; the skin draws it the same way
      const [sx, sy] = stretchOf(s);
      const setStretch = (x, ax, v) => {
        const cur = stretchOf(x), nx = ax === 'x' ? v : cur[0], ny = ax === 'y' ? v : cur[1];
        if (Math.abs(nx - 1) < 1e-3 && Math.abs(ny - 1) < 1e-3) { MK.styleSet(x, 'transform', null); MK.styleSet(x, 'transform-origin', null); return; }
        MK.styleSet(x, 'transform', `scale(${+nx.toFixed(3)}, ${+ny.toFixed(3)})`);
        // a transform doesn't apply to an inline element (a span in a line)
        const ps = previewEl(id, j);
        if (ps && ps.ownerDocument.defaultView.getComputedStyle(ps).display === 'inline') MK.styleSet(x, 'display', 'inline-block');
        const pv = previewEl(id), a = pv ? textAnchor(pv) : 0;
        MK.styleSet(x, 'transform-origin', `${a === 1 ? 'right' : a === 0.5 ? 'center' : 'left'} top`);
      };
      const pct = (ax, v0) => h('input', { type: 'number', min: 10, step: 5, value: Math.round(v0 * 100), placeholder: '100',
        title: 'Enter to apply', onchange: e => { const v = +e.target.value || 100; us(`st${ax}`, x => setStretch(x, ax, v / 100)); } });
      rows.push(field('Stretch %', h('div', { className: 'stretch' },
        h('span', {}, '↔'), pct('x', sx), h('span', {}, '↕'), pct('y', sy))));
    }
    if (['text', 'label', 'icon'].includes(t)) {
      rows.push(field('Colour', color(MK.styleGet(s, 'color'), cs ? rgbHex(cs.color) : '', v => us('color', x => MK.styleSet(x, 'color', v)))));
      const fs = MK.styleGet(s, 'font-size') || (MK.styleGet(s, 'font') || '').match(/([\d.]+)px/)?.[1];
      if (!textual || t === 'icon') rows.push(field('Size', num(MK.px(fs), cs ? Math.round(parseFloat(cs.fontSize)) : '', v => us('size', x => {
        const font = MK.styleGet(x, 'font');
        if (font && /[\d.]+px/.test(font) && v !== null) MK.styleSet(x, 'font', font.replace(/[\d.]+px/, `${v}px`));
        else MK.styleSet(x, 'font-size', v === null ? null : `${v}px`);
      }))));
    }
    if (['bar', 'arc', 'needle', 'marker'].includes(t)) {
      rows.push(field('On', attrColor('data-on')), field('Off', attrColor('data-off')), field('Gradient to', attrColor('data-gradient')));
    }
    if (t === 'chart') rows.push(field('Line', attrColor('data-color')), field('Fill', attrColor('data-fill-color')));
    if (['bar', 'arc', 'chart', 'needle'].includes(t)) rows.push(field('Max', attr('data-max', t === 'chart' ? 'auto or a number' : '100')));
    if (['text', 'bar', 'arc', 'needle'].includes(t) && sen)
      rows.push(field('Warn above', attr('data-warn', 'none')), field('Warn colour', attrColor('data-warn-color', '#FF3B3B')));
    if (t === 'text' && sen) rows.push(field('Decimals', attr('data-decimals', 'auto')));
    // a tap area reads as one (its skin type, "button", means nothing here)
    const head = t === 'button' && (TAP_ACTIONS[s.dataset.action] || !s.dataset.action) ? 'Tap action'
      : EL_PART[s.dataset.elPart] || t + (sen ? ` · ${sen}` : '');
    shows.push(h('div', { className: 'slot' }, nSlots > 1 ? h('div', { className: 'k' }, head) : '', h('div', { className: 'grid' }, rows)));
  });

  // a week strip (data-today labels): today's colour and weight, kept on the element around the labels
  if (el.querySelector('[data-today]') || el.matches('[data-today]')) {
    const host = el.matches('[data-today-color]') ? el : el.querySelector('[data-today-color]') || el;
    const path = e => (host === el ? e : e.querySelector('[data-today-color]') || e);
    shows.push(h('div', { className: 'slot' }, h('div', { className: 'k' }, 'Today'), h('div', { className: 'grid' },
      field('Colour', color(host.getAttribute('data-today-color'), '#FFB547', v => upd('tdc', e => {
        const x = path(e); v ? x.setAttribute('data-today-color', v) : x.removeAttribute('data-today-color'); }))),
      field('Bold', h('input', { type: 'checkbox', checked: (host.getAttribute('data-today-weight') || '700') >= '600',
        onchange: ev => upd('tdw', e => path(e).setAttribute('data-today-weight', ev.target.checked ? '700' : '400')) })))));
  }

  // a plain box (a divider): its fill
  if (!slotsOf(el).length) {
    const bgv = MK.styleGet(el, 'background') || MK.styleGet(el, 'background-color');
    shows.push(h('div', { className: 'grid' }, field('Fill', color(bgv, pcs ? rgbHex(pcs.backgroundColor) : '', v => upd('fill', e => {
      MK.styleSet(e, 'background-color', null);
      MK.styleSet(e, 'background', v);
    })))));
  }

  // fixed text (captions, units)
  const texts = textsOf(el).filter(x => !(el.dataset.el && x.dataset.elPart));
  if (texts.length) {
    shows.push(h('div', { className: 'slot' }, h('div', { className: 'k' }, 'Fixed text'),
      h('div', { className: 'grid' }, texts.map((x, j) => field('Text', text(x.textContent, v => upd(`t${j}`, e => {
        textsOf(e).filter(y => !(e.dataset.el && y.dataset.elPart))[j].textContent = v; })))))));
  }

  // its group (a ready-made item): scaling, ungrouping and deleting it are on the group's own properties
  const g = groupOf(id);
  const others = allBoxes().filter(x => x !== p);
  const L = MK.px(MK.styleGet(el, 'left')) ?? (pcs ? Math.round(parseFloat(pcs.left)) : 0);
  const T = p ? Math.round(b.rel) : (MK.px(MK.styleGet(el, 'top')) ?? 0);
  const W = pcs ? Math.round(parseFloat(pcs.width)) : null, H = pcs ? Math.round(parseFloat(pcs.height)) : null;
  const s0 = slotsOf(el)[0], t0 = s0 && s0.dataset.lc, sen0 = s0 && s0.dataset.sensor;
  const isTap = t0 === 'button' && nSlots === 1;
  const what = (el.dataset.el ? `${EL_KIND[el.dataset.el]}${sen0 ? ' · ' + sen0 : ''}` : s0 ? `${SLOT_KIND[t0] || t0}${sen0 ? ' · ' + sen0 : ''}` : 'Fixed text or shape') + (p ? '' : ' · outside the panels');
  const own = elSection(el, upd);
  const showsSum = isTap ? describe(b).replace(/^Tap: /, '') : sen0 ? sensorWords(sen0)
    : s0 && ['text', 'label'].includes(t0) ? s0.textContent.trim().slice(0, 24) : '';
  // the raw HTML, for anything the fields don't cover
  const ta = h('textarea', { value: b.html, spellcheck: false });
  return [
    ph(describe(b), what,
      h('button', { onclick: () => dupBlock(id) }, 'Duplicate'),
      // moving one piece of a group moves the whole group (moveToPanel), so that's on the group
      p && others.length && !g ? h('select', { title: 'Move it to another panel', onchange: e => e.target.value && moveToPanel(id, e.target.value) },
        h('option', { value: '' }, 'Move to…'), others.map(o => h('option', { value: o.id }, boxName(o)))) : '',
      h('button', { className: 'danger', onclick: () => delBlock(id) }, 'Delete')),
    sec('Place', `${L}, ${T}${W !== null ? ` · ${W} × ${H}` : ''}`, true, place,
      g ? h('p', { className: 'hint' }, 'Part of ', h('button', { className: 'link', onclick: () => select({ t: 'group', id }) }, groupName(g)),
        '. Dragging and the arrow keys move just this element.') : ''),
    own || '',
    shows.length ? sec(isTap ? 'Tap action' : 'Shows', showsSum, true, shows) : '',
    g ? '' : tapSec([b], key('tap')),
    sec('HTML', 'for anything else', false, ta,
      h('div', { className: 'row' }, h('button', { className: 'small', onclick: () => {
        const e = MK.toEl(ta.value);
        if (!e) return alert('That isn\'t an element.');
        edit(() => { b.html = e.outerHTML; });
      } }, 'Apply'))),
  ];
}
function dupBlock(id) {
  const f = findBlock(id);
  const c = Object.assign(JSON.parse(JSON.stringify(f.block)), { id: MK.newId(), comments: [] });
  // a copy of one piece doesn't join its group
  if (itemOf(c.html)) { const e = MK.toEl(c.html); e.removeAttribute('data-item'); e.removeAttribute('data-scale'); c.html = e.outerHTML; }
  if (f.panel) c.rel += 30;
  edit(() => (f.panel ? f.panel.blocks : S.page.free).splice(f.index + 1, 0, c));
  select({ t: 'block', id: c.id });
}
function delBlock(id) {
  const f = findBlock(id);
  edit(() => (f.panel ? f.panel.blocks : S.page.free).splice(f.index, 1));
  select(f.panel ? { t: 'panel', id: f.panel.id } : null);
}
function moveToPanel(id, pid) {
  const f = findBlock(id), to = findPanel(pid).panel;
  // the whole group goes, keeping its layout
  const mates = groupMates(id), top = Math.min(...mates.map(b => b.rel));
  const shift = Math.min(top, Math.max(0, to.height - 40)) - top;
  edit(() => mates.forEach(b => {
    f.panel.blocks.splice(f.panel.blocks.indexOf(b), 1);
    b.rel += shift;
    b.before = false;
    to.blocks.push(b);
  }));
  select({ t: S.sel && S.sel.t === 'group' ? 'group' : 'block', id });
}

// ---------- library ----------
// two tabs: the panel library (maker\library.html, by size) and the panels already on your pages (by page)
S.libTab = 'lib';
function openLibrary() {
  document.querySelectorAll('#libTabs button').forEach(b => b.onclick = () => { S.libTab = b.dataset.src; libraryList(); });
  libraryList();
  $('#library').showModal();
}
// Small: half width; Medium: full width, about as tall as a small one; Large: taller
function libSize(p) {
  if (boxOf(p).w < 900) return 'Small';
  return p.height <= 560 ? 'Medium' : 'Large';
}
// the library's sections already say the size: keep only other words, e.g. MUSIC (ART)
const libName = p => (p.name || '').replace(/\s*\((SMALL|MEDIUM|LARGE|FULL)\)/i, '');
// a small live picture of a saved panel: the panel alone on a page, scaled down and cropped to its box
const THUMB_H = 64;
function libThumb(src, p) {
  const box = boxOf(p), k = THUMB_H / p.height;
  const one = Object.assign({}, src, { panels: [Object.assign({}, p, { gap: 60, beside: false })] });
  const f = h('iframe', { tabIndex: -1, loading: 'lazy', scrolling: 'no' });
  const html = MK.write(one);
  f.srcdoc = MK.withBase(html);
  // the stage's full size: a page fits its stage to the window, so anything smaller would shrink it again
  const sh = +((html.match(/id="stage"[^>]*data-height="(\d+)"/) || [])[1] || 3840);
  f.style.cssText = `width:1100px; height:${sh}px; transform:scale(${k});`
    + `margin:${-60 * k}px 0 0 ${-box.x * k}px`;
  return h('span', { className: 'thumb', style: `width:${Math.round(box.w * k)}px; height:${THUMB_H}px` }, f);
}
function libraryList() {
  const list = $('#libList');
  list.innerHTML = '';
  document.querySelectorAll('#libTabs button').forEach(b => b.classList.toggle('on', b.dataset.src === S.libTab));
  const button = (src, p, saved) => {
    const acc = (MK.accents(src.css).find(a => p.html.includes(a.name)) || {}).color;
    const add = h('button', { className: 'lib' + (saved ? ' withthumb' : ''), style: `--sw:${acc || '#555'}`,
      onclick: () => { addFromLibrary(src, p); $('#library').close(); } },
      ...(saved ? [libThumb(src, p)] : []),
      saved ? libName(p) : short(p.name),
      h('span', { className: 'hint' }, `${Math.round(boxOf(p).w)}×${Math.round(p.height)}`));
    return saved ? h('span', { className: 'libsaved' }, add,
      h('button', { className: 'small danger', title: 'Remove it from the panel library', onclick: () => unsaveFromLibrary(p) }, '×')) : add;
  };
  if (S.libTab === 'lib') {
    const lib = S.saved_lib;
    if (!lib || !lib.panels.length) {
      list.append(h('p', { className: 'empty' }, 'No saved panels yet: use a panel\'s "Save as ready-made".'));
      return;
    }
    for (const size of ['Small', 'Medium', 'Large']) {
      const ps = lib.panels.filter(p => libSize(p) === size)
        .sort((x, y) => libName(x).localeCompare(libName(y), undefined, { sensitivity: 'base' }));
      if (!ps.length) continue;
      list.append(h('h4', {}, size));
      ps.forEach(p => list.append(button(lib, p, true)));
    }
  } else {
    for (const src of S.library) {
      if (!src.panels.length) continue;
      list.append(h('h4', {}, src.file));
      src.panels.forEach(p => list.append(button(src, p, false)));
    }
  }
}
// a panel box's left and width (small panels set their own; .panel's are 50 and 1000)
function boxOf(p) {
  const el = MK.toEl(p.html);
  return { x: MK.px(MK.styleGet(el, 'left')) ?? 50, w: MK.px(MK.styleGet(el, 'width')) ?? 1000 };
}
function addFromLibrary(src, panel) {
  let at = S.page.panels.length;
  if (S.sel) {
    const pid = S.sel.t === 'panel' ? S.sel.id : (findBlock(S.sel.id) || {}).panel?.id;
    const f = pid && findPanel(pid);
    if (f) at = f.index + 1;
  }
  let np;
  edit(() => {
    np = MK.importPanel(S.page, src, panel);
    np.gap = S.page.panels.length ? 40 : 60;
    np.beside = false;
    S.page.panels.splice(at, 0, np);
    // a small panel next to a row that leaves its side free goes beside it
    tidyRows(S.page.panels, [np]);
  });
  select({ t: 'panel', id: np.id });
}

// ---------- saved panels (maker\library.html): ready-made panels kept apart from the pages ----------
async function loadSavedLib() {
  try {
    const r = await fetch('/maker/library.html?' + Date.now());
    S.saved_lib = r.ok ? await MK.parse(await r.text(), 'library.html') : null;
  } catch (e) { console.warn(e); S.saved_lib = null; }
}
async function writeSavedLib(lib, msg) {
  try {
    await api('/api/library', { html: MK.write(lib) });
    await loadSavedLib();
    status(msg, 'ok');
  } catch (e) { status('Saved panels: ' + e.message, 'bad'); }
}
async function saveToLibrary(p) {
  await loadSavedLib();
  // a new library: this page's head and styles, no panels
  const lib = S.saved_lib || Object.assign(JSON.parse(JSON.stringify(S.page)), { file: 'library.html', name: 'library', panels: [], free: [], trailing: [] });
  const np = MK.importPanel(lib, S.page, p);
  np.gap = lib.panels.length ? 40 : 60;
  np.beside = false;
  if (np.drawer) delete np.drawer.open;
  lib.panels.push(np);
  await writeSavedLib(lib, `Saved "${short(p.name)}" in Saved panels`);
}
async function unsaveFromLibrary(p) {
  const lib = S.saved_lib;
  if (!lib || !confirm(`Remove "${short(p.name)}" from Saved panels?`)) return;
  const i = lib.panels.indexOf(p);
  if (i < 0) return;
  // the rest stay one under another
  lib.panels.splice(i, 1);
  lib.panels.forEach((q, j) => { q.gap = j ? 40 : 60; q.beside = false; });
  await writeSavedLib(lib, `Removed "${short(p.name)}" from Saved panels`);
  libraryList();
}

// ---------- files ----------
async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}
async function loadDesign(file) {
  const t = await (await fetch(`/screens/${file}`)).text();
  return MK.parse(t, file);
}
async function refreshPages() {
  const j = await api('/api/pages');
  S.designs = j.designs;
  S.order = { pages: j.pages, default: j.default };
  renderTree();
}

// ---------- the pages: swipe order (pages.txt) and the start page ----------
async function saveOrder(pages, def) {
  try {
    const j = await api('/api/order', { pages, default: def });
    S.order = { pages: j.pages, default: j.default };
  } catch (e) { status('pages.txt: ' + e.message, 'bad'); }
  renderTree();
}
function movePage(from, to) {
  const order = S.order.pages.filter(p => S.designs.includes(p));
  if (from < 0 || from === to || to < 0) return;
  const [f] = order.splice(from, 1);
  order.splice(to, 0, f);
  saveOrder(order, S.order.default);
}
// taking a page out and back in puts it back where it was (and the start page stays the start page)
S.removed = {};
function showPage(f, on) {
  const order = S.order.pages.filter(p => S.designs.includes(p) && p !== f);
  const home = S.order.pages.includes(S.order.default) ? S.order.default : S.order.pages[0];
  let def = S.order.default;
  if (on) {
    const back = S.removed[f];
    order.splice(back ? Math.min(back.index, order.length) : order.length, 0, f);
    if (back && back.wasDefault) def = f;
  } else {
    if (!order.length) { renderTree(); return alert('At least one page has to stay in the swipe order.'); }
    if (home === f && !confirm(`${f.replace(/\.html$/, '')} is the Home page. Take it out of the swipe order? ` +
        `Home moves to ${order[0].replace(/\.html$/, '')}.`)) { renderTree(); return; }
    S.removed[f] = { index: S.order.pages.indexOf(f), wasDefault: S.order.default === f };
    if (def === f) def = order[0];
  }
  saveOrder(order, def);
}
async function refreshLibrary(only) {
  for (const d of S.designs) {
    if (d === 'settings.html' || (only && d !== only)) continue;
    try {
      const pg = await loadDesign(d);
      const i = S.library.findIndex(x => x.file === d);
      if (i >= 0) S.library[i] = pg; else S.library.push(pg);
    } catch (e) { console.warn(e); }
  }
  if (!only) await loadSavedLib();
  const sens = new Set(KNOWN);
  S.library.forEach(pg => (MK.write(pg).match(/data-sensor="([^"]+)"/g) || []).forEach(m => sens.add(m.slice(13, -1))));
  Object.keys(SENSOR_INFO).forEach(k => sens.add(k));
  sens.delete('SET_<setting>');
  SENSORS = sortSensors([...sens]);
  const fonts = new Set();
  S.library.forEach(pg => (MK.write(pg).match(/font(?:-family)?:[^;"]*?'([^']+)'/g) || [])
    .forEach(m => fonts.add(m.match(/'([^']+)'/)[1])));
  fonts.delete('Segoe Fluent Icons'); fonts.delete('Segoe MDL2 Assets');   // icon fonts
  PAGE_FONTS = [...fonts];
}
function okToLeave() { return !S.dirty || confirm('Discard the unsaved changes to this page?'); }
async function openDesign(file) {
  if (!okToLeave()) return;
  status('Opening…');
  S.page = await loadDesign(file);
  S.opened = file; S.sel = null; S.hist = []; S.fut = []; S.saved = JSON.stringify(S.page); lastGroup = null; renderTools();
  S.name = S.page.name;
  await refreshPages();
  render();
}
// a page goes to maker\\backups\\ (the server moves it there) and out of the swipe order; then Home opens
async function deletePage(f) {
  const order = S.order.pages.filter(p => S.designs.includes(p));
  if (order.length === 1 && order[0] === f) return alert('It\'s the only page in the swipe order: add another page first.');
  if (!confirm(`Delete the page ${f.replace(/\.html$/, '')}? screens\\${f} moves to maker\\backups\\ ` +
      `(copy it back to screens\\ to undo), and it leaves the swipe order. The screen keeps it until the next Install.`)) return;
  let j;
  try { j = await api('/api/delete', { file: f }); } catch (e) { return status('Delete failed: ' + e.message, 'bad'); }
  S.library = S.library.filter(x => x.file !== f);
  S.dirty = false; S.saved = null;
  await refreshPages();
  const next = S.order.pages.includes(S.order.default) ? S.order.default : S.order.pages[0] || S.designs[0];
  S.opened = null;
  if (next) await openDesign(next); else await newPage();
  status(`Deleted ${f}: it's in ${j.kept}`);
}
async function newPage() {
  if (!okToLeave()) return;
  const base = S.library.find(x => x.file === 'home.html') || S.library[0];
  let n = 'new-page', i = 2;
  while (S.designs.includes(n + '.html')) n = `new-page-${i++}`;
  const pg = JSON.parse(JSON.stringify(base));
  pg.file = n + '.html'; pg.name = n; pg.panels = []; pg.free = []; pg.trailing = [];
  pg.pre = pg.pre.replace(/<!--[\s\S]*?-->/, '<!-- Made with the ResMon panel maker (python maker\\serve.py). -->')
    .replace(/<title>[\s\S]*?<\/title>/, `<title>ResMon - ${n}</title>`);
  S.page = pg; S.opened = null; S.sel = null; S.hist = []; S.fut = []; S.saved = null; lastGroup = null; renderTools();
  S.name = n;
  await refreshPages();
  render();
}
async function save() {
  const name = (S.name || '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$/.test(name)) return alert('Use letters, numbers, - and _ for the name.');
  const file = name + '.html';
  if (file !== S.opened && S.designs.includes(file) && !confirm(`screens\\${file} exists. Replace it?`)) return;
  if (file === 'settings.html' && S.opened !== file) return alert('settings.html is the settings page; pick another name.');
  S.page.pre = S.page.pre.replace(/<title>ResMon - [^<]*<\/title>/, `<title>ResMon - ${name}</title>`);
  try {
    await api('/api/save', { name, html: MK.write(S.page) });
  } catch (e) { return status('Save failed: ' + e.message, 'bad'); }
  S.page.file = file; S.page.name = name; S.name = name; S.opened = file; S.saved = JSON.stringify(S.page);
  await refreshPages();
  await refreshLibrary(file);
  render({ keepInspector: true });
  status(`Saved screens\\${file}`);
}
async function install() {
  if (S.dirty) {
    if (!confirm('Install builds from the saved pages. Save this page first?')) return;
    await save();
    if (S.dirty) return;
  }
  $('#logTitle').textContent = 'Install: building the skin (a minute or two)…';
  $('#log').textContent = '';
  $('#logDlg').showModal();
  $('#install').disabled = true;
  try {
    const j = await api('/api/install', {});
    $('#logTitle').textContent = j.ok ? 'Install: done' : 'Install: failed';
    $('#log').textContent = j.log;
  } catch (e) {
    $('#logTitle').textContent = 'Install: failed';
    $('#log').textContent = e.message;
  }
  $('#install').disabled = false;
}

// ---------- Designs: snapshots of every page, the order, the start page and the auto-switch pages ----------
// (maker\designs.py does the work; designs\<name>.json is also what Export downloads)
async function openDesigns() {
  await renderDesigns();
  $('#designsDlg').showModal();
  $('#designName').focus();
}
async function renderDesigns() {
  const box = $('#designList');
  let list;
  try { list = (await api('/api/designs')).designs; } catch (e) { box.replaceChildren(h('p', { className: 'warn' }, 'Couldn\'t read the Designs: ' + e.message)); return; }
  if (!list.length) { box.replaceChildren(h('p', { className: 'empty' }, 'No Designs yet. Name one above and save your current pages as it.')); return; }
  const when = s => new Date(s).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  box.replaceChildren(...list.map(d => h('div', { className: 'design' + (d.name.startsWith('before-loading-') ? ' auto' : '') },
    h('div', { className: 'nm' }, h('b', {}, d.name),
      h('span', {}, `Saved ${when(d.saved)} · ${d.pages} pages, ${d.shown} shown`)),
    h('button', { className: 'small', onclick: () => loadDesignSet(d) }, 'Load'),
    h('a', { className: 'button', href: `/designs/${encodeURIComponent(d.name)}.json`, download: `${d.name}.json`, title: 'Download it as a JSON file' }, 'Export'),
    h('button', { className: 'small danger', onclick: () => deleteDesign(d.name) }, 'Delete'))));
}
async function saveDesign(e) {
  e.preventDefault();
  const name = $('#designName').value.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$/.test(name)) return alert('Use letters, numbers, - and _ for the name.');
  const list = (await api('/api/designs')).designs;
  if (list.some(d => d.name === name) && !confirm(`A Design called "${name}" exists. Replace it?`)) return;
  if (S.dirty && !confirm('The open page has unsaved changes, and a Design keeps the saved pages. Save it as it is without them?')) return;
  try { await api('/api/design/save', { name }); } catch (err) { return status('Design not saved: ' + err.message, 'bad'); }
  $('#designName').value = '';
  status(`Saved the Design ${name}`);
  renderDesigns();
}
async function loadDesignSet(d) {
  if (!okToLeave()) return;
  if (!confirm(`Load the Design "${d.name}"? Your pages in screens\\ are replaced by its ${d.pages} pages. ` +
      `The current setup is saved first as the Design "before-loading-${d.name}".`)) return;
  let j;
  try { j = await api('/api/design/load', { name: d.name }); } catch (err) { return status('Design not loaded: ' + err.message, 'bad'); }
  S.dirty = false; S.saved = null; S.opened = null;
  await refreshPages();
  S.library = S.library.filter(x => S.designs.includes(x.file));   // pages the Design didn't have are gone
  await refreshLibrary();
  const start = j.default || S.order.pages[0] || S.designs[0];
  if (start) await openDesign(start); else await newPage();
  status(`Loaded the Design ${d.name}`);
  renderDesigns();
  if (confirm('Install it on the screen now?')) { $('#designsDlg').close(); install(); }
}
async function deleteDesign(name) {
  if (!confirm(`Delete the Design "${name}"? It moves to maker\\backups\\.`)) return;
  try { await api('/api/design/delete', { name }); } catch (err) { return status('Design not deleted: ' + err.message, 'bad'); }
  status(`Deleted the Design ${name}`);
  renderDesigns();
}

// ---------- status / render ----------
let statusMsg = null;
function status(msg, cls) { statusMsg = msg ? { msg, cls, at: Date.now() } : null; renderStatus(); }
function renderStatus() {
  const el = $('#status');
  if (statusMsg && Date.now() - statusMsg.at < 5000) { el.textContent = statusMsg.msg; el.className = statusMsg.cls || ''; return; }
  if (!S.page) { el.textContent = ''; return; }
  const tops = MK.tops(S.page), last = S.page.panels.length - 1;
  const bottom = last >= 0 ? tops[last] + S.page.panels[last].height : 0;
  if (bottom > PAGE_END) { el.textContent = `The last panel ends at ${Math.round(bottom)}: past ${PAGE_END}`; el.className = 'warn'; return; }
  const renamed = S.opened && S.name !== S.page.name;
  el.textContent = S.dirty || renamed ? 'Unsaved changes' : (S.opened ? 'Saved' : '');
  el.className = '';
}
setInterval(renderStatus, 1000);
function render(opt) {
  if (!S.page) return;
  S.dirty = JSON.stringify(S.page) !== S.saved;
  renderTree();
  if (!(opt && opt.keepInspector)) renderSide();
  renderPreview();
  renderStatus();
  $('#undo').disabled = !S.hist.length;
  $('#redo').disabled = !S.fut.length;
}

// ---------- keys ----------
function onKey(e) {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName) && e.target.ownerDocument === document;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (e.key === 'Escape' && !$('#menu').hidden) { closeMenu(); $('#sw').focus(); return; }
  if (e.key === 'Escape' && !$('#drawer').hidden && (e.target.closest?.('#drawer') || !S.sel)) { openAdd(false); $('#add').focus(); return; }
  if (typing) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  // Esc: one level up (element → group → panel → page)
  if (e.key === 'Escape' && S.sel) { selectUp(); return; }
  // the tree has its own keys (arrows move through it)
  if (e.target.closest && e.target.closest('#tree')) return;
  if (!S.sel || (S.sel.t !== 'block' && S.sel.t !== 'group')) return;
  const alone = S.sel.t === 'block';
  const step = e.shiftKey ? 10 : 1;
  const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (d) { e.preventDefault(); moveBlock(S.sel.id, d[0], d[1], alone); return; }
  if (e.key === 'Delete') { e.preventDefault(); alone ? delBlock(S.sel.id) : delGroup(S.sel.id); }
}
document.addEventListener('keydown', onKey);

// ---------- wiring ----------
$('#sw').onclick = () => ($('#menu').hidden ? openMenu() : closeMenu());
$('#new').onclick = () => { closeMenu(); newPage(); };
$('#pageset').onclick = () => { closeMenu(); select(null); };
$('#designs').onclick = () => { closeMenu(); openDesigns(); };
document.addEventListener('mousedown', e => { if (!$('#menu').hidden && !e.target.closest('.switcher')) closeMenu(); });
$('#add').onclick = () => openAdd();
$('#drawerClose').onclick = () => { openAdd(false); $('#add').focus(); };
$('#find').oninput = renderTools;
$('#save').onclick = save;
$('#install').onclick = install;
$('#designForm').onsubmit = saveDesign;
$('#undo').onclick = undo;
$('#redo').onclick = redo;
document.querySelectorAll('#tapview button').forEach(b => { b.onclick = () => setTapView(+b.dataset.v); });
$('#zin').onclick = () => { S.zoom = Math.min(1, +(S.zoom + 0.05).toFixed(2)); localStorage.setItem('mk-zoom', S.zoom); sizePreview(); };
$('#zout').onclick = () => { S.zoom = Math.max(0.1, +(S.zoom - 0.05).toFixed(2)); localStorage.setItem('mk-zoom', S.zoom); sizePreview(); };
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

(async function start() {
  sizePreview();
  status('Loading your pages…');
  await refreshPages();
  await refreshLibrary();
  const first = S.order.default || S.order.pages[0] || S.designs[0];
  if (first) await openDesign(first);
  status(null);
})();
