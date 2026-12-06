/* mk-ads.js — Ads for the marketplace: advertiser flow (promote → pay → manage) + ad slots (home banner, search, category top,
   sponsored store, "More from…") with server-verified impression / click / enquiry tracking.
   Backend: nexus-ads-routes.js on the Render server. Nothing here decides money or counts — the server does. */
(function (G) {
  'use strict';
  if (G.mkAds) return;
  var API = 'https://oryzon-backend-ed1q.onrender.com';
  var CFG = { apiKey: 'AIzaSyDExSOnFbN-wJbT1UFgB-kBs37bEa3KiWc', authDomain: 'oryzon-50ea4.firebaseapp.com', projectId: 'oryzon-50ea4', appId: '1:782106742622:web:902d512bfe42dd4cf289cf' };
  var BACK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3.8 7.3 12l8.2 8.2"/></svg>';
  var PLN = { home_banner: 'Home banner', search: 'Search results', category_top: 'Category top', sponsored_store: 'Sponsored store', more_from: 'More from…' };
  var PLSUB = { home_banner: 'Top carousel on the shop', search: 'Above matching results', category_top: 'Banner inside a category', sponsored_store: 'Store card on the shop', more_from: 'On product pages' };
  /* surface: the same file runs on the marketplace (shop.html) and on services.html. Wallet, payments and admin are shared. */
  function SVC() { try { return !!(G.NXShared && G.NXShared.section && G.NXShared.section() === 'svc'); } catch (e) { return false; } }
  function isSv(k) { return /^svc_/.test(k); }
  function PN(k) { return PLN_S[k] || PLN[k] || k; }
  var PLN_S = { svc_home_banner: 'Home banner', svc_featured: 'Featured provider', svc_category_top: 'Category top', svc_search: 'Search results', svc_profile_related: 'Similar providers' };
  var PLSUB_S = { svc_home_banner: 'Top carousel on the services home', svc_featured: 'Sponsored card among top providers', svc_category_top: 'Banner at the top of a category', svc_search: 'Above matching search results', svc_profile_related: 'On other providers’ profiles' };
  function me() { return localStorage.getItem('nexus_user_session') || ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t) { var d = document.createElement('div'); d.className = 'mk-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  /* money: everything is stored and priced in US dollars (cents). The user's own currency is shown as an estimate; the gateway charges the exact amount. */
  var CC_CUR = { NG: 'NGN', GH: 'GHS', KE: 'KES', ZA: 'ZAR' };
  function usd(c) { var d = (c || 0) / 100; return '$' + d.toLocaleString('en-US', { minimumFractionDigits: d % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function fmtC(minor, cur) { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100); } catch (e) { return cur + ' ' + Math.round(minor / 100).toLocaleString(); } }
  function myCur() {
    var fx = (CONF && CONF.fx) || {}, s = G.mkLocState ? G.mkLocState() : {}, c = '';
    try { c = localStorage.getItem('mk_ads_cur') || ''; } catch (e) {}
    if (!c) c = CC_CUR[String(s.cc || '').toUpperCase()] || '';
    return fx[c] ? c : 'USD';
  }
  function localTxt(cents, cur) { var fx = (CONF && CONF.fx) || {}; cur = cur || myCur(); return cur === 'USD' || !fx[cur] ? '' : '≈ ' + fmtC(Math.round(cents * fx[cur]), cur); }
  function nfmt(n) { return Math.round(n || 0).toLocaleString(); }
  function $(s, r) { return (r || document).querySelector(s); }

  /* ---------------- auth + api ---------------- */
  var authP = null;
  function getAuthObj() {
    if (authP) return authP;
    authP = (G.mkGetFs ? G.mkGetFs() : Promise.resolve()).then(function () { return import('https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js'); }).then(function (a) {
      return import('https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js').then(function (m) { var app = a.getApps().length ? a.getApp() : a.initializeApp(CFG); return m.getAuth(app); });
    }).then(function (au) { return (au.authStateReady ? au.authStateReady() : Promise.resolve()).then(function () { return au; }); }).catch(function () { authP = null; return null; });
    return authP;
  }
  function token(quiet) {
    if (G.firebase && G.firebase.auth && (SVC() || /services/i.test(location.pathname))) {
      return new Promise(function (ok) { var n = 0; (function w() { var u = G.firebase.auth().currentUser; if (u) return u.getIdToken().then(ok, function () { ok(''); }); if (++n > 30) return ok(''); setTimeout(w, 200); })(); });
    }
    return getAuthObj().then(function (au) { return au && au.currentUser ? au.currentUser.getIdToken() : ''; }).catch(function () { return ''; }); }
  function api(path, o) {
    o = o || {};
    return token().then(function (t) {
      var h = { 'Content-Type': 'application/json' }; if (t) h.Authorization = 'Bearer ' + t;
      return fetch(API + path, { method: o.method || 'GET', headers: h, body: o.body ? JSON.stringify(o.body) : undefined, keepalive: !!o.keepalive }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || ('Error ' + r.status)); e.code = r.status; throw e; } return j; });
      });
    });
  }
  G.mkApi = api; G.mkAds_token = token;
  var CONF = null;
  function config() { return CONF ? Promise.resolve(CONF) : api('/ads/config').then(function (c) { CONF = c; return c; }); }

  /* ---------------- overlay shell (stack of views, Back stays on shop.html) ---------------- */
  var root = null, stack = [], pushed = false, swallow = false;
  function shell() {
    if (root) return root;
    root = document.createElement('div'); root.id = 'mk-ads';
    root.innerHTML = '<div class="ma-hd"><button type="button" class="ma-back" aria-label="Back">' + BACK + '</button><div class="ma-t"></div><div class="ma-r"></div></div><div class="ma-body"></div><div class="ma-ft"></div>';
    document.body.appendChild(root);
    $('.ma-back', root).onclick = function () { back(true); };
    return root;
  }
  function paint() {
    var v = stack[stack.length - 1]; if (!v) return; shell();
    $('.ma-t', root).textContent = v.title || ''; $('.ma-r', root).innerHTML = v.right || '';
    var b = $('.ma-body', root), f = $('.ma-ft', root); b.innerHTML = ''; f.innerHTML = ''; f.style.display = 'none';
    v.render(b, f);
  }
  function push(v) {
    shell(); stack.push(v); root.classList.add('on'); document.documentElement.classList.add('ma-lock');
    if (!pushed) { try { history.pushState({ mkAds: 1 }, '', location.href); pushed = true; } catch (e) {} }
    paint();
  }
  function replace(v) { stack[stack.length - 1] = v; paint(); }
  function setFooter(html, handler) { var f = $('.ma-ft', root); f.innerHTML = html; f.style.display = html ? 'flex' : 'none'; if (handler) f.onclick = handler; }
  function back(ui) {
    var v = stack[stack.length - 1];
    if (v && v.onBack && v.onBack()) return;
    if (stack.length > 1) { stack.pop(); paint(); return; }
    closeAll(ui);
  }
  function closeAll(ui) {
    stack = []; if (root) root.classList.remove('on'); document.documentElement.classList.remove('ma-lock');
    if (ui === true && pushed) { pushed = false; swallow = true; try { history.back(); } catch (e) { swallow = false; } } else pushed = false;
  }
  (function () {
    var NO = G.NexusOverlay = G.NexusOverlay || {}; if (NO.__mkAdsWrapped) return; NO.__mkAdsWrapped = true;
    var prev = NO.isOpen;
    NO.isOpen = function () { if ((root && root.classList.contains('on')) || swallow) return true; return typeof prev === 'function' ? prev.apply(NO, arguments) : false; };
    G.addEventListener('popstate', function (e) {
      if (swallow) { swallow = false; e.stopImmediatePropagation(); return; }
      if (root && root.classList.contains('on')) {
        e.stopImmediatePropagation();
        var v = stack[stack.length - 1], handled = false;
        if (v && v.onBack && v.onBack()) handled = true;
        else if (stack.length > 1) { stack.pop(); paint(); handled = true; }
        if (handled) { try { history.pushState({ mkAds: 1 }, '', location.href); } catch (er) {} return; }
        pushed = false; closeAll(false);
      }
    }, true);
  })();

  /* ---------------- small UI helpers ---------------- */
  function chart(a, b, w, h) {
    w = w || 340; h = h || 90; if (!a.length) return '<div class="ma-nochart">No data yet</div>';
    function pts(v) { var m = Math.max.apply(null, v.concat([1])); return v.map(function (x, i) { return (v.length < 2 ? w / 2 : i * w / (v.length - 1)).toFixed(1) + ',' + (h - 8 - x / m * (h - 22)).toFixed(1); }).join(' '); }
    var p = pts(a);
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="' + h + '" preserveAspectRatio="none"><defs><linearGradient id="mag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E3C48D" stop-opacity=".28"/><stop offset="1" stop-color="#E3C48D" stop-opacity="0"/></linearGradient></defs><polygon points="0,' + h + ' ' + p + ' ' + w + ',' + h + '" fill="url(#mag)"/><polyline points="' + p + '" fill="none" stroke="#E3C48D" stroke-width="2.2"/>' + (b ? '<polyline points="' + pts(b) + '" fill="none" stroke="#6db4ff" stroke-width="2" stroke-dasharray="4 3"/>' : '') + '</svg>';
  }
  function tag(c) {
    var s = c.status, t = Date.now(), m = { pending_payment: ['Unpaid', 'paus'], in_review: ['In review', 'pend'], rejected: ['Rejected', 'end'], ended: ['Ended', 'end'], exhausted: ['Budget used', 'end'], cancelled: ['Cancelled', 'end'] };
    if (s === 'approved') return c.paused ? ['Paused', 'paus'] : (c.startAt > t ? ['Scheduled', 'pend'] : ['Live', 'live']);
    return m[s] || [s, 'paus'];
  }
  function thumbStyle(u) { return u ? 'background-image:url(' + esc(u) + ')' : ''; }

  /* ========================================================= PROMOTE FLOW ========================================================= */
  var P = null;
  function newP(ctx) {
    ctx = ctx || {};
    return { step: 1, kind: ctx.kind || (SVC() ? 'provider' : 'product'), productId: ctx.productId || '', product: null, headline: ctx.headline || '', goal: ctx.goal || 'enquiries', cc: ctx.cc || '', state: ctx.state || '', start: 'today', startDate: '',
      placements: ctx.placements || (SVC() ? ['svc_home_banner', 'svc_search'] : ['home_banner', 'search']), budgetUsd: ctx.budgetUsd || 20, days: ctx.days || 7, pay: 'paystack', cur: '', agree: true, existingId: ctx.existingId || '', existingTotal: ctx.existingTotal || 0, category: '', keywords: [], city: '', svcItems: null, provider: null, balance: 0, products: null, creativeImg: '' };
  }
  function promote(ctx) {
    if (!me()) { toast('Please sign in first'); return; }
    P = newP(ctx); if (P.existingId) P.step = 4;
    push(promoteView());
    Promise.all([config(), api('/ads/wallet').catch(function () { return { balanceCents: 0 }; })]).then(function (r) { P.balance = r[1].balanceCents || 0; if (ctx && ctx.existingId) { P.step = 4; } if (P.step === 4) paint(); });
    if (ctx && ctx.existingId) { P.step = 4; }
  }
  function promoteView() {
    return { title: 'Promote', onBack: function () { if (P && P.step > 1 && P.step < 5) { P.step--; paint(); return true; } return false; }, render: function (b) { stepRender(b); } };
  }
  function stepsBar(n) {
    var L = [SVC() ? 'Service' : 'Product', 'Audience', 'Budget', 'Pay'];
    return '<div class="ma-step">' + L.map(function (l, i) { return '<div class="' + (i < n ? 'on' : '') + '"></div>'; }).join('') + '</div><div class="ma-stl">' + L.map(function (l, i) { return '<span class="' + (i < n ? 'on' : '') + '">' + l + '</span>'; }).join('') + '</div>';
  }
  function stepRender(b) {
    var t = { 1: SVC() ? 'Promote your services' : 'Promote a product', 2: 'Audience & creative', 3: 'Budget & duration', 4: 'Payment', 5: 'Ad submitted' }[P.step]; $('.ma-t', root).textContent = t;
    if (P.step === 1) s1(b); else if (P.step === 2) s2(b); else if (P.step === 3) s3(b); else if (P.step === 4) s4(b); else s5(b);
  }
  function step(n) { P.step = n; paint(); }

  /* step 1 — product */
  function s1(b) {
    if (SVC()) return s1svc(b);
    b.innerHTML = stepsBar(1) + '<div class="ma-pd"><div class="ma-lb">Choose what to promote</div><div id="ma-pl"><div class="ma-note">Loading your products…</div></div></div>';
    function draw() {
      var l = P.products || [], h = '';
      l.forEach(function (p) { h += '<div class="ma-row' + (P.kind === 'product' && P.productId === p.id ? ' on' : '') + '" data-id="' + esc(p.id) + '"><div class="ma-th" style="' + thumbStyle(p.image) + '"></div><div class="ma-grow"><div class="ma-nm">' + esc(p.name) + '</div><div class="ma-pr">' + esc(p.price || '') + '</div></div><div class="ma-ck">' + (P.kind === 'product' && P.productId === p.id ? '✓' : '') + '</div></div>'; });
      if (!l.length) h = '<div class="ma-note">You have no live products yet. List a product first, or promote your store.</div>';
      h += '<div class="ma-lb" style="margin-top:16px">Or promote your whole store</div><div class="ma-row' + (P.kind === 'store' ? ' on' : '') + '" data-store="1"><div class="ma-th ma-store">▣</div><div class="ma-grow"><div class="ma-nm">Sponsored store</div><div class="ma-pr dim">Show your store to new buyers</div></div><div class="ma-ck">' + (P.kind === 'store' ? '✓' : '') + '</div></div><div class="ma-note" style="margin-top:14px">Your product must be live and have clear photos. Ads are reviewed before they go live.</div>';
      $('#ma-pl', b).innerHTML = h;
      setFooter('<button type="button" class="ma-btn" id="ma-go"' + ((P.kind === 'product' && !P.productId) ? ' disabled' : '') + '>Continue</button>');
      $('#ma-go', root).onclick = function () { if (P.kind === 'product' && !P.productId) return; pick2(); step(2); };
    }
    function pick2() { if (P.kind === 'product') { P.product = (P.products || []).filter(function (p) { return p.id === P.productId; })[0] || null; if (P.product && !P.headline) P.headline = P.product.name; if (P.product && !P.state) { P.state = P.product.state || ''; } } else if (!P.headline) P.headline = me(); }
    b.onclick = function (e) {
      var r = e.target.closest('.ma-row'); if (!r) return;
      if (r.dataset.store) { P.kind = 'store'; P.productId = ''; P.placements = ['sponsored_store', 'home_banner']; } else { P.kind = 'product'; P.productId = r.dataset.id; if (P.placements.indexOf('sponsored_store') > -1 && P.placements.length === 2) P.placements = ['home_banner', 'search']; }
      draw();
    };
    function load() {
      if (P.products) return draw();
      G.mkGetFs().then(function (F) { var m = F.m; return m.getDocs(m.query(m.collection(F.db, 'products'), m.where('vendorId', '==', me()), m.limit(60))); }).then(function (s) {
        P.products = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (p) { return p.name; });
        if (P.productId && !P.products.some(function (p) { return p.id === P.productId; })) P.productId = '';
        draw();
      }).catch(function () { P.products = []; draw(); });
    }
    load();
    if (P.existingId || (P.productId && P.products)) { /* keep */ }
  }

  /* step 2 — audience + creative */
  /* step 1 (services) — promote my profile, or one service from my menu */
  function s1svc(b) {
    b.innerHTML = stepsBar(1) + '<div class="ma-pd"><div class="ma-lb">Choose what to promote</div><div id="ma-pl"><div class="ma-note">Loading your profile…</div></div></div>';
    function draw() {
      var pv = P.provider || {}, l = P.svcItems || [], h = '';
      h += '<div class="ma-row' + (P.kind === 'provider' ? ' on' : '') + '" data-prov="1"><div class="ma-th ma-store" style="' + thumbStyle(pv.img) + '">' + (pv.img ? '' : '▣') + '</div><div class="ma-grow"><div class="ma-nm">Your profile</div><div class="ma-pr dim">Get more bookings, quotes and chats</div></div><div class="ma-ck">' + (P.kind === 'provider' ? '✓' : '') + '</div></div>';
      if (l.length) h += '<div class="ma-lb" style="margin-top:16px">Or promote one service</div>';
      l.forEach(function (p) { var on = P.kind === 'service' && P.productId === p.id; h += '<div class="ma-row' + (on ? ' on' : '') + '" data-id="' + esc(p.id) + '"><div class="ma-th" style="' + thumbStyle(p.image) + '"></div><div class="ma-grow"><div class="ma-nm">' + esc(p.name) + '</div><div class="ma-pr">' + esc(p.priceTxt || '') + '</div></div><div class="ma-ck">' + (on ? '✓' : '') + '</div></div>'; });
      h += '<div class="ma-note" style="margin-top:14px">Your profile must be published, with clear photos. Ads are reviewed before they go live.</div>';
      $('#ma-pl', b).innerHTML = h;
      setFooter('<button type="button" class="ma-btn" id="ma-go"' + ((P.kind === 'service' && !P.productId) ? ' disabled' : '') + '>Continue</button>');
      $('#ma-go', root).onclick = function () { if (P.kind === 'service' && !P.productId) return; pick2(); step(2); };
    }
    function pick2() {
      var pv = P.provider || {};
      if (P.kind === 'service') { P.product = (P.svcItems || []).filter(function (p) { return p.id === P.productId; })[0] || null; if (P.product) { P.headline = P.headline || P.product.name; P.product = { name: P.product.name, price: P.product.priceTxt, image: P.product.image || pv.img, category: P.product.category }; } P.placements = P.placements.filter(function (k) { return k !== 'svc_profile_related'; }); if (!P.placements.length) P.placements = ['svc_home_banner', 'svc_search']; }
      else { P.product = { name: pv.name, price: pv.sub, image: pv.img }; if (!P.headline) P.headline = pv.name || me(); }
      P.category = pv.category || (P.product && P.product.category) || ''; P.keywords = [pv.catLabel, pv.category, pv.city].filter(Boolean);
      if (!P.state && pv.city) P.state = '';
    }
    b.onclick = function (e) {
      var r = e.target.closest('.ma-row'); if (!r) return;
      if (r.dataset.prov) { P.kind = 'provider'; P.productId = ''; P.headline = ''; P.placements = ['svc_featured', 'svc_home_banner']; } else { P.kind = 'service'; P.productId = r.dataset.id; P.headline = ''; P.placements = ['svc_home_banner', 'svc_search']; }
      draw();
    };
    function load() {
      if (P.svcItems) return draw();
      var fb = G.firebase; if (!fb || !fb.database) { P.svcItems = []; return draw(); }
      fb.database().ref('providers/' + me()).once('value').then(function (sn) {
        var d = sn.val() || {}, items = [], cats = d.categories || {};
        P.provider = { name: d.businessName || d.username || me(), category: d.category || '', catLabel: d.categoryLabel || '', city: d.city || '', img: d.photoUrl || d.coverImageUrl || ((d.portfolio && d.portfolio[0] && (d.portfolio[0].url || d.portfolio[0])) || ''), sub: (d.categoryLabel || d.category || '') + (d.city ? ' · ' + d.city : '') };
        if (!/^https:/.test(P.provider.img || '')) P.provider.img = '';
        Object.keys(cats).forEach(function (ck) { var it = cats[ck].items || {}; Object.keys(it).forEach(function (ik) { var x = it[ik]; if (!x || !x.name) return; var pr = x.price != null && x.price !== '' ? x.price : (x.tiers && x.tiers[0] && x.tiers[0].price); items.push({ id: ik, name: x.name, category: d.category || ck, image: /^https:/.test(x.image || '') ? x.image : '', priceTxt: pr ? String(pr) : '' }); }); });
        P.svcItems = items.slice(0, 60); draw();
      }).catch(function () { P.svcItems = []; P.provider = { name: me() }; draw(); });
    }
    load();
  }

  /* ---------- audience ---------- */
  function countries() {
    var idx = G.NXGeo && G.NXGeo.index && G.NXGeo.index(), seen = {}, out = [];
    if (idx) idx.forEach(function (p) { if (!seen[p.cc]) { seen[p.cc] = 1; out.push([p.cc, G.NXGeo.countryName(p.cc)]); } });
    out.sort(function (a, b) { return a[1] < b[1] ? -1 : 1; });
    var ng = out.filter(function (x) { return x[0] === 'NG'; })[0] || ['NG', 'Nigeria'];
    return [ng].concat(out.filter(function (x) { return x[0] !== 'NG'; }));
  }
  function statesOf(cc) {
    if (cc === 'NG' && G.NXGeo) return G.NXGeo.states();
    var idx = G.NXGeo && G.NXGeo.index && G.NXGeo.index(), seen = {}, out = [];
    if (idx) idx.forEach(function (p) { if (p.cc === cc && p.st && !seen[p.st]) { seen[p.st] = 1; out.push(p.st); } });
    return out.sort();
  }
  function s2(b) {
    var img = (P.product && P.product.image) || '';
    b.innerHTML = stepsBar(2) + '<div class="ma-pd"><div class="ma-lb">Preview · Home banner</div><div class="ma-ban" id="ma-pv" style="' + (img ? 'background-image:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.65)),url(' + esc(img) + ')' : 'background:linear-gradient(135deg,#7a5c3a,#2b2118)') + '"><span class="ma-sp">Sponsored</span><div><div class="ma-tx" id="ma-pt">' + esc(P.headline) + '</div><div class="ma-sub">' + esc((P.product && P.product.price) || '') + ' · ' + esc(me()) + '</div></div></div>' +
      '<div class="ma-lb">Headline</div><div class="ma-inp"><input id="ma-hl" maxlength="60" value="' + esc(P.headline) + '" placeholder="Short, clear headline"><span id="ma-hc">' + P.headline.length + ' / 60</span></div>' +
      '<div class="ma-lb">Goal</div><div class="ma-pills"><button type="button" class="' + (P.goal === 'enquiries' ? 'on' : '') + '" data-g="enquiries">' + (SVC() ? 'Get bookings & chats' : 'Get enquiries') + '</button><button type="button" class="' + (P.goal === 'visits' ? 'on' : '') + '" data-g="visits">' + (SVC() ? 'Profile visits' : 'Store visits') + '</button></div>' +
      '<div class="ma-lb">Show ads to</div><div class="ma-two"><select id="ma-cc"><option value="">Everywhere</option>' + countries().map(function (c) { return '<option value="' + c[0] + '"' + (P.cc === c[0] ? ' selected' : '') + '>' + esc(c[1]) + '</option>'; }).join('') + '</select><select id="ma-st"' + (P.cc ? '' : ' disabled') + '><option value="">All states</option>' + (P.cc ? statesOf(P.cc).map(function (s) { return '<option' + (P.state === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') : '') + '</select></div>' +
      '<div class="ma-lb">Start</div><div class="ma-pills"><button type="button" class="' + (P.start === 'today' ? 'on' : '') + '" data-s="today">Today</button><button type="button" class="' + (P.start === 'tomorrow' ? 'on' : '') + '" data-s="tomorrow">Tomorrow</button><button type="button" class="' + (P.start === 'date' ? 'on' : '') + '" data-s="date">Pick date</button></div>' + (P.start === 'date' ? '<input type="date" id="ma-dt" class="ma-date" value="' + esc(P.startDate) + '" min="' + new Date().toISOString().slice(0, 10) + '">' : '') +
      '<div class="ma-note" style="margin-top:12px">Ads show only to people in the area you choose. Image must be clear, no text covering the product, no prohibited items.</div></div>';
    setFooter('<button type="button" class="ma-btn" id="ma-go">Continue</button>');
    $('#ma-go', root).onclick = function () { if (!P.headline.trim()) { toast('Write a headline'); return; } if (P.start === 'date' && !P.startDate) { toast('Pick a start date'); return; } step(3); };
    $('#ma-hl', b).oninput = function () { P.headline = this.value; $('#ma-pt', b).textContent = this.value; $('#ma-hc', b).textContent = this.value.length + ' / 60'; };
    $('#ma-cc', b).onchange = function () { P.cc = this.value; P.state = ''; paint(); };
    $('#ma-st', b).onchange = function () { P.state = this.value; };
    var dt = $('#ma-dt', b); if (dt) dt.onchange = function () { P.startDate = this.value; };
    b.querySelectorAll('[data-g]').forEach(function (x) { x.onclick = function () { P.goal = x.dataset.g; paint(); }; });
    b.querySelectorAll('[data-s]').forEach(function (x) { x.onclick = function () { P.start = x.dataset.s; paint(); }; });
  }

  /* step 3 — budget + duration (metered) */
  function posToBudget(p, mn, mx) { var pts = [[0, mn], [33, 50], [66, 250], [100, mx]], i = 0; while (i < 2 && p > pts[i + 1][0]) i++; var a = pts[i], c = pts[i + 1], v = a[1] + (p - a[0]) / (c[0] - a[0]) * (c[1] - a[1]); return Math.max(mn, Math.min(mx, v < 100 ? Math.round(v) : Math.round(v / 5) * 5)); }
  function budgetToPos(v, mn, mx) { var pts = [[0, mn], [33, 50], [66, 250], [100, mx]], i = 0; while (i < 2 && v > pts[i + 1][1]) i++; var a = pts[i], c = pts[i + 1]; return Math.max(0, Math.min(100, a[0] + (v - a[1]) / (c[1] - a[1]) * (c[0] - a[0]))); }
  function estimate() {
    var pr = CONF.pricing, n = P.placements.length || 1, per = P.budgetUsd * 100 / n, views = 0, clicks = 0;
    P.placements.forEach(function (k) { var x = pr.placements[k]; if (!x) return; if (x.model === 'cpm') { var v = per / x.rateCents * 1000; views += v; clicks += v * 0.02; } else { var c = per / x.rateCents; clicks += c; views += c / 0.03; } });
    return { v1: views * 0.7, v2: views * 1.3, c1: clicks * 0.7, c2: clicks * 1.3 };
  }
  function s3(b) {
    config().then(function () {
      var pr = CONF.pricing, mn = pr.minBudgetCents / 100, mx = pr.maxBudgetCents / 100;
      if (P.budgetUsd < mn) P.budgetUsd = mn; if (P.budgetUsd > mx) P.budgetUsd = mx;
      var NM = SVC() ? PLN_S : PLN, SB = SVC() ? PLSUB_S : PLSUB;
      var rows = Object.keys(NM).filter(function (k) { return pr.placements[k] && pr.placements[k].enabled; }).map(function (k) {
        var x = pr.placements[k], on = P.placements.indexOf(k) > -1;
        return '<div class="ma-row ma-pl' + (on ? ' on' : '') + '" data-k="' + k + '"><div class="ma-grow"><div class="ma-nm">' + NM[k] + '</div><div class="ma-pr dim">' + SB[k] + ' · ' + (x.model === 'cpm' ? 'per 1,000 views' : 'per click') + '</div></div><div class="ma-gold">' + usd(x.rateCents) + '</div><div class="ma-ck">' + (on ? '✓' : '') + '</div></div>';
      }).join('');
      var bp = budgetToPos(P.budgetUsd, mn, mx), e = estimate();
      b.innerHTML = stepsBar(3) + '<div class="ma-pd"><div class="ma-lb">Where your ad appears</div>' + rows +
        '<div class="ma-dr" style="margin-top:14px"><span>Total budget</span><b class="ma-gold" id="ma-bv" style="font-size:18px">' + usd(P.budgetUsd * 100) + '</b></div><div class="ma-s" id="ma-bl" style="text-align:right;margin:-4px 0 6px">' + localTxt(P.budgetUsd * 100) + '</div><input type="range" class="ma-rg" id="ma-br" min="0" max="100" step="1" value="' + bp + '" style="--p:' + bp + '%">' +
        '<div class="ma-tk"><span>' + usd(mn * 100) + '</span><span>$50</span><span>$250</span><span>' + usd(mx * 100) + '</span></div>' +
        '<div class="ma-dr" style="margin-top:8px"><span>Duration</span><b id="ma-dv">' + P.days + ' day' + (P.days > 1 ? 's' : '') + '</b></div><input type="range" class="ma-rg" id="ma-dr" min="' + pr.minDays + '" max="' + pr.maxDays + '" step="1" value="' + P.days + '" style="--p:' + ((P.days - pr.minDays) / (pr.maxDays - pr.minDays) * 100) + '%">' +
        '<div class="ma-card" style="margin-top:12px"><div class="ma-kv"><span class="dim">Estimated views</span><b id="ma-ev">' + nfmt(e.v1) + ' – ' + nfmt(e.v2) + '</b></div><div class="ma-kv"><span class="dim">Estimated clicks</span><b id="ma-ec">' + nfmt(e.c1) + ' – ' + nfmt(e.c2) + '</b></div></div>' +
        '<div class="ma-note" style="margin-top:8px">Estimates use typical click rates and are not a promise. You pay only for real views and clicks. When the budget is used up, the ad stops. Unspent money goes back to your Ad credit.</div></div>';
      setFooter('<button type="button" class="ma-btn" id="ma-go">Continue to payment</button>');
      function upd() { var e2 = estimate(); $('#ma-ev', b).textContent = nfmt(e2.v1) + ' – ' + nfmt(e2.v2); $('#ma-ec', b).textContent = nfmt(e2.c1) + ' – ' + nfmt(e2.c2); }
      b.onclick = function (ev) { var r = ev.target.closest('.ma-pl'); if (!r) return; var k = r.dataset.k, i = P.placements.indexOf(k); if (i > -1) { if (P.placements.length === 1) { toast('Keep at least one placement'); return; } P.placements.splice(i, 1); } else P.placements.push(k); r.classList.toggle('on'); r.querySelector('.ma-ck').textContent = i > -1 ? '' : '✓'; upd(); };
      $('#ma-br', b).oninput = function () { P.budgetUsd = posToBudget(+this.value, mn, mx); this.style.setProperty('--p', this.value + '%'); $('#ma-bv', b).textContent = usd(P.budgetUsd * 100); $('#ma-bl', b).textContent = localTxt(P.budgetUsd * 100); upd(); };
      $('#ma-dr', b).oninput = function () { P.days = +this.value; this.style.setProperty('--p', ((P.days - pr.minDays) / (pr.maxDays - pr.minDays) * 100) + '%'); $('#ma-dv', b).textContent = P.days + ' day' + (P.days > 1 ? 's' : ''); };
      $('#ma-go', root).onclick = function () { if (!P.placements.length) { toast('Choose a placement'); return; } step(4); };
    }).catch(function () { b.innerHTML = '<div class="ma-pd"><div class="ma-note">Could not load prices. Check your connection and try again.</div></div>'; });
  }

  /* step 4 — pay */
  function startAtMs() { if (P.start === 'tomorrow') { var d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); return d.getTime(); } if (P.start === 'date' && P.startDate) return new Date(P.startDate + 'T08:00:00').getTime(); return Date.now() + 120000; }
  function s4(b) {
    var total = P.existingId ? (P.existingTotal || 0) : P.budgetUsd, canCredit = P.balance >= total * 100;
    if (!canCredit && P.pay === 'credit') P.pay = 'paystack'; else if (canCredit && !P.__picked) { P.pay = 'credit'; }
    var rows = [['credit', 'Ad credit', 'Balance ' + usd(P.balance), !canCredit], ['paystack', 'Paystack', 'Card · Bank · USSD'], ['flutterwave', 'Flutterwave', 'Card · Bank · Mobile money']].map(function (r) {
      return '<div class="ma-row' + (P.pay === r[0] ? ' on' : '') + (r[3] ? ' dis' : '') + '" data-p="' + r[0] + '"><div class="ma-grow"><div class="ma-nm">' + r[1] + '</div><div class="ma-pr dim">' + r[2] + (r[3] ? ' · not enough' : '') + '</div></div><div class="ma-ck">' + (P.pay === r[0] ? '✓' : '') + '</div></div>';
    }).join('');
    var cc = P.cur || myCur(), fx = (CONF && CONF.fx) || {}, curRow = '';
    if (P.pay !== 'credit') { var opts = cc === 'USD' ? ['USD'] : ['USD', cc]; if (!fx[cc]) { cc = 'USD'; opts = ['USD']; } curRow = '<div class="ma-lb">Pay in</div><div class="ma-pills" id="ma-cur">' + opts.map(function (c) { return '<button type="button" class="' + (c === cc ? 'on' : '') + '" data-c="' + c + '">' + c + '</button>'; }).join('') + '</div>' + (cc !== 'USD' && fx[cc] ? '<div class="ma-note" style="margin-top:6px">You will be charged ' + fmtC(Math.round(total * 100 * fx[cc]), cc) + ' (1 USD = ' + fx[cc].toLocaleString() + ' ' + cc + '). Your Ad credit and budget stay in US dollars.</div>' : ''); }
    P.__cc = P.pay === 'credit' ? 'USD' : cc;
    var sum = P.existingId ? '<div class="ma-kv"><span class="dim">Ad</span><b>' + esc(P.headline || '') + '</b></div>' : '<div class="ma-kv"><span class="dim">Ad budget</span><b>' + usd(P.budgetUsd * 100) + '</b></div><div class="ma-kv"><span class="dim">Placements</span><b>' + P.placements.map(function (k) { return PN(k); }).join(', ') + '</b></div><div class="ma-kv"><span class="dim">Runs</span><b>' + P.days + ' days · ' + (P.start === 'today' ? 'starts after approval' : P.start) + '</b></div><div class="ma-kv"><span class="dim">Audience</span><b>' + esc(P.state || (P.cc ? G.NXGeo.countryName(P.cc) : 'Everywhere')) + '</b></div>';
    b.innerHTML = stepsBar(4) + '<div class="ma-pd"><div class="ma-lb">Order summary</div><div class="ma-card"><div class="ma-sumh"><div class="ma-th" style="' + thumbStyle(P.product && P.product.image) + '"></div><div><div class="ma-nm">' + esc(P.headline || me()) + '</div><div class="ma-pr dim">' + (P.kind === 'store' ? 'Sponsored store' : 'Product ad') + '</div></div></div>' + sum + '<div class="ma-kv ma-tot"><span>Total</span><b class="ma-gold" style="font-size:17px">' + usd(total * 100) + '</b></div></div><div class="ma-lb">Pay with</div>' + rows + curRow +
      '<label class="ma-agree"><input type="checkbox" id="ma-ag"' + (P.agree ? ' checked' : '') + '><span>I agree to the <b class="ma-gold">Ad policy</b>. Ads are reviewed before they go live. Rejected ads are refunded to Ad credit.</span></label>' +
      '<div class="ma-note" style="margin-top:8px">🔒 Payment is confirmed securely on our server. Your ad goes to review only after the payment is verified.</div></div>';
    setFooter('<button type="button" class="ma-btn" id="ma-pay">Pay ' + (P.pay !== 'credit' && cc !== 'USD' && fx[cc] ? fmtC(Math.round(total * 100 * fx[cc]), cc) : usd(total * 100)) + '</button>');
    b.onclick = function (e) { var cb = e.target.closest('#ma-cur [data-c]'); if (cb) { P.cur = cb.dataset.c; try { localStorage.setItem('mk_ads_cur', cb.dataset.c); } catch (x) {} paint(); return; } var r = e.target.closest('.ma-row[data-p]'); if (!r || r.classList.contains('dis')) return; P.pay = r.dataset.p; P.__picked = true; paint(); };
    $('#ma-ag', b).onchange = function () { P.agree = this.checked; };
    $('#ma-pay', root).onclick = function () { pay(this); };
  }
  function pay(btn) {
    if (!P.agree) { toast('Please accept the Ad policy'); return; }
    btn.disabled = true; var old = btn.textContent; btn.textContent = 'Please wait…';
    var make = P.existingId ? Promise.resolve({ id: P.existingId }) : api('/ads/campaigns', { method: 'POST', body: {
      kind: P.kind, productId: P.productId, category: P.category || '', keywords: P.keywords || [], placements: P.placements, days: P.days, budgetUsd: P.budgetUsd, startAt: startAtMs(), objective: P.goal,
      targeting: { cc: P.cc, state: P.state }, creative: { headline: P.headline, sub: SVC() ? ((P.product && (P.product.price || P.product.sub)) || (P.provider && P.provider.sub) || '') : '', imageUrl: (P.product && /^https:/.test(P.product.image || '')) ? P.product.image : '' } } });
    make.then(function (c) { P.campaignId = c.id; return api('/ads/checkout', { method: 'POST', body: { campaignId: c.id, provider: P.pay, currency: P.__cc || 'USD' } }); }).then(function (r) {
      if (r.paid) { P.step = 5; paint(); return; }
      if (r.url) { try { sessionStorage.setItem('mk_ads_pend', P.campaignId); } catch (e) {} location.href = r.url; return; }
      throw new Error('Payment could not start');
    }).catch(function (e) { btn.disabled = false; btn.textContent = old; toast(e.message || 'Could not continue'); });
  }
  function s5(b) {
    b.innerHTML = '<div class="ma-done"><div class="ma-tick">✓</div><div class="ma-big">Payment received</div><div class="ma-sub2">Your ad is now in review. We usually reply within 24 hours.</div></div><div class="ma-pd"><div class="ma-card ma-tl"><div><i class="on">✓</i><div><b>Paid</b><span>Verified on our server</span></div></div><div><i class="cur">●</i><div><b>In review</b><span>Checked for quality and policy</span></div></div><div><i></i><div><b class="dim">Live</b><span>Starts after approval</span></div></div></div><div class="ma-note" style="margin-top:12px">If the ad is rejected you get a full refund to Ad credit, with the reason.</div></div>';
    setFooter('<button type="button" class="ma-btn" id="ma-my">View my ads</button><button type="button" class="ma-btn2" id="ma-sh">' + (SVC() ? 'Back to services' : 'Back to shop') + '</button>');
    $('#ma-my', root).onclick = function () { stack = []; manager(); }; $('#ma-sh', root).onclick = function () { closeAll(true); };
    var f = $('.ma-ft', root); f.classList.add('col');
  }

  /* ========================================================= MANAGER (dashboard) ========================================================= */
  function manager() {
    if (!me()) { toast('Please sign in first'); return; }
    config().catch(function () {});
    push({ title: 'Ads manager', render: function (b) {
      b.innerHTML = '<div class="ma-pd"><div class="ma-note">Loading…</div></div>';
      api('/ads/my').then(function (d) { drawManager(b, d); }).catch(function (e) { b.innerHTML = '<div class="ma-pd"><div class="ma-note">' + esc(e.message || 'Could not load') + '</div></div>'; });
    } });
  }
  var FILTER = 'all';
  function drawManager(b, d) {
    (function () {                         // one shared wallet, but each section shows its own ads
      var want = SVC() ? 'services' : 'marketplace', all = d.campaigns || [];
      var mine = all.filter(function (c) { return (c.surface || 'marketplace') === want; });
      if (mine.length === all.length) return;
      var t = { spentCents: 0, impressions: 0, clicks: 0, enquiries: 0 };
      mine.forEach(function (c) { t.spentCents += c.spentCents || 0; t.impressions += c.impressions || 0; t.clicks += c.clicks || 0; t.enquiries += c.enquiries || 0; });
      t.ctr = t.impressions ? Math.round(t.clicks / t.impressions * 1000) / 10 : 0;
      d = Object.assign({}, d, { campaigns: mine, totals: t, series: [] });
    })();
    var t = d.totals, ser = d.series || [], cpe = t.enquiries ? Math.round(t.spentCents / t.enquiries) : 0;
    var list = d.campaigns.filter(function (c) { var g = tag(c)[0]; return FILTER === 'all' || (FILTER === 'live' && g === 'Live') || (FILTER === 'review' && (g === 'In review' || g === 'Unpaid')) || (FILTER === 'ended' && (g === 'Ended' || g === 'Budget used' || g === 'Rejected')); });
    var h = '<div class="ma-pd"><div class="ma-note" style="margin-bottom:10px"><span class="ma-gold" id="ma-ver" style="text-decoration:underline;cursor:pointer">Get verified badge</span> — build trust with buyers</div><div class="ma-card ma-wal"><div><div class="ma-s">Ad credit</div><div class="ma-gold ma-bigv">' + usd(d.balanceCents) + '</div></div><button type="button" class="ma-btn2" id="ma-top">Add funds</button></div>' +
      '<div class="ma-kp"><div class="ma-card"><span>Spend</span><b class="ma-gold">' + usd(t.spentCents) + '</b></div><div class="ma-card"><span>Views</span><b>' + nfmt(t.impressions) + '</b></div><div class="ma-card"><span>Clicks</span><b>' + nfmt(t.clicks) + '</b></div><div class="ma-card"><span>CTR</span><b>' + t.ctr + '%</b></div><div class="ma-card"><span>Enquiries</span><b>' + nfmt(t.enquiries) + '</b></div><div class="ma-card"><span>Cost / enquiry</span><b>' + (cpe ? usd(cpe) : '—') + '</b></div></div>' +
      '<div class="ma-card" style="margin-top:8px;padding:10px 10px 4px"><div class="ma-leg"><span class="ma-gold">● Views</span><span style="color:#6db4ff">● Clicks · last 7 days</span></div>' + chart(ser.map(function (x) { return x.impressions; }), ser.map(function (x) { return x.clicks; })) + '</div>' +
      '<div class="ma-pills ma-f">' + [['all', 'All'], ['live', 'Live'], ['review', 'In review'], ['ended', 'Ended']].map(function (f) { return '<button type="button" class="' + (FILTER === f[0] ? 'on' : '') + '" data-f="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>';
    if (!list.length) h += '<div class="ma-note" style="margin-top:14px">No ads here yet.</div>';
    list.forEach(function (c) {
      var g = tag(c), pct = c.budgetCents ? Math.min(100, Math.round(c.spentCents / c.budgetCents * 100)) : 0, days = Math.max(0, Math.ceil((c.endAt - Date.now()) / 86400000));
      var sub = g[0] === 'Rejected' ? 'Reason: ' + esc(c.rejectReason || '—') : (c.status === 'approved' ? days + ' day' + (days === 1 ? '' : 's') + ' left' + (c.targeting && c.targeting.state ? ' · ' + esc(c.targeting.state) : '') : (c.placements || []).map(function (k) { return PN(k); }).join(', '));
      h += '<div class="ma-card ma-c" data-id="' + c.id + '"><div class="ma-ch"><div class="ma-th ma-s42" style="' + thumbStyle(c.creative && c.creative.imageUrl) + '"></div><div class="ma-grow"><div class="ma-nm">' + esc(c.creative && c.creative.headline) + '</div><div class="ma-s">' + sub + '</div></div><span class="ma-tag ' + g[1] + '">' + g[0] + '</span></div>' +
        (pct >= 70 && c.status === 'approved' && !c.paused ? '<div class="ma-warn">⚠ ' + pct + '% of budget used</div>' : '') +
        '<div class="ma-bar"><i style="width:' + pct + '%"></i></div><div class="ma-cl"><span class="ma-s">' + usd(c.spentCents) + ' of ' + usd(c.budgetCents) + '</span><span class="ma-gold">' + nfmt(c.clicks) + ' clicks · ' + nfmt(c.enquiries) + ' enquiries</span></div><div class="ma-mini">' +
        (c.status === 'approved' ? '<button type="button" class="ma-btn2" data-a="' + (c.paused ? 'resume' : 'pause') + '">' + (c.paused ? 'Resume' : 'Pause') + '</button>' : '') +
        (c.status === 'pending_payment' ? '<button type="button" class="ma-btn2" data-a="paynow">Pay now</button><button type="button" class="ma-btn2" data-a="cancel">Cancel</button>' : '') +
        (c.status === 'rejected' ? '<button type="button" class="ma-btn2" data-a="redo">Fix &amp; resubmit</button>' : '') +
        '<button type="button" class="ma-btn2" data-a="det">Details</button></div></div>';
    });
    b.innerHTML = h + '</div>'; setFooter('<button type="button" class="ma-btn" id="ma-new">＋ New ad</button>');
    $('#ma-new', root).onclick = function () { promote({}); };
    $('#ma-top', b).onclick = topupSheet; var vr = $('#ma-ver', b); if (vr) vr.onclick = function () { if (SVC() && G.openGetVerified) { closeAll(true); G.openGetVerified(me()); } else if (G.mkTrust) G.mkTrust.requestVerification(); };
    b.onclick = function (e) {
      var f = e.target.closest('[data-f]'); if (f) { FILTER = f.dataset.f; drawManager(b, d); return; }
      var btn = e.target.closest('[data-a]'), card = e.target.closest('.ma-c'); if (!card) return;
      var id = card.dataset.id, c = d.campaigns.filter(function (x) { return x.id === id; })[0], a = btn && btn.dataset.a;
      if (!a) { detail(id); return; }
      if (a === 'det') detail(id);
      else if (a === 'pause' || a === 'resume') api('/ads/campaign/' + id + '/' + a, { method: 'POST' }).then(function () { return api('/ads/my'); }).then(function (n) { drawManager(b, n); toast(a === 'pause' ? 'Ad paused' : 'Ad resumed'); }).catch(function (er) { toast(er.message); });
      else if (a === 'cancel') api('/ads/campaign/' + id + '/cancel', { method: 'POST' }).then(function () { return api('/ads/my'); }).then(function (n) { drawManager(b, n); }).catch(function (er) { toast(er.message); });
      else if (a === 'paynow') { promote({ existingId: id, headline: c.creative.headline, kind: c.kind, existingTotal: c.budgetCents / 100 }); }
      else if (a === 'redo') promote({ kind: c.kind, productId: c.productId, headline: c.creative.headline, placements: c.placements, budgetUsd: c.budgetCents / 100, days: c.days, cc: c.targeting && c.targeting.cc, state: c.targeting && c.targeting.state, goal: c.objective });
    };
  }
  function topupSheet() {
    var o = document.createElement('div'); o.className = 'ma-sheet-bg'; var amt = 25, prov = 'paystack', cur = myCur();
    o.innerHTML = '<div class="ma-sheet"><div class="ma-grab"></div><div class="ma-sh-t">Add Ad credit</div><div class="ma-pills" id="ma-am">' + [10, 25, 50, 100].map(function (n) { return '<button type="button" class="' + (n === amt ? 'on' : '') + '" data-n="' + n + '">$' + n + '</button>'; }).join('') + '</div><div class="ma-s" id="ma-tl" style="margin-top:8px">' + localTxt(amt * 100, cur) + '</div><div class="ma-lb">Pay in</div><div class="ma-pills" id="ma-pc">' + (cur === 'USD' ? ['USD'] : ['USD', cur]).map(function (c) { return '<button type="button" class="' + (c === cur ? 'on' : '') + '" data-c="' + c + '">' + c + '</button>'; }).join('') + '</div><div class="ma-lb">Pay with</div><div class="ma-pills" id="ma-pv"><button type="button" class="on" data-p="paystack">Paystack</button><button type="button" data-p="flutterwave">Flutterwave</button></div><button type="button" class="ma-btn" id="ma-tg" style="margin-top:16px">Continue</button></div>';
    document.body.appendChild(o);
    o.onclick = function (e) { if (e.target === o) o.remove(); var n = e.target.closest('[data-n]'), p = e.target.closest('[data-p]'); if (n) { amt = +n.dataset.n; o.querySelectorAll('[data-n]').forEach(function (x) { x.classList.toggle('on', x === n); }); $('#ma-tl', o).textContent = localTxt(amt * 100, cur); } var cb = e.target.closest('[data-c]'); if (cb) { cur = cb.dataset.c; o.querySelectorAll('[data-c]').forEach(function (x) { x.classList.toggle('on', x === cb); }); } if (p) { prov = p.dataset.p; o.querySelectorAll('[data-p]').forEach(function (x) { x.classList.toggle('on', x === p); }); } };
    $('#ma-tg', o).onclick = function () { this.disabled = true; api('/ads/topup', { method: 'POST', body: { amountUsd: amt, provider: prov, currency: cur, surface: SVC() ? 'services' : 'marketplace' } }).then(function (r) { if (r.url) location.href = r.url; }).catch(function (e) { toast(e.message); o.remove(); }); };
  }

  /* ---------------- campaign detail ---------------- */
  function detail(id) {
    push({ title: 'Ad details', render: function (b) {
      b.innerHTML = '<div class="ma-pd"><div class="ma-note">Loading…</div></div>';
      api('/ads/campaign/' + id).then(function (d) {
        var c = d.campaign, g = tag(c), days = d.days || [], pct = c.budgetCents ? Math.min(100, Math.round(c.spentCents / c.budgetCents * 100)) : 0;
        $('.ma-r', root).innerHTML = '<span class="ma-tag ' + g[1] + '">' + g[0] + '</span>';
        var pl = Object.keys(d.byPlacement).filter(function (k) { return (c.placements || []).indexOf(k) > -1; }).map(function (k) { var x = d.byPlacement[k], ctr = x.impressions ? (x.clicks / x.impressions * 100).toFixed(1) : '0.0'; return '<div class="ma-kv"><span>' + PN(k) + '</span><span class="ma-s">' + nfmt(x.impressions) + ' views · ' + nfmt(x.clicks) + ' clicks · ' + ctr + '%</span></div>'; }).join('');
        b.innerHTML = '<div class="ma-pd"><div class="ma-card ma-sumh"><div class="ma-th" style="' + thumbStyle(c.creative.imageUrl) + '"></div><div class="ma-grow"><div class="ma-s">Budget</div><div class="ma-nm">' + usd(c.budgetCents) + ' · ' + c.days + ' days</div><div class="ma-bar" style="margin:6px 0 0"><i style="width:' + pct + '%"></i></div></div><div style="text-align:right"><div class="ma-s">Ends</div><div class="ma-nm">' + new Date(c.endAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + '</div></div></div>' +
          '<div class="ma-kp" style="margin-top:8px"><div class="ma-card"><span>Views</span><b>' + nfmt(c.impressions) + '</b></div><div class="ma-card"><span>Clicks</span><b>' + nfmt(c.clicks) + '</b></div><div class="ma-card"><span>CTR</span><b>' + c.ctr + '%</b></div><div class="ma-card"><span>Spent</span><b class="ma-gold">' + usd(c.spentCents) + '</b></div><div class="ma-card"><span>Enquiries</span><b>' + nfmt(c.enquiries) + '</b></div><div class="ma-card"><span>Cost / enquiry</span><b>' + (c.enquiries ? usd(c.spentCents / c.enquiries) : '—') + '</b></div></div>' +
          '<div class="ma-card" style="margin-top:8px;padding:10px 10px 4px"><div class="ma-leg"><span class="ma-gold">● Views by day</span></div>' + chart(days.map(function (x) { return x.impressions; }), days.map(function (x) { return x.clicks; })) + '</div>' +
          '<div class="ma-lb">By placement</div><div class="ma-card" style="padding:4px 12px">' + (pl || '<div class="ma-note">No delivery yet.</div>') + '</div>' +
          (c.rejectReason ? '<div class="ma-note" style="margin-top:10px;color:#ff9a9a">Rejected: ' + esc(c.rejectReason) + '</div>' : '') +
          (c.fraudFlag ? '<div class="ma-note" style="margin-top:10px">Unusual traffic is being checked on this ad.</div>' : '') +
          '<div class="ma-note" style="margin-top:8px">Counted on our server only: a view needs the ad at least 50% visible for 1 second. Repeat views, repeat clicks and bots are filtered out.</div></div>';
        setFooter(c.status === 'approved' ? '<button type="button" class="ma-btn2 wide" id="ma-pr">' + (c.paused ? 'Resume ad' : 'Pause ad') + '</button>' : '');
        var pr = $('#ma-pr', root); if (pr) pr.onclick = function () { api('/ads/campaign/' + id + '/' + (c.paused ? 'resume' : 'pause'), { method: 'POST' }).then(function () { stack.pop(); paint(); }).catch(function (e) { toast(e.message); }); };
      }).catch(function (e) { b.innerHTML = '<div class="ma-pd"><div class="ma-note">' + esc(e.message) + '</div></div>'; });
    } });
  }

  /* ---------------- coming back from the payment page ---------------- */
  function handleReturn() {
    var q = new URLSearchParams(location.search), ref = q.get('adpay'); if (!ref) return;
    var txid = q.get('transaction_id') || '';
    try { var u = new URL(location.href); ['adpay', 'transaction_id', 'status', 'tx_ref', 'reference', 'trxref'].forEach(function (k) { u.searchParams.delete(k); }); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
    var topup = /^TOP_/.test(ref), tries = 0;
    push({ title: 'Payment', render: function (b) {
      b.innerHTML = '<div class="ma-done"><div class="ma-spin"></div><div class="ma-big">Confirming your payment…</div><div class="ma-sub2">Please wait a moment.</div></div>';
      (function go() {
        api('/ads/verify?ref=' + encodeURIComponent(ref) + (txid ? '&transaction_id=' + encodeURIComponent(txid) : '')).then(function (r) {
          if (r.paid) { if (topup) { stack = []; toast('Ad credit added'); manager(); } else { P = newP({}); P.step = 5; stack = []; push(promoteView()); } return; }
          if (++tries < 4) return setTimeout(go, 2500);
          b.innerHTML = '<div class="ma-done"><div class="ma-big">Payment not confirmed yet</div><div class="ma-sub2">If money left your account it will appear in a few minutes. You will not be charged twice.</div></div>'; setFooter('<button type="button" class="ma-btn" id="ma-rt">Check again</button>'); $('#ma-rt', root).onclick = function () { tries = 0; paint(); };
        }).catch(function (e) { b.innerHTML = '<div class="ma-done"><div class="ma-big">Could not confirm</div><div class="ma-sub2">' + esc(e.message) + '</div></div>'; });
      })();
    } });
  }

  /* ========================================================= AD SLOTS (serving + tracking) ========================================================= */
  var REG = [], sent = {};
  function ctxNow(extra) {
    var s = G.mkLocState ? G.mkLocState() : {}, c = { cc: s.cc || '', state: s.state || '', lga: s.lga || '' };
    if (!c.state && G.mkUserGeo && G.NXGeo && G.NXGeo.nearest) { try { var n = G.NXGeo.nearest(G.mkUserGeo.lat, G.mkUserGeo.lng); if (n && n.d < 150) { c.cc = 'NG'; c.state = n.state; c.lga = n.lga; } } catch (e) {} }
    return Object.assign(c, extra || {});
  }
  function serve(placement, extra, n) {
    var c = ctxNow(extra), qs = 'placement=' + placement + '&n=' + (n || 1) + Object.keys(c).filter(function (k) { return c[k]; }).map(function (k) { return '&' + k + '=' + encodeURIComponent(c[k]); }).join('');
    return api('/ads/serve?' + qs).then(function (r) { return (r.ads || []).map(function (a) { a._i = REG.push(a) - 1; return a; }); }).catch(function () { return []; });
  }
  function post(type, ad) { api('/ads/event', { method: 'POST', body: { token: ad.token, type: type }, keepalive: true }).catch(function () {}); }
  function seen(el, ad) {                  // 50 % visible for 1 s → one impression
    if (!ad || sent['i' + ad.token]) return; var timer = null;
    if (!('IntersectionObserver' in G)) { setTimeout(function () { sent['i' + ad.token] = 1; post('impression', ad); }, 1000); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) {
      if (e.isIntersecting && e.intersectionRatio >= 0.5) { if (!timer) timer = setTimeout(function () { if (!sent['i' + ad.token]) { sent['i' + ad.token] = 1; post('impression', ad); } io.disconnect(); }, 1000); }
      else if (timer) { clearTimeout(timer); timer = null; }
    }); }, { threshold: [0, 0.5, 1] });
    io.observe(el);
  }
  function openAd(ad) {
    if (!sent['c' + ad.token]) { sent['c' + ad.token] = 1; post('click', ad); }
    try { sessionStorage.setItem('mk_ad_last', JSON.stringify({ t: Date.now(), token: ad.token, vendorId: ad.vendorId, productId: ad.productId || '' })); } catch (e) {}
    if (ad.surface === 'services' || isSv(ad.placement || '')) {
      try { var cl = document.getElementById('mk-ads'); if (cl && cl.classList.contains('on')) closeAll(true); } catch (e) {}
      if (G.openProfileSheet) { var go = function () { G.openProfileSheet(ad.vendorId); }; if (G.PROS && !G.PROS.some(function (p) { return String(p.id) === String(ad.vendorId); }) && G.fetchFirebaseProviderAsPro) G.fetchFirebaseProviderAsPro(ad.vendorId).then(function (p) { if (p) { G.PROS.push(p); } go(); }); else go(); }
      return;
    }
    try { if (G.closeSearchOverlay) G.closeSearchOverlay(); } catch (e) {}
    if (ad.kind === 'product' && ad.productId && G.goToProduct) G.goToProduct({ id: ad.productId, name: ad.creative.headline, price: ad.creative.sub, image: ad.creative.imageUrl, vendorId: ad.vendorId });
    else if (G.openStoreFrontOverlay) G.openStoreFrontOverlay(ad.vendorId);
  }
  G.mkAdsEnquiry = function (vendorId, productId) {      // called by "Send enquiry" / "Chat now"
    try {
      var l = JSON.parse(sessionStorage.getItem('mk_ad_last') || 'null'); if (!l || Date.now() - l.t > 86400000 || sent['e' + l.token]) return;
      if (String(l.vendorId).toLowerCase() !== String(vendorId).toLowerCase()) return; if (l.productId && productId && String(l.productId) !== String(productId)) return;
      sent['e' + l.token] = 1; post('enquiry', { token: l.token });
    } catch (e) {}
  };
  function bannerHTML(ad, big) {
    var cr = ad.creative || {}, bg = cr.imageUrl ? 'background-image:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.7)),url(' + esc(cr.imageUrl) + ')' : 'background:linear-gradient(135deg,#a07a3f,#2b2118 70%)';
    return '<div class="ma-ban' + (big ? ' big' : '') + '" data-ma="' + ad._i + '" style="' + bg + '"><span class="ma-sp">Sponsored</span><div class="ma-bt"><div class="ma-tx">' + esc(cr.headline) + '</div><div class="ma-sub">' + esc(cr.sub || ad.vendorId) + '</div></div><span class="ma-cta">' + esc(cr.cta || 'View') + '</span></div>';
  }
  function bindClicks(el) { el.addEventListener('click', function (e) { var n = e.target.closest('[data-ma]'); if (!n) return; var ad = REG[+n.dataset.ma]; if (ad) { e.stopPropagation(); openAd(ad); } }); }
  var heroT = null;
  function hero(el) {
    if (!el) return; if (!el.__b) { el.__b = 1; bindClicks(el); }
    serve('home_banner', {}, 3).then(function (ads) {
      clearInterval(heroT); if (!ads.length) { el.innerHTML = ''; el.style.display = 'none'; return; }
      el.style.display = ''; el.innerHTML = '<div class="ma-hero"><div class="ma-sl">' + ads.map(function (a, i) { return '<div class="ma-slide' + (i ? '' : ' on') + '">' + bannerHTML(a, true) + '</div>'; }).join('') + '</div>' + (ads.length > 1 ? '<div class="ma-dots">' + ads.map(function (a, i) { return '<i class="' + (i ? '' : 'on') + '"></i>'; }).join('') + '</div>' : '') + '</div>';
      var sl = el.querySelectorAll('.ma-slide'), ds = el.querySelectorAll('.ma-dots i'), cur = 0;
      sl.forEach(function (s, i) { seen(s, ads[i]); });
      if (ads.length > 1) heroT = setInterval(function () { if (!document.body.contains(el)) return clearInterval(heroT); sl[cur].classList.remove('on'); ds[cur].classList.remove('on'); cur = (cur + 1) % ads.length; sl[cur].classList.add('on'); ds[cur].classList.add('on'); }, 5000);
    });
  }
  function storeCard(el) {
    if (!el) return; if (!el.__b) { el.__b = 1; bindClicks(el); }
    serve('sponsored_store', {}, 1).then(function (ads) {
      if (!ads.length) { el.innerHTML = ''; el.style.display = 'none'; return; } var a = ads[0], cr = a.creative; el.style.display = '';
      el.innerHTML = '<div class="ma-store" data-ma="' + a._i + '"><div class="ma-sth"><span class="ma-sp">Sponsored store</span></div><div class="ma-stb"><div class="ma-av" style="' + thumbStyle(cr.imageUrl) + '"></div><div class="ma-grow"><div class="ma-nm">' + esc(cr.headline || a.vendorId) + '</div><div class="ma-s">' + esc(cr.sub || '@' + a.vendorId) + '</div></div></div><div class="ma-btn ma-sm">' + esc(cr.cta || 'Visit store') + '</div></div>';
      seen(el.firstChild, a);
    });
  }
  function catBanner(el, cat) {
    if (!el) return; if (!el.__b) { el.__b = 1; bindClicks(el); }
    serve('category_top', { cat: cat || '' }, 1).then(function (ads) { if (!ads.length) { el.innerHTML = ''; el.style.display = 'none'; return; } el.style.display = ''; el.innerHTML = bannerHTML(ads[0], false); seen(el.firstChild, ads[0]); });
  }
  function searchAds(q) {            // returns HTML for sponsored result rows (caller inserts it, then calls mkAdsBind(container))
    return serve('search', { q: q }, 2).then(function (ads) {
      return ads.map(function (a) { var cr = a.creative; return '<div class="ma-sr" data-ma="' + a._i + '"><div class="ma-th ma-s62" style="' + thumbStyle(cr.imageUrl) + '"></div><div class="ma-grow"><div class="ma-nm">' + esc(cr.headline) + '</div><div class="ma-pr">' + esc(cr.sub || '') + '</div><div class="ma-s"><span class="ma-sp">Sponsored</span> ' + esc(a.vendorId) + '</div></div></div>'; }).join('');
    });
  }
  function bind(container) {
    if (!container.__mab) { container.__mab = 1; bindClicks(container); }
    container.querySelectorAll('.ma-sr').forEach(function (n) { seen(n, REG[+n.dataset.ma]); });
  }
  function moreFrom(el, p) {
    if (!el) return; if (!el.__b) { el.__b = 1; bindClicks(el); }
    serve('more_from', { cat: (p && p.category) || '' }, 3).then(function (ads) {
      ads = ads.filter(function (a) { return !p || String(a.productId) !== String(p.id); });
      if (!ads.length) { el.innerHTML = ''; el.style.display = 'none'; return; } el.style.display = '';
      el.innerHTML = '<div class="ma-mh"><b>More from sellers like this</b><span class="ma-sp">Sponsored</span></div><div class="ma-mr">' + ads.map(function (a) { var cr = a.creative; return '<div class="ma-mc" data-ma="' + a._i + '"><div class="ma-mi" style="' + thumbStyle(cr.imageUrl) + '"></div><div class="ma-nm">' + esc(cr.headline) + '</div><div class="ma-pr">' + esc(cr.sub || '') + '</div></div>'; }).join('') + '</div>';
      el.querySelectorAll('.ma-mc').forEach(function (n) { seen(n, REG[+n.dataset.ma]); });
    });
  }

  /* ---------------- services slots ---------------- */
  function svcBanner(ad, big) { return bannerHTML(ad, big); }
  function sHero(el) {
    if (!el) return; if (!el.__b) { el.__b = 1; bindClicks(el); }
    serve('svc_home_banner', {}, 3).then(function (ads) {
      clearInterval(heroT); if (!ads.length) { el.innerHTML = ''; el.style.display = 'none'; return; }
      el.style.display = ''; el.innerHTML = '<div class="ma-hero"><div class="ma-sl">' + ads.map(function (a, i) { return '<div class="ma-slide' + (i ? '' : ' on') + '">' + svcBanner(a, true) + '</div>'; }).join('') + '</div>' + (ads.length > 1 ? '<div class="ma-dots">' + ads.map(function (a, i) { return '<i class="' + (i ? '' : 'on') + '"></i>'; }).join('') + '</div>' : '') + '</div>';
      var sl = el.querySelectorAll('.ma-slide'), ds = el.querySelectorAll('.ma-dots i'), cur = 0;
      sl.forEach(function (x, i) { seen(x, ads[i]); });
      if (ads.length > 1) heroT = setInterval(function () { if (!document.body.contains(el)) return clearInterval(heroT); sl[cur].classList.remove('on'); ds[cur].classList.remove('on'); cur = (cur + 1) % ads.length; sl[cur].classList.add('on'); ds[cur].classList.add('on'); }, 5000);
    });
  }
  function provCards(el, placement, extra, n, title) {
    if (!el) return; if (!el.__b) { el.__b = 1; bindClicks(el); }
    serve(placement, extra, n).then(function (ads) {
      ads = ads.filter(function (a) { return !extra || !extra.exclude || String(a.vendorId).toLowerCase() !== String(extra.exclude).toLowerCase(); });
      if (!ads.length) { el.innerHTML = ''; el.style.display = 'none'; return; } el.style.display = '';
      el.innerHTML = '<div class="ma-mh"><b>' + esc(title) + '</b><span class="ma-sp">Sponsored</span></div><div class="ma-mr">' + ads.map(function (a) { var cr = a.creative; return '<div class="ma-mc" data-ma="' + a._i + '"><div class="ma-mi" style="' + thumbStyle(cr.imageUrl) + '"></div><div class="ma-nm">' + esc(cr.headline) + '</div><div class="ma-pr">' + esc(cr.sub || '') + '</div></div>'; }).join('') + '</div>';
      el.querySelectorAll('.ma-mc').forEach(function (x) { seen(x, REG[+x.dataset.ma]); });
    });
  }
  function sFeatured(el) { provCards(el, 'svc_featured', {}, 4, 'Featured providers'); }
  function sRelated(el, pro) { provCards(el, 'svc_profile_related', { cat: (pro && pro.category) || '', exclude: pro && pro.id }, 3, 'Similar providers'); }
  function sCategory(el, cat) {
    if (!el) return; if (!el.__b) { el.__b = 1; bindClicks(el); }
    serve('svc_category_top', { cat: cat || '' }, 1).then(function (ads) { if (!ads.length) { el.innerHTML = ''; el.style.display = 'none'; return; } el.style.display = ''; el.innerHTML = svcBanner(ads[0], false); seen(el.firstChild, ads[0]); });
  }
  function sSearch(q, cat) {
    return serve('svc_search', { q: q || '', cat: cat || '' }, 2).then(function (ads) {
      return ads.map(function (a) { var cr = a.creative; return '<div class="ma-sr" data-ma="' + a._i + '"><div class="ma-th ma-s62" style="' + thumbStyle(cr.imageUrl) + '"></div><div class="ma-grow"><div class="ma-nm">' + esc(cr.headline) + '</div><div class="ma-pr">' + esc(cr.sub || '') + '</div><div class="ma-s"><span class="ma-sp">Sponsored</span> ' + esc(a.vendorId) + '</div></div></div>'; }).join('');
    });
  }
  G.svcAds = { hero: sHero, featured: sFeatured, related: sRelated, category: sCategory, searchHTML: sSearch, bind: bind, promote: promote, manager: manager, summary: function () { return api('/ads/my').then(function (d) { var m = (d.campaigns || []).filter(function (c) { return c.surface === 'services'; }), t = { spentCents: 0, impressions: 0, clicks: 0, enquiries: 0, live: 0 }; m.forEach(function (c) { t.spentCents += c.spentCents || 0; t.impressions += c.impressions || 0; t.clicks += c.clicks || 0; t.enquiries += c.enquiries || 0; if (c.live) t.live++; }); t.balanceCents = d.balanceCents || 0; t.count = m.length; return t; }); }, usd: usd };

  G.mkAds = { promote: promote, manager: manager, hero: hero, store: storeCard, category: catBanner, searchHTML: searchAds, bind: bind, more: moreFrom };
  G.mkAdsPromote = promote; G.mkAdsManager = manager; G.mkAdsSearchHTML = searchAds; G.mkAdsBind = bind;
  function initSlots() { if (SVC()) { sHero($('#svcAdHero')); sFeatured($('#svcAdFeatured')); return; } hero($('#mkAdHero')); storeCard($('#mkAdStore')); }
  G.mkAds.refresh = initSlots;
  setTimeout(initSlots, 900); setTimeout(handleReturn, /services/i.test(location.pathname) ? 1800 : 600);
  G.addEventListener('mk-loc-change', initSlots);
})(window);
