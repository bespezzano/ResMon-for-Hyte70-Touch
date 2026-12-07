---
name: resmon-panel
description: Create or change a panel on a ResMon page (the HYTE Y70 Touch Rainmeter skin's HTML designs in screens\*.html) by writing it straight into the page, laid out the way the skin builder and the Panel Maker read it, then checking the layout and looking at a screenshot. Use this whenever the user asks for a new panel, card, box or section on a ResMon page ("add a panel with GPU fans and pump speed", "put a disk temps panel under memory on home", "make a Claude usage panel for the gaming page"), wants a panel moved, resized, split or restyled, or wants a page built from panels, even if they don't say "panel".
---

# ResMon panels

A ResMon page is an HTML design (`screens\<page>.html`) that `rainmeter\build_skin.py` turns into a Rainmeter page
for the Y70 Touch (portrait, 1100×3840 design px). `lc-live.js` draws its live slots in a browser preview and hands
their geometry to the builder. A panel is a rounded box with a title and live values on top of it. The user also
edits these pages in the Panel Maker (`maker\`), so a panel you write has to open there cleanly too.

## How a page is laid out (why it matters)

The stage is **flat**: `<div id="stage" data-width="1100" data-height="3840">` holds the panel boxes and, beside
them (not inside), every piece drawn on top, each placed with `position:absolute` in **page coordinates**. The
builder measures where things are, and the Panel Maker assigns each piece to the panel it starts in (the line
between two panels is the middle of their gap), so a piece nested inside the panel box, or placed only by a CSS
class, gets lost or misplaced. Keep to the pattern of the existing pages:

```html
  <!-- ================= DISKS ================= -->
  <div class="panel cyan" style="top:2700px; height:420px"></div>
  <div class="abs cyan" style="left:100px; top:2750px"><span class="tag" data-lc="label">DISKS</span></div>
  <div class="abs" style="left:100px; top:2830px; width:900px; display:flex; justify-content:space-between; align-items:baseline">
    <span class="cap">System drive</span>
    <span><span data-lc="text" data-sensor="HW:Drive Temperature" style="font:400 48px 'Bahnschrift'">38</span><span class="unit"> °C</span></span>
  </div>
  ...
```

- **The banner comment** `<!-- ================= NAME ================= -->` right before the panel box names the
  panel in the Panel Maker. Write one for every panel.
- **The panel box** is `<div class="panel <accent>" style="top:…px; height:…px"></div>`, empty, with top and
  height as inline px. `.panel` sets left 50, width 1000 and the look. The accent class (`cyan`, `pink`, `amber`,
  `green`, plus whatever the page's CSS defines with `--acc`, e.g. `violet` on gaming) colours the line on top.
- **Pieces** are stage children with an inline `top:` in px. The title block also carries the accent class, so its
  `.tag` text takes `var(--acc)`.
- **Spacing**: content runs from x 100 to 1000 (50 px inside the box). The title sits about 50 px below the panel
  top, the first row about 130 px below it, and the panel ends 30-50 px under its last piece. Panels are 40 px apart.
- **The bottom**: the page dots (y 3790) and the monitor input buttons sit at the bottom, so the last panel has to
  end by **y 3700**. Most pages are nearly full: run the check first to see the room you have.

## Workflow

1. **Read the page** you're adding to (and its `<style>`): reuse its classes (`.tag`, `.cap`, `.val`, `.unit`,
   `.big`, `.stat`, `.divider`…) and copy the closest existing panel as a starting point rather than inventing a
   new look. `screens\home.html` has CPU/GPU gauges, stat columns, bars and charts; `weather.html` forecast rows;
   `gaming.html` stat cells and FPS; `music.html` now playing. Run the check to see the current panels:

   ```
   python -I .claude\skills\resmon-panel\scripts\check_page.py screens\<page>.html
   ```

   Then look at where each requested value would naturally live. The pages already show a lot (GPU fans sit in the
   GPU panel, for instance), and the user glances at the screen by component. If a requested value is already on
   the page, or an existing panel is about the same thing (the AIO pump belongs with the CPU, a disk temperature
   with the disks), **stop and ask the user before writing anything**, even when they named a new panel. Say where
   each value already shows or would fit, and offer the choices: build it as asked (showing it twice), add it to
   the existing panel, or leave out what's already there. Use the AskUserQuestion tool if you have it, otherwise
   ask in your reply and end your turn. Only when nothing overlaps, go straight on.

2. **Make room** if the panel doesn't fit. Ask yourself what the user would want: shorter panels, the new panel on
   another page, or moving the ones below down. To move everything at or below a line, use:

   ```
   python -I .claude\skills\resmon-panel\scripts\shift_below.py screens\<page>.html <Y> <D>
   ```

   It changes the inline `top:` of every stage-level piece at or below `Y` by `D` px (also inside `data-group`
   wrappers), and lists pieces it couldn't move (their top comes from a CSS class). If the page then runs past 3700,
   take the height back somewhere (shrink a panel, tighten gaps) and say so to the user rather than leaving
   it overflowing.

3. **Write the panel** (or the extra rows in an existing one: grow its box and shift what's below). For a new panel,
   write the banner comment, the box, then its pieces, in page coordinates, right after the panel above it
   in the file (the file order is the drawing order; the music cover sits before its panel so the panel draws
   over it).

4. **Check it**, and look at it:

   ```
   python -I .claude\skills\resmon-panel\scripts\check_page.py screens\<page>.html --shot <scratch>\shot.png --crop <top-60> <bottom+60>
   ```

   Fix every problem it reports for what you added (overlaps, past 3700, pieces outside or crossing their panel).
   A page header above the first panel, the music cover art and drawers are fine. Then open the screenshot with the
   Read tool and look at it: text overlapping, a value that's too long for its space, misaligned rows. The preview
   shows each slot's sample text and `data-sample`, so give them realistic values (the longest likely, e.g.
   "1146" for a fan, "99" for a %).

5. **Tell the user** what you added and where (page, y range), anything you moved or shrank, any sensor key that's
   new (see below), and that it shows on the screen after **Install** (the Panel Maker's button, or
   `install-skin.ps1`). Installing rebuilds and reloads their live skin, so leave it to them unless they ask.
   Commit or push only when they ask.

## Live slots (data-lc)

| Slot | What it draws | Key attributes |
|---|---|---|
| `text` | a sensor's value (or the clock/date) | `data-sensor`, `data-sub` (format), `data-decimals`, `data-warn` + `data-warn-color`, `data-align="left\|center\|right"` (which edge stays put as the value grows), `data-lines` |
| `label` | fixed text the skin can recolour (titles, weekdays) | `data-today="1..7"` for a week strip |
| `bar` | a segmented or solid bar | `data-segments`, `data-gap`, `data-on`, `data-gradient`, `data-off`, `data-max`, `data-sample` |
| `arc` | a ring gauge | `data-start="226.8" data-sweep="270" data-thickness="…" data-round`, `data-on`/`data-gradient`/`data-off`, `data-max`, `data-sample` |
| `chart` | a history line | `data-step`, `data-color`, `data-fill-color`, `data-line-width`, `data-max="auto"` (network) |
| `icon`, `image` | weather icon, album/game art | see the README |
| `button` | an invisible touch area | `data-action` |

Plain text without `data-lc` (captions, units) is static art, drawn once into the background.

**Sensors**: the built-in keys are `CPULOAD CPUTEMP CPUPWR CPUCLOCK(_G) CPUFAN CPUMODEL GPULOAD GPUTEMP GPUHOTSPOT
GPUMEMTEMP GPUPWR GPUCLOCK(_G) GPUFAN GPUFAN2 GPURAMLOAD GPUMODEL RAMLOAD RAM_GB RAMTOTAL_GB DOWNSPEED(_UNIT)
UPSPEED(_UNIT) FPS TEMP_UNIT`; the clock is `TIME` (`data-sub` `h:m`, `h:m:s`, `h_24`, `h_12`, `m`, `s`), `DATE`
(`Y-M-D`, `Y`, `M`, `D`, `D_num`, `M_en`, `M_full`), `DAY` (short, `Day_full`, `Num`). Weather is `WX_*`, now playing
`NP_*`, the game `GAME_*`: copy those from the page that already uses them (weather, music, gaming). Claude plan usage
is `CLAUDE_*` (`CLAUDE_SESSION`, `CLAUDE_SESSION_RESET`…): the Panel Maker's Claude items in `maker\maker.js`
show the full set and how they're drawn. Anything else HWiNFO reports works as `data-sensor="HW:<exact HWiNFO label>"`, once the user
ticks *Report value in Gadget* for it in HWiNFO. You can't see their HWiNFO labels, so when you use one, say which
label you assumed and that they may need to adjust it. The check lists sensor keys no committed page uses, as a
reminder to mention them.

## Good to know

- Fonts: Bahnschrift (weights 300-700) is the look; `Segoe Fluent Icons` for icons (`.ico`). Colours: text
  `#F4F8FF`/`#E8F1FF`, captions `#6B7F9C`, units `#8FA3BF`, tracks `#1A2840`, warning `#FF3B3B`.
- A weather piece needs `<script src="../wx-icons.js"></script>` before `lc-live.js` if the page doesn't load it yet.
- Expandable panels (a tap opens a drawer over the panels below) are `data-expands="x1"` on the panel box plus
  `<div data-group="x1" data-show="expand">…</div>`. See the README before making one.
- Pages are published on GitHub, so nothing personal goes in a design: no real location, IP addresses, account
  names, Home Assistant entities or paths with the user's Windows name in sample text or comments.
- `README.md` ("Making a new design", "Music page", "Weather", "The panel maker") and the comment at the top of
  `lc-live.js` are the full reference when you need an attribute that isn't here.
