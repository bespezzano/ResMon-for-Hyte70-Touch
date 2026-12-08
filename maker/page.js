/* page.js: reads a ResMon design (screens/*.html) into panels and writes it back.

   A design is flat: <div id="stage"> holds the panel boxes (class "panel") and, beside them, everything drawn on
   top, placed by absolute position. Here each of those pieces (a "block") belongs to the panel it starts in (the line
   between two panels is the middle of their gap, the same rule lc-live.js uses for taller screens), and keeps its
   place relative to that panel's top. So panels can be reordered, resized and moved between pages, and their
   contents go with them. Pieces that aren't absolutely placed stay at the end of the page, untouched. */
'use strict';

const MK = {};
(function () {
  let uid = 0;
  const id = () => String(++uid);
  MK.newId = id;

  // ---------- an element from an HTML string, and back ----------
  function toEl(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  MK.toEl = toEl;

  // ---------- inline style, edited property by property (keeps the rest as written) ----------
  function styleList(el) {
    return (el.getAttribute('style') || '').split(';').map(s => s.trim()).filter(Boolean).map(s => {
      const i = s.indexOf(':');
      return [s.slice(0, i).trim().toLowerCase(), s.slice(i + 1).trim()];
    });
  }
  function styleGet(el, p) {
    const e = styleList(el).find(([k]) => k === p);
    return e ? e[1] : null;
  }
  function styleSet(el, p, v) {
    const l = styleList(el);
    const i = l.findIndex(([k]) => k === p);
    if (v === null || v === undefined || v === '') { if (i >= 0) l.splice(i, 1); }
    else if (i >= 0) l[i][1] = v;
    else l.push([p, v]);
    if (l.length) el.setAttribute('style', l.map(([k, x]) => `${k}:${x}`).join('; '));
    else el.removeAttribute('style');
  }
  MK.styleGet = styleGet;
  MK.styleSet = styleSet;
  const px = v => (v === null || v === undefined || isNaN(parseFloat(v)) ? null : parseFloat(v));
  MK.px = px;

  // ---------- reading a design ----------
  // where the pieces really are (some get their top from a class): the page drawn without its scripts
  function measure(html) {
    return new Promise(resolve => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed; left:-5000px; top:0; width:1100px; height:3840px; visibility:hidden';
      f.onload = () => {
        const doc = f.contentDocument, out = {};
        doc.querySelectorAll('[data-mk]').forEach(el => {
          const cs = doc.defaultView.getComputedStyle(el);
          out[el.dataset.mk] = { abs: cs.position === 'absolute', top: parseFloat(cs.top), left: parseFloat(cs.left),
                                 h: el.offsetHeight, w: el.offsetWidth, ch: parseFloat(cs.height) };
        });
        f.remove();
        resolve(out);
      };
      f.srcdoc = withBase(html.replace(/<script\b[\s\S]*?<\/script>/gi, ''));
      document.body.appendChild(f);
    });
  }
  // the design's own links (../lc-live.js, ../game-art/...) work from screens/
  function withBase(html) {
    return html.replace(/<head>/i, '<head><base href="/screens/">');
  }
  MK.withBase = withBase;

  function bannerName(comments) {
    for (const c of comments) {
      const m = c.match(/^<!--\s*=+\s*(.+?)\s*=+\s*-->$/s);
      if (m) return m[1];
    }
    return null;
  }

  MK.parse = async function (text, file) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const stage = doc.getElementById('stage');
    if (!stage) throw new Error(`${file}: no <div id="stage">`);
    const si = text.indexOf('<div id="stage"');
    const se = text.indexOf('>', si) + 1;
    const ei = text.lastIndexOf('</div>');
    const page = {
      file, name: file.replace(/\.html$/, ''),
      pre: text.slice(0, se), post: text.slice(ei),
      css: (doc.querySelector('style') || { textContent: '' }).textContent,
      panels: [], free: [],
    };
    // the stage's children, each with the comments just before it
    const items = [];
    let comments = [];
    let n = 0;
    stage.childNodes.forEach(node => {
      if (node.nodeType === 8) comments.push(`<!--${node.data}-->`);
      else if (node.nodeType === 1) {
        node.setAttribute('data-mk', String(n));
        items.push({ el: node, comments, k: String(n++) });
        comments = [];
      }
    });
    const trailing = comments;
    const geo = await measure(page.pre.replace(/<style>[\s\S]*?<\/style>/, `<style>${page.css}</style>`) +
      stage.innerHTML + page.post);
    items.forEach(it => it.el.removeAttribute('data-mk'));

    const panels = items.filter(it => it.el.classList.contains('panel') && geo[it.k].abs)
      .map(it => ({ it, top: geo[it.k].top, height: px(styleGet(it.el, 'height')) ?? geo[it.k].ch, out: geo[it.k].h,
                    left: geo[it.k].left, w: geo[it.k].w }))
      .sort((a, b) => a.top - b.top || a.left - b.left);
    // rows: half-width panels side by side (overlapping in height) share one; the line between two rows is the
    // middle of their gap, and within a row a piece goes to the panel it starts in from left to right
    const rows = [];
    panels.forEach((p, i) => {
      const r = rows[rows.length - 1];
      if (r && p.top < r.end) { r.list.push(i); r.end = Math.max(r.end, p.top + p.out); }
      else rows.push({ top: p.top, end: p.top + p.out, list: [i] });
    });
    const bounds = rows.slice(1).map((r, i) => (rows[i].end + r.top) / 2);
    const panelAt = g => {
      const list = rows[bounds.filter(b => g.top >= b).length].list;
      if (list.length === 1) return list[0];
      const x = isNaN(g.left) ? 0 : g.left;
      const hit = list.find(i => x >= panels[i].left - 1 && x < panels[i].left + panels[i].w);
      if (hit !== undefined) return hit;
      const dist = i => Math.abs(x - (panels[i].left + panels[i].w / 2));
      return list.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    };
    // gap: from the bottom of the row above; a panel beside the one before (in the same row): from the row's top
    let rowTop = 0, rowEnd = 0;
    page.panels = panels.map((p, i) => {
      const name = bannerName(p.it.comments);
      const beside = rows.some(r => r.list.indexOf(i) > 0);
      const panel = {
        id: id(), name: name || '', html: p.it.el.outerHTML, height: p.height,
        gap: beside ? p.top - rowTop : p.top - rowEnd, beside,
        notes: p.it.comments.filter(c => !bannerName([c])), blocks: [],
      };
      if (beside) rowEnd = Math.max(rowEnd, p.top + p.height);
      else { rowTop = p.top; rowEnd = p.top + p.height; }
      return panel;
    });
    // an expandable panel's drawer (<div data-group data-show="expand"> after the panels): its box and elements,
    // placed from the box's top, which sits gap below the bottom of the panel it opens from
    const drawerFor = it => {
      const el = it.el;
      if (!el.matches('[data-group][data-show="expand"]')) return null;
      const i = panels.findIndex(p => p.it.el.getAttribute('data-expands') === el.dataset.group);
      if (i < 0) return null;
      const kids = [];
      let cm = [];
      el.childNodes.forEach(nd => {
        if (nd.nodeType === 8) cm.push(`<!--${nd.data}-->`);
        else if (nd.nodeType === 1) { kids.push({ el: nd, comments: cm }); cm = []; }
      });
      const bi = kids.findIndex(k => k.el.classList.contains('panel'));
      if (bi < 0) return null;
      const box = kids[bi].el, bt = px(styleGet(box, 'top')) ?? 0;
      const p = panels[i];
      const d = {
        id: id(), group: el.dataset.group, name: 'Expanded', comments: it.comments, html: box.outerHTML,
        height: px(styleGet(box, 'height')) ?? 300, gap: bt - (p.top + p.height), blocks: [],
      };
      kids.forEach((k, j) => {
        if (j === bi) return;
        d.blocks.push({ id: id(), html: k.el.outerHTML, comments: k.comments, rel: (px(styleGet(k.el, 'top')) ?? bt) - bt });
      });
      return { i, d };
    };
    for (const it of items) {
      if (panels.some(p => p.it === it)) continue;
      const dr = drawerFor(it);
      if (dr) { page.panels[dr.i].drawer = dr.d; continue; }
      const g = geo[it.k];
      if (!page.panels.length || !g.abs || isNaN(g.top)) {
        page.free.push({ id: id(), html: it.el.outerHTML, comments: it.comments });
        continue;
      }
      const i = panelAt(g);
      // before: written ahead of its panel's box, as in the source, so it stays under it (e.g. the music cover)
      page.panels[i].blocks.push({ id: id(), html: it.el.outerHTML, comments: it.comments, rel: g.top - panels[i].top,
                                   before: +it.k < +panels[i].it.k });
    }
    page.trailing = trailing;
    // a panel without a banner comment: named after its title label
    page.panels.forEach((p, i) => {
      if (p.name) return;
      for (const b of p.blocks) {
        const el = toEl(b.html);
        const lab = el.matches('[data-lc="label"]') ? el : el.querySelector('[data-lc="label"]');
        if (lab && lab.textContent.trim()) { p.name = lab.textContent.trim(); return; }
      }
      p.name = `Panel ${i + 1}`;
    });
    return page;
  };

  // ---------- writing a design ----------
  // mark: data-mk ids for the editor's preview (p<id> on panels, b<id> on blocks)
  MK.write = function (page, mark) {
    const out = [], late = [], tops = MK.tops(page);
    let y = 0;
    for (const [i, p] of page.panels.entries()) {
      const top = tops[i];
      out.push('', `  <!-- ================= ${p.name.toUpperCase().replace(/-->/g, '')} ================= -->`);
      p.notes.forEach(c => out.push('  ' + c));
      const pe = toEl(p.html);
      styleSet(pe, 'top', `${top}px`);
      styleSet(pe, 'height', `${Math.round(p.height)}px`);
      if (mark) pe.setAttribute('data-mk', 'p' + p.id);
      const block = b => {
        b.comments.forEach(c => out.push('  ' + c));
        const be = toEl(b.html);
        styleSet(be, 'top', `${Math.round(top + b.rel)}px`);
        if (mark) be.setAttribute('data-mk', 'b' + b.id);
        out.push('  ' + be.outerHTML);
      };
      p.blocks.filter(b => b.before).forEach(block);
      out.push('  ' + pe.outerHTML);
      p.blocks.filter(b => !b.before).forEach(block);
      y = top + p.height;
      // its drawer: written after all the panels (so it's drawn over the ones below), from where this one ends
      if (p.drawer) late.push([p.drawer, y]);
    }
    for (const [d, end] of late) {
      const dt = Math.round(end + d.gap);
      out.push('');
      if (d.comments && d.comments.length) d.comments.forEach(c => out.push('  ' + c));
      else out.push('  <!-- the expanded part of the panel above: opens on a tap on it (data-expands), over the panels below -->');
      // data-open (the maker's preview only): shown without a tap, to edit it
      out.push(`  <div data-group="${d.group}" data-show="expand"${mark && d.open ? ' data-open' : ''}>`);
      const de = toEl(d.html);
      styleSet(de, 'top', `${dt}px`);
      styleSet(de, 'height', `${Math.round(d.height)}px`);
      if (mark) de.setAttribute('data-mk', 'p' + d.id);
      out.push('  ' + de.outerHTML);
      for (const b of d.blocks) {
        b.comments.forEach(c => out.push('  ' + c));
        const be = toEl(b.html);
        styleSet(be, 'top', `${Math.round(dt + b.rel)}px`);
        if (mark) be.setAttribute('data-mk', 'b' + b.id);
        out.push('  ' + be.outerHTML);
      }
      out.push('  </div>');
    }
    if (page.free.length) out.push('');
    for (const b of page.free) {
      b.comments.forEach(c => out.push('  ' + c));
      const be = toEl(b.html);
      if (mark) be.setAttribute('data-mk', 'b' + b.id);
      out.push('  ' + be.outerHTML);
    }
    (page.trailing || []).forEach(c => out.push('  ' + c));
    const pre = page.pre.replace(/<style>[\s\S]*?<\/style>/, () => `<style>${page.css}</style>`);
    return pre + out.join('\n') + '\n' + page.post;
  };

  // where each panel starts (design px)
  // (a panel beside the one before starts gap below that row's top; the next row starts gap below the row's
  // lowest bottom)
  MK.tops = function (page) {
    let rowTop = 0, rowEnd = 0;
    return page.panels.map((p, i) => {
      const t = Math.round((p.beside && i ? rowTop : rowEnd) + p.gap);
      if (p.beside && i) rowEnd = Math.max(rowEnd, t + p.height);
      else { rowTop = t; rowEnd = t + p.height; }
      return t;
    });
  };

  // ---------- styles ----------
  function rules(css) {
    const sh = new CSSStyleSheet();
    try { sh.replaceSync(css); } catch (e) { return []; }
    return [...sh.cssRules].filter(r => r.selectorText).map(r => ({ sel: r.selectorText, text: r.style.cssText }));
  }
  MK.rules = rules;
  const esc = c => c.replace(/[^\w-]/g, m => '\\' + m);
  const mentions = (sel, c) => new RegExp(`\\.${esc(c)}(?![\\w-])`).test(sel);

  // the accent colours a page defines: .cyan { --acc:#3DE0FF }
  MK.accents = function (css) {
    return rules(css).filter(r => /^\.[\w-]+$/.test(r.sel) && /--acc\s*:/.test(r.text))
      .map(r => ({ name: r.sel.slice(1), color: (r.text.match(/--acc\s*:\s*([^;]+)/) || [])[1]?.trim() }));
  };

  function classesOf(htmls) {
    const set = new Set();
    for (const h of htmls) {
      const el = toEl(h);
      [el, ...el.querySelectorAll('[class]')].forEach(e => e.classList.forEach(c => set.add(c)));
    }
    return set;
  }
  function renameClasses(html, map) {
    const el = toEl(html);
    [el, ...el.querySelectorAll('[class]')].forEach(e => {
      for (const [a, b] of Object.entries(map)) if (e.classList.contains(a)) e.classList.replace(a, b);
    });
    return el.outerHTML;
  }

  /* A panel from another design, made to look the same on this one: the source design's rules for the classes it
     uses come with it; where this design styles one of those classes differently, the panel's copy is renamed
     (stat -> stat-home) so neither page changes. The panel box itself always takes this page's .panel look. */
  MK.importPanel = function (target, src, panel) {
    const p = JSON.parse(JSON.stringify(panel));
    p.id = id();
    p.blocks.forEach(b => { b.id = id(); });
    if (src === target) return p;
    const S = rules(src.css), T = rules(target.css);
    const sig = l => l.map(r => r.sel + '{' + r.text + '}').sort().join('\n');
    const used = classesOf([p.html, ...p.blocks.map(b => b.html)]);
    used.delete('panel');
    const rename = {}, take = new Set();
    for (const c of used) {
      const s = S.filter(r => mentions(r.sel, c)), t = T.filter(r => mentions(r.sel, c));
      if ((!s.length && !t.length) || sig(s) === sig(t)) continue;
      if (t.length) rename[c] = `${c}-${src.name}`;
      take.add(c);
    }
    const tset = new Set(T.map(r => r.sel + '{' + r.text + '}'));
    const add = [];
    for (const r of S) {
      if (![...take].some(c => mentions(r.sel, c)) || /(^|[\s,])(html|body)\b|#stage/.test(r.sel)) continue;
      let sel = r.sel;
      for (const [a, b] of Object.entries(rename)) sel = sel.replace(new RegExp(`\\.${esc(a)}(?![\\w-])`, 'g'), '.' + b);
      const line = `${sel} { ${r.text} }`;
      if (!tset.has(sel + '{' + r.text + '}') && !target.css.includes(line)) add.push('  ' + line);
    }
    // rules without a class (e.g. [data-lines="2"] { white-space:normal }) that something in the panel needs
    const els = [p.html, ...p.blocks.map(b => b.html)].flatMap(x => { const e = toEl(x); return [e, ...e.querySelectorAll('*')]; });
    for (const r of S) {
      if (r.sel.includes('.') || /(^|[\s,])(html|body)\b|#stage/.test(r.sel) || tset.has(r.sel + '{' + r.text + '}')) continue;
      let hit = false;
      try { hit = els.some(e => e.matches(r.sel)); } catch (e) { /* a selector matches() can't take */ }
      if (hit) add.push(`  ${r.sel} { ${r.text} }`);
    }
    if (add.length) target.css = target.css.replace(/\s*$/, '') + `\n\n  /* from ${src.file} */\n` + add.join('\n') + '\n';
    if (Object.keys(rename).length) {
      p.html = renameClasses(p.html, rename);
      p.blocks.forEach(b => { b.html = renameClasses(b.html, rename); });
    }
    // scripts the source design loads that this one doesn't (e.g. ../wx-icons.js for weather icons)
    const srcs = [...src.post.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
    for (const s of srcs) MK.ensureScript(target, s);
    return p;
  };

  // a script the design has to load (before lc-live.js), added once
  MK.ensureScript = function (page, s) {
    if (page.post.includes(`src="${s}"`)) return;
    page.post = page.post.replace(/<script src="\.\.\/lc-live\.js"><\/script>/, m => `<script src="${s}"></script>\n${m}`);
  };
})();
