/* ============================================================
   SOCIAL PAGE MODULE — social.js  (v1.0)
   ------------------------------------------------------------
   An fitar da wannan daga inline <script> na social.html domin
   NexusRouter (router.js) ya iya loda shi ta hanyar loadScriptOnce()
   sannan ya kira initSocialPage()/destroySocialPage() a duk lokacin
   da mutum ya shigo/ya bar social.html ta SPA navigation — ba kawai
   a native full page load ba.

   Yana amfani da GLOBALS din nexus-core.js: currentUser, db,
   storage, analytics, BACKEND_URL. Kada a sake ayyana su a nan.
   ============================================================ */

let userSavedPosts = [];
let tokens = 0.0000;
let scrollTimeout;
let lastVisibleDoc = null;
const FEED_PAGE_SIZE = 12;

// ============================================================
// HEADER + FOOTER: kamar YouTube — duka su boye TARE nan take idan
// ana scroll DOWN, duka su bayyana TARE nan take idan ana scroll UP.
// Babu jinkirin lokaci (ba dakiku 2 ba) — kai tsaye bisa ga alkiblar
// scroll din, kamar yadda aka bayyana. Musamman ga social.html kadai
// — an tsare shi da named functions domin a iya cire su daga
// listeners a destroySocialPage() idan an bar social.html, in ba
// haka ba za su zauna a `window` har abada.
// ============================================================
(function () {
    if (document.getElementById('nx-header-autohide-style')) return;
    const s = document.createElement('style');
    s.id = 'nx-header-autohide-style';
    s.textContent = `
        header {
            transition: transform 0.35s cubic-bezier(0.4,0,0.2,1) !important;
            will-change: transform;
        }
    `;
    document.head.appendChild(s);
})();
let _navLastScrollY = 0;
function _socialNavScrollHandler() {
    const header = document.querySelector('header');
    const footer = document.getElementById('instaFooter');
    const y = window.scrollY;

    if (y <= 60) {
        // Kusa da saman page — koyaushe a nuna duka biyu.
        if (header) header.style.transform = 'translateY(0)';
        if (footer) footer.classList.remove('footer-hidden');
    } else if (y > _navLastScrollY) {
        // Ana scroll DOWN — boye duka biyu nan take.
        if (header) header.style.transform = 'translateY(-110%)';
        if (footer) footer.classList.add('footer-hidden');
    } else if (y < _navLastScrollY) {
        // Ana scroll UP — bayyana duka biyu nan take.
        if (header) header.style.transform = 'translateY(0)';
        if (footer) footer.classList.remove('footer-hidden');
    }
    _navLastScrollY = y;
}
function _socialNavScrollReset() {
    _navLastScrollY = 0;
    const header = document.querySelector('header');
    const footer = document.getElementById('instaFooter');
    if (header) header.style.transform = '';
    if (footer) footer.classList.remove('footer-hidden');
}

      function openPostOverlay() {
          document.getElementById('postOverlay').style.display = 'flex';
          if (window.NexusMenu) NexusMenu.updateComposer();
      }
      function closePostOverlay() {
          document.getElementById('postOverlay').style.display = 'none';
          nxSelectedMediaFiles = [];
          document.getElementById('mediaPreview').innerHTML = '';
          document.getElementById('fileUpload').value = '';
      }

      window.openNexusFeedOverlay = function() {
          const ov = document.getElementById('nexusFeedOverlay');
          if (ov) ov.style.display = 'block';
      };
      window.closeNexusFeedOverlay = function() {
          const ov = document.getElementById('nexusFeedOverlay');
          if (ov) ov.style.display = 'none';
      };

      // NEW — holds every file the user has picked for THIS post (supports
      // picking more than one image/video, and picking again to add more).
      let nxSelectedMediaFiles = [];

      function previewMedia(input) {
          // Merge newly-picked files into the running selection (dedupe by
          // name+size+lastModified so re-opening the picker doesn't duplicate).
          Array.from(input.files || []).forEach(file => {
              const exists = nxSelectedMediaFiles.some(f =>
                  f.name === file.name && f.size === file.size && f.lastModified === file.lastModified);
              if (!exists) nxSelectedMediaFiles.push(file);
          });
          input.value = ''; // allow re-picking the same file / picking again to add more
          nxRenderMediaPreview();
      }

      // NEW — draws a thumbnail grid for every selected file, each with its
      // own ✕ to remove just that one before publishing.
      function nxRenderMediaPreview() {
          const preview = document.getElementById('mediaPreview');
          if (nxSelectedMediaFiles.length === 0) { preview.innerHTML = ''; return; }

          preview.style.display = 'flex';
          preview.style.flexWrap = 'wrap';
          preview.style.gap = '8px';
          preview.innerHTML = '';

          nxSelectedMediaFiles.forEach((file, index) => {
              const reader = new FileReader();
              const cell = document.createElement('div');
              cell.style.cssText = 'position:relative; width:84px; height:84px; border-radius:10px; overflow:hidden; flex-shrink:0; background:#1a1a1a;';
              reader.onload = function(e) {
                  const mediaEl = file.type.includes('video')
                      ? `<video src="${e.target.result}" muted style="width:100%;height:100%;object-fit:cover;display:block;"></video>`
                      : `<img src="${e.target.result}" style="width:100%;height:100%;object-fit:cover;display:block;">`;
                  cell.innerHTML = `${mediaEl}<div onclick="nxRemoveMediaAt(${index})" style="position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:50%;background:rgba(0,0,0,0.7);color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;cursor:pointer;">&times;</div>`;
              };
              reader.readAsDataURL(file);
              preview.appendChild(cell);
          });
      }

      // NEW — drop one file out of the pending selection and re-render.
      function nxRemoveMediaAt(index) {
          nxSelectedMediaFiles.splice(index, 1);
          nxRenderMediaPreview();
      }
              
      // NEW — uploads a single File to the existing Render/Storj /upload
      // endpoint and returns {url, type}. Same request shape as before,
      // PLUS a Firebase Auth ID token in the Authorization header, since
      // /upload on the backend now requires requireAuth (added as a
      // security fix) and was rejecting every request with 401 before
      // this — that's what "Storj upload via Render failed" was.
      async function nxUploadOneFile(file) {
          const currentFirebaseUser = firebase.auth().currentUser;
          if (!currentFirebaseUser) throw new Error("Not logged in — please log in again and retry.");
          const idToken = await currentFirebaseUser.getIdToken();

          const formData = new FormData();
          formData.append('file', file);
          formData.append('type', 'feed');
          formData.append('username', currentUser);

          const response = await fetch(`${BACKEND_URL}/upload`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${idToken}` },
              body: formData
          });
          if (!response.ok) throw new Error("Storj upload via Render failed");
          const data = await response.json();

          if (!data.success) throw new Error(data.error || "Sabar ta gaza turawa zuwa Storj.");
          return { url: data.url, type: file.type.includes('video') ? 'video' : 'image' };
      }

      async function publishPost() { 
          const text = document.getElementById('postText').value;
          const publishBtn = document.querySelector('.publish-btn');

          if (!text && nxSelectedMediaFiles.length === 0 && !window.nxPostExtra) return alert("Add text or media!");
          publishBtn.innerText = "Uploading...";
          publishBtn.disabled = true;

          try {
              // mediaUrl/mediaType (singular) stay exactly as before for a
              // single file, so every existing reader of `posts` — including
              // the post-card carousel — needs zero changes for that case.
              // mediaUrls (plural, array) is NEW and only gets written when
              // the person picked more than one image/video.
              let mediaUrl = ""; let mediaType = "none";
              let mediaUrls = [];

              if (nxSelectedMediaFiles.length === 1) {
                  const uploaded = await nxUploadOneFile(nxSelectedMediaFiles[0]);
                  mediaUrl = uploaded.url;
                  mediaType = uploaded.type;
              } else if (nxSelectedMediaFiles.length > 1) {
                  for (const file of nxSelectedMediaFiles) {
                      mediaUrls.push(await nxUploadOneFile(file));
                  }
              }

              const selectedCategory = document.querySelector('input[name="postType"]:checked').value;

              // MUHIMMI: mu kawo bayanan user DAYA kacal (ko daga cache), mu ajiye a cikin
              // post din kanta, domin gaba babu bukatar wani query domin avatar/suna.
              const cachedProfile = JSON.parse(localStorage.getItem('nexus_profile_cache') || '{}');
              let fullName = cachedProfile.fullName;
              let userProfilePic = cachedProfile.userProfilePic || localStorage.getItem('userProfilePic') || '';

              if (!fullName) {
                  const userDoc = await db.collection("users").doc(currentUser).get();
                  if (userDoc.exists) {
                      fullName = userDoc.data().fullName || currentUser;
                      userProfilePic = userDoc.data().userProfilePic || userProfilePic;
                      localStorage.setItem('nexus_profile_cache', JSON.stringify({ fullName, userProfilePic }));
                  }
              }

              const newPostData = {
    username: currentUser,
    fullName: fullName || currentUser,
    userProfilePic: userProfilePic,
    content: text,
    mediaUrl: mediaUrl,
    mediaType: mediaType,
    category: selectedCategory,
    commentCount: 0,
    timestamp: firebase.firestore.FieldValue.serverTimestamp(),
    likes: 0,
    likesCount: 0,
        bg: window.nxPickedBg || null,
    location: window.nxPlace || "",
    ...(window.nxPostExtra || {}),   // Music / Tag people / Poll from the create flow
    remixOf: nexusRemixTarget ? nexusRemixTarget.postId : null
};
              if (mediaUrls.length > 0) newPostData.mediaUrls = mediaUrls; // NEW — only added for multi-media posts

              // Using the app as a Page: publish the post as that page (same fields pages.js writes).
              const activeIdentity = window.nxGetActiveIdentity ? window.nxGetActiveIdentity() : null;
              if (activeIdentity && activeIdentity.type === 'page') {
                  newPostData.pageId = activeIdentity.id;
                  newPostData.username = activeIdentity.name;
                  newPostData.fullName = activeIdentity.name;
                  newPostData.userProfilePic = activeIdentity.avatar || '';
                  newPostData.authorUsername = currentUser;
                  newPostData.pinned = false;
              }

              // PRIVACY: stamp whether the author's profile is private (so rules/queries can use it later)
              try { const _pu = await db.collection('users').doc(currentUser).get(); newPostData.authorPrivate = !!(_pu.exists && _pu.data().isPrivate); } catch (e) { newPostData.authorPrivate = false; }
              if (newPostData.pageId) newPostData.authorPrivate = false;   // a page's post is public by nature
              await db.collection("posts").add(newPostData);
              
              nexusRemixTarget = null;
              nxSelectedMediaFiles = []; // NEW — clear the pending selection
              document.getElementById('postText').value = '';
              closePostOverlay();
              nxToast('Your post is live');
              window.scrollTo({ top: 0, behavior: 'smooth' });
          } catch (error) {
              console.error(error); alert("Something went wrong: " + error.message);
          } finally {
              publishBtn.innerText = "Publish Post"; publishBtn.disabled = false;
          }
                      }

let feedUnsub = null;

// initSocialPage(): ana kiran wannan SAU DAYA lokacin page ta fara load
// ta al'ada (DOMContentLoaded), DA KUMA duk lokacin da NexusRouter ya
// shigo social.html ta hanyar SPA navigation (feed/DOM elements sabbi ne
// a kowane visit, don haka dole a sake render su).
function initSocialPage() {
    // MUHIMMI: a nan ne kadai za mu iya kiran NexusAlgorithm.init() cikin
    // aminci, domin a wannan lokacin nexus-algorithm.js (script na karshe
    // a page) ya riga ya gama loda kuma NexusAlgorithm ya wanzu.
    if (currentUser) { renderNexusFeed(); }
    if (window.NexusMenu) NexusMenu.init();
    // NexusAlgorithm.init() used to draw its own feed over .feed-container and fight the feed engine.
    // Now the engine asks NexusAlgorithm.rank() for the ranked list and draws the cards itself (see nxApplyAlgo).
    const savedProfile = localStorage.getItem('userProfilePic');
    const storyAvatar = document.getElementById('story-avatar-preview');
    if (savedProfile && storyAvatar) { storyAvatar.src = savedProfile; }
    window.postCard_observeVideos && window.postCard_observeVideos();

    if (currentUser) {
        db.collection("users").doc(currentUser).get()
        .then((doc) => {
            if (doc.exists) {
                const data = doc.data();
                if (document.getElementById("userProfileName")) {
                    document.getElementById("userProfileName").innerText = data.fullName;
                }
                if (document.getElementById("dropFullName")) {
                    document.getElementById("dropFullName").innerText = data.fullName || currentUser;
                }
                if (document.getElementById("dropUsername")) {
                    document.getElementById("dropUsername").innerText = "@" + (data.username || currentUser);
                }
                const headerAvatar = document.querySelector('.header-avatar-placeholder');
                if (headerAvatar) {
                    const photo = data.userProfilePic || localStorage.getItem('userProfilePic');
                                       headerAvatar.classList.toggle('is-brand', !photo || photo === window.NX_AV_BRAND);
                    if (photo) {
                        headerAvatar.innerHTML = `<img src="${photo}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
                    } else {
                                               headerAvatar.innerHTML = `<img src="${window.NX_AV_BRAND}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`; 
                    }
                }
                if (window.NexusMenu) NexusMenu.setUser({ fullName: data.fullName || currentUser, photo: data.userProfilePic || localStorage.getItem('userProfilePic') || '', cover: data.userCover || '', verified: !!data.isVerified, followers: data.followerCount || 0, friends: data.friendCount || 0 });
            }
        }).catch((err) => { console.error("Error fetching user data:", err); });
    }

    _socialNavScrollReset();
    window.addEventListener('scroll', _socialNavScrollHandler, { passive: true });
}

// destroySocialPage(): ana kiran wannan daga NexusRouter kafin a bar
// social.html zuwa wata page, domin rufe duk real-time listeners masu
// dogaro da DOM elements na wannan page (in ba haka ba, listeners din
// za su ci gaba da aiki a boye kan elements da suka riga sun bace).
function destroySocialPage() {
    if (window.NexusMenu) NexusMenu.destroy();
    document.body.style.overflow = '';
    if (feedUnsub) { feedUnsub(); feedUnsub = null; }
    if (typeof nxFeedStop === 'function') nxFeedStop();
    if (liveViewersUnsub) { liveViewersUnsub(); liveViewersUnsub = null; }
    if (liveChatUnsub) { liveChatUnsub(); liveChatUnsub = null; }
    if (watchViewersUnsub) { watchViewersUnsub(); watchViewersUnsub = null; }
    if (watchChatUnsub) { watchChatUnsub(); watchChatUnsub = null; }
    window.removeEventListener('scroll', _socialNavScrollHandler);
    _socialNavScrollReset();
}

function _nxRegisterSocialPage() {
    if (window.NexusRouter) {
        NexusRouter.registerPage('social.html', { init: initSocialPage, destroy: destroySocialPage });
    }
}
_nxRegisterSocialPage();
window.addEventListener('DOMContentLoaded', function () {
    _nxRegisterSocialPage();
    initSocialPage();
});

// Ana kiran wannan daga router.js (danna home icon yayin muna can tuni,
// ko "back" na biyu yayin muna home) — domin sabbin posts su bayyana,
// tare da komawa saman feed din, kamar Instagram.
window.refreshSocialFeed = function () {
    if (!currentUser) return;
    if (feedUnsub) { feedUnsub(); feedUnsub = null; }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    renderNexusFeed();
};

      // ============================================================
      // OPTIMIZED FEED RENDERING
      // - Nuna skeleton / cached HTML nan take (babu farin allo)
      // - .limit() maimakon dukkan database
      // - saved_posts da posts suna gudu a layi daya (parallel)
      // - Babu N+1 queries: fullName/userProfilePic/commentCount
      //   sun riga sun kasance a cikin kowane post document
      // ============================================================
      // Plain JSON -> Firestore values (inverse of nxSerialize in login.html)
      function nxRevive(v) {
          if (v === null || typeof v !== 'object') return v;
          if (Array.isArray(v)) return v.map(nxRevive);
          if (v.__nxts) return new firebase.firestore.Timestamp(v.__nxts[0], v.__nxts[1]);
          if (v.__nxgp) return new firebase.firestore.GeoPoint(v.__nxgp[0], v.__nxgp[1]);
          if (v.__nxref) return db.doc(v.__nxref);
          const o = {}; Object.keys(v).forEach(k => { o[k] = nxRevive(v[k]); }); return o;
      }

      // ============================================================
      // REST FALLBACK: reads the first feed page over plain HTTPS (fetch), so the
      // first paint does NOT depend on the Firestore SDK connecting (which can take
      // 30-40s on a cold/slow network). Same query, same security rules (ID token).
      // ============================================================
      function nxFromValue(v) {
          if (v === null || typeof v !== 'object') return null;
          if ('stringValue' in v) return v.stringValue;
          if ('integerValue' in v) return Number(v.integerValue);
          if ('doubleValue' in v) return Number(v.doubleValue);
          if ('booleanValue' in v) return v.booleanValue;
          if ('nullValue' in v) return null;
          if ('timestampValue' in v) {
              const m = /^(.*?)(?:\.(\d+))?Z$/.exec(v.timestampValue);
              if (!m) return null;
              const seconds = Math.floor(Date.parse(m[1] + 'Z') / 1000);
              const nanos = m[2] ? parseInt((m[2] + '000000000').slice(0, 9), 10) : 0;
              return new firebase.firestore.Timestamp(seconds, nanos);
          }
          if ('geoPointValue' in v) return new firebase.firestore.GeoPoint(v.geoPointValue.latitude || 0, v.geoPointValue.longitude || 0);
          if ('referenceValue' in v) { const i = v.referenceValue.indexOf('/documents/'); return i > -1 ? db.doc(v.referenceValue.slice(i + 11)) : null; }
          if ('mapValue' in v) return nxFromFields(v.mapValue.fields || {});
          if ('arrayValue' in v) return (v.arrayValue.values || []).map(nxFromValue);
          return null;
      }
      function nxFromFields(fields) {
          const o = {};
          Object.keys(fields).forEach(k => { o[k] = nxFromValue(fields[k]); });
          return o;
      }
      async function nxFetchFeedREST(limit) {
          // Public posts do not need a sign-in, so the feed is NOT held back while the login token is still being fetched
          // (that token comes from the backend and can take ~10s on a cold start). Signed in already -> send the token.
          const __r0 = performance.now();
          let token = null;
          try { const user = firebase.auth().currentUser; if (user) token = await user.getIdToken(); } catch (e) { token = null; }
          console.log('[NX-PERF] REST start | signed-in:', !!token, '| token wait', Math.round(performance.now() - __r0), 'ms');
          const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => ctrl.abort(), 25000) : null;
          try {
              const run = async (filtered) => {
                  const sq = {
                      from: [{ collectionId: 'posts' }],
                      orderBy: [{ field: { fieldPath: 'timestamp' }, direction: 'DESCENDING' }],
                      limit: limit
                  };
                  if (filtered) sq.where = { fieldFilter: { field: { fieldPath: 'authorPrivate' }, op: 'EQUAL', value: { booleanValue: false } } };
                  return fetch('https://firestore.googleapis.com/v1/projects/' + firebaseConfig.projectId + '/databases/(default)/documents:runQuery', {
                      method: 'POST',
                      headers: token ? { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ structuredQuery: sq }),
                      signal: ctrl ? ctrl.signal : undefined
                  });
              };
              let res = await run(true);                       // public posts only (privacy-filtered)
              console.log('[NX-PERF] REST filtered ->', res.status, 'after', Math.round(performance.now() - __r0), 'ms');
              if (!res.ok) { res = await run(false); console.log('[NX-PERF] REST plain ->', res.status, 'after', Math.round(performance.now() - __r0), 'ms'); }
              if (!res.ok) { console.warn('[NX-PERF] REST feed HTTP', res.status); return null; }
              const rows = await res.json();
              return rows.filter(r => r.document).map(r => ({
                  id: r.document.name.split('/').pop(),
                  data: nxFromFields(r.document.fields || {})
              }));
          } finally { if (timer) clearTimeout(timer); }
      }

      // Skeleton placeholder (was missing from this file -> the feed crashed when there was no cached feed)
      function renderSkeletonCards(count) {
          let html = '';
          for (let i = 0; i < count; i++) html += '<div class="skeleton-card"><div class="skeleton-shimmer"></div></div>';
          return html;
      }

      async function renderNexusFeed() {
          const feedContainer = document.querySelector('.feed-container');
          if (!feedContainer) return;
          const t0 = performance.now();
          nxFeedStart();

          // Never stack listeners (router + DOMContentLoaded can both call init).
          if (feedUnsub) { feedUnsub(); feedUnsub = null; }
          window.__nxLikedIds = window.__nxLikedIds || new Set();
          feedContainer.__nxLastHTML = null;

          // STEP 1: paint INSTANTLY (0ms) — cached feed or skeleton.
          try { window.userSavedPosts = JSON.parse(localStorage.getItem('nexus_saved_cache') || '[]'); } catch (e) { window.userSavedPosts = []; }
          // 1a) Feed seeded by login.html (plain JSON, no Firestore SDK needed) — used once.
          let seededHTML = '';
          try {
              const seedRaw = localStorage.getItem('nexus_feed_seed');
              if (seedRaw && typeof generatePostHTML === 'function') {
                  JSON.parse(seedRaw).forEach(x => {
                      seededHTML += generatePostHTML({ id: x.id, ...nxRevive(x.data), pinned: false });
                  });
              }
          } catch (e) { console.warn('feed seed failed:', e); seededHTML = ''; }
          localStorage.removeItem('nexus_feed_seed');
          const cachedFeedHTML = seededHTML || localStorage.getItem('nexus_feed_cache_html');
          if (seededHTML) {
              try { localStorage.setItem('nexus_feed_cache_html', seededHTML); } catch (e) {}
              console.log('[NX-PERF] painted from LOGIN SEED', Math.round(performance.now() - t0), 'ms');
          }
          if (cachedFeedHTML) {
              feedContainer.innerHTML = cachedFeedHTML;
              feedContainer.__nxLastHTML = cachedFeedHTML;
              setTimeout(() => postCard_restoreLikes(feedContainer), 100);
              window.postCard_observeVideos && window.postCard_observeVideos();
              console.log('[NX-PERF] cached feed painted', Math.round(performance.now() - t0), 'ms');
          } else {
              feedContainer.innerHTML = renderSkeletonCards(FEED_PAGE_SIZE);
          }

          // STEP 1b: REST fetch (parallel to everything else). Paints as soon as it returns,
          // unless the SDK already delivered fresh SERVER data.
          nxFetchFeedREST(FEED_PAGE_SIZE).then(rows => {
              if (!rows || !rows.length || typeof generatePostHTML !== 'function') return;
              if (!document.body.contains(feedContainer) || feedContainer.__nxServerPainted) return;
              feedContainer.__nxRestPainted = true;
              rows.forEach(x => nxPut(x.id, x.data, true, 0));
              nxState.serverSeen = true;
              console.log('[NX-PERF] REST feed ready', Math.round(performance.now() - t0), 'ms | docs:', rows.length);
              nxScheduleRender();
          }).catch(e => console.warn('[NX-PERF] REST feed failed:', e));

          // STEP 2: saved_posts runs separately — it NEVER blocks the feed.
          db.collection("saved_posts").where("userId", "==", currentUser).get()
              .then(snap => {
                  const ids = snap.docs.map(d => d.data().postId);
                  const changed = JSON.stringify(ids) !== JSON.stringify(window.userSavedPosts || []);
                  window.userSavedPosts = ids;
                  try { localStorage.setItem('nexus_saved_cache', JSON.stringify(ids)); } catch (e) {}
                  if (changed && feedContainer.__nxLastSnapshot) renderPostsBatch(feedContainer.__nxLastSnapshot, feedContainer, true);
              })
              .catch(e => console.log("Saved posts error:", e));

          // STEP 3: ONE realtime listener. First snapshot comes from the local
          // cache (instant) or the server, whichever is first; later ones update it.
          const postsQuery = db.collection("posts")
              .orderBy("timestamp", "desc")
              .limit(FEED_PAGE_SIZE);
          // the feed shows public posts only (posts of private profiles are visible to their friends on the profile)
          const postsQueryPub = db.collection("posts").where('authorPrivate', '==', false)
              .orderBy("timestamp", "desc")
              .limit(FEED_PAGE_SIZE);
          let first = true;
          console.log('[NX-PERF] listener attached', Math.round(performance.now() - t0), 'ms');
          feedUnsub = nxFallbackSub(postsQueryPub, postsQuery, (snapshot) => {
              if (first) {
                  console.log('[NX-PERF] first snapshot', Math.round(performance.now() - t0), 'ms | from', snapshot.metadata.fromCache ? 'CACHE' : 'SERVER', '| docs:', snapshot.size);
                  if (!snapshot.empty) lastVisibleDoc = snapshot.docs[snapshot.docs.length - 1];
              }
              feedContainer.__nxLastSnapshot = snapshot;
              if (!snapshot.metadata.fromCache) feedContainer.__nxServerPainted = true;
              nxIngestSnapshot(snapshot);
              first = false;
              nxScheduleRender();
          }, (err) => {
              console.error('[NX-PERF] listener error after', Math.round(performance.now() - t0), 'ms:', err);
          });
          // STEP 4 removed: postCard_restoreLikes() (post-card-template.js) already runs the
          // likes query after every render — a second identical query only added network load.
      }

      function applyLikedState(feedContainer) {
          (window.__nxLikedIds || new Set()).forEach(postId => {
              const card = feedContainer.querySelector(`.post-card[data-post-id="${postId}"]`);
              if (!card) return;
              const likeBtn = card.querySelectorAll('.capsule')[0];
              if (likeBtn) {
                  likeBtn.classList.add('liked');
                  const icon = likeBtn.querySelector('i');
                  if (icon) { icon.className = 'fa-solid fa-heart'; icon.style.color = '#ff4d6d'; }
              }
          });
      }

      // Kept for older callers: the feed engine now renders from its own store (see end of file).
      function renderPostsBatch(snapshot, feedContainer, force) {
          nxScheduleRender();
      }

      async function addComment(postId, commentText, parentId = null) {
          await db.collection("nexus_contributions").add({
              postId, parentId, username: currentUser,
              content: commentText,
              timestamp: firebase.firestore.FieldValue.serverTimestamp()
          });

          await db.collection("posts").doc(postId).update({
              commentCount: firebase.firestore.FieldValue.increment(1)
          });
      }

      window.addEventListener('scroll', () => {
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(window.postCard_handleVideoPriority, 150);
}, { passive: true });



        // ===== STORY VIEWER LOGIC =====

    
let currentStory = null;
let currentSlide = 0;
let progressInterval = null;
let isPaused = false;
let progressWidth = 0;
const SLIDE_DURATION = 5000;

// Jerin dukan members a order
const storyOrder = ['your_story','live_now','trt_afrika','bbc_news','arewa_tech','daily_trust'];

