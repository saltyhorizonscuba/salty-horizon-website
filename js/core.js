/* ============================================================
   SALTY HORIZON: interactions, i18n (EN/FR/ES), booking
   ============================================================ */
const WA_PHONE = '50687759641'; // WhatsApp number, international format

/* ---------------- Visitor source ---------------- */
// Two-letter code of where the visitor came from: GA Google Ads, MA Meta ads,
// GO Google organic, GM Google Maps / Business Profile, IG Instagram,
// FB Facebook, PA shared link, AU any other site, DI direct.
// The FIRST known source is kept: 30 days in localStorage if the visitor accepted
// cookies (sh_consent = granted), otherwise in sessionStorage for the visit only.
// A direct visit never overwrites a known source. Nothing here is sent anywhere
// by itself; the code only travels in the WhatsApp message and the GA4 events.
const SH_SRC_KEY = 'sh_src';
const SH_SRC_TTL = 30 * 24 * 3600 * 1000;
function shStore(kind){ try{ return window[kind]; }catch(e){ return null; } }
function shConsentGranted(){
  try{
    const v = localStorage.getItem('sh_consent');
    // No choice yet: granted where no banner is required (flag set by consent.js).
    return v ? v === 'granted' : window.shConsentRequired === false;
  }catch(e){ return false; }
}
function shReadSrc(kind){
  try{
    const raw = shStore(kind).getItem(SH_SRC_KEY);
    if(!raw) return null;
    const o = JSON.parse(raw);
    if(!o || !/^[A-Z]{2}$/.test(o.c)) return null;
    if(kind === 'localStorage' && (!o.t || Date.now() - o.t > SH_SRC_TTL)){ shStore(kind).removeItem(SH_SRC_KEY); return null; }
    return o;
  }catch(e){ return null; }
}
function shWriteSrc(kind, o){ try{ shStore(kind).setItem(SH_SRC_KEY, JSON.stringify(o)); }catch(e){} }
function shClearSrc(kind){ try{ shStore(kind).removeItem(SH_SRC_KEY); }catch(e){} }
function shClean(v){ return String(v || '').toLowerCase().replace(/[^a-z0-9_\-\. ]/g, '').slice(0, 60); }

function shDetectSource(){
  let q = new URLSearchParams('');
  try{ q = new URLSearchParams(location.search); }catch(e){}
  const us = shClean(q.get('utm_source')), um = shClean(q.get('utm_medium')), uc = shClean(q.get('utm_campaign'));
  const utm = {};
  if(us) utm.utm_source = us;
  if(um) utm.utm_medium = um;
  if(uc) utm.utm_campaign = uc;
  let host = '';
  try{ host = document.referrer ? new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, '') : ''; }catch(e){}
  const own = location.hostname.toLowerCase().replace(/^www\./, '');
  if(host === own) host = '';                       // internal navigation: no information
  const isHost = (re)=> re.test(host);
  const paid = /^(cpc|ppc|paid|paid_social|paidsocial|ads?)$/.test(um);
  let c = 'DI';
  if(q.get('gclid') || q.get('gbraid') || q.get('wbraid')) c = 'GA';
  else if(q.get('fbclid') || /^(facebook|fb|meta)$/.test(us) || (paid && /^(instagram|ig)$/.test(us))) c = 'MA';
  else if(/^(gbp|maps|googlemaps|google_maps)$/.test(us)) c = 'GM';
  else if(/^(instagram|ig)$/.test(us)) c = 'IG';
  else if(um === 'share' || us === 'share' || q.has('share')) c = 'PA';
  else if(host){
    if(isHost(/^maps\.google\./)) c = 'GM';
    else if(isHost(/(^|\.)google\./)) c = 'GO';
    else if(isHost(/(^|\.)instagram\.com$/)) c = 'IG';
    else if(isHost(/(^|\.)(facebook\.com|fb\.com|fb\.me)$/)) c = 'FB';
    else c = 'AU';
  }
  return { c: c, utm: utm };
}

