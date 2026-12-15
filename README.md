# QQ Coffee — the website

The site of QQ Coffee, a roaster of freshly roasted specialty coffee: the home page, the catalog, a page for every
coffee, the bag, the favourites and the checkout, the account, and the pages for business, questions and answers,
delivery and payment, contacts, the privacy policy and about the company. A static site built with [Vite](https://vite.dev) into plain files in `dist/`; the pages are written from
templates and the price table, so the catalog and the 25 coffee pages share one set of components.

**Test link:** https://timofeylebedev.github.io/qq/ — built and published by GitHub Actions on every push to `main`
(`.github/workflows/deploy.yml`, from the `gh-pages` branch). **Every pull request gets a preview** at
`https://timofeylebedev.github.io/qq/pr-preview/pr-<number>/` (the link is posted on the PR, updated on every push,
removed when it closes).

**The review page of the design system** (every colour, size, step, rule, finding, decision and question, and the review
rounds): https://timofeylebedev.github.io/qq/report/ (built on every deploy; `npm run report` builds it locally into
`.site-kit/report/`). Its measured part is `…/qq/report/state.json` (history on the `report-data` branch).

The checks, the review page, the audit and the lessons learned come from **site-kit**
(https://github.com/timofeylebedev/site-kit), Tim's shared kit for his sites; what is particular to QQ is in its
adapter, [`site-kit.config.mjs`](site-kit.config.mjs).

The rules Claude follows when working on the site are in [`CLAUDE.md`](CLAUDE.md). The size system, colours and
decisions are explained in [`design/README.md`](design/README.md).

```sh
npm install          # once (Node 22 or newer)
npm run dev          # the site at http://localhost:5173, reloads on every change (also of a template or the data)
npm run studio       # the same dev server, opened at /__studio/: the live design tool (below)
npm run build        # the finished site in dist/
npm run preview      # dist/ at http://localhost:4173
npm run rules        # the rules of the system (build/rules.mjs: colours, sizes, steps, motion, decisions; fails), then
                     # every code rule as the review page shows it (site-kit rules: QQ's and the kit's lessons)
npm run check        # validates the HTML of the built pages
npm run audit        # site-kit audit: 21 built pages in a real browser at 12 screen sizes (needs `npx playwright install chromium`)
npm run checks       # site-kit checks: the design system measured in a browser → .site-kit/out/state.json (~35 min)
npm run checks:state # the state again from the last record
npm run report       # site-kit report: the review page into .site-kit/report/ (open its index.html)
npm run images       # assets-src/img → src/assets/img (AVIF/WebP; commit the outputs)
npm run fonts        # assets-src/fonts → src/assets/fonts (pip install fonttools brotli)
```

## The studio

`npm run studio` starts the dev server and opens http://localhost:5173/__studio/ (it is also there under `npm run dev`).
It gets past what a computer leaves behind and says what it did, one line each: after a pull that moved site-kit it
installs the kit the lock names; it stops a dev server of this site still running on its ports (another site's is left
alone, and the studio takes the next free port); it removes a lock a stopped Playwright install left, stops one that
hangs, and installs the browser for the studio's pictures (the sleeping frames, «Send to Claude», `site-kit studio
shoot`) in the background while the live frames already work.

It shows the home page, the catalog and a coffee page at all nine screens as live frames on a board that zooms and pans
(⌘-scroll or pinch; Space-drag; ⇧1 fits). Select anything (click, ⇧-click, a box) and change it: its look in the
**Design** tab, its place in **Layers** or by dragging on the board (⌘D, ⌥-drag, ⌘C/⌘V, Delete), a component on the
**Components** page, a size or a colour on the **Tokens** page or the scale's chart under the board. **Inspect** shows
the tokens, the CSS rules with file and line and the template line that writes the element. ⌘Z undoes everything. E
switches between editing and using the site (hold it to peek). C leaves a comment (mark it «for Claude» for a task);
⇧C, «Send to Claude», writes a request with pictures from every frame. Boards are `design/boards/*.json` (B to switch
or save one). How it works, and what an agent does: site-kit's `studio/README.md` and `studio/guide/`.

**Everything there is a prototype.** It is kept in `design/studio/` (comments, drafts and the canvas too), a folder git
never tracks, so the studio's work never blocks a `git pull` (its history: `npx site-kit studio history`). It is shown on
every page of the dev server and never in the built site: the templates, styles, data and `design/scale.json` /
`design/colors.json` do not change. The pill «Prototype · N» at the top lists the changes; **Make it real…** shows what
would change where, writes the token changes through `build/tokens.mjs` itself and sends the rest to Claude as a request.
Claude's code then goes to Tim in a pull request like any other change.

## Where things are

| Path | What it is |
| --- | --- |
| `data/products.csv` | the price table as exported (only rows with «На сайте» = «Да» reach the site) |
| `data/flavours.json` | the flavour families of the descriptors (taste model and descriptor dots); a new descriptor goes here |
| `data/choose.json` | how a visitor chooses: brewing methods → the roast and grind QQ sells, the scenario chips, acidity levels, taste groups (`docs/choose.md`) |
| `data/prices.json` | **placeholder** prices by price group and weight, until real prices exist |
| `data/site.json` | everything that is not a coffee: navigation, the home page's texts, which coffees each block shows, the roast schedule, the footer, delivery prices (`shop`) |
| `data/business.json`, `about.json`, `faq.json`, `privacy.json`, `company.json` | the texts of the information pages; the company's places and legal details (the contacts block of three pages) |
| `data/account.json` | **placeholder** visitor of the account pages and their orders (every number on the account is worked out from them) |
| `src/templates/` | the pages as functions: `layout.mjs` (head, navbar, footer), `components.mjs` (card, pills, taste chart, pack picture, buy row), `blocks.mjs` (page head, tabs, tiles, form cells, the dark panel, dialogs, contacts), `home.mjs`, `catalog.mjs`, `map.mjs` (the taste map), `product.mjs`, `shop.mjs` (bag, favourites, checkout), `account.mjs` (+ `account-data.mjs`), `info.mjs` (business, FAQ, delivery, contacts, privacy, about) |
| `src/styles/` | `base/` (tokens, fonts, layout), `components/` (+ `blocks.css`, `forms.css`), `sections/` (home), `pages/` (catalog, product, shop, account, info) |
| `src/scripts/` | one file per part: `main.js` starts them; `product.js` the product stage, `filters.js` the catalog, `curl.js` new arrivals turning like pages, `hero.js` the hero's entrance, `cart.js` and `favs.js` the bag and the favourites, `checkout.js` its steps, `ui.js` dialogs, tabs, copy, ratings |
| `design/` | `scale.json` (every size), `colors.json` (every colour), `intro.json` (the hero's entrance; tuned in `intro-tuner/`), `fade-tuner/` and `intro-tuner/` (Tim's tuning artifacts), `taste-bench/` (the taste model's map, an artifact), `next-bench/` and `catalogue-bench/` (forms compared on the real data, artifacts), `decisions.json` (every exception and stand-in), `countries.json` (outlines of the coffee countries for the account) |
| `build/` | `data.mjs` (CSV → products.json), `taste.mjs` (the taste model → taste.json, `docs/taste-output.md`, `docs/next-output.md`, `docs/notion-fixes.md`), `choose.mjs` (what each coffee fits → choose.json, `docs/choose-output.md`), `pages.mjs` (templates → HTML), `tokens.mjs`, `rules.mjs`, `images.mjs`, `fonts.py`, the Vite plugins |
| `site-kit.config.mjs` | QQ's adapter for site-kit: the pages, sizes, probes and scenarios of the checks, the audit's settings, the review page's blocks |
| `design/questions.json` | questions for Tim a check cannot answer (the review page shows them with answer buttons) |
| `src/assets/pack/` | the pack's static pictures: `pack-512.webp` (cards), `pack-1024.webp` (a coffee's page), and a coffee's own as `<slug>-512.webp` / `<slug>-1024.webp` |
| `docs/taste-model.md` | the taste model: how it works, where it lives, what is open (+ `taste-check.md`, `taste-lexicon.md`, the generated `taste-output.md` and `notion-fixes.md`) |
| `docs/choose.md` | choosing in the catalogue (methods, chips, the ranking, the taste map) and what the quiz reuses (+ `choose-research.md`, `choose-check/`, the generated `choose-output.md`) |
| `assets-src/` | originals of the pictures and fonts (not published) |

Generated and not committed: `src/index.html`, `src/catalog/`, `src/coffee/` and the other page folders (`business/`,
`faq/`, `delivery/`, `contacts/`, `privacy/`, `about/`, `cart/`, `favourites/`, `checkout/`, `account/`: by `build/pages.mjs`),
`src/data/products.json` (by `build/data.mjs`), `src/data/taste.json` (by `build/taste.mjs`) and `src/data/choose.json` (by `build/choose.mjs`). Edit the templates and the data instead.

## Changing things

- **A coffee:** in the price table, export it as `data/products.csv`. Prices: `data/prices.json` (or a price column).
- **Its pack picture:** `src/assets/pack/<slug>-512.webp` and `<slug>-1024.webp` (a square on a transparent ground, the pack fitted to 0.9 of it, as `pack-512.webp`); without them it shows `pack-512` / `pack-1024`.
- **A text of the home page, the navigation, the footer, the roast schedule, delivery prices:** `data/site.json`.
- **A text of an information page:** `data/business.json`, `faq.json`, `about.json`, `privacy.json`; addresses, phones, legal details: `data/company.json`.
- **A new page:** a template function, then its address in `PAGES` of `build/pages.mjs` (and in `.gitignore`, the dev server's `ignored` in `vite.config.js`, `check` in `package.json`, `PAGES` of `site-kit.config.mjs`).
- **A size:** `design/scale.json` (two numbers: at a 320 and at a 1440 screen). **A colour:** `design/colors.json`.
- **A picture:** the original into `assets-src/img` under the same name, `npm run images`, commit the outputs.
- **Something decided on purpose** (an exception to a rule, a stand-in): `design/decisions.json`.

## Browsers

Chrome and Edge 111+, Safari and iOS 16.4+, Firefox 121+: the layout relies on container queries and `:has()`
(the build targets in `vite.config.js`). Without WebGL on a real GPU (a GPU the browser has turned off, a virtual
machine, a headless browser) the new arrivals change without a turn; `?qqgl=1` draws it in software WebGL anyway. In Safari 26+ on a Mac the page scrolls in its own box, so Safari's top bar stays solid
(`?qqbox=1` / `?qqbox=0` turn the box on or off in any browser, on the page whose address has it: links do not carry it).

## Status

Home, catalog, coffee pages and the pages of round 4 (bag, favourites, checkout, account, business, FAQ, delivery,
contacts, privacy, about) are built and checked (rules, HTML, the audit at 12 sizes, the design system's checks). There is no shop behind them yet:
the bag and favourites live in the visitor's browser, the checkout and the forms send nothing, the account shows a
placeholder visitor. Not built yet: search, offices, the other categories (cascara, drips, sets, merch), the journal,
the 404 page, sign-up and letters, the mobile menu's design, the animated footer logo. Placeholders (prices, photos, the pack's label, the
roast schedule) are listed in `design/decisions.json` with what replaces each.
