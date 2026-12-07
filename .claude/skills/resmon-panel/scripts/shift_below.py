"""Move everything on a ResMon design that starts at or below a line down (or up), to make room for a panel.

    python shift_below.py <design.html> <Y> <D>        e.g.  shift_below.py screens/home.html 1660 460

Every piece placed on the stage (a panel box or anything beside it, and the pieces inside a data-group wrapper,
which also use page coordinates) whose inline `top:` is >= Y gets D px added. Nested elements keep their
positions (they're relative to their parent). Pieces whose top comes from a CSS class rather than an inline
style can't be moved this way: they're listed so you can deal with them by hand. Writes the file in place and
prints what moved.
"""
import re
import sys
from html.parser import HTMLParser

VOID = {"br", "img", "input", "meta", "link", "hr", "source", "wbr"}
TOP = re.compile(r"((?:^|;)\s*top\s*:\s*)(-?[\d.]+)(px)")


class Pieces(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.stack = None       # open tags inside #stage: [is_group_wrapper]
        self.found = []         # (line, col, tag text, has inline top)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if self.stack is None:
            if a.get("id") == "stage":
                self.stack = []
            return
        # page-coordinate level: the stage itself, or a data-group wrapper that sits right on it
        top_level = not self.stack or (len(self.stack) == 1 and self.stack[0])
        if top_level:
            self.found.append((*self.getpos(), self.get_starttag_text()))
        if tag not in VOID:
            self.stack.append(not self.stack and "data-group" in a)

    def handle_startendtag(self, tag, attrs):
        if self.stack is not None and (not self.stack or (len(self.stack) == 1 and self.stack[0])):
            self.found.append((*self.getpos(), self.get_starttag_text()))

    def handle_endtag(self, tag):
        if self.stack is None:
            return
        if not self.stack:
            self.stack = None
            return
        self.stack.pop()


def main():
    path, y, d = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    raw = open(path, encoding="utf-8", newline="").read()
    p = Pieces()
    p.feed(raw)
    starts = [0] + [m.end() for m in re.finditer(r"\n", raw)]
    edits, unmovable = [], []
    for line, col, tag in p.found:
        off = starts[line - 1] + col
        sm = re.search(r'style\s*=\s*"([^"]*)"', tag)
        tm = TOP.search(sm.group(1)) if sm else None
        if not tm:
            if 'data-group' not in tag:
                unmovable.append((line, tag[:90]))
            continue
        top = float(tm.group(2))
        if top < y:
            continue
        new = top + d
        val = str(int(new)) if new == int(new) else f"{new:g}"
        s0 = off + sm.start(1) + tm.start(2)
        edits.append((s0, s0 + len(tm.group(2)), val, line, top))
    for s0, s1, val, line, top in sorted(edits, reverse=True):
        raw = raw[:s0] + val + raw[s1:]
    open(path, "w", encoding="utf-8", newline="").write(raw)
    print(f"Moved {len(edits)} pieces at or below y {y:g} by {d:+g} px.")
    if unmovable:
        print("No inline top (placed by a CSS class or not absolutely positioned) - check these by hand:")
        for line, t in unmovable:
            print(f"  line {line}: {t}")


if __name__ == "__main__":
    main()
