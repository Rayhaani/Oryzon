/* mk-filter.js - marketplace filter icon + menu (brand style).
   Filters: Sort by (Newest / price), Verified vendors only, In stock only, Near me.
   It plugs into shop.js through window.mkFilterList (called by visibleProducts) and window.mkRefreshGrid. */
(function () {
  if (window.mkFilterInit) return; window.mkFilterInit = true;
  var S = { sort: 'new', verified: false, stock: false };
  var menu = null, dim = null, pending = false;

  function price(p) { var n = Number(p.priceValue); if (isFinite(n) && n > 0) return n; return parseFloat(String(p.price || '').replace(/[^0-9.]/g, '')) || 0; }
  function inStock(p) { return p.status !== 'Sold' && p.status !== 'Out of stock' && !(typeof p.stock === 'number' && p.stock <= 0); }
  function vid(p) { var c = window.__mkc; return c && c.vid ? c.vid(p) : ''; }
  function vendorOk(p) { var c = window.__mkc; if (!c) return true; var m = c.cache[vid(p)]; return !!(m && (m.verified || m.enterprise)); }
  function nearOn() { return !!(window.mkNearMeIsOn && window.mkNearMeIsOn()); }
  function anyOn() { return S.sort !== 'new' || S.verified || S.stock || nearOn(); }

  /* load vendor info (verified flag) for products that are not cached yet, then repaint once */
  function ensureVendors(list, then) {
    var c = window.__mkc; if (!c) { if (then) then(); return; }
    var need = list.filter(function (p) { var id = vid(p); return id && !(id in c.cache); });
    if (!need.length) { if (then) then(); return; }
    if (pending) return; pending = true;
    c.load(need, document.createElement('div')).catch(function () {}).then(function () { pending = false; if (then) then(); else if (S.verified && window.mkRefreshGrid) window.mkRefreshGrid(); });
  }

  window.mkFilterActive = function () { return S.sort !== 'new' || S.verified || S.stock; };
  window.mkFilterList = function (list) {
    var out = list;
    if (S.stock) out = out.filter(inStock);
    if (S.verified) { ensureVendors(out); out = out.filter(vendorOk); }
    if (S.sort === 'low' || S.sort === 'high') out = out.slice().sort(function (a, b) { return S.sort === 'low' ? price(a) - price(b) : price(b) - price(a); });
    return out;
  };

  function css() {
    if (document.getElementById('mk-filter-css')) return;
    var s = document.createElement('style'); s.id = 'mk-filter-css';
    s.textContent = '.mkf-btn{position:relative;flex:none;background:none;border:0;padding:0 0 0 10px;margin:0;color:#fff;display:flex;align-items:center;cursor:pointer}'
      + '.mkf-btn.on{color:#E3C48D}.mkf-dot{display:none;position:absolute;right:-3px;top:-3px;width:8px;height:8px;border-radius:50%;background:#E3C48D;pointer-events:none}.mkf-btn.on .mkf-dot{display:block}'
      + '.mkf-dim{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9300}'
      + '.mkf-menu{position:fixed;width:240px;z-index:9301;display:flex;flex-direction:column;gap:8px;max-height:calc(100vh - 90px);overflow-y:auto}'
      + '.mkf-card{background:#141414;border-radius:16px;padding:2px 0}.mkf-sh{font-size:10.5px;letter-spacing:.6px;color:rgba(255,255,255,.4);padding:10px 16px 2px}'
      + '.mkf-it{display:flex;justify-content:space-between;align-items:center;padding:0 16px;height:36px;font-size:14px;font-weight:500;color:#fff;cursor:pointer}'
      + '.mkf-it span{color:#8a8a8a;font-size:13px;font-weight:400}.mkf-it.on,.mkf-it.on span{color:#E3C48D}.mkf-it:active{background:rgba(255,255,255,.05)}'
      + '.mkf-close{flex:none;height:42px;border-radius:21px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:15px;cursor:pointer;background:radial-gradient(ellipse 90% 140% at 48% 0%,#AE9871 0%,#9F8963 22%,#866543 50%,#75522E 72%,#614020 100%)}';
    document.head.appendChild(s);
  }
  function row(label, val, on, act) { return '<div class="mkf-it' + (on ? ' on' : '') + '" data-a="' + act + '">' + label + '<span>' + val + '</span></div>'; }
  function build() {
    var ck = '\u2713', near = nearOn();
    return '<div class="mkf-card"><div class="mkf-sh">SORT BY</div>'
      + row('Newest', S.sort === 'new' ? ck : '', S.sort === 'new', 'sort:new')
      + row('Price: low to high', S.sort === 'low' ? ck : '', S.sort === 'low', 'sort:low')
      + row('Price: high to low', S.sort === 'high' ? ck : '', S.sort === 'high', 'sort:high') + '</div>'
      + '<div class="mkf-card"><div class="mkf-sh">SHOW</div>'
      + row('Verified vendors only', S.verified ? 'On' : 'Off', S.verified, 'verified')
      + row('In stock only', S.stock ? 'On' : 'Off', S.stock, 'stock')
      + row('Near me', near ? 'On' : 'Off', near, 'near') + '</div>'
      + '<div class="mkf-card"><div class="mkf-it" data-a="clear">Clear filters</div></div><div class="mkf-close" data-a="close">Close</div>';
  }
  function sync() { var b = document.getElementById('mkFilterBtn'); if (b) b.classList.toggle('on', anyOn()); if (menu) menu.innerHTML = build(); }
  function apply() { if (window.mkRefreshGrid) window.mkRefreshGrid(); sync(); }
  function closeMenu(fromBack) {
    if (!menu) return;
    menu.remove(); if (dim) dim.remove(); menu = dim = null;
    if (!fromBack && window.NxBack) NxBack.closed('mk-filter');
  }
  function handle(e) {
    var t = e.target.closest('[data-a]'); if (!t) return; var a = t.dataset.a;
    if (a.indexOf('sort:') === 0) { S.sort = a.slice(5); apply(); }
    else if (a === 'verified') { S.verified = !S.verified; if (S.verified) { var base = (window.mkBaseProducts ? window.mkBaseProducts() : []); ensureVendors(base, apply); sync(); } else apply(); }
    else if (a === 'stock') { S.stock = !S.stock; apply(); }
    else if (a === 'near') { closeMenu(); if (window.toggleNearMe) window.toggleNearMe(); }
    else if (a === 'clear') { S.sort = 'new'; S.verified = false; S.stock = false; apply(); }
    else if (a === 'close') closeMenu();
  }
  function open() {
    closeMenu(); css();
    var b = document.getElementById('mkFilterBtn'); if (!b) return;
    dim = document.createElement('div'); dim.className = 'mkf-dim'; dim.onclick = function () { closeMenu(); };
    menu = document.createElement('div'); menu.className = 'mkf-menu'; menu.innerHTML = build(); menu.onclick = handle;
    var r = b.getBoundingClientRect(); menu.style.top = (r.bottom + 10) + 'px'; menu.style.right = '8px';
    document.body.appendChild(dim); document.body.appendChild(menu);
    if (window.NxBack) NxBack.open('mk-filter', function () { closeMenu(true); });
  }
  /* the filter icon sits at the end of the search bar; the bar is re-created whenever the shop page is entered, so check regularly */
  function ensureIcon() {
    var bar = document.getElementById('topSearchBar');
    if (!bar) { if (menu) closeMenu(); return; }
    if (document.getElementById('mkFilterBtn')) return;
    css();
    var b = document.createElement('button'); b.type = 'button'; b.id = 'mkFilterBtn'; b.className = 'mkf-btn'; b.setAttribute('aria-label', 'Filter');
    b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg><i class="mkf-dot"></i>';
    b.onclick = function (e) { e.stopPropagation(); if (menu) closeMenu(); else open(); };
    bar.appendChild(b); sync();
  }
  /* keep the icon state right after Near me is switched on or off */
  var tnm = window.toggleNearMe;
  if (typeof tnm === 'function') window.toggleNearMe = async function () { var r = await tnm.apply(this, arguments); sync(); return r; };
  ensureIcon(); setInterval(ensureIcon, 800);
})();
