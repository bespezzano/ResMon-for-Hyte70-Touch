/* maker.js: the panel maker's editor (index.html). page.js reads and writes the designs; serve.py saves them. */
'use strict';

const $ = s => document.querySelector(s);
const S = {
  page: null, opened: null, sel: null, designs: [], order: { pages: [], default: null }, library: [],
  zoom: +(localStorage.getItem('mk-zoom') || 0.25), hist: [], fut: [], dirty: false, saved: null, lastKey: null, lastAt: 0,
};
const FORMATS = {
  TIME: ['h:m:s', 'h:m', 'h_24', 'h_12', 'm', 's'],
  DATE: ['Y-M-D', 'Y', 'M', 'D', 'D_num', 'M_en', 'M_full'],
  DAY: ['', 'Day_full', 'Num'],
};
const KNOWN = ['CPULOAD', 'CPUTEMP', 'CPUPWR', 'CPUCLOCK', 'CPUCLOCK_G', 'CPUFAN', 'CPUMODEL', 'GPULOAD', 'GPUTEMP',
  'GPUHOTSPOT', 'GPUMEMTEMP', 'GPUPWR', 'GPUCLOCK', 'GPUCLOCK_G', 'GPUFAN', 'GPUFAN2', 'GPURAMLOAD', 'GPUMODEL', 'RAMLOAD',
  'RAM_GB', 'RAMTOTAL_GB', 'DOWNSPEED', 'DOWNSPEED_UNIT', 'UPSPEED', 'UPSPEED_UNIT', 'FPS', 'TIME', 'DATE', 'DAY', 'APM',
  'TEMP_UNIT', 'HW:'];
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
function findPanel(id) { const i = S.page.panels.findIndex(p => p.id === id); return i < 0 ? null : { panel: S.page.panels[i], index: i }; }
function findBlock(id) {
  for (const p of S.page.panels) { const i = p.blocks.findIndex(b => b.id === id); if (i >= 0) return { panel: p, block: p.blocks[i], index: i }; }
  const i = S.page.free.findIndex(b => b.id === id);
  return i < 0 ? null : { panel: null, block: S.page.free[i], index: i };
}
const slotsOf = el => [el, ...el.querySelectorAll('*')].filter(x => x.dataset && x.dataset.lc);
const textsOf = el => [el, ...el.querySelectorAll('*')].filter(x => !x.dataset.lc && !x.closest('[data-lc]') &&
  !x.children.length && x.textContent.trim());
