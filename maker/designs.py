"""Designs: named snapshots of the whole page setup, for the panel maker (serve.py).

A Design is designs\\<name>.json: every page design in screens\\ (each file with id="stage", shown or hidden), the
swipe order and start page (pages.txt), and the pages the auto-switch opens (autoswitch.json "page" and "music.page").
Loading one puts all of that back; the setup it replaces is saved first as the Design "before-loading-<name>", and
every page it overwrites or removes goes to maker\\backups\\. Personal settings (settings.inc, ha-tiles.ini, weather and
Claude data) are not part of a Design.

Every function takes root, the ResMon folder, and raises ValueError with a message for a bad name or file.
"""
import json
import os
import re
import shutil
import time

NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$")
FORMAT, VERSION = "resmon-design", 1
KEEP = "settings.html"          # the settings page: a load never removes it


def _p(root, *parts):
    return os.path.join(root, *parts)


def _read(path, newline=None):
    with open(path, encoding="utf-8", newline=newline) as f:
        return f.read()


def _stamp():
    return time.strftime("%Y%m%d-%H%M%S")


def _check_name(name):
    if not isinstance(name, str) or not NAME.match(name):
        raise ValueError("use letters, numbers, - and _ for the name (up to 41)")


def _is_page_file(f):
    return isinstance(f, str) and f.endswith(".html") and bool(NAME.match(f[:-5]))


# ---------- pages.txt (the swipe order and the start page) ----------
def read_order(root):
    pages, default = [], None
    path = _p(root, "pages.txt")
    if os.path.exists(path):
        for line in _read(path).splitlines():
            s = line.strip()
            if not s or s.startswith("#"):
                continue
            m = re.match(r"^default\s*=\s*(.+)$", s)
            if m:
                default = m.group(1).strip()
            else:
                pages.append(s)
    return pages, default


def write_order(root, pages, default):
    path = _p(root, "pages.txt")
    head = []
    if os.path.exists(path):
        head = [l for l in _read(path).splitlines() if l.startswith("#")]
    lines = head + ([f"default={default}"] if default else []) + pages
    with open(path, "w", encoding="utf-8", newline="\r\n") as f:
        f.write("\n".join(lines) + "\n")


# ---------- the page designs in screens\ ----------
def _page_files(root):
    """{file: html} for every page design in screens\\ (files with id="stage")."""
    out, d = {}, _p(root, "screens")
    for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if _is_page_file(f):
            txt = _read(os.path.join(d, f), "")
            if 'id="stage"' in txt:
                out[f] = txt
    return out


# ---------- autoswitch.json: only the two page values ----------
def _autoswitch_spans(txt):
    """(game, music): the (start, end) of each "page" value's JSON string in the text, or None."""
    m = re.search(r'"music"\s*:\s*\{', txt)
    pat = re.compile(r'"page"\s*:\s*("(?:[^"\\]|\\.)*")')
    game = next((x.span(1) for x in pat.finditer(txt) if not m or x.start() < m.start()), None)
    music = None
    if m:
        x = pat.search(txt, m.end())
        music = x.span(1) if x else None
    return game, music


def _read_autoswitch(root):
    try:
        a = json.loads(_read(_p(root, "autoswitch.json")))
    except (OSError, ValueError):
        return {"game": None, "music": None}
    music = a.get("music") if isinstance(a.get("music"), dict) else {}
    g, mu = a.get("page"), music.get("page")
    return {"game": g if isinstance(g, str) else None, "music": mu if isinstance(mu, str) else None}


def _write_autoswitch(root, want):
    path = _p(root, "autoswitch.json")
    if not os.path.exists(path):
        return
    txt = orig = _read(path, "")
    spans = dict(zip(("game", "music"), _autoswitch_spans(txt)))
    # from the end, so the earlier span stays where it was
    for k in sorted(spans, key=lambda k: -(spans[k] or (0, 0))[0]):
        v, sp = want.get(k), spans[k]
        if v is None or sp is None:
            continue
        txt = txt[:sp[0]] + json.dumps(v) + txt[sp[1]:]
    if txt != orig:
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(txt)


# ---------- Designs ----------
def snapshot(root):
    pages, default = read_order(root)
    return {"format": FORMAT, "version": VERSION, "name": None, "saved": None, "pages": pages, "default": default,
            "autoswitch": _read_autoswitch(root), "files": _page_files(root)}


