/* ============================================================
   NEXUS SPA ROUTER — router.js  (v1.1)
   ------------------------------------------------------------
   Hybrid/incremental SPA navigation layer.

   v1.1 CHANGES:
   - PAGE_SCRIPTS['social.html'] = 'social.js' yanzu YANA nan.
     Wannan shine karo na farko wani page ya sami dedicated
     script bundle — kafin haka DUK page logic (init/destroy/
     registerPage) yana zaune a WAJEN #page-content a matsayin
     inline <script>, wanda BAI TABA gudana ba lokacin SPA
     navigation (fetch + innerHTML swap baya gudanar da <script>
     tags, kuma abin da ke WAJEN #page-content ma baya cikin
     extracted content dinsa tun farko). Sauran pages (chats,
     services, videos, shop, me) suna bukatar irin wannan
     magani — kowanne zai kara layin sa a nan lokacin da aka
     fitar da nasa logic zuwa external .js file.
   ============================================================ */

(function () {
    "use strict";

    if (window.NexusRouter) return; // prevent double-init if included twice

    /* Return-to-link: after login / registration / onboarding, send the user back to the page they originally opened (e.g. a group invite). */
    try {
        var nxF = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
        if (['login.html', 'index.html', 'onboarding.html', 'forgot-password.html', 'group.html'].indexOf(nxF) < 0 && localStorage.getItem('nexus_user_session') && localStorage.getItem('nexus_next')) {
            var nxO = JSON.parse(localStorage.getItem('nexus_next'));
            localStorage.removeItem('nexus_next');
            if (nxO && nxO.u && Date.now() - nxO.t < 86400000 && /^[A-Za-z0-9_\-]+\.html(\?[A-Za-z0-9_\-=&%.]*)?$/.test(nxO.u)) { location.replace(nxO.u); return; }
        }
    } catch (e) {}
   
   if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js').catch((err) => {
                console.error('SW registration failed:', err);
            });
        });
    }

    // ------------------------------------------------------------
    // 1) CONFIG — map each route to its page-specific script file.
    //    Add an entry here whenever a page gets its own JS module.
    //    Leave it out if the page has no dedicated script yet.
    // ------------------------------------------------------------
    // Kowace entry na iya zama string guda daya, KO array na strings
    // (misali services.html yana bukatar html2canvas + nearme-engine.js
    // su loda KAFIN services.js, domin services.js yana amfani da su
    // nan take a init).
    // Kowace entry na iya zama string guda daya, KO array na strings
    // (misali services.html yana bukatar html2canvas + nearme-engine.js
    // su loda KAFIN services.js, domin services.js yana amfani da su
    // nan take a init).
    const PAGE_SCRIPTS = {
        // social.html (shafin farko) yana loda wadannan firebase 10.7.1
        // scripts a NATIVE (duba <script> tags a karshen social.html) —
        // an lissafa su a nan domin router ya san sun rigaya sun loda,
        // don haka wata page (misali health.html) da take bukatar
        // wadannan firebase URLs iri daya BA ZA TA sake dora su ba
        // (wanda ke haddasa jinkiri idan ba a lissafa su ba).
        'social.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-analytics-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js',
            'nexus-core.js', 'post-card-template.js?v=2', 'social.js', 'nexus-algorithm.js'
        ],
        // services.html yana bukatar firebase compat SDKs + nexus-core.js
        // (domin db/firebase/currentUser/storage/analytics globals) +
        // currency-data.js, DUK KAFIN services.js — services.js da kansa
        // ya bayyana wannan dogaro a sharhin sa amma a da PAGE_SCRIPTS
        // yana loda 'services.js' KADAI, shi ya haddasa initServicesPage()
        // ya fadi da ReferenceError (an kama a try/catch, shiru) duk
        // lokacin SPA navigation zuwa services.html — content baya
        // nunawa sai an yi full refresh (wanda ke loda komai daidai
        // order daga <script> tags na asali).
        'services.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-analytics-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js',
            'nexus-core.js', 'currency-data.js', 'nx-shared.js', 'services.js'
        ],
        'chats.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'footer.js?v=4',
            'chats.js?v=13'
        ],
        // chat-interior.html yana bukatar firebase compat SDKs (iri daya
        // da chats.html, 10.7.1, domin kaucewa "Firebase already defined"
        // idan an SPA-nav zuwa nan ba tare da an taba bude chats.html
        // tukuna ba) + call/video-call engines, DUK KAFIN chat-interior.js.
        // ffmpeg.wasm BA A NAN — chat-interior.js na lazy-load shi da kansa
        // (getFFmpeg()) kawai idan an fara tura bidiyo, domin kada ya jinkirta
        // bayyanar chat history a duk lokacin da aka bude wannan chat.
        'chat-interior.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'call.js',
            'video-call.js',
            'chat-interior.js'
        ],
        // group.html yana bukatar firebase compat SDKs + post-card-template.js
        // su gama loda KAFIN group.js ya fara gudana (yana amfani da su nan
        // take a top-level, ba a cikin wani listener ba).
        'group.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
          'media-upload.js?v=20261020',
           'chat-composer.js',
           'post-card-template.js?v=2',
            'group.js?v=23'
        ],
        // pages.html (na "Pages", ba na kowace group tab a chats.html ba) —
        // dogaro iri daya da group.html: firebase compat SDKs + post-card-
        // template.js su gama loda KAFIN pages.js.
        'pages.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'post-card-template.js?v=2',
            'pages.js?v=10'
        ],
        'channels.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'channels.js?v=10'
        ],
        // status.html yana amfani da firebase 9.22.0 (ba 10.12.2 ba kamar
        // sauran pages) domin haka ne ainihin file dinsa ya kasance tun
        // farko — an bar shi haka don kaucewa canza halayyar da ba a
        // bukata ba.
        'status.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage-compat.js',
            'status.js'
        ],
        // MUHIMMI: videos.html/me.html/nexus-feed.html YANZU suna
        // amfani da nexus-core.js (iri daya da social.html) domin
        // firebase.initializeApp()/db/storage/analytics/currentUser —
        // videos.js/me.js/nexus-feed.js BA SA sake yin firebase.
        // initializeApp() na kansu kuma. An daidaita duk uku zuwa
        // EXACT SAME firebase 10.7.1 URLs (kalma-da-kalma iri daya da
        // na social.html a sama) domin loadedScripts Set (wanda ke
        // dedup ta hanyar URL string) ya gane su a matsayin "an riga
        // an loda" ko ta wace page ce user ya fara — ba tare da bukatar
        // sake dora firebase sau biyu (wanda ke haifar da "Firebase
        // already defined in global scope" / "firebase.storage is not
        // a function" / router ya koma full-reload) ba.
        'videos.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-analytics-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js',
            'nexus-core.js', 'post-card-template.js?v=2', 'videos.js'
        ],
        'me.html': [
            'https://cdn.tailwindcss.com',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-analytics-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js',
            'nexus-core.js', 'post-card-template.js?v=2', 'me.js'
        ],
        'nexus-feed.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-analytics-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js',
            'nexus-core.js', 'nexus-feed.js', 'post-card-template.js?v=2', 'grid-immersive-scroll.js'
        ],
        'shop.html': [
            'https://cdn.tailwindcss.com',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
            'nx-shared.js', 'shop.js'
        ],
        'products-page.html': [
            'https://cdn.tailwindcss.com',
            'products-page.js'
        ],
        'store-front.html': [
            'https://cdn.tailwindcss.com',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
            'store-front.js'
        ],
        'vendor-chat.html': [
            'https://cdn.tailwindcss.com',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'vendor-chat.js'
        ],
        // health.html yana bukatar tailwind (CDN) + pdf.js/marked/
        // dompurify (AI triage document analysis) + firebase 10.7.1
        // compat SDKs, DUK KAFIN health.js ya fara gudana (health.js
        // ne ke dauke da firebase.initializeApp + pdfjsLib worker
        // config, wadanda a da suke a <head> a matsayin inline script
        // kuma BA SU TABA gudana ba lokacin SPA navigation).
        'notifications.html': [
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'nexus-core.js', 'notifications.js'
        ],
        'health.html': [
            'https://cdn.tailwindcss.com',
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
            'https://cdnjs.cloudflare.com/ajax/libs/marked/9.1.2/marked.min.js',
            'https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.0.6/purify.min.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js',
            'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
            'health.js',
            'health-upgrade.js',
            'health-telehealth.js',
            'health-care.js',
            'health-reach.js',
            'health-i18n.js',
            'health-premium.js',
            'footer.js' 
        ],
    };

    // CSS na kowace page (an fitar daga <style> na <head> zuwa .css
    // daban). #page-content innerHTML swap BAI TABA</main> ba, don
    // haka wannan shine kadai hanyar da CSS din target page zai loda
    // idan mutum bai bude wannan page ta native ba tun farko.
   const PAGE_STYLES = {
    'social.html': [
        'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&family=Orbitron:wght@700&family=Montserrat:wght@600&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
        'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&display=swap',
        'https://fonts.googleapis.com/css2?family=Syncopate:wght@700&display=swap',
         'social.css?v=5'
    ],
    'services.html': [
        'https://fonts.googleapis.com/css2?family=Poppins:wght@600;700;800&display=swap',
        'services.css'
    ],
    'chats.html': [
        'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&family=Orbitron:wght@600;700&display=swap',
        'chats.css?v=6'
    ],
    'chat-interior.html': [
        'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&family=Orbitron:wght@700&family=Montserrat:wght@600&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
        'chat-interior.css'
    ],
    'group.html': [
        'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=Orbitron:wght@600;800&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
        'group.css?v=7'
    ],
    'pages.html': [
        'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=Orbitron:wght@600;800&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
        'pages.css'
    ],
    'channels.html': [
        'channels.css'
    ],
    'status.html': [
        'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&display=swap',
        'status.css'
    ],
    'shop.html': [
        'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&family=Orbitron:wght@700&family=Montserrat:wght@600&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
        'shop.css'
    ],
    'products-page.html': [
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
        'products-page.css'
    ],
    'store-front.html': [
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
        'store-front.css'
    ],
    'vendor-chat.html': [
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
        'vendor-chat.css'
    ],
    'videos.html': [
        'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&family=Orbitron:wght@700&family=Montserrat:wght@600&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
        'videos.css'
    ],
    'me.html': [
        'https://fonts.googleapis.com/css2?family=Syncopate:wght@400;700&family=Plus+Jakarta+Sans:wght@300;400;600;800&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css',
        'me.css'
    ],
    'nexus-feed.html': [
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
        'nexus-feed.css'
    ],
   'notifications.html': [
            'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css',
            'notifications.css'
    ],
    'health.html': [
        'https://fonts.googleapis.com/css2?family=Syncopate:wght@400;700&family=Outfit:wght@100;300;400;600&family=Orbitron:wght@400;900&family=Space+Grotesk:wght@300;700&family=Inter:wght@300;400;700&display=swap',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
        'health.css'
    ],
}; 
    // CSS ɗin da ke <head> a asali amma ba cikin #page-content ba.
    const PAGE_SHARED_CSS = {
       'services.html': ['nx-shared.css', 'nx-btn.css'],
       'shop.html': ['nx-shared.css', 'nx-btn.css', 'mk-ui.css', 'mk-loc.css', 'mk-ads.css']
    };
    const loadedStyles = new Set();

    const CONTENT_SELECTOR = '#page-content';
    const loadedScripts = new Set();
    const registeredPages = {}; // path -> { init, destroy }
    let currentPath = normalizePath(window.location.pathname);
    let isNavigating = false;
    const pageCache = new Map();

    // A page's own <script src="social.js"> tag (native full load) already
    // executes it once via a normal <script> tag, NOT via loadScriptOnce().
    // Mark the CURRENT page's script as already-loaded so a same-page
    // re-entry (e.g. user navigates away then back) doesn't insert a
    // second <script> tag and re-run top-level side effects twice.
    if (PAGE_SCRIPTS[currentPath]) {
        const initial = PAGE_SCRIPTS[currentPath];
        (Array.isArray(initial) ? initial : [initial]).forEach(src => loadedScripts.add(src));
    }
    if (PAGE_STYLES[currentPath]) {
    (Array.isArray(PAGE_STYLES[currentPath]) ? PAGE_STYLES[currentPath] : [PAGE_STYLES[currentPath]]).forEach(h => loadedStyles.add(h));
    }
       if (PAGE_SHARED_CSS[currentPath]) PAGE_SHARED_CSS[currentPath].forEach(h => loadedStyles.add(h));
    // Preload sauran pages' SHARED assets kadai (fonts, fontawesome, da
    // sauransu) a background tun farko — OWN CSS file na kowace page (item
    // na KARSHE a jerinta a PAGE_STYLES) BA A preload shi nan take ba.
    // Dalili: idan aka preload OWN CSS na wata page (misali social.css)
    // NAN TAKE lokacin da mutum ke bude chats.html, class-names dinta
    // (misali .header-top, .smart-btn-group, wadanda sunayensu iri daya
    // ne a pages daban-daban) sukan yi karo da chats.css KAFIN ko da an
    // yi SPA navigation zuwa wancan page — shi ne ainihin abin da ke
    // haddasa header/tabs squish din, ba tare da alaka da refresh ko
    // cache ba. Own CSS din kowace page yana loda ne KAWAI a lokacin da
    // aka ainihin koma zuwa ita, ta hanyar loadStylesheetsAll() a cikin
    // navigateTo() kasa, sannan a unload ta ta hanyar unloadPageOwnCss()
    // idan an bar ta.
    Object.keys(PAGE_STYLES).forEach(function (p) {
    if (p === currentPath) return;
    const list = Array.isArray(PAGE_STYLES[p]) ? PAGE_STYLES[p] : [PAGE_STYLES[p]];
    list.slice(0, -1).forEach(loadStylesheetOnce);
});
    // ------------------------------------------------------------
    // 2) Public API
    // ------------------------------------------------------------
    window.NexusRouter = {
        registerPage: function (path, handlers) {
            registeredPages[normalizePath(path)] = handlers || {};
        },
        navigateTo: navigateTo,
        getCurrentPath: function () { return currentPath; },
        loadScriptOnce: loadScriptOnce,
        loadStylesheetOnce: loadStylesheetOnce,
        runPageInit: runInit,
        runPageDestroy: runDestroy,
        prefetchPage: prefetchPage
    };
    // ------------------------------------------------------------
    // 3) Helpers
    // ------------------------------------------------------------
    function normalizePath(path) {
        let p = path.split('/').pop();
        if (!p) p = 'social.html';
        return p.split('?')[0].split('#')[0];
    }

      let navProgressEl = null;
    function showNavProgress() {
        if (!navProgressEl) {
            navProgressEl = document.createElement('div');
            navProgressEl.id = 'nexus-nav-progress';
            navProgressEl.style.cssText = 'position:fixed;top:0;left:0;height:3px;width:0%;background:#3b82f6;z-index:99999;transition:width .3s ease;';
            document.body.appendChild(navProgressEl);
        }
        navProgressEl.style.width = '0%';
        navProgressEl.style.opacity = '1';
        requestAnimationFrame(() => { navProgressEl.style.width = '70%'; });
    }
    function hideNavProgress() {
        if (!navProgressEl) return;
        navProgressEl.style.width = '100%';
        setTimeout(() => { navProgressEl.style.opacity = '0'; }, 200);
    }

    // Small bottom pill shown when a navigation cannot complete (no connection / slow connection).
    // The user stays on the current page instead of landing on an unstyled or dead page.
    let navToastEl = null, navToastTimer = null;
    function showNavToast(msg) {
        if (!document.body) return;
        if (!navToastEl) {
            navToastEl = document.createElement('div');
            navToastEl.id = 'nexus-nav-toast';
            navToastEl.style.cssText = 'position:fixed;left:50%;bottom:92px;transform:translate(-50%,12px);max-width:86vw;padding:11px 18px;' +
                'border-radius:99px;background:#141414;border:1px solid rgba(255,255,255,.12);color:#fff;text-align:center;' +
                'font:600 13.5px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;z-index:100000;opacity:0;' +
                'pointer-events:none;box-shadow:0 6px 22px rgba(0,0,0,.5);transition:opacity .25s ease,transform .25s ease;';
            document.body.appendChild(navToastEl);
        }
        navToastEl.textContent = msg;
        requestAnimationFrame(function () { navToastEl.style.opacity = '1'; navToastEl.style.transform = 'translate(-50%,0)'; });
        clearTimeout(navToastTimer);
        navToastTimer = setTimeout(function () { navToastEl.style.opacity = '0'; navToastEl.style.transform = 'translate(-50%,12px)'; }, 3200);
    }
    function navFailMsg() {
        return navigator.onLine === false ? 'No internet connection' : 'Connection is slow or unstable. Please try again';
    }

    function loadScriptOnce(src) {
        return new Promise(function (resolve, reject) {
            if (!src || loadedScripts.has(src)) {
                resolve();
                return;
            }
            const script = document.createElement('script');
            script.src = src;
            script.async = false;
            script.onload = function () {
                loadedScripts.add(src);
                resolve();
            };
            script.onerror = function () {
                console.error('Script ya kasa loda (an tsallake, sauran ba za su tsaya ba):', src);
                resolve();
            };
            document.body.appendChild(script);
        });
    }

    // Yana loda array na scripts a JERE (daya bayan daya, ba layi
    // daya ba), domin misali html2canvas/nearme-engine.js dole su
    // gama loda KAFIN services.js ya fara gudana.
    async function loadScriptsInOrder(list) {
        if (!list) return;
        const scripts = Array.isArray(list) ? list : [list];
        const last = scripts[scripts.length - 1];
        await Promise.all(scripts.slice(0, -1).map(loadScriptOnce));
        await loadScriptOnce(last);
    }

    function loadStylesheetOnce(href) {
        return new Promise(function (resolve, reject) {
            if (!href || loadedStyles.has(href)) {
                resolve();
                return;
            }
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            link.onload = function () {
                loadedStyles.add(href);
                resolve();
            };
            link.onerror = function () {
                reject(new Error('Failed to load stylesheet: ' + href));
            };
                const _firstShared = /^(shop|services)\.css/.test(href)
                ? document.head.querySelector('link[rel="stylesheet"][href*="nx-shared.css"],link[rel="stylesheet"][href*="nx-btn.css"],link[rel="stylesheet"][href*="mk-ui.css"]')
                : null;
            if (_firstShared) document.head.insertBefore(link, _firstShared); else document.head.appendChild(link);
        });
    }

   function loadStylesheetsAll(list) {
    if (!list) return Promise.resolve();
    return Promise.all((Array.isArray(list) ? list : [list]).map(loadStylesheetOnce));
   }

       // CSS na target page: yana saukewa ya gama loda amma a KASHE (media="not all"),
    // domin kada ya shafi current page kafin swap. enableDeferredCss() yana kunna shi a lokacin swap.
    const _deferredCss = [];
    function loadStylesheetDeferred(href) {
        return new Promise(function (resolve) {
            if (!href) { resolve(true); return; }
            const pending = Array.prototype.find.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) { return l.getAttribute('href') === href && l.media === 'not all'; });
            if (pending) {
                _deferredCss.push(pending);
                if (pending.sheet) { resolve(true); return; }
                pending.addEventListener('load', function () { resolve(true); });
                pending.addEventListener('error', function () { resolve(false); });
                return;
            }
            if (loadedStyles.has(href)) { resolve(true); return; }
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            link.media = 'not all';
            link.onload = function () { loadedStyles.add(href); resolve(true); };
            link.onerror = function () {
                // Failed (offline / 404): drop the dead <link> so a later attempt starts clean, and report failure.
                const i = _deferredCss.indexOf(link);
                if (i > -1) _deferredCss.splice(i, 1);
                if (link.parentNode) link.parentNode.removeChild(link);
                resolve(false);
            };
            const _fs = /^(shop|services)\.css/.test(href)
                ? document.head.querySelector('link[rel="stylesheet"][href*="nx-shared.css"],link[rel="stylesheet"][href*="nx-btn.css"],link[rel="stylesheet"][href*="mk-ui.css"]')
                : null;
            if (_fs) document.head.insertBefore(link, _fs); else document.head.appendChild(link);
            _deferredCss.push(link);
        });
    }
    function enableDeferredCss() {
        _deferredCss.splice(0).forEach(function (l) { l.media = 'all'; });
    }
   // Kowace shigarwa a PAGE_STYLES tana da nata CSS file a matsayin
   // ITEM NA KARSHE a array (misali 'social.css', 'chats.css'). Sauran
   // items (Google Fonts, FontAwesome, da sauransu) ana ajiye su domin
   // shared ne tsakanin pages. Wannan function tana cire (unload) NA
   // KARSHEN CSS file kadai na `path` da aka bayar daga <head>, domin
   // bayan mun bar wata page, class-names dinta na CSS (misali .header,
   // .tab-view, wadanda sunayensu na iya zama iri daya a wata page)
   // kada su ci gaba da rinjayar layout na sabuwar page da aka koma.
   function unloadPageOwnCss(path) {
    const styles = PAGE_STYLES[path];
    if (!styles) return;
    const list = Array.isArray(styles) ? styles : [styles];
    const ownHref = list[list.length - 1];
    if (!ownHref) return;
        const ownPath = new URL(ownHref, window.location.href).pathname;
    document.querySelectorAll('link[rel="stylesheet"]').forEach(function (link) {
        if (new URL(link.href, window.location.href).pathname === ownPath) {
            link.parentNode.removeChild(link);
            loadedStyles.delete(ownHref);
        }
    });
   }
   
    function runDestroy(path) {
        const page = registeredPages[path];
        if (page && typeof page.destroy === 'function') {
            try { page.destroy(); } catch (e) { console.error('Router destroy() error for', path, e); }
        }
    }

    function runInit(path) {
        const page = registeredPages[path];
        if (page && typeof page.init === 'function') {
            try { page.init(); } catch (e) { console.error('Router init() error for', path, e); }
        }
    }

    function fullReload(url) {
        window.location.href = url;
    }

    // ------------------------------------------------------------
    // 4) Core navigation
    // ------------------------------------------------------------
    let pendingNav = null;

   async function navigateTo(url, options) {
        options = options || {};
        const pushHistory = options.pushHistory !== false;

        // GYARA FLASH: nan take, KAFIN ko wane fetch/await ya fara, mu boye
        // (visibility:hidden) duk wani immersive-mode card/back-btn da ke
        // nan take a DOM — domin ko wane irin jinkiri/paint tsakanin nan da
        // innerHTML swap kasa (fetch na page HTML, ko stylesheet loading),
        // BABU wani frame da zai nuna card ya koma post-card mode/ya bar
        // space, domin an riga an boye shi tun farko, kafin a taba shafa
        // immersive-mode class dinsa ko wani abu.
        // GYARA FLASH v2: visibility:hidden bai isa ba — video/card din suna
        // da position:fixed + babban z-index (nasu GPU compositing layer
        // daban), kuma wasu mobile WebView basu tabbatar da cewa irin
        // wadannan layers sun amsa visibility change na ancestor nan take
        // cikin wannan frame din ba. opacity yana tilasta compositing-level
        // transparency wanda babu layer da zai iya watsi da shi.
        document.querySelectorAll('.post-card.immersive-mode, .immersive-back-btn')
            .forEach(function (el) {
                el.style.setProperty('opacity', '0', 'important');
                el.style.setProperty('pointer-events', 'none', 'important');
            });
        if (isNavigating) { 
            // Wani navigation yana ci gaba a yanzu (misali health.html
            // yana loda scripts dinsa). Maimakon a WATSAR da wannan
            // request kai tsaye (wanda ke haddasa history desync idan
            // an danna back yayin ana loda — back button na browser YA
            // RIGA YA MATSA a hakika koda mun watsar da shi a nan), sai
            // mu ajiye shi mu aiwatar da shi nan take bayan na yanzu
            // ya gama, a cikin 'finally' block kasa.
            pendingNav = { url: url, options: options };
            return;
        }

        const targetPath = normalizePath(new URL(url, window.location.href).pathname);

        // Same page tapped again — do nothing.
        if (targetPath === currentPath && pushHistory) return;

        isNavigating = true;
        showNavProgress();

        try {
            let html = pageCache.get(targetPath);
            if (!html) {
                let response;
                try {
                    response = await fetch(url, { credentials: 'same-origin', cache: 'no-cache' });
                } catch (netErr) {
                    showNavToast(navFailMsg());
                    return;
                }
                if (!response.ok) throw new Error('Fetch failed with status ' + response.status);
                html = await response.text();
                pageCache.set(targetPath, html);
            }
            const parser = new DOMParser();
            const newDoc = parser.parseFromString(html, 'text/html');

            const newContent = newDoc.querySelector(CONTENT_SELECTOR);
            const currentContentEl = document.querySelector(CONTENT_SELECTOR);

            if (!newContent || !currentContentEl) {
                // Target page isn't SPA-ready yet — fall back safely.
                fullReload(url);
                return;
            }

            // Ana JIRAN target page CSS ta gama loda KAFIN a canza
            // content (yawanci nan take ne domin an rigaya an preload
            // ta a cache, duba layi 92-95 sama). Wannan yana hana
            // "unstyled flash" inda cards/layout suka bayyana ba tare
            // da CSS na target page ba na wani lokaci kafin ta iso.
            //
            // Idan entry na FARKO a PAGE_SCRIPTS na wannan page shine
            // Tailwind CDN (misali health.html, products-page.html,
            // store-front.html), shi ma dole ya gama loda KAFIN swap —
            // Tailwind wani "style provider" ne (JIT compiler), ba
            // kawai wani logic script ba, don haka idan an bar shi ya
            // loda BAYAN content ya bayyana (kamar sauran scripts),
            // sai a ga rubutu/buttons ba tare da salo ba na dan lokaci
            // (flash) kafin ya kama su. An cire shi daga jerin da ke
            // loda bayan swap, a loda shi tare da CSS, KAFIN swap.
            const rawScripts = PAGE_SCRIPTS[targetPath];
            const scriptList = rawScripts ? (Array.isArray(rawScripts) ? rawScripts.slice() : [rawScripts]) : [];
            let preloadScript = null;
            if (scriptList[0] === 'https://cdn.tailwindcss.com') {
                preloadScript = scriptList.shift();
            }

            // Wait for the target page's OWN css while the CURRENT page is still alive and visible (nav progress bar shows) —
            // the screen is never blank while a stylesheet downloads. Shared remote assets (Google Fonts, FontAwesome) load in the
            // background and never block; the own-css wait is capped at 2.5 s so a slow stylesheet can't hold the navigation.
            const _stList = PAGE_STYLES[targetPath] ? (Array.isArray(PAGE_STYLES[targetPath]) ? PAGE_STYLES[targetPath] : [PAGE_STYLES[targetPath]]) : [];
            _stList.slice(0, -1).forEach(h => { loadStylesheetOnce(h).catch(() => {}); });
            const _cssJobs = _stList.slice(-1).concat(PAGE_SHARED_CSS[targetPath] || []);
            const _cssRes = await Promise.all([
                Promise.race([
                    Promise.all(_cssJobs.map(loadStylesheetDeferred)).then(function (r) { return _stList.length ? r[0] !== false : true; }),
                    new Promise(function (r) { setTimeout(function () { r(false); }, 20000); })
                ]),
                preloadScript ? loadScriptOnce(preloadScript) : Promise.resolve()
            ]).catch(function (e) { console.error(e); return [true]; });
            if (_cssRes[0] === false) {
                // The page's own stylesheet could not be loaded (no connection / slow network).
                // Do NOT swap content: stay on the current page, which is still alive and styled.
                showNavToast(navFailMsg());
                return;
            }

            // Same for the page's own scripts: if they cannot be fetched, the new page would be styled but dead.
            const _ownScripts = scriptList.filter(function (s) { return !/^(https?:)?\/\//.test(s) && !loadedScripts.has(s); });
            if (_ownScripts.length) {
                const _scriptOk = await Promise.all(_ownScripts.map(function (s) {
                    return fetch(s, { credentials: 'same-origin' }).then(function (r) { return r.ok; }, function () { return false; });
                }));
                if (_scriptOk.indexOf(false) !== -1) { showNavToast(navFailMsg()); return; }
            }

            runDestroy(currentPath);

            // Ajiye reference din immersive card (idan akwai) YANZU, amma
            // KADA A KIRA exitImmersive() nan take — mun jinkirta shi zuwa
            // BAYAN innerHTML swap kasa, domin kaucewa "flash" na gani
            // (card ya koma post-card mode, ya bar space) kafin mu bar page.
            const _immersiveCard = document.querySelector('.post-card.immersive-mode');

            const _storyDeck = document.getElementById('story-overlay-deck');
            if (_storyDeck && _storyDeck.style.display !== 'none' && typeof window.closeStoryDeck === 'function') {
                window.closeStoryDeck();
            }
           
            currentContentEl.style.setProperty('visibility', 'hidden', 'important');

           unloadPageOwnCss(currentPath);
currentContentEl.innerHTML = newContent.innerHTML;
enableDeferredCss();
currentContentEl.style.removeProperty('visibility'); 

            // YANZU ne muke fita daga immersive-mode — card/video na
            // immersive-mode YA RIGA YA BACE daga DOM (an maye gurbinsa da
            // sabon content a layin sama) kafin exitImmersive() ya taba
            // gudana, don haka BABU wani flash na gani. exitImmersive()
            // har yanzu dole ya gudana domin cleanup dinsa (cire
            // .immersive-back-btn daga <body>, dakatar da bidiyo/
            // observers/listeners) — babu ko daya daga cikinsu da yake
            // bukatar card din ya kasance a DOM domin ya yi aiki daidai.
            if (_immersiveCard && typeof window.exitImmersive === 'function') {
                window.exitImmersive(_immersiveCard);
            }

           window.scrollTo(0, 0);
            // Update history + internal state.
            if (pushHistory) {
                // Instagram-style shallow stack: kawai lokacin da muke
                // SHIGA ko FITA daga home (social.html) ne muke PUSH sabon
                // entry. Tsakanin sauran pages guda biyu DABAN da home
                // (misali shop -> services kai tsaye) muna REPLACE, domin
                // history bata yin zurfi — ta yadda back (daga koda ina)
                // ya koma home ta hanya daya kadai, ba sarkar sauran
                // pages da aka ziyarta ba.
                const isHomeTransition = (currentPath === 'social.html' || targetPath === 'social.html');
                if (isHomeTransition) {
                    window.history.pushState({ nexusRoute: targetPath }, '', url);
                } else {
                    window.history.replaceState({ nexusRoute: targetPath }, '', url);
                }
            }
            currentPath = targetPath;

            // Load the page's script bundle (once), then init it.
            await loadScriptsInOrder(scriptList.length ? scriptList : null);

            // Let the footer (and any other page listener) know the route changed.
            document.dispatchEvent(new CustomEvent('nexus:routechange', { detail: { path: targetPath } }));

            runInit(targetPath);
        } catch (err) {
            console.error('Router navigation error, falling back to full reload:', err);
            fullReload(url);
        } finally {
            isNavigating = false;
            hideNavProgress();
            if (pendingNav) {
                const next = pendingNav;
                pendingNav = null;
                navigateTo(next.url, next.options);
            }
        }
    }

    // ------------------------------------------------------------
    // 4.5) PREFETCH-ON-TOUCH — domin SPA nav ya ji "instant".
    //    Da zaran yatsan mai amfani ya TAƁA (ko linzamin kwamfuta
    //    ya SHIGO) wani [data-spa-link]/[data-page] link, mu FARA
    //    (a) fetch HTML dinsa mu ajiye a pageCache, da (b) <link
    //    rel="prefetch"> domin CSS/JS dinsa su shiga HTTP cache na
    //    browser — DUKA BABU KUNNA su a wannan lokacin (ba mu saka
    //    su a matsayin live <link>/<script> ba tukuna, domin kada
    //    CSS/JS na sabuwar page su fara rinjayar page da muke kai
    //    tsaye a ciki YANZU). Ainihin kunna su (loadStylesheetOnce/
    //    loadScriptOnce) yana faruwa daga baya, a lokacin ainihin
    //    navigateTo() — sai dai a wannan karon sun riga sun kasance
    //    a HTTP cache, don haka suna zuwa nan take, babu network.
    // ------------------------------------------------------------
    const prefetchedPaths = new Set();

    function prefetchPage(targetPath) {
        if (!targetPath || targetPath === currentPath || prefetchedPaths.has(targetPath)) return;

        // Girmama Data Saver / hanyar sadarwa mai jinkiri — kada mu
        // batar da bandwidth din mai amfani idan yana kan slow/limited
        // connection ko ya kunna Data Saver.
        const conn = navigator.connection;
        if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ''))) return;

        prefetchedPaths.add(targetPath);

        if (!pageCache.has(targetPath)) {
                        fetch(targetPath, { credentials: 'same-origin', cache: 'no-cache' })
                .then(function (res) { return res.ok ? res.text() : null; })
                .then(function (html) { if (html) pageCache.set(targetPath, html); })
                .catch(function () { prefetchedPaths.delete(targetPath); });
        }

                const assets = [].concat(PAGE_SCRIPTS[targetPath] || [], PAGE_STYLES[targetPath] || [], PAGE_SHARED_CSS[targetPath] || []);
        assets.forEach(function (url) {
            if (!url || loadedScripts.has(url) || loadedStyles.has(url)) return;
            const link = document.createElement('link');
            link.rel = 'prefetch';
            link.href = url;
            document.head.appendChild(link);
        });
    }

    function onLinkWarm(e) {
        if (!e.target || typeof e.target.closest !== 'function') return;
        const el = e.target.closest('[data-spa-link], [data-page]');
        if (!el) return;
        const url = el.getAttribute('data-spa-link') || el.getAttribute('data-page');
        if (!url) return;
        prefetchPage(normalizePath(new URL(url, window.location.href).pathname));
    }

    document.addEventListener('touchstart', onLinkWarm, { passive: true });
    document.addEventListener('mouseenter', onLinkWarm, true); // capture — mouseenter baya "bubble"

    // ------------------------------------------------------------
    // 5) Link interception — any element with [data-spa-link]
    //    or [data-page] (footer icons already use data-page).
    // ------------------------------------------------------------
    function onDocumentClick(e) {
        if (!e.target || typeof e.target.closest !== 'function') return;
        const el = e.target.closest('[data-spa-link], [data-page]');
        if (!el) return;

        const url = el.getAttribute('data-spa-link') || el.getAttribute('data-page');
        if (!url) return;

        e.preventDefault();

        // Home icon: KOWACE click ya kamata ya "refresh" feed, koda
        // muna can tuni (wanda a al'ada navigateTo ke watsi da shi domin
        // "same page tapped again"). Idan muna can tuni, mu kira refresh
        // kai tsaye; idan a'a, navigateTo na yau da kullum zai kai mu can
        // sannan initSocialPage() DA KANSA zai riga ya bayar da sabon feed.
        const targetPath = normalizePath(new URL(url, window.location.href).pathname);
        if (targetPath === 'social.html' && currentPath === 'social.html') {
            if (typeof window.refreshSocialFeed === 'function') window.refreshSocialFeed();
            return;
        }

        navigateTo(url);
    }

    // ------------------------------------------------------------
    // 6) Back/forward button support — Instagram-style:
    //    * Daga KOWACE page (ba home ba), back = koma home kai tsaye.
    //    * A home: press na FARKO = refresh feed + "Tap again to exit"
    //      toast. Press na BIYU (cikin ~2.2s) = tafi login.html.
    // ------------------------------------------------------------
    let _homeBackArmed = false;
    let _homeBackTimer = null;

    function _showTapAgainToast() {
        let toast = document.getElementById('nx-tap-again-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'nx-tap-again-toast';
            toast.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);' +
                'background:rgba(30,30,30,0.95);color:#fff;padding:10px 22px;border-radius:24px;' +
                'font-size:14px;z-index:99999;box-shadow:0 2px 12px rgba(0,0,0,0.35);opacity:0;' +
                'transition:opacity 0.2s ease;pointer-events:none;';
            document.body.appendChild(toast);
        }
        toast.textContent = 'Tap again to exit';
        toast.style.opacity = '1';
        clearTimeout(toast._nxHideTimer);
        toast._nxHideTimer = setTimeout(function () { toast.style.opacity = '0'; }, 2000);
    }

    function _armHomeBackBuffer() {
        // Sa extra dummy entry domin popstate na gaba (yayin muna home)
        // ya kama mu, maimakon ya bar app din/tab din ya fita/rufe.
        window.history.pushState({ nexusRoute: 'social.html', _homeBuffer: true }, '', window.location.href);
    }

    window.addEventListener('popstate', function (e) {
        if (window.__npProfileOverlay) { window.__npProfileOverlay = false; return; }
        if (window.NexusOverlay && window.NexusOverlay.isOpen && window.NexusOverlay.isOpen()) return;
       if (document.getElementById('mediaViewer')) return;

               // Back from group.html ALWAYS goes to chats.html (the group list), then one more
        // back goes home. This must run BEFORE the poppedPath check below, because the
        // popped history entry is "social.html" (chats -> group uses replaceState).
            if (currentPath === 'group.html' || currentPath === 'pages.html' || currentPath === 'channels.html') {
            navigateTo('chats.html', { pushHistory: false }).then(function () {
                window.history.pushState(
                    { nexusRoute: 'chats.html' },
                    '',
                    new URL('chats.html', window.location.href).href
                );
            });
            return;
        }
                // Back daga profile da aka buɗe daga wani screen da ya nemi a dawo da shi (misali Add friends)
        var _bt = null;
        try { _bt = JSON.parse(sessionStorage.getItem('nx_back_to') || 'null'); } catch (err) {}
        if (_bt && _bt.to && _bt.from === currentPath && (Date.now() - (_bt.t || 0)) < 15 * 60 * 1000) {
            sessionStorage.removeItem('nx_back_to');
            navigateTo(_bt.to, { pushHistory: false }).then(function () {
                window.history.pushState({ nexusRoute: _bt.to }, '', new URL(_bt.to, window.location.href).href);
            });
            return;
        }  
        const poppedPath = (e.state && e.state.nexusRoute) || normalizePath(window.location.pathname);
        const wasOnHome = (currentPath === 'social.html');

        if (poppedPath !== 'social.html') {
            
            // Ko da menene aka samu a history state, Instagram-style back
            // koyaushe ya kai mutum HOME — ba jerin sauran pages ba.
            navigateTo('social.html', { pushHistory: false }).then(function () {
                _armHomeBackBuffer();
            });
            return;
        }

        if (wasOnHome) {
            // An riga an kasance a home — wannan press din back NE YAYIN
            // MUNA CAN, ba "isowa home" ba.
            if (!_homeBackArmed) {
                _homeBackArmed = true;
                if (typeof window.refreshSocialFeed === 'function') window.refreshSocialFeed();
                _showTapAgainToast();
                _armHomeBackBuffer();
                clearTimeout(_homeBackTimer);
                _homeBackTimer = setTimeout(function () { _homeBackArmed = false; }, 2200);
            } else {
                clearTimeout(_homeBackTimer);
                _homeBackArmed = false;
                window.location.href = 'login.html';
            }
        } else {
            // Isowa home daga wata page (via back) — navigateTo na yau da
            // kullum, initSocialPage() da kansa zai bayar da sabon feed.
            navigateTo('social.html', { pushHistory: false }).then(function () {
                _armHomeBackBuffer();
            });
        }
    });
    // ------------------------------------------------------------
    // 7) Init.
    // ------------------------------------------------------------
   document.addEventListener('click', onDocumentClick);
  // Register initial page's history state so popstate works from the start.
    window.history.replaceState({ nexusRoute: currentPath }, '', window.location.href);
    if (currentPath === 'social.html') { _armHomeBackBuffer(); }
   (function () {
    function nxLoadOverlay() { loadScriptOnce('nx-overlay.js?v=2'); }
    if (document.body) nxLoadOverlay();
    else document.addEventListener('DOMContentLoaded', nxLoadOverlay);
})();
    try { if (localStorage.getItem('nxq') === '1') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { loadScriptOnce('nxq.js?v=1'); }); else loadScriptOnce('nxq.js?v=1'); } } catch (e) {}
// Proactively warm manyan pages (social, shop) tun farko, STAGGERED
    // (400ms tazara) don kaucewa cunkoson bandwidth — zero-second nav.
    ['social.html', 'shop.html', 'videos.html', 'chats.html', 'chat-interior.html']
        .filter(function (p) { return p !== currentPath; })
        .forEach(function (p, i) {
            setTimeout(function () { prefetchPage(p); }, i * 400);
        });

    // shop.js yana amfani da dynamic import() na firebase 11 (ESM) wanda
    // PAGE_SCRIPTS/prefetchPage BA SU SANI BA — sa modulepreload domin
    // wadannan ma su fara download tun farko, ba jiran click ba.
    if (currentPath !== 'shop.html') {
        ['https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js',
         'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js'
        ].forEach(function (u) {
            const link = document.createElement('link');
            link.rel = 'modulepreload';
            link.href = u;
            document.head.appendChild(link);
        });
    }
 })();
