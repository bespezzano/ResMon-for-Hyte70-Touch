"""Tests for maker/designs.py (Designs: saved snapshots of the page setup). Run from the ResMon folder:

    python -I -m unittest maker.test_designs -v
"""
import glob
import json
import os
import shutil
import sys
import tempfile
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import designs  # noqa: E402

PAGE = '<!doctype html><html><body><div id="stage" data-width="1100" data-height="3840">{}</div></body></html>'
AUTOSWITCH = """{
  "enabled": true,
  "page": "gaming.html",
  "enter_seconds": 5,
  "music": {
    "enabled": true,
    "page": "music.html",
    "sites": ["YouTube Music"]
  }
}
"""


class DesignsTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.root, "screens"))
        for f in ("home.html", "music.html", "settings.html"):
            self.write(f"screens/{f}", PAGE.format(f))
        self.write("screens/notes.html", "<p>not a page design</p>")
        self.write("pages.txt", "# comment\ndefault=home.html\nhome.html\nmusic.html\n")
        self.write("autoswitch.json", AUTOSWITCH)

    def tearDown(self):
        shutil.rmtree(self.root)

    def write(self, rel, text):
        with open(os.path.join(self.root, rel), "w", encoding="utf-8", newline="") as f:
            f.write(text)

    def read(self, rel):
        with open(os.path.join(self.root, rel), encoding="utf-8", newline="") as f:
            return f.read()

    def design(self, name):
        return json.loads(self.read(f"designs/{name}.json"))

    def test_save_captures_everything(self):
        designs.save_design(self.root, "a")
        d = self.design("a")
        self.assertEqual(d["format"], "resmon-design")
        self.assertEqual(d["version"], 1)
        self.assertEqual(d["name"], "a")
        self.assertEqual(set(d["files"]), {"home.html", "music.html", "settings.html"})
        self.assertEqual(d["files"]["home.html"], PAGE.format("home.html"))
        self.assertEqual(d["pages"], ["home.html", "music.html"])
        self.assertEqual(d["default"], "home.html")
        self.assertEqual(d["autoswitch"], {"game": "gaming.html", "music": "music.html"})

    def test_list_newest_first_and_counts(self):
        designs.save_design(self.root, "a")
        time.sleep(1.1)
        designs.save_design(self.root, "b")
        lst = designs.list_designs(self.root)
        self.assertEqual([x["name"] for x in lst], ["b", "a"])
        self.assertEqual(lst[0]["pages"], 3)
        self.assertEqual(lst[0]["shown"], 2)
        self.write("designs/broken.json", "{not json")
        self.assertEqual([x["name"] for x in designs.list_designs(self.root)], ["b", "a"])

    def test_load_restores_snapshot(self):
        designs.save_design(self.root, "a")
        self.write("screens/home.html", PAGE.format("changed"))
        self.write("screens/extra.html", PAGE.format("extra"))
        self.write("pages.txt", "# comment\nmusic.html\n")
        r = designs.load_design(self.root, "a")
        self.assertEqual(r, {"default": "home.html", "pages": ["home.html", "music.html"]})
        self.assertEqual(self.read("screens/home.html"), PAGE.format("home.html"))
        self.assertFalse(os.path.exists(os.path.join(self.root, "screens/extra.html")))
        self.assertTrue(glob.glob(os.path.join(self.root, "maker/backups/extra-deleted-*.html")))
        self.assertTrue(glob.glob(os.path.join(self.root, "maker/backups/home-*.html")))
        self.assertEqual(designs.read_order(self.root), (["home.html", "music.html"], "home.html"))
        self.assertTrue(self.read("pages.txt").startswith("# comment"))
        # not a page design: left alone
        self.assertTrue(os.path.exists(os.path.join(self.root, "screens/notes.html")))

    def test_load_makes_backup_design(self):
        designs.save_design(self.root, "a")
        self.write("screens/extra.html", PAGE.format("extra"))
        designs.load_design(self.root, "a")
        self.assertIn("extra.html", self.design("before-loading-a")["files"])
        # a second load replaces the backup rather than piling them up
        designs.load_design(self.root, "a")
        self.assertNotIn("extra.html", self.design("before-loading-a")["files"])

    def test_load_never_removes_settings(self):
        designs.save_design(self.root, "a")
        d = self.design("a")
        del d["files"]["settings.html"]
        self.write("designs/a.json", json.dumps(d))
        designs.load_design(self.root, "a")
        self.assertTrue(os.path.exists(os.path.join(self.root, "screens/settings.html")))

    def test_load_bad_file_changes_nothing(self):
        designs.save_design(self.root, "a")
        good = self.design("a")
        bad_name = dict(good, files=dict(good["files"], **{"../x.html": PAGE.format("x")}))
        no_stage = dict(good, files=dict(good["files"], **{"x.html": "<p>nothing</p>"}))
        bad_order = dict(good, pages=["home.html", "gone.html"])
        self.write("designs/b1.json", json.dumps(bad_name))
        self.write("designs/b2.json", json.dumps(dict(good, format="other")))
        self.write("designs/b3.json", json.dumps(good)[:200])
        self.write("designs/b4.json", json.dumps(no_stage))
        self.write("designs/b5.json", json.dumps(bad_order))
        before = {f: self.read(f"screens/{f}") for f in os.listdir(os.path.join(self.root, "screens"))}
        order = self.read("pages.txt")
        for n in ("b1", "b2", "b3", "b4", "b5", "missing"):
            with self.assertRaises(ValueError, msg=n):
                designs.load_design(self.root, n)
        self.assertEqual({f: self.read(f"screens/{f}") for f in os.listdir(os.path.join(self.root, "screens"))}, before)
        self.assertEqual(self.read("pages.txt"), order)
        self.assertFalse(glob.glob(os.path.join(self.root, "designs/before-loading-*.json")))

    def test_load_default_falls_back(self):
        designs.save_design(self.root, "a")
        self.write("designs/a.json", json.dumps(dict(self.design("a"), default="nope.html")))
        r = designs.load_design(self.root, "a")
        self.assertEqual(r["default"], "home.html")
        self.assertEqual(designs.read_order(self.root)[1], "home.html")

    def test_autoswitch_only_page_values_change(self):
        designs.save_design(self.root, "a")
        self.write("designs/a.json", json.dumps(dict(self.design("a"), autoswitch={"game": "home.html", "music": None})))
        designs.load_design(self.root, "a")
        self.assertEqual(self.read("autoswitch.json"), AUTOSWITCH.replace('"page": "gaming.html"', '"page": "home.html"'))
        self.write("designs/a.json", json.dumps(dict(self.design("a"), autoswitch={"game": None, "music": "home.html"})))
        designs.load_design(self.root, "a")
        self.assertEqual(self.read("autoswitch.json"), AUTOSWITCH.replace('"page": "gaming.html"', '"page": "home.html"')
                         .replace('"page": "music.html"', '"page": "home.html"'))

    def test_autoswitch_missing(self):
        os.remove(os.path.join(self.root, "autoswitch.json"))
        designs.save_design(self.root, "a")
        self.assertEqual(self.design("a")["autoswitch"], {"game": None, "music": None})
        designs.load_design(self.root, "a")
        self.assertFalse(os.path.exists(os.path.join(self.root, "autoswitch.json")))

    def test_delete_moves_to_backups(self):
        designs.save_design(self.root, "a")
        kept = designs.delete_design(self.root, "a")
        self.assertEqual(designs.list_designs(self.root), [])
        self.assertTrue(os.path.exists(os.path.join(self.root, kept)))
        self.assertTrue(glob.glob(os.path.join(self.root, "maker/backups/design-a-deleted-*.json")))
        with self.assertRaises(ValueError):
            designs.delete_design(self.root, "a")

    def test_bad_names(self):
        for n in ("../x", "a b", "", "-a", "x" * 42):
            with self.assertRaises(ValueError, msg=n):
                designs.save_design(self.root, n)

    def test_long_backup_name_fits_the_rule(self):
        n = "x" * 41
        designs.save_design(self.root, n)
        designs.load_design(self.root, n)
        names = [x["name"] for x in designs.list_designs(self.root)]
        self.assertTrue(any(m.startswith("before-loading-") for m in names))
        self.assertTrue(all(designs.NAME.match(m) for m in names))


if __name__ == "__main__":
    unittest.main()
