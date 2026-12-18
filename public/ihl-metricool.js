(function () {
  'use strict';
  if (window.__ihlMetricoolInitialized) return;
  var allowedHost = ['www.infinitehomelending.com', 'infinitehomelending.com'].indexOf(window.location.hostname) !== -1;
  var privacyOptOut = navigator.globalPrivacyControl === true;
  if (!allowedHost || privacyOptOut) {
    window.__ihlMetricoolTrack = function () {};
    return;
  }
  window.__ihlMetricoolInitialized = true;

  var HASH = 'c9fe5a1a36ab2df1e3eee1f8a9148f16';
  // Reviewed in Chrome on December 18, 2026. This version sends only inside t().
  // A different response is not executed.
  var KNOWN_TRACKER = 'beTracker={t:function(a){"undefined"==typeof a&&(a={}),a.u=document.location.href,a.bw=window.innerWidth,a.bh=window.innerHeight,document.referrer&&""!=document.referrer&&(a.ref=document.referrer);var b=[];for(var c in a)a.hasOwnProperty(c)&&b.push(encodeURIComponent(c)+"="+encodeURIComponent(a[c]));var d=new Image;d.src="https://tracker.metricool.com/c3po.jpg?"+b.join("&")}};';
  var KNOWN_FUNCTION = 'function(a){"undefined"==typeof a&&(a={}),a.u=document.location.href,a.bw=window.innerWidth,a.bh=window.innerHeight,document.referrer&&""!=document.referrer&&(a.ref=document.referrer);var b=[];for(var c in a)a.hasOwnProperty(c)&&b.push(encodeURIComponent(c)+"="+encodeURIComponent(a[c]));var d=new Image;d.src="https://tracker.metricool.com/c3po.jpg?"+b.join("&")}';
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
    if (Function.prototype.toString.call(window.beTracker.t).replace(/\s/g, '') !== KNOWN_FUNCTION.replace(/\s/g, '')) return;
    if (!pageIsTrackable()) return;
    var href = window.location.href;
    if (href === lastTracked) return;
    lastTracked = href;
    window.beTracker.t({ hash: HASH });
  }

  function executeKnownTracker(code) {
    if (code !== KNOWN_TRACKER) return;
    var script = document.createElement('script');
    script.text = code;
    document.head.appendChild(script);
    send();
  }

  function loadKnownTracker() {
    if (window.beTracker) {
      send();
      return;
    }
    if (loading || typeof window.fetch !== 'function') return;
    loading = true;
    window.fetch('https://tracker.metricool.com/resources/be.js', { credentials: 'omit', cache: 'no-store' })
      .then(function (response) { return response.ok ? response.text() : ''; })
      .then(executeKnownTracker)
      .catch(function () {});
  }

  function track() {
    if (!pageIsTrackable()) return;
    loadKnownTracker();
  }

  window.__ihlMetricoolTrack = track;
  track();
})();
