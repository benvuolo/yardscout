// Prototype only (nothing deployed): photo-less tiles become a slim paint band
// + the VIN-decoded engine/transmission line, injected into the live page.
// Usage: node alt_a.cjs <outdir> <city> <theme> <w> <h> <dsf> <mode: now|alt> [scrollTiles]
const { chromium } = require('playwright');
const [OUT, CITY, THEME, W, H, DSF, MODE, SKIP] = process.argv.slice(2);
const ALL = { SLC: [40.76, -111.89, 'Salt Lake City'], Phoenix: [33.45, -112.07, 'Phoenix'], Hazleton: [40.958, -75.975, 'Hazleton'], Jacksonville: [30.33, -81.66, 'Jacksonville'] };
const CSS2 = `
.car-tile.np { position: relative; border-top: 3px solid var(--np-paint, transparent); }
.car-tile.np .tile-media { position: static; height: 0; flex: 0 0 0px; overflow: visible; }
.car-tile.np .card-photo { display: none !important; }
.car-tile.np .nb-svg, .car-tile.np .nb-lid, .car-tile.np .nb-note { display: none !important; }
.car-tile.np .nb { inset: 0; }
.car-tile.np .tile-open { flex: 1 1 auto; padding-top: var(--s3); }
.car-tile.np .tile-when { margin-top: auto; padding-top: 4px; }
.car-tile.np .tile-btn { top: auto; bottom: 2px; color: var(--text-dim); width: 38px; min-width: 38px; height: 38px; min-height: 38px; }
.car-tile.np .tile-btn::before { background: transparent; box-shadow: none; inset: 3px; }
.car-tile.np .tile-btn:hover::before { background: var(--surface2); }
.car-tile.np .tile-share { left: auto; right: 36px; }
.car-tile.np .tile-save { right: 2px; }
.car-tile.np .tile-save.saved { color: var(--brand); }
.car-tile.np .tile-when { padding-right: 72px; }
.tile-spec { font-size: var(--t-xs); line-height: 1.35; color: var(--text-dim); }
.tile-spec .dot { display: inline-block; width: 0.7em; height: 0.7em; border-radius: 50%; background: var(--np-paint); box-shadow: inset 0 0 0 1px rgba(0,0,0,0.25); vertical-align: -0.05em; margin-right: 4px; }
@media (min-width: 560px) { .tile-spec { font-size: var(--t-sm); } }
`;
const CSS3 = `
.car-tile.np .tile-media { flex: 0 0 44px; display: flex; }
.car-tile.np .card-photo { aspect-ratio: auto !important; min-height: 44px; height: auto; flex: 1 1 auto; background: var(--np-band) !important; }
.car-tile.np .tile-when { margin-top: auto; padding-top: 2px; }
.car-tile.np .card-photo > * { display: none !important; }
.tile-spec { font-size: var(--t-xs); line-height: 1.35; color: var(--text-dim); }
@media (min-width: 560px) { .tile-spec { font-size: var(--t-sm); } }
`;
const CSS = `
.car-tile.np .tile-media { flex: 1 0 48px; display: flex; }
.car-tile.np .card-photo { aspect-ratio: auto !important; height: auto; min-height: 48px; flex: 1 1 auto; }
.car-tile.np .nb-svg, .car-tile.np .nb-lid, .car-tile.np .nb-note { display: none !important; }
.car-tile.np .nb { inset: 0; }
.car-tile.np .tile-open { flex: 0 0 auto; }
.car-tile.np .np-tag { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3; white-space: nowrap;
  font: 700 11px/1 var(--font-ui); letter-spacing: 0.06em; text-transform: uppercase; color: rgba(255,255,255,0.86); text-shadow: 0 1px 1px rgba(0,0,0,0.35); pointer-events: none; }
.car-tile.np .np-tag.dk { color: rgba(20,18,14,0.72); text-shadow: 0 1px 0 rgba(255,255,255,0.5); }
.tile-spec { font-size: var(--t-xs); line-height: 1.35; color: var(--text-dim); }
@media (min-width: 560px) { .tile-spec { font-size: var(--t-sm); } }
`;
const ALT3 = () => {
      let spec = 0, n = 0, painted = 0;
      const byKey = new Map(); for (const v of liveInventory) byKey.set(vehicleKey(v), v);
      for (const t of document.querySelectorAll('#live-grid .car-tile')) {
        if (!t.querySelector('.photo-illo') || t.classList.contains('np')) continue;
        n++; t.classList.add('np');
        const v = byKey.get(t.dataset.vkey), ex = v ? extrasFor(v) : null;
        const nb = t.querySelector('.nb'), paint = nb && nb.style.getPropertyValue('--paint');
        if (paint) painted++;
        t.style.setProperty('--np-band', paint ? `linear-gradient(180deg, rgba(255,255,255,0.16), rgba(0,0,0,0.10)), ${paint}` : 'var(--surface2)');
        const color = ex && ex[extraIdx.color] ? ex[extraIdx.color] : '';
        const parts = [color, ...(ex ? [ex[extraIdx.engine], ex[extraIdx.trans]] : [])].filter(Boolean);
        if (parts.length) {
          spec++;
          const s = document.createElement('span'); s.className = 'tile-spec'; s.textContent = parts.join(' · ');
          t.querySelector('.tile-where').after(s);
        }
      }
      return { n, spec, painted, tiles: document.querySelectorAll('#live-grid .car-tile').length };
    };
