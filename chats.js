/* One blank avatar for every missing profile picture (dark #262626 fill, no robots / no initials). */
window.NX_AV_BLANK = window.NX_AV_BLANK || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23262626'/%3E%3C/svg%3E";
/* ============================================================
   CHATS.JS — dedicated page script na chats.html, SPA-ready.
   ------------------------------------------------------------
   An fitar da wannan daga tsohon inline <script> guda 4 da suka
   kasance a cikin chats.html (babban script + 3 module IIFE:
   status/updates engine, story-matrix/viewer engine, new-message
   contacts module). An canza dukkan DOMContentLoaded/top-level
   immediate calls zuwa runOnChatsInit(fn), domin su sake gudana
   a KOWANE SPA re-entry zuwa chats.html, ba sau daya kacal ba.

   Ana loda wannan file KAFIN ana kiran initChatsPage() — ko dai
   ta hanyar <script src="chats.js"> na al'ada (full/native load),
   ko ta router.js PAGE_SCRIPTS['chats.html'] (SPA navigation).
   ============================================================ */

        // ------------------------------------------------------------------
        // FIREBASE / GLOBALS BOOTSTRAP — SPA-safe.
        //
        // chats.html na iya budewa ta hanyoyi biyu:
        //   1) Kai-tsaye/native (mutum ya buɗe chats.html kai-tsaye, ko ya
        //      yi refresh) — a nan BABU nexus-core.js da aka loda, don haka
        //      babu db/BACKEND_URL/firebaseConfig da suka wanzu tukuna, sai
        //      MU KANMU mu kirkire su.
        //   2) SPA navigation daga social.html/services.html — waɗannan
        //      pages sun RIGA sun loda nexus-core.js a <head>, wanda YA
        //      RIGA ya ayyana 'const BACKEND_URL', 'const firebaseConfig',
        //      da 'const db' a matsayin GLOBAL bindings (Script Scope).
        //
        // Idan a yanayi (2) mu MA muka yi 'const db = ...' a nan, JavaScript
        // zai jefa "Identifier 'db' has already been declared" — kuma wannan
        // KUSKURE NE NA PARSE-TIME wanda zai KASHE DUK chats.js gaba ɗaya,
        // ko da an rufe shi cikin 'if'. Saboda haka a NAN BA MU TABA amfani
        // da const/let/var domin 'db'/'BACKEND_URL'/'firebaseConfig' a wannan
        // matakin ba — sai kawai `typeof x === 'undefined'` (wanda shine
        // KAƊAI hanyar bincike amincin JS, ba ya jefa error) + assignment
        // kan `window.x` (wanda ba shi da alaƙa da lexical declaration, don
        // haka ba ya karo da nexus-core.js ko da wanne bangare ya fara).
        // ------------------------------------------------------------------
        if (typeof BACKEND_URL === 'undefined') {
            window.BACKEND_URL = 'https://oryzon-backend-ed1q.onrender.com'; // Backblaze upload endpoint — ana amfani da wannan a updates/status modules
        }

         if (typeof db === 'undefined') {
            const __chatsFirebaseConfig = {
                apiKey: "AIzaSyDExSOnFbN-wJbT1UFgB-kBs37bEa3KiWc",
                authDomain: "oryzon-50ea4.firebaseapp.com",
                databaseURL: "https://oryzon-50ea4-default-rtdb.firebaseio.com",
                projectId: "oryzon-50ea4",
                storageBucket: "oryzon-50ea4.firebasestorage.app",
                messagingSenderId: "782106742622",
                appId: "1:782106742622:web:902d512bfe42dd4cf289cf",
                measurementId: "G-K5085DLL2W"
            };
            if (!firebase.apps.length) { firebase.initializeApp(__chatsFirebaseConfig); }
            window.db = firebase.firestore();
        }
        // 'chatsAuth' — ƙulla NAN TAKE zuwa ainihin firebase.auth() na
        // YANZU, domin ko da wata page (mai DABAN-DABAN sigar Firebase
        // SDK) ta sake canza global 'firebase' bayan haka, chats.js zai
        // ci gaba da amfani da AININHIN auth instance ɗin da ya fara da
        // shi — ba za mu sake kiran 'firebase.auth()' kai-tsaye a ko'ina
        // cikin wannan file ba.
        if (typeof chatsAuth === 'undefined') {
            window.chatsAuth = firebase.auth();
        }

        if (typeof myId === 'undefined') {
            // nexus-core.js yana amfani da sunan 'currentUser' (daidai
            // darajarsu ne, daga localStorage guda) — babu haɗuwa da 'myId'
            // a yanzu, amma an bar wannan guard domin aminci a nan gaba.
            window.myId = localStorage.getItem("nexus_user_session");
        }

        // ------------------------------------------------------------------
        // INIT CALLBACK REGISTRY — kowane abinda a baya yake DOMContentLoaded
        // ko top-level immediate call yanzu ana rajistar shi anan ta hanyar
        // runOnChatsInit(fn), sannan initChatsPage() (a ƙarshen wannan file)
        // ke gudanar da su duka — KOWANE LOKACI mutum ya shigo chats.html,
        // ko na farko (native/full load) ko kuma SPA re-entry.
        // ------------------------------------------------------------------
        const __chatsInitCallbacks = [];
        function runOnChatsInit(fn) { __chatsInitCallbacks.push(fn); }

        // Groups na gaskiya — karanta ta users/{myId}/myGroups (index da
        // group.html ke rubutawa a lokacin JOIN), ba wata collectionGroup
        // query mai bude membership na DUK groups a database ba. Muna
        // fetch kowanne group doc daga ID din da ke cikin index din domin
        // mu samu sunansa/hoto na yanzu (live), ba tsohon data da aka
        // ajiye ba a lokacin join.
        // ------------------------------------------------------------------
        // Groups / Pages / Channels lists — INSTANT, and their content is pre-loaded.
        // Everything lives in this closure (no new global names) and only exposes window.__nxComm.
        // 1) Each entry paints the last-known list synchronously from localStorage (no network).
        // 2) Live data then updates the rows IN PLACE (keyed by id — no wipe, no flash).
        // 3) A failed/offline read never clears the list (uses getMyMembershipIds / nxGetDoc below).
        // ------------------------------------------------------------------
        (function () {
        const NX_COMM = {
            group:   { sub: 'myGroups',        cg: 'members',     coll: 'groups',   file: 'group.html',    param: 'group'   },
            page:    { sub: 'myPages',         cg: 'followers',   coll: 'pages',    file: 'pages.html',    param: 'page'    },
            channel: { sub: 'mySubscriptions', cg: 'subscribers', coll: 'channels', file: 'channels.html', param: 'channel' }
        };
        function nxCommContainer(kind) {
            return kind === 'group' ? document.getElementById('groups') : document.querySelector('#' + kind + 's .pages-vertical-list');
        }
        function nxListKey(kind) { return 'nx_list_' + kind + '_' + myId; }
        function nxReadList(kind) {
            try {
                const c = JSON.parse(localStorage.getItem(nxListKey(kind)) || 'null');
                return (c && c.v === 1 && Array.isArray(c.items)) ? c.items : null;
            } catch (e) { return null; }
        }
        function nxWriteList(kind, items) {
            try { nxSafeSet(nxListKey(kind), JSON.stringify({ v: 1, at: Date.now(), items: items })); } catch (e) {}
        }
        function nxSlim(id, d) {
            return {
                id: id, name: d.name || '', avatarUrl: d.avatarUrl || '', createdAt: tsToMillis(d.createdAt) || 0,
                privacy: d.privacy || '', memberCount: d.memberCount || 0, category: d.category || '',
                followerCount: d.followerCount || 0, description: d.description || '', subscriberCount: d.subscriberCount || 0
            };
        }
        function nxCommRow(kind, it) {
            const cfg = NX_COMM[kind], id = it.id;
            const url = cfg.file + '?' + cfg.param + '=' + encodeURIComponent(id);
            const av = nxEsc(it.avatarUrl || window.NX_AV_BLANK);
            const timeHtml = '<span class="time" data-ts="' + (it.createdAt || '') + '">' + formatChatTime(it.createdAt) + '</span>';
            let row;
            if (kind === 'group') {
                row = document.createElement('a');
                row.href = url;
                row.setAttribute('data-spa-link', url);
                row.setAttribute('data-rendered-group', 'true');
                row.className = 'chat-item';
                row.innerHTML =
                    '<div class="profile-stack" data-avatar-kind="group" data-avatar-key="' + nxEsc(id) + '" data-chat-href="' + nxEsc(url) + '" data-info-href="' + nxEsc(url) + '" onclick="handleAvatarTap(event)">' +
                        '<img src="' + av + '" class="user-img"></div>' +
                    '<div class="chat-details">' +
                        '<div class="chat-header"><span class="name">' + nxEsc(it.name || 'Group') + '</span>' + timeHtml + '</div>' +
                        '<p class="preview-text">' + (it.privacy === 'private' ? 'Private group' : 'Public group') + ' · ' + (it.memberCount || 0) + ' members</p>' +
                    '</div>';
            } else {
                row = document.createElement('div');
                row.className = 'page-list-item';
                row.onclick = function () {
                    if (window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') window.NexusRouter.navigateTo(url);
                    else window.location.href = url;
                };
                const avatar = '<div class="nx-av" data-avatar-kind="' + kind + '" data-avatar-key="' + nxEsc(id) + '" data-chat-href="' + nxEsc(url) + '" data-info-href="' + nxEsc(url) + '" onclick="handleAvatarTap(event)"><img src="' + av + '" class="page-avatar"></div>';
                if (kind === 'page') {
                    row.innerHTML = '<div class="page-info-block">' + avatar +
                        '<div class="page-text-meta"><h3>' + nxEsc(it.name || 'Page') + '</h3>' +
                        '<p class="nx-sub-line">' + (it.category ? '<span class="nx-sub-cat">' + nxEsc(it.category) + '</span><span class="nx-sub-dot">·</span>' : '') +
                        '<span class="nx-sub-count">' + nxCompact(it.followerCount) + ' ' + ((it.followerCount || 0) === 1 ? 'follower' : 'followers') + '</span></p></div></div>';
                } else {
                    row.innerHTML = '<div class="page-info-block">' + avatar +
                        '<div class="page-text-meta"><div class="nx-row-top"><h3>' + nxEsc(it.name || 'Channel') + '</h3>' + timeHtml + '</div>' +
                        '<p>' + nxEsc(it.description || ((it.subscriberCount || 0) + ' subscribers')) + '</p></div></div>';
                }
            }
            row.setAttribute('data-nx-row', id);
            row.setAttribute('data-nx-sig', JSON.stringify(it));
            return row;
        }
        // Placeholder shown while a list has no rows yet: skeleton rows while loading, and — if it still cannot be loaded —
        // a clear message with a Retry button. A list is never left blank without saying why.
        function nxPh(kind, state) {
            const c = nxCommContainer(kind); if (!c) return;
            let el = c.querySelector(':scope > [data-nx-ph]');
            if (!state) { if (el) el.remove(); return; }
            if (!document.getElementById('nx-ph-style')) {
                const st = document.createElement('style'); st.id = 'nx-ph-style';
                st.textContent = '[data-nx-ph-state="loading"]{opacity:0;animation:nxphin .01s .3s forwards}@keyframes nxphin{to{opacity:1}}.nx-ph-spin{width:16px;height:16px;border-radius:50%;border:2px solid rgba(128,128,128,.35);border-top-color:currentColor;animation:nxspin .8s linear infinite;display:inline-block;vertical-align:-3px;margin-right:8px}@keyframes nxspin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.nx-ph-sh{animation:none}.nx-ph-spin{animation-duration:2.4s}}.nx-ph-row{display:flex;align-items:center;gap:12px;padding:12px 16px}.nx-ph-av{width:48px;height:48px;border-radius:50%;flex:none}.nx-ph-col{flex:1}.nx-ph-l{height:12px;border-radius:6px;margin:6px 0}.nx-ph-sh{background:linear-gradient(90deg,rgba(128,128,128,.14),rgba(128,128,128,.26),rgba(128,128,128,.14));background-size:200% 100%;animation:nxph 1.2s linear infinite}@keyframes nxph{to{background-position:-200% 0}}.nx-ph-msg{padding:48px 24px;text-align:center;opacity:.85}.nx-ph-msg b{display:block;font-weight:600;margin-bottom:6px}.nx-ph-btn{margin-top:14px;padding:9px 22px;border-radius:20px;border:1px solid currentColor;background:none;color:inherit;font:inherit;cursor:pointer}';
                document.head.appendChild(st);
            }
            if (!el) { el = document.createElement('div'); el.setAttribute('data-nx-ph', ''); c.insertBefore(el, c.firstChild); }
            if (el.getAttribute('data-nx-ph-state') === state) { const bt = state === 'offline' && el.querySelector('button'); if (bt && bt.disabled) { bt.disabled = false; bt.textContent = 'Retry'; } return; }
            el.setAttribute('data-nx-ph-state', state);
            if (state === 'loading') {
                let rows = '';
                for (let i = 0; i < 6; i++) rows += '<div class="nx-ph-row"><div class="nx-ph-av nx-ph-sh"></div><div class="nx-ph-col"><div class="nx-ph-l nx-ph-sh" style="width:' + (50 + (i * 13) % 30) + '%"></div><div class="nx-ph-l nx-ph-sh" style="width:' + (30 + (i * 17) % 35) + '%"></div></div></div>';
                el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Loading'); el.innerHTML = rows;
            } else {
                const nm = kind === 'group' ? 'groups' : kind === 'page' ? 'pages' : 'channels';
                el.innerHTML = '<div class="nx-ph-msg"><b>Can\u2019t load your ' + nm + '</b>Check your connection and try again.<br><button type="button" class="nx-ph-btn">Retry</button></div>';
                el.querySelector('button').onclick = function () { const bt = this; if (bt.disabled) return; bt.disabled = true; bt.innerHTML = '<span class="nx-ph-spin"></span>Retrying'; if (window.__nxCommRetry) window.__nxCommRetry(); };
            }
        }
        function nxHasRows(kind) { const c = nxCommContainer(kind); return !!(c && c.querySelector(':scope > [data-nx-row]')); }
        // keyed in-place update: same order as before (newest-inserted first), no wipe
        function nxPaintComm(kind, items) {
            const container = nxCommContainer(kind);
            if (!container) return;
            if (items.length) nxPh(kind, null);
            const old = {};
            container.querySelectorAll(':scope > [data-nx-row]').forEach(el => { old[el.getAttribute('data-nx-row')] = el; });
            const want = items.slice().reverse();
            const keep = {};
            let prev = null;
            want.forEach(it => {
                let el = old[it.id];
                if (!el || el.getAttribute('data-nx-sig') !== JSON.stringify(it)) {
                    const fresh = nxCommRow(kind, it);
                    if (el) el.replaceWith(fresh);
                    el = fresh;
                }
                keep[it.id] = 1;
                const should = prev ? prev.nextElementSibling : container.firstElementChild;
                if (should !== el) container.insertBefore(el, prev ? prev.nextSibling : container.firstChild);
                prev = el;
            });
            Object.keys(old).forEach(id => { if (!keep[id]) old[id].remove(); });
            // legacy rows from an older render (no data-nx-row) are never left behind
            container.querySelectorAll(':scope > [data-rendered-group]:not([data-nx-row])').forEach(el => el.remove());
            try { document.dispatchEvent(new CustomEvent('nx:listpainted', { detail: { kind: kind } })); } catch (e) {}
        }
        // Membership ids + whether the answer came from the SERVER. A cache-only answer (offline / weak network) can be empty or
        // incomplete, so it is never allowed to remove rows, empty a list, or overwrite the saved copy.
        async function nxReadMembership(kind) {
            const cfg = NX_COMM[kind];
            await nxAuthWait();
            for (let i = 0; i < 3; i++) {
                try {
                    const snap = await db.collection('users').doc(myId).collection(cfg.sub).get();
                    const ids = snap.docs.map(d => d.id);
                    const server = !(snap.metadata && snap.metadata.fromCache);
                    if (server) {
                        nxMshipFailed[cfg.sub] = false;
                        try { localStorage.setItem('nx_mship_' + myId + '_' + cfg.sub, JSON.stringify(ids)); } catch (e) {}
                    }
                    return { ids: ids, server: server };
                } catch (err) { if (i < 2) await nxSleep(1200 * (i + 1)); }
            }
            nxMshipFailed[cfg.sub] = true;
            return null;
        }
        const nxConfirmed = { group: false, page: false, channel: false };
        async function nxRefreshComm(kind) {
            if (!myId || typeof db === 'undefined') return;
            try {
                const cfg = NX_COMM[kind];
                const res = await nxReadMembership(kind);
                const cached = {};
                (nxReadList(kind) || []).forEach(it => { cached[it.id] = it; });
                const have = Object.keys(cached).length;
                if (!res) { nxConfirmed[kind] = false; return; }            // could not read at all: keep exactly what is on screen
                if (!res.server && have) { nxConfirmed[kind] = false; return; }   // cache-only answer: the saved list is more trustworthy
                const ids = res.ids;
                if (res.server) nxPaintComm(kind, ids.filter(id => cached[id]).map(id => cached[id]));   // removed memberships disappear at once
                const docs = await Promise.all(ids.map(id => nxGetDoc(cfg.coll, id).then(s => ({ id: id, snap: s }))));
                const items = [];
                docs.forEach(r => {
                    if (r.snap && r.snap.exists) items.push(nxSlim(r.id, r.snap.data()));
                    else if (r.snap && r.snap.failed && cached[r.id]) items.push(cached[r.id]);   // read failed -> keep what we had
                });
                if (items.length || res.server) nxPaintComm(kind, items);
                nxConfirmed[kind] = !!res.server;
                if (res.server) nxWriteList(kind, items);                    // only a server-confirmed list is ever saved (an empty one included)
            } catch (err) {
                nxConfirmed[kind] = false;
                console.error('nxRefreshComm(' + kind + ') error:', err);
            }
        }
        async function nxRefreshAllComm() {
            await Promise.allSettled([nxRefreshComm('group'), nxRefreshComm('page'), nxRefreshComm('channel')]);
            return true;
        }
        // ------------------------------------------------------------------
        // CONTENT PRE-LOAD — writes the exact local copies group.js / pages.js /
        // channels.js read on open (nx_grp_* / nx_pc_*), so an overlay opens
        // with its content already there, even the first time. Newest items
        // first, one at a time, throttled, skipped on data-saver / 2G.
        // ------------------------------------------------------------------
        const NX_PF_MAX = 6, NX_PF_TTL = 20 * 60 * 1000;
        function nxPf(o) { return JSON.parse(JSON.stringify(o, function (k, v) { const r = this[k]; if (r && typeof r === 'object') { if (typeof r.toMillis === 'function') return r.toMillis(); if (r instanceof Date) return r.getTime(); } return v; })); }
        function nxLsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
        function nxSafeSet(k, v) {
            // localStorage is limited (~5MB). When it is full a plain setItem fails silently and the content copy would stop updating —
            // free the cheapest-to-rebuild data first (snapshots, then older content copies) and retry.
            try { localStorage.setItem(k, v); return true; } catch (e) {}
            var steps = [/^nx_ov_/, /^nx_pf_/, /^nx_pc_/, /^nx_grp_[fm]_/];
            for (var s = 0; s < steps.length; s++) {
                try {
                    for (var i = localStorage.length - 1; i >= 0; i--) { var n = localStorage.key(i); if (n && n !== k && steps[s].test(n)) localStorage.removeItem(n); }
                    localStorage.setItem(k, v); return true;
                } catch (e2) {}
            }
            return false;
        }
        function nxLsPut(k, v) { try { nxSafeSet(k, JSON.stringify(v)); } catch (e) {} }
        async function nxPfGroup(id) {
            const g = db.collection('groups').doc(id);
            const [gs, ps, ms] = await Promise.all([
                g.get(),
                db.collection('posts').where('groupId', '==', id).where('authorPrivate', '==', false).orderBy('timestamp', 'desc').limit(30).get(),
                g.collection('messages').orderBy('timestamp', 'desc').limit(60).get()
            ]);
            if (!gs.exists) return;
            const gd = gs.data();
            nxLsPut('nx_grp_g_' + id, { name: gd.name, memberCount: gd.memberCount || 0, privacy: gd.privacy || 'public', avatarUrl: gd.avatarUrl || '', coverUrl: gd.coverUrl || '', creatorUsername: gd.creatorUsername || '', adminUsernames: gd.adminUsernames || [], pinnedItem: gd.pinnedItem || null });
            const old = {}; (nxLsGet('nx_grp_f_' + id) || []).forEach(p => { if (p && p.id) old[p.id] = p; });
            const posts = ps.docs.map(d => Object.assign({}, nxPf(d.data()), { id: d.id })).filter(p => !p.productId);
            posts.forEach(p => { if (!p.fullName && old[p.id] && old[p.id].fullName) p.fullName = old[p.id].fullName; });
            if (posts.length) nxLsPut('nx_grp_f_' + id, posts);
            const msgs = ms.docs.slice().reverse().map(d => {
                const x = d.data();
                return {
                    id: d.id, from: x.senderUsername === myId ? 'me' : 'them', name: x.senderUsername,
                    role: gd.creatorUsername === x.senderUsername ? 'Owner' : 'Member', roleClass: 'role-member', verified: false,
                    avatar: x.senderAvatar || '', text: x.text || '', image: x.image || null, clientId: x.clientId || null, video: x.video || null,
                    mediaArr: x.mediaArr || null, voice: x.voice || null, viewOnce: !!x.viewOnce, viewedBy: x.viewedBy || [],
                    time: x.timestamp && x.timestamp.toMillis ? x.timestamp.toMillis() : Date.now(), reactions: {}, starred: false,
                    replyTo: nxPf(x.replyTo || null), type: x.type || null, postRef: nxPf(x.postRef || null), feedPostId: x.feedPostId || null, status: 'read'
                };
            });
            if (msgs.length) nxLsPut('nx_grp_m_' + id, msgs);
        }
        async function nxPfPage(id) {
            const [pd, ps] = await Promise.all([
                db.collection('pages').doc(id).get(),
                db.collection('posts').where('pageId', '==', id).where('authorPrivate', '==', false).orderBy('timestamp', 'desc').limit(30).get()
            ]);
            if (!pd.exists) return;
            const page = pd.data(), out = [];
            ps.docs.forEach(d => {
                const x = d.data();
                if (x.visible === false) return;
                out.push(Object.assign({}, x, { id: d.id, username: page.name, userProfilePic: page.avatarUrl, pageCategory: page.category || '', isAdmin: false }));
            });
            out.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (tsToMillis(b.timestamp) || Date.now()) - (tsToMillis(a.timestamp) || Date.now()));
            nxLsPut('nx_pc_p_' + id, { v: 1, t: Date.now(), page: nxPf(page), posts: nxPf(out) });
        }
        async function nxPfChannel(id) {
            const c = db.collection('channels').doc(id);
            const [cd, sd, ps] = await Promise.all([
                c.get(),
                c.collection('subscribers').doc(myId).get(),
                c.collection('posts').orderBy('timestamp', 'desc').limit(100).get()
            ]);
            if (!cd.exists) return;
            const d = cd.data(), x = (sd.exists && sd.data()) || {};
            const ch = {
                name: d.name || 'Channel', initials: d.initials || (d.name || '#').slice(0, 2).toUpperCase(), avatarUrl: d.avatarUrl || '', description: d.description || '', category: d.category || '',
                privacy: d.privacy || 'public', link: d.link || ('nexus.app/c/' + id), subscriberCount: Math.max(0, d.subscriberCount || 0), verified: !!d.verified, creatorUsername: d.creatorUsername || '', adminUsernames: d.adminUsernames || []
            };
            const arr = ps.docs.map(p => { const y = p.data({ serverTimestamps: 'estimate' }); return Object.assign({ id: p.id }, nxPf(y), { timestamp: tsToMillis(y.timestamp) || Date.now() }); });
            arr.reverse();
            nxLsPut('nx_pc_c_' + id + '_' + myId, { v: 1, t: Date.now(), ch: ch, member: !!x.subscribedAt, muted: !!x.muted, hasMore: ps.size >= 100, posts: arr.slice(-25) });
        }
        function nxPrefetchComm() {
            try {
                if (!myId || typeof db === 'undefined') return;
                if (navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''))) return;
                const jobs = [];
                const take = (kind, fn) => (nxReadList(kind) || []).slice().reverse().slice(0, NX_PF_MAX).forEach(it => {
                    const k = 'nx_pf_' + kind + '_' + myId + '_' + it.id;
                    let t = 0; try { t = +localStorage.getItem(k) || 0; } catch (e) {}
                    if (Date.now() - t < NX_PF_TTL) return;
                    jobs.push(() => fn(it.id).then(() => { try { localStorage.setItem(k, String(Date.now())); } catch (e) {} }));
                });
                take('group', nxPfGroup); take('page', nxPfPage); take('channel', nxPfChannel);
                (function next() {
                    const j = jobs.shift();
                    if (!j) return;
                    let p; try { p = j(); } catch (e) { p = null; }
                    Promise.resolve(p).catch(e => console.warn('prefetch skipped:', e && e.message)).then(() => setTimeout(next, 120));
                })();
            } catch (e) {}
        }
        window.__nxComm = { paint: nxPaintComm, readList: nxReadList, refreshAll: nxRefreshAllComm, prefetch: nxPrefetchComm, confirmed: nxConfirmed, placeholder: nxPh, hasRows: nxHasRows };
        })();

        function nxEsc(v) { return String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
        function nxCompact(n) {
            n = Number(n) || 0;
            if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B';
            if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
            if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
            return String(n);
        }

        // ===== Empty states for the Pages and Channels tabs =====
        // Shown only after the first load finished and only while the list has no rows,
        // so there is no "nothing here" flash while data is still loading.
        const NX_EMPTY = {
            pages: {
                icon: '<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 7V3.5L18.5 9H13zM8 13h8v2H8v-2zm0 4h8v2H8v-2z"/></svg>',
                title: 'No pages yet',
                text: 'Pages you follow will show up here. Create a page to share updates with your customers and followers.',
                cta: 'Create page',
                act: function () { openPageCreateOverlay(); }
            },
            channels: {
                icon: '<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor"><path d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1zm13.5 2A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>',
                title: 'No channels yet',
                text: 'Channels you subscribe to will show up here. Create a channel to broadcast updates to your audience.',
                cta: 'Create channel',
                act: function () { openChannelCreateOverlay(); }
            }
        };
        const nxEmptyReady = { pages: false, channels: false };
        function nxSyncEmpty(tab) {
            const root = document.getElementById(tab);
            if (!root) return;
            const list = root.querySelector('.pages-vertical-list');
            let el = root.querySelector('.nx-empty');
            const hasRows = !!(list && list.querySelector('.page-list-item'));
            if (!nxEmptyReady[tab] || hasRows) { if (el) el.remove(); return; }
            if (el) return;
            const c = NX_EMPTY[tab];
            el = document.createElement('div');
            el.className = 'nx-empty';
            el.innerHTML = '<div class="nx-empty-ico">' + c.icon + '</div><h3>' + c.title + '</h3><p>' + c.text + '</p><button type="button" class="nx-empty-cta">' + c.cta + '</button>';
            el.querySelector('button').onclick = c.act;
            root.appendChild(el);
        }
        runOnChatsInit(function () {
            // the page DOM is rebuilt on every SPA entry, so (re)attach per entry
            nxEmptyReady.pages = nxEmptyReady.channels = false;
            ['pages', 'channels'].forEach(function (tab) {
                const list = document.querySelector('#' + tab + ' .pages-vertical-list');
                if (list) new MutationObserver(function () { nxSyncEmpty(tab); }).observe(list, { childList: true });
            });
            const C = window.__nxComm;
            if (!C) return;
            // 1) instant: paint the last-known lists synchronously (no network). An empty saved list is never trusted as "nothing here".
            ['group', 'page', 'channel'].forEach(function (k) {
                const cached = myId ? C.readList(k) : null;
                if (cached && cached.length) {
                    C.paint(k, cached);
                    if (k === 'page') nxEmptyReady.pages = true;
                    if (k === 'channel') nxEmptyReady.channels = true;
                }
            });
            ['group', 'page', 'channel'].forEach(function (k) { if (!C.hasRows(k)) C.placeholder(k, 'loading'); });
            nxSyncEmpty('pages'); nxSyncEmpty('channels');
            // 2) background: live data updates the rows in place. "No pages yet" / "No channels yet" appear ONLY when the SERVER confirmed it;
            //    while a list has no rows it shows a skeleton, and a clear "Can't load" + Retry if it still cannot be loaded.
            let _tried = false;
            const settle = function () {
                nxEmptyReady.pages = !!C.confirmed.page; nxEmptyReady.channels = !!C.confirmed.channel;
                ['group', 'page', 'channel'].forEach(function (k) {
                    if (C.confirmed[k] || C.hasRows(k)) C.placeholder(k, null);
                    else C.placeholder(k, _tried ? 'offline' : 'loading');
                });
                nxSyncEmpty('pages'); nxSyncEmpty('channels');
            };
            const allConfirmed = function () { return C.confirmed.group && C.confirmed.page && C.confirmed.channel; };
            let _retry = 0;
            const refresh = function () {
                return C.refreshAll().then(function () {
                    if (_retry >= 1 || allConfirmed()) _tried = true;
                    settle();
                    if (!allConfirmed() && _retry < 4) { _retry++; setTimeout(refresh, 5000 * _retry); }
                });
            };
            refresh().then(function () { (window.requestIdleCallback || function (f) { setTimeout(f, 800); })(C.prefetch); });
            window.__nxCommRetry = function () {
                _tried = false; _retry = 0;
                refresh();
            };
            if (!window.__nxCommOnlineHook) { window.__nxCommOnlineHook = true; window.addEventListener('online', function () { try { window.__nxRefreshAllComm && window.__nxRefreshAllComm().then(function () { if (window.__nxCommSettle) window.__nxCommSettle(); }); } catch (e) {} }); }
            window.__nxCommSettle = settle;
            window.__nxRefreshAllComm = C.refreshAll;
        });
        // a join / leave / follow / unfollow done inside an overlay refreshes the lists when it closes
        if (!window.__nxCommCloseHook) {
            window.__nxCommCloseHook = true;
            let _nxCommT = 0;
            document.addEventListener('nx:overlayclose', function () {
                clearTimeout(_nxCommT);
                _nxCommT = setTimeout(function () { try { window.__nxRefreshAllComm && window.__nxRefreshAllComm(); } catch (e) {} }, 400);
            });
        }

        if (!myId) window.location.href = 'login.html';
        // Jiran Firebase Auth ya farfaɗo session kafin a yi query
        let authReadyResolve;
        const authReadyPromise = new Promise((resolve) => { authReadyResolve = resolve; });
        chatsAuth.onAuthStateChanged((user) => { authReadyResolve(user); });

        let selectedNodes = [];
        let identifiedContacts = new Set(); 
        let currentPortalMode = "menu"; 

        function formatChatTime(ts) {
    if (!ts) return "";
    const now = new Date();
    const msgDate = new Date(ts);
    const diffMin = (now - msgDate) / 60000;

    if (diffMin < 1) return "Now";

    if (now.toDateString() === msgDate.toDateString()) {
        let hours = msgDate.getHours();
        const minutes = msgDate.getMinutes().toString().padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12; hours = hours ? hours : 12;
        return `${hours}:${minutes} ${ampm}`;
    }

    // Kwatanta midnight-to-midnight domin daidaiton kirga kwanaki
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMsgDate = new Date(msgDate.getFullYear(), msgDate.getMonth(), msgDate.getDate());
    const daysDiff = Math.round((startOfToday - startOfMsgDate) / 86400000);

    if (daysDiff === 1) return "Yesterday";

    // Daga kwana 2 zuwa kwana 6 da suka wuce: nuna sunan ranar (Monday, Tuesday, da sauransu)
    // Ba mu wuce kwana 6 ba domin idan mun kai kwana 7, ranar za ta zagayo ta zama
    // daidai da ranar yau, wanda zai rikita mutane.
    if (daysDiff >= 2 && daysDiff <= 6) {
        return msgDate.toLocaleDateString('en-US', { weekday: 'long' });
    }

    const dd = msgDate.getDate().toString().padStart(2, '0');
    const mm = (msgDate.getMonth() + 1).toString().padStart(2, '0');
    return `${dd}/${mm}/${msgDate.getFullYear()}`;
        }

function refreshAllChatTimes() {
    document.querySelectorAll('.time[data-ts]').forEach(el => {
        const ts = parseInt(el.getAttribute('data-ts'), 10);
        if (ts) el.textContent = formatChatTime(ts);
    });
}
let refreshChatTimesInterval = setInterval(refreshAllChatTimes, 30000);

        function b64decodeBytes(str) {
            const binary = atob(str);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            return bytes;
        }
        let myE2EPrivateKeyPromise = null;
        function getMyE2EPrivateKey() {
            if (myE2EPrivateKeyPromise) return myE2EPrivateKeyPromise;
            myE2EPrivateKeyPromise = (async () => {
                const storedPriv = localStorage.getItem('nexus_e2e_priv_' + myId);
                if (!storedPriv) return null;
                const privJwk = JSON.parse(storedPriv);
                return crypto.subtle.importKey('jwk', privJwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey', 'deriveBits']);
            })();
            return myE2EPrivateKeyPromise;
        }
        const e2eSharedKeyCache = {};
        function getSharedKeyWithPeer(peerId) {
            if (e2eSharedKeyCache[peerId]) return e2eSharedKeyCache[peerId];
            const p = (async () => {
                try {
                    const myPrivateKey = await getMyE2EPrivateKey();
                    if (!myPrivateKey) return null;
                    const peerDoc = await db.collection('users').doc(peerId).get();
                    const peerData = peerDoc.data();
                    if (!peerData || !peerData.e2ePublicKey) return null;
                    const peerPubKey = await crypto.subtle.importKey('jwk', peerData.e2ePublicKey, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
                    return await crypto.subtle.deriveKey(
                        { name: 'ECDH', public: peerPubKey }, myPrivateKey,
                        { name: 'AES-GCM', length: 256 }, false, ['decrypt']
                    );
                } catch (e) { console.error('getSharedKeyWithPeer error:', e); return null; }
            })();
            e2eSharedKeyCache[peerId] = p;
            return p;
        }
        async function decryptLastMessagePreview(peerId, encData) {
            try {
                const key = await getSharedKeyWithPeer(peerId);
                if (!key) return null;
                const iv = b64decodeBytes(encData.iv);
                const ctBytes = b64decodeBytes(encData.ciphertext);
                const ptBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ctBytes);
                const jsonStr = new TextDecoder().decode(ptBuf);
                try { return JSON.parse(jsonStr).text || jsonStr; }
                catch (e) { return jsonStr; }
            } catch (e) { console.error('decryptLastMessagePreview error:', e); return null; }
        }

            // ===== JERIN CHATS: cache-first (kamar WhatsApp) =====
        function npChatsKey() { return 'np_chats_v1_' + myId; }
        function npPeers() { try { return JSON.parse(localStorage.getItem('np_peers_v1') || '{}'); } catch (e) { return {}; } }
        function npSavePeer(u, d) { try { const m = npPeers(); m[u] = d; localStorage.setItem('np_peers_v1', JSON.stringify(m)); } catch (e) {} }
        function npCapName(n) { return String(n).split(' ').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); }
        function npEscHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
        let __npChatsSig = '';
        const __npPeerFetching = {};

        function npChatRowHtml(r, peer) {
            const rawUser = r.rawUser;
            const initialName = (peer && peer.name) ? npEscHtml(peer.name) : rawUser.charAt(0).toUpperCase() + rawUser.slice(1);
            const hasPic = !!(peer && peer.pic);
            const pic = hasPic ? peer.pic : window.NX_AV_BLANK;
            const shownPic = (hasPic && window.npThumbUrl) ? window.npThumbUrl(peer.pic) : pic;
            const unreadLabel = r.unreadNum > 99 ? '99+' : r.unreadNum;
            const personalChatHref = `chat-interior.html?with=${encodeURIComponent(rawUser)}&avatar=${encodeURIComponent(pic)}`;
            return `
                <a href="${personalChatHref}" class="chat-item" id="chat-link-${rawUser}">
                    <div class="profile-stack" id="stack-${rawUser}" data-online="${peer && peer.online ? 'true' : 'false'}"
                         data-avatar-kind="personal" data-avatar-key="${rawUser}"
                         data-chat-href="${personalChatHref}"
                         data-info-href="me.html?user=${encodeURIComponent(rawUser)}"
                         onclick="handleAvatarTap(event)">
                        <img src="${shownPic}" data-orig="${pic}" onerror="npThumbFail(this)" id="avatar-${rawUser}" class="user-img">
                    </div>
                    <div class="chat-details">
                        <div class="chat-header"><span class="name" id="name-${rawUser}">${initialName}</span><span class="time" data-ts="${r.lastMessageTime || ''}">${formatChatTime(r.lastMessageTime)}</span></div>
                        <div class="chat-sub"><p class="preview-text" id="preview-${rawUser}">${npEscHtml(r.lastMsg)}</p>${r.unreadNum > 0 ? `<span class="wa-unread-badge">${unreadLabel}</span>` : ''}</div>
                    </div>
                </a>`;
        }

        function npApplyPeer(rawUser, d) {
            const nameSpan = document.getElementById('name-' + rawUser);
            if (nameSpan && d.name) nameSpan.textContent = d.name;
            const overlayNameSpan = document.getElementById('overlay-name-' + rawUser);
            if (overlayNameSpan && d.name) overlayNameSpan.textContent = d.name;
            const stackEl = document.getElementById('stack-' + rawUser);
            if (d.pic) {
                const img = document.getElementById('avatar-' + rawUser);
                if (img) { img.setAttribute('data-orig', d.pic); img.src = window.npThumbUrl ? window.npThumbUrl(d.pic) : d.pic; }
                const overlayImg = document.getElementById('overlay-avatar-' + rawUser);
                if (overlayImg) overlayImg.src = d.pic;
                if (stackEl) stackEl.setAttribute('data-chat-href', `chat-interior.html?with=${encodeURIComponent(rawUser)}&avatar=${encodeURIComponent(d.pic)}`);
            }
            if (stackEl) stackEl.setAttribute('data-online', d.online ? 'true' : 'false');
        }

        function npFetchPeer(rawUser) {
            if (__npPeerFetching[rawUser]) return;
            __npPeerFetching[rawUser] = true;
            db.collection('users').doc(rawUser).get().then(function (userDoc) {
                if (!userDoc.exists) return;
                const u = userDoc.data();
                const fullName = u.fullName || u.name || u.username;
                const d = { name: fullName ? npCapName(fullName) : '', pic: u.userProfilePic || '', online: u.isOnline === true, ts: Date.now() };
                npSavePeer(rawUser, d);
                npApplyPeer(rawUser, d);
            }).catch(function () {}).then(function () { __npPeerFetching[rawUser] = false; });
        }

        function npAfterRender(rows) {
            const peers = npPeers();
            rows.forEach(function (r) {
                if (r.enc) {
                    decryptLastMessagePreview(r.rawUser, r.enc).then(function (decrypted) {
                        if (decrypted) {
                            const el = document.getElementById('preview-' + r.rawUser);
                            if (el) el.textContent = decrypted.length > 60 ? decrypted.substring(0, 60) + '…' : decrypted;
                        }
                    });
                }
                const p = peers[r.rawUser];
                if (!p || !p.ts || (Date.now() - p.ts) > 120000) npFetchPeer(r.rawUser);
            });
        }

        function npRenderChatRows(rows, fromCache) {
            const container = document.getElementById('chats-list-container');
            if (!container) return false;
            const sig = JSON.stringify(rows.map(function (r) { return [r.rawUser, r.lastMsg, r.lastMessageTime, r.unreadNum]; }));
            if (!fromCache && sig === __npChatsSig && container.childElementCount) return false;
            __npChatsSig = sig;
            if (!rows.length) {
                container.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No messages yet</p>';
                return true;
            }
            const peers = npPeers();
            container.innerHTML = rows.map(function (r) { return npChatRowHtml(r, peers[r.rawUser]); }).join('');
            return true;
        }

        function npPaintChatsFromCache() {
            let rows = null;
            try { rows = JSON.parse(localStorage.getItem(npChatsKey()) || 'null'); } catch (e) {}
            if (!Array.isArray(rows) || !rows.length) return;
            let unread = 0;
            rows.forEach(function (r) { identifiedContacts.add(r.rawUser); if (r.unreadNum > 0) unread++; });
            npRenderChatRows(rows, true);
            npAfterRender(rows);
            updateSmartBtnBadge('personal', unread);
        }
        runOnChatsInit(npPaintChatsFromCache);

        function renderPersonalChats(snapshot) {
            let unreadSenderCount = 0;
            identifiedContacts.clear();
            const rows = [];
            snapshot.forEach(function (doc) {
                const chatId = doc.id;
                if (!chatId.includes(myId)) return;
                const parts = chatId.split('__');
                if (parts.length < 2) return;
                const rawUser = parts[0] === myId ? parts[1] : parts[0];
                if (!rawUser || rawUser === myId) return;
                const data = doc.data();
                const unreadNum = data.unreadCount && data.unreadCount[myId] > 0 ? data.unreadCount[myId] : 0;
                rows.push({
                    rawUser: rawUser,
                    lastMsg: data.lastMessage || 'Tap to open chat',
                    lastMessageTime: data.lastMessageTime || '',
                    unreadNum: unreadNum,
                    enc: (data.lastMessageEnc && data.lastMessageEnc.ciphertext) ? data.lastMessageEnc : null
                });
                identifiedContacts.add(rawUser);
                if (unreadNum > 0) unreadSenderCount++;
            });
            rows.sort(function (a, b) { return new Date(b.lastMessageTime || 0) - new Date(a.lastMessageTime || 0); });
            const changed = npRenderChatRows(rows, false);
            try { localStorage.setItem(npChatsKey(), JSON.stringify(rows)); } catch (e) {}
            if (changed) npAfterRender(rows);
            injectRealFirebaseContacts();
            updateSmartBtnBadge('personal', unreadSenderCount);
        }        

     function injectRealFirebaseContacts() {
            const listBody = document.getElementById('carpet-contacts-list');
            const searchEl = document.getElementById('gioSearchInput');
            const q = searchEl ? searchEl.value.trim().toLowerCase() : '';
            const srcList = gioContacts || [];
            let list = srcList.slice();
            if (q) list = list.filter(f => f.fullName.toLowerCase().includes(q));

            listBody.innerHTML = '';

            if (gioLoadState === 'loading' && !gioContacts) {
                listBody.innerHTML = '<p style="text-align:center; padding:30px; color:#666; font-size: var(--nx-fs-m);">Loading your friends…</p>';
                return;
            }
            if (gioLoadState === 'error' && !gioContacts) {
                listBody.innerHTML = '<div style="text-align:center; padding:30px; color:#888; font-size: var(--nx-fs-m);">Couldn\'t load your friends.<div onclick="gioLoadContacts()" style="display:inline-block; margin-top:14px; padding:10px 22px; border-radius:20px; background:rgba(255,255,255,0.08); color:#fff; cursor:pointer;">Try again</div></div>';
                return;
            }
            if (srcList.length === 0) {
                listBody.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No friends yet — when you and someone follow each other, they\'ll show up here automatically.</p>';
                return;
            }
            if (list.length === 0) {
                listBody.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No contacts match this search</p>';
                return;
            }

            // Ainihin friendRowHtml() layout (.friend-row-flex / .chat-item /
            // .profile-stack / .chat-details / .preview-text) — daidai
            // yadda Friends tab ke nunawa, kawai an kara ƙaramin checkmark
            // badge domin selection maimakon cikakken row highlight.
            list.forEach(f => {
                const contactUsername = f.otherUser;
                const isSelected = selectedNodes.includes(contactUsername);
                const statusLine = lastSeenLabel(f.isOnline, f.lastSeenMillis, f.isDeleted, f.isDeactivated);

                listBody.insertAdjacentHTML('beforeend', `
                    <div class="friend-row-flex" data-contact="${contactUsername}" onclick="toggleNodeSelection(this, '${contactUsername}')">
                        <div class="chat-item" style="flex:1;">
                            <div class="profile-stack" style="position:relative;">
                                <img src="${f.avatarUrl}" id="overlay-avatar-${contactUsername}" class="user-img">
                                <div class="gio-check-badge" style="display:${isSelected ? 'flex' : 'none'};">
                                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#050505" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                                </div>
                            </div>
                            <div class="chat-details">
                                <span class="name" id="overlay-name-${contactUsername}">${f.fullName}</span>
                                <p class="preview-text" style="margin:0;">${statusLine}</p>
                            </div>
                        </div>
                    </div>
                `);
            });
        } 
        function filterInviteContacts(query) {
            injectRealFirebaseContacts();
        }

        // ---- Invite picker: loads its OWN contact list straight from Firestore, so it never depends on the
        // Friends tab having been opened, on its DOM, or on timing. Contacts = real friends (friends docs)
        // + people you follow each other with. A failed load shows a Retry, never a false "No friends yet".
        let gioContacts = null;      // null = not loaded, [] = loaded and genuinely empty
        let gioLoadState = 'idle';   // idle | loading | error | done
        let gioLoadSeq = 0;
        async function gioLoadContacts() {
            const seq = ++gioLoadSeq;
            gioLoadState = 'loading'; injectRealFirebaseContacts();
            try {
                await authReadyPromise;
                if (!myId) throw new Error('not signed in');
                const [fSnap, outSnap, inSnap] = await Promise.all([
                    db.collection('friends').where('users', 'array-contains', myId).get(),
                    db.collection('follows').where('follower', '==', myId).get(),
                    db.collection('follows').where('following', '==', myId).get()
                ]);
                const ids = new Set();
                fSnap.forEach(d => { const u = (d.data().users || []).find(x => x !== myId); if (u) ids.add(u); });
                const iFollow = new Set(); outSnap.forEach(d => { const u = d.data().following; if (u) iFollow.add(u); });
                inSnap.forEach(d => { const u = d.data().follower; if (u && iFollow.has(u)) ids.add(u); });
                ids.delete(myId);
                const list = await Promise.all([...ids].map(async u => {
                    let d = {}; try { const s = await db.collection('users').doc(u).get(); d = s.exists ? s.data() : {}; } catch (e) {}
                    return {
                        otherUser: u,
                        fullName: capName(d.fullName || d.name || d.username || u),
                        avatarUrl: d.userProfilePic || window.NX_AV_BLANK,
                        isOnline: d.isOnline === true,
                        lastSeenMillis: tsToMillis(d.lastSeen),
                        isDeleted: d.isDeleted === true,
                        isDeactivated: d.isDeactivated === true
                    };
                }));
                if (seq !== gioLoadSeq) return;
                list.sort((a, b) => a.fullName.localeCompare(b.fullName));
                gioContacts = list; gioLoadState = 'done';
            } catch (e) {
                console.error('Invite picker: could not load contacts', e);
                if (seq !== gioLoadSeq) return;
                gioLoadState = 'error';
            }
            injectRealFirebaseContacts(); renderSelectedChips();
        }

        async function openGroupInviteOverlay(mode) {
            if (navigator.vibrate) navigator.vibrate([15, 10, 15]);
            currentPortalMode = mode;
            selectedNodes = [];
            const titles = { group: 'New Group', page: 'New Page', channel: 'New Channel' };
            document.getElementById('gioTitle').textContent = titles[mode] || 'New';
            document.getElementById('gioSearchInput').value = '';
            document.getElementById('groupInviteOverlay').classList.add('gio-open');
            gioContacts = null;
            renderSelectedChips();
            gioLoadContacts();
        }

        function closeGroupInviteOverlay() {
            document.getElementById('groupInviteOverlay').classList.remove('gio-open');
        }  

       function toggleNodeSelection(element, contact) {
            if(navigator.vibrate) navigator.vibrate(12);
            const badge = element.querySelector('.gio-check-badge');
            if (selectedNodes.includes(contact)) {
                selectedNodes = selectedNodes.filter(id => id !== contact);
                if (badge) badge.style.display = 'none';
            } else {
                selectedNodes.push(contact);
                if (badge) badge.style.display = 'flex';
            }
            renderSelectedChips();
        }

        function removeSelectedNode(contact) {
            if(navigator.vibrate) navigator.vibrate(10);
            selectedNodes = selectedNodes.filter(id => id !== contact);
            document.querySelectorAll('.friend-row-flex').forEach(node => {
                if (node.getAttribute('data-contact') === contact) {
                    const badge = node.querySelector('.gio-check-badge');
                    if (badge) badge.style.display = 'none';
                }
            });
            renderSelectedChips();
        } 

       function renderSelectedChips() {
            const stack = document.getElementById('gioStack');
            const btn = document.getElementById('portalSubmitActionButton');
            const subtitle = document.getElementById('gioSubtitle');
            const countEl = document.getElementById('gioCount');
            if (!stack) return;
            const MAXV = 3;
            const shown = selectedNodes.slice(0, MAXV);
            let html = shown.map(u => {
                const avatarEl = document.getElementById(`overlay-avatar-${u}`);
                const src = avatarEl ? avatarEl.src : window.NX_AV_BLANK;
                return `<span class="nx-av" style="--nx-av:67px;" onclick="removeSelectedNode('${u}')"><img src="${src}"></span>`;
            }).join('');
            if (selectedNodes.length > MAXV) html += `<span class="nx-av" style="--nx-av:67px;"><i style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;box-sizing:content-box;border:var(--nx-av-p) solid #050505;border-radius:50%;background:#262626;color:#fde08d;font-style:normal;font-weight:700;font-size:22px;position:relative;z-index:2">+${selectedNodes.length - MAXV}</i></span>`;
            html += `<span class="gio-plus" onclick="var i=document.getElementById('gioSearchInput'); if(i) i.focus();">+</span>`;
            stack.innerHTML = html;
            if (countEl) countEl.textContent = selectedNodes.length === 0 ? 'Select people' : (selectedNodes.length === 1 ? '1 person selected' : `${selectedNodes.length} people selected`);
            if (subtitle) subtitle.textContent = 'Tap friends below to add or remove';
            if (btn) {
                btn.style.opacity = selectedNodes.length ? '1' : '0.4';
                btn.style.pointerEvents = selectedNodes.length ? 'auto' : 'none';
            }
        } 
        function openCarpetPortal() {
            if(navigator.vibrate) navigator.vibrate([15, 10, 15]);
            backToPortalMenu(); 
            document.getElementById('carpetPortal').classList.add('unrolled');
        }

        
      document.addEventListener('click', function(e) {
    const portal = document.getElementById('carpetPortal');
    if (!portal) return; // an bar chats.html zuwa wata page ta SPA — babu abinda za a yi
    const plusBtn = e.target.closest('[onclick="openCarpetPortal()"]');
    if (!portal.contains(e.target) && !plusBtn) {
        closeCarpetPortal();
    }
});
        
        
        function closeCarpetPortal() {
            document.getElementById('carpetPortal').classList.remove('unrolled');
        }

       function triggerOptionAction(action) {
            if(navigator.vibrate) navigator.vibrate(15);
            
            if (action === 'status') {
                closeCarpetPortal();
                openStoryViewer('my-status');
                return;
            }

            closeCarpetPortal();
            openGroupInviteOverlay(action);
        } 

        function backToPortalMenu() {
            if(navigator.vibrate) navigator.vibrate(10);
            currentPortalMode = "menu";
            selectedNodes = [];
            document.querySelectorAll('.cyber-contact-node').forEach(node => node.classList.remove('selected'));
            renderSelectedChips();
            
            document.getElementById('portalMainMenuOptions').style.display = 'flex';
            document.getElementById('portalContactsSubView').style.display = 'none';
            document.getElementById('portalBackBtn').style.display = 'none';
            document.getElementById('portalMainHeadline').textContent = "";
        }

        // Wannan array din yana zama a memory kadai (babu sessionStorage
        // bukata yanzu) tunda create-overlay din yanzu suna a wannan page
        // guda daya da groupInviteOverlay — Phase 2/3 (page/channel) za su
        // sake amfani da wannan array guda daya.
        let pendingInvites = [];

        function initializeGroupFromOverlay() {
            if(selectedNodes.length === 0) return alert("Zaɓi aƙalla mutum ɗaya kafin ka ci gaba.");
            pendingInvites = selectedNodes.map(username => {
                const avatarEl = document.getElementById(`overlay-avatar-${username}`);
                return { username, avatarUrl: avatarEl ? avatarEl.src : '' };
            });
            closeGroupInviteOverlay();
           if (currentPortalMode === 'group') {
                openGroupCreateOverlay();
            } else if (currentPortalMode === 'page') {
                openPageCreateOverlay();
            } else if (currentPortalMode === 'channel') {
                openChannelCreateOverlay();
            } 
    }

        // ================================================================
        // GROUP CREATE OVERLAY — Phase 1 logic (daga group-create.html,
        // an daidaita don amfani da 'db', 'myId', 'authReadyPromise' da
        // suka riga sun wanzu a babban script na chats.html).
        // ================================================================
        let gcoSelectedPrivacy = 'public';
        let gcoSlugCheckToken = 0;
        let gcoSelectedCategory = 'General';
        // ================================================================
        // SHARED CREATE-OVERLAY BUILDER (Group / Page / Channel)
        // One markup template + one set of helpers drive all three overlays.
        // Styles live in create-overlay.css. To change the design or add a
        // field, edit nxcBuild() / create-overlay.css ONCE — all three follow.
        // Per-kind differences are only in NXC_CFG below.
        // ================================================================
        const NXC_AD_LABELS = ['Off', '24 hours', '7 days', '30 days', '90 days'];
        const NXC_AD_SECONDS = [0, 86400, 604800, 2592000, 7776000];
        const NXC_AD = { gco: 0, pco: 0, cco: 0 };   // chosen auto-delete seconds per overlay
        const NXC_CHECK_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#050505" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>';
        const NXC_ICON = {
            globe: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
            lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
            home: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M12 20v-5"/><circle cx="12" cy="13" r="1.6"/></svg>',
            info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fde08d" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>'
        };
        const NXC_PUBLIC = ['public', 'Anyone can find and join via link or search', 'globe'];
        const NXC_PRIVATE = ['private', 'Only people with an invite link can join', 'lock'];
        const NXC_CFG = {
            group:   { p: 'gco', overlay: 'groupCreateOverlay',   title: 'New Group',   noun: 'group',   typeLabel: 'Group type', memberWord: 'member',   invitee: 'Will be added',
                       close: 'closeGroupCreateOverlay',   create: 'gcoCreateGroup',   autoDelete: true,
                       types: [NXC_PUBLIC.concat('Public Group'), NXC_PRIVATE.concat('Private Group'),
                               ['family', 'Private, with a family fund, elders, aid requests and verified relatives', 'home', 'Family Group']] },
            page:    { p: 'pco', overlay: 'pageCreateOverlay',    title: 'New Page',    noun: 'page',    typeLabel: '',           memberWord: 'follower', invitee: 'Will follow',
                       close: 'closePageCreateOverlay',    create: 'pcoCreatePage',    autoDelete: false,
                       types: null, info: 'Pages are always public and discoverable — anyone can find and follow this page.' },
            channel: { p: 'cco', overlay: 'channelCreateOverlay', title: 'New Channel', noun: 'channel', typeLabel: 'Channel type', memberWord: 'member', invitee: 'Will be added',
                       close: 'closeChannelCreateOverlay', create: 'ccoCreateChannel', autoDelete: true,
                       types: [NXC_PUBLIC.concat('Public Channel'), NXC_PRIVATE.concat('Private Channel')] }
        };
        const NXC_BY_PREFIX = { gco: 'group', pco: 'page', cco: 'channel' };

        function nxcBuild(kind) {
            const c = NXC_CFG[kind], p = c.p;
            const camera = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fde08d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
            const chev = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
            let html = '';
            html += '<header class="cfo-header"><div class="cfo-back-trigger" onclick="' + c.close + '()"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><path d="M11 17l-5-5 5-5M18 12H6"/></svg></div><h1>' + c.title + '</h1></header>';
            // description is no longer shown, but the field stays (hidden) so the existing JS/Firestore contract is unchanged
            html += '<textarea id="' + p + 'Desc" hidden></textarea><span id="' + p + 'DescCount" hidden>0</span>';
            html += '<div class="cfo-card cfo-top">' +
                '<div class="cfo-av-wrap" onclick="showToast(\'Photo upload isn\\\'t wired up yet — the ' + c.noun + ' will use its initials as an icon for now.\')">' +
                    '<div class="nx-av cfo-av"><div class="cfo-av-in"><span id="' + p + 'AvIcon">' + camera + '</span><span id="' + p + 'AvIni" style="display:none"></span></div></div>' +
                    '<div class="cfo-av-plus"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#050505" stroke-width="3.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div>' +
                '</div>' +
                '<div class="cfo-name-col">' +
                    '<input type="text" class="cfo-name-input" id="' + p + 'Name" placeholder="' + c.noun.charAt(0).toUpperCase() + c.noun.slice(1) + ' name" maxlength="30" oninput="' + p + 'OnNameInput();" autocomplete="off">' +
                    '<div class="field-meta"><div class="slug-preview" id="' + p + 'SlugPreview"></div><div class="char-count"><span id="' + p + 'NameCount">0</span>/30</div></div>' +
                '</div></div>';
            if (c.autoDelete) {
                html += '<div class="cfo-card cfo-ad-row" onclick="nxcToggleAD(\'' + p + '\')">' +
                    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8" stroke-dasharray="3 3"/><path d="M12 13l3-3M10 3h4"/></svg>' +
                    '<span class="cfo-ad-title">Auto-Delete Messages</span><span class="cfo-ad-val" id="' + p + 'AdVal">Off ' + chev + '</span></div>' +
                    '<div class="cfo-ad-panel"><div class="cfo-ad-head"><b>Auto-delete</b><span class="cfo-ad-badge" id="' + p + 'AdBadge">Off</span></div>' +
                    '<div class="cfo-ad-sub">Slide to choose when messages disappear.</div>' +
                    '<input type="range" class="cfo-ad-range" id="' + p + 'AdRange" min="0" max="4" step="1" value="0" oninput="nxcPickAD(\'' + p + '\', this.value)">' +
                    '<div class="cfo-ad-ticks" id="' + p + 'AdTicks"><span>Off</span><span>24h</span><span>7d</span><span>30d</span><span>90d</span></div></div>' +
                    '<div class="cfo-hint">Automatically delete messages in this ' + c.noun + ' for everyone after a period of time.</div>';
            }
            html += '<div class="section-label">Category</div><div class="category-scroll" id="' + p + 'CategoryScroll"></div>';
            if (c.types) {
                html += '<div class="section-label">' + c.typeLabel + '</div><div class="cfo-card cfo-list">';
                c.types.forEach(function (t, i) {
                    const key = t[0], Key = key.charAt(0).toUpperCase() + key.slice(1);
                    html += '<div class="privacy-row" onclick="' + p + 'SetPrivacy(\'' + key + '\')"><div class="privacy-icon">' + NXC_ICON[t[2]] + '</div>' +
                        '<div class="privacy-text"><h3>' + t[3] + '</h3><p>' + t[1] + '</p></div><div class="radio-dot' + (i === 0 ? ' checked' : '') + '" id="' + p + 'Radio' + Key + '"></div></div>';
                });
                html += '</div>';
            } else if (c.info) {
                html += '<div class="cfo-card cfo-info">' + NXC_ICON.info + '<span>' + c.info + '</span></div>';
            }
            html += '<div class="section-label" id="' + p + 'MembersLabel">1 ' + c.memberWord + '</div><div class="cfo-card cfo-list" id="' + p + 'MembersList"></div>';
            html += '<div class="cfo-hint">You\'ll be the permanent owner and admin of this ' + c.noun + ' — that can\'t be transferred or taken over by anyone else.</div>';
            html += '<div class="error-banner" id="' + p + 'ErrorBanner"></div>';
            html += '<div class="cfo-fab disabled" id="' + p + 'CreateBtn" onclick="' + c.create + '()"></div>';
            return html;
        }

        // Build the overlay once (lazy, so it works however the page/router loads us).
        function nxcEnsure(kind) {
            const c = NXC_CFG[kind], el = document.getElementById(c.overlay);
            if (el && !el.dataset.built) { el.innerHTML = nxcBuild(kind); el.dataset.built = '1'; }
            return el;
        }
        function nxcOpen(kind)  { const el = nxcEnsure(kind); el.classList.add('cfo-open'); }
        function nxcClose(kind) { const el = document.getElementById(NXC_CFG[kind].overlay); if (el) el.classList.remove('cfo-open'); }

        function nxcSetBtn(p, state) {
            document.getElementById(p + 'CreateBtn').innerHTML = state === 'busy' ? '<span class="cfo-spin"></span>' : NXC_CHECK_SVG;
        }
        function nxcToggleAD(p) { document.getElementById(NXC_CFG[NXC_BY_PREFIX[p]].overlay).classList.toggle('cfo-ad-open'); }
        function nxcPickAD(p, v) {
            const rng = document.getElementById(p + 'AdRange'); if (!rng) return;
            v = parseInt(v, 10) || 0;
            NXC_AD[p] = NXC_AD_SECONDS[v];
            rng.value = v;
            rng.style.setProperty('--cfo-fill', (v * 25) + '%');
            document.getElementById(p + 'AdBadge').textContent = NXC_AD_LABELS[v];
            document.getElementById(p + 'AdVal').firstChild.nodeValue = NXC_AD_LABELS[v] + ' ';
            document.querySelectorAll('#' + p + 'AdTicks span').forEach(function (el, i) { el.classList.toggle('on', i === v); });
        }
        function nxcSyncAvatar(p) {
            const name = (document.getElementById(p + 'Name').value || '').trim();
            const ini = name.split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
            document.getElementById(p + 'AvIcon').style.display = ini ? 'none' : '';
            const el = document.getElementById(p + 'AvIni');
            el.style.display = ini ? '' : 'none';
            el.textContent = ini;
        }
        function nxcRenderMembers(p) {
            const c = NXC_CFG[NXC_BY_PREFIX[p]];
            const list = document.getElementById(p + 'MembersList'), label = document.getElementById(p + 'MembersLabel');
            if (!list || !label) return;
            const total = 1 + pendingInvites.length;
            label.textContent = total + ' ' + c.memberWord + (total === 1 ? '' : 's');
            const me = (typeof currentUserProfile !== 'undefined' && currentUserProfile) || {};
            const rowHtml = function (img, name, role) {
                return '<div class="cfo-mem"><div class="nx-av"><img src="' + (img || window.NX_AV_BLANK) + '"></div><div><b>' + nxEsc(name) + '</b><span>' + role + '</span></div></div>';
            };
            list.innerHTML = rowHtml(me.profileImg, me.fullName || myId || 'You', 'Owner · admin') +
                pendingInvites.map(function (inv) { return rowHtml(inv.avatarUrl, inv.username, c.invitee); }).join('');
        }
        // Common reset used by every open*CreateOverlay()
        function nxcResetUI(p) {
            nxcSetBtn(p, 'idle');
            document.getElementById(p + 'CreateBtn').classList.add('disabled');
            nxcPickAD(p, 0);
            document.getElementById(NXC_CFG[NXC_BY_PREFIX[p]].overlay).classList.remove('cfo-ad-open');
            nxcSyncAvatar(p);
            nxcRenderMembers(p);
        }

        function gcoRenderCategories() {
            nxcEnsure('group');
            const sc = document.getElementById('gcoCategoryScroll');
            if (!sc) return;
            if (!sc.dataset.bound) {
                sc.dataset.bound = '1';
                sc.addEventListener('click', function (ev) {
                    const chip = ev.target.closest('.category-chip'); if (!chip) return;
                    gcoSelectedCategory = chip.dataset.cat;
                    sc.querySelectorAll('.category-chip').forEach(function (el) { el.classList.toggle('selected', el.dataset.cat === gcoSelectedCategory); });
                });
            }
            sc.innerHTML = (window.__nxGS ? window.__nxGS.CATS() : ['General']).map(function (cat) {
                return '<div class="category-chip' + (cat === gcoSelectedCategory ? ' selected' : '') + '" data-cat="' + cat + '">' + cat + '</div>';
            }).join('');
        }

        function openGroupCreateOverlay() {
            nxcEnsure('group');
            document.getElementById('gcoName').value = '';
            document.getElementById('gcoDesc').value = '';
            gcoSelectedPrivacy = 'public';
            gcoSelectedCategory = 'General';
            gcoRenderCategories();
            gcoSetPrivacy('public');
            gcoUpdateCounts();
            document.getElementById('gcoSlugPreview').textContent = '';
            document.getElementById('gcoSlugPreview').className = 'slug-preview';
            gcoClearError();
            nxcResetUI('gco');
            nxcOpen('group');
        }

        function closeGroupCreateOverlay() { nxcClose('group'); }

        function gcoRenderPendingInvites() { nxcRenderMembers('gco'); }

        function gcoSetPrivacy(type) {
            gcoSelectedPrivacy = type;
            document.getElementById('gcoRadioPublic').classList.toggle('checked', type === 'public');
            document.getElementById('gcoRadioPrivate').classList.toggle('checked', type === 'private');
            document.getElementById('gcoRadioFamily').classList.toggle('checked', type === 'family');
        }

        function slugify(name) {
            return name.toLowerCase().trim()
                .replace(/[^a-z0-9\s-]/g, '')
                .replace(/\s+/g, '-')
                .replace(/-+/g, '-')
                .replace(/^-|-$/g, '')
                .slice(0, 40);
        }

        function gcoUpdateCounts() {
            document.getElementById('gcoNameCount').textContent = document.getElementById('gcoName').value.length;
            document.getElementById('gcoDescCount').textContent = document.getElementById('gcoDesc').value.length;
        }

        function gcoOnNameInput() {
            gcoUpdateCounts();
            nxcSyncAvatar('gco');
            const name = document.getElementById('gcoName').value.trim();
            const btn = document.getElementById('gcoCreateBtn');
            const preview = document.getElementById('gcoSlugPreview');

            if (!name) {
                btn.classList.add('disabled');
                preview.textContent = '';
                preview.className = 'slug-preview';
                return;
            }

            const slug = slugify(name) || 'group';
            preview.className = 'slug-preview';
            preview.innerHTML = '<span class="slug-spinner"></span> nexus.app/g/' + slug;
            btn.classList.add('disabled');

            const myToken = ++gcoSlugCheckToken;
            clearTimeout(window._gcoSlugDebounce);
            window._gcoSlugDebounce = setTimeout(async () => {
                try {
                    const doc = await db.collection('groups').doc(slug).get();
                    if (myToken !== gcoSlugCheckToken) return;
                    if (doc.exists) {
                        preview.className = 'slug-preview taken';
                        preview.textContent = 'nexus.app/g/' + slug + ' — already taken, a number will be added automatically';
                    } else {
                        preview.className = 'slug-preview available';
                        preview.textContent = 'nexus.app/g/' + slug + ' — available';
                    }
                    btn.classList.remove('disabled');
                } catch (e) {
                    if (myToken !== gcoSlugCheckToken) return;
                    preview.className = 'slug-preview';
                    preview.textContent = '';
                    btn.classList.remove('disabled');
                }
            }, 400);
        }

        function gcoShowError(msg) {
            const banner = document.getElementById('gcoErrorBanner');
            banner.textContent = msg;
            banner.classList.add('show');
        }
        function gcoClearError() { document.getElementById('gcoErrorBanner').classList.remove('show'); }

        async function gcoFindAvailableSlug(baseSlug) {
            let slug = baseSlug;
            let attempt = 0;
            while (attempt < 8) {
                const doc = await db.collection('groups').doc(slug).get();
                if (!doc.exists) return slug;
                attempt++;
                slug = baseSlug + '-' + Math.random().toString(36).slice(2, 6);
            }
            return baseSlug + '-' + Date.now().toString(36);
        }

        async function gcoCreateGroup() {
            gcoClearError();
            const name = document.getElementById('gcoName').value.trim();
            const desc = document.getElementById('gcoDesc').value.trim();
            if (!name) return;
            if (!myId) { gcoShowError('You need to be signed in to create a group.'); return; }

            const btn = document.getElementById('gcoCreateBtn');
            btn.classList.add('disabled');
            nxcSetBtn('gco', 'busy');

            try {
                const authUser = await authReadyPromise;
                if (!authUser) { gcoShowError('You need to be signed in to create a group.'); nxcSetBtn('gco', 'idle'); btn.classList.remove('disabled'); return; }

                const baseSlug = slugify(name) || 'group';
                const finalSlug = await gcoFindAvailableSlug(baseSlug);
                const initials = name.trim().slice(0, 2).toUpperCase();

                await db.collection('groups').doc(finalSlug).set({
                    name: name,
                    initials: initials,
                    description: desc,
                    privacy: gcoSelectedPrivacy === 'family' ? 'private' : gcoSelectedPrivacy,
                    category: gcoSelectedCategory,
                    autoDeleteSeconds: NXC_AD.gco,
                    searchKeys: window.__nxGS ? window.__nxGS.keysFor(name) : [],
                    lastActivityAt: firebase.firestore.FieldValue.serverTimestamp(),
                    link: 'nexus.app/g/' + finalSlug,
                    memberCount: 1 + pendingInvites.length,
                    creatorUsername: myId,
                    adminUsernames: [myId],
                    ...(gcoSelectedPrivacy === 'family' ? { type: 'family', elders: [myId], treasurer: myId } : {}),
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });

                await db.collection('groups').doc(finalSlug).collection('members').doc(myId).set({
                    joinedAt: firebase.firestore.FieldValue.serverTimestamp(),
                    role: 'owner'
                });

                await db.collection('users').doc(myId).collection('myGroups').doc(finalSlug)
                    .set({ joinedAt: firebase.firestore.FieldValue.serverTimestamp() });

                await Promise.all(pendingInvites.map(async inv => {
                    await db.collection('groups').doc(finalSlug).collection('members').doc(inv.username).set({
                        joinedAt: firebase.firestore.FieldValue.serverTimestamp(),
                        role: 'member'
                    });
                    await db.collection('users').doc(inv.username).collection('myGroups').doc(finalSlug)
                        .set({ joinedAt: firebase.firestore.FieldValue.serverTimestamp() });
                }));

                pendingInvites = [];
                const newGroupUrl = 'group.html?group=' + encodeURIComponent(finalSlug) + (gcoSelectedPrivacy === 'family' ? '&familysetup=1' : '');
                if (window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') {
                    window.NexusRouter.navigateTo(newGroupUrl);
                } else {
                    window.location.href = newGroupUrl;
                }
            } catch (e) {
                console.error('Create group error:', e);
                nxcSetBtn('gco', 'idle');
                btn.classList.remove('disabled');
                if (e && e.code === 'permission-denied') {
                    gcoShowError('Firestore denied this — your Security Rules need to allow writes to /groups/{id} for signed-in users.');
                } else {
                    gcoShowError('Could not create the group — please try again.');
                }
            }
        }

        // ================================================================
        // PAGE CREATE OVERLAY — Phase 2 logic (daga page-create.html).
        // ================================================================
        const PCO_CATEGORIES = ['General', 'Business', 'Community', 'Entertainment', 'News & Media', 'Education', 'Religion', 'Health'];
        let pcoSelectedCategory = 'General';
        let pcoSlugCheckToken = 0;

        function openPageCreateOverlay() {
            nxcEnsure('page');
            document.getElementById('pcoName').value = '';
            document.getElementById('pcoDesc').value = '';
            pcoSelectedCategory = 'General';
            document.getElementById('pcoCategoryScroll').innerHTML = PCO_CATEGORIES.map(c =>
                `<div class="category-chip ${c === pcoSelectedCategory ? 'selected' : ''}" data-cat="${c}" onclick="pcoSetCategory('${c}')">${c}</div>`
            ).join('');
            pcoUpdateCounts();
            document.getElementById('pcoSlugPreview').textContent = '';
            document.getElementById('pcoSlugPreview').className = 'slug-preview';
            pcoClearError();
            nxcResetUI('pco');
            nxcOpen('page');
        }

        function closePageCreateOverlay() { nxcClose('page'); }

        function pcoSetCategory(cat) {
            pcoSelectedCategory = cat;
            document.querySelectorAll('#pcoCategoryScroll .category-chip').forEach(el => el.classList.toggle('selected', el.dataset.cat === cat));
        }

        function pcoRenderPendingInvites() { nxcRenderMembers('pco'); }

        function pcoUpdateCounts() {
            document.getElementById('pcoNameCount').textContent = document.getElementById('pcoName').value.length;
            document.getElementById('pcoDescCount').textContent = document.getElementById('pcoDesc').value.length;
        }

        function pcoOnNameInput() {
            pcoUpdateCounts();
            nxcSyncAvatar('pco');
            const name = document.getElementById('pcoName').value.trim();
            const btn = document.getElementById('pcoCreateBtn');
            const preview = document.getElementById('pcoSlugPreview');

            if (!name) {
                btn.classList.add('disabled');
                preview.textContent = '';
                preview.className = 'slug-preview';
                return;
            }

            const slug = slugify(name) || 'page';
            preview.className = 'slug-preview';
            preview.innerHTML = '<span class="slug-spinner"></span> nexus.app/p/' + slug;
            btn.classList.add('disabled');

            const myToken = ++pcoSlugCheckToken;
            clearTimeout(window._pcoSlugDebounce);
            window._pcoSlugDebounce = setTimeout(async () => {
                try {
                    const doc = await db.collection('pages').doc(slug).get();
                    if (myToken !== pcoSlugCheckToken) return;
                    if (doc.exists) {
                        preview.className = 'slug-preview taken';
                        preview.textContent = 'nexus.app/p/' + slug + ' — already taken, a number will be added automatically';
                    } else {
                        preview.className = 'slug-preview available';
                        preview.textContent = 'nexus.app/p/' + slug + ' — available';
                    }
                    btn.classList.remove('disabled');
                } catch (e) {
                    if (myToken !== pcoSlugCheckToken) return;
                    preview.className = 'slug-preview';
                    preview.textContent = '';
                    btn.classList.remove('disabled');
                }
            }, 400);
        }

        function pcoShowError(msg) {
            const banner = document.getElementById('pcoErrorBanner');
            banner.textContent = msg;
            banner.classList.add('show');
        }
        function pcoClearError() { document.getElementById('pcoErrorBanner').classList.remove('show'); }

        async function pcoFindAvailableSlug(baseSlug) {
            let slug = baseSlug;
            let attempt = 0;
            while (attempt < 8) {
                const doc = await db.collection('pages').doc(slug).get();
                if (!doc.exists) return slug;
                attempt++;
                slug = baseSlug + '-' + Math.random().toString(36).slice(2, 6);
            }
            return baseSlug + '-' + Date.now().toString(36);
        }

        async function pcoCreatePage() {
            pcoClearError();
            const name = document.getElementById('pcoName').value.trim();
            const desc = document.getElementById('pcoDesc').value.trim();
            if (!name) return;
            if (!myId) { pcoShowError('You need to be signed in to create a page.'); return; }

            const btn = document.getElementById('pcoCreateBtn');
            btn.classList.add('disabled');
            nxcSetBtn('pco', 'busy');

            try {
                const authUser = await authReadyPromise;
                if (!authUser) { pcoShowError('You need to be signed in to create a page.'); nxcSetBtn('pco', 'idle'); btn.classList.remove('disabled'); return; }

                const baseSlug = slugify(name) || 'page';
                const finalSlug = await pcoFindAvailableSlug(baseSlug);
                const initials = name.trim().slice(0, 2).toUpperCase();

                await db.collection('pages').doc(finalSlug).set({
                    name: name,
                    initials: initials,
                    description: desc,
                    category: pcoSelectedCategory,
                    searchKeys: window.__nxDir ? window.__nxDir.page.keysFor(name) : [],
                    lastActivityAt: firebase.firestore.FieldValue.serverTimestamp(),
                    link: 'nexus.app/p/' + finalSlug,
                    followerCount: 1 + pendingInvites.length,
                    verified: false,
                    creatorUsername: myId,
                    adminUsernames: [myId],
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });

                await db.collection('pages').doc(finalSlug).collection('followers').doc(myId).set({
                    followedAt: firebase.firestore.FieldValue.serverTimestamp()
                });

                await db.collection('users').doc(myId).collection('myPages').doc(finalSlug)
                    .set({ followedAt: firebase.firestore.FieldValue.serverTimestamp() });

                await Promise.all(pendingInvites.map(async inv => {
                    await db.collection('pages').doc(finalSlug).collection('followers').doc(inv.username).set({
                        followedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                    await db.collection('users').doc(inv.username).collection('myPages').doc(finalSlug)
                        .set({ followedAt: firebase.firestore.FieldValue.serverTimestamp() });
                }));

                pendingInvites = [];
                const newPageUrl = 'pages.html?page=' + encodeURIComponent(finalSlug);
                if (window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') {
                    window.NexusRouter.navigateTo(newPageUrl);
                } else {
                    window.location.href = newPageUrl;
                }
            } catch (e) {
                console.error('Create page error:', e);
                nxcSetBtn('pco', 'idle');
                btn.classList.remove('disabled');
                if (e && e.code === 'permission-denied') {
                    pcoShowError('Firestore denied this — your Security Rules need to allow writes to /pages/{id} for signed-in users.');
                } else {
                    pcoShowError('Could not create the page — please try again.');
                }
            }
        }

        // ================================================================
        // CHANNEL CREATE OVERLAY — Phase 3 logic (daga create-channel.html).
        // ================================================================
        const CCO_CATEGORIES = ['General', 'Technology', 'Business', 'Fashion', 'Entertainment', 'Sports', 'News', 'Education', 'Lifestyle'];
        let ccoSelectedCategory = 'General';
        let ccoSelectedPrivacy = 'public';
        let ccoSlugCheckToken = 0;

        function openChannelCreateOverlay() {
            nxcEnsure('channel');
            document.getElementById('ccoName').value = '';
            document.getElementById('ccoDesc').value = '';
            ccoSelectedCategory = 'General';
            ccoSelectedPrivacy = 'public';
            document.getElementById('ccoCategoryScroll').innerHTML = CCO_CATEGORIES.map(c =>
                `<div class="category-chip ${c === ccoSelectedCategory ? 'selected' : ''}" data-cat="${c}" onclick="ccoSetCategory('${c}')">${c}</div>`
            ).join('');
            ccoSetPrivacy('public');
            ccoUpdateCounts();
            document.getElementById('ccoSlugPreview').textContent = '';
            document.getElementById('ccoSlugPreview').className = 'slug-preview';
            ccoClearError();
            nxcResetUI('cco');
            nxcOpen('channel');
        }

        function closeChannelCreateOverlay() { nxcClose('channel'); }

        function ccoSetCategory(cat) {
            ccoSelectedCategory = cat;
            document.querySelectorAll('#ccoCategoryScroll .category-chip').forEach(el => el.classList.toggle('selected', el.dataset.cat === cat));
        }

        function ccoSetPrivacy(type) {
            ccoSelectedPrivacy = type;
            document.getElementById('ccoRadioPublic').classList.toggle('checked', type === 'public');
            document.getElementById('ccoRadioPrivate').classList.toggle('checked', type === 'private');
        }

        function ccoRenderPendingInvites() { nxcRenderMembers('cco'); }

        function ccoUpdateCounts() {
            document.getElementById('ccoNameCount').textContent = document.getElementById('ccoName').value.length;
            document.getElementById('ccoDescCount').textContent = document.getElementById('ccoDesc').value.length;
        }

        function ccoOnNameInput() {
            ccoUpdateCounts();
            nxcSyncAvatar('cco');
            const name = document.getElementById('ccoName').value.trim();
            const btn = document.getElementById('ccoCreateBtn');
            const preview = document.getElementById('ccoSlugPreview');

            if (!name) {
                btn.classList.add('disabled');
                preview.textContent = '';
                preview.className = 'slug-preview';
                return;
            }

            const slug = slugify(name) || 'channel';
            preview.className = 'slug-preview';
            preview.innerHTML = '<span class="slug-spinner"></span> nexus.app/c/' + slug;
            btn.classList.add('disabled');

            const myToken = ++ccoSlugCheckToken;
            clearTimeout(window._ccoSlugDebounce);
            window._ccoSlugDebounce = setTimeout(async () => {
                try {
                    const doc = await db.collection('channels').doc(slug).get();
                    if (myToken !== ccoSlugCheckToken) return;
                    if (doc.exists) {
                        preview.className = 'slug-preview taken';
                        preview.textContent = 'nexus.app/c/' + slug + ' — already taken, a number will be added automatically';
                    } else {
                        preview.className = 'slug-preview available';
                        preview.textContent = 'nexus.app/c/' + slug + ' — available';
                    }
                    btn.classList.remove('disabled');
                } catch (e) {
                    if (myToken !== ccoSlugCheckToken) return;
                    preview.className = 'slug-preview';
                    preview.textContent = '';
                    btn.classList.remove('disabled');
                }
            }, 400);
        }

        function ccoShowError(msg) {
            const banner = document.getElementById('ccoErrorBanner');
            banner.textContent = msg;
            banner.classList.add('show');
        }
        function ccoClearError() { document.getElementById('ccoErrorBanner').classList.remove('show'); }

        async function ccoFindAvailableSlug(baseSlug) {
            let slug = baseSlug;
            let attempt = 0;
            while (attempt < 8) {
                const doc = await db.collection('channels').doc(slug).get();
                if (!doc.exists) return slug;
                attempt++;
                slug = baseSlug + '-' + Math.random().toString(36).slice(2, 6);
            }
            return baseSlug + '-' + Date.now().toString(36);
        }

        async function ccoCreateChannel() {
            ccoClearError();
            const name = document.getElementById('ccoName').value.trim();
            const desc = document.getElementById('ccoDesc').value.trim();
            if (!name) return;
            if (!myId) { ccoShowError('You need to be signed in to create a channel.'); return; }

            const btn = document.getElementById('ccoCreateBtn');
            btn.classList.add('disabled');
            nxcSetBtn('cco', 'busy');

            try {
                const authUser = await authReadyPromise;
                if (!authUser) { ccoShowError('You need to be signed in to create a channel.'); nxcSetBtn('cco', 'idle'); btn.classList.remove('disabled'); return; }

                const baseSlug = slugify(name) || 'channel';
                const finalSlug = await ccoFindAvailableSlug(baseSlug);
                const initials = name.trim().slice(0, 2).toUpperCase();

                await db.collection('channels').doc(finalSlug).set({
                    name: name,
                    initials: initials,
                    description: desc,
                    category: ccoSelectedCategory,
                    privacy: ccoSelectedPrivacy,
                    autoDeleteSeconds: NXC_AD.cco,
                    searchKeys: window.__nxDir ? window.__nxDir.channel.keysFor(name) : [],
                    lastActivityAt: firebase.firestore.FieldValue.serverTimestamp(),
                    link: 'nexus.app/c/' + finalSlug,
                    subscriberCount: 1 + pendingInvites.length,
                    verified: false,
                    creatorUsername: myId,
                    adminUsernames: [myId],
                    tiers: [
                        { id: 'free', name: 'Free', price: 0, desc: 'Regular posts, polls and reactions.' },
                        { id: 'plus', name: name + ' Plus', price: 5, desc: 'Early access, exclusive drops, no ads. $5/month' },
                        { id: 'vip', name: name + ' VIP', price: 15, desc: 'Everything in Plus, plus priority support. $15/month' }
                    ],
                    duoPartner: { active: false, name: '' },
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });

                await db.collection('channels').doc(finalSlug).collection('subscribers').doc(myId).set({
                    subscribedAt: firebase.firestore.FieldValue.serverTimestamp(),
                    muted: false
                });

                await db.collection('users').doc(myId).collection('mySubscriptions').doc(finalSlug)
                    .set({ subscribedAt: firebase.firestore.FieldValue.serverTimestamp() });

                await Promise.all(pendingInvites.map(async inv => {
                    await db.collection('channels').doc(finalSlug).collection('subscribers').doc(inv.username).set({
                        subscribedAt: firebase.firestore.FieldValue.serverTimestamp(),
                        muted: false
                    });
                    await db.collection('users').doc(inv.username).collection('mySubscriptions').doc(finalSlug)
                        .set({ subscribedAt: firebase.firestore.FieldValue.serverTimestamp() });
                }));

                pendingInvites = [];
                const newChannelUrl = 'channels.html?channel=' + encodeURIComponent(finalSlug);
if (window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') {
    window.NexusRouter.navigateTo(newChannelUrl);
} else {
    window.location.href = newChannelUrl;
}
            } catch (e) {
                console.error('Create channel error:', e);
                nxcSetBtn('cco', 'idle');
                btn.classList.remove('disabled');
                if (e && e.code === 'permission-denied') {
                    ccoShowError('Firestore denied this — your Security Rules need to allow writes to /channels/{id} for signed-in users.');
                } else {
                    ccoShowError('Could not create the channel — please try again.');
                }
            }
        }

        function toggleIntegratedSearch(show) {
            const box = document.getElementById('integratedSearch');
            if(show) {
                box.classList.add('active');
                document.getElementById('mainSearchInput').focus();
            } else {
                box.classList.remove('active');
                document.getElementById('mainSearchInput').value = '';
                performGlobalSearch('');
            }
        }

       // Badge (jan circle) a saman kowane tab.
        const nexusUnreadState = { personal: false, groups: false, channels: false, pages: false, updates: false };
        function refreshChatFooterDot() {
            const hasAny = Object.values(nexusUnreadState).some(Boolean);
            if (window.updateChatFooterBadge) window.updateChatFooterBadge(hasAny);
        }
        function updateSmartBtnBadge(tabId, count) {
            const badge = document.getElementById(`badge-${tabId}`);
            if (badge) {
                badge.textContent = count > 99 ? '99+' : count;
                badge.classList.toggle('show', count > 0);
            }
            if (tabId in nexusUnreadState) {
                nexusUnreadState[tabId] = count > 0;
                refreshChatFooterDot();
            }
        } 

        /* =====================================================================
           GROUPS / PAGES / CHANNELS — BADGE BACKEND NA GASKIYA
           Kowane collection yana da mallaka/membership subcollection kansa:
             groups/{id}/members/{username}      -> groups/{id}/messages
             pages/{slug}/followers/{username}    -> posts (filtered pageId)
             channels/{id}/subscribers/{username} -> channels/{id}/posts
           Babu wani "lastViewed" da ya rigaya wanzu a ko'ina, don haka an
           kirkiri SABON, mai tsafta path: users/{myId}/lastViewed/{key}
           (ba ya taba wani tsohon collection/field).
        ===================================================================== */

        /* Lists (groups / pages / channels) must never come up EMPTY just because Firebase Auth was not restored yet or the network
           blinked: wait for auth, retry, and fall back to the last known list. */
        const nxMshipFailed = { myGroups: false, myPages: false, mySubscriptions: false };
        const nxAuthWait = async () => { try { if (window.chatsAuth && !window.chatsAuth.currentUser) await Promise.race([authReadyPromise, new Promise(r => setTimeout(r, 4000))]); } catch (e) {} };
        const nxSleep = ms => new Promise(r => setTimeout(r, ms));
        async function nxGetDoc(col, id) {
            for (let i = 0; i < 3; i++) {
                try { return await db.collection(col).doc(id).get(); } catch (err) { if (i < 2) await nxSleep(1200 * (i + 1)); }
            }
            return { exists: false, failed: true };
        }
        async function getMyMembershipIds(collectionGroupName) {
            // Reads the index that is fanned out to users/{myId}/{myGroups|myPages|mySubscriptions} on JOIN / FOLLOW / SUBSCRIBE.
            const subMap = { members: 'myGroups', subscribers: 'mySubscriptions', followers: 'myPages' };
            const sub = subMap[collectionGroupName];
            if (!sub) return [];
            const key = 'nx_mship_' + myId + '_' + sub;
            await nxAuthWait();
            for (let i = 0; i < 4; i++) {
                try {
                    const snap = await db.collection('users').doc(myId).collection(sub).get();
                    const ids = snap.docs.map(d => d.id);
                    nxMshipFailed[sub] = false;
                    try { localStorage.setItem(key, JSON.stringify(ids)); } catch (e) {}
                    return ids;
                } catch (err) {
                    console.error(`getMyMembershipIds(${collectionGroupName}) error:`, err);
                    if (i < 3) await nxSleep(1500 * (i + 1));
                }
            }
            nxMshipFailed[sub] = true;      // all tries failed: show the last known list, and do NOT claim "nothing here"
            try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; }
        }

        async function getLastViewed(key) {
            try {
                const doc = await db.collection('users').doc(myId).collection('lastViewed').doc(key).get();
                return doc.exists ? tsToMillis(doc.data().timestamp) : 0;
            } catch (err) { return 0; }
        }

        async function setLastViewed(key) {
            try {
                await db.collection('users').doc(myId).collection('lastViewed').doc(key)
                    .set({ timestamp: Date.now() }, { merge: true });
            } catch (err) { console.error('setLastViewed error:', err); }
        }

        async function computeGroupsBadge() {
            const groupIds = await getMyMembershipIds('members');
            if (!groupIds.length) { updateSmartBtnBadge('groups', 0); return; }
            let unreadGroups = 0;
            await Promise.all(groupIds.map(async (gid) => {
                const lastViewed = await getLastViewed(`group_${gid}`);
                try {
                    const snap = await db.collection('groups').doc(gid).collection('messages')
                        .where('timestamp', '>', lastViewed).limit(1).get();
                    if (!snap.empty) unreadGroups++;
                } catch (err) { /* group yana iya rasa messages tukuna, don haka mu wuce */ }
            }));
            updateSmartBtnBadge('groups', unreadGroups);
        }

        async function computeChannelsBadge() {
            const channelIds = await getMyMembershipIds('subscribers');
            if (!channelIds.length) { updateSmartBtnBadge('channels', 0); return; }
            let unreadChannels = 0;
            await Promise.all(channelIds.map(async (cid) => {
                const lastViewed = await getLastViewed(`channel_${cid}`);
                try {
                    const snap = await db.collection('channels').doc(cid).collection('posts')
                        .where('timestamp', '>', lastViewed).limit(1).get();
                    if (!snap.empty) unreadChannels++;
                } catch (err) { }
            }));
            updateSmartBtnBadge('channels', unreadChannels);
        }

        async function computePagesBadge() {
            const pageIds = await getMyMembershipIds('followers');
            if (!pageIds.length) { updateSmartBtnBadge('pages', 0); return; }
            const lastViewedMap = {};
            await Promise.all(pageIds.map(async (pid) => { lastViewedMap[pid] = await getLastViewed(`page_${pid}`); }));

            // Firestore 'in' yana daukar iyaka 10 kawai a kowace query — mu raba
            // zuwa kananan kungiyoyi (chunks) idan pages sun wuce 10.
            const unreadPageIds = new Set();
            for (let i = 0; i < pageIds.length; i += 10) {
                const chunk = pageIds.slice(i, i + 10);
                try {
                    const snap = await db.collection('posts').where('pageId', 'in', chunk).where('authorPrivate', '==', false).get();
                    snap.forEach(doc => {
                        const d = doc.data();
                        const pid = d.pageId;
                        if (tsToMillis(d.timestamp) > (lastViewedMap[pid] || 0)) unreadPageIds.add(pid);
                    });
                } catch (err) { console.error('computePagesBadge chunk error:', err); }
            }
            updateSmartBtnBadge('pages', unreadPageIds.size);
        }

        // Ana kiran wannan idan mutum ya danna tab din Groups/Pages/Channels —
        // yana yiwa DUKKAN abubuwan wannan nau'in "an gani" (mark as read),
        // sannan ya share badge din nan take.
        async function markTabAsRead(tabId) {
            let ids = [], keyPrefix = '';
            if (tabId === 'groups') { ids = await getMyMembershipIds('members'); keyPrefix = 'group_'; }
            else if (tabId === 'channels') { ids = await getMyMembershipIds('subscribers'); keyPrefix = 'channel_'; }
            else if (tabId === 'pages') { ids = await getMyMembershipIds('followers'); keyPrefix = 'page_'; }
            else return;
            await Promise.all(ids.map(id => setLastViewed(`${keyPrefix}${id}`)));
            updateSmartBtnBadge(tabId, 0);
        }

        // Ana kiran wadannan uku nan take bayan login domin badge din su
        // bayyana ko da mutum bai bude tab din ba tukuna.
        runOnChatsInit(() => {
            authReadyPromise.then((user) => {
                if (!user) return;
                computeGroupsBadge();
                computePagesBadge();
                computeChannelsBadge();
            });
        });

        function getActiveTabId() {
            if (document.getElementById('updatesOverlay').classList.contains('active')) return 'updates';
            const activeView = document.querySelector('.tab-view.active');
            return activeView ? activeView.id : 'personal';
        }

        const SEARCH_PLACEHOLDERS = {
            personal: 'Search chats...', groups: 'Search groups...', pages: 'Search pages...',
            channels: 'Search channels...', updates: 'Search updates...', friends: 'Search friends...'
        };

        function updateSearchPlaceholder() {
            const tab = getActiveTabId();
            let label = SEARCH_PLACEHOLDERS[tab] || 'Search...';
            if (tab === 'friends') {
                const sub = (typeof currentFriendsSubtab !== 'undefined') ? currentFriendsSubtab : 'friends';
                const subLabels = { friends: 'friends', followers: 'followers', following: 'following', suggested: 'suggestions' };
                label = `Search ${subLabels[sub] || 'friends'}...`;
            }
            const input = document.getElementById('searchInput');
            if (input) input.placeholder = label;
        }

        // SABON: search din yana bincike a ainihin tab (da sub-tab, idan
        // Friends ne) da yake AIKI a yanzu kai-tsaye — idan mutum ya
        // sauya tab (ko sub-tab) yayin da search yake bude, sai ya sake
        // gudu nan take a kan SABON wurin, ba tsohon ba.
        function performGlobalSearch(query) {
            const tab = getActiveTabId();
            const q = query.toLowerCase();

            if (tab !== 'personal' && window.__nxPS) window.__nxPS.hide();
            const nxKind = { groups: 'group', pages: 'page', channels: 'channel' }[tab];
            if (window.__nxDir) Object.keys(window.__nxDir).forEach(function (k) { if (k !== nxKind) window.__nxDir[k].hide(); });
            if (tab === 'personal' && window.__nxPS) { window.__nxPS.search(query); return; }
            if (nxKind && window.__nxDir) { window.__nxDir[nxKind].search(query); return; }

            if (tab === 'personal' || tab === 'groups') {
                document.querySelectorAll(`#${tab} .chat-item`).forEach(item => {
                    const nameEl = item.querySelector('.name');
                    const name = nameEl ? nameEl.innerText.toLowerCase() : '';
                    item.style.display = name.includes(q) ? 'flex' : 'none';
                });
            } else if (tab === 'pages' || tab === 'channels') {
                document.querySelectorAll(`#${tab} .page-list-item`).forEach(item => {
                    const nameEl = item.querySelector('h3');
                    const name = nameEl ? nameEl.innerText.toLowerCase() : '';
                    item.style.display = name.includes(q) ? 'flex' : 'none';
                });
            } else if (tab === 'updates') {
                filterUpdatesBySearch(query);
            } else if (tab === 'friends') {
                const sub = (typeof currentFriendsSubtab !== 'undefined') ? currentFriendsSubtab : 'friends';
                const panel = document.getElementById(`friendsSubtabPanel-${sub}`);
                if (!panel) return;
                if (sub === 'friends') {
                    panel.querySelectorAll('.friend-row-flex').forEach(row => {
                        const name = row.dataset.friendName || '';
                        row.style.display = name.includes(q) ? 'flex' : 'none';
                    });
                } else {
                    panel.querySelectorAll('.chat-item').forEach(item => {
                        const nameEl = item.querySelector('.name');
                        const name = nameEl ? nameEl.innerText.toLowerCase() : '';
                        item.style.display = name.includes(q) ? 'flex' : 'none';
                    });
                }
            }
        }


        // =====================================================================
        // PERSONAL SEARCH — people results. Same row design as the Personal tab
        // (chat-item / profile-stack / name / preview-text), so spacing, avatar
        // ring and fonts are identical. People you already chat with / follow
        // first, then "More accounts" (every match, no second overlay).
        // Matching: username prefix (doc id), full-name prefix, and searchKeys
        // (every substring of each word, each user writes it to their OWN doc)
        // so any part of a name or username is found, plus similar-name matches.
        // =====================================================================
        (function () {
            const ME = function () { return window.myId || localStorage.getItem('nexus_user_session') || ''; };
            const S = { q: '', raw: '', tok: 0, tm: null, top: [], more: [], phase: 'idle', cache: new Map(), blocked: null, following: null };
            const MAX_ROWS = 100;
            const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
            const cap = function (n) { return String(n || '').split(' ').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); };
            const BLANK = function () { return window.NX_AV_BLANK || ''; };

            function css() {
                if (document.getElementById('nxps-style')) return;
                const st = document.createElement('style'); st.id = 'nxps-style';
                st.textContent =
                    '#personal.nxps-on > :not(#nxps){display:none!important}' +
                    'body.nx-searching header .smart-btn-group{display:none!important}' +
                    '#nxps{min-height:calc(100vh - 170px);padding-bottom:90px}' +
                    '#nxps .chat-item{text-decoration:none;color:inherit}' +
                    '.nxps-hd{padding:22px 16px 8px}' +
                    '.nxps-hd h3{font-size:17px;font-weight:700;color:#fff;margin:0}' +
                    '.nxps-msg{padding:64px 32px;text-align:center;color:rgba(255,255,255,.6);font-size:15px;line-height:21px}' +
                    '.nxps-msg b{display:block;color:#fff;font-size:17px;font-weight:700;margin-bottom:6px}' +
                    '.nxps-msg button{margin-top:16px;padding:9px 24px;border-radius:20px;border:1px solid rgba(255,255,255,.5);background:none;color:#fff;font:600 14px inherit;font-family:inherit;cursor:pointer}' +
                    '.nxps-sk{display:flex;align-items:center;gap:var(--nx-av-gap,12px);padding:var(--nx-row-y,6px) var(--nx-row-x,15px);opacity:0;animation:nxpsin .01s .3s forwards}' +
                    '.nxps-sk i{display:block;border-radius:8px;background:linear-gradient(90deg,rgba(255,255,255,.05),rgba(255,255,255,.11),rgba(255,255,255,.05));background-size:200% 100%;animation:nxpssh 1.2s linear infinite}' +
                    '@keyframes nxpssh{to{background-position:-200% 0}}@keyframes nxpsin{to{opacity:1}}' +
                    '@media (prefers-reduced-motion:reduce){.nxps-sk i{animation:none}}';
                document.head.appendChild(st);
            }

            // ---- matching ------------------------------------------------------
            function norm(q) { return String(q || '').trim().toLowerCase().replace(/^@+/, ''); }
            function hay(u) { return (String(u.fullName || '') + ' ' + String(u.id || '')).toLowerCase(); }
            function wordsOf(u) {
                const t = [];
                hay(u).split(/[\s._\-]+/).forEach(function (w) { if (w) t.push(w); });
                return t;
            }
            function grams(s) {
                const set = new Set(), t = String(s).toLowerCase().split(/[\s._\-]+/);
                t.forEach(function (w) { for (let i = 0; i + 3 <= w.length; i++) set.add(w.slice(i, i + 3)); });
                return set;
            }
            function sim(u, q) {
                const g = grams(q); if (!g.size) return 0;
                const h = grams(hay(u)); let n = 0;
                g.forEach(function (x) { if (h.has(x)) n++; });
                return n / g.size;
            }
            function score(u, q) {
                // lower = better; null = not a match.
                // A match must START a word (name or username). Inside-a-word matches need 3+ letters.
                const id = String(u.id || '').toLowerCase(), fn = String(u.fullName || '').toLowerCase(), h = hay(u), ws = wordsOf(u);
                if (id === q) return 0;
                if (fn.indexOf(q) === 0) return 1;
                const qw = q.split(/\s+/);
                if (id.indexOf(q) === 0 || qw.every(function (w) { return ws.some(function (x) { return x.indexOf(w) === 0; }); })) return 2;
                if (q.length >= 3 && qw.every(function (w) { return h.indexOf(w) > -1; })) return 3;
                if (q.length >= 4) { const sm = sim(u, q); if (sm >= 0.5) return 4 + (1 - sm); }
                return null;
            }
            function peers() { try { return (typeof npPeers === 'function') ? npPeers() : {}; } catch (e) { return {}; } }
            function chatSet() { try { return (typeof identifiedContacts !== 'undefined') ? identifiedContacts : new Set(); } catch (e) { return new Set(); } }

            function localContacts(q) {
                const p = peers(), out = [];
                chatSet().forEach(function (u) {
                    const d = p[u] || {};
                    const row = { id: u, fullName: cap(d.name || d.fullName || ''), pic: d.pic || '', chat: true };
                    if (score(row, q) !== null) out.push(row);
                });
                return out;
            }
            function toRow(doc) {
                const d = doc.data() || {};
                return { id: doc.id, fullName: cap(d.fullName || d.name || ''), pic: d.userProfilePic || '', bio: d.bio || d.about || '',
                    off: !!(d.isDeleted || d.isDeactivated), blockedMe: [].concat(d.blockedUsers || [], d.blocked || []).indexOf(ME()) > -1 };
            }

            // ---- data ----------------------------------------------------------
            async function myBlocked() {
                if (S.blocked) return S.blocked;
                try { const s = await db.collection('users').doc(ME()).get(); const bd = (s.exists && s.data()) || {}; S.blocked = new Set([].concat(bd.blockedUsers || [], bd.blocked || [])); } catch (e) { S.blocked = new Set(); }
                return S.blocked;
            }
            async function myFollowing() {
                if (S.following) return S.following;
                const key = 'nx_following_' + ME();
                try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (Array.isArray(c)) S.following = new Set(c); } catch (e) {}
                const load = db.collection('follows').where('follower', '==', ME()).get().then(function (snap) {
                    const ids = []; snap.docs.forEach(function (d) { const f = d.data().following; if (f) ids.push(f); });
                    S.following = new Set(ids); try { localStorage.setItem(key, JSON.stringify(ids.slice(0, 3000))); } catch (e) {}
                    return S.following;
                }).catch(function () { return S.following || (S.following = new Set()); });
                return S.following ? S.following : load;
            }
            async function fetchUsers(q, raw) {
                const col = db.collection('users'), FP = firebase.firestore.FieldPath, jobs = [];
                const first = q.split(/\s+/)[0].slice(0, 12);
                const rawT = String(raw || '').trim().replace(/^@+/, '');
                const idVars = []; [q, rawT, q.charAt(0).toUpperCase() + q.slice(1), q.toUpperCase()].forEach(function (v) { if (v && idVars.indexOf(v) < 0) idVars.push(v); });
                idVars.forEach(function (v) { jobs.push(col.where(FP.documentId(), '>=', v).where(FP.documentId(), '<=', v + '\uf8ff').limit(50).get()); });
                jobs.push(col.where('searchKeys', 'array-contains', 'p:' + first).limit(80).get());
                if (first.length >= 3) jobs.push(col.where('searchKeys', 'array-contains', first).limit(80).get());
                const g = Array.from(grams(q.slice(0, 40))).slice(0, 30);
                if (q.length >= 4 && g.length > 1) jobs.push(col.where('searchKeys', 'array-contains-any', g).limit(80).get());
                const title = q.split(/\s+/).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
                const vars = []; [String(raw || '').trim().replace(/^@+/, ''), title].forEach(function (v) { if (v && vars.indexOf(v) < 0) vars.push(v); });
                vars.forEach(function (v) { jobs.push(col.where('fullName', '>=', v).where('fullName', '<=', v + '').limit(50).get()); });
                const res = await Promise.allSettled(jobs);
                const ok = res.filter(function (r) { return r.status === 'fulfilled'; });
                if (!ok.length) throw res[0].reason || new Error('search failed');
                const seen = new Map();
                ok.forEach(function (r) { r.value.docs.forEach(function (d) { if (!seen.has(d.id)) seen.set(d.id, toRow(d)); }); });
                const cacheOnly = ok.every(function (r) { return r.value.metadata && r.value.metadata.fromCache; });
                return { rows: Array.from(seen.values()), cacheOnly: cacheOnly };
            }
            async function mutualOf(u) {
                const key = 'nx_mut_' + ME() + '_' + u;
                try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && Date.now() - c.at < 6 * 3600e3) return c; } catch (e) {}
                const mine = await myFollowing();
                const snap = await db.collection('follows').where('follower', '==', u).limit(400).get();
                let n = 0, first = '';
                snap.docs.forEach(function (d) { const f = d.data().following; if (f && f !== ME() && mine.has(f)) { if (!first) first = f; n++; } });
                const r = { at: Date.now(), n: n, first: first };
                try { localStorage.setItem(key, JSON.stringify(r)); } catch (e) {}
                return r;
            }

            // ---- render (same markup as personal-tab rows) -----------------------
            function host() {
                css();
                const p = document.getElementById('personal'); if (!p) return null;
                let h = document.getElementById('nxps');
                if (!h) { h = document.createElement('div'); h.id = 'nxps'; p.appendChild(h); }
                return h;
            }
            function subLine(text) { return '<div class="chat-sub"><p class="preview-text">' + text + '</p></div>'; }
            function extraLine(u) {
                if (u.mut && u.mut.n) {
                    const rest = u.mut.n - 1;
                    return subLine('You both follow ' + esc(u.mut.first) + (rest > 0 ? ' and ' + rest + (rest === 1 ? ' other' : ' others') : ''));
                }
                return u.bio ? subLine(esc(u.bio)) : '';
            }
            function rowHtml(u) {
                const p = peers()[u.id] || {};
                const name = u.fullName || cap(p.name || '') || u.id;
                const pic = u.pic || p.pic || BLANK();
                const chatHref = 'chat-interior.html?with=' + encodeURIComponent(u.id) + '&avatar=' + encodeURIComponent(pic);
                const infoHref = 'me.html?user=' + encodeURIComponent(u.id);
                const showUser = name.toLowerCase() !== u.id.toLowerCase();
                return '<a class="chat-item" data-u="' + esc(u.id) + '" href="' + esc(u.chat ? chatHref : infoHref) + '">' +
                    '<div class="profile-stack" data-online="' + (p.online ? 'true' : 'false') + '" data-avatar-kind="personal" data-avatar-key="' + esc(u.id) + '" data-chat-href="' + esc(chatHref) + '" data-info-href="' + esc(infoHref) + '" onclick="handleAvatarTap(event)">' +
                    '<img src="' + esc(pic) + '" class="user-img" alt="" onerror="this.onerror=null;this.src=window.NX_AV_BLANK"></div>' +
                    '<div class="chat-details"><div class="chat-header"><span class="name">' + esc(name) + '</span></div>' +
                    (showUser ? subLine(esc(u.id)) : '') + '<span class="nxps-x">' + extraLine(u) + '</span></div></a>';
            }
            function skeleton() {
                let s = '';
                for (let i = 0; i < 6; i++) s += '<div class="nxps-sk"><i style="width:var(--nx-av,52px);height:var(--nx-av,52px);border-radius:50%"></i><div style="flex:1"><i style="height:13px;width:' + (46 + (i * 13) % 28) + '%;margin-bottom:8px"></i><i style="height:11px;width:' + (30 + (i * 17) % 30) + '%"></i></div></div>';
                return s;
            }
            function paint() {
                const h = host(); if (!h) return;
                let html = S.top.slice(0, MAX_ROWS).map(rowHtml).join('');
                if (S.more.length) {
                    html += '<div class="nxps-hd"><h3>More accounts</h3></div>' + S.more.slice(0, MAX_ROWS).map(rowHtml).join('');
                } else if (S.phase === 'loading') {
                    html += skeleton();
                }
                if (!S.top.length && !S.more.length) {
                    if (S.phase === 'done') html += '<div class="nxps-msg"><b>No results found</b>Try a different name or username.</div>';
                    else if (S.phase === 'offline') html += '<div class="nxps-msg"><b>Can’t search right now</b>Check your connection and try again.<br><button type="button" data-act="retry">Retry</button></div>';
                } else if (S.phase === 'offline') {
                    html += '<div class="nxps-msg" style="padding:24px 32px">Couldn’t load more accounts.<br><button type="button" data-act="retry">Retry</button></div>';
                }
                h.innerHTML = html;
            }

            function show() { const p = document.getElementById('personal'); if (p) p.classList.add('nxps-on'); document.body.classList.add('nx-searching'); host(); }
            function hide() {
                S.tok++; clearTimeout(S.tm); S.q = '';
                const p = document.getElementById('personal'); if (p && p.classList.contains('nxps-on')) { p.classList.remove('nxps-on'); document.body.classList.remove('nx-searching'); }
                const h = document.getElementById('nxps'); if (h) h.innerHTML = '';
            }

            // ---- search flow ---------------------------------------------------
            function split(rows, q) {
                const chat = chatSet(), fol = S.following || new Set(), me = ME();
                const top = [], more = [];
                rows.forEach(function (u) {
                    if (u.id === me || u.off || u.blockedMe) return;
                    if (S.blocked && S.blocked.has(u.id)) return;
                    const sc = score(u, q); if (sc === null) return;
                    u._s = sc;
                    (chat.has(u.id) || fol.has(u.id) || u.chat) ? top.push(u) : more.push(u);
                });
                const byRank = function (a, b) { return a._s - b._s || a.id.localeCompare(b.id); };
                return { top: top.sort(byRank), more: more.sort(byRank) };
            }
            async function remote(q, tok) {
                try {
                    await Promise.all([myBlocked(), myFollowing()]);
                    let res = S.cache.get(q);
                    if (!res) { res = await fetchUsers(q, S.raw); if (tok !== S.tok) return; if (!res.cacheOnly || res.rows.length) { S.cache.set(q, res); if (S.cache.size > 30) S.cache.delete(S.cache.keys().next().value); } }
                    if (tok !== S.tok) return;
                    const merged = new Map(); res.rows.forEach(function (u) { merged.set(u.id, u); });
                    localContacts(q).forEach(function (u) { const r = merged.get(u.id); if (r) r.chat = true; else merged.set(u.id, u); });
                    const sp = split(Array.from(merged.values()), q);
                    S.top = sp.top; S.more = sp.more;
                    S.phase = (res.cacheOnly && !res.rows.length) ? 'offline' : 'done';
                    paint(); fillMutuals(tok);
                } catch (e) {
                    if (tok !== S.tok) return;
                    S.phase = 'offline'; paint();
                }
            }
            async function fillMutuals(tok) {
                const list = S.more.slice(0, 40);
                for (let i = 0; i < list.length; i++) {
                    if (tok !== S.tok) return;
                    const u = list[i]; if (u.mut) continue;
                    try { u.mut = await mutualOf(u.id); } catch (e) { continue; }
                    if (tok !== S.tok) return;
                    if (u.mut && u.mut.n) {
                        const sel = '#nxps [data-u="' + (window.CSS && CSS.escape ? CSS.escape(u.id) : u.id) + '"] .nxps-x';
                        document.querySelectorAll(sel).forEach(function (x) { x.innerHTML = extraLine(u); });
                    }
                }
            }
            function search(query) {
                const q = norm(query);
                if (!q) { hide(); return; }
                show();
                if (q === S.q) return;
                S.q = q; S.raw = String(query || ''); clearTimeout(S.tm);
                const tok = ++S.tok;
                const keep = S.more.filter(function (u) { return score(u, q) !== null; });
                const sp = split(localContacts(q).concat(S.top.filter(function (u) { return !u.chat; })), q);
                S.top = sp.top; S.more = keep; S.phase = 'loading'; paint();
                S.tm = setTimeout(function () { remote(q, tok); }, 220);
            }

            document.addEventListener('click', function (e) {
                const b = e.target.closest && e.target.closest('#nxps [data-act="retry"]'); if (!b) return;
                const q = S.q; S.cache.delete(q); S.q = ''; S.phase = 'loading'; search(q);
            });

            // ---- make myself findable (my own doc only) ---------------------------
            function keysFor(full, id) {
                const set = new Set(), words = [];
                String(full || '').toLowerCase().split(/\s+/).forEach(function (w) { if (w) words.push(w); });
                const uid = String(id || '').toLowerCase();
                words.push(uid); uid.split(/[._\-]+/).forEach(function (w) { if (w) words.push(w); });
                words.forEach(function (w) {
                    for (let l = 1; l <= 12 && l <= w.length; l++) set.add('p:' + w.slice(0, l));
                    for (let i = 0; i < w.length; i++) for (let l = 3; l <= 12 && i + l <= w.length; l++) set.add(w.slice(i, i + l));
                });
                return Array.from(set).slice(0, 500);
            }
            async function ensureMyKeys() {
                try {
                    const me = ME(); if (!me) return;
                    const ref = db.collection('users').doc(me), s = await ref.get(); if (!s.exists) return;
                    const d = s.data() || {}, full = d.fullName || d.name || '', h = 'v3|' + full + '|' + me;
                    if (d.sk_h === h && Array.isArray(d.searchKeys) && d.searchKeys.length) return;
                    await ref.set({ searchKeys: keysFor(full, me), nameLower: String(full).toLowerCase(), sk_h: h }, { merge: true });
                } catch (e) { /* silent: search by username / name start still works */ }
            }
            if (typeof runOnChatsInit === 'function') runOnChatsInit(function () { setTimeout(ensureMyKeys, 4000); });

            window.__nxPS = { search: search, hide: hide, _S: S };
        })();


        // =====================================================================
        // GROUPS / PAGES / CHANNELS — search inside each tab (rows look exactly
        // like that tab's own rows) + Directory (categories with "See all") +
        // Explore overlay (Explore / Most active / Popular / New).
        // One engine, three configurations. Only PUBLIC items are shown to
        // people who have not joined. Data: one list per kind (cached 10 min,
        // instant re-open); every tab / category / sort is done on the device.
        // Search also asks Firestore with the item's own searchKeys, so it keeps
        // working when there are more items than the list holds.
        // =====================================================================
        function nxMakeDir(K) {
            const ME = function () { return window.myId || localStorage.getItem('nexus_user_session') || ''; };
            const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
            const BLANK = function () { return window.NX_AV_BLANK || ''; };
            const DIR_KEY = 'nx_dir_' + K.kind + '_v1', DIR_TTL = 10 * 60 * 1000, DIR_MAX = 200, SHOW_MAX = 100;
            const CATS = function () { return typeof K.cats === 'function' ? K.cats() : K.cats; };
            const D = { items: [], at: 0, loading: null, failed: false, loaded: false };
            const S = { q: '', raw: '', tok: 0, tm: null, keyed: new Map() };
            const V = { stack: [], open: false };
            const PID = 'nxs-' + K.kind, OID = 'nxd-' + K.kind;

            // ---------- helpers ----------
            function fmt(n) {
                n = Number(n) || 0;
                if (n >= 1e6) return (Math.round(n / 1e5) / 10).toString().replace(/\.0$/, '') + 'M';
                if (n >= 1e3) return (Math.round(n / 100) / 10).toString().replace(/\.0$/, '') + 'K';
                return String(n);
            }
            function ms(ts) {
                if (!ts) return 0;
                if (typeof ts === 'number') return ts;
                if (typeof ts.toMillis === 'function') return ts.toMillis();
                if (typeof ts.seconds === 'number') return ts.seconds * 1000;
                return 0;
            }
            function ago(t) {
                if (!t) return '';
                const m = Math.floor((Date.now() - t) / 60000);
                if (m < 2) return 'just now';
                if (m < 60) return m + ' minutes ago';
                const h = Math.floor(m / 60);
                if (h < 24) return h === 1 ? '1 hour ago' : h + ' hours ago';
                const d = Math.floor(h / 24);
                if (d < 7) return d === 1 ? 'yesterday' : d + ' days ago';
                const w = Math.floor(d / 7);
                if (d < 30) return w === 1 ? '1 week ago' : w + ' weeks ago';
                const mo = Math.floor(d / 30);
                if (d < 365) return mo === 1 ? '1 month ago' : mo + ' months ago';
                return Math.floor(d / 365) === 1 ? '1 year ago' : Math.floor(d / 365) + ' years ago';
            }
            function words(s) { return String(s || '').toLowerCase().split(/[^a-z0-9À-￿]+/).filter(Boolean); }
            function norm(q) { return String(q || '').trim().toLowerCase().replace(/\s+/g, ' '); }
            function countOf(g) { return g.count || 0; }
            function unitOf(g) { return fmt(countOf(g)) + ' ' + (countOf(g) === 1 ? K.unitOne : K.unit); }
            function myIds() {
                const set = new Set(), me = ME();
                try { (JSON.parse(localStorage.getItem('nx_mship_' + me + '_' + K.sub) || '[]') || []).forEach(function (i) { set.add(i); }); } catch (e) {}
                myItems().forEach(function (i) { set.add(i.id); });
                return set;
            }
            function myItems() { try { return (window.__nxComm && window.__nxComm.readList(K.kind)) || []; } catch (e) { return []; } }
            function slim(id, d) {
                return {
                    id: id, name: d.name || '', avatarUrl: d.avatarUrl || '', description: d.description || '',
                    count: d[K.count] || 0, category: d.category || 'General', privacy: d.privacy || 'public',
                    createdAt: ms(d.createdAt), lastActivityAt: ms(d.lastActivityAt)
                };
            }
            function slimMine(it) { return { id: it.id, name: it.name, avatarUrl: it.avatarUrl, count: it[K.count] || 0, category: it.category || '', privacy: it.privacy || 'public' }; }
            function matchName(name, q) {   // null = no match, lower = better. Same rule as people search.
                const n = String(name || '').toLowerCase(), ws = words(name), qw = q.split(' ');
                if (n === q) return 0;
                if (n.indexOf(q) === 0) return 1;
                if (qw.every(function (w) { return ws.some(function (x) { return x.indexOf(w) === 0; }); })) return 2;
                if (q.length >= 3 && qw.every(function (w) { return n.indexOf(w) > -1; })) return 3;
                return null;
            }

            // ---------- data ----------
            function base() {
                let c = db.collection(K.coll);
                if (K.priv) c = c.where('privacy', '==', 'public');
                return c;
            }
            function readCache() {
                try { const c = JSON.parse(localStorage.getItem(DIR_KEY) || 'null'); if (c && c.v === 1 && Array.isArray(c.items)) return c; } catch (e) {}
                return null;
            }
            function loadDir(force) {
                if (!force && D.loaded && Date.now() - D.at < DIR_TTL) return Promise.resolve(D.items);
                if (D.loading) return D.loading;
                const c = readCache();
                if (!force && c && Date.now() - c.at < DIR_TTL) { D.items = c.items; D.at = c.at; D.loaded = true; D.failed = false; return Promise.resolve(D.items); }
                if (c && !D.loaded) { D.items = c.items; D.loaded = true; }   // stale copy is shown at once while a fresh one loads
                D.loading = (async function () {
                    try {
                        if (typeof db === 'undefined') throw new Error('no db');
                        if (typeof authReadyPromise !== 'undefined') { try { await authReadyPromise; } catch (e) {} }
                        let snap;
                        try { snap = await base().orderBy(K.count, 'desc').limit(DIR_MAX).get(); }
                        catch (e) { snap = await base().limit(DIR_MAX).get(); }   // index not created yet: same list, sorted here
                        const items = [];
                        snap.docs.forEach(function (d) { const x = slim(d.id, d.data() || {}); if (x.name && x.privacy !== 'private') items.push(x); });
                        items.sort(function (a, b) { return b.count - a.count; });
                        D.items = items; D.at = Date.now(); D.loaded = true; D.failed = false;
                        try { localStorage.setItem(DIR_KEY, JSON.stringify({ v: 1, at: D.at, items: items })); } catch (e) {}
                    } catch (e) {
                        console.warn('[' + K.kind + '] directory load failed:', e && (e.code || e.message));
                        if (!D.items.length) D.failed = true;
                    }
                    D.loading = null;
                    return D.items;
                })();
                return D.loading;
            }
            async function keyed(first) {   // Firestore side of search: items whose own searchKeys hold the typed word
                if (S.keyed.has(first)) return S.keyed.get(first);
                const out = [];
                try {
                    if (typeof db === 'undefined') return out;
                    const snap = await base().where('searchKeys', 'array-contains', 'k:' + first.slice(0, 12)).limit(50).get();
                    snap.docs.forEach(function (d) { const x = slim(d.id, d.data() || {}); if (x.name && x.privacy !== 'private') out.push(x); });
                    S.keyed.set(first, out);
                } catch (e) { /* index missing / offline: the cached list still answers */ }
                return out;
            }

            // ---------- styles (shared by the three kinds) ----------
            function css() {
                if (!document.getElementById('nxdir-style')) {
                    const st = document.createElement('style'); st.id = 'nxdir-style';
                    st.textContent =
                        'body.nx-searching header .smart-btn-group{display:none!important}' +
                        '.nxg-pn{min-height:calc(100vh - 170px);padding-bottom:90px}' +
                        '.nxg-hd{padding:22px 16px 8px}.nxg-hd h3{font-size:17px;font-weight:700;color:#fff;margin:0}' +
                        '.nxg-msg{padding:48px 32px;text-align:center;color:rgba(255,255,255,.6);font-size:15px;line-height:22px}' +
                        '.nxg-msg b{display:block;color:#fff;font-size:17px;font-weight:700;margin-bottom:6px}' +
                        '.nxg-msg a{color:#fde08d;font-weight:700;cursor:pointer;text-decoration:none}' +
                        '.nxg-msg button{margin-top:16px;padding:9px 24px;border-radius:20px;border:1px solid rgba(255,255,255,.5);background:none;color:#fff;font-weight:600;font-size:14px;font-family:inherit;cursor:pointer}' +
                        '.nxg-row{cursor:pointer}.nxg-row .page-text-meta{min-width:0}' +
                        '.nxg-join{flex:none;min-width:80px;height:28px;padding:0 14px;background:transparent;border:1px solid rgba(253,224,141,.3);color:#fff;border-radius:8px;font-size:10px;font-weight:600;font-family:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:.3s cubic-bezier(.4,0,.2,1)}' +
                        '.nxg-join.on{background:#fff;color:#000;border-color:#fff}.nxg-join:disabled{opacity:.6}' +
                        '.nxg-sec{display:flex;align-items:center;justify-content:space-between;padding:20px 16px 6px}' +
                        '.nxg-sec h3{font-size:17px;font-weight:700;color:#fff;margin:0}.nxg-sec p{font-size:12px;color:rgba(255,255,255,.6);margin:3px 0 0}' +
                        '.nxg-see{font-size:13px;font-weight:700;color:#fde08d;cursor:pointer;padding:6px 0 6px 12px}' +
                        '.nxg-sk{display:flex;align-items:center;gap:var(--nx-av-gap,12px);padding:var(--nx-row-y,6px) var(--nx-row-x,15px);opacity:0;animation:nxgin .01s .3s forwards}' +
                        '.nxg-sk i{display:block;border-radius:50%;width:var(--nx-av,48px);height:var(--nx-av,48px);background:rgba(255,255,255,.07)}' +
                        '.nxg-sk b{display:block;height:12px;border-radius:6px;background:rgba(255,255,255,.07);margin:4px 0}' +
                        '@keyframes nxgin{to{opacity:1}}' +
                        '.nxg-ov{position:fixed;inset:0;z-index:999990;display:none;flex-direction:column;background:#050505;color:#fff;-webkit-tap-highlight-color:transparent}' +
                        '.nxg-ov.open{display:flex}' +
                        '.nxg-ov .nxgd-h{flex:none;height:56px;display:flex;align-items:center;padding:0 12px;gap:10px;background:#050505;box-sizing:border-box}' +
                        '.nxg-ov .nxgd-b{width:30px;height:36px;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-left:-4px;cursor:pointer}' +
                        '.nxg-ov .nxgd-t{font-size:14px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
                        '.nxg-ov .nxgd-chips{flex:none;margin:8px 12px;width:auto}.nxg-ov .nxgd-chips .smart-btn{flex:1 1 0;padding:9px 6px}' +
                        '.nxg-ov .nxgd-body{flex:1;overflow-y:auto;padding-bottom:40px;scrollbar-width:none}.nxg-ov .nxgd-body::-webkit-scrollbar{display:none}' +
                        '@media (prefers-reduced-motion:reduce){.nxg-sk{animation-duration:.01s}}';
                    document.head.appendChild(st);
                }
                const id = 'nxdir-style-' + K.kind;
                if (!document.getElementById(id)) {
                    const s2 = document.createElement('style'); s2.id = id;
                    s2.textContent = '#' + K.tab + '.nxg-on > :not(#' + PID + '){display:none!important}';
                    document.head.appendChild(s2);
                }
            }

            // ---------- row markup: same classes as that tab's own rows ----------
            function urlOf(g) { return K.file + '?' + K.param + '=' + encodeURIComponent(g.id); }
            function rowHtml(g, sub, joined, noBtn) {
                const url = urlOf(g), av = esc(g.avatarUrl || BLANK());
                const btn = noBtn ? '' : '<button type="button" class="nxg-join' + (joined ? ' on' : '') + '" data-join="' + esc(g.id) + '">' + (joined ? K.done : K.verb) + '</button>';
                if (K.kind === 'group') {
                    return '<div class="chat-item nxg-row" data-nxk="' + K.kind + '" data-href="' + esc(url) + '">' +
                        '<div class="profile-stack" data-avatar-kind="group" data-avatar-key="' + esc(g.id) + '" data-chat-href="' + esc(url) + '" data-info-href="' + esc(url) + '" onclick="handleAvatarTap(event)">' +
                        '<img class="user-img" src="' + av + '" alt=""></div>' +
                        '<div class="chat-details"><div class="chat-header"><span class="name">' + esc(g.name || 'Group') + '</span></div>' +
                        '<p class="preview-text">' + esc(sub) + '</p></div>' + btn + '</div>';
                }
                return '<div class="page-list-item nxg-row" data-nxk="' + K.kind + '" data-href="' + esc(url) + '">' +
                    '<div class="page-info-block"><div class="nx-av" data-avatar-kind="' + K.kind + '" data-avatar-key="' + esc(g.id) + '" data-chat-href="' + esc(url) + '" data-info-href="' + esc(url) + '" onclick="handleAvatarTap(event)">' +
                    '<img src="' + av + '" class="page-avatar" alt=""></div>' +
                    '<div class="page-text-meta"><h3>' + esc(g.name || K.Single) + '</h3><p>' + esc(sub) + '</p></div></div>' + btn + '</div>';
            }
            function rows(list, subFn, joinedSet, noBtn) {
                let h = '';
                list.forEach(function (g) { h += rowHtml(g, subFn(g), joinedSet ? joinedSet.has(g.id) : false, noBtn); });
                return K.kind === 'group' ? h : '<div class="pages-vertical-list">' + h + '</div>';
            }
            function skeleton() {
                let h = '';
                for (let i = 0; i < 7; i++) h += '<div class="nxg-sk"><i></i><div style="flex:1"><b style="width:' + (46 + (i * 13) % 34) + '%"></b><b style="width:' + (28 + (i * 9) % 22) + '%;height:10px"></b></div></div>';
                return h;
            }

            // ---------- join / follow / subscribe: the same writes the page itself does ----------
            async function join(id, btn) {
                if (!btn || btn.disabled || btn.classList.contains('on')) return;
                const me = ME();
                if (!me || typeof db === 'undefined') return;
                btn.disabled = true;
                try {
                    if (typeof authReadyPromise !== 'undefined') await authReadyPromise;
                    const FV = firebase.firestore.FieldValue, ref = db.collection(K.coll).doc(id);
                    const m = await ref.collection(K.memColl).doc(me).get();
                    if (!m.exists) {
                        await ref.collection(K.memColl).doc(me).set(K.memDoc(FV));
                        await db.collection('users').doc(me).collection(K.sub).doc(id).set(K.idxDoc(FV));
                        const up = {}; up[K.count] = FV.increment(1);
                        await ref.update(up).catch(function () {});
                    }
                    btn.classList.add('on'); btn.textContent = K.done; btn.disabled = false;
                    try { const k = 'nx_mship_' + me + '_' + K.sub, a = JSON.parse(localStorage.getItem(k) || '[]'); if (a.indexOf(id) < 0) { a.push(id); localStorage.setItem(k, JSON.stringify(a)); } } catch (e) {}
                    try { window.__nxRefreshAllComm && window.__nxRefreshAllComm(); } catch (e) {}
                } catch (e) {
                    console.warn('[' + K.kind + '] join failed:', e && (e.code || e.message));
                    btn.disabled = false; btn.textContent = K.verb;
                    try { showToast('Could not ' + K.verb.toLowerCase() + ' — try again'); } catch (e2) {}
                }
            }
            document.addEventListener('click', function (ev) {
                const t = ev.target; if (!t || !t.closest) return;
                const own = t.closest('[data-nxk="' + K.kind + '"]');
                const ovl = t.closest('#' + OID), pnl = t.closest('#' + PID);
                if (!own && !ovl && !pnl) return;
                const b = t.closest('.nxg-join');
                if (b) { ev.preventDefault(); ev.stopPropagation(); join(b.getAttribute('data-join'), b); return; }
                const rw = t.closest('.nxg-row');
                if (rw && !t.closest('.profile-stack') && !t.closest('.nx-av')) {
                    const u = rw.getAttribute('data-href');
                    if (window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') window.NexusRouter.navigateTo(u); else window.location.href = u;
                    return;
                }
                const l = t.closest('[data-nxg-act]');
                if (l) {
                    const a = l.getAttribute('data-nxg-act');
                    if (a === 'dir') { ev.preventDefault(); openDir(); }
                    else if (a === 'retry') { ev.preventDefault(); if (V.open) renderDir(true); else search(S.raw, true); }
                    else if (a === 'explore') { ev.preventDefault(); push({ k: 'explore', sort: 'explore' }); }
                    else if (a === 'cat') { ev.preventDefault(); push({ k: 'cat', cat: l.getAttribute('data-cat'), sort: 'explore' }); }
                }
            }, true);

            // ---------- search in the tab ----------
            function host() {
                const g = document.getElementById(K.tab); if (!g) return null;
                css();
                let h = document.getElementById(PID);
                if (!h) { h = document.createElement('div'); h.id = PID; h.className = 'nxg-pn'; g.appendChild(h); }
                return h;
            }
            function show() { const g = document.getElementById(K.tab); if (g) g.classList.add('nxg-on'); document.body.classList.add('nx-searching'); host(); }
            function hide() {
                S.tok++; clearTimeout(S.tm); S.q = '';
                const g = document.getElementById(K.tab);
                if (g && g.classList.contains('nxg-on')) { g.classList.remove('nxg-on'); document.body.classList.remove('nx-searching'); }
                const h = document.getElementById(PID); if (h) h.innerHTML = '';
            }
            function mineMatches(q) {
                const out = [];
                myItems().forEach(function (it) { const s = matchName(it.name, q); if (s !== null) out.push({ it: slimMine(it), s: s }); });
                out.sort(function (a, b) { return a.s - b.s || b.it.count - a.it.count; });
                return out.map(function (x) { return x.it; });
            }
            function others(list, q, mine, extra) {
                const seen = new Set(), out = [];
                list.concat(extra || []).forEach(function (g) {
                    if (!g || seen.has(g.id) || mine.has(g.id) || g.privacy === 'private') return;
                    seen.add(g.id);
                    const s = matchName(g.name, q);
                    if (s !== null) out.push({ g: g, s: s });
                });
                out.sort(function (a, b) { return a.s - b.s || countOf(b.g) - countOf(a.g); });
                return out.map(function (x) { return x.g; });
            }
            function paint(mine, more, phase) {
                const h = host(); if (!h) return;
                let html = '';
                if (mine.length) {
                    html += '<div class="nxg-hd"><h3>Your ' + K.plural + '</h3></div>';
                    html += rows(mine.slice(0, SHOW_MAX), function (it) { return (K.kind === 'page' && it.category ? it.category + ' · ' : '') + unitOf(it); }, null, true);
                }
                if (more.length) {
                    html += '<div class="nxg-hd"><h3>More ' + K.plural + '</h3></div>';
                    html += rows(more.slice(0, SHOW_MAX), function (g) { return (K.kind === 'page' && g.category ? g.category + ' · ' : '') + unitOf(g); }, myIds());
                }
                if (!mine.length && !more.length) {
                    if (phase === 'loading') html = skeleton();
                    else if (phase === 'failed') html = '<div class="nxg-msg"><b>Can’t search right now</b>Check your connection and try again.<br><button type="button" data-nxg-act="retry">Retry</button></div>';
                    else html = '<div class="nxg-msg" style="padding-bottom:20px">No results found</div><div class="nxg-msg" style="padding-top:12px">Looking for ' + K.plural + '? You can find more in the<br><a data-nxg-act="dir">' + K.Plural + ' Directory</a></div>';
                }
                h.innerHTML = html;
            }
            function search(raw, now) {
                const q = norm(raw);
                S.raw = raw;
                if (!q) { hide(); return; }
                if (q === S.q && !now) return;
                S.q = q; show();
                const tok = ++S.tok;
                const run = async function () {
                    const mine = mineMatches(q), mset = myIds();
                    const have = D.loaded;
                    paint(mine, have ? others(D.items, q, mset) : [], have ? 'done' : 'loading');
                    const first = q.split(' ')[0];
                    const res = await Promise.all([loadDir(!!now && D.failed), q.length >= 2 ? keyed(first) : Promise.resolve([])]);
                    if (tok !== S.tok) return;
                    if (!D.items.length && D.failed) { paint(mine, [], 'failed'); return; }
                    paint(mine, others(D.items, q, mset, res[1]), 'done');
                };
                clearTimeout(S.tm);
                S.tm = setTimeout(run, now ? 0 : 140);
            }

            // ---------- Directory overlay ----------
            function ov() {
                let o = document.getElementById(OID);
                if (o) return o;
                css();
                o = document.createElement('div'); o.id = OID; o.className = 'nxg-ov';
                o.innerHTML =
                    '<div class="nxgd-h"><div class="nxgd-b" data-r="back"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="butt" stroke-linejoin="miter"><path d="M15.5 3.5L7 12l8.5 8.5"/></svg></div><span class="nxgd-t" data-r="title"></span></div>' +
                    '<div class="smart-btn-group nxgd-chips" data-r="chips" style="display:none"></div>' +
                    '<div class="nxgd-body" data-r="body"></div>';
                document.body.appendChild(o);
                o.querySelector('[data-r=back]').addEventListener('click', back);
                o.querySelector('[data-r=chips]').addEventListener('click', function (ev) {
                    const c = ev.target.closest('.smart-btn'); if (!c) return;
                    const v = V.stack[V.stack.length - 1]; if (!v) return;
                    v.sort = c.getAttribute('data-s'); renderDir(false);
                });
                return o;
            }
            function openDir() {
                const o = ov();
                V.open = true; V.stack = [{ k: 'dir' }];
                o.classList.add('open');
                renderDir(false);
            }
            function push(v) { V.stack.push(v); const b = ov().querySelector('[data-r=body]'); if (b) b.scrollTop = 0; renderDir(false); }
            function back() {
                if (V.stack.length > 1) { V.stack.pop(); renderDir(false); return; }
                V.open = false; V.stack = [];
                const o = document.getElementById(OID); if (o) o.classList.remove('open');
            }
            function rank(list, sort) {
                const a = list.slice(), now = Date.now();
                if (sort === 'popular') a.sort(function (x, y) { return countOf(y) - countOf(x); });
                else if (sort === 'new') a.sort(function (x, y) { return y.createdAt - x.createdAt; });
                else if (sort === 'active') a.sort(function (x, y) { return (y.lastActivityAt || 0) - (x.lastActivityAt || 0) || countOf(y) - countOf(x); });
                else {   // explore: active in the last 14 days first, biggest first; then the rest
                    const live = function (g) { return g.lastActivityAt && now - g.lastActivityAt < 14 * 864e5 ? 1 : 0; };
                    a.sort(function (x, y) { return live(y) - live(x) || countOf(y) - countOf(x); });
                }
                return a;
            }
            function subFor(g, sort) {
                const b = (K.kind === 'page' && g.category ? g.category + ' · ' : '') + unitOf(g);
                if (sort === 'active') return g.lastActivityAt ? unitOf(g) + ' · Active ' + ago(g.lastActivityAt) : b;
                if (sort === 'new') return g.createdAt ? unitOf(g) + ' · Created ' + ago(g.createdAt) : b;
                return b;
            }
            function secHtml(title, sub, act, cat) {
                return '<div class="nxg-sec"><div><h3>' + esc(title) + '</h3>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div><span class="nxg-see" data-nxg-act="' + act + '"' + (cat ? ' data-cat="' + esc(cat) + '"' : '') + '>See all</span></div>';
            }
            function renderDir(force) {
                const o = ov(), body = o.querySelector('[data-r=body]'), chips = o.querySelector('[data-r=chips]'), title = o.querySelector('[data-r=title]');
                const v = V.stack[V.stack.length - 1] || { k: 'dir' };
                title.textContent = v.k === 'dir' ? K.Plural : v.k === 'explore' ? 'Explore ' + K.plural : v.cat;
                if (v.k === 'dir') chips.style.display = 'none';
                else {
                    chips.style.display = 'flex';
                    chips.innerHTML = [['explore', 'Explore'], ['active', 'Most active'], ['popular', 'Popular'], ['new', 'New']].map(function (c) {
                        return '<div class="smart-btn' + (v.sort === c[0] ? ' active' : '') + '" data-s="' + c[0] + '">' + c[1] + '</div>';
                    }).join('');
                }
                const mset = myIds();
                const draw = function () {
                    const list = D.items.filter(function (g) { return !mset.has(g.id) && g.privacy !== 'private'; });
                    const sub = function (g) { return (K.kind === 'page' && g.category ? g.category + ' · ' : '') + unitOf(g); };
                    let html = '';
                    if (!D.loaded && !D.failed) html = skeleton();
                    else if (D.failed && !D.items.length) html = '<div class="nxg-msg"><b>Can’t load ' + K.plural + '</b>Check your connection and try again.<br><button type="button" data-nxg-act="retry">Retry</button></div>';
                    else if (!list.length) html = '<div class="nxg-msg"><b>No ' + K.plural + ' to explore yet</b>Public ' + K.plural + ' will appear here.</div>';
                    else if (v.k === 'dir') {
                        const ex = rank(list, 'explore');
                        html += secHtml('Explore ' + K.plural, '', 'explore') + rows(ex.slice(0, 4), sub);
                        const by = {};
                        list.forEach(function (g) { (by[g.category || 'General'] = by[g.category || 'General'] || []).push(g); });
                        Object.keys(by).sort(function (a, b) { return by[b].reduce(function (s, g) { return s + countOf(g); }, 0) - by[a].reduce(function (s, g) { return s + countOf(g); }, 0); }).forEach(function (c) {
                            html += secHtml(c, '', 'cat', c) + rows(rank(by[c], 'explore').slice(0, 3), sub);
                        });
                        const used = new Set(ex.slice(0, 4).map(function (g) { return g.id; }));
                        const rest = rank(list, 'popular').filter(function (g) { return !used.has(g.id); }).slice(0, 10);
                        if (rest.length) html += secHtml('Explore more ' + K.plural, 'Across all categories', 'explore') + rows(rest, sub);
                    } else {
                        const pool = v.k === 'cat' ? list.filter(function (g) { return (g.category || 'General') === v.cat; }) : list;
                        const r = rank(pool, v.sort || 'explore').slice(0, SHOW_MAX);
                        html = r.length ? rows(r, function (g) { return subFor(g, v.sort); }) : '<div class="nxg-msg">No ' + K.plural + ' here yet</div>';
                    }
                    body.innerHTML = html;
                };
                draw();
                if (force) D.failed = false;
                loadDir(!!force).then(function () { if (V.open && V.stack[V.stack.length - 1] === v) draw(); });
            }

            // ---------- searchKeys (name words, prefixes) written on the item's own doc ----------
            function keysFor(name) {
                const set = new Set();
                words(name).forEach(function (w) { for (let l = 1; l <= 12 && l <= w.length; l++) set.add('k:' + w.slice(0, l)); });
                return Array.from(set).slice(0, 120);
            }
            // Items made before this version: the admin's own device adds the keys once.
            async function ensureKeys() {
                const me = ME();
                if (!me || typeof db === 'undefined') return;
                const items = myItems().slice(0, 25);
                for (let i = 0; i < items.length; i++) {
                    const id = items[i].id, flag = 'nx_gk1_' + K.kind + '_' + id;
                    try {
                        if (localStorage.getItem(flag)) continue;
                        const s = await db.collection(K.coll).doc(id).get();
                        if (!s.exists) continue;
                        const d = s.data() || {};
                        if ((d.adminUsernames || []).indexOf(me) < 0) continue;   // only an admin can edit it
                        if (!Array.isArray(d.searchKeys) || !d.searchKeys.length) await db.collection(K.coll).doc(id).update({ searchKeys: keysFor(d.name) });
                        localStorage.setItem(flag, '1');
                    } catch (e) { /* rules may not allow it: skipped quietly */ }
                }
            }
            if (typeof runOnChatsInit === 'function') runOnChatsInit(function () { setTimeout(ensureKeys, 7000 + (K.delay || 0)); });

            return { search: search, hide: hide, openDir: openDir, keysFor: keysFor, CATS: CATS, _D: D, _V: V };
        }
        // While search results are showing, the search bar band uses the page colour (it was pure black, the page is #050505).
        (function () {
            if (document.getElementById('nxsb-style')) return;
            const st = document.createElement('style'); st.id = 'nxsb-style';
            st.textContent = 'body.nx-searching #searchBarContainer{background:#050505!important}';
            document.head.appendChild(st);
        })();
        window.__nxDir = {
            group: nxMakeDir({
                kind: 'group', tab: 'groups', coll: 'groups', sub: 'myGroups', count: 'memberCount', unit: 'members', unitOne: 'member',
                Single: 'Group', plural: 'groups', Plural: 'Groups', verb: 'Join', done: 'Joined', priv: true, file: 'group.html', param: 'group',
                cats: ['General', 'Technology', 'Business', 'Education', 'Entertainment', 'Sports', 'Lifestyle', 'Religion', 'News'],
                memColl: 'members', memDoc: function (FV) { return { joinedAt: FV.serverTimestamp(), role: 'member' }; }, idxDoc: function (FV) { return { joinedAt: FV.serverTimestamp() }; }
            }),
            page: nxMakeDir({
                kind: 'page', tab: 'pages', coll: 'pages', sub: 'myPages', count: 'followerCount', unit: 'followers', unitOne: 'follower',
                Single: 'Page', plural: 'pages', Plural: 'Pages', verb: 'Follow', done: 'Following', priv: false, file: 'pages.html', param: 'page', delay: 1500,
                cats: function () { return PCO_CATEGORIES; },
                memColl: 'followers', memDoc: function (FV) { return { followedAt: FV.serverTimestamp() }; }, idxDoc: function (FV) { return { followedAt: FV.serverTimestamp() }; }
            }),
            channel: nxMakeDir({
                kind: 'channel', tab: 'channels', coll: 'channels', sub: 'mySubscriptions', count: 'subscriberCount', unit: 'subscribers', unitOne: 'subscriber',
                Single: 'Channel', plural: 'channels', Plural: 'Channels', verb: 'Subscribe', done: 'Subscribed', priv: true, file: 'channels.html', param: 'channel', delay: 3000,
                cats: function () { return CCO_CATEGORIES; },
                memColl: 'subscribers', memDoc: function (FV) { return { subscribedAt: FV.serverTimestamp(), muted: false }; }, idxDoc: function (FV) { return { subscribedAt: FV.serverTimestamp() }; }
            })
        };
        window.__nxGS = window.__nxDir.group;


    function switchTab(element, tabId) {
    document.querySelectorAll('.smart-btn').forEach(btn => btn.classList.remove('active'));
    element.classList.add('active');
    localStorage.setItem('nexus_active_tab', tabId);
    const searchBar = document.getElementById('searchBarContainer');
    const searchWasOpen = searchBar && searchBar.classList.contains('active');

    // Updates yanzu overlay ne na cikin gida — babu navigation, babu loading,
    // yana bude nan take daidai kamar sauran tabs.
    if (tabId === 'updates') {
        document.querySelector('.view-container').style.display = 'none';
        document.getElementById('updatesOverlay').classList.add('active');
        document.getElementById('mainHeaderTitle').textContent = 'Updates';
        if (window.refreshNexusStatusReel) window.refreshNexusStatusReel();
        if (searchWasOpen) { updateSearchPlaceholder(); performGlobalSearch(document.getElementById('searchInput').value); }
        return;
    }
    document.querySelector('.view-container').style.display = '';
    document.getElementById('updatesOverlay').classList.remove('active');
    document.getElementById('mainHeaderTitle').textContent = 'Chats'; 
    document.querySelectorAll('.tab-view').forEach(view => view.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');

    if (tabId === 'groups' || tabId === 'pages' || tabId === 'channels') markTabAsRead(tabId);

    if (searchWasOpen) { updateSearchPlaceholder(); performGlobalSearch(document.getElementById('searchInput').value); }

    // Constellation-view icon a header kawai ya kamata ya bayyana a tab na Friends → subtab Friends
    const netToggle = document.getElementById('globalNetworkViewToggle');
    if (netToggle) netToggle.style.display = (tabId === 'friends' && currentFriendsSubtab === 'friends') ? 'inline-flex' : 'none';
    const filterWrap = document.getElementById('friendStatusFilterWrap');
    if (filterWrap) filterWrap.style.display = (tabId === 'friends' && currentFriendsSubtab === 'friends') ? 'flex' : 'none';
    if (tabId !== 'friends') {
        const netView = document.getElementById('networkViewContainer');
        const listView = document.getElementById('friendsListView');
        if (netView && netView.classList.contains('active')) {
            netView.classList.remove('active');
            listView.style.display = 'block';
            if (netToggle) netToggle.classList.remove('active-view');
        }
    }
        }

        function openStoryViewer(userId) {
            nxWithStory(function () { if (userId === 'my-status') NexusStory.add(); else NexusStory.open(userId); });
        }

        // Mayar da mutum zuwa tab din da yake AIKI a kai (Groups/Pages/Channels/
        // Friends) a KOWANE page load ko refresh — ba kawai bayan wani babban
        // navigation flow ba — ta amfani da 'nexus_active_tab' da switchTab()
        // ke ajiyewa duk lokacin da aka canza tab.
        runOnChatsInit(() => {
            const savedTab = localStorage.getItem('nexus_active_tab');
            if (savedTab && savedTab !== 'personal') {
                const btn = document.querySelector(`.smart-btn[onclick*="'${savedTab}'"]`);
                if (btn) switchTab(btn, savedTab);
            }
            document.documentElement.classList.remove('tab-restore-pending');
        });
        // ============================================================
        // AVATAR TAP BEHAVIOR — shared by Personal, Friends, Groups,
        // Pages and Channels avatars.
        //   Kowane dannawa a kan avatar, ko wane irin nau'i ne, yana
        //   bude wannan karamin popup din daya (avatarPhotoBackdrop).
        //   Abinda ke canjawa shine kadai CONTENT na footer dinsa, wanda
        //   renderApvCapBar() ke kayyadewa bisa ga: nau'in avatar, ko
        //   yana da status/highlights a halin yanzu, da ko group din a
        //   rufe yake (archived).
        // ============================================================

        function userHasActiveStatus(userId) {
            return new Promise(res => nxWithStory(() => NexusStory.has(userId).then(res)));
        }

        // Sabon convention (babu wanda ya wanzu a baya): saka
        // { archived: true } a kan documenti na 'groups/{groupKey}' domin
        // a rufe group din — apvMessageBtn zai zama gray/disabled nan take.
        function isGroupArchived(groupKey) {
            if (!groupKey || typeof db === 'undefined') return Promise.resolve(false);
            return db.collection('groups').doc(groupKey).get()
                .then(doc => !!(doc.exists && doc.data().archived === true))
                .catch(() => false);
        }

        function handleAvatarTap(event) {
            event.preventDefault();
            event.stopPropagation();
            const el = event.currentTarget;
            const kind = el.dataset.avatarKind;
            const key = el.dataset.avatarKey;
            const chatHref = el.dataset.chatHref || '';
            const infoHref = el.dataset.infoHref || '';
            const imgEl = el.tagName === 'IMG' ? el : el.querySelector('img');
            const avatarUrl = imgEl ? imgEl.src : '';
            const container = el.closest('.chat-item, .page-list-item, .friend-row-flex') || el.parentElement;
            let name = '';
            const nameEl = container ? container.querySelector('.name, h3') : null;
            if (nameEl) name = nameEl.textContent.trim();

            openAvatarPhotoViewer(name, avatarUrl, { kind, key, chatHref, infoHref });
        }

        let apvCurrentTarget = null;

        function openAvatarPhotoViewer(name, avatarUrl, target) {
            document.getElementById('apvName').textContent = name || '';
            document.getElementById('apvImage').src = avatarUrl || '';
            apvCurrentTarget = target || null;
            document.getElementById('avatarPhotoBackdrop').classList.add('open');
            renderApvCapBar(target || {});
        }

        function closeAvatarPhotoViewer() {
            document.getElementById('avatarPhotoBackdrop').classList.remove('open');
        }

        function apvMessageAction() {
            closeAvatarPhotoViewer();
            if (apvCurrentTarget && apvCurrentTarget.chatHref) {
                const sep = apvCurrentTarget.chatHref.includes('?') ? '&' : '?';
                // 'autofocus=1' shine siginar da chat-interior.html/pages/
                // channels chat interface ke bukata domin ta bude keyboard
                // dinta kai tsaye a kan typing bar (kamar hoto na 2).
                const url = apvCurrentTarget.chatHref + sep + 'autofocus=1';
                // group.html da pages.html kadai ke SPA-ready a yanzu —
                // sauran (channel/friend) na ci gaba da full reload kamar da.
               const spaReady = apvCurrentTarget.kind === 'group' || apvCurrentTarget.kind === 'page' || apvCurrentTarget.kind === 'channel'; 
                if (spaReady && window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') {
                    window.NexusRouter.navigateTo(url);
                } else {
                    window.location.href = url;
                }
            }
        }
        function apvInfoAction() {
            closeAvatarPhotoViewer();
            if (apvCurrentTarget && apvCurrentTarget.infoHref) {
                const spaReady = apvCurrentTarget.kind === 'group' || apvCurrentTarget.kind === 'page' || apvCurrentTarget.kind === 'channel';
                if (spaReady && window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') {
                    window.NexusRouter.navigateTo(apvCurrentTarget.infoHref);
                } else {
                    window.location.href = apvCurrentTarget.infoHref;
                }
            }
        }

        // ------------------------------------------------------------
        // ICON MARKUP (feather-style, daidai da salon apv-close/apv-
        // action-btn na asali — babu wata sabuwar library da aka kara).
        // ------------------------------------------------------------
        const APV_ICON = {
            message: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>',
            voice:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>',
            video:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>',
            info:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>',
            status:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg>'
        };
        function apvCapHTML(id, iconKey, onclick, disabled) {
            return `<div class="apv-cap${disabled ? ' disabled' : ''}" id="${id}" onclick="${disabled ? '' : onclick}">${APV_ICON[iconKey]}</div>`;
        }
        function apvCapSoloHTML(id, iconKey, label, onclick) {
            return `<div class="apv-cap-solo"><div class="apv-cap" id="${id}" onclick="${onclick}">${APV_ICON[iconKey]}<span>${label}</span></div></div>`;
        }

        // ------------------------------------------------------------
        // renderApvCapBar(target) — babban injin da ke kayyade
        // abinda ke cikin footer din popup, bisa ga bukatunka guda 3-4:
        //
        //   personal/friend, BABU status  → pill daya, icons 4 kadai
        //     (message, voice, video, info), babu title, ta cika bar
        //     gaba daya.
        //   personal/friend, DA status    → pill 4-icons (hagu) + solo
        //     pill "View status" (dama), kamar hoto na 1.
        //   group, BABU highlights        → pill 3-icons (babu video)
        //     ta cika bar gaba daya.
        //   group, DA highlights          → pill 3-icons (hagu) + solo
        //     "View highlights" (dama). Idan group archived, message
        //     button ya zama grey/disabled.
        //   page/channel, BABU highlights → pill 3-icons ta cika bar.
        //   page/channel, DA highlights   → pill 3-icons + solo
        //     "View highlights".
        // ------------------------------------------------------------
        function renderApvCapBar(target) {
            const bar = document.getElementById('apvCapBar');
            const kind = target.kind;
            const key = target.key;
            bar.innerHTML = '<div class="apv-cap-group" id="apvCapGroup"></div>';

            if (kind === 'group' || kind === 'page' || kind === 'channel') {
                Promise.all([
                    kind === 'group' ? isGroupArchived(key) : Promise.resolve(false),
                    entityHighlightItems(kind, key).then(x => x.length > 0)
                ]).then(([archived, hasHighlights]) => {
                    const group = document.getElementById('apvCapGroup');
                    if (!group) return;
                    group.innerHTML =
                        apvCapHTML('apvMessageBtn', 'message', "apvMessageAction()", archived) +
                        apvCapHTML('apvVoiceBtn', 'voice', "apvVoiceAction()") +
                        apvCapHTML('apvInfoBtn', 'info', "apvInfoAction()");
                    if (hasHighlights) {
                        bar.insertAdjacentHTML('beforeend', apvCapSoloHTML('apvHighlightsBtn', 'status', 'View highlights', `viewApvHighlights('${kind}', '${key}')`));
                    }
                });
                return;
            }

            // personal / friend
            userHasActiveStatus(key).then(hasStatus => {
                const group = document.getElementById('apvCapGroup');
                if (!group) return;
                group.innerHTML =
                    apvCapHTML('apvMessageBtn', 'message', "apvMessageAction()") +
                    apvCapHTML('apvVoiceBtn', 'voice', "apvVoiceAction()") +
                    apvCapHTML('apvVideoBtn', 'video', "apvVideoAction()") +
                    apvCapHTML('apvInfoBtn', 'info', "apvInfoAction()");
                if (hasStatus) {
                    bar.insertAdjacentHTML('beforeend', apvCapSoloHTML('apvStatusBtn', 'status', 'View status', `viewApvStatus('${key}')`));
                }
            });
        }

        // Voice/Video call — babu wani sabon call-engine da aka bayar
        // mana yin aiki dashi tukuna, don haka a yanzu suna zuwa ne kai
        // tsaye zuwa chatHref din (kamar message) domin kada su zama
        // matattun buttons; da zaran an gina call system, a maida wadannan
        // biyu su kira shi maimakon wannan.
        function apvVoiceAction() { apvMessageAction(); }
        function apvVideoAction() { apvMessageAction(); }

        // ============================================================
        // STATUS / HIGHLIGHTS from the avatar popup -> the shared viewer
        // ============================================================
        function viewApvStatus(userKey) {
            const name = document.getElementById('apvName').textContent;
            const pic = document.getElementById('apvImage').src;
            closeAvatarPhotoViewer();
            nxWithStory(() => NexusStory.open(userKey, null, { name, pic }));
        }
        // groups/{key}, pages/{key} or channels/{key}: field highlights [{ img, label, type }]
        function entityHighlightItems(kind, key) {
            const col = { group: 'groups', page: 'pages', channel: 'channels' }[kind];
            if (!col || !key || typeof db === 'undefined') return Promise.resolve([]);
            return db.collection(col).doc(key).get()
                .then(doc => ((doc.exists && doc.data().highlights) || []).filter(x => x && x.img))
                .catch(() => []);
        }
        function viewApvHighlights(kind, key) {
            const name = document.getElementById('apvName').textContent;
            const pic = document.getElementById('apvImage').src;
            entityHighlightItems(kind, key).then(items => {
                if (!items.length) return;
                closeAvatarPhotoViewer();
                nxWithStory(() => NexusStory.show(items, { key, name, pic }));
            });
        }

        // ============================================================
        // FRIENDS TAB — 100% real-data engine (no hardcoded/fake rows)
        // ============================================================
        let friendsDataCache = [];      // last computed, sorted friend objects
        // (friendSortMode removed — no filter UI anymore, always sorts by most recently active)
        let myCloseFriends = [];        // cached from users/{myId}.closeFriends
        let myMutedFeed = [];           // cached from users/{myId}.mutedFeed
        let myProfileSignals = { workplace: '', school: '', city: '', neighborhood: '', occupation: '' };
        let activeActionUser = null;    // friend currently open in the action sheet

        function capName(str) {
            return (str || '').split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        }

        function tsToMillis(ts) {
            if (!ts) return 0;
            if (typeof ts === 'number') return ts;
            if (ts.toMillis) return ts.toMillis();
            if (ts.seconds) return ts.seconds * 1000;
            const d = new Date(ts);
            return isNaN(d.getTime()) ? 0 : d.getTime();
        }

        function friendWarmthTier(lastMillis) {
            if (!lastMillis) return 'none';
            const days = (Date.now() - lastMillis) / 86400000;
            if (days < 1) return 'hot';
            if (days < 7) return 'warm';
            if (days < 30) return 'cool';
            return 'cold';
        }

        // A chat between two people can be stored under either id order —
        // try both so real interaction history is never missed.
        async function getInteractionData(otherUser) {
            try {
                const [a, b] = await Promise.all([
                    db.collection('personalChats').doc(`${myId}__${otherUser}`).get(),
                    db.collection('personalChats').doc(`${otherUser}__${myId}`).get()
                ]);
                const doc = a.exists ? a : (b.exists ? b : null);
                if (!doc) return { lastMessageTime: 0 };
                return { lastMessageTime: tsToMillis(doc.data().lastMessageTime) };
            } catch (e) {
                return { lastMessageTime: 0 };
            }
        }

        async function getMutualFriendsCount(otherUser, myFriendIdSet) {
            try {
                const snap = await db.collection('friends')
                    .where('users', 'array-contains', otherUser)
                    .get();
                let count = 0;
                snap.forEach(doc => {
                    const arr = doc.data().users || [];
                    const partner = arr.find(u => u !== otherUser);
                    if (partner && partner !== myId && myFriendIdSet.has(partner)) count++;
                });
                return count;
            } catch (e) {
                return 0;
            }
        }

        async function loadFriendsList() {
            const container = document.getElementById('friends-list-container');
            const closeContainer = document.getElementById('close-friends-container');
            const closeSection = document.getElementById('closeFriendsSection');
            const countLabel = document.getElementById('subtabCount-friends');
            if (!container) return;
            container.innerHTML = '<p style="text-align:center; padding:20px; color:#666;">Loading...</p>';

            await authReadyPromise;
            if (!chatsAuth.currentUser) return;

            try {
                const [snapshot, myUserDoc] = await Promise.all([
                    db.collection('friends').where('users', 'array-contains', myId).get(),
                    db.collection('users').doc(myId).get()
                ]);

                const myUserData = myUserDoc.exists ? myUserDoc.data() : {};
                myCloseFriends = Array.isArray(myUserData.closeFriends) ? myUserData.closeFriends : [];
                myMutedFeed = Array.isArray(myUserData.mutedFeed) ? myUserData.mutedFeed : [];
                myProfileSignals = {
                    workplace: (myUserData.workplace || '').trim(),
                    school: (myUserData.school || '').trim(),
                    city: (myUserData.city || '').trim(),
                    neighborhood: (myUserData.neighborhood || '').trim(),
                    occupation: (myUserData.occupation || '').trim()
                };

                if (snapshot.empty) {
                    countLabel.textContent = '(0)';
                    container.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No friends yet — when you and someone follow each other, they\'ll show up here automatically.</p>';
                    closeSection.style.display = 'none';
                    friendsDataCache = [];
                    renderNetworkGraph([]);
                    if (window.nmoRefreshList) window.nmoRefreshList();
                    return;
                }

                const rawFriends = [];
                snapshot.forEach(doc => {
                    const data = doc.data();
                    if (!Array.isArray(data.users)) return;
                    const otherUser = data.users.find(u => u !== myId);
                    if (!otherUser) return;
                    rawFriends.push({ friendDocId: doc.id, otherUser });
                });

                const myFriendIdSet = new Set(rawFriends.map(f => f.otherUser));

                const enriched = await Promise.all(rawFriends.map(async f => {
                    const [userDoc, interaction, mutualCount, streakDoc] = await Promise.all([
                        db.collection('users').doc(f.otherUser).get(),
                        getInteractionData(f.otherUser),
                        getMutualFriendsCount(f.otherUser, myFriendIdSet),
                        db.collection('users').doc(myId).collection('friendStreaks').doc(f.otherUser).get()
                    ]);
                    const userData = userDoc.exists ? userDoc.data() : {};
                    const fullName = capName(userData.fullName || userData.name || userData.username || f.otherUser);
                    const avatarUrl = userData.userProfilePic || window.NX_AV_BLANK;
                    const isOnline = userData.isOnline === true;
                    const lastMillis = interaction.lastMessageTime;
                    const streakData = streakDoc.exists ? streakDoc.data() : {};
                    return {
                        ...f,
                        fullName, avatarUrl, isOnline,
                        lastMillis,
                        lastSeenMillis: tsToMillis(userData.lastSeen),
                        isDeleted: userData.isDeleted === true,
                        isDeactivated: userData.isDeactivated === true,
                        warmth: friendWarmthTier(lastMillis),
                        mutualCount,
                        isPinned: myCloseFriends.includes(f.otherUser),
                        isMuted: myMutedFeed.includes(f.otherUser),
                        streakCount: streakData.streakCount || 0
                    };
                }));

                friendsDataCache = enriched;
                countLabel.textContent = `(${enriched.length})`;
                renderFriendsSections();
                renderNetworkGraph(enriched);
                if (window.nmoRefreshList) window.nmoRefreshList();

            } catch (err) {
                console.error("Friends load error:", err);
                container.innerHTML = '<p style="text-align:center; padding:20px; color:#ff4444;">Error loading friends</p>';
            }
        }

        let currentFriendStatusFilter = 'all';

        function classifyFriendStatus(f) {
            if (f.isDeleted) return 'deleted';
            if (f.isDeactivated) return 'deactivated';
            if (f.isOnline) return 'online';
            if (!f.lastSeenMillis) return 'longago';
            const days = (Date.now() - f.lastSeenMillis) / 86400000;
            if (days < 7) return 'recent';
            if (days < 30) return 'month';
            return 'longago';
        }

        function sortFriends(list) {
            // Filter dropdown ɗin an cire shi — koyaushe ana amfani da tsari na "most recently active" a default.
            return [...list].sort((a, b) => b.lastMillis - a.lastMillis);
        }

        function lastSeenLabel(isOnline, lastSeenMillis, isDeleted, isDeactivated) {
            if (isDeleted) return 'Account deleted';
            if (isDeactivated) return 'Account deactivated';
            if (isOnline) return 'Active now';
            if (!lastSeenMillis) return 'Offline';
            const days = (Date.now() - lastSeenMillis) / 86400000;
            if (days < 1) return 'last seen recently';
            if (days < 7) return 'last seen within a week';
            if (days < 30) return 'last seen within a month';
            return 'last seen a long time ago';
        }

        function friendRowHtml(f) {
            const daysSince = f.lastMillis ? (Date.now() - f.lastMillis) / 86400000 : Infinity;
            const showReconnect = daysSince > 30 && !f.isDeleted && !f.isDeactivated;
            const streakBadge = f.streakCount >= 2 ? `<div class="streak-flame">🔥</div>` : '';
            const pinBadge = f.isPinned ? `<div class="pin-star">⭐</div>` : '';
            const statusLine = lastSeenLabel(f.isOnline, f.lastSeenMillis, f.isDeleted, f.isDeactivated);
            return `
                <div class="friend-row-flex" data-friend-user="${f.otherUser}" data-friend-name="${f.fullName.toLowerCase()}" data-friend-status="${classifyFriendStatus(f)}">
                    <a href="chat-interior.html?with=${encodeURIComponent(f.otherUser)}&avatar=${encodeURIComponent(f.avatarUrl)}" class="chat-item" style="flex:1;" onclick="bumpFriendshipStreak('${f.otherUser}')">
                        <div class="profile-stack" data-online="${f.isOnline}" data-warmth="${f.warmth}" style="position:relative;"
                             data-avatar-kind="friend" data-avatar-key="${f.otherUser}"
                             data-chat-href="chat-interior.html?with=${encodeURIComponent(f.otherUser)}&avatar=${encodeURIComponent(f.avatarUrl)}"
                             data-info-href="me.html?user=${encodeURIComponent(f.otherUser)}"
                             onclick="handleAvatarTap(event)">
                            ${streakBadge}${pinBadge}
                            <img src="${f.avatarUrl}" class="user-img">
                        </div>
                        <div class="chat-details">
                            <span class="name">${f.fullName}</span>
                            <div class="friend-meta-line">
                                <p class="preview-text" style="margin:0;">${statusLine}</p>
                                ${showReconnect ? `<span class="reconnect-chip" onclick="event.preventDefault(); event.stopPropagation(); window.location.href='chat-interior.html?with=${encodeURIComponent(f.otherUser)}&avatar=${encodeURIComponent(f.avatarUrl)}'">👋 Say hi</span>` : ''}
                            </div>
                        </div>
                    </a>
                    <div class="friends-icon-btn" style="padding:0 12px;" onclick="openFriendActions('${f.otherUser}')">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="12" cy="19" r="2"></circle></svg>
                    </div>
                </div>`;
        }

        function renderFriendsSections() {
            const container = document.getElementById('friends-list-container');
            const closeContainer = document.getElementById('close-friends-container');
            const closeSection = document.getElementById('closeFriendsSection');

            let sorted = sortFriends(friendsDataCache);
            if (currentFriendStatusFilter !== 'all') {
                sorted = sorted.filter(f => classifyFriendStatus(f) === currentFriendStatusFilter);
            }
            const pinned = sorted.filter(f => f.isPinned);
            const rest = sorted.filter(f => !f.isPinned);

            if (pinned.length) {
                closeSection.style.display = 'block';
                closeContainer.innerHTML = pinned.map(friendRowHtml).join('');
            } else {
                closeSection.style.display = 'none';
            }

            container.innerHTML = rest.map(friendRowHtml).join('') ||
                (pinned.length ? '' : '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No friends match this filter</p>');
        }

        function toggleFriendStatusFilterMenu(e) {
            e.stopPropagation();
            document.getElementById('friendStatusFilterMenu').classList.toggle('open');
        }

        function applyFriendStatusFilter(type, el) {
            currentFriendStatusFilter = type;
            document.querySelectorAll('#friendStatusFilterMenu .friend-status-filter-option').forEach(o => o.classList.remove('active'));
            el.classList.add('active');
            document.getElementById('friendStatusFilterMenu').classList.remove('open');
            renderFriendsSections();
        }

        document.addEventListener('click', function (e) {
            const menu = document.getElementById('friendStatusFilterMenu');
            if (menu && !e.target.closest('.friend-status-filter-wrap')) menu.classList.remove('open');
        });

        // ============================================================
        // FRIENDS / FOLLOWERS / FOLLOWING / SUGGESTED — sub-tab bar
        // ============================================================
        let currentFriendsSubtab = 'friends';
        const friendsSubtabLoaded = { friends: false, followers: false, following: false, suggested: false };

        function switchFriendsSubtab(tab) {
            currentFriendsSubtab = tab;
            document.querySelectorAll('#friendsSubtabs .friends-subtab').forEach(el => {
                el.classList.toggle('active', el.dataset.subtab === tab);
            });
            document.querySelectorAll('.friends-subtab-panel').forEach(el => el.classList.remove('active'));
            document.getElementById(`friendsSubtabPanel-${tab}`).classList.add('active');

            const netToggle = document.getElementById('globalNetworkViewToggle');
            if (netToggle) netToggle.style.display = (tab === 'friends') ? 'inline-flex' : 'none';
            const filterWrap = document.getElementById('friendStatusFilterWrap');
            if (filterWrap) filterWrap.style.display = (tab === 'friends') ? 'flex' : 'none';

            const searchBar = document.getElementById('searchBarContainer');
            const searchWasOpen = searchBar && searchBar.classList.contains('active');
            if (searchWasOpen) updateSearchPlaceholder();

            const wasAlreadyLoaded = friendsSubtabLoaded[tab] || tab === 'friends';
            if (tab === 'followers' && !friendsSubtabLoaded.followers) { friendsSubtabLoaded.followers = true; loadFollowersList(); }
            if (tab === 'following' && !friendsSubtabLoaded.following) { friendsSubtabLoaded.following = true; loadFollowingList(); }
            if (tab === 'suggested' && !friendsSubtabLoaded.suggested) { friendsSubtabLoaded.suggested = true; loadSuggestedTab(); }

            if (searchWasOpen) {
                const q = document.getElementById('searchInput').value;
                if (wasAlreadyLoaded) { performGlobalSearch(q); }
                else { setTimeout(() => performGlobalSearch(q), 700); } // jira Firestore load na farko
            }
        }

        // ============================================================
        // ADD FRIENDS OVERLAY (Following / Suggested) — opened from the
        // New Message screen's add-contact FAB. Reuses the exact same
        // loadFollowingList() / loadSuggestedTab() / personRowHtml() the
        // main Friends tab uses, just pointed at this overlay's own
        // containers so nothing in the main Friends tab is touched.
        // ============================================================
        const afoSubtabLoaded = { following: false, suggested: false };

        function openAddFriendsOverlay() {
            document.getElementById('addFriendsOverlay').classList.add('nmo-open');
            if (!afoSubtabLoaded.following) { afoSubtabLoaded.following = true; loadFollowingList('afoFollowingContainer'); }
        }
        function closeAddFriendsOverlay() {
            document.getElementById('addFriendsOverlay').classList.remove('nmo-open');
        }
        function switchAfoSubtab(tab) {
            document.querySelectorAll('#addFriendsOverlay .afo-subtab').forEach(el => el.classList.remove('active'));
            document.getElementById('afoSubtab-' + tab).classList.add('active');
            document.querySelectorAll('#addFriendsOverlay .afo-panel').forEach(el => el.classList.remove('active'));
            document.getElementById('afoPanel-' + tab).classList.add('active');
            if (tab === 'suggested' && !afoSubtabLoaded.suggested) { afoSubtabLoaded.suggested = true; loadSuggestedTab('afoSuggestedContainer'); }
        }

        // Shared row template for Followers / Following / Suggested (plain contact-list style,
        // matching the WhatsApp Contacts reference — avatar, name, last-seen line, one action button).
        function personRowHtml(p, kind) {
            let actionHtml = '';
            if (kind === 'follower') {
                actionHtml = p.iFollowThem
                    ? `<span class="person-row-badge">Following</span>`
                    : `<button class="person-row-btn" id="fbbtn-${p.uid}" onclick="event.stopPropagation(); followBackUser('${p.uid}', this)">Follow Back</button>`;
            } else if (kind === 'following') {
                actionHtml = `<button class="person-row-btn following" id="unfbtn-${p.uid}" onclick="event.stopPropagation(); unfollowFromList('${p.uid}', this)">Following</button>`;
            } else if (kind === 'suggested') {
                actionHtml = `<button class="person-row-btn" id="sugbtn-${p.uid}" onclick="event.stopPropagation(); followSuggestedUser('${p.uid}', this)">Follow</button>`;
            }
            const subLine = kind === 'suggested' ? (p.reason || 'Suggested for you') : lastSeenLabel(p.isOnline, p.lastSeenMillis);
            const _e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
            return `
                <div class="chat-item" onclick="openPersonProfile(this)" data-uid="${encodeURIComponent(p.uid).replace(/'/g, '%27')}" style="cursor:pointer;">
                    <div class="profile-stack" data-online="${p.isOnline}"><img src="${_e(p.avatarUrl)}" class="user-img"></div>
                    <div class="chat-details">
                        <span class="name">${_e(p.fullName)}</span>
                        <p class="preview-text" style="margin:0;">${_e(subLine)}</p>
                    </div>
                    ${actionHtml}
                </div>`;
        }

        // Opens a person's profile. When this is done from the Add friends screen we remember it,
        // so Back (see router.js) brings the person to this screen again instead of Home.
        function openPersonProfile(el) {
            const uid = decodeURIComponent(el.dataset.uid || '');
            if (!uid) return;
            const url = 'me.html?user=' + encodeURIComponent(uid);
            try {
                const ov = document.getElementById('addFriendsOverlay');
                if (ov && ov.classList.contains('nmo-open')) {
                    sessionStorage.setItem('nx_back_to', JSON.stringify({ from: 'me.html', to: 'chats.html', t: Date.now() }));
                    sessionStorage.setItem('nx_reopen', 'addFriends');
                }
            } catch (e) {}
            if (window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') window.NexusRouter.navigateTo(url);
            else window.location.href = url;
        }
        window.openPersonProfile = openPersonProfile;

        // Coming back from a profile that was opened from Add friends: open that screen again.
        runOnChatsInit(function () {
            try {
                if (sessionStorage.getItem('nx_reopen') === 'addFriends') {
                    sessionStorage.removeItem('nx_reopen');
                    setTimeout(function () { if (typeof openAddFriendsOverlay === 'function') openAddFriendsOverlay(); }, 150);
                }
            } catch (e) {}
        });

        async function loadFollowersList() {
            const container = document.getElementById('followers-list-container');
            container.innerHTML = '<p style="text-align:center; padding:20px; color:#666;">Loading...</p>';
            try {
                const [followersSnap, myFollowsSnap] = await Promise.all([
                    db.collection('follows').where('following', '==', myId).get(),
                    db.collection('follows').where('follower', '==', myId).get()
                ]);
                const iFollowSet = new Set(myFollowsSnap.docs.map(d => d.data().following));
                const followerIds = [...new Set(followersSnap.docs.map(d => d.data().follower).filter(u => u && u !== myId))];
                document.getElementById('subtabCount-followers').textContent = `(${followerIds.length})`;

                if (!followerIds.length) {
                    container.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No followers yet</p>';
                    return;
                }
                const profiles = await Promise.all(followerIds.map(uid => db.collection('users').doc(uid).get()));
                const people = followerIds.map((uid, i) => {
                    const d = profiles[i].exists ? profiles[i].data() : {};
                    return {
                        uid, fullName: capName(d.fullName || d.name || d.username || uid),
                        avatarUrl: d.userProfilePic || window.NX_AV_BLANK,
                        isOnline: d.isOnline === true, lastSeenMillis: tsToMillis(d.lastSeen),
                        iFollowThem: iFollowSet.has(uid)
                    };
                });
                container.innerHTML = people.map(p => personRowHtml(p, 'follower')).join('');
            } catch (e) {
                console.error('Followers load error:', e);
                container.innerHTML = '<p style="text-align:center; padding:20px; color:#ff4444;">Error loading followers</p>';
            }
        }

        async function loadFollowingList(containerId = 'following-list-container') {
            const container = document.getElementById(containerId);
            if (!container) return;
            const cacheKey = 'nx_following_v1_' + myId;
            let shownFromCache = false;
            try {
                const c = JSON.parse(localStorage.getItem(cacheKey) || 'null');
                if (c && Array.isArray(c.people) && c.people.length) {
                    container.innerHTML = c.people.map(p => personRowHtml(p, 'following')).join('');
                    const ce = document.getElementById('subtabCount-following'); if (ce) ce.textContent = `(${c.people.length})`;
                    shownFromCache = true;
                }
            } catch (e) {}
            if (!shownFromCache) container.innerHTML = '<p style="text-align:center; padding:20px; color:#666;">Loading...</p>';
            try {
                const myFollowsSnap = await db.collection('follows').where('follower', '==', myId).get();
                const followingIds = [...new Set(myFollowsSnap.docs.map(d => d.data().following).filter(u => u && u !== myId))];
                document.getElementById('subtabCount-following').textContent = `(${followingIds.length})`;

                if (!followingIds.length) {
                    try { localStorage.removeItem(cacheKey); } catch (e) {}
                    container.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">Not following anyone yet</p>';
                    return;
                }
                const profiles = await Promise.all(followingIds.map(uid => db.collection('users').doc(uid).get()));
                const people = followingIds.map((uid, i) => {
                    const d = profiles[i].exists ? profiles[i].data() : {};
                    return {
                        uid, fullName: capName(d.fullName || d.name || d.username || uid),
                        avatarUrl: d.userProfilePic || window.NX_AV_BLANK,
                        isOnline: d.isOnline === true, lastSeenMillis: tsToMillis(d.lastSeen)
                    };
                });
                container.innerHTML = people.map(p => personRowHtml(p, 'following')).join('');
                try { localStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), people: people.slice(0, 200) })); } catch (e) {}
            } catch (e) {
                console.error('Following load error:', e);
                if (!shownFromCache) container.innerHTML = '<p style="text-align:center; padding:20px; color:#ff4444;">Error loading following</p>';
            }
        }

        async function followBackUser(otherUser, btnEl) {
            return followSuggestedUser(otherUser, btnEl);
        }

        async function unfollowFromList(otherUser, btnEl) {
            if (!confirm(`Unfollow ${capName(otherUser)}?`)) return;
            btnEl.disabled = true;
            try {
                await unfollowMySide(otherUser);
                const row = btnEl.closest('.chat-item');
                if (row) row.remove();
                const countEl = document.getElementById('subtabCount-following');
                const current = parseInt((countEl.textContent.match(/\d+/) || ['0'])[0], 10);
                countEl.textContent = `(${Math.max(0, current - 1)})`;
            } catch (e) {
                console.error('Unfollow error:', e);
                btnEl.disabled = false;
            }
        }

        // Friendship Streak — increments on real chat opens (one bump per calendar day).
        // Stored under users/{myId}/friendStreaks/{otherUser} — a subcollection of MY OWN
        // user doc, which the Firestore rules already allow any signed-in user to write to
        // (match /users/{username}/{subcollection}/{docId} { allow write: if request.auth != null; }).
        // This avoids needing an "update" rule on the top-level /friends collection, which
        // the current rules do not grant.
        function bumpFriendshipStreak(otherUser) {
            const todayStr = new Date().toISOString().slice(0, 10);
            const ref = db.collection('users').doc(myId).collection('friendStreaks').doc(otherUser);
            ref.get().then(doc => {
                const data = doc.exists ? doc.data() : {};
                if (data.streakLastDate === todayStr) return; // already counted today
                const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                const newCount = data.streakLastDate === yesterday ? (data.streakCount || 0) + 1 : 1;
                ref.set({ streakCount: newCount, streakLastDate: todayStr }, { merge: true });
            }).catch(() => {});
        }

        // --- Friend action sheet: See Friends / Message / Profile / Pin / Mute / Block / Remove ---
        function openFriendActions(otherUser) {
            const f = friendsDataCache.find(x => x.otherUser === otherUser);
            if (!f) return;
            activeActionUser = f;
            const firstName = f.fullName.split(' ')[0];
            document.getElementById('friendActionTitle').textContent = f.fullName;
            document.getElementById('friendActionSeeFriendsLabel').textContent = `See ${firstName}'s Friends`;
            document.getElementById('friendActionMessageLabel').textContent = `Message ${firstName}`;
            document.getElementById('friendActionPinLabel').textContent = f.isPinned ? `Remove ${firstName} from Close Friends` : `Add ${firstName} to Close Friends`;
            document.getElementById('friendActionMuteLabel').textContent = f.isMuted ? `Unmute ${firstName}'s Posts` : `Mute ${firstName}'s Posts`;
            document.getElementById('friendActionMuteDesc').textContent = f.isMuted
                ? `You'll start seeing their posts in your feed again.`
                : `Stop seeing their posts in your feed. You'll stay friends and they won't be notified.`;
            document.getElementById('friendActionBlockLabel').textContent = `Block ${firstName}`;
            document.getElementById('friendActionRemoveLabel').textContent = `Remove ${firstName} as a Friend`;

            document.getElementById('friendActionSeeFriends').onclick = () => {
                window.location.href = `profile.html?user=${encodeURIComponent(f.otherUser)}&tab=friends`;
            };
            document.getElementById('friendActionMessage').onclick = () => {
                window.location.href = `chat-interior.html?with=${encodeURIComponent(f.otherUser)}&avatar=${encodeURIComponent(f.avatarUrl)}`;
            };
            document.getElementById('friendActionProfile').onclick = () => {
                window.location.href = `profile.html?user=${encodeURIComponent(f.otherUser)}`;
            };
            document.getElementById('friendActionPin').onclick = () => togglePinCloseFriend(f.otherUser);
            document.getElementById('friendActionMute').onclick = () => toggleMuteFriend(f.otherUser);
            document.getElementById('friendActionBlock').onclick = () => blockUserConfirm(f.otherUser, f.friendDocId);
            document.getElementById('friendActionRemove').onclick = () => removeFriendConfirm(f.otherUser, f.friendDocId);
            document.getElementById('friendActionBackdrop').classList.add('open');
        }

        function closeFriendActions() {
            document.getElementById('friendActionBackdrop').classList.remove('open');
        }

        async function togglePinCloseFriend(otherUser) {
            closeFriendActions();
            const shouldPin = !myCloseFriends.includes(otherUser);
            try {
                await db.collection('users').doc(myId).set({
                    closeFriends: shouldPin
                        ? firebase.firestore.FieldValue.arrayUnion(otherUser)
                        : firebase.firestore.FieldValue.arrayRemove(otherUser)
                }, { merge: true });
                if (shouldPin) myCloseFriends.push(otherUser);
                else myCloseFriends = myCloseFriends.filter(u => u !== otherUser);
                friendsDataCache = friendsDataCache.map(f => f.otherUser === otherUser ? { ...f, isPinned: shouldPin } : f);
                renderFriendsSections();
            } catch (e) { console.error('Pin error:', e); }
        }

        // Mute — hide someone's posts from your feed without touching the friendship/follow at all.
        // Stored on your own profile doc (users/{myId}.mutedFeed), which you always have full
        // write access to under the current security rules.
        async function toggleMuteFriend(otherUser) {
            closeFriendActions();
            const shouldMute = !myMutedFeed.includes(otherUser);
            try {
                await db.collection('users').doc(myId).set({
                    mutedFeed: shouldMute
                        ? firebase.firestore.FieldValue.arrayUnion(otherUser)
                        : firebase.firestore.FieldValue.arrayRemove(otherUser)
                }, { merge: true });
                if (shouldMute) myMutedFeed.push(otherUser);
                else myMutedFeed = myMutedFeed.filter(u => u !== otherUser);
                friendsDataCache = friendsDataCache.map(f => f.otherUser === otherUser ? { ...f, isMuted: shouldMute } : f);
            } catch (e) { console.error('Mute error:', e); }
        }

        // Shared helper — unfollow my own side of the relationship (the only side rules allow me to touch).
        async function unfollowMySide(otherUser) {
            const mine = await db.collection('follows').where('follower', '==', myId).get();
            const myFollowDoc = mine.docs.find(d => d.data().following === otherUser);
            if (myFollowDoc) {
                await myFollowDoc.ref.delete();
                await db.collection('users').doc(otherUser).update({ followerCount: firebase.firestore.FieldValue.increment(-1) }).catch(() => {});
                await db.collection('users').doc(myId).update({ followingCount: firebase.firestore.FieldValue.increment(-1) }).catch(() => {});
            }
        }

        /* PRIVACY: my "friendList" = people allowed to see my friends-only posts (only I can write it) */
        function nxGrant(other, on) {
            try { const r = db.collection('users').doc(myId).collection('friendList').doc(other); (on ? r.set({ at: Date.now() }) : r.delete()).catch(() => {}); } catch (e) {}
        }

        async function removeFriendConfirm(otherUser, friendDocId) {
            closeFriendActions();
            if (!confirm(`Remove ${capName(otherUser)} from your friends? This will unfollow them.`)) return;
            try {
                await db.collection('friends').doc(friendDocId).delete();
                nxGrant(otherUser, false);
                await db.collection('users').doc(myId).update({ friendCount: firebase.firestore.FieldValue.increment(-1) }).catch(() => {});
                await db.collection('users').doc(otherUser).update({ friendCount: firebase.firestore.FieldValue.increment(-1) }).catch(() => {});
                await unfollowMySide(otherUser);
                loadFriendsList();
            } catch (e) {
                console.error('Remove friend error:', e);
                alert('Something went wrong removing this friend.');
            }
        }

        // Block — records the block on your own profile (real, persisted), removes the
        // friendship, and unfollows your side. NOTE: fully stopping them from messaging/finding
        // you also requires chat-interior.html, profile.html and search/feed queries to check
        // users/{myId}.blockedUsers — that enforcement lives outside this file.
        async function blockUserConfirm(otherUser, friendDocId) {
            closeFriendActions();
            if (!confirm(`Block ${capName(otherUser)}? They won't be able to message you, see your profile, or find you in search. This also removes them as a friend.`)) return;
            try {
                await db.collection('users').doc(myId).set({
                    blockedUsers: firebase.firestore.FieldValue.arrayUnion(otherUser),
                    blocked: firebase.firestore.FieldValue.arrayUnion(otherUser)
                }, { merge: true });

                await db.collection('friends').doc(friendDocId).delete().catch(() => {});
                nxGrant(otherUser, false);
                await db.collection('users').doc(myId).update({ friendCount: firebase.firestore.FieldValue.increment(-1) }).catch(() => {});
                await db.collection('users').doc(otherUser).update({ friendCount: firebase.firestore.FieldValue.increment(-1) }).catch(() => {});
                await unfollowMySide(otherUser);

                loadFriendsList();
            } catch (e) {
                console.error('Block error:', e);
                alert('Something went wrong blocking this user.');
            }
        }

        // --- People You May Know: real, multi-signal engine ---
        // Combines 7 real signals (no random strangers, no fabricated reasons):
        //   Relational:  1) Mutual friends   2) Follows you (not followed back yet)
        //   Demographic: 3) Same workplace  4) Same school  5) Same city
        //                6) Same neighborhood/unguwa  7) Same occupation/sana'a
        // Demographic signals only activate once YOU have filled that field on your own
        // profile (users/{myId}.workplace/school/city/neighborhood/occupation) — comparing
        // against an empty field would just match everyone who also left it blank, which
        // isn't a real signal. Each card shows the actual reason(s) it was suggested.
        function reasonLabel(r) {
            const parts = [];
            if (r.mutual > 0) parts.push(`${r.mutual} mutual friend${r.mutual !== 1 ? 's' : ''}`);
            if (r.workplace) parts.push('Same workplace');
            if (r.school) parts.push('Same school');
            if (r.neighborhood) parts.push('Same neighborhood');
            else if (r.city) parts.push('Same city');
            if (r.occupation) parts.push('Same occupation');
            if (r.sameVendor) parts.push('Chats with same vendor');
            if (r.coLiked > 0) parts.push('Likes similar posts');
            if (r.repliedToComment) parts.push('You replied to their comment');
            if (!parts.length && r.followsMe) parts.push('Follows you');
            return parts.slice(0, 2).join(' · ') || 'Suggested for you';
        }

        async function loadSuggestedTab(containerId = 'suggested-list-container') {
            const container = document.getElementById(containerId);
            if (!container) return;
            container.innerHTML = '<p style="text-align:center; padding:20px; color:#666;">Loading...</p>';

            try {
                // Use the already-loaded friends list if available; otherwise fetch a quick copy.
                let myFriendIdSet;
                if (friendsDataCache.length || friendsSubtabLoaded.friends) {
                    myFriendIdSet = new Set(friendsDataCache.map(f => f.otherUser));
                } else {
                    const snap = await db.collection('friends').where('users', 'array-contains', myId).get();
                    myFriendIdSet = new Set();
                    snap.forEach(doc => {
                        const other = (doc.data().users || []).find(u => u !== myId);
                        if (other) myFriendIdSet.add(other);
                    });
                }

                const reasons = new Map(); // uid -> { mutual, followsMe, workplace, school, city, neighborhood, occupation, coLiked, repliedToComment, sameVendor }
                const bump = (uid, key, val) => {
                    if (!uid || uid === myId || myFriendIdSet.has(uid)) return;
                    if (!reasons.has(uid)) reasons.set(uid, { mutual: 0, followsMe: false, workplace: false, school: false, city: false, neighborhood: false, occupation: false, coLiked: 0, repliedToComment: false, sameVendor: false });
                    const r = reasons.get(uid);
                    if (key === 'mutual' || key === 'coLiked') r[key] += val; else r[key] = true;
                };

                // Signal 1: mutual friends (friends-of-friends)
                if (myFriendIdSet.size > 0) {
                    const sampleFriends = [...myFriendIdSet].slice(0, 6);
                    const snaps = await Promise.all(sampleFriends.map(fid =>
                        db.collection('friends').where('users', 'array-contains', fid).get()
                    ));
                    snaps.forEach(snap => snap.forEach(doc => {
                        (doc.data().users || []).forEach(u => bump(u, 'mutual', 1));
                    }));
                }

                // Signal 2: people who follow you but you haven't followed back
                const [followersSnap, myFollowsSnap] = await Promise.all([
                    db.collection('follows').where('following', '==', myId).get(),
                    db.collection('follows').where('follower', '==', myId).get()
                ]);
                const alreadyFollowing = new Set(myFollowsSnap.docs.map(d => d.data().following));
                followersSnap.docs.forEach(d => {
                    const u = d.data().follower;
                    if (u !== myId && !alreadyFollowing.has(u)) bump(u, 'followsMe', true);
                });

                // Signals 3–7: demographic matches — only queried for fields you've actually filled in
                const demoJobs = [];
                if (myProfileSignals.workplace) demoJobs.push(['workplace', db.collection('users').where('workplace', '==', myProfileSignals.workplace).limit(15).get()]);
                if (myProfileSignals.school) demoJobs.push(['school', db.collection('users').where('school', '==', myProfileSignals.school).limit(15).get()]);
                if (myProfileSignals.city) demoJobs.push(['city', db.collection('users').where('city', '==', myProfileSignals.city).limit(15).get()]);
                if (myProfileSignals.neighborhood) demoJobs.push(['neighborhood', db.collection('users').where('neighborhood', '==', myProfileSignals.neighborhood).limit(15).get()]);
                if (myProfileSignals.occupation) demoJobs.push(['occupation', db.collection('users').where('occupation', '==', myProfileSignals.occupation).limit(15).get()]);

                if (demoJobs.length) {
                    const demoResults = await Promise.all(demoJobs.map(([, p]) => p));
                    demoResults.forEach((snap, i) => {
                        const key = demoJobs[i][0];
                        snap.forEach(doc => bump(doc.id, key, true));
                    });
                }

                // Signal 8: Co-Liked Posts — people who liked the same posts as you.
                // likes docs: { postId, user, timestamp }. We sample a handful of posts you've
                // liked, then find other people who liked those same posts.
                try {
                    const myLikesSnap = await db.collection('likes').where('user', '==', myId).limit(20).get();
                    const myLikedPostIds = [...new Set(myLikesSnap.docs.map(d => d.data().postId).filter(Boolean))].slice(0, 8);
                    if (myLikedPostIds.length) {
                        const likeSnaps = await Promise.all(myLikedPostIds.map(pid =>
                            db.collection('likes').where('postId', '==', pid).get()
                        ));
                        likeSnaps.forEach(snap => snap.forEach(doc => {
                            const u = doc.data().user;
                            if (u && u !== myId) bump(u, 'coLiked', 1);
                        }));
                    }
                } catch (e) { console.error('Co-liked signal error:', e); }

                // Signal 9: Replied to Comment — people whose comment you replied to.
                // nexus_contributions docs: { postId, parentId, username, content }. A reply has
                // parentId set to the parent comment's doc ID; that parent doc's own `username`
                // field is the person you replied to.
                try {
                    const myCommentsSnap = await db.collection('nexus_contributions').where('username', '==', myId).limit(30).get();
                    const myReplyParentIds = [...new Set(myCommentsSnap.docs.map(d => d.data().parentId).filter(Boolean))].slice(0, 10);
                    if (myReplyParentIds.length) {
                        const parentDocs = await Promise.all(myReplyParentIds.map(pid => db.collection('nexus_contributions').doc(pid).get()));
                        parentDocs.forEach(doc => {
                            if (!doc.exists) return;
                            const repliedToUser = doc.data().username;
                            if (repliedToUser && repliedToUser !== myId) bump(repliedToUser, 'repliedToComment', true);
                        });
                    }
                } catch (e) { console.error('Reply signal error:', e); }

                // Signal 10: Cross-Vendor Interest — people chatting with the same vendor(s) as you.
                // vendor-chat.html now writes a real `customerId` field on every customer message
                // (see the fix applied there), so this runs as two clean indexed queries instead
                // of a full collection scan. Older chats sent before that fix won't have
                // customerId yet and simply won't be counted — no guessing involved.
                try {
                    const myVendorChatsSnap = await db.collection('vendorChats').where('customerId', '==', myId).get();
                    const myVendorIds = [...new Set(myVendorChatsSnap.docs.map(d => d.data().vendorId).filter(Boolean))].slice(0, 8);
                    if (myVendorIds.length) {
                        const vendorSnaps = await Promise.all(myVendorIds.map(vid =>
                            db.collection('vendorChats').where('vendorId', '==', vid).get()
                        ));
                        vendorSnaps.forEach(snap => snap.forEach(doc => {
                            const otherCustomer = doc.data().customerId;
                            if (otherCustomer && otherCustomer !== myId) bump(otherCustomer, 'sameVendor', true);
                        }));
                    }
                } catch (e) { console.error('Vendor signal error:', e); }

                alreadyFollowing.forEach(uid => reasons.delete(uid));
                reasons.delete(myId);

                document.getElementById('subtabCount-suggested').textContent = `(${reasons.size})`;

                if (!reasons.size) {
                    container.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No suggestions yet — follow a few people or fill in your workplace/school/city in Edit Profile to get started.</p>';
                    return;
                }

                const scored = [...reasons.entries()].map(([uid, r]) => {
                    const score = r.mutual * 3 + (r.followsMe ? 2 : 0)
                        + (r.workplace ? 2.5 : 0) + (r.school ? 2.5 : 0) + (r.city ? 1.5 : 0) + (r.neighborhood ? 2 : 0) + (r.occupation ? 1.5 : 0)
                        + (r.coLiked * 0.5) + (r.repliedToComment ? 1.5 : 0) + (r.sameVendor ? 1 : 0);
                    return { uid, r, score };
                }).sort((a, b) => b.score - a.score).slice(0, 25);

                const profiles = await Promise.all(scored.map(s => db.collection('users').doc(s.uid).get()));

                container.innerHTML = scored.map((s, i) => {
                    const userData = profiles[i].exists ? profiles[i].data() : {};
                    const p = {
                        uid: s.uid,
                        fullName: capName(userData.fullName || userData.name || userData.username || s.uid),
                        avatarUrl: userData.userProfilePic || window.NX_AV_BLANK,
                        isOnline: userData.isOnline === true,
                        lastSeenMillis: tsToMillis(userData.lastSeen),
                        reason: reasonLabel(s.r)
                    };
                    return personRowHtml(p, 'suggested');
                }).join('');
            } catch (e) {
                console.error('Suggestions error:', e);
                container.innerHTML = '<p style="text-align:center; padding:20px; color:#ff4444;">Error loading suggestions</p>';
            }
        }

        async function followSuggestedUser(otherUser, btnEl) {
            if (btnEl.classList.contains('done')) return;
            btnEl.disabled = true;
            btnEl.textContent = '...';
            try {
                await db.collection('follows').add({
                    follower: myId, following: otherUser,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });
                await db.collection('users').doc(otherUser).update({ followerCount: firebase.firestore.FieldValue.increment(1) }).catch(() => {});
                await db.collection('users').doc(myId).set({ followingCount: firebase.firestore.FieldValue.increment(1) }, { merge: true });

                const theirFollowsSnap = await db.collection('follows').where('follower', '==', otherUser).get();
                const isMutual = theirFollowsSnap.docs.some(d => d.data().following === myId);

                if (isMutual) {
                    await db.collection('users').doc(otherUser).update({ friendCount: firebase.firestore.FieldValue.increment(1) }).catch(() => {});
                    await db.collection('users').doc(myId).update({ friendCount: firebase.firestore.FieldValue.increment(1) }).catch(() => {});
                    await db.collection('friends').add({ users: [myId, otherUser], createdAt: firebase.firestore.FieldValue.serverTimestamp() });
                    nxGrant(otherUser, true);
                    await db.collection('notifications').add({
                        to: otherUser, from: myId, type: 'new_friend',
                        message: `${myId} followed you back — you're friends now!`,
                        read: false, timestamp: firebase.firestore.FieldValue.serverTimestamp()
                    });
                } else {
                    await db.collection('notifications').add({
                        to: otherUser, from: myId, type: 'new_follower',
                        message: `${myId} started following you`,
                        read: false, timestamp: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }
                btnEl.textContent = 'Following';
                btnEl.classList.add('done', 'following');
                btnEl.disabled = false;
            } catch (e) {
                console.error('Follow error:', e);
                btnEl.textContent = 'Follow';
                btnEl.disabled = false;
            }
        }

        // --- Constellation / Network View — a live map of your friendships ---
        function toggleNetworkView() {
            const listView = document.getElementById('friendsListView');
            const netView = document.getElementById('networkViewContainer');
            const toggleBtn = document.getElementById('globalNetworkViewToggle');
            const isActive = netView.classList.toggle('active');
            listView.style.display = isActive ? 'none' : 'block';
            if (toggleBtn) toggleBtn.classList.toggle('active-view', isActive);
        }

        function renderNetworkGraph(list) {
            const wrap = document.getElementById('networkSvgWrap');
            if (!wrap) return;
            if (!list.length) { wrap.innerHTML = '<p style="text-align:center; color:#555; font-size: var(--nx-fs-m); padding:30px;">No friends to map yet</p>'; return; }

            const size = 320, cx = size / 2, cy = size / 2, radius = size * 0.38;
            const warmthColor = { hot: '#00F2FF', warm: '#4FD2E0', cool: '#7A8B99', cold: '#3A4249', none: '#2A2E35' };
            const n = list.length;

            let linksSvg = '', nodesSvg = '';
            list.forEach((f, i) => {
                const angle = (2 * Math.PI * i) / n - Math.PI / 2;
                const x = cx + radius * Math.cos(angle);
                const y = cy + radius * Math.sin(angle);
                const color = warmthColor[f.warmth] || warmthColor.none;
                const nodeR = 14 + Math.min(f.mutualCount, 6);

                linksSvg += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${color}" stroke-width="${f.warmth === 'hot' ? 2 : 1}" opacity="${f.warmth === 'cold' || f.warmth === 'none' ? 0.25 : 0.6}"/>`;
                nodesSvg += `
                    <g class="network-node-circle" onclick="window.location.href='chat-interior.html?with=${encodeURIComponent(f.otherUser)}&avatar=${encodeURIComponent(f.avatarUrl)}'">
                        <circle cx="${x}" cy="${y}" r="${nodeR}" fill="${color}" fill-opacity="0.25" stroke="${color}" stroke-width="1.5"/>
                        <text x="${x}" y="${y + nodeR + 11}" class="network-node-label">${f.fullName.split(' ')[0]}</text>
                    </g>`;
            });

            wrap.innerHTML = `
                <svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:340px; display:block; margin:0 auto;">
                    ${linksSvg}
                    <circle class="network-center-circle" cx="${cx}" cy="${cy}" r="16" fill="#00F2FF" fill-opacity="0.3" stroke="#00F2FF" stroke-width="2"/>
                    <text x="${cx}" y="${cy + 28}" class="network-node-label" style="fill:#00F2FF; font-weight: var(--nx-fw);">You</text>
                    ${nodesSvg}
                </svg>`;
        }

      // Firestore rules suna bukatar uidMap/{uid} = { username } kafin su bar mu ga jerin chats ɗinmu
      window.nxUidMapReady = async function () {
          const u = firebase.auth().currentUser, me = localStorage.getItem('nexus_user_session');
          if (!u || !me) return;
          const flag = 'nx_uidmap_' + u.uid;
          const write = db.collection('uidMap').doc(u.uid).set({ username: me }, { merge: true })
              .then(() => localStorage.setItem(flag, me))
              .catch(e => console.warn('uidMap:', e.code || e.message));
          if (localStorage.getItem(flag) !== me) await Promise.race([write, new Promise(r => setTimeout(r, 4000))]);
      };

      let unsubPersonalChatsMain = null;
      let unsubFriendsMain = null;
      runOnChatsInit(() => {
        authReadyPromise.then(async (user) => {
            if (!user) return;
            await window.nxUidMapReady();
            if (unsubPersonalChatsMain) unsubPersonalChatsMain();
            if (unsubFriendsMain) unsubFriendsMain();
            unsubPersonalChatsMain = db.collection("personalChats").where('members', 'array-contains', myId).onSnapshot(function (snap) { renderPersonalChats(snap); }, function (err) { console.error("personalChats listener error:", err); });          
           unsubFriendsMain = db.collection("friends").where('users', 'array-contains', myId).onSnapshot(() => { loadFriendsList(); });         
        });
      });
       function toggleSearchBar() {
    const bar = document.getElementById('searchBarContainer');
    const input = document.getElementById('searchInput');
    bar.classList.toggle('active');
    if (bar.classList.contains('active')) {
        updateSearchPlaceholder();
        input.focus();
    } else {
        input.value = '';
        performGlobalSearch('');
    }
       } 
// STORIES: the whole status system is now nexus-story.js (same as profile, feed and pages)
function nxWithStory(fn) {
    if (window.NexusStory) return fn();
    let el = document.getElementById('nexus-story-js');
    if (!el) { el = document.createElement('script'); el.id = 'nexus-story-js'; el.src = 'nexus-story.js?v=3'; document.head.appendChild(el); }
    el.addEventListener('load', fn);
}
nxWithStory(function () {});
function filterUpdatesBySearch(value) { nxWithStory(function () { NexusStory.filter(value); }); }
function showToast(msg) {
    const t = document.getElementById('nxToast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 2600);
}
window.showToast = showToast;
window.filterUpdatesBySearch = filterUpdatesBySearch;

        // Self-contained IIFE — every variable/function name here is scoped
        // locally except the ones exposed on window at the bottom, so this
        // cannot collide with anything already in chats.html. Contact data
        // is the SAME real friendsDataCache the main Friends tab uses.
        (function () {
            let nmoCurrentFilter = 'all';
            let nmoCurrentQuery = '';

            function nmoVisibleList() {
                let list = friendsDataCache.slice();
                if (nmoCurrentFilter !== 'all') {
                    list = list.filter(f => classifyFriendStatus(f) === nmoCurrentFilter);
                }
                if (nmoCurrentQuery) {
                    list = list.filter(f => f.fullName.toLowerCase().includes(nmoCurrentQuery));
                }
                return list;
            }

            function renderNmoContacts() {
                const container = document.getElementById('nmoContactsListContainer');
                if (!container) return;
                const list = nmoVisibleList();
                const cnt = document.getElementById('nmoCount');
                if (cnt) cnt.textContent = friendsDataCache.length + (friendsDataCache.length === 1 ? ' contact' : ' contacts');

                if (!friendsDataCache.length) {
                    container.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No friends yet — when you and someone follow each other, they\'ll show up here.</p>';
                    return;
                }
                if (!list.length) {
                    container.innerHTML = '<p style="text-align:center; padding:30px; color:#555; font-size: var(--nx-fs-m);">No contacts match this filter</p>';
                    return;
                }

                container.innerHTML = '';
                list.forEach(f => {
                    const row = document.createElement('div');
                    row.className = 'nmo-contact-row';
                    row.setAttribute('onclick', `selectNmoContact('${f.otherUser}', '${encodeURIComponent(f.avatarUrl)}')`);
                    row.innerHTML = `
                        <div class="nmo-avatar-wrap">
                            <div class="nx-av"><img class="nmo-contact-avatar" src="${f.avatarUrl}" alt="${f.fullName}"></div>
                            ${f.isOnline ? '<div class="nmo-online-dot"></div>' : ''}
                        </div>
                        <div class="nmo-contact-meta">
                            <h3>${f.fullName}</h3>
                            <p>${lastSeenLabel(f.isOnline, f.lastSeenMillis, f.isDeleted, f.isDeactivated)}</p>
                        </div>
                    `;
                    container.appendChild(row);
                });
            }

            window.selectNmoContact = function (otherUser, encodedAvatar) {
                window.location.href = 'chat-interior.html?with=' + encodeURIComponent(otherUser) + '&avatar=' + encodedAvatar;
            };

            window.filterNmoContacts = function (query) {
                nmoCurrentQuery = query.trim().toLowerCase();
                renderNmoContacts();
            };

            window.openNewMessageOverlay = function () {
                document.getElementById('newMessageOverlay').classList.add('nmo-open');
                if (!afoSubtabLoaded.following) { afoSubtabLoaded.following = true; loadFollowingList('afoFollowingContainer'); }
                document.getElementById('nmoSearchInput').value = '';
                nmoCurrentQuery = '';
                if (!friendsDataCache.length && typeof loadFriendsList === 'function') loadFriendsList();
                renderNmoContacts();
            };

            window.toggleNmoFilterMenu = function (e) {
                e.stopPropagation();
                document.getElementById('nmoFilterMenu').classList.toggle('open');
            };

            window.applyNmoFilter = function (type, el) {
                nmoCurrentFilter = type;
                document.querySelectorAll('#nmoFilterMenu .nmo-filter-option').forEach(o => o.classList.remove('active'));
                el.classList.add('active');
                document.getElementById('nmoFilterMenu').classList.remove('open');
                renderNmoContacts();
            };

            document.addEventListener('click', function (e) {
                const menu = document.getElementById('nmoFilterMenu');
                if (menu && !e.target.closest('.nmo-filter-wrap')) menu.classList.remove('open');
            });

            window.nmoOpenSearch = function () {
                document.getElementById('nmoHeader').classList.add('nmo-searching');
                const i = document.getElementById('nmoSearchInput'); if (i) i.focus();
            };
            window.nmoCloseSearch = function () {
                document.getElementById('nmoHeader').classList.remove('nmo-searching');
                const i = document.getElementById('nmoSearchInput'); if (i) { i.value = ''; i.blur(); }
                nmoCurrentQuery = ''; renderNmoContacts();
            };
            window.closeNewMessageOverlay = function () {
                document.getElementById('newMessageOverlay').classList.remove('nmo-open');
                document.getElementById('nmoHeader').classList.remove('nmo-searching');
            };

            // Live refresh: called from loadFriendsList() whenever the real
            // friends data changes, so this list stays in sync in real time.
            window.nmoRefreshList = renderNmoContacts;
        })();

  /* ============================================================
   BUSINESS CHAT — central inbox (Marketplace + Services)
   Arrow button (bottom-right) or swipe switches Chats ⇄ Business.
   ============================================================ */
(function () {
    let mode = 'normal';
    let tab = 'buying';
    let subFilter = 'all';
    let searchQ = '';
    let userPicked = false;
   let srcFilter = 'all';
    let unreadOnly = false;
   let isSeller = false;
    let unsubs = [];
    let starting = false;
    let myIsVendor = null;
    let renderTimer = null;
    let labelTimer = null;
    const ready = { buying: false, selling: false };
    const threads = { buying: new Map(), selling: new Map() };
       const rawThreads = { buying: new Map(), selling: new Map() };
    const metaCache = new Map();
    const lastCache = new Map();
    const lastPending = new Set();
    /* last-known Business list (localStorage): painted instantly while live data is still loading, so the list never sits on "Loading..." */
    let cacheThreads = null, metaSeed = {}, cacheSaveTimer = null;
    const bizCacheKey = () => 'nx_biz_cache_' + window.myId;
    function loadBizCache() {
        cacheThreads = null; metaSeed = {};
        try {
            const c = JSON.parse(localStorage.getItem(bizCacheKey()) || 'null');
            if (!c || c.v !== 1 || !window.myId) return;
            const ct = { buying: new Map(), selling: new Map() };
            ['buying', 'selling'].forEach(k => (c[k] || []).forEach(t => { if (t && t.id) ct[k].set(t.id, t); }));
            if (!ct.buying.size && !ct.selling.size) return;
            cacheThreads = ct; metaSeed = c.meta || {};
        } catch (e) { cacheThreads = null; }
    }
    function saveBizCache() {
        clearTimeout(cacheSaveTimer);
        cacheSaveTimer = setTimeout(() => {
            try {
                if (!window.myId || !bizReady || !ready.buying || !ready.selling) return;
                const slim = t => {
                    const lm = t.lastType ? null : lastCache.get(t.id);
                    return { id: t.id, vendorId: t.vendorId, customerId: t.customerId, source: t.source, _biz: t._biz ? 1 : 0, botActive: t.botActive,
                        lastActive: toMs(t.lastActive), lastType: t.lastType || (lm ? lm.type : undefined), lastText: t.lastType ? t.lastText : (lm ? (lm.text || lm.caption || '') : t.lastText),
                        lastRole: t.lastType ? t.lastRole : (lm ? lm.role : t.lastRole), readCustomerAt: toMs(t.readCustomerAt), readVendorAt: toMs(t.readVendorAt) };
                };
                const meta = {};
                metaCache.forEach((m, k) => { if (m && m.name) meta[k] = { name: m.name, avatar: m.avatar || null, isMarketplace: m.isMarketplace }; });
                localStorage.setItem(bizCacheKey(), JSON.stringify({ v: 1, at: Date.now(), buying: Array.from(threads.buying.values()).map(slim), selling: Array.from(threads.selling.values()).map(slim), meta }));
            } catch (e) {}
        }, 400);
    }
    /* marketplace chats live in chat-interior business rooms (personalChats, id contains "~biz~", source:'market') */
    const bizRooms = { buying: new Map(), selling: new Map() };
    let bizReady = false; setTimeout(() => { if (!bizReady) { bizReady = true; try { scheduleRender(); } catch (e) {} } }, 4000);   // never wait forever
    /* marketplace chat opens as an overlay (iframe of chat-interior.html), pre-warmed so it appears instantly — same mechanism as the marketplace page */
    /* The chat-room engine (overlay, warm iframes, virtual history, first-visit welcome, prefetch) lives in the shared nx-chat-room.js — the same one the Marketplace and Services use. */
    if (!window.NxChatRoom) { try { const x = new XMLHttpRequest(); x.open('GET', 'nx-chat-room.js', false); x.send(); if (x.status === 200) (0, eval)(x.responseText); } catch (e) {} }
    const bizURL = (withUser, vendor) => 'chat-interior.html?with=' + encodeURIComponent(withUser) + '&market=1&embed=1&vendor=' + encodeURIComponent(vendor);
    const bizRoom = window.NxChatRoom ? NxChatRoom.create({
        id: 'nx-biz-chat-ov', z: 40000,
        url: (w, v) => bizURL(w, v || w),
        alive: () => !!document.getElementById('biz-selling-subfilters'),
        welcomeKey: (me, w) => 'nx_welcomed_' + me + '_' + w,      // same key as the Marketplace: the welcome shows once per seller
        onClose: () => { try { if (typeof scheduleRender === 'function') scheduleRender(); } catch (e) {} }
    }) : null;   // nx-chat-room.js missing on the server → Business chats still open (normal page navigation), nothing else breaks
    window.nxBizPrewarm = function (withUser, vendor) { try { if (bizRoom) bizRoom.prewarm(withUser, vendor); } catch (e) {} };
    window.nxBizOpen = function (withUser, vendor) {
        if (bizRoom) return bizRoom.open(withUser, vendor);
        const url = bizURL(withUser, vendor).replace('&embed=1', '');
        if (window.NexusRouter && typeof window.NexusRouter.navigateTo === 'function') window.NexusRouter.navigateTo(url); else window.location.href = url;
    };

        /* personal chats open as an in-page overlay too (warm iframe of chat-interior.html, same engine as the shop / services) — no page reload.
       The rooms are loaded "dormant": they do not mark messages as seen or show you online until you actually open them. */
    (function () {
        if (!window.NxChatRoom) { try { const x = new XMLHttpRequest(); x.open('GET', 'nx-chat-room.js', false); x.send(); if (x.status === 200) (0, eval)(x.responseText); } catch (e) {} }
        if (!window.NxChatRoom || window.__nxPcRoom) return;
        const PC_WARM = 3, avatars = {};
        const pcAlive = () => !!document.getElementById('biz-selling-subfilters');
        const room = window.__nxPcRoom = NxChatRoom.create({
            id: 'nx-pc-ov', z: 40000,
            url: w => 'chat-interior.html?with=' + encodeURIComponent(w) + '&embed=1&dormant=1' + (avatars[w] ? '&avatar=' + encodeURIComponent(avatars[w]) : ''),
            key: u => String(u).replace(/&avatar=[^&]*/, ''),
            alive: pcAlive,
            welcomeKey: (me, w) => 'nx_pc_nowelcome_' + me + '_' + w,
            onClose: () => { try { if (typeof scheduleRender === 'function') scheduleRender(); } catch (e) {} }
        });
        const rowUser = a => { const m = /[?&]with=([^&]+)/.exec(a.getAttribute('href') || ''); if (!m) return null; const av = /[?&]avatar=([^&]+)/.exec(a.getAttribute('href') || ''); let w = ''; try { w = decodeURIComponent(m[1]); if (av) avatars[w] = decodeURIComponent(av[1]); } catch (e) { return null; } return w; };
        const warmTop = () => { if (!pcAlive()) return; Array.from(document.querySelectorAll('a.chat-item[id^="chat-link-"]')).slice(0, PC_WARM).forEach((a, i) => { const w = rowUser(a); if (w) setTimeout(() => { try { room.prewarm(w, window.myId, 'pc'); } catch (e) {} }, i * 700); }); };
        window.addEventListener('click', function (e) {
            if (!pcAlive() || e.defaultPrevented || e.button) return;
            const a = e.target.closest && e.target.closest('a.chat-item[id^="chat-link-"]');
            if (!a || (e.target.closest && e.target.closest('.profile-stack'))) return;
            const w = rowUser(a); if (!w) return;
            e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
            room.open(w, window.myId, 'pc');            // vendor = me (≠ w) → no first-visit welcome splash
        }, true);
        window.addEventListener('pointerdown', function (e) { if (!pcAlive()) return; const a = e.target.closest && e.target.closest('a.chat-item[id^="chat-link-"]'); if (!a) return; const w = rowUser(a); if (w) { try { room.prewarm(w, window.myId, 'pc'); } catch (er) {} } }, true);
        setTimeout(warmTop, 2500);
        window.addEventListener('nexus:routechange', () => setTimeout(warmTop, 2500));
    })();

    function mergeBiz(kind) {
        const m = new Map(rawThreads[kind]), other = kind === 'buying' ? 'vendorId' : 'customerId';
        bizRooms[kind].forEach((t, id) => {
            Array.from(m.entries()).forEach(([k, o]) => { if (!o._biz && o[other] === t[other]) m.delete(k); });
            m.set(id, t);
        });
        threads[kind] = m;
       }


    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const cap = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
    const toMs = v => (typeof v === 'number' ? v : (v && typeof v.toMillis === 'function' ? v.toMillis() : 0));

    function formatTime(ts) {
        if (!ts) return '';
        const now = new Date();
        const d = new Date(ts);
        if ((now - d) / 60000 < 1) return 'Now';
        if (now.toDateString() === d.toDateString()) {
            let h = d.getHours();
            const m = d.getMinutes().toString().padStart(2, '0');
            const ap = h >= 12 ? 'PM' : 'AM';
            h = h % 12; h = h ? h : 12;
            return `${h}:${m} ${ap}`;
        }
        const sToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const sMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const days = Math.round((sToday - sMsg) / 86400000);
        if (days === 1) return 'Yesterday';
        if (days >= 2 && days <= 6) return d.toLocaleDateString('en-US', { weekday: 'long' });
        return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
    }

    function fetchLast(id) {
        if (lastPending.has(id)) return;
        lastPending.add(id);
        db.collection('vendorChats').doc(id).collection('messages').orderBy('time', 'desc').limit(1).get()
            .then(s => { if (!s.empty) { lastCache.set(id, s.docs[0].data()); scheduleRender(); } })
            .catch(() => {});
    }

    function lastMsgOf(t) {
        if (t.lastType) return { type: t.lastType, text: t.lastText, caption: t.lastText, role: t.lastRole };
        const m = lastCache.get(t.id);
        if (!m) fetchLast(t.id);
        return m || null;
    }

    function previewOf(m) {
        if (!m) return 'Tap to open chat';
        if (m.type === 'text') return m.text || '';
        if (m.type === 'image' || m.type === 'imageGroup') return m.caption || '📷 Photo';
        if (m.type === 'video') return m.caption || '🎥 Video';
        if (m.type === 'voice') return '🎤 Voice message';
        return 'Tap to open chat';
    }

    function getMeta(kind, otherId) {
        const key = kind + ':' + otherId;
        if (metaCache.has(key)) return metaCache.get(key);
        const sd = metaSeed[key] || {};
        const m = { name: sd.name || cap(otherId), avatar: sd.avatar || null, isMarketplace: sd.isMarketplace == null ? null : sd.isMarketplace };
        metaCache.set(key, m);
        (async () => {
            try {
                if (kind === 'buying') {
                    const v = await db.collection('vendors').doc(otherId).get();
                    m.isMarketplace = v.exists;
                    if (v.exists) {
                        const d = v.data();
                        m.name = d.businessName || d.name || d.storeName || m.name;
                        m.avatar = d.photoURL || null;
                    }
                } else {
                    const u = await db.collection('users').doc(otherId).get();
                    if (u.exists) {
                        const d = u.data();
                        const full = d.fullName || d.name || d.username;
                        if (full) m.name = full.split(' ').map(cap).join(' ');
                        m.avatar = d.userProfilePic || null;
                    }
                }
                scheduleRender();
            } catch (e) {}
        })();
        return m;
    }

    function sourceOf(r) {
        const s = String(r.t.source || '').toLowerCase();
        return s === 'marketplace' ? 'Marketplace' : (s === 'services' ? 'Services' : '');
    }

    function isUnread(kind, t) {
        const theirRole = kind === 'buying' ? 'theirs' : 'mine';
        if (t._biz) return t.lastRole === theirRole && toMs(t.lastActive) > (+localStorage.getItem('nx_bizseen_' + t.id) || 0);
        const readAt = toMs(t[kind === 'buying' ? 'readCustomerAt' : 'readVendorAt']);
        return t.lastRole === theirRole && toMs(t.lastActive) > readAt;
    }

    function updateFabBadge() {
        const fab = $('bizFab');
        if (!fab) return;
        let n = 0;
        ['buying', 'selling'].forEach(k => threads[k].forEach(t => { if (t.vendorId !== t.customerId && isUnread(k, t)) n++; }));
        fab.classList.toggle('has-unread', n > 0 && mode === 'normal');
    }

    function scheduleRender() {
        clearTimeout(renderTimer);
        renderTimer = setTimeout(renderList, 60);
    }

    function bizCounts(which) {
        const c = { all: 0, marketplace: 0, services: 0, unread: 0, needsReply: 0, bot: 0, takenOver: 0 };
        const liveNow = bizReady && ready[which];
        const src = (liveNow || !cacheThreads ? threads[which] : cacheThreads[which]);
        if (!src) return c;
        src.forEach(t => {
            if (t.vendorId === t.customerId) return;
            c.all++;
            const s = sourceOf({ t }).toLowerCase();
            if (s === 'marketplace') c.marketplace++; else if (s === 'services') c.services++;
            if (isUnread(which, t)) c.unread++;
            if (which === 'selling') {
                const last = lastMsgOf(t);
                if (last && last.role === 'mine') c.needsReply++;
                if (t.botActive !== false) c.bot++; else c.takenOver++;
            }
        });
        return c;
    }
    function bizRenderFilterMenu() {
        const m = $('bizFilterMenu'); if (!m) return;
        const c = bizCounts(tab);
        const it = (kind, v, label, on, n) => `<div class="bfm-it${on ? ' on' : ''}" onclick="bizFilterPick('${kind}','${v}')">${label}<span>${on ? '\u2713' : n}</span></div>`;
        let h = '<div class="bfm-card"><div class="bfm-sh">TYPE</div>'
            + it('type', 'all', 'All', srcFilter === 'all', c.all)
            + it('type', 'marketplace', 'Marketplace', srcFilter === 'marketplace', c.marketplace)
            + it('type', 'services', 'Services', srcFilter === 'services', c.services) + '</div>';
        h += '<div class="bfm-card"><div class="bfm-sh">STATUS</div>' + it('status', 'unread', 'Unread', unreadOnly, c.unread);
        if (tab === 'selling') {
            h += it('status', 'needsReply', 'Needs Reply', subFilter === 'needsReply', c.needsReply)
              + it('status', 'bot', 'Bot handling', subFilter === 'bot', c.bot)
              + it('status', 'takenOver', 'Taken over by you', subFilter === 'takenOver', c.takenOver);
        }
        h += '</div><div class="bfm-card"><div class="bfm-it" onclick="bizFilterClear()">Clear filters</div></div>';
        m.innerHTML = h;
        if (!m.__bfmBound) { m.__bfmBound = true; m.addEventListener('click', e => { if (e.target !== m) return; const r = m.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) m.classList.remove('open'); }); }
    }
    function bizFilterSync() {
        const w = $('bizFilterWrap'), m = $('bizFilterMenu');
        const on = srcFilter !== 'all' || unreadOnly || (tab === 'selling' && subFilter !== 'all');
        if (w) w.classList.toggle('bfm-on', on);
        if (m && m.classList.contains('open')) bizRenderFilterMenu();
    }

    function renderList() {
        const which = tab;
        const box = $('biz-list-' + which);
        if (!box) return;
        let rows = [];
        const liveNow = bizReady && ready[which];
        (liveNow || !cacheThreads ? threads[which] : cacheThreads[which]).forEach(t => { if (t.vendorId !== t.customerId) rows.push({ kind: which, t }); });
        if (liveNow && ready.buying && ready.selling) saveBizCache();
        rows.forEach(r => {
            r.otherId = which === 'buying' ? r.t.vendorId : r.t.customerId;
            r.m = getMeta(which, r.otherId);
            r.src = sourceOf(r);
            r.last = lastMsgOf(r.t);
            r.ts = toMs(r.t.lastActive);
           r.unread = isUnread(which, r.t);
        });
        if (which === 'selling' && subFilter !== 'all') {
            rows = rows.filter(r => {
                const lastRole = r.last ? r.last.role : null;
                const botActive = r.t.botActive !== false;
                if (subFilter === 'needsReply') return lastRole === 'mine';
                if (subFilter === 'bot') return botActive;
                if (subFilter === 'takenOver') return !botActive;
                return true;
            });
        }
        if (searchQ) rows = rows.filter(r => r.m.name.toLowerCase().includes(searchQ));
       if (srcFilter === 'marketplace' || srcFilter === 'services') rows = rows.filter(r => r.src.toLowerCase() === srcFilter);
        if (unreadOnly) rows = rows.filter(r => r.unread);
        rows.sort((a, b) => b.ts - a.ts);
               if (bizReady && ready[which]) console.log('[BIZ] render', Math.round(performance.now()), which, rows.map(r => (r.t._biz ? 'BIZ:' : 'VC:') + String(r.t.id).slice(-12) + ':' + String(r.t.lastText || '').slice(0, 15)).join(' | ') || '(none)', '| bizRooms', bizRooms.buying.size, bizRooms.selling.size, '| rawVC', rawThreads.buying.size, rawThreads.selling.size);

               if (!bizReady || !ready[which]) console.log('[BIZ]', Math.round(performance.now()), 'showing Loading | bizReady', bizReady, '| ready', JSON.stringify(ready), '| which', which);
        if ((!bizReady || !ready[which]) && !cacheThreads) { box.innerHTML = '<div class="inbox-empty-state">Loading...</div>'; return; }   // wait for BOTH sources so no stale / empty list flashes
        if (!rows.length) {
            box.innerHTML = `<div class="inbox-empty-state">${ready[which] ? ((srcFilter !== 'all' || unreadOnly || (which === 'selling' && subFilter !== 'all')) ? 'No chats match this filter' : 'No chats yet') : 'Loading...'}</div>`;
            return;
        }
        const me = window.myId;
        rows.slice(0, 3).forEach((r, i) => setTimeout(() => { try { window.nxBizPrewarm(r.otherId, r.t._biz ? r.t.vendorId : (which === 'buying' ? r.otherId : me)); } catch (e) {} }, 300 + i * 700));
        box.innerHTML = rows.map(r => {
            const href = r.t._biz ? `chat-interior.html?with=${encodeURIComponent(r.otherId)}&market=1&vendor=${encodeURIComponent(r.t.vendorId)}` : which === 'buying'
                ? `vendor-chat.html?with=${encodeURIComponent(r.otherId)}&name=${encodeURIComponent(r.m.name)}`
                : `vendor-chat.html?vendorId=${encodeURIComponent(me)}&admin=1&customer=${encodeURIComponent(r.otherId)}&name=${encodeURIComponent(r.m.name)}`;
            return `
            <a href="${esc(href)}" class="inbox-chat-item" onpointerdown="try{window.nxBizPrewarm('${esc(r.otherId)}','${esc(r.t._biz ? r.t.vendorId : (which === 'buying' ? r.otherId : me))}')}catch(e){}" onclick="event.preventDefault();event.stopPropagation();${r.t._biz ? `try{localStorage.setItem('nx_bizseen_${esc(r.t.id)}',Date.now())}catch(e){}window.nxBizOpen('${esc(r.otherId)}','${esc(r.t.vendorId)}');` : `window.nxBizOpen('${esc(r.otherId)}','${esc(which === 'buying' ? r.otherId : me)}');`}return false;">
                ${r.m.avatar ? `<div class="nx-av"><img src="${esc(r.m.avatar)}" class="inbox-chat-avatar"></div>` : `<div class="nx-av"><img src="${window.NX_AV_BLANK}" class="inbox-chat-avatar"></div>`}
                <div class="inbox-chat-details">
                    <div class="biz-name-line"><span class="inbox-chat-name">${esc(r.m.name)}</span></div>
                    <p class="inbox-chat-preview">${esc(previewOf(r.last))}</p>
                </div>
                <div class="inbox-chat-meta">
                    <span class="inbox-chat-time${r.unread ? ' unread' : ''}">${formatTime(r.ts)}</span>
                    ${r.unread ? '<span class="biz-unread-dot"></span>' : ''}
                </div>
            </a>`;
        }).join('');
    }
function updateChatsPerf() {
        const since = Date.now() - 7 * 86400000;
        let chats = 0;
        threads.selling.forEach(t => { if (toMs(t.lastActive) >= since) chats++; });
        setPerf('biz-perf-chats', chats);
    }

    function updateToolsTab() {
        const b = $('biz-tab-tools');
        if (b) b.style.display = '';
        const seller = isSeller || threads.selling.size > 0;
        const p = $('biz-tools-pane');
        if (p) p.classList.toggle('not-seller', !seller);
        if (p && seller && p.style.display === 'block') updateChatsPerf();
    }

    function setPerf(id, v) {
        const el = $(id);
        if (el) el.textContent = (v == null) ? '– –' : String(v);
    }

    async function detectSeller() {
        const me = window.myId;
        if (!me) return;
        try {
            const v = await db.collection('vendors').doc(me).get();
            if (v.exists) isSeller = true;
        } catch (e) {}
       if (!isSeller) {
            try {
                const ps = await db.collection('products').where('vendorId', '==', me).limit(1).get();
                if (!ps.empty) isSeller = true;
            } catch (e) {}
}
        if (!isSeller && window.firebase && firebase.database) {
            try {
                const p = await firebase.database().ref('providers/' + me + '/category').once('value');
                if (p.exists()) isSeller = true;
            } catch (e) {}
        }
        updateToolsTab();
    }

    async function loadPerformance() {
        const me = window.myId;
        if (!me) return;
        updateChatsPerf();
        setPerf('biz-perf-views', null);
        setPerf('biz-perf-orders', null);
        if (!(window.firebase && firebase.database)) return;
        const since = Date.now() - 7 * 86400000;
        try {
            const rtdb = firebase.database();
            const [viewsSnap, ordersSnap, requestsSnap] = await Promise.all([
                rtdb.ref('providers/' + me + '/analytics/views').once('value'),
                rtdb.ref('providers/' + me + '/orders').once('value'),
                rtdb.ref('providers/' + me + '/requests').once('value')
            ]);
            if (viewsSnap.exists()) {
                const views = viewsSnap.val() || {};
                let total = 0;
                for (let i = 0; i < 7; i++) {
                    total += Number(views[new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)]) || 0;
                }
                setPerf('biz-perf-views', total);
            }
            if (ordersSnap.exists() || requestsSnap.exists()) {
                let n = 0;
                [ordersSnap.val(), requestsSnap.val()].forEach(obj => {
                    Object.values(obj || {}).forEach(o => { if ((o.createdAt || 0) >= since) n++; });
                });
                setPerf('biz-perf-orders', n);
            }
        } catch (e) { console.warn('Performance load failed:', e.message); }
       }
    function switchTab(t, auto) {
        if (!auto) userPicked = true;
       const isUpdates = t === 'updates';
        const isTools = t === 'tools';
        if (!isUpdates && !isTools) tab = t;
        ['buying', 'selling', 'updates', 'tools'].forEach(n => { const b = $('biz-tab-' + n); if (b) b.classList.toggle('active', n === t); });
        bizFilterSync();
        $('biz-list-wrap').style.display = (isUpdates || isTools) ? 'none' : 'block';
        $('biz-updates-pane').style.display = isUpdates ? 'flex' : 'none';
        $('biz-tools-pane').style.display = isTools ? 'block' : 'none';
        $('biz-list-buying').style.display = t === 'buying' ? 'block' : 'none';
        $('biz-list-selling').style.display = t === 'selling' ? 'block' : 'none';
        if (isUpdates) {
            const fr = $('biz-updates-frame');
            if (fr && !fr.getAttribute('src')) fr.src = 'updates.html?embed=1';
            return;
        }
        if (isTools) { updateToolsTab(); if (isSeller || threads.selling.size > 0) loadPerformance(); return; }
        renderList();
    }

    let pcDocs = null;
    function rebuildBiz() {
        const me = window.myId, b = new Map(), sl = new Map();
        (pcDocs || []).forEach(({ id, x }) => {
            if (String(id).indexOf('~biz~') < 0 || !x.lastMessageTime) return;
            let vId = x.marketVendor, bId = x.marketBuyer;
            if (x.source !== 'market' || !vId || !bId) {
                vId = bId = null;
                const mem = Array.isArray(x.members) ? x.members : [];
                ['buying', 'selling'].forEach(k => rawThreads[k].forEach(o => {
                    if (!vId && o.vendorId !== o.customerId && mem.indexOf(o.vendorId) > -1 && mem.indexOf(o.customerId) > -1) { vId = o.vendorId; bId = o.customerId; }
                }));
            }
            if (!vId || !bId || vId === bId) return;
            const t = { id, vendorId: vId, customerId: bId, source: 'marketplace', lastActive: +x.lastMessageTime || 0, lastType: 'text', lastText: x.lastMessage || '', lastRole: x.lastSenderId === bId ? 'mine' : 'theirs', botActive: x.botActive, _biz: 1 };
            if (bId === me) b.set(id, t);
            if (vId === me) sl.set(id, t);
        });
        bizRooms.buying = b; bizRooms.selling = sl;
    }

    async function startListeners() {
              console.log('[BIZ]', Math.round(performance.now()), 'startListeners | unsubs', unsubs.length, '| starting', starting, '| myId', window.myId, '| db', typeof db, '| authUser', !!(window.chatsAuth && window.chatsAuth.currentUser));
        if (unsubs.length || starting || !window.myId || typeof db === 'undefined') return;
        starting = true;
        const a = window.chatsAuth;
        if (a && !a.currentUser) {
            await new Promise(res => { const un = a.onAuthStateChanged(() => { un(); res(); }); setTimeout(res, 4000); });
        }
        if (window.nxUidMapReady) await window.nxUidMapReady();
        starting = false;
        if (unsubs.length) return;
        const apply = kind => snap => {
            const map = new Map();
            snap.forEach(doc => { const d = doc.data(); if (d.vendorId && d.customerId) map.set(doc.id, { id: doc.id, ...d }); });
                        rawThreads[kind] = map;
                       console.log('[BIZ]', Math.round(performance.now()), 'vendorChats snapshot', kind, 'size', snap.size, 'fromCache', !!(snap.metadata && snap.metadata.fromCache));
            if (pcDocs) rebuildBiz();
            mergeBiz('buying'); mergeBiz('selling');
           updateFabBadge();
           updateToolsTab();
            ready[kind] = true;
            if (!userPicked && ready.buying && ready.selling && tab !== 'updates') {
                if (threads.selling.size > 0 && tab !== 'selling') { switchTab('selling', true); return; }
                if (!threads.selling.size && threads.buying.size && tab === 'selling') { switchTab('buying', true); return; }
            }
            scheduleRender();
        };
        const onErr = kind => e => { console.warn('Business chats listener error:', e.code || e.message); ready[kind] = true; scheduleRender(); };
        unsubs.push(db.collection('vendorChats').where('customerId', '==', window.myId).onSnapshot(apply('buying'), onErr('buying')));
        unsubs.push(db.collection('vendorChats').where('vendorId', '==', window.myId).onSnapshot(apply('selling'), onErr('selling')));
        unsubs.push(db.collection('personalChats').where('members', 'array-contains', window.myId).onSnapshot(snap => {
                     console.log('[BIZ]', Math.round(performance.now()), 'personalChats snapshot size', snap.size, 'fromCache', !!(snap.metadata && snap.metadata.fromCache));
            pcDocs = [];
            snap.forEach(doc => pcDocs.push({ id: doc.id, x: doc.data() }));
            rebuildBiz();
            mergeBiz('buying'); mergeBiz('selling');
            bizReady = true;
            updateFabBadge(); updateToolsTab(); scheduleRender();
        }, e => console.warn('Business rooms listener error:', e.code || e.message)));
    }

    function flashLabel(ms) {
        const fab = $('bizFab'), lab = $('bizFabLabel');
        if (!fab || !lab) return;
        lab.textContent = mode === 'business' ? 'Chats' : 'Business';
        fab.classList.add('expanded');
        clearTimeout(labelTimer);
        labelTimer = setTimeout(() => fab.classList.remove('expanded'), ms || 1800);
    }

    function setMode(next, silent) {
        if (next === mode) return;
        const view = $('businessView'), fab = $('bizFab');
        if (!view || !fab) return;
        mode = next;
        fab.dataset.mode = next;
        localStorage.setItem('nexus_chats_mode', next);
       updateFabBadge();
        if (!silent) flashLabel(); else $('bizFabLabel').textContent = next === 'business' ? 'Chats' : 'Business';
        if (next === 'business') {
            document.documentElement.classList.add('biz-mode');
            view.classList.remove('biz-out');
            if (!silent) { view.classList.remove('biz-in'); void view.offsetWidth; view.classList.add('biz-in'); }
            userPicked = false;
            startListeners();
            switchTab((threads.selling.size || (cacheThreads && cacheThreads.selling.size)) ? 'selling' : 'buying', true);
        } else {
            const bar = $('biz-search-bar');
            if (bar && bar.classList.contains('active')) window.toggleBizSearch();
            if (silent) {
                document.documentElement.classList.remove('biz-mode');
            } else {
                view.classList.add('biz-out');
                setTimeout(() => {
                    if (mode === 'normal') { document.documentElement.classList.remove('biz-mode'); view.classList.remove('biz-out'); }
                }, 240);
            }
        }
        if (!silent && navigator.vibrate) navigator.vibrate(8);
    }

    function inHScroll(target, root) {
        for (let n = target; n && n !== root && n.nodeType === 1; n = n.parentElement) {
            const ox = getComputedStyle(n).overflowX;
            if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true;
        }
        return false;
    }

    function bindSwipe(el) {
        if (!el || el.dataset.bizSwipe) return;
        el.dataset.bizSwipe = '1';
        let sx = 0, sy = 0, st = 0, ok = false;
        el.addEventListener('touchstart', e => {
            const t = e.touches[0];
            sx = t.clientX; sy = t.clientY; st = Date.now();
            ok = e.touches.length === 1 && sx > 24 && sx < window.innerWidth - 24
                && !e.target.closest('input, textarea, #networkViewContainer, [data-no-swipe]')
                && !inHScroll(e.target, el);
        }, { passive: true });
        el.addEventListener('touchend', e => {
            if (!ok) return;
            ok = false;
            const t = e.changedTouches[0];
            const dx = t.clientX - sx, dy = t.clientY - sy;
            if (Date.now() - st > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
            if (mode === 'normal' && dx < 0) setMode('business');
            else if (mode === 'business' && dx > 0) setMode('normal');
        }, { passive: true });
    }

    window.setChatsMode = function (m) { setMode(m === 'business' ? 'business' : 'normal'); };
    window.toggleChatsMode = function () { setMode(mode === 'normal' ? 'business' : 'normal'); };
    window.bizSwitchTab = function (t) { switchTab(t, false); };
    window.bizSubFilter = function (f) { subFilter = (f === 'all' || subFilter === f) ? 'all' : f; bizFilterSync(); renderList(); };
    window.toggleBizSearch = function () {
        const bar = $('biz-search-bar'), input = $('biz-search-input');
        if (!bar || !input) return;
        bar.classList.toggle('active');
        if (bar.classList.contains('active')) { input.focus(); }
        else { input.value = ''; searchQ = ''; renderList(); }
    };
    window.bizSearch = function (q) { searchQ = String(q || '').toLowerCase(); renderList(); };
   window.toggleBizFilterMenu = function (e) {
        e.stopPropagation();
        const m = $('bizFilterMenu');
        if (!m) return;
        if (!m.classList.contains('open')) bizRenderFilterMenu();
        m.classList.toggle('open');
    };
    window.applyBizFilter = function (type) {           // kept for compatibility
        if (type === 'unread') unreadOnly = !unreadOnly;
        else srcFilter = (type === 'marketplace' || type === 'services') ? type : 'all';
        bizFilterSync(); renderList();
    };
    window.bizFilterPick = function (kind, v) {
        if (kind === 'type') srcFilter = v;
        else if (v === 'unread') unreadOnly = !unreadOnly;
        else subFilter = (subFilter === v) ? 'all' : v;
        bizFilterSync(); renderList();
    };
    window.bizFilterClear = function () { srcFilter = 'all'; unreadOnly = false; subFilter = 'all'; bizFilterSync(); renderList(); };
    if (!window.__bizFilterOutsideBound) {
        window.__bizFilterOutsideBound = true;
        document.addEventListener('click', function (e) {
            const m = $('bizFilterMenu');
            if (m && !e.target.closest('#bizFilterWrap')) m.classList.remove('open');
        });
    }
    window.__chatsBizDestroy = function () {
        unsubs.forEach(u => { try { u && u(); } catch (e) {} });
        unsubs = []; starting = false;
        clearTimeout(renderTimer); clearTimeout(labelTimer);
                threads.buying.clear(); threads.selling.clear(); rawThreads.buying.clear(); rawThreads.selling.clear(); pcDocs = null; cacheThreads = null; clearTimeout(cacheSaveTimer);
        ready.buying = false; ready.selling = false;
        document.documentElement.classList.remove('biz-mode');
        mode = 'normal';
    };

    runOnChatsInit(function () {
        const view = $('businessView'), fab = $('bizFab');
        if (!view || !fab) return;
        mode = 'normal'; tab = 'buying'; subFilter = 'all'; srcFilter = 'all'; unreadOnly = false; searchQ = ''; userPicked = false;
        document.documentElement.classList.remove('biz-mode');
        fab.dataset.mode = 'normal';
        bindSwipe(document.querySelector('.view-container'));
        bindSwipe(view);
        if (window.myId && typeof db !== 'undefined') {
            db.collection('vendors').doc(window.myId).get()
                .then(d => { myIsVendor = d.exists; scheduleRender(); })
                .catch(() => {});
        }
       loadBizCache();
       startListeners();
       updateToolsTab();
        detectSeller();
        const n = +localStorage.getItem('nexus_biz_hint') || 0;
        if (n < 3) { localStorage.setItem('nexus_biz_hint', String(n + 1)); flashLabel(3200); }
        else { $('bizFabLabel').textContent = 'Business'; }
        if (localStorage.getItem('nexus_chats_mode') === 'business') setMode('business', true);
    });
})(); 
/* ============================================================
   INIT / DESTROY / REGISTER — SPA lifecycle na chats.html.
   ------------------------------------------------------------
   initChatsPage() shine SABON "entry point" guda daya: yana
   gudanar da DUK abinda tsohon DOMContentLoaded/top-level
   immediate code ke yi, ta hanyar __chatsInitCallbacks array din
   da runOnChatsInit() ke tarawa a sama. NexusRouter zai kira
   wannan KOWANE LOKACI mutum ya shigo chats.html.

   destroyChatsPage() yana rufe DUK real-time Firestore listeners
   da intervals da module din suka bude, domin kada su ci gaba da
   gudana a boye bayan mutum ya bar chats.html zuwa wata page.
   ============================================================ */
let __chatsPageIsInitialized = false;
function initChatsPage() {
    if (__chatsPageIsInitialized) return; // router.js + chats.js kansa suna iya kiran wannan sau biyu a shigowa daya
    __chatsPageIsInitialized = true;
    __chatsInitCallbacks.forEach(fn => {
        try { fn(); } catch (e) { console.error('chats.js init callback error:', e); }
    });
}

function destroyChatsPage() {
    __chatsPageIsInitialized = false; // domin shigowa ta gaba ta iya sake gudana yadda ya kamata
    if (typeof unsubPersonalChatsMain !== 'undefined' && unsubPersonalChatsMain) { unsubPersonalChatsMain(); unsubPersonalChatsMain = null; } 
    if (typeof unsubFriendsMain !== 'undefined' && unsubFriendsMain) { unsubFriendsMain(); unsubFriendsMain = null; }
    if (typeof refreshChatTimesInterval !== 'undefined' && refreshChatTimesInterval) { clearInterval(refreshChatTimesInterval); refreshChatTimesInterval = null; }
    if (window.__chatsBizDestroy) window.__chatsBizDestroy();
}

if (window.NexusRouter) {
    NexusRouter.registerPage('chats.html', { init: initChatsPage, destroy: destroyChatsPage });
}

// Karo na farko: mu jira DOMContentLoaded kamar yadda tsohon tsari
// ya yi (native/full load); a SPA navigation kuma, router.js din
// shine ke kiran initChatsPage() kai-tsaye bayan ya loda wannan file.
if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initChatsPage);
} else {
    initChatsPage();
}
