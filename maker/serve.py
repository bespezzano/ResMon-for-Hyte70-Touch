"""ResMon panel maker: a local editor for the page designs in screens\\.

    python maker\\serve.py            (then use the browser tab it opens; Ctrl+C here to stop)

Serves the ResMon folder on http://127.0.0.1:8766 (this PC only) and does what a browser page can't:
  GET  /api/pages      the designs in screens\\ and the swipe order in pages.txt
  POST /api/save       {name, html}: writes screens\\<name>.html (the old version goes to maker\\backups\\ first)
  POST /api/library    {html}: writes maker\\library.html, the saved ready-made panels (old version to maker\\backups\\)
  POST /api/order      {pages, default}: rewrites the page list in pages.txt, keeping its comments
  POST /api/delete     {file}: moves screens\\<file> to maker\\backups\\ and takes it out of pages.txt
  POST /api/install    runs install-skin.ps1 and returns its output
  GET  /api/designs        the saved Designs (designs\\<name>.json: snapshots of every page, the order and start page)
  POST /api/design/save    {name}: saves the current setup as a Design
  POST /api/design/load    {name}: puts a Design back (the current setup is saved first as "before-loading-<name>")
  POST /api/design/delete  {name}: moves a Design to maker\\backups\\
  A Design is exported by downloading /designs/<name>.json.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import designs  # noqa: E402   (Designs: maker\\designs.py)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCREENS = os.path.join(ROOT, "screens")
PAGES_TXT = os.path.join(ROOT, "pages.txt")
BACKUPS = os.path.join(ROOT, "maker", "backups")
LIBRARY = os.path.join(ROOT, "maker", "library.html")
PORT = 8766
NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$")


def read_order():
    return designs.read_order(ROOT)


def write_order(pages, default):
    designs.write_order(ROOT, pages, default)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, fmt, *args):
        if "/api/" in (str(args[0]) if args else ""):
            sys.stderr.write("%s\n" % (fmt % args))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def reply(self, obj, code=200):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/pages":
            files = []
            for fn in sorted(os.listdir(SCREENS)):
                if fn.endswith(".html"):
                    txt = open(os.path.join(SCREENS, fn), encoding="utf-8").read()
                    if 'id="stage"' in txt:
                        files.append(fn)
            pages, default = read_order()
            return self.reply({"designs": files, "pages": pages, "default": default})
        if self.path.split("?")[0] == "/api/designs":
            return self.reply({"designs": designs.list_designs(ROOT)})
        if self.path in ("/", "/maker"):
            self.send_response(302)
            self.send_header("Location", "/maker/")
            self.end_headers()
            return
        return super().do_GET()

    def do_POST(self):
        # only this page may write: a request from another site carries its own Origin
        origin = self.headers.get("Origin")
        if (origin and origin != f"http://127.0.0.1:{PORT}") or self.headers.get("Host") != f"127.0.0.1:{PORT}":
            return self.reply({"error": "forbidden"}, 403)
        n = int(self.headers.get("Content-Length") or 0)
        try:
            req = json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            return self.reply({"error": "bad json"}, 400)
        path = self.path.split("?")[0]
        if path == "/api/save":
            name, html = req.get("name", ""), req.get("html", "")
            if not NAME.match(name) or 'id="stage"' not in html:
                return self.reply({"error": "bad name or page"}, 400)
            dst = os.path.join(SCREENS, name + ".html")
            if os.path.exists(dst):
                os.makedirs(BACKUPS, exist_ok=True)
                shutil.copy2(dst, os.path.join(BACKUPS, f"{name}-{time.strftime('%Y%m%d-%H%M%S')}.html"))
            with open(dst, "w", encoding="utf-8", newline="\n") as f:
                f.write(html)
            return self.reply({"ok": True, "file": f"screens/{name}.html"})
        if path == "/api/library":
            # the saved (ready-made) panels: a design of its own that no page and no skin build uses
            html = req.get("html", "")
            if 'id="stage"' not in html:
                return self.reply({"error": "bad page"}, 400)
            if os.path.exists(LIBRARY):
                os.makedirs(BACKUPS, exist_ok=True)
                shutil.copy2(LIBRARY, os.path.join(BACKUPS, f"library-{time.strftime('%Y%m%d-%H%M%S')}.html"))
            with open(LIBRARY, "w", encoding="utf-8", newline="\n") as f:
                f.write(html)
            return self.reply({"ok": True, "file": "maker/library.html"})
        if path == "/api/order":
            pages = [p for p in req.get("pages", []) if NAME.match(p.removesuffix(".html"))
                     and os.path.exists(os.path.join(SCREENS, p))]
            default = req.get("default")
            if default not in pages:
                default = None
            write_order(pages, default)
            return self.reply({"ok": True, "pages": pages, "default": default})
        if path == "/api/delete":
            # a page goes to maker\\backups\\ (so it can be put back), and out of the swipe order
            f = req.get("file", "")
            src = os.path.join(SCREENS, f)
            if not f.endswith(".html") or not NAME.match(f[:-5]) or f == "settings.html" or not os.path.isfile(src):
                return self.reply({"error": "no such page"}, 400)
            pages, default = read_order()
            rest = [p for p in pages if p != f]
            if f in pages and not rest:
                return self.reply({"error": "it's the only page in the swipe order"}, 400)
            os.makedirs(BACKUPS, exist_ok=True)
            kept = os.path.join(BACKUPS, f"{f[:-5]}-deleted-{time.strftime('%Y%m%d-%H%M%S')}.html")
            shutil.move(src, kept)
            if f in pages:
                write_order(rest, default if default in rest else rest[0])
            return self.reply({"ok": True, "kept": os.path.relpath(kept, ROOT)})
        if path in ("/api/design/save", "/api/design/load", "/api/design/delete"):
            name = req.get("name", "")
            try:
                if path.endswith("save"):
                    return self.reply({"ok": True, "design": designs.save_design(ROOT, name)})
                if path.endswith("load"):
                    return self.reply({"ok": True, **designs.load_design(ROOT, name)})
                return self.reply({"ok": True, "kept": designs.delete_design(ROOT, name)})
            except ValueError as e:
                return self.reply({"error": str(e)}, 400)
        if path == "/api/install":
            r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
                                os.path.join(ROOT, "install-skin.ps1")], cwd=ROOT, capture_output=True, text=True,
                               encoding="utf-8", errors="replace")
            log = (r.stdout + r.stderr)[-20000:]
            if r.returncode:   # say how it ended, so a failure with no output can still be told apart
                log += f"\ninstall-skin.ps1 exited with code {r.returncode} (0x{r.returncode & 0xFFFFFFFF:08X})"
            return self.reply({"ok": r.returncode == 0, "log": log})
        return self.reply({"error": "not found"}, 404)


if __name__ == "__main__":
    # 8766, or the next free port if another program has it (the write check above follows PORT)
    for PORT in range(PORT, PORT + 10):
        try:
            # no address reuse: on Windows it would let us share a port another program is listening on
            srv = type("Server", (ThreadingHTTPServer,), {"allow_reuse_address": False})(("127.0.0.1", PORT), Handler)
            break
        except OSError:
            continue
    else:
        sys.exit("Panel maker: ports 8766-8775 are all in use")
    url = f"http://127.0.0.1:{PORT}/maker/"
    print(f"Panel maker: {url}  (Ctrl+C to stop)")
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
