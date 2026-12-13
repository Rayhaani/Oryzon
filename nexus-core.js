/* ============================================================
   NEXUS CORE — nexus-core.js  (v1.1)
   ------------------------------------------------------------
   SHARED, APP-WIDE bootstrap. Ana lodawa shi a KOWACE page a matsayin
   script na al'ada (<script src="nexus-core.js">), A WAJEN
   <main id="page-content">, daidai matsayin router.js/footer.js.

   MUHIMMI: wannan file NA'URAR "GUDA DAYA KACAL" ce — YANA GUDANA
   SAU DAYA KAWAI a duk tsawon rayuwar app din a browser tab, domin
   NexusRouter (fetch + innerHTML swap na #page-content) BAI TABA
   sake loda ko gudanar da wani abu da yake WAJEN #page-content ba
   yayin SPA navigation. Wannan shine dalilin da ya sa firebase.
   initializeApp() ba ya sake gudana sau biyu ko da user ya ratsa
   ta pages da yawa.

   GYARA v1.1: idan wata page ta yi kuskuren sake loda wannan file
   sau biyu a jere (misali ta hanyar PAGE_SCRIPTS mismatch a
   router.js), tsohon amfani da `const`/`let` yana haifar da
   "SyntaxError: Identifier ... has already been declared" wanda ke
   karya DUK code na page din gaba daya. An sauya zuwa `var` (wanda
   ba ya kuskure idan aka sake ayyana shi) kuma an nade sassan da ke
   da side-effects (firebase.initializeApp, auth listener) a cikin
   `window.__nexusCoreBooted` guard domin su GUDU SAU DAYA KACAL
   koda file din ya sake gudana.

   DUK page-specific scripts (social.js, chats.js, da sauransu) su
   dogara ne akan GLOBALS din da wannan file ke kafawa:
     - window.BACKEND_URL
     - window.currentUser
     - window.db / window.storage / window.analytics
   Kada su sake ayyana firebase.initializeApp() ko sake ayyana
   const db/storage/analytics — su YI AMFANI da wadanda ke nan
   kawai.
   ============================================================ */

var BACKEND_URL = 'https://oryzon-backend-ed1q.onrender.com';

var currentUser = localStorage.getItem("nexus_user_session");
if (!currentUser) {
    window.location.href = "login.html";
}

