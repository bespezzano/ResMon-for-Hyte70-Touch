# Designs: saved snapshots of the whole page setup

## Why
The user wants to keep several page setups (e.g. one for work, one for gaming) and switch between them without
rebuilding pages by hand. A **Design** is a named snapshot of everything that makes up the setup.

## What a Design holds
- every page design in `screens\` (each file with `id="stage"`, shown or hidden, `settings.html` included), as its HTML
- the swipe order and the start page (`pages.txt`)
- which pages the auto-switch opens: `page` (gaming) and `music.page` in `autoswitch.json`

Not included (personal or private, and not part of a page): `settings.inc` (city, 12-hour clock, theme…),
`ha-tiles.ini`, weather and Claude data.

## Behaviour (Panel Maker)
- A **Designs** button in the header opens a dialog: **Save current as…** (name field + button) and the list of saved
  Designs (name, when saved, number of pages, how many shown), newest first, each with **Load**, **Export**, **Delete**.
- **Save**: writes `designs\<name>.json`. Saving over an existing name asks first.
- **Load**: asks first (and about unsaved changes to the open page). Saves the current setup as the Design
  `before-loading-<name>` (replacing an older one of that name), then:
  writes each page back to `screens\` (an existing file goes to `maker\backups\` first, as Save does), moves pages
  that aren't in the Design to `maker\backups\` (`settings.html` is never removed), rewrites `pages.txt`, sets the two
  auto-switch pages in `autoswitch.json` (only those values; the rest of the file is untouched). The maker reloads the
  page list, opens the start page, and offers to Install.
- **Export**: the browser downloads `<name>.json` (the same file).
- **Delete**: asks, then moves the file to `maker\backups\` (`design-<name>-deleted-<time>.json`).

## File format
`designs\<name>.json`: `{"format": "resmon-design", "version": 1, "name", "saved": <ISO time>, "pages": [...order],
"default", "autoswitch": {"game": <file|null>, "music": <file|null>}, "files": {"home.html": "<html…>", …}}`

## Rules
- Names: letters, digits, `-`, `_` (the maker's page-name rule).
- Load checks the file first: known format, every file name valid with a stage, order and default only name files in
  it. A bad file changes nothing.
- `designs/` is git-ignored: Designs are the user's own.

## Approaches considered
1. **Snapshot** (picked): full page copies; a Design never changes after it's saved. Loading overwrites, so the
   current setup is saved automatically first.
2. List only (order, shown, start page): small, but editing a page changes every Design using it. Rejected.

## Left out
Importing an exported file from elsewhere (only the saved list is loadable; copying a file into `designs\` works).
