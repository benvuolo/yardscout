/* Unit test: pages an assistant reads and quotes (seo/assistant-pages,
 * 2026-12-17; ops/seo.md "ChatGPT reads us far more than it sends us").
 *   - the yard's own day: yardToday / yardDays / setOutWords ("Coming <day>"
 *     for a car the yard dates after its local today)
 *   - car, yard, /landed and /landed/<make> pages: plain quotable facts
 *     near the top, exact dates only, and an "In the app" reason to click
 *   - car page: the alert button is a #watch= for that year, make and model
 *   - a car dated after the yard's today: "Coming", no New badge, no day
 *     count; a yard page lists such cars apart and leaves them out of its
 *     set-out count
 *   - utm_source=chatgpt only when document.referrer is chatgpt.com, in the
 *     browser: the server HTML is the same whatever the Referer header
 *   - JSON-LD names are text the page shows
 * Fetch stubbed; nothing leaves the machine.
 * Run: node test/assistant_pages_unit.mjs   (from backend/site-proxy/) */
import vm from 'node:vm';
import worker from '../src/index.js';
import { yardToday, yardDays, setOutWords, stayLine } from '../src/share.js';
import { assistantSource, assistantRefScript } from '../src/assistant_ref.js';

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); if (ok) passes++; else failures++; };
const J = JSON.stringify;

/* ---- the yard's own day ---- */
const EVENING = new Date('2026-12-17T05:20:00Z');   // 9:20 PM Dec 16 in California, 12:20 AM Dec 17 in Indiana
check('yardToday: California is still Dec 16', yardToday('CA', EVENING) === '2026-12-16', yardToday('CA', EVENING));
check('yardToday: Indiana is already Dec 17', yardToday('IN', EVENING) === '2026-12-17', yardToday('IN', EVENING));
check('yardToday: unknown state falls back to UTC', yardToday('', EVENING) === '2026-12-17' && yardToday('ZZ', EVENING) === '2026-12-17');
check('yardToday: a Canadian province', yardToday('BC', EVENING) === '2026-12-16');
check('yardDays: Dec 17 car in California is coming (-1); in Indiana set out today (0)', yardDays('2026-12-17', 'CA', EVENING) === -1 && yardDays('2026-12-17', 'IN', EVENING) === 0);
check('yardDays: no date → null', yardDays('', 'CA', EVENING) === null && yardDays(null, 'CA', EVENING) === null);
check('yardDays: across a month end', yardDays('2026-11-30', 'TX', new Date('2026-12-02T18:00:00Z')) === 2);
check('setOutWords: "Coming Dec 17, 2026" ahead of the yard\'s day', setOutWords('2026-12-17', 'CA', EVENING) === 'Coming Dec 17, 2026', setOutWords('2026-12-17', 'CA', EVENING));
check('setOutWords: "Set out Dec 17, 2026" on the day', setOutWords('2026-12-17', 'IN', EVENING) === 'Set out Dec 17, 2026');
check('setOutWords: no date → ""', setOutWords('', 'CA', EVENING) === '');
check('stayLine: an average, never "within"', stayLine(86, 'yard') === 'Cars at this yard stay about 86 days on average before they leave.' && /this chain/.test(stayLine(40, 'chain')) && /yards we track/.test(stayLine(50, 'all')) && stayLine(0, 'yard') === '' && stayLine(null, 'yard') === '');

