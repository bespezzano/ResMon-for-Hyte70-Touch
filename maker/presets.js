/* presets.js: the toolbar's ready-made items (CPU, GPU, Memory, Network), each in one or more styles taken from the
   pages (home.html, gaming.html). An item goes in as a group of separate elements (caption, value, unit, bar…), each
   absolutely placed and styled inline, so it looks the same on any page and every piece can still be edited alone. */
'use strict';

const PRESETS = (function () {
  const F = "'Bahnschrift'";
  const WHITE = '#F4F8FF', DIM = '#6B7F9C', MODEL = '#8FA3BF', LINE = '#1A2840', LOAD = '#5BFFB0';

  // ---------- colours ----------
  const hex = c => { const m = /^#([0-9a-f]{6})/i.exec(c || ''); return m ? m[1] : '3DE0FF'; };
  // a meter's dark track: the colour mixed into the panels' dark blue
  function dim(c) {
    const a = hex(c), b = '0B1220';
    let o = '#';
    for (let i = 0; i < 6; i += 2) o += Math.round(parseInt(a.slice(i, i + 2), 16) * 0.13 + parseInt(b.slice(i, i + 2), 16) * 0.87).toString(16).padStart(2, '0');
    return o.toUpperCase();
  }
  // c: the panel's accent { name, acc }; what a meter fades to, and the colour of a metric
  const alt = c => (/^#?FF4FA3/i.test(c.acc) ? '#FFB547' : '#FF4FA3');
  const tint = (m, c) => (m.color === 'load' ? LOAD : m.color || c.acc);
  const valColor = m => (m.color === 'load' ? LOAD : m.color || WHITE);

  // ---------- pieces (top is set by the panel maker from where the group goes) ----------
  const warnAttrs = m => (m.warn ? ` data-warn="${m.warn}" data-warn-color="#FF3B3B"` : '');
  const maxAttr = m => (m.max ? ` data-max="${m.max}"` : '');
  const cap = (L, text, extra) => `<div style="position:absolute; left:${L}px; top:0px; font:400 26px ${F}; letter-spacing:5px; color:${DIM}; text-transform:uppercase${extra || ''}">${text}</div>`;
  const title = (L, text, c) => `<div${c.name ? ` class="${c.name}"` : ''} style="position:absolute; left:${L}px; top:0px"><span data-lc="label" style="font:600 34px ${F}; letter-spacing:8px; color:var(--acc, ${c.acc})">${text}</span></div>`;
  const model = (L, sensor, sample) => `<span data-lc="text" data-sensor="${sensor}" data-align="left" style="position:absolute; left:${L}px; top:0px; font:300 34px ${F}; color:${MODEL}">${sample}</span>`;
  // a value right-aligned in its box (it grows to the left), so the unit after it can stay put
  const value = (L, w, m, size) => `<span data-lc="text" data-sensor="${m.sensor}" data-align="right"${warnAttrs(m)} style="position:absolute; left:${L}px; top:0px; width:${w}px; text-align:right; font:400 ${size}px ${F}; line-height:1; color:${valColor(m)}">${m.sample}</span>`;
  const unit = (L, m, size) => (m.unit.sensor
    ? `<span data-lc="text" data-sensor="${m.unit.sensor}" data-align="left" style="position:absolute; left:${L}px; top:0px; font:300 ${size}px ${F}; line-height:1; color:${DIM}">${m.unit.sample}</span>`
    : `<span style="position:absolute; left:${L}px; top:0px; font:300 ${size}px ${F}; line-height:1; color:${DIM}">${m.unit}</span>`);
  // a value and its unit centred in a box (inside a gauge): one element, the unit follows the value
  const centred = (L, w, m, size) => `<div style="position:absolute; left:${L}px; top:0px; width:${w}px; display:flex; justify-content:center; align-items:flex-start">` +
    `<span data-lc="text" data-sensor="${m.sensor}"${warnAttrs(m)} style="font:300 ${size}px ${F}; line-height:1; color:${WHITE}">${m.sample}</span>` +
    (m.unit.sensor ? `<span data-lc="text" data-sensor="${m.unit.sensor}" data-align="left" style="font:300 ${Math.round(size * 0.27)}px ${F}; color:${DIM}; margin-top:${Math.round(size * 0.09)}px">${m.unit.sample}</span>`
      : `<span style="font:300 ${Math.round(size * 0.27)}px ${F}; color:${DIM}; margin-top:${Math.round(size * 0.09)}px">${m.unit}</span>`) + `</div>`;
  const bar = (L, w, m, c) => `<div data-lc="bar" data-sensor="${m.sensor}"${maxAttr(m)} data-segments="40" data-gap="5" data-on="${tint(m, c)}" data-gradient="${alt(c)}" data-off="${dim(tint(m, c))}"${warnAttrs(m)} data-sample="${m.pct ?? m.sample}" style="position:absolute; left:${L}px; top:0px; width:${w}px; height:44px"></div>`;
  const arc = (L, size, thick, m, col, grad) => `<div data-lc="arc" data-sensor="${m.sensor}"${maxAttr(m)} data-start="226.8" data-sweep="270" data-thickness="${thick}" data-round data-on="${col}"${grad ? ` data-gradient="${grad}"` : ''} data-off="${dim(col)}"${warnAttrs(m)} data-sample="${m.pct ?? m.sample}" style="position:absolute; left:${L}px; top:0px; width:${size}px; height:${size}px"></div>`;
  const chart = (L, w, h, m, col) => `<div data-lc="chart" data-sensor="${m.sensor}"${m.auto ? ' data-max="auto"' : ''} data-step="6" data-color="${col}" data-fill-color="${col}26" data-line-width="3" style="position:absolute; left:${L}px; top:0px; width:${w}px; height:${h}px; border-bottom:2px solid ${LINE}"></div>`;

  // ---------- styles: size of the group (w, h) and its pieces at (x from X, y) ----------
  const STYLES = {
    // caption, value, unit: the stat cells on the gaming page
    'Value': { w: 260, h: 130, make: (X, m) => [{ y: 0, html: ELS.value({ left: X, sensor: m.sensor, sample: m.sample, unit: m.unit,
      color: valColor(m), warn: m.warn, label: m.caption, pos: 'above' }) }] },
    // caption and value over a segmented bar: memory on the home page, power on the gaming page
    'Bar': { w: 900, h: 115, make: (X, m, c) => [
      { y: 14, html: cap(X, m.caption) },
      { y: 0, html: value(X + 500, 300, m, 56) },
      { y: 14, html: unit(X + 808, m, 38) },
      { y: 70, html: bar(X, 900, m, c) },
    ] },
    // one gauge with its value inside and the caption in the gap at the bottom: one element (elements.js)
    'Gauge': { w: 300, h: 300, make: (X, m, c) => [{ y: 0, html: ELS.gauge({ left: X, size: 300, sensor: m.sensor, sample: m.sample, pct: m.pct,
      max: m.max, warn: m.warn, on: tint(m, c), grad: alt(c), unit: m.unit, label: m.caption }) }] },
    // the same gauge with a second one inside (load): the CPU and GPU panels on the home page
    'Gauge + load': { w: 520, h: 520, make: (X, m, c) => [{ y: 0, html: ELS.gauge({ left: X, size: 520, thick: 30, font: 150, sensor: m.sensor,
      sample: m.sample, pct: m.pct, max: m.max, warn: m.warn, on: c.acc, grad: alt(c), unit: m.unit, label: m.outerCap || 'Temperature',
      inner: { sensor: m.load.sensor, sample: m.load.sample, pct: m.load.pct, max: m.load.max, on: LOAD, label: m.innerCap || 'Load' } }) }] },
    // a caption over the history chart
    'History': { w: 900, h: 160, make: (X, m) => [
      { y: 0, html: cap(X, `${m.caption} history`) },
      { y: 50, html: chart(X, 900, 110, m, m.color === 'load' ? LOAD : m.color || '#3DE0FF') },
    ] },
    // the value with its chart under it: the network panel on the home page
    'Value + chart': { w: 420, h: 260, make: (X, m) => [
      { y: 0, html: cap(X, m.caption) },
      { y: 44, html: value(X, 180, m, 72) },
      { y: 70, html: unit(X + 188, m, 38) },
      { y: 140, html: chart(X, 420, 120, m, valColor(m) === WHITE ? '#3DE0FF' : valColor(m)) },
    ] },
    // the section's title, and the device's name next to it
    'Name': { w: 900, h: 50, make: (X, m, c) => [
      { y: 0, html: title(X, m.title, c) },
      { y: 0, html: model(X + m.title.length * 28 + 44, m.sensor, m.sample) },
    ] },
    'Title': { w: 900, h: 50, make: (X, m, c) => [{ y: 0, html: title(X, m.title, c) }] },
  };

  // ---------- what the toolbar offers ----------
  const T = { sensor: 'TEMP_UNIT', sample: '°C' };
  const cpuLoad = { sensor: 'CPULOAD', sample: 32, unit: '%', caption: 'Load', color: 'load' };
  const gpuLoad = { sensor: 'GPULOAD', sample: 99, unit: '%', caption: 'Load', color: 'load' };
  const vram = { sensor: 'GPURAMLOAD', sample: 45, unit: '%', caption: 'VRAM used' };
  const SECTIONS = [
    { name: 'CPU', accent: 'cyan', items: [
      { name: 'Name', styles: ['Name'], m: { title: 'CPU', sensor: 'CPUMODEL', sample: 'AMD Ryzen 7 7800X3D' } },
      { name: 'Temperature', styles: ['Value', 'Bar', 'Gauge', 'Gauge + load'],
        m: { sensor: 'CPUTEMP', sample: 66, unit: T, caption: 'Temp', max: 100, warn: 88, load: cpuLoad } },
      { name: 'Load', styles: ['Value', 'Bar', 'Gauge', 'History'], m: cpuLoad },
      { name: 'Power', styles: ['Value', 'Bar'], m: { sensor: 'CPUPWR', sample: 52, pct: 35, unit: 'W', caption: 'Power', max: 150 } },
      { name: 'Clock', styles: ['Value'], m: { sensor: 'CPUCLOCK_G', sample: '4.85', unit: 'GHz', caption: 'Clock' } },
      { name: 'Fan', styles: ['Value'], m: { sensor: 'CPUFAN', sample: 1200, unit: 'RPM', caption: 'Fan', color: '#3DE0FF' } },
    ] },
    { name: 'GPU', accent: 'pink', items: [
      { name: 'Name', styles: ['Name'], m: { title: 'GPU', sensor: 'GPUMODEL', sample: 'NVIDIA GeForce RTX 4080 SUPER' } },
      { name: 'Temperature', styles: ['Value', 'Bar', 'Gauge', 'Gauge + load'],
        m: { sensor: 'GPUTEMP', sample: 62, unit: T, caption: 'Temp', max: 100, warn: 83, load: gpuLoad } },
      { name: 'Load', styles: ['Value', 'Bar', 'Gauge', 'History'], m: gpuLoad },
      { name: 'Power', styles: ['Value', 'Bar'], m: { sensor: 'GPUPWR', sample: 218, pct: 68, unit: 'W', caption: 'Power draw', max: 320 } },
      { name: 'Clock', styles: ['Value'], m: { sensor: 'GPUCLOCK_G', sample: '2.69', unit: 'GHz', caption: 'Clock' } },
      { name: 'Hot spot', styles: ['Value'], m: { sensor: 'GPUHOTSPOT', sample: 72, unit: T, caption: 'Hot spot', warn: 95, color: '#FFB547' } },
      { name: 'VRAM temperature', styles: ['Value'], m: { sensor: 'GPUMEMTEMP', sample: 58, unit: T, caption: 'VRAM temp', warn: 95, color: '#FFB547' } },
      { name: 'VRAM used', styles: ['Value', 'Bar', 'Gauge'], m: vram },
      { name: 'Fans', styles: ['Value'], m: { sensor: 'GPUFAN', sample: 1140, unit: 'RPM', caption: 'Fans', color: '#3DE0FF' } },
    ] },
    { name: 'Memory', accent: 'amber', items: [
      { name: 'Title', styles: ['Title'], m: { title: 'MEMORY' } },
      { name: 'RAM used', styles: ['Value', 'Bar', 'Gauge'], m: { sensor: 'RAMLOAD', sample: 42, unit: '%', caption: 'System RAM', warn: 90 } },
      { name: 'RAM in GB', styles: ['Value'], m: { sensor: 'RAM_GB', sample: '26.8', unit: 'GB', caption: 'RAM used' } },
      { name: 'VRAM used', styles: ['Value', 'Bar', 'Gauge'], m: Object.assign({}, vram, { caption: 'GPU VRAM' }) },
    ] },
    { name: 'Network', accent: 'green', items: [
      { name: 'Title', styles: ['Title'], m: { title: 'NETWORK' } },
      { name: 'Download', styles: ['Value', 'Value + chart'],
        m: { sensor: 'DOWNSPEED', sample: 3, unit: { sensor: 'DOWNSPEED_UNIT', sample: 'KB/s' }, caption: 'Download', color: 'load', auto: true } },
      { name: 'Upload', styles: ['Value', 'Value + chart'],
        m: { sensor: 'UPSPEED', sample: 14, unit: { sensor: 'UPSPEED_UNIT', sample: 'KB/s' }, caption: 'Upload', color: '#3DE0FF', auto: true } },
    ] },
  ];

  // ---------- items with layouts of their own (the clock, weather, gaming and music pages) ----------
  const ICO = "font-family:'Segoe Fluent Icons'; font-weight:400; line-height:1";
  const abs = (L, more) => `position:absolute; left:${L}px; top:0px${more ? '; ' + more : ''}`;
  const span = (L, sensor, sample, style, attrs) => `<span data-lc="text" data-sensor="${sensor}"${attrs || ''} style="${abs(L, style)}">${sample}</span>`;
  const plain = (L, text, style) => `<span style="${abs(L, style)}">${text}</span>`;
  const centre = (L, w, inner, more) => `<div style="${abs(L, `width:${w}px; display:flex; justify-content:center${more ? '; ' + more : ''}`)}">${inner}</div>`;
  const image = (L, sensor, w, h) => `<div data-lc="image" data-sensor="${sensor}" style="${abs(L, `width:${w}px; height:${h}px`)}"></div>`;
  const icon = (L, sensor, sample, size) => `<div data-lc="icon" data-sensor="${sensor}" data-sample="${sample}" style="${abs(L, `width:${size}px; height:${size}px`)}"></div>`;
  const round = (L, size, bg) => `<div style="${abs(L, `width:${size}px; height:${size}px; border-radius:50%; ${bg}`)}"></div>`;
  const button = (L, action, w, h) => `<div data-lc="button" data-action="${action}" style="${abs(L, `width:${w}px; height:${h}px`)}"></div>`;
  const glyph = (L, w, code, size, col) => `<div style="${abs(L, `width:${w}px; text-align:center; ${ICO}; font-size:${size}px; color:${col}`)}">&#x${code};</div>`;
  const DARK = 'background:#0C1424; border:2px solid #1A2840';
  const titled = text => ({ w: 900, h: 50, make: (X, m, c) => [{ y: 0, html: title(X, text, c) }] });

  // the clock, day and date (home and weather pages)
  const clockLarge = X => centre(X, 900, `<span data-lc="text" data-sensor="TIME" data-sub="h:m" style="font:700 300px ${F}; line-height:1; color:${WHITE}">18:05</span>`);
  const dayFull = (X, c) => centre(X, 900, `<span data-lc="text" data-sensor="DAY" data-sub="Day_full" style="font:300 80px ${F}; color:${c.acc}; line-height:1">Wednesday</span>`);
  const dateFull = X => `<div style="${abs(X, `width:900px; display:flex; justify-content:center; gap:20px; font:300 52px ${F}; color:${MODEL}; line-height:1`)}">` +
    `<span data-lc="text" data-sensor="DATE" data-sub="D_num" data-align="right">25</span><span data-lc="text" data-sensor="DATE" data-sub="M_full" data-align="center">November</span>` +
    `<span data-lc="text" data-sensor="DATE" data-sub="Y" data-align="left">2026</span></div>`;

  // weather: one hour of the next 24 (a column), one day of the forecast (a row)
  const HOURS = [['Now', 51, 18, 88], ['02:00', 3, 17, 60], ['05:00', 1, 15, 20], ['08:00', 1, 14, 5], ['11:00', 0, 14, 0],
    ['14:00', 2, 17, 10], ['17:00', 61, 20, 35], ['20:00', 3, 21, 40]];
  const hour = (L, i) => {
    const [t, ic, temp, pop] = HOURS[i - 1], s = `position:absolute; left:0; width:111px; text-align:center; line-height:1`;
    return `<div style="${abs(L, 'width:111px; height:340px')}">` +
      `<span data-lc="text" data-sensor="WX_H${i}_TIME" data-align="center" style="${s}; top:0; font:400 30px ${F}; color:${MODEL}">${t}</span>` +
      `<div data-lc="icon" data-sensor="WX_H${i}_ICON" data-sample="${ic}" style="position:absolute; left:10px; top:50px; width:91px; height:91px"></div>` +
      `<span data-lc="text" data-sensor="WX_H${i}_TEMP" data-align="center" style="${s}; top:165px; font:400 52px ${F}; color:${WHITE}">${temp}°</span>` +
      `<span data-lc="text" data-sensor="WX_H${i}_POP" data-align="center" style="${s}; top:240px; font:400 30px ${F}; color:#3DE0FF">${pop}%</span></div>`;
  };
  const DAYS = [['Thu', 53, 47, 21, 12], ['Fri', 3, 0, 21, 11], ['Sat', 1, 6, 21, 12], ['Sun', 51, 24, 23, 12], ['Mon', 3, 18, 24, 13]];
  const day = (L, i) => {
    const [d, ic, pop, hi, lo] = DAYS[i - 1], a = (l, t, more) => `position:absolute; left:${l}px; top:${t}px; line-height:1; ${more}`;
    return `<div style="${abs(L, 'width:1000px; height:220px')}">` +
      `<span data-lc="text" data-sensor="WX_D${i}_DAY" data-align="left" style="${a(50, 78, `font:400 64px ${F}; color:${WHITE}`)}">${d}</span>` +
      `<div data-lc="icon" data-sensor="WX_D${i}_ICON" data-sample="${ic}" style="position:absolute; left:255px; top:38px; width:145px; height:145px"></div>` +
      `<span data-lc="text" data-sensor="WX_D${i}_POP" data-align="right" style="${a(560, 74, `width:90px; text-align:right; font:400 50px ${F}; color:#3DE0FF`)}">${pop}</span>` +
      `<span style="${a(656, 86, `font:300 32px ${F}; color:#3D8FB0`)}">%</span>` +
      `<span data-lc="text" data-sensor="WX_D${i}_HIGH" data-align="right" style="${a(740, 58, `width:110px; text-align:right; font:400 76px ${F}; color:${WHITE}`)}">${hi}</span>` +
      `<span style="${a(852, 58, `font:300 52px ${F}; color:${MODEL}`)}">°</span>` +
      `<span data-lc="text" data-sensor="WX_D${i}_LOW" data-align="right" style="${a(870, 80, `width:84px; text-align:right; font:300 54px ${F}; color:${DIM}`)}">${lo}</span>` +
      `<span style="${a(956, 80, `font:300 38px ${F}; color:#4A5A72`)}">°</span></div>`;
  };
  const forecast = n => ({ w: 900, h: n * 220, make: X => {
    const out = [];
    for (let i = 1; i <= n; i++) {
      out.push({ y: (i - 1) * 220, html: day(X - 50, i) });
      if (i < n) out.push({ y: (i - 1) * 220 + 215, html: `<div style="${abs(X, `width:900px; height:2px; background:${LINE}`)}"></div>` });
    }
    return out;
  } });
  // weather stat cells: caption, value right-aligned, unit
  const wcell = (X, cap0, sensor, sample, u, vw, ul) => [
    { y: 0, html: cap(X, cap0) },
    { y: 48, html: span(X, sensor, sample, `width:${vw}px; text-align:right; font:400 74px ${F}; line-height:1; color:${WHITE}`, ' data-align="right"') },
    { y: 76, html: u.sensor ? span(X + ul, u.sensor, u.sample, `font:300 36px ${F}; line-height:1; color:${DIM}`, ' data-align="left"')
      : plain(X + ul, u, `font:300 36px ${F}; line-height:1; color:${DIM}`) },
  ];

  // music: a recently played row
  const RECENT = [['Fidelity', 'Regina Spektor', '2 min ago'], ['Samson', 'Regina Spektor', '6 min ago'], ['Better', 'Regina Spektor', '10 min ago'],
    ['On the Radio', 'Regina Spektor', '14 min ago'], ['Heroes', 'David Bowie', '1 h ago'], ['Politik', 'Coldplay', '2 h ago']];
  const recent = n => ({ w: 900, h: n * 116, make: X => {
    const out = [];
    for (let i = 1; i <= n; i++) {
      const [t, a, ago] = RECENT[i - 1], y = (i - 1) * 116;
      out.push({ y, html: `<div style="${abs(X, 'width:100px; height:100px; border-radius:14px; background:#101A2C')}"></div>` },
        { y, html: image(X, `NP_H${i}_ART`, 100, 100) },
        { y: y + 10, html: span(X + 136, `NP_H${i}_TITLE`, t, `width:590px; font:400 42px ${F}; line-height:1; color:${WHITE}`, ' data-align="left" data-lines="1"') },
        { y: y + 62, html: span(X + 136, `NP_H${i}_ARTIST`, a, `width:590px; font:300 32px ${F}; line-height:1; color:${MODEL}`, ' data-align="left" data-lines="1"') },
        { y: y + 16, html: span(X + 720, `NP_H${i}_AGO`, ago, `width:180px; text-align:right; font:300 28px ${F}; line-height:1; color:${DIM}`, ' data-align="right"') });
    }
    return out;
  } });

  SECTIONS.push(
    { name: 'Time', accent: 'amber', items: [
      { name: 'Clock, day and date', styles: ['Home page'], own: { 'Home page': { w: 900, h: 510, make: (X, m, c) => [
        { y: 0, html: clockLarge(X) }, { y: 340, html: dayFull(X, c) }, { y: 450, html: dateFull(X) }] } } },
      { name: 'Clock', styles: ['Large', 'Seconds', 'Small'], own: {
        'Large': { w: 900, h: 300, make: X => [{ y: 0, html: clockLarge(X) }] },
        'Seconds': { w: 900, h: 200, make: X => [{ y: 0, html: centre(X, 900, `<span data-lc="text" data-sensor="TIME" data-sub="h:m:s" style="font:300 200px ${F}; line-height:1; color:${WHITE}">18:05:42</span>`) }] },
        'Small': { w: 200, h: 60, make: X => [{ y: 0, html: span(X, 'TIME', '18:20', `font:300 60px ${F}; line-height:1; color:${MODEL}`, ' data-sub="h:m" data-align="left"') }] },
      } },
      { name: 'Day', styles: ['Full', 'Short', 'Week'], own: {
        // MON ... SUN, today's in the accent colour and bold (data-today; the skin switches it at midnight)
        'Week': { w: 900, h: 44, make: (X, m, c) => [{ y: 0, html:
          `<div data-today-color="${c.acc}" data-today-weight="700" style="${abs(X, `width:900px; display:flex; justify-content:space-between; font:400 40px ${F}; letter-spacing:4px; color:${DIM}; line-height:1`)}">` +
          ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d, i) => `<span data-lc="label" data-today="${i + 1}">${d}</span>`).join('') + '</div>' }] },
        'Full': { w: 900, h: 80, make: (X, m, c) => [{ y: 0, html: dayFull(X, c) }] },
        'Short': { w: 200, h: 50, make: (X, m, c) => [{ y: 0, html: span(X, 'DAY', 'Wed', `font:400 48px ${F}; line-height:1; color:${c.acc}`, ' data-align="left"') }] },
      } },
      { name: 'Date', styles: ['Full', 'Numbers'], own: {
        'Full': { w: 900, h: 52, make: X => [{ y: 0, html: dateFull(X) }] },
        'Numbers': { w: 300, h: 50, make: X => [{ y: 0, html: span(X, 'DATE', '2026-11-25', `font:300 48px ${F}; line-height:1; color:${MODEL}`, ' data-sub="Y-M-D" data-align="left"') }] },
      } },
    ] },
    { name: 'Weather', accent: 'pink', script: '../wx-icons.js', items: [
      { name: 'Title', styles: ['Now', 'Next 24 hours', 'Forecast'],
        own: { 'Now': titled('NOW'), 'Next 24 hours': titled('NEXT 24 HOURS'), 'Forecast': titled('FORECAST') } },
      { name: 'Current weather', styles: ['Large', 'Compact'], own: {
        'Large': { w: 900, h: 400, make: X => [
          { y: 0, html: icon(X - 30, 'WX_ICON', 51, 380) },
          { y: 25, html: span(X + 320, 'WX_TEMP', '18', `width:380px; text-align:right; font:200 290px ${F}; line-height:1; color:${WHITE}`, ' data-align="right"') },
          { y: 40, html: span(X + 706, 'WX_TEMP_UNIT', '°C', `font:200 150px ${F}; line-height:1; color:${MODEL}`, ' data-align="left"') },
          { y: 335, html: centre(X - 60, 440, `<span data-lc="text" data-sensor="WX_COND" data-align="center" style="font:400 58px ${F}; line-height:1; color:#3DE0FF">Light drizzle</span>`) },
          { y: 343, html: `<div style="${abs(X + 400, 'width:425px; display:flex; justify-content:flex-end')}"><span data-lc="text" data-sensor="WX_PLACE" data-align="right" style="font:300 50px ${F}; color:${MODEL}; line-height:1">London</span></div>` },
        ] },
        'Compact': { w: 900, h: 160, make: X => [
          { y: 0, html: icon(X, 'WX_ICON', 51, 160) },
          { y: 15, html: span(X + 170, 'WX_TEMP', '18', `width:170px; text-align:right; font:200 130px ${F}; line-height:1; color:${WHITE}`, ' data-align="right"') },
          { y: 22, html: span(X + 345, 'WX_TEMP_UNIT', '°C', `font:200 64px ${F}; line-height:1; color:${MODEL}`, ' data-align="left"') },
          { y: 30, html: span(X + 480, 'WX_COND', 'Light drizzle', `font:400 50px ${F}; line-height:1; color:#3DE0FF`, ' data-align="left"') },
          { y: 95, html: span(X + 480, 'WX_PLACE', 'London', `font:300 40px ${F}; line-height:1; color:${MODEL}`, ' data-align="left"') },
        ] },
      } },
      { name: 'High, low and sun', styles: ['Row'], own: { 'Row': { w: 900, h: 50, make: X => {
        const v = (L, s, smp, col) => span(L, s, smp, `width:80px; text-align:right; font:400 48px ${F}; line-height:1; color:${col || WHITE}`, ' data-align="right"');
        const deg = L => plain(L, '°', `font:300 38px ${F}; color:${MODEL}; line-height:1`);
        return [{ y: 14, html: cap(X, 'High') }, { y: 0, html: v(X + 90, 'WX_HIGH', 21) }, { y: 2, html: deg(X + 172) },
          { y: 14, html: cap(X + 230, 'Low') }, { y: 0, html: v(X + 300, 'WX_LOW', 15) }, { y: 2, html: deg(X + 382) },
          { y: 14, html: cap(X + 480, 'Sun') },
          { y: 0, html: span(X + 570, 'WX_SUNRISE', '05:57', `font:400 48px ${F}; line-height:1; color:#FFC44D`, ' data-align="left"') },
          { y: 0, html: span(X + 750, 'WX_SUNSET', '20:18', `font:400 48px ${F}; line-height:1; color:#FF8A5C`, ' data-align="left"') }];
      } } } },
      { name: 'Feels, humidity, wind and rain', styles: ['Row'], own: { 'Row': { w: 900, h: 130, make: X => [
        ...wcell(X, 'Feels', 'WX_FEELS', 19, '°', 110, 114), ...wcell(X + 230, 'Humidity', 'WX_HUM', 83, '%', 110, 116),
        ...wcell(X + 460, 'Wind', 'WX_WIND', 8, { sensor: 'WIND_UNIT', sample: 'km/h' }, 90, 96), ...wcell(X + 720, 'Rain', 'WX_POP', 88, '%', 110, 116)] } } },
      { name: 'UV index', styles: ['Scale'], own: { 'Scale': { w: 900, h: 190, make: X => [
        { y: 17, html: cap(X, 'UV now') },
        { y: 0, html: span(X + 130, 'WX_UV', 4, `width:80px; text-align:right; font:400 56px ${F}; line-height:1; color:#FFD60A`, ' data-color-var="WX_UV_COL" data-align="right"') },
        { y: 12, html: span(X + 230, 'WX_UV_LABEL', 'Moderate', `font:400 40px ${F}; line-height:1; color:#FFD60A`, ' data-color-var="WX_UV_COL" data-align="left"') },
        { y: 17, html: cap(X + 520, 'Peak') },
        { y: 0, html: span(X + 600, 'WX_UV_PEAK', 9, `width:80px; text-align:right; font:400 56px ${F}; line-height:1; color:#FF453A`, ' data-color-var="WX_UV_PEAK_COL" data-align="right"') },
        { y: 12, html: span(X + 710, 'WX_UV_PEAK_TIME', '14:00', `font:300 40px ${F}; line-height:1; color:${MODEL}`, ' data-align="left"') },
        { y: 120, html: `<div style="${abs(X, 'width:900px; height:16px; border-radius:8px; background:linear-gradient(90deg,#4CD964 0%,#4CD964 18%,#FFD60A 27%,#FFD60A 45%,#FF9F0A 55%,#FF9F0A 64%,#FF453A 73%,#FF453A 91%,#BF5AF2 100%)')}"></div>` },
        { y: 164, html: cap(X, '0', '; font-size:22px') },
        { y: 164, html: cap(X + 800, '11+', '; width:100px; font-size:22px; text-align:right') },
        { y: 108, html: `<div data-lc="marker" data-sensor="WX_UV_POS" data-max="11" data-range="900" data-fill="#F4F8FF" data-stroke="#04060B" data-stroke-width="6" style="${abs(X - 20, 'width:40px; height:40px; border-radius:50%; background:#F4F8FF; border:6px solid #04060B; box-sizing:border-box')}"></div>` },
      ] } } },
      { name: 'Next 24 hours', styles: ['8 hours'], own: { '8 hours': { w: 900, h: 340,
        make: X => HOURS.map((_, i) => ({ y: 0, html: hour(X + 6 + i * 111, i + 1) })) } } },
      { name: 'Forecast', styles: ['5 days', '3 days'], own: { '5 days': forecast(5), '3 days': forecast(3) } },
    ] },
    { name: 'Gaming', accent: 'amber', items: [
      { name: 'Banner', styles: ['Artwork'], own: { 'Artwork': { w: 900, h: 330, make: X => [
        { y: 0, html: `<div style="${abs(X - 26, 'width:952px; height:330px; border-radius:18px; background:linear-gradient(135deg,#101A2C,#0A101C)')}"></div>` },
        { y: 0, html: image(X - 26, 'GAME_HERO', 952, 330) },
        { y: 106, html: image(X + 10, 'GAME_LOGO', 440, 200) }] } } },
      { name: 'Game name', styles: ['Text'], own: { 'Text': { w: 900, h: 50, make: X => [
        { y: 0, html: span(X, 'GAME_NAME', 'Game title', `font:500 48px ${F}; line-height:1; color:${WHITE}`, ' data-align="left"') }] } } },
      { name: 'Playtime', styles: ['Row'], own: { 'Row': { w: 900, h: 110, make: (X, m, c) => [
        { y: 0, html: cap(X, 'Total played') }, { y: 0, html: cap(X + 300, 'Last 2 weeks') }, { y: 0, html: cap(X + 600, 'This session') },
        { y: 44, html: span(X, 'GAME_TOTAL', '665 h', `font:400 64px ${F}; line-height:1; color:${c.acc}`, ' data-align="left"') },
        { y: 44, html: span(X + 300, 'GAME_RECENT', '31.5 h', `font:400 64px ${F}; line-height:1; color:${WHITE}`, ' data-align="left"') },
        { y: 44, html: span(X + 600, 'GAME_SESSION', '1h 23m', `font:400 64px ${F}; line-height:1; color:${WHITE}`, ' data-align="left"') }] } } },
      { name: 'Achievements', styles: ['Bar'], own: { 'Bar': { w: 900, h: 135, make: (X, m, c) => [
        { y: 12, html: cap(X, 'Achievements') },
        { y: 0, html: span(X + 500, 'GAME_ACH', '28 / 48', `width:400px; text-align:right; font:400 44px ${F}; line-height:1; color:${c.acc}`, ' data-align="right"') },
        { y: 60, html: `<div data-lc="bar" data-sensor="GAME_ACH_PCT" data-max="100" data-segments="48" data-gap="4" data-on="${c.acc}" data-gradient="${alt(c)}" data-off="${dim(c.acc)}" data-sample="58" style="${abs(X, 'width:900px; height:22px')}"></div>` },
        { y: 102, html: span(X, 'GAME_ACH_NEXT', 'Next: an achievement (74% of players have it)', `font:400 30px ${F}; line-height:1; color:${MODEL}`, ' data-align="left"') }] } } },
      { name: 'Framerate', styles: ['Large', 'Value', 'History'], m: { sensor: 'FPS', sample: 143, unit: 'FPS', caption: 'Framerate', color: 'load', auto: true },
        own: { 'Large': { w: 900, h: 345, make: () => [] } } },
    ] },
    { name: 'Music', accent: 'cyan', items: [
      { name: 'Title', styles: ['Now playing', 'Output', 'Spectrum', 'Recently played'], own: {
        'Now playing': { w: 900, h: 50, make: (X, m, c) => STYLES.Name.make(X, { title: 'NOW PLAYING', sensor: 'NP_SOURCE', sample: 'YouTube Music' }, c) },
        'Output': titled('OUTPUT'), 'Spectrum': titled('SPECTRUM'), 'Recently played': titled('RECENTLY PLAYED') } },
      { name: 'Cover art', styles: ['Large', 'Small'], own: {
        'Large': { w: 900, h: 600, make: X => [{ y: 0, html: `<div style="${abs(X + 150, 'width:600px; height:600px; border-radius:18px; background:#101A2C')}"></div>` }, { y: 0, html: image(X + 150, 'NP_ART', 600, 600) }] },
        'Small': { w: 200, h: 200, make: X => [{ y: 0, html: `<div style="${abs(X, 'width:200px; height:200px; border-radius:14px; background:#101A2C')}"></div>` }, { y: 0, html: image(X, 'NP_ART', 200, 200) }] },
      } },
      { name: 'Track', styles: ['Large', 'Compact'], own: {
        'Large': { w: 900, h: 290, make: (X, m, c) => [
          { y: 0, html: span(X, 'NP_TITLE', 'Midnight City', `width:900px; font:500 72px ${F}; line-height:1.12; color:${WHITE}`, ' data-align="left" data-lines="2"') },
          { y: 178, html: span(X, 'NP_ARTIST', 'M83', `width:900px; font:400 50px ${F}; line-height:1; color:${c.acc}`, ' data-align="left" data-lines="1"') },
          { y: 244, html: span(X, 'NP_ALBUM', 'Hurry Up, We\'re Dreaming', `width:900px; font:300 36px ${F}; line-height:1; color:${MODEL}`, ' data-align="left" data-lines="1"') }] },
        'Compact': { w: 900, h: 95, make: X => [
          { y: 0, html: span(X, 'NP_TITLE', 'Midnight City', `width:900px; font:500 44px ${F}; line-height:1; color:${WHITE}`, ' data-align="left" data-lines="1"') },
          { y: 56, html: span(X, 'NP_ARTIST', 'M83', `width:900px; font:300 32px ${F}; line-height:1; color:${MODEL}`, ' data-align="left" data-lines="1"') }] },
      } },
      { name: 'Progress', styles: ['Bar'], own: { 'Bar': { w: 900, h: 70, make: (X, m, c) => [
        { y: 0, html: `<div data-lc="bar" data-sensor="NP_PROGRESS" data-max="100" data-on="${c.acc}" data-gradient="${alt(c)}" data-off="${LINE}" data-radius="6" data-sample="38" style="${abs(X, 'width:900px; height:12px')}"></div>` },
        { y: 36, html: span(X, 'NP_POS', '1:39', `font:400 32px ${F}; line-height:1; color:${MODEL}`, ' data-align="left"') },
        { y: 36, html: span(X + 600, 'NP_DUR', '4:03', `width:300px; text-align:right; font:400 32px ${F}; line-height:1; color:${MODEL}`, ' data-align="right"') }] } } },
      { name: 'Controls', styles: ['Large', 'Small'], own: {
        'Large': { w: 900, h: 230, make: (X, m, c) => [
          { y: 30, html: round(X + 90, 160, DARK) }, { y: 74, html: glyph(X + 90, 164, 'E892', 72, '#E8F1FF') },
          { y: 0, html: round(X + 340, 220, `background:linear-gradient(135deg,${c.acc},#5BA8FF); box-shadow:0 0 60px ${c.acc}44`) },
          { y: 62, html: centre(X + 340, 220, `<span data-lc="text" data-sensor="NP_PLAYICON" style="${ICO}; font-size:96px; color:#04060B">&#xE769;</span>`) },
          { y: 30, html: round(X + 650, 160, DARK) }, { y: 74, html: glyph(X + 650, 164, 'E893', 72, '#E8F1FF') },
          { y: 10, html: button(X + 70, 'Prev', 200, 200) }, { y: 0, html: button(X + 330, 'PlayPause', 240, 230) }, { y: 10, html: button(X + 630, 'Next', 200, 200) }] },
        'Small': { w: 360, h: 130, make: (X, m, c) => [
          { y: 10, html: round(X + 10, 90, DARK) }, { y: 35, html: glyph(X + 10, 94, 'E892', 40, '#E8F1FF') },
          { y: 0, html: round(X + 120, 110, `background:linear-gradient(135deg,${c.acc},#5BA8FF); box-shadow:0 0 40px ${c.acc}44`) },
          { y: 28, html: centre(X + 120, 110, `<span data-lc="text" data-sensor="NP_PLAYICON" style="${ICO}; font-size:52px; color:#04060B">&#xE769;</span>`) },
          { y: 10, html: round(X + 250, 90, DARK) }, { y: 35, html: glyph(X + 250, 94, 'E893', 40, '#E8F1FF') },
          { y: 0, html: button(X, 'Prev', 110, 130) }, { y: 0, html: button(X + 112, 'PlayPause', 126, 130) }, { y: 0, html: button(X + 240, 'Next', 110, 130) }] },
      } },
      { name: 'Volume', styles: ['Output'], own: { 'Output': { w: 900, h: 275, make: (X, m, c) => [
        { y: 0, html: span(X, 'NP_DEVICE', 'Speakers', `width:900px; font:300 36px ${F}; line-height:1; color:${MODEL}`, ' data-align="left" data-lines="1"') },
        { y: 72, html: span(X, 'NP_VOL', '45%', `font:200 120px ${F}; line-height:1; color:${WHITE}`, ' data-align="left"') },
        { y: 77, html: round(X + 480, 120, DARK) }, { y: 113, html: glyph(X + 480, 124, 'E738', 48, '#E8F1FF') },
        { y: 77, html: round(X + 630, 120, DARK) }, { y: 113, html: glyph(X + 630, 124, 'E710', 48, '#E8F1FF') },
        { y: 77, html: round(X + 780, 120, DARK) },
        { y: 113, html: centre(X + 780, 124, `<span data-lc="text" data-sensor="NP_VOLICON" style="${ICO}; font-size:48px; color:${c.acc}">&#xE767;</span>`) },
        { y: 67, html: button(X + 470, 'VolDown', 140, 140) }, { y: 67, html: button(X + 620, 'VolUp', 140, 140) }, { y: 67, html: button(X + 770, 'Mute', 140, 140) },
        { y: 252, html: `<div data-lc="bar" data-sensor="NP_VOLPCT" data-max="100" data-segments="50" data-gap="4" data-on="${c.acc}" data-gradient="${alt(c)}" data-off="${dim(c.acc)}" data-sample="45" style="${abs(X, 'width:900px; height:22px')}"></div>` }] } } },
      { name: 'Spectrum', styles: ['Large', 'Small'], own: Object.fromEntries([['Large', 350], ['Small', 150]].map(([k, hh]) => [k, { w: 900, h: hh, make: (X, m, c) => [
        { y: 0, html: `<div data-lc="visualizer" data-bars="48" data-gap="6" data-reflect="0.2" data-on="${c.acc}" data-gradient="${alt(c)}" data-off="#101A2C" style="${abs(X, `width:900px; height:${hh}px`)}"></div>` }] }])) },
      { name: 'Recently played', styles: ['6 tracks', '3 tracks'], own: { '6 tracks': recent(6), '3 tracks': recent(3) } },
    ] },
  );
  // Claude: the plan's limits from Claude Code's status line (rainmeter/claude_usage.py, rainmeter/claude.lua)
  const session = { sensor: 'CLAUDE_SESSION', sample: 34, unit: '%', caption: 'Session', max: 100, warn: 90 };
  const week = { sensor: 'CLAUDE_WEEK', sample: 12, unit: '%', caption: 'This week', max: 100, warn: 90, color: 'load' };
  const resets = (name, sensor, sample) => ({ w: 420, h: 50, make: X => [
    { y: 14, html: cap(X, name) },
    { y: 4, html: span(X + 190, sensor, sample, `font:400 40px ${F}; line-height:1; color:${WHITE}`, ' data-align="left"') }] });
  // the bar with a dot under it at the even pace (how much of the window has gone by): ahead of the dot, it runs out early
  const barPace = paceKey => ({ w: 900, h: 145, make: (X, m, c) => [...STYLES.Bar.make(X, m, c),
    { y: 122, html: `<div data-lc="marker" data-sensor="${paceKey}" data-max="100" data-range="900" data-fill="#F4F8FF" data-stroke="#04060B" data-stroke-width="4" style="position:absolute; left:${X - 11}px; top:0px; width:22px; height:22px; border-radius:50%; background:#F4F8FF; border:4px solid #04060B; box-sizing:border-box"></div>` }] });
  const runsOut = (key, inS, atS) => ({ 'In': resets('Runs out', `CLAUDE_${key}_OUT`, inS), 'At': resets('Runs out', `CLAUDE_${key}_OUT_AT`, atS) });
  const atReset = (key, sample) => ({ sensor: `CLAUDE_${key}_PROJ`, sample, unit: '%', caption: 'At reset', warn: 100 });
  SECTIONS.push({ name: 'Claude', accent: 'amber', items: [
    { name: 'Title', styles: ['Title'], m: { title: 'CLAUDE' } },
    { name: 'Current session', styles: ['Value', 'Bar', 'Bar + pace', 'Gauge'], m: session, own: { 'Bar + pace': barPace('CLAUDE_SESSION_PACE') } },
    { name: 'This week', styles: ['Value', 'Bar', 'Bar + pace', 'Gauge'], m: week, own: { 'Bar + pace': barPace('CLAUDE_WEEK_PACE') } },
    // the forecast at the current rate of use (claude.lua)
    { name: 'Session runs out', styles: ['In', 'At'], own: runsOut('SESSION', 'in 1h 40m', '16:10') },
    { name: 'Week runs out', styles: ['In', 'At'], own: runsOut('WEEK', 'after reset', 'Fri 14:20') },
    { name: 'Session at reset', styles: ['Value'], m: atReset('SESSION', 86) },
    { name: 'Week at reset', styles: ['Value'], m: atReset('WEEK', 130) },
    { name: 'Session and week', styles: ['Two arcs'],
      own: { 'Two arcs': { w: 520, h: 520, make: (X, m, c) => STYLES['Gauge + load'].make(X,
        Object.assign({}, session, { outerCap: 'Session', innerCap: 'Week', load: week }), c) } } },
    { name: 'Session resets', styles: ['In', 'At'], own: {
      'In': resets('Resets in', 'CLAUDE_SESSION_RESET', '2h 10m'), 'At': resets('Resets at', 'CLAUDE_SESSION_RESET_AT', '14:30') } },
    { name: 'Week resets', styles: ['In', 'At'], own: {
      'In': resets('Resets in', 'CLAUDE_WEEK_RESET', '3d 4h'), 'At': resets('Resets at', 'CLAUDE_WEEK_RESET_AT', 'Fri 09:00') } },
    { name: 'Last updated', styles: ['Text'], own: { 'Text': { w: 420, h: 40, make: X => [
      { y: 0, html: cap(X, 'Updated') },
      { y: -4, html: span(X + 160, 'CLAUDE_UPDATED', '5 min ago', `font:300 32px ${F}; line-height:1; color:${MODEL}`, ' data-align="left"') }] } } },
  ] });

  // Home Assistant: tiles 1-6 (HA<n>_*), whose entities are listed in ha-tiles.ini (rainmeter/ha.ps1, ha.lua).
  // Each item comes in one style per tile number; a tap on a tap area switches that tile on or off.
  const TILES = [1, 2, 3, 4, 5, 6];
  const perTile = make => Object.fromEntries(TILES.map(n => [`Tile ${n}`, make(n)]));
  const haTap = (L, n, w, hh) => `<div data-lc="button" data-action="ha" data-tile="${n}" style="${abs(L, `width:${w}px; height:${hh}px`)}"></div>`;
  const haStrip = (L, n, w, hh, col) => `<div data-lc="bar" data-sensor="HA${n}_ON" data-max="1" data-segments="1" data-on="${col}" data-off="${LINE}" data-sample="1" style="${abs(L, `width:${w}px; height:${hh}px`)}"></div>`;
  const haName = (L, n, size) => span(L, `HA${n}_NAME`, 'Living room', `font:400 ${size}px ${F}; line-height:1; color:${WHITE}`, ' data-align="left"');
  // a climate's round − / + (drawn), and its tap area: data-delta moves the target by the thermostat's step
  const haPm = (L, glyph) => `<div style="${abs(L, `width:60px; height:60px; border-radius:50%; box-sizing:border-box; background:#0E1828; border:2px solid #24385A; font:400 40px/56px ${F}; text-align:center; color:${WHITE}`)}">${glyph}</div>`;
  const haStep = (L, n, d) => `<div data-lc="button" data-action="ha" data-tile="${n}" data-delta="${d}" style="${abs(L, 'width:94px; height:100px')}"></div>`;
  const haState = (L, n, sample, col) => span(L, `HA${n}_STATE`, sample, `font:400 30px ${F}; line-height:1; color:${col}`, ' data-align="left"');
  // a lit edge, 6 wide: a dim track always, lit (the panel's accent) while the tile is on. Returned as [track, lit].
  const haEdge = (L, n, col, hh) => [
    `<div style="${abs(L, `width:6px; height:${hh}px; border-radius:3px; background:#1A2840`)}"></div>`,
    `<div data-lc="bar" data-sensor="HA${n}_ON" data-max="1" data-segments="1" data-radius="3" data-on="${col}" data-off="transparent" data-sample="1" style="${abs(L, `width:6px; height:${hh}px`)}"></div>`];
  // a small wall-unit aircon: the unit, its vent and three lines of air
  const haAcIcon = (L, col) => `<div style="${abs(L, 'width:40px; height:40px')}"><svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round">` +
    '<rect x="3" y="6" width="34" height="15" rx="4"/><path d="M9 16h22"/><path d="M12 26c-1 3 1 5 0 8M20 26c-1 3 1 5 0 8M28 26c-1 3 1 5 0 8"/></svg></div>';
  SECTIONS.push({ name: 'Home Assistant', accent: 'cyan', items: [
    { name: 'Title', styles: ['Title'], m: { title: 'HOME ASSISTANT' } },
    // a climate entity: on/off strip, name, mode, target with − / +, room temperature; a tap on the row turns it on
    // or off, a tap on − / + changes the target (their tap areas come after the row's, so they sit on top of it)
    { name: 'Climate row', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 900, h: 190, make: (X, m, c) => [
      { y: 25, html: haStrip(X, n, 10, 130, c.acc) },
      { y: 25, html: haName(X + 40, n, 44) },
      { y: 95, html: haState(X + 40, n, 'Cool', c.acc) },
      { y: 97, html: cap(X + 144, 'Set') },
      { y: 78, html: haPm(X + 230, '&#x2212;') },
      { y: 95, html: span(X + 295, `HA${n}_SET`, '22', `width:72px; text-align:right; font:400 30px ${F}; line-height:1; color:${WHITE}`, ' data-align="right"') },
      { y: 95, html: plain(X + 371, '°C', `font:400 30px ${F}; line-height:1; color:${MODEL}`) },
      { y: 78, html: haPm(X + 430, '+') },
      { y: 30, html: span(X + 540, `HA${n}_TEMP`, '23', `width:280px; text-align:right; font:300 110px ${F}; line-height:1; color:${WHITE}`, ' data-align="right"') },
      { y: 42, html: plain(X + 830, '°C', `font:300 40px ${F}; color:${DIM}`) },
      { y: 0, html: haTap(X, n, 900, 190) },
      { y: 60, html: haStep(X + 215, n, -1) },
      { y: 60, html: haStep(X + 413, n, 1) }] })) },
    // a switch, light, fan or input_boolean: name, state, on/off strip; a tap toggles it
    { name: 'Switch tile', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 430, h: 200, make: (X, m, c) => [
      { y: 0, html: `<div style="${abs(X, 'width:430px; height:200px; border-radius:20px; background:#0E1828; border:2px solid #1A2840; box-sizing:border-box')}"></div>` },
      { y: 30, html: haName(X + 30, n, 40) },
      { y: 90, html: haState(X + 30, n, 'On', c.acc) },
      { y: 150, html: haStrip(X + 30, n, 370, 10, c.acc) },
      { y: 0, html: haTap(X, n, 430, 200) }] })) },
    // an aircon: lit edge, icon, name, room temperature; the edge lights while it's on, and a tap toggles it
    { name: 'Aircon tile', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 430, h: 200, make: (X, m, c) => [
      { y: 0, html: `<div style="${abs(X, 'width:430px; height:200px; border-radius:20px; background:#0E1828; border:2px solid #1A2840; box-sizing:border-box')}"></div>` },
      ...haEdge(X + 12, n, c.acc, 152).map(html => ({ y: 24, html })),
      { y: 26, html: haAcIcon(X + 40, c.acc) },
      { y: 32, html: haName(X + 92, n, 32) },
      // centred in the tile; the number keeps its right edge by the °C, so a wider one grows to the left
      { y: 90, html: span(X + 149, `HA${n}_TEMP`, '22', `font:300 84px ${F}; line-height:1; color:${WHITE}`, ' data-align="right"') },
      { y: 98, html: plain(X + 242, '°C', `font:300 32px ${F}; line-height:1; color:${DIM}`) },
      { y: 0, html: haTap(X, n, 430, 200) }] })) },
    { name: 'Lit edge', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 6, h: 152, make: (X, m, c) =>
      haEdge(X, n, c.acc, 152).map(html => ({ y: 0, html })) })) },
    { name: 'Aircon icon', styles: ['Icon'], own: { 'Icon': { w: 40, h: 40, make: (X, m, c) => [{ y: 0, html: haAcIcon(X, c.acc) }] } } },
    { name: 'Name', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 420, h: 44, make: X => [{ y: 0, html: haName(X, n, 44) }] })) },
    { name: 'State', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 200, h: 30, make: (X, m, c) => [{ y: 0, html: haState(X, n, 'On', c.acc) }] })) },
    { name: 'Room temperature', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 300, h: 110, make: X => [
      { y: 0, html: span(X, `HA${n}_TEMP`, '23', `font:300 110px ${F}; line-height:1; color:${WHITE}`, ' data-align="left"') }] })) },
    { name: 'Target temperature', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 300, h: 50, make: X => [
      { y: 14, html: cap(X, 'Set') },
      { y: 4, html: span(X + 90, `HA${n}_SET`, '22', `font:400 40px ${F}; line-height:1; color:${WHITE}`, ' data-align="left"') }] })) },
    { name: 'On/off strip', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 900, h: 10, make: (X, m, c) => [{ y: 0, html: haStrip(X, n, 900, 10, c.acc) }] })) },
    { name: 'Tap area', styles: TILES.map(n => `Tile ${n}`), own: perTile(n => ({ w: 430, h: 200, make: X => [{ y: 0, html: haTap(X, n, 430, 200) }] })) },
  ] });

  // the gaming page's big framerate: the number centred, its caption under it
  SECTIONS.find(s => s.name === 'Gaming').items.find(i => i.name === 'Framerate').own.Large.make = X => [
    { y: 0, html: centre(X, 900, `<span data-lc="text" data-sensor="FPS" style="font:200 300px ${F}; line-height:1; color:${WHITE}">143</span>`) },
    { y: 315, html: cap(X, 'Frames per second', `; width:900px; text-align:center; color:${LOAD}; letter-spacing:12px`) }];

  const layout = (item, style) => (item.own && item.own[style]) || STYLES[style];
  return {
    SECTIONS,
    // a group: its size and its pieces, placed with their left edge at X (design px)
    build(item, style, X, c) {
      const s = layout(item, style);
      return { w: s.w, h: s.h, pieces: s.make(X, item.m, c) };
    },
    size: (item, style) => ({ w: layout(item, style).w, h: layout(item, style).h }),
  };
})();