function accentOf(html) {
  const el = MK.toEl(html), acc = MK.accents(S.page.css).map(a => a.name);
  return [...el.classList].find(c => acc.includes(c)) || null;
}
function accentColor(name) { return (MK.accents(S.page.css).find(a => a.name === name) || {}).color || '#3DE0FF'; }
const short = n => (n || '').replace(/\s*[(:].*$/, '') || n;
function describe(b) {
  const el = MK.toEl(b.html), s = slotsOf(el)[0];
  if (s) {
    const t = s.dataset.lc, sen = s.dataset.sensor;
    if (t === 'label' || (t === 'text' && !sen)) return `${t}: ${s.textContent.trim().slice(0, 24)}`;
    if (t === 'button') return `button: ${s.dataset.action || s.dataset.var || ''}`;
    return `${t}${sen ? ': ' + sen : ''}`;
  }
  const tx = el.textContent.trim().replace(/\s+/g, ' ');
  return tx ? `text: ${tx.slice(0, 26)}` : (el.className ? `box .${el.className.split(' ')[0]}` : 'box');
}

// ---------- preview ----------
// the designs hide the pointer (cursor:none, for the touch screen): the preview shows it again
const SEL_CSS = '<style>html, body, * { cursor:default !important } [data-mk^="b"], [data-mk^="b"] * { cursor:move !important }' +
  '[data-mk-sel]{outline:6px solid #FFFFFF !important; outline-offset:3px}' +
  '[data-mk-sel="p"]{outline:8px dashed #3DE0FF !important}</style>';
// the preview is drawn twice over: each change loads in the hidden frame (back), which is shown once it has drawn
let renderTimer = 0, front = document.querySelectorAll('.pv')[0], back = document.querySelectorAll('.pv')[1];
function renderPreview() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => {
    const html = MK.withBase(MK.write(S.page, true)).replace(/<\/head>/i, SEL_CSS + '</head>');
    back.srcdoc = html;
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
  if (!S.sel) return;
  const e = d.querySelector(`[data-mk="${S.sel.t === 'panel' ? 'p' : 'b'}${S.sel.id}"]`);
  if (e) {
    e.setAttribute('data-mk-sel', S.sel.t === 'panel' ? 'p' : 'b');
  }
}
// the element as drawn in the preview (for the values a class gives it)
function previewEl(blockId, slot) {
  const d = pdoc();
  const b = d && d.querySelector(`[data-mk="b${blockId}"]`);
  if (!b || slot === undefined) return b;
  return slotsOf(b)[slot];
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
    [front, back] = [back, front];
    front.classList.remove('back');
    back.classList.add('back');
    showPreview(d);
  }));
}));
function showPreview(d) {
  markSelection();
  // the clock fields in the inspector: what the preview shows now (after a format change)
  document.querySelectorAll('[data-shows]').forEach(i => {
    const [bid, j] = i.dataset.shows.split(':'), el = previewEl(bid, +j);
    if (el) i.value = el.textContent;
  });
  d.addEventListener('mousedown', e => {
    e.preventDefault();
    const hits = [];
    for (const el of d.elementsFromPoint(e.clientX, e.clientY)) {
      const m = el.closest('[data-mk]');
      if (m && !hits.includes(m.dataset.mk)) hits.push(m.dataset.mk);
    }
    const order = [...hits.filter(k => k[0] === 'b'), ...hits.filter(k => k[0] === 'p')];
    const cur = S.sel ? (S.sel.t === 'panel' ? 'p' : 'b') + S.sel.id : null;
    const same = Math.abs(e.clientX - click.x) < 4 && Math.abs(e.clientY - click.y) < 4;
    click = { x: e.clientX, y: e.clientY };
    let pick;
    if (same && order.includes(cur)) pick = order[(order.indexOf(cur) + 1) % order.length];
    else if (cur && cur[0] === 'b' && order.includes(cur)) pick = cur;
    else pick = order[0];
    if (!pick) { select(null); return; }
    select(pick[0] === 'p' ? { t: 'panel', id: pick.slice(1) } : { t: 'block', id: pick.slice(1) });
    if (pick[0] === 'b') {
      const el = d.querySelector(`[data-mk="${pick}"]`), cs = d.defaultView.getComputedStyle(el);
      const st = d.getElementById('stage');
      drag = { id: pick.slice(1), el, x0: e.clientX, y0: e.clientY, l0: parseFloat(cs.left) || 0, t0: parseFloat(cs.top) || 0,
               k: st.getBoundingClientRect().width / 1100, moved: false };
    }
  });
  d.addEventListener('mousemove', e => {
    if (!drag) return;
    const dx = (e.clientX - drag.x0) / drag.k, dy = (e.clientY - drag.y0) / drag.k;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 3) return;
    drag.moved = true;
    drag.el.style.left = `${drag.l0 + dx}px`;
    drag.el.style.top = `${drag.t0 + dy}px`;
  });
  const end = e => {
    if (!drag) return;
    const g = drag; drag = null;
    if (!g.moved) return;
    moveBlock(g.id, Math.round((e.clientX - g.x0) / g.k), Math.round((e.clientY - g.y0) / g.k), g.l0);
  };
  d.addEventListener('mouseup', end);
  d.addEventListener('mouseleave', end);
  d.addEventListener('keydown', onKey);
}

function moveBlock(id, dx, dy, left0) {
  const f = findBlock(id);
  if (!f) return;
  edit(() => {
    const el = MK.toEl(f.block.html);
    const l = MK.px(MK.styleGet(el, 'left'));
    const base = l === null ? (left0 ?? (MK.px(getComputedStyle(previewEl(id) || document.body).left) || 0)) : l;
    if (dx) MK.styleSet(el, 'left', `${Math.round(base + dx)}px`);
    if (f.panel) f.block.rel += dy;
    else if (dy) MK.styleSet(el, 'top', `${Math.round((MK.px(MK.styleGet(el, 'top')) || 0) + dy)}px`);
    f.block.html = el.outerHTML;
  });
}

