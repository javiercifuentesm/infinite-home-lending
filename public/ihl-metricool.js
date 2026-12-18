(function () {
  'use strict';
  // Match the existing GA4 gate: public company domain only, and honor Global Privacy Control.
  if (!['www.infinitehomelending.com', 'infinitehomelending.com'].includes(window.location.hostname)) return;
  if (navigator.globalPrivacyControl === true || window.__ihlMetricoolInitialized) return;
  window.__ihlMetricoolInitialized = true;

  var HASH = 'c9fe5a1a36ab2df1e3eee1f8a9148f16';
  var campaignKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var lastTracked = '';
  var loading = false;
  var nativePush = window.history.pushState;
  var nativeReplace = window.history.replaceState;

  function isExcluded(pathname) {
    return /^\/analytics\/?$/i.test(pathname) ||
      /^\/ma-dashboard\/?$/i.test(pathname) ||
      /^\/careers-asset-capture(\/|$)/i.test(pathname);
  }

  function cleanLocation() {
    var url = new URL(window.location.href);
    var safe = new URL(url.origin + url.pathname);
    campaignKeys.forEach(function (key) {
      var value = url.searchParams.get(key);
      if (value && /^[a-zA-Z0-9_.\/-]{1,100}$/.test(value)) safe.searchParams.set(key, value);
    });
    return safe.href;
  }

  function cleanReferrer() {
    try {
      var ref = new URL(document.referrer);
      return ref.origin + ref.pathname;
    } catch (_) {
      return '';
    }
  }

  function send() {
    if (!window.beTracker || typeof window.beTracker.t !== 'function') return;
    if (isExcluded(window.location.pathname)) return;
    var cleaned = cleanLocation();
    if (cleaned === lastTracked) return;
    lastTracked = cleaned;

    var current = window.location.pathname + window.location.search + window.location.hash;
    var safe = new URL(cleaned);
    var safePath = safe.pathname + safe.search;
    var referrer = cleanReferrer();
    try {
      Object.defineProperty(document, 'referrer', {
        configurable: true,
        get: function () { return referrer; }
      });
    } catch (_) {}

    // Metricool records document.location.href. Show it only the cleaned URL for this call.
    if (safePath !== current) nativeReplace.call(window.history, window.history.state, '', safePath);
    try {
      window.beTracker.t({ hash: HASH });
    } finally {
      if (safePath !== current) nativeReplace.call(window.history, window.history.state, '', current);
    }
  }

  function ensureLoaded() {
    if (window.beTracker) {
      send();
      return;
    }
    if (loading) return;
    loading = true;
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://tracker.metricool.com/resources/be.js';
    script.onload = function () { send(); };
    document.head.appendChild(script);
  }

  function onRoute() {
    if (isExcluded(window.location.pathname)) return;
    ensureLoaded();
  }

  window.history.pushState = function () {
    var result = nativePush.apply(window.history, arguments);
    onRoute();
    return result;
  };
  window.history.replaceState = function () {
    var result = nativeReplace.apply(window.history, arguments);
    onRoute();
    return result;
  };
  window.addEventListener('popstate', onRoute);

  if (!isExcluded(window.location.pathname)) ensureLoaded();
})();
