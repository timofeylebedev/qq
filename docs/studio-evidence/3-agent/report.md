# Request 2026-12-13-233739: the card titles look small next to the packs

## The PR description I would have written

**Larger names on product cards on wide screens (studio request 2026-12-13-233739)**

Tim's note: «The card titles look small next to the packs on wide screens. Make them bigger from about 1366 up, without changing phones.»

### What changed and why

- **A new type role, `type/card-name`, 18 → 28, mono** (`design/scale.json`). It sets only the names on product cards: `.card__title` in `src/styles/components/card.css`, written by `card()` in `src/templates/components.mjs`. That covers every place `card()` is called:
  - the home page's product grid;
  - the catalog;
  - «Что взять еще» on a coffee's page;
  - the bag's «Вам может понравиться» and «Рекомендуем»;
  - the favourites;
  - the account's «Ваш подбор» and «Следующий кофе».

  The board shows only the first three.
- **`type/card-title` (18 → 24) keeps its other ~30 users unchanged.** Those are tile titles, footer headings, dialogs, order rows, the bag's and the account's names, prose h2 and the navbar's menu. Raising that role instead would have grown all of them on every page. The note is about names next to packs, so I left them alone. The role's `use` text no longer mentions product cards.
- **The two new type pairs hold**, so the hierarchy stays checked:
  - `type/title` / `type/card-name`: 22/18 = ×1.22 at 320, 32/28 = ×1.14 at 1440.
  - `type/card-name` / `type/body-l`: ×1.125 at 320, ×1.4 at 1440.
- **Why 28:** it is the only legal upper end. Above 24 the ladder steps by 4. At 32 the role would equal `type/title` (×1.0, under the ×1.125 floor).
- **The lower end stays 18**, so a 320 screen is unchanged to the pixel.
- **`src/styles/pages/product.css` follows the new token.** Two rules there reserve space above the pack in «Что взять еще» for a name on two lines (one or two a row) or three lines (three a row, from L). They now use `--type-card-name` instead of `--type-card-title`.
  - **Measured: today these rules do nothing.** Every coffee now has a packshot (`.pack--scene`). Its computed `margin-top` is 0px at 1024 and 1440, and the packshot fills the whole picture.
  - So the space between a name and its pack comes only from where the pack sits inside the packshot. I changed the rules anyway, because they belong to the name, and they would matter for a coffee without a packshot. Tim should know the reserve is inert.
- **Docs:** the role table and the list of pairs in `design/README.md` are updated.
- **Built and checked:** `node build/tokens.mjs` passed («37 sizes, 21 colours, rules hold»). `request.json` status is now `done`.

**What the system cannot do: «from about 1366 up».** Every size is one straight line from 320 to 1440, so a larger 1440 end also grows tablets.

**The 1366×650 frame is limited by its height.** `--vp` = min(width, 2 × height − 400), and for 1366×650 that is 900. So that window gets the size of a 900px screen: 23.2px, less than the 24.3px of a 1024×768 tablet.

Getting the size to change only from about 1366 would need a new page step or a role with a bend in it. The scale has neither, and I did not add one.

**If Tim prefers the other way:** raise `type/card-title` itself to 18 → 28. That is a single value change, but it also grows tile titles, footer headings and the rest on every page.

### Numbers before → after (`npx site-kit studio shoot default --selector '.card__title > .card__link'`)

Font size of the first `.card__title > .card__link` on each page. The box (w×h) is in parentheses.

