(function () {
  'use strict';
  // Use the existing IHL property only on the public company domain.
  if (!['www.infinitehomelending.com', 'infinitehomelending.com'].includes(window.location.hostname)) return;
  if (navigator.globalPrivacyControl === true || window.__ihlGaInitialized) return;
  window.__ihlGaInitialized = true;

  var id = 'G-K85SCXC7Y6';
  var campaignKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  function cleanLocation() {
    var url = new URL(window.location.href);
    var safe = new URL(url.origin + url.pathname);
    campaignKeys.forEach(function (key) {
      var value = url.searchParams.get(key);
      if (value && /^[a-zA-Z0-9_.\/-]{1,100}$/.test(value)) safe.searchParams.set(key, value);
    });
    return safe.href;
  }
  var referrer = '';
  try { var ref = new URL(document.referrer); referrer = ref.origin + ref.pathname; } catch (_) {}
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id, {
    page_location: cleanLocation(),
    page_referrer: referrer,
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  });
  var tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.appendChild(tag);

  var leadSent = false;
  document.addEventListener('ihl:consultation-success', function (event) {
    if (leadSent) return;
    leadSent = true;
    var params = new URLSearchParams(window.location.search);
    var campaign = params.get('utm_campaign') || '';
    var language = event.detail && event.detail.language === 'es' ? 'es' : 'en';
    // Deliberately exclude names, email, phone, notes and loan/credit details.
    var fields = { send_to: id, form_name: 'free_consultation', content_language: language };
    if (/^[a-z0-9-]{1,100}$/.test(campaign)) fields.content_id = campaign;
    if (/^blog-qa/.test(campaign)) { fields.debug_mode = true; fields.ihl_test = true; }
    window.gtag('event', 'generate_lead', fields);
  });
})();
