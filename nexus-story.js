/* nexus-story.js — the ONE stories / highlights system of Nexus.
   Profile (me.html) and feed (social.html) both use this file: rail, add screen, viewer, menu, share sheet.
   Data: users/{username}/highlights. A story and a highlight are the same thing.
   Change anything here and it changes everywhere. Bump ?v= in the pages after editing. */
(function () {
  'use strict';
  if (window.NexusStory) return;

  var BACKEND = 'https://oryzon-backend-ed1q.onrender.com';
  var IMG_MS = 5000, VIDEO_MAX_MS = 60000, MAX_BYTES = 100 * 1024 * 1024;
  var SV_EASE = 'cubic-bezier(.22,.8,.26,1)';
  var CSS = ".nxh.smart-box-highlights{background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(0, 242, 254, 0.15); border-radius: 24px; padding: 15px; margin-top: 20px;}\n.nxh.highlights-scroll{display: flex; gap: 15px; overflow-x: auto; scrollbar-width: none;}\n.nxh .highlight-item{text-align: center; min-width: 65px;}\n.nxh .highlight-ring{width: 60px; height: 60px; border-radius: 20px; border: 1.5px solid rgba(255, 255, 255, 0.1); display: flex; align-items: center; justify-content: center;}\n.nxh .highlight-ring img{width: 100%; height: 100%; border-radius: 16px; object-fit: cover;}\n.nxh .highlight-label{font-size: 8px; font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif; margin-top: 6px; color: #666; font-weight: 700;}\n.nxh.smart-box-highlights{background: transparent; border: none; padding: 10px 0; margin-top: 15px;}\n.nxh.highlights-scroll{display: flex; gap: 12px; overflow-x: auto; scrollbar-width: none;}\n.nxh.smart-box-highlights{background: transparent !important; border: none !important; padding: 4px 0; margin-top: 8px;}\n.nxh.highlights-scroll{display: flex !important; gap: 10px !important; overflow-x: auto !important; scrollbar-width: none !important;}\n.nxh .highlight-item{display: flex !important; flex-direction: column !important; align-items: center !important; text-align: center !important; min-width: 56px !important; flex-shrink: 0 !important; position: relative;}\n.nxh .highlight-ring{width: 74px !important; height: 80px !important; border-radius: 16px !important; border: 1px solid #fde08d !important; display: flex !important; align-items: center !important; justify-content: center !important; overflow: hidden !important; background: #111;}\n.nxh .highlight-ring img{width: 100% !important; height: 100% !important; border-radius: 13px !important; object-fit: cover !important;}\n.nxh .highlight-label{font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif !important; font-size: 9px !important; font-weight: 700 !important; color: #fff !important; margin: 3px auto 0 auto !important; text-align: center !important; max-width: 74px; white-space: normal; word-wrap: break-word; line-height: 1.2;}\n.nxh .highlight-add-ring{width: 74px; height: 80px; border-radius: 16px; border: 1.5px dashed rgba(253,224,141,0.6); display: flex; align-items: center; justify-content: center; background: rgba(253,224,141,0.05); color: #fde08d; font-size: 20px; cursor: pointer;}\n.nxh .highlight-ring video{width: 100%; height: 100%; object-fit: cover;}\n.nxs-menu{position: fixed; background: #111; border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; overflow: hidden; z-index: 9999; min-width: 160px; box-shadow: 0 10px 30px rgba(0,0,0,0.6);}\n.nxs-menu button{width: 100%; padding: 12px 16px; text-align: left; font-size: 12px; font-weight: 600; color: #fff; background: none; border: none; border-bottom: 1px solid rgba(255,255,255,0.06); cursor: pointer;}\n.nxs-menu button:last-child{border-bottom: none;}\n.nxs-menu button.danger{color: #ff4d6d;}\n#hlModalOverlay.hl-modal-overlay{position: fixed; top:0; left:0; width:100%; height:100%; background: rgba(0,0,0,0.85); z-index: 10000; display: none; align-items: center; justify-content: center;}\n#hlModalOverlay .hl-modal-box{background: #111; border: 1px solid rgba(253,224,141,0.3); border-radius: 20px; padding: 20px; width: 85%; max-width: 340px;}\n#hlModalOverlay .hl-modal-box h3{font-size: 14px; color: #fde08d; margin-bottom: 15px; font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif;}\n#hlModalOverlay .hl-modal-box input[type=\"text\"]{width: 100%; padding: 10px 12px; background: #0d0d0f; border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; color: #fff; font-size: 13px; margin-bottom: 12px;}\n#hlModalOverlay .hl-preview-box{width: 100%; height: 140px; border-radius: 12px; border: 1.5px dashed rgba(253,224,141,0.5); display: flex; align-items: center; justify-content: center; color: #fde08d; font-size: 13px; cursor: pointer; overflow: hidden; margin-bottom: 15px; background: rgba(253,224,141,0.05);}\n#hlModalOverlay .hl-preview-box img{width: 100%; height: 100%; object-fit: cover;}\n#hlModalOverlay .hl-modal-actions{display: flex; gap: 10px;}\n#hlModalOverlay .hl-modal-actions button{flex: 1; padding: 12px; border-radius: 10px; border: none; font-weight: 700; font-size: 12px; cursor: pointer;}\n#hlModalOverlay .hl-btn-cancel{background: rgba(255,255,255,0.1); color: #fff;}\n#hlModalOverlay .hl-btn-save{background: linear-gradient(45deg,#fde08d,#b8860b); color: #000;}\n#storyViewerOverlay.story-viewer-overlay{position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: #000; z-index: 20000; display: none; flex-direction: column;}\n#storyViewerOverlay .story-header{display: flex; align-items: center; gap: 10px; padding: 10px 14px;}\n#storyViewerOverlay .story-header img{width: 34px; height: 34px; border-radius: 50%; object-fit: cover; border: 1.5px solid #fde08d;}\n#storyViewerOverlay .story-user-info{flex: 1;}\n#storyViewerOverlay .story-username{font-size: 13px; font-weight: 700; color: #fff;}\n#storyViewerOverlay .story-time{font-size: 11px; color: rgba(255,255,255,0.6);}\n#storyViewerOverlay .story-close{color: #fff; font-size: 20px; cursor: pointer; padding: 5px;}\n#storyViewerOverlay .story-media-wrap{flex: 1; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden;}\n#storyViewerOverlay .story-media-wrap img,#storyViewerOverlay .story-media-wrap video{width: 100%; height: 100%; object-fit: contain; background: #000;}\n#storyViewerOverlay .story-tap-zone{position: absolute; top: 0; height: 100%; width: 35%; z-index: 5;}\n#storyViewerOverlay .story-tap-left{left: 0;}\n#storyViewerOverlay .story-tap-right{right: 0;}\n#storyViewerOverlay .story-footer{display: flex; align-items: center; gap: 12px; padding: 12px 14px calc(12px + env(safe-area-inset-bottom));}\n#storyViewerOverlay .story-reply-input{flex: 1; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.2); border-radius: 24px; padding: 10px 16px; color: #fff; font-size: 13px;}\n#storyViewerOverlay .story-footer i{color: #fff; font-size: 20px; cursor: pointer;}\n#storyViewerOverlay .story-user-info{flex: 1; display: flex; align-items: baseline; gap: 6px;}\n#storyViewerOverlay .story-username{font-size: 13px; font-weight: 700; color: #fff;}\n#storyViewerOverlay .story-time{font-size: 12px; color: rgba(255,255,255,0.6);}\n#storyViewerOverlay .story-follow-btn{background: transparent; border: 1px solid #fde08d; color: #fde08d; font-size: 11px; font-weight: 700; padding: 5px 14px; border-radius: 8px; cursor: pointer; margin-right: 8px;}\n#storyViewerOverlay .story-media-wrap{touch-action: pan-y;}\n#storyViewerOverlay .story-slide{position: absolute; top:0; left:0; width:100%; height:100%; transition: transform 0.25s ease-out;}\n#storyViewerOverlay .story-header{flex-shrink: 0 !important;}\n#storyViewerOverlay .story-footer{flex-shrink: 0 !important;}\n#storyViewerOverlay .story-slide img,#storyViewerOverlay .story-slide video{width:100%; height:100%; object-fit:contain; background:#000;}\n#storyViewerOverlay .story-footer{display: flex !important; visibility: visible !important; opacity: 1 !important;}\n#storyViewerOverlay .story-slide{position: absolute; top:0; left:0; width:100%; height:100%;}\n#storyViewerOverlay .nx-av,#nxsShare .nx-av{position: relative; display: block; width: var(--nx-av); height: var(--nx-av); padding: var(--nx-av-p); border-radius: 50%; background: linear-gradient(135deg, #fde08d, #b8860b); box-sizing: border-box; flex-shrink: 0; cursor: pointer;}\n#storyViewerOverlay .nx-av > img,#nxsShare .nx-av > img,#storyViewerOverlay .nx-av > .nx-ini,#nxsShare .nx-av > .nx-ini{display: block; width: 100% !important; height: 100% !important; box-sizing: content-box !important; border: var(--nx-av-p) solid #050505 !important; border-radius: 50% !important; background: #262626 !important; object-fit: cover; position: relative; z-index: 2; padding: 0 !important;}\n#storyViewerOverlay .nx-av > .nx-ini,#nxsShare .nx-av > .nx-ini{display: flex; align-items: center; justify-content: center; color: #fde08d; font-weight: 800; font-size: calc(var(--nx-av) * 0.34); line-height: 1;}\n#storyViewerOverlay .story-media-wrap{background: #0b0b0b;}\n#storyViewerOverlay .story-slide{overflow: hidden; background: #0b0b0b; will-change: transform;}\n#storyViewerOverlay .story-bd{position: absolute; inset: -30px; background-size: cover; background-position: center; filter: blur(28px) brightness(.55);}\n#storyViewerOverlay .story-slide img,#storyViewerOverlay .story-slide video{position: relative; z-index: 1; background: transparent !important;}\n#storyViewerOverlay .story-header .nx-av{flex: none;}\n#storyViewerOverlay .story-footer{padding: 10px 12px calc(10px + env(safe-area-inset-bottom));}\n#storyViewerOverlay .sf-pill{flex: 1; display: flex; align-items: center; gap: 6px; height: 50px; padding: 2px; background: rgba(255,255,255,.06); border: 1.5px solid rgba(255,255,255,.5); border-radius: 30px; box-sizing: border-box;}\n#storyViewerOverlay .sf-ic{width: 43px; height: 43px; border-radius: 50%; border: 0; padding: 0; display: flex; align-items: center; justify-content: center; flex: none; cursor: pointer;}\n#storyViewerOverlay .sf-share{background: transparent; border: 1.5px solid rgba(255,255,255,.55);}\n#storyViewerOverlay .sf-heart{background: linear-gradient(145deg, #ff5f7a, #ee2f55); transition: transform .15s;}\n#storyViewerOverlay .sf-heart.liked{transform: scale(1.12);}\n#storyViewerOverlay .sf-send{display: none; background: linear-gradient(135deg, #fde08d, #ff2d92);}\n#storyViewerOverlay .sf-pill.typing .sf-share,#storyViewerOverlay .sf-pill.typing .sf-heart{display: none;}\n#storyViewerOverlay .sf-pill.typing .sf-send{display: flex;}\n#storyViewerOverlay .sf-pill .story-reply-input{flex: 1; min-width: 0; background: transparent; border: 0; outline: 0; padding: 0 6px; font-size: 15px; color: #fff; border-radius: 0;}\n#storyViewerOverlay .sf-pill.typing .story-reply-input{padding-left: 14px;}\n#storyViewerOverlay .sf-pill .story-reply-input::placeholder{color: rgba(255,255,255,.88);}\n#storyViewerOverlay.story-viewer-overlay{background:#0b0b0b;--sv-fade:1}\n#storyViewerOverlay .story-backdrop{position:absolute;inset:-40px;background-size:cover;background-position:center;filter:blur(34px) brightness(.5) saturate(1.2);opacity:var(--sv-fade);transition:background-image .3s;z-index:0}\n#storyViewerOverlay.story-viewer-overlay>.story-header,#storyViewerOverlay.story-viewer-overlay>.story-media-wrap,#storyViewerOverlay.story-viewer-overlay>.story-footer{position:relative;z-index:1}\n#storyViewerOverlay .story-media-wrap{background:transparent!important;touch-action:none;padding:0}\n#storyViewerOverlay .story-media-wrap .story-slide{top:0;bottom:0;left:8px;right:8px;width:auto;height:auto;border-radius:18px;background:#161616;transition:none;overflow:hidden;transform:translateZ(0)}\n#storyViewerOverlay .story-slide img,#storyViewerOverlay .story-slide video{border-radius:18px}\n#storyViewerOverlay .sf-ic svg{pointer-events:none}\n#nxsShare.mx-sheet-ov{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:20500;display:none;align-items:flex-end;justify-content:center}\n#nxsShare.mx-sheet-ov.on{display:flex}\n#nxsShare .mx-sheet{width:100%;max-width:520px;max-height:78vh;background:#161616;border-radius:22px 22px 0 0;display:flex;flex-direction:column;padding:8px 14px calc(14px + env(safe-area-inset-bottom));box-sizing:border-box;animation:nxsUp .28s cubic-bezier(.22,.8,.26,1)}\n@keyframes nxsUp{from{transform:translateY(100%)}to{transform:none}}\n#nxsShare .mx-sheet-grab{width:40px;height:4px;border-radius:3px;background:#4a4a4a;margin:4px auto 12px}\n#nxsShare .mx-sheet-search{display:flex;align-items:center;gap:8px;height:40px;padding:0 12px;background:#262626;border-radius:12px;margin-bottom:14px}\n#nxsShare .mx-sheet-search input{flex:1;min-width:0;background:transparent;border:0;outline:0;color:#fff;font-size:15px;font-family:inherit}\n#nxsShare .mx-sheet-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px 8px;overflow-y:auto;min-height:150px;padding:2px 0 10px;flex:1}\n#nxsShare .mxs-item{background:none;border:0;padding:0;display:flex;flex-direction:column;align-items:center;gap:6px;cursor:pointer;color:#fff;min-width:0}\n#nxsShare .mxs-av{position:relative;width:72px;height:72px;display:flex;align-items:center;justify-content:center}\n#nxsShare .mxs-ck{z-index:3;position:absolute;right:-1px;bottom:-1px;width:22px;height:22px;border-radius:50%;background:linear-gradient(135deg,#fde08d,#ff2d92);border:2px solid #161616;display:none;align-items:center;justify-content:center}\n#nxsShare .mxs-item.sel .mxs-ck{display:flex}\n#nxsShare .mxs-nm{font-size:12px;color:#e8e8e8;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n#nxsShare .mxs-empty{grid-column:1/-1;text-align:center;color:#8a8a8a;font-size:13px;padding:40px 0}\n#nxsShare .mx-sheet-apps{display:flex;gap:6px;justify-content:space-between;border-top:1px solid #2a2a2a;padding-top:14px}\n#nxsShare .mxs-app{background:none;border:0;color:#d8d8d8;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:7px;flex:1;cursor:pointer;min-width:0}\n#nxsShare .mxs-ico{width:50px;height:50px;border-radius:50%;background:#262626;display:flex;align-items:center;justify-content:center}\n#nxsShare .mx-sheet-send{gap:10px;align-items:center;border-top:1px solid #2a2a2a;padding-top:12px}\n#nxsShare .mx-sheet-send input{flex:1;min-width:0;height:44px;border-radius:22px;border:1.5px solid rgba(255,255,255,.35);background:transparent;color:#fff;padding:0 16px;font-size:14px;outline:0;font-family:inherit}\n#nxsShare .mx-sheet-send button{height:44px;padding:0 24px;border:0;border-radius:22px;background:linear-gradient(135deg,#fde08d,#ff2d92);color:#050505;font-weight:700;font-size:14px;cursor:pointer}\n#nxsShare .mx-sheet-apps{overflow-x:auto;scrollbar-width:none;justify-content:flex-start}\n#nxsShare .mx-sheet-apps::-webkit-scrollbar{display:none}\n#nxsShare .mxs-app{flex:0 0 68px}\n#storyViewerOverlay.story-viewer-overlay{position:fixed;inset:0;width:auto;height:auto;background:rgba(0,0,0,var(--sv-fade,1));z-index:20000;overflow:hidden;touch-action:none}\n#storyViewerOverlay .sv-stage{position:absolute;inset:0;perspective:900px;overflow:hidden;background:#000}\n#storyViewerOverlay .sv-cube{position:absolute;inset:0;transform-style:preserve-3d;will-change:transform}\n#storyViewerOverlay .sv-face{position:absolute;inset:0;overflow:hidden;background:#000;backface-visibility:hidden;-webkit-backface-visibility:hidden}\n#storyViewerOverlay .sv-media{position:absolute;inset:0}\n#storyViewerOverlay .sv-media img,#storyViewerOverlay .sv-media video{display:block;width:100%;height:100%;object-fit:cover;border-radius:0!important;background:transparent!important}\n#storyViewerOverlay .sv-scrim{position:absolute;left:0;right:0;pointer-events:none;z-index:4}\n#storyViewerOverlay .sv-scrim-t{top:0;height:140px;background:linear-gradient(rgba(0,0,0,.55),rgba(0,0,0,0))}\n#storyViewerOverlay .sv-scrim-b{bottom:0;height:150px;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.55))}\n#storyViewerOverlay .sv-face .story-tap-zone{position:absolute;top:0;bottom:0;width:35%;z-index:5}\n#storyViewerOverlay .sv-face .story-header{position:absolute;top:0;left:0;right:0;z-index:6;padding:calc(12px + env(safe-area-inset-top)) 14px 10px}\n#storyViewerOverlay .sv-face .story-footer{position:absolute;left:0;right:0;bottom:0;z-index:6;padding:10px 12px calc(12px + env(safe-area-inset-bottom))}\n#storyViewerOverlay .sv-face .story-username,#storyViewerOverlay .sv-face .story-time{text-shadow:0 1px 3px rgba(0,0,0,.6)}\n#storyViewerOverlay .sf-pill{height:46px;padding:0 3px;gap:4px;background:rgba(255,255,255,.06);border:1.5px solid rgba(255,255,255,.5);border-radius:26px;box-sizing:border-box}\n#storyViewerOverlay .sf-ic{width:38px;height:38px}\n#storyViewerOverlay .sf-pill .story-reply-input{font-size:14px;padding:0 8px}\n#storyViewerOverlay .sf-heart{background:linear-gradient(135deg,#fde08d,#ff2d92)}\n#storyViewerOverlay .sf-send{background:linear-gradient(135deg,#fde08d,#ff2d92)}\n#hlModalOverlay.hl-modal-overlay{background:#000;align-items:stretch;justify-content:stretch;padding:0}\n#hlModalOverlay .hl-modal-box{position:relative;width:100%;max-width:none;height:100%;padding:0;border:0;border-radius:0;background:#000;overflow:hidden}\n#hlModalOverlay .hl-preview-box{position:absolute;inset:0;width:100%;height:100%;margin:0;border:0;border-radius:0;background:#0b0b0b;color:#fde08d}\n#hlModalOverlay .hl-preview-box img,#hlModalOverlay .hl-preview-box video{display:block;width:100%;height:100%;object-fit:cover;border-radius:0}\n#hlModalOverlay .hl-modal-box::before,#hlModalOverlay .hl-modal-box::after{content:\"\";position:absolute;left:0;right:0;z-index:2;pointer-events:none}\n#hlModalOverlay .hl-modal-box::before{top:0;height:110px;background:linear-gradient(rgba(0,0,0,.55),transparent)}\n#hlModalOverlay .hl-modal-box::after{bottom:0;height:190px;background:linear-gradient(transparent,rgba(0,0,0,.65))}\n#hlModalOverlay .hl-modal-box h3{position:absolute;z-index:3;top:calc(14px + env(safe-area-inset-top));left:0;right:0;margin:0;text-align:center;color:#fff;font-size:15px;font-weight:700}\n#hlModalOverlay .hl-modal-box input[type=\"text\"]{position:absolute;z-index:3;left:14px;right:14px;bottom:calc(76px + env(safe-area-inset-bottom));width:auto;height:46px;margin:0;box-sizing:border-box;background:rgba(0,0,0,.45);border:1.5px solid rgba(255,255,255,.5);border-radius:26px;padding:0 18px;color:#fff;font-size:14px;outline:0}\n#hlModalOverlay .hl-modal-actions{position:absolute;z-index:3;left:14px;right:14px;bottom:calc(14px + env(safe-area-inset-bottom))}\n#hlModalOverlay .hl-modal-actions button{height:46px;padding:0;border-radius:26px;font-size:14px}\n#storyViewerOverlay,#nxsShare,#hlModalOverlay,.nxs-menu,.nxs-toast{font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif;line-height:1.5}\n#storyViewerOverlay *,#nxsShare *,#hlModalOverlay *,.nxh *,.nxs-menu *{box-sizing:border-box}\n#storyViewerOverlay .story-header{background:none;margin:0;border:0;justify-content:flex-start;height:auto}\n#storyViewerOverlay .story-username,#storyViewerOverlay .story-time{margin:0;width:auto;max-width:none;text-align:left}\n#storyViewerOverlay .story-user-info{min-width:0}\n.nxh.highlights-scroll.nxs-feed{width:100%;padding:4px 12px}\n.nxh .highlight-item{margin:0}.nxh .highlight-item p{margin:3px auto 0}\n.nxh .highlight-add-ring .nxs-plus{font-size:28px;font-weight:300;line-height:1}\n#storyViewerOverlay :is(div,span,button,input,p),#nxsShare :is(div,span,button,input,p),#hlModalOverlay :is(div,span,button,input,h3),.nxh :is(div,span,p),.nxs-menu button{font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif!important}\n#storyViewerOverlay .story-username{font-size:13px!important;line-height:19.5px!important;margin:0!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;min-width:0;text-transform:none;letter-spacing:normal}\n#storyViewerOverlay .story-time{flex:none}\n.nxh .highlight-item{width:74px}.nxh .highlight-label{width:74px;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis}\n.nexus-stories-container.nxs-host{height:auto!important;min-height:112px;overflow:visible!important;align-items:flex-start!important}\n.nxs-menu{z-index:21000}\n.nxs-toast{position:fixed;top:calc(20px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:100500;background:#121212;border:1px solid #fde08d;color:#fff;padding:11px 18px;border-radius:12px;font-size:13px;font-weight:600;max-width:85%;text-align:center}\n.nxs-toast.err{border-color:#ff4d6d}";

  var items = [], index = 0, timer = null, busy = false, drag = null, hist = false;
  var owner = { user: '', name: '', pic: '' }, followShow = false;
  var friends = null, sel = null, share = null, picked = null;
  var rails = [];

  function db() { return firebase.firestore(); }
  function me() { return localStorage.getItem('nexus_user_session') || ''; }
  function $(id) { return document.getElementById(id); }
  function own() { return !owner.entity && owner.user === me(); }
  function cur() { return items[index]; }
  function col(user) { return db().collection('users').doc(user).collection('highlights'); }
  function FV() { return firebase.firestore.FieldValue; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function safe(u) { return typeof u === 'string' && /^(https:\/\/|blob:|data:image\/(?!svg))/i.test(u) ? u : ''; }
  function initials(n) { return (String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('') || '?').toUpperCase(); }
  function on(root, q, ev, fn) { var e = root.querySelector(q); if (e) e.addEventListener(ev, fn); }

  function toast(msg, isError) {
    var t = el('div', 'nxs-toast' + (isError ? ' err' : ''), msg);
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600);
  }
  function avatar(img, url, name) {
    var wrap = img.parentNode, ini = wrap.querySelector('.nx-ini');
    function showIni() {
      img.style.display = 'none';
      if (!ini) { ini = el('div', 'nx-ini'); wrap.insertBefore(ini, img.nextSibling); }
      ini.textContent = initials(name); ini.style.display = '';
    }
    img.onerror = null;
    if (!safe(url)) { img.removeAttribute('src'); showIni(); return; }
    if (ini) ini.style.display = 'none';
    img.style.display = '';
    img.onerror = function () { if (img.getAttribute('src') !== url) img.src = url; else { img.onerror = null; showIni(); } };
    img.src = window.npThumbUrl ? window.npThumbUrl(url) : url;
  }
  async function authHeaders() {
    try {
      var u = firebase.auth().currentUser;
      if (!u) u = await new Promise(function (res) {
        var t = setTimeout(function () { res(null); }, 4000);
        var un = firebase.auth().onAuthStateChanged(function (x) { clearTimeout(t); try { un(); } catch (e) {} res(x); });
      });
      if (u) return { Authorization: 'Bearer ' + await u.getIdToken() };
    } catch (e) { console.warn('auth token:', e && e.message); }
    return null;
  }
  async function upload(file) {
    var h = await authHeaders();
    if (!h) throw new Error('Your session has expired. Please log in again.');
    var fd = new FormData(); fd.append('type', 'highlight'); fd.append('username', me()); fd.append('file', file);
    var d = await (await fetch(BACKEND + '/upload', { method: 'POST', headers: h, body: fd })).json();
    if (!d.success) throw new Error(d.error || 'Upload failed');
    return d.url;
  }
  async function addItem(data) {
    var n = (await col(me()).get()).size;
    await col(me()).add(Object.assign({ order: n, timestamp: FV().serverTimestamp() }, data));
  }
  function go(to) {
    if (window.__go) window.__go(to);
    else if (window.NexusRouter && NexusRouter.navigateTo) NexusRouter.navigateTo(to);
    else window.location.href = to;
  }
  function openChat(user, text) {
    try { localStorage.setItem('nx_share_draft_' + user, text); } catch (e) {}
    go('chat-interior.html?with=' + encodeURIComponent(user));
  }

  /* ---------- DOM (built once, rebuilt if the router replaced the body) ---------- */
  var SVG = function (size, body, extra) { return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" ' + (extra || 'fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') + '>' + body + '</svg>'; };
  var FACE = "<div class=\"sv-media\"></div><div class=\"sv-scrim sv-scrim-t\"></div><div class=\"sv-scrim sv-scrim-b\"></div><div class=\"story-tap-zone story-tap-left\"></div><div class=\"story-tap-zone story-tap-right\"></div><div class=\"story-header\"><div class=\"nx-av\" style=\"--nx-av:36px;\"><img class=\"sv-av\" alt=\"\"></div><div class=\"story-user-info\"><span class=\"story-username\"></span><span class=\"story-time\"></span></div><button class=\"story-follow-btn\" style=\"display:none;\">Follow</button><i class=\"fa-solid fa-ellipsis-vertical nxs-more\" style=\"color:#fff; font-size:18px; cursor:pointer; padding:5px;\"></i></div><div class=\"story-footer\"><div class=\"sf-pill\"><button type=\"button\" class=\"sf-ic sf-share\" aria-label=\"Share\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 512 512\" fill=\"#fff\"><path d=\"M307 34.8c-11.5 5.1-19 16.6-19 29.2v64H176C78.8 128 0 206.8 0 304c0 112.3 80.1 167.7 94.7 177.2 2.4 1.6 5.2 2.3 8 2.3 8.6 0 15.3-7 15.3-15.3 0-4.1-1.7-8.1-4.6-10.8C93.1 447.2 80 410 80 376c0-66.3 53.7-120 120-120h88v64c0 12.6 7.4 24.1 19 29.2s25 3 34.4-5.4l160-144c6.7-6.1 10.6-14.7 10.6-23.8s-3.8-17.7-10.6-23.8l-160-144c-9.4-8.5-22.9-10.6-34.4-5.4z\"/></svg></button><input type=\"text\" class=\"story-reply-input\" placeholder=\"Send message...\" autocomplete=\"off\" enterkeyhint=\"send\"><button type=\"button\" class=\"sf-ic sf-heart\" aria-label=\"Like\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"#050505\"><path d=\"M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z\"/></svg></button><button type=\"button\" class=\"sf-ic sf-send\" aria-label=\"Send\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#050505\" stroke-width=\"2.4\"><path d=\"M22 2L11 13\"/><path d=\"M22 2l-7 20-4-9-9-4z\"/></svg></button></div></div>";
  var SHEET = "<div class=\"mx-sheet\"><div class=\"mx-sheet-grab\"></div><div class=\"mx-sheet-search\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#9a9a9a\" stroke-width=\"2.2\" stroke-linecap=\"round\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M20 20l-3.5-3.5\"/></svg><input id=\"nxsShareQ\" type=\"text\" placeholder=\"Search\" autocomplete=\"off\"></div><div class=\"mx-sheet-grid\" id=\"nxsShareGrid\"></div><div class=\"mx-sheet-apps\" id=\"nxsShareApps\"><button type=\"button\" class=\"mxs-app\" data-act=\"add\"><span class=\"mxs-ico\"><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 8v8M8 12h8\"/></svg></span><span>Add to story</span></button><button type=\"button\" class=\"mxs-app\" data-act=\"copy\"><span class=\"mxs-ico\"><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1\"/><path d=\"M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1\"/></svg></span><span>Copy link</span></button><button type=\"button\" class=\"mxs-app\" data-act=\"native\"><span class=\"mxs-ico\"><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3v12\"/><path d=\"M7 8l5-5 5 5\"/><path d=\"M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6\"/></svg></span><span>Share</span></button><button type=\"button\" class=\"mxs-app\" data-act=\"whatsapp\"><span class=\"mxs-ico\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"#fff\"><path d=\"M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.8-.1 1.4z\"/></svg></span><span>WhatsApp</span></button><button type=\"button\" class=\"mxs-app\" data-act=\"telegram\"><span class=\"mxs-ico\"><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"#fff\"><path d=\"M21.5 3.3 2.7 10.6c-.9.4-.9 1 0 1.3l4.8 1.5 1.8 5.6c.2.6.1.8.7.8.5 0 .7-.2 1-.5l2.3-2.3 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.2-.4-1.8-1.4-1.4zM8.6 13.2l9.9-6.2c.5-.3.9-.1.5.2l-8.1 7.3-.3 3.5z\"/></svg></span><span>Telegram</span></button><button type=\"button\" class=\"mxs-app\" data-act=\"x\"><span class=\"mxs-ico\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"#fff\"><path d=\"M18.2 2h3.4l-7.4 8.5L23 22h-6.8l-5.3-7-6.1 7H1.4l7.9-9L1 2h7l4.8 6.4zm-1.2 18h1.9L7 3.9H5z\"/></svg></span><span>X</span></button></div><div class=\"mx-sheet-send\" id=\"nxsShareSend\" style=\"display:none\"><input id=\"nxsShareMsg\" type=\"text\" placeholder=\"Write a message…\" autocomplete=\"off\"><button type=\"button\">Send</button></div></div>";
  var ADD = '<div class="hl-modal-box"><h3>New highlight</h3><div class="hl-preview-box" id="hlPreviewBox"></div>' +
    '<input type="file" id="hlFileInput" accept="image/*,video/*" style="display:none">' +
    '<input type="text" id="hlLabelInput" placeholder="Highlight name" maxlength="40">' +
    '<div class="hl-modal-actions"><button type="button" class="hl-btn-cancel">Cancel</button><button type="button" class="hl-btn-save">Save</button></div></div>';

  function style() {
    if ($('nxsStyle')) return;
    var s = el('style'); s.id = 'nxsStyle'; s.textContent = CSS; document.head.appendChild(s);
  }
  function dom() {
    style();
    if (!$('storyViewerOverlay')) {
      var v = el('div', 'story-viewer-overlay'); v.id = 'storyViewerOverlay';
      v.innerHTML = '<div class="sv-stage" id="storyMediaWrap"><div class="sv-cube" id="svCube"></div></div>';
      document.body.appendChild(v);
    }
    if (!$('nxsShare')) {
      var s = el('div', 'mx-sheet-ov'); s.id = 'nxsShare'; s.innerHTML = SHEET; document.body.appendChild(s);
      s.addEventListener('click', function (e) { if (e.target === s) closeShare(); });
      on(s, '#nxsShareQ', 'input', renderFriends);
      on(s, '#nxsShareMsg', 'keydown', function (e) { if (e.key === 'Enter') sendShare(); });
      on(s, '#nxsShareSend button', 'click', sendShare);
      Array.prototype.forEach.call(s.querySelectorAll('[data-act]'), function (b) {
        b.addEventListener('click', function () { shareAct(b.getAttribute('data-act')); });
      });
    }
    if (!$('hlModalOverlay')) {
      var a = el('div', 'hl-modal-overlay'); a.id = 'hlModalOverlay'; a.innerHTML = ADD; document.body.appendChild(a);
      on(a, '#hlPreviewBox', 'click', function () { $('hlFileInput').click(); });
      on(a, '#hlFileInput', 'change', pickFile);
      on(a, '.hl-btn-cancel', 'click', closeAdd);
      on(a, '.hl-btn-save', 'click', saveNew);
    }
  }

  /* ---------- viewer (3D cube) ---------- */
  function stage() { return $('storyMediaWrap'); }
  function cube() { return $('svCube'); }
  function width() { var s = stage(); return (s && s.clientWidth) || window.innerWidth || 1; }
  function setCube(deg) { cube().style.transform = 'translateZ(' + (-width() / 2) + 'px) rotateY(' + deg + 'deg)'; }
  function place(face, deg) { face.style.transform = 'rotateY(' + deg + 'deg) translateZ(' + (width() / 2) + 'px)'; }
  function isOpen() { var o = $('storyViewerOverlay'); return !!o && o.style.display === 'block'; }
  function face() { return cube().querySelector('.sv-face.on'); }
  function video() { var f = face(); return f && f.querySelector('video'); }

  function hold() { clearTimeout(timer); var v = video(); if (v) v.pause(); }
  function arm() {
    clearTimeout(timer);
    timer = setTimeout(next, cur() && cur().mediaType === 'video' ? VIDEO_MAX_MS : IMG_MS);
  }
  function resume() {
    if (!isOpen()) return;
    var v = video(); if (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    arm();
  }
  function time(ts) {
    var d = ts && (ts.toDate ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null);
    if (!d) return '';
    var ms = Date.now() - d.getTime(), h = Math.floor(ms / 3600000);
    if (h < 1) return Math.max(1, Math.floor(ms / 60000)) + 'm';
    return h < 24 ? h + 'h' : Math.floor(h / 24) + 'd';
  }
  function liked(it) { try { return !!localStorage.getItem('nxs_like_' + me() + '_' + it.id); } catch (e) { return false; } }

  function buildFace(i) {
    var it = items[i], f = el('div', 'sv-face'); f.innerHTML = FACE; f.dataset.index = i;
    var m;
    if (it.mediaType === 'video') {
      m = el('video'); m.playsInline = true; m.setAttribute('playsinline', ''); m.preload = 'auto';
      m.onended = function () { if (f.classList.contains('on') && !drag) next(); };
    } else { m = el('img'); m.draggable = false; m.alt = ''; }
    m.src = safe(it.imageUrl);
    f.querySelector('.sv-media').appendChild(m);
    f.querySelector('.story-username').textContent = owner.name;
    f.querySelector('.story-time').textContent = time(it.timestamp);
    avatar(f.querySelector('.sv-av'), owner.pic, owner.name);
    var follow = f.querySelector('.story-follow-btn');
    follow.style.display = followShow ? 'block' : 'none';
    f.querySelector('.story-footer').style.display = it.allowReply === false ? 'none' : 'flex';
    if (liked(it)) f.querySelector('.sf-heart').classList.add('liked');
    var input = f.querySelector('.story-reply-input'), pill = f.querySelector('.sf-pill');
    input.addEventListener('input', function () { pill.classList.toggle('typing', !!input.value.trim()); });
    input.addEventListener('focus', hold);
    input.addEventListener('blur', function () { if (!input.value.trim()) resume(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') reply(); });
    on(f, '.story-tap-left', 'click', prev);
    on(f, '.story-tap-right', 'click', next);
    on(f, '.story-follow-btn', 'click', followOwner);
    on(f, '.nxs-more', 'click', function (e) { e.stopPropagation(); hold(); menu(e.currentTarget, cur(), resume); });
    on(f, '.sf-share', 'click', shareStory);
    on(f, '.sf-heart', 'click', like);
    on(f, '.sf-send', 'click', reply);
    return f;
  }
  function activate(f) {
    Array.prototype.forEach.call(cube().querySelectorAll('.sv-face'), function (x) {
      if (x !== f) { x.classList.remove('on'); var v = x.querySelector('video'); if (v) v.pause(); }
    });
    f.classList.add('on');
    var v = f.querySelector('video');
    if (v) { v.muted = false; var p = v.play(); if (p && p.catch) p.catch(function () { v.muted = true; v.play().catch(function () {}); }); }
    var n = items[index + 1];
    if (n && n.mediaType !== 'video' && safe(n.imageUrl)) new Image().src = n.imageUrl;
    arm();
  }
  function cleanup(oldFace, newFace) {
    var c = cube(); c.style.transition = 'none';
    if (oldFace && oldFace.parentNode) oldFace.remove();
    place(newFace, 0); setCube(0); void c.offsetWidth; busy = false;
  }
  function show(direction) {
    var c = cube(), old = face(), nu = buildFace(index);
    if (!old) {
      c.innerHTML = ''; c.style.transition = 'none'; setCube(0); place(nu, 0); c.appendChild(nu); activate(nu);
      return;
    }
    var dir = direction === 'prev' ? -1 : 1;
    busy = true;
    Array.prototype.forEach.call(c.querySelectorAll('.sv-face.nb'), function (x) { x.remove(); });
    place(nu, dir * 90); c.appendChild(nu); void c.offsetWidth;
    c.style.transition = 'transform .45s ' + SV_EASE; setCube(-dir * 90); activate(nu);
    setTimeout(function () { cleanup(old, nu); }, 470);
  }
  function next() { if (busy || !isOpen()) return; if (index < items.length - 1) { index++; show('next'); } else close(); }
  function prev() { if (busy || !isOpen()) return; if (index > 0) { index--; show('prev'); } else arm(); }

  function gestures(st) {
    st.ontouchstart = function (e) {
      if (busy || e.touches.length !== 1 || (e.target.closest && e.target.closest('.story-footer, .story-header'))) { drag = null; return; }
      drag = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), mode: null, dir: 0, nb: null };
      hold();
    };
    st.ontouchmove = function (e) {
      var d = drag; if (!d) return;
      var c = cube(), dx = e.touches[0].clientX - d.x, dy = e.touches[0].clientY - d.y;
      if (!d.mode) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        d.mode = Math.abs(dx) >= Math.abs(dy) ? 'h' : (dy > 0 ? 'v' : 'x');
        c.style.transition = 'none';
      }
      if (d.mode === 'h') {
        var dir = dx < 0 ? 1 : -1;
        if (d.dir !== dir) {
          if (d.nb) { d.nb.remove(); d.nb = null; }
          d.dir = dir;
          if (items[index + dir]) { d.nb = buildFace(index + dir); d.nb.classList.add('nb'); place(d.nb, dir * 90); c.appendChild(d.nb); }
        }
        var p = Math.min(1, Math.abs(dx) / width());
        setCube(d.nb ? -dir * 90 * p : -dir * Math.min(p * 40, 12));
      } else if (d.mode === 'v') {
        var k = Math.min(1, dy / 420);
        st.style.transform = 'translateY(' + dy + 'px) scale(' + (1 - .16 * k) + ')';
        st.style.borderRadius = Math.round(26 * k) + 'px';
        $('storyViewerOverlay').style.setProperty('--sv-fade', String(1 - k * .9));
      }
      if (d.mode !== 'x' && e.cancelable) e.preventDefault();
    };
    st.ontouchend = st.ontouchcancel = function (e) {
      var d = drag; drag = null; if (!d) return;
      var c = cube(), old = face(), dx = e.changedTouches[0].clientX - d.x, dy = e.changedTouches[0].clientY - d.y;
      var dt = Math.max(1, Date.now() - d.t);
      if (!d.mode || d.mode === 'x') { resume(); return; }
      if (d.mode === 'v') {
        if (dy > 120 || dy / dt > .6) { close(); return; }
        st.style.transition = 'transform .3s ' + SV_EASE; st.style.transform = ''; st.style.borderRadius = '';
        setTimeout(function () { st.style.transition = ''; }, 320);
        $('storyViewerOverlay').style.setProperty('--sv-fade', '1'); resume(); return;
      }
      var goOn = Math.abs(dx) > width() * .22 || (Math.abs(dx) / dt > .45 && Math.abs(dx) > 28);
      c.style.transition = 'transform .38s ' + SV_EASE;
      if (d.nb && goOn) {
        busy = true; index += d.dir; setCube(-d.dir * 90);
        var nb = d.nb; nb.classList.remove('nb'); activate(nb);
        setTimeout(function () { cleanup(old, nb); }, 400);
      } else if (d.nb) {
        setCube(0); var x = d.nb; setTimeout(function () { x.remove(); c.style.transition = 'none'; }, 400); resume();
      } else {
        if (goOn && d.dir === 1) { close(); return; }
        setCube(0); setTimeout(function () { c.style.transition = 'none'; }, 400); resume();
      }
    };
  }

  async function open(user, id, info) {
    if (!user || isOpen()) return;
    var snap, profile = info;
    try {
      snap = await col(user).orderBy('order', 'asc').get();
      if (!profile || !profile.name) {
        var u = await db().collection('users').doc(user).get(), x = u.exists ? u.data() : {};
        profile = { name: x.fullName || user, pic: x.userProfilePic || '' };
      }
    } catch (e) { console.error('story open:', e); toast('Could not open story', true); return; }
    items = []; snap.forEach(function (d) { items.push(Object.assign({ id: d.id }, d.data())); });
    if (!items.length) return;
    index = Math.max(0, items.findIndex(function (i) { return i.id === id; }));
    owner = { user: user, name: profile.name || user, pic: profile.pic || '' };
    followShow = false;
    if (!own()) {
      try {
        var f = await db().collection('follows').where('follower', '==', me()).where('following', '==', user).limit(1).get();
        followShow = f.empty;
      } catch (e) {}
    }
    launch();
  }
  function launch() {
    dom();
    $('storyViewerOverlay').style.display = 'block';
    document.body.style.overflow = 'hidden';
    cube().innerHTML = ''; busy = false;
    gestures(stage());
    show();
    try { history.pushState({ nxStory: 1 }, ''); hist = true; } catch (e) {}
  }
  /* highlights of a group / page / channel: same viewer, read-only (no reply, like or follow) */
  function showItems(list, info, start) {
    if (!list || !list.length || isOpen()) return;
    items = list.map(function (x, i) {
      var url = x.imageUrl || x.img || x.mediaUrl || x.url;
      return { id: x.id || String(i), imageUrl: url, mediaType: x.mediaType || (x.type === 'video' ? 'video' : 'image'), label: x.label || x.caption || '', allowReply: false };
    });
    index = Math.max(0, Math.min(start || 0, items.length - 1));
    owner = { user: (info && info.key) || '', name: (info && info.name) || '', pic: (info && info.pic) || '', entity: true };
    followShow = false;
    launch();
  }
  async function has(user) {
    try { return !!user && !(await col(user).limit(1).get()).empty; } catch (e) { return false; }
  }
  function filter(q) {
    q = String(q || '').trim().toLowerCase();
    Array.prototype.forEach.call(document.querySelectorAll('.nxs-feed .highlight-item'), function (t) {
      t.style.setProperty('display', !q || t.textContent.toLowerCase().indexOf(q) > -1 ? 'flex' : 'none', 'important');
    });
  }
  function close(fromHistory) {
    closeMenu();
    if (!isOpen()) return;
    clearTimeout(timer);
    var o = $('storyViewerOverlay'), st = stage(), c = cube();
    o.style.display = 'none'; o.style.removeProperty('--sv-fade');
    st.style.transform = ''; st.style.borderRadius = ''; st.style.transition = '';
    Array.prototype.forEach.call(c.querySelectorAll('video'), function (v) { v.pause(); });
    c.innerHTML = ''; c.style.transition = 'none';
    busy = false; drag = null; document.body.style.overflow = '';
    var s = $('nxsShare'); if (s) s.classList.remove('on');
    if (hist && fromHistory !== true) { hist = false; if (history.state && history.state.nxStory) history.back(); }
    hist = false;
  }

  /* ---------- follow / like / reply ---------- */
  async function followOwner() {
    var user = owner.user;
    try {
      await db().collection('follows').add({ follower: me(), following: user, timestamp: FV().serverTimestamp() });
      await db().collection('users').doc(user).update({ followerCount: FV().increment(1) });
    } catch (e) { console.error(e); toast('Could not follow', true); return; }
    followShow = false;
    Array.prototype.forEach.call(cube().querySelectorAll('.story-follow-btn'), function (b) { b.style.display = 'none'; });
    try { window.dispatchEvent(new CustomEvent('nexus-story-follow', { detail: user })); } catch (e) {}
  }
  /* the like reaches the owner as a ❤️ in the normal personal chat */
  async function sendHeart(user, it) {
    var u = firebase.auth().currentUser, peer = await db().collection('users').doc(user).get();
    if (!u || !peer.exists || !peer.data().uid) throw new Error('no user');
    var members = [me(), user].sort(), room = db().collection('personalChats').doc(members.join('__'));
    await room.set({ members: members, memberUids: [u.uid, peer.data().uid].sort() }, { merge: true });
    await room.collection('messages').add({ senderId: me(), receiverId: user, timestamp: Date.now(), replyTo: null, encrypted: false, text: '❤️ Liked your story' + (it.label ? ': ' + it.label : '') });
    var unread = {}; unread[user] = FV().increment(1);
    await room.set({ lastMessage: '❤️ Liked your story', lastMessageTime: Date.now(), unreadCount: unread }, { merge: true });
  }
  function like() {
    var it = cur(), heart = face().querySelector('.sf-heart'), key = 'nxs_like_' + me() + '_' + it.id;
    if (own()) { toast('This is your own story'); return; }
    if (liked(it)) return;
    heart.classList.add('liked');
    try { localStorage.setItem(key, '1'); } catch (e) {}
    sendHeart(owner.user, it).then(function () { toast('Liked'); }).catch(function (e) {
      console.error(e); heart.classList.remove('liked'); try { localStorage.removeItem(key); } catch (er) {} toast('Could not send like', true);
    });
  }
  function reply() {
    var input = face().querySelector('.story-reply-input'), msg = input.value.trim(), user = owner.user;
    if (!msg) return;
    if (own()) { toast('This is your own story'); return; }
    input.value = ''; input.blur(); close(); openChat(user, msg);
  }

  /* ---------- menu: edit / delete / report ---------- */
  var menuDone = null;
  function closeMenu() {
    var m = document.querySelector('.nxs-menu'); if (m) m.remove();
    if (menuDone) { var f = menuDone; menuDone = null; document.removeEventListener('click', f); }
  }
  function menu(anchor, it, after) {
    closeMenu();
    var m = el('div', 'nxs-menu');
    function row(icon, text, danger, fn) {
      var b = el('button', danger ? 'danger' : ''); b.type = 'button';
      b.appendChild(el('i', 'fa-solid ' + icon)); b.appendChild(document.createTextNode('\u00a0 ' + text));
      b.addEventListener('click', function (e) { e.stopPropagation(); fn(); });
      m.appendChild(b);
    }
    function done() { closeMenu(); if (after) after(); }
    if (own()) {
      row('fa-pen', 'Edit', false, function () {
        var label = prompt('Sabon suna:', it.label || '');
        if (label && label.trim()) { it.label = label.trim(); col(me()).doc(it.id).update({ label: it.label }).catch(function () { toast('Could not rename', true); }); }
        done();
      });
      row('fa-trash', 'Delete', true, function () {
        if (!confirm('Tabbata za ka goge wannan Highlight?')) return done();
        closeMenu();
        col(me()).doc(it.id).delete().then(function () { close(); toast('Deleted'); }).catch(function () { toast('Could not delete', true); });
      });
    } else {
      row('fa-flag', 'Report', true, function () {
        m.textContent = '';
        ['Spam', 'Nudity or sexual content', 'Violence', 'Harassment or hate', 'Scam or fraud', 'False information'].forEach(function (reason) {
          row('fa-flag', reason, false, function () {
            db().collection('reports').add({ type: 'story', storyId: it.id, reporterId: me(), reportedId: owner.user, reason: reason, mediaUrl: it.imageUrl || '', timestamp: Date.now() })
              .then(function () { toast('Thanks — report sent'); }).catch(function () { toast('Could not send report', true); });
            done();
          });
        });
      });
    }
    document.body.appendChild(m);
    var r = anchor.getBoundingClientRect();
    m.style.top = Math.min(r.bottom + 8, window.innerHeight - m.offsetHeight - 12) + 'px';
    m.style.left = Math.max(10, Math.min(r.left, window.innerWidth - m.offsetWidth - 12)) + 'px';
    setTimeout(function () {
      if (!m.parentNode) return;
      menuDone = function (e) { if (!m.contains(e.target)) done(); };
      document.addEventListener('click', menuDone);
    }, 50);
  }

  /* ---------- share sheet ---------- */
  function openShare(cfg) {
    dom();
    share = cfg; sel = null;
    $('nxsShareQ').value = ''; $('nxsShareMsg').value = '';
    $('nxsShare').querySelector('[data-act="add"]').style.display = cfg.canAdd ? '' : 'none';
    renderFriends(); syncShare();
    $('nxsShare').classList.add('on');
    loadFriends();
  }
  function shareStory() {
    hold();
    var user = owner.user, name = owner.name, it = cur();
    openShare({
      kind: 'story', canAdd: !own(), text: name + "'s story on Nexus",
      link: location.origin + location.pathname.replace(/[^/]*$/, '') + 'me.html?user=' + encodeURIComponent(user),
      add: async function () { await addItem({ label: name.slice(0, 18), imageUrl: it.imageUrl, mediaType: it.mediaType || 'image', sharedFrom: user }); }
    });
  }
  function closeShare() { var s = $('nxsShare'); if (s) s.classList.remove('on'); resume(); }
  var friendsOf = '';
  async function loadFriends() {
    var mine = me();
    if (friends && friendsOf === mine) return;
    var grid = $('nxsShareGrid'); grid.textContent = ''; grid.appendChild(el('div', 'mxs-empty', 'Loading…'));
    var list = [];
    try {
      var names = await friendNames();
      await Promise.all(names.slice(0, 80).map(async function (u) {
        var p = await person(u); list.push({ u: u, name: p.name, pic: p.pic });
      }));
    } catch (e) {}
    list.sort(function (a, b) { return a.name.localeCompare(b.name); });
    friends = list; friendsOf = mine; renderFriends();
  }
  async function friendNames() {
    var mine = me(), names = [];
    var snap = await db().collection('friends').where('users', 'array-contains', mine).get();
    snap.forEach(function (d) { (d.data().users || []).forEach(function (u) { if (u !== mine && names.indexOf(u) < 0) names.push(u); }); });
    return names;
  }
  async function person(u) {
    try { var d = await db().collection('users').doc(u).get(); if (d.exists) { var x = d.data(); return { name: x.fullName || x.username || u, pic: x.userProfilePic || '' }; } } catch (e) {}
    return { name: u, pic: '' };
  }
  function renderFriends() {
    var grid = $('nxsShareGrid'); if (!grid || !friends) return;
    var q = $('nxsShareQ').value.trim().toLowerCase();
    var list = friends.filter(function (f) { return !q || f.name.toLowerCase().indexOf(q) > -1 || f.u.toLowerCase().indexOf(q) > -1; });
    grid.textContent = '';
    if (!list.length) { grid.appendChild(el('div', 'mxs-empty', friends.length ? 'No matches' : 'Add friends to send stories to them')); return; }
    list.forEach(function (f) {
      var b = el('button', 'mxs-item' + (sel === f.u ? ' sel' : '')); b.type = 'button';
      var box = el('div', 'mxs-av'), av = el('div', 'nx-av'), img = el('img'); av.style.setProperty('--nx-av', '64px'); img.alt = '';
      av.appendChild(img); avatar(img, f.pic, f.name);
      var ck = el('span', 'mxs-ck'); ck.innerHTML = SVG(12, '<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'fill="none" stroke="#050505" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"');
      box.appendChild(av); box.appendChild(ck); b.appendChild(box); b.appendChild(el('span', 'mxs-nm', f.name));
      b.onclick = function () { sel = sel === f.u ? null : f.u; renderFriends(); syncShare(); };
      grid.appendChild(b);
    });
  }
  function syncShare() { $('nxsShareSend').style.display = sel ? 'flex' : 'none'; $('nxsShareApps').style.display = sel ? 'none' : 'flex'; }
  function sendShare() {
    if (!sel) return;
    var note = $('nxsShareMsg').value.trim(), text = (note ? note + '\n' : '') + share.text + ': ' + share.link, to = sel;
    close(); closeShare(); openChat(to, text);
  }
  function copyLink() {
    var link = share.link;
    var done = function () { toast('Link copied'); };
    if (navigator.clipboard) navigator.clipboard.writeText(link).then(done).catch(function () { prompt('Copy link:', link); });
    else prompt('Copy link:', link);
    closeShare();
  }
  async function shareAct(act) {
    if (!share) return;
    if (act === 'copy') return copyLink();
    if (act === 'add') {
      if (!me()) { toast('Please log in first', true); return; }
      var cfg = share; closeShare(); if (cfg.kind === 'story') close(); toast('Adding to your story…');
      try { await cfg.add(); toast('Added to your story'); }
      catch (e) { console.error(e); toast('Could not add to story', true); }
      return;
    }
    if (act === 'native') {
      try { if (navigator.share) { await navigator.share({ title: share.text, text: share.text, url: share.link }); closeShare(); return; } }
      catch (e) { if (e && e.name === 'AbortError') return; }
      return copyLink();
    }
    var url = encodeURIComponent(share.link), txt = encodeURIComponent(share.text);
    var map = {
      whatsapp: 'https://wa.me/?text=' + txt + '%20' + url, telegram: 'https://t.me/share/url?url=' + url + '&text=' + txt,
      x: 'https://twitter.com/intent/tweet?text=' + txt + '&url=' + url, facebook: 'https://www.facebook.com/sharer/sharer.php?u=' + url
    };
    window.open(map[act], '_blank', 'noopener');
  }

  /* ---------- add screen ---------- */
  function resetPreview() { var b = $('hlPreviewBox'); b.textContent = ''; b.appendChild(el('span', '', 'Tap to choose a photo or video')); $('hlFileInput').value = ''; picked = null; }
  function openAdd() {
    if (!me()) return;
    dom(); resetPreview(); $('hlLabelInput').value = ''; $('hlModalOverlay').style.display = 'flex';
  }
  function closeAdd() { var a = $('hlModalOverlay'); if (a) a.style.display = 'none'; picked = null; }
  function pickFile() {
    var f = $('hlFileInput').files[0]; if (!f) return;
    if (!/^(image\/(?!svg)|video\/)/.test(f.type)) return toast('Choose a photo or video', true);
    if (f.size > MAX_BYTES) return toast('File is larger than 100 MB', true);
    picked = f;
    var box = $('hlPreviewBox'), m = el(f.type.indexOf('video') === 0 ? 'video' : 'img');
    m.src = URL.createObjectURL(f); if (m.tagName === 'VIDEO') { m.muted = true; m.playsInline = true; m.autoplay = true; m.loop = true; }
    box.textContent = ''; box.appendChild(m);
  }
  async function saveNew() {
    var label = $('hlLabelInput').value.trim(), file = picked;
    if (!label) return toast('Please enter a name', true);
    if (!file) return toast('Please choose a photo or video', true);
    closeAdd(); toast('Uploading…');
    try {
      var url = await upload(file);
      await addItem({ label: label, imageUrl: url, mediaType: file.type.indexOf('video') === 0 ? 'video' : 'image' });
      toast('Story shared');
    } catch (e) { console.error('story upload:', e); toast('Upload failed. Please try again.', true); }
  }

  /* ---------- rail (same tiles on profile and feed) ---------- */
  function tile(label, media) {
    var t = el('div', 'highlight-item'), r = el('div', media ? 'highlight-ring' : 'highlight-add-ring');
    if (media) {
      var m = el(media.mediaType === 'video' ? 'video' : 'img'); if (m.tagName === 'VIDEO') { m.muted = true; m.preload = 'metadata'; } else { m.loading = 'lazy'; m.alt = ''; }
      m.src = safe(media.imageUrl); r.appendChild(m);
    } else r.appendChild(el('span', 'nxs-plus', '+'));
    t.appendChild(r); t.appendChild(el('p', 'highlight-label', label));
    return t;
  }
  function addTile() { var t = tile('New'); t.firstChild.addEventListener('click', openAdd); return t; }
  function longPress(ring, fn) {
    var t, fired = false;
    ring.addEventListener('touchstart', function () { fired = false; t = setTimeout(function () { fired = true; fn(); }, 500); }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach(function (ev) { ring.addEventListener(ev, function (e) { clearTimeout(t); if (ev === 'touchend' && fired) e.preventDefault(); }); });
    ring.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return function () { var f = fired; fired = false; return f; };
  }
  function cacheGet(k) { try { return JSON.parse(localStorage.getItem('nxs_c_' + k) || 'null'); } catch (e) { return null; } }
  function cacheSet(k, v) { try { localStorage.setItem('nxs_c_' + k, JSON.stringify(v)); } catch (e) {} }
  function plain(d) {
    var x = d.data(), ts = x.timestamp;
    return { id: d.id, label: x.label || '', imageUrl: x.imageUrl || '', mediaType: x.mediaType || 'image', at: ts && ts.toMillis ? ts.toMillis() : Date.now() };
  }
  function drop(box) {
    rails = rails.filter(function (r) {
      if (r.box !== box && r.box.isConnected) return true;
      r.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); return false;
    });
  }

  /* profile: one tile per item of this user */
  function profileRail(box, user, info, section) {
    if (!box || !user) return;
    drop(box); style(); box.classList.add('nxh', 'highlights-scroll');
    var rail = { box: box, unsubs: [] }; rails.push(rail);
    var mine = user === me();
    function paint(list) {
      if (section) { section.classList.add('nxh', 'smart-box-highlights'); section.style.display = (!list.length && !mine) ? 'none' : 'block'; }
      box.textContent = '';
      if (mine) box.appendChild(addTile());
      list.forEach(function (it) {
        var t = tile(it.label, it), ring = t.firstChild, wasLong = function () { return false; };
        if (mine) wasLong = longPress(ring, function () { owner = { user: me(), name: info && info.name || me(), pic: info && info.pic || '' }; menu(ring, it); });
        ring.addEventListener('click', function (e) { if (wasLong()) { e.stopPropagation(); return; } open(user, it.id, info); });
        box.appendChild(t);
      });
    }
    var saved = cacheGet('p_' + user);
    if (saved && saved.length) paint(saved);
    rail.unsubs.push(col(user).orderBy('order', 'asc').onSnapshot(function (s) {
      if (s.empty && s.metadata.fromCache && saved && saved.length) return;
      var list = s.docs.map(plain); cacheSet('p_' + user, list); paint(list);
    }, function (e) { console.error('stories:', e.code || e.message); }));
  }

  /* feed: me + friends, one tile per person (cover = newest item) */
  async function feedRail(box) {
    var mine = me(); if (!box || !mine) return;
    drop(box); style(); box.textContent = ''; box.classList.add('nxs-host');
    var wrap = el('div', 'nxh highlights-scroll nxs-feed'); box.appendChild(wrap);
    var rail = { box: wrap, unsubs: [] }; rails.push(rail);
    var people = {}, saved = cacheGet('f_' + mine) || {};
    Object.keys(saved).forEach(function (k) { people[k] = saved[k]; });
    function paint() {
      wrap.textContent = ''; wrap.appendChild(addTile());
      Object.keys(people).filter(function (u) { return people[u] && people[u].last && !(window.NexusBlock && NexusBlock.hidden(u)); })
        .sort(function (a, b) { return (b === mine) - (a === mine) || people[b].last.at - people[a].last.at; })
        .forEach(function (u) {
          var p = people[u], t = tile(u === mine ? 'You' : p.name, p.last);
          t.firstChild.addEventListener('click', function () { open(u, null, { name: p.name, pic: p.pic }); });
          wrap.appendChild(t);
        });
    }
    paint();
    var names = [], hidden = [];
    try {
      var meDoc = await db().collection('users').doc(mine).get(), x = meDoc.data() || {};
      hidden = (x.mutedStatusUsers || []).concat(x.blocked || [], x.blockedUsers || [], window.NexusBlock ? NexusBlock.list() : []);
      names = (await friendNames()).filter(function (u) { return hidden.indexOf(u) < 0; });
    } catch (e) { console.error('stories:', e.code || e.message); return; }
    if (rails.indexOf(rail) < 0 || !wrap.isConnected) return;
    names = [mine].concat(names.slice(0, 60));
    Object.keys(people).forEach(function (u) { if (names.indexOf(u) < 0) delete people[u]; });
    names.forEach(async function (u) {
      var p = await person(u);
      if (rails.indexOf(rail) < 0) return;
      rail.unsubs.push(col(u).orderBy('timestamp', 'desc').limit(1).onSnapshot(function (s) {
        if (s.empty) delete people[u]; else people[u] = { name: p.name, pic: p.pic, last: plain(s.docs[0]) };
        cacheSet('f_' + mine, people); paint();
      }, function (e) { console.error('stories:', e.code || e.message); }));
    });
  }
  /* ---------- wiring ---------- */
  window.addEventListener('popstate', function () { if (isOpen()) close(true); });
  (function () {
    var NO = window.NexusOverlay = window.NexusOverlay || {}, before = NO.isOpen;
    NO.isOpen = function () { return isOpen() || (typeof before === 'function' ? before.apply(NO, arguments) : false); };
  })();

  window.NexusStory = {
    profile: profileRail, feed: feedRail, open: open, close: close, add: openAdd,
    share: openShare, show: showItems, has: has, filter: filter, style: style, leave: function (box) { close(); closeAdd(); closeShare(); drop(box); }
  };
  window.nxAddStory = openAdd;
  window.addEventListener('nexus-block-change', function () {
    var box = document.querySelector('.nexus-stories-container');
    if (box && box.querySelector('.nxs-feed') && me() && window.firebase && firebase.apps.length && firebase.auth().currentUser) feedRail(box);
  });

  /* the feed mounts itself wherever .nexus-stories-container appears (the router re-renders pages) */
  function autoMount() {
    var box = document.querySelector('.nexus-stories-container');
    if (!box) return;
    if (!box.querySelector('.nxs-feed') && me() && window.firebase && firebase.apps.length && firebase.auth().currentUser) feedRail(box);
  }
  setInterval(autoMount, 800);
})();
