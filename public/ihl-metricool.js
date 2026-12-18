(function () {
  'use strict';
  // Public company domain only, matching Google Analytics. Honor Global Privacy Control.
  if (window.__ihlMetricoolInitialized) return;
  var allowedHost = ['www.infinitehomelending.com', 'infinitehomelending.com'].indexOf(window.location.hostname) !== -1;
  var privacyOptOut = navigator.globalPrivacyControl === true;
  if (!allowedHost || privacyOptOut) {
    window.__ihlMetricoolTrack = function () {};
    return;
  }
  window.__ihlMetricoolInitialized = true;

  var HASH = 'c9fe5a1a36ab2df1e3eee1f8a9148f16';
  var campaignKeys = {
    utm_source: true,
    utm_medium: true,
    utm_campaign: true,
    utm_content: true,
    utm_term: true
  };
  var safeValue = /^[a-zA-Z0-9_.\/-]{1,100}$/;
  var lastTracked = '';
  var loading = false;

  function isExcluded(pathname) {
    return /^\/analytics\/?$/i.test(pathname) ||
      /^\/ma-dashboard\/?$/i.test(pathname) ||
      /^\/careers-asset-capture(\/|$)/i.test(pathname);
  }

  // Metricool's published tracker copies document.location.href and document.referrer.
  // It documents no field for a replacement URL, so a page view is sent only when both
  // are already limited to a path and standard campaign labels.
  function addressIsSafe(url) {
    if (url.hash || url.username || url.password) return false;
    var safe = true;
    url.searchParams.forEach(function (value, key) {
      if (!campaignKeys[key] || !safeValue.test(value)) safe = false;
    });
    return safe;
  }

  function currentUrl() {
    try {
      return new URL(window.location.href);
    } catch (_) {
      return null;
    }
  }

  function referrerIsSafe() {
    if (!document.referrer) return true;
    try {
      return addressIsSafe(new URL(document.referrer));
    } catch (_) {
      return false;
    }
  }

  function pageIsTrackable() {
    var url = currentUrl();
    return !!url && !isExcluded(url.pathname) && addressIsSafe(url) && referrerIsSafe();
  }

  function send() {
    if (!window.beTracker || typeof window.beTracker.t !== 'function') return;
    if (!pageIsTrackable()) return;
    var href = window.location.href;
    if (href === lastTracked) return;
    lastTracked = href;
    window.beTracker.t({ hash: HASH });
  }

  function track() {
    if (!pageIsTrackable()) return;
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

  window.__ihlMetricoolTrack = track;
  track();
})();
