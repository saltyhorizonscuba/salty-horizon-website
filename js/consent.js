/* Cookie consent (Google Consent Mode v2) + click-to-load Google Map.
   The gtag snippet in each page <head> grants consent by default, except in the EU/EEA,
   UK and Switzerland (Consent Mode "region") where it is denied; it also restores a previous choice.
   This file shows the banner only to visitors whose time zone is in those countries
   (no geolocation request; the footer link opens it for anyone), stores the choice
   and sends the update to Google. Nothing here is loaded from a third party. */
(function(){
  'use strict';
  var KEY = 'sh_consent';
  var L = (document.documentElement.lang || 'en').slice(0, 2);
  var TXT = {
    en: {
      msg: 'We use cookies to measure visits and the performance of our ads. You choose.',
      more: 'Privacy policy', ok: 'Accept', no: 'Decline', label: 'Cookie preferences'
    },
    fr: {
      msg: "Nous utilisons des cookies pour mesurer la fréquentation et l'efficacité de nos publicités. Vous choisissez.",
      more: 'Politique de confidentialité', ok: 'Accepter', no: 'Refuser', label: 'Préférences cookies'
    },
    es: {
      msg: 'Usamos cookies para medir las visitas y el rendimiento de nuestros anuncios. Tú decides.',
      more: 'Política de privacidad', ok: 'Aceptar', no: 'Rechazar', label: 'Preferencias de cookies'
    }
  };
  var T = TXT[L] || TXT.en;

  // Time zones of the EU/EEA, UK and Switzerland. Unknown time zone: show the banner.
  var ZONES = /^(Europe\/(Amsterdam|Athens|Belfast|Berlin|Bratislava|Brussels|Bucharest|Budapest|Busingen|Copenhagen|Dublin|Helsinki|Lisbon|Ljubljana|London|Luxembourg|Madrid|Malta|Mariehamn|Nicosia|Oslo|Paris|Prague|Riga|Rome|Sofia|Stockholm|Tallinn|Vaduz|Vienna|Vilnius|Warsaw|Zagreb|Zurich)|Atlantic\/(Azores|Canary|Madeira|Reykjavik)|Asia\/(Famagusta|Nicosia)|Africa\/Ceuta|Arctic\/Longyearbyen)$/;
  function consentRequired(){
    try { var z = Intl.DateTimeFormat().resolvedOptions().timeZone; return !z || ZONES.test(z); }
    catch (e) { return true; }
  }
  window.shConsentRequired = consentRequired();

  function read(){ try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function write(v){ try { localStorage.setItem(KEY, v); } catch (e) {} }

  function apply(v){
    if (typeof window.gtag !== 'function') return;
    var s = v === 'granted' ? 'granted' : 'denied';
    window.gtag('consent', 'update', {
      ad_storage: s, ad_user_data: s, ad_personalization: s, analytics_storage: s
    });
  }

  function privacyHref(){
    var a = document.querySelector('.footer-legal a[href*="privacy"]');
    return a ? a.getAttribute('href') : 'privacy.html';
  }

  var banner = null;
  function close(){ if (banner && banner.parentNode) banner.parentNode.removeChild(banner); banner = null; }

  function choose(v){
    write(v);
    apply(v);
    try{ if (typeof window.shSourceConsentChanged === 'function') window.shSourceConsentChanged(); }catch(e){}
    close();
  }

  function show(){
    if (banner) return;
    banner = document.createElement('div');
    banner.className = 'consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', T.label);
    var p = document.createElement('p');
    p.appendChild(document.createTextNode(T.msg + ' '));
    var a = document.createElement('a');
    a.href = privacyHref();
    a.textContent = T.more;
    p.appendChild(a);
    var box = document.createElement('div');
    box.className = 'consent__btns';
    var no = document.createElement('button');
    no.type = 'button'; no.className = 'consent__btn'; no.textContent = T.no;
    no.addEventListener('click', function(){ choose('denied'); });
    var ok = document.createElement('button');
    ok.type = 'button'; ok.className = 'consent__btn consent__btn--ok'; ok.textContent = T.ok;
    ok.addEventListener('click', function(){ choose('granted'); });
    box.appendChild(no); box.appendChild(ok);
    banner.appendChild(p); banner.appendChild(box);
    document.body.appendChild(banner);
  }

  if (!read() && window.shConsentRequired) show();
  // Outside those countries cookies are on by default: let core.js keep the visitor source.
  try{ if(typeof window.shSourceConsentChanged === 'function') window.shSourceConsentChanged(); }catch(e){}

  document.addEventListener('click', function(e){
    var s = e.target.closest && e.target.closest('[data-cookie-settings]');
    if (s) { e.preventDefault(); show(); return; }
    var m = e.target.closest && e.target.closest('[data-map-load]');
    if (m) {
      var holder = m.closest('[data-map-src]');
      if (!holder) return;
      var f = document.createElement('iframe');
      f.title = holder.getAttribute('data-map-title') || 'Google Maps';
      f.src = holder.getAttribute('data-map-src');
      f.setAttribute('loading', 'lazy');
      holder.parentNode.replaceChild(f, holder);
    }
  });
})();