var firebaseConfig = {
    apiKey: "AIzaSyDExSOnFbN-wJbT1UFgB-kBs37bEa3KiWc",
    authDomain: "oryzon-50ea4.firebaseapp.com",
    databaseURL: "https://oryzon-50ea4-default-rtdb.firebaseio.com",
    projectId: "oryzon-50ea4",
    storageBucket: "oryzon-50ea4.firebasestorage.app",
    messagingSenderId: "782106742622",
    appId: "1:782106742622:web:902d512bfe42dd4cf289cf",
    measurementId: "G-K5085DLL2W"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

try {
var db = firebase.firestore();
// Restored to the ORIGINAL setting (auto-detect hangs ~10s on networks that block streaming).
try { db.settings({ experimentalForceLongPolling: true }); } catch (e) { console.warn('[Firestore settings]', e.code || e); }
var __nxP0 = performance.now();
(localStorage.getItem('nx_nopersist') === '1' ? Promise.resolve() : db.enablePersistence({ synchronizeTabs: true })).then(function () {   // nx_nopersist=1 → A/B test without IndexedDB persistence
    console.log('[NX-PERF] persistence ready', Math.round(performance.now() - __nxP0), 'ms');
}).catch((err) => {
    console.warn('[Firestore Persistence]', err.code, Math.round(performance.now() - __nxP0), 'ms');
});
var storage = firebase.storage();
var analytics = null; try { analytics = firebase.analytics(); } catch (e) {}
// GYARA: an nade wannan a cikin guard domin kada listener din ya
// taru (kowace sake-gudana za ta kara wani sabon onAuthStateChanged
// listener, wanda ke haifar da "Auth ready" log da yawa da kuma
// listenNotifBadgeCount() subscriptions da yawa a jere).
if (!window.__nexusCoreBooted) {
    window.__nexusCoreBooted = true;

    firebase.auth().onAuthStateChanged((user) => {
        if (user) {
            console.log("Auth ready, uid:", user.uid);
            listenNotifBadgeCount();
        } else {
            if (!localStorage.getItem('nexus_user_session')) window.location.href = "login.html";
        }
    });
}
} catch (e) { console.warn('[nexus-core init]', e); }
// ============================================================
// NOTIFICATION BELL BADGE (real-time, kamar Facebook)
// Amfani da query mai filter guda ɗaya kawai (babu buƙatar
// composite index a Firestore), sannan a ƙidaya unread a JS.
// Wannan yana zaune a CORE domin bell icon din yana kan header
// din DUK pages, ba social.html kadai ba — kuma yana amfani da
// "fresh document.getElementById kowane lokaci" don haka babu
// bukatar sake yin subscribe a kowace SPA navigation.
// ============================================================
function listenNotifBadgeCount() {
    if (!currentUser) return;
    db.collection('notifications')
        .where('to', '==', currentUser)
        .where('read', '==', false)
        .onSnapshot(snapshot => {
            const badge = document.getElementById('notifBadgeCount');
            if (!badge) return;
            let count = 0;
            snapshot.forEach(doc => { if (doc.data().read === false) count++; });
            badge.textContent = count > 9 ? '9+' : count;
            badge.classList.toggle('show', count > 0);
        }, err => console.error('Notif badge error:', err));
}


// ============================================================
// BACKGROUND CUSTOM TOKEN: login.html no longer waits for the backend
// (Render cold start can take 30-50s). It sets 'nexus_token_pending'
// and this fetches the token in the background on the next page.
// ============================================================
(function nxEnsureCustomToken() {
    try {
        if (!currentUser || window.__nxTokenFetching) return;
        if (localStorage.getItem('nexus_custom_token') && !localStorage.getItem('nexus_token_pending')) return;
        window.__nxTokenFetching = true;
        fetch(BACKEND_URL + '/get-custom-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: currentUser })
        })
        .then(function (r) { return r.json(); })
        .then(function (d) {
            if (d && d.success) {
                localStorage.setItem('nexus_custom_token', d.token);
                localStorage.removeItem('nexus_token_pending');
            }
        })
        .catch(function (e) { console.warn('Token fetch failed:', e); })
        .then(function () { window.__nxTokenFetching = false; });
    } catch (e) {}
})();

/* ============================================================
   NPMe — global pre-warmed profile overlay (me.html in an iframe).
   Yana aiki a KOWANE page (feed, services, da sauransu) ba tare da
   sake loda page ba. Ana loda me.html a bango sau daya.
   ============================================================ */
