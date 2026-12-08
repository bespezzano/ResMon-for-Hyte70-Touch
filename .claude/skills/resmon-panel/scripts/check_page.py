"""Check a ResMon design's panels the way the skin builder will read them, and optionally screenshot it.

    python check_page.py <design.html> [--shot out.png [--crop TOP BOTTOM]]

Prints every panel (top-bottom, gap above), then problems: overlapping panels, a page that runs past y 3700 (the
page dots and input buttons sit at the bottom), live text or meters that sit outside every panel or cross a panel's
edge, and sensor keys no other page uses (check they exist). The geometry comes from lc-live.js in headless Chrome
(?mode=geom), the same call build_skin.py makes, so a page that checks here also loads in the builder.
--shot saves the page as previewed in a browser (sample values, scale 1, 1100 px wide); --crop keeps only that
y range (design px), which is easier to look at than the whole 3840 px page.
"""
import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from html.parser import HTMLParser

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), *[os.pardir] * 4))
sys.path.insert(0, os.path.join(ROOT, "rainmeter"))
import build_skin as B  # noqa: E402  (CHROME: the builder's Chrome path)


def chrome(args):
    """The builder's headless Chrome call, but with a fresh profile each time, so two checks (or a check and a
    build) running at once don't fight over the builder's shared profile and come back empty."""
    prof = tempfile.mkdtemp(prefix="resmon-check-")
    try:
        return subprocess.run([B.CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                               f"--user-data-dir={prof}", "--force-device-scale-factor=1",
                               "--allow-file-access-from-files", "--virtual-time-budget=2500"] + args,
                              capture_output=True, text=True, encoding="utf-8", errors="replace")
    finally:
        shutil.rmtree(prof, ignore_errors=True)

PAGE_END = 3700
BOX = (50, 1000)            # the panel box by default (.panel): left 50, width 1000; half-width ones set their own


