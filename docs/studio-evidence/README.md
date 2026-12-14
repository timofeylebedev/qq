# Studio: browser evidence (Dec 13, 2026)

Taken with Playwright's Chromium in the cloud session that built the studio, against `npm run studio`'s dev server
(the default board: home, catalog, Кения Кисии at the nine screens, 24 live frames plus 3 «any screen» frames). The
cloud machine is slower than a Mac and has no GPU, so read the times as an upper bound. The scripts' own output is in
`logs/`. Every change made here was undone afterwards; `design/scale.json` and `design/colors.json` were compared
byte for byte with the originals.

This folder is only for the pull request: it is removed in the next commit, so it never reaches `main`.

## 1. Retune a type role on the chart (`1-chart-drag/`, `logs/t1-norec.txt`, `logs/t1.txt`)

- The end of `type/hero` at 1440 dragged from 88 to 112 on «Across the range».
- While dragging, each frame follows through an inline preview: 5 ms of script per move, about 260–300 ms until all
  24 frames have painted the step.
- On release: written and built in 59 ms; every live frame on the new values 838 ms after release (the first frame
  on the built CSS at 115 ms, the last at 187 ms). Undo (⌘Z): on screen in 667 ms.
- With the screen recording running (`recording.webm`), the same release took 1.5 s.
- The title's computed size moved in every frame where the role sets it: 768×1024 64 → 73.6px, 1366×650
  68.7 → 81.1px, 1920×1080 88 → 90.3px. At 1440×900 it stayed 84.9px: from L the title fills its cell, at most the
  role (home.css:164), so the cell's width holds it there.
- Board load: 6.9 s until the 24 live frames had loaded (the slowest 1.8 s).

## 2. Select an element, find what sizes it, change the token (`2-panel/`, `logs/t2.txt`)

- A card title's link in the catalog at 1440×900. The panel shows `--type-card-title` at 23.8px, inherited from
  `.card__title`; the rules with file and line (card.css:30, base.css:60…); the template that writes it,
  components.mjs:143, first; the same element highlighted in 24 frames.
- 24 → 32 at 1440 is refused by qq's tokens build, and the studio says why: «type/title / type/card-title at 1440:
  ×1.000, less than ×1.125» (`3b-refused.png`). The file is left as it was.
- 24 → 28: built in 42 ms, on screen in 603 ms in 18 frames; 1440×900 23.8 → 27.6px, 1920 and 2560 24 → 28px. Undone.

## 3. Send a request, pick it up as an agent, check it with `shoot` (`3-request/`, `3-agent/`, `logs/t3.txt`)

- «Send to Claude» wrote a request with 27 pictures in 12.1 s (`3-request/request.md`). It names the element, its
  kind on other pages, the token's value at every screen, the 32 rules that read the token, the rules that style it,
  the template lines and the check command.
- A fresh agent, given only site-kit's docs and the request, picked it up (`3-agent/report.md`). It did not raise
  `type/card-title` (31 other rules read it, and all of them would grow). It added a role `type/card-name` (18 → 28) read only by the
  product card's name, and said plainly that the note's «from about 1366 up» cannot be drawn by a straight-line scale.
  Its before and after shoots are `before-sheet.png` and `after-sheet.png`; its change is `change.diff`. It also
  listed 13 places where the docs or the tool fell short. Those that were the kit's are fixed in the site-kit PR:
  the request now shows the token's values at every screen and its readers, the shoot counts every match and how
  many wrap, and the agent docs say to shoot before the change, weigh a token's readers and commit the request.
- The change was reverted; it was a demonstration, not a design decision.

## More (`more/`, `logs/t6.txt`, `logs/t7.txt`, `logs/t4.txt`)

- ⌘-scroll zooms (9.2% → 17.3%), Space-drag pans (100, 50 px).
- Dragging the white line (the screen) to 711 sizes the three «any screen» frames to 711 (`1-scrubbed.png`).
- Dragging the widest bound to 1240 writes the range (built in 87 ms, 24 frames); ⌘Z undoes it, ⇧⌘Z redoes it.
- Dragging the tallest end of the height range to 660 writes it (`3-height.png`); undone.
- Dragging `type/card-title`'s end up flags the broken pair on the chart after 20 px (`4-flagged.png`), and the
  release is refused by the build with the reason (`5-refused.png`).
- In live mode (E) a click reaches the page: the catalog's «Сортировка» opens (`6-live-click.png`); in edit mode the
  same click selects it instead.
- E taps between edit and live; held, it peeks at the other mode until released.
- A colour (paper → #fbfbf9) is written and built in 46 ms and on screen in 792 ms in 24 frames; undone.
- A board saved from the menu becomes `design/boards/<name>.json` (deleted again).
- All 21 pages × 9 screens (210 frames) fit on one board at 1.4% (`all-board.png`); the frames sleep as pictures and
  wake up live when zoomed into (`all-zoomed.png`).
- A tab of the site outside the studio follows a studio edit (23.8 → 27.6px), and so do a fresh load and a reload.

## Without a browser for pictures (`no-browser/`)

With no Chromium for the server (`npx playwright install chromium` not run), the live frames and every edit still
work. Sleeping frames show their size, and a toast says why and what to run. «Send to Claude» still writes the
request, without pictures, and says so.
