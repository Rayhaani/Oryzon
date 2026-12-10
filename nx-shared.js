/* nx-shared.js — SINGLE SOURCE of markup + pure logic shared by services.html and shop.html (marketplace).
   Pair file: nx-shared.css. Change a template/function here and both sections change together.
   Host pages supply only DATA (loaders) and page-specific actions. */
(function (G) {
  'use strict';
  var NX = G.NXShared = G.NXShared || {};

  /* ───────────── helpers ───────────── */
  NX.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var BLANK = 'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 48 48%27%3E%3Crect width=%2748%27 height=%2748%27 fill=%27%23262626%27/%3E%3C/svg%3E';
  NX.avatar = function (o) {            // identical markup to services npAv(); hosts may override NX.avatar
    o = o || {}; var size = Number(o.size) || 48, st = size === 48 ? '' : ' style="--nx-av:' + size + 'px"';
    return '<div class="nx-av"' + (o.id ? ' id="' + o.id + '"' : '') + st + (o.un ? ' data-av-un="' + NX.esc(o.un) + '"' : '') + (o.attrs ? ' ' + o.attrs : '') + '>' +
      '<img src="' + (o.url || BLANK) + '" alt="">' + (o.inner || '') + '</div>';
  };

  /* ───────────── REVIEWS (summary · cards · filter page) ───────────── */
  NX.stars = function (rating, size) {
    size = size || 14; var h = '';
    for (var i = 1; i <= 5; i++) {
      if (i <= Math.floor(rating)) h += '<span class="np-review-star" style="font-size:' + size + 'px;">★</span>';
      else if (i - rating < 1 && i - rating > 0) h += '<span class="np-review-star" style="font-size:' + size + 'px;opacity:0.4;">★</span>';
      else h += '<span class="np-review-star" style="font-size:' + size + 'px;color:#e2e8f0;">★</span>';
    } return h;
  };
  NX.reviewSummary = function (reviews) {
    var total = reviews.length, counts = [0, 0, 0, 0, 0], sum = 0;
    reviews.forEach(function (r) { var v = Number(r.rating) || 0; sum += v; var i = Math.round(v) - 1; if (i >= 0 && i < 5) counts[i]++; });
    var avg = total ? sum / total : 0;
    var bars = [5, 4, 3, 2, 1].map(function (n) {
      var pct = total ? (counts[n - 1] / total) * 100 : 0;
      return '<div style="display:flex;align-items:center;gap:8px;"><span style="font-size:11px;font-weight:700;color:rgba(255,255,255,0.75);width:10px;text-align:right;">' + n + '</span><div style="flex:1;height:6px;background:rgba(255,255,255,0.1);border-radius:10px;overflow:hidden;"><div style="width:' + pct + '%;height:100%;background:#f59e0b;border-radius:10px;"></div></div><span style="font-size:11px;font-weight:700;color:rgba(255,255,255,0.5);width:22px;text-align:right;">' + counts[n - 1] + '</span></div>';
    }).join('');
    return '<div style="display:flex;align-items:center;gap:20px;margin-bottom:8px;"><div style="text-align:center;flex-shrink:0;"><div class="np-rating-score">' + avg.toFixed(1) + '</div><div style="margin:6px 0 4px;">' + NX.stars(avg, 13) + '</div><div class="np-rating-count">' + total + ' ' + (total === 1 ? 'review' : 'reviews') + '</div></div><div style="flex:1;display:flex;flex-direction:column;gap:6px;">' + bars + '</div></div>';
  };
  /* opts.avatar(r) → avatar html · opts.identityFn → name of global fn for the Verified button */
  NX.reviewCards = function (reviews, opts) {
    opts = opts || {}; if (!reviews || !reviews.length) return '';
    var tick = '<div style="position:absolute;bottom:-2px;right:-2px;z-index:4;width:14px;height:14px;background:#10b981;border-radius:50%;border:2px solid #050505;display:flex;align-items:center;justify-content:center;"><span style="font-size:7px;color:#fff;">✓</span></div>';
    var cards = reviews.map(function (r) {
      var av = opts.avatar ? opts.avatar(r, r.verified ? tick : '') : NX.avatar({ un: r.customerUsername, size: 40, inner: r.verified ? tick : '' });
      var idFn = opts.identityFn || 'openIdentityOverlay';
      return '<div class="np-review-card"><div class="np-review-top"><div class="np-reviewer-left">' + av + '<div><div class="np-reviewer-name">' + NX.esc(r.reviewerName) + '</div><div class="np-reviewer-meta">' + NX.stars(r.rating, 12) + '<span class="np-reviewer-date">' + NX.esc(r.date) + '</span></div></div></div>' +
        (r.verified ? '<button class="np-verified-badge" onclick="' + idFn + '(\'' + NX.esc(r.id) + '\')"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.2 14.4-4.2-4.2 1.4-1.4 2.8 2.8 5.2-5.2 1.4 1.4-6.6 6.6z"/></svg>Verified Purchase</button>' : '') +
        '</div><div class="np-review-comment">' + NX.esc(r.comment) + '</div><div class="np-helpful-row"><div class="np-helpful-text">Was this review helpful?</div><div class="np-helpful-btns"><button class="np-helpful-btn" onclick="handleNPHelpful(this, \'' + r.id + '\', true)">Yes · ' + (r.helpfulCount || 0) + '</button><button class="np-helpful-btn" onclick="handleNPHelpful(this, \'' + r.id + '\', false)">No</button></div></div></div>';
    }).join('');
    return '<div class="np-reviews-section" style="margin-top:4px;">' + cards + '</div>';
  };
  if (typeof G.handleNPHelpful !== 'function') G.handleNPHelpful = function (btn) {
    var row = btn.closest('.np-helpful-btns');
    row.querySelectorAll('.np-helpful-btn').forEach(function (b) { b.style.background = 'transparent'; b.style.color = 'rgba(255,255,255,0.75)'; b.style.borderColor = 'rgba(255,255,255,0.12)'; });
    btn.style.color = '#00F2FF'; btn.style.borderColor = '#00F2FF'; if (navigator.vibrate) navigator.vibrate(10);
  };
  /* Ratings page — ONE markup for services + marketplace: back bar · summary · filter · sort · list.
     handlers (optional): {sent:'fnName', sort:'fnName'} → inline onclicks (services keeps its own logic); omit → mountReviews wires it. */
  /* Reviews block (Ratings and Reviews › · stars · Write a review · summary / empty state) — one markup for services profile and marketplace storefront.
     o.open  → onclick for the heading arrow (opens the full ratings list page)
     o.write → onclick for the stars and "Write a review"
     o.back  → optional onclick for a back arrow placed before the heading (full-page use)
     o.cards → html of the review cards (services passes its own avatars; omit to use the shared cards) */
  NX.reviewsBlock = function (reviews, o) {
    o = o || {}; reviews = reviews || [];
    var ac = '#00F2FF', empty = !reviews.length;
    var back = o.back ? '<button type="button" onclick="event.stopPropagation();' + o.back + '" aria-label="Back" style="background:none;border:0;color:#fff;padding:0 12px 0 0;display:flex;align-items:center;cursor:pointer;"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg></button>' : '';
    var stars = [1, 2, 3, 4, 5].map(function () { return '<span onclick="' + (o.write || '') + '" style="font-size:32px;line-height:1;cursor:pointer;color:rgba(255,255,255,0.3);font-family:\'Segoe UI Symbol\',sans-serif;">☆</span>'; }).join('');
    var body = empty
      ? '<div class="np-rating-section"><div style="text-align:center;padding:20px;"><div style="font-size:28px;margin-bottom:8px;">⭐</div><div style="font-size:13px;font-weight:700;color:rgba(255,255,255,0.8);">No reviews yet</div><div style="font-size:11px;color:#94a3b8;margin-top:4px;">Be the first verified customer to leave a review</div></div></div>'
      : '<div class="np-rating-section">' + NX.reviewSummary(reviews) + '</div>' + (o.cards != null ? o.cards : NX.reviewCards(reviews, o.cardOpts || {}));
    return '<div onclick="' + (o.open || '') + '" style="display:flex;align-items:center;justify-content:space-between;font-weight:800;font-size:17px;color:' + ac + ';margin-bottom:12px;padding:0 20px;cursor:pointer;">' +
        '<span style="display:flex;align-items:center;">' + back + '<span>Ratings and Reviews</span></span><span style="font-size:20px;color:' + ac + ';">›</span></div>' +
      '<div style="display:flex;justify-content:space-between;padding:0 20px;margin-bottom:10px;">' + stars + '</div>' +
      '<div onclick="' + (o.write || '') + '" style="padding:0 20px;margin-bottom:16px;font-size:13px;font-weight:700;color:' + ac + ';cursor:pointer;">Write a review</div>' + body;
  };
  NX.ratingsInner = function (h) {
    h = h || {};
    var on = function (fn, arg) { return h[fn] ? ' onclick="' + h[fn] + '(\'' + arg + '\')"' : ''; };
    return '<div id="rf-summary" class="rf6-sum"></div><div class="rf6-lab">Filter by</div><div id="rf-dim-pills" class="rf6-row"></div>' +
      '<div class="rf6-row" style="margin-top:8px;"><button type="button"' + on('sent', 'positive') + ' id="rf-pill-positive" data-s="positive" class="rf6-chip">Positive</button><button type="button"' + on('sent', 'negative') + ' id="rf-pill-negative" data-s="negative" class="rf6-chip">Critical</button></div>' +
      '<div class="rf6-lab">Sort by</div><div id="rf-sort" class="rf6-row">' +
      [['relevant', 'Most relevant'], ['newest', 'Newest'], ['high', 'Highest'], ['low', 'Lowest']].map(function (k) { return '<button type="button" data-k="' + k[0] + '" class="rf6-chip' + (k[0] === 'relevant' ? ' on' : '') + '"' + on('sort', k[0]) + '>' + k[1] + '</button>'; }).join('') +
      '</div><div id="rf-reviews-list" style="margin-top:18px;display:flex;flex-direction:column;gap:12px;"></div>';
  };
  NX.ratingsPageHTML = function (o) {
    o = o || {};
    return '<div class="rv6-bar"><button type="button" class="rv6-back" onclick="' + o.back + '" aria-label="Back"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg></button><div class="rv6-bt">' + (o.title || 'Ratings and reviews') + '</div></div>' +
      '<div id="rv6-body" style="flex:1;overflow-y:auto;padding:4px 18px 28px;">' + NX.ratingsInner(o.handlers) + '</div>';
  };
  NX.mountReviews = function (el, reviews, opts) {
    opts = opts || {};
    var all = (reviews || []).map(function (r) {
      var t = r.createdAt && r.createdAt.toMillis ? r.createdAt.toMillis() : (r.createdAt || r.time || r.timestamp || 0);
      if (t && t.toMillis) t = t.toMillis();
      return Object.assign({}, r, { createdAt: Number(t) || 0, reviewerName: r.reviewerName || r.userName || r.customerName || r.username || 'Customer',
        date: r.date || (t ? new Date(Number(t)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''), comment: r.comment || r.text || '', helpfulCount: r.helpfulCount || 0, customerUsername: r.customerUsername || r.username || r.userName || '' });
    });
    var sort = 'relevant', sent = null;
    el.innerHTML = NX.ratingsInner(null);
    var sum = el.querySelector('#rf-summary'), list = el.querySelector('#rf-reviews-list');
    el.querySelector('#rf-dim-pills').style.display = 'none';
    sum.innerHTML = all.length ? NX.reviewSummary(all) : '<div class="rf6-empty">No reviews yet</div>';
    if (!all.length) { el.querySelectorAll('.rf6-row,.rf6-lab').forEach(function (x) { x.style.display = 'none'; }); return; }
    function draw() {
      var l = all.slice();
      if (sent === 'positive') l = l.filter(function (r) { return r.rating >= 4; });
      if (sent === 'negative') l = l.filter(function (r) { return r.rating <= 2; });
      if (sort === 'newest') l.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      else if (sort === 'high') l.sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });
      else if (sort === 'low') l.sort(function (a, b) { return (a.rating || 0) - (b.rating || 0); });
      else l.sort(function (a, b) { return ((b.helpfulCount || 0) - (a.helpfulCount || 0)) || ((b.comment || '').length - (a.comment || '').length); });
      list.innerHTML = l.length ? NX.reviewCards(l, opts) : '<div style="text-align:center;padding:40px 20px;color:#94a3b8;font-size:13px;">No matching reviews</div>';
    }
    el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { sent = sent === b.dataset.s ? null : b.dataset.s; el.querySelectorAll('[data-s]').forEach(function (x) { x.classList.toggle('on', x.dataset.s === sent); }); draw(); }; });
    el.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { sort = b.dataset.k; el.querySelectorAll('[data-k]').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); }; });
    draw();
  };

  /* ───────────── INBOX ───────────── */
  NX.inboxFormatTime = function (ts) {
    if (!ts) return '';
    var now = new Date(), d = new Date(ts), diffMin = (now - d) / 60000;
    if (diffMin < 1) return 'Now';
    if (now.toDateString() === d.toDateString()) { var h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12; h = h ? h : 12; return h + ':' + m + ' ' + ap; }
    var s0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), s1 = new Date(d.getFullYear(), d.getMonth(), d.getDate()), dd = Math.round((s0 - s1) / 86400000);
    if (dd === 1) return 'Yesterday';
    if (dd >= 2 && dd <= 6) return d.toLocaleDateString('en-US', { weekday: 'long' });
    return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
  };
  NX.inboxPreviewText = function (msg) {
    if (!msg) return 'Tap to open chat';
    if (msg.type === 'text') return msg.text || '';
    if (msg.type === 'image' || msg.type === 'imageGroup') return msg.caption || '📷 Photo';
    if (msg.type === 'video') return msg.caption || '🎥 Video';
    if (msg.type === 'voice') return '🎤 Voice message';
    return 'Tap to open chat';
  };
  NX.inboxFilterSelling = function (threads, filter) {
    if (filter === 'all') return threads;
    return threads.filter(function (t) {
      var lastRole = t.lastMsg ? t.lastMsg.role : null, bot = t.botActive !== false;
      if (filter === 'needsReply') return lastRole === 'mine'; if (filter === 'bot') return bot; if (filter === 'takenOver') return !bot; return true;
    });
  };
  /* one row; host supplies href + click handler names so each section opens chats its own way */
  NX.inboxItemHTML = function (t, tab, href, clickFn, avTapFn) {
    var avAttr = avTapFn ? ' onclick="return ' + avTapFn + '(event, \'' + encodeURIComponent(t.otherId) + '\', \'' + tab + '\')"' : '';
    return '<a href="' + href + '" class="inbox-chat-item" onclick="return ' + clickFn + '(this.getAttribute(\'href\'))">' +
      NX.avatar({ url: t.avatarUrl, un: t.avatarUrl ? '' : t.otherId, attrs: avAttr.trim() }) +
      '<div class="inbox-chat-details"><span class="inbox-chat-name">' + NX.esc(t.displayName) + '</span><p class="inbox-chat-preview">' + NX.esc(NX.inboxPreviewText(t.lastMsg)) + '</p></div>' +
      '<div class="inbox-chat-meta"><span class="inbox-chat-time">' + NX.inboxFormatTime(t.lastActive) + '</span></div></a>';
  };
  NX.inboxOverlayInner = function (o) {
    o = o || {};
    return '<div style="position:relative;margin:12px 12px 0;"><div id="inbox-search-bar" class="search-bar-wrap" style="margin:0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><input id="inbox-search-input" type="text" placeholder="Search chats..." oninput="performInboxSearch(this.value)"><button onclick="toggleInboxSearchBar()" style="background:none;border:none;color:#fde08d;cursor:pointer;padding:0;display:flex;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div>' +
      '<div id="inbox-title-row" style="position:absolute;inset:0;background:#050505;display:flex;align-items:center;justify-content:center;transition:opacity 0.2s;"><button onclick="closeInboxOverlay()" style="position:absolute;left:0;background:none;border:none;color:#fff;cursor:pointer;padding:4px;display:flex;"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M15 18l-6-6 6-6"/></svg></button><h1 style="font-size:20px;font-weight:600;color:#fff;margin:0;">' + (o.title || 'Business Chat') + '</h1><button onclick="toggleInboxSearchBar()" style="position:absolute;right:0;background:none;border:none;color:#fff;cursor:pointer;padding:4px;display:flex;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></button></div></div>' +
      '<div style="padding:14px 12px 0;"><div id="inbox-pill-group" style="display:flex;background:rgba(255,255,255,0.04);border-radius:999px;padding:3px;"><button id="inbox-tab-buying" class="inbox-main-tab" onclick="inboxSwitchMainTab(\'buying\')">Buying</button><button id="inbox-tab-selling" class="inbox-main-tab" onclick="inboxSwitchMainTab(\'selling\')">Selling</button><button id="inbox-tab-updates" class="inbox-main-tab" onclick="inboxSwitchMainTab(\'updates\')">Updates</button><button id="inbox-tab-tools" class="inbox-main-tab" onclick="NXShared.inboxToolsTab()">Tools</button></div></div>' +
       '<div id="inbox-selling-subfilters" class="nx-actions" style="display:none;gap:8px;padding:12px 12px 0;overflow-x:auto;scrollbar-width:none;"><div class="inbox-subfilter-pill btn-slim btn-gold active" onclick="inboxSwitchSubFilter(\'all\', this)">All</div><div class="inbox-subfilter-pill btn-slim" onclick="inboxSwitchSubFilter(\'needsReply\', this)">Needs Reply</div><div class="inbox-subfilter-pill btn-slim" onclick="inboxSwitchSubFilter(\'bot\', this)">Bot Handling</div><div class="inbox-subfilter-pill btn-slim" onclick="inboxSwitchSubFilter(\'takenOver\', this)">Taken Over by You</div></div>' +    
       '<div id="inbox-list-wrap" style="flex:1;overflow-y:auto;margin-top:2px;"><div id="inbox-list-buying" style="display:none;"></div><div id="inbox-list-selling" style="display:none;"></div></div>' +
      '<div id="inbox-updates-pane" style="display:none;flex:1;min-height:0;margin-top:12px;"><iframe id="inbox-updates-frame" title="Updates" style="width:100%;height:100%;border:0;background:#050505;"></iframe></div>' +
      '<div id="biz-tools-pane" style="display:none;flex:1;overflow-y:auto;padding:18px 12px 90px;"><div id="biz-start-block"> <div class="biz-start-card"> <div class="biz-start-icon"> <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1-5h16l1 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8"/></svg> </div> <div class="biz-start-title">Start selling</div> <div class="biz-start-sub">Reach more customers, take orders and bookings, and manage every chat from one place.</div> <ul class="biz-start-list"> <li>Get discovered by customers near you</li> <li>Chat, take orders and bookings in one place</li> <li>Let the AI assistant answer customers for you</li> </ul> <a href="javascript:void(0)" onclick="(function g(n){window.mkOpenSell?mkOpenSell():n<100&&setTimeout(function(){g(n+1)},150)})(0)" class="biz-start-btn">Sell products</a> <a href="services.html?open=post" class="biz-start-btn biz-start-btn-alt">Offer a service</a> </div> </div> <div class="biz-tools-title">Last 7 days performance</div> <div class="biz-perf-grid"> <div class="biz-perf-card"> <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg> <div class="biz-perf-val" id="biz-perf-chats">– –</div> <div class="biz-perf-label">Active chats</div> </div> <div class="biz-perf-card"> <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> <div class="biz-perf-val" id="biz-perf-views">– –</div> <div class="biz-perf-label">Profile views</div> </div> <div class="biz-perf-card"> <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg> <div class="biz-perf-val" id="biz-perf-orders">– –</div> <div class="biz-perf-label">Orders &amp; bookings</div> </div></div>';
  };


  /* Tools tab (Business Chat) · same markup/ids as chats.html; data comes from the host via window.nxInboxToolsData() */
  NX.inboxToolsTab = function () {
    var $ = function (i) { return document.getElementById(i); };
    ['buying', 'selling', 'updates', 'tools'].forEach(function (k) { var b = $('inbox-tab-' + k); if (b) b.classList.toggle('active', k === 'tools'); });
    ['inbox-selling-subfilters', 'inbox-list-wrap', 'inbox-updates-pane'].forEach(function (i) { var e = $(i); if (e) e.style.display = 'none'; });
    var p = $('biz-tools-pane'); if (p) p.style.display = 'block';
    var set = function (id, v) { var e = $(id); if (e) e.textContent = v == null ? '– –' : String(v); };
    Promise.resolve(window.nxInboxToolsData ? window.nxInboxToolsData() : { seller: false }).then(function (d) {
      d = d || {}; if (p) p.classList.toggle('not-seller', !d.seller);
      set('biz-perf-chats', d.chats); set('biz-perf-views', d.views); set('biz-perf-orders', d.orders);
    }).catch(function () { if (p) p.classList.add('not-seller'); });
  };
  NX.inboxToolsWrap = function () {      // other tabs must hide the Tools pane again
    if (window.inboxSwitchMainTab && !window.inboxSwitchMainTab.__nxw) {
      var o = window.inboxSwitchMainTab, w = function () { var p = document.getElementById('biz-tools-pane'); if (p) p.style.display = 'none'; var t = document.getElementById('inbox-tab-tools'); if (t) t.classList.remove('active'); return o.apply(this, arguments); };
      w.__nxw = 1; window.inboxSwitchMainTab = w;
    }
  };

  /* ───────────── MY BUSINESS shell (header · rating strip · tabs) ───────────── */
  var ICO_BACK = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';
  var ICO_GEAR = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  var ICO_PLUS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  NX.ICO = { back: ICO_BACK, gear: ICO_GEAR, plus: ICO_PLUS };
  /* o = {tabs:[[key,label],…], back:'fnName()', settings:'fnName()'|null, add:'fnName()', switchTab:'fnName', online:'fnName()'|null, completionLabel:'completion'} */
  NX.mbShellHTML = function (o) {
    var tabs = o.tabs.map(function (t, i) { return '<button class="mb6-tab' + (i === 0 ? ' active' : '') + '" onclick="' + o.switchTab + '(\'' + t[0] + '\')" id="mb-tab-' + t[0] + '">' + t[1] + '</button>'; }).join('');
        return '<div class="mb6-top"><div class="mb6-head"><button class="mb6-back" onclick="' + o.back + '" aria-label="Back">' + ICO_BACK + '</button><div class="mb6-acts">' +
      '<button id="mb-header-publish-btn" class="mb6-ic" onclick="' + o.add + '" aria-label="Add">' + ICO_PLUS + '</button>' +
      (o.settings ? '<button class="mb6-ic" onclick="' + o.settings + '" aria-label="Settings">' + ICO_GEAR + '</button>' : '') + '</div></div>' +
      '<div class="mb6-hero"><span id="mb6-av-slot"></span>' +
      '<div class="mb6-name-row"><div class="mb6-name" id="mb-business-name">My Business</div><span id="mb-plan-badge" class="mb6-plan">FREE</span></div>' +
      '<div class="mb6-sub"><span id="mb6-sub">Your business</span><span>·</span><span class="mb6-star">★</span><span id="mb-badge-rating">—</span></div>' +
      '<button id="mb6-online" class="mb6-online" onclick="' + (o.online || '') + '" aria-pressed="false"><span id="mb6-online-t">Offline</span><span class="mb6-swt"><i></i></span><span class="mb6-hint"></span></button>' +
      '<div class="mb6-prog">' + '<span class="mb6-seg"><i></i></span>'.repeat(5) + '<span class="t"><span id="mb-badge-completion">0%</span> ' + (o.completionLabel || 'completion') + '</span></div></div></div>' +
      '<div class="mb6-tabs" id="mb6-tabs">' + tabs + '</div>';
  };

  /* ───────────── shared blocks used by BOTH My Business sections ───────────── */
  var ICO_CHEV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8a8a8a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
  var ICO_CHAT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E3C48D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/></svg>';
  /* "N customers waiting for a reply" strip · o.onclick = inline handler */
  NX.waitBar = function (n, onclick) {
    return '<div class="nxw" onclick="' + onclick + '"><span class="nxw-ic">' + ICO_CHAT + '<i>' + n + '</i></span><div class="nxw-t"><b>' + n + ' customer' + (n === 1 ? '' : 's') + ' waiting for a reply</b><span>Reply within 1 hour to keep your rating</span></div>' + ICO_CHEV + '</div>';
  };
  /* search field — same markup/classes as the shop search (.search-bar-wrap = .search-bar-wrap-full) */
  NX.searchField = function (id, value, placeholder) {
    return '<div class="search-bar-wrap" style="margin-bottom:12px;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><input type="text" id="' + id + '" value="' + NX.esc(value || '') + '" placeholder="' + NX.esc(placeholder || 'Search...') + '" style="font-family:inherit;"></div>';
  };
  /* Customers tab — "Recent" avatars + timeline list, no cards.
     threads: [{otherId, displayName, avatarUrl, lastMsg, lastActive}]  ·  o.click = global fn name, o.href(t) = href string  */
  NX.customersHTML = function (threads, o) {
    o = o || {}; threads = threads || [];
    if (!threads.length) return o.empty || '<div class="inbox-empty-state">No customers yet</div>';
    var click = o.click === undefined ? 'mkInboxOpen' : o.click, hrefOf = o.href || function (t) { return '#selling:' + encodeURIComponent(t.otherId); };
    var flag = function (t) { return t.flag !== undefined ? !!t.flag : !!(t.lastMsg && t.lastMsg.role === 'mine'); };
    var av = function (t, size) { return o.avatar ? o.avatar(t, size) : NX.avatar({ url: t.avatarUrl, un: t.avatarUrl ? '' : t.otherId, size: size }); };
    var first = function (t) { return NX.esc(String(t.displayName || t.otherId || '').split(' ')[0]); };
    var open = function (t, cls) { return click ? '<a class="' + cls + '" href="' + hrefOf(t) + '" onclick="return ' + click + '(this.getAttribute(\'href\'))">' : '<div class="' + cls + '">'; }, close = click ? '</a>' : '</div>';
    var recent = threads.slice().sort(function (a, b) { return (b.lastActive || 0) - (a.lastActive || 0); }).slice(0, 8);
    var rec = recent.map(function (t) { return open(t, 'nxc-r') + av(t, 56) + '<span>' + first(t) + '</span>' + close; }).join('');
    var rows = threads.map(function (t) {
      var n = flag(t), pv = t.sub != null ? t.sub : NX.inboxPreviewText(t.lastMsg), tm = t.timeLabel != null ? t.timeLabel : NX.inboxFormatTime(t.lastActive);
      return open(t, 'nxc-row' + (n ? ' needs' : '')) + '<i class="nxc-dot"></i>' + av(t, 44) +
        '<div class="nxc-b"><div class="nxc-n"><b>' + NX.esc(t.displayName || t.otherId) + '</b>' + (n ? '<em>' + NX.esc(t.tag || 'NEEDS REPLY') + '</em>' : '') + '</div><p>' + NX.esc(pv) + '</p></div><span class="nxc-time">' + NX.esc(tm) + (t.right2 ? '<small>' + NX.esc(t.right2) + '</small>' : '') + '</span>' + close;
    }).join('');
    return '<div class="nxc-lab">Recent</div><div class="nxc-rec">' + rec + '</div><div class="nxc-lab" style="margin-top:22px;">All customers</div><div class="nxc-tl">' + rows + '</div>';
  };
  /* price strings are free text → split into currency symbol + number so nothing is hard-coded */
  NX.priceParts = function (p) {
    var s = String(p == null ? '' : p).trim(), m = s.match(/^[^0-9.,\s]+/) || s.match(/[^0-9.,\s]+$/);
    return { sym: m ? m[0] : '', num: parseFloat(s.replace(/[^0-9.]/g, '')) || 0 };
  };
  /* Earnings tab. o = {items:[{sym,num,at?}], live:n, soldCount:n, days:7}
     Big figure = biggest currency; other currencies are listed underneath (never summed together). */
  NX.earningsHTML = function (o) {
    var sold = o.items || [], tot = {}, stock = {};
    sold.forEach(function (x) { tot[x.sym] = (tot[x.sym] || 0) + x.num; });
    (o.stockItems || []).forEach(function (x) { stock[x.sym] = (stock[x.sym] || 0) + x.num; });
    var top = function (m) { var k = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }); return k.length ? k[0] : '$'; };
    var sym = top(tot), fmt = function (k, n) { return k + Math.round(n).toLocaleString('en-US'); };
    var others = function (m, main) { var r = Object.keys(m).filter(function (k) { return k !== main && m[k] > 0; }).map(function (k) { return fmt(k, m[k]); }); return r.length ? '<div class="nxe-more">+ ' + r.join(' · ') + '</div>' : ''; };
    var ssym = top(stock);
    var days = o.days || 7, day = 86400000, t0 = new Date(); t0.setHours(0, 0, 0, 0); t0 = t0.getTime();
    var ser = []; for (var i = days - 1; i >= 0; i--) { var a = t0 - i * day, b = a + day; ser.push(sold.filter(function (x) { return x.sym === sym && x.at >= a && x.at < b; }).reduce(function (q, x) { return q + x.num; }, 0)); }
    var mx = Math.max.apply(null, ser.concat([1])), W = 300, H = 64, step = W / (ser.length - 1);
    var pts = ser.map(function (v, i) { return [Math.round(i * step * 10) / 10, Math.round((H - 6 - (v / mx) * (H - 14)) * 10) / 10]; });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
    var spark = '<svg class="nxe-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><defs><linearGradient id="nxeg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E3C48D" stop-opacity=".30"/><stop offset="1" stop-color="#E3C48D" stop-opacity="0"/></linearGradient></defs><path d="' + line + ' L' + W + ' ' + H + ' L0 ' + H + ' Z" fill="url(#nxeg)"/><path d="' + line + '" fill="none" stroke="#E3C48D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
    return '<div class="nxe-lab">Total earnings</div><div class="nxe-big">' + fmt(sym, tot[sym] || 0) + '</div><div class="nxe-sub">' + (o.soldCount || 0) + ' item' + (o.soldCount === 1 ? '' : 's') + ' sold</div>' + others(tot, sym) +
      '<div class="nxe-chart">' + spark + (ser.some(function (v) { return v > 0; }) ? '<div class="nxe-cap"><span>Last ' + days + ' days</span></div>' : '<div class="nxe-empty">No sales marked in the last ' + days + ' days</div>') + '</div>' +
      '<div class="nxe-grid"><div class="nxe-card"><div class="nxe-lab">Stock value</div><div class="nxe-v">' + fmt(ssym, stock[ssym] || 0) + '</div>' + others(stock, ssym) + '</div><div class="nxe-card"><div class="nxe-lab">Live items</div><div class="nxe-v">' + (o.live || 0) + '</div></div></div>';
  };

  /* ───────────── section router: marketplace and services define globals with the same names ───────────── */
  /* Which section is on screen? Decided by the page's own DOM (works in the SPA even when the URL does not change):
     services.html has #mb-publish-banner / #mb-panel-menu, marketplace never does. */
    NX.adsPanel = function (host, cfg) {
    if (!host) return;
    host.innerHTML = '<div style="background:linear-gradient(135deg,rgba(227,196,141,.16),rgba(227,196,141,0));border:1px solid rgba(227,196,141,.25);border-radius:16px;padding:16px;margin-bottom:14px;">' +
      '<div style="font-size:16px;font-weight:800;color:#fff;">' + cfg.title + '</div>' +
      '<div style="font-size:12.5px;color:#8a8a8a;margin-top:4px;line-height:1.5">' + cfg.text + '</div>' +
      '<div style="display:flex;gap:10px;margin-top:14px;"><button type="button" onclick="' + cfg.openJs + '(true)" style="flex:1;border:0;border-radius:12px;padding:13px;font-weight:800;font-size:14px;color:#1a1204;background:linear-gradient(100deg,#EFCF98 0%,#E3BC82 32%,#C99A5B 64%,#A06A33 100%)">Promote now</button>' +
      '<button type="button" onclick="' + cfg.openJs + '(false)" style="flex:1;border:1px solid #2a2a2a;border-radius:12px;padding:13px;font-weight:700;font-size:14px;color:#fff;background:#101010">Ads manager</button></div></div>' +
      '<div id="mb-ads-summary"></div>';
  };
  NX.adsSummary = async function (box, api, enqLabel) {
    if (!box) return;
    var grey = 'color:#8a8a8a;font-size:13px';
    box.innerHTML = '<div style="' + grey + ';padding:8px 2px">Loading…</div>';
    var n = 0;
    while (!api && n++ < 80) { await new Promise(function (r) { setTimeout(r, 150); }); api = window.svcAds; }
    if (!api) { box.innerHTML = '<div style="' + grey + '">Could not load Ads. Check your connection.</div>'; return; }
    try {
      var t = await api.summary(), u = api.usd;
      var ic = function (d) { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' + d + '</svg>'; };
      box.innerHTML = NX.statGrid([
        [ic('<path d="M3 12h4l3-8 4 16 3-8h4"/>'), 'mb-ad-s1', 'Live ads', t.live],
        [ic('<circle cx="12" cy="12" r="9"/>'), 'mb-ad-s2', 'Views', Math.round(t.impressions).toLocaleString()],
        [ic('<path d="M5 3l14 9-6 2-3 6z"/>'), 'mb-ad-s3', 'Clicks', Math.round(t.clicks).toLocaleString()],
        [ic('<path d="M21 15a3 3 0 0 1-3 3H8l-5 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3z"/>'), 'mb-ad-s4', enqLabel || 'Bookings & chats', t.enquiries],
        [ic('<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'), 'mb-ad-s5', 'Spent', u(t.spentCents)],
        [ic('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>'), 'mb-ad-s6', 'Ad credit', u(t.balanceCents)]
      ]);
    } catch (e) { box.innerHTML = '<div style="' + grey + '">' + (e && e.message ? e.message : 'Could not load') + '</div>'; }
  };
   NX.section = function () {
    try { var ev = window.event, ov = ev && ev.target && ev.target.closest ? ev.target.closest('#my-business-overlay, #inbox-overlay') : null; if (ov) return ov.hasAttribute('data-mk') ? 'mk' : 'svc'; } catch (e) {}
         var _pg = (location.pathname.split('/').pop() || '').toLowerCase(); if (/services/.test(_pg)) return 'svc'; if (/shop/.test(_pg)) return 'mk';
    if (document.getElementById('mb-publish-banner') || document.getElementById('mb-panel-menu') || document.getElementById('mb-bookings-banner')) return 'svc';
    if (document.querySelector('#my-business-overlay[data-mk]')) return 'mk';
    return /services/i.test((location.pathname.split('/').pop() || '') + location.hash) ? 'svc' : 'mk';
  };
  NX.registerSection = function (sec, impls) {
    NX._reg = NX._reg || { svc: {}, mk: {} }; Object.assign(NX._reg[sec], impls);
    Object.keys(impls).forEach(function (n) {
      var d = function () { var r = NX._reg[NX.section()], f = (r && r[n]) || NX._reg.svc[n] || NX._reg.mk[n]; return f && f.apply(this, arguments); };
      d.__nxDisp = 1; G[n] = d;
    });
  };
  NX.statCard = function (icon, idAttr, label, val) {
    return '<div class="nxs"><div class="nxs-r"><b id="' + idAttr + '">' + (val == null ? 0 : val) + '</b>' + String(icon).replace(/width="\d+"/, 'width="13"').replace(/height="\d+"/, 'height="13"') + '</div><span' + (arguments[4] ? ' id="' + arguments[4] + '"' : '') + '>' + label + '</span></div>';
  };
  /* 3×2 stat tiles · items: [icon, id, label, value?, labelId?] */
  NX.statGrid = function (items) {
    return '<div class="nxs-g">' + items.map(function (i) { return NX.statCard(i[0], i[1], i[2], i[3], i[4]); }).join('') + '</div>';
  };
  NX.svg = function (d) { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  NX.quickAction = function (onclick, d, label) { return '<button onclick="' + onclick + '"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>' + label + '</button>'; };
  NX.healthCard = function () {
    return '<div class="mb-glass-card" style="margin-top:22px;border-radius:16px;padding:16px;display:flex;align-items:center;gap:14px;"><div id="mb-health-ring" style="width:56px;height:56px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:conic-gradient(var(--np-green,#10b981) 0deg,rgba(255,255,255,0.1) 0deg);transition:background 0.4s ease;"><div style="width:44px;height:44px;border-radius:50%;background:#0a0a0a;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;color:#ffffff;" id="mb-health-score">0%</div></div><div style="flex:1;"><div style="font-size:13px;font-weight:800;color:#ffffff;">Profile Health</div><div style="font-size:11.5px;color:rgba(255,255,255,0.55);margin-top:2px;" id="mb-health-tip">Complete your setup to boost visibility</div></div></div>';
  };
  NX.setHealth = function (pct, tip) {
    var r = document.getElementById('mb-health-ring'), s = document.getElementById('mb-health-score'), t = document.getElementById('mb-health-tip');
    if (r) r.style.background = 'conic-gradient(var(--np-green,#10b981) ' + (pct * 3.6) + 'deg,rgba(255,255,255,0.1) 0deg)';
    if (s) s.textContent = pct + '%'; if (t && tip) t.textContent = tip;
  };
  NX.checkItem = function (done, title, sub, onclick) {
    return '<div class="mb-glass-card mb-check-card"' + (onclick ? ' onclick="' + onclick + '" style="cursor:pointer"' : '') + '><div style="width:22px;height:22px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:' + (done ? '#10b981' : 'transparent') + ';border:2px solid ' + (done ? '#10b981' : 'rgba(255,255,255,0.25)') + ';color:#fff;font-size:12px;">' + (done ? '✓' : '') + '</div><div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:700;color:#fff;">' + title + '</div><div style="font-size:11.5px;color:rgba(255,255,255,0.55);margin-top:2px;">' + sub + '</div></div></div>';
  };
  NX.trendSVG = function (svgEl, labelsEl, series, labels, series2) {   // "Last 7 Days" chart: white line (+ optional grey line)
    var w = 300, h = 110, max = Math.max.apply(null, series.concat(series2 || [], [1]));
    function pts(a) { return a.map(function (v, i) { return [i * (w / (a.length - 1)), h - 10 - (v / max) * (h - 24)]; }); }
    function draw(a, col) { var p = pts(a); return '<polyline fill="none" stroke="' + col + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="' + p.map(function (q) { return q.join(','); }).join(' ') + '"/>' + p.map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="3" fill="' + col + '"/>'; }).join(''); }
    svgEl.innerHTML = (series2 ? draw(series2, '#838383') : '') + draw(series, '#ffffff');
    labelsEl.innerHTML = labels.map(function (l) { return '<span>' + l + '</span>'; }).join('');
  };
  /* profile pictures for .nx-av[data-av-un] (hosts that already have their own filler may skip this) */
  NX.fillAvatars = async function (root, getUserDoc) {
    var els = (root || document).querySelectorAll('.nx-av[data-av-un]:not([data-av-done])');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        el.setAttribute('data-av-done', '1'); var un = el.getAttribute('data-av-un'); if (!un) return;
        Promise.resolve(getUserDoc(un)).then(function (url) { if (url) { var im = el.querySelector('img'); if (im) im.src = url; } }).catch(function () {});
      })(els[i]);
    }
  };
})(window);
