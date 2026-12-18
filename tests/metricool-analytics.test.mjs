import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/ihl-metricool.js', import.meta.url), 'utf8');

function fixture({
  host = 'www.infinitehomelending.com',
  privacy = false,
  href = 'https://www.infinitehomelending.com/about?utm_source=newsletter&email=private%40example.com&income=250000',
  referrer = 'https://example.com/ref?phone=3015550100',
} = {}) {
  const scripts = [];
  const hits = [];
  const listeners = {};
  const location = new URL(href);
  const history = {
    state: null,
    pushState(_state, _title, url) {
      if (url) location.href = new URL(url, location.origin).href;
    },
    replaceState(_state, _title, url) {
      if (url) location.href = new URL(url, location.origin).href;
    },
  };
  const document = {
    referrer,
    createElement() { return {}; },
    head: { appendChild(script) { scripts.push(script); } },
  };
  const window = {
    location,
    history,
    addEventListener(name, fn) { listeners[name] = fn; },
    beTracker: {
      t(payload) {
        hits.push({
          hash: payload.hash,
          href: location.href,
          referrer: document.referrer,
        });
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
  window.window = window;
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context, scripts, hits, listeners, location, history };
}

test('preview hosts and Global Privacy Control do not initialize Metricool', () => {
  for (const options of [{ host: 'preview.vercel.app', href: 'https://preview.vercel.app/about' }, { privacy: true }]) {
    const fixtureResult = fixture(options);
    assert.equal(fixtureResult.scripts.length, 0);
    assert.equal(fixtureResult.hits.length, 0);
    assert.equal(fixtureResult.context.window.__ihlMetricoolInitialized, undefined);
  }
});

test('initial page view uses the official hash and drops sensitive query values', () => {
  const result = fixture();
  assert.equal(result.hits.length, 1);
  assert.equal(result.hits[0].hash, 'c9fe5a1a36ab2df1e3eee1f8a9148f16');
  assert.equal(result.hits[0].href, 'https://www.infinitehomelending.com/about?utm_source=newsletter');
  assert.equal(result.hits[0].referrer, 'https://example.com/ref');
  assert.equal(result.location.href, 'https://www.infinitehomelending.com/about?utm_source=newsletter&email=private%40example.com&income=250000');
  vm.runInContext(source, result.context);
  assert.equal(result.hits.length, 1);
});

test('internal dashboards are not tracked, and a later public route is tracked once', () => {
  const result = fixture({ href: 'https://www.infinitehomelending.com/analytics?pwd=secret' });
  assert.equal(result.hits.length, 0);
  result.history.pushState({}, '', '/about');
  assert.equal(result.hits.length, 1);
  assert.equal(result.hits[0].href, 'https://www.infinitehomelending.com/about');
  result.history.pushState({}, '', '/about');
  result.history.replaceState({}, '', '/about');
  assert.equal(result.hits.length, 1);
  result.history.pushState({}, '', '/ma-dashboard');
  result.history.pushState({}, '', '/careers-asset-capture/guide');
  assert.equal(result.hits.length, 1);
});

test('the official tracker script is requested once when it is not already present', () => {
  const scripts = [];
  const location = new URL('https://www.infinitehomelending.com/');
  const history = { state: null, pushState() {}, replaceState() {} };
  const window = {
    location,
    history,
    addEventListener() {},
  };
  const context = {
    URL,
    navigator: { globalPrivacyControl: false },
    window,
    document: {
      referrer: '',
      createElement() { return {}; },
      head: { appendChild(script) { scripts.push(script); } },
    },
    history,
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  vm.runInContext(source, context);
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://tracker.metricool.com/resources/be.js');
});

test('English and Spanish public paths each record one page view', () => {
  const result = fixture({ href: 'https://www.infinitehomelending.com/' });
  result.history.pushState({}, '', '/ES');
  result.history.pushState({}, '', '/knowledge-center/articles/es/credit-guide-es');
  assert.deepEqual(result.hits.map((hit) => hit.href), [
    'https://www.infinitehomelending.com/',
    'https://www.infinitehomelending.com/ES',
    'https://www.infinitehomelending.com/knowledge-center/articles/es/credit-guide-es',
  ]);
});