/* ---- fixtures: dates by each yard's own day, so the test holds at any hour ---- */
const SCAN = '2026-12-17T04:57:49Z';
const TODAY_IN = yardToday('IN'), TODAY_CA = yardToday('CA');
const dayOff = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const fmt = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const YF = ['location', 'city', 'state', 'lat', 'lng', 'avgLifespanDays', 'lifespanBasis', 'listChangedAt', 'listState', 'listReadAt', 'listFlushAt'];
const YARDS = [
  ['Pick Your Part - South Bend', 'South Bend', 'IN', 41.6, -86.2, 86, 'yard', SCAN, '', null, null],
  ['Pick-n-Pull - Fresno', 'Fresno', 'CA', 36.7, -119.8, 40, 'chain', SCAN, '', '2026-12-16T20:58:01Z', null],
];
const car = (id, vin, year, make, model, row, d, yi) => [id, vin, year, make, model, row, d, yi, -1, 0, 0];
const SHARDS = {
  0: [car(1, '1J4FY29S2SP208114', 1995, 'Jeep', 'Wrangler', 'Ford-36', dayOff(TODAY_IN, -1), 0),
    car(2, '1FTRF12W09K000002', 2009, 'Ford', 'F-150', '3', dayOff(TODAY_IN, -2), 0),
    car(3, '1FTRF12W09K000003', 2010, 'Ford', 'Focus', '4', dayOff(TODAY_IN, -9), 0),
    car(4, '1G1ZT53826F000004', 2006, 'Chevrolet', 'Malibu', '5', dayOff(TODAY_IN, -30), 0)],
  1: [car(5, '5N1AN08W08C000005', 2008, 'Nissan', 'Xterra', '25', dayOff(TODAY_CA, 1), 1),
    car(6, '5N1AN08W08C000006', 2007, 'Nissan', 'Xterra', '26', TODAY_CA, 1),
    car(7, '1HGFB2F50CL000007', 2012, 'Honda', 'Civic', '12', dayOff(TODAY_CA, -3), 1)],
};
const LANDED = { scrapedAt: SCAN, days: 7,
  yards: [['Pick Your Part - South Bend', 'South Bend', 'IN', 4, 2], ['Pick-n-Pull - Fresno', 'Fresno', 'CA', 3, 3]],
  makes: {
    Jeep: { total: 40, recentCount: 1, recent: [[1995, 'Jeep', 'Wrangler', 'Ford-36', dayOff(TODAY_IN, -1), '1J4FY29S2SP208114', 0]] },
    Nissan: { total: 30, recentCount: 2, recent: [[2008, 'Nissan', 'Xterra', '25', dayOff(TODAY_CA, 1), '5N1AN08W08C000005', 1], [2007, 'Nissan', 'Xterra', '26', TODAY_CA, '5N1AN08W08C000006', 1]] },
    Ford: { total: 25, recentCount: 1, recent: [[2009, 'Ford', 'F-150', '3', dayOff(TODAY_IN, -2), '1FTRF12W09K000002', 0]] },
    Honda: { total: 22, recentCount: 1, recent: [[2012, 'Honda', 'Civic', '12', dayOff(TODAY_CA, -3), '1HGFB2F50CL000007', 1]] },
  } };
globalThis.fetch = async (u) => {
  u = String(u);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  if (u.endsWith('/v1/yards')) return json({ scrapedAt: SCAN, yardFields: YF, yards: YARDS, counts: { yards: 2, vehicles: 7 } });
  const sh = u.match(/\/v1\/inventory\/shard\/(\d+)$/);
  if (sh) return json({ vehicles: SHARDS[sh[1]] || [], vpic: {} });
  const m = u.match(/\/v1\/vehicles\/([^/]+)$/);
  if (m) {
    for (const rows of Object.values(SHARDS)) {
      const row = rows.find((r) => r[1] === m[1]);
      if (row) {
        const [id, vin, year, make, model, rowNo, dateAdded, yi] = row; const y = YARDS[yi];
        return json({ scrapedAt: SCAN, tier: 'free', vehicle: { id, vin, year, make, model, row: rowNo, dateAdded, yard: yi }, vpic: yi === 0 ? ['SE', 'usable', '', '4WD/4-Wheel Drive/4x4'] : null, yard: { id: yi, location: y[0], city: y[1], state: y[2] } });
      }
    }
    return json({ error: 'not_found' }, 404);
  }
  if (u.endsWith('/data/landed.json')) return json(LANDED);
  return new Response('offline', { status: 404 });
};
let n = 0;
const get = async (path, headers = {}) => {
  // A fresh query string per call: the pages keep the directory in memory.
  const r = await worker.fetch(new Request(`https://yardscout.io${path}?t=${++n}`, { headers }), {});
  return { status: r.status, html: await r.text() };
};
/* The page as text, the way an assistant's HTML-to-text step sees it:
 * no head, no scripts, tags dropped, entities decoded. */
const text = (html) => html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&middot;/g, '·').replace(/\s+/g, ' ').trim();
const facts = (html) => text((html.match(/<p class="share-sub" id="facts">[\s\S]*?<\/p>/) || [''])[0]);
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const cta = (html) => [...html.matchAll(/<div class="cta">[\s\S]*?<\/div>/g)].map((m) => m[0]).join('\n');
const ldNamesShown = (html) => ld(html).flatMap((o) => (o.itemListElement || []).map((e) => e.name)).every((nm) => text(html).includes(nm));

