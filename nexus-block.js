/* nexus-block.js — ONE shared place for Block / Unblock (feed, comments, stories, profile).
   Data: users/{me}.blocked AND users/{me}.blockedUsers (older screens used different names; both are kept in step).
   Hidden = people I blocked + people who blocked me. */
(function () {
  'use strict';
  if (window.NexusBlock) return;
  var mine = new Set(), theirs = { blocked: new Set(), blockedUsers: new Set() }, unsubs = [], forUser = '';

  function me() { try { return localStorage.getItem('nexus_user_session') || ''; } catch (e) { return ''; } }
  function db() { return firebase.firestore(); }
  function FV() { return firebase.firestore.FieldValue; }
  function key() { return 'nx_block_' + me(); }
  function byMe() { var s = new Set(theirs.blocked); theirs.blockedUsers.forEach(function (u) { s.add(u); }); return s; }
  function list() { var s = byMe(); mine.forEach(function (u) { s.add(u); }); return Array.from(s); }
  function isMine(u) { return mine.has(u); }
  function hidden(u) { return !!u && u !== me() && (mine.has(u) || theirs.blocked.has(u) || theirs.blockedUsers.has(u)); }

  function changed() {
    try { localStorage.setItem(key(), JSON.stringify({ m: Array.from(mine), b: Array.from(byMe()) })); } catch (e) {}
    window.dispatchEvent(new CustomEvent('nexus-block-change'));
  }
  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(key()) || 'null');
      if (c) { mine = new Set(c.m || []); theirs.blocked = new Set(c.b || []); }
    } catch (e) {}
  }
  function listen() {
    var u = me();
    if (!u || u === forUser || !window.firebase || !firebase.apps.length || !firebase.auth().currentUser) return;
    unsubs.forEach(function (f) { f(); }); unsubs = []; forUser = u;
    var err = function (e) { console.warn('block:', e.code || e.message); };
    unsubs.push(db().collection('users').doc(u).onSnapshot(function (d) {
      var x = d.data() || {};
      var next = new Set([].concat(x.blocked || [], x.blockedUsers || []));
      if (next.size === mine.size && Array.from(next).every(function (n) { return mine.has(n); })) return;
      mine = next; changed();
    }, err));
    ['blocked', 'blockedUsers'].forEach(function (field) {
      unsubs.push(db().collection('users').where(field, 'array-contains', u).onSnapshot(function (s) {
        if (s.empty && s.metadata.fromCache) return;
        var next = new Set(s.docs.map(function (d) { return d.id; }));
        var old = theirs[field];
        theirs[field] = next;
        if (next.size !== old.size || !Array.from(next).every(function (n) { return old.has(n); })) changed();
      }, err));
    });
  }

  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#1c1c22;color:#fff;padding:10px 16px;border-radius:12px;font-size:13px;z-index:2147483000;max-width:86%;text-align:center';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2500);
  }

  /* ending the relationship is best-effort: the block itself never depends on it */
  async function cutTies(me_, other) {
    var users = db().collection('users');
    var quiet = function () {};
    try {
      var fr = await db().collection('friends').where('users', 'array-contains', me_).get();
      var hit = fr.docs.filter(function (d) { return (d.data().users || []).indexOf(other) > -1; });
      for (var i = 0; i < hit.length; i++) await hit[i].ref.delete();
      if (hit.length) {
        await users.doc(me_).update({ friendCount: FV().increment(-1) }).catch(quiet);
        await users.doc(other).update({ friendCount: FV().increment(-1) }).catch(quiet);
        try { localStorage.removeItem('nx_friends_' + me_); } catch (e) {}
      }
    } catch (e) { console.warn('block/friends:', e.code || e.message); }
    users.doc(me_).collection('friendList').doc(other).delete().catch(quiet);
    var pairs = [[me_, other], [other, me_]];
    for (var p = 0; p < pairs.length; p++) {
      var from = pairs[p][0], to = pairs[p][1];
      try {
        var f = await db().collection('follows').where('follower', '==', from).where('following', '==', to).get();
        for (var j = 0; j < f.docs.length; j++) await f.docs[j].ref.delete();
        if (f.docs.length) {
          await users.doc(to).update({ followerCount: FV().increment(-1) }).catch(quiet);
          await users.doc(from).update({ followingCount: FV().increment(-1) }).catch(quiet);
        }
      } catch (e) { console.warn('block/follows:', e.code || e.message); }   // removing THEIR follow needs the rules change
    }
  }

  async function block(other, silent) {
    var u = me();
    if (!u || !other || other === u) return false;
    if (!silent && !window.confirm('Block @' + other + '?\n\nYou will not see each other\'s posts, comments, stories or profile. Friendship and follow are removed. They will not be told.')) return false;
    try {
      await db().collection('users').doc(u).set({ blocked: FV().arrayUnion(other), blockedUsers: FV().arrayUnion(other) }, { merge: true });
    } catch (e) { toast('Could not block. Try again.'); return false; }
    mine.add(other); changed();
    toast('Blocked @' + other);
    cutTies(u, other);
    return true;
  }
  async function unblock(other) {
    var u = me();
    if (!u || !other) return false;
    try {
      await db().collection('users').doc(u).set({ blocked: FV().arrayRemove(other), blockedUsers: FV().arrayRemove(other) }, { merge: true });
    } catch (e) { toast('Could not unblock. Try again.'); return false; }
    mine.delete(other); changed();
    toast('Unblocked @' + other);
    return true;
  }

  /* ---------- profile page (only acts where me.html is) ---------- */
  function profileUser() {
    try { if (typeof getProfileUser === 'function') return getProfileUser() || ''; } catch (e) {}
    return new URLSearchParams(location.search).get('user') || '';
  }
  function paintProfile() {
    var tabs = document.querySelector('.mx-tabs');
    if (!tabs) { document.body.classList.remove('nxb-hide'); return; }
    var u = profileUser(), bar = document.getElementById('nxbBar');
    if (!u || !me() || u === me()) { if (bar) bar.remove(); document.body.classList.remove('nxb-hide'); return; }
    var state = isMine(u) ? 'mine' : (hidden(u) ? 'them' : 'none');
    document.body.classList.toggle('nxb-hide', state !== 'none');
    var sig = u + '|' + state;
    if (bar && bar.getAttribute('data-sig') === sig) return;
    if (!bar) { bar = document.createElement('div'); bar.id = 'nxbBar'; tabs.parentNode.insertBefore(bar, tabs); }
    bar.setAttribute('data-sig', sig);
    bar.textContent = '';
    if (state !== 'none') {
      var h = document.createElement('p');
      h.className = 'nxb-msg';
      h.textContent = state === 'mine' ? 'You blocked @' + u : 'This account is not available';
      bar.appendChild(h);
    }
    if (state !== 'them') {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'nxb-btn';
      b.textContent = state === 'mine' ? 'Unblock' : 'Block @' + u;
      b.onclick = function () { (state === 'mine' ? unblock(u) : block(u)); };
      bar.appendChild(b);
    }
  }
  function addStyle() {
    var s = document.createElement('style');
    s.textContent = '#nxbBar{text-align:center;margin:10px 0}.nxb-msg{color:#aaa;font-size:14px;margin:16px 0 10px}' +
      '.nxb-btn{background:none;border:1px solid #333;color:#ff4d6d;border-radius:999px;padding:7px 18px;font-size:12px}' +
      'body.nxb-hide .mx-actions,body.nxb-hide .mx-tabs,body.nxb-hide #showcase-area,body.nxb-hide #timeline-area,body.nxb-hide #highlights-box,body.nxb-hide #mx-info,body.nxb-hide #mx-bio,body.nxb-hide #mx-prof,body.nxb-hide #mx-lock{display:none!important}';
    document.head.appendChild(s);
  }

  window.NexusBlock = { hidden: hidden, isMine: isMine, list: list, mine: function () { return Array.from(mine); }, block: block, unblock: unblock };

  function boot() {
    addStyle(); loadCache();
    window.addEventListener('nexus-block-change', paintProfile);
    var tries = 0;
    var t = setInterval(function () { listen(); paintProfile(); if (forUser && ++tries > 10) { clearInterval(t); setInterval(function () { listen(); paintProfile(); }, 2000); } }, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