(function () {
    if (window.NPMe || window.self !== window.top) return;

    var ID = 'np-me-overlay';
    var st = { open: false, token: 0, id: 0 };
    var seen = {};
   var SNAPK = 'np_me_snap2_';
    function snapKey(u) { return SNAPK + String(u).toLowerCase(); }

    function saveSnap(u) {
        try {
            var fr = document.querySelector('#' + ID + ' iframe');
            var root = fr && fr.contentDocument && fr.contentDocument.getElementById('page-content');
            if (!root || !u) return;
            var h = root.innerHTML;
            if (root.textContent.trim().length < 60 || h.length > 200000) return;
            h = h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\sid="[^"]*"/g, '');
            localStorage.setItem(snapKey(u), JSON.stringify({ t: Date.now(), h: h }));
            var idx = JSON.parse(localStorage.getItem(SNAPK + 'idx') || '[]').filter(function (x) { return x !== u; });
            idx.push(u);
            while (idx.length > 15) { localStorage.removeItem(snapKey(idx.shift())); }
            localStorage.setItem(SNAPK + 'idx', JSON.stringify(idx));
        } catch (e) {}
    }

    function showSnap(fr, u) {
        try {
            var raw = localStorage.getItem(snapKey(u));
            var d = fr.contentDocument;
            if (!raw || !d || !d.body) return;
            var old = d.getElementById('np-snap');
            if (old && old.parentNode) old.parentNode.removeChild(old);
            var s = d.createElement('div');
            s.id = 'np-snap';
            s.style.cssText = 'position:absolute;top:0;left:0;right:0;min-height:100%;background:#050505;z-index:99999;pointer-events:none;transition:opacity .25s;';
            s.innerHTML = JSON.parse(raw).h;
            d.body.appendChild(s);
            setTimeout(function () {
                s.style.opacity = '0';
                setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 300);
            }, 1200);
        } catch (e) {}
    }

    function ensure() {
        var ov = document.getElementById(ID);
        if (ov) return ov;
        if (!document.getElementById('np-me-style')) {
            var s = document.createElement('style');
            s.id = 'np-me-style';
            s.textContent = '@keyframes npmespin{to{transform:rotate(360deg)}}';
            document.head.appendChild(s);
        }
        ov = document.createElement('div');
        ov.id = ID;
        ov.style.cssText = 'display:none;position:fixed;inset:0;background:#050505;';
        ov.innerHTML =
            '<iframe id="np-me-frame" title="Profile" allow="microphone; camera" style="width:100%;height:100%;border:0;background:#050505;"></iframe>' +
            '<div id="np-me-spin" style="display:none;position:absolute;inset:0;align-items:center;justify-content:center;pointer-events:none;">' +
            '<div style="width:34px;height:34px;border:3px solid rgba(255,255,255,0.15);border-top-color:#fde08d;border-radius:50%;animation:npmespin 0.8s linear infinite;"></div></div>';
        document.body.appendChild(ov);
        return ov;
    }

   function hookFrame(fr) {
        try {
            var d = fr.contentDocument;
            if (!d || d.__npHooked) return;
            d.__npHooked = true;
            d.addEventListener('click', function (e) {
                var b = e.target && e.target.closest && e.target.closest('[onclick*="social.html"]');
                if (!b) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                close();
            }, true);
        } catch (e) {}
   }
    function frame() {
        var fr = ensure().querySelector('iframe');
        if (!fr.getAttribute('src')) { fr.addEventListener('load', function () { hookFrame(fr); }); fr.src = 'me.html?embed=1&warm=1'; }
        return fr;
    }

    function whenReady(fr, fn) {
        if (fr.contentWindow && fr.contentWindow.__meReady) fn();
        else fr.addEventListener('load', fn, { once: true });
    }

    function show() {
        var ov = ensure();
        ov.style.zIndex = window.inboxOpenChat ? '10785' : '2147483000';
        ov.style.display = 'block';
        if (st.open) return;
        st.open = true;
        st.id = ++st.token;
        window.__npProfileOverlay = true;
        var d = (typeof window.npStackDepth === 'function') ? window.npStackDepth() : 0;
        history.pushState({ npOverlay: 'npme', npme: st.id, d: d }, '', '');
        document.documentElement.style.overflow = 'hidden';
        var f = document.getElementById('instaFooter');
        if (f) { f.__npDisp = f.style.display; f.style.display = 'none'; }
    }

    function hide() {
        if (!st.open) return;
        st.open = false;
        var ov = document.getElementById(ID);
        if (ov) {
            ov.style.display = 'none';
           saveSnap(st.user);
            try { ov.querySelector('iframe').contentWindow.meClose(); } catch (e) {}
        }
        document.documentElement.style.overflow = '';
        var f = document.getElementById('instaFooter');
        if (f && f.__npDisp !== undefined) { f.style.display = f.__npDisp; f.__npDisp = undefined; }
    }

    function open(username) {
        if (!username) return;
        var q = '?user=' + encodeURIComponent(username) + '&embed=1';
        var fr = frame();
        var sp = document.getElementById('np-me-spin');
        var ready = !!(fr.contentWindow && fr.contentWindow.__meReady);
        var go = function () {
           showSnap(fr, username);
            try { fr.contentWindow.meOpen(q); }
            catch (e) { try { fr.contentWindow.location.replace('me.html' + q); } catch (e2) {} }
            if (sp) setTimeout(function () { sp.style.display = 'none'; }, 700);
        };
        if (sp && !ready) sp.style.display = 'flex';
        whenReady(fr, go);
        show();
       st.user = username;
        setTimeout(function () { if (st.open && st.user === username) saveSnap(username); }, 3000);
       var t0 = Date.now();
        var tick = setInterval(function () {
            try {
                var d = fr.contentDocument, root = d && d.getElementById('page-content');
                var imgs = root ? root.querySelectorAll('img') : [];
                var done = [].filter.call(imgs, function (i) { return i.complete && i.naturalWidth; }).length;
                console.log('[NPMe]', Date.now() - t0, 'ms | ready:', !!(fr.contentWindow && fr.contentWindow.__meReady), '| text:', root ? root.textContent.trim().length : 0, '| imgs:', done + '/' + imgs.length);
            } catch (e) {}
            if (Date.now() - t0 > 8000) clearInterval(tick);
        }, 500);
    }

    function close() {
        if (!st.open) return;
        window.__npProfileOverlay = true;
        history.back();
    }

    function pre(u) {
        if (u && typeof u === 'string' && u.indexOf('data:') !== 0) { var i = new Image(); i.src = window.npThumbUrl ? window.npThumbUrl(u) : u; }
    }

    function prefetchOne(w, n) {
        try {
            var d = w.db;
            if (!d) { w.mePrefetch(n); return; }
            d.collection('users').doc(n).get().then(function (s) { if (s.exists) pre((s.data() || {}).userProfilePic); }).catch(function () {});
            d.collection('posts').where('username', '==', n).get().then(function (qs) {
                var c = 0;
                qs.forEach(function (x) { var p = x.data(); if (c < 9 && p.category === 'business' && p.mediaUrl) { c++; pre(p.mediaUrl); } });
            }).catch(function () {});
        } catch (e) {}
    }
    function prefetch(names) {
        try {
            if (!names || !names.length) return;
            var fr = document.querySelector('#' + ID + ' iframe');
            if (!fr || !fr.getAttribute('src')) return;
            whenReady(fr, function () {
                names.forEach(function (n) { prefetchOne(fr.contentWindow, n); });
            });
        } catch (e) {}
    }

    function scan() {
        try {
            var els = document.querySelectorAll('a[href*="me.html?user="]');
            var names = [];
            for (var i = 0; i < els.length && names.length < 8; i++) {
                var r = els[i].getBoundingClientRect();
                if (r.bottom < -300 || r.top > window.innerHeight + 600) continue;
                var m = /user=([^&#]+)/.exec(els[i].getAttribute('href') || '');
                if (!m) continue;
                var n = decodeURIComponent(m[1]);
                if (seen[n]) continue;
                seen[n] = 1;
                names.push(n);
            }
            prefetch(names);
        } catch (e) {}
    }

    function warm() {
        if (navigator.connection && navigator.connection.saveData) return;
        if (/(^|\/)me\.html$/.test(location.pathname)) return;
        frame();
        prefetch([localStorage.getItem('nexus_user_session')]);
        setTimeout(scan, 1500);
    }

    window.addEventListener('popstate', function () {
        if (!st.open) return;
        var s = history.state;
        if (!(s && s.npme === st.id)) hide();
    });
    document.addEventListener('nexus:routechange', function () { hide(); });

    document.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest || e.defaultPrevented) return;
        var u = null;
        var a = e.target.closest('a[href]');
        if (a) {
            var m = /^(?:\.\/)?me\.html\?(?:[^#]*&)?user=([^&#]+)/.exec(a.getAttribute('href') || '');
            if (m) u = decodeURIComponent(m[1]);
        }
        if (!u) {
            var h = e.target.closest('.header-icon-link[data-page="me.html"]');
            if (h) u = localStorage.getItem('nexus_user_session');
        }
        if (!u) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        open(u);
    }, true);

    var _t = 0;
    window.addEventListener('scroll', function () {
        var now = Date.now();
        if (now - _t < 1500) return;
        _t = now;
        scan();
    }, { passive: true, capture: true });

    if (document.readyState === 'complete') setTimeout(warm, 10000);
    else window.addEventListener('load', function () { setTimeout(warm, 10000); });

    window.NPMe = {
        open: open,
        close: close,
        prefetch: prefetch,
        warm: warm,
        isOpen: function () { return st.open; }
    };
})();

