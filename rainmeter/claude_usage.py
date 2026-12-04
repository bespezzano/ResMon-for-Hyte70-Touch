"""Claude Code status line -> claude-usage.json, for the ResMon skin's Claude values (CLAUDE_*).

Claude Code runs its status line command after each response and passes it JSON on stdin; for Pro and Max plans that
includes rate_limits: the current session (five_hour) and week (seven_day), each with used_percentage and resets_at.
This saves those to claude-usage.json (rainmeter/claude.lua reads it) and prints a one-line status for Claude Code.

Set it up in %USERPROFILE%\\.claude\\settings.json:
    "statusLine": {"type": "command", "command": "python -I \\"<ResMon folder>\\\\rainmeter\\\\claude_usage.py\\""}

    --out <file>   where to save (default: claude-usage.json in the ResMon folder; for the packaged skin,
                   %APPDATA%\\Rainmeter\\ResMon\\claude-usage.json)

The values only change while Claude Code is running; between sessions the skin shows the last ones, and a window whose
reset time has passed counts as 0 %.
"""
import json
import os
import sys
import time
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WINDOWS = (("five_hour", "session"), ("seven_day", "week"))


def epoch(v):
    """resets_at: Unix seconds, or an ISO 8601 time."""
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str) and v:
        try:
            return float(v)
        except ValueError:
            return datetime.fromisoformat(v.replace("Z", "+00:00")).timestamp()
    return None


def main():
    out = os.path.join(ROOT, "claude-usage.json")
    if "--out" in sys.argv[1:-1]:
        out = sys.argv[sys.argv.index("--out") + 1]
    try:
        data = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    except ValueError:
        data = {}
    limits = data.get("rate_limits") or {}

    rec = {}
    for key, name in WINDOWS:
        w = limits.get(key)
        if isinstance(w, dict) and w.get("used_percentage") is not None:
            rec[name] = round(float(w["used_percentage"]), 1)
            try:
                rec[name + "_resets"] = epoch(w.get("resets_at"))
            except ValueError:
                rec[name + "_resets"] = None

    try:
        with open(out, encoding="utf-8") as fh:
            old = json.load(fh)
    except (OSError, ValueError):
        old = {}
    new = dict(old, **rec)
    # saved when a value changes, and at least once a minute (so the skin can say how fresh it is). "seen" is the
    # last run, with or without limits ("limits": false means Claude Code sent none), to tell the two apart.
    same = all(old.get(k) == v for k, v in rec.items()) and old.get("limits") == bool(rec)
    if not same or time.time() - (old.get("seen") or 0) > 60:
        new["seen"] = round(time.time())
        new["limits"] = bool(rec)
        if rec:
            new["updated"] = new["seen"]
        tmp = out + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(new, fh)
        os.replace(tmp, out)

    # the status line itself
    model = ((data.get("model") or {}).get("display_name")) or "Claude"
    parts = [model]
    for _, name in WINDOWS:
        if name in rec:
            parts.append(f"{name.capitalize()} {rec[name]:g}%")
    sys.stdout.buffer.write(" | ".join(parts).encode("utf-8"))


if __name__ == "__main__":
    main()
