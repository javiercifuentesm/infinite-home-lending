import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/ihl-metricool.js', import.meta.url), 'utf8');
const known = source.match(/var KNOWN_TRACKER = '([^']+)';/)[1];
const HASH = 'c9fe5a1a36ab2df1e3eee1f8a9148f16';

function fixture({
  host = 'www.infinitehomelending.com',
  privacy = false,
  href = `https://${host}/about`,
  referrer = '',
  trackerSource = known,
} = {}) {
  const hits = [];
  const location = new URL(href);
  const history = {
    pushState() { throw new Error('history.pushState must not be called'); },
    replaceState() { throw new Error('history.replaceState must not be called'); },
  };
  const document = {
    referrer,
    location,
    createElement() { return {}; },
    head: {
      appendChild(script) {
        if (script.text) vm.runInContext(script.text, context);
      },
    },
  };
  function Image() {
    let stored = '';
    Object.defineProperty(this, 'src', {
      set(value) { stored = String(value); hits.push({ value: stored, href: location.href, referrer: document.referrer }); },
      get() { return stored; },
    });
  }
  const context = {
    URL,
    Promise,
    Function,
    navigator: { globalPrivacyControl: privacy },
    location,
    history,
    document,
    Image,
    fetch() {
      throw new Error('Metricool tracker must not be downloaded at runtime');
    },
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context, hits, location, document };
}

async function settled(result) {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  return result;
}

function trackedUrls(result) {
  return result.hits.map((hit) => decodeURIComponent(hit.value).match(/u=([^&]+)/)[1]);
}