/* ---- car page ---- */
let r = await get('/car/1J4FY29S2SP208114');
const setOut = fmt(dayOff(TODAY_IN, -1));
check('car: 200', r.status === 200, r.status);
check('car: quotable facts right under the h1, exact dates',
  facts(r.html) === `1995 Jeep Wrangler (SE, 4WD) at LKQ Pick Your Part South Bend in South Bend, IN, row Ford-36. The yard set it out on ${setOut}. Cars at this yard stay about 86 days on average before they leave. Inventory as of Dec 17, 2026, 4:57 AM UTC, from the yard's own published list.`, facts(r.html));
check('car: facts come before the car card', r.html.indexOf('id="facts"') > r.html.indexOf('<h1') && r.html.indexOf('id="facts"') < r.html.indexOf('match-card'));
check('car: no relative date in the facts', !/\b(ago|yesterday|today)\b/i.test(facts(r.html)), facts(r.html));
check('car: "In the app" says what only the app does', text(r.html).includes('In the app YardScout reads every tracked yard\'s published list every 4 hours. Set an alert and it tells you when another 1995 Jeep Wrangler is set out at a yard near you.'), text(r.html).slice(0, 1200));
check('car: the alert button leads and opens the watch for that year, make and model',
  cta(r.html).includes('<a class="btn btn-primary" href="https://yardscout.io/?utm_source=page&amp;utm_medium=car&amp;utm_campaign=jeep-wrangler#watch=Jeep|Wrangler|1995" rel="nofollow">Get an alert when another 1995 Jeep Wrangler lands near you</a>'), cta(r.html));
check('car: "Open in YardScout" kept, with its app path', cta(r.html).includes('#car=1J4FY29S2SP208114" rel="nofollow" data-app-path="/car/1J4FY29S2SP208114">Open in YardScout</a>'), cta(r.html));
check('car: set out yesterday by the yard\'s day → New, "Set out", day 2', r.html.includes('badge-new') && r.html.includes(`Set out ${setOut}`) && r.html.includes('Day 2 on the lot'));
check('car: JSON-LD breadcrumb names are all on the page', ldNamesShown(r.html), J(ld(r.html)));
check('car: no Vehicle/Product/Offer JSON-LD', ld(r.html).every((o) => ['BreadcrumbList', 'ItemList'].includes(o['@type'])));

