/* chat-market.js — marketplace layer for chat-interior.html (additive; chat-interior.js is NOT modified).
   Active only when the page URL carries ?market=1 :
     chat-interior.html?with=<other user>&market=1&vendor=<seller username>[&product=<id>]
   1. flags the room (personalChats/{room}.source = 'market') so Business Chat can list it under Buying / Selling
   2. buyer only: vendor-product header — the normal chat header shows for HEADER_MS, then it hides and the
      seller's product cards slide across ONCE (no loop), then the header comes back. 1–2 cards: they slide in,
      rest in the middle for HOLD_FEW ms, then slide out. Tapping a card puts a question about it in the typing bar. */
(function () {
  'use strict';
  if (window.__nxMarketLoaded) return; window.__nxMarketLoaded = true;
  var HEADER_MS = 20000, HOLD_FEW = 6000, MAX_CARDS = 20;
  var timers = [], builtFor = '', strip = null, anim = null;

  function me() { return localStorage.getItem('nexus_user_session') || ''; }
  function dbgLog(t) { try { if (!(/[?&]dbg=1/.test(location.search) || localStorage.getItem('nx_dbg') === '1')) return; var el = document.getElementById('nxMktDbg'); if (!el) { el = document.createElement('div'); el.id = 'nxMktDbg'; el.style.cssText = 'position:fixed;left:6px;right:6px;bottom:90px;z-index:99999;background:rgba(0,0,0,.85);color:#9f9;font:11px monospace;padding:6px;border-radius:8px;pointer-events:none;white-space:pre-wrap'; (document.body || document.documentElement).appendChild(el); } el.textContent += Math.round(performance.now()) + 'ms ' + t + '\n'; } catch (e) {} }
  function qp() { return new URLSearchParams(location.search); }
  function db() { try { return firebase.firestore(); } catch (e) { return null; } }

  var st = document.createElement('style'); st.id = 'nxMktCss';
  st.textContent =
    /* sizes copied 1:1 from the old vendor chat (.slim-slider 104px, .slide-card 128x78 r14, gold border, .tag 9.5px) */
    '#nxMktStrip{position:fixed;top:0;left:0;right:0;height:104px;background:transparent;overflow:hidden;pointer-events:none}' +
    '#nxMktTrack{position:absolute;top:0;left:0;height:100%;display:flex;width:max-content;align-items:center;padding:6px 4px 0;will-change:transform}' +
    '.nxm-card{width:128px;height:78px;margin:0 7px;border-radius:14px;overflow:hidden;flex-shrink:0;border:1px solid rgba(212,175,55,0.45);background:#1a1a1a;cursor:pointer;position:relative;pointer-events:auto;box-shadow:0 3px 10px rgba(0,0,0,0.35);transition:transform .15s ease}' +
    '.nxm-card:active{transform:scale(.95)}' +
    '.nxm-card img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.nxm-card b{position:absolute;bottom:0;left:0;right:0;padding:3px 7px;background:linear-gradient(to top,rgba(0,0,0,0.65),transparent);color:#F5E6C8;font-size:9.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}';
  document.head.appendChild(st);



  /* 0 — separate BUSINESS room. Personal chat keeps  a__b ;  marketplace chat uses  a~biz~b  (no "__", so chats.js
     never lists it as a personal chat). chat-interior.js is untouched: we swap getChatRoomId and start its init ourselves
     (chat-interior.html holds its own native init back for market=1 pages — see the readyState line there). */
  var MARKET = qp().get('market') === '1';
  dbgLog('chat-market.js started');
  function bizRoom(a, b) { return [a, b].sort().join('~biz~'); }
  if (MARKET) {
    /* photo bubbles sent by the bot / product tags: the caption must never be wider than the 230px photo, otherwise the bubble shows an empty dark strip on the right */
    (function () { var st = document.createElement('style'); st.textContent = '.media-wrap + .media-caption{box-sizing:border-box;width:230px;max-width:100%}'; (document.head || document.documentElement).appendChild(st); })();
    /* camera / gallery editor (crop, draw, text…) has its own back handling; tell the page router so it never navigates away while it is open */
    (function () {
      var NO = window.NexusOverlay = window.NexusOverlay || {}; if (NO.__nxMktCap) return; NO.__nxMktCap = true; var prev = NO.isOpen;
      NO.isOpen = function () { var c = document.getElementById('captionOverlay'); if (c && c.classList.contains('show')) return true; return typeof prev === 'function' ? prev.apply(NO, arguments) : false; };
    })();
    if (window.__nxMktTrapped) { try { delete document.readyState; } catch (e) {} }   // fallback mode only
    /* business room ONLY for the person this market chat is with; forwarding to anyone else must go to their normal a__b room */
    window.getChatRoomId = function (a, b) {
      var w = qp().get('with');
      return qp().get('market') === '1' && (a === w || b === w) ? bizRoom(a, b) : [a, b].sort().join('__');
    };
    /* Marketplace chats are NOT end-to-end encrypted (same as Alibaba / Amazon / eBay): new messages and media are stored readable so Trust & Safety can review a reported conversation.
       Older encrypted messages still open normally (the key code stays), only sending changes. */
    window.encryptForPeer = async function () { return null; };
    window.encryptFileForUpload = async function (file) { return { file: file, iv: null, mimeType: file.type, encrypted: false }; };
    setInterval(function () {
      var n = document.querySelector('.e2e-notice'); if (n && !n.__nxm) { n.__nxm = 1; n.innerHTML = '<i class="fa-solid fa-shield-halved"></i> Messages in this chat may be reviewed by Oryzon to keep buyers and sellers safe. Never share passwords or pay outside Oryzon.'; }
      var r = document.querySelector('.ci-row[onclick="openReportSheet()"] span'); if (r && r.textContent.trim() === 'Report') r.textContent = 'Report this chat';
    }, 700);
    var __want = bizRoom(me(), qp().get('with') || '');
    setTimeout(function () { dbgLog('room=' + (typeof chatRoomId === 'string' ? chatRoomId : '?')); }, 1500);
    if (!window.__nxMktBooted) { window.__nxMktBooted = true; try { if (typeof NexusChatInterior_init === 'function') NexusChatInterior_init(); } catch (e) { console.error(e); } }
    else if (window.__nxMktTrapped) {   // the page started its own init before this file arrived (slow network) → it opened the PERSONAL room: restart it on the business room
      try { if (typeof chatRoomId === 'string' && chatRoomId !== __want && typeof NexusChatInterior_init === 'function') NexusChatInterior_init(); } catch (e) { console.error(e); }
    }
  }

  /* buyer: keep the header hidden from the very first paint — the seller's pictures come first (released when they start, or when there are none) */
  var GO = !(qp().get('embed') === '1'), goQ = [];   // inside the shop overlay the pictures wait for the welcome splash to finish
  window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.nxMkChat === 'go' && !GO) { GO = true; goQ.splice(0).forEach(function (f) { f(); }); } });
  setTimeout(function () { if (!GO) { GO = true; goQ.splice(0).forEach(function (f) { f(); }); } }, 5200);
  var HOLDCLS = 'nx-mkt-hold';
  function releaseHold() { document.documentElement.classList.remove(HOLDCLS); }
  if (MARKET && me() && (qp().get('vendor') || qp().get('with')) && me() !== (qp().get('vendor') || qp().get('with'))) {
    var hs = document.createElement('style'); hs.textContent = 'html.' + HOLDCLS + ' #chat-header-bar{visibility:hidden!important}'; document.head.appendChild(hs);
    if (qp().get('embed') !== '1') { document.documentElement.classList.add(HOLDCLS); setTimeout(releaseHold, 4000); }   // inside the shop overlay the header is never held back
  }

  /* embed mode: chat-interior runs inside the shop's overlay (iframe). No footer, back closes the overlay. */
  var EMBED = qp().get('embed') === '1';
  if (EMBED) {
    document.documentElement.classList.add('nx-embed');
    var es = document.createElement('style');
    es.textContent = 'html.nx-embed #footer-placeholder,html.nx-embed #footerCapsule,html.nx-embed .hud-footer-capsule,html.nx-embed .bottom-nav,html.nx-embed footer:not(#chat-header-bar):not(#selectionActionBar),html.nx-embed [id*="footer" i],html.nx-embed [class*="footer-capsule" i]{display:none!important}';
    document.head.appendChild(es);
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#chat-header-bar .back-trigger');
      if (!b) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      try { parent.postMessage({ nxMkChat: 'close' }, location.origin); } catch (x) {}
    }, true);
  }

  function clear() {
    timers.forEach(clearTimeout); timers = [];
    if (anim) { try { anim.cancel(); } catch (e) {} anim = null; }
    if (strip) { strip.remove(); strip = null; }
    var h = document.getElementById('chat-header-bar'); if (h) h.style.visibility = '';
  }

  /* 1 — flag the room (retries until chat-interior has created it) */
  function markRoom(p, key) {
    var u = me(), peer = p.get('with'), vendor = p.get('vendor') || peer; if (!u || !peer) return;
    var room = bizRoom(u, peer);
    var data = { source: 'market', marketVendor: vendor, marketBuyer: vendor === u ? peer : u };
    if (p.get('product')) data.marketProductId = p.get('product');
    /* when chat-market-pre redirects a__b to the business room, this cleanup would erase the market flags, so skip it */
    if (!window.__nxMktRedirect) try { var pr = db().collection('personalChats').doc([u, peer].sort().join('__')); pr.get().then(function (x) { if (x.exists && x.data().source === 'market') { var FV = firebase.firestore.FieldValue; pr.set({ source: FV.delete(), marketVendor: FV.delete(), marketBuyer: FV.delete(), marketProductId: FV.delete() }, { merge: true }); } }).catch(function () {}); } catch (e) {}
    var tries = 0;
    (function go() {
      if (builtFor !== key) return;
      var d = db(); tries++;
      if (!d) { if (tries < 10) timers.push(setTimeout(go, 1500)); return; }
      d.collection('personalChats').doc(room).set(data, { merge: true }).catch(function () { if (tries < 8) timers.push(setTimeout(go, 1500)); });
    })();
  }

  /* 2 — everything the seller has in "My Business" + the marketplace listings, read live.
     Sources (same ones the storefront / My Business use):
       Firestore  products   (matched on every seller-field the storefront matches on)
       RTDB       providers/<seller>   (profile + categories → items, written by My Business) */
  var RTDB = 'https://oryzon-50ea4-default-rtdb.firebaseio.com', know = null, knowFor = '', knowAt = 0, knowBusy = null;
  function priceTxt(p, cur) {
    if (p == null || p === '') return 'price on request';
    if (typeof p === 'number') return (cur ? cur + ' ' : '') + p.toLocaleString('en-US');
    return String(p);
  }
  function rtdbGet(path) {
    function go(tok) { return fetch(RTDB + path + '.json' + (tok ? '?auth=' + encodeURIComponent(tok) : '')).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); }); }
    var u = null; try { u = firebase.auth().currentUser; } catch (e) {}
    return (u ? u.getIdToken().catch(function () { return ''; }) : Promise.resolve('')).then(function (t) { return go(t).catch(function () { return t ? go('') : null; }); }).catch(function () { return null; });
  }
  var SKIP = /^(id|image|img|imageurl|images|gallery|photo|photos|media|thumbnail|name|title|price|category|status|location|description|desc|vendorid|sellerusername|seller|sellerid|vendorusername|ownerusername|username|vendor|createdat|updatedat|timestamp|views|likes|isvideo|video|videourl|uid|token|fcm)$/i;
  function flat(v) { if (v == null || v === '') return ''; if (typeof v === 'object') { try { if (typeof v.toMillis === 'function') return ''; v = JSON.stringify(v); } catch (e) { return ''; } } return String(v).replace(/\s+/g, ' ').slice(0, 300); }
  function extraFields(x) { var o = ''; Object.keys(x).forEach(function (k) { if (SKIP.test(k)) return; var t = flat(x[k]); if (t && !/^https?:\/\//i.test(t)) o += ' | ' + k + ': ' + t; }); return o; }
  function pickImg(x) {
    var c = [x.image, x.img, x.imageUrl, x.imageURL, x.thumbnail, x.photo, x.mediaUrl, x.images && x.images[0], x.gallery && x.gallery[0], x.photos && x.photos[0], x.media && x.media[0]];
    for (var i = 0; i < c.length; i++) { var v = c[i]; if (v && typeof v === 'object') v = v.url || v.src || v.downloadURL || ''; if (typeof v === 'string' && v) return v; }
    return '';
  }
  function loadKnowledge(vendor, productId, maxAge) {
    if (know && knowFor === vendor && Date.now() - knowAt < (maxAge == null ? 60000 : maxAge)) return Promise.resolve(know);
    if (knowBusy && knowFor === vendor) return knowBusy;
    var d = db(); if (!d) return Promise.resolve({ cards: [], catalogue: '', prov: null });
    var fields = ['vendorId', 'sellerUsername', 'seller', 'sellerId', 'vendorUsername', 'ownerUsername', 'username', 'vendor'], seen = {};
    var fsP = Promise.all(fields.map(function (f) {
      return d.collection('products').where(f, '==', vendor).get().then(function (sn) { sn.forEach(function (doc) { seen[doc.id] = Object.assign({ id: doc.id }, doc.data()); }); }).catch(function (e) { dbgLog('query ' + f + ' failed: ' + (e && (e.code || e.message))); });
    }));
    knowFor = vendor;
    knowBusy = Promise.all([fsP, Promise.resolve(null)])   /* marketplace bot = marketplace listings only (providers/* is the SERVICES business: food etc.) */.then(function (r) {
      var prov = r[1] || null, cur = prov && prov.currency || '', lines = [], cards = [], cats = {};
      Object.keys(seen).forEach(function (k) {
        var x = seen[k], img = pickImg(x);
        var sold = /sold/i.test(String(x.status || ''));
        if (img && !sold && !x.isVideo && !/\.mp4(\?|$)/i.test(img)) cards.push({ id: x.id, img: img, name: x.name || x.title || 'Product', price: x.price, desc: x.description || x.desc || '' });
        if (x.category) cats[x.category] = 1;
        lines.push('- ' + (x.name || x.title || 'Product') + ' | ' + priceTxt(x.price) + (x.category ? ' | ' + x.category : '') + ' | ' + (sold ? 'SOLD OUT' : 'available') + (x.location ? ' | ' + x.location : '') + (x.description || x.desc ? ' | ' + String(x.description || x.desc).replace(/\s+/g, ' ').slice(0, 400) : '') + extraFields(x));
      });
      var catObj = prov && prov.categories || {};
      Object.keys(catObj).forEach(function (ck) {
        cats[ck] = 1; var items = catObj[ck] && catObj[ck].items || {};
        Object.keys(items).forEach(function (ik) {
          var it = items[ik] || {}, pr = it.pricingType === 'tiers' && it.tiers ? it.tiers.map(function (t) { return t.name + ': ' + priceTxt(t.price, cur) + (t.delivery ? ' (' + t.delivery + ')' : ''); }).join('; ') : priceTxt(it.price, cur);
          lines.push('- ' + (it.name || 'Item') + ' | ' + pr + ' | ' + (it.category || ck) + ' | available' + (it.desc ? ' | ' + String(it.desc).replace(/\s+/g, ' ').slice(0, 220) : ''));
        });
      });
      cards.sort(function (a, b) { return (b.id === productId) - (a.id === productId); });   // the product you came from first
      dbgLog('vendor=' + vendor + ' products=' + Object.keys(seen).length + ' cards=' + cards.length); know = { cards: cards, prov: prov, categories: Object.keys(cats), catalogue: lines.join('\n') }; knowAt = Date.now(); knowBusy = null; return know;
    }).catch(function () { knowBusy = null; return { cards: [], catalogue: '', prov: null, categories: [] }; });
    return knowBusy;
  }
  function loadCards(vendor, productId) { return loadKnowledge(vendor, productId).then(function (k) { return k.cards; }); }

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* tapping a product card tags the product (photo + name + price) above the typing bar; it is sent as a photo message together with the text */
  var tagged = null;
  function hideTag() { tagged = null; var b = document.getElementById('nxMktTag'); if (b) b.remove(); }
  function showTag(c) {
    var ref = document.getElementById('replyPreviewBar'); if (!ref || !ref.parentNode) return;
    tagged = c; var b = document.getElementById('nxMktTag');
    if (!b) { b = document.createElement('div'); b.id = 'nxMktTag'; b.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px 10px;margin:0 0 6px;background:rgba(255,255,255,.07);border-left:3px solid #E3C48D;border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif'; ref.parentNode.insertBefore(b, ref); }
    b.innerHTML = '<img src="' + esc(c.img) + '" alt="" style="width:42px;height:42px;border-radius:8px;object-fit:cover;flex:0 0 auto"><div style="flex:1;min-width:0"><div style="color:#fff;font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(c.name) + '</div><div style="color:#E3C48D;font-size:11.5px;margin-top:2px">' + '</div></div><div id="nxMktTagX" style="color:#999;font-size:20px;line-height:1;padding:4px 6px;cursor:pointer">&times;</div>';
    b.querySelector('#nxMktTagX').onclick = hideTag;
  }
  function flushTag() {
    var i = document.getElementById('msgInput'); if (!tagged || !i || !i.value.trim()) return;
    var c = tagged, u = me(), peer = qp().get('with'); hideTag();
    try { db().collection('personalChats').doc(bizRoom(u, peer)).collection('messages').add({ senderId: u, receiverId: peer, timestamp: Date.now(), type: 'image', mediaUrl: c.img, mimeType: 'image/jpeg', caption: 'Tell me more about ' + c.name }); } catch (e) {}
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#sendBtn')) flushTag(); }, true);
  document.addEventListener('keypress', function (e) { if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.id === 'msgInput') flushTag(); }, true);

  /* typing bar: grow only once the first line is really full (the page's own resize made it jump a line early) */
  function guardSend() {
    if (window.__nxSendGuard || typeof window.confirmCaptionSend !== 'function') return; window.__nxSendGuard = 1;
    var orig = window.confirmCaptionSend, busy = 0;
    window.confirmCaptionSend = function () {
      if (busy && Date.now() - busy < 3000) return;              // a second trigger for the same photo is ignored
      busy = Date.now();
      return orig.apply(this, arguments);
    };
  }
  function wireInput() {
    guardSend();
    var el = document.getElementById('msgInput'); if (!el || el.__nxFit) return; el.__nxFit = 1;
    function fit() {
      var co = document.getElementById('captionOverlay'); if (co && co.classList.contains('show')) return;   // caption screen: the page's own sizing (no extra reflow = no shaking)
      /* height = exactly the text's lines (no spare space under the last line); grows line by line, capped at 120px */
      el.style.height = '';
      if (!el.value) return;
      var cs = getComputedStyle(el), bs = cs.boxSizing === 'border-box', pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0), bd = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      var need = el.scrollHeight - pad + (bs ? pad + bd : 0);          // scrollHeight includes padding, not border
      var base = el.clientHeight - pad + (bs ? pad + bd : 0);
      if (el.scrollHeight > el.clientHeight + 1) el.style.height = Math.min(Math.ceil(need), 120) + 'px';
    }
    el.addEventListener('input', fit); el.addEventListener('focus', fit);
  }

  /* card tap = exactly like picking a photo from the gallery: the caption-preview screen opens with the product photo, caption "Tell me more about <name>" */
  function tapCard(c, i) {
    var cap = 'Tell me more about ' + c.name;
    function chip() { showTag(c); i.value = cap; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); }
    if (typeof window.openCaptionModal !== 'function' || !c.img || document.getElementById('captionOverlay') && document.getElementById('captionOverlay').classList.contains('show')) return chip();
    fetch(c.img, { mode: 'cors' }).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
      if (!/^image\//.test(b.type)) throw 0;
      var f = new File([b], 'product.jpg', { type: b.type || 'image/jpeg' });
      window.openCaptionModal(f, 'image');
      hideTag(); clear(); if (lastList && builtFor) schedule(lastList, builtFor, 3000);   // cards pause while the caption screen is open
      setTimeout(function () { var m = document.getElementById('msgInput'); if (m) { m.value = cap; try { if (typeof window.autoExpand === 'function') window.autoExpand(m); } catch (e) {} try { m.setSelectionRange(cap.length, cap.length); } catch (e) {} } }, 120);
    }).catch(chip);
  }

  function runPass(list, key) {
    var h = document.getElementById('chat-header-bar'), host = document.getElementById('page-content') || document.body;
    if (!h || builtFor !== key) return;
    var z = parseInt(getComputedStyle(h).zIndex, 10); z = (isNaN(z) ? 100 : z) + 1;
    strip = document.createElement('div'); strip.id = 'nxMktStrip'; strip.style.cssText = 'z-index:' + z;
    var track = document.createElement('div'); track.id = 'nxMktTrack';
    track.innerHTML = list.map(function (c, i) { return '<div class="nxm-card" data-i="' + i + '"><img src="' + esc(c.img) + '" alt=""><b>' + esc(c.name) + '</b></div>'; }).join('');
    strip.appendChild(track); host.appendChild(strip);
    strip.addEventListener('click', function (e) {
      var el = e.target.closest && e.target.closest('.nxm-card'); if (!el) return; var c = list[+el.dataset.i], i = document.getElementById('msgInput'); if (!c || !i) return;
      tapCard(c, i);
    });
    h.style.visibility = 'hidden'; releaseHold();
    var vw = strip.clientWidth, W = track.scrollWidth, few = list.length <= 2, a;
    if (few) {
      var mid = Math.max(0, (vw - W) / 2), total = 700 + HOLD_FEW + 700;
      a = track.animate([{ transform: 'translateX(' + vw + 'px)', easing: 'ease-out' }, { transform: 'translateX(' + mid + 'px)', offset: 700 / total }, { transform: 'translateX(' + mid + 'px)', offset: (700 + HOLD_FEW) / total, easing: 'ease-in' }, { transform: 'translateX(' + (-W) + 'px)' }], { duration: total, fill: 'forwards' });
    } else {
      a = track.animate([{ transform: 'translateX(' + vw + 'px)' }, { transform: 'translateX(' + (-W) + 'px)' }], { duration: ((vw + W) / Math.max(18, Math.min(34, W / 40))) * 1000, easing: 'linear', fill: 'forwards' });
    }
    anim = a;
    a.onfinish = function () { clear(); schedule(list, key); };   // header is back; the next pass comes after HEADER_MS
  }

  function schedule(list, key, ms) {
    timers.push(setTimeout(function () {
      if (builtFor !== key) return;
      var co = document.getElementById('captionOverlay'); if (co && co.classList.contains('show')) { schedule(list, key, 3000); return; }   // wait until the caption screen is closed
      runPass(list, key);
    }, ms == null ? HEADER_MS : ms));
  }

  var lastList = null;
  /* the shop keeps this page alive (hidden) between visits: on every re-open the header shows, then the cards come after HEADER_MS again */
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.nxMkHide) { clear(); }
    else if (e.data.nxMkShow && lastList && builtFor) { clear(); releaseHold(); schedule(lastList, builtFor, 7000); }   // re-entry: header first, pictures follow after ~7 s
  });

  function start(p, key) {
    botStart(p, function () { markRoom(p, key); });   // flag the room only once it really has a message
    var u = me(), vendor = p.get('vendor') || p.get('with');
    if (!u || !vendor || u === vendor) return;                 // only the buyer sees the seller's product cards
    var h = document.getElementById('chat-header-bar'), shown = false;
    releaseHold();                                             // header is visible straight away; the product pictures come after HEADER_MS
    function showHeader() { releaseHold(); if (!strip && h) h.style.visibility = ''; }
    var late = setTimeout(function () { if (GO || EMBED) showHeader(); }, 2500); timers.push(late);   // slow network: never leave the top empty
    loadCards(vendor, p.get('product')).then(function (list) {
      clearTimeout(late); if (builtFor !== key) return;
      if (!list.length) showHeader();                               // no pictures → the header stays, always
      else { lastList = list; showHeader(); schedule(list, key); }                    // header first; pictures slide in after HEADER_MS, then every HEADER_MS
    }).catch(function () { clearTimeout(late); showHeader(); });
  }


  /* 3 — vendor AI bot inside the market room (same behaviour as the old vendor chat).
     Runs on the BUYER's page: a buyer text → bot answers as the seller, unless the seller has taken over (room.botActive=false).
     Seller page: any manual seller message pauses the bot + saves a learning example; a pill toggles the bot. */
  var BOT_URL = 'https://oryzon-backend-ed1q.onrender.com/api/market-bot';
  var bot = { room: '', unsub: null, runsub: null, docs: {}, seen: {}, ready: false, active: true, busy: false, again: false, u: '', vendor: '', buyer: '', seller: false, pill: null };

  function botStop() {
    if (bot.unsub) { try { bot.unsub(); } catch (e) {} bot.unsub = null; }
    if (bot.runsub) { try { bot.runsub(); } catch (e) {} bot.runsub = null; }
    if (bot.pill) { bot.pill.remove(); bot.pill = null; }
    bot.marked = false; bot.docs = {}; bot.seen = {}; bot.ready = false; bot.busy = false; bot.again = false; bot.room = '';
  }
  function roomRef() { return db().collection('personalChats').doc(bot.room); }
  function paintPill() {
    if (!bot.seller) return;
    if (!bot.pill) {
      var h = document.getElementById('chat-header-bar'), host = document.getElementById('page-content') || document.body;
      if (!h) return;
      var b = document.createElement('button'); b.id = 'nxMktBot'; b.type = 'button';
      b.style.cssText = 'position:fixed;right:10px;top:' + ((h.offsetHeight || 64) + 6) + 'px;z-index:90;display:flex;align-items:center;gap:6px;background:#0f0f0f;border:1px solid #262626;color:#fff;border-radius:999px;padding:5px 11px;font:600 11.5px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;cursor:pointer';
      b.onclick = function () { roomRef().set({ botActive: !bot.active }, { merge: true }); };
      host.appendChild(b); bot.pill = b;
    }
    bot.pill.innerHTML = '<span style="width:8px;height:8px;border-radius:50%;background:' + (bot.active ? '#3ddc84' : '#777') + '"></span>AI assistant: ' + (bot.active ? 'On' : 'Paused');
  }

  /* buyer photo message → text the (text-only) model can use: it knows a photo was attached, plus the caption */
  function bText(m) {
    if (!m || m.encrypted) return '';
    if (m.text && !m.type) return m.text;
    if (m.type === 'image' && m.senderId === bot.buyer && !m.bot) return '[The customer attached a photo' + (m.caption ? ' with the caption: "' + m.caption + '"' : '') + '. You cannot view photos; if it is about one of our products, answer from the catalogue by name, otherwise politely ask them to describe what they need.]';
    return '';
  }
  /* the reply is generated and written by the server (server.js → /api/market-bot) */
  function askServer(vendor, msgId, n) {
    var user = null; try { user = firebase.auth().currentUser; } catch (e) {}
    if (!user) return Promise.resolve();
    return db().waitForPendingWrites().then(function () { return user.getIdToken(); }).then(function (t) {
      return fetch(BOT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + t }, body: JSON.stringify({ vendor: vendor, msgId: msgId, path: location.pathname }) });
    }).then(function (r) {
      if (r.status === 404 && n < 6) return new Promise(function (ok) { setTimeout(ok, 700); }).then(function () { return askServer(vendor, msgId, n + 1); });
      if (!r.ok) console.error('Market AI failed:', r.status);
    });
  }
  function onBuyerText(id) {
    if (!bot.active) return;
    if (bot.busy) { bot.again = id; return; }
    bot.busy = true; bot.again = false;
    askServer(bot.vendor, id, 0).catch(function (e) { console.error('Market AI failed:', e && e.message); })
      .then(function () { bot.busy = false; var next = bot.again; bot.again = false; if (next) onBuyerText(next); });
  }
  function lastBuyerText() {
    var a = Object.keys(bot.docs).map(function (k) { return bot.docs[k]; }).filter(function (m) { return m.senderId === bot.buyer && bText(m); }).sort(function (x, y) { return y.timestamp - x.timestamp; });
    return a.length ? bText(a[0]) : '';
  }

  function onSellerMsg(m) {
    if (m.bot) return;
    roomRef().set({ botActive: false }, { merge: true });                 // vendor took over → bot stays silent
    if (m.text && !m.encrypted && !m.type) {
      var prev = lastBuyerText();
      if (prev) db().collection('vendors').doc(bot.vendor).collection('learningExamples').add({ customerMsg: prev, vendorReply: m.text, time: Date.now() }).catch(function () {});
    }
  }

  function botStart(p, onFirstMsg) {
    var u = me(), peer = p.get('with'), vendor = p.get('vendor') || peer, d = db();
    if (!d || !u || !peer || !vendor) return;
    botStop();
    bot.u = u; bot.vendor = vendor; bot.seller = vendor === u; bot.buyer = bot.seller ? peer : u; bot.room = bizRoom(u, peer);
    bot.runsub = roomRef().onSnapshot(function (s) { var x = s.data() || {}; bot.active = x.botActive !== false; paintPill(); }, function () {});
    bot.unsub = roomRef().collection('messages').orderBy('timestamp', 'desc').limit(30).onSnapshot(function (sn) {
      sn.forEach(function (doc) { bot.docs[doc.id] = doc.data(); });
      if (!bot.gotFirst) { bot.gotFirst = 1; dbgLog('messages loaded (' + sn.size + ')'); }
      if (sn.size && onFirstMsg && !bot.marked) { bot.marked = true; onFirstMsg(); }
      if (!bot.ready) { sn.forEach(function (doc) { bot.seen[doc.id] = 1; }); bot.ready = true; return; }
      sn.docChanges().forEach(function (ch) {
        if (ch.type !== 'added' || bot.seen[ch.doc.id]) return; bot.seen[ch.doc.id] = 1;
        var m = ch.doc.data();
         if (m.senderId === u && !m.bot) roomRef().set({ lastSenderId: u, source: 'market', marketVendor: bot.vendor, marketBuyer: bot.buyer }, { merge: true }).catch(function (e) { console.error('mk mark:', e.code, e.message); });
        if (bot.seller) { if (m.senderId === u) onSellerMsg(m); }
        else if (m.senderId === u && !m.bot && bText(m)) onBuyerText(ch.doc.id);
      });
    }, function () {});
  }

  /* Report (marketplace chat inside the shop): opens the shop's consent-based report sheet with the last 5 messages.
     The messages are read from this device (already decrypted for the reporter) — nothing is sent unless the user ticks the consent box. */
  function last5() {
    var out = [];
    try {
      var docs = (typeof latestMsgSnapshot !== 'undefined' && latestMsgSnapshot && latestMsgSnapshot.docs) || [], mine = me();
      docs.forEach(function (doc) {
        var d = doc.data(); if (typeof myClearedAt !== 'undefined' && myClearedAt && d.timestamp && d.timestamp < myClearedAt) return;
        var t = d.encrypted ? (typeof decryptedCache !== 'undefined' && decryptedCache[doc.id] && decryptedCache[doc.id].text) : (d.text || d.caption || '');
        if (!t || /^🔒/.test(t)) return;
        out.push({ from: d.senderId === mine ? 'me' : 'them', text: String(t).slice(0, 1000), ts: typeof nxTsMs === 'function' ? nxTsMs(d.timestamp) : (d.timestamp || 0) });
      });
    } catch (e) {}
    return out.slice(-5);
  }
  function hookReport() {
    if (!MARKET || !EMBED || typeof window.openReportSheet !== 'function' || window.openReportSheet.__nxMkr) return;
    var orig = window.openReportSheet;
    window.openReportSheet = function () {
      var par = null; try { if (parent !== window && parent.mkReportChat) par = parent; } catch (e) {}
      if (!par) return orig.apply(this, arguments);
      par.mkReportChat({ target: qp().get('with') || '', productId: qp().get('product') || '', messages: last5() });
    };
    window.openReportSheet.__nxMkr = 1;
  }
  setInterval(hookReport, 800);

  /* chat-interior is a SPA page: watch the URL / header instead of relying on a load event */
  setInterval(function () {
    var p = qp(), key = location.pathname.split('/').pop() + location.search, hdr = document.getElementById('chat-header-bar');
    if (!hdr || p.get('market') !== '1') { if (builtFor) { clear(); botStop(); builtFor = ''; } return; }
    wireInput();
    if (builtFor === key) return;
    clear(); botStop(); hideTag(); builtFor = key; start(p, key);
  }, 600);
})();

/* Immersive photo/video viewer: in the marketplace chat the viewer must not request browser fullscreen (the fullscreen
   transition is what made the photo "shake" on entering/leaving). Same approach as the group viewer: no fullscreen, plain overlay. */
(function () {
  try {
    var q = new URLSearchParams(location.search); if (q.get('market') !== '1') return;
    var orig = Element.prototype.requestFullscreen;
    if (!orig) return;
    Element.prototype.requestFullscreen = function () {
      if (this && this.id === 'mediaViewer') return Promise.resolve();
      return orig.apply(this, arguments);
    };
  } catch (e) {}
})();