(async () => {
  const [lat, lng, label] = ALL[CITY];
  const b = await chromium.launch();
  const mobile = +W < 600;
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DSF, isMobile: mobile, hasTouch: mobile, colorScheme: THEME });
  await ctx.route(/\/v1\/events/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.goto(`https://yardscout.io/#near=${lat},${lng},${encodeURIComponent(label)}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForSelector('.card-photo', { timeout: 60000 });
  await p.waitForTimeout(6000);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^Got it$/.test(x.textContent.trim())); if (b) b.click(); });
  if (SKIP && !/^\d+$/.test(SKIP)) {
    for (let i = 0; i < 25; i++) {
      const found = await p.evaluate((w) => [...document.querySelectorAll('#live-grid .car-tile .tile-where')].filter(x => x.textContent.includes(w)).length, SKIP);
      if (found >= 12) break;
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await p.waitForTimeout(900);
      await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^(Show|Load) more/i.test(x.textContent.trim())); if (b) b.click(); });
      await p.waitForTimeout(600);
    }
  }
  if (MODE === 'alt2') {
    await p.addStyleTag({ content: CSS2 });
    const r = await p.evaluate(() => {
      let spec = 0, n = 0;
      const byKey = new Map(); for (const v of liveInventory) byKey.set(vehicleKey(v), v);
      for (const t of document.querySelectorAll('#live-grid .car-tile')) {
        if (!t.querySelector('.photo-illo')) continue;
        n++; t.classList.add('np');
        const v = byKey.get(t.dataset.vkey), ex = v ? extrasFor(v) : null;
        const nb = t.querySelector('.nb'), paint = nb && nb.style.getPropertyValue('--paint');
        if (paint) t.style.setProperty('--np-paint', paint);
        const color = ex && ex[extraIdx.color] ? ex[extraIdx.color] : '';
        const parts = ex ? [ex[extraIdx.engine], ex[extraIdx.trans]].filter(Boolean) : [];
        if (color || parts.length) {
          spec++;
          const s = document.createElement('span'); s.className = 'tile-spec';
          s.innerHTML = (color ? `<span class="dot"></span>${color}` : '') + (color && parts.length ? ' · ' : '') + parts.join(' · ');
          t.querySelector('.tile-where').after(s);
        }
      }
      return { n, spec };
    });
    console.log(CITY, THEME, W, JSON.stringify(r));
  }
  if (MODE === 'alt3') {
    await p.addStyleTag({ content: CSS3 });
    const r = await p.evaluate(ALT3);
    console.log(CITY, THEME, W, JSON.stringify(r));
  }
  if (MODE === 'alt') {
    await p.addStyleTag({ content: CSS });
    const r = await p.evaluate(() => {
      let spec = 0, n = 0;
      const byKey = new Map(); for (const v of liveInventory) byKey.set(vehicleKey(v), v);
      for (const t of document.querySelectorAll('#live-grid .car-tile')) {
        if (!t.querySelector('.photo-illo')) continue;
        n++; t.classList.add('np');
        const v = byKey.get(t.dataset.vkey), ex = v ? extrasFor(v) : null;
        const nb = t.querySelector('.nb');
        const color = ex && ex[1] ? ex[1] : '';
        const tag = document.createElement('span');
        tag.className = 'np-tag' + (nb && nb.classList.contains('nb-light') ? ' dk' : nb && nb.classList.contains('nb-steel') ? ' dk' : '');
        tag.textContent = color ? `${color} · no photo` : 'No photo listed';
        t.querySelector('.tile-media').appendChild(tag);
        const parts = ex ? [ex[2], (ex[3] || '').replace(/^(\d+)-spd /, '$1-spd ')].filter(Boolean) : [];
        if (parts.length) {
          spec++;
          const s = document.createElement('span'); s.className = 'tile-spec'; s.textContent = parts.join(' · ');
          t.querySelector('.tile-where').after(s);
        }
      }
      return { n, spec, hasEx: typeof vehicleExtras !== 'undefined' && !!vehicleExtras };
    });
    console.log(CITY, THEME, W, JSON.stringify(r));
  }
  await p.waitForTimeout(500);
  const top = await p.evaluate((skip) => {
    const all = [...document.querySelectorAll('#live-grid .car-tile')];
    const t = /^\d+$/.test(skip || '0') ? all[+skip || 0] : all.find(x => x.querySelector('.tile-where').textContent.includes(skip));
    return t ? t.getBoundingClientRect().top + window.scrollY - 90 : 0;
  }, SKIP || 0);
  await p.evaluate(y => window.scrollTo(0, Math.max(0, y)), top);
  await p.waitForTimeout(900);
  if (MODE === 'alt3') { await p.evaluate(ALT3); await p.evaluate(y => window.scrollTo(0, Math.max(0, y)), top); await p.waitForTimeout(500); }
  await p.screenshot({ path: `${OUT}/${CITY}_${THEME}_${W}_${MODE}.png` });
  await b.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