def _summary(d):
    return {"name": d["name"], "saved": d["saved"], "pages": len(d["files"]), "shown": len(d["pages"])}


def save_design(root, name):
    _check_name(name)
    d = snapshot(root)
    d["name"], d["saved"] = name, time.strftime("%Y-%m-%dT%H:%M:%S")
    os.makedirs(_p(root, "designs"), exist_ok=True)
    dst = _p(root, "designs", name + ".json")
    with open(dst + ".tmp", "w", encoding="utf-8", newline="\n") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(dst + ".tmp", dst)
    return _summary(d)


def _validate(d):
    if not isinstance(d, dict) or d.get("format") != FORMAT or d.get("version") != VERSION:
        raise ValueError("not a ResMon Design file")
    files, pages, default = d.get("files"), d.get("pages"), d.get("default")
    if not isinstance(files, dict) or not files:
        raise ValueError("the Design has no pages")
    for f, html in files.items():
        if not _is_page_file(f):
            raise ValueError(f"bad page name in the Design: {f!r}")
        if not isinstance(html, str) or 'id="stage"' not in html:
            raise ValueError(f"{f} in the Design isn't a page design")
    if not isinstance(pages, list) or len(set(pages)) != len(pages) or any(p not in files for p in pages):
        raise ValueError("the Design's swipe order names pages it doesn't have")
    if default is not None and not isinstance(default, str):
        raise ValueError("the Design's start page is wrong")
    a = d.get("autoswitch") or {}
    if not isinstance(a, dict) or any(v is not None and not _is_page_file(v) for v in a.values()):
        raise ValueError("the Design's auto-switch pages are wrong")


def _read_design(root, name):
    _check_name(name)
    path = _p(root, "designs", name + ".json")
    if not os.path.isfile(path):
        raise ValueError(f'no Design called "{name}"')
    try:
        d = json.loads(_read(path))
    except ValueError:
        raise ValueError(f'the Design "{name}" is damaged (not valid JSON)')
    _validate(d)
    return d


def list_designs(root):
    out = []
    folder = _p(root, "designs")
    for f in os.listdir(folder) if os.path.isdir(folder) else []:
        if not f.endswith(".json") or not NAME.match(f[:-5]):
            continue
        try:
            d = _read_design(root, f[:-5])
        except ValueError:
            continue
        s = _summary(dict(d, name=f[:-5]))
        s["_t"] = (d.get("saved") or "", os.path.getmtime(os.path.join(folder, f)))
        out.append(s)
    out.sort(key=lambda s: s["_t"], reverse=True)
    for s in out:
        del s["_t"]
    return out


def load_design(root, name, backup=True):
    d = _read_design(root, name)           # checked before anything changes
    if backup:
        save_design(root, f"before-loading-{name}"[:41])
    screens, backups, ts = _p(root, "screens"), _p(root, "maker", "backups"), _stamp()
    current = _page_files(root)
    os.makedirs(screens, exist_ok=True)
    for f, html in d["files"].items():
        if current.get(f) == html:
            continue
        if f in current:
            os.makedirs(backups, exist_ok=True)
            shutil.copy2(os.path.join(screens, f), os.path.join(backups, f"{f[:-5]}-{ts}.html"))
        with open(os.path.join(screens, f), "w", encoding="utf-8", newline="") as fh:
            fh.write(html)
    for f in current:
        if f not in d["files"] and f != KEEP:
            os.makedirs(backups, exist_ok=True)
            shutil.move(os.path.join(screens, f), os.path.join(backups, f"{f[:-5]}-deleted-{ts}.html"))
    pages = d["pages"]
    default = d["default"] if d["default"] in pages else (pages[0] if pages else None)
    write_order(root, pages, default)
    _write_autoswitch(root, d.get("autoswitch") or {})
    return {"default": default, "pages": pages}


def delete_design(root, name):
    _check_name(name)
    src = _p(root, "designs", name + ".json")
    if not os.path.isfile(src):
        raise ValueError(f'no Design called "{name}"')
    backups = _p(root, "maker", "backups")
    os.makedirs(backups, exist_ok=True)
    kept = os.path.join(backups, f"design-{name}-deleted-{_stamp()}.json")
    shutil.move(src, kept)
    return os.path.relpath(kept, root)
