# Request 2026-12-13-235631-the-card-titles-look-small-next-to-the-p

**Note:** The card titles look small next to the packs on wide screens. Make them bigger from about 1366 up, without changing phones.

## The selection

- Page: `catalog/` (Catalog), seen at 1440×900
- Element: `article.card.card--half:nth-of-type(1) > div.card__media > div.card__top > h2.card__title > a.card__link` — «КЕНИЯ НАЙВАША ПБ»
- Its kind on other pages (pictures, the check): `.card__title > .card__link`
- Classes: `card__link`

### Tokens it uses
- `--type-card-title` (type/card-title): 23.8px at 1440×900 — used by `font-size`
  - At every screen: 320×568 **18** · 390×844 **18.4** · 844×390 **18.3** (held by its height) · 768×1024 **20.4** · 1024×768 **21.8** · 1366×650 **21.1** (held by its height) · 1440×900 **23.8** (held by its height) · 1920×1080 **24** · 2560×1440 **24**
  - Read by 32 rules in the site's CSS: changing the token changes all of them:
    - `.subtabs__tab` — src/styles/components/blocks.css:30
    - `.golink` — src/styles/components/blocks.css:71
    - `.rowlink__title` — src/styles/components/blocks.css:81
    - `.empty__title` — src/styles/components/blocks.css:99
    - `.tile__title` — src/styles/components/blocks.css:120
    - `.panel__title` — src/styles/components/blocks.css:147
    - `.dialog__title` — src/styles/components/blocks.css:190
    - `.place__title` — src/styles/components/blocks.css:213
    - `.legal__title` — src/styles/components/blocks.css:218
    - `.card__title` — src/styles/components/card.css:30
    - `.footer__title` — src/styles/components/footer.css:51
    - `.form__title` — src/styles/components/forms.css:8
    - `.menu a` — src/styles/components/nav.css:80
    - `.orow__title` — src/styles/pages/account.css:17
    - `.orow__sum` — src/styles/pages/account.css:21
    - `.pcard__name` — src/styles/pages/account.css:43
    - `.settings__title` — src/styles/pages/account.css:123
    - `.fbs__title` — src/styles/pages/account.css:141
    - `.fb__name` — src/styles/pages/account.css:146
    - `.fbprompt__title` — src/styles/pages/account.css:177
    - … and 12 more (request.json lists them all)

### The rules that style it
- `.card__link` — src/styles/components/card.css:32
- `a` — src/styles/base/base.css:56
- `.card__link::after` — src/styles/components/card.css:33
- `*, ::before, ::after` — src/styles/base/base.css:33
- `.card__title` — src/styles/components/card.css:30
- `.mono, h1, h2, h3, .card__title` — src/styles/base/base.css:60

### Where its markup is written (candidates)
- src/templates/components.mjs:143 (found by .card__link): `<h${heading} class="card__title"><a class="card__link" href="${href(ctx, `coffee/${p.slug}/`)}">${esc(p.name)}</a></h${heading}>`
- src/templates/account.mjs:72 (found by .card__link): `<h3 class="pcard__name"><a class="card__link" href="${href(ctx, `coffee/${x.slug}/`)}">${esc(x.p.name)}</a></h3>`

## Pictures

- / at 320×568: [shots/home--320x568.png](shots/home--320x568.png)
- / at 390×844: [shots/home--390x844.png](shots/home--390x844.png)
- / at 768×1024: [shots/home--768x1024.png](shots/home--768x1024.png)
- / at 844×390: [shots/home--844x390.png](shots/home--844x390.png)
- / at 1024×768: [shots/home--1024x768.png](shots/home--1024x768.png)
- / at 1366×650: [shots/home--1366x650.png](shots/home--1366x650.png)
- / at 1440×900: [shots/home--1440x900.png](shots/home--1440x900.png)
- / at 1920×1080: [shots/home--1920x1080.png](shots/home--1920x1080.png)
- / at 2560×1440: [shots/home--2560x1440.png](shots/home--2560x1440.png)
- catalog/ at 320×568: [shots/catalog--320x568.png](shots/catalog--320x568.png)
- catalog/ at 390×844: [shots/catalog--390x844.png](shots/catalog--390x844.png)
- catalog/ at 768×1024: [shots/catalog--768x1024.png](shots/catalog--768x1024.png)
- catalog/ at 844×390: [shots/catalog--844x390.png](shots/catalog--844x390.png)
- catalog/ at 1024×768: [shots/catalog--1024x768.png](shots/catalog--1024x768.png)
- catalog/ at 1366×650: [shots/catalog--1366x650.png](shots/catalog--1366x650.png)
- catalog/ at 1440×900: [shots/catalog--1440x900.png](shots/catalog--1440x900.png)
- catalog/ at 1920×1080: [shots/catalog--1920x1080.png](shots/catalog--1920x1080.png)
- catalog/ at 2560×1440: [shots/catalog--2560x1440.png](shots/catalog--2560x1440.png)
- coffee/keniya-kisii/ at 320×568: [shots/coffee-keniya-kisii--320x568.png](shots/coffee-keniya-kisii--320x568.png)
- coffee/keniya-kisii/ at 390×844: [shots/coffee-keniya-kisii--390x844.png](shots/coffee-keniya-kisii--390x844.png)
- coffee/keniya-kisii/ at 768×1024: [shots/coffee-keniya-kisii--768x1024.png](shots/coffee-keniya-kisii--768x1024.png)
- coffee/keniya-kisii/ at 844×390: [shots/coffee-keniya-kisii--844x390.png](shots/coffee-keniya-kisii--844x390.png)
- coffee/keniya-kisii/ at 1024×768: [shots/coffee-keniya-kisii--1024x768.png](shots/coffee-keniya-kisii--1024x768.png)
- coffee/keniya-kisii/ at 1366×650: [shots/coffee-keniya-kisii--1366x650.png](shots/coffee-keniya-kisii--1366x650.png)
- coffee/keniya-kisii/ at 1440×900: [shots/coffee-keniya-kisii--1440x900.png](shots/coffee-keniya-kisii--1440x900.png)
- coffee/keniya-kisii/ at 1920×1080: [shots/coffee-keniya-kisii--1920x1080.png](shots/coffee-keniya-kisii--1920x1080.png)
- coffee/keniya-kisii/ at 2560×1440: [shots/coffee-keniya-kisii--2560x1440.png](shots/coffee-keniya-kisii--2560x1440.png)

## Checking a change

```bash
npx site-kit studio shoot default --selector '.card__title > .card__link'
```

Run it before the change and after it (`--out <folder>` keeps each run apart; the default is `.site-kit/studio/shots/<board>/`).
It renders every frame of the board, prints the element's font size and box per frame, how many elements of its kind
each page has and how many of them take more than one line, and writes a contact sheet, `sheet.png`.
Sizes come from `design/scale.json`, colours from `design/colors.json`; both are built by `node build/tokens.mjs`.
