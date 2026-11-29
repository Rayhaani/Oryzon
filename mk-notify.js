/* mk-notify.js — in-app notifications (bell badge + list). Needs window.mkApi from mk-ads.js and window.NxBack from shop.js. */
(function (G) {
  'use strict';
  if (G.mkNotify) return;
  var BACK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3.8 7.3 12l8.2 8.2"/></svg>';
  var ICON = { ads: '◎', payment: '₦', warning: '!', info: '•' };
  var root = null, hist = false, unread = 0, badges = [], timer = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function css() {
    if (document.getElementById('mk-nf-css')) return; var s = document.createElement('style'); s.id = 'mk-nf-css';
    s.textContent = '#mk-nf{position:fixed;inset:0;z-index:100050;background:#050505;color:#fff;display:none;flex-direction:column;font-family:inherit}#mk-nf.on{display:flex}.nf-h{display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid #151515}.nf-b{background:none;border:0;width:40px;height:40px;display:flex;align-items:center;justify-content:center;border-radius:50%;cursor:pointer}.nf-t{font-size:18px;font-weight:700;flex:1}.nf-all{background:none;border:0;color:#E3C48D;font-size:13px;font-weight:600;cursor:pointer;padding:8px}.nf-l{flex:1;overflow-y:auto}.nf-i{display:flex;gap:12px;padding:14px;border-bottom:1px solid #121212;cursor:pointer}.nf-i.u{background:linear-gradient(90deg,rgba(227,196,141,.12),rgba(227,196,141,0))}.nf-ic{width:38px;height:38px;border-radius:50%;background:#15130e;color:#E3C48D;display:flex;align-items:center;justify-content:center;font-weight:700;flex:none}.nf-ic.w{background:#241212;color:#ff8a8a}.nf-n{font-size:14.5px;font-weight:600}.nf-p{font-size:13px;color:#aaa;margin-top:2px;line-height:1.4}.nf-d{font-size:11.5px;color:#8a8a8a;margin-top:4px}.nf-e{text-align:center;color:#8a8a8a;padding:50px 20px;font-size:14px}.nf-dot{position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;border-radius:9px;background:#E3C48D;color:#1a1204;font-size:10.5px;font-weight:800;display:flex;align-items:center;justify-content:center;padding:0 4px;box-sizing:border-box}';
    document.head.appendChild(s);
  }
  function ago(t) { var s = Math.max(1, Math.round((Date.now() - t) / 1000)); if (s < 60) return 'now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }
  function paintBadges() { badges.forEach(function (el) { var d = el.querySelector('.nf-dot'); if (!unread) { if (d) d.remove(); return; } if (!d) { d = document.createElement('span'); d.className = 'nf-dot'; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.appendChild(d); } d.textContent = unread > 99 ? '99+' : unread; }); }
  function poll() { if (!localStorage.getItem('nexus_user_session') || !G.mkApi || document.hidden) return Promise.resolve(); return G.mkApi('/notifs').then(function (r) { unread = r.unread || 0; paintBadges(); return r; }).catch(function () {}); }
  function badge(el) {
    if (!el) return; css(); if (badges.indexOf(el) < 0) badges.push(el); paintBadges(); poll();
    if (!timer) { timer = setInterval(poll, 60000); document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); }); }
  }
  function run(link) {
    close(true);
    setTimeout(function () {
      if (link === 'ads' && G.mkAdsManager) G.mkAdsManager();
      else if (/^store:/.test(link) && G.openStoreFrontOverlay) G.openStoreFrontOverlay(link.slice(6));
    }, 80);
  }
  function close(ui) { if (!root) return; root.classList.remove('on'); document.documentElement.style.overflow = ''; if (hist) { hist = false; if (G.NxBack) G.NxBack.closed('notifs'); } }
  function open() {
    if (!localStorage.getItem('nexus_user_session')) return; css();
    if (!root) {
      root = document.createElement('div'); root.id = 'mk-nf';
      root.innerHTML = '<div class="nf-h"><button type="button" class="nf-b" aria-label="Back">' + BACK + '</button><div class="nf-t">Notifications</div><button type="button" class="nf-all">Mark all read</button></div><div class="nf-l"></div>';
      document.body.appendChild(root);
      root.querySelector('.nf-b').onclick = function () { close(true); };
    }
    root.classList.add('on'); document.documentElement.style.overflow = 'hidden';
    if (!hist && G.NxBack) { hist = true; G.NxBack.open('notifs', function () { hist = false; root.classList.remove('on'); document.documentElement.style.overflow = ''; }); }
    var l = root.querySelector('.nf-l'); l.innerHTML = '<div class="nf-e">Loading…</div>';
    G.mkApi('/notifs').then(function (r) {
      unread = r.unread || 0; paintBadges();
      l.innerHTML = r.items.length ? r.items.map(function (n) { return '<div class="nf-i' + (n.read ? '' : ' u') + '" data-id="' + esc(n.id) + '" data-l="' + esc(n.link) + '"><div class="nf-ic' + (n.type === 'warning' ? ' w' : '') + '">' + (ICON[n.type] || '•') + '</div><div><div class="nf-n">' + esc(n.title) + '</div><div class="nf-p">' + esc(n.body) + '</div><div class="nf-d">' + ago(n.ts) + '</div></div></div>'; }).join('') : '<div class="nf-e">No notifications yet.</div>';
      l.onclick = function (e) {
        var it = e.target.closest('.nf-i'); if (!it) return;
        if (it.classList.contains('u')) { it.classList.remove('u'); unread = Math.max(0, unread - 1); paintBadges(); G.mkApi('/notifs/read', { method: 'POST', body: { ids: [it.dataset.id] } }).catch(function () {}); }
        if (it.dataset.l) run(it.dataset.l);
      };
      root.querySelector('.nf-all').onclick = function () { G.mkApi('/notifs/read', { method: 'POST', body: { all: true } }).then(function () { unread = 0; paintBadges(); l.querySelectorAll('.nf-i.u').forEach(function (x) { x.classList.remove('u'); }); }).catch(function () {}); };
    }).catch(function () { l.innerHTML = '<div class="nf-e">Could not load notifications.</div>'; });
  }
  G.mkNotify = { open: open, badge: badge, refresh: poll };
})(window);