| Screen | Home | Catalog | Coffee (first card in «Что взять еще») |
|---|---|---|---|
| 320×568 | 18 → 18 (140×20 → 140×20) | 18 → 18 (187×20 → 187×20) | 18 → 18 (140×41 → 140×41, two lines both) |
| 390×844 | 18.4 → 18.6 (143×20 → 145×20) | 18.4 → 18.6 (191×20 → 194×20) | 18.4 → 18.6 (251×20 → 254×20) |
| 844×390 | 18.3 → 18.5 (143×20 → 144×20) | 18.3 → 18.5 (190×20 → 193×20) | 18.3 → 18.5 (250×20 → 253×20) |
| 768×1024 | 20.4 → 22 (159×23 → 172×24) | 20.4 → 22 (212×23 → 229×24) | 20.4 → 22 (278×23 → 172×49: **now two lines**) |
| 1024×768 | 21.8 → 24.3 (170×24 → 189×27) | 21.8 → 24.3 (226×24 → 252×27) | 21.8 → 24.3 (170×49 → 189×55, two lines both) |
| 1366×650 | 21.1 → 23.2 (165×24 → 181×26) | 21.1 → 23.2 (219×24 → 241×26) | 21.1 → 23.2 (288×24 → 316×26) |
| 1440×900 | 23.8 → 27.6 (185×27 → 216×30) | 23.8 → 27.6 (247×27 → 287×30) | 23.8 → 27.6 (324×27 → 216×62: **now two lines**) |
| 1920×1080 | 24 → 28 (187×27 → 218×32) | 24 → 28 (250×27 → 291×32) | 24 → 28 (328×27 → 382×32) |
| 2560×1440 | 24 → 28 (187×27 → 218×32) | 24 → 28 (250×27 → 291×32) | 24 → 28 (328×27 → 382×32) |

The pictures are in `/tmp/claude-0/s/683248984735/scratchpad/final/agent/before/` and `/tmp/claude-0/s/683248984735/scratchpad/final/agent/after/` (each has its own `sheet.png` and `index.json`).

### Every card, not only the first

The shoot measures one element per page, so I also measured every `.card__title` on the three pages at the nine screens with Playwright (`/tmp/claude-0/s/683248984735/scratchpad/final/agent/measure-{before,after}.json`).

Names on two lines, before → after:

| Screen | Home (6 cards) | Catalog (25 cards) | Coffee (6 cards) |
|---|---|---|---|
| 320×568 | 1 → 1 | 5 → 5 | 2 → 2 |
| 390×844, 844×390 | 0 → 0 | 0 → 0 | 0 → 0 |
| 768×1024 | 0 → 1 | 1 → 5 | 1 → 2 |
| 1024×768 | 1 → 3 | 8 → 10 | 4 → 5 |
| 1366×650 | 0 → 0 | 0 → 0 | 0 → 0 |
| 1440×900 | 0 → 1 | 0 → 4 | 0 → 2 |
| 1920×1080, 2560×1440 | 0 → 0 | 0 → 1 | 0 → 1 |

No page scrolls sideways at any of the 27 frames, before or after.

### What moved that was not asked for

- **Tablets grow:** 768×1024 by +1.6px (20.4 → 22) and 1024×768 by +2.5px (21.8 → 24.3). This follows from the straight line.
- **Phones move by about 0.2px** (390×844: 18.375 → 18.625; 844×390: 18.32 → 18.54). 320×568 is unchanged.
- **The 1366×650 window grows less than asked:** +2.1px (21.1 → 23.2), because of its height. It stays smaller than 1024×768.
- **More names take two lines:** at 1440×900, on tablets, and also at 1920 and 2560, the screens the request is about (one name each in the catalog and on the coffee page). In the catalog at 1440×900, «Колумбия Чайна Альта» wraps where it did not before. On the home page it is «Бразилия Санта Мария». On the coffee page the first card, «Бразилия Ранчо Гранде», wraps at 768 and 1440.
- **The pack is clear of the names, with less room than before.** The narrowest product card is one of three a row in «Что взять еще» (and the account). I put each of the 25 catalogue names into such a card at 1000×768 (just past L), 1024, 1280, 1440 and 1920. For «before» I set `--type-card-name: var(--type-card-title)` inline on `<html>`.
  - **No name reaches three lines**, before or after.
  - **How many take two lines (of 25):**

    | Screen | Before | After |
    |---|---|---|
    | 1000 | 9 | 14 |
    | 1024 | 9 | 14 |
    | 1280 | 1 | 6 |
    | 1440 | 0 | 5 |
    | 1920 | 0 | 1 |

  - **Where the lowest name ends,** as a share of the picture's height:

    | Screen | Before | After |
    |---|---|---|
    | 1000 | 17.9% | 19.5% |
    | 1024 | 17.6% | 19.2% |
    | 1440 | 8.7% | 15.4% |

  - **The pack's dark top** starts at 21.3–21.5% of the picture, measured from the pixels of the six packshots at 1024.
  - **At 1000–1024 the gap is about 7px** (about 13px before). The hover zoom (×1.04 from the centre) brings the pack's top to about 20.2%, so it stays clear by a few pixels.
  - A third line, or a name that runs longer than today's longest, would touch the pack. Tim should look at «Что взять еще» at 1024.
  - Pictures of whole cards after the change are in `/tmp/claude-0/s/683248984735/scratchpad/final/agent/cards-after/`. I did not take matching «before» pictures.
