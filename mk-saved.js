/* mk-saved.js — wishlist (hearts) + saved searches. Firestore users/{me}/wishlist/{pid} and users/{me}/savedSearches/{id}; localStorage fallback. */
(function (G) {
  'use strict';
  if (G.mkSaved) return;
  var BACK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3.8 7.3 12l8.2 8.2"/></svg>';
  var HEART = '<svg width="20" height="20" viewBox="0 0 24 24" stroke-width="2" stroke-linejoin="round"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.4 4.8 6.6 4.8c2 0 3.4 1.1 5.4 3.2 2-2.1 3.4-3.2 5.4-3.2 3.2 0 5.1 3.2 3.9 6.5-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>';
  function me() { return localStorage.getItem('nexus_user_session') || ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t) { var d = document.createElement('div'); d.className = 'mk-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2400); }
  function lsKey(k) { return 'mk_saved_' + k + '_' + (me() || 'guest'); }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(lsKey(k)) || '[]'); } catch (e) { return []; } }
  function lsSet(k, v) { try { localStorage.setItem(lsKey(k), JSON.stringify(v)); } catch (e) {} }
  var W = null;                                   // wishlist cache: array of {id,name,price,image,vendorId,savedAt}
  function fsx() { return (me() && G.mkGetFs) ? G.mkGetFs().catch(function () { return null; }) : Promise.resolve(null); }
  function loadW() {
    if (W) return Promise.resolve(W); W = lsGet('w');
    return fsx().then(function (F) {
      if (!F) return W; var m = F.m;
      return m.getDocs(m.collection(F.db, 'users', me(), 'wishlist')).then(function (s) {
        var map = {}; W.forEach(function (x) { map[x.id] = x; }); s.docs.forEach(function (d) { map[d.id] = Object.assign({ id: d.id }, d.data()); });
        W = Object.keys(map).map(function (k) { return map[k]; }); lsSet('w', W); paintHearts(); return W;
      }).catch(function () { return W; });
    });
  }
  function isSaved(id) { return (W || lsGet('w')).some(function (x) { return String(x.id) === String(id); }); }
  function paintHearts() { document.querySelectorAll('.mks-heart').forEach(function (b) { b.classList.toggle('on', isSaved(b.dataset.pid)); }); }
  function toggle(pid, p) {
    if (!me()) { toast('Please sign in to save items'); return Promise.resolve(false); }
    return loadW().then(function () {
      var has = isSaved(pid), item = { id: String(pid), name: (p && p.name) || '', price: (p && p.price) || '', image: (p && p.image) || '', vendorId: (p && p.vendorId) || '', savedAt: Date.now() };
      W = has ? W.filter(function (x) { return String(x.id) !== String(pid); }) : W.concat([item]); lsSet('w', W); paintHearts(); toast(has ? 'Removed from Saved' : 'Saved');
      fsx().then(function (F) { if (!F) return; var m = F.m, ref = m.doc(F.db, 'users', me(), 'wishlist', String(pid)); return has ? m.deleteDoc(ref) : m.setDoc(ref, item); }).catch(function () {});
      return !has;
    });
  }
  var REG = {};
  function heart(pid, p) {
    REG[pid] = p || REG[pid] || {}; css(); if (!W) loadW();
    return '<button type="button" class="mks-heart' + (isSaved(pid) ? ' on' : '') + '" data-pid="' + esc(pid) + '" aria-label="Save">' + HEART + '</button>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.mks-heart'); if (!b) return; e.stopPropagation(); e.preventDefault(); toggle(b.dataset.pid, REG[b.dataset.pid]);
    if (G.mkSaved && root && root.classList.contains('on')) setTimeout(draw, 60);
  }, true);

  /* ---------- saved searches ---------- */
  var S = null;
  function loadS() {
    if (S) return Promise.resolve(S); S = lsGet('s');
    return fsx().then(function (F) {
      if (!F) return S; var m = F.m;
      return m.getDocs(m.collection(F.db, 'users', me(), 'savedSearches')).then(function (s) {
        var map = {}; S.forEach(function (x) { map[x.id] = x; }); s.docs.forEach(function (d) { map[d.id] = Object.assign({ id: d.id }, d.data()); });
        S = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.savedAt - a.savedAt; }); lsSet('s', S); return S;
      }).catch(function () { return S; });
    });
  }
  function sid(q, loc) { return (String(q).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-') + '_' + (loc && (loc.state || loc.cc) || 'all').toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 80); }
  function saveSearch(query, loc) {
    query = String(query || '').trim(); if (!query) { toast('Type something to search first'); return Promise.resolve(false); }
    if (!me()) { toast('Please sign in to save searches'); return Promise.resolve(false); }
    return loadS().then(function () {
      var id = sid(query, loc), it = { id: id, query: query, loc: { cc: (loc && loc.cc) || '', state: (loc && loc.state) || '', lga: (loc && loc.lga) || '' }, savedAt: Date.now() };
      if (S.some(function (x) { return x.id === id; })) { toast('Search already saved'); return false; }
      S = [it].concat(S); lsSet('s', S); toast('Search saved');
      fsx().then(function (F) { if (F) return F.m.setDoc(F.m.doc(F.db, 'users', me(), 'savedSearches', id), it); }).catch(function () {});
      return true;
    });
  }
  function delSearch(id) { S = (S || []).filter(function (x) { return x.id !== id; }); lsSet('s', S); fsx().then(function (F) { if (F) return F.m.deleteDoc(F.m.doc(F.db, 'users', me(), 'savedSearches', id)); }).catch(function () {}); }
  function runSearch(it) {
    close(true);
    setTimeout(function () {
      if (it.loc && (it.loc.state || it.loc.cc) && G.mkLocState) { /* location filters are applied by the user in the Location sheet; query only is re-run */ }
      if (G.openSearchOverlay) G.openSearchOverlay();
      setTimeout(function () { var i = document.getElementById('searchOverlayInput'); if (i) { i.value = it.query; i.dispatchEvent(new Event('input', { bubbles: true })); } }, 120);
    }, 80);
  }

  /* ---------- overlay ---------- */
  var root = null, tab = 'searches', pushed = false;
  function css() {
    if (document.getElementById('mks-css')) return; var s = document.createElement('style'); s.id = 'mks-css';
    s.textContent = '.mks-heart{width:34px;height:34px;border-radius:50%;border:0;background:rgba(0,0,0,.5);backdrop-filter:blur(6px);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}.mks-heart svg{fill:none;stroke:#fff}.mks-heart.on svg{fill:#E3C48D;stroke:#E3C48D}' +
      '#mk-saved{position:fixed;inset:0;z-index:100000;background:#050505;color:#fff;display:none;flex-direction:column;font-family:inherit}#mk-saved.on{display:flex}.mks-hd{display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid #151515}.mks-bk{background:none;border:0;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer}.mks-t{font-size:18px;font-weight:700}' +
      '.mks-tabs{display:flex;gap:8px;padding:12px 14px 4px}.mks-tabs button{border:1px solid #262626;background:#0d0d0d;color:#ccc;border-radius:20px;padding:8px 16px;font-size:13.5px;cursor:pointer}.mks-tabs button.on{border-color:#E3C48D;color:#E3C48D;background:rgba(227,196,141,.1)}' +
      '.mks-b{flex:1;overflow:auto;padding:10px 14px}.mks-r{display:flex;align-items:center;gap:12px;padding:10px;border:1px solid #1b1b1b;border-radius:14px;margin-bottom:8px;background:#0b0b0b;cursor:pointer}.mks-r:active{background:linear-gradient(90deg,rgba(227,196,141,.22),rgba(227,196,141,0))}.mks-th{width:56px;height:56px;border-radius:10px;background:#1a1a1a center/cover;flex:none}.mks-g{flex:1;min-width:0}.mks-n{font-size:14.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mks-p{color:#E3C48D;font-size:13px;margin-top:2px}.mks-s{color:#8a8a8a;font-size:12.5px;margin-top:2px}.mks-x{background:none;border:0;color:#8a8a8a;font-size:20px;padding:6px 10px;cursor:pointer}.mks-e{text-align:center;color:#8a8a8a;font-size:14px;padding:50px 20px;line-height:1.5}';
    document.head.appendChild(s);
  }
  function shell() {
    if (root) return root; css(); root = document.createElement('div'); root.id = 'mk-saved';
    root.innerHTML = '<div class="mks-hd"><button type="button" class="mks-bk" aria-label="Back">' + BACK + '</button><div class="mks-t">Saved searches</div></div><div class="mks-b"></div>';
    document.body.appendChild(root);
    root.querySelector('.mks-bk').onclick = function () { close(true); };
    
    root.querySelector('.mks-b').onclick = function (e) {
      var x = e.target.closest('[data-dw]'); if (x) { e.stopPropagation(); toggle(x.dataset.dw); setTimeout(draw, 80); return; }
      var d = e.target.closest('[data-ds]'); if (d) { e.stopPropagation(); delSearch(d.dataset.ds); draw(); return; }
      var s = e.target.closest('[data-rs]'); if (s) { var it = (S || []).filter(function (z) { return z.id === s.dataset.rs; })[0]; if (it) runSearch(it); return; }
      var r = e.target.closest('[data-id]'); if (r) { var p = (W || []).filter(function (z) { return String(z.id) === r.dataset.id; })[0]; close(true); setTimeout(function () { if (G.goToProduct && p) G.goToProduct({ id: p.id, name: p.name, price: p.price, image: p.image, vendorId: p.vendorId }); }, 80); }
    };
    return root;
  }
  function draw() {
    if (!root) return;
    var b = root.querySelector('.mks-b');
    if (tab === 'items') {
      var l = (W || []).slice().sort(function (a, c) { return c.savedAt - a.savedAt; });
      b.innerHTML = l.length ? l.map(function (p) { return '<div class="mks-r" data-id="' + esc(p.id) + '"><div class="mks-th" style="background-image:url(' + esc(p.image) + ')"></div><div class="mks-g"><div class="mks-n">' + esc(p.name) + '</div><div class="mks-p">' + esc(p.price) + '</div>' + (p.vendorId ? '<div class="mks-s">@' + esc(p.vendorId) + '</div>' : '') + '</div><button type="button" class="mks-x" data-dw="' + esc(p.id) + '" aria-label="Remove">✕</button></div>'; }).join('') : '<div class="mks-e">No saved items yet.<br>Tap the heart on a product to keep it here.</div>';
    } else {
      var s = S || [];
      b.innerHTML = s.length ? s.map(function (x) { var loc = x.loc && (x.loc.lga || x.loc.state || x.loc.cc); return '<div class="mks-r" data-rs="' + esc(x.id) + '"><div class="mks-g"><div class="mks-n">' + esc(x.query) + '</div><div class="mks-s">' + (loc ? esc(loc) : 'Anywhere') + '</div></div><button type="button" class="mks-x" data-ds="' + esc(x.id) + '" aria-label="Delete">✕</button></div>'; }).join('') : '<div class="mks-e">No saved searches yet.<br>Search for something and tap “Save this search”.</div>';
    }
  }
  function open(t) {
    if (!me()) { toast('Please sign in first'); return; }
    shell(); tab = 'searches'; root.classList.add('on'); document.documentElement.style.overflow = 'hidden';
    if (G.NxBack && !pushed) { pushed = true; G.NxBack.open('saved', function () { pushed = false; hide(); }); }
    draw(); Promise.all([loadW(), loadS()]).then(draw);
  }
  function hide() { if (root) root.classList.remove('on'); document.documentElement.style.overflow = ''; }
  function close() { hide(); if (G.NxBack && pushed) { pushed = false; G.NxBack.closed('saved'); } }

  G.mkSaved = { heart: heart, toggle: toggle, isSaved: isSaved, saveSearch: saveSearch, open: open, close: close, load: loadW };
  setTimeout(function () { if (me()) loadW(); }, 1200);
})(window);
