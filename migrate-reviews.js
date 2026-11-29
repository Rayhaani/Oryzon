/* migrate-reviews.js — copies OLD store reviews (vendors/{seller}/reviews/{buyer}) into the NEW system (reviews + sellerStats).
   Run:  node migrate-reviews.js          (dry run — only prints)
         node migrate-reviews.js --apply  (writes)
   Needs GOOGLE_APPLICATION_CREDENTIALS or ./serviceAccountKey.json */
const admin = require('firebase-admin');
let cred; try { cred = admin.credential.applicationDefault(); } catch (e) { cred = admin.credential.cert(require('./serviceAccountKey.json')); }
admin.initializeApp({ credential: cred });
const db = admin.firestore(), APPLY = process.argv.includes('--apply');
const lc = s => String(s || '').toLowerCase().trim(), rid = (a, b) => (lc(a) + '__' + lc(b)).replace(/[\/\s]/g, '_');
(async () => {
    const vs = await db.collection('vendors').get(); let n = 0, skipped = 0; const touched = new Set();
    for (const v of vs.docs) {
        const seller = lc(v.id), rs = await v.ref.collection('reviews').get();
        for (const r of rs.docs) {
            const x = r.data(), reviewer = lc(x.customerUsername || x.userName || r.id), stars = Math.round(Number(x.rating || x.stars));
            if (!reviewer || reviewer === seller || !(stars >= 1 && stars <= 5)) { skipped++; continue; }
            const t = x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : (Date.now());
            const doc = { seller, reviewer, reviewerUid: '', stars, text: String(x.text || x.comment || '').slice(0, 500), productId: String(x.productId || ''), createdAt: t, updatedAt: t, removed: false, migrated: true };
            n++; touched.add(seller);
            if (APPLY) { const ref = db.collection('reviews').doc(rid(reviewer, seller)); if (!(await ref.get()).exists) await ref.set(doc); }
        }
    }
    console.log((APPLY ? 'copied ' : 'would copy ') + n + ' reviews, skipped ' + skipped + ', sellers: ' + touched.size);
    if (APPLY) for (const seller of touched) {
        const s = await db.collection('reviews').where('seller', '==', seller).get(), live = s.docs.map(d => d.data()).filter(r => !r.removed);
        const sum = live.reduce((a, r) => a + r.stars, 0), count = live.length;
        await db.collection('sellerStats').doc(seller).set({ count, sum, avg: count ? Math.round(sum / count * 10) / 10 : 0, updatedAt: Date.now() });
    }
    if (!APPLY) console.log('dry run — add --apply to write');
})().catch(e => { console.error(e.message); process.exit(1); });