test('the loader does not rewrite history or the referrer', () => {
  assert.doesNotMatch(source, /replaceState|pushState|defineProperty\(document,\s*['"]referrer['"]/);
});

test('preview hosts and Global Privacy Control do not load Metricool', async () => {
  for (const options of [{ host: 'preview.vercel.app', href: 'https://preview.vercel.app/about' }, { privacy: true }]) {
    const result = await settled(fixture(options));
    assert.equal(result.hits.length, 0);
    result.context.window.__ihlMetricoolTrack();
    await settled(result);
    assert.equal(result.hits.length, 0);
  }
});

test('the reviewed script sends one page view and leaves the address untouched', async () => {
  const href = 'https://www.infinitehomelending.com/about';
  const result = await settled(fixture({ href, referrer: 'https://www.infinitehomelending.com/' }));
  assert.equal(result.hits.length, 1);
  const payload = decodeURIComponent(result.hits[0].value);
  assert.match(payload, new RegExp(`hash=${HASH}`));
  assert.match(payload, /u=https:\/\/www\.infinitehomelending\.com\/about/);
  assert.match(payload, /ref=https:\/\/www\.infinitehomelending\.com\//);
  assert.equal(result.location.href, href);
  assert.equal(result.document.referrer, 'https://www.infinitehomelending.com/');
  result.context.window.__ihlMetricoolTrack();
  await settled(result);
  assert.equal(result.hits.length, 1);
  vm.runInContext(source, result.context);
  await settled(result);
  assert.equal(result.hits.length, 1);
});

test('the loader executes only the pinned tracker and does not download it', async () => {
  assert.doesNotMatch(source, /tracker\.metricool\.com\/resources\/be\.js/);
  assert.match(source, /script\.text = KNOWN_TRACKER/);
  const result = await settled(fixture());
  assert.equal(result.hits.length, 1);
  assert.equal(typeof result.context.window.beTracker.t, 'function');
});

test('sensitive, unknown, and parameterized addresses are not transmitted', async () => {
  const cases = [
    { href: 'https://www.infinitehomelending.com/about?utm_source=newsletter' },
    { href: 'https://www.infinitehomelending.com/about?utm_campaign=spring' },
    { href: 'https://www.infinitehomelending.com/about?name=Synthetic%20Borrower' },
    { href: 'https://www.infinitehomelending.com/contact?email=private@example.com' },
    { href: 'https://www.infinitehomelending.com/contact?phone=3015550100' },
    { href: 'https://www.infinitehomelending.com/about?income=250000' },
    { href: 'https://www.infinitehomelending.com/free-consultation' },
    { href: 'https://www.infinitehomelending.com/free-consultation/es' },
    { href: 'https://www.infinitehomelending.com/free-consultation#application' },
    { href: 'https://www.infinitehomelending.com/tools/heloc-planner' },
    { href: 'https://www.infinitehomelending.com/deal-desk' },
    { href: 'https://www.infinitehomelending.com/analytics' },
    { href: 'https://www.infinitehomelending.com/ma-dashboard' },
    { href: 'https://www.infinitehomelending.com/careers-asset-capture/guide' },
    { href: 'https://www.infinitehomelending.com/unknown-route' },
    { href: 'https://www.infinitehomelending.com/solutions/programs/not-a-program' },
    { href: 'https://www.infinitehomelending.com/solutions/programs/constructor' },
    { href: 'https://www.infinitehomelending.com/knowledge-center/articles/en/not-a-published-article' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://www.infinitehomelending.com/free-consultation' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://example.com/ref?phone=3015550100' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://www.infinitehomelending.com/about?email=private@example.com' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://example.com/clients/Synthetic-Borrower' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://example.com/loans/income-250000' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://example.com/' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'http://example.com/' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://example.com:444/' },
  ];
  for (const options of cases) {
    const result = await settled(fixture(options));
    assert.equal(result.hits.length, 0, JSON.stringify(options));
    assert.equal(result.context.window.beTracker, undefined);
  }
});

test('a tracker loaded on a public page does not send an excluded route later', async () => {
  const result = await settled(fixture({ href: 'https://www.infinitehomelending.com/about' }));
  assert.equal(result.hits.length, 1);
  result.location.href = 'https://www.infinitehomelending.com/analytics?email=private@example.com&income=250000';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/ma-dashboard';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/free-consultation';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/tools/heloc-planner';
  result.context.window.__ihlMetricoolTrack();
  await settled(result);
  assert.equal(result.hits.length, 1);
  assert.doesNotMatch(result.hits[0].value, /email|income|analytics|ma-dashboard|free-consultation|heloc-planner/);
});

test('safeguards are rechecked immediately before a page view is sent', async () => {
  const result = await settled(fixture({ href: 'https://www.infinitehomelending.com/about' }));
  assert.equal(result.hits.length, 1);
  result.location.href = 'https://www.infinitehomelending.com/free-consultation?email=private@example.com';
  result.context.window.__ihlMetricoolTrack();
  await settled(result);
  assert.equal(result.hits.length, 1);
});

test('approved public routes and origin-only site referrers each record one page view', async () => {
  const routes = [
    'https://www.infinitehomelending.com/',
    'https://www.infinitehomelending.com/ES',
    'https://www.infinitehomelending.com/about',
    'https://www.infinitehomelending.com/solutions',
    'https://www.infinitehomelending.com/solutions/programs/conventional',
    'https://www.infinitehomelending.com/how-it-works',
    'https://www.infinitehomelending.com/knowledge-center',
    'https://www.infinitehomelending.com/knowledge-center/articles/en/mortgage-preapproval-guide-dmv',
  ];
  for (const href of routes) {
    const result = await settled(fixture({ href, referrer: 'https://infinitehomelending.com/' }));
    assert.equal(result.hits.length, 1, href);
    assert.equal(trackedUrls(result)[0], href);
  }
});

test('the production Spanish homepage includes the Metricool loader and keeps the archived page assets', () => {
  const html = readFileSync(new URL('../public/spanish-home.html', import.meta.url), 'utf8');
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.match(html, /<script defer src="\/ihl-metricool\.js"><\/script>/);
  assert.match(html, /src="\/_ihl-pages\/assets\/main-bUXomKTZ\.js"/);
  assert.match(html, /href="\/_ihl-pages\/assets\/main-0gWJ20Du\.css"/);
  assert.match(html, /Infinite Home Lending en Español/);
  assert.doesNotMatch(html, /tracker\.metricool\.com\/resources\/be\.js/);
  for (const source of ['/ES', '/ES/', '/es', '/es/']) {
    assert.equal(config.rewrites.find((route) => route.source === source)?.destination, '/spanish-home.html');
  }
});

test('English and Spanish public paths each record one page view', async () => {
  const result = await settled(fixture({ href: 'https://www.infinitehomelending.com/' }));
  result.location.href = 'https://www.infinitehomelending.com/ES';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/solutions/programs/conventional';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/how-it-works';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/knowledge-center/articles/es/guia-preaprobacion-hipotecaria-dmv';
  result.context.window.__ihlMetricoolTrack();
  result.context.window.__ihlMetricoolTrack();
  await settled(result);
  assert.deepEqual(trackedUrls(result), [
    'https://www.infinitehomelending.com/',
    'https://www.infinitehomelending.com/ES',
    'https://www.infinitehomelending.com/solutions/programs/conventional',
    'https://www.infinitehomelending.com/how-it-works',
    'https://www.infinitehomelending.com/knowledge-center/articles/es/guia-preaprobacion-hipotecaria-dmv',
  ]);
});