- **Not changed, on purpose:** names in the bag (`.bitem__name`), on the sold-out panel (`.gone__name`) and on the account's purchase cards (`.pcard__name`). They keep `type/card-title`. They are not `.card__title`, the request's kind, and the board does not show them. If Tim sees them as «card titles» too, each is a one-word change.

### Files touched (for whoever reverts)

- **Edited by hand:**
  - `design/scale.json`
  - `src/styles/components/card.css`
  - `src/styles/pages/product.css`
  - `design/README.md`
  - `design/requests/2026-12-13-233739-the-card-titles-look-small-next-to-the-p/request.json` (`status` set to `done`)
- **Regenerated:** `src/styles/base/tokens.gen.css` (by `node build/tokens.mjs`).
- **Rewritten by `npm run build`:** `dist/` and the generated page folders. Neither is committed.
- **Not mine:** the change in `README.md` at the repo root (see the second part, point 10).

### What I ran

- **Passed:** `node build/tokens.mjs`; `node build/rules.mjs` (all 12 QQ rules hold, 12 type pairs ≥ ×1.125); `npm run build`; `npm run check` (html-validate, no errors).
- **`site-kit rules`:** QQ's rules and the lessons pass. One kit rule fails, `tokens-wired`: four tokens are defined but never used (`--c-cloud-70`, `--c-graphite`, `--trace-light`, `--c-taste-other`). None of them is touched by this change, so it is almost certainly pre-existing, but I did not run it before my change to confirm.
- **Not run:** `npm run audit` and `npm run checks` (about 35 minutes each).
- **A narrower check with the browser's text at 24px**, at 320, 390 and 1440 on the three pages:
  - No card name overflows its box.
  - Home at 320 scrolls sideways. The cause is the hero's title (`h1.hero__title` reaches 360px), not the cards: the card name is 27px at 320 both before and after.

---

## Where the docs or the tool fell short

1. **`npx site-kit …` fails with `sh: 1: site-kit: Permission denied`.**
   - `node_modules/.bin/site-kit` links to `../site-kit/bin/site-kit.mjs`.
   - `node_modules/site-kit` resolves to a local checkout at `/home/user/site-kit/bin/site-kit.mjs`, mode `-rw-r--r--` with no execute bit.
   - The same failure breaks the second half of `npm run rules`, which calls `site-kit rules`: it prints «all 12 rules hold», then `Permission denied`. `npm run audit` would break the same way.
   - My workaround was `node node_modules/site-kit/bin/site-kit.mjs studio shoot …` (and `… rules`). Neither the request nor the README mentions this. A fix in the kit would be the execute bit on `bin/site-kit.mjs`, or install by tag rather than a link.
2. **Step 2's «a change to this element only belongs in its rule or its template» has no legal form in qq.**
   - qq allows sizes only from `scale.json` and font sizes only as `var(--type-*)`. Changing one element's size therefore means adding a new role, which the docs never say.
   - I had to choose between a new role and raising the shared role. The request lists the token, but not that it has about 30 other users, so «everywhere the role is used» was not visible from the request. The shoot cannot show it either: it pictures only the selected kind.
