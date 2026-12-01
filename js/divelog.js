/* Dive log: arm the reveal, run counters + gauges once on view, flip cards on tap. */
(function(){
  var logs=document.querySelectorAll('.dlog');
  if(!logs.length) return;
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function count(el){
    var to=parseFloat(el.getAttribute('data-to')), dec=parseInt(el.getAttribute('data-dec')||'0',10);
    var pad=parseInt(el.getAttribute('data-pad')||'0',10);
    function fmt(n){ var s=n.toFixed(dec); while(s.length<pad) s='0'+s; return s; }
    if(reduce||isNaN(to)){ el.textContent=fmt(to); return; }
    var t0=null, dur=1300;
    function step(t){
      if(t0===null) t0=t;
      var p=Math.min((t-t0)/dur,1), e=1-Math.pow(1-p,3);
      el.textContent=fmt(to*e);
      if(p<1) requestAnimationFrame(step);
    }
    el.textContent=fmt(0);
    requestAnimationFrame(step);
  }

  logs.forEach(function(log){
    log.querySelectorAll('.dlog__cell').forEach(function(c,i){ c.style.setProperty('--n',i); });
    log.setAttribute('data-armed','');
    var go=function(){
      if(log.classList.contains('is-live')) return;
      log.classList.add('is-live');
      log.querySelectorAll('[data-to]').forEach(count);
    };
    if('IntersectionObserver' in window){
      var io=new IntersectionObserver(function(es){
        es.forEach(function(e){ if(e.isIntersecting){ go(); io.disconnect(); } });
      },{threshold:.25});
      io.observe(log);
    } else go();
    log.addEventListener('click',function(ev){
      var c=ev.target.closest('.dlog__cell'); if(!c) return;
      var on=c.classList.toggle('is-flipped'); c.setAttribute('aria-pressed',on?'true':'false');
    });
  });
})();
