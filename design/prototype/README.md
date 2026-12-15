# The prototype (moved)

Since the studio's round 3 the prototype lives in `design/studio/` with the rest of the studio's own work:
`design/studio/prototype.json` (every change not yet made real), `design/studio/drafts/` (Claude's drafts, options and
new pages), `design/studio/comments/` and `design/studio/canvas/` (the canvas pages and what is on them).

That folder is never tracked by git (`.gitignore`), so the studio's work never blocks a `git pull` or a checkout. The
studio keeps its own history of it in the git ref `refs/studio/work` (`npx site-kit studio history`, `restore`).
The dev server shows the site with the prototype; the production build never includes it. Only the studio and its
command line write there; the guide for an agent is site-kit's `studio/guide/`.
