/* mk-business.js — marketplace Inbox + My Business.
   Markup, CSS classes and reusable logic come from nx-shared.js / nx-shared.css (the SAME files services.html uses).
   This file only supplies marketplace DATA (Firestore: vendors, products, vendorChats). */
(function () {
  'use strict';
  if (window.__mk_business_js_ran) return; window.__mk_business_js_ran = true;
  var NX = window.NXShared, esc = NX.esc, toast = function (t) { (window.mkToast || function () {})(t); };
  var me = function () { return localStorage.getItem('nexus_user_session') || ''; };
  var FS = function () { return window.mkGetFs ? window.mkGetFs() : new Promise(function (res, rej) { var n = 0; (function w() { if (window.mkGetFs) res(window.mkGetFs()); else if (n++ < 100) setTimeout(w, 150); else rej(new Error('Overlays not loaded')); })(); }); };
  function userPic(un) { return FS().then(function (F) { return F.m.getDoc(F.m.doc(F.db, 'users', un)); }).then(function (d) { return d.exists() ? (d.data().userProfilePic || '') : ''; }); }

  /* ═════════════ INBOX (same UI/logic as services; data = marketplace chats only) ═════════════ */
  var buying = [], selling = [], tab = null, sub = 'all', picked = false;
  function ensureInbox() {
    var o = document.querySelector('#inbox-overlay[data-mk]');
    if (o) return o;
    o = document.createElement('div'); o.id = 'inbox-overlay'; o.setAttribute('data-mk', '1');
    o.style.cssText = 'display:none;position:fixed;inset:0;z-index:9050;background:#050505;flex-direction:column;';
    o.innerHTML = NX.inboxOverlayInner({ title: 'Business Chat' });
    document.body.appendChild(o);
    /* filter buttons (All / Needs Reply / Bot Handling / Taken Over) = the exact Report / Chat / Follow buttons of the product page (.nx-actions .btn-slim, active = .btn-gold) */
    var sf = o.querySelector('#inbox-selling-subfilters'); if (sf) { sf.classList.add('nx-actions'); sf.querySelectorAll('.inbox-subfilter-pill').forEach(function (p) { p.classList.add('btn-slim'); p.classList.toggle('btn-gold', p.classList.contains('active')); }); }
    if (window.NX && NX.inboxToolsWrap) NX.inboxToolsWrap();
    var tp = o.querySelector('#biz-tools-pane'); if (tp) tp.classList.add('mk-tools');   // marketplace Tools card: "Sell products" only
    return o;
  }
  /* Tools tab data (same numbers as chats.html: active chats in the last 7 days; views/orders only if tracked) */
  window.nxInboxToolsData = async function () {
    var F = await FS(), m = F.m, u = me(), out = { seller: false, chats: 0, views: null, orders: null };
    try { var vs = await m.getDoc(m.doc(F.db, 'vendors', u)); out.seller = vs.exists() && !!vs.data().storeName; } catch (e) {}
    try {
      var sn = await m.getDocs(m.query(m.collection(F.db, 'vendorChats'), m.where('vendorId', '==', u))), since = Date.now() - 7 * 86400000;
      sn.forEach(function (d) { var t = d.data().lastActive; t = t && t.toMillis ? t.toMillis() : (t && t.seconds ? t.seconds * 1000 : +t || 0); if (t >= since) out.chats++; });
      if (sn.size) out.seller = true;
    } catch (e) {}
    return out;
  };
  /* read the real last message of an E2E-encrypted room (same ECDH/AES-GCM scheme as chat-interior.js; key stays on this device) */
  function b64d(t) { var b = atob(t), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  async function decPreview(F, t) {
    var raw = String(t.lastText || '');
    if (raw.indexOf('\uD83D\uDD12') !== 0) return raw;                       // plain text — nothing to do
    var rest = raw.replace(/^\uD83D\uDD12\s*/, '');
    if (rest && rest !== 'Message') return rest;                                // "🔒 📷 Photo" → "📷 Photo"
    try {
      var priv = localStorage.getItem('nexus_e2e_priv_' + me()); if (!priv || !t._enc) return 'Message';
      var us = await F.m.getDoc(F.m.doc(F.db, 'users', t.otherId || (t.customerId === me() ? t.vendorId : t.customerId)));
      var pub = us.exists() && us.data().e2ePublicKey; if (!pub) return 'Message';
      var C = { name: 'ECDH', namedCurve: 'P-256' };
      var pk = await crypto.subtle.importKey('jwk', JSON.parse(priv), C, true, ['deriveKey', 'deriveBits']);
      var pp = await crypto.subtle.importKey('jwk', pub, C, true, []);
      var key = await crypto.subtle.deriveKey({ name: 'ECDH', public: pp }, pk, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(t._enc.iv) }, key, b64d(t._enc.ciphertext));
      var js = new TextDecoder().decode(pt); try { return JSON.parse(js).text || 'Message'; } catch (e) { return js; }
    } catch (e) { return 'Message'; }
  }
    function mkAuthReady() {
    return new Promise(function (res) {
      var real = function (u) { return u && !u.isAnonymous; }, a = null;
      try { a = firebase.auth(); } catch (e) { return res(false); }
      if (real(a.currentUser)) return res(true);
      var done = false, un = null, t = setTimeout(function () { fin(false); }, 12000);
      function fin(ok) { if (done) return; done = true; clearTimeout(t); try { un && un(); } catch (e) {} res(ok); }
      un = a.onAuthStateChanged(function (u) { if (real(u)) fin(true); });
      try { if (typeof guaranteeAuth === 'function') guaranteeAuth().catch(function () {}); } catch (e) {}
    });
    }
  async function loadThreads(kind) {
    var F = await FS(), m = F.m, u = me(), mine = kind === 'buying' ? 'customerId' : 'vendorId', other = kind === 'buying' ? 'vendorId' : 'customerId';
    await mkAuthReady();
    var snap = await m.getDocs(m.query(m.collection(F.db, 'vendorChats'), m.where(mine, '==', u)));
    var ts = []; snap.forEach(function (d) { var x = d.data(); if (x[other] && x.source === 'market') ts.push(Object.assign({ chatDocId: d.id }, x)); });
    /* marketplace chats now live in the shared chat-interior rooms (personalChats, flagged source:'market') */
    try {
      var ps = await m.getDocs(m.query(m.collection(F.db, 'personalChats'), m.where('members', 'array-contains', u)));
      ps.forEach(function (d) {
        var x = d.data(); if (String(d.id).indexOf('~biz~') < 0 || x.source !== 'market' || !x.marketVendor || !x.marketBuyer || !x.lastMessageTime) return;
        if (kind === 'buying' ? x.marketBuyer !== u : x.marketVendor !== u) return;
        ts.push({ chatDocId: d.id, customerId: x.marketBuyer, vendorId: x.marketVendor, source: 'market', lastActive: +x.lastMessageTime || 0, lastType: 'text', lastText: x.lastMessage || '', lastRole: (x.lastSenderId && x.lastSenderId === x.marketBuyer) ? 'mine' : '', botActive: x.botActive, _pc: true, _enc: x.lastMessageEnc || null });
      });
    } catch (e) {}
    (function () { var best = {}; ts.forEach(function (t) { var k = t[other]; if (!best[k] || (t.lastActive || 0) > (best[k].lastActive || 0)) best[k] = t; }); ts = Object.keys(best).map(function (k) { return best[k]; }); })();
    ts.sort(function (a, b) { return (b.lastActive || 0) - (a.lastActive || 0); });
    return Promise.all(ts.map(async function (t) {
      var lastMsg = t.lastType ? { type: t.lastType, text: t.lastText, caption: t.lastText, role: t.lastRole } : null;
      if (!lastMsg) { try { var ms = await m.getDocs(m.query(m.collection(F.db, 'vendorChats', t.chatDocId, 'messages'), m.orderBy('time', 'desc'), m.limit(1))); if (!ms.empty) lastMsg = ms.docs[0].data(); } catch (e) {} }
      var id = t[other], name = id.charAt(0).toUpperCase() + id.slice(1), av = null;
      if (t._pc) { t.otherId = id; try { var pv = await decPreview(F, t); lastMsg = { type: 'text', text: pv, caption: pv, role: t.lastRole || '' }; } catch (e) {} }
      try {
        if (kind === 'buying') { var v = await m.getDoc(m.doc(F.db, 'vendors', id)); if (v.exists()) { var d = v.data(); name = d.storeName || d.businessName || d.name || name; av = d.logoUrl || d.photoURL || null; } }
        else { var us = await m.getDoc(m.doc(F.db, 'users', id)); if (us.exists()) { var ud = us.data(), fn = ud.fullName || ud.name || ud.username; if (fn) name = fn.split(' ').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); av = ud.userProfilePic || null; } }
      } catch (e) {}
      return Object.assign({}, t, { lastMsg: lastMsg, displayName: name, avatarUrl: av, otherId: id });
    }));
  }
  function render(which) {
    var c = document.getElementById('inbox-list-' + which); if (!c) return;
    var th = which === 'buying' ? buying : selling;
    if (which === 'selling') th = NX.inboxFilterSelling(th, sub);
    if (!th.length) { c.innerHTML = '<div class="inbox-empty-state">No chats yet</div>'; return; }
    c.innerHTML = th.map(function (t) { return NX.inboxItemHTML(t, which, '#' + which + ':' + encodeURIComponent(t.otherId), 'mkInboxOpen', null); }).join('');
    NX.fillAvatars(c, userPic);
  }
     async function refresh(which, tries) {
    tries = tries || 0;
    var c = document.getElementById('inbox-list-' + which); var arr = which === 'buying' ? buying : selling;
    if (!arr.length && !tries) c.innerHTML = '<div class="inbox-empty-state">Loading...</div>';
    try { var r = await loadThreads(which); if (which === 'buying') buying = r; else selling = r; render(which); }
    catch (e) {
      if (tries < 3 && e && (e.code === 'permission-denied' || /permission/i.test(e.message || ''))) { setTimeout(function () { refresh(which, tries + 1); }, 1500 * (tries + 1)); return; }
      if (!arr.length) c.innerHTML = '<div class="inbox-empty-state">Could not load chats. (' + (e.code || e.message || 'error') + ')</div>';
    }
     }   
  window.mkInboxOpen = function (href) {
    var p = String(href).replace('#', '').split(':'), which = p[0], other = decodeURIComponent(p[1] || '');
    if (which === 'selling') window.__mkAdminWith = other;
    if (window.openVendorChatOverlay) window.openVendorChatOverlay(which === 'selling' ? me() : other);
    return false;
  };
    window.inboxSwitchMainTab = function (t, auto) { var tp = document.getElementById('biz-tools-pane'); if (tp) tp.style.display = 'none'; var tt = document.getElementById('inbox-tab-tools'); if (tt) tt.classList.remove('active');
    if (!auto) picked = true;
    var up = t === 'updates'; if (!up) tab = t;
    ['buying', 'selling', 'updates'].forEach(function (k) { document.getElementById('inbox-tab-' + k).classList.toggle('active', t === k); });
    document.getElementById('inbox-selling-subfilters').style.display = t === 'selling' ? 'flex' : 'none';
    document.getElementById('inbox-list-wrap').style.display = up ? 'none' : 'block';
    document.getElementById('inbox-updates-pane').style.display = up ? 'flex' : 'none';
    document.getElementById('inbox-list-buying').style.display = t === 'buying' ? 'block' : 'none';
    document.getElementById('inbox-list-selling').style.display = t === 'selling' ? 'block' : 'none';
    if (up) { var fr = document.getElementById('inbox-updates-frame'); if (!fr.getAttribute('src')) fr.src = 'updates.html?embed=1'; return; }
    var arr = t === 'buying' ? buying : selling;
    if (arr.length) render(t); else refresh(t);
  };
  window.inboxSwitchSubFilter = function (f, el) {
    sub = f; document.querySelectorAll('#inbox-selling-subfilters .inbox-subfilter-pill').forEach(function (p) { p.classList.remove('active', 'btn-gold'); }); el.classList.add('active', 'btn-gold'); render('selling');
  };
  window.toggleInboxSearchBar = function () {
    var bar = document.getElementById('inbox-search-bar'), inp = document.getElementById('inbox-search-input');
    bar.classList.toggle('active'); if (bar.classList.contains('active')) inp.focus(); else { inp.value = ''; window.performInboxSearch(''); }
  };
  window.performInboxSearch = function (q) {
    q = q.toLowerCase();
    document.querySelectorAll('#inbox-list-' + tab + ' .inbox-chat-item').forEach(function (i) { var n = i.querySelector('.inbox-chat-name'); i.style.display = (n ? n.textContent.toLowerCase() : '').indexOf(q) > -1 ? 'flex' : 'none'; });
  };
  function mkHideInbox() { var o = document.getElementById('inbox-overlay'); if (o) o.style.display = 'none'; document.documentElement.classList.remove('np-lock'); var pp = document.getElementById('products-page-overlay'); if (!document.querySelector('.mk-ov.on') && !(pp && pp.classList.contains('active'))) document.body.style.overflow = ''; }
  window.closeInboxOverlay = function () { var o = document.getElementById('inbox-overlay'); if (document.getElementById('post-service-btn-label') && history.state && history.state.npOverlay === 'inbox') { window.__npProfileOverlay = true; history.back(); return; } mkHideInbox(); if (window.NxBack) NxBack.closed('mk-inbox'); };
  window.mkOpenInbox = async function (startTab) {
    if (!me()) { toast('Please sign in to view messages'); return; }
    var o = ensureInbox(); o.style.display = 'flex'; document.body.style.overflow = 'hidden'; if (window.NxBack) NxBack.open('mk-inbox', mkHideInbox);
    picked = false; buying = []; selling = [];
       /* open on the right tab at once (cached answer), then confirm with Firestore in the background */
    var sk = 'mk_seller_' + me(), cached = null; try { cached = localStorage.getItem(sk); } catch (e) {}
    var isSeller = cached != null ? cached === '1' : !!(bz.v && bz.v.storeName);
    function landTabs(v) { var pg = document.getElementById('inbox-pill-group'), s = document.getElementById('inbox-tab-selling'), b = document.getElementById('inbox-tab-buying'); if (v) pg.insertBefore(s, b); else pg.insertBefore(b, s); }
    landTabs(isSeller);
    var first = startTab || (isSeller ? 'selling' : 'buying');
    window.inboxSwitchMainTab(first, true);
    refresh(first === 'selling' ? 'buying' : 'selling');
    try { var F = await FS(); var vs = await F.m.getDoc(F.m.doc(F.db, 'vendors', me())); var real = vs.exists() && !!vs.data().storeName; try { localStorage.setItem(sk, real ? '1' : '0'); } catch (e) {} if (real !== isSeller) { landTabs(real); if (!picked && !startTab) window.inboxSwitchMainTab(real ? 'selling' : 'buying', true); } } catch (e) {} 
  };

  /* ═════════════ MY BUSINESS (same shell + panels as services) ═════════════ */
  var bz = { tab: 'overview', v: {}, products: [], reviews: [], chats: [], q: '', warm: false };
  window.mkOpenAds = function (newAd) { var n = 0; (function go() { var f = newAd ? window.mkAdsPromote : window.mkAdsManager; if (f) { newAd ? f({}) : f(); } else if (n++ < 60) setTimeout(go, 150); })(); };
  /* ═════════════ INVENTORY (stock, steppers, adjust, variants, scan) ═════════════ */
  var MK_GOLD = '#E3C48D';   /* BRAND GOLD for the whole Inventory UI: change ONLY this line */
  var invBox = null, invQ = Promise.resolve(), invCleanup = null;
  var IV_IN = 'width:100%;box-sizing:border-box;background:#262626;border:0;border-radius:10px;padding:10px 12px;color:#fff;font-size:14px;outline:none;';
  var IV_LB = 'display:block;font-size:11px;color:rgba(255,255,255,.4);margin:12px 0 5px;';
  var IV_BT = 'flex:1;height:36px;display:flex;align-items:center;justify-content:center;border-radius:10px;cursor:pointer;';
  function invProd(id) { return bz.products.filter(function (p) { return p.id === id; })[0]; }
  function invSum(vs) { return vs.reduce(function (a, v) { return a + (Number(v.stock) || 0); }, 0); }
  function invSellable() { return bz.products.slice(); }
  function invRefresh() { if (bz.tab === 'inventory' && invBox && document.body.contains(invBox)) PANELS.inventory(invBox); }
  function invLocal(pid, upd) { var p = invProd(pid); if (!p) return; Object.keys(upd).forEach(function (k) { p[k] = upd[k]; }); saveCache(); invRefresh(); }
  function invEnq(fn) { invQ = invQ.then(fn, fn); return invQ; }
  function invStatus(d, total) { return total === 0 ? (d.status === 'Sold' ? 'Sold' : 'Out of stock') : 'In stock'; }
  async function invApply(pid, op) {
    var F = await FS(), m = F.m, ref = m.doc(F.db, 'products', pid), res;
    await m.runTransaction(F.db, async function (tx) {
      var s = await tx.get(ref); if (!s.exists()) throw new Error('Product not found');
      var d = s.data(), vs = Array.isArray(d.variants) ? d.variants.map(function (v) { return { name: v.name, stock: Number(v.stock) || 0 }; }) : [];
      var curTotal = typeof d.stock === 'number' ? d.stock : 0, cur, next;
      if (op.vi != null && vs[op.vi]) { cur = vs[op.vi].stock; next = op.set != null ? op.set : cur + op.delta; if (next < 0) throw new Error('Not enough stock'); vs[op.vi].stock = next; }
      else { if (vs.length) throw new Error('Choose a variant'); cur = curTotal; next = op.set != null ? op.set : cur + op.delta; if (next < 0) throw new Error('Not enough stock'); }
      var total = vs.length ? invSum(vs) : next;
      var log = (Array.isArray(d.stockLog) ? d.stockLog : []).slice(-29);
      log.push({ t: Date.now(), d: total - curTotal, to: total, r: op.reason || 'Adjust', v: op.vi != null && vs[op.vi] ? vs[op.vi].name : '' });
      res = { stock: total, stockLog: log, status: invStatus(d, total) }; if (vs.length) res.variants = vs;
      if (op.sale) { res.sold = (Number(d.sold) || 0) + op.sale; if (op.closeIfZero && total === 0) { res.status = 'Sold'; res.soldAt = Date.now(); } }
      tx.update(ref, res);
    });
    if (op.sale) { try { await m.setDoc(m.doc(F.db, 'vendors', me()), { sold: m.increment(op.sale) }, { merge: true }); bz.v.sold = (Number(bz.v.sold) || 0) + op.sale; } catch (e) {} }
    return res;
  }
  async function invAddVar(pid, name, qty) {
    var F = await FS(), m = F.m, ref = m.doc(F.db, 'products', pid), res;
    await m.runTransaction(F.db, async function (tx) {
      var s = await tx.get(ref); if (!s.exists()) throw new Error('Product not found');
      var d = s.data(), vs = Array.isArray(d.variants) ? d.variants.map(function (v) { return { name: v.name, stock: Number(v.stock) || 0 }; }) : [], curTotal = typeof d.stock === 'number' ? d.stock : 0;
      if (!vs.length && curTotal > 0) vs.push({ name: 'Original', stock: curTotal });
      if (vs.some(function (v) { return String(v.name).toLowerCase() === name.toLowerCase(); })) throw new Error('That variant already exists');
      vs.push({ name: name, stock: qty });
      var total = invSum(vs), log = (Array.isArray(d.stockLog) ? d.stockLog : []).slice(-29);
      log.push({ t: Date.now(), d: total - curTotal, to: total, r: 'Variant added', v: name });
      res = { stock: total, variants: vs, stockLog: log, status: invStatus(d, total) };
      tx.update(ref, res);
    });
    return res;
  }
  function invStep(pid, d) {
    var p = invProd(pid); if (!p) return;
    if (Array.isArray(p.variants) && p.variants.length) { invVariantsSheet(pid); return; }
    var cur = typeof p.stock === 'number' ? p.stock : 0; if (d < 0 && cur <= 0) return;
    var prev = { stock: p.stock, status: p.status, stockLog: p.stockLog };
    p.stock = cur + d; p.status = invStatus(p, p.stock); invRefresh();
    invEnq(function () { return invApply(pid, { delta: d, reason: d > 0 ? 'Added' : 'Removed' }).then(function (u) { invLocal(pid, u); }, function (e) { Object.keys(prev).forEach(function (k) { p[k] = prev[k]; }); invRefresh(); toast((e && e.message) || 'Could not update stock'); }); });
  }
  function invSheetClose() {
    if (invCleanup) { invCleanup(); invCleanup = null; }
    if (window.NxBack) NxBack.closed('mk-inv-sheet');
    var o = document.getElementById('mk-inv-sheet'); if (o) o.remove();
  }
  function invSheet(html) {
    if (invCleanup) { invCleanup(); invCleanup = null; }
    var old = document.getElementById('mk-inv-sheet'); if (old) old.remove();
    var o = document.createElement('div'); o.id = 'mk-inv-sheet';
    o.style.cssText = 'position:fixed;inset:0;z-index:9200;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center;';
    o.innerHTML = '<div id="mk-inv-sheet-in" style="width:100%;max-width:480px;max-height:88vh;overflow-y:auto;background:#1c1c1c;border-radius:20px 20px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px));color:#fff;font-size:13px;box-sizing:border-box">' + html + '</div>';
    o.addEventListener('click', function (e) { if (e.target === o) invSheetClose(); });
    document.body.appendChild(o);
    if (window.NxBack) NxBack.open('mk-inv-sheet', function () { invSheetClose(); });
    return o;
  }
  function invOpts(list, sel) { return list.map(function (p) { return '<option value="' + p.id + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.name) + (typeof p.stock === 'number' ? ' · ' + p.stock : ' · not tracked') + '</option>'; }).join(''); }
  function invAdjustSheet(pid, mode) {
    var list = invSellable(); if (!list.length) { toast('Add a product first'); return; }
    pid = pid || list[0].id; mode = mode || 'add';
    var REA = { add: ['Restock', 'Returned'], remove: ['Sold', 'Damaged', 'Lost'], set: ['Correction'] };
    var o = invSheet('<div style="font-size:16px;font-weight:500">Adjust stock</div>' +
      '<label style="' + IV_LB + '">Product</label><select id="iv-p" style="' + IV_IN + '">' + invOpts(list, pid) + '</select><div id="iv-vw"></div>' +
      '<div id="iv-seg" style="display:flex;background:#262626;border-radius:10px;padding:3px;margin-top:14px"></div>' +
      '<label style="' + IV_LB + '">Quantity</label><input id="iv-q" type="number" inputmode="numeric" min="0" placeholder="0" style="' + IV_IN + '">' +
      '<div id="iv-rw"><label style="' + IV_LB + '">Reason</label><select id="iv-r" style="' + IV_IN + '"></select></div>' +
      '<div id="iv-pv" style="font-size:12px;color:rgba(255,255,255,.7);margin-top:12px;min-height:16px"></div>' +
      '<div style="display:flex;gap:8px;margin-top:16px"><div id="iv-cancel" style="' + IV_BT + 'background:#262626">Cancel</div><div id="iv-save" style="' + IV_BT + 'background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;font-weight:500">Save</div></div>');
    var sel = o.querySelector('#iv-p'), qi = o.querySelector('#iv-q'), rs = o.querySelector('#iv-r'), pv = o.querySelector('#iv-pv'), vw = o.querySelector('#iv-vw'), sg = o.querySelector('#iv-seg'), sv = o.querySelector('#iv-save');
    function drawR() { rs.innerHTML = REA[mode].map(function (x) { return '<option>' + x + '</option>'; }).join(''); rs.value = REA[mode][0]; o.querySelector('#iv-rw').style.display = mode === 'set' ? 'none' : ''; }
    function selP() { return invProd(sel.value); }
    function hasV(p) { return Array.isArray(p.variants) && p.variants.length; }
    function drawV() { var p = selP(); vw.innerHTML = p && hasV(p) ? '<label style="' + IV_LB + '">Variant</label><select id="iv-v" style="' + IV_IN + '">' + p.variants.map(function (v, i) { return '<option value="' + i + '">' + esc(v.name) + ' · ' + (Number(v.stock) || 0) + '</option>'; }).join('') + '</select>' : ''; var vs = vw.querySelector('#iv-v'); if (vs) vs.onchange = prev; }
    function cur() { var p = selP(), vs = vw.querySelector('#iv-v'); if (p && hasV(p) && vs) return Number((p.variants[Number(vs.value)] || {}).stock) || 0; return p && typeof p.stock === 'number' ? p.stock : 0; }
    function drawSeg() { sg.innerHTML = [['add', 'Restock'], ['remove', 'Remove'], ['set', 'Set to']].map(function (x) { return '<div data-m="' + x[0] + '" style="flex:1;text-align:center;padding:7px;border-radius:8px;cursor:pointer;' + (mode === x[0] ? 'background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;font-weight:500' : 'color:rgba(255,255,255,.7)') + '">' + x[1] + '</div>'; }).join(''); }
    function prev() { var q = Math.floor(Number(qi.value)) || 0, c = cur(), n = mode === 'add' ? c + q : mode === 'remove' ? c - q : q; pv.innerHTML = n < 0 ? '<span style="color:#ef6b6b">Not enough stock</span>' : 'Stock will change from <b style="color:#fff">' + c.toLocaleString() + '</b> to <b style="color:' + MK_GOLD + '">' + n.toLocaleString() + '</b>'; }
    sg.onclick = function (e) { var t = e.target.closest('[data-m]'); if (!t) return; mode = t.dataset.m; drawR(); drawSeg(); prev(); };
    sel.onchange = function () { drawV(); prev(); };
    qi.oninput = prev;
    o.querySelector('#iv-cancel').onclick = invSheetClose;
    sv.onclick = function () {
      var p = selP(), raw = qi.value, q = Math.floor(Number(raw));
      if (!p || raw === '' || !(q >= 0) || (mode !== 'set' && q === 0)) { toast('Enter a quantity'); return; }
      var op = { reason: rs.value }; if (mode === 'add') op.delta = q; else if (mode === 'remove') op.delta = -q; else op.set = q; if (mode === 'remove' && rs.value === 'Sold') op.sale = q;
      var vs = vw.querySelector('#iv-v'); if (vs) op.vi = Number(vs.value);
      sv.style.opacity = '.5';
      invEnq(function () { return invApply(p.id, op); }).then(function (u) { invLocal(p.id, u); toast('Stock updated'); invSheetClose(); }, function (e) { sv.style.opacity = '1'; toast((e && e.message) || 'Could not update stock'); });
    };
    drawR(); drawV(); drawSeg(); prev();
  }
  function invSaleSheet(pid) {
    var p = invProd(pid); if (!p) return;
    var hasV = Array.isArray(p.variants) && p.variants.length;
    var o = invSheet('<div style="font-size:16px;font-weight:500">Record sale</div><div style="font-size:12px;color:rgba(255,255,255,.7);margin-top:4px">' + esc(p.name) + '</div>' +
      (hasV ? '<label style="' + IV_LB + '">Variant</label><select id="iv-v" style="' + IV_IN + '">' + p.variants.map(function (v, i) { return '<option value="' + i + '">' + esc(v.name) + ' · ' + (Number(v.stock) || 0) + '</option>'; }).join('') + '</select>' : '') +
      '<label style="' + IV_LB + '">Units sold</label><input id="iv-q" type="number" inputmode="numeric" min="1" value="1" style="' + IV_IN + '">' +
      '<div id="iv-pv" style="font-size:12px;color:rgba(255,255,255,.7);margin-top:12px;min-height:16px"></div>' +
      '<div style="display:flex;gap:8px;margin-top:16px"><div id="iv-cancel" style="' + IV_BT + 'background:#262626">Cancel</div><div id="iv-save" style="' + IV_BT + 'background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;font-weight:500">Record sale</div></div>');
    var qi = o.querySelector('#iv-q'), pv = o.querySelector('#iv-pv'), sv = o.querySelector('#iv-save'), vs = o.querySelector('#iv-v');
    function cur() { return hasV && vs ? Number((p.variants[Number(vs.value)] || {}).stock) || 0 : (typeof p.stock === 'number' ? p.stock : 0); }
    function prev() { var q = Math.floor(Number(qi.value)) || 0, c = cur(), n = c - q; pv.innerHTML = n < 0 ? '<span style="color:#ef6b6b">Only ' + c.toLocaleString() + ' in stock</span>' : 'Remaining after sale: <b style="color:' + MK_GOLD + '">' + n.toLocaleString() + '</b>' + (n === 0 && !hasV ? ' · the listing will be marked sold' : ''); }
    qi.oninput = prev; if (vs) vs.onchange = prev;
    o.querySelector('#iv-cancel').onclick = invSheetClose;
    sv.onclick = function () {
      var q = Math.floor(Number(qi.value));
      if (!(q >= 1)) { toast('Enter how many were sold'); return; }
      if (q > cur()) { toast('Not enough stock'); return; }
      var op = { delta: -q, reason: 'Sold', sale: q, closeIfZero: true }; if (hasV && vs) op.vi = Number(vs.value);
      sv.style.opacity = '.5';
      invEnq(function () { return invApply(p.id, op); }).then(function (u) { invLocal(p.id, u); toast('Sale recorded'); invSheetClose(); if (bz.tab !== 'inventory') drawBiz(); }, function (e) { sv.style.opacity = '1'; toast((e && e.message) || 'Could not record the sale'); });
    };
    prev();
  }
  function invVariantsSheet(pid) {
    var list = invSellable(); if (!list.length) { toast('Add a product first'); return; }
    var p = invProd(pid) || list[0], vs = Array.isArray(p.variants) ? p.variants : [];
    var rows = vs.map(function (v, i) { return '<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:.5px solid #2e2e2e"><div style="flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">' + esc(v.name) + '</div><div class="iv-st"><b data-vi="' + i + '" data-d="-1">−</b><span>' + (Number(v.stock) || 0).toLocaleString() + '</span><b data-vi="' + i + '" data-d="1">+</b></div></div>'; }).join('') || '<div style="font-size:12px;color:rgba(255,255,255,.4);padding:8px 0">No variants yet. Add a size, colour or any other option below.</div>';
    var o = invSheet('<div style="font-size:16px;font-weight:500">Variants</div>' +
      '<label style="' + IV_LB + '">Product</label><select id="iv-p" style="' + IV_IN + '">' + invOpts(list, p.id) + '</select>' +
      '<div style="margin-top:10px">' + rows + '</div>' +
      '<div style="font-size:12px;color:rgba(255,255,255,.7);margin-top:10px">Total stock: <b style="color:' + MK_GOLD + '">' + (typeof p.stock === 'number' ? p.stock.toLocaleString() : '0') + '</b></div>' +
      '<label style="' + IV_LB + '">New variant name</label><input id="iv-vn" maxlength="40" placeholder="e.g. Size L, Red" style="' + IV_IN + '">' +
      '<label style="' + IV_LB + '">Starting quantity</label><input id="iv-vq" type="number" inputmode="numeric" min="0" placeholder="0" style="' + IV_IN + '">' +
      (!vs.length && p.stock > 0 ? '<div style="font-size:11px;color:rgba(255,255,255,.4);margin-top:8px">Current stock of ' + p.stock.toLocaleString() + ' is kept as the variant “Original”.</div>' : '') +
      '<div style="display:flex;gap:8px;margin-top:16px"><div id="iv-done" style="' + IV_BT + 'background:#262626">Done</div><div id="iv-addv" style="' + IV_BT + 'background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;font-weight:500">Add variant</div></div>');
    o.querySelector('#iv-p').onchange = function (e) { invVariantsSheet(e.target.value); };
    o.querySelector('#iv-done').onclick = invSheetClose;
    o.querySelectorAll('[data-vi]').forEach(function (x) { x.onclick = function () {
      var vi = Number(x.dataset.vi), d = Number(x.dataset.d); if (d < 0 && !(Number((vs[vi] || {}).stock) > 0)) return;
      invEnq(function () { return invApply(p.id, { vi: vi, delta: d, reason: d > 0 ? 'Added' : 'Removed' }); }).then(function (u) { invLocal(p.id, u); invVariantsSheet(p.id); }, function (e) { toast((e && e.message) || 'Could not update stock'); });
    }; });
    o.querySelector('#iv-addv').onclick = function () {
      var nm = o.querySelector('#iv-vn').value.trim(), qraw = o.querySelector('#iv-vq').value, q = Math.floor(Number(qraw));
      if (!nm) { toast('Enter a variant name'); return; } if (qraw === '' || !(q >= 0)) { toast('Enter a quantity'); return; }
      invEnq(function () { return invAddVar(p.id, nm, q); }).then(function (u) { invLocal(p.id, u); toast('Variant added'); invVariantsSheet(p.id); }, function (e) { toast((e && e.message) || 'Could not add variant'); });
    };
  }
  function invScanSheet() {
    var stream = null, timer = null, done = false, canCam = !!(window.BarcodeDetector && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    var o = invSheet('<div style="font-size:16px;font-weight:500">Scan item</div>' +
      (canCam ? '<video id="iv-vid" playsinline muted style="width:100%;border-radius:12px;margin-top:12px;background:#000;max-height:260px;object-fit:cover"></video>' : '<div style="font-size:12px;color:rgba(255,255,255,.7);margin-top:10px">Camera scanning is not supported on this browser. Type the code instead.</div>') +
      '<label style="' + IV_LB + '">Code</label><input id="iv-code" placeholder="Barcode or code" style="' + IV_IN + '">' +
      '<div style="display:flex;gap:8px;margin-top:16px"><div id="iv-cancel" style="' + IV_BT + 'background:#262626">Cancel</div><div id="iv-find" style="' + IV_BT + 'background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;font-weight:500">Find</div></div>');
    function found(code) {
      code = String(code || '').trim(); if (!code) { toast('Enter a code'); return; }
      var p = bz.products.filter(function (x) { return x.barcode === code; })[0];
      if (p) { invSheetClose(); invAdjustSheet(p.id); return; }
      var list = invSellable(); if (!list.length) { toast('Add a product first'); return; }
      var inn = document.getElementById('mk-inv-sheet-in'); if (!inn) return;
      inn.innerHTML = '<div style="font-size:16px;font-weight:500">New code</div><div style="font-size:12px;color:rgba(255,255,255,.7);margin-top:6px">No product uses <b style="color:#fff">' + esc(code) + '</b> yet. Link it to a product.</div><label style="' + IV_LB + '">Product</label><select id="iv-lp" style="' + IV_IN + '">' + invOpts(list, list[0].id) + '</select><div style="display:flex;gap:8px;margin-top:16px"><div id="iv-cancel" style="' + IV_BT + 'background:#262626">Cancel</div><div id="iv-link" style="' + IV_BT + 'background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;font-weight:500">Link code</div></div>';
      inn.querySelector('#iv-cancel').onclick = invSheetClose;
      inn.querySelector('#iv-link').onclick = async function () {
        var pid = inn.querySelector('#iv-lp').value;
        try { var F = await FS(); await F.m.updateDoc(F.m.doc(F.db, 'products', pid), { barcode: code }); invLocal(pid, { barcode: code }); toast('Code linked'); invSheetClose(); invAdjustSheet(pid); } catch (e) { toast('Could not link the code'); }
      };
    }
    o.querySelector('#iv-cancel').onclick = invSheetClose;
    o.querySelector('#iv-find').onclick = function () { found(o.querySelector('#iv-code').value); };
    if (canCam) {
      var vid = o.querySelector('#iv-vid');
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
        if (done) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        stream = s; vid.srcObject = s; vid.play();
        var det = new window.BarcodeDetector();
        timer = setInterval(function () { if (done || vid.readyState < 2) return; det.detect(vid).then(function (r) { if (r && r.length && !done) { done = true; found(r[0].rawValue); } }).catch(function () {}); }, 400);
      }).catch(function () { toast('Camera not available'); });
    }
    invCleanup = function () { done = true; if (timer) clearInterval(timer); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); };
  }
  var TABS = [['overview', 'Overview'], ['ads', 'Ads'], ['products', 'Products'], ['inventory', 'Inventory'], ['customers', 'Customers'], ['insights', 'Earnings'], ['reviews', 'Reviews'], ['gallery', 'Gallery']];
  /* instant open: last known dashboard data is kept on this device and shown at once while fresh data loads */
  function ckey() { return 'mk_bz_' + me(); }
  function saveCache() { try { var j = JSON.stringify({ v: bz.v, products: bz.products, reviews: bz.reviews, chats: bz.chats }); if (j.length < 1500000) localStorage.setItem(ckey(), j); } catch (e) {} }
  function loadCache() { try { var c = JSON.parse(localStorage.getItem(ckey()) || 'null'); if (c && c.v) { bz.v = c.v; bz.products = c.products || []; bz.reviews = c.reviews || []; bz.chats = c.chats || []; bz.warm = true; } } catch (e) {} }
  function priceNum(p) { return parseFloat(String(p.price || '0').replace(/[^0-9.]/g, '')) || 0; }
  function ensureBiz() {
    var o = document.querySelector('#my-business-overlay[data-mk]'); if (o) return o;
    o = document.createElement('div'); o.id = 'my-business-overlay'; o.setAttribute('data-mk', '1');
    o.style.cssText = 'position:fixed;inset:0;background-color:#050505;color:#fff;z-index:9000;display:none;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;';
    o.innerHTML = NX.mbShellHTML({ tabs: TABS, back: 'closeMyBusinessDashboard()', settings: 'mbOpenStoreEdit()', add: 'mbOpenAddItem()', switchTab: 'mbSwitchTab', online: 'mbToggleOnline()', completionLabel: 'profile complete' }) +
      '<div style="flex:none;"><div id="mb-body" style="padding:16px;"></div></div>';
    document.body.appendChild(o); return o;
  }
  async function loadBiz() {
    var F = await FS(), m = F.m, u = me();
    var vs = await m.getDoc(m.doc(F.db, 'vendors', u)); bz.v = vs.exists() ? vs.data() : {};
    var ps = await m.getDocs(m.query(m.collection(F.db, 'products'), m.where('vendorId', '==', u)));
    bz.products = ps.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0); });
    try { var rs = await m.getDocs(m.collection(F.db, 'vendors', u, 'reviews')); bz.reviews = rs.docs.map(function (d) { return Object.assign({ id: d.id, verified: true }, d.data()); }); } catch (e) { bz.reviews = []; }
    try { bz.chats = await loadThreads('selling'); } catch (e) { bz.chats = []; }
    saveCache();
  }
  function health() {
    var v = bz.v, items = [
      [!!v.logoUrl, 'Add a store logo', 'Shops with a logo get more taps', 'mbOpenStoreEdit()'],
      [!!(v.storeName && v.storeName.toLowerCase() !== me().toLowerCase()), 'Choose a store name', 'Make it easy to remember', 'mbOpenStoreEdit()'],
      [!!v.bio, 'Write a short store bio', 'Tell buyers what you sell', 'mbOpenStoreEdit()'],
      [bz.products.length > 0, 'List your first product', 'Buyers can only find what is listed', 'mbOpenAddItem()'],
      [bz.products.some(function (p) { return (p.images || []).length >= 3; }), 'Add 3+ photos to a product', 'More photos build trust', 'mbOpenAddItem()'],
      [typeof v.lat === 'number', 'Set your location', 'Needed to appear in “near you”', 'mbOpenAddItem()'],
      [bz.reviews.length > 0, 'Get your first review', 'Ask happy buyers to rate you', null]
    ];
    return { items: items, pct: Math.round(items.filter(function (i) { return i[0]; }).length / items.length * 100) };
  }
  function drawBiz() {
    var o = document.getElementById('my-business-overlay'), body = o.querySelector('#mb-body'), v = bz.v, name = v.storeName || me();
    document.getElementById('mb-business-name').textContent = name;
    document.getElementById('mb6-sub').textContent = bz.products.length + ' product' + (bz.products.length === 1 ? '' : 's') + ' · Marketplace';
    var slot = document.getElementById('mb6-av-slot'), ak = (v.logoUrl || '') + '|' + me(); if (slot.dataset.k !== ak) { slot.dataset.k = ak; slot.innerHTML = NX.avatar({ url: v.logoUrl || '', size: 84, un: v.logoUrl ? '' : me() }); NX.fillAvatars(slot, userPic); }
    var avg = bz.reviews.length ? (bz.reviews.reduce(function (a, r) { return a + (Number(r.rating) || 0); }, 0) / bz.reviews.length).toFixed(1) : '—';
    document.getElementById('mb-badge-rating').textContent = avg;
    var H = health(); document.getElementById('mb-badge-completion').textContent = H.pct + '%';
   document.querySelectorAll('#my-business-overlay .mb6-seg i').forEach(function (s, i) { s.style.width = Math.max(0, Math.min(100, (H.pct - i * 20) / 20 * 100)) + '%'; });
    var on = v.online !== false; var ob = document.getElementById('mb6-online'); ob.classList.toggle('on', on); ob.setAttribute('aria-pressed', on); document.getElementById('mb6-online-t').textContent = on ? 'Online' : 'Offline';
    o.querySelectorAll('.mb6-tab').forEach(function (t) { t.classList.toggle('active', t.id === 'mb-tab-' + bz.tab); });
    body.onclick = null;
    PANELS[bz.tab](body, H);
  }
  var ICO = {
    box: NX.svg('<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
    chat: NX.svg('<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>'),
    users: NX.svg('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'),
    check: NX.svg('<path d="M20 6L9 17l-5-5"/>')
  };
  var PANELS = {
    overview: function (b, H) {
      var today = new Date(); today.setHours(0, 0, 0, 0);
      var live = bz.products.filter(function (p) { return p.status !== 'Sold'; }).length, sold = bz.products.filter(function (p) { return p.status === 'Sold'; }).length;
      var msgToday = bz.chats.filter(function (c) { return (c.lastActive || 0) >= today.getTime(); }).length;
      var needs = bz.chats.filter(function (c) { return c.lastMsg && c.lastMsg.role === 'mine'; }).length;
      var days = [], msgs = [], lists = [], ms = 86400000;
      for (var i = 6; i >= 0; i--) { var d0 = today.getTime() - i * ms; days.push(new Date(d0).toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 3));
        msgs.push(bz.chats.filter(function (c) { return (c.lastActive || 0) >= d0 && (c.lastActive || 0) < d0 + ms; }).length);
        lists.push(bz.products.filter(function (p) { var t = (p.createdAt && p.createdAt.seconds || 0) * 1000; return t >= d0 && t < d0 + ms; }).length); }
      b.innerHTML = (needs ? NX.waitBar(needs, "mkOpenInbox('selling')") : '') +
        NX.statGrid([[ICO.box, 'mb-s1', 'Live Products'], [ICO.chat, 'mb-s2', 'Chats Today'], [ICO.users, 'mb-s3', 'Followers'], [ICO.check, 'mb-s4', 'Items Sold'], [ICO.box, 'mb-s5', 'Total Listings', bz.products.length], [ICO.chat, 'mb-s6', 'Total Chats', bz.chats.length]]) +
        '<div class="mb-glass-card" style="margin-top:18px;border-radius:16px;padding:16px;"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;"><div style="font-size:13px;font-weight:800;color:#fff;">Last 7 Days</div><div style="display:flex;gap:12px;"><div style="display:flex;align-items:center;gap:5px;font-size:10.5px;color:rgba(255,255,255,0.6);"><span style="width:8px;height:8px;border-radius:50%;background:#ffffff;display:inline-block;"></span>Chats</div><div style="display:flex;align-items:center;gap:5px;font-size:10.5px;color:rgba(255,255,255,0.6);"><span style="width:8px;height:8px;border-radius:50%;background:#838383;display:inline-block;"></span>Listings</div></div></div><svg id="mb-trend-svg" viewBox="0 0 300 110" style="width:100%;height:110px;display:block;" preserveAspectRatio="none"></svg><div id="mb-trend-labels" style="display:flex;justify-content:space-between;margin-top:8px;font-size:10px;color:rgba(255,255,255,0.4);font-weight:700;"></div></div>' +
        '<div class="mb6-sect" style="margin-top:22px;">Quick actions</div><div class="mb6-qa">' +
        NX.quickAction('mbOpenAddItem()', '<path d="M12 5v14M5 12h14"/>', 'Add') + NX.quickAction("mkOpenInbox('selling')", '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>', 'Inbox') +
        NX.quickAction('mbViewStore()', '<path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/>', 'My store') + NX.quickAction('mbShareStore()', '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>', 'Share link') +
        NX.quickAction('mbOpenStoreEdit()', '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>', 'Edit store') +
        NX.quickAction("mbSwitchTab('reviews')", '<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>', 'Reviews') + NX.quickAction("mbSwitchTab('insights')", '<path d="M3 3v18h18M7 14l4-4 4 4 5-6"/>', 'Earnings') + NX.quickAction("mbSwitchTab('gallery')", '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>', 'Gallery') + NX.quickAction('window.mkNotify&&mkNotify.open()', '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>', 'Alerts') + '</div>' +
        NX.healthCard() + '<div class="mb6-sect">Complete your setup</div><div id="mb-setup-checklist" style="display:flex;flex-direction:column;gap:8px;">' + H.items.map(function (i) { return NX.checkItem(i[0], i[1], i[2], i[3]); }).join('') + '</div>';
      document.getElementById('mb-s1').textContent = live; document.getElementById('mb-s2').textContent = msgToday; document.getElementById('mb-s3').textContent = bz.v.followers || 0; document.getElementById('mb-s4').textContent = sold;
      NX.trendSVG(document.getElementById('mb-trend-svg'), document.getElementById('mb-trend-labels'), msgs, days, lists);
      NX.setHealth(H.pct, H.pct === 100 ? 'Your store is fully set up' : 'Complete your setup to boost visibility');
    },
    products: function (b) {
      var l = bz.products.filter(function (p) { return !bz.q || String(p.name).toLowerCase().indexOf(bz.q) > -1; });
      var ic = function (d) { return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
      var bt = 'width:30px;height:30px;border-radius:50%;background:rgba(0,0,0,.65);border:0;display:grid;place-items:center;cursor:pointer;padding:0;';
      b.innerHTML = NX.searchField('mb-pq', bz.q, 'Search your products...') +
        (l.length ? '<div class="product-grid" style="padding:0;margin:0 0 20px">' + l.map(function (p) {
          var sold = p.status === 'Sold', vid = p.isVideo || /\.mp4$/i.test(p.image || '');
          return '<div class="grid-item" style="' + (sold ? 'opacity:.55' : '') + '">' + (vid ? '<video src="' + esc(p.image) + '" muted loop autoplay playsinline></video>' : '<img src="' + esc(p.image || '') + '" loading="lazy">') +
            '<div style="position:absolute;top:8px;right:8px;display:flex;gap:6px;z-index:11">' +
            '<button type="button" data-edit="' + p.id + '" aria-label="Edit" style="' + bt + 'color:#E3C48D">' + ic('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>') + '</button>' +
            (sold ? '' : '<button type="button" data-sold="' + p.id + '" aria-label="Mark sold" style="' + bt + 'color:#10b981">' + ic('<path d="M20 6L9 17l-5-5"/>') + '</button>') +
            '<button type="button" data-del="' + p.id + '" aria-label="Delete" style="' + bt + 'color:#ef4444">' + ic('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>') + '</button></div>' +
            (sold ? '<div style="position:absolute;top:8px;left:8px;background:#10b981;color:#04130c;font-size:9px;font-weight:900;padding:3px 8px;border-radius:20px;z-index:11">SOLD</div>' : '') +
            '<div class="price-style-1">' + esc(p.price) + '</div></div>';
        }).join('') + '</div>' : '<div class="inbox-empty-state">No products yet</div>');
      b.querySelector('#mb-pq').oninput = function (e) { bz.q = e.target.value.toLowerCase(); var pos = e.target.selectionStart; PANELS.products(b); var n = b.querySelector('#mb-pq'); n.focus(); n.setSelectionRange(pos, pos); };
      b.querySelectorAll('[data-del]').forEach(function (x) { x.onclick = async function () { if (!confirm('Delete this product?')) return; var F = await FS(); await F.m.deleteDoc(F.m.doc(F.db, 'products', x.dataset.del)); bz.products = bz.products.filter(function (p) { return p.id !== x.dataset.del; }); drawBiz(); toast('Product deleted'); }; });
      b.querySelectorAll('[data-sold]').forEach(function (x) { x.onclick = async function () { var sp = invProd(x.dataset.sold); if (sp && typeof sp.stock === 'number' && sp.stock > 0) { invSaleSheet(sp.id); return; } var F = await FS(); await F.m.updateDoc(F.m.doc(F.db, 'products', x.dataset.sold), { status: 'Sold', soldAt: Date.now() }); var n = (bz.v.sold || 0) + 1; await F.m.setDoc(F.m.doc(F.db, 'vendors', me()), { sold: n }, { merge: true }); bz.v.sold = n; bz.products.forEach(function (p) { if (p.id === x.dataset.sold) { p.status = 'Sold'; p.soldAt = Date.now(); } }); drawBiz(); toast('Marked as sold'); }; });
      b.querySelectorAll('[data-edit]').forEach(function (x) { x.onclick = function () { var p = bz.products.filter(function (q) { return q.id === x.dataset.edit; })[0]; if (p && window.mkOpenSell) window.mkOpenSell(p.market, p); }; });
    },
    customers: function (b) {
      b.innerHTML = NX.customersHTML(bz.chats, { click: 'mkInboxOpen' });
      NX.fillAvatars(b, userPic);
    },
    insights: function (b) {
      var sold = bz.products.filter(function (p) { return p.status === 'Sold'; }), live = bz.products.filter(function (p) { return p.status !== 'Sold'; });
      var part = function (p) { var x = NX.priceParts(p.price); x.at = +p.soldAt || 0; return x; };
      b.innerHTML = NX.earningsHTML({ items: sold.map(part), stockItems: live.map(part), live: live.length, soldCount: sold.length, days: 7 });
    },
    reviews: function (b) { var box = document.createElement('div'); b.innerHTML = ''; b.appendChild(box); NX.mountReviews(box, bz.reviews, { avatar: function (r, tick) { return NX.avatar({ un: r.customerUsername, size: 40, inner: tick }); } }); NX.fillAvatars(box, userPic); },
         ads: function (b) {
      NX.adsPanel(b, { title: 'Get more sales with Ads', text: 'Promote your store or a product on the home banner, in search, in your category and on similar stores. You pay only for real views and clicks. Uses the same Ad credit as services.', openJs: 'mkOpenAds' });
      NX.adsSummary(document.getElementById('mb-ads-summary'), window.svcAds || null, 'Chats & enquiries');
    },
    inventory: function (b) {
      invBox = b;
      if (!document.getElementById('mk-inv-css')) { var sty = document.createElement('style'); sty.id = 'mk-inv-css'; sty.textContent = '.iv-h{display:flex;gap:8px;font-size:11px;color:rgba(255,255,255,.4);padding:0 8px 6px 11px}.iv-row{display:flex;align-items:center;gap:8px;padding:9px 8px;border-bottom:.5px solid #2e2e2e;border-left:3px solid #5fd08a}.iv-row.low{border-left-color:#e8b04a}.iv-row.out{border-left-color:#ef6b6b}.iv-sn{width:14px;flex:none;font-size:11px;color:rgba(255,255,255,.4);text-align:center}.iv-nm{flex:1;min-width:0;display:flex;align-items:center;font-size:12px;color:#fff;cursor:pointer}.iv-nm .t{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.iv-p{flex:none;margin-left:6px;padding:1px 6px;border-radius:9px;font-size:11px}.iv-ok{background:#16301f;color:#5fd08a}.iv-lo{background:#3a2b0f;color:#e8b04a}.iv-out{background:#3a1717;color:#ef6b6b}.iv-st{display:inline-flex;align-items:center;flex:none;background:#262626;border-radius:8px}.iv-st b{width:20px;height:26px;display:flex;align-items:center;justify-content:center;font-weight:400;color:' + MK_GOLD + ';font-size:15px;cursor:pointer;user-select:none}.iv-st span{min-width:34px;text-align:center;font-size:12px;color:#fff}.iv-pr{flex:none;width:52px;text-align:right;font-size:12px;color:#fff}.iv-vl{flex:none;width:62px;text-align:right;font-size:12px;color:#fff}.iv-card{background:#262626;border-radius:14px;padding:12px;margin-bottom:8px;color:#fff}.iv-card .iv-st{background:#050505}'; document.head.appendChild(sty); }
      var q = bz.iq || '', view = bz.invView || 'table';
      var tr = bz.products.filter(function (p) { return typeof p.stock === 'number'; });
      var sym = function (p) { return String(p.price || '').replace(/[\d.,\s]/g, '') || '$'; };
      var lowAt = function (p) { return typeof p.lowStockAt === 'number' ? p.lowStockAt : 10; };
      var stt = function (p) { return p.stock === 0 ? 'out' : (p.stock <= lowAt(p) ? 'low' : 'ok'); };
      var val = function (p) { return p.stock * (Number(p.costValue) || 0); };
      var nf = function (n) { return Math.round(n).toLocaleString(); };
      var pr = function (p) { return (Number(p.priceValue) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
      var tot = {}, units = 0;
      tr.forEach(function (p) { var s = sym(p); tot[s] = (tot[s] || 0) + val(p); units += p.stock; });
      var ks = Object.keys(tot).sort(function (a, b2) { return tot[b2] - tot[a]; });
      var heroMain = ks.length ? ks[0] + nf(tot[ks[0]]) : '0';
      var allTot = ks.length ? ks.map(function (s) { return s + nf(tot[s]); }).join(' · ') : '0';
      var wkAgo = Date.now() - 7 * 864e5, wk = 0;
      tr.forEach(function (p) { if (ks[0] && sym(p) !== ks[0]) return; (Array.isArray(p.stockLog) ? p.stockLog : []).forEach(function (e) { if (e && e.t >= wkAgo) wk += (Number(e.d) || 0) * (Number(p.costValue) || 0); }); });
      var need = tr.filter(function (p) { return stt(p) !== 'ok'; });
      var l = tr.filter(function (p) { return !q || String(p.name).toLowerCase().indexOf(q) > -1; });
      var ic = function (d, c, s) { return '<svg width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 24 24" fill="none" stroke="' + c + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
      var lab = function (s) { return s === 'out' ? 'Out of stock' : s === 'low' ? 'Low' : 'In stock'; };
      var cls = function (s) { return s === 'out' ? 'iv-out' : s === 'low' ? 'iv-lo' : 'iv-ok'; };
      var stepper = function (p) { return '<div class="iv-st"><b data-a="step" data-id="' + p.id + '" data-d="-1">−</b><span>' + p.stock.toLocaleString() + '</span><b data-a="step" data-id="' + p.id + '" data-d="1">+</b></div>'; };
      var icn = function (a, d) { return '<div data-a="' + a + '" style="cursor:pointer;display:flex">' + d + '</div>'; };
      var head = '<div style="display:flex;align-items:center;gap:14px;margin-bottom:12px"><div style="font-size:16px;font-weight:500;flex:1;color:#fff">Inventory</div>' +
        icn('search', ic('<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>', '#fff')) +
        icn('scan', ic('<path d="M4 7V5a1 1 0 0 1 1-1h2"/><path d="M4 17v2a1 1 0 0 0 1 1h2"/><path d="M17 4h2a1 1 0 0 1 1 1v2"/><path d="M17 20h2a1 1 0 0 0 1-1v-2"/><line x1="7" y1="12" x2="17" y2="12"/>', '#fff')) +
        icn('add', ic('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>', '' + MK_GOLD + '')) + '</div>' +
        (bz.iqOpen ? NX.searchField('mb-iq', q, 'Search inventory...') : '');
      var warn = need.length ? '<div style="display:flex;align-items:center;gap:12px;background:#3a2b0f;border-radius:12px;padding:12px 14px;margin-bottom:12px">' + ic('<path d="M12 3l10 18H2z"/><line x1="12" y1="10" x2="12" y2="14"/><line x1="12" y1="17.5" x2="12" y2="17.6"/>', '#e8b04a', 22) + '<div style="flex:1;min-width:0"><div style="font-weight:500;color:#e8b04a">' + need.length + (need.length === 1 ? ' item running low' : ' items running low') + '</div><div style="font-size:12px;color:rgba(255,255,255,.7);overflow:hidden;white-space:nowrap;text-overflow:ellipsis">' + need.slice(0, 3).map(function (p) { return esc(p.name); }).join(', ') + (need.length > 3 ? ' +' + (need.length - 3) + ' more' : '') + '</div></div><div data-a="restock" style="background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;border-radius:8px;padding:7px 12px;font-weight:500;font-size:12px;cursor:pointer;flex:none">Restock</div></div>' : '';
      var up = '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>', dn = '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>';
      var wkTxt = wk > 0 ? '<span style="color:#5fd08a">' + ic(up, '#5fd08a', 14) + ' +' + ks[0] + nf(wk) + ' this week</span>' : wk < 0 ? '<span style="color:#ef6b6b">' + ic(dn, '#ef6b6b', 14) + ' −' + ks[0] + nf(-wk) + ' this week</span>' : '<span style="color:rgba(255,255,255,.4)">No change this week</span>';
      var hero = '<div style="display:flex;align-items:center;justify-content:space-between;background:#262626;border-radius:16px;padding:14px 16px;margin-bottom:12px"><div><div style="font-size:11px;color:rgba(255,255,255,.4)">Total stock value</div><div style="font-size:28px;font-weight:500;color:' + MK_GOLD + '">' + heroMain + '</div></div><div style="text-align:right;font-size:12px">' + wkTxt + '<div style="color:rgba(255,255,255,.7);margin-top:2px">' + units.toLocaleString() + ' unit' + (units === 1 ? '' : 's') + '</div></div></div>';
      var seg = function (k, t) { return '<div data-a="view" data-v="' + k + '" style="flex:1;height:26px;display:flex;align-items:center;justify-content:center;border-radius:8px;cursor:pointer;' + (view === k ? 'background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;font-weight:500' : 'color:rgba(255,255,255,.7)') + '">' + t + '</div>'; };
      var toggle = '<div style="display:flex;background:#262626;border-radius:10px;padding:3px;margin-bottom:10px">' + seg('table', 'Table') + seg('cards', 'Cards') + '</div>';
      var list;
      if (!tr.length) list = '<div style="background:#262626;border-radius:14px;padding:20px;text-align:center;color:rgba(255,255,255,.7)"><div style="font-weight:500;color:#fff;margin-bottom:4px">No stock tracked yet</div><div style="font-size:12px;margin-bottom:12px">Enter a stock quantity when you list a product, or use Adjust stock.</div><div data-a="adjust" style="display:inline-block;background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;border-radius:10px;padding:10px 16px;font-weight:500;cursor:pointer">Adjust stock</div></div>';
      else if (view === 'cards') list = l.map(function (p, i) { var s = stt(p); return '<div class="iv-card"><div style="display:flex;align-items:center;gap:10px"><div class="iv-sn">' + (i + 1) + '</div><div class="iv-nm" data-a="row" data-id="' + p.id + '"><span class="t">' + esc(p.name) + '</span></div></div><div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px">' + stepper(p) + '<div style="display:flex;gap:18px;font-size:12px"><div style="text-align:right"><span style="color:rgba(255,255,255,.4);font-size:11px">Price</span><div>' + pr(p) + '</div></div><div style="text-align:right"><span style="color:rgba(255,255,255,.4);font-size:11px">Value</span><div>' + nf(val(p)) + '</div></div></div></div></div>'; }).join('');
      else list = '<div class="iv-h"><div style="width:14px">#</div><div style="flex:1">ITEM</div><div style="width:74px;text-align:center">QTY</div><div style="width:52px;text-align:right">PRICE</div><div style="width:62px;text-align:right">VALUE</div></div>' + l.map(function (p, i) { var s = stt(p); return '<div class="iv-row ' + (s === 'ok' ? '' : s) + '"><div class="iv-sn">' + (i + 1) + '</div><div class="iv-nm" data-a="row" data-id="' + p.id + '"><span class="t">' + esc(p.name) + '</span></div>' + stepper(p) + '<div class="iv-pr">' + pr(p) + '</div><div class="iv-vl">' + nf(val(p)) + '</div></div>'; }).join('');
      var foot = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;background:#262626;border-radius:16px;padding:14px 16px;margin-top:12px"><div style="font-weight:500;color:#fff">Grand total · ' + units.toLocaleString() + ' unit' + (units === 1 ? '' : 's') + '</div><div style="font-size:16px;font-weight:500;color:' + MK_GOLD + ';text-align:right">' + allTot + '</div></div><div style="display:flex;gap:8px;margin-top:8px"><div data-a="adjust" style="flex:1;height:34px;display:flex;align-items:center;justify-content:center;background:#262626;border-radius:10px;color:#fff;cursor:pointer">Adjust stock</div><div data-a="addvar" style="flex:1;height:34px;display:flex;align-items:center;justify-content:center;background:var(--mk-brand-noise),var(--mk-brand-grad);background-blend-mode:overlay,normal;filter:brightness(.7);color:#000;border-radius:10px;font-weight:500;cursor:pointer">Add variant</div></div><div style="height:calc(96px + env(safe-area-inset-bottom,0px))"></div>';
      b.innerHTML = head + warn + hero + toggle + list + foot;
      b.onclick = function (e) {
        var t = e.target.closest('[data-a]'); if (!t) return; var a = t.dataset.a;
        if (a === 'step') invStep(t.dataset.id, Number(t.dataset.d));
        else if (a === 'view') { bz.invView = t.dataset.v; PANELS.inventory(b); }
        else if (a === 'search') { bz.iqOpen = !bz.iqOpen; if (!bz.iqOpen) bz.iq = ''; PANELS.inventory(b); var n = b.querySelector('#mb-iq'); if (n) n.focus(); }
        else if (a === 'scan') invScanSheet();
        else if (a === 'add') { if (window.mbOpenAddItem) mbOpenAddItem(); }
        else if (a === 'restock') invAdjustSheet(need[0] && need[0].id, 'add');
        else if (a === 'adjust') invAdjustSheet();
        else if (a === 'addvar') invVariantsSheet();
        else if (a === 'row') invVariantsSheet(t.dataset.id);
      };
      var si = b.querySelector('#mb-iq'); if (si) si.oninput = function (e) { bz.iq = e.target.value.toLowerCase(); var pos = e.target.selectionStart; PANELS.inventory(b); var n = b.querySelector('#mb-iq'); n.focus(); n.setSelectionRange(pos, pos); };
    },
    gallery: function (b) {
      var items = []; bz.products.forEach(function (p) { (p.images && p.images.length ? p.images : [p.image]).filter(Boolean).forEach(function (u, k) { items.push({ u: u, id: p.id, k: k }); }); });
      var trash = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>';
      b.innerHTML = items.length ? '<div class="nxh-gallery-grid" style="padding:0">' + items.map(function (x, i) { return '<div class="nxh-gallery-card nxh-gallery-has-img" style="position:relative;background-image:url(\'' + x.u.replace(/'/g, '%27') + '\')"><button type="button" data-gdel="' + i + '" aria-label="Delete photo" style="position:absolute;top:6px;right:6px;width:28px;height:28px;border-radius:50%;background:rgba(0,0,0,.65);color:#ef4444;border:0;display:grid;place-items:center;cursor:pointer;">' + trash + '</button></div>'; }).join('') + '</div>' : '<div class="inbox-empty-state">No photos yet</div>';
      b.querySelectorAll('[data-gdel]').forEach(function (btn) {
        btn.onclick = async function () {
          var it = items[+btn.dataset.gdel]; if (!it) return;
          var p = bz.products.filter(function (q) { return q.id === it.id; })[0]; if (!p) return;
          var list = (p.images && p.images.length ? p.images : [p.image]).filter(Boolean);
          if (list.length < 2) { toast('A product needs at least one photo. Edit or delete the product in Products.'); return; }
          if (!confirm('Remove this photo from your gallery?')) return;
          var next = list.filter(function (u, k) { return k !== it.k; });
          try {
            var F = await FS();
            var primary = (p.image && next.indexOf(p.image) > -1) ? p.image : next[0];
            await F.m.updateDoc(F.m.doc(F.db, 'products', p.id), { images: next, image: primary });
            p.images = next; p.image = primary;
            toast('Photo removed');
            PANELS.gallery(b);
          } catch (e) { toast('Failed to remove photo'); }
        };
      });
    }
  };
  function greet() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  window.mbSwitchTab = function (t) { var _o = document.getElementById('my-business-overlay'); if (_o && !_o.hasAttribute('data-mk') && window.__svcMbSwitchTab) return window.__svcMbSwitchTab(t); bz.tab = t; drawBiz(); var o = document.getElementById('my-business-overlay'), tp = o.querySelector('.mb6-top'); o.scrollTop = Math.min(o.scrollTop, tp ? tp.offsetHeight : 0); var a = document.getElementById('mb-tab-' + t); if (a && a.scrollIntoView) a.scrollIntoView({ inline: 'center', block: 'nearest' }); };
  window.mbOpenAddItem = function () { window.mkOpenSell && window.mkOpenSell(); };
  window.mbViewStore = function () { if (window.openStoreFrontOverlay) window.openStoreFrontOverlay(me()); };
  window.mbShareStore = function () { var url = location.origin + location.pathname + '?store=' + encodeURIComponent(me()); if (navigator.share) navigator.share({ title: (bz.v.storeName || me()) + ' on Nexus', url: url }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Store link copied'); }); };
  window.mbToggleOnline = async function () { var F = await FS(); bz.v.online = bz.v.online === false; await F.m.setDoc(F.m.doc(F.db, 'vendors', me()), { online: bz.v.online }, { merge: true }); drawBiz(); };
    function mkHideBiz() { var o = document.getElementById('my-business-overlay'); if (o) o.style.display = 'none'; document.documentElement.classList.remove('np-lock'); if (!document.querySelector('.mk-ov.on')) document.body.style.overflow = ''; }
    window.closeMyBusinessDashboard = function () { var o = document.getElementById('my-business-overlay'); if (document.getElementById('post-service-btn-label') && history.state && history.state.npOverlay === 'mb') { window.__npProfileOverlay = true; history.back(); return; } mkHideBiz(); if (window.NxBack) NxBack.closed('mb'); };
   /* edit store: name · bio · logo */
  window.mbOpenStoreEdit = function () {
    var id = 'mk-store-edit', el = document.getElementById(id); if (el) el.remove();
    el = document.createElement('div'); el.id = id; el.className = 'mk-ov on'; el.style.zIndex = 9200;
    el.innerHTML = '<div class="mk-ov-head"><button class="mk-ov-x" id="se-x"><i class="fa-solid fa-chevron-left"></i></button><div class="mk-ov-t">Edit store</div></div><div class="mk-ov-body"><div class="mk-s2"><div class="mk-s2-f" style="padding-top:16px"><div style="display:flex;align-items:center;gap:14px;margin-bottom:6px"><div id="se-av"></div><label class="chip2" style="padding:9px 14px;border-radius:99px;background:#272727;font-size:12.5px;font-weight:700;cursor:pointer"><i class="fa-solid fa-camera"></i> Change logo<input id="se-logo" type="file" accept="image/*" hidden></label></div><div class="mk-fld"><small>Store name</small><input id="se-name" maxlength="40"></div><div class="mk-fld"><small>Bio</small><textarea id="se-bio" rows="3" maxlength="200" placeholder="Tell buyers what you sell"></textarea></div></div><div class="mk-s2-pub"><button class="mk-pub" id="se-save">Save</button></div></div></div>';
    document.body.appendChild(el);
    var logo = bz.v.logoUrl || ''; var paint = function () { el.querySelector('#se-av').innerHTML = NX.avatar({ url: logo, size: 64, un: logo ? '' : me() }); }; paint();
    el.querySelector('#se-name').value = bz.v.storeName || ''; el.querySelector('#se-bio').value = bz.v.bio || '';
    el.querySelector('#se-x').onclick = function () { el.remove(); };
    el.querySelector('#se-logo').onchange = function (e) { var f = e.target.files[0]; if (!f) return; var r = new FileReader(); r.onload = function (ev) { var im = new Image(); im.onload = function () { var c = document.createElement('canvas'), s = Math.min(1, 256 / Math.max(im.width, im.height)); c.width = im.width * s; c.height = im.height * s; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); logo = c.toDataURL('image/jpeg', .8); paint(); }; im.src = ev.target.result; }; r.readAsDataURL(f); };
    el.querySelector('#se-save').onclick = async function () {
      var F = await FS(), patch = { storeName: el.querySelector('#se-name').value.trim() || me(), bio: el.querySelector('#se-bio').value.trim() }; if (logo) patch.logoUrl = logo;
      await F.m.setDoc(F.m.doc(F.db, 'vendors', me()), patch, { merge: true }); Object.assign(bz.v, patch); el.remove(); drawBiz(); toast('Store updated');
    };
  };
  window.openMyBusinessDashboard = async function () {
    if (!me()) { toast('Please sign in'); return; }
    var o = ensureBiz(); o.style.display = 'flex'; document.body.style.overflow = 'hidden'; if (window.NxBack) NxBack.open('mb', mkHideBiz); bz.tab = 'overview'; bz.q = '';
    if (bz.warm) drawBiz(); else o.querySelector('#mb-body').innerHTML = '<div class="inbox-empty-state">Loading...</div>';
    try { await loadBiz(); bz.warm = true; if (o.style.display !== 'none') drawBiz(); } catch (e) { if (!bz.warm) o.querySelector('#mb-body').innerHTML = '<div class="inbox-empty-state">Could not load your store. (' + (e.code || e.message) + ')</div>'; }
  };
  /* keep the dashboard fresh after a new listing */
  if (me()) loadCache();
  setTimeout(function () { if (me()) loadBiz().then(function () { bz.warm = true; }).catch(function () {}); }, 300);   /* pre-load so the dashboard opens with content */
  /* services.js defines globals with the same names — register ours so each page calls its own */
  if (NX.registerSection) { var _n = ['closeInboxOverlay', 'closeMyBusinessDashboard', 'inboxSwitchMainTab', 'inboxSwitchSubFilter', 'mbOpenAddItem', 'mbSwitchTab', 'mbToggleOnline', 'openMyBusinessDashboard', 'performInboxSearch', 'toggleInboxSearchBar'], _i = {}; _n.forEach(function (n) { _i[n] = window[n]; }); NX.registerSection('mk', _i); }
  window.addEventListener('mk-listed', function () { var o = document.getElementById('my-business-overlay'); if (o && o.style.display !== 'none') window.openMyBusinessDashboard(); });
  window.addEventListener('mk-edited', function () { loadBiz().then(function () { bz.warm = true; var o = document.getElementById('my-business-overlay'); if (o && o.style.display !== 'none') drawBiz(); }).catch(function () {}); });
})();
