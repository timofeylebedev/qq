# Comments on the canvas (moved)

Since the studio's round 3 the comments are in `design/studio/comments/`, one file per comment, with the rest of the
studio's own work (never tracked by git: see `design/prototype/README.md`). An agent finds the open ones for Claude
with `npx site-kit studio comments --open --claude` and answers on the canvas (site-kit's `studio/guide/`); only a
comment of kind `make-real` asks for code, in a branch and a pull request.
