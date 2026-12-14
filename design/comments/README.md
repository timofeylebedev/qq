# Comments on the canvas

One file per comment of the studio (`npm run studio`, the C key): where it is (the page, the element, the spot), its
thread (Tim and Claude) and whether it is open, resolved or done. A comment «for Claude» is a request: an agent finds
the open ones with `npx site-kit studio comments --open --claude`, answers in the thread and makes the change in the
prototype (`design/prototype/`), never in the site's code (site-kit's `studio/guide/`).