class Stage(HTMLParser):
    """The stage's children: panels (with their banner comment's name) and drawer groups."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = None   # depth inside #stage (None: not in it yet)
        self.panels, self.comment, self.drawers = [], None, set()
        self.wrapper = False  # inside a data-group wrapper on the stage (its children use page coordinates)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if self.depth is None:
            if a.get("id") == "stage":
                self.depth = 0
            return
        if tag in ("br", "img", "input", "meta", "link", "hr"):
            return
        self.depth += 1
        if a.get("data-show") == "expand":
            self.drawers.add(a.get("data-group"))
        if self.depth == 1:
            self.wrapper = "data-group" in a and "panel" not in (a.get("class") or "").split()
        level = self.depth == 1 or (self.depth == 2 and self.wrapper)
        if level and "panel" in (a.get("class") or "").split():
            st = a.get("style") or ""
            top = re.search(r"(?:^|;)\s*top\s*:\s*(-?[\d.]+)px", st)
            h = re.search(r"(?:^|;)\s*height\s*:\s*([\d.]+)px", st)
            left = re.search(r"(?:^|;)\s*left\s*:\s*(-?[\d.]+)px", st)
            w = re.search(r"(?:^|;)\s*width\s*:\s*([\d.]+)px", st)
            self.panels.append({"name": self.comment or "(no banner comment)", "top": float(top.group(1)) if top else None,
                                "height": float(h.group(1)) if h else None, "expands": a.get("data-expands"),
                                "left": float(left.group(1)) if left else BOX[0],
                                "width": float(w.group(1)) if w else BOX[1]})
            self.comment = None
        elif level:
            self.comment = None

    def handle_endtag(self, tag):
        if self.depth is None:
            return
        if self.depth == 0:
            self.depth = None
            return
        self.depth -= 1

    def handle_comment(self, data):
        if self.depth == 0:
            m = re.match(r"\s*=+\s*(.+?)\s*=+\s*$", data, re.S)
            if m:
                self.comment = m.group(1)


def known_sensors():
    """Sensor keys the committed pages already use (git HEAD, so the page being edited counts as it was before),
    plus the HWiNFO short keys in sensors.py."""
    import subprocess
    keys = set()
    git = lambda *a: subprocess.run(["git", "-C", ROOT, *a], capture_output=True, text=True, encoding="utf-8").stdout
    for f in git("ls-tree", "--name-only", "HEAD", "screens/").split():
        keys |= set(re.findall(r'data-sensor="([^"]+)"', git("show", f"HEAD:{f}")))
    src = open(os.path.join(ROOT, "rainmeter", "sensors.py"), encoding="utf-8").read()
    keys |= set(re.findall(r'^\s+"([A-Z0-9_]+)":', src, re.M))
    return {k.upper() for k in keys}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("design")
    ap.add_argument("--shot")
    ap.add_argument("--crop", nargs=2, type=int, metavar=("TOP", "BOTTOM"))
    a = ap.parse_args()
    path = os.path.abspath(a.design)
    text = open(path, encoding="utf-8").read()
    url = "file:///" + path.replace("\\", "/")

    out = chrome(["--window-size=1200,4400", "--dump-dom", url + "?mode=geom"]).stdout
    m = re.search(r'<script type="application/json" id="lc-geom">(.*?)</script>', out or "", re.S)
    if not m:
        print("PROBLEM: lc-live.js produced no geometry: the page doesn't load (check the stage, the script tag and "
              "the JavaScript console by opening it in a browser).")
        sys.exit(1)
    g = json.loads(m.group(1))

    st = Stage()
    st.feed(text)
    panels = [p for p in st.panels if p["top"] is not None and p["height"] is not None]
    problems, notes = [], []
    for p in st.panels:
        if p not in panels:
            problems.append(f"panel '{p['name']}' has no inline top/height px: the Panel Maker and these checks can't place it")
    panels.sort(key=lambda p: (p["top"], p["left"]))
    print(f"Panels in {os.path.basename(path)} (design px; the page is {g['width']}x{g['height']}):")
    prev = 0
    side = lambda p: "" if (p["left"], p["width"]) == BOX else f"  x {p['left']:.0f}-{p['left'] + p['width']:.0f}"
    for i, p in enumerate(panels):
        bot = p["top"] + p["height"]
        print(f"  {i + 1}. {p['name'][:48]:48} {p['top']:6.0f}-{bot:6.0f}  gap {p['top'] - prev:5.0f}"
              + side(p) + (f"  (expands: {p['expands']})" if p["expands"] else ""))
        # panels side by side (half-width ones) share their rows; only boxes that cover each other are a problem
        for q in panels[:i]:
            if (p["top"] < q["top"] + q["height"] and q["top"] < p["top"] + p["height"]
                    and p["left"] < q["left"] + q["width"] and q["left"] < p["left"] + p["width"]):
                problems.append(f"'{p['name']}' starts at {p['top']:.0f}, inside '{q['name']}' (ends {q['top'] + q['height']:.0f})")
                break
        prev = max(prev, bot)
    if prev > PAGE_END:
        problems.append(f"the last panel ends at {prev:.0f}: past {PAGE_END}, into the page dots and input buttons")

    # live slots (text runs and meters): inside one panel, within its box
    items = [("text", r.get("sensor") or r.get("text", "")[:20], r) for r in g["runs"] if r.get("live")]
    items += [(mt["kind"], mt["d"].get("sensor") or mt["d"].get("action") or "", mt) for mt in g["meters"]]
    drawers = st.drawers
    for kind, what, r in items:
        if r.get("group") in drawers:
            continue        # drawers overlay the panels below by design
        x, y, w, h = r["x"], r["y"], r["w"], r["h"]
        home = [p for p in panels if p["top"] - 1 <= y < p["top"] + p["height"]]
        # side by side: the one the slot starts in
        home = [p for p in home if p["left"] - 1 <= x < p["left"] + p["width"]] or home
        label = f"{kind} {what} at x {x:.0f}, y {y:.0f} ({w:.0f}x{h:.0f})"
        if kind == "button" and not home:
            continue        # touch areas (e.g. the clock's) may reach past a panel
        if not home and panels and y + h <= panels[0]["top"]:
            notes.append(f"{label} is above the first panel (a page header)")
        elif not home:
            problems.append(f"{label} is outside every panel")
        elif y + h > home[0]["top"] + home[0]["height"] + 1:
            problems.append(f"{label} runs past the bottom of '{home[0]['name']}'")
        elif kind != "button" and (x < home[0]["left"] or x + w > home[0]["left"] + home[0]["width"]):
            lo, hi = home[0]["left"], home[0]["left"] + home[0]["width"]
            problems.append(f"{label} runs past the side of '{home[0]['name']}' ({lo:.0f}-{hi:.0f})")

    used = {s for s in re.findall(r'data-sensor="([^"]+)"', text)}
    known = known_sensors()
    new = sorted(s for s in used if not s.upper().startswith("HW:") and s.upper() not in known)
    print(f"Live slots: {len(g['runs'])} text, {len(g['meters'])} meters.")
    if new:
        print("Sensor keys none of the committed pages use (make sure they exist; HWiNFO values can use HW:<label>): " + ", ".join(new))
    for n in notes:
        print("Note: " + n)
    if problems:
        print("PROBLEMS:")
        for p in problems:
            print("  - " + p)
    else:
        print("No layout problems found.")

    if a.shot:
        shot = os.path.abspath(a.shot)
        chrome(["--window-size=1100,3840", f"--screenshot={shot}", url])
        if a.crop and os.path.exists(shot):
            try:
                from PIL import Image
                im = Image.open(shot)
                t, b = max(0, a.crop[0]), min(im.height, a.crop[1])
                im.crop((0, t, im.width, b)).save(shot)
            except ImportError:
                print("(PIL isn't installed: the screenshot is the whole page)")
        print(f"Screenshot: {shot}" if os.path.exists(shot) else "Screenshot failed")


if __name__ == "__main__":
    main()
