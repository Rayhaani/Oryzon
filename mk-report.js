/* mk-report.js — report a chat / seller / listing. Chat reports send only what the user consents to (last 5 messages, read on their own device). */
(function (G) {
  'use strict';
  if (G.mkReport) return;
  var API = 'https://oryzon-backend-ed1q.onrender.com';
  var R = [['scam', 'Scam or fraud'], ['fake_item', 'Fake or misleading item'], ['abusive', 'Abusive language'], ['harassment', 'Harassment'], ['prohibited', 'Prohibited item'], ['spam', 'Spam'], ['other', 'Something else']];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t) { var d = document.createElement('div'); d.className = 'mk-toast'; d.style.zIndex = 2147483600; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function token() { return (G.mkAds && G.mkAds._token) ? G.mkAds._token() : Promise.resolve(''); }
  function css() {
    if (document.getElementById('mk-rp-css')) return; var s = document.createElement('style'); s.id = 'mk-rp-css';
    s.textContent = '.rp-bg{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.65);display:flex;align-items:flex-end}.rp{width:100%;max-height:88vh;overflow:auto;background:#0f0f0f;color:#fff;border-radius:22px 22px 0 0;padding:10px 16px calc(18px + env(safe-area-inset-bottom));font-family:inherit}.rp-g{width:40px;height:4px;border-radius:2px;background:#333;margin:0 auto 12px}.rp h3{margin:0 0 4px;font-size:18px}.rp-s{color:#8a8a8a;font-size:13px;margin-bottom:12px}.rp-o{display:flex;justify-content:space-between;align-items:center;padding:13px 12px;border:1px solid #1b1b1b;border-radius:12px;margin-bottom:8px;background:#0b0b0b;cursor:pointer;font-size:14.5px}.rp-o.on{border-color:rgba(227,196,141,.5);background:linear-gradient(90deg,rgba(227,196,141,.22),rgba(227,196,141,0))}.rp textarea{width:100%;min-height:70px;background:#0d0d0d;border:1px solid #222;border-radius:12px;color:#fff;padding:10px;font:inherit;margin:6px 0 10px;box-sizing:border-box}.rp-m{background:#0b0b0b;border:1px solid #1b1b1b;border-radius:12px;padding:8px 10px;margin:8px 0;font-size:13px;max-height:150px;overflow:auto}.rp-m div{padding:3px 0;color:#ccc}.rp-m b{color:#E3C48D;font-weight:600}.rp-c{display:flex;gap:10px;font-size:13px;color:#bbb;line-height:1.45;margin:8px 0}.rp-c input{accent-color:#E3C48D;width:18px;height:18px;margin-top:2px}.rp-b{width:100%;border:0;border-radius:14px;padding:15px;font-size:16px;font-weight:700;color:#1a1204;background:linear-gradient(100deg,#EFCF98 0%,#E3BC82 32%,#C99A5B 64%,#A06A33 100%);cursor:pointer}.rp-b:disabled{opacity:.45}.rp-link{display:block;margin:18px 12px;text-align:center;color:#8a8a8a;font-size:13px;background:none;border:0;cursor:pointer;text-decoration:underline}';
    document.head.appendChild(s);
  }
  /* opts: {type:'chat'|'seller'|'listing', target, productId, messages:[{from:'me'|'them',text,ts}]} — messages already decrypted on the reporter's device */
  function open(o) {
    css(); var me = localStorage.getItem('nexus_user_session'); if (!me) { toast('Please sign in first'); return; }
    var type = o.type || 'seller', reason = '', msgs = (o.messages || []).slice(-5), bg = document.createElement('div'); bg.className = 'rp-bg';
    var title = { chat: 'Report this chat', seller: 'Report seller', listing: 'Report listing' }[type];
    bg.innerHTML = '<div class="rp"><div class="rp-g"></div><h3>' + title + '</h3><div class="rp-s">@' + esc(o.target) + ' · Your report is private.</div><div id="rp-r">' + R.map(function (r) { return '<div class="rp-o" data-r="' + r[0] + '">' + r[1] + '<span></span></div>'; }).join('') + '</div><textarea id="rp-d" maxlength="600" placeholder="Add details (optional)"></textarea>' +
      (type === 'chat' ? '<label class="rp-c"><input type="checkbox" id="rp-k"><span>Share the last ' + msgs.length + ' message' + (msgs.length === 1 ? '' : 's') + ' of this chat with the Nexus team so they can review it. Only these messages are sent — the rest of your chat stays private.</span></label><div class="rp-m" id="rp-m">' + (msgs.length ? msgs.map(function (m) { return '<div><b>' + (m.from === 'me' ? 'You' : '@' + esc(o.target)) + ':</b> ' + esc(m.text) + '</div>'; }).join('') : '<div>No messages to include.</div>') + '</div>' : '') +
      '<button class="rp-b" id="rp-go" disabled>Send report</button></div>';
    document.body.appendChild(bg);
    var go = bg.querySelector('#rp-go'); function ok() { go.disabled = !reason || (type === 'chat' && !bg.querySelector('#rp-k').checked); }
    var hist = false; try { if (G.NxBack) { G.NxBack.open('report', function () { hist = true; bg.remove(); }); } } catch (e) {}
    function close() { bg.remove(); if (!hist && G.NxBack) G.NxBack.closed('report'); }
    bg.onclick = function (e) {
      if (e.target === bg) return close(); var r = e.target.closest('.rp-o'); if (r) { reason = r.dataset.r; bg.querySelectorAll('.rp-o').forEach(function (x) { x.classList.toggle('on', x === r); x.lastChild.textContent = x === r ? '✓' : ''; }); ok(); }
    };
    if (type === 'chat') bg.querySelector('#rp-k').onchange = ok;
    go.onclick = function () {
      go.disabled = true; go.textContent = 'Sending…';
      var body = { type: type, reason: reason, target: o.target, productId: o.productId || '', details: bg.querySelector('#rp-d').value };
      if (type === 'chat') { body.consent = true; body.messages = msgs; }
      G.mkApi('/reports', { method: 'POST', body: body }).then(function () { close(); toast('Report sent. Thank you.'); }).catch(function (e) { go.disabled = false; go.textContent = 'Send report'; toast(e.message || 'Could not send'); });
    };
  }
  /* "Report" link at the bottom of an overlay */
  function row(container, o) {
    if (!container || !o.target) return; css(); var old = container.querySelector('.rp-link'); if (old) old.remove();
    var b = document.createElement('button'); b.className = 'rp-link'; b.type = 'button'; b.textContent = o.type === 'listing' ? 'Report this listing' : 'Report this seller';
    b.onclick = function () { open(o); }; container.appendChild(b);
  }
  G.mkReport = { open: open, row: row }; G.mkReportChat = function (o) { o = o || {}; o.type = 'chat'; open(o); };
})(window);
