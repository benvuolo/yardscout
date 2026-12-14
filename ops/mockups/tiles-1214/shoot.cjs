const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [, , out, query = '', scale = '1'] = process.argv;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 760, height: 900 }, deviceScaleFactor: +scale });
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') console.log('console error:', m.text()); });
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.goto('file://' + path.join(__dirname, 'lab.html') + (query ? '?' + query : ''), { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  console.log('fonts:', await p.evaluate(() => [document.fonts.check('800 15px Inter'), document.fonts.check('20px "Saira Stencil One"')].join(',')));
  const el = await p.$('#board');
  await el.screenshot({ path: out });
  await b.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
