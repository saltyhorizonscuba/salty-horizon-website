/* ============================================================
   SALTY HORIZON: multi-experience cart (no online payment)
   Persists in localStorage so it survives navigation between
   pages/languages. Booking is still finalized by hand on
   WhatsApp — this only itemizes the request and estimates tax.
   Each experience is its own line item with its own quantity
   (people count), since e.g. 2x Discover Scuba and 1x Fun Dive
   don't share the same per-person price.
   ============================================================ */
const CART_TAX_RATE = 0.13; // Costa Rica IVA
const CART_MAX_QTY = 12;

// Partner promo codes: hash of the upper-cased code -> discount rate on the
// subtotal. Hashed so the codes can't simply be read in the page source; this
// is obfuscation, not security. The booking is confirmed by hand on WhatsApp,
// where the code is quoted so it can be checked.
const CART_PROMOS = {
  '14ebf1c8993905': 0.15,
  '5b3c43137ffd6': 0.10
};

// cyrb53 string hash. To add a code, run cartHash('NEWCODE') in the browser console.
function cartHash(str, seed = 0x5a17){
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for(let i = 0; i < str.length; i++){
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
const cartPromoRate = (code)=> CART_PROMOS[cartHash(code)] || 0;

// Single source of truth for what can be added to the cart: id -> i18n key
// (reuses the same keys already used for the experience card titles) + price.
// price:null means "on request" (Bat Islands, PADI Courses) — excluded from
// the subtotal/tax math, listed separately, and flagged in the WhatsApp text.
const CART_CATALOG = {
  intro:     { key:'card.intro.t',     price:80  },
  discover:  { key:'card.discover.t',  price:195 },
  catalinas: { key:'card.catalinas.t', price:140 },
  bat:       { key:'card.bat.t',       price:null },
  snorkel:   { key:'card.snorkel.t',   price:90  },
  course:    { key:'card.courses.t',   price:null }
};

// localStorage can throw (blocked storage, some private modes, quota). The
// cart then lives in memory for the current page instead of breaking.
const cartMemory = {};
function cartRead(key){
  if(key in cartMemory) return cartMemory[key];
  try{ return localStorage.getItem(key); }catch(e){ return null; }
}
function cartWrite(key, value){
  try{
    if(value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    delete cartMemory[key];
  }catch(e){ cartMemory[key] = value; }
}
function cartReadObject(key){
  try{
    const data = JSON.parse(cartRead(key));
    return (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
  }catch(e){ return {}; }
}

// Cart storage shape: { [id]: qty }
function cartGetItems(){ return cartReadObject('sh_cart_items'); }
function cartSaveItems(items){ cartWrite('sh_cart_items', JSON.stringify(items)); }

function cartGetForm(){ return cartReadObject('sh_cart_form'); }
function cartSaveForm(form){ cartWrite('sh_cart_form', JSON.stringify(form)); }

function cartGetPromo(){
  const code = (cartRead('sh_cart_promo') || '').toUpperCase();
  return cartPromoRate(code) ? code : '';
}
function cartSavePromo(code){ cartWrite('sh_cart_promo', code || null); }

/* ---------------- GA4 funnel events ---------------- */
function cartGaItem(id, qty){
  const c = CART_CATALOG[id];
  const item = { item_id: id, item_name: id, quantity: qty };
  if(typeof c.price === 'number') item.price = c.price;
  return item;
}
function cartTrack(name, params){
  if(typeof gtag !== 'function') return;
  gtag('event', name, Object.assign({ send_to: 'G-MGJK95GCH7', currency: 'USD' }, params));
}
function cartTrackAdd(id){
  cartTrack('add_to_cart', { value: CART_CATALOG[id].price || 0, items: [cartGaItem(id, 1)] });
}

function cartAdd(id){
  if(!CART_CATALOG[id]) return;
  const items = cartGetItems();
  if(!items[id]){ items[id] = 1; cartTrackAdd(id); }
  cartSaveItems(items);
  cartRender();
}
function cartRemove(id){
  const items = cartGetItems();
  delete items[id];
  cartSaveItems(items);
  cartRender();
}
function cartSetQty(id, qty){
  const items = cartGetItems();
  if(!items[id]) return;
  qty = Math.max(0, Math.min(CART_MAX_QTY, qty));
  if(qty === 0){ delete items[id]; }
  else { if(qty > items[id]) cartTrackAdd(id); items[id] = qty; }
  cartSaveItems(items);
  cartRender();
}

function cartTotals(){
  const items = cartGetItems();
  let subtotal = 0, hasOnRequest = false, count = 0;
  Object.keys(items).forEach(id=>{
    const c = CART_CATALOG[id];
    if(!c) return;
    const qty = items[id];
    count += qty;
    if(typeof c.price === 'number') subtotal += c.price * qty;
    else hasOnRequest = true;
  });
  const promo = cartGetPromo();
  const rate = promo ? cartPromoRate(promo) : 0;
  const discount = subtotal * rate;
  const tax = (subtotal - discount) * CART_TAX_RATE;
  return { subtotal, discount, promo, rate, tax, total: subtotal - discount + tax, hasOnRequest, count, lines: Object.keys(items).length };
}

// The cart can be rendered in more than one place on the same page at once
// (the slide-out drawer, plus an inline copy on the homepage), so every
// render target is updated via querySelectorAll, not just the first match.
function cartRender(){
  const items = cartGetItems();
  const ids = Object.keys(items);
  const tt = cartTotals();

  document.querySelectorAll('[data-cart-count]').forEach(el=>{
    el.textContent = tt.count;
    el.hidden = tt.count === 0;
  });

  document.querySelectorAll('[data-cart-add]').forEach(btn=>{
    const inCart = !!items[btn.dataset.cartAdd];
    btn.classList.toggle('is-added', inCart);
    const label = btn.querySelector('[data-cart-label]');
    if(label) label.textContent = t(inCart ? 'cart.added' : 'cart.add');
  });

  const itemsHtml = ids.map(id=>{
    const c = CART_CATALOG[id];
    if(!c) return '';
    const qty = items[id];
    const priceLabel = typeof c.price === 'number' ? '$'+(c.price*qty).toFixed(2) : t('cart.onRequest');
    return '<div class="cart-item">'
      +'<span class="cart-item__name">'+t(c.key)+'</span>'
      +'<div class="cart-item__qty">'
        +'<button type="button" data-cart-qty-dec="'+id+'" aria-label="'+t('a11y.less')+' : '+t(c.key)+'">&minus;</button>'
        +'<span aria-live="polite">'+qty+'</span>'
        +'<button type="button" data-cart-qty-inc="'+id+'" aria-label="'+t('a11y.more')+' : '+t(c.key)+'">+</button>'
      +'</div>'
      +'<span class="cart-item__price">'+priceLabel+'</span>'
      +'<button type="button" class="cart-item__remove" data-cart-remove="'+id+'" aria-label="'+t('cart.remove')+' : '+t(c.key)+'">&times;</button>'
      +'</div>';
  }).join('');
  document.querySelectorAll('[data-cart-list]').forEach(list=>{
    // re-rendering destroys the focused button: put focus back on its twin
    const focused = list.contains(document.activeElement) ? document.activeElement : null;
    const attr = focused && [...focused.attributes].find(a=>a.name.indexOf('data-cart-') === 0);
    if(ids.length === 0){
      const href = list.dataset.cartEmptyHref || 'experiences.html';
      list.innerHTML = '<a class="cart-empty" href="'+href+'">'+t('cart.empty')+'</a>';
    } else {
      list.innerHTML = itemsHtml;
    }
    if(attr){
      const next = list.querySelector('['+attr.name+'="'+attr.value+'"]') || list.querySelector('button,a');
      if(next) next.focus({preventScroll:true});
    }
  });

  document.querySelectorAll('[data-cart-subtotal]').forEach(el=>{ el.textContent = '$'+tt.subtotal.toFixed(2); });
  document.querySelectorAll('[data-cart-discount-row]').forEach(el=>{ el.hidden = !tt.promo; });
  document.querySelectorAll('[data-cart-discount-label]').forEach(el=>{
    el.textContent = tt.promo ? t('cart.discount')+' ('+tt.promo+', -'+Math.round(tt.rate*100)+'%)' : '';
  });
  document.querySelectorAll('[data-cart-discount]').forEach(el=>{ el.textContent = '-$'+tt.discount.toFixed(2); });
  document.querySelectorAll('[data-cart-promo]').forEach(el=>{ el.hidden = ids.length === 0; });
  document.querySelectorAll('[data-cart-promo-input]').forEach(el=>{
    if(document.activeElement !== el) el.value = tt.promo;
  });
  document.querySelectorAll('[data-cart-tax]').forEach(el=>{ el.textContent = '$'+tt.tax.toFixed(2); });
  document.querySelectorAll('[data-cart-total]').forEach(el=>{ el.textContent = '$'+tt.total.toFixed(2); });
  document.querySelectorAll('[data-cart-totals]').forEach(el=>{ el.hidden = tt.subtotal === 0; });
  document.querySelectorAll('[data-cart-onrequest]').forEach(el=>{ el.hidden = !tt.hasOnRequest; });
  document.querySelectorAll('[data-cart-send]').forEach(el=>{ el.disabled = ids.length === 0; });
  document.dispatchEvent(new CustomEvent('cart:change'));
}

function cartApplyPromo(wrap){
  const input = wrap.querySelector('[data-cart-promo-input]');
  const code = input.value.trim().toUpperCase();
  const msgs = document.querySelectorAll('[data-cart-promo-msg]');
  const say = (txt, ok)=> msgs.forEach(m=>{ m.textContent = txt; m.classList.toggle('is-ok', ok); m.classList.toggle('is-err', !ok && !!txt); });
  if(!code){ cartSavePromo(''); cartRender(); say('', false); return; }
  if(!cartPromoRate(code)){ say(t('cart.promoInvalid'), false); return; }
  cartSavePromo(code);
  cartRender();
  say(t('cart.promoApplied'), true);
}

function cartBuildMessage(form){
  const items = cartGetItems();
  const tt = cartTotals();
  const L = {
    en:{hi:'Hi Salty Horizon! I would like to book:', sub:'Subtotal', tax:'Tax (13% IVA)', total:'Estimated total',
        onreq:'Price to confirm', disc:'Promo code', date:'Preferred date', name:'Name', note:'Notes'},
    fr:{hi:'Bonjour Salty Horizon ! Je souhaite réserver :', sub:'Sous-total', tax:'Taxe (13% IVA)', total:'Total estimé',
        onreq:'Prix à confirmer', disc:'Code promo', date:'Date souhaitée', name:'Nom', note:'Remarques'},
    es:{hi:'¡Hola Salty Horizon! Quiero reservar:', sub:'Subtotal', tax:'Impuesto (13% IVA)', total:'Total estimado',
        onreq:'Precio a confirmar', disc:'Código promocional', date:'Fecha', name:'Nombre', note:'Notas'}
  }[LANG];

  let msg = L.hi;
  Object.keys(items).forEach(id=>{
    const c = CART_CATALOG[id];
    if(!c) return;
    const qty = items[id];
    const priceLabel = typeof c.price === 'number' ? ('$'+c.price+' x '+qty+' = $'+(c.price*qty).toFixed(2)) : L.onreq;
    msg += '\n- ' + t(c.key) + ' x' + qty + ' - ' + priceLabel;
  });
  if(tt.subtotal > 0){
    msg += '\n\n'+L.sub+': $'+tt.subtotal.toFixed(2);
    if(tt.promo) msg += '\n'+L.disc+' '+tt.promo+' (-'+Math.round(tt.rate*100)+'%): -$'+tt.discount.toFixed(2);
    msg += '\n'+L.tax+': $'+tt.tax.toFixed(2);
    msg += '\n'+L.total+': $'+tt.total.toFixed(2);
  }
  if(form.date) msg += '\n\n'+L.date+': '+form.date;
  if(form.name) msg += '\n'+L.name+': '+form.name;
  if(form.note) msg += '\n'+L.note+': '+form.note;
  return msg;
}

document.addEventListener('DOMContentLoaded', ()=>{
  cartRender();

  // add / remove / qty / send (event delegation: works for any number of
  // cart instances on the page, and for elements added to the DOM later)
  document.addEventListener('click', (e)=>{
    const addBtn = e.target.closest('[data-cart-add]');
    if(addBtn){
      const id = addBtn.dataset.cartAdd;
      if(cartGetItems()[id]) cartRemove(id); else cartAdd(id);
      return;
    }
    const rmBtn = e.target.closest('[data-cart-remove]');
    if(rmBtn){ cartRemove(rmBtn.dataset.cartRemove); return; }
    const incBtn = e.target.closest('[data-cart-qty-inc]');
    if(incBtn){ const id = incBtn.dataset.cartQtyInc; cartSetQty(id, (cartGetItems()[id]||0) + 1); return; }
    const decBtn = e.target.closest('[data-cart-qty-dec]');
    if(decBtn){ const id = decBtn.dataset.cartQtyDec; cartSetQty(id, (cartGetItems()[id]||0) - 1); return; }
    const quickAddBtn = e.target.closest('[data-cart-quickadd-add]');
    if(quickAddBtn){
      const wrap = quickAddBtn.closest('.cart-inline__quickadd');
      const sel = wrap && wrap.querySelector('[data-cart-quickadd]');
      if(sel && sel.value){ cartAdd(sel.value); sel.value=''; }
      return;
    }
    const promoBtn = e.target.closest('[data-cart-promo-apply]');
    if(promoBtn){ cartApplyPromo(promoBtn.closest('[data-cart-promo]')); return; }
    const sendBtn = e.target.closest('[data-cart-send]');
    if(sendBtn){
      if(sendBtn.disabled || Object.keys(cartGetItems()).length === 0) return;
      const msg = cartBuildMessage(cartGetForm());
      const waUrl = 'https://wa.me/'+WA_PHONE+'?text='+encodeURIComponent(msg);
      const ref = shBookingRef();
      const items = cartGetItems(), tt = cartTotals();
      cartTrack('begin_checkout', {
        value: Math.round((tt.subtotal - tt.discount) * 100) / 100,
        coupon: tt.promo || undefined,
        booking_ref: ref,
        items: Object.keys(items).filter(id=>CART_CATALOG[id]).map(id=>cartGaItem(id, items[id]))
      });
      gtag_report_conversion(waUrl, true, 'cart', ref);
      return;
    }
  });

  // shared date/name/note fields: may appear more than once on the same
  // page (drawer + inline copy), so every matching field is restored and
  // kept in sync with the others as the user types.
  const savedForm = cartGetForm();
  ['date','name','note'].forEach(f=>{
    document.querySelectorAll('[name="cart'+f.charAt(0).toUpperCase()+f.slice(1)+'"]').forEach(el=>{
      if(savedForm[f]) el.value = savedForm[f];
      if(el.showPicker){ el.addEventListener('click', ()=>{ try{ el.showPicker(); }catch(err){} }); }
    });
  });
  document.addEventListener('input', (e)=>{
    const el = e.target;
    if(!el.name || !/^cart(Date|Name|Note)$/.test(el.name)) return;
    const key = el.name.replace(/^cart/,'');
    const form = cartGetForm();
    form[key.charAt(0).toLowerCase()+key.slice(1)] = el.value;
    cartSaveForm(form);
    document.querySelectorAll('[name="'+el.name+'"]').forEach(other=>{ if(other !== el) other.value = el.value; });
  });

  document.addEventListener('keydown', (e)=>{
    if(e.key === 'Enter' && e.target.matches && e.target.matches('[data-cart-promo-input]')){
      e.preventDefault();
      cartApplyPromo(e.target.closest('[data-cart-promo]'));
    }
  });

  // drawer open/close
  const drawer = document.querySelector('[data-cart-drawer]');
  const toggleBtn = document.querySelector('[data-cart-toggle]');
  if(drawer && toggleBtn){
    const closeBtns = drawer.querySelectorAll('[data-cart-close]');
    const isOpen = ()=> drawer.classList.contains('is-open');
    let opener = null;
    const open = ()=>{
      if(isOpen()) return;
      opener = document.activeElement;
      drawer.classList.add('is-open'); toggleBtn.setAttribute('aria-expanded','true'); document.body.style.overflow='hidden';
      drawer.querySelector('.cart-drawer__close').focus({preventScroll:true});
    };
    const close = ()=>{
      if(!isOpen()) return;
      drawer.classList.remove('is-open'); toggleBtn.setAttribute('aria-expanded','false'); document.body.style.overflow='';
      const back = opener && opener.offsetParent !== null ? opener : toggleBtn;
      back.focus({preventScroll:true});
    };
    window.cartOpenDrawer = open;
    toggleBtn.addEventListener('click', ()=> isOpen() ? close() : open());
    closeBtns.forEach(b=> b.addEventListener('click', close));
    document.addEventListener('keydown', (e)=>{
      if(!isOpen()) return;
      if(e.key === 'Escape') close(); else shTrapFocus(drawer, e);
    });
    cartStickyBar(open);
  }
});

/* ---------------- Sticky booking bar (phones only, see CSS) ---------------- */
// Replaces the floating buttons on small screens, so nothing sits on top of the
// page's own buttons. The main button follows the visitor: open the booking if
// the cart has something, else add this page's experience, else list them all.
function cartStickyBar(openDrawer){
  const bar = document.createElement('div');
  bar.className = 'cta-bar';
  const wa = document.createElement('a');
  wa.className = 'cta-bar__wa';
  wa.href = 'https://wa.me/'+WA_PHONE;
  wa.target = '_blank'; wa.rel = 'noopener';
  wa.textContent = 'WhatsApp';
  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'cta-bar__main';
  const pageAdd = document.querySelector('.course-grid [data-cart-add]');
  const pageIds = new Set([...document.querySelectorAll('.course-grid [data-cart-add]')].map(b=>b.dataset.cartAdd));
  const pageId = pageIds.size === 1 && pageAdd ? pageAdd.dataset.cartAdd : null;
  const label = ()=>{
    const n = cartTotals().count;
    main.textContent = n ? t('cta.view')+' ('+n+')' : t(pageId ? 'cta.bookThis' : 'cta.book');
  };
  main.addEventListener('click', ()=>{
    if(!cartTotals().count){
      if(!pageId){
        const list = document.querySelector('.exp-grid');
        if(list){ list.scrollIntoView({behavior:'smooth'}); return; }
        const link = document.querySelector('.nav-links a[href$="experiences.html"]');
        if(link){ location.href = link.href; return; }
      } else cartAdd(pageId);
    }
    openDrawer();
  });
  document.addEventListener('cart:change', label);
  label();
  bar.appendChild(wa); bar.appendChild(main);
  document.body.appendChild(bar);
  document.body.classList.add('has-cta-bar');
  if(pageId) document.body.classList.add('has-cta-bar--product');
  // the homepage has its own booking form: step aside while it is on screen
  const own = document.querySelector('.cart-inline');
  if(own && 'IntersectionObserver' in window){
    new IntersectionObserver(([en])=>{ bar.classList.toggle('is-away', en.isIntersecting); }).observe(own);
  }
}