let SH_SOURCE = { c: 'DI', utm: {} };
function shInitSource(){
  try{
    const det = shDetectSource();
    const granted = shConsentGranted();
    const local = shReadSrc('localStorage'), sess = shReadSrc('sessionStorage');
    let cur = local || sess;                         // first known source wins
    if(!cur && det.c !== 'DI') cur = { c: det.c, utm: det.utm, t: Date.now() };
    if(cur){
      if(granted){ shWriteSrc('localStorage', cur); shClearSrc('sessionStorage'); }
      else { if(local){ shClearSrc('localStorage'); } shWriteSrc('sessionStorage', cur); }
      SH_SOURCE = cur;
    }
  }catch(e){}
}
// Called by consent.js when the visitor makes a choice: move the saved source
// to the matching storage (accepted: 30 days, declined: this visit only).
function shSourceConsentChanged(){ shInitSource(); }
function shSourceCode(){ return SH_SOURCE.c || 'DI'; }
function shSourceParams(){
  const o = { source_code: shSourceCode() };
  const u = SH_SOURCE.utm || {};
  ['utm_source','utm_medium','utm_campaign'].forEach(k=>{ if(u[k]) o[k] = u[k]; });
  return o;
}
shInitSource();

/* ---------------- Booking reference ---------------- */
// A short code quoted in every WhatsApp message, also sent with the GA4 events,
// so a conversation can be traced back to the visit (page, source) it came from.
// Format: SH-<source code>-<button code>-<4 characters>, e.g. SH-GA-BU-K7Q2.
// Keep the source code right after "SH-": a Make formula reads those two letters.
// Button codes: CA cart, BU floating bubble, CT contact section, PP page footer;
// for links inside the text, the code of the page: AC home, EX experiences,
// PL diving / snorkeling pages, CO PADI courses, CH charters, FQ FAQ, BL blog
// (OT: any other page, e.g. Our Story, Privacy).
function shPageCode(){
  const p = location.pathname.replace(/^\/(fr|es)(?=\/|$)/, '').replace(/\.html$/, '').replace(/\/+$/, '');
  if(p === '' || p === '/index') return 'AC';
  if(p === '/blog' || p.indexOf('/blog/') === 0) return 'BL';
  if(p === '/experiences') return 'EX';
  if(p === '/padi-courses') return 'CO';
  if(p === '/private-charters') return 'CH';
  if(p === '/scuba-diving-tamarindo-faq') return 'FQ';
  if(/^\/(catalina-islands-diving|bat-islands-diving|fun-dive-catalina-islands|fun-dive-bat-islands|discover-scuba-diving|intro-to-scuba-diving|snorkeling-tamarindo)$/.test(p)) return 'PL';
  return 'OT';
}
function shButtonCode(el){
  if(el && el.closest){
    if(el.closest('.fab')) return 'BU';
    if(el.closest('#contact')) return 'CT';
    if(el.closest('footer')) return 'PP';
  }
  return shPageCode();
}
function shBookingRef(btn){
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for(let i = 0; i < 4; i++) out += abc[Math.floor(Math.random() * abc.length)];
  return 'SH-' + shSourceCode() + '-' + (btn || shPageCode()) + '-' + out;
}
function shAddRef(url, ref){
  if(url.indexOf('https://wa.me/') !== 0) return url;
  const parts = url.split('?');
  const params = new URLSearchParams(parts[1] || '');
  const text = params.get('text') || t('wa.hi');
  return parts[0] + '?text=' + encodeURIComponent(text + '\n\nRef: ' + ref);
}

