/* The edge keeps the "which scan is current" files 30 s (2026-12-01, the Orem
 * 4Runner alert) and the page itself too, so that after a deploy it is renewed
 * before its script (2026-12-28); everything else 300 s. Run from backend/site-proxy/:
 *   node test/edge_ttl_unit.mjs */
import worker, { edgeCacheTtl } from '../src/index.js';

let failures = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); if (!ok) failures++; };

check('the shard manifest: 30 s', edgeCacheTtl('/data/inv/manifest.json') === 30);
check('the full file\'s meta: 30 s', edgeCacheTtl('/data/inventory_meta.json') === 30);
for (const p of ['/data/inv/shard-06.json', '/data/inv/keys-03.json', '/data/inventory_live.json', '/data/inv/manifest.json.bak', '/app.js', '/styles.css', '/sw.js', '/x/data/inv/manifest.json', '/data/x.html'])
  check(`${p}: 300 s`, edgeCacheTtl(p) === 300, String(edgeCacheTtl(p)));

for (const p of ['/', '/index.html', '/privacy.html']) check(`the page ${p}: 30 s, less than its script`, edgeCacheTtl(p) === 30, String(edgeCacheTtl(p)));

// Through the Worker: the upstream fetch carries that TTL (fetch stubbed).
const seen = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => { seen.push([String(url), init && init.cf && init.cf.cacheTtl]); return new Response('{}', { headers: { 'content-type': 'application/json' } }); };
try {
  for (const p of ['/data/inv/manifest.json?scan=2026-12-01T14%3A35%3A00Z&t=1', '/data/inv/shard-06.json?v=2026-12-01T14%3A35%3A00Z', '/index.html']) {
    await worker.fetch(new Request('https://yardscout.io' + p), {}, { waitUntil() {} });
  }
} finally { globalThis.fetch = realFetch; }
check('upstream fetches: manifest 30, shard 300, page 30', JSON.stringify(seen.map(s => s[1])) === '[30,300,30]', JSON.stringify(seen));
check('the query string reaches GitHub Pages (a busted manifest is a new cache key)', seen[0][0].endsWith('/data/inv/manifest.json?scan=2026-12-01T14%3A35%3A00Z&t=1'), seen[0][0]);

console.log(failures ? `${failures} FAILURE(S)` : 'ALL PASS');
process.exit(failures ? 1 : 0);
