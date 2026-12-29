/* Family groups keep posts, likes and comments in member-only subcollections of the group.
   nxFamSlug is set by group.js only while a family group page is open; everywhere else these resolve to the global collections. */
window.nxFamCol = function (kind) {
    var s = window.nxFamSlug, n = { posts: 'posts', likes: 'likes', comments: 'nexus_contributions' }[kind];
    if (s) return db.collection('groups').doc(s).collection({ posts: 'posts', likes: 'postLikes', comments: 'postComments' }[kind]);
    return db.collection(n);
};
/* Avatar na gida (ba tare da network ba) - maye gurbin dicebear */
window.npAvatarSvg = function (seed) {
    var s = String(seed || 'U'), h = 0, i;
    for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    var ch = (s.replace(/[^A-Za-z0-9]/g, '').charAt(0) || 'U').toUpperCase();
    return 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(' + h + ',45%,35%)"/><text x="32" y="42" font-size="30" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle" fill="#fff">' + ch + '</text></svg>');
};
/* Avatar fallback chain: thumbnail -> original -> the user's CURRENT photo (post may hold an old URL) -> initials. Never blank. */
window.__npFreshAv = window.__npFreshAv || {};
window.npAvFix = function (img) {
    var u = img.getAttribute('data-user') || 'user';
    var step = img.__avs = (img.__avs || 0) + 1;
    var letter = function () { img.onerror = null; img.src = window.npAvatarSvg(u); };
    if (step === 1) {
        var o = img.getAttribute('data-orig');
        if (o && img.src !== o) { img.src = o; return; }
        step = img.__avs = 2;
    }
    if (step === 2) {
        var cache = window.__npFreshAv;
        var apply = function (p) {
            if (p && p !== img.getAttribute('data-orig')) { img.setAttribute('data-orig', p); img.src = window.npThumbUrl ? window.npThumbUrl(p) : p; img.__avs = 2; }
            else letter();
        };
        if (cache[u] !== undefined) { apply(cache[u]); return; }
        try {
            if (window.db && u && u !== 'user') {
                window.db.collection('users').doc(u).get().then(function (s) {
                    cache[u] = (s.exists && s.data().userProfilePic) || '';
                    apply(cache[u]);
                }).catch(letter);
                return;
            }
        } catch (e) {}
        letter(); return;
    }
    letter();
};
/* ============================================================
   POST CARD TEMPLATE - SHARED SOURCE OF TRUTH
   Ko'ina da aka canja wannan fayil, duka homepage da
   profile timeline za su karba canjin kai tsaye.
   ============================================================ */
// ===== REAL VIEWPORT HEIGHT — daidaita bambancin toolbar tsakanin browsers =====
(function() {
    function nxSetRealVh() {
        const h = (window.visualViewport ? window.visualViewport.height : window.innerHeight);
        document.documentElement.style.setProperty('--real-vh', h + 'px');
    }
    nxSetRealVh();
    window.addEventListener('resize', nxSetRealVh);
    window.addEventListener('orientationchange', nxSetRealVh);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', nxSetRealVh);
        window.visualViewport.addEventListener('scroll', nxSetRealVh);
    }
})();

// 1. INJECT SHARED CSS - Duk CSS na post card yana nan kadai
(function injectPostCardStyles() {
    if (document.getElementById('post-card-shared-styles')) return; // Kar a saka sau biyu

    const style = document.createElement('style');
    style.id = 'post-card-shared-styles';
    style.textContent = `
        /* ===== SYNERGY POST CARD - MASTER STYLES ===== */
        :root {
            --premium-gold: #fde08d;
            --deep-gold: #b8860b;
            --gold-glow: 0 0 15px rgba(253, 224, 141, 0.3);
            --post-bg: rgba(20, 20, 20, 0.95);
            --post-border: #fde08d;
            --post-radius: 20px;
            --neon: #00f2fe;
            --bg: #050505;
        }

        /* ===== THE POST CARD ITSELF ===== */
        .post-card {
            background: var(--bg) !important;
            backdrop-filter: none !important;
            border: 1px solid var(--post-border) !important;
            border-radius: var(--post-radius) !important;
            margin-bottom: 0 !important;
            padding-bottom: 0 !important;
            position: relative !important;
            overflow: hidden !important;
            box-shadow: var(--gold-glow) !important;
            transition: none !important;
            width: 100% !important;
            box-sizing: border-box !important;
        }

        /* Gold shimmer line a saman katin */
        .post-card::before {
            content: '';
            position: absolute;
            top: 0; left: 0;
            width: 100%; height: 2px;
            background: linear-gradient(90deg, transparent, var(--premium-gold), transparent);
            animation: post-card-slide-glow 3s infinite;
            z-index: 5;
        }

        @keyframes post-card-slide-glow {
            0%   { transform: translateX(-100%); }
            100% { transform: translateX(100%); }
        }
       
       /* ===== PINNED TAG (NEW) — karamin pin-icon kadai, a top-right corner ===== */  
        .post-pinned-tag {
            position: absolute !important;
            top: 0px !important;
            right: 0px !important;
            z-index: 11 !important;
            width: 18px !important;
            height: 18px !important;
            border-radius: 50% !important;
            background: var(--premium-gold) !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            box-shadow: 0 2px 5px rgba(0,0,0,0.45) !important;
            padding: 0 !important;
            font-size: 0 !important;
            gap: 0 !important;
        }
        .post-pinned-tag i {
            color: #1e1e1e !important;
            font-size: 10.5px !important;
            transform: rotate(35deg) !important;
        }
        /* ===== SPONSORED / BOOST TAG (NEW) ===== */
        .post-boost-tag {
            position: absolute !important;
            top: 10px !important;
            left: 10px !important;
            background: rgba(0,0,0,0.55) !important;
            backdrop-filter: blur(6px) !important;
            color: var(--premium-gold) !important;
            font-size: 10px !important;
            font-weight: 800 !important;
            padding: 4px 9px !important;
            border-radius: 20px !important;
            border: 1px solid rgba(253,224,141,0.35) !important;
            z-index: 6 !important;
            display: flex !important;
            align-items: center !important;
            gap: 5px !important;
        }

        /* ===== LIVE TRANSLATE LINK (NEW) ===== */
        .post-translate-link {
            display: inline-flex !important;
            align-items: center !important;
            gap: 5px !important;
            margin: 0 14px 6px 14px !important;
            font-size: 11.5px !important;
            font-weight: 700 !important;
            color: #4fb0ff !important;
            cursor: pointer !important;
        }

        /* ===== LOCKED / TIME-CAPSULE BOX (NEW) ===== */
        .post-locked-box {
            margin: 10px 14px 14px 14px !important;
            border-radius: 14px !important;
            overflow: hidden !important;
            position: relative !important;
            background: linear-gradient(135deg, rgba(99,102,241,0.16), rgba(236,72,153,0.1)) !important;
            border: 1px solid rgba(167,139,250,0.35) !important;
            padding: 22px 16px !important;
            text-align: center !important;
        }
        .post-locked-icon { font-size: 26px !important; color: #a78bfa !important; margin-bottom: 8px !important; display: block !important; }
        .post-locked-title { font-size: 13.5px !important; font-weight: 800 !important; color: #fff !important; }
        .post-locked-subtitle { font-size: 11.5px !important; color: rgba(255,255,255,0.55) !important; margin-top: 4px !important; }
        .post-locked-countdown { margin-top: 10px !important; display: inline-flex !important; gap: 6px !important; }
        .post-card, .post-card :not(i):not([class*="fa-"]) { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        .post-locked-countdown span { background: rgba(0,0,0,0.35) !important; padding: 5px 8px !important; border-radius: 8px !important; font-size: 12px !important; font-weight: 800 !important; color: #fde08d !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif!important; }

        /* ===== POST HEADER ===== */
        .post-header {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            padding: 0 15px 0 45px !important;
            height: 43px !important;
            position: relative !important;
            
            /* === Kawai wannan biyu aka canza === */
            background:
    linear-gradient(90deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.18) 55%, rgba(0,0,0,0) 78%),
    url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)' opacity='0.15'/></svg>"),
    radial-gradient(ellipse 90% 140% at 48% 0%, #F8D9A2 0%, #E3C48D 22%, #C09060 50%, #A77542 72%, #8B5B2D 100%) !important;
background-blend-mode: overlay, normal !important;
filter: brightness(0.7) !important;
            backdrop-filter: blur(14px) saturate(160%) !important;
            -webkit-backdrop-filter: blur(14px) saturate(160%) !important;
            border-bottom: 1px solid rgba(255, 255, 255, 0.22) !important;
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15) !important;
            margin-bottom: 0 !important;
            }
        
        /* Post-header na Verified/Premium — cikakken metallic gold, kamar hoton MTN card */
        .post-header-premium {
            background:
    linear-gradient(90deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.2) 55%, rgba(0,0,0,0) 78%),
    linear-gradient(135deg, #D8A96A 0%, #F0D9A8 30%, #B8763A 60%, #F0D9A8 100%) !important;
            border-bottom: 1px solid rgba(184, 118, 58, 0.4) !important;
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
        }
        /* ===== AVATAR ===== */
       .post-avatar {
            position: absolute !important;
            left: 0px !important;
            top: 0px !important;
            transform: none !important;
            width: 40px !important;
            height: 40px !important;
            border-radius: 50% !important;
            border: 1px solid var(--premium-gold) !important;
            object-fit: cover !important;
            background-color: #3a3a3c !important;
            z-index: 10 !important;
        } 
        
        /* ===== USERNAME + BADGE ROW ===== */
        
        /* ===== VERIFIED BADGE ===== */
        .post-verified-badge {
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            width: 13px !important;
            height: 13px !important;
            background-color: #1d9bf0 !important;
            clip-path: polygon(
                50% 0%, 61% 5%, 72% 0%,
                80% 9%, 91% 9%, 91% 20%,
                100% 28%, 95% 39%, 100% 50%,
                95% 61%, 100% 72%, 91% 80%,
                91% 91%, 80% 91%, 72% 100%,
                61% 95%, 50% 100%, 39% 95%,
                28% 100%, 20% 91%, 9% 91%,
                9% 80%, 0% 72%, 5% 61%,
                0% 50%, 5% 39%, 0% 28%,
                9% 20%, 9% 9%, 20% 9%,
                28% 0%, 39% 5%
            ) !important;
            flex-shrink: 0 !important;
            margin-left: 2px !important;
        }

        .post-verified-badge i {
            font-size: 9px !important;
            color: #ffffff !important;
            font-weight: 900 !important;
        }

        /* ===== TIMESTAMP ===== */
        .post-time {
    font-size: 7.5px !important;
    font-weight: 700 !important;
    color: rgba(255, 255, 255, 0.45) !important;
    display: block !important;
    margin-top: 2 !important;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
}

        /* ===== POST CONTENT TEXT ===== */
        .post-content {
            padding: 10px 14px 8px 14px !important;
            font-size: 14px !important;
            line-height: 1.5 !important;
            color: #efefef !important;
            text-align: justify !important;
            text-justify: inter-word !important;
        }

        /* ===== 2-LINE CLAMP + "… more" ===== */
        .nx-pc { position: relative; }
        .nx-pc .post-content.nx-clamp {
            box-sizing: border-box !important;
            max-height: calc(3em + 10px) !important;
            padding-bottom: 0 !important;
            overflow: hidden !important;
        }
        .nx-pc:not(.nx-open) { padding-bottom: 8px; }
        .nx-pc:not(.nx-open) .post-content { padding-bottom: 0 !important; }
        .nx-pc .nx-more {
            display: none; position: absolute; right: 14px; bottom: 8px;
            height: 21px; line-height: 21px; padding: 0 0 0 26px; margin: 0; border: 0;
            font: inherit; font-size: 14px; cursor: pointer; color: #efefef;
            background: linear-gradient(90deg, transparent, var(--bg) 26px);
            -webkit-tap-highlight-color: transparent;
        }
        .nx-pc .nx-more b { font-weight: 400; color: #8e8e8e; }
        .nx-pc.nx-over .nx-more { display: block; }
        .immersive-mode .nx-pc .nx-more { background: linear-gradient(90deg, transparent, rgba(0,0,0,0.85) 26px); right: 20px; }

        /* ===== MEDIA (IMAGE & VIDEO) ===== */
        .post-media {
            width: 100% !important;
            height: auto !important;
            display: block !important;
            object-fit: cover !important;
            border-radius: 0 !important;
            border: none !important;
            margin: 0 !important;
            background: var(--bg) !important;
            min-height: 150px !important;
            transition: all 0.3s ease !important;
            box-shadow: inset 0 14px 16px -12px rgba(5, 5, 5, 0.9) !important;
        }
        /* ===== MUTE TOGGLE ===== */
        .post-mute-toggle {
            position: absolute !important;
            bottom: 60px !important;
            right: 12px !important;
            width: 32px !important;
            height: 32px !important;
            background: rgba(0, 0, 0, 0.65) !important;
            border-radius: 50% !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            color: white !important;
            z-index: 50 !important;
            cursor: pointer !important;
            border: 1px solid rgba(255, 255, 255, 0.2) !important;
        }

        .post-mute-toggle i {
            font-size: 13px !important;
        }

        
        .post-interaction-bar, .interaction-bar {
    display: flex !important;
    justify-content: space-between !important;
    align-items: center !important;
    padding: 6px 8px !important;
    
    position: absolute !important;
    bottom: 0 !important;
    left: 0 !important;
    width: 100% !important;
    box-sizing: border-box !important;
    z-index: 20 !important;

    /* ✅ Bar din kansa babu background — capsules ne kadai ke da bayyanannen background */
    background: transparent !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border-top: none !important;
}
        
        .post-action-capsules, .action-capsules {
            display: flex !important;
            gap: 6px !important;
            flex: 0 1 auto !important;
        }

        /* ===== CAPSULE BUTTONS ===== */
        .post-capsule, .capsule {
            background: rgba(255, 255, 255, 0.07) !important;
            border: 1px solid rgba(255, 255, 255, 0.1) !important;
            border-radius: 50px !important;
            padding: 6px 13px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 5px !important;
            min-width: 48px !important;
            height: 33px !important;
            cursor: pointer !important;
            transition: all 0.25s ease !important;
            color: #ffffff !important;
        }

        .post-capsule:active, .capsule:active {
            transform: scale(0.93) !important;
        }

        .post-capsule i, .capsule i {
            color: var(--premium-gold) !important;
            font-size: 15px !important;
            display: inline-block !important;
        }

        .post-capsule span, .capsule span {
            font-size: 11px !important;
            font-weight: 600 !important;
            color: #ccc !important;
        }

        /* Like active state */
        .post-capsule.liked i, .capsule.liked i {
            color: #ff4d6d !important;
        }

        /* Save capsule - rightmost */
        .post-save-capsule, .save-capsule {
            margin-left: auto !important;
        }

        .post-save-capsule .post-capsule, .save-capsule .capsule {
            min-width: 68px !important;
        }

        /* ===== REACTION PICKER (NEW) ===== */
        .post-reaction-picker {
            position: absolute !important;
            bottom: 100% !important;
            left: 0 !important;
            margin-bottom: 8px !important;
            background: #14151d !important;
            border: 1px solid rgba(255,255,255,0.1) !important;
            border-radius: 30px !important;
            display: none;
            align-items: center !important;
            gap: 4px !important;
            padding: 6px 8px !important;
            box-shadow: 0 8px 24px rgba(0,0,0,0.5) !important;
            z-index: 60 !important;
        }
        .post-reaction-picker.open { display: flex !important; }
        .post-reaction-picker span {
            font-size: 21px !important;
            cursor: pointer !important;
            transition: transform 0.15s ease !important;
            display: inline-block !important;
        }
        .post-reaction-picker span:active { transform: scale(1.4) !important; }

        /* ===== FULL SCREEN / IMMERSIVE MODE ===== */
.post-card.immersive-mode {
    position: fixed !important;
    top: 0 !important; left: 0 !important;
    width: 100vw !important; height: 100vh !important; height: var(--real-vh, 100dvh) !important;
    z-index: 5000 !important;
    border-radius: 0 !important;
    margin: 0 !important;
    display: flex !important;
    flex-direction: column !important;
    justify-content: flex-end !important;
    background: #000 !important;
    padding-bottom: calc(var(--nx-footer-h, 50px) + 6px) !important;
}

        .immersive-mode .post-media {
            position: absolute !important;
            top: 0 !important; left: 0 !important;
            width: 100vw !important; height: 100vh !important; height: var(--real-vh, 100dvh) !important;
            max-height: none !important;
            object-fit: cover !important;
            border-radius: 0 !important;
            z-index: -1 !important;
        }

      .immersive-mode .post-header,
        .immersive-mode .post-content {
            position: relative !important;
            z-index: 5001 !important;
            background: linear-gradient(transparent, rgba(0,0,0,0.85)) !important;
        }

        .immersive-mode .post-content {
            padding: 10px 20px !important;
        }

        /* ===== IMMERSIVE — Capsules zuwa gefen dama, a tsaye, TSIRARA babu
           background/circle a bayansu, kai tsaye a saman video/page ===== */
       .immersive-mode .post-interaction-bar,
        .immersive-mode .interaction-bar {
            position: fixed !important;
            right: 10px !important;
            bottom: calc(var(--nx-footer-h, 50px) + 100px) !important;
            left: auto !important;
            top: auto !important;
            width: auto !important;
            padding: 0 !important;
            background: transparent !important;
            z-index: 5001 !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            justify-content: flex-start !important;
            gap: 18px !important;
        } 
        .immersive-mode .post-action-capsules,
        .immersive-mode .action-capsules,
        .immersive-mode .post-save-capsule,
        .immersive-mode .save-capsule {
            flex-direction: column !important;
            background: transparent !important;
            backdrop-filter: none !important;
            border: none !important;
            padding: 0 !important;
            gap: 18px !important;
            margin: 0 !important;
        }
        .immersive-mode .post-capsule,
        .immersive-mode .capsule {
            flex-direction: column !important;
            background: transparent !important;
            border: none !important;
            min-width: auto !important;
            height: auto !important;
            padding: 0 !important;
            gap: 4px !important;
        }
         .post-card.immersive-mode .post-capsule i,
        .post-card.immersive-mode .capsule i {
            font-size: 25px !important;
            color: #ffffff !important;
            filter: drop-shadow(0 1px 3px rgba(0,0,0,0.6));
        }
        .post-card.immersive-mode .post-capsule svg.nx-icon-svg,
        .post-card.immersive-mode .capsule svg.nx-icon-svg {
            width: 25px !important;
            height: 25px !important;
            color: #ffffff !important;
            filter: drop-shadow(0 1px 3px rgba(0,0,0,0.6));
        } 
        .post-card.immersive-mode .post-capsule span,
        .post-card.immersive-mode .capsule span {
            font-size: 14px !important;
            color: #ffffff !important;
            font-weight: 700 !important;
        }
        
        /* ===== HIDE NATIVE VIDEO CONTROLS ===== */
        video::-webkit-media-controls { display: none !important; }
        video::-webkit-media-controls-start-playback-button { display: none !important; }

        /* ===== HAKKUNAN MAGANCE MATSALAR BLACK SPACE ===== */
        body.nx-video-immersive-active {
    overflow: hidden !important;
    height: 100vh !important;
    height: var(--real-vh, 100dvh) !important;
    max-height: 100vh !important;
    max-height: var(--real-vh, 100dvh) !important;
}

           /* ===== CAPSULE BUTTONS — Clean inside pill ===== */
.post-capsule, .capsule {
    display: inline-flex !important;
    align-items: center !important;
    gap: 6px !important;
    padding: 5px 12px !important;
    border-radius: 20px !important;

    /* ✅ Transparent inside — pill container handles the glass */
     /* Pill container → dark */
.post-action-capsules, .action-capsules,
.post-save-capsule, .save-capsule {
    background: rgba(0, 0, 0, 0.55) !important;
    backdrop-filter: blur(16px) !important;
    -webkit-backdrop-filter: blur(16px) !important;
    border: 1px solid rgba(255, 255, 255, 0.15) !important;
}

    color: #ffffff !important;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6) !important;
    transition: all 0.2s ease !important;
    min-width: 44px !important;
    height: 30px !important;
    cursor: pointer !important;
}

.post-capsule:active, .capsule:active {
    background: rgba(255, 255, 255, 0.12) !important;
    transform: scale(0.95) !important;
}

.post-capsule i, .capsule i {
    color: var(--premium-gold) !important;
    font-size: 14px !important;
}
       
.post-capsule span, .capsule span {
    font-size: 11px !important;
    font-weight: 600 !important;
    color: rgba(255, 255, 255, 0.9) !important;
}

    /* ===== ACTION CAPSULES WRAPPER — Pill Container ===== */
.post-action-capsules, .action-capsules {
    display: flex !important;
    gap: 4px !important;
    flex: 0 1 auto !important;

    /* ✅ SOLUTION 3 — Frosted pill wraps ALL buttons together */
    background: rgba(255, 255, 255, 0.08) !important;
    backdrop-filter: blur(16px) !important;
    -webkit-backdrop-filter: blur(16px) !important;
    border: 1px solid rgba(255, 255, 255, 0.12) !important;
    border-radius: 30px !important;
    padding: 3px !important;
}

/* Save capsule wrapper — nata pill daban */
.post-save-capsule, .save-capsule {
    background: rgba(255, 255, 255, 0.08) !important;
    backdrop-filter: blur(16px) !important;
    -webkit-backdrop-filter: blur(16px) !important;
    border: 1px solid rgba(255, 255, 255, 0.12) !important;
    border-radius: 30px !important;
    padding: 3px !important;
    margin-left: 4px !important;
}


/* ===== FORCE BLACK CAPSULES ===== */
.post-action-capsules, .action-capsules,
.post-save-capsule, .save-capsule {
    background: rgba(0, 0, 0, 0.6) !important;
    border-radius: 30px !important;
    padding: 3px !important;
}

/* ===== FIX: save-capsule kada ya karɓi flex:1 daga .post-action-capsules ===== */
.post-interaction-bar .post-save-capsule.post-action-capsules,
.interaction-bar .save-capsule.action-capsules {
    flex: 0 0 auto !important;
}

       /* ===== IMMERSIVE BACK BUTTON ===== */
.immersive-back-btn {
    position: fixed;
    top: 15px; left: 15px;
    width: 36px; height: 36px;
    background: rgba(0,0,0,0.6);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-size: 16px;
    z-index: 9999;
    cursor: pointer;
    backdrop-filter: blur(10px);
    border: 1px solid rgba(255,255,255,0.3);
}

/* ===== POST MEDIA — FULL PORTRAIT ===== */
.post-media {
    min-height: 600px !important;
    aspect-ratio: 9/16 !important;
    object-fit: cover !important;
    background-color: #0b0b0b !important;
}

/* ===== MUTE TOGGLE — UNIFIED ===== */
.mute-toggle, .post-mute-toggle {
    position: absolute !important;
    bottom: 60px !important;
    right: 12px !important;
    width: 32px !important;
    height: 32px !important;
    background: rgba(0,0,0,0.65) !important;
    border-radius: 50% !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    color: white !important;
    z-index: 50 !important;
    cursor: pointer !important;
    border: 1px solid rgba(255,255,255,0.2) !important;
}

.mute-toggle i, .post-mute-toggle i {
    font-size: 13px !important;
} 


        .header-actions { display: flex; align-items: center; gap: 10px; margin-left: auto; }
        
        /* ===== FOLLOW BUTTON ===== */
           .follow-text-link {
            position: relative;
            padding: 6px 18px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 2.5px;
            text-transform: uppercase;
            color: #fde08d;
            background: linear-gradient(135deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.01));
            border: 1.5px solid #fde08d;
            border-radius: 50px; 
            cursor: pointer;
            transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1);
            box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
            overflow: hidden;
        }

        .follow-text-link::after {
            content: '';
            position: absolute;
            top: -50%; left: -50%; width: 200%; height: 200%;
            background: radial-gradient(circle, rgba(253, 224, 141, 0.2) 0%, transparent 70%);
            opacity: 0; transition: 0.8s;
        }

        .follow-text-link:hover {
            color: #111; background: #fde08d; transform: scale(1.05);
            box-shadow: 0 0 30px rgba(253, 224, 141, 0.6); letter-spacing: 4px;
        }

        .follow-text-link:hover::after { opacity: 1; transform: scale(1); }


        /* ===== GIFT BUTTON ===== */

.gift-btn-nexus {
            display: flex; align-items: center; gap: 4px;
            background: linear-gradient(145deg, #1a1a1a, #0d0d0d); 
            border: 1px solid rgba(253, 224, 141, 0.2); 
            padding: 0 8px; height: 30px; border-radius: 8px; cursor: pointer;
            transition: all 0.3s ease; box-shadow: 0 2px 5px rgba(0,0,0,0.3);
        }

        .gift-btn-nexus:active { transform: scale(0.92); }
        .gift-emoji { font-size: 14px; filter: drop-shadow(0 0 4px rgba(253, 224, 141, 0.5)); animation: giftWobble 4s infinite; }
        .gift-btn-nexus span:last-child { font-size: 10px; color: #ffffff; font-weight: 600; letter-spacing: 0.2px; text-shadow: 0 1px 2px rgba(0,0,0,0.5); }

        @keyframes giftWobble {
            0%, 90%, 100% { transform: rotate(0deg); }
            92% { transform: rotate(15deg); }
            95% { transform: rotate(-15deg); }
            98% { transform: rotate(15deg); }
        }

        .gift-btn-nexus span { white-space: nowrap; }
        .post-username {
    font-size: 12.5px !important;
    font-weight: 700 !important;
    color: rgba(255, 255, 255, 0.5) !important;
    margin-top: 0 !important;
    display: block !important;
    white-space: nowrap !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
        }

        .post-fullname {
    font-size: 14px !important;
    font-weight: 900 !important;
    color: #fff !important;
    display: inline-block !important;
    white-space: nowrap !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
        }

   /* ===== FORCE CAPSULE COLORS — FINAL OVERRIDE ===== */
.post-card .post-capsule i,
.post-card .capsule i {
    color: #ffffff !important;
    font-size: 15px !important;
}
.post-card .post-capsule svg.nx-icon-svg,
.post-card .capsule svg.nx-icon-svg {
    width: 15px !important;
    height: 15px !important;
    color: #ffffff !important;
}

.post-card .post-capsule span,
.post-card .capsule span {
    color: #ffffff !important;
    font-weight: 600 !important;
    font-size: 11px !important;
}

.post-card .post-capsule.liked i,
.post-card .capsule.liked i {
    color: #ff4d6d !important;
}


        .post-header { 
            display: flex; 
            align-items: center; 
            gap: 10px; 
            padding: 15px 15px 10px 15px; 
            margin: 0 0 10px 0;
            background: linear-gradient(180deg, rgba(253, 224, 141, 0.12) 0%, transparent 100%);
            border-bottom-left-radius: 40px 15px; 
            border-bottom-right-radius: 40px 15px;
            border-bottom: 1px solid rgba(253, 224, 141, 0.2);
            position: relative;
        }
        

        /* ===== FEED CONTAINER ===== */
        #timeline-area,
.feed-container {
    padding: 0 4px !important;
    box-sizing: border-box !important;
    overflow: hidden !important;
}

        /* ============================================================
           GYARA/SABUNTA: an sake tsara duk transition tsakanin carousel
           da grid a matsayin CROSSFADE + SCALE-MORPH mai tsantsar CSS
           (ba a dogara da JS "animation restart hack" ba kwata-kwata
           yanzu). Wannan yana kawar da matsalar "duhu ya bayyana" (flash)
           domin track da grid koyaushe suna zama a saman juna (position:
           absolute, matakin girman carousel guda daya), suna canza
           opacity/transform TARE a lokaci daya — babu wani lokaci da
           komai ba ya nan. background a carousel yana tabbatar da
           babu wani "hole" da zai bayyana ko yaushe. ============ */
        .post-media-carousel {
            position: relative !important;
            width: 100% !important;
            overflow: hidden !important;
            background: #0a0a0a !important;
            transition: height 0.45s cubic-bezier(0.65,0,0.35,1) !important;
        }

        .post-media-track {
            display: flex !important;
            width: 100% !important;
            overflow-x: auto !important;
            scroll-snap-type: x mandatory !important;
            -webkit-overflow-scrolling: touch !important;
            overscroll-behavior-x: contain !important;
            scrollbar-width: none !important;
            transition: opacity 0.4s cubic-bezier(0.4,0,0.2,1),
                        transform 0.4s cubic-bezier(0.4,0,0.2,1),
                        filter 0.4s ease !important;
        }
        .post-media-track::-webkit-scrollbar { display: none !important; }

        .post-media-slide {
            flex: 0 0 100% !important;
            scroll-snap-align: start !important;
            scroll-snap-stop: always !important;
            position: relative !important;
        }
        .post-media-slide .post-media { width: 100% !important; }

        /* Dots — same small-bullet visual language as the post-header
           menu dots, adapted to sit visibly on top of photos/videos */
        .post-media-dots {
            position: absolute !important;
            bottom: 52px !important;
            left: 0 !important;
            right: 0 !important;
            display: flex !important;
            justify-content: center !important;
            align-items: center !important;
            gap: 5px !important;
            z-index: 15 !important;
            pointer-events: none !important;
            transition: opacity 0.25s ease, transform 0.25s ease !important;
        }
        .post-media-dots .post-media-dot {
            width: 5px !important;
            height: 5px !important;
            border-radius: 50% !important;
            background: rgba(255,255,255,0.45) !important;
            box-shadow: 0 0 3px rgba(0,0,0,0.5) !important;
            transition: all 0.25s ease !important;
        }
        .post-media-dots .post-media-dot.active {
            background: var(--premium-gold) !important;
            width: 6px !important;
            height: 6px !important;
            transform: scale(1.3) !important;
        }

        /* Counter badge — top-right corner, e.g. "1/4" */
        .post-media-counter {
            position: absolute !important;
            top: 10px !important;
            right: 10px !important;
            z-index: 16 !important;
            background: rgba(0,0,0,0.55) !important;
            backdrop-filter: blur(6px) !important;
            -webkit-backdrop-filter: blur(6px) !important;
            color: #fff !important;
            font-size: 11px !important;
            font-weight: 700 !important;
            padding: 3px 9px !important;
            border-radius: 20px !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif!important;
            transition: opacity 0.25s ease, transform 0.25s ease !important;
        }

        /* Grid view — koyaushe a cikin flow (position:absolute, layer
           daya da track), ana sarrafa bayyanarsa ta hanyar opacity/
           transform/filter KAWAI (ba display:none ba) domin transition
           din ya zama santsi, mai tabbaci, kuma cikakke a koyaushe. */
        .post-media-grid {
            position: absolute !important;
            inset: 0 !important;
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            grid-auto-rows: 1fr !important;
            gap: 2px !important;
            width: 100% !important;
            height: 100% !important;
            opacity: 0 !important;
            pointer-events: none !important;
            transform: scale(1.06) !important;
            filter: blur(10px) !important;
            transition: opacity 0.4s cubic-bezier(0.4,0,0.2,1),
                        transform 0.4s cubic-bezier(0.4,0,0.2,1),
                        filter 0.4s ease !important;
        }
        .post-media-grid img, .post-media-grid video {
            width: 100% !important;
            height: 100% !important;
            object-fit: cover !important;
            display: block !important;
            background: #1a1a1a !important;
            transform: scale(0.88) !important;
            transition: transform 0.5s cubic-bezier(0.34,1.56,0.64,1) !important;
        }

        /* Duk lokacin da carousel take grid-mode: grid ya bayyana a
           sarari (a saman track), track ya boye a bayansa — TARE, a
           lokaci daya, ta hanyar crossfade + subtle blur-focus-pull
           (kamar yadda iOS/premium apps ke yi). */
        .post-media-carousel.grid-mode .post-media-track {
            position: absolute !important;
            top: 0 !important; left: 0 !important;
            width: 100% !important;
            opacity: 0 !important;
            pointer-events: none !important;
            transform: scale(0.94) !important;
            filter: blur(10px) !important;
        }
        .post-media-carousel.grid-mode .post-media-grid {
            opacity: 1 !important;
            pointer-events: auto !important;
            transform: scale(1) !important;
            filter: blur(0) !important;
        }
        .post-media-carousel.grid-mode .post-media-grid img,
        .post-media-carousel.grid-mode .post-media-grid video {
            transform: scale(1) !important;
        }
        .post-media-carousel.grid-mode .post-media-dots,
        .post-media-carousel.grid-mode .post-media-counter {
            opacity: 0 !important;
            pointer-events: none !important;
            transform: scale(0.9) !important;
        }

        /* GYARA: A cikin immersive-mode, .post-media (hoton/video na
           carousel) yana da position:absolute, wanda ke fitar da shi
           daga document flow — wannan ke sa .post-media-carousel ya
           rasa tsayi na gaskiya (ya koma 0), sabo da haka JS din
           postCard_toggleGridView yana kulle wannan 0px tsayin kafin
           ya koma grid-mode, wanda ke sa .post-media-grid (mai bukatar
           height:100% daga carousel) ma ya zama 0px = blank. Wannan
           rule tana bayar da tsayi na gaskiya ga grid view musamman a
           immersive mode, ta soke inline 0px din JS ta hanyar !important. */
        .immersive-mode .post-media-carousel.grid-mode {
            height: 100vh !important;
            height: var(--real-vh, 100dvh) !important;
        }
    `;
    document.head.appendChild(style);
})();