(function () {
    if (window.self !== window.top || window.__npWarmPages) return;
    window.__npWarmPages = true;
    window.__npImgKeep = window.__npImgKeep || [];
        var WARM_PAGES = ['services.html', 'chats.html'];

    function warmImages() {
        try {
            var urls = [];
            var c = JSON.parse(localStorage.getItem('np_content_cache') || 'null');
            ((c && c.categories) || []).forEach(function (x) { if (x && x.photo) urls.push(x.photo); });
            var pr = JSON.parse(localStorage.getItem('np_providers_cache') || '[]');
            pr.forEach(function (p) {
                if (p && p.photoUrl) urls.push(p.photoUrl);
                if (p && p.coverImageUrl) urls.push(p.coverImageUrl);
            });
            urls.slice(0, 60).forEach(function (u) {
                if (typeof u !== 'string' || u.indexOf('data:') === 0) return;
                var i = new Image();
                i.decoding = 'async';
                i.src = window.npThumbUrl(u);
                window.__npImgKeep.push(i);
            });
        } catch (e) {}
    }
var SERVICES_SCRIPTS = [
        'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
        'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
        'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
        'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage-compat.js',
        'https://www.gstatic.com/firebasejs/10.7.1/firebase-analytics-compat.js',
        'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
        'https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js',
        'currency-data.js', 'services.js'
    ];

    function preExecServices() {
        try {
            if (!window.NexusRouter || typeof window.NexusRouter.loadScriptOnce !== 'function') return;
            if (navigator.connection && navigator.connection.saveData) return;
            var i = 0;
            (function next() {
                if (i >= SERVICES_SCRIPTS.length) return;
                window.NexusRouter.loadScriptOnce(SERVICES_SCRIPTS[i++]).then(next);
            })();
        } catch (e) {}
    }
    function warm() {
        if (/(^|\/)services\.html$/.test(location.pathname)) { warmImages(); return; }
        try {
            if (window.NexusRouter && typeof window.NexusRouter.prefetchPage === 'function') {
                WARM_PAGES.forEach(function (p) { window.NexusRouter.prefetchPage(p); });
            }
        } catch (e) {}
        warmImages();
       preExecServices();
    }

    function schedule() { setTimeout(warm, 3000); }
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule);
})();