// ---------- selection ----------
function select(sel) {
  S.sel = sel;
  markSelection();
  renderList();
  renderInspector();
}

// ---------- panel list ----------
let dragIndex = -1;
function renderList() {
  const ol = $('#panels');
  ol.innerHTML = '';
  if (!S.page) return;
  const tops = MK.tops(S.page);
  const selPanel = S.sel && (S.sel.t === 'panel' ? S.sel.id : (findBlock(S.sel.id) || {}).panel?.id);
  S.page.panels.forEach((p, i) => {
    const acc = accentOf(p.html);
    const li = h('li', {
      draggable: true, className: p.id === selPanel ? 'sel' : '', style: `--sw:${accentColor(acc)}`,
      onclick: () => select({ t: 'panel', id: p.id }),
      ondragstart: e => { dragIndex = i; e.dataTransfer.effectAllowed = 'move'; },
      ondragover: e => { e.preventDefault(); li.classList.add('over'); },
      ondragleave: () => li.classList.remove('over'),
      ondrop: e => { e.preventDefault(); li.classList.remove('over'); movePanel(dragIndex, i); },
    }, h('span', { className: 'nm', title: p.name }, short(p.name)), h('span', { className: 'h' }, `${tops[i]}–${tops[i] + Math.round(p.height)}`));
    ol.append(li);
  });
  if (S.page.free.length) ol.append(h('li', { className: 'extra' }, `${S.page.free.length} other piece(s), kept as they are`));
}
function movePanel(from, to) {
  if (from < 0 || from === to || to < 0 || to >= S.page.panels.length) return;
  edit(() => {
    const ps = S.page.panels, gaps = ps.map(p => p.gap);
    const [p] = ps.splice(from, 1);
    ps.splice(to, 0, p);
    ps.forEach((x, i) => { x.gap = gaps[i]; });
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

function renderInspector() {
  const box = $('#inspector');
  box.innerHTML = '';
  if (!S.page) return;
  if (S.sel && S.sel.t === 'block' && findBlock(S.sel.id)) return box.append(...blockInspector(S.sel.id));
  if (S.sel && S.sel.t === 'panel' && findPanel(S.sel.id)) return box.append(...panelInspector(S.sel.id));
  S.sel = null;
  box.append(...pageInspector());
}

function pageInspector() {
  const tops = MK.tops(S.page), last = S.page.panels.length - 1;
  const bottom = last >= 0 ? tops[last] + Math.round(S.page.panels[last].height) : 0;
  return [
    h('h3', {}, S.page.name, h('small', {}, S.opened ? `screens\\${S.opened}` : 'not saved yet')),
    h('p', {}, `${S.page.panels.length} panels; the last one ends at y ${bottom} of 3840.`),
    bottom > PAGE_END ? h('p', { className: 'warn' }, `That's past ${PAGE_END}: the page dots and the input buttons sit at the bottom (y 3790).`) : '',
    h('p', { className: 'hint' }, 'Pick a panel on the left, or click anything in the preview. "+ Add panel" takes a panel from any of your pages; its styles come along.'),
    h('p', { className: 'hint' }, 'Saving keeps the previous version in maker\\backups\\. Install rebuilds the skin from the saved pages.'),
  ];
}

function panelInspector(id) {
  const { panel: p, index } = findPanel(id);
  const tops = MK.tops(S.page);
  const accs = MK.accents(S.page.css);
  const cur = accentOf(p.html);
  const key = k => `p${id}${k}`;
  const blocks = h('div', {}, p.blocks.map(b => h('div', {},
    h('a', { href: '#', onclick: e => { e.preventDefault(); select({ t: 'block', id: b.id }); } }, describe(b)))));
  return [
    h('h3', {}, 'Panel', h('small', {}, `y ${tops[index]}–${tops[index] + Math.round(p.height)}`)),
    h('div', { className: 'grid' },
      field('Name', text(p.name, v => edit(() => { p.name = v; }, key('n')))),
      field('Accent', h('select', {
        onchange: e => setAccent(p, cur, e.target.value),
      }, (cur ? [] : [h('option', { value: '' }, '(none)')]).concat(accs.map(a => h('option', { value: a.name, selected: a.name === cur }, a.name))))),
      field('Height', num(Math.round(p.height), '', v => v !== null && v > 20 && edit(() => { p.height = v; }, key('h')))),
      field(index ? 'Gap above' : 'Top', num(Math.round(p.gap), '', v => v !== null && edit(() => { p.gap = v; }, key('g')))),
    ),
    h('div', { className: 'head' }, 'Add to this panel'),
    h('div', { className: 'row' }, Object.keys(TEMPLATES).map(k => h('button', { className: 'small', onclick: () => addElement(p, k) }, k))),
    h('div', { className: 'row' },
      h('button', { onclick: () => movePanel(index, index - 1), disabled: index === 0 }, 'Move up'),
      h('button', { onclick: () => movePanel(index, index + 1), disabled: index === S.page.panels.length - 1 }, 'Move down'),
      h('button', { onclick: () => dupPanel(index) }, 'Duplicate'),
      h('button', { className: 'danger', onclick: () => delPanel(index) }, 'Delete'),
    ),
    h('div', { className: 'head' }, `Inside (${p.blocks.length})`),
    blocks,
  ];
}
function setAccent(p, from, to) {
  if (!to || from === to) return;
  edit(() => {
    const swap = html => {
      const el = MK.toEl(html);
      [el, ...el.querySelectorAll('[class]')].forEach(e => {
        if (from && e.classList.contains(from)) e.classList.replace(from, to);
      });
      return el;
    };
    const pe = swap(p.html);
    if (!from) pe.classList.add(to);
    p.html = pe.outerHTML;
    p.blocks.forEach(b => { b.html = swap(b.html).outerHTML; });
  });
}
function dupPanel(index) {
  const src = S.page.panels[index];
  const c = JSON.parse(JSON.stringify(src));
  c.id = MK.newId(); c.blocks.forEach(b => { b.id = MK.newId(); }); c.name = src.name + ' copy';
  c.gap = 40;
  edit(() => S.page.panels.splice(index + 1, 0, c));
  select({ t: 'panel', id: c.id });
}
function delPanel(index) {
  const p = S.page.panels[index];
  if (!confirm(`Delete the panel "${p.name}" and everything in it?`)) return;
  edit(() => {
    const [gone] = S.page.panels.splice(index, 1);
    if (index === 0 && S.page.panels[0]) S.page.panels[0].gap = gone.gap;
  });
  select(null);
}

const TEMPLATES = {
  'Value': a => `<div style="position:absolute; left:100px; top:0px"><span data-lc="text" data-sensor="CPULOAD" data-align="left" style="font:400 72px 'Bahnschrift'; line-height:1; color:#F4F8FF">32</span></div>`,
  'Caption': a => `<div style="position:absolute; left:100px; top:0px; font:400 26px 'Bahnschrift'; letter-spacing:5px; color:#6B7F9C; text-transform:uppercase">Caption</div>`,
  'Title': a => `<div class="${a.name || ''}" style="position:absolute; left:100px; top:0px"><span data-lc="label" style="font:600 34px 'Bahnschrift'; letter-spacing:8px; color:var(--acc, ${a.color})">TITLE</span></div>`,
  'Bar': a => `<div data-lc="bar" data-sensor="RAMLOAD" data-segments="40" data-gap="5" data-on="${a.color}" data-off="#1A2436" data-sample="42" style="position:absolute; left:100px; top:0px; width:900px; height:44px"></div>`,
  'Gauge': a => `<div data-lc="arc" data-sensor="CPULOAD" data-start="226.8" data-sweep="270" data-thickness="24" data-round data-on="${a.color}" data-off="#12203A" data-sample="40" style="position:absolute; left:100px; top:0px; width:300px; height:300px"></div>`,
  'Chart': a => `<div data-lc="chart" data-sensor="CPULOAD" data-step="6" data-color="${a.color}" data-fill-color="${a.color}26" data-line-width="3" style="position:absolute; left:100px; top:0px; width:900px; height:120px; border-bottom:2px solid #1A2840"></div>`,
};
function addElement(p, kind) {
  const acc = accentOf(p.html);
  const html = TEMPLATES[kind]({ name: acc, color: accentColor(acc) }).replace('class=""', '');
  const b = { id: MK.newId(), html, comments: [], rel: Math.round(Math.min(p.height - 60, Math.max(40, p.height / 2 - 40))) };
  edit(() => p.blocks.push(b));
  select({ t: 'block', id: b.id });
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
  const out = [h('h3', {}, describe(b), h('small', {}, p ? `in ${short(p.name)}` : 'outside the panels'))];
  out.push(h('div', { className: 'grid' },
    field('Left', pxField('left', pcs ? Math.round(parseFloat(pcs.left)) : '')),
    p ? field('Top (in panel)', num(Math.round(b.rel), '', v => v !== null && edit(() => { b.rel = v; }, key('rel'))))
      : field('Top', pxField('top', '')),
    field('Width', pxField('width', pcs ? Math.round(parseFloat(pcs.width)) : '')),
    field('Height', pxField('height', pcs ? Math.round(parseFloat(pcs.height)) : '')),
  ));

  // the live slots (data-lc) in it
  slotsOf(el).forEach((s, j) => {
    const t = s.dataset.lc, sen = (s.dataset.sensor || '').toUpperCase();
    const ps = previewEl(id, j), cs = ps ? ps.ownerDocument.defaultView.getComputedStyle(ps) : null;
    const us = (k, fn) => upd(`s${j}${k}`, e => fn(slotsOf(e)[j]));
    const attr = (name, ph) => text(s.getAttribute(name), v => us(name, x => (v === '' ? x.removeAttribute(name) : x.setAttribute(name, v))), { placeholder: ph || '' });
    const attrColor = (name, ph) => color(s.getAttribute(name), ph, v => us(name, x => (v ? x.setAttribute(name, v) : x.removeAttribute(name))));
    const rows = [];
    if (!['label', 'button', 'toggle'].includes(t) || s.hasAttribute('data-sensor'))
      rows.push(field('Sensor', text(s.dataset.sensor, v => us('sensor', x => x.setAttribute('data-sensor', v)), { list: 'sensors' })));
    if (FORMATS[sen]) rows.push(field('Format', h('select', { onchange: e => us('sub', x => (e.target.value ? x.setAttribute('data-sub', e.target.value) : x.removeAttribute('data-sub'))) },
      FORMATS[sen].map(o => h('option', { value: o, selected: (s.dataset.sub || '') === o }, o || '(short)')))));
    // the clock, date and day always show the real time (in the preview and on the screen): no sample to set
    if (t === 'text' && (FORMATS[sen] || sen === 'APM'))
      rows.push(field('Shows', h('input', { value: ps ? ps.textContent : '', disabled: true, 'data-shows': `${id}:${j}`, title: 'The live clock: set what it shows with Format' })));
    else if (['text', 'label'].includes(t) && !s.children.length)
      rows.push(field(t === 'label' ? 'Text' : 'Sample', text(s.textContent, v => us('txt', x => { x.textContent = v; }))));
    if (['bar', 'arc', 'chart', 'marker', 'needle'].includes(t)) rows.push(field('Sample', attr('data-sample', '0–100')));
    if (['text', 'label', 'icon'].includes(t)) {
      rows.push(field('Colour', color(MK.styleGet(s, 'color'), cs ? rgbHex(cs.color) : '', v => us('color', x => MK.styleSet(x, 'color', v)))));
      const fs = MK.styleGet(s, 'font-size') || (MK.styleGet(s, 'font') || '').match(/([\d.]+)px/)?.[1];
      rows.push(field('Size', num(MK.px(fs), cs ? Math.round(parseFloat(cs.fontSize)) : '', v => us('size', x => {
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
    out.push(h('div', { className: 'slot' }, h('div', { className: 'k' }, t + (sen ? ` · ${sen}` : '')), h('div', { className: 'grid' }, rows)));
  });

  // fixed text (captions, units)
  const texts = textsOf(el);
  if (texts.length) {
    out.push(h('div', { className: 'slot' }, h('div', { className: 'k' }, 'Fixed text'),
      h('div', { className: 'grid' }, texts.map((x, j) => field('Text', text(x.textContent, v => upd(`t${j}`, e => { textsOf(e)[j].textContent = v; })))))));
  }

  const others = S.page.panels.filter(x => x !== p);
  out.push(h('div', { className: 'row' },
    h('button', { onclick: () => dupBlock(id) }, 'Duplicate'),
    h('button', { className: 'danger', onclick: () => delBlock(id) }, 'Delete'),
    p ? h('button', { onclick: () => select({ t: 'panel', id: p.id }) }, 'Select panel') : '',
  ));
  if (p && others.length) out.push(h('div', { className: 'row' }, h('label', {}, 'Move to ',
    h('select', { onchange: e => e.target.value && moveToPanel(id, e.target.value) },
      h('option', { value: '' }, 'another panel…'), others.map(o => h('option', { value: o.id }, short(o.name)))))));

  // the raw HTML, for anything the fields above don't cover
  const ta = h('textarea', { value: b.html, spellcheck: false });
  out.push(h('details', {}, h('summary', {}, 'HTML'), ta,
    h('div', { className: 'row' }, h('button', { className: 'small', onclick: () => {
      const e = MK.toEl(ta.value);
      if (!e) return alert('That isn\'t an element.');
      edit(() => { b.html = e.outerHTML; });
    } }, 'Apply'))));
  return out;
}
function dupBlock(id) {
  const f = findBlock(id);
  const c = Object.assign(JSON.parse(JSON.stringify(f.block)), { id: MK.newId(), comments: [] });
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
  edit(() => {
    f.panel.blocks.splice(f.index, 1);
    f.block.rel = Math.min(f.block.rel, Math.max(0, to.height - 40));
    f.block.before = false;
    to.blocks.push(f.block);
  });
  select({ t: 'block', id });
}

// ---------- library ----------
function openLibrary() {
  const list = $('#libList');
  list.innerHTML = '';
  for (const src of S.library) {
    if (!src.panels.length) continue;
    list.append(h('h4', {}, src.file));
    for (const p of src.panels) {
      const acc = (MK.accents(src.css).find(a => p.html.includes(a.name)) || {}).color;
      list.append(h('button', { className: 'lib', style: `--sw:${acc || '#555'}`, onclick: () => { addFromLibrary(src, p); $('#library').close(); } },
        short(p.name), h('span', { className: 'hint' }, `${Math.round(p.height)} px`)));
    }
  }
  $('#library').showModal();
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
    S.page.panels.splice(at, 0, np);
  });
  select({ t: 'panel', id: np.id });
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
  renderPages();
}

// ---------- the pages: swipe order (pages.txt) and the start page ----------
let pageDrag = -1;
function renderPages() {
  const ol = $('#pagelist');
  ol.innerHTML = '';
  const order = S.order.pages.filter(p => S.designs.includes(p));
  const rest = S.designs.filter(d => !order.includes(d));
  // without a default= line Rainmeter starts on the first page
  const home = order.includes(S.order.default) ? S.order.default : order[0];
  const row = (f, i) => {
    const on = i >= 0, li = h('li', {
      className: (f === S.opened ? 'sel ' : '') + (on ? '' : 'off'), draggable: on,
      ondragstart: e => { pageDrag = i; e.dataTransfer.effectAllowed = 'move'; },
      ondragover: e => { if (on && pageDrag >= 0) { e.preventDefault(); li.classList.add('over'); } },
      ondragleave: () => li.classList.remove('over'),
      ondrop: e => { e.preventDefault(); li.classList.remove('over'); movePage(pageDrag, i); pageDrag = -1; },
      ondragend: () => { pageDrag = -1; },
    },
    h('span', { className: 'num' }, on ? i + 1 : '–'),
    h('span', { className: 'nm', title: `screens\\${f}`, onclick: () => f !== S.opened && openDesign(f) }, f.replace(/\.html$/, '')),
    f === 'settings.html' ? h('span', { className: 'h' }, 'swipe up') : [
      h('label', { title: 'In the swipe order' },
        h('input', { type: 'checkbox', checked: on, onchange: e => showPage(f, e.target.checked) }), 'Show'),
      h('label', { title: 'The page shown when Rainmeter starts' },
        h('input', { type: 'radio', name: 'homepage', checked: f === home, disabled: !on, onchange: () => saveOrder(order, f) }), 'Home'),
    ]);
    return li;
  };
  order.forEach((f, i) => ol.append(row(f, i)));
  rest.forEach(f => ol.append(row(f, -1)));
  if (S.page && !S.opened) ol.append(h('li', { className: 'sel off' }, h('span', { className: 'num' }, '–'),
    h('span', { className: 'nm' }, `${S.page.name} (not saved yet)`)));
}
async function saveOrder(pages, def) {
  try {
    const j = await api('/api/order', { pages, default: def });
    S.order = { pages: j.pages, default: j.default };
  } catch (e) { status('pages.txt: ' + e.message, 'bad'); }
  renderPages();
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
    if (!order.length) { renderPages(); return alert('At least one page has to stay in the swipe order.'); }
    if (home === f && !confirm(`${f.replace(/\.html$/, '')} is the Home page. Take it out of the swipe order? ` +
        `Home moves to ${order[0].replace(/\.html$/, '')}.`)) { renderPages(); return; }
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
  const sens = new Set(KNOWN);
  S.library.forEach(pg => (MK.write(pg).match(/data-sensor="([^"]+)"/g) || []).forEach(m => sens.add(m.slice(13, -1))));
  $('#sensors').innerHTML = '';
  [...sens].sort().forEach(s => $('#sensors').append(h('option', { value: s })));
}
function okToLeave() { return !S.dirty || confirm('Discard the unsaved changes to this page?'); }
async function openDesign(file) {
  if (!okToLeave()) return;
  status('Opening…');
  S.page = await loadDesign(file);
  S.opened = file; S.sel = null; S.hist = []; S.fut = []; S.saved = JSON.stringify(S.page);
  $('#name').value = S.page.name;
  await refreshPages();
  render();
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
  S.page = pg; S.opened = null; S.sel = null; S.hist = []; S.fut = []; S.saved = null;
  $('#name').value = n;
  await refreshPages();
  render();
}
async function save() {
  const name = $('#name').value.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$/.test(name)) return alert('Use letters, numbers, - and _ for the name.');
  const file = name + '.html';
  if (file !== S.opened && S.designs.includes(file) && !confirm(`screens\\${file} exists. Replace it?`)) return;
  if (file === 'settings.html' && S.opened !== file) return alert('settings.html is the settings page; pick another name.');
  S.page.pre = S.page.pre.replace(/<title>ResMon - [^<]*<\/title>/, `<title>ResMon - ${name}</title>`);
  try {
    await api('/api/save', { name, html: MK.write(S.page) });
  } catch (e) { return status('Save failed: ' + e.message, 'bad'); }
  S.page.file = file; S.page.name = name; S.opened = file; S.saved = JSON.stringify(S.page);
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
  el.textContent = S.dirty ? 'Unsaved changes' : (S.opened ? 'Saved' : '');
  el.className = '';
}
setInterval(renderStatus, 1000);
function render(opt) {
  if (!S.page) return;
  S.dirty = JSON.stringify(S.page) !== S.saved;
  renderList();
  if (!(opt && opt.keepInspector)) renderInspector();
  renderPreview();
  renderStatus();
  $('#undo').disabled = !S.hist.length;
  $('#redo').disabled = !S.fut.length;
}

// ---------- keys ----------
function onKey(e) {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName) && e.target.ownerDocument === document;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (typing) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (!S.sel || S.sel.t !== 'block') return;
  const step = e.shiftKey ? 10 : 1;
  const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (d) { e.preventDefault(); moveBlock(S.sel.id, d[0], d[1]); return; }
  if (e.key === 'Delete') { e.preventDefault(); delBlock(S.sel.id); }
  if (e.key === 'Escape') select(null);
}
document.addEventListener('keydown', onKey);

// ---------- wiring ----------
$('#new').onclick = newPage;
$('#save').onclick = save;
$('#install').onclick = install;
$('#undo').onclick = undo;
$('#redo').onclick = redo;
$('#addpanel').onclick = () => S.page && openLibrary();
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