// 2. SHARED HELPER - Toggle video sound
window.postCard_toggleVideoSound = function(event, element) {
    event.stopPropagation();
    const video = element.previousElementSibling;
    if (video && video.tagName === 'VIDEO') {
        video.muted = !video.muted;
        element.innerHTML = video.muted
            ? '<i class="fa-solid fa-volume-xmark"></i>'
            : '<i class="fa-solid fa-volume-high"></i>';
    }
};

// 3. SHARED HELPER - Toggle like
window.postCard_toggleLike = function(event, postId) {
    event.stopPropagation();
    const btn = event.currentTarget;
    const icon = btn.querySelector('i');
    const countEl = btn.querySelector('span');

    const liked = btn.classList.toggle('liked');
    icon.style.color = liked ? '#ff4d6d' : 'var(--premium-gold)';

    let count = parseInt(countEl.textContent.replace(/,/g, '')) || 0;
    countEl.textContent = liked ? (count + 1).toLocaleString() : Math.max(0, count - 1).toLocaleString();

    // Sync to Firestore if db is available
    if (typeof db !== 'undefined' && postId) {
        const myUsername = localStorage.getItem('nexus_user_session');
        if (!myUsername) return;
        if (liked) {
            nxFamCol('likes').doc(`${postId}_${myUsername}`).set({
                postId, user: myUsername,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
        } else {
            nxFamCol('likes').doc(`${postId}_${myUsername}`).delete();
        }
    }
};


// SHARED HELPER - Restore likes bayan page load
window.postCard_restoreLikes = function(container) {
    const myUsername = localStorage.getItem('nexus_user_session');
    if (!myUsername || typeof db === 'undefined') return;

    nxFamCol('likes').where('user', '==', myUsername).get().then(snap => {
        snap.forEach(likeDoc => {
            const postId = likeDoc.data().postId;
            const card = container.querySelector(`.post-card[data-post-id="${postId}"]`);
            if (!card) return;

            const allBtns = card.querySelectorAll('.post-capsule, .capsule');
            allBtns.forEach(btn => {
                const icon = btn.querySelector('i');
                if (icon && icon.classList.contains('fa-heart')) {
                    btn.classList.add('liked');
                    icon.className = 'fa-solid fa-heart';
                    icon.style.color = '#ff4d6d';

                    nxFamCol('likes').where('postId', '==', postId).get().then(countSnap => {
                        const countEl = btn.querySelector('span');
                        if (countEl) countEl.textContent = countSnap.size > 0 ? countSnap.size : '0';
                    });
                }
            });
        });
    });
};

// 4. SHARED HELPER - Toggle save
window.postCard_toggleSave = function(event, postId) {
    event.stopPropagation();
    const btn = event.currentTarget;
    const icon = btn.querySelector('i');
    const countEl = btn.querySelector('span');

    const saved = btn.classList.toggle('saved');
    icon.style.color = saved ? '#fde08d' : 'var(--premium-gold)';
    if (countEl) countEl.textContent = saved ? 'Saved' : 'Save';
};

// 4b. SHARED HELPER — Live translate a single post (NEW)
window.postCard_toggleTranslate = function(event, postId) {
    event.stopPropagation();
    const textEl = document.querySelector(`.post-card[data-post-id="${postId}"] .post-content`);
    const linkEl = document.querySelector(`.post-card[data-post-id="${postId}"] .post-translate-link span`);
    if (!textEl || !linkEl) return;

    if (!textEl.dataset.original) textEl.dataset.original = textEl.textContent;

    const translated = textEl.dataset.translated === '1';
    if (translated) {
        textEl.textContent = textEl.dataset.original;
        textEl.dataset.translated = '0';
        linkEl.textContent = 'See translation';
    } else {
        textEl.textContent = textEl.dataset.original + ' [Auto-translated ✨]';
        textEl.dataset.translated = '1';
        linkEl.textContent = 'See original';
    }
};

// 4d. SHARED HELPER — Locked / Time-Capsule countdown (NEW)
// Drives every `.post-locked-countdown[data-unlock]` element on the page
// from a single interval, however many locked posts are rendered.
window.postCard_initLockedCountdowns = function() {
    function tick() {
        document.querySelectorAll('.post-locked-countdown[data-unlock]').forEach(el => {
            const target = parseInt(el.dataset.unlock, 10);
            if (!target) return;
            const diff = Math.max(0, target - Date.now());
            const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
            const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
            const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
            el.innerHTML = `<span>${h}</span><span>${m}</span><span>${s}</span>`;
        });
    }
    tick();
    if (window.__postCardLockedCountdownInterval) clearInterval(window.__postCardLockedCountdownInterval);
    window.__postCardLockedCountdownInterval = setInterval(tick, 1000);
};

// 4c. SHARED HELPER — Multi-reaction picker (NEW, layers on top of the
//     existing single-heart like button without changing its Firestore sync)
window.POST_REACTIONS = [
    { key: 'like', emoji: '👍' },
    { key: 'love', emoji: '❤️' },
    { key: 'care', emoji: '🥰' },
    { key: 'haha', emoji: '😂' },
    { key: 'wow',  emoji: '😮' },
    { key: 'sad',  emoji: '😢' }
];
let postCard_longPressTimer = null;
window.postCard_startLongPress = function(postId) {
    postCard_longPressTimer = setTimeout(() => window.postCard_openReactionPicker(postId), 380);
};
window.postCard_endLongPress = function() {
    clearTimeout(postCard_longPressTimer);
};
window.postCard_openReactionPicker = function(postId) {
    document.querySelectorAll('.post-reaction-picker').forEach(p => p.classList.remove('open'));
    const picker = document.getElementById(`reactpicker-${postId}`);
    if (picker) picker.classList.add('open');
};
window.postCard_pickReaction = function(event, postId, emoji) {
    event.stopPropagation();
    const card = document.querySelector(`.post-card[data-post-id="${postId}"]`);
    const likeBtn = card ? card.querySelector('.post-capsule, .capsule') : null;
    if (likeBtn) {
        likeBtn.classList.add('liked');
        const icon = likeBtn.querySelector('i');
        if (icon) icon.outerHTML = `<span style="font-size:14px;line-height:1;">${emoji}</span>`;
    }
    const picker = document.getElementById(`reactpicker-${postId}`);
    if (picker) picker.classList.remove('open');
};
document.addEventListener('click', function (e) {
    if (!e.target.closest('.post-capsule, .capsule')) {
        document.querySelectorAll('.post-reaction-picker').forEach(p => p.classList.remove('open'));
    }
});

// ============================================================
// 4e. SHARED HELPER — Multi-media carousel + grid view (NEW)
//     Normalizes whichever field a post uses to store more than
//     one image/video, drives the dots + top-right counter as the
//     user swipes, and toggles the "all-at-once" grid layout.
// ============================================================

// Accepts post.mediaUrls / post.media / post.images (array of strings
// or {url,type} objects) — falls back to the existing single post.mediaUrl
// so posts with only one image/video are completely unaffected.
window.postCard_normalizeMediaItems = function(post) {
    let raw = [];
    if (Array.isArray(post.mediaUrls) && post.mediaUrls.length) raw = post.mediaUrls;
    else if (Array.isArray(post.media) && post.media.length) raw = post.media;
    else if (Array.isArray(post.images) && post.images.length) raw = post.images;
    else if (post.mediaUrl) raw = [{ url: post.mediaUrl, type: post.mediaType || 'image' }];

    return raw.map(item => {
        if (typeof item === 'string') {
            const isVideo = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(item);
            return { url: item, type: isVideo ? 'video' : 'image' };
        }
        return { url: item.url || item.mediaUrl || '', type: item.type || item.mediaType || 'image' };
    }).filter(m => m.url);
};

// Fires on horizontal scroll of the track — computes which slide is
// centered and updates the matching dot + the "x/y" counter text.
window.postCard_handleCarouselScroll = function(event, postId) {
    const track = event.currentTarget;
    const width = track.offsetWidth || 1;
    const index = Math.max(0, Math.round(track.scrollLeft / width));

    const carousel = track.closest('.post-media-carousel');
    if (!carousel) return;

    const dots = carousel.querySelectorAll('.post-media-dot');
    dots.forEach((dot, i) => dot.classList.toggle('active', i === index));

    const counterEl = carousel.querySelector('.post-media-counter');
    if (counterEl && dots.length) counterEl.textContent = `${index + 1}/${dots.length}`;

    carousel.dataset.index = index;
};
// Yana bincika duk post-time da ke da location data, sannan yana
// juya (rotate) tsakanin timestamp da location kai-tsaye, kamar Instagram.
// Idan post bashi da location, ba a taba shi — timestamp yana kwance kamar yadda yake.
(function nxStartTimeLocationRotation() {
    setInterval(() => {
        document.querySelectorAll('.post-time[data-location]').forEach(el => {
            const loc = el.dataset.location;
            if (!loc) return; // babu location — kar a canza komai

            if (el.dataset.showing === 'time') {
                el.textContent = loc;
                el.dataset.showing = 'location';
            } else {
                el.textContent = el.dataset.time;
                el.dataset.showing = 'time';
            }
        });
    }, 4000); // kowace dakika 4 ake juyawa — kwatankwacin saurin Instagram
})();
// Swaps the single-slide swipe view for the "all images/videos at once"
// grid view, and back again — icon flips to reflect the current mode.
// Uses a FLIP-style height animation (lock current height → measure the
// new layer's natural height → animate to it) so the card never just
// jump-cuts to a shorter/taller size; it eases there smoothly while the
// outgoing layer fades+shrinks slightly and the incoming one pops in.
// Yana canza timestamp din zuwa location idan post din yana da location data,
// sannan ya koma time idan aka sake danna shi (kamar Instagram).
window.postCard_toggleTimeLocation = function(el) {
    const loc = el.dataset.location;
    if (!loc) return; // babu location data har yanzu — kar a canza komai

    if (el.dataset.showing === 'time') {
        el.textContent = loc;
        el.dataset.showing = 'location';
    } else {
        el.textContent = el.dataset.time;
        el.dataset.showing = 'time';
    }
};

window.postCard_toggleGridView = function(event, postId) {
    event.stopPropagation();

    // ===== KARIYA: hana wannan aiki gudana sau biyu a jere (idan
    // wani listener/dalili daban ya sake kiranta ba da gangan ba) =====
    if (!window.__nxGridToggleLock) window.__nxGridToggleLock = {};
    if (window.__nxGridToggleLock[postId]) return;
    window.__nxGridToggleLock[postId] = true;
    setTimeout(() => { window.__nxGridToggleLock[postId] = false; }, 200);

    const card = document.querySelector(`.post-card[data-post-id="${postId}"]`);
    if (!card) return;
    const carousel = card.querySelector('.post-media-carousel');
    const grid = card.querySelector('.post-media-grid');
    const track = card.querySelector('.post-media-track');
    if (!carousel || !grid || !track) return;

    const goingToGrid = !carousel.classList.contains('grid-mode');
const icon = event.currentTarget.querySelector('i');

    // 1) Lock the carousel at its current on-screen height so the
    //    animation has a real starting point instead of jumping.
    carousel.style.height = carousel.offsetHeight + 'px';

    // 2) Flip the state.
    carousel.classList.toggle('grid-mode', goingToGrid);
    if (icon) icon.className = goingToGrid ? 'fa-solid fa-images' : 'fa-solid fa-table-cells';

    if (goingToGrid) {
        // Sanya stagger delay ga kowanne item KAFIN mu juya grid-mode —
        // domin lokacin da CSS transition ya fara (sanadin canjin class),
        // kowanne item ya rigaya ya san lokacin dalilinsa (i*45ms). Pure
        // CSS transition (ba animation ba) — babu bukatar "restart hack",
        // domin transition yana kunna kansa daidai koyaushe idan darajar
        // property ta canza sakamakon class toggle.
        const gridItems = grid.querySelectorAll('img, video');
        gridItems.forEach((el, i) => {
            el.style.transitionDelay = (i * 40) + 'ms';
        });
    } else {
        grid.querySelectorAll('img, video').forEach(el => {
            el.style.transitionDelay = '';
        });
    }

    // 3) Grid view ya rage daidai da girman da aka riga aka kulle a
    //    step (1) — babu raguwa. Sai idan an koma track view ne kawai
    //    muke sakin height ɗin zuwa girman track na asali.
    requestAnimationFrame(() => {
        if (!goingToGrid) {
            const targetHeight = track.scrollHeight;
            carousel.style.height = targetHeight + 'px';
            setTimeout(() => { carousel.style.height = ''; }, 460);
        }
    });
    if (navigator.vibrate) navigator.vibrate(10);
};

// ============================================================
// 5. MASTER generatePostHTML() — SINGLE SOURCE OF TRUTH
//    Duka homepage da profile timeline suna amfani da wannan
// ============================================================

// XSS: clean user-written fields before they reach HTML
function nxSafeText(v) { return typeof v === 'string' ? v.replace(/'/g, '\u2019').replace(/"/g, '\u201d').replace(/[<>`\\]/g, '') : v; }
function nxSafeUrl(v) { return typeof v === 'string' ? v.replace(/["'<>`\\\s]/g, function (c) { return encodeURIComponent(c).replace("'", '%27'); }) : v; }
function nxSafeId(v) { return String(v == null ? '' : v).replace(/[<>"'`\\&;()]/g, ''); }
function nxSafePost(p) {
    var o = Object.assign({}, p);
    ['id', 'username', 'fullName', 'pageId', 'pageCategory'].forEach(function (k) { if (o[k] != null) o[k] = nxSafeText(o[k]); });
    ['mediaUrl', 'userProfilePic'].forEach(function (k) { if (o[k]) o[k] = nxSafeUrl(o[k]); });
    if (Array.isArray(o.mediaUrls)) o.mediaUrls = o.mediaUrls.map(function (m) { return typeof m === 'string' ? nxSafeUrl(m) : Object.assign({}, m, { url: nxSafeUrl(m && m.url) }); });
    return o;
}

window.generatePostHTML = function(post) {
    post = nxSafePost(post);
    const postId = post.id || '';

    
       // --- Avatar ---
const nxMe = (function () { try { return localStorage.getItem('nexus_user_session') || ''; } catch (e) { return ''; } })();
const nxMyPic = (function () { try { return nxMe && post.username === nxMe ? (localStorage.getItem('userProfilePic') || '') : ''; } catch (e) { return ''; } })();
const nxStoredPic = (post.userProfilePic && !/^(undefined|null)$/i.test(String(post.userProfilePic))) ? post.userProfilePic : '';
const rawPic = nxMyPic || nxStoredPic || npAvatarSvg(post.username || 'user');
        const avatarUrl = rawPic.includes('cloudinary.com')
        ? rawPic.replace('/upload/', '/upload/f_auto,q_auto,w_100,h_100,c_fill/')
        : rawPic;

    // --- Media ---
    // NEW: normalize into a list first — if the post has more than one
    // image/video we render the carousel; otherwise we fall through to
    // the exact original single-media markup (zero change for those posts).
    const nxMediaItems = window.postCard_normalizeMediaItems(post);
    let mediaWrapperHTML = '';

    if (nxMediaItems.length > 1) {
        // ---- NEW: multi-media carousel + dots + counter + grid ----
        const boostTagHTML = post.boosted
            ? `<div class="post-boost-tag"><i class="fa-solid fa-rocket"></i> Sponsored</div>`
            : '';

        const nxFastUrl = (url) => (url && url.includes('cloudinary.com'))
            ? url.replace('/upload/', '/upload/f_auto,q_auto,w_700/')
            : (window.npMediumUrl ? window.npMediumUrl(url) : url);

        const slidesHTML = nxMediaItems.map(item => {
            const fUrl = nxFastUrl(item.url);
            if (item.type === 'video') {
                return `<div class="post-media-slide">
                    <video src="${fUrl}" class="post-media" loop playsinline muted preload="none"></video>
                    <div class="post-mute-toggle" onclick="postCard_toggleVideoSound(event, this)">
                        <i class="fa-solid fa-volume-xmark"></i>
                    </div>
                </div>`;
            }
            return `<div class="post-media-slide"><img src="${fUrl}" data-orig="${item.url}" onerror="npThumbFail(this)" class="post-media" loading="lazy" alt="post image"></div>`;
        }).join('');

        const dotsHTML = nxMediaItems.map((_, i) => `<span class="post-media-dot${i === 0 ? ' active' : ''}"></span>`).join('');

        const gridHTML = nxMediaItems.map(item => item.type === 'video'
    ? `<video src="${nxFastUrl(item.url)}" muted playsinline preload="none"></video>`
    : `<img src="${nxFastUrl(item.url)}" data-orig="${item.url}" onerror="npThumbFail(this)" alt="post image">`
).join('');

        mediaWrapperHTML = `
            <div style="position:relative;">
                ${boostTagHTML}
                <div class="post-media-carousel">
                    <div class="post-media-track" onscroll="postCard_handleCarouselScroll(event,'${postId}')">
                        ${slidesHTML}
                    </div>
                    <div class="post-media-dots">${dotsHTML}</div>
                    <div class="post-media-counter">1/${nxMediaItems.length}</div>
                    <div class="post-media-grid">${gridHTML}</div>
                </div>
            </div>`;
    } else if (post.mediaUrl) {
        // ---- EXISTING single-media path — UNCHANGED ----
        const fastUrl = post.mediaUrl.includes('cloudinary.com')
            ? post.mediaUrl.replace('/upload/', '/upload/f_auto,q_auto,w_700/')
            : (window.npMediumUrl ? window.npMediumUrl(post.mediaUrl) : post.mediaUrl);

        const boostTagHTML = post.boosted
            ? `<div class="post-boost-tag"><i class="fa-solid fa-rocket"></i> Sponsored</div>`
            : '';

        if (post.mediaType === 'video') {
            mediaWrapperHTML = `
                <div style="position:relative;">
                    ${boostTagHTML}
                    <video src="${fastUrl}"
                        class="post-media"
                        loop playsinline muted preload="none">
                    </video>
                    <div class="post-mute-toggle"
                         onclick="postCard_toggleVideoSound(event, this)">
                        <i class="fa-solid fa-volume-xmark"></i>
                    </div>
                </div>`;
        } else {
            mediaWrapperHTML = `<div style="position:relative;">${boostTagHTML}<img src="${fastUrl}" data-orig="${post.mediaUrl}" onerror="npThumbFail(this)" class="post-media" loading="lazy" alt="post image"></div>`;
        }
    }

    // --- Timestamp ---
    let timeStr = '';
    if (post.timestamp) {
        const ts = post.timestamp.toDate ? post.timestamp.toDate() : new Date(post.timestamp);
        const diff = Math.floor((Date.now() - ts) / 1000);
        if (diff < 60)          timeStr = diff + ' seconds ago';
        else if (diff < 120)    timeStr = '1 minute ago';
        else if (diff < 3600)   timeStr = Math.floor(diff/60) + ' minutes ago';
        else if (diff < 7200)   timeStr = '1 hour ago';
        else if (diff < 86400)  timeStr = Math.floor(diff/3600) + ' hours ago';
        else if (diff < 172800) timeStr = '1 day ago';
        else if (diff < 518400) timeStr = Math.floor(diff/86400) + ' days ago';
        else {
            const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
            const day = ts.getDate();
            const suffix = day===1||day===21||day===31?'st':day===2||day===22?'nd':day===3||day===23?'rd':'th';
            timeStr = day + suffix + ' ' + months[ts.getMonth()];
        }
    }

    // --- Like count ---
    const likes = post.likesCount || post.likes || 0;
    const comments = post.commentsCount || post.commentCount || post.comments || 0;
  
   // --- Is the current viewer the person who made this post? (NEW) ---
    // Follow & Gift buttons should only show to OTHER members, never to the poster themself.
    const currentViewer = (typeof localStorage !== 'undefined') ? localStorage.getItem('nexus_user_session') : null;
    const normalizeName = (s) => (s || '').toString().trim().toLowerCase();
    const isOwnPost = !!(
        (currentViewer && post.username && normalizeName(currentViewer) === normalizeName(post.username))
        || (typeof window !== 'undefined' && window.CURRENT_PAGE_OWNER && normalizeName(window.CURRENT_PAGE_OWNER) === normalizeName(post.username))
    );
    // Page posts: the author is the page, not a user — no user-follow / user-gift buttons (the page has its own Follow)
    const nxIsPagePost = !!post.pageId;
    const followButtonHTML = (isOwnPost || nxIsPagePost)
        ? ''
        : `<div class="gift-btn-nexus follow-btn-nexus" onclick="handleFollowBtn(this)" style="cursor: pointer;">
        <span style="font-size: 10px; font-weight: 600; color: #ffffff;">Follow</span>
    </div>`;
    const giftButtonHTML = (isOwnPost || nxIsPagePost)
        ? ''
        : `<div class="gift-btn-nexus" onclick="openGiftPanel('${String(post.username||'').replace(/[^A-Za-z0-9_.-]/g,'')}')">
                    <span class="gift-emoji">🎁</span>
                    <span style="font-size: 10px;">Gift</span>
                </div>`;
   
   // --- Pinned tag (NEW) ---
    const pinnedTagHTML = post.pinned
        ? `<div class="post-pinned-tag"><i class="fa-solid fa-thumbtack"></i> Pinned post</div>`
        : '';

    // --- Locked / Time-Capsule box (NEW) — replaces content+media when post.locked is true ---
    const lockedBoxHTML = post.locked
        ? `<div class="post-locked-box">
            <i class="fa-solid fa-box-archive post-locked-icon"></i>
            <div class="post-locked-title">${nxEsc(post.lockedTitle || 'A message unlocks for followers soon')}</div>
            <div class="post-locked-subtitle">${nxEsc(post.lockedSubtitle || 'Time-Capsule Post')}</div>
            ${post.unlockAt ? `<div class="post-locked-countdown" data-unlock="${new Date(post.unlockAt).getTime()}"></div>` : ''}
        </div>`
        : '';

    // --- Reaction picker markup (NEW, sits on the existing like capsule) ---
    const reactionPickerHTML = `
        <div class="post-reaction-picker" id="reactpicker-${postId}">
            ${window.POST_REACTIONS.map(r => `<span onclick="postCard_pickReaction(event,'${postId}','${r.emoji}')">${r.emoji}</span>`).join('')}
        </div>`;

    // --- Grid-toggle button (NEW) — lives inside the SAME save pill as
    // the bookmark icon, only rendered for multi-media posts, so the
    // right-hand pill holds two icons together the same way the left-hand
    // pill already holds four (like / comment / repost / share). ---
    const gridToggleHTML = nxMediaItems.length > 1
        ? `<div class="post-capsule" onclick="postCard_toggleGridView(event, '${postId}')">
                <i class="fa-solid fa-table-cells"></i>
            </div>`
        : '';

    // --- Group-page-only actions (NEW) — active only while group.js is the current page
    // (window.nxGroupPageActive), so homepage / profile / pages timelines are untouched.
    //  * the existing (previously inert) share arrow becomes "Discuss in chat"
    //  * group admins get a small pin button inside the save pill ---
    const nxOnGroupPage = !!(window.nxGroupPageActive && postId);
    const shareCapsuleAttrs = nxOnGroupPage
        ? ` title="Discuss in chat" onclick="event.stopPropagation(); nxGroupPostDiscuss('${postId}')"`
        : ` title="Share" onclick="postCard_openShare(event, '${postId}')"`;
    const groupPinHTML = (nxOnGroupPage && typeof window.nxGroupCanPin === 'function' && window.nxGroupCanPin())
        ? `<div class="post-capsule" title="${post.pinned ? 'Unpin' : 'Pin'} for the whole group" onclick="event.stopPropagation(); nxGroupPostPin('${postId}')" style="min-width:34px !important; padding:6px 10px !important;">
                <i class="fa-solid fa-thumbtack"${post.pinned ? ' style="color:#fde08d;"' : ''}></i>
            </div>`
        : '';

    return `
    <div class="post-card" data-post-id="${postId}" data-username="${nxEsc(post.username || '')}" data-category="${nxEsc(post.category || 'normal')}" data-media-type="${nxEsc(post.mediaType || 'none')}" onclick="
        const media = this.querySelector('.post-media');
        if(media && media.tagName === 'VIDEO' && typeof toggleImmersive === 'function') toggleImmersive(this);
    ">
        ${pinnedTagHTML}
                  <div class="post-header ${post.isVerified ? 'post-header-premium' : ''}">
            <a href="${post.pageId ? 'pages.html?page=' + encodeURIComponent(post.pageId) : 'me.html?user=' + encodeURIComponent(post.username || '')}"${post.pageId ? ` data-nx-ov="page" onclick="event.preventDefault(); event.stopPropagation(); (window.NexusRouter && NexusRouter.navigateTo) ? NexusRouter.navigateTo('pages.html?page=${encodeURIComponent(post.pageId)}') : (window.location.href='pages.html?page=${encodeURIComponent(post.pageId)}');"` : ''}
               style="position:absolute; left:0; top:0; width:54px; height:54px; display:block; z-index:20; text-decoration:none;">
               <img src="${window.npThumbUrl ? window.npThumbUrl(avatarUrl) : avatarUrl}" data-orig="${avatarUrl}" data-user="${String(post.username || '').replace(/"/g, '')}"
                     class="post-avatar"
                     loading="lazy"
                     alt=""
                     onerror="window.npAvFix(this)"> 
                            </a>

<div class="post-username-row" style="display: flex !important; flex-direction: column !important; justify-content: center !important; flex: 1 !important; min-width: 0 !important; margin: 0 0 0 2px !important;">

    <!-- Full name a sama, tare da verified badge -->
    <div style="display:flex; align-items:center; gap:1px; line-height:1.2; min-width:0; margin-top:3px;">
        <span class="post-fullname" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size:14px !important; font-weight:900; color:#fff !important; letter-spacing:0.3px; text-shadow: 0 1px 3px rgba(0,0,0,0.6), 0 0 1px rgba(0,0,0,0.45), 0 0 9px rgba(255,255,255,0.35); position:relative; top:1px; flex:0 1 auto; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${nxEsc(post.fullName || post.username || 'unknown')}</span>        
        <svg width="14" height="14" viewBox="0 0 24 24" style="flex-shrink: 0;">
<path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.97-.81-4.08s-2.49-1.46-4.08-1.27c-.66-1.1-1.91-1.81-3.17-1.81s-2.51.71-3.17 1.81c-1.58-.19-3.07.16-4.08 1.27s-1.27 2.69-.81 4.08c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.97.81 4.08s2.49 1.46 4.08 1.27c.66 1.1 1.91 1.81 3.17 1.81s2.51-.71 3.17-1.81c1.58.19 3.07-.16 4.08-1.27s1.27-2.69.81-4.08c1.31-.67 2.19-1.91 2.19-3.34z" fill="#000"/>
  <path d="M10.54 16.25L6.85 12.5l1.44-1.44 2.25 2.25 5.27-5.27 1.44 1.44-6.71 6.77z" fill="#fff"/>
</svg>
    </div>

    <!-- Username + timestamp a layi daya, a kasan fullname -->
    <div class="post-meta-row" style="display:flex !important; align-items:center !important; gap:4px !important; min-width:0 !important; margin-top:4px !important;">
         ${nxIsPagePost
            ? `<span class="post-username post-page-cat"${post.pageCategory ? '' : ` data-need-cat="${post.pageId}"`} style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size:12.5px !important; font-weight:600; color:rgba(255,255,255,0.8) !important; text-shadow: 0 1px 2px rgba(0,0,0,0.5); flex:0 1 auto; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:55%;">${post.pageCategory ? String(post.pageCategory).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])) : ''}</span>`
            : `<span class="post-username" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size:12.5px !important; font-weight:700; color:rgba(255,255,255,0.8) !important; text-shadow: 0 1px 2px rgba(0,0,0,0.5); flex-shrink:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:55%;"><span style="font-size:0.8em; position:relative; top:-1px;">@</span>${nxEsc(post.username || 'unknown')}</span>`}
        ${timeStr ? (() => {
            let cleanTime = timeStr.replace(/(\d+)(st|nd|rd|th)\b/gi, '$1').replace(/,/g, '');
            cleanTime = cleanTime.toLowerCase();
            let transformStyle = !cleanTime.includes('ago') ? 'capitalize' : 'lowercase';
            return `<span class="post-meta-dot" style="color:rgba(255,255,255,0.35); font-size:11px; flex-shrink:0;">·</span>
            <span class="post-time"
                  data-time="${cleanTime}"
                  data-location="${nxEsc(post.location || '')}"
                  data-showing="time"
                  style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size:11px !important; font-weight: 500 !important; color:rgba(255,255,255,0.92) !important; text-shadow: 0 1px 2px rgba(0,0,0,0.5); flex-shrink:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-transform: ${transformStyle} !important;">${cleanTime}</span>`;
        })() : ''}
    </div>
    ${window.nxMusicLineHTML ? window.nxMusicLineHTML(post, postId) : ''}
</div>
                        
                <div class="header-actions" onclick="stopProp(event)" style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
    ${followButtonHTML}

                
                ${giftButtonHTML}
            </div> 
            
             <div onclick="event.stopPropagation(); openNeuralMenu('${postId}', '${(post.username||'').replace(/'/g,"\\'")}');"
                 style="font-size: 16px; cursor: pointer; padding: 0 2px; display: flex; align-items: center; gap: 2px; flex-shrink: 0;">              
                <span class="dot-item" style="color: #000000; font-weight: 900; display: inline-block; animation: dotSequence 1.5s infinite ease-in-out;">•</span>
                <span class="dot-item" style="color: #000000; font-weight: 900; display: inline-block; animation: dotSequence 1.5s infinite ease-in-out; animation-delay: 0.3s;">•</span>
                <span class="dot-item" style="color: #000000; font-weight: 900; display: inline-block; animation: dotSequence 1.5s infinite ease-in-out; animation-delay: 0.6s;">•</span>
            </div>

            <style>
                @keyframes dotSequence {
                    0%, 100% { transform: scale(1); opacity: 0.3; }
                    50% { transform: scale(1.4); opacity: 1; }
                }
            </style>
            
   
            
        </div>
        ${post.locked ? lockedBoxHTML : `
       ${post.repostOf ? '<div class="nx-repost-label"><i class="fa-solid fa-retweet"></i> Reposted</div>' : ''}
       ${(post.content || post.text || post.caption || post.body) ? nxContentHTML(post.content || post.text || post.caption || post.body, post.bg) : ''}
        ${window.nxPostExtrasHTML ? window.nxPostExtrasHTML(post, postId) : ''}
        ${post.translatable ? `<div class="post-translate-link" onclick="postCard_toggleTranslate(event,'${postId}')"><i class="fa-solid fa-language"></i> <span>See translation</span></div>` : ''}

            ${post.repostOf ? nxRepostEmbedHTML(post) : ''}
            <div style="position:relative;" ondblclick="postCard_doubleTapLike(this,'${postId}')">${mediaWrapperHTML}</div>
        `}

        <div class="post-interaction-bar" onclick="stopProp(event)">
            <div class="post-action-capsules">
               
                <div class="post-capsule" data-nx="like" onclick="postCard_tapLike(this, event, '${postId}')"
                    oncontextmenu="event.preventDefault(); postCard_openReactionPicker('${postId}')"
                    ontouchstart="postCard_startLongPress('${postId}')"
                    ontouchend="postCard_endLongPress()"
                >
                    <i class="fa-regular fa-heart"></i>
                    <span>${likes}</span>
                    ${reactionPickerHTML}
                </div>
               
                 <div class="post-capsule" onclick="event.stopPropagation(); handleCommentBtn('${post.id}', event)" id="comment-btn-${post.id}">
                     <svg class="nx-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="transform:scaleX(-1);"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                    
                    <span id="comment-count-${post.id}">${comments}</span>
                </div>

                 <div class="post-capsule" title="Repost" onclick="postCard_openRepost(event, '${postId}')"><svg class="nx-icon-svg" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" d="M11.534 7H13.5V9a.5.5 0 0 1-1 0V7.466L11.534 9.4a.25.25 0 0 1-.384 0L9.184 7.04a.25.25 0 0 1 .192-.41h1.842V4.5a.5.5 0 0 1 1 0zM4.466 9H2.5V7a.5.5 0 0 0-1 0v2.534L2.966 7.6a.25.25 0 0 0-.192-.41H.932a.25.25 0 0 0-.192.41L2.706 9.96a.25.25 0 0 0 .384 0L4.658 7.6a.25.25 0 0 0-.192-.41H4.466V9z"/><path d="M8 3c-1.552 0-2.94.707-3.857 1.818a.5.5 0 1 1-.771-.636A6.002 6.002 0 0 1 13.917 7H12.9A5.002 5.002 0 0 0 8 3zM3.1 9a5.002 5.002 0 0 0 8.757 2.182.5.5 0 1 1 .771.636A6.002 6.002 0 0 1 2.083 9H3.1z"/></svg><span>${post.repostsCount || 0}</span></div>
                <div class="post-capsule"${shareCapsuleAttrs}><svg class="nx-icon-svg" viewBox="0 0 16 16" fill="currentColor" style="transform:scaleX(-1);"><path d="M5.921 11.9 1.353 8.62a.719.719 0 0 1 0-1.238L5.921 4.1A.716.716 0 0 1 7 4.719V6c1.5 0 6 0 7 8-2.5-4.5-7-4-7-4v1.281c0 .56-.606.898-1.079.622z"/></svg></div>           
            </div>
            
                
            <div class="post-action-capsules post-save-capsule" style="flex:0 0 auto !important;margin-left:auto !important;">
                ${groupPinHTML}
                   <div class="post-capsule" data-nx="save" onclick="toggleSave(this, '${post.id}')" style="min-width:auto;">
                    <i class="fa-regular fa-bookmark"></i>
                </div>
                ${gridToggleHTML}
            </div>
        </div>
        </div>`;
};


// ============================================================
// 6. CONVEYOR STORIES — Auto-sliding belt
// ============================================================   
   // SHARED - Follow button handler
window.handleFollowBtn = function(btn) {
    const span = btn.querySelector('span');
    const isFollowing = span.textContent.trim() === 'Following';

    if (isFollowing) {
        // Unfollow — dawo exact asali
        span.textContent = 'Follow';
        btn.classList.remove('following');
    } else {
        // Follow — expand kaɗan
        span.textContent = 'Following';
        btn.classList.add('following');
    }

    if (navigator.vibrate) navigator.vibrate(10);
};
 
 // ============================================================
// 7. SHARED toggleImmersive — Don dukkan pages su iya amfani
// ============================================================
window.toggleImmersive = function(card) {
    if (event && event.target.closest('.interaction-bar')) return;
    if (event && event.target.closest('.post-interaction-bar')) return;
    if (event && event.target.closest('.header-actions')) return;
    if (event && event.target.closest('.follow-text-link')) return;
    if (event && event.target.closest('.gift-btn-nexus')) return;
    if (event && event.target.closest('a')) return;

    const video = card.querySelector('video');
    const footer = document.getElementById('instaFooter');

    if (!card.classList.contains('immersive-mode')) {
        card.style.minHeight = card.offsetHeight + 'px';
        card._savedScrollTop = window.scrollY || window.pageYOffset;
        card.classList.add('immersive-mode');
       document.body.classList.add('nx-video-immersive-active');

        // if (footer) footer.classList.add('footer-hidden');

        if (video) {
            video.style.cssText = `
                position: fixed !important;
                top: 0 !important; left: 0 !important;
                width: 100vw !important; height: 100vh !important; height: var(--real-vh, 100dvh) !important;
                max-height: none !important; min-height: unset !important;
                object-fit: cover !important; border-radius: 0 !important;
                z-index: 4999 !important; background: #000 !important; margin: 0 !important;
            `;
            video.muted = false;
            video.onclick = function(e) {
                e.stopPropagation();
                if (video.paused) { video.play(); } else { video.pause(); }
            };
        }

        // ← WANNAN NE AKA ƘARA — Fara immersive scroll idan video ne
        if (video && typeof window.nexusImmersiveStart === 'function') {
            window.nexusImmersiveStart(card);
        }

        history.pushState({ immersive: true }, '');
        window.onpopstate = function() {
            const sv = document.getElementById('nexusSplitView');
            if (sv) {
                sv.remove();
                document.body.style.overflow = '';
                history.pushState({ immersive: true }, '');
                return;
            }
            window.exitImmersive(card);
        };

    } else {
        window.exitImmersive(card);
    }
};


window.exitImmersive = function(card) {
    const video = card.querySelector('video');
    const footer = document.getElementById('instaFooter');

    card.classList.remove('immersive-mode');
   document.body.classList.remove('nx-video-immersive-active');
    if (footer) footer.classList.remove('footer-hidden');

    if (typeof window.nexusImmersiveStop === 'function') {
        window.nexusImmersiveStop();
    }
    
    if (card._immersiveScrollHandler) {
        document.removeEventListener('touchmove', card._immersiveScrollHandler);
        card._immersiveScrollHandler = null;
    }
    if (card._immersiveTouchStartHandler) {
        document.removeEventListener('touchstart', card._immersiveTouchStartHandler);
        card._immersiveTouchStartHandler = null;
    }
    if (card._immersiveTouchEndHandler) {
        document.removeEventListener('touchend', card._immersiveTouchEndHandler);
        card._immersiveTouchEndHandler = null;
    }

    // Cire swipe overlay
    const overlay = document.getElementById('nexus-swipe-overlay');
    if (overlay) overlay.remove();

    const backBtn = document.querySelector('.immersive-back-btn');
    if (backBtn) backBtn.remove();

    if (video) {
        video.style.cssText = '';
        video.onclick = null;
    }

    card.style.minHeight = '';

    if (card._savedScrollTop !== undefined) {
        window.scrollTo({ top: card._savedScrollTop, behavior: 'auto' });
    }

    window.onpopstate = null;
};

// ============================================================
// 8. VIDEO OBSERVER & SOUND CONTROL — Central Command
// ============================================================

window.nexusVideoObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        const vid = entry.target;
        const card = vid.closest('.post-card');
        if (entry.isIntersecting) {
            if (window.nexusCurrentVideo && window.nexusCurrentVideo !== vid) {
                window.nexusCurrentVideo.pause();
                window.nexusCurrentVideo.muted = true;
                window.nexusCurrentVideo.currentTime = 0;
                const prevCard = window.nexusCurrentVideo.closest('.post-card');
                if (prevCard) {
                    const prevIcon = prevCard.querySelector('.post-mute-toggle i');
                    if (prevIcon) prevIcon.className = 'fa-solid fa-volume-xmark';
                }
            }
            vid.muted = !window.nexusGlobalSound;
            vid.play().catch(() => {});
            window.nexusCurrentVideo = vid;
            if (card) {
                const icon = card.querySelector('.post-mute-toggle i');
                if (icon) icon.className = window.nexusGlobalSound
                    ? 'fa-solid fa-volume-high'
                    : 'fa-solid fa-volume-xmark';
            }
        } else {
            vid.pause(); vid.muted = true; vid.currentTime = 0;
            if (card) {
                const icon = card.querySelector('.post-mute-toggle i');
                if (icon) icon.className = 'fa-solid fa-volume-xmark';
            }
            if (window.nexusCurrentVideo === vid) window.nexusCurrentVideo = null;
        }
    });
}, { threshold: [0, 0.1] });

// Global sound state
window.nexusGlobalSound = false;
window.nexusCurrentVideo = null;

// Toggle sound — ana kiran sa daga post card mute button
window.postCard_toggleVideoSound = function(event, element) {
    event.stopPropagation();
    const video = element.previousElementSibling;
    if (!video || video.tagName !== 'VIDEO') return;

    const card = element.closest('.post-card');
    const icon = element.querySelector('i');
    window.nexusGlobalSound = !window.nexusGlobalSound;

    if (window.nexusGlobalSound) {
        // Mute duk sauran videos
        document.querySelectorAll('video').forEach(other => {
            if (other !== video) {
                other.muted = true;
                const otherIcon = other.closest('.post-card')?.querySelector('.post-mute-toggle i');
                if (otherIcon) otherIcon.className = 'fa-solid fa-volume-xmark';
            }
        });
        video.muted = false;
        if (icon) icon.className = 'fa-solid fa-volume-high';
    } else {
        video.muted = true;
        if (icon) icon.className = 'fa-solid fa-volume-xmark';
    }
};

// Observe videos bayan an render posts
window.postCard_observeVideos = function() {
    window.nexusVideoObserver.disconnect();
    document.querySelectorAll('video.post-media, video').forEach(vid => {
        vid.muted = true;
        window.nexusVideoObserver.observe(vid);
    });
};

// Priority — video mafi kusa da tsakiyar screen ya yi play
window.postCard_handleVideoPriority = function() {
    const videos = document.querySelectorAll('.post-media');
    let focusVideo = null;
    let minDistance = Infinity;
    const screenCenter = window.innerHeight / 2;

    videos.forEach(video => {
        if (video.tagName !== 'VIDEO') return;
        const rect = video.getBoundingClientRect();
        const videoCenter = rect.top + rect.height / 2;
        const distance = Math.abs(screenCenter - videoCenter);
        if (rect.top < window.innerHeight && rect.bottom > 0 && distance < minDistance) {
            minDistance = distance;
            focusVideo = video;
        }
        if (video !== focusVideo) video.pause();
    });

    if (focusVideo) focusVideo.play().catch(() => {});
};

window.stopProp = function(e) { e.stopPropagation(); };

window.triggerPulse = function(btn, e) {
    if (e) e.stopPropagation();
    const icon = btn.querySelector('i');
    const tokenDisplay = document.getElementById('token-count');
    if (icon.classList.contains('fa-regular')) {
        icon.classList.replace('fa-regular', 'fa-solid');
        icon.style.color = "#ff4757";
        if (navigator.vibrate) navigator.vibrate(50);
        if (tokenDisplay) {
            let t = parseFloat(tokenDisplay.innerText) || 0;
            t += 0.0005;
            tokenDisplay.innerText = t.toFixed(4) + " NT";
        }
    } else {
        icon.classList.replace('fa-solid', 'fa-regular');
        icon.style.color = "#fff";
    }
};

window.openGiftPanel = function(username) {
    alert("Congratulations, you have successfully gifted" + username);
};


window.toggleSave = async function(btn, postId) {
    const icon = btn.querySelector('i');
    const text = btn.querySelector('span');
    icon.classList.toggle('fa-solid');
    icon.classList.toggle('fa-regular');

    const myUser = localStorage.getItem('nexus_user_session') || 'Sadiq_Alhassan';

    if (icon.classList.contains('fa-solid')) {
        text.innerText = "Saved";
        btn.style.color = "var(--premium-gold)";
        if (typeof db !== 'undefined') {
            try {
                await db.collection("saved_posts").doc(`${myUser}_${postId}`).set({
                    userId: myUser, postId: postId,
                    savedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            } catch(e) { console.error("Error saving:", e); }
        }
    } else {
        text.innerText = "Save";
        btn.style.color = "#fff";
        if (typeof db !== 'undefined') {
            try {
                await db.collection("saved_posts").doc(`${myUser}_${postId}`).delete();
            } catch(e) { console.error("Error removing:", e); }
        }
    }
};


// IMMERSIVE VIDEO SCROLL ENGINE - UP/DOWN SWIPE AUTOMATION
(function() {
    const S = { _swiping: false };

    window.nexusImmersiveStart = function(card) {
        let touchStartY = 0;
        function onTouchStart(e) { touchStartY = e.touches[0].clientY; }
       
        function onTouchMove(e) {
            if (!card.classList.contains('immersive-mode')) return;
            const currentY = e.touches[0].clientY;
            const totalSwipe = currentY - touchStartY;

            if (totalSwipe < -80 && !S._swiping) {
                S._swiping = true;
                goToNextVideo(card);
                setTimeout(() => { S._swiping = false; }, 600);
            }
            if (totalSwipe > 80 && !S._swiping) {
                S._swiping = true;
                goToPreviousVideo(card);
                setTimeout(() => { S._swiping = false; }, 600);
            } 
        }

        document.addEventListener('touchstart', onTouchStart, { passive: true });
        document.addEventListener('touchmove', onTouchMove, { passive: true });
    };

    function goToNextVideo(currentCard) {
        const cards = Array.from(document.querySelectorAll('.post-card')).filter(c => c.querySelector('video'));
        const currentIndex = cards.indexOf(currentCard);
        
        if (currentIndex !== -1 && cards[currentIndex + 1]) {
            // 1. Kashe bidiyon yanzu kafin a tsallaka
            const currentVid = currentCard.querySelector('video');
            if (currentVid) {
                currentVid.pause();
                currentVid.muted = true;
            }
            
            window.exitImmersive(currentCard);
            window.toggleImmersive(cards[currentIndex + 1]);
        }
    }

    function goToPreviousVideo(currentCard) {
        const cards = Array.from(document.querySelectorAll('.post-card')).filter(c => c.querySelector('video'));
        const currentIndex = cards.indexOf(currentCard);
        
        if (currentIndex > 0) {
            // 1. Kashe bidiyon yanzu kafin a koma baya
            const currentVid = currentCard.querySelector('video');
            if (currentVid) {
                currentVid.pause();
                currentVid.muted = true;
            }
            
            window.exitImmersive(currentCard);
            window.toggleImmersive(cards[currentIndex - 1]);
        }
    }
})();

// ============================================================
// 9. NEXUS COMMENT OVERLAY — Cikakken tsarin comments na cikin
//    gida (NATIVE, ba iframe ba, ba window.location.href ba).
//
//    Ana amfani da shi DUKA a NORMAL mode (bottom-sheet cikakke)
//    da IMMERSIVE mode (split-view: video 42% + comments 58%).
//    Yana amfani da `db` din da page (social.html/me.html) ya
//    riga ya kirkira — BABU sake yin firebase.initializeApp.
//
//    Firestore schema: nexus_contributions
//      { author, text, postId, parentId, timestamp, likes }
//    (Daidai da tsohon comments.html domin comments da suka
//     riga suka wanzu su nuna daidai)
// ============================================================
(function () {

    let nexcmBuilt = false;
    let nexcmCurrentPostId = null;
    let nexcmUnsub = null;
    let nexcmMode = 'normal';
    let nexcmTargetReplyId = null;
    let nexcmActiveReplyUser = '';
    let nexcmCurrentOverlayTargetId = '';
    let nexcmOverlayActiveUser = '';

    function nexcmCurrentUsername() {
        return localStorage.getItem('nexus_user_session') || 'Anonymous';
    }
    function nexcmCurrentAvatarUrl() {
        const u = nexcmCurrentUsername();
               return localStorage.getItem('userProfilePic') || (window.NX_AV_BRAND || npAvatarSvg(u)); 
    }

    function injectNexcmStyles() {
        if (document.getElementById('nexcm-styles')) return;
        const style = document.createElement('style');
        style.id = 'nexcm-styles';
        style.textContent = `
            .nexcm-overlay {
                position: fixed; inset: 0; z-index: 9000;
                display: none; flex-direction: column;
                background: rgba(0,0,0,0.75);
            }
            .nexcm-overlay.nexcm-open { display: flex; }

            .nexcm-video-half {
                display: none;
                flex: 0 0 42%;
                position: relative;
                background: #000;
                overflow: hidden;
            }
            .nexcm-overlay.nexcm-immersive .nexcm-video-half { display: block; }

            #nexcmMediaSlot { width: 100%; height: 100%; }
            #nexcmMediaSlot video, #nexcmMediaSlot img { width: 100%; height: 100%; object-fit: cover; display: block; }

            .nexcm-video-close {
                position: absolute; top: 10px; left: 12px;
                width: 32px; height: 32px; border-radius: 50%;
                background: rgba(0,0,0,0.6); border: none; color: #fff;
                font-size: 15px; cursor: pointer; display: flex;
                align-items: center; justify-content: center;
                z-index: 10; backdrop-filter: blur(8px);
                border: 1px solid rgba(255,255,255,0.2);
            }

            .nexcm-mini-info {
                position: absolute; bottom: 0; left: 0; right: 0;
                padding: 10px 14px;
                background: linear-gradient(transparent, rgba(0,0,0,0.85));
                display: flex; align-items: center; gap: 8px;
            }
            .nexcm-mini-avatar { width: 28px; height: 28px; border-radius: 50%; border: 1.5px solid #fde08d; object-fit: cover; }
            .nexcm-mini-username { color: #fff; font-size: 13px; font-weight: 700; }

            .nexcm-panel {
                flex: 1; min-height: 0;
                background-color: #050505 !important;
                backdrop-filter: blur(25px);
                -webkit-backdrop-filter: blur(25px);
                border-top: 1px solid rgba(253,224,141,0.15);
                border-radius: 22px 22px 0 0;
                display: flex; flex-direction: column;
                position: relative; overflow: hidden;
                transform: translateY(100%);
                transition: transform 0.35s cubic-bezier(0.165,0.84,0.44,1);
                max-height: 100%;
            }
            .nexcm-overlay.nexcm-open .nexcm-panel { transform: translateY(0); }

            .nexcm-node-header {
                display: flex; align-items: center; justify-content: center;
                padding: 10px 10px 6px; position: relative; flex-shrink: 0;
            }
            .nexcm-node-header::before {
                content: ''; position: absolute; top: 5px;
                width: 35px; height: 4px; background: rgba(255,255,255,0.15); border-radius: 2px;
            }
            .nexcm-back-btn { background: transparent; border: none; color: #00f2fe; font-size: 16px; cursor: pointer; }
            .nexcm-node-header .nexcm-back-btn { position: absolute; left: 10px; }
            .nexcm-node-title { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 15px; font-weight: 600; color: #f5f5f7; margin-top: 6px; }

            .nexcm-matrix-feed { flex-grow: 1; overflow-y: auto; padding: 0 14px 10px; scrollbar-width: none; }
            .nexcm-matrix-feed::-webkit-scrollbar { display: none; }

            .nexcm-comment-card {
           position: relative; padding: 6px 12px 4px; border-radius: 16px;
           margin-bottom: 9px; background: rgba(255,255,255,0.05);
            border: 1px solid rgba(255,255,255,0.04);
            }
            .nexcm-comment-card.positive { background: rgba(80,250,123,0.15); border-right: 3px solid #50fa7b; }
            .nexcm-matrix-feed > .nexcm-comment-card {
                background: transparent !important;
                border: none !important;
                border-radius: 0 !important;
                padding-left: 0; padding-right: 0;
                padding-top: 3px; padding-bottom: 3px;
                margin-bottom: 5px;
            }

            .nexcm-core-layout { display: flex; gap: 12px; position: relative; }
            .nexcm-avatar-frame { position: relative; width: 36px; height: 36px; flex-shrink: 0; }
            .nexcm-avatar { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; border: 1.5px solid #00f2fe; padding: 1px; }
            .nexcm-body-cluster { flex-grow: 1; display: flex; flex-direction: column; position: relative; }
            .nexcm-meta-layer { display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px; }
            .nexcm-identity-badge { display: flex; align-items: center; gap: 6px; }
            .nexcm-user-name { font-size: 12px; font-weight: 600; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
            .nexcm-author-tag { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 9px; font-weight: 500; background: rgba(255,255,255,0.12); color: rgba(255,255,255,0.85); padding: 1px 6px; border-radius: 10px; }
            .nexcm-text-wrap { position: relative; display: block; padding-bottom: 3px; }
            .nexcm-text-payload { font-size: 12.5px; line-height: 1.5; color: rgba(255,255,255,0.9); text-align: justify; display: inline-block; width: 100%; word-break: break-word; }
            .nexcm-timestamp { font-size: 9px; color: rgba(255,255,255,0.6); position: absolute; bottom: -2px; right: 0; line-height: 1; }
            .nexcm-capsule-bar { display: flex; align-items: center; gap: 12px; margin-top: 2px; }
            .nexcm-action-trigger { background: transparent; border: none; color: rgba(255,255,255,0.6); font-size: 11px; display: flex; align-items: center; gap: 4px; cursor: pointer; }
            .nexcm-action-trigger.liked i { color: #ff4757; }
            .nexcm-nested-replies { margin-top: 10px; padding-left: 14px; border-left: 1px dashed rgba(253,224,141,0.2); display: none; }
            .nexcm-nested-replies:empty { margin-top: 0; }
            .nexcm-nested-replies.show { display: block; }
            .nexcm-view-more-btn { font-size: 11px; color: #00f2fe; background: transparent; border: none; cursor: pointer; margin-top: 8px; display: none; font-weight: 500; }

            .nexcm-replies-overlay {
                position: absolute; inset: 0; background: #000; z-index: 200; padding: 10px;
                display: none; flex-direction: column;
            }
            .nexcm-replies-overlay.active { display: flex; }
            .nexcm-replies-header { display: grid; grid-template-columns: 40px 1fr 40px; align-items: center; padding-bottom: 10px; margin-bottom: 15px; flex-shrink: 0; }
            .nexcm-overlay-feed-body { flex-grow: 1; overflow-y: auto; scrollbar-width: none; padding-bottom: 20px; }
            .nexcm-overlay-replies-holder { position: relative; margin-top: 10px; }
            .nexcm-overlay-feed-body .nexcm-overlay-replies-holder .nexcm-comment-card { margin-left: 35px; width: calc(100% - 35px); display: block !important; margin-bottom: 8px; }
            .nexcm-overlay-feed-body .nexcm-nested-replies, .nexcm-overlay-feed-body .nexcm-view-more-btn { display: none !important; }

            .nexcm-input-harness {
                background: rgba(255,255,255,0.03); border: 1px solid rgba(253,224,141,0.15);
                border-radius: 16px; padding: 8px 12px; display: flex; align-items: center; gap: 10px;
                flex-shrink: 0; margin: 6px 14px 10px; position: relative;
            }
            .nexcm-current-avatar { width: 28px; height: 28px; border-radius: 50%; border: 1px solid #fde08d; object-fit: cover; }
            .nexcm-text-field { flex-grow: 1; background: transparent; border: none; outline: none; color: #fff; font-size: 12.5px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; resize: none; max-height: 110px; overflow-y: auto; line-height: 1.5; padding: 4px 0; scrollbar-width: none; }
            .nexcm-text-field::placeholder { color: rgba(255,255,255,0.3); }
            .nexcm-input-actions { display: flex; align-items: center; gap: 8px; }
            .nexcm-utility-btn { background: transparent; border: none; color: rgba(255,255,255,0.6); font-size: 13px; cursor: pointer; }
            .nexcm-send-btn { background: linear-gradient(135deg,#fde08d,#b8860b); border: none; width: 28px; height: 28px; border-radius: 50%; color: #000; font-size: 11px; display: flex; align-items: center; justify-content: center; cursor: pointer; }

            .nexcm-ai-popup { position: absolute; bottom: 56px; right: 26px; background: rgba(15,20,35,0.95); border: 1px solid #00f2fe; border-radius: 12px; padding: 6px; display: none; flex-direction: column; gap: 4px; z-index: 50; }
            .nexcm-ai-popup.visible { display: flex; }
            .nexcm-ai-option { background: transparent; border: none; color: #fff; font-size: 11.5px; padding: 6px 12px; text-align: left; cursor: pointer; border-radius: 6px; white-space: nowrap; }
            .nexcm-ai-option:hover { background: rgba(0,242,254,0.15); color: #00f2fe; }
            .nexcm-mention-tag { color: #0095f6 !important; font-weight: 600; }
        `;
        document.head.appendChild(style);
    }

    function buildNexcmOverlay() {
        if (nexcmBuilt) return;
        injectNexcmStyles();

        const overlay = document.createElement('div');
        overlay.id = 'nexcmOverlay';
        overlay.className = 'nexcm-overlay';
        overlay.innerHTML = `
            <div id="nexcmVideoHalf" class="nexcm-video-half">
                <div id="nexcmMediaSlot"></div>
                <button class="nexcm-video-close" onclick="closeNexusComments()"><i class="fa-solid fa-chevron-left"></i></button>
                <div class="nexcm-mini-info">
                    <img id="nexcmMiniAvatar" class="nexcm-mini-avatar" alt="">
                    <span id="nexcmMiniUsername" class="nexcm-mini-username"></span>
                </div>
            </div>
            <div id="nexcmPanel" class="nexcm-panel">
                <div class="nexcm-node-header">
                    <button class="nexcm-back-btn" onclick="closeNexusComments()"><i class="fa-solid fa-chevron-down"></i></button>
                    <div class="nexcm-node-title">Comments</div>
                </div>
                <div class="nexcm-matrix-feed" id="nexcmMatrixFeed">
                    <p style="text-align:center;color:#555;padding:20px;font-size:13px;">Loading comments...</p>
                </div>
                <div class="nexcm-replies-overlay" id="nexcmRepliesPanel">
                    <div class="nexcm-replies-header">
                        <button class="nexcm-back-btn" onclick="closeNexcmFullscreenReplies()"><i class="fa-solid fa-arrow-left"></i></button>
                        <div class="nexcm-node-title" style="margin-top:0;">Replies</div>
                    </div>
                    <div class="nexcm-overlay-feed-body" id="nexcmOverlayFeedBody"></div>
                    <div class="nexcm-input-harness" style="margin-top:auto;">
                        <img id="nexcmOverlayAvatar" class="nexcm-current-avatar" src="" alt="">
                        <textarea class="nexcm-text-field" id="nexcmOverlayInput" rows="1" placeholder="Write a reply..."></textarea>
                        <div class="nexcm-input-actions">
                            <button class="nexcm-utility-btn" onclick="toggleNexcmAiMenu('overlay')"><i class="fa-solid fa-wand-magic-sparkles"></i></button>
                            <button class="nexcm-send-btn" onclick="injectNexcmOverlayReply()"><i class="fa-solid fa-paper-plane"></i></button>
                        </div>
                    </div>
                </div>
                <div class="nexcm-ai-popup" id="nexcmAiMenu">
                    <button class="nexcm-ai-option" onclick="applyNexcmAiFeature('optimize')"><i class="fa-solid fa-wand-magic-sparkles"></i> Optimize Text</button>
                    <button class="nexcm-ai-option" onclick="applyNexcmAiFeature('translate')"><i class="fa-solid fa-language"></i> Translate to English</button>
                    <button class="nexcm-ai-option" onclick="applyNexcmAiFeature('clear')"><i class="fa-solid fa-trash-can"></i> Clear Text</button>
                </div>
                <div class="nexcm-input-harness">
                    <img id="nexcmMainAvatar" class="nexcm-current-avatar" src="" alt="">
                    <textarea class="nexcm-text-field" id="nexcmMainInput" rows="1" placeholder="Add a comment..."></textarea>
                    <div class="nexcm-input-actions">
                        <button class="nexcm-utility-btn" id="nexcmAiTriggerBtn" onclick="toggleNexcmAiMenu('main')"><i class="fa-solid fa-wand-magic-sparkles"></i></button>
                        <button class="nexcm-send-btn" onclick="injectNexcmComment()"><i class="fa-solid fa-paper-plane"></i></button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        overlay.addEventListener('click', function (e) {
            if (e.target === overlay) window.closeNexusComments();
        });

        const mainInput = document.getElementById('nexcmMainInput');
        mainInput.addEventListener('input', function () {
            this.style.height = 'auto';
            this.style.height = this.scrollHeight + 'px';
            if (nexcmTargetReplyId && !this.value.startsWith(`@${nexcmActiveReplyUser}`)) {
                nexcmTargetReplyId = null; nexcmActiveReplyUser = '';
            }
        });
        mainInput.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); window.injectNexcmComment(); }
        });

        document.addEventListener('click', function (e) {
            const menu = document.getElementById('nexcmAiMenu');
            const mainBtn = document.getElementById('nexcmAiTriggerBtn');
            if (!menu || !menu.classList.contains('visible')) return;
            if (!menu.contains(e.target) && !(mainBtn && mainBtn.contains(e.target))) {
                menu.classList.remove('visible');
            }
        });

        nexcmBuilt = true;
    }

    // ============================================================
    // GROUP PAGE ONLY — comments overlay uses an exact copy of the group's own
    // typing bar, and owns one history entry so Back closes the overlay
    // (it never leaves the group). Other pages are untouched.
    // ============================================================
    let nexcmPushed = false;
    let nexcmSkinned = false;

    function nexcmRemoveGroupSkin() {
        const panel = document.getElementById('nexcmPanel');
        if (!panel || !nexcmSkinned) return;
        const dock = panel.querySelector(':scope > .nx-cm-dock');
        if (dock) dock.remove();
        const orig = panel.querySelector(':scope > .nexcm-input-harness');
        if (orig) {
            orig.style.display = '';
            const ta = orig.querySelector('textarea');
            if (ta) ta.id = 'nexcmMainInput';
        }
        nexcmSkinned = false;
    }

    function nexcmApplyGroupSkin() {
        const panel = document.getElementById('nexcmPanel');
        const srcDock = document.getElementById('dockContainer');
        const bar = srcDock && srcDock.querySelector('.composer-bar');
        const orig = panel && panel.querySelector(':scope > .nexcm-input-harness');
        if (!panel || !bar || !orig) return;
        nexcmRemoveGroupSkin();

        const clone = bar.cloneNode(true);
        clone.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id'); });
        ['onclick', 'onmousedown', 'onmouseup', 'ontouchstart', 'ontouchend', 'oninput'].forEach(function (a) {
            clone.querySelectorAll('[' + a + ']').forEach(function (el) { el.removeAttribute(a); });
        });
        const rec = clone.querySelector('.record-bar'); if (rec) rec.remove();
        const staged = clone.querySelector('#stagedChip, .staged-chip'); if (staged) staged.remove();

        const input = clone.querySelector('.composer-input');
        const send = clone.querySelector('.composer-send');
        const pill = clone.querySelector('.composer-msg-pill');
        if (pill) pill.classList.remove('staged', 'staged-group');
        clone.querySelectorAll('.composer-attach-btn').forEach(function (b) {
            b.addEventListener('click', function () {
                if (typeof window.showToast === 'function') window.showToast('Attachments are not available in comments', 'fa-circle-info');
            });
        });
        if (!input || !send) return;

        // hand the real id over to the copied bar
        const origTa = orig.querySelector('textarea');
        if (origTa) origTa.id = 'nexcmMainInputHidden';
        input.id = 'nexcmMainInput';
        input.value = '';
        input.placeholder = 'Add a comment...';
        send.addEventListener('click', function () { window.injectNexcmComment(); });
        input.addEventListener('input', function () {
            this.style.height = 'auto';
            this.style.height = this.scrollHeight + 'px';
            if (nexcmTargetReplyId && !this.value.startsWith('@' + nexcmActiveReplyUser)) {
                nexcmTargetReplyId = null; nexcmActiveReplyUser = '';
            }
        });
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); window.injectNexcmComment(); }
        });

        const wrap = document.createElement('div');
        wrap.className = 'dock-container nx-cm-dock';
        wrap.appendChild(clone);
        orig.style.display = 'none';
        orig.parentNode.insertBefore(wrap, orig);
        nexcmSkinned = true;
    }

    if (!window.__nexcmPopBound) {
        window.__nexcmPopBound = true;
        window.addEventListener('popstate', function (e) {
            if (window.__nexcmSkipPop) { window.__nexcmSkipPop = false; e.stopImmediatePropagation(); return; }
            const o = document.getElementById('nexcmOverlay');
            if (nexcmPushed && o && o.classList.contains('nexcm-open')) {
                e.stopImmediatePropagation();
                nexcmPushed = false;
                window.closeNexusComments();
            } else if (nexcmPushed && !(o && o.classList.contains('nexcm-open'))) {
                nexcmPushed = false;
            }
        }, true);
    }

    // ============================================================
    // ENTRY POINT — Ana kiran wannan daga comment button na kowane
    // post-card (duka normal da immersive mode)
    // ============================================================
    window.handleCommentBtn = function (postId, event) {
        if (event) event.stopPropagation();
        const card = document.querySelector(`.post-card[data-post-id="${postId}"]`);
        window.openNexusComments(postId, card);
    };

    window.openNexusComments = function (postId, card) {
        buildNexcmOverlay();

        nexcmCurrentPostId = postId;
        nexcmTargetReplyId = null;
        nexcmActiveReplyUser = '';

        const overlay = document.getElementById('nexcmOverlay');
        const isImmersive = !!(card && card.classList.contains('immersive-mode'));
        nexcmMode = isImmersive ? 'immersive' : 'normal';

        if (isImmersive) {
            overlay.classList.add('nexcm-immersive');
            const mediaSlot = document.getElementById('nexcmMediaSlot');
            mediaSlot.innerHTML = '';
            const origVideo = card.querySelector('video');
            const origImg = card.querySelector('img.post-media');
            if (origVideo) {
                const vid = document.createElement('video');
                vid.src = origVideo.src || origVideo.currentSrc;
                vid.autoplay = true; vid.loop = true; vid.muted = false; vid.playsInline = true;
                mediaSlot.appendChild(vid);
                vid.play().catch(() => {});
            } else if (origImg) {
                const img = document.createElement('img');
                img.src = origImg.src;
                mediaSlot.appendChild(img);
            }
            const avatarEl = card.querySelector('.post-avatar');
            const usernameEl = card.querySelector('.post-page-cat') ? card.querySelector('.post-fullname') : card.querySelector('.post-username');
            document.getElementById('nexcmMiniAvatar').src = avatarEl ? avatarEl.src : '';
            document.getElementById('nexcmMiniUsername').textContent = usernameEl ? usernameEl.textContent.trim() : '';
        } else {
            overlay.classList.remove('nexcm-immersive');
        }

        document.getElementById('nexcmMainAvatar').src = nexcmCurrentAvatarUrl();
        document.getElementById('nexcmOverlayAvatar').src = nexcmCurrentAvatarUrl();
        document.getElementById('nexcmMainInput').value = '';
        document.getElementById('nexcmRepliesPanel').classList.remove('active');

        if (window.nxGroupPageActive) {
            nexcmApplyGroupSkin();
            if (!nexcmPushed) { try { history.pushState({ nexcm: 1 }, '', location.href); nexcmPushed = true; } catch (e) {} }
        } else {
            nexcmRemoveGroupSkin();
        }
        overlay.classList.add('nexcm-open');
        document.body.style.overflow = 'hidden';
        const footer = document.getElementById('instaFooter');
        if (footer) footer.classList.add('footer-hidden');
        const cyberMenu = document.getElementById('cyberMenu');
        if (cyberMenu) cyberMenu.style.display = 'none';
        const cyberDropdown = document.getElementById('CyberDropdown');
        if (cyberDropdown) cyberDropdown.classList.remove('Active');

        nexcmLoadComments(postId);
        if (navigator.vibrate) navigator.vibrate([15, 10, 15]);
    };

    window.closeNexusComments = function () {
        const overlay = document.getElementById('nexcmOverlay');
        if (!overlay) return;
        overlay.classList.remove('nexcm-open');
        document.body.style.overflow = '';
        if (nexcmPushed) { nexcmPushed = false; window.__nexcmSkipPop = true; try { history.back(); } catch (e) { window.__nexcmSkipPop = false; } }
        nexcmRemoveGroupSkin();

        const vid = document.querySelector('#nexcmMediaSlot video');
        if (vid) { vid.pause(); vid.src = ''; }

        // Idan immersive ne, an bar footer/menu a boye — immersive mode
        // yana nan har sai an danna immersive back button don a fita gaba daya
        if (nexcmMode !== 'immersive') {
            const footer = document.getElementById('instaFooter');
            if (footer) footer.classList.remove('footer-hidden');
            const cyberMenu = document.getElementById('cyberMenu');
            if (cyberMenu) cyberMenu.style.display = '';
        }

        if (nexcmUnsub) { nexcmUnsub(); nexcmUnsub = null; }
        nexcmCurrentPostId = null;
    };

    // ============================================================
    // LODA COMMENTS NA WANNAN POST KAWAI (LIVE)
    // ============================================================
    function nexcmLoadComments(postId) {
        const feedContainer = document.getElementById('nexcmMatrixFeed');
        feedContainer.innerHTML = '<p style="text-align:center;color:#555;padding:20px;font-size:13px;">Loading comments...</p>';

        if (nexcmUnsub) nexcmUnsub();

        if (typeof db === 'undefined') {
            feedContainer.innerHTML = '<p style="text-align:center;color:#555;padding:20px;font-size:13px;">Could not load comments.</p>';
            return;
        }

        const currentUser = nexcmCurrentUsername();

        nexcmUnsub = nxFamCol('comments')
            .where('postId', '==', postId)
            .onSnapshot((snapshot) => {
                feedContainer.innerHTML = '';

                let mainComments = [];
                let repliesMap = {};

                snapshot.forEach((doc) => {
                    let data = doc.data();
                    data.id = doc.id;
                    if (data.parentId) {
                        if (!repliesMap[data.parentId]) repliesMap[data.parentId] = [];
                        repliesMap[data.parentId].push(data);
                    } else {
                        mainComments.push(data);
                    }
                });
               mainComments.sort((a, b) => {
                    const ta = a.timestamp && a.timestamp.toMillis ? a.timestamp.toMillis() : Infinity;
                    const tb = b.timestamp && b.timestamp.toMillis ? b.timestamp.toMillis() : Infinity;
                    return tb - ta;
                });

                // Sabuntawa lambar comments a kan post-card (idan yana nan a DOM)
                const countEl = document.getElementById(`comment-count-${postId}`);
                if (countEl) countEl.textContent = mainComments.length;

                if (mainComments.length === 0) {
                    feedContainer.innerHTML = '<p style="text-align:center;color:#555;padding:30px;font-size:13px;">Babu comments tukuna. Ka zama na farko! 💬</p>';
                    return;
                }

                mainComments.forEach((comment) => {
                    let sentimentClass = '';
                    if (comment.text && (comment.text.includes('murna') || comment.text.includes('kyau') || comment.text.includes('santsi'))) {
                        sentimentClass = 'positive';
                    }

                    let commentHTML = `
                        <div class="nexcm-comment-card ${sentimentClass}" id="nexcmCard-${comment.id}">
                            <div class="nexcm-core-layout">
                                <div class="nexcm-avatar-frame">
                                 <img src="${(window.NX_AV_BRAND || npAvatarSvg(comment.author))}" class="nexcm-avatar"> 
                                </div>
                                <div class="nexcm-body-cluster">
                                    <div class="nexcm-meta-layer">
                                        <div class="nexcm-identity-badge">
                                            <span class="nexcm-user-name">${nxEsc(comment.author)}</span>
                                            ${comment.author === currentUser ? '<span class="nexcm-author-tag">Author</span>' : ''}
                                        </div>
                                        <span class="nexcm-timestamp" style="position:static;font-size:10px;">${nexcmFormatTimestamp(comment.timestamp)}</span>
                                    </div>
                                    <div class="nexcm-text-wrap">
                                        <p class="nexcm-text-payload">${nexcmFormatMentions(nxEsc(comment.text))}</p>
                                    </div>
                                    <div class="nexcm-capsule-bar">
                                        <button class="nexcm-action-trigger" onclick="nexcmPulseLike(this)">
                                            <i class="fa-regular fa-heart"></i> <span class="count">${comment.likes || 0}</span>
                                        </button>
                                        <button class="nexcm-action-trigger" onclick="nexcmTriggerReply('${nxSafeId(comment.author)}', '${comment.id}')">
                                            <i class="fa-regular fa-comment-dots"></i> <span>Reply</span>
                                        </button>
                                        ${comment.author === currentUser ? `<button class="nexcm-action-trigger" style="color:#ff4757;margin-left:10px;" onclick="nexcmRequestDestruction('${comment.id}')"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                                    </div>
                                </div>
                            </div>
                            <div class="nexcm-nested-replies show" id="${comment.id}" style="margin-left:48px;"></div>
                            <button class="nexcm-view-more-btn" id="nexcmViewMoreBtn-${comment.id}" onclick="nexcmLaunchReplies('${comment.id}')" style="margin-left:48px;">View more replies</button>
                        </div>`;

                    feedContainer.insertAdjacentHTML('beforeend', commentHTML);

                     const replyContainer = document.getElementById(comment.id);
                    if (repliesMap[comment.id]) {
                        repliesMap[comment.id].sort((a, b) => {
                            const ta = a.timestamp && a.timestamp.toMillis ? a.timestamp.toMillis() : Infinity;
                            const tb = b.timestamp && b.timestamp.toMillis ? b.timestamp.toMillis() : Infinity;
                            return tb - ta;
                        });
                        repliesMap[comment.id].forEach((reply) => {                           let replyHTML = `
                                <div class="nexcm-comment-card">
                                    <div class="nexcm-core-layout">
                                        <div class="nexcm-avatar-frame" style="width:26px;height:26px;">
                                         <img src="${(window.NX_AV_BRAND || npAvatarSvg(reply.author))}" class="nexcm-avatar">  
                                        </div>
                                        <div class="nexcm-body-cluster">
                                            <div class="nexcm-meta-layer">
                                                <div class="nexcm-identity-badge">
                                                    <span class="nexcm-user-name" style="font-size:11px;">${nxEsc(reply.author)}</span>
                                                    ${reply.author === currentUser ? '<span class="nexcm-author-tag" style="font-size:7.5px;">Author</span>' : ''}
                                                </div>
                                            </div>
                                            <div class="nexcm-text-wrap">
                                                <p class="nexcm-text-payload" style="font-size:11.5px;">${nexcmFormatMentions(nxEsc(reply.text))}</p>
                                            </div>
                                            <div class="nexcm-capsule-bar">
                                                <button class="nexcm-action-trigger" onclick="nexcmPulseLike(this)">
                                                    <i class="fa-regular fa-heart"></i> <span class="count">0</span>
                                                </button>
                                                <button class="nexcm-action-trigger" onclick="nexcmTriggerReply('${nxSafeId(reply.author)}', '${comment.id}')">
                                                    <i class="fa-regular fa-comment-dots"></i> <span>Reply</span>
                                                </button>
                                                ${reply.author === currentUser ? `<button class="nexcm-action-trigger" style="color:#ff4757;" onclick="nexcmRequestDestruction('${reply.id}')"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                                                <span class="nexcm-timestamp" style="font-size:9px;margin-left:auto;position:static;">${nexcmFormatTimestamp(reply.timestamp)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>`;
                            replyContainer.insertAdjacentHTML('beforeend', replyHTML);
                        });
                    }

                    nexcmHandleVisibility(replyContainer);
                    nexcmCheckReplyCount(comment.id);
                });

                feedContainer.scrollTop = 0;
            }, () => {
                feedContainer.innerHTML = '<p style="text-align:center;color:#555;padding:20px;font-size:12px;">Could not load comments.</p>';
            });
    }

    // ============================================================
    // AIKA SABON COMMENT
    // ============================================================
    window.injectNexcmComment = function () {
        const commentInput = document.getElementById('nexcmMainInput');
        const commentText = commentInput.value.trim();
        if (!commentText || !nexcmCurrentPostId || typeof db === 'undefined') return;

        const currentUser = nexcmCurrentUsername();

        const newContribution = {
            author: currentUser,
            text: commentText,
            postId: nexcmCurrentPostId,
            parentId: nexcmTargetReplyId || null,
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            likes: 0
        };

        nxFamCol('comments').add(newContribution).then(() => {
            commentInput.value = nexcmTargetReplyId ? `@${nexcmActiveReplyUser} ` : '';
            commentInput.style.height = 'auto';
            if (navigator.vibrate) navigator.vibrate(30);
        }).catch((error) => { console.error('Kuskure: ', error); });
    };

    window.nexcmTriggerReply = function (username, replyFeedId) {
        nexcmTargetReplyId = replyFeedId;
        nexcmActiveReplyUser = username;
        const commentInput = document.getElementById('nexcmMainInput');
        commentInput.value = `@${username} `;
        commentInput.focus();
        commentInput.style.height = 'auto';
        commentInput.style.height = commentInput.scrollHeight + 'px';
        const replyContainer = document.getElementById(replyFeedId);
        if (replyContainer && !replyContainer.classList.contains('show')) {
            replyContainer.classList.add('show');
        }
        if (navigator.vibrate) navigator.vibrate(15);
    };

    window.nexcmLaunchReplies = function (containerId) {
        nexcmCurrentOverlayTargetId = containerId;
        const sourceContainer = document.getElementById(containerId);
        const parentCard = sourceContainer.closest('.nexcm-comment-card');
        const overlay = document.getElementById('nexcmRepliesPanel');
        const overlayBody = document.getElementById('nexcmOverlayFeedBody');

        const parentAvatar = parentCard.querySelector('.nexcm-avatar').src;
        const parentName = parentCard.querySelector('.nexcm-user-name').innerText;
        const parentText = parentCard.querySelector('.nexcm-text-payload').innerText;
        const parentTime = parentCard.querySelector('.nexcm-timestamp').innerText;
        const isPositive = parentCard.classList.contains('positive') ? 'positive' : '';

        let overlayHTML = `
            <div class="nexcm-comment-card ${isPositive}">
                <div class="nexcm-core-layout">
                    <div class="nexcm-avatar-frame">
                        <img src="${parentAvatar}" class="nexcm-avatar">
                    </div>
                    <div class="nexcm-body-cluster">
                        <div class="nexcm-meta-layer">
                            <div class="nexcm-identity-badge">
                                <span class="nexcm-user-name">${nxEsc(parentName)}</span>
                            </div>
                            <span class="nexcm-timestamp" style="position:static;font-size:10px;">${parentTime}</span>
                        </div>
                        <div class="nexcm-text-wrap">
                            <p class="nexcm-text-payload">${nxEsc(parentText)}</p>
                        </div>
                        <div class="nexcm-capsule-bar">
                            <button class="nexcm-action-trigger" onclick="nexcmPulseLike(this)">
                                <i class="fa-regular fa-heart"></i> <span class="count">0</span>
                            </button>
                            <button class="nexcm-action-trigger" onclick="nexcmTriggerOverlayReply('${nxSafeId(parentName)}')">
                                <i class="fa-regular fa-comment-dots"></i> <span>Reply</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="nexcm-overlay-replies-holder" id="nexcmOverlayRepliesContainer">`;

        const replies = sourceContainer.querySelectorAll('.nexcm-comment-card');
        replies.forEach(reply => {
            overlayHTML += `<div class="nexcm-comment-card">${reply.innerHTML}</div>`;
        });

        overlayHTML += `</div>`;
        overlayBody.innerHTML = overlayHTML;

        const overlayReplyButtons = overlayBody.querySelectorAll('.nexcm-overlay-replies-holder .nexcm-action-trigger');
        overlayReplyButtons.forEach(btn => {
            if (btn.querySelector('.fa-comment-dots')) {
                const card = btn.closest('.nexcm-comment-card');
                const rName = card.querySelector('.nexcm-user-name').innerText;
                btn.setAttribute('onclick', `nexcmTriggerOverlayReply('${nxSafeId(rName)}')`);
            }
        });

        overlay.classList.add('active');
        const overlayInput = document.getElementById('nexcmOverlayInput');
        overlayInput.value = '';
        if (navigator.vibrate) navigator.vibrate(25);
    };

    window.nexcmTriggerOverlayReply = function (username) {
        const overlayInput = document.getElementById('nexcmOverlayInput');
        nexcmOverlayActiveUser = username;
        overlayInput.value = `@${username} `;
        overlayInput.focus();
    };

    window.closeNexcmFullscreenReplies = function () {
        document.getElementById('nexcmRepliesPanel').classList.remove('active');
        if (navigator.vibrate) navigator.vibrate(15);
    };

    window.injectNexcmOverlayReply = function () {
        const overlayInput = document.getElementById('nexcmOverlayInput');
        const replyText = overlayInput.value.trim();
        if (!replyText || !nexcmCurrentPostId || typeof db === 'undefined') return;

        const currentUser = nexcmCurrentUsername();
        const savedPic = nexcmCurrentAvatarUrl();

        const overlayRepliesContainer = document.getElementById('nexcmOverlayRepliesContainer');
        const realFeedContainer = document.getElementById(nexcmCurrentOverlayTargetId);

        const replyHTML = `
            <div class="nexcm-comment-card">
                <div class="nexcm-core-layout">
                    <div class="nexcm-avatar-frame" style="width:26px;height:26px;">
                        <img src="${savedPic}" class="nexcm-avatar">
                    </div>
                    <div class="nexcm-body-cluster">
                        <div class="nexcm-meta-layer">
                            <div class="nexcm-identity-badge">
                                <span class="nexcm-user-name" style="font-size:11px;">${nxEsc(currentUser)}</span>
                                <span class="nexcm-author-tag" style="font-size:7.5px;">Author</span>
                            </div>
                        </div>
                        <div class="nexcm-text-wrap">
                            <p class="nexcm-text-payload" style="font-size:11.5px;">${nxEsc(replyText)}</p>
                        </div>
                        <div class="nexcm-capsule-bar">
                            <button class="nexcm-action-trigger" onclick="nexcmPulseLike(this)">
                                <i class="fa-regular fa-heart"></i> <span class="count">0</span>
                            </button>
                            <button class="nexcm-action-trigger" onclick="nexcmTriggerOverlayReply('${currentUser}')">
                                <i class="fa-regular fa-comment-dots"></i> <span>Reply</span>
                            </button>
                            <span class="nexcm-timestamp" style="font-size:9px;margin-left:auto;position:static;">Just now</span>
                        </div>
                    </div>
                </div>
            </div>`;

    overlayRepliesContainer.insertAdjacentHTML('beforeend', replyHTML);

        nxFamCol('comments').add({
            author: currentUser,
            text: replyText,
            postId: nexcmCurrentPostId,
            parentId: nexcmCurrentOverlayTargetId,
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            likes: 0
        });

        if (realFeedContainer) {
            realFeedContainer.insertAdjacentHTML('beforeend', replyHTML);
            nexcmHandleVisibility(realFeedContainer);
            nexcmCheckReplyCount(nexcmCurrentOverlayTargetId);
        }

        overlayInput.value = `@${nexcmOverlayActiveUser} `;
        document.getElementById('nexcmOverlayFeedBody').scrollTop = document.getElementById('nexcmOverlayFeedBody').scrollHeight;
        if (navigator.vibrate) navigator.vibrate(30);
    };

    function nexcmCheckReplyCount(containerId) {
        const container = document.getElementById(containerId);
        const viewMoreBtn = document.getElementById(`nexcmViewMoreBtn-${containerId}`);
        if (!container || !viewMoreBtn) return;
        const cardsCount = container.querySelectorAll('.nexcm-comment-card').length;
        if (cardsCount >= 5) {
            viewMoreBtn.style.setProperty('display', 'block', 'important');
        } else {
            viewMoreBtn.style.setProperty('display', 'none', 'important');
        }
    }

    function nexcmHandleVisibility(container) {
        if (!container) return;
        const cards = container.querySelectorAll('.nexcm-comment-card');
        container.style.setProperty('max-height', '260px', 'important');
        container.style.setProperty('overflow-y', 'auto', 'important');
        container.style.setProperty('display', 'block', 'important');
        cards.forEach((card, index) => {
            if (index < 5) {
                card.style.setProperty('display', 'block', 'important');
                card.style.opacity = '1';
                card.style.visibility = 'visible';
            } else {
                card.style.setProperty('display', 'none', 'important');
            }
        });
    }

    window.toggleNexcmAiMenu = function (scope) {
        const menu = document.getElementById('nexcmAiMenu');
        menu.dataset.scope = scope;
        menu.classList.toggle('visible');
    };

    window.applyNexcmAiFeature = function (action) {
        const menu = document.getElementById('nexcmAiMenu');
        const scope = menu.dataset.scope === 'overlay' ? 'overlay' : 'main';
        menu.classList.remove('visible');
        const input = document.getElementById(scope === 'overlay' ? 'nexcmOverlayInput' : 'nexcmMainInput');

        if (action === 'clear') {
            input.value = '';
            if (scope === 'main') { nexcmTargetReplyId = null; nexcmActiveReplyUser = ''; }
        } else if (action === 'optimize' && input.value.trim()) {
            input.value = input.value.trim() + ' ✨ [Optimized via Nexus AI]';
        } else if (action === 'translate' && input.value.trim()) {
            input.value = 'AI Translation: ' + input.value.trim() + ' (Processed)';
        }
        input.style.height = 'auto';
        input.style.height = input.scrollHeight + 'px';
        input.focus();
    };

    window.nexcmPulseLike = function (btn) {
        btn.classList.toggle('liked');
        const icon = btn.querySelector('i');
        const countSpan = btn.querySelector('.count');
        let currentCount = parseInt(countSpan.innerText) || 0;
        if (btn.classList.contains('liked')) {
            icon.className = 'fa-solid fa-heart';
            countSpan.innerText = currentCount + 1;
            if (navigator.vibrate) navigator.vibrate([20, 10, 20]);
        } else {
            icon.className = 'fa-regular fa-heart';
            countSpan.innerText = Math.max(0, currentCount - 1);
        }
    };

    window.nexcmRequestDestruction = function (documentId) {
        if (confirm('Kana da tabbas kana son goge wannan?')) {
            nxFamCol('comments').doc(documentId).delete()
                .catch((error) => { console.error('Gogewa kuskure: ', error); });
        }
    };

    function nexcmFormatTimestamp(timestampInput) {
        if (!timestampInput) return 'Just now';
        let past = timestampInput.toDate ? timestampInput.toDate() : new Date(timestampInput);
        const secondsAgo = Math.floor((Date.now() - past) / 1000);
        if (secondsAgo < 60) return 'Just now';
        const minutesAgo = Math.floor(secondsAgo / 60);
        if (minutesAgo < 60) return `${minutesAgo}m`;
        const hoursAgo = Math.floor(minutesAgo / 60);
        if (hoursAgo < 24) return `${hoursAgo}h`;
        const daysAgo = Math.floor(hoursAgo / 24);
        if (daysAgo < 30) return `${daysAgo}d`;
        return `${Math.floor(daysAgo / 30)}mo`;
    }

    function nexcmFormatMentions(text) {
        if (!text) return '';
        return text.replace(/@([a-zA-Z0-9_\u0600-\u06FF]+)/g, function (match) {
            return `<span class="nexcm-mention-tag">${match}</span>`;
        });
    }

})();

console.log('[PostCard] Shared template loaded ✓');


// Older page posts were saved without pageCategory: fill it from the page document (cached, one read per page).
(function () {
    if (window.__nxPageCatInit) return;
    window.__nxPageCatInit = true;
    var cache = {}, busy = false;
    function fill() {
        if (busy) return;
        var nodes = document.querySelectorAll('.post-page-cat[data-need-cat]');
        if (!nodes.length) return;
        busy = true;
        var jobs = [];
        nodes.forEach(function (el) {
            var id = el.getAttribute('data-need-cat');
            if (!(id in cache)) {
                var d = window.db || (window.firebase && firebase.firestore && firebase.firestore());
                cache[id] = d ? d.collection('pages').doc(id).get().then(function (s) { return s.exists ? (s.data().category || '') : ''; }).catch(function () { return ''; }) : Promise.resolve('');
            }
            jobs.push(Promise.resolve(cache[id]).then(function (cat) {
                el.removeAttribute('data-need-cat');
                el.textContent = cat || 'Page';
            }));
        });
        Promise.all(jobs).then(function () { busy = false; });
    }
    new MutationObserver(fill).observe(document.documentElement, { childList: true, subtree: true });
    fill();
})();

/* ============================================================
   FEED — PHASE 0 FIXES (card layer)
   1 single-tap like now saves   2 Share + Repost buttons work
   3 no hard-coded user in Save  4 real translation
   6 likes restored in batches (no N+1 reads)
   + Save button repaired, Follow button now saves, names / text
     are HTML-escaped, comment count reads every field name.
   ============================================================ */
(function () {
    if (window.__nxCardP0) return;
    window.__nxCardP0 = true;

    // ---------- helpers ----------
    window.nxEsc = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };
    window.nxMe = function () {
        try { if (typeof currentUser !== 'undefined' && currentUser) return currentUser; } catch (e) { /* not defined here */ }
        try { return localStorage.getItem('nexus_user_session') || ''; } catch (e) { return ''; }
    };
    function hasDb() { return typeof db !== 'undefined' && db && typeof firebase !== 'undefined'; }
    function ts() { return firebase.firestore.FieldValue.serverTimestamp(); }
    window.nxTimeMs = function (t) {
        if (!t) return Date.now();
        if (t.toMillis) return t.toMillis();
        if (t.toDate) return t.toDate().getTime();
        if (typeof t === 'object' && t.seconds != null) return t.seconds * 1000;
        var d = new Date(t).getTime(); return isNaN(d) ? Date.now() : d;
    };
    window.nxPostURL = function (id) {
        try { return new URL('social.html?post=' + encodeURIComponent(id), location.href).href; }
        catch (e) { return location.origin + '/social.html?post=' + encodeURIComponent(id); }
    };
    // text is escaped FIRST, then plain web links are made clickable (user text can never inject HTML)
    window.nxContentHTML = function (text, bgKey) {
        var h = nxEsc(text);
        h = h.replace(/(https?:\/\/[^\s<]+)/g, function (u) {
            return '<a href="' + u + '" target="_blank" rel="noopener noreferrer" style="color:#6cb6ff;text-decoration:none;word-break:break-all" onclick="event.stopPropagation()">' + u + '</a>';
        });
        var BG = {
            grad1: ['linear-gradient(135deg,#7b2ff7,#f107a3)', '#fff'],
            grad2: ['linear-gradient(135deg,#ff416c,#ff4b2b)', '#fff'],
            grad3: ['linear-gradient(135deg,#0f0c29,#302b63,#24243e)', '#fff'],
            grad4: ['linear-gradient(135deg,#4b1248,#f0729b)', '#fff'],
            grad5: ['linear-gradient(135deg,#8e2de2,#4a00e0)', '#fff'],
            grad6: ['linear-gradient(135deg,#f7971e,#ffd200)', '#140f02'],
            grad7: ['linear-gradient(135deg,#00c6ff,#0072ff)', '#fff'],
            grad8: ['linear-gradient(180deg,#1a1006,#7a5210,#ffd76a)', '#fff'],
            grad9: ['linear-gradient(135deg,#11998e,#38ef7d)', '#fff'],
            grad10: ['linear-gradient(135deg,#ee0979,#ff6a00)', '#fff'],
            grad11: ['linear-gradient(135deg,#360033,#0b8793)', '#fff'],
            grad12: ['linear-gradient(135deg,#1e3c72,#2a5298)', '#fff'],
            grad13: ['linear-gradient(135deg,#e53935,#e35d5b)', '#fff'],
            prem1: ['linear-gradient(135deg,#ffd700,#ff8c00,#8b0000)', '#fff'],
            prem2: ['linear-gradient(135deg,#c0c0c0,#8a2be2,#000000)', '#fff'],
            prem3: ['linear-gradient(135deg,#00f5a0,#00d9f5,#7000ff)', '#fff']
        };
        if (bgKey && BG[bgKey]) {
            return '<div class="post-content" style="background:' + BG[bgKey][0] + ';color:' + BG[bgKey][1] + ';border-radius:20px;margin:8px 12px;padding:40px 22px;min-height:220px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:24px;font-weight:300;line-height:1.3;word-break:break-word;box-sizing:border-box">' + h + '</div>';
        }
        return '<div class="nx-pc"><div class="post-content nx-clamp">' + h + '</div><button type="button" class="nx-more" onclick="nxPostMore(event,this)">\u2026 <b>more</b></button></div>';
    };

    // "more": show the full text of a long post; the button only appears when the text is longer than 2 lines
    window.nxPostMore = function (e, btn) {
        if (e) { e.stopPropagation(); e.preventDefault(); }
        var pc = btn.closest('.nx-pc'); if (!pc) return;
        var c = pc.querySelector('.post-content');
        c.classList.remove('nx-clamp'); pc.classList.remove('nx-over'); pc.classList.add('nx-open');
    };
    (function () {
        var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (ents) {
            ents.forEach(function (en) { if (en.isIntersecting) chk(en.target); });
        }) : null;
        function chk(pc) {
            var c = pc.querySelector('.post-content');
            if (!c || pc.classList.contains('nx-open') || !c.classList.contains('nx-clamp')) return;
            if (c.clientHeight && c.scrollHeight > c.clientHeight + 1) pc.classList.add('nx-over'); else pc.classList.remove('nx-over');
        }
        function scan(root) {
            (root.querySelectorAll ? root.querySelectorAll('.nx-pc:not([data-nxc])') : []).forEach(function (pc) {
                pc.setAttribute('data-nxc', '1');
                if (io) io.observe(pc); else chk(pc);
            });
        }
        new MutationObserver(function (ms) {
            ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.classList && n.classList.contains('nx-pc')) scan(n.parentNode); else scan(n); } }); });
        }).observe(document.documentElement, { childList: true, subtree: true });
        if (document.readyState !== 'loading') scan(document); else document.addEventListener('DOMContentLoaded', function () { scan(document); });
        window.addEventListener('resize', function () { document.querySelectorAll('.nx-pc[data-nxc]').forEach(chk); });
    })();

    // ---------- toast + bottom sheet ----------
    window.nxToast = function (msg) {
        var t = document.getElementById('nxToast');
        if (!t) { t = document.createElement('div'); t.id = 'nxToast'; t.className = 'nx-toast'; document.body.appendChild(t); }
        t.textContent = msg; t.classList.add('show');
        clearTimeout(t.__t); t.__t = setTimeout(function () { t.classList.remove('show'); }, 2200);
    };
    window.nxSheetClose = function () {
        var o = document.getElementById('nxSheetOv'); if (!o) return;
        o.classList.remove('open'); setTimeout(function () { if (o.parentNode) o.remove(); }, 180);
    };
    window.nxSheet = function (title, html, opts) {
        nxSheetClose();
        var o = document.createElement('div'); o.id = 'nxSheetOv'; o.className = 'nx-sheet-ov';
        o.innerHTML = '<div class="nx-sheet' + (opts && opts.full ? ' nx-sheet-full' : '') + '"><div class="nx-sheet-grab"></div>' +
            (title ? '<div class="nx-sheet-title">' + nxEsc(title) + '</div>' : '') + '<div class="nx-sheet-body">' + html + '</div></div>';
        o.addEventListener('click', function (e) { if (e.target === o) nxSheetClose(); });
        document.body.appendChild(o);
        requestAnimationFrame(function () { o.classList.add('open'); });
        return o.querySelector('.nx-sheet-body');
    };
    (function () {
        if (document.getElementById('nx-p0-style')) return;
        var s = document.createElement('style'); s.id = 'nx-p0-style';
        s.textContent = [
            '.nx-toast{position:fixed;left:50%;bottom:calc(76px + env(safe-area-inset-bottom));transform:translate(-50%,12px);background:#12151b;color:#e6edf3;border:1px solid #30363d;padding:10px 16px;border-radius:12px;font:500 13px Inter,sans-serif;z-index:1000001;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;max-width:86vw;text-align:center}',
            '.nx-toast.show{opacity:1;transform:translate(-50%,0)}',
            '.nx-sheet-ov{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:1000000;display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .18s}',
            '.nx-sheet-ov.open{opacity:1}',
            '.nx-sheet{width:100%;max-width:560px;background:#000;border:1px solid #30363d;border-bottom:0;border-radius:20px 20px 0 0;padding:8px 14px calc(18px + env(safe-area-inset-bottom));max-height:78vh;overflow-y:auto;transform:translateY(24px);transition:transform .2s ease;color:#e6edf3;font-family:Inter,sans-serif;box-sizing:border-box}',
            '.nx-sheet-ov.open .nx-sheet{transform:none}',
            '.nx-sheet-full{max-height:92vh;height:92vh}',
            '.nx-sheet-grab{width:36px;height:4px;border-radius:2px;background:#3a3f47;margin:4px auto 10px}',
            '.nx-sheet-title{font-size:15px;font-weight:700;text-align:center;margin-bottom:12px}',
            '.nx-sh-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 10px}',
            '.nx-sh-item{display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;color:#9299a3;font-size:11px;background:none;border:0;cursor:pointer;font-family:inherit}',
            '.nx-sh-ic{width:100%;height:54px;border-radius:14px;background:#12151b;display:flex;align-items:center;justify-content:center;color:#8a8b92;font-size:22px}',
            '.nx-sh-row{display:flex;align-items:center;gap:14px;width:100%;padding:13px 10px;border-radius:12px;background:none;border:0;color:#e6edf3;font:500 15px Inter,sans-serif;cursor:pointer;text-align:left}',
            '.nx-sh-row i{font-size:20px;color:#8a8b92;width:26px;text-align:center}',
            '.nx-sh-row small{display:block;color:#7d8590;font-size:12px;font-weight:400;margin-top:2px}',
            '.nx-sh-row:active{background:#12151b}',
            '.nx-empty-s{color:#7d8590;text-align:center;padding:22px 0;font-size:14px}',
            '.nx-repost-label{display:flex;align-items:center;gap:6px;padding:8px 14px 0;color:#8a8b92;font:600 12px Inter,sans-serif}',
            '.nx-embed{margin:6px 14px 10px;border:1px solid #30363d;border-radius:14px;overflow:hidden;background:#05070b;cursor:pointer}',
            '.nx-embed-h{display:flex;align-items:center;gap:8px;padding:10px 12px 0}',
            '.nx-embed-h img{width:24px;height:24px;border-radius:50%;object-fit:cover}',
            '.nx-embed-h b{font:700 13px Inter,sans-serif;color:#fff}',
            '.nx-embed-h span{font:500 12px Inter,sans-serif;color:#8a8b92}',
            '.nx-embed-text{padding:6px 12px 10px;font-size:13.5px;line-height:1.45;color:#e6edf3;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}',
            '.nx-embed .nx-embed-media{width:100%;max-height:320px;object-fit:cover;display:block}',
            '.nx-embed-gone{padding:16px;color:#7d8590;font-size:13px;text-align:center}'
        ].join('\n');
        document.head.appendChild(s);
    })();

    // ---------- 1. LIKE (single tap + double tap + reaction picker all save now) ----------
    window.__nxLikedIds = window.__nxLikedIds || new Set();
    window.__nxLikeChecked = window.__nxLikeChecked || new Set();
    var HEART_COLORS = ['#f953c6', '#f7971e', '#ff416c', '#a18cd1', '#00c6ff', '#ff4b2b', '#ffd200', '#b91d73'];
    window.postCard_burstHeart = function (host) {
        if (!host) return;
        var col = HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)];
        var h = document.createElement('i');
        h.className = 'fa-solid fa-heart';
        h.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) scale(0);font-size:90px;color:' + col + ';filter:drop-shadow(0 0 12px ' + col + ');z-index:50;pointer-events:none;transition:transform .25s ease,opacity .3s ease;opacity:1;';
        host.appendChild(h);
        setTimeout(function () { h.style.transform = 'translate(-50%,-50%) scale(1.2)'; }, 10);
        setTimeout(function () { h.style.transform = 'translate(-50%,-50%) scale(0.95)'; }, 220);
        setTimeout(function () { h.style.opacity = '0'; h.style.transform = 'translate(-50%,-50%) scale(1.1)'; }, 700);
        setTimeout(function () { h.remove(); }, 1000);
    };
    function likeBtnOf(card) { return card && card.querySelector('.post-capsule[data-nx="like"]'); }
    function paintLike(card, liked) {
        var btn = likeBtnOf(card); if (!btn) return;
        var icon = btn.querySelector('i');
        btn.classList.toggle('liked', liked);
        if (icon) {
            icon.className = liked ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
            if (liked) icon.style.color = '#ff4d6d'; else icon.removeAttribute('style');
        }
    }
    function bumpCount(card, delta) {
        var btn = likeBtnOf(card); if (!btn) return;
        var span = btn.querySelector('span');
        if (span) {
            var c = parseInt(String(span.textContent).replace(/[^0-9]/g, '')) || 0;
            span.textContent = Math.max(0, c + delta);
        }
    }
    function setLike(card, postId, liked) {
        var me = nxMe();
        if (!me) { nxToast('Log in to like posts'); return; }
        var btn = likeBtnOf(card);
        if ((btn && btn.classList.contains('liked')) === liked) return;
        paintLike(card, liked); bumpCount(card, liked ? 1 : -1);
        card.__nxLikeTs = Date.now();
        try { if (window.NexusAlgorithm && NexusAlgorithm.trackLike) NexusAlgorithm.trackLike(postId, card.dataset.category, card.dataset.username, liked); } catch (e) { /* tracking is optional */ }
        if (liked) window.__nxLikedIds.add(postId); else window.__nxLikedIds.delete(postId);
        window.__nxLikeChecked.add(postId);
        if (!hasDb()) return;
        var likeRef = nxFamCol('likes').doc(postId + '_' + me);
        var write = liked ? likeRef.set({ postId: postId, user: me, timestamp: ts() }) : likeRef.delete();
        write.then(function () {
            // keep the counter on the post document in step (best effort — rules may forbid it, the like itself is already saved)
            db.runTransaction(function (tx) {
                var ref = nxFamCol('posts').doc(postId);
                return tx.get(ref).then(function (s) {
                    if (!s.exists) return;
                    var d = s.data() || {};
                    var base = Number(d.likesCount != null ? d.likesCount : (d.likes != null ? d.likes : 0)) || 0;
                    var n = Math.max(0, base + (liked ? 1 : -1));
                    tx.update(ref, { likesCount: n, likes: n });
                });
            }).catch(function () { });
        }).catch(function () {
            paintLike(card, !liked); bumpCount(card, liked ? -1 : 1);
            if (liked) window.__nxLikedIds.delete(postId); else window.__nxLikedIds.add(postId);
            nxToast('Could not save your like. Check your connection.');
        });
    }
    window.postCard_tapLike = function (btn, e, postId) {
        if (e) e.stopPropagation();
        var card = btn.closest('.post-card'); if (!card) return;
        setLike(card, postId, !btn.classList.contains('liked'));
    };
    window.postCard_doubleTapLike = function (host, postId) {
        var card = host.closest('.post-card'); if (!card) return;
        postCard_burstHeart(host);
        var btn = likeBtnOf(card);
        if (btn && !btn.classList.contains('liked')) setLike(card, postId, true);   // double-tap never un-likes
    };
    var _origPick = window.postCard_pickReaction;
    window.postCard_pickReaction = function (event, postId, emoji) {
        try { if (_origPick) _origPick(event, postId, emoji); } catch (e) { /* keep going */ }
        var card = document.querySelector('.post-card[data-post-id="' + postId + '"]');
        if (card) setLike(card, postId, true);
    };

    // ---------- 3. SAVE (no hard-coded user; null-safe; really saves) ----------
    window.toggleSave = async function (btn, postId) {
        var me = nxMe();
        if (!me) { nxToast('Log in to save posts'); return; }
        var icon = btn.querySelector('i'); if (!icon) return;
        var saved = !icon.classList.contains('fa-solid');
        icon.classList.toggle('fa-solid', saved); icon.classList.toggle('fa-regular', !saved);
        btn.style.color = saved ? 'var(--premium-gold)' : '';
        window.userSavedPosts = (window.userSavedPosts || []).filter(function (x) { return x !== postId; });
        if (saved) window.userSavedPosts.push(postId);
        try { var cd = btn.closest('.post-card'); if (saved && cd && window.NexusAlgorithm && NexusAlgorithm.trackSave) NexusAlgorithm.trackSave(postId, cd.dataset.category, cd.dataset.username); } catch (e) { /* optional */ }
        if (!hasDb()) return;
        try {
            var ref = db.collection('saved_posts').doc(me + '_' + postId);
            if (saved) await ref.set({ userId: me, postId: postId, savedAt: ts() }); else await ref.delete();
            nxToast(saved ? 'Saved' : 'Removed from saved');
        } catch (e) {
            icon.classList.toggle('fa-solid', !saved); icon.classList.toggle('fa-regular', saved);
            btn.style.color = saved ? '' : 'var(--premium-gold)';
            nxToast('Could not update saved posts');
        }
    };
    window.postCard_toggleSave = function (event, postId) {          // "Save" tile in the 3-dots menu
        if (event && event.stopPropagation) event.stopPropagation();
        var card = document.querySelector('.post-card[data-post-id="' + postId + '"]');
        var btn = card && card.querySelector('[data-nx="save"]');
        if (btn) window.toggleSave(btn, postId);
        if (typeof closeNeuralMenu === 'function') closeNeuralMenu();
    };

    // ---------- FOLLOW (now saves to Firestore: collection "follows" {follower, following}) ----------
    window.__nxFollowing = window.__nxFollowing || null;
    window.nxLoadFollowing = function (force) {
        if (!force && window.__nxFollowReady) return window.__nxFollowReady;
        var me = nxMe();
        window.__nxFollowReady = new Promise(function (resolve) {
            if (!me || !hasDb()) { window.__nxFollowing = new Map(); return resolve(window.__nxFollowing); }
            db.collection('follows').where('follower', '==', me).get().then(function (snap) {
                var m = new Map();
                snap.forEach(function (d) { var u = (d.data() || {}).following; if (!u) return; if (!m.has(u)) m.set(u, []); m.get(u).push(d.id); });
                window.__nxFollowing = m; resolve(m);
            }).catch(function () { window.__nxFollowing = window.__nxFollowing || new Map(); resolve(window.__nxFollowing); });
        });
        return window.__nxFollowReady;
    };
    function paintFollow(username, following) {
        document.querySelectorAll('.post-card').forEach(function (card) {
            if (card.dataset.username !== username) return;
            var b = card.querySelector('.follow-btn-nexus'); if (!b) return;
            var sp = b.querySelector('span');
            b.classList.toggle('following', following);
            if (sp) sp.textContent = following ? 'Following' : 'Follow';
        });
    }
    // Same data changes as the profile page's follow button (me.js → toggleFollow):
    //   follows doc · followerCount / followingCount · mutual follow → friendCount + "friends" doc · notification.
    // Each extra step is separate, so one failing step never undoes the follow itself.
    async function nxFriendsDoc(a, b) {
        var snap = await db.collection('friends').where('users', 'array-contains', a).get();
        var found = null; snap.forEach(function (d) { if ((d.data().users || []).indexOf(b) !== -1) found = d; });
        return found;
    }
    async function nxFollowSideEffects(me, target, delta) {
        var inc = firebase.firestore.FieldValue.increment(delta);
        var step = function (p) { return Promise.resolve(p).catch(function () { }); };
        await step(db.collection('users').doc(target).update({ followerCount: inc }));
        await step(db.collection('users').doc(me).set({ followingCount: inc }, { merge: true }));
        var mutual = false;
        try {
            var theirs = await db.collection('follows').where('follower', '==', target).get();
            theirs.forEach(function (d) { if ((d.data() || {}).following === me) mutual = true; });
        } catch (e) { /* ignore */ }
        if (mutual) {
            await step(db.collection('users').doc(target).update({ friendCount: inc }));
            await step(db.collection('users').doc(me).update({ friendCount: inc }));
            try {
                var fd = await nxFriendsDoc(me, target);
                if (delta > 0 && !fd) await db.collection('friends').add({ users: [me, target], createdAt: ts() });
                if (delta < 0 && fd) await fd.ref.delete();
            } catch (e) { /* ignore */ }
        }
        if (delta > 0) {
            await step(db.collection('notifications').add(mutual
                ? { to: target, from: me, type: 'new_friend', message: me + ' followed you back \u2014 you\'re friends now!', read: false, timestamp: ts() }
                : { to: target, from: me, type: 'new_follower', message: me + ' started following you', read: false, timestamp: ts() }));
        }
    }
    window.handleFollowBtn = async function (btn) {
        var card = btn.closest('.post-card');
        var target = card && card.dataset ? card.dataset.username : '';
        var span = btn.querySelector('span');
        var me = nxMe();
        var isF = btn.classList.contains('following') || (span && span.textContent.trim() === 'Following');
        if (navigator.vibrate) navigator.vibrate(10);
        if (!target || !me || target === me || !hasDb()) {              // unknown context → old visual toggle
            if (span) span.textContent = isF ? 'Follow' : 'Following';
            btn.classList.toggle('following', !isF);
            return;
        }
        paintFollow(target, !isF);
        try {
            var map = await nxLoadFollowing();
            if (!isF) {
                var id = me + '_' + target;
                await db.collection('follows').doc(id).set({ follower: me, following: target, timestamp: ts() });
                map.set(target, [id]);
                nxFollowSideEffects(me, target, 1);
            } else {
                var ids = map.get(target) || [me + '_' + target];
                await Promise.all(ids.map(function (i) { return db.collection('follows').doc(i).delete(); }));
                map.delete(target);
                nxFollowSideEffects(me, target, -1);
            }
            if (typeof window.nxOnFollowChanged === 'function') window.nxOnFollowChanged();
        } catch (e) {
            paintFollow(target, isF);
            nxToast('Could not update follow. Try again.');
        }
    };

    // ---------- 2a. SHARE ----------
    window.postCard_openShare = function (e, postId) {
        if (e) e.stopPropagation();
        var url = nxPostURL(postId), enc = encodeURIComponent(url), txt = encodeURIComponent('Check this out on Nexus');
        var items = [
            { ic: 'fa-solid fa-link', t: 'Copy link', act: "nxCopyLink('" + postId + "')" },
            navigator.share ? { ic: 'fa-solid fa-arrow-up-from-bracket', t: 'More…', act: "nxNativeShare('" + postId + "')" } : null,
            { ic: 'fa-brands fa-whatsapp', t: 'WhatsApp', href: 'https://wa.me/?text=' + txt + '%20' + enc },
            { ic: 'fa-brands fa-telegram', t: 'Telegram', href: 'https://t.me/share/url?url=' + enc + '&text=' + txt },
            { ic: 'fa-brands fa-x-twitter', t: 'X', href: 'https://twitter.com/intent/tweet?url=' + enc + '&text=' + txt },
            { ic: 'fa-brands fa-facebook-f', t: 'Facebook', href: 'https://www.facebook.com/sharer/sharer.php?u=' + enc },
            { ic: 'fa-solid fa-envelope', t: 'Email', href: 'mailto:?subject=' + txt + '&body=' + enc }
        ].filter(Boolean);
        nxSheet('Share', '<div class="nx-sh-grid">' + items.map(function (it) {
            var inner = '<span class="nx-sh-ic"><i class="' + it.ic + '"></i></span><span>' + it.t + '</span>';
            return it.href
                ? '<a class="nx-sh-item" target="_blank" rel="noopener noreferrer" href="' + it.href + '" onclick="nxSheetClose()">' + inner + '</a>'
                : '<button class="nx-sh-item" onclick="' + it.act + '">' + inner + '</button>';
        }).join('') + '</div>');
    };
    window.nxCopyLink = function (postId) {
        var url = nxPostURL(postId);
        var done = function () { nxToast('Link copied'); nxSheetClose(); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done).catch(function () { prompt('Copy this link:', url); });
        else prompt('Copy this link:', url);
    };
    window.nxNativeShare = function (postId) {
        navigator.share({ title: 'Nexus', text: 'Check this out on Nexus', url: nxPostURL(postId) }).catch(function () { });
        nxSheetClose();
    };

    // ---------- 2b. REPOST (instant repost; the original is embedded inside the new post) ----------
    window.postCard_openRepost = function (e, postId) {
        if (e) e.stopPropagation();
        nxSheet('', '<button class="nx-sh-row" onclick="nxDoRepost(\'' + postId + '\')"><i class="fa-solid fa-retweet"></i><span>Repost<small>Share this post to your followers right away</small></span></button>');
    };
    window.nxDoRepost = async function (postId) {
        nxSheetClose();
        var me = nxMe();
        if (!me || !hasDb()) { nxToast('Log in to repost'); return; }
        try {
            var cached = {}; try { cached = JSON.parse(localStorage.getItem('nexus_profile_cache') || '{}'); } catch (x) { }
            var doc = await nxFamCol('posts').doc(postId).get();
            if (!doc.exists) { nxToast('This post is no longer available'); return; }
            var d = doc.data() || {};
            var origId = postId, snap;
            if (d.repostOf && d.repostSnapshot) { origId = d.repostOf; snap = d.repostSnapshot; }      // never nest reposts
            else {
                var first = (d.mediaUrls && d.mediaUrls[0]) || null;
                snap = {
                    username: d.username || '', fullName: d.fullName || d.username || '', userProfilePic: d.userProfilePic || '',
                    content: String(d.content || d.text || d.caption || '').slice(0, 600),
                    mediaUrl: d.mediaUrl || (first && first.url) || '', mediaType: d.mediaType || (first && first.type) || 'none'
                };
            }
            await nxFamCol('posts').add({
                username: me, fullName: cached.fullName || me,
                userProfilePic: cached.userProfilePic || localStorage.getItem('userProfilePic') || '',
                content: '', mediaUrl: '', mediaType: 'none', category: 'normal',
                commentCount: 0, likes: 0, likesCount: 0, timestamp: ts(),
                repostOf: origId, repostSnapshot: snap
            });
            try { await nxFamCol('posts').doc(origId).update({ repostsCount: firebase.firestore.FieldValue.increment(1) }); } catch (x) { /* counter not permitted */ }
            nxToast('Reposted');
        } catch (err) { nxToast('Could not repost this post'); }
    };
    window.nxRepostEmbedHTML = function (post) {
        if (!post.repostOf) return '';
        var s = post.repostSnapshot;
        if (!s) return '<div class="nx-embed"><div class="nx-embed-gone">This post is no longer available</div></div>';
        var av = s.userProfilePic || (window.npAvatarSvg ? npAvatarSvg(s.username || 'user') : '');
        var media = '';
        if (s.mediaUrl && s.mediaType === 'video') media = '<video class="nx-embed-media" src="' + nxEsc(s.mediaUrl) + '" muted playsinline preload="none"></video>';
        else if (s.mediaUrl) media = '<img class="nx-embed-media" loading="lazy" src="' + nxEsc(s.mediaUrl) + '" alt="">';
        return '<div class="nx-embed" onclick="event.stopPropagation(); nxOpenPost(\'' + nxEsc(post.repostOf) + '\')">' +
            '<div class="nx-embed-h"><img src="' + nxEsc(av) + '" alt=""><b>' + nxEsc(s.fullName || s.username) + '</b><span>@' + nxEsc(s.username) + '</span></div>' +
            (s.content ? '<div class="nx-embed-text">' + nxEsc(s.content) + '</div>' : '') + media + '</div>';
    };
    window.nxOpenPost = function (id) {
        if (typeof window.nxOpenPermalink === 'function') return window.nxOpenPermalink(id);
        location.href = nxPostURL(id);
    };

    // ---------- 4. TRANSLATE (real) ----------
    async function nxTranslate(text) {
        var target = (navigator.language || 'en').split('-')[0];
        try {
            if (window.Translator && window.LanguageDetector) {
                var det = await LanguageDetector.create();
                var r = (await det.detect(text))[0];
                if (r && r.detectedLanguage && r.detectedLanguage !== target) {
                    var tr = await Translator.create({ sourceLanguage: r.detectedLanguage, targetLanguage: target });
                    return await tr.translate(text);
                }
            }
        } catch (e) { /* use the web service below */ }
        try {
            var url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 450)) + '&langpair=Autodetect|' + encodeURIComponent(target);
            var res = await fetch(url); var j = await res.json();
            var t = j && j.responseData && j.responseData.translatedText;
            if (t && !/INVALID|QUERY LENGTH|MYMEMORY WARNING/i.test(t)) return t;
        } catch (e) { /* offline */ }
        return null;
    }
    window.postCard_toggleTranslate = async function (event, postId) {
        if (event) event.stopPropagation();
        var textEl = document.querySelector('.post-card[data-post-id="' + postId + '"] .post-content');
        var linkEl = document.querySelector('.post-card[data-post-id="' + postId + '"] .post-translate-link span');
        if (!textEl || !linkEl) return;
        if (textEl.dataset.origHtml === undefined) textEl.dataset.origHtml = textEl.innerHTML;
        if (textEl.dataset.translated === '1') {
            textEl.innerHTML = textEl.dataset.origHtml; textEl.dataset.translated = '0'; linkEl.textContent = 'See translation'; return;
        }
        linkEl.textContent = 'Translating…';
        var out = await nxTranslate(textEl.textContent);
        if (out) { textEl.textContent = out; textEl.dataset.translated = '1'; linkEl.textContent = 'See original'; }
        else { linkEl.textContent = 'See translation'; nxToast('Translation is not available right now'); }
    };

    // ---------- 6. HYDRATE: liked / saved / following state (ONE batched read per 10 posts, by document id) ----------
    window.postCard_hydrate = function (root) {
        root = root || document;
        var cards = Array.prototype.slice.call(root.querySelectorAll('.post-card[data-post-id]'));
        if (!cards.length) return;
        var me = nxMe();
        var saved = window.userSavedPosts || [];
        cards.forEach(function (card) {
            var ic = card.querySelector('[data-nx="save"] i');
            if (ic && saved.indexOf(card.dataset.postId) !== -1) { ic.className = 'fa-solid fa-bookmark'; ic.parentNode.style.color = 'var(--premium-gold)'; }
        });
        var unknown = [];
        cards.forEach(function (card) {
            var id = card.dataset.postId;
            if (window.__nxLikedIds.has(id)) paintLike(card, true);
            else if (!window.__nxLikeChecked.has(id)) unknown.push(id);
        });
        if (me && hasDb() && unknown.length) {
            unknown.forEach(function (id) { window.__nxLikeChecked.add(id); });
            for (var i = 0; i < unknown.length; i += 10) {
                (function (chunk) {
                    nxFamCol('likes').where(firebase.firestore.FieldPath.documentId(), 'in', chunk.map(function (id) { return id + '_' + me; })).get().then(function (snap) {
                        snap.forEach(function (d) {
                            var pid = (d.data() || {}).postId || d.id.slice(0, -(me.length + 1));
                            window.__nxLikedIds.add(pid);
                            document.querySelectorAll('.post-card[data-post-id="' + pid + '"]').forEach(function (c) { paintLike(c, true); });
                        });
                    }).catch(function () { chunk.forEach(function (id) { window.__nxLikeChecked.delete(id); }); });
                })(unknown.slice(i, i + 10));
            }
        }
        if (me && hasDb()) {
            nxLoadFollowing().then(function (map) {
                cards.forEach(function (card) {
                    var u = card.dataset.username, b = card.querySelector('.follow-btn-nexus');
                    if (b && u && map.has(u)) { b.classList.add('following'); var sp = b.querySelector('span'); if (sp) sp.textContent = 'Following'; }
                });
            });
        }
    };
    window.postCard_restoreLikes = function (container) { window.postCard_hydrate(container || document); };
})();