(function () {
    window.npThumbUrl = function (u) {
        try {
            if (!u || typeof u !== 'string' || u.indexOf('data:') === 0 || /\.(gif|svg)(\?|$)/i.test(u)) return u;
            if (u.indexOf('/thumbs/') > -1) return u;
            var m = /^(https:\/\/[^\/]+\.backblazeb2\.com\/file\/[^\/]+\/)(.+)\.(jpe?g|png|webp)(\?.*)?$/i.exec(u)
                 || /^(https:\/\/[^\/]+\.backblazeb2\.com\/)(.+)\.(jpe?g|png|webp)(\?.*)?$/i.exec(u);
            if (!m) return u;
            return m[1] + 'thumbs/' + m[2] + '.webp';
        } catch (e) {}
        return u;
    };
    window.npThumbFail = function (img) {
        var o = img.getAttribute('data-orig');
        if (o && img.src !== o) { img.onerror = null; img.src = o; }
    };
})();

(function () {
    if (window.self !== window.top || window.__npCatWarm) return;
    window.__npCatWarm = true;
    window.__npImgKeep = window.__npImgKeep || [];
    var IDS = ['beverages', 'electrician', 'chef', 'plumber', 'carpenter', 'mason', 'snacks', 'mechanic', 'painter', 'tailor', 'solar', 'welder', 'hvac', 'cleaner'];
    function go() {
        if (navigator.connection && navigator.connection.saveData) return;
        if (/(^|\/)services\.html$/.test(location.pathname)) return;
        IDS.forEach(function (id) {
            var i = new Image();
            i.decoding = 'async';
            i.src = 'https://f005.backblazeb2.com/file/social-media-storage/thumbs/category-photos/' + id + '.webp';
            window.__npImgKeep.push(i);
        });
    }
    function schedule() { setTimeout(go, 1500); }
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule);
})();