/* ---------------- Keyboard focus inside dialogs ---------------- */
// Keeps Tab / Shift+Tab inside an open dialog (cart drawer, lightbox).
function shTrapFocus(box, e){
  if(e.key !== 'Tab') return;
  const items = [...box.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')]
    .filter(el=>!el.disabled && el.offsetParent !== null);
  if(!items.length) return;
  const first = items[0], last = items[items.length - 1];
  const inside = box.contains(document.activeElement);
  if(e.shiftKey && (!inside || document.activeElement === first)){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && (!inside || document.activeElement === last)){ e.preventDefault(); first.focus(); }
}

/* ---------------- Google Ads conversion tracking (WhatsApp clicks) ---------------- */
// Fires a Google Ads conversion event, then redirects to `url`. If gtag.js
// didn't load (ad blockers, network) or its callback never fires, a short
// timeout still lets the user through: a lost conversion beats a dead link.
function gtag_report_conversion(url, openInNewTab, source, ref, btn){
  btn = btn || shPageCode();
  ref = ref || shBookingRef(btn);
  url = shAddRef(url, ref);
  let navigated = false;
  // Open the tab synchronously, while still inside the click handler, so
  // browsers (Safari especially) don't block it as a popup once we later
  // set its location from gtag's async event_callback / the fallback timer.
  const newTab = openInNewTab ? window.open('', '_blank') : null;
  const go = ()=>{
    if(navigated) return;
    navigated = true;
    if(openInNewTab){
      if(newTab) newTab.location = url;
      else window.open(url, '_blank');
    }
    else window.location = url;
  };
  if(typeof gtag !== 'function'){ go(); return false; }
  gtag('event', 'conversion', {
    'send_to': 'AW-18323127988/lGLDCLXTuNAcELT9kqFE',
    'value': 1.0,
    'currency': 'USD',
    'event_callback': go
  });
  // Same click, also logged as a GA4 event (Ads' send_to above keeps it out of
  // GA4 otherwise) so WhatsApp engagement is visible by page/source in GA4.
  gtag('event', 'whatsapp_click', Object.assign({
    'send_to': 'G-MGJK95GCH7',
    'link_url': url,
    'click_location': source || 'whatsapp',
    'booking_ref': ref,
    'button_code': btn
  }, shSourceParams()));
  setTimeout(go, 1000);
  return false;
}

/* ---------------- Translations (data loaded separately per language) ---------------- */
const LANG = document.documentElement.lang;
const t = (k)=> (typeof I18N_DATA !== 'undefined' && I18N_DATA[k]) || k;

function applyLang(){
  if(typeof I18N_DATA === 'undefined') return;
  document.querySelectorAll('[data-i18n]').forEach(el=>{ el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach(el=>{ el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el=>{ el.setAttribute('placeholder', t(el.dataset.i18nPh)); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el=>{ el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('[data-i18n-content]').forEach(el=>{ el.setAttribute('content', t(el.dataset.i18nContent)); });
}

/* ---------------- Init ---------------- */
document.addEventListener('DOMContentLoaded', ()=>{
  // language: each language now lives at its own URL (/, /fr/, /es/), so the
  // page's own lang attribute is the source of truth. This page loads only its
  // own language's data (js/i18n-XX.js, included before this file), and
  // applyLang() re-applies it on load as a safety net for any static-content typo.
  applyLang();

  // re-align to the URL hash once the whole page (images, fonts, translated
  // text) has finished loading and settled: page content loading after the
  // browser's initial anchor jump shifts section heights and throws it off.
  // Scroll instantly (bypassing the global smooth scroll-behavior) so it
  // doesn't visibly animate past the target on arrival.
  if(location.hash){
    const landOnHash=()=>{
      const target=document.querySelector(location.hash);
      if(!target) return;
      target.scrollIntoView({behavior:'instant'});
    };
    window.addEventListener('load', landOnHash);
    setTimeout(landOnHash, 400);
  }

  // same-page anchor links (nav, "Meet the team", hero CTAs...): clicking
  // one further up the page scrolls past lazy-loaded images (gallery, etc.)
  // that have no reserved height, so they grow mid-scroll and the smooth
  // scroll animation lands short of the target. Re-align once it settles.
  document.addEventListener('click', (e)=>{
    const a=e.target.closest('a[href^="#"]');
    if(!a || a.getAttribute('href').length<2) return;
    const target=document.querySelector(a.getAttribute('href'));
    if(target) setTimeout(()=>target.scrollIntoView(), 700);
  });

  // header scroll state
  const header=document.querySelector('.header');
  const topBtn=document.querySelector('.fab .top');
  const onScroll=()=>{
    const y=window.scrollY;
    if(header) header.classList.toggle('scrolled', y>40);
    if(topBtn) topBtn.classList.toggle('show', y>600);
  };
  onScroll(); window.addEventListener('scroll', onScroll, {passive:true});

  // mobile nav
  const burger=document.querySelector('.burger');
  const links=document.querySelector('.nav-links');
  if(burger&&links){
    const setNav=(isOpen)=>{ burger.classList.toggle('open', isOpen); links.classList.toggle('open', isOpen); burger.setAttribute('aria-expanded', String(isOpen)); };
    setNav(false);
    burger.addEventListener('click', ()=> setNav(!links.classList.contains('open')));
    links.querySelectorAll('a').forEach(a=>a.addEventListener('click', ()=> setNav(false)));
    document.addEventListener('keydown', e=>{ if(e.key==='Escape' && links.classList.contains('open')){ setNav(false); burger.focus(); } });
  }

  // reveal on scroll
  const io=new IntersectionObserver((entries)=>{
    entries.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target);} });
  },{threshold:.14});
  document.querySelectorAll('[data-reveal]').forEach(el=>io.observe(el));

  // counters
  const counters=document.querySelectorAll('[data-count]');
  if(counters.length){
    const cio=new IntersectionObserver((entries)=>{
      entries.forEach(e=>{
        if(!e.isIntersecting) return;
        const el=e.target, target=parseFloat(el.dataset.count), suf=el.dataset.suffix||'';
        const dec=(target%1!==0)?1:0; let cur=0; const step=target/55;
        const tick=()=>{ cur+=step; if(cur>=target){ el.textContent=target.toFixed(dec)+suf; } else { el.textContent=cur.toFixed(dec)+suf; requestAnimationFrame(tick);} };
        tick(); cio.unobserve(el);
      });
    },{threshold:.5});
    counters.forEach(c=>cio.observe(c));
  }

  // gallery lightbox
  const lb=document.querySelector('.lightbox');
  if(lb){
    const lbImg=lb.querySelector('img');
    const figs=[...document.querySelectorAll('.gallery figure')];
    const srcs=figs.map(f=>f.dataset.full || f.querySelector('img').src);
    let idx=0, opener=null;
    lb.setAttribute('role','dialog');
    lb.setAttribute('aria-modal','true');
    lb.setAttribute('aria-label', t('a11y.lightbox'));
    const show=(i)=>{ idx=(i+srcs.length)%srcs.length; lbImg.src=srcs[idx]; lbImg.alt=figs[idx].querySelector('img').alt; };
    const open=(i)=>{ opener=figs[i]; show(i); lb.classList.add('open'); lb.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden'; lb.querySelector('.lb-close').focus({preventScroll:true}); };
    const close=()=>{ lb.classList.remove('open'); lb.setAttribute('aria-hidden','true'); document.body.style.overflow=''; if(opener) opener.focus({preventScroll:true}); };
    figs.forEach((f,i)=>{
      f.tabIndex=0;
      f.setAttribute('role','button');
      f.setAttribute('aria-label', t('a11y.enlarge')+' : '+f.querySelector('img').alt);
      f.addEventListener('click',()=>open(i));
      f.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); f.click(); } });
    });
    lb.querySelector('.lb-next').addEventListener('click',e=>{e.stopPropagation();show(idx+1);});
    lb.querySelector('.lb-prev').addEventListener('click',e=>{e.stopPropagation();show(idx-1);});
    lb.querySelector('.lb-close').addEventListener('click',close);
    lb.addEventListener('click',e=>{ if(e.target===lb) close(); });
    document.addEventListener('keydown',e=>{ if(!lb.classList.contains('open'))return; shTrapFocus(lb,e); if(e.key==='Escape')close(); if(e.key==='ArrowRight')show(idx+1); if(e.key==='ArrowLeft')show(idx-1); });
  }

  // The homepage's "Book your experience" section is now the same inline
  // cart markup as the drawer (see js/cart.js) -- no separate form/handler
  // needed here anymore.

  // charter WhatsApp buttons
  document.querySelectorAll('[data-wa-charter]').forEach(b=>{
    b.addEventListener('click',(e)=>{ e.preventDefault(); gtag_report_conversion('https://wa.me/'+WA_PHONE+'?text='+encodeURIComponent(t('wa.charter')), true, 'charter'); });
  });

  // Course "more info" WhatsApp buttons
  document.querySelectorAll('[data-wa-aowinfo]').forEach(b=>{
    b.addEventListener('click',(e)=>{ e.preventDefault(); gtag_report_conversion('https://wa.me/'+WA_PHONE+'?text='+encodeURIComponent(t('wa.aowInfo')), true, 'aow_info'); });
  });
  document.querySelectorAll('[data-wa-owinfo]').forEach(b=>{
    b.addEventListener('click',(e)=>{ e.preventDefault(); gtag_report_conversion('https://wa.me/'+WA_PHONE+'?text='+encodeURIComponent(t('wa.owInfo')), true, 'ow_info'); });
  });

  // Every static WhatsApp link in the page markup (floating button, footer,
  // contact section, etc.), one delegated listener catches all of them,
  // including any added to the DOM later, so no per-link wiring is needed.
  document.addEventListener('click', (e)=>{
    const a = e.target.closest('a[href^="https://wa.me/"]');
    if(!a) return;
    e.preventDefault();
    gtag_report_conversion(a.href, a.target === '_blank', a.closest('.fab') ? 'floating_button' : 'inline_link', null, shButtonCode(a));
  });

  // generic "book this experience" links: prefill select + scroll
  document.querySelectorAll('[data-book]').forEach(el=>{
    el.addEventListener('click',(e)=>{
      const val=el.dataset.book;
      const sel=document.querySelector('#bookForm [name="experience"]');
      if(sel){ e.preventDefault(); sel.value=val; document.querySelector('#book').scrollIntoView({behavior:'smooth'}); }
    });
  });

  // learn more toggles (experiences)
  document.querySelectorAll('[data-learnmore]').forEach(b=>{
    b.addEventListener('click',()=>{ const p=document.getElementById(b.dataset.learnmore); if(p){ p.hidden=!p.hidden; b.classList.toggle('is-open'); } });
  });

  // course schedule toggle (mobile)
  document.querySelectorAll('[data-schedule-toggle]').forEach(b=>{
    b.addEventListener('click',()=>{
      const content=b.parentElement.querySelector('.schedule-content');
      if(!content) return;
      content.hidden=!content.hidden;
      b.classList.toggle('is-open');
      b.setAttribute('aria-expanded', String(!content.hidden));
    });
  });

  // "what's included" toggle (mobile)
  document.querySelectorAll('[data-incl-toggle]').forEach(b=>{
    b.addEventListener('click',()=>{
      const content=b.parentElement.querySelector('.incl-content');
      if(!content) return;
      content.hidden=!content.hidden;
      b.classList.toggle('is-open');
      b.setAttribute('aria-expanded', String(!content.hidden));
    });
  });

  // instructor specialties toggle (mobile/tablet)
  document.querySelectorAll('[data-spec-toggle]').forEach(b=>{
    b.addEventListener('click',()=>{
      const content=b.parentElement.querySelector('.spec-content');
      if(!content) return;
      content.hidden=!content.hidden;
      b.classList.toggle('is-open');
      b.setAttribute('aria-expanded', String(!content.hidden));
    });
  });

  // FAQ accordion
  document.querySelectorAll('[data-faq-toggle]').forEach(b=>{
    b.addEventListener('click',()=>{
      const item=b.closest('.faq-item');
      const content=item ? item.querySelector('.faq-a') : b.parentElement.querySelector('.faq-a');
      if(!content) return;
      content.hidden=!content.hidden;
      b.classList.toggle('is-open');
      b.setAttribute('aria-expanded', String(!content.hidden));
    });
  });

  // "read more" toggle for long reviews
  document.querySelectorAll('[data-review-toggle]').forEach(b=>{
    b.addEventListener('click',()=>{
      const text=b.previousElementSibling;
      if(!text) return;
      const isOpen=text.classList.toggle('is-open');
      text.classList.toggle('is-truncated', !isOpen);
      b.textContent = isOpen ? t('rev.less') : t('rev.more');
      b.setAttribute('aria-expanded', String(isOpen));
    });
  });

  // reviews carousel prev/next buttons
  document.querySelectorAll('.review-carousel').forEach(carousel=>{
    const grid=carousel.querySelector('.review-grid');
    const prev=carousel.querySelector('[data-review-prev]');
    const next=carousel.querySelector('[data-review-next]');
    if(!grid || !prev || !next) return;
    let cachedStep=null;
    const measureStep=()=>{
      const card=grid.querySelector('.review-card');
      const gap=parseFloat(getComputedStyle(grid).columnGap) || 0;
      cachedStep = card ? card.offsetWidth + gap : grid.clientWidth * 0.8;
    };
    window.addEventListener('resize', ()=>{ cachedStep=null; }, {passive:true});
    const step=()=>{ if(cachedStep===null) measureStep(); return cachedStep; };
    prev.addEventListener('click', ()=> grid.scrollBy({left:-step(), behavior:'smooth'}));
    next.addEventListener('click', ()=> grid.scrollBy({left:step(), behavior:'smooth'}));
  });

  // gallery carousel prev/next buttons
  document.querySelectorAll('.gallery').forEach(carousel=>{
    const track=carousel.querySelector('.gallery-track');
    const prev=carousel.querySelector('[data-gallery-prev]');
    const next=carousel.querySelector('[data-gallery-next]');
    if(!track || !prev || !next) return;
    let cachedStep=null;
    const measureStep=()=>{
      const item=track.querySelector('figure');
      const gap=parseFloat(getComputedStyle(track).columnGap) || 0;
      cachedStep = item ? item.offsetWidth + gap : track.clientWidth * 0.8;
    };
    window.addEventListener('resize', ()=>{ cachedStep=null; }, {passive:true});
    const step=()=>{ if(cachedStep===null) measureStep(); return cachedStep; };
    prev.addEventListener('click', ()=> track.scrollBy({left:-step(), behavior:'smooth'}));
    next.addEventListener('click', ()=> track.scrollBy({left:step(), behavior:'smooth'}));
  });

  // homepage photo coverflow (#gallery, desktop only -- CSS keeps mobile on its
  // own bento layout, this just sets --offset/--abs custom properties per
  // figure; they have no visual effect below the 761px breakpoint)
  const cfRoot = document.querySelector('#gallery .gallery');
  if(cfRoot){
    const cfTrack = cfRoot.querySelector('.gallery-track');
    const cfCards = [...cfTrack.querySelectorAll('figure')];
    const n = cfCards.length;
    // pos is a fractional carousel position: a rAF loop drifts it continuously
    // (desktop only) and eases it to a target when a card is clicked/swiped.
    let active = Math.floor(n/2), pos = active, target = null, last = 0, raf = 0, paused = false, hovering = false, inView = true;
    const cfDesk = window.matchMedia('(min-width:761px)');
    const cfReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cfRender = ()=>{
      active = ((Math.round(pos) % n) + n) % n;
      cfCards.forEach((card,i)=>{
        let d = i - pos;
        d = (((d + n/2) % n) + n) % n - n/2;
        const abs = Math.abs(d);
        card.style.setProperty('--offset', d.toFixed(3));
        card.style.setProperty('--abs', abs.toFixed(3));
        card.toggleAttribute('data-cf-hidden', abs > 3.5);
        card.toggleAttribute('data-cf-active', i === active);
      });
    };
    const cfGo = (i)=>{
      let delta = (((i - pos) % n) + n) % n;
      if(delta > n/2) delta -= n;
      target = pos + delta;
      cfStart();
    };
    const cfTick = (t)=>{
      const dt = Math.min((t - last)/1000, .1); last = t;
      if(target !== null){
        const diff = target - pos;
        if(Math.abs(diff) < .002){ pos = target; target = null; }
        else pos += diff * Math.min(1, dt * 6);
      } else if(!paused && !hovering && !cfReduce.matches){
        pos += dt * 0.22;
      }
      cfRender();
      raf = (cfDesk.matches && inView) ? requestAnimationFrame(cfTick) : 0;
    };
    function cfStart(){
      if(raf || !cfDesk.matches || !inView) return;
      last = performance.now();
      raf = requestAnimationFrame(cfTick);
    }
    const cfReset = ()=>{};
    if('IntersectionObserver' in window){
      new IntersectionObserver(([en])=>{ inView = en.isIntersecting; if(inView) cfStart(); }).observe(cfRoot);
    }
    cfDesk.addEventListener('change', ()=>{ pos = Math.round(pos); target = null; cfRender(); cfStart(); });
    const cfPrev = cfRoot.querySelector('[data-gallery-prev]');
    const cfNext = cfRoot.querySelector('[data-gallery-next]');
    if(cfNext) cfNext.addEventListener('click', ()=>{ cfGo(active+1); cfReset(); });
    if(cfPrev) cfPrev.addEventListener('click', ()=>{ cfGo(active-1); cfReset(); });
    // Capture-phase listener on the track: fires before the lightbox's own
    // click handler on the figure, so clicking a side card recenters it
    // instead of opening the lightbox on the wrong photo; clicking the
    // already-active card falls through to the lightbox as normal.
    let cfWasSwipe = false;
    cfTrack.addEventListener('click', (e)=>{
      if(cfWasSwipe){ cfWasSwipe = false; e.stopPropagation(); e.preventDefault(); return; }
      const fig = e.target.closest('figure');
      if(!fig) return;
      const i = cfCards.indexOf(fig);
      if(i !== active){ e.stopPropagation(); cfGo(i); cfReset(); }
    }, true);

    // Touch/drag swipe: the side cards visually overflow the track (that's
    // the point of the coverflow effect), so without this a horizontal
    // swipe would just fall through to native scroll/pan on the wrapper and
    // drag the whole block sideways instead of moving between photos.
    // The gesture's axis is only decided once movement is clear enough to
    // tell (cfIsHorizontal), and default is only prevented for a confirmed
    // horizontal drag -- an ordinary vertical scroll that starts on a card
    // is left completely alone so page scrolling never stutters.
    let cfDragX = null, cfDragY = null, cfDragging = false, cfIsHorizontal = null;
    const CF_SWIPE_PX = 40;
    cfTrack.addEventListener('pointerdown', (e)=>{
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      cfDragX = e.clientX; cfDragY = e.clientY; cfDragging = true; cfIsHorizontal = null;
    });
    cfTrack.addEventListener('pointermove', (e)=>{
      if(!cfDragging || cfDragX === null) return;
      const dx = e.clientX - cfDragX, dy = e.clientY - cfDragY;
      if(cfIsHorizontal === null && (Math.abs(dx) > 12 || Math.abs(dy) > 12)){
        cfIsHorizontal = Math.abs(dx) > Math.abs(dy);
      }
      if(cfIsHorizontal) e.preventDefault();
    });
    const cfEndDrag = (e)=>{
      if(!cfDragging) return;
      cfDragging = false;
      const dx = e.clientX - cfDragX;
      cfDragX = null; cfDragY = null;
      if(cfIsHorizontal && Math.abs(dx) > CF_SWIPE_PX){
        cfWasSwipe = true;
        cfGo(dx < 0 ? active + 1 : active - 1);
        cfReset();
      }
      cfIsHorizontal = null;
    };
    cfTrack.addEventListener('pointerup', cfEndDrag);
    cfTrack.addEventListener('pointercancel', ()=>{ cfDragging = false; cfDragX = null; cfDragY = null; cfIsHorizontal = null; });

    // the drift stops while the pointer or keyboard focus is on the photos,
    // and a button stops it for good (WCAG 2.2.2).
    cfTrack.addEventListener('pointerenter', (e)=>{ if(e.pointerType === 'mouse') hovering = true; });
    cfTrack.addEventListener('pointerleave', ()=>{ hovering = false; });
    cfTrack.addEventListener('focusin', ()=>{ hovering = true; });
    cfTrack.addEventListener('focusout', ()=>{ hovering = false; });
    cfCards.forEach((card,i)=>card.addEventListener('focus', ()=>cfGo(i)));
    const cfPause = document.createElement('button');
    cfPause.type = 'button';
    cfPause.className = 'gallery-pause';
    const cfLabel = ()=>{ cfPause.textContent = t(paused ? 'a11y.play' : 'a11y.pause'); };
    cfPause.addEventListener('click', ()=>{ paused = !paused; cfLabel(); });
    cfLabel();
    cfRoot.appendChild(cfPause);

    cfRender();
    cfStart();
  }

  document.querySelectorAll('[data-dive-more-toggle]').forEach(b=>{
    b.addEventListener('click', ()=>{
      const content = b.previousElementSibling;
      if(!content) return;
      content.hidden = !content.hidden;
      b.classList.toggle('is-open');
      b.setAttribute('aria-expanded', String(!content.hidden));
      const span = b.querySelector('span');
      if(span) span.textContent = t(content.hidden ? 'dive.seeMore' : 'dive.seeLess');
    });
  });

  const diveCarousel = document.querySelector('.dive-carousel');
  if(diveCarousel){
    const diveSlides = [...diveCarousel.querySelectorAll('[data-dive-slide]')];
    const diveDots = [...document.querySelectorAll('.dive-dot')];
    let diveActive = diveSlides.findIndex(s=>s.classList.contains('is-active'));
    if(diveActive < 0) diveActive = 0;
    const diveGo = (i)=>{
      diveActive = (i + diveSlides.length) % diveSlides.length;
      diveSlides.forEach((s,idx)=>s.classList.toggle('is-active', idx === diveActive));
      diveDots.forEach((d,idx)=>d.classList.toggle('is-active', idx === diveActive));
    };
    const divePrev = diveCarousel.querySelector('[data-dive-prev]');
    const diveNext = diveCarousel.querySelector('[data-dive-next]');
    if(divePrev) divePrev.addEventListener('click', ()=>diveGo(diveActive - 1));
    if(diveNext) diveNext.addEventListener('click', ()=>diveGo(diveActive + 1));
    diveDots.forEach((d,idx)=>d.addEventListener('click', ()=>diveGo(idx)));

    let diveDragX = null, diveDragY = null, diveDragging = false, diveIsHorizontal = null;
    const DIVE_SWIPE_PX = 40;
    diveCarousel.addEventListener('pointerdown', (e)=>{
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      if(e.target.closest('.dive-nav, .dive-more-toggle')) return;
      diveDragX = e.clientX; diveDragY = e.clientY; diveDragging = true; diveIsHorizontal = null;
    });
    diveCarousel.addEventListener('pointermove', (e)=>{
      if(!diveDragging || diveDragX === null) return;
      const dx = e.clientX - diveDragX, dy = e.clientY - diveDragY;
      if(diveIsHorizontal === null && (Math.abs(dx) > 12 || Math.abs(dy) > 12)){
        diveIsHorizontal = Math.abs(dx) > Math.abs(dy);
      }
      if(diveIsHorizontal) e.preventDefault();
    });
    const diveEndDrag = (e)=>{
      if(!diveDragging) return;
      diveDragging = false;
      const dx = e.clientX - diveDragX;
      diveDragX = null; diveDragY = null;
      if(diveIsHorizontal && Math.abs(dx) > DIVE_SWIPE_PX){
        diveGo(dx < 0 ? diveActive + 1 : diveActive - 1);
      }
      diveIsHorizontal = null;
    };
    diveCarousel.addEventListener('pointerup', diveEndDrag);
    diveCarousel.addEventListener('pointercancel', ()=>{ diveDragging = false; diveDragX = null; diveDragY = null; diveIsHorizontal = null; });
  }

  // courses page side menu: highlight the section currently in view
  const railLinks=[...document.querySelectorAll('.courses-nav a')];
  if(railLinks.length && 'IntersectionObserver' in window){
    const byId=new Map();
    railLinks.forEach(a=>{ const el=document.querySelector(a.getAttribute('href')); if(el) byId.set(el,a); });
    const spy=new IntersectionObserver(entries=>{
      entries.forEach(en=>{
        if(!en.isIntersecting) return;
        railLinks.forEach(a=>a.classList.toggle('is-active', a===byId.get(en.target)));
      });
    },{rootMargin:'-30% 0px -60% 0px'});
    byId.forEach((a,el)=>spy.observe(el));
  }

  document.querySelectorAll('[data-year]').forEach(el=>el.textContent=new Date().getFullYear());
});
