/* The pictures of yardscout.io/fits/facelift, drawn from the counts in
 * backend/site-proxy/src/facelift_study.js.
 *
 *   node tools/facelift_card.mjs            writes docs/og-facelift.png (1200 x 630, link previews)
 *   node tools/facelift_card.mjs post.png   writes the tall one for a post (2160 x 2700)
 *
 * After a new count: run it, raise ?v= of the picture in renderFaceliftPage
 * (backend/site-proxy/src/share.js), commit both. Needs Playwright. */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { FACELIFTS: S } = await import(pathToFileURL(path.join(root, 'backend/site-proxy/src/facelift_study.js')));
const post = process.argv[2];
const MARK = '<svg viewBox="4 29 122 72"><g fill="#1C1C1A"><circle cx="40" cy="65" r="36"/><circle cx="90" cy="65" r="36"/></g><g fill="#1095AF"><circle cx="40" cy="65" r="32"/><circle cx="90" cy="65" r="32"/></g><g transform="translate(65 64) scale(0.88) translate(-66.5 -63)"><path d="M16 76 V62 Q16 59 19 59 H35 L46 44.5 Q47 43.5 49 43.5 H79 Q81 43.5 82 44.5 L92 58 L110 60 Q114 60.5 114 63 V76 Q114 79 111 79 H106 A10 10 0 0 0 86 79 H44 A10 10 0 0 0 24 79 H19 Q16 79 16 76 Z" fill="#1C1C1A"/><path d="M49 46.8 H78.3 L88 57.4 H46.6 L44 54.2 Z" fill="#1095AF"/><rect x="63" y="46" width="2.6" height="12" fill="#1C1C1A"/><g fill="#1C1C1A"><circle cx="34" cy="80" r="8"/><circle cx="96" cy="80" r="8"/></g><g fill="#1095AF"><circle cx="34" cy="80" r="3.2"/><circle cx="96" cy="80" r="3.2"/></g></g></svg>';
const rows = S.parts.map(([name, changed, both, total]) => ({ name, n: [total - changed - both, both, changed], same: Math.round((100 * (total - changed - both)) / total) }));
const row = (r) => `<div class="r"><b>${r.name}</b><div class="bar">${['same', 'both', 'new'].map((k, i) => (r.n[i] ? `<i class="${k}" style="flex:${r.n[i]}"></i>` : '')).join('')}</div><span>${r.same}%</span></div>`;
const key = '<div class="key"><span><i class="same"></i>Same part number</span><span><i class="both"></i>Old and new both listed</span><span><i class="new"></i>New number only</span></div>';
const [W, H, scale] = post ? [1080, 1350, 2] : [1200, 630, 1];
const html = `<!doctype html><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;700;800&family=Saira+Stencil+One&display=block" rel="stylesheet"><style>
*{box-sizing:border-box;margin:0}
body{width:${W}px;height:${H}px;background:#F4F2EC;color:#1C1C1A;font-family:Inter,sans-serif;font-weight:500;display:flex;flex-direction:column;padding:${post ? '64px 64px 52px' : '40px 56px 32px'}}
h1{text-wrap:balance;font-size:${post ? 60 : 44}px;font-weight:800;letter-spacing:-.025em;line-height:1.1}
.sub{color:#5E5B54;font-size:${post ? 28 : 22}px;line-height:1.4;margin-top:${post ? 18 : 8}px}
.key{display:flex;flex-wrap:wrap;gap:8px ${post ? 32 : 28}px;font-size:${post ? 24 : 19}px;color:#5E5B54;margin:${post ? '36px 0 26px' : '16px 0 10px'}}
.key span{display:flex;align-items:center;gap:10px}.key i{width:${post ? 20 : 16}px;height:${post ? 20 : 16}px;border-radius:3px}
.rows{flex:1;display:flex;flex-direction:column;justify-content:space-between}
.r{display:flex;align-items:center;gap:${post ? 22 : 20}px;font-size:${post ? 30 : 23}px;line-height:1.2}
.r b{width:${post ? 212 : 160}px;font-weight:700;letter-spacing:-.01em;white-space:nowrap}.r span{width:${post ? 78 : 60}px;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
.bar{flex:1;display:flex;gap:3px;height:24px}.bar i:last-child{border-radius:0 5px 5px 0}
.same{background:#0B6477}.both{background:#74A8B3}.new{background:#D9D5C9}
.foot{display:flex;align-items:center;justify-content:space-between;gap:30px;margin-top:${post ? 38 : 18}px;color:#5E5B54;font-size:${post ? 21 : 18}px;line-height:1.4}
.wm{display:flex;align-items:center;gap:12px;color:#1C1C1A;font-family:'Saira Stencil One';font-size:${post ? 34 : 28}px;white-space:nowrap}.wm svg{height:${post ? 40 : 32}px}
</style><h1>Does the part change at a facelift?</h1>
<p class="sub">${post ? `How often a body panel keeps its part number when a car gets its <nobr>mid-cycle</nobr> refresh. ${S.facelifts} facelifts, ${S.makes} makes, ${S.years.join(' to ')}.` : `How often a body panel keeps its part number: ${S.facelifts} facelifts of ${S.makes} makes compared`}</p>
${key}<div class="rows">${rows.map(row).join('')}</div>
<div class="foot"><div>${post ? 'Facelift = new headlights and tail lights on the same body. Part numbers from the carmakers\u2019 catalogs; each panel only where both sides are listed (83 to 235 facelifts).' : 'yardscout.io/fits/facelift'}</div><div class="wm">${MARK}YARDSCOUT${post ? '.IO' : ''}</div></div>`
  .replace('(83 to 235 facelifts)', `(${Math.min(...S.parts.map((p) => p[3]))} to ${Math.max(...S.parts.map((p) => p[3]))} facelifts)`);
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: scale });
await pg.setContent(html, { waitUntil: 'networkidle' });
await pg.evaluate(() => document.fonts.ready);
const bad = await pg.evaluate(() => ({ over: document.documentElement.scrollHeight - innerHeight, font: document.fonts.check('700 20px Inter') && document.fonts.check('20px "Saira Stencil One"'),
  cut: [...document.querySelectorAll('b,h1,.foot>*')].filter((e) => e.scrollWidth > e.clientWidth + 1).length }));
const out = post ? path.resolve(post) : path.join(root, 'docs/og-facelift.png');
await pg.screenshot({ path: out });
await b.close();
console.log(out, JSON.stringify(bad));
if (bad.over > 0 || bad.cut || !bad.font) process.exit(1);
