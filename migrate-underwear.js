// node migrate-underwear.js           -> dry run (default)
// node migrate-underwear.js --apply   -> writes changes
const admin = require('firebase-admin'), fs = require('fs');
const APPLY = process.argv.includes('--apply');
const key = process.env.GOOGLE_APPLICATION_CREDENTIALS || './serviceAccountKey.json';
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS && !fs.existsSync(key)) { console.error('No credentials: set GOOGLE_APPLICATION_CREDENTIALS or put serviceAccountKey.json here'); process.exit(1); }
admin.initializeApp({ credential: process.env.GOOGLE_APPLICATION_CREDENTIALS ? admin.credential.applicationDefault() : admin.credential.cert(require(require('path').resolve(key))) });
const db = admin.firestore(), NEW = 'Underwear & Lingerie', VARIANTS = ['Underwear', 'underwear', 'UNDERWEAR', 'Underwears', 'Underwear '];
(async () => {
  const found = new Map();
  for (const v of VARIANTS) { const s = await db.collection('products').where('category', '==', v).get(); s.forEach(d => found.set(d.id, v)); }
  console.log('Found:', found.size, 'products with an Underwear category');
  if (!found.size) return;
  if (!APPLY) { console.log('DRY RUN — nothing changed. Run again with --apply to write.'); return; }
  const ids = [...found.keys()]; let n = 0;
  for (let i = 0; i < ids.length; i += 400) {
    const b = db.batch(); ids.slice(i, i + 400).forEach(id => b.update(db.collection('products').doc(id), { category: NEW })); await b.commit(); n += Math.min(400, ids.length - i); console.log('Updated', n, '/', ids.length);
  }
  console.log('Done. Category is now:', NEW);
})().catch(e => { console.error(e.message); process.exit(1); });