/* ===== ORYZON POST EXTRAS: music line, tagged people, poll — START ===== */
(function () {
  if (window.__nxExtras) return; window.__nxExtras = true;
  var st = document.createElement('style');
  st.textContent =
    '.nx-music{display:flex;align-items:center;gap:5px;margin-top:2px;min-width:0;max-width:100%;font:600 11px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:rgba(255,255,255,.92);text-shadow:0 1px 2px rgba(0,0,0,.5);cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.nx-music svg{width:11px;height:11px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '.nx-music span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}' +
    '.nx-music.on svg{animation:nxMusicPulse 1s ease-in-out infinite}@keyframes nxMusicPulse{50%{transform:scale(1.3)}}' +
    '.nx-tags{padding:2px 14px 6px;font-size:13px;color:#a9a393}.nx-tags a{color:#E3C48D;text-decoration:none;font-weight:600}' +
    '.nx-poll{margin:6px 14px 10px;padding:12px;border:1px solid #E3C48D;border-radius:20px;background:rgba(20,20,20,.95);display:flex;flex-direction:column;gap:8px}' +
    '.nx-poll b{font-size:15px;font-weight:600;color:#fff}' +
    '.nx-po{position:relative;display:flex;align-items:center;gap:10px;min-height:40px;padding:0 14px;border-radius:20px;border:1px solid rgba(227,196,141,.35);overflow:hidden;font-size:14px;color:#fff;cursor:pointer;background:none;text-align:left;font-family:inherit}' +
    '.nx-po i{width:14px;height:14px;border-radius:50%;border:1.5px solid #E3C48D;flex:none}' +
    '.nx-po u{position:absolute;left:0;top:0;bottom:0;width:0;background:radial-gradient(ellipse 120% 200% at 48% 0%,#c6ae81,#99734d 55%,#6f4824);opacity:.85;transition:width .5s ease;text-decoration:none;z-index:0}' +
    '.nx-po span,.nx-po em,.nx-po i{position:relative;z-index:1}.nx-po span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.nx-po em{font-style:normal;font-size:12px;font-weight:700}.nx-po.mine{border-color:#E3C48D}' +
    '.nx-poll small{font-size:11.5px;color:#a9a393}';
  document.head.appendChild(st);

  var esc = function (s) { return window.nxEsc ? window.nxEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var me = function () { try { return localStorage.getItem('nexus_user_session') || ''; } catch (e) { return ''; } };
  var NOTE = '<svg viewBox="0 0 24 24"><path d="M9 17V5l11-2v12"/><circle cx="6" cy="17" r="3"/><circle cx="17" cy="15" r="3"/></svg>';

  window.nxMusicLineHTML = function (post) {
    var m = post && post.music; if (!m || !m.url) return '';
    return '<div class="nx-music" data-src="' + esc(m.url) + '" onclick="event.stopPropagation();nxMusicToggle(this)">' + NOTE +
      '<span>' + esc(m.name || 'Sound') + (m.source ? ' · ' + esc(m.source) : '') + '</span></div>';
  };

  var audio = null, playing = null;
  window.nxMusicToggle = function (el) {
    var src = el.getAttribute('data-src');
    if (audio && playing === el) { audio.pause(); el.classList.remove('on'); audio = playing = null; return; }
    if (audio) { audio.pause(); if (playing) playing.classList.remove('on'); }
    audio = new Audio(src); playing = el; el.classList.add('on');
    audio.onended = function () { el.classList.remove('on'); audio = playing = null; };
    audio.play().catch(function () { el.classList.remove('on'); audio = playing = null; });
  };
  /* stop the sound when its post scrolls away */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting && e.target === playing && audio) { audio.pause(); playing.classList.remove('on'); audio = playing = null; } }); }, { threshold: 0 });
    setInterval(function () { if (playing && !playing.__io) { playing.__io = 1; io.observe(playing); } }, 800);
  }

  function pollInner(post, postId) {
    var p = post.poll, votes = post.pollVotes || {}, user = me(), mine = votes[user];
    var counts = p.options.map(function () { return 0; }), total = 0;
    Object.keys(votes).forEach(function (u) { var i = votes[u]; if (counts[i] != null) { counts[i]++; total++; } });
    var ended = p.endsAt && Date.now() > p.endsAt, showRes = mine != null || ended;
    var left = '';
    if (!ended && p.endsAt) { var h = Math.max(0, Math.round((p.endsAt - Date.now()) / 3600000)); left = h >= 48 ? Math.round(h / 24) + ' days left' : h >= 1 ? h + ' hours left' : 'Ending soon'; } else if (ended) left = 'Final results';
    return '<b>' + esc(p.question) + '</b>' + p.options.map(function (o, i) {
      var pc = total ? Math.round(counts[i] * 100 / total) : 0;
      return '<button type="button" class="nx-po' + (mine === i ? ' mine' : '') + '" ' + (showRes ? '' : 'onclick="event.stopPropagation();nxPollVote(\'' + postId + '\',' + i + ',this)"') + '>' +
        (showRes ? '<u style="width:' + pc + '%"></u>' : '<i></i>') + '<span>' + esc(o) + '</span>' + (showRes ? '<em>' + pc + '%</em>' : '') + '</button>';
    }).join('') + '<small>' + total + (total === 1 ? ' vote' : ' votes') + (left ? ' · ' + left : '') + '</small>';
  }
  window.nxPostExtrasHTML = function (post, postId) {
    var h = '';
    if (post && post.taggedUsers && post.taggedUsers.length) {
      h += '<div class="nx-tags">with ' + post.taggedUsers.map(function (u) { return '<a href="me.html?user=' + encodeURIComponent(u) + '" onclick="event.stopPropagation()">@' + esc(u) + '</a>'; }).join(', ') + '</div>';
    }
    if (post && post.poll && post.poll.options && post.poll.options.length) {
      window.__nxPolls = window.__nxPolls || {}; window.__nxPolls[postId] = post;
      h += '<div class="nx-poll" data-poll="' + esc(postId) + '" onclick="event.stopPropagation()">' + pollInner(post, postId) + '</div>';
    }
    return h;
  };
  window.nxPollVote = function (postId, idx, btn) {
    var user = me(), post = (window.__nxPolls || {})[postId]; if (!user || !post) return;
    if ((post.pollVotes || {})[user] != null) return;
    post.pollVotes = post.pollVotes || {}; post.pollVotes[user] = idx;
    var box = btn.closest('.nx-poll'); if (box) box.innerHTML = pollInner(post, postId);
    try { if (window.db && window.firebase) window.nxFamCol('posts').doc(postId).update(new firebase.firestore.FieldPath('pollVotes', user), idx); } catch (e) { console.error(e); }
  };
})();
/* ===== ORYZON POST EXTRAS — END ===== */
