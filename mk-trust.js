/* mk-trust.js — seller ratings/reviews + verified badge. Needs window.mkApi (mk-ads.js). */
(function (G) {
  'use strict';
  if (G.mkTrust) return;
  var BADGE = {}, ASKED = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lc(s) { return String(s || '').toLowerCase().trim(); }
  function toast(t) { var d = document.createElement('div'); d.className = 'mk-toast'; d.style.zIndex = 2147483600; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function css() {
    if (document.getElementById('mk-tr-css')) return; var s = document.createElement('style'); s.id = 'mk-tr-css';
    s.textContent = '.tr-bg{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.65);display:flex;align-items:flex-end}.tr{width:100%;max-height:88vh;overflow:auto;background:#0f0f0f;color:#fff;border-radius:22px 22px 0 0;padding:10px 16px calc(18px + env(safe-area-inset-bottom));font-family:inherit}.tr-g{width:40px;height:4px;border-radius:2px;background:#333;margin:0 auto 12px}.tr h3{margin:0 0 4px;font-size:18px}.tr-s{color:#8a8a8a;font-size:13px;margin-bottom:12px}.tr-rv{border-bottom:1px solid #1b1b1b;padding:10px 0;font-size:14px}.tr-rv b{color:#fff}.tr-st{color:#E3C48D;letter-spacing:2px}.tr-pick{display:flex;gap:6px;font-size:34px;color:#333;margin:6px 0 10px}.tr-pick span{cursor:pointer}.tr-pick span.on{color:#E3C48D}.tr textarea{width:100%;min-height:80px;background:#0d0d0d;border:1px solid #222;border-radius:12px;color:#fff;padding:10px;font:inherit;margin:6px 0 10px;box-sizing:border-box}.tr-b{width:100%;border:0;border-radius:14px;padding:15px;font-size:16px;font-weight:700;color:#1a1204;background:linear-gradient(100deg,#EFCF98 0%,#E3BC82 32%,#C99A5B 64%,#A06A33 100%);cursor:pointer;margin-top:8px}.tr-b:disabled{opacity:.45}.tr-b2{width:100%;border:1px solid #2a2a2a;border-radius:14px;padding:13px;font-size:15px;font-weight:600;color:#fff;background:#101010;cursor:pointer;margin-top:8px}.tr-row{display:flex;align-items:center;gap:8px;margin:10px 12px;font-size:14px;color:#ddd;cursor:pointer}.tr-row .a{color:#E3C48D;font-weight:700}.tr-row .l{color:#8a8a8a;text-decoration:underline;margin-left:auto}.tr-vb{display:inline-flex;vertical-align:-2px;margin-left:4px}';
    document.head.appendChild(s);
  }
  function stars(n) { var s = ''; for (var i = 1; i <= 5; i++) s += i <= Math.round(n) ? '★' : '☆'; return s; }
  function sheet(html) {
    css(); var bg = document.createElement('div'); bg.className = 'tr-bg'; bg.innerHTML = '<div class="tr"><div class="tr-g"></div>' + html + '</div>'; document.body.appendChild(bg);
    var hist = false, id = 'trust' + Date.now();
    try { if (G.NxBack) G.NxBack.open(id, function () { hist = true; bg.remove(); }); } catch (e) {}
    function close() { bg.remove(); if (!hist && G.NxBack) G.NxBack.closed(id); }
    bg.onclick = function (e) { if (e.target === bg) close(); };
    return { el: bg.firstChild, close: close };
  }
  function prefetch(ids) {
    var need = (ids || []).map(lc).filter(function (x) { return x && !ASKED[x]; }); if (!need.length) return Promise.resolve(BADGE);
    need.forEach(function (x) { ASKED[x] = 1; });
    return G.mkApi('/verify/badges?sellers=' + encodeURIComponent(need.join(','))).then(function (r) { Object.keys(r || {}).forEach(function (k) { BADGE[k] = true; }); return BADGE; }).catch(function () { need.forEach(function (x) { delete ASKED[x]; }); return BADGE; });
  }
  function badge(id) {
    return BADGE[lc(id)] ? '<span class="tr-vb" title="Verified seller"><svg width="16" height="16" viewBox="0 0 24 24"><path fill="#E3C48D" d="M12 1.5l2.6 1.9 3.2-.2 1 3 2.7 1.8-.9 3.1.9 3.1-2.7 1.8-1 3-3.2-.2L12 22.5l-2.6-1.9-3.2.2-1-3-2.7-1.8.9-3.1-.9-3.1 2.7-1.8 1-3 3.2.2z"/><path d="M8 12.2l3 3 5-5.6" fill="none" stroke="#1a1204" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' : '';
  }
  function list(seller) {
    G.mkApi('/reviews/' + encodeURIComponent(lc(seller))).then(function (r) {
      var me = lc(localStorage.getItem('nexus_user_session')), mine = lc(seller) === me;
      var s = sheet('<h3>Reviews · @' + esc(seller) + '</h3><div class="tr-s"><span class="tr-st">' + stars(r.avg) + '</span> ' + (r.count ? r.avg.toFixed(1) + ' (' + r.count + ')' : 'No reviews yet') + '</div>' +
        (r.reviews.map(function (x) { return '<div class="tr-rv"><span class="tr-st">' + stars(x.stars) + '</span> <b>@' + esc(x.reviewer) + '</b><div>' + esc(x.text) + '</div></div>'; }).join('') || '<div class="tr-s">Be the first to review this seller.</div>') +
        (mine ? '' : '<button class="tr-b" id="tr-w">Write a review</button>'));
      var w = s.el.querySelector('#tr-w'); if (w) w.onclick = function () { s.close(); write(seller); };
    }).catch(function (e) { toast(e.message || 'Could not load reviews'); });
  }
  function write(seller, productId) {
    if (!localStorage.getItem('nexus_user_session')) { toast('Please sign in first'); return; }
    var n = 0, s = sheet('<h3>Review @' + esc(seller) + '</h3><div class="tr-s">Be honest and polite. You can change your review later.</div><div class="tr-pick" id="tr-p">' + [1, 2, 3, 4, 5].map(function (i) { return '<span data-n="' + i + '">★</span>'; }).join('') + '</div><textarea id="tr-t" maxlength="500" placeholder="What was your experience? (optional)"></textarea><button class="tr-b" id="tr-go" disabled>Send review</button>');
    s.el.querySelector('#tr-p').onclick = function (e) { var x = e.target.closest('[data-n]'); if (!x) return; n = +x.dataset.n; s.el.querySelectorAll('#tr-p span').forEach(function (y) { y.classList.toggle('on', +y.dataset.n <= n); }); s.el.querySelector('#tr-go').disabled = false; };
    var go = s.el.querySelector('#tr-go');
    go.onclick = function () {
      go.disabled = true; go.textContent = 'Sending…';
      G.mkApi('/reviews', { method: 'POST', body: { seller: seller, stars: n, text: s.el.querySelector('#tr-t').value, productId: productId || '' } }).then(function () { s.close(); toast('Thanks for your review'); }).catch(function (e) { go.disabled = false; go.textContent = 'Send review'; toast(e.message || 'Could not send'); });
    };
  }
  function ratingRow(container, seller) {
    if (!container || !seller) return; css(); var old = container.querySelector('.tr-row'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'tr-row'; d.innerHTML = '<span class="a">★ …</span><span class="l">Reviews</span>'; d.onclick = function () { list(seller); }; container.insertBefore(d, container.firstChild);
    G.mkApi('/reviews/' + encodeURIComponent(lc(seller))).then(function (r) { d.querySelector('.a').textContent = r.count ? '★ ' + r.avg.toFixed(1) + ' (' + r.count + ')' : '★ New seller'; }).catch(function () {});
  }
  function requestVerification() {
    if (!localStorage.getItem('nexus_user_session')) { toast('Please sign in first'); return; }
    var s = sheet('<h3>Get verified</h3><div class="tr-s">A verified check shows buyers that your store has been reviewed by our team. Tell us briefly about your business.</div><textarea id="tr-n" maxlength="300" placeholder="Business name, how long you have sold, where your shop is…"></textarea><button class="tr-b" id="tr-vg">Request verification</button>');
    var b = s.el.querySelector('#tr-vg');
    b.onclick = function () { b.disabled = true; G.mkApi('/verify/request', { method: 'POST', body: { note: s.el.querySelector('#tr-n').value } }).then(function () { s.close(); toast('Request sent. We will review it.'); }).catch(function (e) { b.disabled = false; toast(e.message || 'Could not send'); }); };
  }
  G.mkTrust = { ratingRow: ratingRow, badge: badge, prefetch: prefetch, requestVerification: requestVerification, reviews: list, write: write };
})(window);