(function () {
    window.npMediumUrl = function (u) {
        try {
            if (!u || typeof u !== 'string' || u.indexOf('data:') === 0 || /\.(gif|svg)(\?|$)/i.test(u)) return u;
            if (u.indexOf('/medium/') > -1 || u.indexOf('/thumbs/') > -1) return u;
            var m = /^(https:\/\/[^\/]+\.backblazeb2\.com\/file\/[^\/]+\/)(.+)\.(jpe?g|png|webp)(\?.*)?$/i.exec(u)
                 || /^(https:\/\/[^\/]+\.backblazeb2\.com\/)(.+)\.(jpe?g|png|webp)(\?.*)?$/i.exec(u);
            if (!m) return u;
            return m[1] + 'medium/' + m[2] + '.webp';
        } catch (e) {}
        return u;
    };
})();

/* ============================================================
   NPOv — instant Page / Channel overlays (same mechanism as NPMe).
   pages.html / channels.html are loaded once, hidden, in an iframe
   (embed mode, see nx-embed.js). A link opts in with data-nx-ov="page"
   or data-nx-ov="channel"; tapping it shows the warm iframe — no page
   reload, no black page — and Back closes it, leaving the feed exactly
   where it was. Without this file the same link just navigates normally.
   ============================================================ */
(function () {
    if (window.NPOv || window.self !== window.top) return;

    var KINDS = {
        page:    { file: 'pages.html',    param: 'page',    col: 'pages',    snap: 'np_pg_snap_', prefix: 'np-pg' },
        channel: { file: 'channels.html', param: 'channel', col: 'channels', snap: 'np_ch_snap_', prefix: 'np-ch' }
    };
    var st = {}, seen = {}, seq = 0;
    Object.keys(KINDS).forEach(function (k) { st[k] = { open: false, id: 0, ref: '' }; seen[k] = {}; });

    function ovId(k) { return KINDS[k].prefix + '-overlay'; }
    function snapKey(k, r) { return KINDS[k].snap + String(r).toLowerCase(); }

    function root(k) {
        var fr = document.querySelector('#' + ovId(k) + ' iframe');
        try { return fr && fr.contentDocument && fr.contentDocument.getElementById('page-content'); } catch (e) { return null; }
    }
    function saveSnap(k, r) {
        try {
            var el = root(k);
            if (!el || !r) return;
            var h = el.innerHTML;
            if (el.textContent.trim().length < 60 || h.length > 200000) return;
            h = h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\sid="[^"]*"/g, '');
            localStorage.setItem(snapKey(k, r), JSON.stringify({ t: Date.now(), h: h }));
            var ix = KINDS[k].snap + 'idx';
            var idx = JSON.parse(localStorage.getItem(ix) || '[]').filter(function (x) { return x !== r; });
            idx.push(r);
            while (idx.length > 10) localStorage.removeItem(snapKey(k, idx.shift()));
            localStorage.setItem(ix, JSON.stringify(idx));
        } catch (e) {}
    }
    function showSnap(k, fr, r) {
        try {
            var raw = localStorage.getItem(snapKey(k, r)), d = fr.contentDocument;
            if (!raw || !d || !d.body) return;
            var old = d.getElementById('np-snap');
            if (old && old.parentNode) old.parentNode.removeChild(old);
            var s = d.createElement('div');
            s.id = 'np-snap';
            s.style.cssText = 'position:absolute;top:0;left:0;right:0;min-height:100%;background:#050505;z-index:99999;pointer-events:none;transition:opacity .25s;';
            s.innerHTML = JSON.parse(raw).h;
            d.body.appendChild(s);
            setTimeout(function () {
                s.style.opacity = '0';
                setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 300);
            }, 1200);
        } catch (e) {}
    }

    function ensure(k) {
        var id = ovId(k), ov = document.getElementById(id);
        if (ov) return ov;
        if (!document.getElementById('np-me-style')) {
            var s = document.createElement('style');
            s.id = 'np-me-style';
            s.textContent = '@keyframes npmespin{to{transform:rotate(360deg)}}';
            document.head.appendChild(s);
        }
        ov = document.createElement('div');
        ov.id = id;
        ov.style.cssText = 'display:none;position:fixed;inset:0;background:#050505;';
        ov.innerHTML =
            '<iframe title="' + k + '" style="width:100%;height:100%;border:0;background:#050505;"></iframe>' +
            '<div class="np-ov-spin" style="display:none;position:absolute;inset:0;align-items:center;justify-content:center;pointer-events:none;">' +
            '<div style="width:34px;height:34px;border:3px solid rgba(255,255,255,0.15);border-top-color:#fde08d;border-radius:50%;animation:npmespin 0.8s linear infinite;"></div></div>';
        document.body.appendChild(ov);
        return ov;
    }
    function frame(k) {
        var fr = ensure(k).querySelector('iframe');
        if (!fr.getAttribute('src')) fr.src = KINDS[k].file + '?embed=1&warm=1';
        return fr;
    }
    function whenReady(fr, fn) {
        if (fr.contentWindow && fr.contentWindow.__nxReady) fn();
        else fr.addEventListener('load', fn, { once: true });
    }

    function show(k) {
        var ov = ensure(k);
        ov.style.zIndex = '2147483000';
        ov.style.display = 'block';
        if (st[k].open) return;
        st[k].open = true;
        st[k].id = ++seq;
        var d = (typeof window.npStackDepth === 'function') ? window.npStackDepth() : 0;
        history.pushState({ npOverlay: 'npov', npov: st[k].id, d: d }, '', '');
        document.documentElement.style.overflow = 'hidden';
        var f = document.getElementById('instaFooter');
        if (f) { f.__npDispOv = f.style.display; f.style.display = 'none'; }
    }
    function hide(k) {
        if (!st[k].open) return;
        st[k].open = false;
        var ov = document.getElementById(ovId(k));
        if (ov) {
            ov.style.display = 'none';
            saveSnap(k, st[k].ref);
            try { ov.querySelector('iframe').contentWindow.nxClose(); } catch (e) {}
        }
        if (!anyOpen()) document.documentElement.style.overflow = '';
        var f = document.getElementById('instaFooter');
        if (f && f.__npDispOv !== undefined) { f.style.display = f.__npDispOv; f.__npDispOv = undefined; }
    }
    function anyOpen() { return Object.keys(st).some(function (k) { return st[k].open; }); }

    function open(k, ref) {
        if (!KINDS[k] || !ref) return;
        var q = '?' + KINDS[k].param + '=' + encodeURIComponent(ref) + '&embed=1';
        var fr = frame(k);
        var sp = ensure(k).querySelector('.np-ov-spin');
        var ready = !!(fr.contentWindow && fr.contentWindow.__nxReady);
        var go = function () {
            showSnap(k, fr, ref);
            try { fr.contentWindow.nxOpen(q); }
            catch (e) { try { fr.contentWindow.location.replace(KINDS[k].file + q); } catch (e2) {} }
            if (sp) setTimeout(function () { sp.style.display = 'none'; }, 700);
        };
        if (sp && !ready) sp.style.display = 'flex';
        whenReady(fr, go);
        show(k);
        st[k].ref = ref;
        setTimeout(function () { if (st[k].open && st[k].ref === ref) saveSnap(k, ref); }, 3000);
    }
    function close(k) {
        if (!st[k] || !st[k].open) return;
        history.back();
    }

    function pre(u) {
        if (u && typeof u === 'string' && u.indexOf('data:') !== 0) { var i = new Image(); i.src = window.npThumbUrl ? window.npThumbUrl(u) : u; }
    }
    function prefetchOne(k, ref) {
        try {
            if (!window.db) return;
            window.db.collection(KINDS[k].col).doc(ref).get().then(function (s) {
                if (!s.exists) return;
                var d = s.data() || {};
                pre(d.avatarUrl); pre(d.coverUrl);
            }).catch(function () {});
        } catch (e) {}
    }
    function refOf(a) {
        var k = a.getAttribute('data-nx-ov');
        if (!KINDS[k]) return null;
        var m = new RegExp('[?&]' + KINDS[k].param + '=([^&#]+)').exec(a.getAttribute('href') || '');
        return m ? { k: k, ref: decodeURIComponent(m[1]) } : null;
    }
    function scan() {
        try {
            var els = document.querySelectorAll('a[data-nx-ov]'), n = 0;
            for (var i = 0; i < els.length && n < 8; i++) {
                var r = els[i].getBoundingClientRect();
                if (r.bottom < -300 || r.top > window.innerHeight + 600) continue;
                var x = refOf(els[i]);
                if (!x || seen[x.k][x.ref]) continue;
                seen[x.k][x.ref] = 1; n++;
                frame(x.k);              // first sighting of this kind warms its iframe
                prefetchOne(x.k, x.ref);
            }
        } catch (e) {}
    }

    window.addEventListener('popstate', function () {
        Object.keys(st).forEach(function (k) {
            if (!st[k].open) return;
            var s = history.state;
            if (!(s && s.npov === st[k].id)) hide(k);
        });
    });
    document.addEventListener('nexus:routechange', function () { Object.keys(st).forEach(hide); });

    document.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest || e.defaultPrevented) return;
        var a = e.target.closest('a[data-nx-ov]');
        if (!a) return;
        var x = refOf(a);
        if (!x) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        open(x.k, x.ref);
    }, true);

    var _t = 0;
    window.addEventListener('scroll', function () {
        var now = Date.now();
        if (now - _t < 1500) return;
        _t = now;
        scan();
    }, { passive: true, capture: true });
    function warmScan() {
        if (navigator.connection && navigator.connection.saveData) return;
        if (/(^|\/)(pages|channels)\.html$/.test(location.pathname)) return;
        setTimeout(scan, 2500);
    }
    if (document.readyState === 'complete') warmScan();
    else window.addEventListener('load', warmScan);

    window.NPOv = {
        open: open,
        close: close,
        scan: scan,
        isOpen: function () { return anyOpen(); }
    };
})();