r = await get('/car/5N1AN08W08C000005');
const coming = fmt(dayOff(TODAY_CA, 1));
check('car dated after the yard\'s today: "Coming <day> · not on the lot yet"', r.html.includes(`Coming ${coming} &middot; not on the lot yet`), (r.html.match(/car-meta">[^<]*/) || [''])[0]);
check('car coming: facts say so with the exact day', facts(r.html).includes(`The yard lists it as coming ${coming}: it is not on the lot yet.`) && facts(r.html).includes('Cars at this chain\'s yards stay about 40 days on average'), facts(r.html));
check('car coming: no New badge, no day count, no countdown', !r.html.includes('badge-new') && !/Day \d+ on the lot/.test(r.html) && !/days left/.test(r.html));
check('car coming: the clock line explains it, without the typical-stay footnote', text(r.html).includes(`Listed as coming ${coming}. The yard lists some cars the evening before it sets them out, so this one is not on the lot yet.`) && !r.html.includes('an estimate, not a schedule'));
check('car coming: meta description says "coming", not "set out"', /· coming [A-Z][a-z]{2} \d/.test((r.html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || ''), (r.html.match(/<meta name="description" content="([^"]*)"/) || [])[1]);

/* ---- yard pages ---- */
r = await get('/yard/pick-your-part-south-bend');
check('yard: quotable facts: count, the week\'s dates, top makes, stay, list read',
  facts(r.html) === `4 cars are on the lot at LKQ Pick Your Part South Bend in South Bend, IN. 2 were set out from ${fmt(dayOff(TODAY_IN, -7))} to ${fmt(TODAY_IN)}. Most common makes: Ford 2, Chevrolet 1, Jeep 1. Cars at this yard stay about 86 days on average before they leave. We last read the yard's own list on Dec 17, 2026, 4:57 AM UTC.`, facts(r.html));
check('yard: "In the app" with the alert first', text(r.html).includes('In the app The full list of 4 cars here, with search and filters, is in YardScout. It reads this yard\'s list every 4 hours and can alert you when a car you want is set out here or at another yard near you.')
  && cta(r.html).includes('<a class="btn btn-primary" href="https://yardscout.io/?utm_source=page&amp;utm_medium=yard&amp;utm_campaign=pick-your-part-south-bend#tab=alerts" rel="nofollow">Get an alert when a car you want lands here</a>'), cta(r.html));
check('yard: no "Coming" block when nothing is dated ahead', !r.html.includes('Coming: listed ahead'));
check('yard: JSON-LD breadcrumb names are all on the page', ldNamesShown(r.html), J(ld(r.html)));

r = await get('/yard/pick-n-pull-fresno');
check('yard: a car dated after the yard\'s today is left out of the set-out count', /New this week<\/span><span class="value accent">2</.test(r.html) && facts(r.html).includes(`2 were set out from ${fmt(dayOff(TODAY_CA, -7))} to ${fmt(TODAY_CA)}, and 1 more car is listed as coming ${coming}.`), facts(r.html));
check('yard: listed apart as "Coming <day>"', r.html.includes('Coming: listed ahead of the yard&#39;s day <span>· 1</span>') || r.html.includes("Coming: listed ahead of the yard's day <span>· 1</span>"), (r.html.match(/Coming:[^<]*<span>[^<]*/) || [''])[0]);
check('yard: the coming car\'s line says "Coming <day>"', /Row 25<br>Coming [A-Z][a-z]{2} \d{1,2}, \d{4}</.test(r.html));
check('yard: the list read time is listReadAt when the last scan could not read it', facts(r.html).endsWith('We last read the yard\'s own list on Dec 16, 2026, 8:58 PM UTC.'), facts(r.html));

/* ---- /landed and /landed/<make> ---- */
r = await get('/landed');
check('/landed: quotable count, dates, busiest makes, scan time', facts(r.html) === '5 cars at 2 self-service junkyards we track carry a set-out date of Dec 10, 2026 or later on the yards\' own lists (the 7 days to Dec 17, 2026). Most by make: Nissan 2, Ford 1, Honda 1. As of Dec 17, 2026, 4:57 AM UTC.', facts(r.html));
check('/landed: "In the app" and an alert button first', text(r.html).includes('In the app YardScout reads every tracked yard\'s published list every 4 hours.') && /<a class="btn btn-primary" href="[^"]*#tab=alerts" rel="nofollow">Get an alert when the car you want lands near you<\/a>/.test(cta(r.html)), cta(r.html));
r = await get('/landed/nissan');
check('/landed/<make>: quotable count, dates, lots, scan time', facts(r.html) === '2 Nissan cars at self-service junkyards we track carry a set-out date of Dec 10, 2026 or later on the yards\' own lists (the 7 days to Dec 17, 2026). 30 are on the lots now. As of Dec 17, 2026, 4:57 AM UTC.', facts(r.html));
check('/landed/<make>: a row dated after its yard\'s today reads "Coming <day>"', r.html.includes(`Row 25<br>Coming ${coming}</span>`) && r.html.includes(`Row 26<br>${fmt(TODAY_CA)}</span>`), (r.html.match(/Row 25<br>[^<]*/) || [''])[0]);
check('/landed/<make>: the alert opens a watch for the make', cta(r.html).includes('#watch=Nissan" rel="nofollow">Get an alert when the Nissan you want lands near you</a>'), cta(r.html));
check('/landed/<make>: kicker shows the breadcrumb\'s names; JSON-LD names all on the page', text(r.html).includes('What landed this week · Nissan') && ldNamesShown(r.html), J(ld(r.html)));

/* ---- utm_source=chatgpt: by the browser's referrer only ---- */
check('assistantSource: chatgpt.com and its subdomains', assistantSource('', 'https://chatgpt.com/') === 'chatgpt' && assistantSource('', 'https://www.chatgpt.com/c/abc') === 'chatgpt');
check('assistantSource: anything else is ""', ['', 'https://www.google.com/', 'https://notchatgpt.com/', 'https://chatgpt.com.evil.example/', 'not a url'].every((ref) => assistantSource('', ref) === ''));
check('assistantSource: an explicit ?s=<word> wins (landed_count.js)', assistantSource('?s=reddit', 'https://chatgpt.com/') === '');
const runRef = (html, { referrer = '', search = '' } = {}) => {
  const links = [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => ({ href: m[1].replace(/&amp;/g, '&') }));
  const doc = { referrer, querySelectorAll: (sel) => (sel === 'a[href*="utm_source=page"]' ? links.filter((a) => a.href.includes('utm_source=page')) : []) };
  links.forEach((a) => { a.getAttribute = () => a.href; a.setAttribute = (k, v) => { a.href = v; }; });
  const script = (html.match(/<script>\(function\(\)\{try\{var __name=function\(f\)\{return f;\};\nvar s=[\s\S]*?<\/script>/) || [''])[0].replace(/^<script>|<\/script>$/g, '');
  vm.runInNewContext(script, { document: doc, location: { search }, URL });
  return { script, hrefs: links.map((a) => a.href) };
};
for (const path of ['/car/1J4FY29S2SP208114', '/yard/pick-your-part-south-bend', '/landed', '/landed/nissan']) {
  const plain = await get(path);
  const fromGpt = await get(path, { referer: 'https://chatgpt.com/', 'user-agent': 'Mozilla/5.0 ChatGPT-User/1.0' });
  check(`${path}: server HTML identical with a chatgpt.com Referer or an assistant user agent (no tagging on the server)`,
    plain.html.replace(/\?t=\d+/g, '') === fromGpt.html.replace(/\?t=\d+/g, '') && !plain.html.includes('utm_source=chatgpt"') && !/utm_source=chatgpt&/.test(plain.html));
  const a = runRef(plain.html, { referrer: 'https://chatgpt.com/' });
  const app = a.hrefs.filter((h) => h.startsWith('https://yardscout.io/?'));
  check(`${path}: from chatgpt.com every app link carries utm_source=chatgpt, medium and campaign kept`, !!a.script && app.length >= 2 && app.every((h) => /^https:\/\/yardscout\.io\/\?utm_source=chatgpt&utm_medium=[a-z]+&utm_campaign=/.test(h)), J(app));
  check(`${path}: from chatgpt.com, store and page links untouched`, a.hrefs.filter((h) => !h.startsWith('https://yardscout.io/?')).every((h) => !h.includes('utm_source=chatgpt')));
  const g = runRef(plain.html, { referrer: 'https://www.google.com/' });
  check(`${path}: from Google, links keep utm_source=page`, g.hrefs.filter((h) => h.startsWith('https://yardscout.io/?')).every((h) => h.includes('utm_source=page&')), J(g.hrefs));
  const none = runRef(plain.html, {});
  check(`${path}: no referrer, links keep utm_source=page`, none.hrefs.filter((h) => h.startsWith('https://yardscout.io/?')).every((h) => h.includes('utm_source=page&')));
}
/* ---- seo/assistant-ref-2: ChatGPT's own utm tag on the page URL (its phone app sends no referrer) ---- */
check('assistantSource: ?utm_source=chatgpt.com or chatgpt, no referrer → chatgpt', assistantSource('?utm_source=chatgpt.com', '') === 'chatgpt' && assistantSource('?utm_source=chatgpt', '') === 'chatgpt' && assistantSource('?x=1&utm_source=ChatGPT.com&utm_medium=y', '') === 'chatgpt');
check('assistantSource: other tags and look-alikes are ""', ['?utm_source=google', '?utm_source=chatgpt.community', '?utm_source=notchatgpt.com', '?xutm_source=chatgpt.com'].every((q) => assistantSource(q, '') === ''));
check('assistantSource: an explicit ?s=<word> still wins over the tag', assistantSource('?s=reddit&utm_source=chatgpt.com', '') === '');
for (const path of ['/car/1J4FY29S2SP208114', '/yard/pick-your-part-south-bend', '/landed', '/landed/nissan']) {
  const plain = await get(path);
  const r2 = await worker.fetch(new Request(`https://yardscout.io${path}?utm_source=chatgpt.com&t=${++n}`), {});
  const tagged = await r2.text();
  check(`${path}?utm_source=chatgpt.com: server HTML identical to the plain page`, plain.html.replace(/\?t=\d+/g, '') === tagged);
  const a2 = runRef(plain.html, { search: '?utm_source=chatgpt.com' });
  const app2 = a2.hrefs.filter((h) => h.startsWith('https://yardscout.io/?'));
  check(`${path}: with ?utm_source=chatgpt.com and no referrer the app links say utm_source=chatgpt`, app2.length >= 2 && app2.every((h) => h.startsWith('https://yardscout.io/?utm_source=chatgpt&')), J(app2));
}
/* The iPhone and Android "Open the app" rewrite (the header script) after the
 * referrer script: the www link and the Play fallback carry the button's tags. */
{
  const html = (await get('/car/1J4FY29S2SP208114')).html;
  const header = (html.match(/<script>\n\/\* "Open the app" buttons[\s\S]*?<\/script>/) || [''])[0].replace(/^<script>|<\/script>$/g, '');
  const run = (ua) => {
    const links = [...html.matchAll(/<a ([^>]*)>/g)].map((m) => {
      const attrs = {}; for (const x of m[1].matchAll(/([a-z-]+)="([^"]*)"/g)) attrs[x[1]] = x[2].replace(/&amp;/g, '&');
      const a = { attrs, get href() { return attrs.href; }, set href(v) { attrs.href = v; }, getAttribute: (k) => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = v; } };
      return a;
    });
    const doc = { referrer: 'https://chatgpt.com/', querySelectorAll: (sel) => (sel === 'a[data-app-path]' ? links.filter((a) => a.attrs['data-app-path']) : sel === 'a[href*="utm_source=page"]' ? links.filter((a) => (a.attrs.href || '').includes('utm_source=page')) : []) };
    const ref = (html.match(/<script>\(function\(\)\{try\{var __name=function\(f\)\{return f;\};\nvar s=[\s\S]*?<\/script>/) || [''])[0].replace(/^<script>|<\/script>$/g, '');
    let onReady = null;
    const ctx = { document: { ...doc, addEventListener: (ev, fn) => { onReady = fn; } }, navigator: { userAgent: ua, maxTouchPoints: 5 }, location: { search: '' }, URL, encodeURIComponent };
    vm.runInNewContext(header, ctx);
    vm.runInNewContext(ref, ctx);
    if (onReady) onReady();
    return links.filter((a) => a.attrs['data-app-path']).map((a) => a.attrs.href);
  };
  const ios = run('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
  check('iPhone from ChatGPT: "Open in YardScout" www link keeps the tags', ios.includes('https://www.yardscout.io/car/1J4FY29S2SP208114?app=1&utm_source=chatgpt&utm_medium=car&utm_campaign=jeep-wrangler'), J(ios));
  check('iPhone from ChatGPT: header "Open the app" www link keeps the tags', ios.includes('https://www.yardscout.io/open?app=1&utm_source=chatgpt&utm_medium=car&utm_campaign=jeep-wrangler'), J(ios));
  const and = run('Mozilla/5.0 (Linux; Android 14; Pixel 8)');
  check('Android from ChatGPT: the store fallback carries the tags as Play\'s install referrer', and.some((h) => h.includes(encodeURIComponent('https://play.google.com/store/apps/details?id=io.yardscout.app&referrer=' + encodeURIComponent('utm_source=chatgpt&utm_medium=car&utm_campaign=jeep-wrangler')))), J(and));
  check('Android: the car button\'s web fallback keeps its tags too', and.some((h) => h.includes(encodeURIComponent('https://yardscout.io/?utm_source=chatgpt&utm_medium=car&utm_campaign=jeep-wrangler#car='))), J(and));
}
check('the referrer script is the last thing in <body>, after the buttons', /<\/main>[\s\S]*var s=\(function assistantSource[\s\S]*<\/script><\/body><\/html>$/.test((await get('/yard/pick-your-part-south-bend')).html));
check('the referrer script names no other host and reads no user agent', !/https?:\/\//.test(assistantRefScript()) && !/userAgent/.test(assistantRefScript()));

/* ---- the script as the DEPLOYED Worker emits it: bundled with names kept ---- */
{
  const { build } = await import('esbuild');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { pathToFileURL, fileURLToPath } = await import('node:url');
  const entry = fileURLToPath(new URL('../src/assistant_ref.js', import.meta.url));
  const out = await build({ entryPoints: [entry], bundle: true, format: 'esm', keepNames: true, write: false });
  const dir = mkdtempSync(join(tmpdir(), 'assistant-ref-'));
  try {
    const file = join(dir, 'bundle.mjs');
    writeFileSync(file, out.outputFiles[0].text);
    const bundled = await import(pathToFileURL(file).href);
    const html = `<a href="https://yardscout.io/?utm_source=page&amp;utm_medium=car&amp;utm_campaign=x#car=1">a</a></main>${bundled.assistantRefScript()}</body>`;
    const b = runRef(html, { referrer: 'https://chatgpt.com/' });
    check('bundled: the emitted script still rewrites from chatgpt.com', b.hrefs[0] === 'https://yardscout.io/?utm_source=chatgpt&utm_medium=car&utm_campaign=x#car=1', J(b));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

console.log(failures ? `${failures} FAILURE(S), ${passes} passed` : `ALL PASS (${passes})`);
process.exit(failures ? 1 : 0);