const storyMap = {
    'your_story': {
               avatar: localStorage.getItem('userProfilePic') || window.NX_AV_BRAND, 
        name: 'Your Story', time: 'just now',
                slides: [{ img: localStorage.getItem('userProfilePic') || window.NX_AV_BRAND, text: 'Your story' }]
    },
    'live_now': {
        avatar: 'https://upload.wikimedia.org/wikipedia/commons/f/f2/Al_Jazeera_%E8%8B%B1%E8%AA%9E_logo.svg',
        name: 'aljazeeraeng', time: '🔴 LIVE',
        slides: [{ img: 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=600&q=80', text: 'Breaking: Live coverage now 📡' }]
    },
    'trt_afrika': {
        avatar: 'https://images.pexels.com/photos/415829/pexels-photo-415829.jpeg',
        name: 'trtafrikaha', time: '10m ago',
        slides: [
            { img: 'https://images.unsplash.com/photo-1503891450247-ee5f8ec46dc3?w=600&q=80', text: 'Africa today 🌍' },
            { img: 'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=600&q=80', text: 'Stories from the continent ✊' }
        ]
    },
    'bbc_news': {
        avatar: 'https://upload.wikimedia.org/wikipedia/commons/6/62/BBC_News_2019.svg',
        name: 'bbcnews', time: '30m ago',
        slides: [{ img: 'https://images.unsplash.com/photo-1495020689067-958852a7765e?w=600&q=80', text: 'World news update 🌐' }]
    },
    'arewa_tech': {
        avatar: 'https://images.pexels.com/photos/2182970/pexels-photo-2182970.jpeg',
        name: 'arewatech', time: '1h ago',
        slides: [{ img: 'https://images.unsplash.com/photo-1542296332-3c659bd32e73?w=600&q=80', text: 'Fashion week highlights 👗' }]
    },
    'daily_trust': {
        avatar: 'https://images.pexels.com/photos/14446662/pexels-photo-14446662.jpeg',
        name: 'dailytrust', time: '2h ago',
        slides: [{ img: 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=600&q=80', text: 'Daily Trust latest news 📰' }]
    }
};

function openStory(storyId) {
    const story = storyMap[storyId];
    if (!story) return;

    currentStory = story;
    currentStory._id = storyId;
    currentSlide = 0;
    isPaused = false;

    document.getElementById('viewerAvatar').src = story.avatar;
    document.getElementById('viewerName').textContent = story.name;
    document.getElementById('viewerTime').textContent = story.time;

    buildProgressBar(story.slides.length);
    showSlide(0);

    document.getElementById('storyViewer').classList.add('open');
    document.body.style.overflow = 'hidden';
    document.getElementById('instaFooter').style.display = 'none';

    if (navigator.vibrate) navigator.vibrate(15);
}

function closeStoryViewer() {
    document.getElementById('storyViewer').classList.remove('open');
    document.body.style.overflow = '';
    clearInterval(progressInterval);
    currentStory = null;
    isPaused = false;
    document.getElementById('instaFooter').style.display = 'flex';
}

function buildProgressBar(count) {
    const bar = document.getElementById('progressBar');
    bar.innerHTML = '';
    for (let i = 0; i < count; i++) {
        bar.innerHTML += `<div class="progress-segment"><div class="progress-fill" id="prog-${i}"></div></div>`;
    }
}

function showSlide(index) {
    clearInterval(progressInterval);
    if (!currentStory) return;

    const slides = currentStory.slides;

    // Idan slides din wannan member sun kare, je next member
    if (index >= slides.length) {
        goToNextMember();
        return;
    }
    // Idan ya koma baya fiye da kashi na farko, rufe
    if (index < 0) {
        closeStoryViewer();
        return;
    }

    currentSlide = index;
    isPaused = false;

    document.getElementById('viewerImage').src = slides[index].img;
    document.getElementById('viewerText').textContent = slides[index].text;

    // Cike bars da suka gabata, share na gaba
    slides.forEach((_, i) => {
        const fill = document.getElementById('prog-' + i);
        if (fill) fill.style.width = i < index ? '100%' : '0%';
    });

    // Fara progress na wannan slide
    progressWidth = 0;
    const fill = document.getElementById('prog-' + index);
    if (!fill) return;

    const step = 100 / (SLIDE_DURATION / 100);
    progressInterval = setInterval(() => {
        if (isPaused) return; // ← PAUSE yana aiki nan
        progressWidth += step;
        fill.style.width = Math.min(progressWidth, 100) + '%';
        if (progressWidth >= 100) {
            clearInterval(progressInterval);
            showSlide(index + 1);
        }
    }, 100);
}

function goToNextMember() {
    const currentIndex = storyOrder.indexOf(currentStory._id);
    const nextId = storyOrder[currentIndex + 1];
    if (nextId && storyMap[nextId]) {
        openStory(nextId);
    } else {
        closeStoryViewer(); // Karshen dukan stories
    }
}

function nextStory() { showSlide(currentSlide + 1); }
function prevStory() { showSlide(currentSlide - 1); }

// ===== TAP TO PAUSE / RESUME (delegated — yana aiki ko da an sake swap DOM) =====
let holdTimer = null;
let isHolding = false;
let touchStartY = 0;

document.addEventListener('touchstart', (e) => {
    const viewer = e.target.closest('#storyViewer');
    if (!viewer || !viewer.classList.contains('open')) return;
    touchStartY = e.touches[0].clientY;
    if (e.target.closest('.story-close-btn') || e.target.closest('.hud-footer-capsule')) return;
    holdTimer = setTimeout(() => {
        isHolding = true;
        isPaused = true;
    }, 150);
}, { passive: true });

document.addEventListener('touchend', (e) => {
    const viewer = e.target.closest('#storyViewer');
    if (!viewer || !viewer.classList.contains('open')) return;
    clearTimeout(holdTimer);

    const swipeDown = e.changedTouches[0].clientY - touchStartY;
    if (swipeDown > 80 && !isHolding) { closeStoryViewer(); isHolding = false; return; }

    if (isHolding) { isPaused = false; isHolding = false; return; }

    if (e.target.closest('.story-close-btn') || e.target.closest('.hud-footer-capsule')) return;

    const x = e.changedTouches[0].clientX;
    const halfScreen = window.innerWidth / 2;
    if (x < halfScreen) prevStory(); else nextStory();
}, { passive: true });


        /* ================= CONTROLLER NA DROPDOWN ================= */
function toggleMinimalMenu() {
    // The old dropdown is now the full-screen Nexus Menu (see NEXUS MENU
    // module at the bottom of this file).
    if (window.NexusMenu) NexusMenu.toggle();
}

// Idan aka danna ko'ina a allon bayan dropdown din yana bude, zai rufe da kansa
// GYARA: an kara null-guard domin wannan listener (kamar touchstart/touchend
// a sama) yana zaune a document HAR ABADA (social.js yana loda SAU DAYA
// kacal ta router.js), don haka yana ci gaba da kunna a KOWACE page bayan
// an bar social.html — a can #CyberDropdown/#cyberMenu ba su wanzu ba,
// wanda ke haddasa "Cannot read properties of null (reading 'contains')"
// akan KOWANE click a duk sauran pages, kuma yana iya karya sauran click
// handlers na wancan page tare da shi.
document.addEventListener('click', function(event) {
    const dropdown = document.getElementById('CyberDropdown');
    const menuBtn = document.getElementById('cyberMenu');
    if (!dropdown || !menuBtn) return;

    if (!dropdown.contains(event.target) && !menuBtn.contains(event.target)) {
        dropdown.classList.remove('Active');
        menuBtn.classList.remove('is-active');
    }
});

// ============================================================
// NODE ACTIONS — PREMIUM MENU (dynamic owner/viewer + verified-only gating)
// ============================================================
let neuralMenuPostId = null;
let neuralMenuOpening = false;
let currentUserIsVerified = false;
let nexusRemixTarget = null;

async function refreshViewerVerification() {
    if (!currentUser) { currentUserIsVerified = false; return false; }
    try {
        const cached = JSON.parse(localStorage.getItem('nexus_profile_cache') || '{}');
        if (typeof cached.isVerified === 'boolean') {
            currentUserIsVerified = cached.isVerified;
            return currentUserIsVerified;
        }
        const userDoc = await db.collection('users').doc(currentUser).get();
        currentUserIsVerified = userDoc.exists ? !!userDoc.data().isVerified : false;
        cached.isVerified = currentUserIsVerified;
        localStorage.setItem('nexus_profile_cache', JSON.stringify(cached));
    } catch (e) {
        currentUserIsVerified = false;
    }
    return currentUserIsVerified;
}

const NX_TILE_ICONS = {
    'fa-thumbtack': '<path d="M15 4.5l-4 4l-4 1.5l-1.5 1.5l7 7l1.5 -1.5l1.5 -4l4 -4"/><path d="M9 15l-4.5 4.5"/><path d="M14.5 4l5.5 5.5"/>',
    'fa-pen': '<path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4"/><path d="M13.5 6.5l4 4"/>',
    'fa-share': '<path d="M13 4v4c-6.575 1.028 -9.02 6.788 -10 12c-.037 .206 5.384 -5.962 10 -6v4l8 -7l-8 -7"/>',
    'fa-link': '<path d="M9 15l6 -6"/><path d="M11 6l.463 -.536a5 5 0 0 1 7.071 7.072l-.534 .464"/><path d="M13 18l-.397 .534a5.068 5.068 0 0 1 -7.127 0a4.972 4.972 0 0 1 0 -7.071l.524 -.463"/>',
    'fa-box-archive': '<path d="M3 6a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-10"/><path d="M10 12l4 0"/>',
    'fa-trash-can': '<path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/>',
    'fa-comment-slash': '<path d="M8.595 4.577c3.223 -1.176 7.025 -.61 9.65 1.63c2.982 2.543 3.601 6.523 1.636 9.66m-1.908 2.109c-2.787 2.19 -6.89 2.666 -10.273 1.024l-4.7 1l1.3 -3.9c-2.229 -3.296 -1.494 -7.511 1.68 -10.057"/><path d="M3 3l18 18"/>',
    'fa-chart-line': '<path d="M4 19l16 0"/><path d="M4 15l4 -6l4 2l4 -5l4 4"/>',
    'fa-rocket': '<path d="M4 13a8 8 0 0 1 7 7a6 6 0 0 0 3 -5a9 9 0 0 0 6 -8a3 3 0 0 0 -3 -3a9 9 0 0 0 -8 6a6 6 0 0 0 -5 3"/><path d="M7 14a6 6 0 0 0 -3 6a6 6 0 0 0 6 -3"/><path d="M14 9a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
    'fa-clock': '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M12 7v5l3 3"/>',
    'fa-user-group': '<path d="M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/><path d="M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><path d="M21 21v-2a4 4 0 0 0 -3 -3.85"/>',
    'fa-circle-plus': '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M9 12h6"/><path d="M12 9v6"/>',
    'fa-circle-minus': '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 12l6 0"/>',
    'fa-bookmark': '<path d="M18 7v14l-6 -4l-6 4v-14a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4"/>',
    'fa-star': '<g transform="translate(12 12) scale(.92) translate(-12 -12)"><path stroke-width="2.17" d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245"/></g>',
    'fa-user-plus': '<g transform="translate(-2 -.5)"><path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0"/><path d="M16 19h6"/><path d="M19 16v6"/><path d="M6 21v-2a4 4 0 0 1 4 -4h4"/></g>',
    'fa-circle-info': '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M12 9h.01"/><path d="M11 12h1v4h1"/>',
    'fa-flag': '<path d="M5 5a5 5 0 0 1 7 0a5 5 0 0 0 7 0v9a5 5 0 0 1 -7 0a5 5 0 0 0 -7 0v-9"/><path d="M5 21v-7"/>',
    'fa-bell': '<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
    'fa-bell-slash': '<path d="M9.346 5.353c.21 -.129 .428 -.246 .654 -.353a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3m-1 3h-13a4 4 0 0 0 2 -3v-3a6.996 6.996 0 0 1 1.273 -3.707"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/><path d="M3 3l18 18"/>',
    'fa-shuffle': '<path d="M18 4l3 3l-3 3"/><path d="M18 20l3 -3l-3 -3"/><path d="M3 7h3a5 5 0 0 1 5 5a5 5 0 0 0 5 5h5"/><path d="M21 7h-5a4.978 4.978 0 0 0 -3 1m-4 8a4.984 4.984 0 0 1 -3 1h-3"/>'
};

const NX_TILE_LABELS = {"Pin Post": "Pin", "Unpin Post": "Unpin", "Edit Post": "Edit", "Share": "Share", "Copy Link": "Copy", "Move to Archive": "Archive", "Delete Post": "Delete", "Turn On Comments": "Enable comments", "Turn Off Comments": "Disable comments", "View Insights": "Insights", "Boost Post": "Boost", "Remove Boost": "Unboost", "Lock as Time-Capsule": "Time-capsule", "Edit Time-Capsule": "Edit capsule", "Edit Privacy": "Privacy", "Interested": "Interested", "Not Interested": "Not for me", "Save Post": "Save", "Add to Favourites": "Favourite", "Follow": "Follow", "Why You're Seeing This": "Why this?", "Report": "Report", "Turn On Notifications": "Notify me", "Mute": "Mute", "Remix This Post": "Remix"};

// Icon tile (4-column grid). Launin icon yana zuwa ne daga CSS (.sheet-tile) domin ya yi daidai da footer;
// kawai abubuwa masu hatsari (Report / Delete, accent #ff4d6d) suna ja.
function nodeItem(icon, text, onclickCode, accent, premium) {
    const paths = NX_TILE_ICONS[icon] || NX_TILE_ICONS['fa-circle-info'];
    const label = NX_TILE_LABELS[text] || text;
    const danger = accent === '#ff4d6d';
    return `<a href="#" class="sheet-item ${danger ? 'sheet-danger' : ''} ${premium ? 'premium-item' : ''}" title="${text.replace(/"/g, '&quot;')}" onclick="event.preventDefault(); ${onclickCode}">
        <span class="sheet-tile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg></span>
        <span class="sheet-text">${label}</span>
    </a>`;
}

// Cache na bayanan post (pinned / boosted / ...) domin menu ya bude nan take a budewa ta gaba.
const nxPostDataCache = {};

function nxPositionNeuralMenu(sheet, triggerEl) {
    const menuWidth = sheet.offsetWidth || 230;
    const menuHeight = sheet.offsetHeight || 260;
    if (triggerEl && triggerEl.getBoundingClientRect) {
        const rect = triggerEl.getBoundingClientRect();
        let left = rect.right - menuWidth;
        if (left < 8) left = 8;
        if (left + menuWidth > window.innerWidth - 8) left = window.innerWidth - menuWidth - 8;

        // Idan babu isashen sarari a KASAN maballin, mu bude shi a SAMAN maballin.
        let top = rect.bottom + 6;
        if (top + menuHeight > window.innerHeight - 8) {
            top = rect.top - menuHeight - 6;
        }
        if (top < 8) top = 8;
        sheet.style.top = top + 'px';
        sheet.style.left = left + 'px';
    } else {
        sheet.style.top = '55px';
        sheet.style.left = (window.innerWidth - menuWidth - 12) + 'px';
    }
}

function nxMenuState(pd) {
    return JSON.stringify([!!pd.pinned, !!pd.commentsDisabled, !!pd.boosted, !!pd.locked]);
}

async function openNeuralMenu(postId, postUsername) {
    if (neuralMenuOpening) return;
    neuralMenuOpening = true;

    const sheet = document.getElementById('neuralBottomMenu');
    neuralMenuPostId = postId || null;
    const isOwnPost = !!(postUsername && postUsername === currentUser);

    // Kama maballin da aka danna NAN DA NAN (kafin kowane await).
    const triggerEvt = window.event;
    const triggerEl = triggerEvt ? (triggerEvt.currentTarget || triggerEvt.target) : null;

    // ---- BUDEWA NAN TAKE: babu await (babu network) kafin menu ya bayyana ----
    let postData = nxPostDataCache[postId] ? { ...nxPostDataCache[postId], username: postUsername } : { username: postUsername };
    try {
        const cached = JSON.parse(localStorage.getItem('nexus_profile_cache') || '{}');
        if (typeof cached.isVerified === 'boolean') currentUserIsVerified = cached.isVerified;
    } catch (e) { /* ignore */ }

    try {
        renderNodeActionsMenu(postId, isOwnPost, postData);
        nxPositionNeuralMenu(sheet, triggerEl);
        sheet.classList.add('is-open');
        if (navigator.vibrate) navigator.vibrate(20);
    } finally {
        neuralMenuOpening = false;
    }

    // ---- BAYAN HAKA, a bayan fage: tabbatar da verification + sabbin bayanan post ----
    try {
        const verifiedBefore = currentUserIsVerified;
        await refreshViewerVerification();
        let fresh = postData;
        if (postId && typeof db !== 'undefined') {
            const doc = await db.collection('posts').doc(postId).get();
            if (doc.exists) {
                fresh = { ...doc.data(), username: postUsername };
                nxPostDataCache[postId] = fresh;
            }
        }
        // Idan an rufe menu ko an bude na wani post daban, kada a taba komai
        if (neuralMenuPostId !== (postId || null) || !sheet.classList.contains('is-open')) return;
        if (verifiedBefore !== currentUserIsVerified || nxMenuState(fresh) !== nxMenuState(postData)) {
            renderNodeActionsMenu(postId, isOwnPost, fresh);
            nxPositionNeuralMenu(sheet, triggerEl);
        }
    } catch (e) { /* menu ya riga ya bude, ci gaba */ }
}

function renderNodeActionsMenu(postId, isOwnPost, postData) {
    const grid = document.getElementById('nodeActionsGrid');
    if (!grid) return;
    let html = '';
    const uname = (postData.username || '').replace(/'/g, "\\'");

    if (isOwnPost) {
        html += nodeItem('fa-thumbtack', postData.pinned ? 'Unpin Post' : 'Pin Post',
            `togglePinFromMenu('${postId}', ${!!postData.pinned})`, '#FFD700', false);
        html += nodeItem('fa-pen', 'Edit Post',
            `editPostFromMenu('${postId}')`, '#00f2fe', false);
        html += nodeItem('fa-share', 'Share',
            `sharePostFromMenu('${postId}')`, '#00f2fe', false);
        html += nodeItem('fa-link', 'Copy Link',
            `copyLinkFromMenu('${postId}')`, '#00f2fe', false);
        html += nodeItem('fa-box-archive', 'Move to Archive',
            `archivePostFromMenu('${postId}')`, '#a78bfa', false);
        html += nodeItem('fa-trash-can', 'Delete Post',
            `deletePostFromMenu()`, '#ff4d6d', false);
        html += nodeItem('fa-comment-slash', postData.commentsDisabled ? 'Turn On Comments' : 'Turn Off Comments',
            `toggleCommentsFromMenu('${postId}', ${!!postData.commentsDisabled})`, '#50FA7B', true);
        html += nodeItem('fa-chart-line', 'View Insights',
            `viewInsightsFromMenu('${postId}')`, '#00f2fe', true);
        html += nodeItem('fa-rocket', postData.boosted ? 'Remove Boost' : 'Boost Post',
            `toggleBoostFromMenu('${postId}', ${!!postData.boosted})`, '#fde08d', true);
        html += nodeItem('fa-clock', postData.locked ? 'Edit Time-Capsule' : 'Lock as Time-Capsule',
            `lockAsTimeCapsuleFromMenu('${postId}')`, '#a78bfa', true);
        html += nodeItem('fa-user-group', 'Edit Privacy',
            `editPrivacyFromMenu('${postId}')`, '#00f2fe', true);

    } else {
        html += nodeItem('fa-circle-plus', 'Interested',
            `interestedFromMenu('${postId}')`, '#50FA7B', false);
        html += nodeItem('fa-circle-minus', 'Not Interested',
            `notInterestedFromMenu('${postId}')`, '#aaaaaa', false);
        html += nodeItem('fa-bookmark', 'Save Post',
            `postCard_toggleSave(event, '${postId}')`, '#FFD700', false);
        html += nodeItem('fa-star', 'Add to Favourites',
            `favouriteFromMenu('${postId}')`, '#fde08d', false);
        html += nodeItem('fa-user-plus', 'Follow',
            `followToggleFromMenu('${postId}')`, '#1d9bf0', false);
        html += nodeItem('fa-share', 'Share',
            `sharePostFromMenu('${postId}')`, '#00f2fe', false);
        html += nodeItem('fa-circle-info', "Why You're Seeing This",
            `whySeeingFromMenu()`, '#aaaaaa', false);
        html += nodeItem('fa-flag', 'Report',
            `reportFromMenu('${postId}')`, '#ff4d6d', false);
        html += nodeItem('fa-bell', 'Turn On Notifications',
            `turnOnNotificationsFromMenu('${uname}')`, '#50FA7B', false);
        html += nodeItem('fa-link', 'Copy Link',
            `copyLinkFromMenu('${postId}')`, '#00f2fe', false);
        html += nodeItem('fa-bell-slash', 'Mute',
            `muteNodeFromMenu('${uname}')`, '#aaaaaa', false);
        html += nodeItem('fa-shuffle', 'Remix This Post',
            `remixPostFromMenu('${postId}', '${uname}')`, '#fde08d', true);
    }

    grid.innerHTML = html;

    if (!currentUserIsVerified) {
        grid.querySelectorAll('.premium-item').forEach(el => el.remove());
    }
}

function closeNeuralMenu() {
    const sheet = document.getElementById('neuralBottomMenu');
    sheet.classList.remove('is-open');
}

// Rufe NODE ACTIONS dropdown idan an danna ko'ina a wajensa
document.addEventListener('click', function(event) {
    const sheet = document.getElementById('neuralBottomMenu');
    if (!sheet || !sheet.classList.contains('is-open')) return;
    if (!sheet.contains(event.target)) {
        closeNeuralMenu();
    }
});

function deletePostFromMenu() {
    if (!neuralMenuPostId) return;
    if (!confirm('Are you sure you want to delete this post?')) return;

    db.collection("posts").doc(neuralMenuPostId).delete().then(() => {
        const card = document.querySelector(`.post-card[data-post-id="${neuralMenuPostId}"]`);
        if (card) card.remove();
        closeNeuralMenu();
    }).catch(err => alert("An error occurred: " + err.message));
}

function togglePinFromMenu(postId, currentlyPinned) {
    const msg = currentlyPinned
        ? 'Unpin this post?'
        : 'Pin this post? It will show as pinned inside this group/timeline.';
    if (!confirm(msg)) return;

    db.collection('posts').doc(postId).update({ pinned: !currentlyPinned }).then(() => {
        closeNeuralMenu();
        location.reload();
    }).catch(err => alert('Error: ' + err.message));
}

async function editPostFromMenu(postId) {
    const doc = await db.collection('posts').doc(postId).get();
    if (!doc.exists) return;
    const current = doc.data().content || '';
    const updated = prompt('Edit your post:', current);
    if (updated === null) return;

    db.collection('posts').doc(postId).update({ content: updated, edited: true }).then(() => {
        const contentEl = document.querySelector(`.post-card[data-post-id="${postId}"] .post-content`);
        if (contentEl) contentEl.textContent = updated;
        closeNeuralMenu();
    }).catch(err => alert('Error: ' + err.message));
}

function archivePostFromMenu(postId) {
    if (!confirm('Move this post to archive? It will be hidden from your feed.')) return;

    db.collection('posts').doc(postId).update({ archived: true }).then(() => {
        const card = document.querySelector(`.post-card[data-post-id="${postId}"]`);
        if (card) card.remove();
        closeNeuralMenu();
    }).catch(err => alert('Error: ' + err.message));
}

function toggleCommentsFromMenu(postId, currentlyDisabled) {
    db.collection('posts').doc(postId).update({ commentsDisabled: !currentlyDisabled }).then(() => {
        const btn = document.getElementById(`comment-btn-${postId}`);
        if (btn) btn.style.opacity = currentlyDisabled ? '1' : '0.4';
        closeNeuralMenu();
    }).catch(err => alert('Error: ' + err.message));
}

async function viewInsightsFromMenu(postId) {
    const doc = await db.collection('posts').doc(postId).get();
    if (!doc.exists) return;
    const d = doc.data();
    const likes = d.likesCount || d.likes || 0;
    const comments = d.commentsCount || d.commentCount || 0;

    alert(`📊 Post Insights\n\nLikes: ${likes}\nComments: ${comments}\nBoosted: ${d.boosted ? 'Yes' : 'No'}`);
    closeNeuralMenu();
}

function toggleBoostFromMenu(postId, currentlyBoosted) {
    db.collection('posts').doc(postId).update({ boosted: !currentlyBoosted }).then(() => {
        closeNeuralMenu();
        location.reload();
    }).catch(err => alert('Error: ' + err.message));
}

function lockAsTimeCapsuleFromMenu(postId) {
    const hours = prompt('Unlock this post after how many hours?', '24');
    if (hours === null || isNaN(parseFloat(hours))) return;
    const unlockAt = Date.now() + (parseFloat(hours) * 3600000);
    const title = prompt('Time-Capsule title:', 'A message unlocks for followers soon') || 'A message unlocks for followers soon';

    db.collection('posts').doc(postId).update({
        locked: true, unlockAt: unlockAt, lockedTitle: title
    }).then(() => {
        closeNeuralMenu();
        location.reload();
    }).catch(err => alert('Error: ' + err.message));
}

function editPrivacyFromMenu(postId) {
    const choice = prompt('Set audience: type "public", "followers", or "circle"', 'public');
    if (!choice) return;

    db.collection('posts').doc(postId).update({ audience: choice.toLowerCase() }).then(() => {
        closeNeuralMenu();
    }).catch(err => alert('Error: ' + err.message));
}

function sharePostFromMenu(postId) {
    const url = nxPostURL(postId);
    if (navigator.share) {
        navigator.share({ title: 'Check this out on Nexus', url }).catch(() => {});
    } else {
        copyLinkFromMenu(postId);
        return;
    }
    closeNeuralMenu();
}

function copyLinkFromMenu(postId) {
    const url = nxPostURL(postId);
    navigator.clipboard.writeText(url).then(() => nxToast('Link copied')).catch(() => alert(url));
    closeNeuralMenu();
}

function notInterestedFromMenu(postId) {
    if (typeof db !== 'undefined' && currentUser) {
        db.collection('signals').add({
            user: currentUser, postId, type: 'not_interested',
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(() => {});
    }
    nxHidePost(postId);
    closeNeuralMenu();
}

function whySeeingFromMenu() {
    alert("You're seeing this post because of your recent activity, who you follow, and how popular it is with people you're connected to.");
    closeNeuralMenu();
}

function muteNodeFromMenu(username) {
    closeNeuralMenu();
    if (!username || username === currentUser || typeof db === 'undefined' || !currentUser) return;
    // Same list the profile page keeps (users/{me}.mutedPostUsers). This is the list the feed really reads,
    // so the post disappears at once (before, only an unused collection was written and nothing was hidden).
    let list = [];
    try { list = JSON.parse(localStorage.getItem('nx_muted_posts_' + currentUser) || '[]'); } catch (e) {}
    if (list.indexOf(username) === -1) list.push(username);
    try { localStorage.setItem('nx_muted_posts_' + currentUser, JSON.stringify(list)); } catch (e) {}
    nxMutedRefresh();
    nxScheduleRender();
    db.collection('users').doc(currentUser).set({ mutedPostUsers: firebase.firestore.FieldValue.arrayUnion(username) }, { merge: true })
        .then(function () { nxToast('Muted @' + username + '. You will not see their posts.'); })
        .catch(function () { nxToast('Muted on this device only'); });
}

function reportFromMenu(postId) {
    const reason = prompt('Why are you reporting this post?', '');
    if (reason === null) return;

    if (typeof db !== 'undefined' && currentUser) {
        db.collection('reports').add({
            reportedBy: currentUser, postId, reason,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(() => {});
    }
    alert("Thanks — we won't let anyone know who reported this.");
    closeNeuralMenu();
}

function interestedFromMenu(postId) {
    if (typeof db !== 'undefined' && currentUser) {
        db.collection('signals').add({
            user: currentUser, postId, type: 'interested',
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(() => {});
    }
    closeNeuralMenu();
}

function turnOnNotificationsFromMenu(username) {
    if (!username || typeof db === 'undefined' || !currentUser) { closeNeuralMenu(); return; }

    db.collection('post_notifications').doc(`${currentUser}_${username}`).set({
        subscribedBy: currentUser, subscribedTo: username,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    }).then(() => alert(`You'll be notified about new posts from ${username}.`)).catch(() => {});
    closeNeuralMenu();
}

function favouriteFromMenu(postId) {
    if (typeof db !== 'undefined' && currentUser) {
        db.collection('favourites').doc(`${currentUser}_${postId}`).set({
            user: currentUser, postId,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(() => {});
    }
    closeNeuralMenu();
}

function followToggleFromMenu(postId) {
    const btn = document.querySelector(`.post-card[data-post-id="${postId}"] .follow-btn-nexus`);
    if (btn) handleFollowBtn(btn);
    closeNeuralMenu();
}

function remixPostFromMenu(postId, originalUsername) {
    nexusRemixTarget = { postId, originalUsername };
    closeNeuralMenu();
    openPostOverlay();
    const textArea = document.getElementById('postText');
    if (textArea) textArea.value = `Remixing @${originalUsername}'s post:\n\n`;
}

// ===== GO LIVE LOGIC =====
let liveStream = null;
let liveFacingMode = 'user';
let liveViewerInterval = null;
let liveViewerCount = 0;
let currentLiveSessionId = null;
let liveViewersUnsub = null;
let liveChatUnsub = null;
let currentWatchingLiveId = null;
let watchViewersUnsub = null;
let watchChatUnsub = null;
let mediaRecorder = null;
let recordedChunks = [];

function openStorySheet() {
    document.getElementById('storySheetOverlay').classList.add('open');
    document.getElementById('instaFooter').classList.add('footer-hidden');
    document.body.style.overflow = 'hidden';
}
function closeStorySheet() {
    document.getElementById('storySheetOverlay').classList.remove('open');
    document.getElementById('instaFooter').classList.remove('footer-hidden');
    document.body.style.overflow = '';
}

async function startLiveStudio() {
    document.getElementById('instaFooter').classList.add('footer-hidden');
    document.body.style.overflow = 'hidden';
    document.getElementById('liveStudio').classList.add('open');
    document.getElementById('liveChatFeed').innerHTML = '';
    liveViewerCount = 0;
    document.getElementById('liveViewerCount').textContent = '0';
    try {
        const liveDocRef = await db.collection('nexus_live_sessions').add({
            host: currentUser,
                       hostAvatar: localStorage.getItem('userProfilePic') || window.NX_AV_BRAND, 
            status: 'live',
            startedAt: firebase.firestore.FieldValue.serverTimestamp(),
            endedAt: null
        });
        currentLiveSessionId = liveDocRef.id;
        notifyFollowersLive();
        setupHostLiveListeners(currentLiveSessionId);
} catch (err) {
        console.error('Ba a iya halitta live session ba:', err);
        alert('LIVE SESSION ERROR: ' + err.message);
    }

    try {
        liveStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: liveFacingMode }, audio: true
        });
        document.getElementById('liveCameraPreview').srcObject = liveStream;
    recordedChunks = [];
        try {
            mediaRecorder = new MediaRecorder(liveStream, { mimeType: 'video/webm;codecs=vp8,opus' });
            mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recordedChunks.push(e.data); };
            mediaRecorder.start();
        } catch (recErr) {
            console.warn('MediaRecorder ba ya samuwa:', recErr);
        }
    } catch (err) {
        alert('Ba a samu izinin camera/microphone ba: ' + err.message);
        endLiveStudio();
        return;
    }
}
        
function flipLiveCamera() {
    liveFacingMode = liveFacingMode === 'user' ? 'environment' : 'user';
    if (liveStream) liveStream.getTracks().forEach(t => t.stop());
    navigator.mediaDevices.getUserMedia({ video: { facingMode: liveFacingMode }, audio: true })
        .then(stream => {
            liveStream = stream;
            document.getElementById('liveCameraPreview').srcObject = stream;
        });
}

function endLiveStudio() {
    const liveIdToClose = currentLiveSessionId;

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.onstop = () => uploadLiveRecording(liveIdToClose);
        mediaRecorder.stop();
    }

    if (liveStream) liveStream.getTracks().forEach(t => t.stop());
    liveStream = null;
    if (liveViewersUnsub) liveViewersUnsub();
    if (liveChatUnsub) liveChatUnsub();
    document.getElementById('liveStudio').classList.remove('open');
    document.getElementById('instaFooter').classList.remove('footer-hidden');
    document.body.style.overflow = '';
    if (currentLiveSessionId) {
        db.collection('nexus_live_sessions').doc(currentLiveSessionId).update({
            status: 'ended',
            endedAt: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(err => console.error('Kuskure wajen rufe live session:', err));
        currentLiveSessionId = null;
    }
}

async function uploadLiveRecording(liveId) {
    if (!liveId || recordedChunks.length === 0) return;
    try {
        const blob = new Blob(recordedChunks, { type: 'video/webm' });
        const formData = new FormData();
        formData.append('file', blob, `live_${liveId}.webm`);
        formData.append('type', 'live_recording');
        formData.append('username', currentUser);

        const response = await fetch(`${BACKEND_URL}/upload`, { method: 'POST', body: formData });
        const data = await response.json();

        if (data.success) {
            await db.collection('nexus_live_sessions').doc(liveId).update({
                recordingUrl: data.url
            });
            console.log('Recording an ajiye:', data.url);
        } else {
            console.error('Upload din recording ya kasa:', data.error);
        }
    } catch (err) {
        console.error('uploadLiveRecording error:', err);
    }
}

 async function notifyFollowersLive() {
    try {
        const idToken = firebase.auth().currentUser ? await firebase.auth().currentUser.getIdToken() : null;
        if (!idToken) return;
        const followsSnap = await db.collection('follows').where('following', '==', currentUser).get();       
        const fullName = localStorage.getItem('nexus_profile_cache')
            ? (JSON.parse(localStorage.getItem('nexus_profile_cache')).fullName || currentUser)
            : currentUser;

        followsSnap.forEach(doc => {
            const followerUsername = doc.data().follower;
            fetch(`${BACKEND_URL}/send-push`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                body: JSON.stringify({
                    username: followerUsername,
                    title: '🔴 Live yanzu',
                    body: `${fullName} yana Live yanzu — shiga ka gani!`,
                    data: { url: '/social.html?live=' + currentLiveSessionId }
                })
            }).catch(err => console.warn('Push ya kasa zuwa ' + followerUsername, err));
        });
    } catch (err) {
        console.error('notifyFollowersLive error:', err);
    }
}

function setupHostLiveListeners(liveId) {
    const liveRef = db.collection('nexus_live_sessions').doc(liveId);

    liveViewersUnsub = liveRef.collection('viewers').onSnapshot(
        snap => {
            console.log('[HOST] viewer count update:', snap.size);
            document.getElementById('liveViewerCount').textContent = snap.size;
        },
        err => {
            console.error('[HOST] viewers listener error:', err);
            alert('Viewer listener error: ' + err.message);
        }
    );

    liveChatUnsub = liveRef.collection('chat').orderBy('timestamp').onSnapshot(
        snap => {
            const feed = document.getElementById('liveChatFeed');
            feed.innerHTML = '';
            snap.forEach(doc => {
                const d = doc.data();
                const el = document.createElement('div');
                el.className = 'live-chat-msg';
                el.innerHTML = `<b>${nxEsc(d.author)}</b>${nxEsc(d.text)}`;
                feed.appendChild(el);
            });
            feed.scrollTop = feed.scrollHeight;
        },
        err => console.error('[HOST] chat listener error:', err)
    );
}

// ===== WATCH LIVE (masu kallo) =====
async function openWatchLive(liveId) {
    try {
        if (!liveId) {
            const activeSnap = await db.collection('nexus_live_sessions')
                .where('status', '==', 'live').get();
            if (activeSnap.empty) { alert('Babu wanda yake Live yanzu.'); return; }
            liveId = activeSnap.docs[0].id;
        }

        currentWatchingLiveId = liveId;
        const liveRef = db.collection('nexus_live_sessions').doc(liveId);
        const liveDoc = await liveRef.get();
        if (!liveDoc.exists) { alert('Wannan live ya kare.'); return; }
        const liveData = liveDoc.data();

        document.getElementById('watchLiveHostAvatar').src = liveData.hostAvatar;
        document.getElementById('watchLiveHostName').textContent = liveData.host;
        document.getElementById('watchLiveChatFeed').innerHTML = '';
        document.getElementById('watchLiveOverlay').classList.add('open');
        document.getElementById('instaFooter').classList.add('footer-hidden');
        document.body.style.overflow = 'hidden';

        await liveRef.collection('viewers').doc(currentUser).set({
            joinedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        console.log('[VIEWER] joined live as', currentUser, 'liveId:', liveId);

        watchViewersUnsub = liveRef.collection('viewers').onSnapshot(snap => {
            document.getElementById('watchLiveViewerCount').textContent = snap.size;
        });

        watchChatUnsub = liveRef.collection('chat').orderBy('timestamp').onSnapshot(snap => {
            const feed = document.getElementById('watchLiveChatFeed');
            feed.innerHTML = '';
            snap.forEach(doc => {
                const d = doc.data();
                const el = document.createElement('div');
                el.className = 'live-chat-msg';
                el.innerHTML = `<b>${nxEsc(d.author)}</b>${nxEsc(d.text)}`;
                feed.appendChild(el);
            });
            feed.scrollTop = feed.scrollHeight;
        });
    } catch (err) {
        console.error('openWatchLive error:', err);
        alert('Error: ' + err.message);
    }
            }

function closeWatchLive() {
    if (currentWatchingLiveId) {
        db.collection('nexus_live_sessions').doc(currentWatchingLiveId)
            .collection('viewers').doc(currentUser).delete().catch(() => {});
    }
    if (watchViewersUnsub) watchViewersUnsub();
    if (watchChatUnsub) watchChatUnsub();
    currentWatchingLiveId = null;
    document.getElementById('watchLiveOverlay').classList.remove('open');
    document.getElementById('instaFooter').classList.remove('footer-hidden');
    document.body.style.overflow = '';
}

function sendWatchLiveChat() {
    const input = document.getElementById('watchLiveChatInput');
    const msg = input.value.trim();
    if (!msg || !currentWatchingLiveId) return;
    db.collection('nexus_live_sessions').doc(currentWatchingLiveId)
        .collection('chat').add({
            author: currentUser,
            text: msg,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
    input.value = '';
}

function sendWatchLiveReaction() {
    if (navigator.vibrate) navigator.vibrate(15);
    }

function sendLiveChat() {
    const input = document.getElementById('liveChatInput');
    const msg = input.value.trim();
    if (!msg || !currentLiveSessionId) return;
    db.collection('nexus_live_sessions').doc(currentLiveSessionId)
        .collection('chat').add({
            author: currentUser,
            text: msg,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
    input.value = '';
}

function sendLiveReaction() {
    if (navigator.vibrate) navigator.vibrate(15);
}


// ============================================================
// NEXUS MENU — left drawer + account header (v3.0)
// ------------------------------------------------------------
// Everything lives in ONE closure (nothing here can collide with
// the globals of other page scripts). All clicks inside the menu go
// through ONE delegated handler (data-act="...").
//
// Header of the drawer:
//   - only a personal account  -> the profile header (cover, avatar,
//     name, verified / Get Verified, Posts · Followers · Friends),
//     fed by the same user document me.html uses
//   - also owns / administers pages, groups or channels -> a
//     swipeable strip of avatars: personal account first, then every
//     page, group and channel (creatorUsername == me, or
//     adminUsernames contains me). Tap an avatar to open it.
//   - the ACTIVE account (personal or a page) carries a small
//     pencil badge -> opens its edit mode.
//
// Active identity is stored in localStorage 'nx_active_identity'
// ({type:'page', id, name, avatar, owner}). While a page is active,
// new posts from the composer are published as that page.
//
// Performance: opening is a pure transform/opacity transition. All
// DOM for the drawer is built ahead of time (never on tap), the
// history entry is pushed after the first frames, page animations are
// paused while open, and there is no body scroll lock / footer hide.
// ============================================================
(function () {
    'use strict';

    var ID_KEY = 'nx_active_identity', LIST_KEY = 'nx_identity_list_v1', STAT_KEY = 'nx_menu_stats_v1';
    var DEF_COVER = 'https://images.unsplash.com/photo-1614850523296-d8c1af93d400?w=1200';
    var PEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
    var GOLD = '<svg class="nxm-gb" viewBox="0 0 24 24" fill="#fde08d"><path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.97-.81-4.08s-2.49-1.46-4.08-1.27c-.66-1.1-1.91-1.81-3.17-1.81s-2.51.71-3.17 1.81c-1.58-.19-3.07.16-4.08 1.27s-1.27 2.69-.81 4.08c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.97.81 4.08s2.49 1.46 4.08 1.27c.66 1.1 1.91 1.81 3.17 1.81s2.51-.71 3.17-1.81c1.58.19 3.07-.16 4.08-1.27s1.27-2.69.81-4.08c1.31-.67 2.19-1.91 2.19-3.34zm-11.71 4.25L6.85 12.5l1.44-1.44 2.25 2.25 5.27-5.27 1.44 1.44-6.71 6.77z"/></svg>';

    var root = null, isOpen = false, hasHist = false, pending = null, fallbackT = null, loadT = null;
    var list = [], loaded = false, loadSeq = 0, lastLoad = 0, headSig = '', toastT = null;
    var user = { fullName: '', photo: '', cover: '', verified: false, followers: 0, friends: 0, posts: 0 };
    var touch = null, closing = false, spAll = false, spQ = '';

    function $(id) { return document.getElementById(id); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function me() {
        try { return (typeof currentUser !== 'undefined' && currentUser) || localStorage.getItem('nexus_user_session') || ''; } catch (e) { return ''; }
    }
    function num(n) { n = Number(n) || 0; try { return n.toLocaleString(); } catch (e) { return String(n); } }
    function thumb(u) { try { return window.npThumbUrl ? window.npThumbUrl(u) : u; } catch (e) { return u; } }
    function userName() { return user.fullName || me() || ''; }

    function cachedUser() {
        var o = { fullName: '', photo: '', cover: '', verified: false, followers: 0, friends: 0, posts: 0 };
        try {
            var c = JSON.parse(localStorage.getItem('nexus_profile_cache') || '{}');
            o.fullName = c.fullName || ''; o.photo = c.userProfilePic || localStorage.getItem('userProfilePic') || '';
            o.cover = localStorage.getItem('userCover') || '';
            var s = JSON.parse(localStorage.getItem(STAT_KEY) || '{}');
            if (s && s.u === me()) { o.followers = s.f || 0; o.friends = s.r || 0; o.posts = s.p || 0; o.verified = !!s.v; }
        } catch (e) {}
        return o;
    }
    function saveStats() {
        try { localStorage.setItem(STAT_KEY, JSON.stringify({ u: me(), f: user.followers, r: user.friends, p: user.posts, v: user.verified ? 1 : 0, t: Date.now() })); } catch (e) {}
    }

    // ---------- identity ----------
    function getActive() {
        try {
            var o = JSON.parse(localStorage.getItem(ID_KEY) || 'null');
            if (o && o.type === 'page' && o.id && o.owner && o.owner === me()) return o;
        } catch (e) {}
        return null;
    }
    function setActive(o, silent) {
        try {
            if (o) localStorage.setItem(ID_KEY, JSON.stringify({ type: o.type, id: o.id, name: o.name, avatar: o.avatar || '', owner: me() }));
            else localStorage.removeItem(ID_KEY);
        } catch (e) {}
        applyHeader(); renderHead(); updateComposer();
        if (!silent) { try { window.dispatchEvent(new CustomEvent('nexus:identitychange', { detail: getActive() })); } catch (e) {} }
    }

    // ---------- small helpers ----------
    // The platform avatar (.nx-av): gold crescent + dark circle; photo when there is one, plain dark circle when not.
    var AV_BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23262626'/%3E%3C/svg%3E";
    window.nxmAvFail = function (img) {
        if (img.dataset.orig && !img.dataset.retry) { img.dataset.retry = '1'; img.src = img.dataset.orig; return; }
        img.onerror = null; img.src = AV_BLANK;
    };
    function av(url, size) {
        size = Number(size) || 48;
        var style = size === 48 ? '' : ' style="--nx-av:' + size + 'px"';
        return '<div class="nx-av"' + style + '><img src="' + (url ? esc(thumb(url)) : AV_BLANK) + '" alt="" decoding="async"' + (url ? ' data-orig="' + esc(url) + '" onerror="nxmAvFail(this)"' : '') + '></div>';
    }
    function toast(msg) {
        var t = document.getElementById('nxmToastG');
        if (!t) { t = document.createElement('div'); t.id = 'nxmToastG'; t.className = 'nxm-toast'; document.body.appendChild(t); }
        t.textContent = msg; void t.offsetWidth; t.classList.add('show');
        clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2300);
    }
    function go(url) {
        try { if (window.NexusRouter && NexusRouter.navigateTo) { NexusRouter.navigateTo(url); return; } } catch (e) {}
        window.location.href = url;
    }

    // ---------- top bar avatar ----------
    function applyHeader() {
        var h = document.querySelector('.header-avatar-placeholder'); if (!h) return;
        var a = getActive();
        var photo = a ? a.avatar : (user.photo || localStorage.getItem('userProfilePic') || '');
         h.classList.toggle('is-brand', !photo || photo === window.NX_AV_BRAND);
        var name = a ? a.name : userName();
        if (photo) h.innerHTML = '<img src="' + esc(photo) + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">';
                else { h.innerHTML = '<img src="' + window.NX_AV_BRAND + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">'; }
    }

    // ---------- composer: "Posting as" ----------
    function updateComposer() {
        var ta = $('postText'); if (!ta) return;
        var el = $('nxPostAs'), a = getActive();
        if (!a) { if (el) el.remove(); return; }
        if (!el) { el = document.createElement('div'); el.id = 'nxPostAs'; el.className = 'nx-post-as'; ta.parentNode.insertBefore(el, ta); }
        el.innerHTML = 'Posting as <b>' + esc(a.name) + '</b>';
    }

    // ---------- data: everything this person owns or administers ----------
    function load(force) {
        var u = me(); if (!u || typeof db === 'undefined') return Promise.resolve();
        if (!force && loaded && Date.now() - lastLoad < 60000) return Promise.resolve();
        var seq = ++loadSeq;
        var kinds = [['pages', 'page'], ['groups', 'group'], ['channels', 'channel']], ok = true, out = [];
        return Promise.all(kinds.map(function (k) {
            var seen = {};
            var qs = [
                db.collection(k[0]).where('creatorUsername', '==', u).limit(50),
                db.collection(k[0]).where('adminUsernames', 'array-contains', u).limit(50)
            ];
            return Promise.all(qs.map(function (q) { return q.get().catch(function () { ok = false; return null; }); })).then(function (rs) {
                rs.forEach(function (s) {
                    if (!s) return;
                    s.forEach(function (d) {
                        if (seen[d.id]) return; seen[d.id] = 1;
                        var x = d.data() || {};
                        out.push({ type: k[1], id: d.id, name: x.name || d.id, avatar: x.avatarUrl || '', role: x.creatorUsername === u ? 'Owner' : 'Admin' });
                    });
                });
            });
        })).then(function () {
            if (seq !== loadSeq) return;
            if (!ok && loaded) return; // keep what we already show when a query failed
            var order = { page: 0, group: 1, channel: 2 };
            out.sort(function (a, b) { return (order[a.type] - order[b.type]) || String(a.name).localeCompare(String(b.name)); });
            list = out; loaded = true; lastLoad = Date.now();
            try { localStorage.setItem(LIST_KEY, JSON.stringify({ u: u, l: out })); } catch (e) {}
            // The page the person was using is gone (deleted, or they are no longer an admin).
            var a = getActive();
            if (a && ok && !out.some(function (p) { return p.type === 'page' && p.id === a.id; })) { setActive(null, false); toast('You no longer manage ' + a.name); return; }
            renderHead();
        });
    }
    // number of posts (same source as the profile: posts.username == me)
    function refreshPosts() {
        var u = me(); if (!u || typeof db === 'undefined') return;
        try {
            var s = JSON.parse(localStorage.getItem(STAT_KEY) || '{}');
            if (s && s.u === u && s.pt && Date.now() - s.pt < 20 * 60 * 1000) return;
            var q = db.collection('posts').where('username', '==', u);
            var p = (typeof q.count === 'function') ? q.count().get().then(function (r) { return r.data().count; }) : q.get().then(function (r) { return r.size; });
            p.then(function (n) {
                user.posts = n; saveStats();
                try { var o = JSON.parse(localStorage.getItem(STAT_KEY) || '{}'); o.pt = Date.now(); localStorage.setItem(STAT_KEY, JSON.stringify(o)); } catch (e) {}
                renderHead();
            }).catch(function () {});
        } catch (e) {}
    }

    // ---------- header render (built ahead of time, never on tap) ----------
    function stat(n, label) { return '<div class="nxm-st"><b>' + num(n) + '</b><span>' + label + '</span></div>'; }
    function kindLabel(t) { return t === 'page' ? 'Page' : t === 'group' ? 'Group' : 'Channel'; }
    function renderHead() {
        var h = $('nxmHead'); if (!h) return;
        var a = getActive(), name = userName();
        renderSpaces();
        var sig = JSON.stringify([list, a && a.id, user]);
        if (sig === headSig) return; headSig = sig;
        var strip = h.querySelector('.nxm-strip'), keep = strip ? strip.scrollLeft : 0;
        var html = '';
        if (!list.length) {
            html = '<div class="nxm-ph" data-act="profile">' +
                '<div class="nxm-cov"><img src="' + esc(user.cover || DEF_COVER) + '" alt="" decoding="async"></div>' +
                '<div class="nxm-ph-row"><div class="nxm-pav">' + av(user.photo, 72) +
                '<button class="nxm-pen" data-act="edit" aria-label="Edit profile">' + PEN + '</button></div>' +
                '<div class="nxm-ph-t"><div class="nxm-ph-n"><h1 class="nxm-name">' + esc(name) + '</h1>' + GOLD +
                (user.verified ? '' : '<span class="nxm-gv" data-act="gv">Get Verified</span>') + '</div>' +
                '<div class="nxm-stats">' + stat(user.posts, 'Posts') + stat(user.followers, 'Followers') + stat(user.friends, 'Friends') + '</div></div></div></div>';
        } else {
            var items = [{ type: 'user', id: '', name: name, avatar: user.photo, on: !a }].concat(list.map(function (p) {
                return { type: p.type, id: p.id, name: p.name, avatar: p.avatar, on: p.type === 'page' && !!a && a.id === p.id };
            }));
            html = '<div class="nxm-strip" id="nxmStrip">' + items.map(function (p) {
                return '<div class="nxm-ac' + (p.on ? ' on' : '') + '" data-act="acc" data-type="' + p.type + '" data-id="' + esc(p.id) + '">' +
                    '<div class="nxm-ac-r">' + av(p.avatar, 54) +
                    (p.on ? '<button class="nxm-pen" data-act="edit" aria-label="Edit">' + PEN + '</button>' : '') + '</div>' +
                    '<div class="nxm-ac-n">' + esc(p.name) + '</div><div class="nxm-ac-k">' + (p.type === 'user' ? 'You' : kindLabel(p.type)) + '</div></div>';
            }).join('') + '</div>';
        }
        h.innerHTML = html;
        strip = h.querySelector('.nxm-strip');
        if (strip) {
            strip.scrollLeft = keep;
            strip.addEventListener('scroll', function () { stripMask(strip); }, { passive: true });
            requestAnimationFrame(function () { stripMask(strip); });
        }
    }
    function stripMask(s) {
        var more = s.scrollWidth > s.clientWidth + 2;
        var atEnd = s.scrollLeft + s.clientWidth >= s.scrollWidth - 8;
        s.classList.toggle('more', more);
        s.classList.toggle('mid', more && s.scrollLeft > 8 && !atEnd);
        s.classList.toggle('end', more && s.scrollLeft > 8 && atEnd);
    }

    // "Your spaces": every page, group and channel this person manages (only shown when there is at least one)
    function renderSpaces() {
        var wrap = $('nxmSpacesWrap'); if (!wrap) return;
        if (!list.length) { wrap.hidden = true; return; }
        wrap.hidden = false;
        var a = getActive(), q = spQ.trim().toLowerCase(), limit = 5;
        var rows = q ? list.filter(function (p) { return String(p.name).toLowerCase().indexOf(q) > -1; }) : list;
        var shown = (spAll || q) ? rows : rows.slice(0, limit);
        var h = shown.map(function (p) {
            var on = p.type === 'page' && !!a && a.id === p.id;
            return '<div class="nxm-r nxm-sp" data-act="acc" data-type="' + p.type + '" data-id="' + esc(p.id) + '">' +
                av(p.avatar, 20) + '<span class="nxm-t">' + esc(p.name) + '</span>' + (on ? '<span class="nxm-ring"></span>' : '') + '</div>';
        }).join('');
        if (!rows.length) h = '<div class="nxm-empty">No results</div>';
        $('nxmSpaces').innerHTML = h;
        var more = $('nxmMore');
        more.hidden = !!q || rows.length <= limit;
        more.textContent = spAll ? 'Show less' : 'Show more';
    }
    function spaceSearch(on) {
        $('nxmSh').hidden = on; $('nxmSsb').hidden = !on;
        var i = $('nxmSpQ'); i.value = ''; spQ = '';
        if (on) setTimeout(function () { i.focus(); }, 30);
        renderSpaces();
    }

    // ---------- open / close (phone Back closes only the menu) ----------
    function showUI() {
        root.classList.add('open'); root.setAttribute('aria-hidden', 'false'); isOpen = true;
        // Dakatar da animations na feed (class a <html>) yana tilasta browser ya sake lissafin style na DUKKAN feed.
        // Idan aka yi shi a lokacin danna, yana jinkirta firam na farko — don haka sai bayan slide ya kare.
        clearTimeout(root.__pauseT);
        root.__pauseT = setTimeout(function () { if (isOpen) document.documentElement.classList.add('nxm-open'); }, 300);
    }
    function hideUI() {
        if (!root) return;
        root.classList.remove('open', 'drag'); root.setAttribute('aria-hidden', 'true');
        isOpen = false; closing = false;
        clearTimeout(root.__pauseT);
        document.documentElement.classList.remove('nxm-open');
        var dr = $('nxmDr'); if (dr) dr.style.transform = '';
        var ssb = $('nxmSsb'); if (ssb && !ssb.hidden) spaceSearch(false);
        closeSheet();
    }
    function runPending() { var fn = pending; pending = null; if (fn) setTimeout(fn, 0); }
    function open() {
        if (!root) root = $('nxMenu'); if (!root || isOpen) return;
        showUI();
        var sc = $('nxmScroll'); if (sc) sc.scrollTop = 0;
        // Anything that is not the slide itself waits until the first frames are painted.
        requestAnimationFrame(function () { requestAnimationFrame(function () {
            if (!isOpen || hasHist) return;
            try { history.pushState({ nexusRoute: 'social.html', nxMenu: 1 }, '', location.href); hasHist = true; } catch (e) { hasHist = false; }
        }); });
        clearTimeout(loadT); loadT = setTimeout(function () { load(); refreshPosts(); }, 380);
    }
    function close(after) {
        if (closing) { if (typeof after === 'function') pending = after; return; }
        pending = typeof after === 'function' ? after : null;
        if (!isOpen) { runPending(); return; }
        closing = true;
        if (hasHist) {
            try { history.back(); } catch (e) { hasHist = false; hideUI(); runPending(); return; }
            clearTimeout(fallbackT);
            fallbackT = setTimeout(function () { if (isOpen) { hasHist = false; hideUI(); runPending(); } }, 500);
            // start the slide-out right away, do not wait for the popstate
            root.classList.remove('open');
        } else { hideUI(); runPending(); }
    }
    function onPop(e) {
        if (!isOpen) return;
        e.stopImmediatePropagation();
        clearTimeout(fallbackT);
        hasHist = false; hideUI(); runPending();
    }
    function toggle() { if (isOpen) close(); else open(); }

    // ---------- report a problem ----------
    function closeSheet() { var w = $('nxmShw'); if (w) w.classList.remove('open'); }
    function reportSheet() {
        $('nxmSheet').innerHTML = '<div class="nxm-grab"></div><div class="nxm-sh-t">Report a problem</div>' +
            '<div class="nxm-sh-m">Tell us what went wrong and we will look into it.</div>' +
            '<textarea id="nxmRep" maxlength="1000" placeholder="Describe the problem"></textarea>' +
            '<div class="nxm-btns"><button class="nxm-btn" data-act="sheetClose">Cancel</button><button class="nxm-btn pri" id="nxmRepSend" data-act="sendReport">Send</button></div>';
        $('nxmShw').classList.add('open');
    }
    function sendReport() {
        var ta = $('nxmRep'), txt = ta ? ta.value.trim() : ''; if (!txt) { toast('Please describe the problem'); return; }
        var btn = $('nxmRepSend'); if (btn) btn.disabled = true;
        var a = getActive();
        db.collection('reports').add({
            type: 'problem', message: txt, reporterUsername: me() || null,
            identity: a ? { type: a.type, id: a.id } : null,
            page: location.pathname.split('/').pop(), userAgent: String(navigator.userAgent || '').slice(0, 200),
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        }).then(function () { closeSheet(); toast('Thanks, your report was sent'); })
          .catch(function () { if (btn) btn.disabled = false; toast('Could not send. Try again'); });
    }

    // ---------- invite ----------
    function invite() {
        var url = location.origin + location.pathname.replace(/[^\/]*$/, '');
        var text = 'Join me on Oryzon';
        if (navigator.share) { navigator.share({ title: 'Oryzon', text: text, url: url }).catch(function () {}); return; }
        try { navigator.clipboard.writeText(url).then(function () { toast('Invite link copied'); }, function () { toast(url); }); } catch (e) { toast(url); }
    }

    // ---------- click handling ----------
    function onClick(e) {
        var el = e.target.closest ? e.target.closest('[data-act]') : null;
        if (!el || !root.contains(el)) return;
        var act = el.getAttribute('data-act');
        switch (act) {
            case 'close': close(); break;
            case 'profile': close(function () { go('me.html'); }); break;
            case 'gv': e.stopPropagation(); close(function () { if (typeof window.openPageOverlay === 'function') window.openPageOverlay('get-verified.html'); }); break;
            case 'edit': {
                e.stopPropagation();
                var ac = getActive();
                close(function () { go(ac ? 'pages.html?page=' + encodeURIComponent(ac.id) + '&edit=1' : 'me.html?edit=1'); });
                break;
            }
            case 'acc': {
                var type = el.getAttribute('data-type'), id = el.getAttribute('data-id');
                if (type === 'user') { if (getActive()) setActive(null); close(function () { go('me.html'); }); break; }
                var p = list.filter(function (x) { return x.type === type && x.id === id; })[0]; if (!p) break;
                if (type === 'page') { setActive(p); close(function () { go('pages.html?page=' + encodeURIComponent(id)); }); }
                else if (type === 'group') close(function () { go('group.html?group=' + encodeURIComponent(id)); });
                else close(function () { go('channels.html?channel=' + encodeURIComponent(id)); });
                break;
            }
            case 'spSearch': spaceSearch(true); break;
            case 'spSearchOff': spaceSearch(false); break;
            case 'more': spAll = !spAll; renderSpaces(); break;
            case 'invite': invite(); break;
            case 'ovl': { var ou = el.getAttribute('data-url'); if (ou === 'settings.html' && typeof NexusSettings !== 'undefined') { NexusSettings.open(); break; } close(function () { if (typeof window.openPageOverlay === 'function') window.openPageOverlay(ou); }); break; }            
            case 'report': reportSheet(); break;
            case 'sheetClose': closeSheet(); break;
            case 'sendReport': sendReport(); break;
        }
    }

    // swipe the drawer to the left to close it (the avatar strip keeps its own horizontal swipe)
    function onTouchStart(e) {
        var t = e.touches && e.touches[0]; if (!t) return;
        touch = { x: t.clientX, y: t.clientY, strip: !!(e.target.closest && e.target.closest('.nxm-strip')), done: false };
    }
    function onTouchMove(e) {
        if (!touch || touch.strip || touch.done) return;
        var t = e.touches && e.touches[0]; if (!t) return;
        var dx = t.clientX - touch.x, dy = t.clientY - touch.y;
        if (dx < -64 && Math.abs(dx) > Math.abs(dy) * 1.6) { touch.done = true; close(); }
    }
    function onTouchEnd() { touch = null; }

    // ---------- lifecycle ----------
    function init() {
        root = $('nxMenu'); if (!root) return;
        var c = cachedUser();
        user.fullName = user.fullName || c.fullName; user.photo = user.photo || c.photo; user.cover = user.cover || c.cover;
        user.followers = user.followers || c.followers; user.friends = user.friends || c.friends; user.posts = user.posts || c.posts; user.verified = user.verified || c.verified;
        if (!root.__nxm) {
            root.__nxm = true;
            root.addEventListener('click', onClick);
            var qi = $('nxmSpQ'); if (qi) qi.addEventListener('input', function () { spQ = this.value; renderSpaces(); });
            var dr = $('nxmDr');
            if (dr) {
                dr.addEventListener('touchstart', onTouchStart, { passive: true });
                dr.addEventListener('touchmove', onTouchMove, { passive: true });
                dr.addEventListener('touchend', onTouchEnd, { passive: true });
                dr.addEventListener('touchcancel', onTouchEnd, { passive: true });
            }
        }
        window.removeEventListener('popstate', onPop, true);
        window.addEventListener('popstate', onPop, true);
        isOpen = false; closing = false; hasHist = false; loaded = false; lastLoad = 0; headSig = '';
        // show what we already know (cache) immediately, decide strip vs profile from the cached list
        try {
            var cl = JSON.parse(localStorage.getItem(LIST_KEY) || 'null');
            if (cl && cl.u === me() && Array.isArray(cl.l)) { list = cl.l; loaded = true; } else { list = []; }
        } catch (e) { list = []; }
        applyHeader(); updateComposer(); renderHead();
        load(true);
    }
    function destroy() {
        window.removeEventListener('popstate', onPop, true);
        clearTimeout(fallbackT); clearTimeout(loadT);
        if (isOpen) hideUI();
        isOpen = false; hasHist = false; pending = null;
    }
    function setUser(d) {
        d = d || {};
        if (d.fullName) user.fullName = d.fullName;
        if (d.photo) user.photo = d.photo;
        if (d.cover) user.cover = d.cover;
        if (typeof d.verified === 'boolean') user.verified = d.verified;
        if (d.followers != null) user.followers = d.followers;
        if (d.friends != null) user.friends = d.friends;
        saveStats(); applyHeader(); renderHead();
    }

    // The router asks NexusOverlay.isOpen() before handling a popstate.
    (function () {
        var NO = window.NexusOverlay = window.NexusOverlay || {};
        if (NO.__nxmWrapped) return; NO.__nxmWrapped = true;
        var prev = NO.isOpen;
        NO.isOpen = function () { if (isOpen) return true; return typeof prev === 'function' ? prev.apply(NO, arguments) : false; };
    })();

    window.NexusMenu = { init: init, destroy: destroy, open: open, close: close, toggle: toggle, setUser: setUser, getActive: getActive, applyHeader: applyHeader, updateComposer: updateComposer };
    window.nxGetActiveIdentity = getActive;
})();

/* ============================================================
   FEED — PHASE 0 FIXES (feed engine)
   5 infinite scroll (no more stop at 12)   7 keyed DOM reconcile
   (no flicker, scroll + videos stay)       9 For You / Following /
   Latest tabs with ranking                  + ?post=ID permalink
   ============================================================ */
const nxState = {
    posts: new Map(), tab: 'foryou', end: false, loading: false, renderQueued: false, serverSeen: false,
    hidden: new Set(), following: new Set(), page: 0, io: null, algoAt: 0,
    mine: { g: new Set(), p: new Set(), c: new Set() },   // groups I joined / pages I follow / channels I subscribed to
    off:  { g: new Set(), p: new Set(), c: new Set() }    // ...of those, the ones I switched OFF ("Hide from my feed")
};
// ---- communities in the feed ----------------------------------------------------------------
// Posts of a group / page / channel live in the same `posts` collection as everyone's posts.
// Rule 1: a PRIVATE group's post is shown only to members (and its author). Public groups, pages and channels are open.
//         (a group post with no `groupPrivacy` yet counts as private until the backfill script has run)
// Rule 2: posts from the groups I joined, pages I follow and channels I subscribed to rank like posts of people I follow.
// Rule 3: each of them can be switched off / on any time (field `hideFromFeed` on users/{me}/myGroups|myPages|mySubscriptions/{id}).
//         Default = shown. A switched-off community never appears in my feed.
// Cached copy (localStorage) so nothing flashes while Firestore is still starting. Written by nxLoadMine() and by the
// "Hide from my feed" switches in group / page / channel.
function nxCommKey() { return 'nx_feed_comm_' + currentUser; }
function nxLoadCommCache() {
    nxState.commCached = true;
    try {
        const o = JSON.parse(localStorage.getItem(nxCommKey()) || 'null'); if (!o) return;
        nxState.mine = { g: new Set(o.mg || []), p: new Set(o.mp || []), c: new Set(o.mc || []) };
        nxState.off  = { g: new Set(o.og || []), p: new Set(o.op || []), c: new Set(o.oc || []) };
        if (o.full === 1) nxState.commReady = true;   // a complete copy saved after a confirmed server read
    } catch (e) { /* ignore */ }
}
function nxCanSee(p) {
    if (!p) return false;
    if (!nxState.commCached && typeof currentUser !== 'undefined' && currentUser) nxLoadCommCache();
    // Until we know which communities the user switched off (confirmed copy or fresh server read), their posts are held back,
    // so a hidden group / page / channel never flashes on screen. Everyone else's posts show immediately.
    if ((p.groupId || p.pageId || p.channelId) && !nxState.commReady) return false;
    if ((p.groupId && nxState.off.g.has(p.groupId)) || (p.pageId && nxState.off.p.has(p.pageId)) || (p.channelId && nxState.off.c.has(p.channelId))) return false;
    if (!p.groupId) return true;
    if (nxState.mine.g.has(p.groupId)) return true;
    if (p.username && p.username === currentUser) return true;
    return p.groupPrivacy === 'public';
}
function nxIsMine(p) {
    if (!nxState.commCached && typeof currentUser !== 'undefined' && currentUser) nxLoadCommCache();
    return !!(p && ((p.groupId && nxState.mine.g.has(p.groupId)) || (p.pageId && nxState.mine.p.has(p.pageId)) || (p.channelId && nxState.mine.c.has(p.channelId))));
}
async function nxLoadMine(attempt) {
    attempt = attempt || 0;
    try {
        if (typeof db === 'undefined' || !currentUser) return;
        if (!nxState.commCached) nxLoadCommCache();
        const u = db.collection('users').doc(currentUser);
        const r = await Promise.all(['myGroups', 'myPages', 'mySubscriptions'].map(function (n) { return u.collection(n).get().catch(function () { return null; }); }));
        // A read that failed, or that came only from the (possibly empty) local cache while the network is slow, must never wipe
        // what we already know: keep the previous value for that kind and try again shortly.
        const usable = function (x) { return !!x && (!x.metadata || !x.metadata.fromCache || x.docs.length > 0); };
        const fresh = function (x) { return !!x && (!x.metadata || !x.metadata.fromCache); };
        const ids = function (x, off) { return new Set(x.docs.filter(function (d) { return off ? !!(d.data() || {}).hideFromFeed : true; }).map(function (d) { return d.id; })); };
        const keys = ['g', 'p', 'c'];
        keys.forEach(function (k, n) {
            if (!usable(r[n])) return;
            nxState.mine[k] = ids(r[n]);
            nxState.off[k] = ids(r[n], 1);
        });
        nxState.commCached = true;
        const allFresh = r.every(fresh);
        if (allFresh) {
            nxState.commReady = true;
            try { localStorage.setItem(nxCommKey(), JSON.stringify({ mg: [...nxState.mine.g], mp: [...nxState.mine.p], mc: [...nxState.mine.c], full: 1, og: [...nxState.off.g], op: [...nxState.off.p], oc: [...nxState.off.c] })); } catch (e) { /* ignore */ }
        }
        nxScheduleRender();
        if (!allFresh && attempt < 4) setTimeout(function () { nxLoadMine(attempt + 1); }, [4000, 12000, 30000, 60000][attempt]);
    } catch (e) { console.warn('communities load failed:', e); }
}
nxState.tab = 'foryou';   // one ranked feed, like Instagram's default (no tab buttons)
try { JSON.parse(localStorage.getItem('nx_hidden_posts') || '[]').forEach(function (i) { nxState.hidden.add(i); }); } catch (e) { /* ignore */ }

function nxFeedEl() { return document.querySelector('.feed-container'); }
function nxN(v) { return Number(v) || 0; }
function nxLikesOf(p) { return nxN(p.likesCount != null ? p.likesCount : p.likes); }
function nxCommentsOf(p) { return nxN(p.commentsCount != null ? p.commentsCount : (p.commentCount != null ? p.commentCount : p.comments)); }
function nxCssId(id) { return (window.CSS && CSS.escape) ? CSS.escape(id) : id; }

// ---------- store + ranking ----------
function nxScore(p) {
    const ageH = Math.max(0, (Date.now() - nxTimeMs(p.timestamp)) / 3.6e6);
    let s = (1 + nxLikesOf(p) + 2 * nxCommentsOf(p)) / Math.pow(ageH + 2, 1.35);
    if (nxState.following.has(p.username) || nxIsMine(p)) s *= 1.6;
    if (p.boosted) s *= 1.15;
    if (p.mediaUrl || (p.mediaUrls && p.mediaUrls.length)) s *= 1.08;
    if (p.isVerified) s *= 1.04;
    if (p.username === currentUser) s *= 0.85;
    return s;
}
function nxPut(id, data, fromServer, page) {
    const prev = nxState.posts.get(id);
    if (prev && prev.__fromServer && !fromServer) return;                 // stale cache never overwrites fresher data
    const p = Object.assign({}, data, { id: id });
    p.__fromServer = !!fromServer;
    p.__page = prev ? prev.__page : (page || 0);
    p.__rank = prev && prev.__rank != null ? prev.__rank : nxScore(p);   // rank is fixed once → posts don't jump while you read
    nxState.posts.set(id, p);
}
let nxMutedPosts = new Set();
function nxMutedRefresh() {      // "Mute → Posts" from a profile (me.js keeps this cache in sync)
    try { nxMutedPosts = new Set(JSON.parse(localStorage.getItem('nx_muted_posts_' + currentUser) || '[]')); } catch (e) { nxMutedPosts = new Set(); }
}
function nxVisible() {
    const me = currentUser;
    nxMutedRefresh();
    let list = Array.from(nxState.posts.values()).filter(function (p) { return p && p.id && !nxState.hidden.has(p.id) && (!nxMutedPosts.size || p.username === me || !nxMutedPosts.has(p.username)) && nxCanSee(p); });
    if (nxState.tab === 'following') list = list.filter(function (p) { return p.username === me || nxState.following.has(p.username) || nxIsMine(p); });
    if (nxState.tab === 'favourites') list = list.filter(function (p) { return nxState.favAuthors.has(p.username); });
    if (nxState.tab === 'foryou') {
        // 0 = posts published AFTER the algorithm ran (new posts show first), 1 = algorithm order, 2 = everything else (older pages)
        const grp = function (p) {
            if (p.__algo != null) return 1;
            if (nxState.algoAt && nxTimeMs(p.timestamp) > nxState.algoAt) return 0;
            return 2;
        };
        list.sort(function (a, b) {
            const ga = grp(a), gb = grp(b);
            if (ga !== gb) return ga - gb;
            if (ga === 0) return nxTimeMs(b.timestamp) - nxTimeMs(a.timestamp);
            if (ga === 1) return (a.__algo - nxPrefBoost(a)) - (b.__algo - nxPrefBoost(b));   // Tune your feed: slider + topics move posts up
            return (a.__page - b.__page) || (b.__rank - a.__rank);
        });
    }
    else list.sort(function (a, b) { return nxTimeMs(b.timestamp) - nxTimeMs(a.timestamp); });
    return list;
}
function nxSig(p) {   // things that change how a card LOOKS (counts are patched in place, never re-render the card)
    return JSON.stringify([p.content || p.text || p.caption || p.body, p.mediaUrl, p.mediaType, p.mediaUrls, p.locked, p.lockedTitle,
        p.lockedSubtitle, p.unlockAt ? nxTimeMs(p.unlockAt) : 0, p.boosted, p.repostOf, p.repostSnapshot, p.userProfilePic, p.fullName,
        p.isVerified, p.location, p.translatable, p.commentsDisabled, p.username, p.pageId, p.pinned]);
}

// ---------- keyed reconcile ----------
function nxReconcile(container, items) {
    const existing = new Map();
    Array.from(container.children).forEach(function (ch) {
        if (ch.classList.contains('post-card')) existing.set(ch.dataset.postId, ch); else ch.remove();
    });
    let prev = null;
    items.forEach(function (it) {
        let el = existing.get(it.id); existing.delete(it.id);
        if (!el || el.__nxSig !== it.sig) {
            const tmp = document.createElement('div');
            tmp.innerHTML = it.html().trim();
            const n = tmp.firstElementChild;
            if (!n) return;
            n.__nxSig = it.sig;
            if (el && el.parentNode === container) container.replaceChild(n, el);
            el = n;
        }
        const want = prev ? prev.nextElementSibling : container.firstElementChild;
        if (want !== el) container.insertBefore(el, want);
        prev = el;
    });
    existing.forEach(function (el) { el.remove(); });
}
function nxPatchCounts(el, p) {
    if (!(el.__nxLikeTs && Date.now() - el.__nxLikeTs < 6000)) {
        const sp = el.querySelector('.post-capsule[data-nx="like"] span');
        if (sp) sp.textContent = nxLikesOf(p);
    }
    const cc = el.querySelector('[id^="comment-count-"]');
    if (cc) cc.textContent = nxCommentsOf(p);
}
function nxFeedRender() {
    nxState.renderQueued = false;
    const c = nxFeedEl(); if (!c || typeof generatePostHTML !== 'function') return;
    const list = nxVisible();
    nxReconcile(c, list.map(function (p) {
        return { id: p.id, sig: nxSig(p), html: function () { return generatePostHTML(Object.assign({}, p, { pinned: false })); } };
    }));
    list.forEach(function (p) {
        const el = c.querySelector('.post-card[data-post-id="' + nxCssId(p.id) + '"]');
        if (el) nxPatchCounts(el, p);
    });
    if (!list.length && nxState.serverSeen) {
        const d = document.createElement('div'); d.className = 'nx-feed-empty';
        d.textContent = nxEmptyText();
        c.appendChild(d);
    }
    try {
        if (nxState.tab === 'foryou' && list.length) {
            localStorage.setItem('nexus_feed_cache_html', Array.from(c.children).slice(0, FEED_PAGE_SIZE).map(function (x) { return x.outerHTML; }).join(''));
        }
    } catch (e) { /* storage full */ }
    postCard_hydrate(c);
    try { if (window.NexusAlgorithm && NexusAlgorithm.trackCards) NexusAlgorithm.trackCards(c); } catch (e) { /* optional */ }
    try { nxPrefetchProfiles(c); } catch (e) { /* optional */ }
    window.postCard_observeVideos && window.postCard_observeVideos();
    setTimeout(function () { window.postCard_handleVideoPriority && window.postCard_handleVideoPriority(); }, 300);
    nxUpdateFoot();
    nxMaybeMore();
}
function nxScheduleRender() {
    if (nxState.renderQueued) return;
    nxState.renderQueued = true;
    requestAnimationFrame(nxFeedRender);
}

// ---------- tabs + footer marker ----------
function nxEnsureUI() {
    const c = nxFeedEl(); if (!c || document.getElementById('nxFeedFoot')) return;
    if (!document.getElementById('nx-feedui-style')) {
        const st = document.createElement('style'); st.id = 'nx-feedui-style';
        st.textContent = [
            '#nxFeedTabs{display:flex;align-items:center;gap:8px;padding:10px 12px 6px}',
            '#nxFeedTabs .nx-tab{background:#12151b;border:1px solid #30363d;color:#8a8b92;border-radius:20px;padding:7px 14px;font:600 13px Inter,sans-serif;cursor:pointer}',
            '#nxFeedTabs .nx-tab.on{background:#fff;color:#000;border-color:#fff}',
            '#nxFeedFoot{text-align:center;color:#7d8590;font:500 13px Inter,sans-serif;padding:22px 0 90px}',
            '.nx-feed-empty{text-align:center;color:#8a8b92;padding:40px 20px;font:500 14px Inter,sans-serif}'
        ].join('\n');
        document.head.appendChild(st);
    }

    const foot = document.createElement('div'); foot.id = 'nxFeedFoot'; foot.innerHTML = '<span></span><div id="nxSentinel" style="height:1px"></div>';
    c.parentNode.insertBefore(foot, c.nextSibling);
    nxPaintTabs();
    if ('IntersectionObserver' in window) {
        nxState.io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) nxLoadMore(); }, { rootMargin: '900px 0px' });
        nxState.io.observe(document.getElementById('nxSentinel'));
    }
}
function nxPaintTabs() {
    document.querySelectorAll('#nxFeedTabs .nx-tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === nxState.tab); });
}
function nxUpdateFoot() {
    const f = document.getElementById('nxFeedFoot'); if (!f) return;
    const sp = f.querySelector('span'); if (!sp) return;
    if (nxState.loading) sp.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>';
    else if (nxState.end && nxState.posts.size > 0) sp.innerHTML = '<i class="fa-solid fa-circle-check"></i> You\u2019re all caught up';
    else sp.textContent = '';
}

// ---------- ingest + infinite scroll ----------
function nxIngestSnapshot(snapshot) {
    const fromServer = !snapshot.metadata.fromCache;
    if (fromServer) nxState.serverSeen = true;
    snapshot.docChanges().forEach(function (ch) {
        if (ch.type === 'removed') { nxState.posts.delete(ch.doc.id); return; }
        nxPut(ch.doc.id, ch.doc.data(), fromServer, 0);
    });
}
async function nxLoadMore() {
    if (nxState.loading || nxState.end || !lastVisibleDoc || typeof db === 'undefined') return;
    nxState.loading = true; nxUpdateFoot();
    try {
        let snap;
        try { snap = await db.collection('posts').where('authorPrivate', '==', false).orderBy('timestamp', 'desc').startAfter(lastVisibleDoc).limit(FEED_PAGE_SIZE).get(); }
        catch (e) { snap = await db.collection('posts').orderBy('timestamp', 'desc').startAfter(lastVisibleDoc).limit(FEED_PAGE_SIZE).get(); }
        if (snap.empty) nxState.end = true;
        else {
            nxState.page += 1;
            snap.docs.forEach(function (d) { nxPut(d.id, d.data(), true, nxState.page); });
            lastVisibleDoc = snap.docs[snap.docs.length - 1];
            if (snap.size < FEED_PAGE_SIZE) nxState.end = true;
        }
    } catch (e) { console.warn('load more failed:', e); }
    nxState.loading = false;
    nxFeedRender();
}
function nxMaybeMore() {
    const s = document.getElementById('nxSentinel');
    if (!s || nxState.end || nxState.loading || !nxState.serverSeen) return;
    if (s.getBoundingClientRect().top < window.innerHeight + 900) setTimeout(nxLoadMore, 0);
}
async function nxLoadFollowingSet() {
    const m = await nxLoadFollowing();
    nxState.following = new Set(Array.from(m.keys()));
    nxScheduleRender();
}

// PRIVACY helper: listen with the privacy-filtered query first; if it fails (e.g. composite index not created yet)
// fall back to the plain query so nothing ever goes blank.
function nxFallbackSub(primary, fallback, next, errCb) {
    let un = null, dead = false;
    un = primary.onSnapshot(next, function (err) {
        console.warn('[privacy] filtered listener failed, using the plain query:', err && err.code);
        if (dead) return;
        try { un && un(); } catch (e) {}
        un = fallback.onSnapshot(next, errCb);
    });
    return function () { dead = true; try { un && un(); } catch (e) {} };
}

// PRIVACY INIT: (1) refresh my muted-posts list, (2) one-time, silent: stamp `authorPrivate` on MY OLD posts
// (only the owner may edit a post, so every user migrates their own posts the first time they open the feed).
async function nxPrivacyInit() {
    try {
        const me = currentUser; if (!me || typeof db === 'undefined') return;
        const us = await db.collection('users').doc(me).get();
        const d = us.exists ? us.data() : {};
        try { localStorage.setItem('nx_muted_posts_' + me, JSON.stringify(d.mutedPostUsers || [])); localStorage.setItem('nx_is_private', d.isPrivate ? '1' : '0'); } catch (e) {}
        nxScheduleRender();
        // uidMap/{uid} -> username (lets the rules know WHO is reading), and friend grants (see nxReconcileFriendGrants)
        // one-time write per device (not on every login)
        try {
            const cu = firebase.auth().currentUser;
            const mk = 'nx_uidmap_' + (cu && cu.uid) + '_' + me;
            if (cu && cu.uid && !localStorage.getItem(mk)) {
                await db.collection('uidMap').doc(cu.uid).set({ username: me }, { merge: true });
                localStorage.setItem(mk, '1');
            }
        } catch (e) { console.warn('[privacy] uidMap skipped:', e && e.message); }
        // friend grants: at most once every 12 hours, and only AFTER the feed is on screen (never competes with login)
        try {
            const gk = 'nx_grants_at_' + me, last = +localStorage.getItem(gk) || 0;
            if (Date.now() - last > 3600 * 1000) {
                setTimeout(function () { nxReconcileFriendGrants(me); try { localStorage.setItem(gk, String(Date.now())); } catch (e) {} }, 15000);
            }
        } catch (e) {}
        const key = 'nx_priv_mig_v1_' + me;
        if (localStorage.getItem(key)) return;
        await new Promise(function (r) { setTimeout(r, 20000); });   // one-time stamping runs well after login
        const priv = !!d.isPrivate; let last = null, total = 0;
        for (;;) {
            let q = db.collection('posts').where('username', '==', me).limit(400);
            if (last) q = q.startAfter(last);
            const snap = await q.get();
            if (snap.empty) break;
            const batch = db.batch(); let n = 0;
            snap.forEach(function (doc) {
                const x = doc.data();
                if (typeof x.authorPrivate === 'boolean') return;
                batch.update(doc.ref, { authorPrivate: (x.groupId || x.pageId || x.channelId) ? false : priv }); n++;
            });
            if (n) { await batch.commit(); total += n; }
            last = snap.docs[snap.docs.length - 1];
            if (snap.size < 400) break;
        }
        localStorage.setItem(key, '1');
        if (total) console.log('[privacy] stamped authorPrivate on', total, 'of my posts');
    } catch (e) { console.warn('[privacy] init skipped:', e && e.message); }
}
// Friend grants: users/{me}/friendList/{friend} = "this person may see my friends-only posts".
// Only the owner can write their own subcollection, so only I can ever grant access to MY posts.
async function nxReconcileFriendGrants(me) {
    try {
        const fs = await db.collection('friends').where('users', 'array-contains', me).get();
        const want = new Set();
        fs.forEach(function (d) { (d.data().users || []).forEach(function (u) { if (u && u !== me) want.add(u); }); });
        const cur = await db.collection('users').doc(me).collection('friendList').get();
        const have = new Set(); cur.forEach(function (d) { have.add(d.id); });
        const batch = db.batch(); let n = 0;
        want.forEach(function (u) { if (!have.has(u)) { batch.set(db.collection('users').doc(me).collection('friendList').doc(u), { at: Date.now() }); n++; } });
        have.forEach(function (u) { if (!want.has(u)) { batch.delete(db.collection('users').doc(me).collection('friendList').doc(u)); n++; } });
        if (n) await batch.commit();
    } catch (e) { console.warn('[privacy] friend grants skipped:', e && e.message); }
}
// Ranked list from nexus-algorithm.js (following 55% / interests 30% / trending / fresh), drawn by the engine.
async function nxApplyAlgo() {
    if (typeof NexusAlgorithm === 'undefined' || !NexusAlgorithm.rank || !currentUser) return;
    try {
        const ranked = await NexusAlgorithm.rank(currentUser);
        if (!ranked || !ranked.length || !nxFeedEl()) return;
        nxState.algoAt = Date.now();
        ranked.forEach(function (p, i) {
            const data = Object.assign({}, p); delete data.id;
            nxPut(p.id, data, true, 0);
            const s = nxState.posts.get(p.id); if (s) s.__algo = i;
        });
        nxState.serverSeen = true;
        nxFeedRender();
    } catch (e) { console.warn('NexusAlgorithm.rank failed — showing the normal feed:', e); }
}
window.nxOnFollowChanged = function () {
    if (window.__nxFollowing) nxState.following = new Set(Array.from(window.__nxFollowing.keys()));
    nxScheduleRender();
};
function nxHidePost(id) {          // "Not interested" — stays hidden after the next refresh too
    nxState.hidden.add(id);
    try { localStorage.setItem('nx_hidden_posts', JSON.stringify(Array.from(nxState.hidden).slice(-500))); } catch (e) { /* ignore */ }
    nxScheduleRender();
}

// ---------- permalink: social.html?post=ID ----------
window.nxOpenPermalink = async function (id) {
    if (!id || typeof db === 'undefined') return;
    const body = nxSheet('Post', '<div class="nx-empty-s">Loading…</div>', { full: true });
    try {
        const doc = await db.collection('posts').doc(id).get();
        if (!doc.exists) { body.innerHTML = '<div class="nx-empty-s">This post is no longer available</div>'; return; }
        body.innerHTML = generatePostHTML(Object.assign({ id: doc.id }, doc.data(), { pinned: false }));
        postCard_hydrate(body);
        window.postCard_observeVideos && window.postCard_observeVideos();
    } catch (e) { body.innerHTML = '<div class="nx-empty-s">Could not open this post</div>'; }
};

function nxFeedStart() {
    nxState.end = false; nxState.loading = false; nxState.page = 0; nxState.serverSeen = false;
    nxEnsureUI(); nxPaintTabs();
    nxMountSwitcher();
    nxLoadFollowingSet();
    nxLoadMine();
    setTimeout(nxPrivacyInit, 3000);   // after the first paint, never during login
    setTimeout(nxApplyAlgo, 0);
    const pid = (function () { try { return new URLSearchParams(location.search).get('post'); } catch (e) { return null; } })();
    if (pid && window.__nxPermDone !== pid) { window.__nxPermDone = pid; setTimeout(function () { nxOpenPermalink(pid); }, 400); }
}
function nxFeedStop() {
    nxCloseSwMenu();
    ['nxSwMenu', 'nxTuneOv'].forEach(function (i) { const e = document.getElementById(i); if (e) e.remove(); });
    if (nxState.io) { nxState.io.disconnect(); nxState.io = null; }
    nxState.posts.clear();
}


/* ============================================================
   PROFILE PREFETCH (light) + AVATAR SEED
   While the feed is on screen we quietly save what a profile needs into localStorage
   (the profile page reads the same keys: nx_pd_<me>_<user>, nx_friends_<me>), so tapping an avatar opens it at once.
   - only YOUR profile + the first 3 authors on screen, one at a time, after the feed has settled
   - stops the moment a finger touches an avatar, so the tapped profile gets the whole network
   - the posts query follows the privacy rule: own / friends → all posts, everybody else → public posts only
   ============================================================ */
const NX_PD_TTL = 10 * 60 * 1000;
const nxPf = { queue: [], busy: false, stopUntil: 0, started: false };
function nxPdKey(u) { return 'nx_pd_' + currentUser + '_' + u; }
function nxPdRead(u) { try { const s = localStorage.getItem(nxPdKey(u)); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function nxPdWrite(u, patch) {
    try {
        const e = Object.assign(nxPdRead(u) || {}, patch, { at: Date.now() });
        let str = JSON.stringify(e);
        if (str.length > 120000) { delete e.posts; str = JSON.stringify(e); }
        localStorage.setItem(nxPdKey(u), str);
        const pre = 'nx_pd_' + currentUser + '_', keys = [];
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(pre) === 0) { let at = 0; try { at = JSON.parse(localStorage.getItem(k)).at || 0; } catch (x) {} keys.push([k, at]); } }
        if (keys.length > 14) { keys.sort(function (a, b) { return a[0] === nxPdKey(u) ? 1 : (a[1] - b[1]); }); keys.slice(0, keys.length - 14).forEach(function (x) { localStorage.removeItem(x[0]); }); }
    } catch (err) { /* storage full → skip */ }
}
async function nxPfFriends() {
    try { const c = JSON.parse(localStorage.getItem('nx_friends_' + currentUser) || 'null'); if (c && Date.now() - c.at < NX_PD_TTL) return new Set(c.list); } catch (e) {}
    const snap = await db.collection('friends').where('users', 'array-contains', currentUser).get();
    const s = new Set(); snap.forEach(function (d) { (d.data().users || []).forEach(function (x) { if (x !== currentUser) s.add(x); }); });
    try { localStorage.setItem('nx_friends_' + currentUser, JSON.stringify({ at: Date.now(), list: Array.from(s) })); } catch (e) {}
    return s;
}
async function nxPfOne(u) {
    const me = currentUser, own = u === me;
    const friends = own ? null : await nxPfFriends().catch(function () { return null; });
    const friend = !!(friends && friends.has(u));
    const step = function (fn) { try { return Promise.resolve(fn()).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); } };
    const r = await Promise.all([
        step(function () { return db.collection('users').doc(u).get(); }),
        step(function () { let q = db.collection('posts').where('username', '==', u); if (!own && !friend) q = q.where('authorPrivate', '==', false); return q.limit(24).get(); }),
        step(function () { return db.collection('users').doc(u).collection('highlights').orderBy('order', 'asc').get(); }),
        own ? Promise.resolve(null) : step(function () { return db.collection('follows').where('follower', '==', me).where('following', '==', u).limit(1).get(); })
    ]);
    if (!r[0] || !r[0].exists) return;
    const patch = { user: JSON.parse(JSON.stringify(Object.assign({ uid: r[0].id }, r[0].data()))) };
    if (r[1]) { const rows = []; r[1].forEach(function (d) { rows.push({ id: d.id, data: d.data() }); }); rows.sort(function (a, b) { return nxTimeMs(b.data.timestamp) - nxTimeMs(a.data.timestamp); }); patch.posts = JSON.parse(JSON.stringify(rows)); }
    if (r[2]) { const hl = []; r[2].forEach(function (d) { hl.push({ id: d.id, data: d.data() }); }); patch.highlights = JSON.parse(JSON.stringify(hl)); }
    if (r[3]) patch.following = !r[3].empty;
    if (!own && friends) patch.friend = friend;
    nxPdWrite(u, patch);
}
function nxPfPump() {
    if (nxPf.busy || !nxPf.queue.length) return;
    if (Date.now() < nxPf.stopUntil) { setTimeout(nxPfPump, nxPf.stopUntil - Date.now() + 50); return; }
    nxPf.busy = true;
    const u = nxPf.queue.shift();
    nxPfOne(u).catch(function () {}).then(function () { nxPf.busy = false; setTimeout(nxPfPump, 150); });
}
function nxPrefetchProfiles(root) {
    if (!currentUser || typeof db === 'undefined') return;
    const run = function () {
        const seen = {}, list = [];
        const add = function (u) { if (u && !seen[u]) { seen[u] = 1; const e = nxPdRead(u); if (!(e && e.user && Date.now() - e.at < NX_PD_TTL)) list.push(u); } };
        add(currentUser);
        let n = 0;
        (root || document).querySelectorAll('.post-card[data-username]').forEach(function (c) { if (n < 3 && !c.querySelector('a[href^="pages.html"]')) { const u = c.dataset.username; if (u && u !== currentUser) { n++; add(u); } } });
        list.forEach(function (u) { if (nxPf.queue.indexOf(u) === -1) nxPf.queue.push(u); });
        nxPfPump();
    };
    if (window.requestIdleCallback) requestIdleCallback(function () { setTimeout(run, 1500); }, { timeout: 4000 }); else setTimeout(run, 2500);
}
(function () {   // avatar / profile link touched: remember who (name + picture) so the profile shows them at once, and pause the prefetch
    if (window.__nxSeedBound) return; window.__nxSeedBound = true;
    const on = function (e) {
        const a = e.target && e.target.closest && e.target.closest('a[href*="me.html"], .header-icon-link[data-page="me.html"]');
        if (!a) return;
        nxPf.stopUntil = Date.now() + 6000;
        try {
            const m = (a.getAttribute('href') || '').match(/me\.html\?user=([^&]+)/);
            const u = m ? decodeURIComponent(m[1]) : currentUser;
            const card = a.closest('.post-card'); const img = a.querySelector('.post-avatar') || a.querySelector('img') || (card && card.querySelector('.post-avatar'));
            const nameEl = card && card.querySelector('.post-username-row');
            window.__nxProfileSeed = { username: u, fullName: (nameEl && nameEl.textContent.trim().split('\n')[0].replace(/^@/, '')) || u, userProfilePic: img ? (img.getAttribute('data-orig') || img.src) : '', at: Date.now() };
        } catch (x) { /* optional */ }
    };
    document.addEventListener('pointerdown', on, { passive: true, capture: true });
    document.addEventListener('touchstart', on, { passive: true, capture: true });
})();

/* ============================================================
   FEED SWITCHER — tap "Oryzon ⌄" → For You / Following / Favourites,   "Tune your feed" sheet
   Colours + shapes copied from the 3-dots card and the profile buttons (#000, #30363d, #121212 slim rows, gold gradient).
   ============================================================ */
const NX_TOPIC_WORDS = {
    Food: ['food', 'chef', 'recipe', 'restaurant', 'kitchen', 'cook', 'abinci', 'girki', 'snack'],
    Services: ['service', 'book', 'booking', 'repair', 'plumber', 'electrician', 'mechanic', 'hire', 'aiki'],
    Health: ['health', 'fitness', 'workout', 'doctor', 'wellness', 'lafiya', 'diet', 'gym'],
    Fashion: ['fashion', 'style', 'outfit', 'ankara', 'tailor', 'dress', 'wear', 'kaya'],
    Tech: ['tech', 'app', 'software', 'code', 'phone', 'gadget', 'ai '],
    Sports: ['football', 'sport', 'match', 'goal', 'league', 'team', 'wasanni']
};
function nxPrefs() { try { return Object.assign({ mix: 50, topics: [] }, JSON.parse(localStorage.getItem('nx_feed_prefs') || '{}')); } catch (e) { return { mix: 50, topics: [] }; } }
function nxSavePrefs(p) {
    try { localStorage.setItem('nx_feed_prefs', JSON.stringify(p)); } catch (e) { /* ignore */ }
    try { db.collection('users').doc(currentUser).set({ feedPrefs: p }, { merge: true }).catch(function () {}); } catch (e) { /* optional */ }
}
// how many places a post is moved UP in the ranked list: people you follow (slider) + topics you chose
function nxPrefBoost(p) {
    const pr = nxPrefs(); let b = 0;
    if (nxState.following.has(p.username) || nxIsMine(p)) b += (50 - pr.mix) / 50 * 12;
    if (pr.topics.length) {
        const text = (String(p.content || p.text || p.caption || '') + ' ' + (p.hashtags || []).join(' ') + ' ' + (p.category || '')).toLowerCase();
        for (let i = 0; i < pr.topics.length; i++) { const w = NX_TOPIC_WORDS[pr.topics[i]] || []; if (w.some(function (k) { return text.indexOf(k) !== -1; })) { b += 6; break; } }
    }
    return b;
}
nxState.favAuthors = new Set();
async function nxFetchAuthorsPosts(authors, per) {
    for (let i = 0; i < authors.length; i += 10) {
        const snap = await db.collection('posts').where('username', 'in', authors.slice(i, i + 10)).limit(per).get().catch(function () { return null; });
        if (snap) snap.forEach(function (d) { nxPut(d.id, d.data(), true, 0); });
    }
}
async function nxLoadTabData(tab) {
    try {
        if (tab === 'following') {
            await nxLoadFollowingSet();
            await nxFetchAuthorsPosts(Array.from(nxState.following).filter(function (x) { return x !== currentUser; }).slice(0, 30), 20);
        } else if (tab === 'favourites') {
            const fs = await db.collection('favourites').where('user', '==', currentUser).limit(60).get();
            const ids = []; fs.forEach(function (d) { const pid = (d.data() || {}).postId; if (pid) ids.push(pid); });
            const authors = new Set();
            for (let i = 0; i < ids.length; i += 10) {
                const ps = await db.collection('posts').where(firebase.firestore.FieldPath.documentId(), 'in', ids.slice(i, i + 10)).get().catch(function () { return null; });
                if (ps) ps.forEach(function (d) { const u = (d.data() || {}).username; if (u) authors.add(u); nxPut(d.id, d.data(), true, 0); });
            }
            nxState.favAuthors = authors;
            await nxFetchAuthorsPosts(Array.from(authors).slice(0, 20), 15);
        }
    } catch (e) { console.warn('tab data failed:', e); }
    nxScheduleRender();
}
function nxEmptyText() {
    if (nxState.tab === 'following') return 'Follow people to see their posts here.';
    if (nxState.tab === 'favourites') return 'Tap \u22EF on a post and choose \u201CAdd to Favourites\u201D to see that person here.';
    return 'No posts yet.';
}
function nxSetTab(t) {
    if (t === nxState.tab) return;
    nxState.tab = t;
    if (t === 'following') { try { localStorage.setItem('nx_following_seen', String(Date.now())); } catch (e) {} }
    nxPaintSwitcher(); nxFeedRender(); nxLoadTabData(t);
    window.scrollTo({ top: 0, behavior: 'auto' });
}
function nxFollowingNew() {
    let seen = 0; try { seen = Number(localStorage.getItem('nx_following_seen')) || 0; } catch (e) {}
    let n = 0;
    nxState.posts.forEach(function (p) { if (p.username !== currentUser && nxState.following.has(p.username) && nxTimeMs(p.timestamp) > seen) n++; });
    return n;
}
function nxInjectSwitcherCss() {
    if (document.getElementById('nx-sw-style')) return;
    const st = document.createElement('style'); st.id = 'nx-sw-style';
    st.textContent = [
        'header .logo{display:flex;align-items:center;gap:6px;cursor:pointer}',
        '.nx-sw-chev{font-size:12px;color:#8a8b92;margin-top:2px;transition:transform .15s}',
        '.nx-sw-label{font:600 11px Inter,sans-serif;color:#fde08d}',
        '#nxTuneBtn{width:34px;height:34px;border-radius:50%;background:#121212;color:#8a8b92;display:flex;align-items:center;justify-content:center;font-size:15px;margin-right:8px;cursor:pointer;flex:none;-webkit-tap-highlight-color:transparent}',
        '#nxTuneBtn.on{color:#fde08d}',
        '#nxSwMenu{position:fixed;left:12px;width:230px;background:#000;border:1px solid #30363d;border-radius:16px;padding:12px;z-index:100000;box-shadow:0 8px 24px rgba(0,0,0,.5);display:none;flex-direction:column;gap:8px;box-sizing:border-box}',
        '#nxSwMenu.open{display:flex}',
        '.nx-sw-row{display:flex;align-items:center;gap:10px;height:42px;padding:0 14px;border-radius:14px;background:#121212;color:#d8d8d8;font:600 14px Inter,sans-serif;cursor:pointer;box-sizing:border-box;-webkit-tap-highlight-color:transparent}',
        '.nx-sw-row i{font-size:17px;color:#8a8b92;width:20px;text-align:center}',
        '.nx-sw-row.on{color:#fde08d;box-shadow:inset 4px 4px 9px #000,inset -3px -3px 8px #1b1b1b}.nx-sw-row.on i{color:#fde08d}',
        '.nx-sw-badge{margin-left:auto;background:linear-gradient(45deg,#FDE08D,#B8860B);color:#000;font:800 10px Inter,sans-serif;border-radius:8px;padding:2px 7px}',
        '#nxTuneOv{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100001;display:flex;align-items:flex-end;justify-content:center;opacity:0;pointer-events:none;transition:opacity .18s}',
        '#nxTuneOv.open{opacity:1;pointer-events:auto}',
        '#nxTuneSheet{width:100%;max-width:560px;background:#000;border:1px solid #30363d;border-bottom:0;border-radius:16px 16px 0 0;padding:12px 12px calc(16px + env(safe-area-inset-bottom));box-sizing:border-box;transform:translateY(24px);transition:transform .2s ease;color:#e6edf3;font-family:Inter,sans-serif}',
        '#nxTuneOv.open #nxTuneSheet{transform:none}',
        '#nxTuneSheet .grab{width:36px;height:4px;border-radius:2px;background:#3a3a3a;margin:0 auto 12px}',
        '#nxTuneSheet h3{margin:0 4px;font-size:17px;font-weight:700;color:#fff}',
        '#nxTuneSheet .sub{margin:2px 4px 0;font-size:12.5px;color:#8a8b92}',
        '#nxTuneSheet .lbl{margin:16px 4px 6px;font-size:14px;font-weight:600;color:#fff}',
        '#nxMix{-webkit-appearance:none;appearance:none;width:calc(100% - 8px);margin:8px 4px 0;height:6px;border-radius:3px;background:linear-gradient(45deg,#FDE08D,#B8860B);outline:none}',
        '#nxMix::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;border-radius:50%;background:#fde08d;box-shadow:0 0 10px rgba(253,224,141,.4);border:0}',
        '#nxMix::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#fde08d;border:0}',
        '#nxTuneSheet .ends{display:flex;justify-content:space-between;margin:8px 4px 0;font-size:11.5px;color:#7d8590}',
        '#nxTopics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
        '#nxTopics .nx-sw-row{justify-content:center;padding:0;height:40px;font-size:13px}',
        '#nxTuneDone{margin-top:16px;height:48px;border-radius:30px;background:linear-gradient(45deg,#FDE08D,#B8860B);color:#000;font:800 15px Inter,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer}'
    ].join('\n');
    document.head.appendChild(st);
}
function nxPaintSwitcher() {
    const lab = document.querySelector('header .logo .nx-sw-label');
    if (lab) lab.textContent = nxState.tab === 'foryou' ? '' : '\u00B7 ' + (nxState.tab === 'following' ? 'Following' : 'Favourites');
    const m = document.getElementById('nxSwMenu');
    if (m) {
        const n = nxFollowingNew();
        m.querySelectorAll('.nx-sw-row').forEach(function (r) { r.classList.toggle('on', r.dataset.tab === nxState.tab); });
        const b = m.querySelector('[data-tab="following"] .nx-sw-badge');
        if (b) { b.textContent = n + ' new'; b.style.display = n > 0 && nxState.tab !== 'following' ? '' : 'none'; }
    }
    const pr = nxPrefs(), t = document.getElementById('nxTuneBtn');
    if (t) t.classList.toggle('on', pr.mix !== 50 || pr.topics.length > 0);
}
function nxToggleSwMenu(e) {
    if (e) e.stopPropagation();
    const m = document.getElementById('nxSwMenu'); if (!m) return;
    const open = !m.classList.contains('open');
    if (open) {
        const logo = document.querySelector('header .logo');
        const r = logo ? logo.getBoundingClientRect() : { bottom: 56 };
        m.style.top = (r.bottom + 8) + 'px';
        nxPaintSwitcher();
    }
    m.classList.toggle('open', open);
    const ch = document.querySelector('header .logo .nx-sw-chev'); if (ch) ch.style.transform = open ? 'rotate(180deg)' : '';
}
function nxCloseSwMenu() {
    const m = document.getElementById('nxSwMenu'); if (m) m.classList.remove('open');
    const ch = document.querySelector('header .logo .nx-sw-chev'); if (ch) ch.style.transform = '';
}
function nxOpenTune() {
    nxCloseSwMenu();
    let ov = document.getElementById('nxTuneOv');
    if (!ov) {
        ov = document.createElement('div'); ov.id = 'nxTuneOv';
        ov.innerHTML = '<div id="nxTuneSheet"><div class="grab"></div><h3>Tune your feed</h3><div class="sub">You decide what you see more of</div>' +
            '<div class="lbl">Mix</div><input id="nxMix" type="range" min="0" max="100" step="5"><div class="ends"><span>More from people I follow</span><span>More discovery</span></div>' +
            '<div class="lbl">Topics I want more of</div><div id="nxTopics"></div><div id="nxTuneDone">Done</div></div>';
        ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('open'); });
        document.body.appendChild(ov);
        ov.querySelector('#nxTuneDone').onclick = function () { ov.classList.remove('open'); };
        ov.querySelector('#nxMix').addEventListener('input', function () {
            const p = nxPrefs(); p.mix = Number(this.value); nxSavePrefs(p); nxPaintSwitcher(); nxScheduleRender();
        });
        const box = ov.querySelector('#nxTopics');
        Object.keys(NX_TOPIC_WORDS).forEach(function (t) {
            const d = document.createElement('div'); d.className = 'nx-sw-row'; d.textContent = t; d.dataset.topic = t;
            d.onclick = function () {
                const p = nxPrefs(); const i = p.topics.indexOf(t);
                if (i === -1) p.topics.push(t); else p.topics.splice(i, 1);
                nxSavePrefs(p); d.classList.toggle('on', i === -1); nxPaintSwitcher(); nxScheduleRender();
            };
            box.appendChild(d);
        });
    }
    const pr = nxPrefs();
    ov.querySelector('#nxMix').value = pr.mix;
    ov.querySelectorAll('#nxTopics .nx-sw-row').forEach(function (d) { d.classList.toggle('on', pr.topics.indexOf(d.dataset.topic) !== -1); });
    requestAnimationFrame(function () { ov.classList.add('open'); });
}
function nxMountSwitcher() {
    nxInjectSwitcherCss();
    const logo = document.querySelector('header .logo');
    if (logo && !logo.__nxSw) {
        logo.__nxSw = true;
        logo.insertAdjacentHTML('beforeend', '<i class="fa-solid fa-chevron-down nx-sw-chev"></i><span class="nx-sw-label"></span>');
        logo.addEventListener('click', nxToggleSwMenu);
    }
    
    if (!document.getElementById('nxSwMenu')) {
        const m = document.createElement('div'); m.id = 'nxSwMenu';
        m.innerHTML = '<div class="nx-sw-row" data-tab="foryou"><i class="fa-solid fa-wand-magic-sparkles"></i>For You</div>' +
            '<div class="nx-sw-row" data-tab="following"><i class="fa-solid fa-user-group"></i>Following<span class="nx-sw-badge" style="display:none"></span></div>' +
            '<div class="nx-sw-row" data-tab="favourites"><i class="fa-regular fa-star"></i>Favourites</div>';
        m.addEventListener('click', function (e) { const r = e.target.closest('.nx-sw-row'); if (r) { nxCloseSwMenu(); nxSetTab(r.dataset.tab); } });
        document.body.appendChild(m);
        document.addEventListener('click', function (e) { if (!e.target.closest('#nxSwMenu') && !e.target.closest('header .logo')) nxCloseSwMenu(); });
    }
    nxPaintSwitcher();
}

/* ============================================================
   SETTINGS & PRIVACY — overlay (grouped cards)
   Opens on top of the page (no reload) from the drawer row "Settings & privacy".
   Everything in here is wired to real data:
     Personal details   → the existing Edit profile screen
     Account privacy    → users/{me}.isPrivate  (+ authorPrivate on my posts, same rule as the profile page)
     Muted accounts     → users/{me}.mutedPostUsers / mutedStatusUsers  (same lists the profile page keeps)
     Content preferences→ Tune your feed + hidden posts
     Data saver         → nx_data_saver (smaller photos)
   ============================================================ */
// DATA SAVER (real): while it is ON, every feed photo uses its small thumbnail (/thumbs/…webp) instead of the medium one.
// nexus-core.js builds the photo URLs with npMediumUrl(); this wraps it once.
window.nxDataSaver = function () { try { return localStorage.getItem('nx_data_saver') === '1'; } catch (e) { return false; } };
(function () {
    var orig = window.npMediumUrl;
    if (typeof orig !== 'function' || orig.__nxSaver) return;
    var wrapped = function (u) {
        try { if (window.nxDataSaver() && typeof window.npThumbUrl === 'function') { var s = window.npThumbUrl(u); if (s) return s; } } catch (e) { /* use the normal photo */ }
        return orig(u);
    };
    wrapped.__nxSaver = true; window.npMediumUrl = wrapped;
})();
const NexusNotif = (function () {
    var box = null, frame = null, owner = '', isOpen = false, next = null;
    function hide() {
        isOpen = false; if (box) box.style.display = 'none';
        var fn = next; next = null; if (fn) setTimeout(fn, 0);
    }
    function open() {
        if (isOpen) return;
        if (box && owner !== currentUser) { box.remove(); box = null; }
        if (!box) {
            owner = currentUser;
            box = document.createElement('div');
            box.style.cssText = 'position:fixed;inset:0;z-index:100500;background:#050505';
            frame = document.createElement('iframe');
            frame.style.cssText = 'width:100%;height:100%;border:0';
            frame.src = 'notifications.html';
            box.appendChild(frame); document.body.appendChild(box);
        } else {
            box.style.display = '';
            try { frame.contentWindow.loadNotifications(); } catch (e) {}
        }
        isOpen = true;
        history.pushState({ nexusRoute: 'social.html', nxNotif: 1 }, '', location.href);
    }
    function close() { if (isOpen) history.back(); }
    function go(url) {
        next = function () {
            if (window.NexusMenu) NexusMenu.close();
            if (window.NexusRouter) NexusRouter.navigateTo(url); else location.href = url;
        };
        close();
    }
    window.addEventListener('popstate', function (e) {
        if (!isOpen) return;
        e.stopImmediatePropagation(); hide();
    }, true);
    var NO = window.NexusOverlay = window.NexusOverlay || {}, prev = NO.isOpen;
    NO.isOpen = function () { return isOpen || (typeof prev === 'function' && prev.apply(NO, arguments)); };
    return { open: open, close: close, go: go };
})();
window.NexusNotif = NexusNotif;
const NexusSettings = (function () {
    var ICONS = {"user": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\"/><path d=\"M9 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\"/><path d=\"M6.168 18.849a4 4 0 0 1 3.832 -2.849h4a4 4 0 0 1 3.834 2.855\"/>", "lock": "<path d=\"M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6\"/><path d=\"M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0\"/><path d=\"M8 11v-4a4 4 0 1 1 8 0v4\"/>", "muted": "<path d=\"M9.346 5.353c.21 -.129 .428 -.246 .654 -.353a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3m-1 3h-13a4 4 0 0 0 2 -3v-3a6.996 6.996 0 0 1 1.273 -3.707\"/><path d=\"M9 17v1a3 3 0 0 0 6 0v-1\"/><path d=\"M3 3l18 18\"/>", "sliders": "<path d=\"M12 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/><path d=\"M4 6l8 0\"/><path d=\"M16 6l4 0\"/><path d=\"M6 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/><path d=\"M4 12l2 0\"/><path d=\"M10 12l10 0\"/><path d=\"M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/><path d=\"M4 18l11 0\"/><path d=\"M19 18l1 0\"/>", "saver": "<path d=\"M4 6a8 3 0 1 0 16 0a8 3 0 1 0 -16 0\"/><path d=\"M4 6v6a8 3 0 0 0 16 0v-6\"/><path d=\"M4 12v6a8 3 0 0 0 16 0v-6\"/>", "eyeoff": "<path d=\"M10.585 10.587a2 2 0 0 0 2.829 2.828\"/><path d=\"M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87\"/><path d=\"M3 3l18 18\"/>", "logout": "<path d=\"M14 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2\"/><path d=\"M9 12h12l-3 -3\"/><path d=\"M18 15l3 -3\"/>", "right": "<path d=\"M9 6l6 6l-6 6\"/>", "left": "<path d=\"M15 6l-6 6l6 6\"/>", "x": "<path d=\"M18 6l-12 12\"/><path d=\"M6 6l12 12\"/>", "search": "<path d=\"M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0\"/><path d=\"M21 21l-6 -6\"/>", "check": "<path d=\"M5 12l5 5l10 -10\"/>", "tune": "<path d=\"M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6\"/>", "info": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\"/><path d=\"M12 9h.01\"/><path d=\"M11 12h1v4h1\"/>", "key": "<path d=\"M16.555 3.843l3.602 3.602a2.877 2.877 0 0 1 0 4.069l-2.643 2.643a2.877 2.877 0 0 1 -4.069 0l-.301 -.301l-6.558 6.558a2 2 0 0 1 -1.239 .578l-.175 .008h-1.172a1 1 0 0 1 -.993 -.883l-.007 -.117v-1.172a2 2 0 0 1 .467 -1.284l.119 -.13l.414 -.414h2v-2h2v-2l2.144 -2.144l-.301 -.301a2.877 2.877 0 0 1 0 -4.069l2.643 -2.643a2.877 2.877 0 0 1 4.069 0\"/><path d=\"M15 9h.01\"/>", "devices": "<path d=\"M13 9a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1v-10\"/><path d=\"M18 8v-3a1 1 0 0 0 -1 -1h-13a1 1 0 0 0 -1 1v12a1 1 0 0 0 1 1h9\"/><path d=\"M16 9h2\"/>", "phone": "<path d=\"M6 5a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2v-14\"/><path d=\"M11 4h2\"/><path d=\"M12 17v.01\"/>"};
    ICONS.chat = '<path d="M3 20l1.3-3.9C2 12.7 3 8.2 6.6 5.8c3.6-2.4 8.7-2 11.8.9s3.4 7.3.8 10.5c-2.7 3.2-7.6 4-11.5 2z"/>';
   ICONS.ban = '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M5.7 5.7l12.6 12.6"/>';
   ICONS.bell = '<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>';
   ICONS.wallet = '<path d="M17 8v-3a1 1 0 0 0-1-1h-10a2 2 0 0 0 0 4h12a1 1 0 0 1 1 1v3m0 4v3a1 1 0 0 1-1 1h-12a2 2 0 0 1-2-2v-12"/><path d="M20 12v4h-4a2 2 0 0 1 0-4z"/>';
   ICONS.x = '<path d="M18 6L6 18M6 6l12 12"/>';
   var ov = null, watch = null, stack = ['main'], user = {}, busy = false, mutedTab = 'posts', query = '', searchOpen = false, dirty = false, sessList = null;

    function svg(n, s) { return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[n] || '') + '</svg>'; }
    function me() { return (typeof currentUser !== 'undefined' && currentUser) || localStorage.getItem('nexus_user_session') || ''; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m) { if (typeof nxToast === 'function') nxToast(m); }
    function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
    function isPrivate() { return user.isPrivate != null ? !!user.isPrivate : localStorage.getItem('nx_is_private') === '1'; }
    function muted(kind) {
        if (kind === 'posts') return (user.mutedPostUsers || lsGet('nx_muted_posts_' + me(), [])).slice();
        return (user.mutedStatusUsers || []).slice();
    }
    function saverOn() { return localStorage.getItem('nx_data_saver') === '1'; }
    function hiddenCount() { try { return (typeof nxState !== 'undefined' && nxState.hidden) ? nxState.hidden.size : lsGet('nx_hidden_posts', []).length; } catch (e) { return 0; } }

    function css() {
        if (document.getElementById('nxs-style')) return;
        var st = document.createElement('style'); st.id = 'nxs-style';
        st.textContent = [
            '#nxSetOv{position:fixed;inset:0;z-index:100000;background:#000;color:#e6edf3;font-family:\'Inter\',system-ui,-apple-system,\'Segoe UI\',sans-serif;font-size:14px;font-weight:500;line-height:20px;display:flex;flex-direction:column;transform:translateX(100%);transition:transform .22s ease;overscroll-behavior:contain;-webkit-tap-highlight-color:transparent}',
            '#nxSetOv.open{transform:none}',
            '.nxs-h{display:flex;align-items:center;justify-content:space-between;padding:calc(12px + env(safe-area-inset-top)) 14px 8px;flex:none}',
            '.nxs-h b{font-size:16px;color:#fff;font-weight:700;line-height:20px}',
            '.nxs-ib{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#8a8b92;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}',
            '.nxs-body{flex:1;overflow-y:auto;padding-bottom:calc(24px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}',
            '.nxs-s{margin:6px 12px 10px;height:40px;border-radius:14px;background:#121212;display:flex;align-items:center;gap:10px;padding:0 14px;color:#7d8590}',
            '.nxs-s input{flex:1;min-width:0;background:none;border:0;outline:none;color:#fff;font:inherit;font-size:14px;font-weight:500}',
            '.nxs-gl{margin:10px 20px 6px;font-size:12px;font-weight:700;letter-spacing:.2px;color:#9498a3}',
            '.nxs-g{margin:0 12px 10px;background:#0d0d0d;border-radius:14px;padding:4px 0}',
            '.nxs-r{display:flex;align-items:center;gap:14px;min-height:48px;padding:0 14px;cursor:pointer;-webkit-tap-highlight-color:transparent;border-radius:10px}',
            '.nxs-r:active{background:#121212}',
            '.nxs-r .ic{color:#8a8b92;width:24px;height:24px;flex:none;display:flex;align-items:center;justify-content:center}',
            '.nxs-r .t{flex:1;min-width:0}.nxs-r .t small{display:block;color:#9299a3;font-size:12px;font-weight:400;line-height:16px;margin-top:2px}',
            '.nxs-r .v{color:#9299a3;font-size:13px;font-weight:400;flex:none}',
            '.nxs-r .c{color:#5b616a;flex:none;display:flex}',
            '.nxs-r.danger,.nxs-r.danger .ic{color:#ff4d6d}',
            '.nxs-sw{width:42px;height:24px;border-radius:12px;background:#2a2a2a;position:relative;flex:none;transition:background .15s}',
            '.nxs-sw::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#9299a3;transition:left .15s}',
            '.nxs-sw.on{background:linear-gradient(45deg,#FDE08D,#B8860B)}.nxs-sw.on::after{left:21px;background:#1a1500}',
            '.nxs-note{margin:6px 20px 14px;color:#9299a3;font-size:13px;font-weight:400;line-height:18px}',
            '.nxs-seg{display:flex;gap:8px;margin:6px 12px 10px}',
            '.nxs-seg div{flex:1;height:38px;border-radius:14px;background:#121212;color:#d8d8d8;font-weight:500;font-size:14px;display:flex;align-items:center;justify-content:center;cursor:pointer}',
            '.nxs-seg .on{color:#fde08d;box-shadow:inset 4px 4px 9px #000,inset -3px -3px 8px #1b1b1b}',
            '.nxs-u{display:flex;align-items:center;gap:12px;min-height:54px;padding:0 14px}',
            '.nxs-u img{width:36px;height:36px;border-radius:50%;object-fit:cover;background:#121212;flex:none}',
            '.nxs-u b{flex:1;min-width:0;font-weight:500;color:#e6edf3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.nxs-btn{height:34px;padding:0 14px;border-radius:12px;background:#121212;color:#fde08d;font-weight:500;font-size:14px;font-family:inherit;border:0;cursor:pointer;flex:none}',
            '.nxs-empty{text-align:center;color:#9299a3;padding:34px 20px;font-size:13px;font-weight:400;line-height:18px}',
            '.nxs-f{padding:10px 14px 4px}',
            '.nxs-f label{display:block;font-size:12px;font-weight:700;letter-spacing:.2px;color:#9498a3;margin-bottom:6px}',
            '.nxs-fr{display:flex;gap:8px}',
            '.nxs-in{flex:1;min-width:0;width:100%;height:42px;border-radius:12px;background:#121212;border:0;outline:none;color:#fff;font:inherit;font-size:14px;font-weight:500;padding:0 12px;box-sizing:border-box;color-scheme:dark}',
            '.nxs-sel{flex:none;width:104px;height:42px;border-radius:12px;background:#121212;border:0;outline:none;color:#d8d8d8;font:inherit;font-size:13px;font-weight:500;padding:0 8px;box-sizing:border-box}',
            '.nxs-ro{display:flex;align-items:center;justify-content:space-between;min-height:48px;padding:0 14px}',
            '.nxs-ro span:last-child{color:#9299a3;font-size:13px;font-weight:400}',
            '.nxs-save{margin:14px 12px 0;height:48px;border-radius:30px;background:linear-gradient(45deg,#FDE08D,#B8860B);color:#000;font-weight:700;font-size:15px;border:0;width:calc(100% - 24px);font-family:inherit;cursor:pointer}',
            '.nxs-save[disabled]{opacity:.35;cursor:default}',
            '.nxs-ib.on{color:#fde08d}',
            '.nxs-badge{margin-left:8px;font-size:11px;font-weight:700;color:#000;background:linear-gradient(45deg,#FDE08D,#B8860B);border-radius:8px;padding:2px 8px}',
            '.nxs-btn.dng{color:#ff4d6d}',
             '#nxSetOv{font-family:Roboto,system-ui,sans-serif}.nxs-h b{font-size:18px}',
            '.nxs-s{height:44px;margin:6px 13px 4px;border-radius:12px}',
            '.nxs-gl{margin:14px 17px 8px;font-size:12.5px;font-weight:500;letter-spacing:1.2px;text-transform:uppercase;color:#6e7681}',
            '.nxs-g{margin:0 13px 10px;border-radius:15px}#nxsList .nxs-g{margin-bottom:0}',
            '.nxs-r{min-height:52px;padding:0 17px;gap:17px;font-size:16px;font-weight:400}',
            '.nxs-r .ic{width:22px}.nxs-r .v{font-size:14.5px;color:#7d8590}'
        ].join('\n');
        document.head.appendChild(st);
    }

    // ---------- screens ----------
    function row(o) {   // o: {act, icon, label, value, sub, sw, on, cls, data}
        var d = o.data ? Object.keys(o.data).map(function (k) { return ' data-' + k + '="' + esc(o.data[k]) + '"'; }).join('') : '';
        return '<div class="nxs-r ' + (o.cls || '') + '" data-act="' + o.act + '" data-label="' + esc(o.label.toLowerCase()) + '"' + d + '>' +
            '<span class="ic">' + svg(o.icon, 22) + '</span><span class="t">' + esc(o.label) + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span>' +
            (o.sw ? '<span class="nxs-sw' + (o.on ? ' on' : '') + '"></span>' : ((o.value != null ? '<span class="v">' + esc(o.value) + '</span>' : '') + (o.noChev ? '' : '<span class="c">' + svg('right', 16) + '</span>'))) + '</div>';
    }
    function header(title, back, closeX) {
    return '<div class="nxs-h"><button class="nxs-ib" data-act="' + (back ? 'back' : 'close') + '" aria-label="Back">' + svg('left', 24) + '</button><b>' + esc(title) + '</b>' +
        (closeX ? '<button class="nxs-ib" data-act="closeAll" aria-label="Close">' + svg('x', 22) + '</button>' : '<span class="nxs-ib" aria-hidden="true"></span>') + '</div>';
}
function twoStep() {
    var u = firebase.auth().currentUser;
    return u && u.multiFactor && u.multiFactor.enrolledFactors.length ? 'On' : 'Off';
}
function dmLabel() { return { friends: 'Friends', nobody: 'No one' }[user.dmPolicy] || 'Everyone'; }
function mainScreen() {
    var mc = muted('posts').length + muted('stories').length;
    return header('Settings & privacy', false, true) +
        '<div class="nxs-body"><div class="nxs-s">' + svg('search', 18) + '<input id="nxsQ" type="text" placeholder="Search settings" autocomplete="off" value="' + esc(query) + '"></div><div id="nxsList">' +
        '<div class="nxs-gl">Account</div><div class="nxs-g">' +
            row({ act: 'personal', icon: 'user', label: 'Personal details' }) +
            row({ act: 'password', icon: 'key', label: 'Password & 2-step', value: twoStep() }) +
            row({ act: 'devices', icon: 'devices', label: 'Devices & sessions', value: sessList && sessList.length ? sessList.length + ' active' : '' }) + '</div>' +
        '<div class="nxs-gl">Privacy</div><div class="nxs-g">' +
            row({ act: 'privacy', icon: 'lock', label: 'Account privacy', value: isPrivate() ? 'Private' : 'Public' }) +
            row({ act: 'messages', icon: 'chat', label: 'Who can message you', value: dmLabel() }) +
            row({ act: 'muted', icon: 'ban', label: 'Blocked & muted', value: mc ? String(mc) : '' }) + '</div>' +
        '<div class="nxs-gl">Preferences</div><div class="nxs-g">' +
            row({ act: 'content', icon: 'sliders', label: 'Content preferences' }) +
            row({ act: 'saver', icon: 'saver', label: 'Data saver', sub: 'Smaller photos to use less data', sw: true, on: saverOn() }) +
            row({ act: 'soon', icon: 'bell', label: 'Notifications' }) +
            row({ act: 'soon', icon: 'wallet', label: 'Earnings & payouts' }) + '</div>' +
        '<div class="nxs-empty" id="nxsNone" style="display:none">No settings found</div></div></div>';
}
function messagesScreen() {
    var cur = user.dmPolicy || 'everyone';
    function opt(v, icon, label, sub) {
        return row({ act: 'setDm', icon: icon, label: label, sub: sub, value: cur === v ? '\u2713' : '', noChev: true, data: { v: v } });
    }
    return header('Who can message you', true) + '<div class="nxs-body"><div class="nxs-g" style="margin-top:8px">' +
        opt('everyone', 'chat', 'Everyone', 'Anyone on Oryzon can start a chat with you') +
        opt('friends', 'user', 'Friends', 'Only people you follow who follow you back') +
        opt('nobody', 'ban', 'No one', 'Nobody can start a new chat with you') + '</div>' +
        '<div class="nxs-note">This controls new chats. Chats you already have stay open. Business chats are not affected.</div></div>';
}
    function privacyScreen() {
        var p = isPrivate();
        return header('Account privacy', true) + '<div class="nxs-body"><div class="nxs-g" style="margin-top:8px">' +
            row({ act: 'togglePrivate', icon: 'lock', label: 'Private account', sw: true, on: p }) + '</div>' +
            '<div class="nxs-note">' + (p
                ? 'Your account is private. Only your friends can see your posts and profile details.'
                : 'Your account is public. Anyone can see your posts and profile.') +
            '<br><br>Changing this updates who can see your earlier posts too. It can take a moment for older posts to catch up.</div></div>';
    }
    function mutedScreen() {
        var list = muted(mutedTab);
        var av = function (u) { return (typeof npAvatarSvg === 'function') ? npAvatarSvg(u) : ''; };
        return header('Blocked & muted', true) + '<div class="nxs-body">' +
            '<div class="nxs-seg"><div data-act="mtab" data-k="posts" class="' + (mutedTab === 'posts' ? 'on' : '') + '">Posts (' + muted('posts').length + ')</div><div data-act="mtab" data-k="stories" class="' + (mutedTab === 'stories' ? 'on' : '') + '">Stories (' + muted('stories').length + ')</div></div>' +
            (list.length ? '<div class="nxs-g">' + list.map(function (u) {
                return '<div class="nxs-u"><img src="' + esc(av(u)) + '" alt=""><b>@' + esc(u) + '</b><button class="nxs-btn" data-act="unmute" data-u="' + esc(u) + '">Unmute</button></div>';
            }).join('') + '</div>' : '<div class="nxs-empty">You have not muted any ' + (mutedTab === 'posts' ? 'posts' : 'stories') + '.<br>You can mute someone from their profile or from the \u22EF menu on a post.</div>') + '</div>';
    }
    function contentScreen() {
        var hc = hiddenCount();
        return header('Content preferences', true) + '<div class="nxs-body"><div class="nxs-g" style="margin-top:8px">' +
            row({ act: 'tune', icon: 'sliders', label: 'Tune your feed', sub: 'More from people you follow, or more discovery. Pick your topics.' }) +
            row({ act: 'resetHidden', icon: 'eyeoff', label: 'Hidden posts', sub: hc ? 'Tap to show them again' : 'You have not hidden any posts', value: hc ? String(hc) : '', noChev: !hc }) +
            '</div></div>';
    }
    function visSel(id, val) {
        return '<select class="nxs-sel" id="' + id + '" aria-label="Who can see this">' + [['public', 'Public'], ['friends', 'Friends'], ['me', 'Only me']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === val ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
    }
    function personalScreen() {
        var fp = user.fieldPrivacy || {};
        function inp(id, type, val, ph, max) { return '<input class="nxs-in" id="' + id + '" type="' + type + '" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" maxlength="' + (max || 80) + '" autocomplete="off">'; }
        return header('Personal details', true) + '<div class="nxs-body">' +
            '<div class="nxs-gl">Your account</div><div class="nxs-g">' +
                '<div class="nxs-ro"><span>Name</span><span>' + esc(user.fullName || me()) + '</span></div>' +
                '<div class="nxs-ro"><span>Username</span><span>@' + esc(me()) + '</span></div></div>' +
            '<div class="nxs-gl">Contact and birthday</div><div class="nxs-g">' +
                '<div class="nxs-f"><label for="nxpEmail">Email</label><div class="nxs-fr">' + inp('nxpEmail', 'email', user.contactEmail, 'name@email.com', 100) + visSel('nxpVisEmail', fp.contactEmail || 'me') + '</div></div>' +
                '<div class="nxs-f"><label for="nxpPhone">Phone</label><div class="nxs-fr">' + inp('nxpPhone', 'tel', user.contactPhone, '+234 800 000 0000', 25) + visSel('nxpVisPhone', fp.contactPhone || 'me') + '</div></div>' +
                '<div class="nxs-f" style="padding-bottom:10px"><label for="nxpBirthday">Birthday</label><div class="nxs-fr">' + inp('nxpBirthday', 'date', user.birthday, '', 10) + visSel('nxpVisBirthday', fp.birthday || 'friends') + '</div></div></div>' +
            '<div class="nxs-gl">About you</div><div class="nxs-g">' +
                '<div class="nxs-f"><label for="nxpCity">City</label>' + inp('nxpCity', 'text', user.city, 'e.g. London', 60) + '</div>' +
                '<div class="nxs-f"><label for="nxpHometown">Hometown</label>' + inp('nxpHometown', 'text', user.hometown, 'e.g. Kano', 60) + '</div>' +
                '<div class="nxs-f" style="padding-bottom:10px"><label for="nxpLanguages">Languages</label>' + inp('nxpLanguages', 'text', user.languages, 'e.g. Hausa, English', 80) + '</div></div>' +
            '<button class="nxs-save" id="nxpSave" data-act="savePersonal" disabled>Save</button>' +
            '<div class="nxs-note">Photo, bio and links are edited from your profile.</div></div>';
    }
    function passwordScreen() {
        function pw(id, label, ph) { return '<div class="nxs-f"><label for="' + id + '">' + label + '</label><input class="nxs-in" id="' + id + '" type="password" placeholder="' + ph + '" maxlength="64" autocomplete="off"></div>'; }
        return header('Password', true) + '<div class="nxs-body"><div class="nxs-g" style="margin-top:8px">' +
            pw('nxwCur', 'Current password', 'Your current password') + pw('nxwNew', 'New password', 'At least 8 characters') +
            '<div class="nxs-f" style="padding-bottom:12px"><label for="nxwCf">Confirm new password</label><input class="nxs-in" id="nxwCf" type="password" placeholder="Type it again" maxlength="64" autocomplete="off"></div></div>' +
            '<button class="nxs-save" id="nxwSave" data-act="savePassword">Change password</button>' +
            '<div class="nxs-note">Use at least 8 characters. Do not reuse a password from another app. You will stay signed in on this phone.</div></div>';
    }
   function ago(ms) {
        var s = Math.max(0, (Date.now() - ms) / 1000);
        if (s < 120) return 'Active now'; if (s < 3600) return 'Active ' + Math.floor(s / 60) + ' min ago';
        if (s < 86400) return 'Active ' + Math.floor(s / 3600) + ' h ago'; return 'Active ' + Math.floor(s / 86400) + ' days ago';
    }
    function thisDevice() { try { return localStorage.getItem('nx_device_id') || ''; } catch (e) { return ''; } }
    function devicesScreen() {
        var body;
        if (sessList === null) body = '<div class="nxs-empty">Loading…</div>';
        else if (!sessList.length) body = '<div class="nxs-empty">No devices found yet.<br>This phone will appear here after you open the app once more.</div>';
        else {
            var me0 = thisDevice(), others = sessList.filter(function (s) { return s.deviceId !== me0; });
            body = '<div class="nxs-g" style="margin-top:8px">' + sessList.map(function (s) {
                var cur = s.deviceId === me0;
                return '<div class="nxs-u"><span class="ic" style="color:#8a8b92;width:24px;height:24px;display:flex;flex:none">' + svg('phone', 22) + '</span>' +
                    '<div style="flex:1;min-width:0"><b style="display:block;font-weight:500;color:#e6edf3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(s.device || 'Unknown device') + (cur ? '<span class="nxs-badge">This device</span>' : '') + '</b>' +
                    '<small style="color:#9299a3;font-size:12px;font-weight:400">' + esc(cur ? 'Active now' : ago(s.lastActive || 0)) + '</small></div>' +
                    (cur ? '' : '<button class="nxs-btn dng" data-act="endSession" data-d="' + esc(s.deviceId) + '">Log out</button>') + '</div>';
            }).join('') + '</div>' +
            (others.length ? '<button class="nxs-save" style="background:#121212;color:#ff4d6d" data-act="endOthers">Log out of all other devices</button>' : '') +
            '<div class="nxs-note">If you see a device you do not recognise, log it out and change your password.</div>';
        }
        return header('Devices & sessions', true) + '<div class="nxs-body">' + body + '</div>';
    }
    function screenHtml(id) { if (id === 'messages') return messagesScreen();if (id === 'password') return passwordScreen(); if (id === 'devices') return devicesScreen(); return id === 'privacy' ? privacyScreen() : id === 'muted' ? mutedScreen() : id === 'content' ? contentScreen() : id === 'personal' ? personalScreen() : mainScreen(); }
    function paint() {
        if (!ov) return;
        var id = stack[stack.length - 1];
        ov.innerHTML = screenHtml(id);
        if (id === 'main') {
            var q = ov.querySelector('#nxsQ');
            q.addEventListener('input', function () { query = q.value; filter(); });
            if (query) filter();
        }
        if (id === 'personal') {
            dirty = false;
            var mark = function () { dirty = true; var b = ov && ov.querySelector('#nxpSave'); if (b) b.disabled = false; };
            ov.querySelectorAll('.nxs-in, .nxs-sel').forEach(function (el) { el.addEventListener('input', mark); el.addEventListener('change', mark); });
        }
    }
    function filter() {
        var q = query.trim().toLowerCase(), any = false;
        ov.querySelectorAll('#nxsList .nxs-g').forEach(function (g) {
            var shown = 0;
            g.querySelectorAll('.nxs-r').forEach(function (r) { var ok = !q || r.getAttribute('data-label').indexOf(q) !== -1; r.style.display = ok ? '' : 'none'; if (ok) shown++; });
            g.style.display = shown ? '' : 'none'; if (g.previousElementSibling && g.previousElementSibling.classList.contains('nxs-gl')) g.previousElementSibling.style.display = shown ? '' : 'none';
            if (shown) any = true;
        });
        var none = ov.querySelector('#nxsNone'); if (none) none.style.display = any ? 'none' : '';
    }
    function go(id) { stack.push(id); paint(); }
    function back() { if (stack.length > 1) { stack.pop(); paint(); } else close(); }

    // ---------- actions ----------
    async function syncPostPrivacy(flag) {      // same rule as the profile page: group / page / channel posts stay public
        try {
            var last = null;
            for (;;) {
                var q = db.collection('posts').where('username', '==', me()).limit(400);
                if (last) q = q.startAfter(last);
                var snap = await q.get(); if (snap.empty) break;
                var batch = db.batch(), n = 0;
                snap.forEach(function (d) { var x = d.data(), want = (x.groupId || x.pageId || x.channelId) ? false : !!flag; if (x.authorPrivate !== want) { batch.update(d.ref, { authorPrivate: want }); n++; } });
                if (n) await batch.commit();
                last = snap.docs[snap.docs.length - 1]; if (snap.size < 400) break;
            }
        } catch (e) { console.warn('post privacy sync failed:', e && e.message); }
                                  }
   async function setPrivate(v) {
        if (busy) return; busy = true;
        var prev = isPrivate(); user.isPrivate = v; paint();
        try {
            await db.collection('users').doc(me()).set({ isPrivate: v }, { merge: true });
            try { localStorage.setItem('nx_is_private', v ? '1' : '0'); localStorage.removeItem('nx_pd_' + me() + '_' + me()); } catch (e) {}
            toast(v ? 'Your account is now private' : 'Your account is now public');
            syncPostPrivacy(v);
        } catch (e) { user.isPrivate = prev; paint(); toast('Could not change privacy. Try again.'); }
        busy = false;
    }
   async function setDm(v) {
    if (busy) return; busy = true;
    var prev = user.dmPolicy; user.dmPolicy = v; paint();
    try {
        await db.collection('users').doc(me()).set({ dmPolicy: v }, { merge: true });
        if (v === 'friends') await nxReconcileFriendGrants(me());
        toast('Saved');
    } catch (e) { user.dmPolicy = prev; paint(); toast('Could not save. Try again.'); }
    busy = false;
   }
    async function savePersonal() {
        if (busy) return;
        var g = function (id) { var e = ov && ov.querySelector('#' + id); return e ? String(e.value || '').trim() : ''; };
        var email = g('nxpEmail');
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('Please enter a valid email'); return; }
        var details = {
            contactEmail: email.slice(0, 100), contactPhone: g('nxpPhone').slice(0, 25), birthday: g('nxpBirthday').slice(0, 10),
            city: g('nxpCity').slice(0, 60), hometown: g('nxpHometown').slice(0, 60), languages: g('nxpLanguages').slice(0, 80),
            fieldPrivacy: { contactEmail: g('nxpVisEmail'), contactPhone: g('nxpVisPhone'), birthday: g('nxpVisBirthday') }
        };
        busy = true; var b = ov.querySelector('#nxpSave'); if (b) { b.disabled = true; b.textContent = 'Saving…'; }
        try {
            await db.collection('users').doc(me()).set(details, { merge: true });
            user = Object.assign({}, user, details, { fieldPrivacy: Object.assign({}, user.fieldPrivacy || {}, details.fieldPrivacy) });
            try { localStorage.removeItem('nx_pd_' + me() + '_' + me()); } catch (x) {}
            toast('Personal details saved');
            busy = false; dirty = false; back();
        } catch (e) { busy = false; if (b) { b.disabled = false; b.textContent = 'Save'; } toast('Could not save. Try again.'); }
    }
    function authError(e) {
        var c = (e && e.code) || '';
        if (c === 'auth/wrong-password' || c === 'auth/invalid-credential' || c === 'auth/invalid-login-credentials') return 'Your current password is not correct';
        if (c === 'auth/weak-password') return 'Choose a stronger password';
        if (c === 'auth/too-many-requests') return 'Too many attempts. Try again later';
        if (c === 'auth/network-request-failed') return 'No connection. Try again';
        if (c === 'nx/no-email') return 'Your account has no email saved';
        return 'Could not change the password. Try again';
    }
    async function savePassword() {
        if (busy) return;
        var g = function (id) { var e = ov && ov.querySelector('#' + id); return e ? e.value : ''; };
        var cur = g('nxwCur'), nw = g('nxwNew'), cf = g('nxwCf');
        if (!cur) { toast('Enter your current password'); return; }
        if (nw.length < 8) { toast('The new password needs at least 8 characters'); return; }
        if (nw !== cf) { toast('The new passwords do not match'); return; }
        if (nw === cur) { toast('Choose a password you have not used'); return; }
        busy = true; var b = ov.querySelector('#nxwSave'); if (b) { b.disabled = true; b.textContent = 'Changing…'; }
        try {
            var auth = firebase.auth(), cu = auth.currentUser, email = (cu && cu.email) || user.email;
            if (!email) throw { code: 'nx/no-email' };
            var cred = firebase.auth.EmailAuthProvider.credential(email, cur);
            if (cu && cu.email) { await cu.reauthenticateWithCredential(cred); await cu.updatePassword(nw); }
            else {   // signed in another way: check the old password and change it through a separate sign-in
                var app2 = (firebase.apps || []).filter(function (a) { return a.name === 'nxpw'; })[0] || firebase.initializeApp(firebase.app().options, 'nxpw');
                var r = await app2.auth().signInWithEmailAndPassword(email, cur);
                await r.user.updatePassword(nw); try { await app2.auth().signOut(); } catch (x) {}
            }
            try {
  var mineId = thisDevice();
  var ss = await db.collection('users')
    .doc(me()).collection('sessions').get();
  var dels = [];
  ss.forEach(function (d) {
    if (d.id !== mineId) {
      dels.push(db.collection('users')
        .doc(me()).collection('sessions')
        .doc(d.id).delete());
    }
  });
  await Promise.all(dels);
  sessList = null;
} catch (x) {}
toast('Password changed. Other devices '
  + 'were logged out');
busy = false;
back();
        } catch (e) { busy = false; if (b) { b.disabled = false; b.textContent = 'Change password'; } toast(authError(e)); }
    }
    async function loadSessions() {
        sessList = null;
        try {
            var snap = await db.collection('users').doc(me()).collection('sessions').get();
            sessList = []; snap.forEach(function (d) { var x = d.data() || {}; x.deviceId = x.deviceId || d.id; sessList.push(x); });
            sessList.sort(function (a, b) { return (b.lastActive || 0) - (a.lastActive || 0); });
        } catch (e) { sessList = []; }
       if (stack[stack.length - 1] === 'devices' || (stack[stack.length - 1] === 'main' && !query)) paint(); 
    }
    async function endSession(id) {
        try { await db.collection('users').doc(me()).collection('sessions').doc(id).delete(); sessList = (sessList || []).filter(function (s) { return s.deviceId !== id; }); paint(); toast('Device logged out'); }
        catch (e) { toast('Could not log that device out. Try again.'); }
    }
    async function endOthers() {
        var mine = thisDevice(), ids = (sessList || []).filter(function (s) { return s.deviceId !== mine; }).map(function (s) { return s.deviceId; });
        try { await Promise.all(ids.map(function (id) { return db.collection('users').doc(me()).collection('sessions').doc(id).delete(); })); sessList = (sessList || []).filter(function (s) { return s.deviceId === mine; }); paint(); toast('Logged out of all other devices'); }
        catch (e) { toast('Could not complete this. Try again.'); }
    }
    async function unmute(u) {
        var field = mutedTab === 'posts' ? 'mutedPostUsers' : 'mutedStatusUsers';
        var list = muted(mutedTab).filter(function (x) { return x !== u; });
        user[field] = list; paint();
        try {
            await db.collection('users').doc(me()).set((function () { var o = {}; o[field] = list; return o; })(), { merge: true });
            if (field === 'mutedPostUsers') { try { localStorage.setItem('nx_muted_posts_' + me(), JSON.stringify(list)); } catch (e) {} if (typeof nxScheduleRender === 'function') nxScheduleRender(); }
            toast('Unmuted @' + u);
        } catch (e) { toast('Could not unmute. Try again.'); }
    }
    function onClick(e) {
        var el = e.target.closest ? e.target.closest('[data-act]') : null; if (!el || !ov.contains(el)) return;
        switch (el.getAttribute('data-act')) {
            case 'close': close(); break;
            case 'closeAll': close(); if (window.NexusMenu) NexusMenu.close(); break;
            case 'messages': go('messages'); break;
            case 'setDm': setDm(el.getAttribute('data-v')); break;
            case 'soon': toast('Coming soon'); break;
            case 'back': back(); break;
            case 'personal': go('personal'); break;
            case 'savePersonal': savePersonal(); break;
            case 'password': go('password'); break;
            case 'savePassword': savePassword(); break;
            case 'devices': go('devices'); loadSessions(); break;
            case 'endSession': endSession(el.getAttribute('data-d')); break;
            case 'endOthers': endOthers(); break;
            case 'toggleSearch': {
                searchOpen = !searchOpen;
                var bar = ov.querySelector('#nxsBar'), btn = ov.querySelector('[data-act="toggleSearch"]'), qi = ov.querySelector('#nxsQ');
                if (bar) bar.style.display = searchOpen ? '' : 'none';
                if (btn) btn.classList.toggle('on', searchOpen);
                if (searchOpen) { if (qi) qi.focus(); } else { query = ''; if (qi) qi.value = ''; filter(); }
                break;
            }
            case 'privacy': go('privacy'); break;
            case 'togglePrivate': setPrivate(!isPrivate()); break;
            case 'muted': go('muted'); break;
            case 'mtab': mutedTab = el.getAttribute('data-k'); paint(); break;
            case 'unmute': unmute(el.getAttribute('data-u')); break;
            case 'content': go('content'); break;
            case 'tune': if (typeof nxOpenTune === 'function') nxOpenTune(); break;
            case 'resetHidden':
                if (!hiddenCount()) break;
                try { localStorage.removeItem('nx_hidden_posts'); if (typeof nxState !== 'undefined') nxState.hidden.clear(); if (typeof nxScheduleRender === 'function') nxScheduleRender(); } catch (x) {}
                toast('Hidden posts are back in your feed'); paint(); break;
            case 'saver': {
                var on = !saverOn(); try { localStorage.setItem('nx_data_saver', on ? '1' : '0'); } catch (x) {}
                var sw = el.querySelector('.nxs-sw'); if (sw) sw.classList.toggle('on', on);
                // redraw the photos in the feed right now with the other size
                try { document.querySelectorAll('.feed-container .post-card').forEach(function (c) { c.__nxSig = ''; }); } catch (x) {}
                if (typeof nxScheduleRender === 'function') nxScheduleRender();
                toast(on ? 'Data saver is on' : 'Data saver is off'); break;
            }
        }
    }

   // ---------- open / close ----------
    function open() {
        css();
        if (watch) { watch.disconnect(); watch = null; }
        if (ov) { ov.remove(); ov = null; }
        stack = ['main']; query = ''; mutedTab = 'posts'; user = {}; searchOpen = false; dirty = false;
        ov = document.createElement('div'); ov.id = 'nxSetOv'; ov.addEventListener('click', onClick);
        document.body.appendChild(ov); sessList = null; paint(); loadSessions();
        requestAnimationFrame(function () { requestAnimationFrame(function () { if (ov) ov.classList.add('open'); }); });
        // The menu stays open underneath (nothing to wait for = instant). When the phone's Back button closes the menu, this closes with it.
        var menu = document.getElementById('nxMenu');
        if (menu && menu.classList.contains('open') && window.MutationObserver) {
            watch = new MutationObserver(function () { if (!menu.classList.contains('open')) close(); });
            watch.observe(menu, { attributes: true, attributeFilter: ['class'] });
        }
        // fresh data (shown instantly from the saved copy first)
        try {
            db.collection('users').doc(me()).get().then(function (s) { if (s && s.exists && ov) { user = s.data() || {}; if (!dirty) paint(); } }).catch(function () {});
        } catch (e) { /* offline */ }
    }
    function close() {
        if (watch) { watch.disconnect(); watch = null; }
        if (!ov) return; var o = ov; o.classList.remove('open'); ov = null;
        setTimeout(function () { o.remove(); }, 230);
    }
    return { open: open, close: close };
})();


/* ===== ORYZON CREATE FLOW (menu + New post) — START ===== */
;(function () {
  if (window.__ozCreate) return;
  window.__ozCreate = true;

  const I = {
    post:'<rect x="3.5" y="3.5" width="17" height="17" rx="5.5"/><path d="M12 8v8M8 12h8"/>',
    story:'<circle cx="12" cy="12" r="9" stroke-dasharray="11 3.14"/><circle cx="12" cy="12" r="4.2"/>',
    reel:'<rect x="3.5" y="3.5" width="17" height="17" rx="5.5"/><path d="M3.8 8.7h16.4M8.2 3.9l2.6 4.6M14 3.9l2.6 4.6M10.2 12v5l4.6-2.5z"/>',
    live:'<circle cx="12" cy="12" r="2.8"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
    x:'<path d="M6 6l12 12M18 6L6 18"/>',
    photo:'<rect x="3" y="4" width="18" height="16" rx="4"/><circle cx="9" cy="10" r="1.6"/><path d="M5 18l5-5 3 3 3-3 4 4"/>',
    music:'<path d="M9 17V5l11-2v12"/><circle cx="6" cy="17" r="3"/><circle cx="17" cy="15" r="3"/>',
    tag:'<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6"/>',
    pin:'<path d="M12 21s7-5.6 7-11.5a7 7 0 1 0-14 0C5 15.4 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    feel:'<circle cx="12" cy="12" r="9"/><path d="M8 14.5q4 3.5 8 0M9 9.5h.01M15 9.5h.01"/>',
    event:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M12 13v4M10 15h4"/>',
    poll:'<path d="M4 6h11M4 12h16M4 18h7"/>',
    prompt:'<path d="M21 12a9 9 0 0 1-13 8l-5 1 1.5-4.5A9 9 0 1 1 21 12z"/>',
    bg:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 8l6.5-2M12 13l9-3M12 18l7.5-2.5"/>',
    crop:'<path d="M7 2v15h15M2 7h15v15"/>',
    text:'<path d="M4 19L9 5l5 14M6 14h6M15 19v-4a3 3 0 0 1 6 0v4M15 17h6"/>',
    filter:'<circle cx="12" cy="8.5" r="5"/><circle cx="8.5" cy="15" r="5"/><circle cx="15.5" cy="15" r="5"/>',
    sticker:'<path d="M20 13l-7 7a8 8 0 1 1 7-7zM20 13c-4 0-7 3-7 7"/>',
    edit:'<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"/>',
    ai:'<path d="M11 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4M18 2l1.2 3.8L23 7l-3.8 1.2L18 12l-1.2-3.8L13 7l3.8-1.2z"/>',
    remix:'<path d="M4 10V8a3 3 0 0 1 3-3h12l-3-3M20 14v2a3 3 0 0 1-3 3H5l3 3"/>',
    nocom:'<path d="M21 12a9 9 0 0 1-13 8l-5 1 1.5-4.5A9 9 0 1 1 21 12zM8 12h8"/>',
    eye:'<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM4 4l16 16"/>',
    alt:'<rect x="3" y="5" width="18" height="14" rx="4"/><path d="M7 15l2-6 2 6M7.6 13h2.8M14 9v6h3"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    draft:'<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h4"/>',
    cam:'<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/>',
    fit:'<path d="M14 5h5v5M10 19H5v-5"/>',
    chev:'<path d="M9 5l7 7-7 7"/>',
    back:'<path d="M15 4.5L7.5 12 15 19.5"/>',
    at:'<circle cx="12" cy="12" r="3.5"/><path d="M15.5 12v1.5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8"/>',
    hash:'<path d="M5 9h15M4 15h15M10 3L8 21M16 3l-2 18"/>',
    multi:'<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M4 15V7a3 3 0 0 1 3-3h8"/>'
  };
  const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
  const $ = id => document.getElementById(id);
  const toast = m => window.nxToast ? nxToast(m) : 0;
  const soon = () => toast('Coming in the next update');
  const AUTO_PICK = true;      // tapping + opens the phone's photo picker straight away (set false to turn off)

  /* All of the old backgrounds (group.js composerBgMap) — every one is free. [key, gradient, text colour] */
  const BGS = [
    ['default','#f4f4f4','#111111'],
    ['grad1','linear-gradient(135deg,#7b2ff7,#f107a3)','#fff'],
    ['grad2','linear-gradient(135deg,#ff416c,#ff4b2b)','#fff'],
    ['grad3','linear-gradient(135deg,#0f0c29,#302b63,#24243e)','#fff'],
    ['grad4','linear-gradient(135deg,#4b1248,#f0729b)','#fff'],
    ['grad5','linear-gradient(135deg,#8e2de2,#4a00e0)','#fff'],
    ['grad6','linear-gradient(135deg,#f7971e,#ffd200)','#140f02'],
    ['grad7','linear-gradient(135deg,#00c6ff,#0072ff)','#fff'],
    ['grad8','linear-gradient(180deg,#1a1006,#7a5210,#ffd76a)','#fff'],
    ['grad9','linear-gradient(135deg,#11998e,#38ef7d)','#fff'],
    ['grad10','linear-gradient(135deg,#ee0979,#ff6a00)','#fff'],
    ['grad11','linear-gradient(135deg,#360033,#0b8793)','#fff'],
    ['grad12','linear-gradient(135deg,#1e3c72,#2a5298)','#fff'],
    ['grad13','linear-gradient(135deg,#e53935,#e35d5b)','#fff'],
    ['prem1','linear-gradient(135deg,#ffd700,#ff8c00,#8b0000)','#fff'],
    ['prem2','linear-gradient(135deg,#c0c0c0,#8a2be2,#000000)','#fff'],
    ['prem3','linear-gradient(135deg,#00f5a0,#00d9f5,#7000ff)','#fff']
  ];
  const FEEL = [['😊','Happy'],['😍','Loved'],['😎','Cool'],['🥳','Celebrating'],['😌','Relaxed'],['🙏','Blessed'],
                ['😢','Sad'],['😴','Sleepy'],['🤔','Thinking'],['😇','Grateful'],['🔥','Motivated'],['💪','Strong']];
  const EMOJI = ['😀','😂','🥹','😍','😎','🥳','😭','🙏','👏','🔥','💯','❤️','✨','🎉','👍','🙌','🤝','🌍','☀️','🌙','💪','🤲','😇','🤔'];
  let step = 'media';          // media | caption | publish
  let flow = 'photo';          // photo | text
  let bgIdx = 1, bgTimer = null, bgManual = false, layer = 0, autoPick = false;
  let current = null;          // the file shown in the big box
  const urls = new Map();
  window.nxPickedBg = null; window.nxPlace = '';
  let extra = { music: null, tags: [], poll: null };   // Music / Tag people / Poll chosen for this post
  let pv = null;                                         // audio being previewed inside a sheet

  const hasMedia = () => nxSelectedMediaFiles.length > 0;
  const order = () => flow === 'text' ? ['media', 'publish'] : ['media', 'caption', 'publish'];
  const postOpen = () => { const o = $('postOverlay'); return !!o && o.style.display === 'flex'; };

  /* ---------- mode card: Post / Story / Reel / Live ---------- */
  function go(mode) {
    if (mode === 'post') return;
    if (mode === 'reel') { toast('Coming soon'); return; }
    window.closePostOverlay();
    if (mode === 'story') openStory('your_story');
    if (mode === 'live') startLiveStudio();
  }

  /* ---------- hide the footer / header / floating buttons while the create screens are open ---------- */
  let hidden = [];
  function lockPage() {
    if (document.body.classList.contains('oz-open')) return;
    document.body.classList.add('oz-open'); document.documentElement.classList.add('oz-open');
    hidden = [];
    document.body.querySelectorAll('*').forEach(n => {
      if (n.closest('#postOverlay, #nxToast')) return;
      const p = getComputedStyle(n).position;
      if ((p === 'fixed' || p === 'sticky') && n.style.visibility !== 'hidden') { hidden.push([n, n.style.visibility]); n.style.visibility = 'hidden'; }
    });
    fitH();
  }
  function unlockPage() {
    document.body.classList.remove('oz-open'); document.documentElement.classList.remove('oz-open');
    hidden.forEach(h => h[0].style.visibility = h[1]); hidden = [];
  }
  /* the overlay is exactly as tall as the part of the screen that is really visible (above the browser's bottom toolbar) */
  function fitH() {
    const o = $('postOverlay'); if (!o) return;
    const vv = window.visualViewport;
    o.style.setProperty('--oz-h', Math.round(vv ? vv.height : window.innerHeight) + 'px');
    o.style.setProperty('--oz-top', Math.round(vv ? vv.offsetTop : 0) + 'px');
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', fitH); visualViewport.addEventListener('scroll', fitH); }
  window.addEventListener('resize', fitH);

  /* ---------- screens ---------- */
  const topBar = (title, left, right) => `
    <div class="ozc-top">
      <button type="button" class="ozc-back" data-oz="${left}" aria-label="Back">${svg('back')}</button>
      <h3>${title}</h3>
      ${right ? `<button type="button" class="ozc-next-top" data-oz="next">${right}</button>` : '<i class="ozc-back ozc-ghost"></i>'}
    </div>
    <div class="ozc-prog"></div>`;
  const modes = `<nav class="ozc-modes"><div>
      <button type="button" class="on">Post</button>
      <button type="button" data-oz="mode:story">Story</button>
      <button type="button" data-oz="mode:reel">Reel</button>
      <button type="button" data-oz="mode:live">Live</button></div></nav>`;
  const bigBtn = (label, act) => `<button type="button" class="ozc-big-btn" data-oz="${act}">${label}</button>`;
  const circBtn = (ic, act, cls) => `<button type="button" class="ozc-circ${cls ? ' ' + cls : ''}" data-oz="${act}">${svg(ic)}</button>`;

  function build() {
    let ov = $('postOverlay');
    /* stale copy left on <body> by an earlier visit: drop it, keep the fresh one from the page */
    document.querySelectorAll('#postOverlay').forEach(x => { if (x !== ov && x.parentNode === document.body) x.remove(); });
    ov = $('postOverlay');
    if (!ov || ov.classList.contains('ozc')) return;
    ov.classList.add('ozc');
    document.body.appendChild(ov);   /* move out of the page so nothing from the feed can sit around it */
    const opts = [['photo','Photos / Videos','Choose from your gallery','pick','om'],['cam','Camera','Take a photo or video','camera','om'],
                  ['music','Music','Add a sound','music'],['tag','Tag people','Mention who is in it','tag'],
                  ['pin','Location','Where was this?','place'],['feel','Feeling','How are you feeling?','feel'],['poll','Poll','Ask your followers','poll']];
    ov.innerHTML = `
    <section class="ozs" data-s="media">
      ${topBar('New post','close','Next')}
      <div class="ozc-body">
        <div class="ozc-big typing" id="ozcBig">
          <div class="ozc-bgl" id="ozcBgA"></div><div class="ozc-bgl" id="ozcBgB"></div>
          <div class="ozc-tin" id="ozcTSlot"></div>
          <div class="ozc-sws" id="ozcSws">
            <button type="button" class="ozc-arrow" id="ozcArrow" data-oz="swslide" aria-label="More colours">${svg('chev')}</button>
            <div class="ozc-sscroll" id="ozcSsc"></div>
          </div>
          <div class="ozc-mbox" id="ozcMbox"></div>
        </div>
        <div class="ozc-strip" id="mediaPreview"></div>
        <div class="ozc-list" id="ozcOpts">${opts.map(t => `<button type="button" class="${t[4] ? 'ozc-' + t[4] : ''}" data-oz="${t[3]}">
          <i>${svg(t[0])}</i><span><b>${t[1]}</b><small${t[3] === 'place' ? ' id="ozcLocSub"' : t[3] === 'feel' ? ' id="ozcFeelSub"' : ' data-sub="' + t[3] + '"'}>${t[2]}</small></span><q>${svg('chev')}</q></button>`).join('')}</div>
      </div>
      ${modes}
    </section>

    <section class="ozs" data-s="caption">
      ${topBar('Caption','back','Next')}
      <div class="ozc-body ozc-capbody">
        <div class="ozc-thumbs" id="ozcThumbs"></div>
        <div id="ozcCapSlot" class="ozc-capslot"></div>
        <div class="ozc-bar ozc-cap-tools">
          ${circBtn('at','type:@')}${circBtn('hash','type:#')}${circBtn('feel','emoji')}
          <u></u><small class="ozc-cnt">0 / 2200</small></div>
      </div>
      <div class="ozc-foot">${bigBtn('Next','next')}</div>
    </section>

    <section class="ozs" data-s="publish">
      ${topBar('Ready to share?','back','')}
      <div class="ozc-body ozc-pubbody">
        <div class="ozc-hero" id="ozcHero"></div>
        <div class="ozc-stack" id="ozcStack"></div>
        <div class="ozc-hcap" id="ozcHCap"></div>
        <div class="ozc-meta" id="ozcMeta"></div>
        <h4>Publish to</h4>
        <div class="ozc-tiles">
          <label><input type="radio" name="postType" value="normal" checked><span><i>${svg('tag')}</i><b>Timeline</b><small>Your profile and followers’ feeds</small></span></label>
          <label><input type="radio" name="postType" value="business"><span><i>${svg('event')}</i><b>Showcase</b><small>Your shop, for your business</small></span></label>
        </div>
        <div class="ozc-rows">
          <button type="button" data-oz="later">${svg('globe')}<span>Audience</span><em>Everyone</em>${svg('chev')}</button>
          <button type="button" data-oz="later">${svg('clock')}<span>Schedule</span><em>Now</em>${svg('chev')}</button>
        </div>
      </div>
      <div class="ozc-foot"><button type="button" class="publish-btn" onclick="publishPost()">Share now</button></div>
    </section>

    <input type="file" id="fileUpload" hidden accept="image/*,video/*" multiple onchange="previewMedia(this)">
    <input type="file" id="ozcCamera" hidden accept="image/*,video/*" capture="environment" onchange="previewMedia(this)">`;

    const ta = document.createElement('textarea');
    ta.id = 'postText'; ta.maxLength = 2200;
    $('ozcTSlot').appendChild(ta);
    $('ozcSsc').innerHTML = BGS.map((b, k) => `<button type="button" class="ozc-swb${k === 0 ? ' def' : ''}" data-oz="bg:${k}" style="background:${b[1]}" aria-label="${b[0]}"></button>`).join('');
    $('ozcSsc').addEventListener('scroll', arrowDir);
  }

  /* ---------- steps ---------- */
  function show(s) {
    step = s;
    const ov = $('postOverlay');
    ov.querySelectorAll('.ozs').forEach(x => x.classList.toggle('on', x.dataset.s === s));
    const at = s === 'media' ? 1 : s === 'caption' ? 2 : 3;
    ov.querySelectorAll(`.ozs[data-s="${s}"] .ozc-prog`).forEach(p =>
      p.innerHTML = [1, 2, 3].map(k => `<i class="${k <= at ? 'f' : ''}"></i>`).join(''));
    const ta = $('postText');
    if (s === 'media') {
      $('ozcTSlot').appendChild(ta); ta.className = 'ozc-ta-t'; ta.style.height = ''; ta.placeholder = "What's on your mind?";
      window.nxRenderMediaPreview(); sizeTA(); arrowDir();
    } else { stopFade(); }
    if (s === 'caption') { $('ozcCapSlot').appendChild(ta); ta.className = 'ozc-ta-c'; ta.style.height = ''; ta.placeholder = 'Write a caption…'; paintThumbs(); setTimeout(() => ta.focus(), 120); }
    if (s === 'publish') paintPublish();
    updCount();
    const body = ov.querySelector(`.ozs[data-s="${s}"] .ozc-body`); if (body) body.scrollTop = 0;
  }
  function next() {
    if (step === 'media') {
      if (hasMedia()) { flow = 'photo'; return show('caption'); }
      if ($('postText').value.trim() || extra.poll) { flow = 'text'; return show('publish'); }
      return toast('Write something, select a photo or add a poll');
    }
    if (step === 'caption') return show('publish');
  }
  function back() {
    if (step === 'publish') return show(flow === 'text' ? 'media' : 'caption');
    if (step === 'caption') return show('media');
    window.closePostOverlay();
  }

  /* ---------- backgrounds (text post) ---------- */
  function paintBg(k) {
    const b = BGS[k], A = $('ozcBgA'), B = $('ozcBgB'); if (!A) return;
    const on = layer ? B : A, off = layer ? A : B;
    on.style.background = b[1]; on.style.opacity = 1; off.style.opacity = 0; layer ^= 1;
    $('ozcBig').style.setProperty('--oz-ink', b[2]);
    document.querySelectorAll('.ozc-swb').forEach((x, i) => x.classList.toggle('sel', i === k));
    const sel = document.querySelectorAll('.ozc-swb')[k], sc = $('ozcSsc');
    if (sel && sc && !bgManual) sc.scrollTo({ left: Math.max(0, sel.offsetLeft - 8), behavior: 'smooth' });
  }
  function stopFade() { clearInterval(bgTimer); bgTimer = null; }
  function startFade() {
    stopFade();
    if (bgManual || step !== 'media' || hasMedia() || ($('postText') && $('postText').value)) return;
    bgTimer = setInterval(() => { bgIdx = bgIdx % (BGS.length - 1) + 1; paintBg(bgIdx); }, 2600);
  }
  function arrowDir() {
    const sc = $('ozcSsc'), a = $('ozcArrow'); if (!sc || !a) return;
    a.classList.toggle('back', sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 4);
  }
  function sizeTA() {
    const t = $('postText'); if (!t || !t.classList.contains('ozc-ta-t')) return;
    const big = $('ozcBig'), has = !!t.value;
    big.classList.toggle('has', has);
    t.style.height = '40px';
    if (has) t.style.height = Math.min(t.scrollHeight, big.clientHeight - 110) + 'px';
  }

  /* ---------- big box + numbered thumbnails ---------- */
  function urlOf(f) { if (!urls.has(f)) urls.set(f, URL.createObjectURL(f)); return urls.get(f); }
  const mediaTag = f => f.type.startsWith('video')
    ? `<video src="${urlOf(f)}" muted playsinline preload="metadata"></video>`
    : `<img src="${urlOf(f)}" alt="">`;

  window.nxRenderMediaPreview = function () {
    const grid = $('mediaPreview'), big = $('ozcBig');
    if (!grid || !big) return;
    const files = nxSelectedMediaFiles;
    urls.forEach((u, f) => { if (!files.includes(f)) { URL.revokeObjectURL(u); urls.delete(f); } });
    if (!files.includes(current)) current = files.slice().sort((a, b) => b.lastModified - a.lastModified)[0] || null;
    const at = files.indexOf(current);
    big.classList.toggle('typing', !files.length);
    const sec = big.closest('.ozs'); if (sec) sec.classList.toggle('has-media', files.length > 0);
    if (files.length) stopFade(); else if (step === 'media') { paintBg(bgIdx); startFade(); }
    $('ozcMbox').innerHTML = current
      ? mediaTag(current) + `<span class="ozc-count">${at + 1} / ${files.length}</span>
          ${circBtn('fit','fit','ozc-fit')}${circBtn('x','remove:' + at,'ozc-del')}`
      : '';
    const v = big.querySelector('video'); if (v) v.controls = true;
    grid.innerHTML = files.length
      ? files.map((f, i) => `<button type="button" class="ozc-th${f === current ? ' on' : ''}" data-oz="show:${i}">${mediaTag(f)}<b>${i + 1}</b></button>`).join('') +
        `<button type="button" class="ozc-th ozc-plus" data-oz="pick">+</button>`
      : '';
  };

  const basePreview = window.previewMedia;
  window.previewMedia = function (input) {
    const before = nxSelectedMediaFiles.length;
    basePreview(input);
    const added = nxSelectedMediaFiles.slice(before).sort((a, b) => b.lastModified - a.lastModified);
    if (added[0]) current = added[0];
    flow = 'photo';
    window.nxRenderMediaPreview();
    if (step === 'caption') paintThumbs();
  };

  /* ---------- caption / publish painting ---------- */
  function paintThumbs() {
    $('ozcThumbs').innerHTML = nxSelectedMediaFiles.map(f => `<span class="ozc-t">${mediaTag(f)}</span>`).join('') +
      `<button type="button" class="ozc-t ozc-plus" data-oz="pick">+</button>`;
  }
  const esc = s => window.nxEsc ? nxEsc(s) : String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
  const ring = inner => `<span class="ozc-avr"><i></i><span>${inner}</span></span>`;   /* the Oryzon avatar: gold ring behind a dark disc */
  function paintPublish() {
    const files = nxSelectedMediaFiles, t = $('postText').value.trim();
    if (flow === 'text') {
      $('ozcHero').innerHTML = ring(`<span class="ozc-aaH" style="background:${BGS[bgIdx][1]};color:${BGS[bgIdx][2]}">Aa</span>`);
      $('ozcStack').innerHTML = '';
    } else {
      $('ozcHero').innerHTML = ring(mediaTag(files[0]));
      const show = Math.min(files.length, 5), extra = files.length - show;
      let h = '';
      if (files.length > 1) for (let k = 0; k < show; k++) {
        h += (k === show - 1 && extra > 0) ? `<span class="ozc-sc more">+${extra + 1}</span>` : `<span class="ozc-sc">${mediaTag(files[k])}</span>`;
      }
      $('ozcStack').innerHTML = h + (files.length > 1 ? `<small>${files.length} photos</small>` : '');
    }
    $('ozcHCap').innerHTML = t ? `<span>${esc(t)}</span>${svg('edit')}` : '';
    $('ozcHCap').dataset.oz = 'editcap';
    $('ozcMeta').innerHTML = (window.nxPlace ? `<span>${svg('pin')}${esc(window.nxPlace)}</span>` : '') +
      (extra.music ? `<span>${svg('music')}${esc(extra.music.name)}</span>` : '') +
      (extra.tags.length ? `<span>${svg('tag')}${extra.tags.length} tagged</span>` : '') +
      (extra.poll ? `<span>${svg('poll')}Poll</span>` : '');
  }
  function updCount() {
    const n = ($('postText') ? $('postText').value.length : 0) + ' / 2200';
    document.querySelectorAll('.ozc-cnt').forEach(x => x.textContent = n);
  }

  /* ---------- overlay open / close / publish wrappers ---------- */
  const baseOpen = window.openPostOverlay;
  window.openPostOverlay = function () {
    build();
    baseOpen();
    flow = 'photo'; bgIdx = 1; bgManual = false; current = null;
    window.nxPickedBg = null; window.nxPlace = '';
    $('postText').value = '';
    const L = $('ozcLocSub'); if (L) L.textContent = 'Where was this?';
    const F = $('ozcFeelSub'); if (F) F.textContent = 'How are you feeling?';
    extra = { music: null, tags: [], poll: null }; window.nxPostExtra = null; refreshSubs();
    lockPage();
    show('media');
    if (autoPick && AUTO_PICK) { try { $('fileUpload').click(); } catch (e) {} }
    autoPick = false;
  };
  const baseClose = window.closePostOverlay;
  window.closePostOverlay = function () {
    if ($('postOverlay')) baseClose();
    current = null; stopFade(); closeSheet(); extra = { music: null, tags: [], poll: null }; window.nxPostExtra = null;
    window.nxPickedBg = null; window.nxPlace = '';
    if ($('postText')) $('postText').value = '';
    if ($('mediaPreview')) window.nxRenderMediaPreview();
    unlockPage();
  };
  const basePublish = window.publishPost;
  window.publishPost = async function () {
    const btn = document.querySelector('#postOverlay .publish-btn');
    if (btn && btn.disabled) return;
    window.nxPickedBg = (flow === 'text' && !hasMedia() && bgIdx > 0) ? BGS[bgIdx][0] : null;
    try {
      const x = {};
      if (extra.music) {
        let m = extra.music;
        if (m.file) { if (btn) { btn.textContent = 'Uploading...'; btn.disabled = true; } m = { name: m.name, url: (await nxUploadOneFile(m.file)).url, source: m.source }; }
        x.music = { name: m.name, url: m.url, source: m.source };
      }
      if (extra.tags.length) x.taggedUsers = extra.tags.map(t => t.username);
      if (extra.poll) { x.poll = { question: extra.poll.q, options: extra.poll.opts, endsAt: Date.now() + extra.poll.days * 86400000 }; x.pollVotes = {}; }
      window.nxPostExtra = Object.keys(x).length ? x : null;
    } catch (err) { if (btn) { btn.textContent = 'Share now'; btn.disabled = false; } return alert('Could not upload the sound: ' + err.message); }
    await basePublish();
    window.nxPostExtra = null;
    if (btn) { btn.textContent = 'Share now'; btn.disabled = false; }
  };
  /* leaving the page by the router: never leave the overlay or the locked state behind */
  document.addEventListener('nexus:routechange', () => {
    document.querySelectorAll('body > #postOverlay').forEach(x => x.remove());
    unlockPage();
  });

  function typeIn(str) {
    const t = $('postText');
    t.setRangeText(str, t.selectionStart, t.selectionEnd, 'end');
    t.dispatchEvent(new Event('input', { bubbles: true }));
    t.focus();
  }

  /* ---------- sheets: Feeling, Location, Emoji ---------- */
  function closeSheet() { stopPv(); if (rec && rec.state === 'recording') { rec.onstop = null; try { rec.stop(); recStream.getTracks().forEach(t => t.stop()); } catch (e) {} clearInterval(recTimer); } const s = $('ozcSheet'); if (s) s.remove(); }
  function sheet(title, body) {
    closeSheet();
    const s = document.createElement('div'); s.id = 'ozcSheet';
    s.innerHTML = `<div class="ozc-sheet-in"><i class="ozc-grab"></i>
      <div class="ozc-sh-top"><b>${title}</b><button type="button" class="ozc-x" data-oz="sheet-close">${svg('x')}</button></div>${body}</div>`;
    $('postOverlay').appendChild(s);
  }
  function openFeel() {
    sheet('How are you feeling?', `<div class="ozc-feel">${FEEL.map((f, i) =>
      `<button type="button" data-oz="sheet-feel:${i}"><span>${f[0]}</span><small>${f[1]}</small></button>`).join('')}</div>`);
  }
  function pickFeel(i) {
    const t = $('postText'), tag = ` — feeling ${FEEL[i][0]} ${FEEL[i][1]}`;
    t.value = t.value.replace(/ — feeling .*$/, '') + tag;
    t.dispatchEvent(new Event('input', { bubbles: true }));
    const F = $('ozcFeelSub'); if (F) F.textContent = FEEL[i][0] + ' ' + FEEL[i][1];
    closeSheet();
  }
  function openEmoji() {
    sheet('Emoji', `<div class="ozc-emo">${EMOJI.map(e => `<button type="button" data-oz="sheet-emoji:${e}">${e}</button>`).join('')}</div>`);
  }
  function openPlace() {
    sheet('Add location', `<input id="ozcPlace" class="ozc-in" type="text" maxlength="80" placeholder="Search or type a place" value="${(window.nxPlace || '').replace(/"/g, '&quot;')}">
      <button type="button" class="ozc-save" data-oz="sheet-place">Save location</button>
      ${window.nxPlace ? '<button type="button" class="ozc-link" data-oz="sheet-place-clear">Remove location</button>' : ''}`);
    setTimeout(() => $('ozcPlace') && $('ozcPlace').focus(), 50);
  }
  function savePlace() {
    window.nxPlace = ($('ozcPlace').value || '').trim().slice(0, 80);
    const L = $('ozcLocSub'); if (L) L.textContent = window.nxPlace || 'Where was this?';
    closeSheet();
  }


  /* ---------- Music / Tag people / Poll ---------- */
  function refreshSubs() {
    const set = (k, v, d) => { const e = document.querySelector('#postOverlay [data-sub="' + k + '"]'); if (e) e.textContent = v || d; };
    set('music', extra.music && extra.music.name, 'Add a sound');
    set('tag', extra.tags.length && extra.tags.map(t => '@' + t.username).join(', '), 'Mention who is in it');
    set('poll', extra.poll && extra.poll.q, 'Ask your followers');
  }
  function stopPv() { if (pv) { try { pv.pause(); } catch (e) {} pv = null; } document.querySelectorAll('.ozc-play.on').forEach(b => b.classList.remove('on')); }
  function tallSheet(title, body, foot) {
    sheet(title, `<div class="ozc-sh-body">${body}</div>${foot || ''}`);
    $('ozcSheet').classList.add('tall');
  }
  const fmt = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');

  /* Music: Oryzon Library (Firestore collection musicLibrary), upload, record voice */
  let musicTab = 'lib', rec = null, recChunks = [], recTimer = null, recSecs = 0, recStream = null;
  function musicSheet() {
    const tabs = [['lib','Library'],['up','Upload'],['rec','Record']];
    tallSheet('Music', `<div class="ozc-tabs">${tabs.map(t => `<button type="button" class="${t[0] === musicTab ? 'on' : ''}" data-oz="mtab:${t[0]}">${t[1]}</button>`).join('')}</div>
      <div id="ozcMusicBody"></div>`,
      extra.music ? `<div class="ozc-cur">${svg('music')}<span>${esc(extra.music.name)}</span><button type="button" data-oz="music-clear">Remove</button></div>` : '');
    paintMusic();
  }
  async function paintMusic() {
    const b = $('ozcMusicBody'); if (!b) return;
    stopPv();
    if (musicTab === 'lib') {
      b.innerHTML = '<p class="ozc-note">Loading…</p>';
      let list = [];
      try { const q = await db.collection('musicLibrary').limit(60).get(); q.forEach(d => { const x = d.data(); if (x.url) list.push({ name: x.title || x.name || 'Untitled', artist: x.artist || '', url: x.url }); }); } catch (e) {}
      if (!$('ozcMusicBody') || musicTab !== 'lib') return;
      $('ozcMusicBody').innerHTML = list.length
        ? list.map((t, i) => `<div class="ozc-trk"><button type="button" class="ozc-play" data-oz="mplay:${encodeURIComponent(t.url)}">${svg('music')}</button>
            <span><b>${esc(t.name)}</b><small>${esc(t.artist || 'Oryzon Library')}</small></span>
            <button type="button" class="ozc-use" data-oz="muse:${i}">Use</button></div>`).join('')
        : '<p class="ozc-note">The Oryzon Library is empty for now. Upload a sound or record your voice.</p>';
      window.__ozLib = list;
    } else if (musicTab === 'up') {
      b.innerHTML = `<button type="button" class="ozc-drop" data-oz="mpick">${svg('music')}<b>Choose an audio file</b><small>MP3, M4A, WAV</small></button>
        <input type="file" id="ozcAudio" hidden accept="audio/*">`;
      $('ozcAudio').onchange = e => { const f = e.target.files[0]; if (!f) return; extra.music = { name: f.name.replace(/\.[^.]+$/, '').slice(0, 60), file: f, source: 'Original audio' }; refreshSubs(); closeSheet(); };
    } else {
      b.innerHTML = `<div class="ozc-rec"><button type="button" class="ozc-recbtn" id="ozcRecBtn" data-oz="mrec">${svg('music')}</button>
        <b id="ozcRecT">0:00</b><small id="ozcRecS">Tap to record your voice</small></div>`;
    }
  }
  async function toggleRec() {
    const btn = $('ozcRecBtn'); if (!btn) return;
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recChunks = []; recSecs = 0;
      rec = new MediaRecorder(recStream);
      rec.ondataavailable = e => { if (e.data.size) recChunks.push(e.data); };
      rec.onstop = () => {
        clearInterval(recTimer); recStream.getTracks().forEach(t => t.stop());
        const type = rec.mimeType || 'audio/webm', f = new File(recChunks, 'voice-' + Date.now() + (type.includes('mp4') ? '.m4a' : '.webm'), { type });
        extra.music = { name: 'Voice note', file: f, source: 'Voice' }; refreshSubs(); closeSheet();
      };
      rec.start(); btn.classList.add('on'); $('ozcRecS').textContent = 'Recording… tap to stop';
      recTimer = setInterval(() => { recSecs++; const t = $('ozcRecT'); if (t) t.textContent = fmt(recSecs); if (recSecs >= 60) rec.stop(); }, 1000);
    } catch (e) { toast('Microphone is not available'); }
  }

  /* Tag people */
  let tagTimer = null;
  function tagSheet() {
    tallSheet('Tag people', `<input id="ozcTagQ" class="ozc-in" type="text" placeholder="Search by username" autocomplete="off">
      <div class="ozc-chips" id="ozcTagChips"></div><div id="ozcTagRes"></div>`,
      `<div class="ozc-foot2"><button type="button" class="ozc-save" data-oz="sheet-close">Done</button></div>`);
    paintTagChips();
    $('ozcTagQ').addEventListener('input', e => { clearTimeout(tagTimer); tagTimer = setTimeout(() => tagSearch(e.target.value), 250); });
    setTimeout(() => $('ozcTagQ') && $('ozcTagQ').focus(), 60);
  }
  function paintTagChips() {
    const c = $('ozcTagChips'); if (!c) return;
    c.innerHTML = extra.tags.map((t, i) => `<button type="button" data-oz="tagdel:${i}">@${esc(t.username)} ${svg('x')}</button>`).join('');
    refreshSubs();
  }
  async function tagSearch(v) {
    const q = v.trim().toLowerCase().replace(/^@/, ''), r = $('ozcTagRes'); if (!r) return;
    if (!q) { r.innerHTML = ''; return; }
    let out = [];
    try {
      const snap = await db.collection('users').orderBy(firebase.firestore.FieldPath.documentId()).startAt(q).endAt(q + '\uf8ff').limit(12).get();
      snap.forEach(d => { if (d.id !== currentUser) { const x = d.data(); out.push({ username: d.id, fullName: x.fullName || d.id, pic: x.userProfilePic || '' }); } });
    } catch (e) {}
    if (!$('ozcTagRes')) return;
    window.__ozTagRes = out;
    r.innerHTML = out.length ? out.map((u, i) => `<button type="button" class="ozc-usr" data-oz="tagadd:${i}">
        <img src="${esc(u.pic || (window.NX_AV_BRAND || ''))}" alt=""><span><b>${esc(u.fullName)}</b><small>@${esc(u.username)}</small></span>
        ${extra.tags.some(t => t.username === u.username) ? svg('chev') : ''}</button>`).join('') : '<p class="ozc-note">No one found</p>';
  }

  /* Poll: live preview */
  let pollDraft = null;
  function pollSheet() {
    pollDraft = extra.poll ? { q: extra.poll.q, opts: extra.poll.opts.slice(), days: extra.poll.days } : { q: '', opts: ['', ''], days: 1 };
    tallSheet('Poll', `<div class="ozc-pprev" id="ozcPPrev"></div>
      <input id="ozcPQ" class="ozc-in" type="text" maxlength="120" placeholder="Ask a question" value="${esc(pollDraft.q)}">
      <div id="ozcPOpts"></div>
      <button type="button" class="ozc-link" id="ozcPAdd" data-oz="padd">+ Add option</button>
      <div class="ozc-chips2" id="ozcPDays">${[[1,'24 hours'],[3,'3 days'],[7,'7 days']].map(d => `<button type="button" class="${pollDraft.days === d[0] ? 'on' : ''}" data-oz="pdays:${d[0]}">${d[1]}</button>`).join('')}</div>`,
      `<div class="ozc-foot2"><button type="button" class="ozc-save" data-oz="psave">Add poll</button>${extra.poll ? '<button type="button" class="ozc-link" data-oz="pclear">Remove poll</button>' : ''}</div>`);
    paintPollOpts(); paintPollPrev();
    $('ozcPQ').addEventListener('input', e => { pollDraft.q = e.target.value; paintPollPrev(); });
  }
  function paintPollOpts() {
    $('ozcPOpts').innerHTML = pollDraft.opts.map((o, i) => `<div class="ozc-popt"><input class="ozc-in" type="text" maxlength="60" data-pi="${i}" placeholder="Option ${i + 1}" value="${esc(o)}">
      ${pollDraft.opts.length > 2 ? `<button type="button" data-oz="pdel:${i}">${svg('x')}</button>` : ''}</div>`).join('');
    $('ozcPOpts').querySelectorAll('input').forEach(inp => inp.addEventListener('input', e => { pollDraft.opts[+e.target.dataset.pi] = e.target.value; paintPollPrev(); }));
    const a = $('ozcPAdd'); if (a) a.style.display = pollDraft.opts.length >= 4 ? 'none' : '';
  }
  function paintPollPrev() {
    const p = $('ozcPPrev'); if (!p) return;
    p.innerHTML = `<b>${esc(pollDraft.q || 'Your question')}</b>` + pollDraft.opts.map((o, i) => `<span><i></i>${esc(o || 'Option ' + (i + 1))}</span>`).join('');
  }
  function savePoll() {
    const q = pollDraft.q.trim(), opts = pollDraft.opts.map(o => o.trim()).filter(Boolean);
    if (!q) return toast('Write your question');
    if (opts.length < 2) return toast('Add at least two options');
    extra.poll = { q: q, opts: opts, days: pollDraft.days }; refreshSubs(); closeSheet();
  }

  /* ---------- events ---------- */
  document.addEventListener('input', e => {
    if (e.target.id !== 'postText') return;
    updCount();
    if (e.target.classList.contains('ozc-ta-t')) sizeTA();
    if (e.target.value) stopFade(); else startFade();
  });

  document.addEventListener('click', e => {
    /* the + button: its own onclick opens the overlay; we only note that the photo picker may open with it */
    if (e.target.closest('[onclick*="openPostOverlay"]')) { autoPick = true; setTimeout(() => { autoPick = false; }, 400); return; }
    const el = e.target.closest('#postOverlay [data-oz]');
    if (!el) return;
    const k = el.dataset.oz, c = k.indexOf(':'), act = c < 0 ? k : k.slice(0, c), arg = c < 0 ? '' : k.slice(c + 1);
    if (act === 'mode') go(arg);
    else if (act === 'close') window.closePostOverlay();
    else if (act === 'back') back();
    else if (act === 'next') next();
    else if (act === 'pick') $('fileUpload').click();
    else if (act === 'camera') $('ozcCamera').click();
    else if (act === 'swslide') { const sc = $('ozcSsc'); if (sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 4) sc.scrollTo({ left: 0, behavior: 'smooth' }); else sc.scrollBy({ left: sc.clientWidth * .8, behavior: 'smooth' }); }
    else if (act === 'show') { current = nxSelectedMediaFiles[+arg]; window.nxRenderMediaPreview(); }
    else if (act === 'remove') nxRemoveMediaAt(+arg);
    else if (act === 'fit') $('ozcBig').classList.toggle('contain');
    else if (act === 'type') typeIn(arg);
    else if (act === 'bg') { bgManual = true; stopFade(); bgIdx = +arg; $('ozcBig').classList.add('quick'); paintBg(bgIdx); }
    else if (act === 'editcap') show(flow === 'text' ? 'media' : 'caption');
    else if (act === 'feel') openFeel();
    else if (act === 'emoji') openEmoji();
    else if (act === 'place') openPlace();
    else if (act === 'music') musicSheet();
    else if (act === 'tag') tagSheet();
    else if (act === 'poll') pollSheet();
    else if (act === 'mtab') { musicTab = arg; musicSheet(); }
    else if (act === 'mpick') $('ozcAudio').click();
    else if (act === 'mrec') toggleRec();
    else if (act === 'mplay') { const u = decodeURIComponent(arg); if (pv && pv.src === u && !pv.paused) { stopPv(); } else { stopPv(); pv = new Audio(u); pv.play().catch(() => toast('Cannot play this sound')); el.classList.add('on'); pv.onended = stopPv; } }
    else if (act === 'muse') { const t = (window.__ozLib || [])[+arg]; if (t) { extra.music = { name: t.name, url: t.url, source: 'Oryzon Library' }; refreshSubs(); closeSheet(); } }
    else if (act === 'music-clear') { extra.music = null; refreshSubs(); closeSheet(); }
    else if (act === 'tagadd') { const u = (window.__ozTagRes || [])[+arg]; if (u && !extra.tags.some(t => t.username === u.username)) { extra.tags.push(u); paintTagChips(); tagSearch($('ozcTagQ').value); } }
    else if (act === 'tagdel') { extra.tags.splice(+arg, 1); paintTagChips(); tagSearch($('ozcTagQ').value); }
    else if (act === 'padd') { if (pollDraft.opts.length < 4) { pollDraft.opts.push(''); paintPollOpts(); paintPollPrev(); } }
    else if (act === 'pdel') { pollDraft.opts.splice(+arg, 1); paintPollOpts(); paintPollPrev(); }
    else if (act === 'pdays') { pollDraft.days = +arg; document.querySelectorAll('#ozcPDays button').forEach(b => b.classList.toggle('on', b.dataset.oz === 'pdays:' + arg)); }
    else if (act === 'psave') savePoll();
    else if (act === 'pclear') { extra.poll = null; refreshSubs(); closeSheet(); }
    else if (act === 'later') soon();
    else if (act === 'sheet-close') closeSheet();
    else if (act === 'sheet-feel') pickFeel(+arg);
    else if (act === 'sheet-emoji') { closeSheet(); typeIn(arg); }
    else if (act === 'sheet-place') { savePlace(); if (step === 'publish') paintPublish(); }
    else if (act === 'sheet-place-clear') { window.nxPlace = ''; const L = $('ozcLocSub'); if (L) L.textContent = 'Where was this?'; closeSheet(); }
  }, true);
})();
/* ===== ORYZON CREATE FLOW — END ===== */