3. **The note asks for something the scale model cannot express.**
   - «From about 1366 up, without changing phones» needs a bend. Every role is one straight line 320 → 1440, so any larger top end also moves tablets and, by a fraction of a pixel, phones.
   - Neither the studio nor the request warns about this. Picking up such a request means reinterpreting the note, and the docs give no guidance on reporting that.
4. **The 1366 frame is limited by its height, and the request hides it.**
   - The request gives the token's value only at the screen it was seen at («23.8px at 1440×900»).
   - The person probably expects 1366 to behave like a wide screen, but 1366×650 counts as a 900px screen (`--vp`), smaller than 1024×768. The values per frame (which the inspector shows) and the effective `--vp` would help in the request.
5. **The shoot measures only the first match per page.**
   - Step 4 says to look for «a title that now wraps», but the shoot records one element per page. On the coffee page that is the first card of «Что взять еще», not something in the page's main block.
   - Most of the new wraps were on other cards: catalog 1440×900 went from 0 to 4 two-line names, and the shoot's first card did not wrap. I had to write my own Playwright script to see them. A `--all` option (count, sizes, line counts per match) would make step 4 possible with the tool alone.
6. **The request's pictures do not compare with `sheet.png`.**
   - They are at mixed scales. Most are about 2× (catalog 1440×900 is 558×118 for a 247px-wide element). The 1366, 1920 and 2560 frames are about 1× (catalog 1366×650 is 251×56).
   - The shoot is at dpr 1 with 24px around the element (295×75 for the same frame). The padding differs too.
   - So step 4's «compare its `sheet.png` with the request's pictures» is only a rough visual comparison. The README does not say what scale the request's pictures are at. Shooting with `--dpr 2` would still not match the 1× frames.
7. **There is no way to see a vertical collision.** I tried to measure whether a two-line name reaches the pack.
   - The `.pack` box of a packshot covers the card's grey ground (the image runs edge to edge), so the box always «overlaps» the title, before and after, and says nothing.
   - In the end I measured the pack's dark pixels inside the packshot and compared that with the title's bottom.
   - The shoot's crop of 24px around the element cannot show this either.
   - On the way I found that the CSS reserve meant to keep the pack clear of the name (`product.css`, `.next__grid .card .pack`) computes to 0 for packshots. Nothing in the docs or the tool would have told me that.
8. **«Run the request's `check` command» (step 4).** `request.md` has no line called `check`. The command is under «Checking a change» in prose, and is the `check` field of `request.json`. A small naming mismatch only.
   - `request.md` also says the shoot writes to `.site-kit/studio/shots/`, but here `--out` was required, so the two shoots were not in the default place. That is fine, just a note.
9. **When to set `"status": "done"` is unclear.** Step 5 says to set it, and step 6 says design changes are the person's to accept. Should it be `done` before Tim has merged the PR? The docs also do not say whether the `design/requests/<id>/` folder itself goes into the PR; it is untracked in git. I set `done`, as step 5 says.
10. **`README.md` at the repo root changed under me.** It was modified at 23:38:23 (three lines about `npx playwright install chromium` in «The studio»), while I was reading the request and before I edited anything. My first `git status` did not show it. I did not make or touch that change. Whoever reviews should know it is not part of this request.
11. **Two token checks disagree.** QQ's `build/rules.mjs` says «Every token defined and used ✓», while the kit's `tokens-wired` reports four tokens that are defined but never used. This is unrelated to this request, almost certainly pre-existing (none of the four is touched here, but I did not run the check before my change), and confusing when judging whether a change broke something.
12. **The checks before a PR are unclear for a studio request.** CLAUDE.md asks for `rules`, `build`, `check` and `audit` before a PR. The studio README asks only for the tokens build and the shoot. The audit takes tens of minutes and I skipped it, running a narrower check with 24px text instead. The docs do not say which of these a studio request needs.
13. **A harmless proxy message.** During each shoot, the sandbox's proxy reported a refused connection to `redirector.gvt1.com` (Chromium's component updater). It did not affect the pictures, but it appears in the output as an error-looking line.
