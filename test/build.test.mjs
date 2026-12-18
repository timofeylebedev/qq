// Unit tests for build pipeline modules, plugins, tokens, digits, and CSS rules parser.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parseCsv, parseGrams, slug } from "../build/data.mjs";
import { check, contrast, fade, ladder } from "../build/tokens.mjs";
import { digitsSVG, litOf } from "../build/digits.mjs";
import { csp, icons, inlineScripts } from "../build/plugins.js";
import { evaluateRules, parseCssBlocks } from "../build/rules.mjs";
import { ROOT } from "../build/lib.mjs";

describe("build/data.mjs", () => {
  it("parses RFC-4180 CSV with UTF-8 BOM, quoted commas, doubled quotes, and CRLF", () => {
    const raw = '\uFEFFID,Название,Описание\r\n1,"Кофе, №1","С нотами ""шоколада""\r\nи ягод"\r\n\r\n';
    const rows = parseCsv(raw);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].ID, "1");
    assert.equal(rows[0]["Название"], "Кофе, №1");
    assert.equal(rows[0]["Описание"], 'С нотами "шоколада"\nи ягод');
  });

  it("returns empty array for blank CSV", () => {
    assert.deepEqual(parseCsv(""), []);
    assert.deepEqual(parseCsv("   \n  "), []);
  });

  it("parses Russian weights including decimal comma kilograms", () => {
    assert.equal(parseGrams("200 г"), 200);
    assert.equal(parseGrams("1 кг"), 1000);
    assert.equal(parseGrams("0,5 кг"), 500);
    assert.ok(Number.isNaN(parseGrams("пачка")));
  });

  it("transliterates slugs and strips editorial brackets", () => {
    assert.equal(slug("Кения Кисии [тест]"), "keniya-kisii");
    assert.equal(slug("Q-Optimistic (NEW)"), "q-optimistic");
  });
});

describe("build/tokens.mjs", () => {
  it("computes WCAG contrast including 3- and 4-digit hex shorthands", () => {
    assert.ok(Math.abs(contrast("#000", "#fff") - 21) < 0.01);
    assert.ok(Math.abs(contrast("#000000", "#ffffff") - 21) < 0.01);
    assert.ok(contrast("#2d2f33", "#ffffff") > 12);
  });

  it("rejects invalid fade stop counts and missing colour tokens", () => {
    assert.throws(() => fade("#000000", { curve: [0.5, 0, 0.5, 1], stops: 1 }), /stops/);
    assert.throws(
      () =>
        check(
          { ladder: { steps: [[4, 16]] }, range: { from: 320, to: 1440 }, type: { roles: {}, relations: { min: 1.125, pairs: [] } }, space: { roles: {} } },
          { colors: { ink: "#2d2f33" }, contrast: { pairs: [["ink", "missing", 4.5]] } }
        ),
      /missing/
    );
  });

  it("expands ladder steps monotonically", () => {
    const steps = ladder({ ladder: { steps: [[4, 12], [8, 28]] } });
    assert.deepEqual(steps, [0, 4, 8, 12, 20, 28]);
  });
});

describe("build/digits.mjs", () => {
  it("never lights segments for non-digit characters", () => {
    const opts = { tail6: true, tail9: true, hook7: false };
    assert.equal(litOf(opts, -1), "");
    assert.equal(litOf(opts, NaN), "");
    const svg = digitsSVG("A:1", { lit: true });
    // Only digit '1' (2 segments) and colon (1 path) should have class "sg on"
    const litMatches = svg.match(/class="sg on"/g) || [];
    assert.equal(litMatches.length, 3);
  });
});

describe("build/plugins.js", () => {
  it("preserves $& and $$ sequences in inlined scripts without regex replacement corruption", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "qq-plugin-test-"));
    try {
      const scriptPath = join(tmp, "sample.js");
      writeFileSync(scriptPath, 'window.__x = "$& $$ $\'`";');
      const plugin = inlineScripts(ROOT);
      plugin.configResolved({ command: "serve" });
      const html = await plugin.transformIndexHtml.handler(
        '<head><script data-inline src="./sample.js"></script></head>',
        { filename: join(tmp, "index.html") }
      );
      assert.ok(html.includes('window.__x = "$& $$ $\'`";'), `Corrupted inline output: ${html}`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("preserves studio data-sk attributes when expanding SVG icons", () => {
    const plugin = icons(join(ROOT, "src/assets/icons"));
    const out = plugin.transformIndexHtml.handler(
      '<body><svg data-icon="info" data-sk="home.mjs:29:1" class="ic"></svg></body>'
    );
    assert.ok(out.includes('data-sk="home.mjs:29:1"'));
    assert.ok(out.includes('<symbol id="i-info"'));
    assert.ok(out.includes('<use href="#i-info"/>'));
  });

  it("injects CSP with deduplicated sha256 hashes and throws if charset meta is absent", () => {
    const plugin = csp();
    const html = plugin.transformIndexHtml.handler(
      '<html><head><meta charset="utf-8"><script>1+1</script><script>1+1</script><script type="application/json">{"a":1}</script></head></html>'
    );
    const hashes = html.match(/'sha256-[^']+'/g) || [];
    assert.equal(hashes.length, 1);
    assert.throws(() => plugin.transformIndexHtml.handler("<html><head></head></html>"), /charset/);
  });
});

describe("build/rules.mjs", () => {
  it("parses selectors accurately inside nested @media and @container blocks", () => {
    const css = `
      @media (--mouse) {
        .card:hover .pack__img { scale: 1.04; }
      }
      @container col (width >= 58rem) {
        .hero__grid::before, .hero__grid::after { left: calc(50% - 50vw); }
      }
    `;
    const blocks = parseCssBlocks(css, "test.css");
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].selector, ".card:hover .pack__img");
    assert.equal(blocks[0].atRule, "@media (--mouse)");
    assert.equal(blocks[1].selector, ".hero__grid::before, .hero__grid::after");
    assert.equal(blocks[1].atRule, "@container col (width >= 58rem)");
  });

  it("preserves parent declarations and expands & selectors in CSS nesting", () => {
    const css = `
      .card {
        color: #ff0000;
        &:hover {
          transform: translateY(2px);
        }
      }
    `;
    const blocks = parseCssBlocks(css, "nest.css");
    assert.equal(blocks.length, 2);
    const parent = blocks.find((b) => b.selector === ".card");
    const child = blocks.find((b) => b.selector === ".card:hover");
    assert.ok(parent?.body.includes("#ff0000"), "Parent own declarations must not be dropped");
    assert.ok(child?.body.includes("transform"), "Nested & selector must expand against parent");
  });

  it("passes all 12 design-system code rules on the current repository", () => {
    const results = evaluateRules();
    assert.equal(results.length, 12);
    for (const rule of results) {
      assert.deepEqual(rule.fails, [], `Rule "${rule.title}" failed: ${rule.fails.join(", ")}`);
    }
  });
});