window.NX_AV_BRAND = window.NX_AV_BRAND || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ccircle cx='48' cy='48' r='46' fill='%23F2C75C'/%3E%3Ccircle cx='52' cy='52' r='45' fill='%23262626'/%3E%3C/svg%3E";

/* ============================================================
   DEVICES & SESSIONS
   Every phone/browser that is signed in gets a small record: users/{me}/sessions/{deviceId}.
   "Settings & privacy → Devices & sessions" lists them and can log any of them out: removing a record signs
   that device out at once (it is listening to its own record). A newly signed-in device simply creates its record.
   ============================================================ */
(function () {
    if (window.__nxSessions) return; window.__nxSessions = true;
    function devId() {
        var d = null; try { d = localStorage.getItem('nx_device_id'); } catch (e) {}
        if (!d) { d = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); try { localStorage.setItem('nx_device_id', d); } catch (e) {} }
        return d;
    }
    function describe() {
        var ua = navigator.userAgent || '';
        var os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac OS X/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Device';
        var br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? (navigator.brave ? 'Brave' : 'Chrome') : /Safari/.test(ua) ? 'Safari' : 'Browser';
        return br + ' on ' + os;
    }
    function forceLogout() {
        try { ['nexus_user_session', 'nexus_custom_token', 'nexus_token_pending', 'nx_sess_ok'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
        var go = function () { try { (window.top || window).location.href = new URL('login.html', location.href).href; } catch (e) { location.href = 'login.html'; } };
        try { firebase.auth().signOut().then(go, go); } catch (e) { go(); }
    }
    function start() {
        var me = null; try { me = localStorage.getItem('nexus_user_session'); } catch (e) {}
        if (!me || typeof db === 'undefined') return;
        var id = devId(), ref = db.collection('users').doc(me).collection('sessions').doc(id);
        var known = function () { try { return localStorage.getItem('nx_sess_ok') === '1'; } catch (e) { return false; } };
        ref.get().then(function (s) {
            var now = Date.now();
            if (!s.exists) {
                if (known()) { forceLogout(); return; }                  // this device was logged out from another phone
                ref.set({ deviceId: id, device: describe(), createdAt: now, lastActive: now }, { merge: true });
                try { localStorage.setItem('nx_sess_ok', '1'); } catch (e) {}
            } else {
                try { localStorage.setItem('nx_sess_ok', '1'); } catch (e) {}
                if (now - ((s.data() || {}).lastActive || 0) > 10 * 60 * 1000) ref.set({ lastActive: now }, { merge: true });
            }
        }).catch(function () { /* offline or not allowed: try again next time */ });
        ref.onSnapshot(function (s) { if (!s.exists && known()) forceLogout(); }, function () { });
    }
    try { firebase.auth().onAuthStateChanged(function (u) { if (u) start(); }); } catch (e) { /* auth not ready */ }
})();
