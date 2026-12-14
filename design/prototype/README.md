# The prototype

What the studio (`npm run studio`) and Claude change before it is made real: `prototype.json` (every change, in
order: a style of one element, of a component's rule, a token; a duplicated, moved, deleted or inserted element; a
text) and `drafts/` (Claude's drafts, options and new pages). The dev server shows the site with it; the production
build never includes it. «Make it real» in the studio turns it into the site's code and empties it again.

Only the studio and its command line write here (`npx site-kit studio proto`, `style`, `token`, `text`, `option`,
`draft`, `page`, `keep`, `discard`, `real`); the guide for an agent is site-kit's `studio/guide/`.
