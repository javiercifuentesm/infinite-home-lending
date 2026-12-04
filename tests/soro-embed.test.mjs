import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

function walk(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`;
    const s = statSync(join(root, rel));
    if (s.isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

test("Soro embed is referenced only by the insights component", () => {
  const files = [...walk("src"), "index.html", "es-home.html", "social-preview.html", ...walk("public")].filter(
    (f) => /\.(tsx?|jsx?|html|css|json|xml|txt)$/.test(f),
  );
  const hits = files.filter((f) => /trysoro\.com/i.test(read(f)));
  assert.deepEqual(hits, ["src/components/insights/SoroBlogEmbed.tsx"]);
});

test("HTML shells do not load Soro globally", () => {
  for (const f of ["index.html", "es-home.html", "social-preview.html"]) {
    assert.doesNotMatch(read(f), /soro/i, `${f} must not load Soro`);
  }
});

test("route exists once and is not shadowed by individual-link rewrites", () => {
  const app = read("src/App.tsx");
  assert.equal((app.match(/path="\/mortgage-insights"/g) ?? []).length, 1);
  const config = JSON.parse(read("vercel.json"));
  const registry = JSON.parse(read("config/individual-link-routes.json"));
  const rx = (source) => new RegExp(`^${source.replace(/:\w+\*/g, ".*").replace(/:\w+/g, "[^/]+")}$`);
  for (const r of config.rewrites) {
    if (r.source.startsWith("/(")) continue; // SPA fallback
    assert.ok(!rx(r.source).test("/mortgage-insights"), `rewrite ${r.source} would capture /mortgage-insights`);
  }
  assert.ok(!registry.rewrites.some((r) => r.source.includes("mortgage-insights")));
});

test("page is not in the sitemap until articles are approved and published", () => {
  assert.doesNotMatch(read("public/sitemap.xml"), /mortgage-insights/);
});

test("embed state defaults protect indexing and clean up page-level edits", () => {
  const page = read("src/pages/MortgageInsights.tsx");
  assert.match(page, /noindex,follow/);
  const embed = read("src/components/insights/SoroBlogEmbed.tsx");
  assert.match(embed, /soro-blog-jsonld/);
  assert.match(embed, /script\.remove\(\)/);
});

test("Knowledge Center hides the Mortgage Insights link by default", () => {
  const kc = read("src/pages/KnowledgeCenter.tsx");
  assert.match(kc, /VITE_ENABLE_SORO_INSIGHTS_LINK === "true"/);
});

test("English and Spanish strings exist for every insights key", () => {
  const keys = (src) => new Set([...src.matchAll(/"((?:insights\.|knowledge\.insightsLink)[^"]*)":/g)].map((m) => m[1]));
  const en = keys(read("src/i18n/en.ts"));
  const es = keys(read("src/i18n/es.ts"));
  assert.ok(en.size >= 15);
  assert.deepEqual([...en].sort(), [...es].sort());
});
