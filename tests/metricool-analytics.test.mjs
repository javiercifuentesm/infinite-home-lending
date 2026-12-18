import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/ihl-metricool.js', import.meta.url), 'utf8');
const HASH = 'c9fe5a1a36ab2df1e3eee1f8a9148f16';

function fixture({
  host = 'www.infinitehomelending.com',
  privacy = false,
  href = `https://${host}/about`,
  referrer = 'https://example.com/ref',
} = {}) {
  const scripts = [];
  const hits = [];
  const location = new URL(href);
  const history = {
    pushState() { throw new Error('history.pushState must not be called'); },
    replaceState() { throw new Error('history.replaceState must not be called'); },
  };
  const document = {
    referrer,
    createElement() { return {}; },
    head: { appendChild(script) { scripts.push(script); } },
  };
  const window = {
    location,
    history,
    beTracker: {
      t(payload) {
        hits.push({ payload, href: location.href, referrer: document.referrer });
      },
    },
  };
  const context = {
    URL,
    navigator: { globalPrivacyControl: privacy },
    window,
    document,
    history,
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context, scripts, hits, location, document };
}

test('the loader does not rewrite history or the referrer', () => {
  assert.doesNotMatch(source, /replaceState|pushState|defineProperty|document\.referrer\s*=/);
});

test('preview hosts and Global Privacy Control do not initialize Metricool', () => {
  for (const options of [{ host: 'preview.vercel.app', href: 'https://preview.vercel.app/about' }, { privacy: true }]) {
    const result = fixture(options);
    assert.equal(result.scripts.length, 0);
    assert.equal(result.hits.length, 0);
    assert.equal(result.context.window.__ihlMetricoolInitialized, undefined);
    result.context.window.__ihlMetricoolTrack();
    assert.equal(result.hits.length, 0);
  }
});

test('a safe public page sends only the official hash and leaves the address untouched', () => {
  const href = 'https://www.infinitehomelending.com/about?utm_source=newsletter&utm_campaign=spring';
  const result = fixture({ href, referrer: 'https://example.com/ref?utm_medium=email' });
  assert.equal(result.hits.length, 1);
  assert.equal(result.hits[0].payload.hash, HASH);
  assert.deepEqual(Object.keys(result.hits[0].payload), ['hash']);
  assert.equal(result.hits[0].href, href);
  assert.equal(result.location.href, href);
  assert.equal(result.document.referrer, 'https://example.com/ref?utm_medium=email');
  result.context.window.__ihlMetricoolTrack();
  assert.equal(result.hits.length, 1);
});

test('sensitive page addresses and referrers are not transmitted', () => {
  const cases = [
    { href: 'https://www.infinitehomelending.com/contact?email=private@example.com&income=250000' },
    { href: 'https://www.infinitehomelending.com/contact?phone=3015550100' },
    { href: 'https://www.infinitehomelending.com/free-consultation#application' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://example.com/ref?phone=3015550100' },
    { href: 'https://www.infinitehomelending.com/about', referrer: 'https://user:secret@example.com/ref' },
  ];
  for (const options of cases) {
    const result = fixture(options);
    assert.equal(result.hits.length, 0, JSON.stringify(options));
    assert.equal(result.scripts.length, 0);
    assert.equal(result.location.href, options.href);
  }
});

test('internal dashboards are skipped and a later public route is tracked once', () => {
  const result = fixture({ href: 'https://www.infinitehomelending.com/analytics?pwd=secret' });
  assert.equal(result.hits.length, 0);
  result.location.href = 'https://www.infinitehomelending.com/about';
  result.context.window.__ihlMetricoolTrack();
  assert.equal(result.hits.length, 1);
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/ma-dashboard';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/careers-asset-capture/guide';
  result.context.window.__ihlMetricoolTrack();
  assert.equal(result.hits.length, 1);
  assert.equal(result.hits[0].href, 'https://www.infinitehomelending.com/about');
});

test('English and Spanish public paths each record one page view', () => {
  const result = fixture({ href: 'https://www.infinitehomelending.com/' });
  result.location.href = 'https://www.infinitehomelending.com/ES';
  result.context.window.__ihlMetricoolTrack();
  result.location.href = 'https://www.infinitehomelending.com/knowledge-center/articles/es/credit-guide-es';
  result.context.window.__ihlMetricoolTrack();
  result.context.window.__ihlMetricoolTrack();
  assert.deepEqual(result.hits.map((hit) => hit.href), [
    'https://www.infinitehomelending.com/',
    'https://www.infinitehomelending.com/ES',
    'https://www.infinitehomelending.com/knowledge-center/articles/es/credit-guide-es',
  ]);
});

test('the official tracker script is requested once when it is not already present', () => {
  const scripts = [];
  const location = new URL('https://www.infinitehomelending.com/');
  const window = { location };
  const context = {
    URL,
    navigator: { globalPrivacyControl: false },
    window,
    document: {
      referrer: '',
      createElement() { return {}; },
      head: { appendChild(script) { scripts.push(script); } },
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  vm.runInContext(source, context);
  context.window.__ihlMetricoolTrack();
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://tracker.metricool.com/resources/be.js');
});
