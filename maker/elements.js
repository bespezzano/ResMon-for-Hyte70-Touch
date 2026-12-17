/* elements.js: the panel maker's combined elements, each one element on the page (one row in the outline):
   - a Sensor value (data-el="value"): the live value, its unit and an optional label above, below, before or after it;
   - a Gauge (data-el="gauge"): a ring with the value inside, a label in the gap, and an optional second ring inside.
   Their parts carry data-el-part, so the maker finds them again; the skin reads only the data-lc slots inside, as for
   any element. A part that's switched off leaves its text (or sensor) on the element, so switching it on brings it back. */
'use strict';

const ELS = (function () {
  const F = "'Bahnschrift'", WHITE = '#F4F8FF', DIM = '#6B7F9C', LOAD = '#5BFFB0';
  const CAP = `font:400 26px ${F}; letter-spacing:5px; color:${DIM}; text-transform:uppercase; line-height:1; white-space:nowrap`;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const part = (root, p) => root.querySelector(`[data-el-part="${p}"]`);
  const px = (el, p) => MK.px(MK.styleGet(el, p));
  // a meter's dark track: the colour mixed into the panels' dark blue (as presets.js does)
  function dim(c) {
    const m = /^#([0-9a-f]{6})/i.exec(c || ''), a = m ? m[1] : '3DE0FF', b = '0B1220';
    let o = '#';
    for (let i = 0; i < 6; i += 2) o += Math.round(parseInt(a.slice(i, i + 2), 16) * 0.13 + parseInt(b.slice(i, i + 2), 16) * 0.87).toString(16).padStart(2, '0');
    return o.toUpperCase();
  }
  const TEMPS = /^(CPUTEMP|GPUTEMP|GPUHOTSPOT|GPUMEMTEMP)$/i;
  // a unit: '' none, text, or { sensor, sample } (a live one: TEMP_UNIT follows the °C/°F setting)
  function unitHtml(u, style) {
    if (!u) return '';
    return u.sensor ? `<span data-el-part="unit" data-lc="text" data-sensor="${u.sensor}" data-align="left" style="${style}">${esc(u.sample)}</span>`
      : `<span data-el-part="unit" style="${style}">${esc(u)}</span>`;
  }
  const warnAttrs = o => (o.warn ? ` data-warn="${o.warn}" data-warn-color="#FF3B3B"` : '');

  // ---------- Sensor value ----------
  const POS = { '': 'Off', above: 'Above', below: 'Below', before: 'Before', after: 'After' };
  // o: { left, sensor, sample, unit, size, color, warn, label, pos }
  function value(o) {
    const size = o.size || 72;
    const v = `<span data-el-part="value" data-lc="text" data-sensor="${o.sensor}" data-align="left"${warnAttrs(o)} style="font:400 ${size}px ${F}; line-height:1; color:${o.color || WHITE}">${esc(o.sample)}</span>`;
    // the value and its unit on one line: the unit (and a label after it) follow the value as it grows
    const line = `<span data-el-part="line" style="display:flex; align-items:baseline; gap:${Math.round(size * 0.11)}px">${v}${unitHtml(o.unit, `font:300 ${Math.round(size * 0.53)}px ${F}; line-height:1; color:${DIM}`)}</span>`;
    const el = MK.toEl(`<div data-el="value" style="position:absolute; left:${o.left ?? 100}px; top:0px; display:flex; flex-direction:column; align-items:flex-start; gap:${Math.round(size * 0.22)}px">${line}</div>`);
    el.setAttribute('data-el-label', o.label || 'Label');
    setLabel(el, o.label ? o.pos || 'above' : '');
    return el.outerHTML;
  }
  // where a value's label is ('' none) and its text
  function labelOf(el) {
    const l = part(el, 'label'), line = part(el, 'line');
    if (!l) return { pos: '', text: el.getAttribute('data-el-label') || '' };
    const pos = l.parentElement === line ? (l === line.firstElementChild ? 'before' : 'after') : (l === el.firstElementChild ? 'above' : 'below');
    return { pos, text: l.textContent };
  }
  function setLabel(el, pos, text) {
    let l = part(el, 'label');
    const line = part(el, 'line');
    if (text === undefined) text = l ? l.textContent : el.getAttribute('data-el-label') || 'Label';
    if (!pos) {
      if (l) { el.setAttribute('data-el-label', l.textContent); el.setAttribute('data-el-label-style', l.getAttribute('style') || ''); l.remove(); }
      return;
    }
    if (!l) l = MK.toEl(`<span data-el-part="label" style="${el.getAttribute('data-el-label-style') || CAP}">x</span>`);
    el.removeAttribute('data-el-label'); el.removeAttribute('data-el-label-style');
    l.textContent = text;
    if (pos === 'above') el.insertBefore(l, line);
    else if (pos === 'below') el.appendChild(l);
    else if (pos === 'before') line.insertBefore(l, line.firstChild);
    else line.appendChild(l);
    // beside the value, a little apart from it (the line's gap separates value and unit)
    const gap = Math.round((px(part(el, 'value'), 'font-size') || parseFloat((MK.styleGet(part(el, 'value'), 'font') || '').match(/([\d.]+)px/)?.[1]) || 72) * 0.12);
    MK.styleSet(l, 'margin-left', pos === 'after' ? `${gap}px` : null);
    MK.styleSet(l, 'margin-right', pos === 'before' ? `${gap}px` : null);
  }
  function setUnit(el, text, live) {
    const line = part(el, 'line') || part(el, 'mid');
    let u = part(el, 'unit');
    const style = u ? u.getAttribute('style') : `font:300 ${Math.round(valueSize(el) * (part(el, 'line') ? 0.53 : 0.27))}px ${F}; line-height:1; color:${DIM}` +
      (part(el, 'mid') ? `; margin-top:${Math.round(valueSize(el) * 0.09)}px` : '');
    if (u) u.remove();
    if (!live && !text) return;
    u = MK.toEl(unitHtml(live ? { sensor: 'TEMP_UNIT', sample: '°C' } : text, style));
    // in a line, right after the value (before a label after it)
    const v = part(el, 'value');
    v.after(u);
  }
  const valueSize = el => { const v = part(el, 'value'); return v ? px(v, 'font-size') || +((MK.styleGet(v, 'font') || '').match(/([\d.]+)px/)?.[1] || 72) : 72; };

  // ---------- Gauge ----------
  // o: { left, size, sensor, sample, pct, max, warn, on, grad, unit, label, thick, inner: { sensor, sample, pct, max, on, label } }
  function arcHtml(p, o, thick, col, grad) {
    return `<div data-el-part="${p}" data-lc="arc" data-sensor="${o.sensor}"${o.max ? ` data-max="${o.max}"` : ''} data-start="226.8" data-sweep="270" data-thickness="${thick}" data-round data-on="${col}"${grad ? ` data-gradient="${grad}"` : ''} data-off="${dim(col)}"${warnAttrs(o)} data-sample="${o.pct ?? o.sample}" style="position:absolute; left:0px; top:0px; width:0px; height:0px"></div>`;
  }
  function midHtml(S, o) {
    const fs = o.font || Math.round(S * 0.29);
    return `<div data-el-part="mid" style="position:absolute; left:0px; top:0px; width:${S}px; display:flex; justify-content:center; align-items:flex-start">` +
      `<span data-el-part="value" data-lc="text" data-sensor="${o.sensor}"${warnAttrs(o)} style="font:300 ${fs}px ${F}; line-height:1; color:${WHITE}">${esc(o.sample)}</span>` +
      unitHtml(o.unit, `font:300 ${Math.round(fs * 0.27)}px ${F}; line-height:1; color:${DIM}; margin-top:${Math.round(fs * 0.09)}px`) + `</div>`;
  }
  const capSize = S => Math.round(18 + S * 0.02);
  const labelHtml = (p, S, text, col) => `<div data-el-part="${p}" style="position:absolute; left:0px; top:0px; width:${S}px; text-align:center; ` +
    `${CAP.replace(/26px/, `${capSize(S)}px`)}${col ? `; color:${col}` : ''}">${esc(text)}</div>`;
  function gauge(o) {
    const S = o.size || 300, col = o.on || '#3DE0FF';
    const el = MK.toEl(`<div data-el="gauge" style="position:absolute; left:${o.left ?? 100}px; top:0px; width:${S}px; height:${S}px"></div>`);
    el.innerHTML = arcHtml('outer', o, o.thick || Math.round(S * (o.inner ? 0.058 : 0.073)), col, o.grad) + midHtml(S, o) +
      (o.label ? labelHtml('label', S, o.label) : '');
    if (!o.label) el.setAttribute('data-el-label', 'Label');
    el.setAttribute('data-el-inner', JSON.stringify({ sensor: o.inner?.sensor || 'CPULOAD', label: o.inner?.label || 'Load' }));
    if (o.inner) setInner(el, true, o.inner);
    layout(el);
    return el.outerHTML;
  }
  // the parts placed for the gauge's size, with or without the second ring
  function layout(el) {
    const S = px(el, 'width') || 300, inner = part(el, 'inner');
    const box = (x, l, w) => { MK.styleSet(x, 'left', `${l}px`); MK.styleSet(x, 'top', `${l}px`); MK.styleSet(x, 'width', `${w}px`); MK.styleSet(x, 'height', `${w}px`); };
    box(part(el, 'outer'), 0, S);
    if (inner) { const i = Math.round(S * 0.135); box(inner, i, S - 2 * i); }
    const top = (p, f) => { const x = part(el, p); if (x) { MK.styleSet(x, 'top', `${Math.round(S * f)}px`); MK.styleSet(x, 'width', `${S}px`); } };
    top('mid', inner ? 0.327 : 0.333);
    top('label', inner ? 0.654 : 0.85);
    top('label2', 0.885);
  }
  const keep = el => { try { return JSON.parse(el.getAttribute('data-el-inner') || '{}'); } catch (e) { return {}; } };
  function setInner(el, on, o) {
    const S = px(el, 'width') || 300;
    const old = part(el, 'inner'), oldL = part(el, 'label2');
    if (!on) {
      if (old) el.setAttribute('data-el-inner', JSON.stringify({ sensor: old.dataset.sensor, label: oldL ? oldL.textContent : keep(el).label, on: old.dataset.on }));
      old?.remove(); oldL?.remove();
      layout(el);
      return;
    }
    if (old) return;
    const k = Object.assign({ sensor: 'CPULOAD', label: 'Load', on: LOAD }, keep(el), o || {});
    const arc = MK.toEl(arcHtml('inner', { sensor: k.sensor, sample: k.sample ?? 40, pct: k.pct, max: k.max }, Math.max(6, Math.round(S * 0.023)), k.on || LOAD));
    part(el, 'outer').after(arc);
    if (k.label) el.appendChild(MK.toEl(labelHtml('label2', S, k.label, k.on || LOAD)));
    layout(el);
  }
  function setGaugeLabel(el, p, on, text) {
    let l = part(el, p);
    const attr = p === 'label' ? 'data-el-label' : null;
    if (!on) {
      if (l) { if (attr) el.setAttribute(attr, l.textContent); else el.setAttribute('data-el-inner', JSON.stringify(Object.assign(keep(el), { label: l.textContent }))); l.remove(); }
      return;
    }
    const S = px(el, 'width') || 300;
    if (!l) {
      const t = text ?? (attr ? el.getAttribute(attr) : keep(el).label) ?? 'Label';
      l = MK.toEl(labelHtml(p, S, t || 'Label', p === 'label2' ? (part(el, 'inner')?.dataset.on || LOAD) : null));
      if (p === 'label') { const l2 = part(el, 'label2'); l2 ? el.insertBefore(l, l2) : el.appendChild(l); } else el.appendChild(l);
      if (attr) el.removeAttribute(attr);
    } else if (text !== undefined) l.textContent = text;
    layout(el);
  }
  function setMid(el, on) {
    const m = part(el, 'mid');
    if (!on) { m?.remove(); return; }
    if (m) return;
    const o = part(el, 'outer'), S = px(el, 'width') || 300, sen = o.dataset.sensor || '';
    const html = midHtml(S, { sensor: sen, sample: o.dataset.sample || '40', unit: TEMPS.test(sen) ? { sensor: 'TEMP_UNIT', sample: '°C' } : '%' });
    const after = part(el, 'inner') || o;
    after.after(MK.toEl(html));
    layout(el);
  }

  return { POS, CAP, value, labelOf, setLabel, setUnit, gauge, layout, setInner, setGaugeLabel, setMid, part, TEMPS };
})();
