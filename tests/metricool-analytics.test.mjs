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
      return Promise.resolve({
        ok: true,
        text() { return Promise.resolve(trackerSource); },
      });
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
  const href = 'https://www.infinitehomelending.com/about?utm_source=newsletter';
  const result = await settled(fixture({ href, referrer: 'https://example.com/ref' }));
  assert.equal(result.hits.length, 1);
  const payload = decodeURIComponent(result.hits[0].value);
  assert.match(payload, new RegExp(`hash=${HASH}`));
  assert.match(payload, /u=https:\/\/www\.infinitehomelending\.com\/about\?utm_source=newsletter/);
  assert.match(payload, /ref=https:\/\/example\.com\/ref/);
  assert.equal(result.location.href, href);
  assert.equal(result.document.referrer, 'https://example.com/ref');
  result.context.window.__ihlMetricoolTrack();
  await settled(result);
  assert.equal(result.hits.length, 1);
});

test('an unreviewed tracker is not executed', async () => {
  const result = await settled(fixture({ trackerSource: known.replace('c3po.jpg', 'other.jpg') }));
  assert.equal(result.hits.length, 0);
  assert.equal(result.context.window.beTracker, undefined);
});

test('sensitive addresses, referrers, and excluded routes are not transmitted', async () => {
  const cases = [
    { href: 'https://www.infinitehomelending.com/contact?email=private@example.com' },
    { href: 'https://www.infinitehomelending.com/contact?phone=3015550100' },
    { href: 'https://www.infinitehomelending.com/free-consultation#application' },
    { href: 'https://www.infinitehomelending.com/analytics' },
    { href: 'https://www.infinitehomelending.com/ma-dashboard' },
    { href: 'https://www.infinitehomelending.com/careers-asset-capture/guide' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://example.com/ref?phone=3015550100' },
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
  await settled(result);
  assert.equal(result.hits.length, 1);
  assert.doesNotMatch(result.hits[0].value, /email|income|analytics|ma-dashboard/);
});

test('English and Spanish public paths each record one page view', async () => {
  const result = await settled(fixture({ href: 'https://www.infinitehomelending.com/' }));
  result.location.href = 'https://www.infinitehomelending.com/ES';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/knowledge-center/articles/es/guia-preaprobacion-hipotecaria-dmv';
  result.context.window.__ihlMetricoolTrack();
  result.context.window.__ihlMetricoolTrack();
  await settled(result);
  assert.deepEqual(result.hits.map((hit) => decodeURIComponent(hit.value).match(/u=([^&]+)/)[1]), [
    'https://www.infinitehomelending.com/',
    'https://www.infinitehomelending.com/ES',
    'https://www.infinitehomelending.com/knowledge-center/articles/es/guia-preaprobacion-hipotecaria-dmv',
  ]);
});
