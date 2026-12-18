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
  var publicHosts = {
    'www.infinitehomelending.com': true,
    'infinitehomelending.com': true
  };
  var approvedPaths = {
    '/': true,
    '/ES': true,
    '/es': true,
    '/about': true,
    '/solutions': true,
    '/how-we-work': true,
    '/how-it-works': true,
    '/knowledge-center': true,
    '/knowledge-center/articles/en': true,
    '/knowledge-center/articles/es': true
  };
  var approvedPrograms = {
    conventional: true,
    fha: true,
    va: true,
    usda: true,
    refinance: true,
    'cash-out-refinance': true,
    heloc: true,
    reverse: true,
    'non-qm': true,
    dscr: true,
    'foreign-national': true,
    'bank-statement': true,
    '1099-income': true,
    'dpa-advantage': true,
    'asset-depletion': true,
    'pl-loan': true,
    'fha-repair-escrow': true,
    'fha-203k-limited': true
  };
  // No external origin is approved for this release. Origin-only HTTPS referrers
  // can be added here later; every other external referrer is rejected.
  var approvedExternalOrigins = {};
  var approvedArticles = {
    '/knowledge-center/articles/en/how-credit-score-affects-mortgage-rates': true,
    '/knowledge-center/articles/es/como-puntaje-credito-influye-tasas-hipotecarias': true,
    '/knowledge-center/articles/en/home-buyer-financing-options': true,
    '/knowledge-center/articles/es/opciones-financiamiento-compra-vivienda-dmv': true,
    '/knowledge-center/articles/en/how-home-financing-works-dmv': true,
    '/knowledge-center/articles/es/como-funciona-financiamiento-vivienda-dmv': true,
    '/knowledge-center/articles/en/home-purchase-mortgage-calculator': true,
    '/knowledge-center/articles/es/calculadora-hipoteca-compra-vivienda': true,
    '/knowledge-center/articles/en/maximum-financing-amount-home-purchase': true,
    '/knowledge-center/articles/es/monto-maximo-financiamiento-compra-vivienda': true,
    '/knowledge-center/articles/en/mortgage-loan-origination-fee-calculator': true,
    '/knowledge-center/articles/es/calculadora-cargos-originacion-hipotecaria': true,
    '/knowledge-center/articles/en/mortgage-loan-origination-process': true,
    '/knowledge-center/articles/es/proceso-originacion-prestamo-hipotecario': true,
    '/knowledge-center/articles/en/mortgage-preapproval-guide-dmv': true,
    '/knowledge-center/articles/es/guia-preaprobacion-hipotecaria-dmv': true
  };
  var lastTracked = '';
  var loading = false;

  function isOwn(map, key) {
    return Object.prototype.hasOwnProperty.call(map, key) && map[key] === true;
  }

  function normalizePath(pathname) {
    if (!pathname) return '';
    var path = String(pathname).replace(/\/+$/, '');
    return path === '' ? '/' : path;
  }

  function isApprovedPath(pathname) {
    var path = normalizePath(pathname);
    if (isOwn(approvedPaths, path) || isOwn(approvedArticles, path)) return true;
    var program = path.match(/^\/solutions\/programs\/([a-z0-9-]+)$/);
    return !!(program && isOwn(approvedPrograms, program[1]));
  }

  function isOriginOnly(url) {
    return (url.pathname === '/' || url.pathname === '') &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password &&
      url.port === '';
  }

  function addressHasExtraParts(url) {
    return url.href.indexOf('?') !== -1 ||
      url.href.indexOf('#') !== -1 ||
      !!url.username ||
      !!url.password ||
      (url.protocol !== 'https:' && url.protocol !== 'http:');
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
      var referrer = new URL(document.referrer);
      if (isOwn(publicHosts, referrer.hostname)) {
        if (addressHasExtraParts(referrer)) return false;
        return isApprovedPath(referrer.pathname);
      }
      return referrer.protocol === 'https:' &&
        isOriginOnly(referrer) &&
        isOwn(approvedExternalOrigins, referrer.origin);
    } catch (_) {
      return false;
    }
  }

  function safeguardsAllowTracking() {
    if (['www.infinitehomelending.com', 'infinitehomelending.com'].indexOf(window.location.hostname) === -1) return false;
    if (navigator.globalPrivacyControl === true) return false;
    var url = currentUrl();
    return !!url &&
      isOwn(publicHosts, url.hostname) &&
      !addressHasExtraParts(url) &&
      isApprovedPath(url.pathname) &&
      referrerIsSafe();
  }

  function send() {
    if (!window.beTracker || typeof window.beTracker.t !== 'function') return;
    if (Function.prototype.toString.call(window.beTracker.t).replace(/\s/g, '') !== KNOWN_FUNCTION.replace(/\s/g, '')) return;
    if (!safeguardsAllowTracking()) return;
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
    if (!safeguardsAllowTracking()) return;
    if (window.beTracker) {
      send();
      return;
    }
    if (loading || typeof window.fetch !== 'function') return;
    loading = true;
    window.fetch('https://tracker.metricool.com/resources/be.js', { credentials: 'omit', cache: 'no-store' })
      .then(function (response) { return response.ok ? response.text() : ''; })
      .then(function (code) {
        loading = false;
        executeKnownTracker(code);
      })
      .catch(function () { loading = false; });
  }

  function track() {
    if (!safeguardsAllowTracking()) return;
    loadKnownTracker();
  }

  window.__ihlMetricoolTrack = track;
  track();
})();
