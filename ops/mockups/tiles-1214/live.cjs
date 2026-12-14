// Mockups only: restyles the no-photo tiles of the live page in this test
// browser (nothing on the site changes). Counter calls are blocked.
const { chromium } = require('playwright');
const path = require('path');
const OUT = process.argv[2];
const OPTS = (process.argv[3] || 'CDEFG').split('');
const CITIES = (process.argv[4] || 'LasVegas,Philadelphia').split(',');
const ALL = { LasVegas: [36.17, -115.14, 'Las Vegas'], Philadelphia: [39.95, -75.17, 'Philadelphia'], LosAngeles: [34.05, -118.24, 'Los Angeles'], Chicago: [41.88, -87.63, 'Chicago'], Houston: [29.76, -95.37, 'Houston'], Atlanta: [33.75, -84.39, 'Atlanta'], Jacksonville: [30.33, -81.66, 'Jacksonville'], Phoenix: [33.45, -112.07, 'Phoenix'], Boise: [43.62, -116.20, 'Boise'], Memphis: [35.15, -90.05, 'Memphis'], Hazleton: [40.958, -75.975, 'Hazleton'] };
(async () => {
  const b = await chromium.launch();
  for (const slug of CITIES) {
    const [lat, lng, label] = ALL[slug];
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.route(/\/v1\/events/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('page error:', e.message));
    await p.goto(`https://yardscout.io/#near=${lat},${lng},${encodeURIComponent(label)}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await p.waitForSelector('.card-photo', { timeout: 60000 });
    await p.waitForTimeout(5000);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^Got it$/.test(x.textContent.trim())); if (b) b.click(); });
    await p.waitForTimeout(800);
    await p.addScriptTag({ path: path.join(__dirname, 'tiles.js') });
    await p.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = MK.CSS + `
.mk .photo-illo > .illo-car, .mk .photo-illo > .illo-cap { display: none !important; }
.mk .photo-illo > .illo-badge { z-index: 3; }`;
      document.head.appendChild(st);
    });
    const stats = await p.evaluate(() => {
      const out = { tiles: 0, noColour: 0, bodies: {} };
      for (const box of document.querySelectorAll('.photo-box.photo-illo.card-photo')) {
        const art = box.closest('[data-vkey]'); const key = art && art.getAttribute('data-vkey');
        let v = null; try { v = liveInventory.find(x => vehicleKey(x) === key) || null; } catch (e) {}
        let ex = null; try { ex = v ? extrasFor(v) : null; } catch (e) {}
        const color = ex ? (ex[extraIdx.color] || '') : '';
        const car = { key, year: v ? v.year : '', make: v ? v.make : '', model: v ? v.model : '', color, paint: (box.style.getPropertyValue('--paint') || '').trim(), body: ex ? illoBody(ex) : 'car' };
        box.dataset.mk = JSON.stringify(car);
        out.tiles++; if (!car.paint) out.noColour++; out.bodies[car.body] = (out.bodies[car.body] || 0) + 1;
      }
      return out;
    });
    console.log(slug, JSON.stringify(stats));
    // Scroll so the first photo-less card sits near the top (under the sticky header).
    const top = await p.evaluate(() => {
      const box = document.querySelector('.photo-box.photo-illo.card-photo');
      const el = box ? box.closest('[data-vkey]') : document.querySelector('#live-grid');
      return el.getBoundingClientRect().top + window.scrollY - 76;
    });
    for (const opt of ['0', ...OPTS]) {
      if (opt !== '0') {
        await p.evaluate(opt => {
          document.body.classList.add('mk');
          for (const box of document.querySelectorAll('.photo-box.photo-illo.card-photo')) {
            box.querySelectorAll('.mk-layer').forEach(n => n.remove());
            const car = JSON.parse(box.dataset.mk || '{}');
            const wrap = document.createElement('div');
            wrap.className = 'mk-layer';
            wrap.style.cssText = 'position:absolute;inset:0;border-radius:inherit;overflow:hidden;z-index:1';
            wrap.innerHTML = MK.RENDER[opt](car, car.key);
            box.appendChild(wrap);
          }
        }, opt);
        await p.waitForTimeout(300);
      }
      await p.evaluate(y => window.scrollTo(0, Math.max(0, y - 8)), top);
      await p.waitForTimeout(300);
      await p.screenshot({ path: `${OUT}/live_${slug}_${opt}.png` });
    }
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
