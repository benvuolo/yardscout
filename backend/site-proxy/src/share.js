/**
 * Server-rendered share pages on yardscout.io — the "free distribution"
 * surface: someone drops https://yardscout.io/car/<vin> into an "I need a
 * donor" forum thread and the link unfurls with the car, the yard, the row,
 * the set-out date and the honest crush-window estimate. Nothing here needs
 * the app shell or the 37MB inventory: each page is two small cached calls
 * to yardscout-api (vehicle detail + yard directory).
 *
 *   /car/<id-or-vin>      one car (same key as the app's #car= deep link)
 *   /yard/<slug>          what arrived at one yard this week (SEO page)
 *   /junkyards[/<state>[/<city>]]  "junkyards near me" pages (see below)
 *   /sitemap.xml, /sitemap-yards.xml   every indexable page, for crawlers
 *
 * Search-engine rules for every page here (ops/seo.md):
 *   - exactly one <h1>, and it says what the page is (the wordmark in the
 *     header is a plain <p>);
 *   - titles, descriptions and JSON-LD carry only numbers computed from the
 *     data file that render used;
 *   - JSON-LD is BreadcrumbList and ItemList only. Never Vehicle, Product,
 *     Offer or aggregateRating: YardScout lists cars in yards, it does not
 *     sell them.
 *
 * Tier rules are the API's: these pages only ever see the free variant, so
 * no dollar values can appear here regardless of what the API grows later.
 */
const API = 'https://yardscout-api.yardscout.workers.dev';
import { landedCountScript } from './landed_count.js';
import { assistantRefScript } from './assistant_ref.js';
import { FACELIFTS } from './facelift_study.js';

const SITE = 'https://yardscout.io';
export const IOS_URL = 'https://apps.apple.com/app/yardscout-junkyard-parts/id6817126581';
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=io.yardscout.app';
const OG_IMAGE = SITE + '/og-card.png?v=2';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

export function slugify(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** A yard's name as a page's title, h1 and description show it
 * (seo/answer-pages-1213). LKQ's stores are "Pick Your Part - <town>" in the
 * data; people search "LKQ <town>", and the chain's brand is "LKQ Pick Your
 * Part", so pages say "LKQ Pick Your Part <town>". Only the words a page
 * shows change: data files, the app's yard names, links, #yard= hashes and
 * saved watches keep the data name (CLAUDE.md rule 6). */
export function yardPageName(loc) {
  const m = /^Pick Your Part - (.+)$/.exec(String(loc || '').trim());
  return m ? `LKQ Pick Your Part ${m[1].trim()}` : String(loc || '');
}

/* Buttons from these pages into the app (2026-11-16). Each carries
 *   ?utm_source=page&utm_medium=<page type>&utm_campaign=<slug>
 * so visits from search pages show up in the weekly scorecard, and the
 * place or car the page is about in the hash (#yard=, #near=, #cars=), so
 * the visitor lands on it instead of a generic zip prompt. The app never lets
 * this internal "page" source replace an outside one it remembers (docs/app.js
 * ATTRIB). rel="nofollow" on every such button, and robots.txt, keep crawlers
 * off these address variants: they add no new crawlable page. */
export const PAGE_MEDIA = ['yard', 'city', 'state', 'model', 'make', 'landed', 'prices', 'yards', 'car', 'fits'];
export function appHref(medium, campaign, hash = '') {
  const m = PAGE_MEDIA.includes(medium) ? medium : 'page';
  const c = slugify(campaign).slice(0, 60).replace(/-+$/, '');
  return `${SITE}/?utm_source=page&utm_medium=${m}${c ? '&utm_campaign=' + c : ''}${hash}`;
}
/** #near=<lat>,<lng>,<label> for the app: 3 decimals, a plain label of at most 40 characters. */
export function nearHash(pt, label) {
  if (!pt || !Number.isFinite(pt.lat) || !Number.isFinite(pt.lng)) return '';
  const r = (n) => String(Math.round(n * 1000) / 1000);
  const l = String(label || '').replace(/[<>"&]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim();
  return `#near=${r(pt.lat)},${r(pt.lng)}${l ? ',' + encodeURIComponent(l) : ''}`;
}
/** A tagged button into the app. */
const appBtn = (href, label, primary = false, extra = '') => `<a class="btn${primary ? ' btn-primary' : ''}" href="${esc(href)}" rel="nofollow"${extra}>${label}</a>`;

/* Every call here is a request to ANOTHER Worker (yardscout-api), and it
 * counts against the account's daily Workers allowance even when the answer
 * could have been reused: `cf.cacheTtl` does not help, because a Worker runs
 * in front of the cache. On 2026-11-14 a crawler walked ~28,000 /car/ pages
 * in 3.5 hours; each page cost one request here plus two to the API (the car
 * and the full yard list), 113,751 requests by 16:55 UTC against a 100,000
 * daily limit. So answers are kept in this Worker's own edge cache
 * (caches.default) for `ttl` seconds, and the yard list, which is the same
 * for every page, also in memory. A cache miss or a cache error falls back
 * to the plain fetch. */
const _apiMem = new Map();   // path -> { at, status, data }   (per isolate)
async function apiJson(path, ttl) {
  const url = API + path;
  const now = Date.now();
  const mem = _apiMem.get(path);
  if (mem && now - mem.at < ttl * 1000) return { status: mem.status, data: mem.data };
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const key = new Request(url, { headers: { accept: 'application/json' } });
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) {
        const data = await hit.json();
        if (path === '/v1/yards') _apiMem.set(path, { at: now, status: 200, data });
        return { status: 200, data };
      }
    } catch (e) { /* fall through to the network */ }
  }
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (!r.ok) return { status: r.status, data: null };
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch (e) { return { status: 502, data: null }; }
  if (path === '/v1/yards') _apiMem.set(path, { at: now, status: r.status, data });
  if (cache) {
    try {
      await cache.put(key, new Response(text, { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${Math.max(60, ttl | 0)}` } }));
    } catch (e) { /* not cached: the next call fetches again */ }
  }
  return { status: r.status, data };
}

const DATA = 'https://benvuolo.github.io/yardscout/data';
async function dataJson(name, ttl) {
  const r = await fetch(`${DATA}/${name}`, { cf: { cacheTtl: ttl, cacheEverything: true } });
  return r.ok ? r.json() : null;
}

/* The chains' own price pages — same table as CHAIN_PRICE_PAGES in
 * docs/app.js (keep the two in step). Used as the "source" link on a
 * /prices/<chain> page, matched by the chain name in the third column. */
const CHAIN_PRICE_PAGES = [
  [/^pick[\s-]*n[\s-]*pull/i, 'https://www.picknpull.com/part-pricing', 'Pick-n-Pull'],
  [/^pull[\s-]*a[\s-]*part/i, 'https://www.pullapart.com/used-auto-parts/parts-pricing/', 'Pull-A-Part'],
  [/^tear[\s-]*a[\s-]*part/i, 'https://tearapart.com/price-list/', 'Tear-A-Part'],
  [/pic[\s-]*a[\s-]*part/i, 'https://utpap.com/ogden-prices/', 'Utah Pic-A-Part'],
  [/wrench[\s-]*a[\s-]*part/i, 'https://wrenchapart.com/austin-price-list', 'Wrench-A-Part'],
  [/^u[\s-]*pull[\s-]*r/i, 'https://upullrparts.com/part-pricing/', 'U-Pull-R Parts'],
  [/^fenix[\s-]*u[\s-]*pull/i, 'https://fenixupull.com/parts-prices/', 'Fenix U-Pull'],
  [/^harry'?s[\s-]*u[\s-]*pull/i, 'https://wegotused.com/price-list/', "Harry's U-Pull-It"],
  [/^joliet u[\s-]*pull[\s-]*it/i, 'https://www.jolietupullit.com/auto-part-prices', 'Joliet U-Pull-It'],
  [/^go pull[\s-]*it/i, 'https://gopullit.com/parts-price-list/', 'Go Pull-It'],
  [/^195 used auto parts/i, 'https://www.195usedautoparts.com/Home/PartPrices', '195 Used Auto Parts'],
  [/^san antonio pick[\s-]*n[\s-]*pull/i, 'https://www.picknpullsa.com/price-list', 'San Antonio Pick-N-Pull'],
];
let siteLinksCache = { at: 0, rows: null };
/* Pick Your Part (LKQ): yard_site_links.json has a page per yard, and a car's
 * own page is that address + "/<year>-<make>-<model>/<VIN>". Their site finds
 * the car by its VIN: any name that starts with a year opens the same page
 * (checked 2026-12-22), so our own spelling of a model does no harm. A car
 * without a VIN gets the yard's list, searched for make + model; make only
 * when our canonical model has punctuation (F-150, S-Series) that their own
 * names may not share. The same function is in docs/app.js;
 * backend/test/pyp_links_unit.mjs runs both. */
function pypCarUrl(yardUrl, v) {
  if (!/^https:\/\/www\.pyp\.com\/yard-inventory\/[^/?#]+$/.test(yardUrl || '')) return null;
  const name = [v.year, v.make, v.model].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (/^[A-Za-z0-9]{5,17}$/.test(v.vin || '') && /^\d{4}-./.test(name)) return { url: `${yardUrl}/${name}/${v.vin}`, tier: 1 };
  const q = [v.make, v.model && !/[-/]/.test(v.model) ? v.model : ''].filter(Boolean).join(' ').trim();
  return q ? { url: `${yardUrl}?search=${encodeURIComponent(q).replace(/%20/g, '+')}`, tier: 2 } : null;
}

async function yardSiteFor(loc) {
  if (!siteLinksCache.rows || Date.now() - siteLinksCache.at > 3600_000) {
    const rows = await dataJson('yard_site_links.json', 3600);
    siteLinksCache = { at: Date.now(), rows: (rows || []).map(([src, url]) => { try { return [new RegExp(src, 'i'), url]; } catch (e) { return null; } }).filter(Boolean) };
  }
  const hit = siteLinksCache.rows.find(([re]) => re.test(loc || ''));
  return hit ? hit[1] : null;
}


/* ---------- Yard price lists ----------
 * Each chain's own published pull-price list, as the scraper saved it in
 * docs/data/*_pricing.json. Two shapes: 'list' is one list for the whole
 * chain; 'dict' is one list per yard, keyed by the yard's name. The location
 * prefixes are the same mapping as yardPriceList in docs/app.js (keep the
 * two in step); the chain name and the URL slug (made from the prefix) are
 * for the /prices pages:
 *   /prices                      chains with a list and a tracked yard
 *   /prices/<chain>              the chain's list
 *   /prices/<chain>/<yard-slug>  one yard's list, only where it differs
 * The files carry no "read on" date, so the pages state none.
 * [location prefix, data file, shape, chain name] */
const PRICE_CHAINS = [
  ['pick-n-pull', 'picknpull_pricing.json', 'list', 'Pick-n-Pull'], ['tear-a-part', 'tearapart_pricing.json', 'list', 'Tear-A-Part'],
  ['utah pic-a-part', 'utpap_pricing.json', 'list', 'Utah Pic-A-Part'], ['u-pull-r', 'upullr_pricing.json', 'list', 'U-Pull-R Parts'],
  ["harry's u-pull-it", 'harrys_pricing.json', 'list', "Harry's U-Pull-It"], ['indy-u-pull-it', 'indy_pricing.json', 'list', 'Indy-U-Pull-It'],
  ["rupert's u-pull-it", 'ruperts_pricing.json', 'list', "Rupert's U-Pull-It"], ['u-pull-it', 'upullitne_pricing.json', 'list', 'U-Pull-It'],
  ['pull-n-save', 'pns_pricing.json', 'list', 'Pull-N-Save'], ['parts galore', 'partsgalore_pricing.json', 'list', 'Parts Galore'],
  ['chesterfield auto parts', 'chesterfield_pricing.json', 'list', 'Chesterfield Auto Parts'], ['ace pick-a-part', 'ace_pricing.json', 'list', 'Ace Pick-A-Part'],
  ['sturtevant auto', 'sturtevant_pricing.json', 'list', 'Sturtevant Auto'], ['nevada pic-a-part', 'nvpap_pricing.json', 'list', 'Nevada Pic-A-Part'],
  ["barry's u pull it", 'barrys_pricing.json', 'list', "Barry's U Pull It"], ['195 used auto parts', 'p195_pricing.json', 'list', '195 Used Auto Parts'],
  ['m&m u-pull-it', 'mmupullit_pricing.json', 'list', 'M&M U-Pull-It'], ["chuck & eddie's", 'chuckeddies_pricing.json', 'list', "Chuck & Eddie's Self Service"],
  ['byot auto parts', 'byot_pricing.json', 'list', 'BYOT Auto Parts'], ["wilbert's u-pull-it", 'wilberts_pricing.json', 'list', "Wilbert's U-Pull-It"],
  ['polk county pick and pay', 'polkpickpay_pricing.json', 'list', 'Polk County Pick and Pay'],
  ['san antonio pick-n-pull', 'pnpsa_pricing.json', 'list', 'San Antonio Pick-N-Pull'], ["ryan's pick-a-part", 'ryans_pricing.json', 'list', "Ryan's Pick-a-Part"],
  ['us auto supply', 'usauto_pricing.json', 'list', 'US Auto Supply'], ['u-pull and save', 'upas_pricing.json', 'list', 'U-Pull and Save'],
  ['budget u-pull-it', 'budget_pricing.json', 'dict', 'Budget U-Pull-It'], ['pick your part', 'pyp_pricing.json', 'dict', 'LKQ Pick Your Part'],
  ['pull-a-part', 'pap_pricing.json', 'dict', 'Pull-A-Part'], ['wrench-a-part', 'wap_pricing.json', 'dict', 'Wrench-A-Part'],
  ['fenix u-pull', 'fenix_pricing.json', 'dict', 'Fenix U-Pull'],
].map(([prefix, file, kind, label]) => ({ prefix, file, kind, label, slug: slugify(prefix.replace(/'/g, '')) }));
export const PRICE_CHAIN_SLUGS = PRICE_CHAINS.map((c) => c.slug);
function priceChainFor(location) {
  const loc = (location || '').toLowerCase();
  return PRICE_CHAINS.find((c) => (c.prefix === 'wrench-a-part' ? loc.includes(c.prefix) : loc.startsWith(c.prefix))) || null;
}

const money = (n) => '$' + n.toFixed(2);
// Tear-A-Part prices a few parts by length; every other row is per part.
const PRICE_UNITS = { feet: 'foot', inches: 'inch', pair: 'pair' };
/* The yards publish their till's item list, so a few rows are not a part
 * price. A price page never shows:
 *   - a row with no price (waived fees, "refused warranty" markers, lines
 *     that only carry a core charge);
 *   - a row whose name holds a line break (two rows of the yard's page that
 *     were read as one, so the price belongs to neither);
 *   - bookkeeping entries nobody buys;
 *   - catalytic converters (standing rule 4 in CLAUDE.md).
 * Everything else is shown as the yard words it. */
const NOT_A_PART_PRICE = /\b(reimbursement|store credit|refund(ed)?)\b|catalytic/i;
/** [name, price, core, per] tuples → sorted rows {part, price, core, unit}. */
export function priceRows(tuples) {
  const rows = [];
  for (const [name, price, core, per] of tuples) {
    const part = String(name == null ? '' : name);
    if (!part.trim() || /[\r\n]/.test(part) || NOT_A_PART_PRICE.test(part)) continue;
    const p = Number.parseFloat(price);
    if (!Number.isFinite(p) || p <= 0) continue;
    const c = Number.parseFloat(core);
    const u = String(per || '').toLowerCase();
    rows.push({ part: part.replace(/\s+/g, ' ').trim(), price: p, core: Number.isFinite(c) && c > 0 ? c : 0, unit: u && u !== 'each' ? (PRICE_UNITS[u] || u) : '' });
  }
  return rows.sort((a, b) => a.part.localeCompare(b.part, 'en', { sensitivity: 'base' }) || a.price - b.price);
}

/** One chain's price file, ready to render. `rows` is the chain's list
 * (null when the chain has none); `yards` is each yard's own list for a
 * per-yard file. A per-yard chain has a chain list only when more than half
 * of its yards post the same list word for word (`base`); the other yards
 * then get a page each. With no such list, every yard has its own page and
 * the chain page shows the spread of prices instead. */
export function buildPriceBook(chain, data) {
  if (chain.kind === 'list') {
    const rows = priceRows((Array.isArray(data) ? data : Object.values(data || {})).map((p) => [p && p.description, p && p.price, p && p.corePrice, p && p.per]));
    return rows.length ? { rows, yards: null, base: null, lists: 1 } : null;
  }
  const yards = new Map(), groups = new Map();
  for (const [loc, parts] of Object.entries(data || {})) {
    const rows = priceRows(Object.entries(parts || {}).map(([k, v]) => [k, v && v.price, v && v.core]));
    if (!rows.length) continue;
    yards.set(loc, rows);
    const sig = rows.map((r) => `${r.part}\t${r.price}\t${r.core}`).join('\n');
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig).push(loc);
  }
  if (!yards.size) return null;
  const biggest = [...groups.values()].sort((a, b) => b.length - a.length)[0];
  const base = biggest.length * 2 > yards.size ? { rows: yards.get(biggest[0]), locs: new Set(biggest) } : null;
  return { rows: base ? base.rows : null, yards, base, lists: groups.size };
}
// Parsed once per isolate and hour, like the junkyards index: yard, car and
// price pages of one chain then share the work.
const priceBooks = new Map();
async function priceBook(chain) {
  const hit = priceBooks.get(chain.file);
  if (hit && Date.now() - hit.at < 3600_000) return hit.book;
  const data = await dataJson(chain.file, 3600);
  // A failed refetch keeps serving the last good copy.
  if (!data) return hit ? hit.book : null;
  const book = buildPriceBook(chain, data);
  priceBooks.set(chain.file, { at: Date.now(), book });
  return book;
}
/** Does this yard have a price page of its own (rather than its chain's)? */
const ownPriceList = (book, loc) => !!(book.yards && book.yards.has(loc) && !(book.base && book.base.locs.has(loc)));
const priceUrl = (chain, loc) => `${SITE}/prices/${chain.slug}${loc ? '/' + slugify(loc) : ''}`;

/** The price list a yard's pages should show and link: its rows, the page
 * that holds the full list, and what to call it. Null when the yard's chain
 * publishes no list we hold. */
async function yardPrices(location) {
  const chain = priceChainFor(location);
  const book = chain && await priceBook(chain).catch(() => null);
  if (!book) return null;
  if (!book.yards) return { chain, rows: book.rows, url: priceUrl(chain), label: chain.label };
  const rows = book.yards.get(location);
  if (!rows) return null;
  const own = ownPriceList(book, location);
  return { chain, rows, url: priceUrl(chain, own ? location : ''), label: own ? location : chain.label };
}
/** Just the link, for car pages. A chain with one list for every yard needs
 * no fetch at all; a per-yard chain needs its file to know which page. */
async function yardPriceLink(location) {
  const chain = priceChainFor(location);
  if (!chain) return null;
  if (chain.kind === 'list') return { url: priceUrl(chain), label: chain.label };
  const p = await yardPrices(location);
  return p && { url: p.url, label: p.label };
}

/* The handful of parts a yard page shows from the list. A row qualifies only
 * when its name IS the part (optionally with one of the plain qualifiers
 * below), so "ALTERNATOR BRACKET" or "STARTER SOLENOID" never stands in for
 * the part. The row is shown in the yard's own words with its own price; a
 * list that words a part differently simply shows fewer rows. No engines,
 * transmissions or catalytic converters here (standing rule 4). */
const COMMON_PARTS = [['ALTERNATOR'], ['STARTER'], ['RADIATOR'], ['A/C COMPRESSOR', 'AC COMPRESSOR'], ['WATER PUMP'], ['POWER STEERING PUMP'], ['BRAKE CALIPER'],
  ['DOOR', 'DOOR COMPLETE'], ['FENDER'], ['HOOD'], ['HEADLIGHT', 'HEADLAMP COMPOSITE', 'HEADLIGHT COMPOSITE (NON HID)', 'HEADLIGHT ASSEMBLY (NON-HID/BALLAST)'],
  ['STEERING WHEEL'], ['WINDOW REGULATOR', 'WINDOW REGULATOR W/MOTOR', 'WINDOW REGULATOR W/ MOTOR'], ['INSTRUMENT CLUSTER']];
const COMMON_QUALIFIER = /^(| \(ALL\)| \(NON HYBRID\)| ?- ?CAR| CAR| \(CAR\)| BARE| BARE ?- ?CAR| BARE \(CAR\)| ?- ?CAR BARE| ASSEMBLY| ASSY)$/;
const COMMON_MAX = 8;
export function commonParts(rows) {
  const out = [];
  for (const names of COMMON_PARTS) {
    let best = null;
    for (const name of names) {
      for (const r of rows) {
        const d = r.part.toUpperCase();
        if (d.startsWith(name) && COMMON_QUALIFIER.test(d.slice(name.length)) && (!best || d.length < best.part.length)) best = r;
      }
      if (best) break;
    }
    if (best) out.push(best);
    if (out.length === COMMON_MAX) break;
  }
  return out;
}
const PRICE_NOTE = 'Price and core charge are the yard\'s own published figures. Prices change, so confirm at the counter.';
function priceTable(rows, id) {
  const cores = rows.some((r) => r.core > 0);
  return `<table class="ptable"${id ? ` id="${id}"` : ''}><thead><tr><th>Part</th><th class="num">Price</th>${cores ? '<th class="num">Core</th>' : ''}</tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.part)}</td><td class="num">${money(r.price)}${r.unit ? `<small> / ${esc(r.unit)}</small>` : ''}</td>${cores ? `<td class="num">${r.core > 0 ? money(r.core) : ''}</td>` : ''}</tr>`).join('')}</tbody></table>`;
}
/** Yard page: a short table of common parts and a link to the full list. */
function commonPricesHtml(prices) {
  if (!prices) return '';
  const rows = commonParts(prices.rows);
  const link = `<a href="${prices.url}">Full ${esc(prices.label)} price list</a> (${plural(prices.rows.length, 'part')})`;
  return `<div class="section" id="prices">Common part prices here <span>· ${rows.length ? `${rows.length} of ${prices.rows.length.toLocaleString()} parts` : plural(prices.rows.length, 'part')}</span></div>
<div class="car-card">${rows.length ? priceTable(rows) : ''}<p class="note"${rows.length ? '' : ' style="margin-top:0"'}>${link}. ${PRICE_NOTE}</p></div>`;
}

/** A row's date in a list: "Dec 14, 2026", or "Coming Dec 15, 2026" when
 * the yard dates the car after its own today. */
const rowDate = (dateStr, state) => (yardDays(dateStr, state) < 0 ? setOutWords(dateStr, state) : fmtDate(dateStr));

/* Date formatters are made once and kept. Making one costs far more than using
 * it: from 2026-12-17 to 12-26 the page of a yard made several per car and
 * needed up to 250 ms of computing time. The free plan allows 10 ms per
 * request, and Cloudflare cut off 918 page requests in those ten days (an
 * error page for the visitor). Never call toLocaleDateString / toLocaleString
 * with options, or new Intl.DateTimeFormat, per row (test/page_cost_unit.mjs). */
const _formatters = new Map();
function dateFormatter(key, options) {
  let f = _formatters.get(key);
  if (!f) _formatters.set(key, f = new Intl.DateTimeFormat('en-US', options));
  return f;
}

function fmtDate(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || '');
  if (!m) return '';
  return dateFormatter('day', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])));
}

/* Scan stamps carry the year (seo/assistant-pages, 2026-12-17): an assistant
 * quotes "as of Dec 17, 2026, 4:57 AM UTC", and that stays true next year. */
function fmtStamp(iso) {
  const d = new Date(iso || 0);
  return isNaN(d) ? '' : dateFormatter('stamp', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(d) + ' UTC';
}

/* ---- The yard's own day (seo/assistant-pages, 2026-12-17) ----
 * LKQ lists the next day's cars the evening before (its "Available" date),
 * and Lucky's does at times (ops/design.md 12-14). A car the yard dates after
 * its own today is not on the lot yet: the app says "Coming Dec 15"
 * (docs/app.js setOutAhead / setOutWords), and these pages now say the same.
 * The yard's today is read in its state's time zone: one zone per state or
 * province, the one most of its people live in (a yard in the other zone of
 * a split state is off by an hour at most, around midnight). */
const STATE_TZ = {
  AL: 'America/Chicago', AK: 'America/Anchorage', AZ: 'America/Phoenix', AR: 'America/Chicago', CA: 'America/Los_Angeles',
  CO: 'America/Denver', CT: 'America/New_York', DE: 'America/New_York', DC: 'America/New_York', FL: 'America/New_York',
  GA: 'America/New_York', HI: 'Pacific/Honolulu', ID: 'America/Boise', IL: 'America/Chicago', IN: 'America/Indiana/Indianapolis',
  IA: 'America/Chicago', KS: 'America/Chicago', KY: 'America/New_York', LA: 'America/Chicago', ME: 'America/New_York',
  MD: 'America/New_York', MA: 'America/New_York', MI: 'America/Detroit', MN: 'America/Chicago', MS: 'America/Chicago',
  MO: 'America/Chicago', MT: 'America/Denver', NE: 'America/Chicago', NV: 'America/Los_Angeles', NH: 'America/New_York',
  NJ: 'America/New_York', NM: 'America/Denver', NY: 'America/New_York', NC: 'America/New_York', ND: 'America/Chicago',
  OH: 'America/New_York', OK: 'America/Chicago', OR: 'America/Los_Angeles', PA: 'America/New_York', RI: 'America/New_York',
  SC: 'America/New_York', SD: 'America/Chicago', TN: 'America/Chicago', TX: 'America/Chicago', UT: 'America/Denver',
  VT: 'America/New_York', VA: 'America/New_York', WA: 'America/Los_Angeles', WV: 'America/New_York', WI: 'America/Chicago',
  WY: 'America/Denver',
  AB: 'America/Edmonton', BC: 'America/Vancouver', MB: 'America/Winnipeg', NB: 'America/Moncton', NL: 'America/St_Johns',
  NS: 'America/Halifax', ON: 'America/Toronto', PE: 'America/Halifax', QC: 'America/Toronto', SK: 'America/Regina',
};
/** The yard's today as YYYY-MM-DD, in its state's zone (UTC when the state
 * is unknown, as these pages did before). `now` is for tests. A page asks for
 * it once per car, so each zone's answer is kept for the minute it was asked
 * in: a zone's day only ever changes on a full minute. */
const _zoneToday = new Map();   // zone -> { minute, ymd }
export function yardToday(state, now = new Date()) {
  const tz = STATE_TZ[String(state || '').toUpperCase()] || 'UTC';
  const minute = Math.floor(now.getTime() / 60000);
  const kept = _zoneToday.get(tz);
  if (kept && kept.minute === minute) return kept.ymd;
  let ymd;
  try {
    const p = Object.fromEntries(dateFormatter(tz, { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(now).map((x) => [x.type, x.value]));
    ymd = `${p.year}-${p.month}-${p.day}`;
  } catch (e) {
    ymd = now.toISOString().slice(0, 10);
  }
  _zoneToday.set(tz, { minute, ymd });
  return ymd;
}
/** Whole days from the car's set-out date to the yard's today: 0 = set out
 * today, negative = dated after today (coming), null = no date. Pure. */
export function yardDays(dateStr, state, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || '');
  if (!m) return null;
  const t = yardToday(state, now);
  return Math.round((Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10)) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000);
}
/** "Set out Dec 14, 2026", or "Coming Dec 15, 2026" for a car the yard dates
 * after its own today; '' when there is no date. Exact dates, never "3 days
 * ago", so a quote of the page stays true. Pure. */
export function setOutWords(dateStr, state, now = new Date()) {
  const d = fmtDate(dateStr);
  if (!d) return '';
  return (yardDays(dateStr, state, now) < 0 ? 'Coming ' : 'Set out ') + d;
}
/** YYYY-MM-DD minus n days (UTC calendar arithmetic). */
const minusDays = (ymd, n) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || '');
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - n * 86400000).toISOString().slice(0, 10) : '';
};

/** A yard row's list freshness (scraper/yard_freshness.py: listChangedAt,
 * listState, listReadAt, listFlushAt, named in yardFields; a directory from
 * before them has none). Read from the yard directory this page already
 * holds: no extra request, no extra parsing. */
export function yardListOf(yardFields, row) {
  const yf = yardFields || [];
  const iS = yf.indexOf('listState');
  if (!row || iS < 0) return null;
  const at = (k) => { const i = yf.indexOf(k); return i >= 0 ? row[i] : null; };
  return { state: row[iS] || '', changedAt: at('listChangedAt'), readAt: at('listReadAt'), flushAt: at('listFlushAt') };
}
/** The plain sentence for a yard whose own list has not changed for a while
 * (the app's wording), '' otherwise. Dates in UTC, like the rest of these
 * pages: never earlier than the change, so the sentence stays true. */
export function yardListSentence(l) {
  if (!l || (l.state !== 'stale' && l.state !== 'frozen')) return '';
  const changed = fmtDate(l.changedAt);
  if (!changed) return '';
  const read = l.readAt ? fmtDate(l.readAt) : '';
  return `This yard’s list has not changed since ${changed}${read ? `, and we have not been able to read it since ${read}` : ''}. Call before you go.`;
}
/** Not a new arrival: the yard's list is frozen, or the car came in with its
 * flush (listed on or before the flush day). */
export function yardListHeld(l, dateAdded) {
  if (!l) return false;
  if (l.state === 'frozen') return true;
  return !!(l.flushAt && dateAdded) && String(dateAdded).slice(0, 10) <= String(l.flushAt).slice(0, 10);
}
const yardListNote = (l) => {
  const s = yardListSentence(l);
  return s ? `<p class="long-listed list-note" role="note">${esc(s)}${l.state === 'frozen' ? ' Until it changes, its cars are left out of new arrivals and alerts.' : ''}</p>` : '';
};

/** One plain sentence on how long cars stay at the yard (avgLifespanDays and
 * its basis), '' when there is not enough history. An average, worded as
 * one: never "within N days". */
export function stayLine(avg, basis) {
  if (!avg) return '';
  const where = basis === 'yard' ? 'Cars at this yard' : basis === 'chain' ? 'Cars at this chain\'s yards' : 'Cars at the yards we track';
  return `${where} stay about ${avg} days on average before they leave.`;
}

/** Crush-window copy. Factual day count vs the yard's historical average —
 * worded as an estimate, never a schedule (same rules as the app card). */
export function crushWindow(daysOn, avg, basis) {
  if (daysOn == null) return { line: 'Set-out date not published by this yard.', soon: false, left: null };
  const where = basis === 'yard' ? 'at this yard' : basis === 'chain' ? 'at this chain' : 'across covered yards';
  if (!avg) return { line: `Day ${daysOn + 1} on the lot. Not enough departure history yet to estimate how long cars last here.`, soon: false, left: null };
  const left = Math.round(avg - daysOn);
  if (daysOn > 2 * avg) {
    return { line: `On the lot ${daysOn} days — well past the ~${avg}-day typical stay ${where}. It could go any day.`, soon: true, left: 0 };
  }
  if (left <= 0) {
    return { line: `Day ${daysOn + 1} on the lot — past the ~${avg}-day typical stay ${where}. Likely leaving soon.`, soon: true, left: 0 };
  }
  const soon = daysOn >= 0.8 * avg;
  return {
    line: `Day ${daysOn + 1} on the lot. Cars typically last ~${avg} days ${where}, so roughly ${left} day${left === 1 ? '' : 's'} left if this one follows the average.`,
    soon, left,
  };
}

// The pages load the app's own stylesheet (docs/styles.css, served at
// yardscout.io) and reuse its header, cards, stats and buttons, so a share
// link looks like the app it came from. Only share-page-specific bits below.
// The wordmark is not a heading on these pages (each page's <h1> is its own
// headline), so the app stylesheet's `header h1` rules are repeated below as
// .wm-name for the element that replaced it. Keep in step with docs/styles.css.
const CSS = `
body{padding-bottom:2.5rem}
.wm-name{font-family:'Saira Stencil One',var(--font-mono);font-size:1.25rem;font-weight:400;line-height:1.1;text-transform:uppercase;letter-spacing:.02em;display:flex;align-items:center;flex-wrap:wrap;gap:0;margin:0}
.wm-name .wm-scout{color:inherit}
/* The share header's "Open the app" button squeezes the wordmark: let the
 * spec line wrap instead of clipping ("28,500 SET OU…", "SUN VALLEY, C…"). */
.head-spec{white-space:normal;line-height:1.35;max-width:11rem}
.share-main{max-width:680px;margin:0 auto;padding:1rem 1.25rem}
.kicker{font-family:var(--font-mono);font-size:.625rem;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--text-dim);margin:.25rem 0 .5rem}
.kicker a{color:var(--accent);text-decoration:none}
.links{font-size:.875rem;line-height:1.9;color:var(--text-dim);margin:.5rem 0 .2rem}
.links a{color:var(--accent);text-decoration:none;font-weight:600}
.links a:hover{text-decoration:underline}
.share-h{font-size:1.5rem;font-weight:800;letter-spacing:-.02em;line-height:1.15;margin:0 0 .35rem}
.share-sub{color:var(--text-dim);font-size:.875rem;line-height:1.5;margin:0 0 .9rem}
.car-card{content-visibility:visible;contain-intrinsic-size:auto;margin-bottom:.8rem}
.car-card a.car-link{color:inherit;text-decoration:none;display:block}
.car-card a.car-link:hover .car-name{color:var(--accent)}
.clock{margin-top:.7rem;padding:.55rem .7rem;border-left:3px solid var(--border-dark);background:var(--surface2);font-size:.875rem;line-height:1.45}
.clock.soon{border-left-color:var(--accent)}
.clock small{display:block;color:var(--text-dim);font-size:.75rem;margin-top:.3rem}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:.6rem .9rem;margin:.6rem 0 0;padding-top:.6rem;border-top:1px dashed var(--border)}
.facts dt{font-family:var(--font-mono);font-size:.625rem;letter-spacing:.09em;text-transform:uppercase;color:var(--text-dim)}
.facts dd{margin:0;font-size:.875rem;font-weight:600;overflow-wrap:anywhere}
.facts dd.mono{font-family:var(--font-mono);font-weight:500;font-size:.8125rem}
.facts dd a{color:var(--text)}
.cta{display:flex;flex-wrap:wrap;gap:.5rem;margin:.9rem 0 .4rem}
.cta .btn{padding:.7rem 1rem;font-size:.875rem;min-height:44px;white-space:normal;text-decoration:none;display:inline-flex;align-items:center}
.stores{color:var(--text-dim);font-size:.8125rem;margin:.6rem 0 0}
.note{color:var(--text-dim);font-size:.75rem;line-height:1.5;margin:.9rem 0 0}
.section{font-family:var(--font-mono);font-size:.75rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--text);margin:1.3rem 0 .6rem;padding-bottom:.3rem;border-bottom:1px dashed var(--border)}
.section span{color:var(--text-dim);font-weight:500}
.rowlist{list-style:none;margin:0;padding:0}
.rowlist li{display:flex;justify-content:space-between;gap:.8rem;padding:.55rem 0;border-top:1px dashed var(--border)}
.rowlist li:first-child{border-top:0}
.rowlist a{color:var(--text);text-decoration:none;font-weight:700;font-size:.9375rem;letter-spacing:-.01em}
.rowlist a:hover{color:var(--accent)}
.rowlist .where{display:block;color:var(--text-dim);font-weight:500;font-size:.75rem}
.rowlist .meta{font-family:var(--font-mono);font-size:.65rem;color:var(--text-dim);white-space:nowrap;text-align:right;line-height:1.6}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.5rem;list-style:none;padding:0;margin:0}
.grid a{display:block;padding:.6rem .75rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);text-decoration:none;color:var(--text);font-weight:700;font-size:.9rem}
.grid a small,.grid .tile small{display:block;font-family:var(--font-mono);font-size:.625rem;color:var(--text-dim);font-weight:500;margin-top:.15rem}
.ptable{width:100%;border-collapse:collapse;font-size:.875rem}
.ptable th{font-family:var(--font-mono);font-size:.625rem;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--text-dim);text-align:left;padding:0 0 .4rem;border-bottom:1px solid var(--border)}
.ptable td{padding:.5rem 0;border-top:1px dashed var(--border);vertical-align:top;font-weight:600;overflow-wrap:anywhere}
.ptable tbody tr:first-child td{border-top:0}
.ptable .num{font-family:var(--font-mono);font-size:.8125rem;font-weight:500;text-align:right;white-space:nowrap;padding-left:.8rem}
.ptable th.num{font-size:.625rem;font-weight:600}
.ptable .num small{color:var(--text-dim)}
.pl-q{width:100%;min-height:44px;padding:.6rem .75rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);color:var(--text);font:inherit;font-size:16px;margin-bottom:.8rem}
.grid .tile{display:block;padding:.6rem .75rem;border:1px dashed var(--border);border-radius:var(--radius-sm);color:var(--text);font-weight:700;font-size:.9rem}
.statenav{font-family:var(--font-mono);font-size:.7rem;line-height:1.9;color:var(--text-dim)}
.statenav a{color:var(--accent);text-decoration:none}
form label{display:block;font-family:var(--font-mono);font-size:.625rem;letter-spacing:.09em;text-transform:uppercase;color:var(--text-dim);margin:.7rem 0 .3rem}
form input{width:100%;min-height:44px;padding:.6rem .75rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);color:var(--text);font:inherit;font-size:16px}
form button{margin-top:.9rem;cursor:pointer}
.ok{color:var(--accent2);font-weight:600;font-size:.875rem}.err{color:var(--red);font-weight:600;font-size:.875rem}
.gone-card{border-left:3px solid var(--red)}
.lots th.num{white-space:normal}
.yardh{font-weight:700;font-size:.875rem;margin:.9rem 0 .2rem;overflow-wrap:anywhere}
.yardh:first-child{margin-top:0}
.yardh a{color:var(--accent);text-decoration:none}
.yardh span{color:var(--text-dim);font-weight:500}
.trimw{font-family:var(--font-mono);font-size:.7rem;font-weight:600;color:var(--text-dim);letter-spacing:.04em}
.section a{color:inherit;text-decoration:none}
.fit{padding:.85rem 0;border-top:1px dashed var(--border)}
.fit:first-child{border-top:0;padding-top:0}.fit:last-child{padding-bottom:0}
.fit h3{font-size:.9375rem;font-weight:700;letter-spacing:-.01em;line-height:1.3;margin:0}
.fit ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(7.25rem,1fr));gap:.4rem;list-style:none;margin:.5rem 0 0;padding:0}
.fit li a{display:flex;flex-direction:column;justify-content:center;min-height:48px;padding:.4rem .7rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);color:var(--text);text-decoration:none;font-weight:700;font-size:.875rem;line-height:1.3}
.fit li a:hover{border-color:var(--accent);color:var(--accent)}
.fit li small{font-family:var(--font-mono);font-size:.65rem;font-weight:500;color:var(--text-dim)}
.fit p{color:var(--text-dim);font-size:.75rem;line-height:1.5;margin:.45rem 0 0}
.fit p.fit-on{color:var(--text);font-size:.875rem}
.fit p a,.fit h3 a{color:var(--accent);text-decoration:none;font-weight:600}
.fit h3 a{font-weight:700}
.fit-h{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 .75rem}
.fit-h a{display:inline-flex;align-items:center;min-height:32px;color:var(--accent);font-weight:600;font-size:.8125rem;text-decoration:none}
.fit-h a:hover{text-decoration:underline}
.fl,.fl-key{list-style:none;margin:0;padding:0}
.fl-key{display:flex;flex-wrap:wrap;gap:.3rem 1rem;margin-bottom:.9rem;font-size:.75rem;color:var(--text-dim)}
.fl-key li{display:flex;align-items:center;gap:.4rem}
.fl-key i{width:12px;height:12px;border-radius:2px}
.fl li+li{margin-top:.85rem}
.fl-h{display:flex;justify-content:space-between;gap:.8rem;font-size:.9375rem;line-height:1.3}
.fl-h span{font-family:var(--font-mono);font-weight:700}
.fl-bar{display:flex;gap:2px;height:14px;margin:.3rem 0 .25rem}
.fl-bar i{min-width:2px}
.fl-bar i:last-child{border-radius:0 4px 4px 0}
.fl p{margin:0;font-size:.75rem;line-height:1.4;color:var(--text-dim)}
.fl-bar .same,.fl-key .same{background:var(--accent)}
.fl-bar .both,.fl-key .both{background:var(--accent);opacity:.55}
.fl-bar .new,.fl-key .new{background:var(--border)}
`;

const PIN = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';

/* JSON-LD goes in <head>. "<" is escaped so a yard or model name can never
 * close the script element. */
const ldScript = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
const ldBreadcrumb = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], n) => ({ '@type': 'ListItem', position: n + 1, name, item })) });
const ldItemList = (name, items) => ({ '@context': 'https://schema.org', '@type': 'ItemList', name, numberOfItems: items.length, itemListElement: items.map(([nm, url], n) => ({ '@type': 'ListItem', position: n + 1, name: nm, url })) });
/** Scan time → HTTP date for Last-Modified ('' when the stamp is unusable). */
const httpDate = (iso) => { const d = new Date(iso || NaN); return isNaN(d) ? '' : d.toUTCString(); };

function layout({ title, desc, canonical, body, status = 200, robots = 'index,follow', cache = 300, ogTitle, ogDesc, type = 'website', spec = 'SELF-SERVICE YARD INTEL', appArg, ld = [], lastModified, utm = null, tail = '', image = OG_IMAGE }) {
  // The header's "Open the app" is a button into the app too: tagged like the
  // page's own buttons when the page says what it is (utm: [medium, campaign]).
  const openHref = utm ? appHref(utm[0], utm[1]) : `${SITE}/`;
  const modified = status === 200 ? httpDate(lastModified) : '';
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${robots}"><meta name="theme-color" content="#F4F2EC" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#1C1C1A" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="${esc(canonical)}">
<meta name="apple-itunes-app" content="app-id=6817126581, app-argument=${esc(appArg || canonical)}">
<link rel="icon" href="${SITE}/favicon.ico?v=4" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="${SITE}/favicon-32.png?v=4"><link rel="apple-touch-icon" href="${SITE}/apple-touch-icon.png?v=4">
<meta property="og:type" content="${type}"><meta property="og:site_name" content="YardScout">
<meta property="og:title" content="${esc(ogTitle || title)}"><meta property="og:description" content="${esc(ogDesc || desc)}">
<meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(ogTitle || title)}"><meta name="twitter:description" content="${esc(ogDesc || desc)}"><meta name="twitter:image" content="${image}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Saira+Stencil+One&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${SITE}/styles.css">
<script>try{var t=localStorage.getItem('ys_theme');if(t=='dark'||t=='light')document.documentElement.setAttribute('data-theme',t);}catch(e){}</script>
<style>${CSS}</style>${ld.map(ldScript).join('')}</head>
<body>
<header>
  <div class="header-row">
    <a href="${SITE}/" aria-label="YardScout home" style="display:block"><svg class="brand-mark" viewBox="4 29 122 72" aria-hidden="true"><g fill="var(--mark-rim)"><circle cx="40" cy="65" r="36"/><circle cx="90" cy="65" r="36"/></g><g fill="#1095AF"><circle cx="40" cy="65" r="32"/><circle cx="90" cy="65" r="32"/></g><g transform="translate(65 64) scale(0.88) translate(-66.5 -63)"><path d="M16 76 V62 Q16 59 19 59 H35 L46 44.5 Q47 43.5 49 43.5 H79 Q81 43.5 82 44.5 L92 58 L110 60 Q114 60.5 114 63 V76 Q114 79 111 79 H106 A10 10 0 0 0 86 79 H44 A10 10 0 0 0 24 79 H19 Q16 79 16 76 Z" fill="#1C1C1A"/><path d="M49 46.8 H78.3 L88 57.4 H46.6 L44 54.2 Z" fill="#1095AF"/><rect x="63" y="46" width="2.6" height="12" fill="#1C1C1A"/><g fill="#1C1C1A"><circle cx="34" cy="80" r="8"/><circle cx="96" cy="80" r="8"/></g><g fill="#1095AF"><circle cx="34" cy="80" r="3.2"/><circle cx="96" cy="80" r="3.2"/></g></g></svg></a>
    <div class="wordmark"><p class="wm-name"><a href="${SITE}/" style="color:inherit;text-decoration:none">Yard<span class="wm-scout">Scout</span></a></p><span class="head-spec">${esc(spec)}</span></div>
  </div>
  <div style="display:flex;align-items:center;gap:0.5rem">
    <button type="button" id="theme-toggle" class="theme-toggle" title="Switch light / dark" aria-label="Switch light or dark theme"><svg class="ico ico-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg><svg class="ico ico-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>
    <a class="btn" href="${esc(openHref)}"${utm ? ' rel="nofollow"' : ''} data-app-path="/open" data-fallback="store" style="text-decoration:none">Open the app</a>
  </div>
</header>
<script>
/* "Open the app" buttons. iOS only hands a link to the app when it comes
 * from ANOTHER domain, so iPhone buttons point at www.yardscout.io (a
 * separate domain to iOS; the Worker sends it on to the web or the store
 * when the app isn't installed). Android uses an intent link with a
 * browser fallback. Desktop keeps the plain web link. The button's utm_*
 * tags ride along (2026-12-17): on the www link, which the Worker passes on,
 * and as Play's install referrer on the Android store fallback. */
document.addEventListener('DOMContentLoaded',function(){var ua=navigator.userAgent||'',ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1),and=/Android/.test(ua);if(!ios&&!and)return;
var PLAY='${PLAY_URL}';document.querySelectorAll('a[data-app-path]').forEach(function(a){var p=a.getAttribute('data-app-path'),web=a.getAttribute('href');
var u=((web.split('#')[0].split('?')[1])||'').split('&').filter(function(k){return /^utm_[a-z]+=/.test(k);}).join('&');
if(ios){a.href='https://www.yardscout.io'+p+(p.indexOf('?')<0?'?':'&')+'app=1'+(u?'&'+u:'');}
else{var fb=a.getAttribute('data-fallback')=='store'?PLAY+(u?'&referrer='+encodeURIComponent(u):''):web;a.href='intent://yardscout.io'+p+'#Intent;scheme=https;package=io.yardscout.app;S.browser_fallback_url='+encodeURIComponent(fb)+';end';}});});
</script>
<script>
(function(){var b=document.getElementById('theme-toggle');if(!b)return;b.addEventListener('click',function(){var h=document.documentElement,p=h.getAttribute('data-theme');var cur=(p=='dark'||p=='light')?p:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var n=cur=='dark'?'light':'dark';h.setAttribute('data-theme',n);try{localStorage.setItem('ys_theme',n);}catch(e){}});})();
</script>
<main class="share-main">
${body}
</main>${tail}${assistantRefScript()}</body></html>`;
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': `public, max-age=${cache}`,
      // The scan the page was rendered from: true every 4 hours.
      ...(modified ? { 'last-modified': modified } : {}),
    },
  });
}

function storesLine() {
  return `<p class="stores">Arrival alerts live in the app: <a href="${IOS_URL}">iPhone</a> · <a href="${PLAY_URL}">Android</a> · or use the <a href="${SITE}/">web version</a>.</p>`;
}
/** A path segment as typed; '' when it is not valid percent-encoding. */
function safeDecode(s) { try { return decodeURIComponent(s || '').trim(); } catch (e) { return ''; } }
/** "Toyotas", "Lexuses", "Mercedes-Benzes": make names in a count headline. */
const makePlural = (mk) => mk + (/(s|x|z|ch|sh)$/i.test(mk) ? 'es' : 's');
/** Where a yard sits in the /junkyards tree (its state and city pages), for
 * breadcrumbs and links. Null when the index is unavailable or the yard is
 * not in it, so callers simply leave those links out. The city here is the
 * page city (LKQ's store nicknames folded into the real city). */
function yardPlace(idx, loc) {
  const y = idx && idx.byLoc.get(loc);
  const st = y && idx.states.get(stateSlug(y.state));
  if (!st) return null;
  const stateUrl = `${SITE}/junkyards/${st.slug}`;
  const city = st.cities.get(slugify(y.city)) || null;
  const cityUrl = city ? `${stateUrl}/${city.slug}` : '';
  const crumbs = [['Junkyards', SITE + '/junkyards'], [st.name, stateUrl]];
  if (city) crumbs.push([city.name, cityUrl]);
  return { y, st, city, stateUrl, cityUrl, crumbs };
}
/** Breadcrumb trail as the page's kicker line: links, then the current page. */
const crumbKicker = (crumbs, tail) => `<p class="kicker">${crumbs.map(([n, u]) => `<a href="${esc(u)}">${esc(n)}</a>`).join(' · ')}${tail ? ' · ' + esc(tail) : ''}</p>`;
/** Hub links for pages with nothing more specific to offer (gone car, 404s). */
const HUB_LINKS = `<p class="links"><a href="${SITE}/junkyards">Junkyards by state</a> · <a href="${SITE}/yards">All covered yards</a> · <a href="${SITE}/landed">What landed this week</a> · <a href="${SITE}/prices">Yard price lists</a></p>`;


function carCard({ name, yardName, where, row, metaHtml, specs, clock, href, badge }) {
  const inner = `<div class="car-header"><div style="min-width:0;">
      ${name ? `<div class="car-name">${esc(name)}</div>` : ''}
      <div class="live-card-location">${PIN} <span class="loc-name">${esc(yardName)}</span>${where ? ' <span class="dist">&middot; ' + esc(where) + '</span>' : ''}${row ? '<span class="live-card-row">Row ' + esc(row) + '</span>' : ''}</div>
      ${metaHtml ? `<div class="car-meta">${metaHtml}</div>` : ''}
      ${specs ? `<div class="car-meta car-specs">${esc(specs)}</div>` : ''}
      ${clock ? `<div class="lot-clock${clock.soon ? ' lot-clock-soon' : ''}">${esc(clock.short)}</div>` : ''}
    </div>${badge ? `<div class="car-badges"><span class="badge badge-new">${esc(badge)}</span></div>` : ''}</div>`;
  return `<div class="car-card match-card" style="--tier-color:var(--accent);">${href ? `<a class="car-link" href="${href}">${inner}</a>` : inner}</div>`;
}

/* A VIN or a scan's own id for a car without one. Until 2026-12-28 at most 32
 * letters, digits and dashes: 5,628 cars on the lots had "Not a car link". */
const CAR_KEY = /^[\w .#?/-]{1,100}$/;
export async function renderCarPage(token) {
  token = safeDecode(token);
  if (!CAR_KEY.test(token)) {
    return layout({ title: 'YardScout', desc: 'Live self-service junkyard inventory.', canonical: SITE + '/', status: 404, robots: 'noindex', body: `<div class="car-card gone-card"><h1 class="car-name">Not a car link</h1><div class="share-sub" style="margin:.4rem 0 0">Car links look like yardscout.io/car/&lt;VIN or id&gt;.</div></div>${HUB_LINKS}` });
  }
  const canonical = `${SITE}/car/${encodeURIComponent(token)}`;
  // The three index files only add links (city and state, model, which years
  // fit), so a failed load never fails the page.
  const [det, dir, idx, midx, fidx] = await Promise.all([apiJson('/v1/vehicles/' + encodeURIComponent(token), 300).catch(() => ({ status: 502, data: null })), apiJson('/v1/yards', 300), junkyardIndex().catch(() => null), modelIndex().catch(() => null), fitsIndex().catch(() => null)]);

  // Only the API's own "not in the inventory" says that a car is gone. Until
  // 2026-12-28 every failed call did (145 were cut off on 12-18 alone).
  if (!det.data && det.status !== 404 && det.status !== 400) {
    return layout({ title: 'YardScout', desc: 'Live self-service junkyard inventory.', canonical, status: 503, robots: 'noindex', cache: 0, body: '<div class="car-card"><h1 class="car-name">Briefly unavailable</h1><div class="share-sub" style="margin:.4rem 0 0">This car could not be read just now. Try again in a minute.</div></div>' });
  }
  if (!det.data || !det.data.vehicle) {
    // A car that was shared and then pulled/crushed is the normal case here,
    // not an error — say so and turn it into the alert pitch. The inventory
    // keeps no record of a car once it is gone, so its yard and make are not
    // known here; the links go to the hub pages instead.
    return layout({
      title: 'This car is no longer listed — YardScout',
      desc: 'It was likely pulled or crushed. YardScout can alert you when the next one lands at a yard near you.',
      canonical, status: 404, robots: 'noindex', cache: 120, spec: 'GONE FROM THE YARD LIST',
      body: `<p class="kicker">Gone from the yard list</p><h1 class="share-h">This car is no longer listed</h1>
<p class="share-sub">Yards drop a car from their published inventory when it's pulled or crushed. The link may also be older than the inventory we keep.</p>
<div class="cta">${appBtn(appHref('car', 'gone', '#tab=alerts'), 'Watch for the next one', true)}${appBtn(appHref('car', 'gone'), 'Search what\'s in the yards now')}</div>
${HUB_LINKS}${storesLine()}`,
      utm: ['car', 'gone'],
    });
  }

  const d = det.data; const v = d.vehicle; const y = d.yard || {};
  const yf = (dir.data && dir.data.yardFields) || [];
  const yrow = dir.data && dir.data.yards && dir.data.yards[y.id];
  const avg = yrow ? yrow[yf.indexOf('avgLifespanDays')] : null;
  const basis = yrow ? yrow[yf.indexOf('lifespanBasis')] : null;
  // The yard's own list has not changed for a while: say so, and drop the
  // countdown against the typical stay (the list itself may be behind).
  const list = yardListOf(yf, yrow);
  const listStale = !!yardListSentence(list);
  // Days counted to the yard's own today; a car dated after it is "coming".
  const dayN = yardDays(v.dateAdded, y.state);
  const ahead = dayN != null && dayN < 0;
  const daysOn = dayN == null ? null : Math.max(0, dayN);
  const cw = ahead
    ? { line: `Listed as coming ${fmtDate(v.dateAdded)}. The yard lists some cars the evening before it sets them out, so this one is not on the lot yet.`, soon: false, left: null }
    : crushWindow(daysOn, avg, basis);
  const name = `${v.year} ${v.make} ${v.model}`.trim();
  const yardName = y.location || 'a covered yard';
  const place = y.location ? yardPlace(idx, y.location) : null;
  const where = [(place && place.city && place.city.name) || y.city, y.state].filter(Boolean).join(', ');
  const key = v.vin || String(v.id);
  const vp = Array.isArray(d.vpic) ? d.vpic : [];
  const trim = vp[0] && vp[1] === 'usable' ? vp[0] : '';
  const drive = vp[3] ? String(vp[3]).split('/')[0] : '';
  const yardHref = y.location ? `${SITE}/yard/${slugify(yardName)}` : `${SITE}/yards`;
  const makeHref = v.make ? `${SITE}/landed/${slugify(v.make)}` : '';
  const isNew = !ahead && daysOn != null && daysOn <= 7 && !yardListHeld(list, v.dateAdded);
  const modelHref = modelPageUrl(midx, v.make, v.model);
  const fitsHref = fitsPageByName(fidx, v.make, v.model);

  const descBits = [`${name} at ${yardName}`];
  if (v.row) descBits.push(`Row ${v.row}`);
  if (v.dateAdded) descBits.push(`${ahead ? 'coming' : 'set out'} ${fmtDate(v.dateAdded)}`);
  if (listStale) descBits.push(`yard list unchanged since ${fmtDate(list.changedAt)}, call before you go`);
  else if (!ahead && daysOn != null && avg) descBits.push(cw.left > 0 ? `~${cw.left} days left at this yard's typical pace` : 'past this yard\'s typical stay');
  const desc = descBits.join(' · ') + '. Live self-service yard inventory on YardScout.';

  const meta = [v.dateAdded ? (ahead ? `Coming ${esc(fmtDate(v.dateAdded))} &middot; not on the lot yet` : `Set out ${esc(fmtDate(v.dateAdded))}`) : 'Set-out date not published',
    v.vin ? `&middot; VIN ${esc(v.vin)}` : ''].join(' ');
  const shortClock = ahead ? null : avg && daysOn != null && !listStale
    ? { short: daysOn > avg ? `On the lot ${daysOn} days · past the ~${avg} typical` : `Day ${daysOn + 1} on the lot · ~${avg} typical ${basis === 'yard' ? 'at this yard' : basis === 'chain' ? 'for this chain' : 'across yards'}`, soon: cw.soon }
    : (daysOn != null ? { short: `Day ${daysOn + 1} on the lot`, soon: false } : null);

  // The price list is a page of its own (/prices/...), linked from here: the
  // same few hundred rows used to be repeated on every car page of a chain.
  const [yardSite, price] = [await yardSiteFor(yardName), y.location ? await yardPriceLink(yardName) : null];
  const carSite = pypCarUrl(yardSite, v);
  const siteUrl = carSite ? carSite.url : yardSite;
  const yardLinks = (siteUrl || price)
    ? `<p class="share-sub" style="margin:.2rem 0 .4rem">${siteUrl ? `<a href="${esc(siteUrl)}" target="_blank" rel="noopener">${carSite && carSite.tier === 1 ? 'This car on the yard\'s own site' : 'Yard\'s own inventory page'} &#8599;</a>` : ''}${siteUrl && price ? ' &middot; ' : ''}${price ? `<a href="${price.url}">${esc(price.label)} price list</a>` : ''}</p>` : '';
  // Breadcrumb: Junkyards > State > City > Yard > this car.
  const trail = [...(place ? place.crumbs : [['Junkyards', SITE + '/junkyards']]), ...(y.location ? [[yardName, yardHref]] : [])];
  const more = [
    modelHref ? `<a href="${modelHref}">Every ${esc(v.make)} ${esc(v.model)} set out this week, by state</a>` : '',
    y.location ? `<a href="${yardHref}">${esc(yardName)} inventory</a>` : '',
    makeHref ? `<a href="${makeHref}">${esc(v.make)} arrivals at self-service yards this week</a>` : '',
    place && place.city ? `<a href="${place.cityUrl}">Junkyards in ${esc(place.city.name)}, ${esc(place.st.code)}</a>` : '',
  ].filter(Boolean).join(' · ');
  // What an assistant can quote, in plain sentences near the top: the car,
  // the yard and its town, the row, the yard's own date, the yard's typical
  // stay, and when we read the list. Exact dates only (seo/assistant-pages).
  const pname = y.location ? yardPageName(yardName) : yardName;
  const specs = [trim, drive].filter(Boolean).join(', ');
  const facts = [`${name}${specs ? ` (${specs})` : ''} at ${pname}${where ? ` in ${where}` : ''}${v.row ? `, row ${v.row}` : ''}.`,
    !v.dateAdded ? 'The yard does not publish the date it set this car out.'
      : ahead ? `The yard lists it as coming ${fmtDate(v.dateAdded)}: it is not on the lot yet.`
      : `The yard set it out on ${fmtDate(v.dateAdded)}.`,
    listStale ? yardListSentence(list) : stayLine(avg, basis),
    `Inventory as of ${fmtStamp(d.scrapedAt)}, from the yard's own published list.`].filter(Boolean).join(' ');
  // The one thing only the app does for this reader: watch for the next one.
  const nextName = [v.year, v.make, v.model].filter(Boolean).join(' ');
  const watchHash = `#watch=${encodeURIComponent(v.make || '')}|${encodeURIComponent(v.model || '')}${v.year ? '|' + encodeURIComponent(v.year) : ''}`;
  const body = `${crumbKicker(trail)}
<h1 class="share-h">${esc(name)} at ${esc(yardName)}</h1>
<p class="share-sub" id="facts">${esc(facts)}</p>
${carCard({ name: '', yardName, where, row: v.row, metaHtml: meta, specs: [trim, drive].filter(Boolean).join(' · '), clock: shortClock, badge: isNew ? 'New' : '' })}
<div class="car-card">
${listStale ? yardListNote(list) : `<div class="clock${cw.soon ? ' soon' : ''}">${esc(cw.line)}${ahead ? '' : `<small>Based on how long departed cars sat on this lot before they left — an estimate, not a schedule. Call the yard before a long drive.</small>`}</div>`}
</div>
${yardLinks}
${fitsHref ? `<p class="links">Will a part from it fit yours? <a href="${fitsHref}">Which ${esc(v.make)} ${esc(v.model)} years share headlights, mirrors and more</a></p>` : ''}
<div class="section">In the app</div>
<p class="share-sub">YardScout reads every tracked yard's published list every 4 hours. Set an alert and it tells you when another ${esc(nextName)} is set out at a yard near you.</p>
<div class="cta">${v.make && v.model ? appBtn(appHref('car', `${v.make} ${v.model}`, watchHash), `Get an alert when another ${esc(nextName)} lands near you`, true) : ''}${appBtn(appHref('car', `${v.make} ${v.model}`, `#car=${encodeURIComponent(key)}`), 'Open in YardScout', !(v.make && v.model), ` data-app-path="/car/${encodeURIComponent(key)}"`)}</div>
${more ? `<p class="links">${more}</p>` : ''}
${storesLine()}
<p class="note">Row and set-out date come straight from the yard's own published list, refreshed every 4 hours (inventory as of ${esc(fmtStamp(d.scrapedAt))}). Yards track cars, not the parts still on them — a car that has sat a while may be picked over.</p>`;

  return layout({ title: `${name} at ${yardName}${where ? ` (${where})` : ''} — YardScout`, ogTitle: `${name}${v.row ? ' · Row ' + v.row : ''} · ${yardName}`, desc, canonical, body, type: 'article', spec: `${where || 'SELF-SERVICE YARD'} · ROW ${v.row || '—'}`, ld: [ldBreadcrumb([...trail, [name, canonical]])], lastModified: d.scrapedAt, utm: ['car', `${v.make} ${v.model}`] });
}

export async function renderYardPage(slug) {
  slug = safeDecode(slug).toLowerCase();
  // The three index files only add links (city, state, nearest yards, model,
  // which years fit), so a failed load never fails the page.
  const [dirRes, jidx, midx, fidx] = await Promise.all([apiJson('/v1/yards', 300), junkyardIndex().catch(() => null), modelIndex().catch(() => null), fitsIndex().catch(() => null)]);
  const dir = dirRes.data;
  if (!dir) return layout({ title: 'YardScout', desc: 'Live self-service junkyard inventory.', canonical: SITE + '/', status: 503, robots: 'noindex', cache: 60, body: '<div class="car-card"><h1 class="car-name">Inventory is briefly unavailable</h1><div class="share-sub" style="margin:.4rem 0 0">Try again in a minute.</div></div>' });
  const yf = dir.yardFields || [];
  const iLoc = yf.indexOf('location');
  const idx = dir.yards.findIndex((y) => slugify(y[iLoc]) === slug);
  if (idx < 0) {
    return layout({ title: 'Yard not found — YardScout', desc: 'We don\'t cover a yard by that name yet.', canonical: SITE + '/', status: 404, robots: 'noindex', cache: 120, body: `<h1 class="share-h">We don't cover that yard yet</h1><p class="share-sub">YardScout tracks ${dir.yards.length} self-service yards. Missing one? Ask on the <a href="${SITE}/yards#request">coverage page</a>.</p><div class="cta"><a class="btn btn-primary" href="${SITE}/yards">See covered yards</a></div>${HUB_LINKS}` });
  }
  const y = dir.yards[idx];
  const name = y[iLoc]; const state = y[yf.indexOf('state')];
  const place = yardPlace(jidx, name);
  const city = (place && place.city && place.city.name) || y[yf.indexOf('city')];
  const avg = y[yf.indexOf('avgLifespanDays')]; const basis = y[yf.indexOf('lifespanBasis')];
  const list = yardListOf(yf, y);
  const canonical = `${SITE}/yard/${slug}`;
  const shard = (await apiJson('/v1/inventory/shard/' + idx, 900)).data;
  // No shard is "we could not read the lot", never "0 cars on the lot".
  if (!shard || !Array.isArray(shard.vehicles)) return layout({ title: `${name} — YardScout`, desc: 'Live self-service junkyard inventory.', canonical, status: 503, robots: 'noindex', cache: 60, body: `<div class="car-card"><h1 class="car-name">${esc(name)}: inventory is briefly unavailable</h1><div class="share-sub" style="margin:.4rem 0 0">Try again in a minute.</div></div>` });
  // /v1/yards doesn't carry the row layout; this is the documented order
  // (backend/src/inventory.js) and only ever grows at the end.
  const f = dir.fields || ['id', 'vin', 'year', 'make', 'model', 'row', 'dateAdded', 'yard', 'partSet', 'maxValue', 'premium'];
  const iYear = f.indexOf('year'), iMake = f.indexOf('make'), iModel = f.indexOf('model'), iRow = f.indexOf('row'), iDate = f.indexOf('dateAdded'), iVin = f.indexOf('vin'), iId = f.indexOf('id');
  const rows = shard.vehicles;
  const total = rows.length;
  // New arrivals leave out a frozen list's cars and those that came in with
  // its flush (yardListHeld); they are still counted on the lot.
  // Counted to the yard's own today. A car the yard dates after it is
  // "coming" (listed the evening before): not in the set-out count, listed
  // apart with its day.
  const today = yardToday(state);
  const since = minusDays(today, 7);
  const byNewest = (a, b) => String(b[iDate]).localeCompare(String(a[iDate])) || String(a[iMake]).localeCompare(String(b[iMake]));
  // Thousands of cars share a few dozen dates: each date is worked out once.
  const daysByDate = new Map();
  const daysOf = (r) => {
    const date = r[iDate];
    let d = daysByDate.get(date);
    if (d === undefined) daysByDate.set(date, d = yardDays(date, state));
    return d;
  };
  const recent = rows.filter((r) => { const d = daysOf(r); return d != null && d >= 0 && d <= 7 && !yardListHeld(list, r[iDate]); }).sort(byNewest);
  const coming = rows.filter((r) => { const d = daysOf(r); return d != null && d < 0 && !yardListHeld(list, r[iDate]); }).sort(byNewest).reverse();
  const comingDays = [...new Set(coming.map((r) => fmtDate(r[iDate])))];
  const where = [city, state].filter(Boolean).join(', ');
  // A yard that publishes no set-out dates has no "new this week" figure at
  // all, which is different from zero new cars.
  const dated = rows.some((r) => daysOf(r) != null);
  const pname = yardPageName(name);   // "LKQ Pick Your Part Wichita" for "Pick Your Part - Wichita"
  const headline = `${pname} inventory`;
  const shareHeadline = `What's at ${pname} this week`;
  const title = `${pname} inventory: ${plural(total, 'car')} on the lot${dated ? `, ${recent.length.toLocaleString()} new this week` : ''}${where ? ` (${where})` : ''}`;
  // What is on the lot, counted in one pass over the shard the page already
  // holds (the largest is ~2,000 rows): cars per make, and per make + model
  // with the span of model years. Counts only: the car-by-car list, search
  // and filters stay in the app.
  const TOP_MAKES = 12, TOP_MODELS = 15;
  const makeCount = new Map(), modelStat = new Map();
  for (const r of rows) {
    const mk = String(r[iMake] || '').trim();
    if (!mk) continue;
    makeCount.set(mk, (makeCount.get(mk) || 0) + 1);
    const md = String(r[iModel] || '').trim();
    if (!md) continue;
    const k = mk + '\u0000' + md;
    let s = modelStat.get(k);
    if (!s) modelStat.set(k, s = { label: md.toLowerCase() === mk.toLowerCase() ? mk : `${mk} ${md}`, mk, md, url: '', n: 0, lo: Infinity, hi: -Infinity });
    s.n++;
    const yr = +r[iYear];
    if (yr > 1900 && yr < 2100) { if (yr < s.lo) s.lo = yr; if (yr > s.hi) s.hi = yr; }
  }
  const allMakes = [...makeCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const topMakes = allMakes.slice(0, TOP_MAKES);
  const topModels = [...modelStat.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).slice(0, TOP_MODELS);
  for (const s of topModels) s.url = modelPageUrl(midx, s.mk, s.md);   // only the models shown need their page's address
  const years = (s) => (s.lo > s.hi ? '' : s.lo === s.hi ? String(s.lo) : `${s.lo}–${s.hi}`);
  const makeBits = allMakes.slice(0, 3).map(([mk, n]) => `${mk} ${n.toLocaleString()}`).join(', ');
  const desc = `${total.toLocaleString()} cars on the lot at ${pname}${where ? ' (' + where + ')' : ''}${makeBits ? `: ${makeBits}${allMakes.length > 3 ? ` and ${plural(allMakes.length - 3, 'more make')}` : ''}` : ''}. ${dated ? `${recent.length.toLocaleString()} set out in the last 7 days. ` : ''}${avg ? `Cars typically last ~${avg} days here. ` : ''}Live inventory, refreshed every 4 hours.`;
  const ogDesc = `${total.toLocaleString()} cars on the lot at ${pname}${where ? ' (' + where + ')' : ''}${dated ? `, ${recent.length.toLocaleString()} set out in the last 7 days` : ''}${avg ? `, cars typically last ~${avg} days here` : ''}. Live list, refreshed every 4 hours.`;
  // The five nearest other tracked yards, by straight-line distance.
  const nearest = place && place.y.lat != null
    ? jidx.all.filter((o) => o !== place.y).map((o) => [miles(place.y, o), o]).filter(([d]) => Number.isFinite(d))
      .sort((a, b) => a[0] - b[0]).slice(0, 5).map(([, o]) => o)
    : [];
  // A taste, not a search tool: the full list (and filters) live in the app.
  const SHOW = 30;
  const item = (r) => {
    const key = r[iVin] || String(r[iId]);
    const car = `${r[iYear]} ${r[iMake]} ${r[iModel]}`.trim();
    return `<li><a href="${SITE}/car/${encodeURIComponent(key)}">${esc(car)}</a><span class="meta">${r[iRow] ? 'Row ' + esc(r[iRow]) + '<br>' : ''}${esc(yardDays(r[iDate], state) < 0 ? setOutWords(r[iDate], state) : fmtDate(r[iDate]))}</span></li>`;
  };
  const items = recent.slice(0, SHOW).map(item).join('');
  const comingItems = coming.slice(0, SHOW).map(item).join('');
  const [ySite, yPrices] = [await yardSiteFor(name), await yardPrices(name)];
  const lifeLine = avg
    ? `Cars typically last ~${avg} days here${basis === 'chain' ? ' (chain average)' : basis === 'all' ? ' (all-yards average)' : ''}, based on when departed cars arrived and left.`
    : 'Not enough departure history yet to estimate how long cars last here.';
  const noArrivals = dated
    ? 'No new set-outs in the last 7 days on the yard\'s published list.'
    : 'This yard doesn\'t publish set-out dates, so there\'s no arrivals list.';
  // A plain map link from the yard's coordinates (the scraper geocodes each
  // yard's street address).
  const lat = y[yf.indexOf('lat')], lng = y[yf.indexOf('lng')];
  const mapUrl = typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) ? `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lng}` : '';
  const outLinks = [
    ySite ? `<a href="${esc(ySite)}" target="_blank" rel="noopener">Yard's own inventory page &#8599;</a>` : '',
    yPrices ? `<a href="${yPrices.url}">${esc(yPrices.label)} price list</a>` : '',
    mapUrl ? `<a href="${mapUrl}" target="_blank" rel="noopener">Map &#8599;</a>` : '',
  ].filter(Boolean).join(' &middot; ');
  const stamp = esc(fmtStamp(dir.scrapedAt));
  // What an assistant can quote (seo/assistant-pages): the count, the
  // week's arrivals with exact dates, the top makes, the typical stay, and
  // when we last read the yard's own list. listReadAt is null when the
  // current scan read it (scraper/yard_freshness.py).
  const readAt = (list && list.readAt) || dir.scrapedAt;
  const top3 = allMakes.slice(0, 3).map(([mk, n]) => `${mk} ${n.toLocaleString()}`).join(', ');
  const summary = esc([
    `${plural(total, 'car')} ${total === 1 ? 'is' : 'are'} on the lot at ${pname}${where ? ` in ${where}` : ''}.`,
    dated ? `${recent.length.toLocaleString()} ${recent.length === 1 ? 'was' : 'were'} set out from ${fmtDate(since)} to ${fmtDate(today)}${coming.length ? `, and ${plural(coming.length, 'more car')} ${coming.length === 1 ? 'is' : 'are'} listed as coming ${comingDays.join(' and ')}` : ''}.` : 'The yard does not publish set-out dates.',
    top3 ? `Most common makes: ${top3}.` : '',
    stayLine(avg, basis),
    `We last read the yard's own list on ${fmtStamp(readAt)}.`,
  ].filter(Boolean).join(' '));
  const makesBlock = topMakes.length ? `<div class="section">On the lot now, by make <span>· ${plural(allMakes.length, 'make')}</span></div>
<ul class="grid">${topMakes.map(([mk, n]) => `<li><a href="${SITE}/landed/${slugify(mk)}">${esc(mk)}<small>${n.toLocaleString()} on this lot</small></a></li>`).join('')}</ul>
<p class="note" style="margin-top:.5rem">${allMakes.length > topMakes.length ? `The ${topMakes.length} most common of ${allMakes.length} makes on this lot. ` : ''}Each make links to its arrivals at every tracked yard this week.</p>` : '';
  const modelsBlock = topModels.length ? `<div class="section">Most common models on this lot <span>· ${modelStat.size > topModels.length ? `top ${topModels.length} of ${modelStat.size.toLocaleString()}` : plural(topModels.length, 'model')}</span></div>
<ul class="grid">${topModels.map((s) => { const inner = `${esc(s.label)}<small>${plural(s.n, 'car')}${years(s) ? ' · ' + years(s) : ''}</small>`; return `<li>${s.url ? `<a href="${s.url}">${inner}</a>` : `<span class="tile">${inner}</span>`}</li>`; }).join('')}</ul>
<p class="note" style="margin-top:.5rem">Cars on the lot and the span of their model years. Yards list cars, not the parts still on them.${fidx ? ` Not sure a part fits yours? <a href="${SITE}/fits">Which model years share a part</a>` : ''}</p>` : '';
  const placeLinks = place ? [
    place.city ? `<a href="${place.cityUrl}">Junkyards in ${esc(place.city.name)}, ${esc(place.st.code)}</a>` : '',
    `<a href="${place.stateUrl}">Junkyards in ${esc(place.st.name)}</a>`,
    `<a href="${SITE}/yards">All covered yards</a>`,
  ].filter(Boolean).join(' · ') : `<a href="${SITE}/junkyards">Junkyards by state</a> · <a href="${SITE}/yards">All covered yards</a>`;
  const body = `${place ? crumbKicker(place.crumbs, pname) : `<p class="kicker">Self-service yard · ${esc(where)}</p>`}
<h1 class="share-h">${esc(headline)}</h1>
<p class="share-sub" id="facts">${summary}</p>
${yardListNote(list)}
<div class="stats-bar"><div class="stat-card"><span class="label">On the lot</span><span class="value">${total.toLocaleString()}</span></div><div class="stat-card"><span class="label">New this week</span><span class="value accent">${dated ? recent.length.toLocaleString() : '—'}</span></div><div class="stat-card"><span class="label">Typical stay</span><span class="value">${avg ? '~' + avg + ' days' : '—'}</span></div></div>
<p class="share-sub">${esc(lifeLine)}${outLinks ? ' ' + outLinks : ''}</p>
${makesBlock}
${modelsBlock}
<div class="section">New arrivals: set out in the last 7 days <span>· ${dated ? recent.length.toLocaleString() : 'no dates published'}</span></div>
<div class="car-card">${items ? `<ul class="rowlist">${items}</ul>` : `<p style="margin:0;color:var(--text-dim);font-size:.875rem">${noArrivals}</p>`}${recent.length > SHOW ? `<p class="note">Showing the newest ${SHOW} of ${recent.length.toLocaleString()}. The full list is in the app.</p>` : ''}</div>
${coming.length ? `<div class="section">Coming: listed ahead of the yard's day <span>· ${coming.length.toLocaleString()}</span></div>
<div class="car-card"><ul class="rowlist">${comingItems}</ul><p class="note">The yard lists some cars the evening before it sets them out. These are not on the lot yet.${coming.length > SHOW ? ` Showing ${SHOW} of ${coming.length.toLocaleString()}.` : ''}</p></div>` : ''}
${commonPricesHtml(yPrices)}
<div class="section">In the app</div>
<p class="share-sub">The full list of ${plural(total, 'car')} here, with search and filters, is in YardScout. It reads this yard's list every 4 hours and can alert you when a car you want is set out here or at another yard near you.</p>
<div class="cta">${appBtn(appHref('yard', slug, '#tab=alerts'), 'Get an alert when a car you want lands here', true)}${appBtn(appHref('yard', slug, '#yard=' + encodeURIComponent(name)), 'Search this yard in YardScout')}</div>
${nearest.length ? `<div class="section">Nearest tracked yards</div>
<div class="car-card">${yardRows(nearest, place.y)}</div>` : ''}
<p class="links">${placeLinks}</p>
${storesLine()}
<p class="note">Straight from the yard's own published list, refreshed every 4 hours (inventory as of ${esc(fmtStamp(dir.scrapedAt))}). Row numbers and dates are the yard's; call ahead before a long drive.</p>`;
  return layout({ title: `${title} — YardScout`, ogTitle: shareHeadline, desc, ogDesc, canonical, body, cache: 900, spec: `${total.toLocaleString()} CARS ON ROW · ${where}`, ld: [ldBreadcrumb([...(place ? place.crumbs : [['Junkyards', SITE + '/junkyards']]), [pname, canonical]])], lastModified: dir.scrapedAt, utm: ['yard', slug] });
}

/** One sitemap entry. <lastmod> is the scan the page is rendered from (W3C
 * datetime, as the data files carry it); left out when there is no such
 * stamp rather than guessed. No <changefreq>: crawlers ignore it. */
function sitemapUrl(path, scrapedAt) {
  const mod = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/.test(scrapedAt || '') ? `<lastmod>${scrapedAt}</lastmod>` : '';
  return `<url><loc>${SITE}${path}</loc>${mod}</url>`;
}

/** /sitemap.xml and /sitemap-yards.xml (same body): the home page and every
 * indexable server-rendered page. Car pages are left out on purpose: each
 * one is gone within weeks, when the yard crushes the car. */
export async function renderSitemap() {
  const dir = (await apiJson('/v1/yards', 300)).data;
  if (!dir) return new Response('', { status: 503 });
  const iLoc = dir.yardFields.indexOf('location');
  const seen = new Set();
  const [landed, idx, midx, fidx] = await Promise.all([dataJson('landed.json', 900), junkyardIndex().catch(() => null), modelIndex().catch(() => null), fitsIndex().catch(() => null)]);
  const landedAt = landed && landed.scrapedAt;
  // The home page's own HTML changes with deploys, not scans: no lastmod.
  const urls = sitemapUrl('/')
    + junkyardSitemapUrls(idx)
    + sitemapUrl('/yards', landedAt) + sitemapUrl('/landed', landedAt)
    + (landed ? Object.entries(landed.makes).filter(([, m]) => m.total >= 20).map(([mk]) => sitemapUrl(`/landed/${slugify(mk)}`, landedAt)).join('') : '')
    + modelSitemapUrls(midx)
    + fitsSitemapUrls(fidx)
    + dir.yards.map((y) => slugify(y[iLoc])).filter((s) => s && !seen.has(s) && seen.add(s))
      .map((s) => sitemapUrl(`/yard/${s}`, dir.scrapedAt)).join('')
    + await priceSitemapUrls(idx).catch(() => '');
  const modified = httpDate(dir.scrapedAt);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600', ...(modified ? { 'last-modified': modified } : {}) },
  });
}

const STATE_NAMES = { AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',DC:'Washington DC' };

/** /yards — public coverage page: every tracked yard by state with counts,
 * recently added yards, and a request-a-yard form (POSTs to the API's
 * coverage endpoint with kind=yard). */
export async function renderYardsPage() {
  const [landed, added] = await Promise.all([dataJson('landed.json', 900), dataJson('yards_added.json', 900)]);
  if (!landed) return layout({ title: 'Covered yards — YardScout', desc: 'Self-service yards YardScout tracks.', canonical: SITE + '/yards', status: 503, robots: 'noindex', cache: 60, body: '<div class="car-card"><h1 class="car-name">Coverage list is briefly unavailable</h1></div>' });
  const byState = new Map();
  let totalCars = 0;
  for (const [loc, city, state, n, recent] of landed.yards) {
    if (!loc) continue;
    totalCars += n || 0;
    const st = state || '—';
    if (!byState.has(st)) byState.set(st, []);
    byState.get(st).push({ loc, city, n: n || 0, recent: recent || 0 });
  }
  const states = [...byState.keys()].sort((a, b) => (regionName(a) || a).localeCompare(regionName(b) || b));
  // US states and Canadian provinces are counted apart: "40 states" would be
  // wrong for 38 states and 2 provinces.
  const usCount = states.filter((st) => STATE_NAMES[st]).length, caCount = states.filter((st) => PROVINCE_NAMES[st]).length;
  const regions = `${plural(usCount, 'state')}${caCount ? ` and ${plural(caCount, 'Canadian province')}` : ''}`;
  const stateBlocks = states.map((st) => {
    const yards = byState.get(st).sort((a, b) => a.loc.localeCompare(b.loc));
    const page = stateSlug(st);
    return `<div class="section" id="${esc(st)}">${esc(regionName(st) || st)} <span>· ${yards.length} yard${yards.length === 1 ? '' : 's'}${page ? ` · <a href="${SITE}/junkyards/${page}">by city</a>` : ''}</span></div>
<div class="car-card"><ul class="rowlist">${yards.map((y) => `<li><a href="${SITE}/yard/${slugify(y.loc)}">${esc(y.loc)}${y.city ? `<span class="where">${esc(y.city)}</span>` : ''}</a><span class="meta">${y.n.toLocaleString()} cars<br>${y.recent} this week</span></li>`).join('')}</ul></div>`;
  }).join('');
  const newYards = (added || []).slice(0, 20);
  const stateNav = states.map((st) => `<a href="#${esc(st)}">${esc(st)}</a>`).join(' · ');
  const yardCount = landed.yards.filter((r) => r[0]).length;
  const desc = `${yardCount} self-service junkyards in ${regions}, ${totalCars.toLocaleString()} cars on the lots, scanned every 4 hours. Don't see your yard? Ask and it's usually in within a day or two.`;
  const yardList = states.flatMap((st) => byState.get(st)).map((y) => [y.loc, `${SITE}/yard/${slugify(y.loc)}`]);
  const body = `<p class="kicker">Coverage · <a href="${SITE}/junkyards">junkyards by state and city</a></p>
<h1 class="share-h">${yardCount} self-service junkyards with online inventory, by state</h1>
<div class="stats-bar"><div class="stat-card"><span class="label">Yards</span><span class="value">${yardCount}</span></div><div class="stat-card"><span class="label">${caCount ? 'States / provinces' : 'States'}</span><span class="value">${usCount}${caCount ? ' / ' + caCount : ''}</span></div><div class="stat-card"><span class="label">Cars on row</span><span class="value accent">${totalCars.toLocaleString()}</span></div></div>
<p class="share-sub">As of ${esc(fmtStamp(landed.scrapedAt))}. Coverage is limited to yards that publish their inventory online — phone-only yards can't be tracked.</p>
<div class="car-card" id="request"><div class="car-name">Missing your yard?</div>
<p class="share-sub" style="margin:.3rem 0 0">If it posts inventory online, it's usually added within a day or two.</p>
<form id="yard-req" onsubmit="return ysReq(event)">
<label for="yn">Yard name</label><input id="yn" name="yard" required maxlength="80" placeholder="e.g. U-Pull-It Des Moines">
<label for="yu">Inventory page URL</label><input id="yu" name="url" type="url" maxlength="300" placeholder="https://…">
<label for="yc">City, state</label><input id="yc" name="city" required minlength="4" maxlength="80" placeholder="Des Moines, IA">
<label for="ye">Your email (optional — we'll tell you when it's live)</label><input id="ye" name="email" type="email" maxlength="254">
<button class="btn btn-primary" type="submit">Ask for this yard</button> <span id="yard-req-msg" role="status"></span>
</form></div>
${newYards.length ? `<div class="section">Recently added</div><div class="car-card"><ul class="rowlist">${newYards.map((y) => `<li><a href="${SITE}/yard/${slugify(y.location)}">${esc(y.location)}${y.city ? `<span class="where">${esc([y.city, y.state].filter(Boolean).join(', '))}</span>` : ''}</a><span class="meta">added ${esc(fmtDate(y.added))}</span></li>`).join('')}</ul></div>` : ''}
<div class="section">By state</div><p class="statenav">${stateNav}</p>
${stateBlocks}
<div class="cta">${appBtn(appHref('yards', 'all'), 'Search near your zip', true)}<a class="btn" href="${SITE}/landed">What landed this week, by make</a></div>
${storesLine()}
<script>
async function ysReq(e){e.preventDefault();const f=e.target,m=document.getElementById('yard-req-msg');m.textContent='Sending…';m.className='';
const url=f.url.value.trim(),city=f.city.value.trim();
try{const r=await fetch('${API}/v1/coverage/request',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'yard',part:f.yard.value.trim().slice(0,80),note:[url,city].filter(Boolean).join(' · ').slice(0,500),city,email:f.email.value.trim()})});
const j=await r.json().catch(()=>({}));if(r.ok){m.textContent='Got it — thanks. We check requests every day.';m.className='ok';f.reset();}else{m.textContent=j.message||'Could not send — try again.';m.className='err';}}
catch(err){m.textContent='Could not send — try again.';m.className='err';}return false;}
</script>`;
  return layout({ title: `Self-service junkyards with online inventory: all ${yardCount} yards by state — YardScout`, ogTitle: `${yardCount} self-service junkyards tracked by YardScout`, desc, canonical: SITE + '/yards', body, cache: 900, spec: `${yardCount} YARDS · ${usCount} STATES · EVERY 4H`, ld: [ldItemList('Self-service junkyards YardScout tracks', yardList)], lastModified: landed.scrapedAt, utm: ['yards', 'all'] });
}

/** /landed and /landed/<make-slug> — what set out in the last 7 days, by
 * make, from docs/data/landed.json (written by every scan). The data-post
 * engine: "N 3rd-gen 4Runners landed this week" with row + yard, shareable. */
export async function renderLandedPage(slug) {
  // The model index only adds links (model pages), so a failed load never
  // fails the page.
  const [landed, midx, fidx] = await Promise.all([dataJson('landed.json', 900), modelIndex().catch(() => null), fitsIndex().catch(() => null)]);
  if (!landed) return layout({ title: 'What landed — YardScout', desc: '', canonical: SITE + '/landed', status: 503, robots: 'noindex', cache: 60, body: '<div class="car-card"><h1 class="car-name">Briefly unavailable</h1></div>' });
  const makes = Object.entries(landed.makes).filter(([, m]) => m.total >= 20);
  const stamp = esc(fmtStamp(landed.scrapedAt));
  if (!slug) {
    makes.sort((a, b) => b[1].recentCount - a[1].recentCount);
    // The week's total counts every make; the grid lists makes with 20+ cars
    // on the lots, and the page says how many set-outs that leaves out.
    const weekTotal = Object.values(landed.makes).reduce((n, m) => n + (m.recentCount || 0), 0);
    const unlisted = weekTotal - makes.reduce((n, [, m]) => n + m.recentCount, 0);
    // Yards that set a car out this week (not every tracked yard did).
    const activeYards = landed.yards.filter((r) => r[0] && r[4] > 0).length;
    // Model pages with the most set-outs this week (from the model index).
    const topModels = midx ? Object.entries(midx.makes).flatMap(([mk, e]) => (e.models || []).map(([md, s, total, week]) => ({ mk, md, url: `${SITE}/landed/${e.slug}/${s}`, total, week })))
      .filter((x) => x.week > 0).sort((a, b) => b.week - a.week || b.total - a.total || a.url.localeCompare(b.url)).slice(0, 24) : [];
    const topBlock = topModels.length ? `<div class="section">Top models this week <span>· by set-outs</span></div>
<ul class="grid">${topModels.map((x) => `<li><a href="${x.url}">${esc(x.mk)} ${esc(x.md)}<small>${x.week.toLocaleString()} this week · ${x.total.toLocaleString()} on lots</small></a></li>`).join('')}</ul>
<div class="section">Every make <span>· this week</span></div>` : '';
    // The quotable line (seo/assistant-pages): the count, the dates it
    // covers (the scraper keeps set-out dates on or after the scan's UTC day
    // minus `days`), the busiest makes, and the scan time.
    const scanDay = String(landed.scrapedAt || '').slice(0, 10);
    const top3 = Object.entries(landed.makes).filter(([, m]) => m.recentCount > 0).sort((a, b) => b[1].recentCount - a[1].recentCount || a[0].localeCompare(b[0])).slice(0, 3);
    const lead = [
      // "carry a set-out date", not "were set out": a yard may list the next
      // day's cars the evening before, and those are in the count.
      `${plural(weekTotal, 'car')} at ${plural(activeYards, 'self-service junkyard')} we track ${weekTotal === 1 ? 'carries' : 'carry'} a set-out date of ${fmtDate(minusDays(scanDay, landed.days))} or later on the yards' own lists (the ${landed.days} days to ${fmtDate(scanDay)}).`,
      top3.length ? `Most by make: ${top3.map(([mk, m]) => `${mk} ${m.recentCount.toLocaleString()}`).join(', ')}.` : '',
      `As of ${fmtStamp(landed.scrapedAt)}.`,
    ].filter(Boolean).join(' ');
    const body = `<p class="kicker">Last ${landed.days} days</p><h1 class="share-h">What landed in self-service junkyards this week</h1>
<p class="share-sub" id="facts">${esc(lead)}</p>
<div class="stats-bar"><div class="stat-card"><span class="label">Set out this week</span><span class="value accent">${weekTotal.toLocaleString()}</span></div><div class="stat-card"><span class="label">Yards with arrivals</span><span class="value">${activeYards}</span></div><div class="stat-card"><span class="label">Updated</span><span class="value value-sm">${stamp}</span></div></div>
<p class="share-sub">Every car that set out at a tracked self-service yard in the last ${landed.days} days, by make.${unlisted > 0 ? ` ${unlisted.toLocaleString()} more set out from makes with fewer than 20 cars on the lots.` : ''}</p>
${topBlock}<ul class="grid">${makes.map(([mk, m]) => `<li><a href="${SITE}/landed/${slugify(mk)}">${esc(mk)}<small>${m.recentCount.toLocaleString()} this week · ${m.total.toLocaleString()} on lots</small></a></li>`).join('')}</ul>
<div class="section">In the app</div>
<p class="share-sub">YardScout reads every tracked yard's published list every 4 hours. Tell it the car you want and it can alert you when one is set out at a yard near you.</p>
<div class="cta">${appBtn(appHref('landed', 'all', '#tab=alerts'), 'Get an alert when the car you want lands near you', true)}${appBtn(appHref('landed', 'all'), 'Search near your zip')}</div>
<p class="links"><a href="${SITE}/junkyards">Junkyards by state and city</a> · <a href="${SITE}/yards">All covered yards</a>${fitsHubLink(fidx)}</p>${storesLine()}`;
    return layout({ title: `Junkyard new arrivals this week: ${weekTotal.toLocaleString()} cars set out at ${plural(activeYards, 'self-service yard')}, by make — YardScout`, ogTitle: 'What landed in the junkyards this week', desc: `${weekTotal.toLocaleString()} cars set out at ${plural(activeYards, 'self-service junkyard')} in the last ${landed.days} days, by make, with row numbers and yards. As of ${fmtStamp(landed.scrapedAt)}.`, ogDesc: `New set-outs at ${plural(activeYards, 'self-service yard')} in the last ${landed.days} days, by make.`, canonical: SITE + '/landed', body, cache: 900, spec: `${weekTotal.toLocaleString()} NEW THIS WEEK`, lastModified: landed.scrapedAt, utm: ['landed', 'all'] });
  }
  slug = safeDecode(slug).toLowerCase();
  const hit = Object.entries(landed.makes).find(([mk]) => slugify(mk) === slug);
  if (!hit) return layout({ title: 'Make not found — YardScout', desc: '', canonical: SITE + '/landed', status: 404, robots: 'noindex', cache: 120, body: `<h1 class="share-h">No cars of that make on the lists</h1><div class="cta"><a class="btn btn-primary" href="${SITE}/landed">All makes</a></div>${HUB_LINKS}` });
  const [mk, m] = hit;
  // Public taste of the week: newest 40 per make, grouped by model. The
  // nationwide search this would otherwise become is the Pro "Any distance"
  // feature in the app, so the page stops well short of it.
  const SHOWN = 40;
  const shown = m.recent.slice(0, SHOWN);
  const byModel = new Map();
  for (const r of shown) { const k = String(r[2] || '—'); if (!byModel.has(k)) byModel.set(k, []); byModel.get(k).push(r); }
  const models = [...byModel.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const yardName = (i) => (landed.yards[i] || [])[0] || '';
  const yardState = (i) => (landed.yards[i] || [])[2] || '';
  const mp = modelPagesOf(midx, mk);
  const modelHead = (model) => { const u = mp && mp.urls.get(model); return u ? `<a href="${u}">${esc(mk)} ${esc(model)}</a>` : `${esc(mk)} ${esc(model)}`; };
  const blocks = models.map(([model, rows]) => `<div class="section">${modelHead(model)} <span>· ${rows.length}</span></div>
<div class="car-card"><ul class="rowlist">${rows.map((r) => `<li><a href="${SITE}/car/${encodeURIComponent(r[5])}" rel="nofollow">${esc(r[0])} ${esc(mk)} ${esc(model)}<span class="where">${esc(yardName(r[6]))}${yardState(r[6]) ? ', ' + esc(yardState(r[6])) : ''}</span></a><span class="meta">${r[3] ? 'Row ' + esc(r[3]) + '<br>' : ''}${esc(rowDate(r[4], yardState(r[6])))}</span></li>`).join('')}</ul></div>`).join('');
  const truncated = m.recentCount > shown.length ? `<p class="note" style="margin-top:0">Showing the newest ${shown.length} of ${m.recentCount.toLocaleString()} set-outs this week. The full list, filters and alerts are in the app.</p>` : '';
  const desc = `${m.recentCount.toLocaleString()} ${mk} set out at self-service yards in the last ${landed.days} days (${m.total.toLocaleString()} on the lots right now), with row numbers and yards. As of ${fmtStamp(landed.scrapedAt)}.`;
  // Where this make landed, as links to the state pages. Counted from the
  // rows the file carries for the make (its newest set-outs, capped by the
  // scan), so the heading says which rows the counts cover.
  const perState = new Map();
  for (const r of m.recent) { const code = yardState(r[6]); if (stateSlug(code)) perState.set(code, (perState.get(code) || 0) + 1); }
  const stateList = [...perState.entries()].sort((a, b) => b[1] - a[1] || regionName(a[0]).localeCompare(regionName(b[0])));
  const allRows = m.recent.length >= m.recentCount;
  const statesBlock = stateList.length ? `<div class="section">Where they landed <span>· ${allRows ? 'this week' : `newest ${m.recent.length.toLocaleString()} set-outs`}</span></div>
<ul class="grid">${stateList.map(([code, n]) => `<li><a href="${SITE}/junkyards/${stateSlug(code)}">Junkyards in ${esc(regionName(code))}<small>${n.toLocaleString()} ${esc(mk)} set out</small></a></li>`).join('')}</ul>` : '';
  const canonical = `${SITE}/landed/${slug}`;
  const count = `${m.recentCount.toLocaleString()} ${m.recentCount === 1 ? mk : makePlural(mk)}`;
  const scanDay = String(landed.scrapedAt || '').slice(0, 10);
  const lead = `${plural(m.recentCount, `${mk} car`)} at self-service junkyards we track ${m.recentCount === 1 ? 'carries' : 'carry'} a set-out date of ${fmtDate(minusDays(scanDay, landed.days))} or later on the yards' own lists (the ${landed.days} days to ${fmtDate(scanDay)}). ${m.total.toLocaleString()} ${m.total === 1 ? 'is' : 'are'} on the lots now. As of ${fmtStamp(landed.scrapedAt)}.`;
  // The kicker names the breadcrumb's first step ("What landed this week"),
  // as the JSON-LD BreadcrumbList does.
  const body = `<p class="kicker"><a href="${SITE}/landed">What landed this week</a> · ${esc(mk)} · last ${landed.days} days</p>
<h1 class="share-h">${esc(count)} landed in self-service junkyards this week</h1>
<p class="share-sub" id="facts">${esc(lead)}</p>
<div class="stats-bar"><div class="stat-card"><span class="label">This week</span><span class="value accent">${m.recentCount.toLocaleString()}</span></div><div class="stat-card"><span class="label">On the lots now</span><span class="value">${m.total.toLocaleString()}</span></div><div class="stat-card"><span class="label">Yards scanned</span><span class="value">${landed.yards.length}</span></div></div>
<p class="share-sub">Self-service yards crush cars to make room for new ones, so a car on this list won't be there for long. Each car's page shows how long it has been on the lot and, where there is enough history, how long cars typically last at that yard.</p>
${truncated}${blocks}
${mp && mp.models.length ? `<div class="section">Every ${esc(mk)} model with its own page <span>· ${mp.models.length}</span></div>
<ul class="grid">${mp.models.map(([md, s, total, week]) => `<li><a href="${SITE}/landed/${mp.slug}/${s}">${esc(md)}<small>${week.toLocaleString()} this week · ${total.toLocaleString()} on lots</small></a></li>`).join('')}</ul>` : ''}
${statesBlock}
<div class="section">In the app</div>
<p class="share-sub">YardScout reads every tracked yard's published list every 4 hours. Pick the ${esc(mk)} model you want and it can alert you when one is set out at a yard near you.</p>
<div class="cta">${appBtn(appHref('make', slug, '#watch=' + encodeURIComponent(mk)), `Get an alert when the ${esc(mk)} you want lands near you`, true)}${appBtn(appHref('make', slug, '#cars=' + encodeURIComponent(mk)), `See every ${esc(mk)} near you`)}</div>${storesLine()}
${fidx && fidx.makes[mk] ? `<p class="links"><a href="${SITE}/fits/${fidx.makes[mk].slug}">${esc(mk)} parts by year: which model years share a part</a></p>` : ''}
<p class="note">Straight from each yard's published list, refreshed every 4 hours (as of ${stamp}). Row numbers and dates are the yard's; call ahead before a long drive.</p>`;
  return layout({ title: `${mk} in junkyards: ${m.total.toLocaleString()} on self-service lots, ${m.recentCount.toLocaleString()} new this week — YardScout`, ogTitle: `${count} landed in junkyards this week`, desc, canonical, body, cache: 900, spec: `${m.recentCount.toLocaleString()} ${mk.toUpperCase()} THIS WEEK`, ld: [ldBreadcrumb([['What landed this week', SITE + '/landed'], [mk, canonical]])], lastModified: landed.scrapedAt, utm: ['make', slug], tail: landedCountScript(slug) });
}

/* ---------- /landed/<make>/<model> — one model's week, by state ----------
 * From docs/data/landed/ (scraper _write_landed_models_json, every scan):
 *   index.json   {scrapedAt, days, minOnLots, minWeek,
 *                 makes: {make: {slug, total, recentCount, models: [[model, slug, onLots, week], ...]}}}
 *   <make>.json  {scrapedAt, days, make, slug, yards: [[location, city, state]],
 *                 models: [{model, slug, total, recentCount, states: {state: onLots},
 *                           recent: [[year, yard, row, date, drive, trim, key], ...]}]}
 * A model has a page when 100+ of it are on the lots or 10+ set out this
 * week (the scraper decides; the index lists exactly those). The whole
 * week is listed, grouped by state, then yard: people look for their state
 * (r/XTerra, 2026-11-12). drive is "4x4", "AWD", "2WD" or "" and trim a
 * notable trim word or "", both only from the VIN decode. No parts, prices
 * or fitment on these pages. */
const TITLE_MAX = 65;
/** The first title that fits TITLE_MAX characters; when none does, the
 * shortest (last) one whole. Titles are never cut mid-word. */
export function fitTitle(candidates) {
  return candidates.find((t) => t.length <= TITLE_MAX) || candidates[candidates.length - 1];
}
async function dataFetch(name, ttl) {
  try {
    const r = await fetch(`${DATA}/${name}`, { cf: { cacheTtl: ttl, cacheEverything: true } });
    if (!r.ok) return { status: r.status, data: null };
    return { status: 200, data: await r.json() };
  } catch (e) {
    return { status: 502, data: null };
  }
}
/** The model-page index, or null when it is missing or unreadable (callers
 * that only add links simply leave them out). */
async function modelIndex() {
  const r = await dataFetch('landed/index.json', 900);
  return r.data && r.data.makes ? r.data : null;
}
/** make name -> its index entry plus a model-name -> page-URL map. */
function modelPagesOf(idx, make) {
  const e = idx && idx.makes && idx.makes[make];
  if (!e || !Array.isArray(e.models)) return null;
  return { ...e, urls: new Map(e.models.map(([md, s]) => [md, `${SITE}/landed/${e.slug}/${s}`])) };
}
const modelPageUrl = (idx, make, model) => { const p = modelPagesOf(idx, make); return (p && p.urls.get(model)) || ''; };
// From a model page (campaign: "<make slug>-<model slug>"), tagged like every button into the app.
const carsLink = (make, model, campaign) => appHref('model', campaign, `#cars=${encodeURIComponent(make)}|${encodeURIComponent(model)}`);
const watchLink = (make, model, campaign) => appHref('model', campaign, `#watch=${encodeURIComponent(make)}|${encodeURIComponent(model)}`);
/** "38 states and 2 Canadian provinces" from a list of region codes. */
function regionsPhrase(codes) {
  const us = codes.filter((c) => STATE_NAMES[c]).length, ca = codes.filter((c) => PROVINCE_NAMES[c]).length;
  if (!us && !ca) return '';
  return [us ? plural(us, 'state') : '', ca ? plural(ca, 'Canadian province') : ''].filter(Boolean).join(' and ');
}
/** Region codes in page order: by name, A to Z; codes without a name last. */
const regionOrder = (a, b) => (regionName(a) ? 0 : 1) - (regionName(b) ? 0 : 1) || (regionName(a) || a).localeCompare(regionName(b) || b);
function modelMissing(title, h1, msg, status, links) {
  return layout({ title: `${title} — YardScout`, desc: '', canonical: SITE + '/landed', status, robots: 'noindex', cache: status === 404 ? 120 : 60,
    body: `<h1 class="share-h">${esc(h1)}</h1><p class="share-sub">${msg}</p>${links || ''}${HUB_LINKS}` });
}

export async function renderLandedModelPage(makeArg, modelArg) {
  const makeSlug = safeDecode(makeArg).toLowerCase(), modelSlug = safeDecode(modelArg).toLowerCase();
  const idxRes = await dataFetch('landed/index.json', 900);
  if (idxRes.status === 404) {
    // Before the first scan that writes docs/data/landed/ (and only then):
    // a holding page, not a guess built from the capped landed.json rows.
    return modelMissing('Model page coming soon', 'This model page is not built yet',
      'Model pages fill in with the next inventory scan (every 4 hours). Until then, the make\'s page lists its newest arrivals.', 503,
      makeSlug ? `<div class="cta"><a class="btn btn-primary" href="${SITE}/landed/${esc(encodeURIComponent(makeSlug))}">This make's arrivals this week</a></div>` : '');
  }
  const idx = idxRes.data;
  if (!idx || !idx.makes) return modelMissing('What landed', 'Briefly unavailable', 'The inventory data could not be read. Try again in a minute.', 503);
  const makeHit = Object.entries(idx.makes).find(([, e]) => e.slug === makeSlug);
  if (!makeHit) return modelMissing('Model not found', 'No model page by that name', 'Model pages exist for makes and models with enough cars on the lots.', 404, `<div class="cta"><a class="btn btn-primary" href="${SITE}/landed">All makes this week</a></div>`);
  const [mk, me] = makeHit;
  const makeUrl = `${SITE}/landed/${me.slug}`;
  const entry = me.models.find(([, s]) => s === modelSlug);
  const siblingGrid = (except) => {
    const sib = me.models.filter(([, s]) => s !== except);
    return sib.length ? `<div class="section">Other ${esc(mk)} models <span>· ${sib.length}</span></div>
<ul class="grid">${sib.map(([md, s, total, week]) => `<li><a href="${makeUrl}/${s}">${esc(md)}<small>${week.toLocaleString()} this week · ${total.toLocaleString()} on lots</small></a></li>`).join('')}</ul>` : '';
  };
  if (!entry) return modelMissing('Model not found', `No ${mk} model page by that name`, `${esc(mk)} models with a page are listed below.`, 404, `<div class="cta"><a class="btn btn-primary" href="${makeUrl}">${esc(mk)} arrivals this week</a></div>${siblingGrid('')}`);
  const [fileRes, fidx] = await Promise.all([dataFetch(`landed/${me.slug}.json`, 900), fitsIndex().catch(() => null)]);
  const file = fileRes.data;
  const m = file && Array.isArray(file.models) && file.models.find((x) => x.slug === modelSlug);
  if (!m) return modelMissing('What landed', 'Briefly unavailable', 'The inventory data could not be read. Try again in a minute.', 503);
  const md = m.model, name = `${mk} ${md}`;
  const fitsUrl = fitsPageUrl(fidx, me.slug, m.slug);
  const cmp = `${me.slug}-${m.slug}`;   // utm_campaign of this page's buttons
  const days = file.days || 7;
  const yards = file.yards || [];
  const canonical = `${makeUrl}/${m.slug}`;
  const stamp = fmtStamp(file.scrapedAt);
  const total = m.total || 0, n = m.recent.length;

  // State, then yard (the yard's newest set-out first), then car (newest first).
  const byState = new Map();
  for (const r of m.recent) {
    const y = yards[r[1]] || ['', '', ''];
    const code = y[2] || '';
    if (!byState.has(code)) byState.set(code, new Map());
    const yk = r[1] == null ? -1 : r[1];
    const ym = byState.get(code);
    if (!ym.has(yk)) ym.set(yk, { y, rows: [] });
    ym.get(yk).rows.push(r);
  }
  const newestFirst = (a, b) => String(b[3]).localeCompare(String(a[3])) || String(b[6]).localeCompare(String(a[6]));
  const states = [...byState.keys()].sort(regionOrder).map((code) => {
    const ys = [...byState.get(code).values()];
    ys.forEach((g) => g.rows.sort(newestFirst));
    ys.sort((a, b) => newestFirst(a.rows[0], b.rows[0]) || String(a.y[0]).localeCompare(String(b.y[0])));
    return { code, name: regionName(code) || code || 'Other', yards: ys, n: ys.reduce((k, g) => k + g.rows.length, 0) };
  });
  const yardCount = states.reduce((k, s) => k + s.yards.length, 0);
  const weekRegions = regionsPhrase(states.map((s) => s.code));
  const lotCodes = Object.keys(m.states || {}).sort(regionOrder);
  const lotRegions = regionsPhrase(lotCodes);
  const anchor = (code) => 'st-' + (code || 'other').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const carLine = (r) => {
    const drive = r[4] === '4x4' ? ' <strong>4x4</strong>' : r[4] ? ' ' + esc(r[4]) : '';
    const trim = r[5] ? ` <span class="trimw">${esc(r[5])}</span>` : '';
    return `<li><a href="${SITE}/car/${encodeURIComponent(r[6])}" rel="nofollow">${esc(r[0])} ${esc(name)}${drive}${trim}</a><span class="meta">${r[2] ? 'Row ' + esc(r[2]) + '<br>' : ''}${esc(rowDate(r[3], (yards[r[1]] || [])[2]))}</span></li>`;
  };
  const stateBlocks = states.map((s) => `<div class="section" id="${anchor(s.code)}">${esc(s.name)} <span>· ${s.n.toLocaleString()} set out · ${plural(s.yards.length, 'yard')}</span></div>
<div class="car-card">${s.yards.map((g) => `<div class="yardh">${g.y[0] ? `<a href="${SITE}/yard/${slugify(g.y[0])}">${esc(g.y[0])}</a>` : 'Yard not named'}${g.y[1] ? ` <span>· ${esc(g.y[1])}</span>` : ''}</div>
<ul class="rowlist">${g.rows.map(carLine).join('')}</ul>`).join('')}</div>`).join('');
  const jump = states.length > 1 ? `<p class="statenav">Jump to: ${states.map((s) => `<a href="#${anchor(s.code)}">${esc(s.name)} ${s.n}</a>`).join(' · ')} · <a href="#on-lots">on the lots now</a></p>` : '';
  const weekByState = new Map(states.map((s) => [s.code, s.n]));
  // A state with its own page (/landed/<make>/<model>/<state>) links there;
  // the rest link to the state's yard list as before.
  const statePages = new Set(modelStatesOf(entry[4]));
  const lotRows = lotCodes.map((code) => {
    const nm = regionName(code) || code;
    const cell = statePages.has(code) ? `<a href="${modelStateUrl(me.slug, m.slug, code)}" title="${esc(name)} at junkyards in ${esc(nm)}">${esc(nm)}</a>`
      : stateSlug(code) ? `<a href="${SITE}/junkyards/${stateSlug(code)}">${esc(nm)}</a>` : esc(nm);
    return `<tr><td>${cell}</td><td class="num">${(m.states[code] || 0).toLocaleString()}</td><td class="num">${(weekByState.get(code) || 0).toLocaleString()}</td></tr>`;
  }).join('');
  const lotsBlock = `<div class="section" id="on-lots">On the lots now <span>· ${total.toLocaleString()}${lotRegions ? ' in ' + esc(lotRegions) : ''}</span></div>
<div class="car-card">${lotRows ? `<table class="ptable lots"><thead><tr><th>State</th><th class="num">On the lots</th><th class="num">This week</th></tr></thead><tbody>${lotRows}</tbody></table>` : '<p class="share-sub" style="margin:0">No state on file for these yards.</p>'}
<p class="note">Every ${esc(name)} on a tracked self-service yard's published list right now, including the ones above. The app lists them car by car near your zip.</p></div>`;

  const lead = n
    ? `In the last ${days} days, ${n.toLocaleString()} ${esc(name)} set out at ${plural(yardCount, 'self-service junkyard')}${weekRegions ? ' in ' + esc(weekRegions) : ''}. ${total.toLocaleString()} ${total === 1 ? 'is' : 'are'} on the lots right now. Inventory as of ${esc(stamp)}, refreshed every 4 hours.`
    : `No ${esc(name)} set out at a tracked self-service junkyard in the last ${days} days. ${total.toLocaleString()} ${total === 1 ? 'is' : 'are'} on the lots right now${lotRegions ? ' in ' + esc(lotRegions) : ''}. Inventory as of ${esc(stamp)}, refreshed every 4 hours.`;
  const h1 = n
    ? `${name} junkyard inventory: ${n.toLocaleString()} set out this week at self-service yards`
    : `${name} junkyard inventory: none set out this week, ${total.toLocaleString()} on the lots`;
  const title = n
    ? fitTitle([`${name} junkyard inventory: ${n.toLocaleString()} set out this week — YardScout`, `${name} junkyard inventory: ${n.toLocaleString()} set out this week`, `${name} junkyard inventory: ${n.toLocaleString()} this week`, `${name} junkyard inventory`])
    : fitTitle([`${name} junkyard inventory: ${total.toLocaleString()} on self-service lots — YardScout`, `${name} junkyard inventory: ${total.toLocaleString()} on the lots`, `${name} junkyard inventory`]);
  const desc = n
    ? `${n.toLocaleString()} ${name} set out at ${plural(yardCount, 'self-service junkyard')}${weekRegions ? ' in ' + weekRegions : ''} in the last ${days} days, by state, with yard, row and date. ${total.toLocaleString()} on the lots now. As of ${stamp}.`
    : `No ${name} set out at a tracked self-service junkyard in the last ${days} days. ${total.toLocaleString()} on the lots now${lotRegions ? ' in ' + lotRegions : ''}, by state. As of ${stamp}.`;
  const body = `<p class="kicker"><a href="${SITE}/landed">What landed</a> · <a href="${makeUrl}">${esc(mk)}</a> · ${esc(md)} · last ${days} days</p>
<h1 class="share-h">${esc(h1)}</h1>
<p class="share-sub">${lead}</p>
<div class="stats-bar"><div class="stat-card"><span class="label">Set out this week</span><span class="value accent">${n.toLocaleString()}</span></div><div class="stat-card"><span class="label">On the lots now</span><span class="value">${total.toLocaleString()}</span></div><div class="stat-card"><span class="label">Yards this week</span><span class="value">${yardCount}</span></div></div>
<div class="cta">${appBtn(carsLink(mk, md, cmp), `See every ${esc(md)} near you`, true)}${appBtn(watchLink(mk, md, cmp), `Alert me when the next ${esc(md)} sets out near me`)}</div>
${fitsUrl ? `<p class="links">Need a part? <a href="${fitsUrl}">Which ${esc(md)} years share headlights, mirrors and more</a></p>` : ''}
${n ? `<div class="section">Set out this week, by state <span>· ${n.toLocaleString()}</span></div>${jump}${stateBlocks}` : `<div class="section">Set out this week <span>· none</span></div><div class="car-card"><p class="share-sub" style="margin:0">None in the last ${days} days at the yards we track. The ones on the lots now are below, and the app can alert you when the next one sets out near you.</p></div>`}
${lotsBlock}
<p class="note">Yards move cars around and crush them to make room, so a car here may be gone or on another row: call the yard before a long drive. Drive (4x4, AWD or 2WD) and trim come from each car's VIN decode and are left out when the VIN does not say. Rows and set-out dates are each yard's own published list (as of ${esc(stamp)}).</p>
<div class="cta">${appBtn(carsLink(mk, md, cmp), `See every ${esc(md)} near you`, true)}${appBtn(watchLink(mk, md, cmp), `Get an alert for the next ${esc(md)}`)}</div>
${storesLine()}
${siblingGrid(m.slug)}
<p class="links"><a href="${makeUrl}">All ${esc(mk)} arrivals this week</a> · <a href="${SITE}/landed">What landed this week, every make</a> · <a href="${SITE}/junkyards">Junkyards by state</a></p>`;
  const cars = m.recent.slice(0, 100).map((r) => [`${r[0]} ${name} at ${(yards[r[1]] || [])[0] || 'a self-service yard'}`, `${SITE}/car/${encodeURIComponent(r[6])}`]);
  const ld = [ldBreadcrumb([['What landed this week', SITE + '/landed'], [mk, makeUrl], [name, canonical]])];
  if (cars.length) ld.push(ldItemList(`${name} set out at self-service junkyards in the last ${days} days`, cars));
  return layout({ title, ogTitle: n ? `${n.toLocaleString()} ${name} set out in junkyards this week` : `${name} in self-service junkyards: ${total.toLocaleString()} on the lots`, desc, canonical, body, cache: 900, spec: `${n.toLocaleString()} ${md.toUpperCase()} THIS WEEK`, ld, lastModified: file.scrapedAt, utm: ['model', cmp], tail: landedCountScript(cmp) });
}
/** Sitemap entries for every model page in the index, and its state pages. */
function modelSitemapUrls(idx) {
  if (!idx || !idx.makes) return '';
  return Object.values(idx.makes).flatMap((e) => (e.models || []).flatMap(([, s, , , sts]) => [sitemapUrl(`/landed/${e.slug}/${s}`, idx.scrapedAt),
    ...modelStatesOf(sts).map((code) => sitemapUrl(`/landed/${e.slug}/${s}/${code.toLowerCase()}`, idx.scrapedAt))])).join('');
}

/* ---------- /landed/<make>/<model>/<state> — "<Model> at junkyards in <State>" ----------
 * (seo/answer-pages-1213) One model in one US state: the cars on that state's
 * lots now by yard, and the ones set out there in the last 7 days, by yard.
 * Which states get a page is the scraper's call (index.json, fifth field of a
 * model row; LANDED_STATE_MIN_ON_LOTS / LANDED_STATE_MIN_WEEK): a state not
 * listed there gets no page and no link. Same data files as the model page. */
/** A model row's state-page codes (US state codes only; [] when absent). */
const modelStatesOf = (sts) => (Array.isArray(sts) ? sts.filter((c) => typeof c === 'string' && STATE_NAMES[c]) : []);
const modelStateUrl = (makeSlug, modelSlug, code) => `${SITE}/landed/${makeSlug}/${modelSlug}/${code.toLowerCase()}`;

export async function renderLandedModelStatePage(makeArg, modelArg, stateArg) {
  const makeSlug = safeDecode(makeArg).toLowerCase(), modelSlug = safeDecode(modelArg).toLowerCase();
  const code = safeDecode(stateArg).toUpperCase();
  const notFound = (links = '') => modelMissing('Page not found', 'No page for that model in that state',
    'State pages exist where a model has enough cars on the lots, or set out this week, at the yards we track.', 404, links);
  const idxRes = await dataFetch('landed/index.json', 900);
  if (idxRes.status === 404) return notFound(`<div class="cta"><a class="btn btn-primary" href="${SITE}/landed">All makes this week</a></div>`);
  const idx = idxRes.data;
  if (!idx || !idx.makes) return modelMissing('What landed', 'Briefly unavailable', 'The inventory data could not be read. Try again in a minute.', 503);
  const makeHit = Object.entries(idx.makes).find(([, e]) => e.slug === makeSlug);
  if (!makeHit) return notFound(`<div class="cta"><a class="btn btn-primary" href="${SITE}/landed">All makes this week</a></div>`);
  const [mk, me] = makeHit;
  const entry = (me.models || []).find(([, s]) => s === modelSlug);
  const makeUrl = `${SITE}/landed/${me.slug}`;
  if (!entry) return notFound(`<div class="cta"><a class="btn btn-primary" href="${makeUrl}">${esc(mk)} arrivals this week</a></div>`);
  const modelUrl = `${makeUrl}/${entry[1]}`;
  const pageStates = modelStatesOf(entry[4]);
  if (!pageStates.includes(code)) return notFound(`<div class="cta"><a class="btn btn-primary" href="${modelUrl}">${esc(mk)} ${esc(entry[0])} in every state</a></div>`);
  const [fileRes, fidx] = await Promise.all([dataFetch(`landed/${me.slug}.json`, 900), fitsIndex().catch(() => null)]);
  const file = fileRes.data;
  const m = file && Array.isArray(file.models) && file.models.find((x) => x.slug === modelSlug);
  if (!m || !Array.isArray(m.lots)) return modelMissing('What landed', 'Briefly unavailable', 'The inventory data could not be read. Try again in a minute.', 503);
  const md = m.model, name = `${mk} ${md}`, st = STATE_NAMES[code];
  const cmp = `${me.slug}-${m.slug}-${code.toLowerCase()}`;
  const days = file.days || 7;
  const yards = file.yards || [];
  const canonical = modelStateUrl(me.slug, m.slug, code);
  const stamp = fmtStamp(file.scrapedAt);
  const inState = (yi) => yi != null && yards[yi] && yards[yi][2] === code;
  const onLots = (m.states && m.states[code]) || 0;
  const week = m.recent.filter((r) => inState(r[1]));
  const weekByYard = new Map();
  for (const r of week) {
    if (!weekByYard.has(r[1])) weekByYard.set(r[1], []);
    weekByYard.get(r[1]).push(r);
  }
  const newestFirst = (a, b) => String(b[3]).localeCompare(String(a[3])) || String(b[6]).localeCompare(String(a[6]));
  const weekYards = [...weekByYard.entries()].map(([yi, rows]) => ({ y: yards[yi], rows: rows.sort(newestFirst) }))
    .sort((a, b) => newestFirst(a.rows[0], b.rows[0]) || String(a.y[0]).localeCompare(String(b.y[0])));
  const lotYards = m.lots.filter(([yi, k]) => inState(yi) && k > 0).map(([yi, k]) => ({ y: yards[yi], k, wk: (weekByYard.get(yi) || []).length }));
  // Every car set out this week is also on the lots (one scan), so its yard
  // is already in m.lots; this only guards against a malformed file.
  for (const [yi, rows] of weekByYard) if (!lotYards.some((l) => l.y === yards[yi])) lotYards.push({ y: yards[yi], k: 0, wk: rows.length });
  const yardCount = new Set([...lotYards.map((l) => l.y[0]), ...weekYards.map((g) => g.y[0])]).size;
  const n = week.length;
  const yardLink = (y) => (y[0] ? `<a href="${SITE}/yard/${slugify(y[0])}">${esc(y[0])}</a>` : 'Yard not named');
  const carLine = (r) => {
    const drive = r[4] === '4x4' ? ' <strong>4x4</strong>' : r[4] ? ' ' + esc(r[4]) : '';
    const trim = r[5] ? ` <span class="trimw">${esc(r[5])}</span>` : '';
    return `<li><a href="${SITE}/car/${encodeURIComponent(r[6])}" rel="nofollow">${esc(r[0])} ${esc(name)}${drive}${trim}</a><span class="meta">${r[2] ? 'Row ' + esc(r[2]) + '<br>' : ''}${esc(rowDate(r[3], (yards[r[1]] || [])[2]))}</span></li>`;
  };
  const weekBlock = n
    ? `<div class="section" id="this-week">Set out in ${esc(st)} this week <span>· ${n.toLocaleString()} · ${plural(weekYards.length, 'yard')}</span></div>
<div class="car-card">${weekYards.map((g) => `<div class="yardh">${yardLink(g.y)}${g.y[1] ? ` <span>· ${esc(g.y[1])}</span>` : ''}</div>
<ul class="rowlist">${g.rows.map(carLine).join('')}</ul>`).join('')}</div>`
    : `<div class="section" id="this-week">Set out in ${esc(st)} this week <span>· none</span></div><div class="car-card"><p class="share-sub" style="margin:0">None set out in ${esc(st)} in the last ${days} days at the yards we track. The ones on the lots now are below, and the app can alert you when the next one sets out near you.</p></div>`;
  const lotRows = lotYards.map((l) => `<tr><td>${yardLink(l.y)}</td><td>${esc(l.y[1] || '')}</td><td class="num">${l.k.toLocaleString()}</td><td class="num">${l.wk.toLocaleString()}</td></tr>`).join('');
  const lotsBlock = `<div class="section" id="on-lots">On the lots in ${esc(st)} now <span>· ${onLots.toLocaleString()} · ${plural(lotYards.length, 'yard')}</span></div>
<div class="car-card"><table class="ptable lots"><thead><tr><th>Yard</th><th>City</th><th class="num">On the lot</th><th class="num">This week</th></tr></thead><tbody>${lotRows}</tbody></table>
<p class="note">Every ${esc(name)} on a tracked self-service yard's published list in ${esc(st)} right now, including the ones set out this week. The app lists them car by car near your zip.</p></div>`;
  const others = pageStates.filter((c) => c !== code);
  const otherBlock = others.length ? `<div class="section">${esc(name)} in other states <span>· ${others.length}</span></div>
<ul class="grid">${others.map((c) => `<li><a href="${modelStateUrl(me.slug, m.slug, c)}">${esc(STATE_NAMES[c])}<small>${((m.states && m.states[c]) || 0).toLocaleString()} on lots</small></a></li>`).join('')}</ul>` : '';
  const stUrl = `${SITE}/junkyards/${stateSlug(code)}`;
  const fitsUrl = fitsPageUrl(fidx, me.slug, m.slug);
  const h1 = `${name} at junkyards in ${st}`;
  const lead = `${onLots.toLocaleString()} ${esc(name)} ${onLots === 1 ? 'is' : 'are'} on the lots at ${plural(yardCount, 'self-service junkyard')} in ${esc(st)} right now${n ? `, and ${n.toLocaleString()} set out there in the last ${days} days` : `; none set out there in the last ${days} days`}. Inventory as of ${esc(stamp)}, refreshed every 4 hours.`;
  const title = fitTitle([`${h1} — YardScout`, h1]);
  const desc = `${onLots.toLocaleString()} ${name} on the lots at ${plural(yardCount, 'self-service junkyard')} in ${st} now, ${n ? `${n.toLocaleString()} set out in the last ${days} days` : `none set out in the last ${days} days`}, by yard${n ? ' with row and date' : ''}. As of ${stamp}.`;
  const body = `<p class="kicker"><a href="${SITE}/landed">What landed</a> · <a href="${makeUrl}">${esc(mk)}</a> · <a href="${modelUrl}">${esc(md)}</a> · ${esc(st)}</p>
<h1 class="share-h">${esc(h1)}</h1>
<p class="share-sub">${lead}</p>
<div class="stats-bar"><div class="stat-card"><span class="label">On the lots now</span><span class="value accent">${onLots.toLocaleString()}</span></div><div class="stat-card"><span class="label">Set out this week</span><span class="value">${n.toLocaleString()}</span></div><div class="stat-card"><span class="label">Yards</span><span class="value">${yardCount}</span></div></div>
<div class="cta">${appBtn(carsLink(mk, md, cmp), `See every ${esc(md)} near you`, true)}${appBtn(watchLink(mk, md, cmp), `Alert me when the next ${esc(md)} sets out near me`)}</div>
${fitsUrl ? `<p class="links">Need a part? <a href="${fitsUrl}">Which ${esc(md)} years share headlights, mirrors and more</a></p>` : ''}
${weekBlock}
${lotsBlock}
<p class="note">Yards move cars around and crush them to make room, so a car here may be gone or on another row: call the yard before a long drive. Drive (4x4, AWD or 2WD) and trim come from each car's VIN decode and are left out when the VIN does not say. Rows and set-out dates are each yard's own published list (as of ${esc(stamp)}).</p>
${storesLine()}
${otherBlock}
<p class="links"><a href="${modelUrl}">${esc(name)} in every state</a> · <a href="${stUrl}">Junkyards in ${esc(st)}</a> · <a href="${makeUrl}">All ${esc(mk)} arrivals this week</a></p>`;
  const ld = [ldBreadcrumb([['What landed this week', SITE + '/landed'], [mk, makeUrl], [name, modelUrl], [st, canonical]])];
  const cars = week.slice().sort(newestFirst).slice(0, 100).map((r) => [`${r[0]} ${name} at ${(yards[r[1]] || [])[0] || 'a self-service yard'}`, `${SITE}/car/${encodeURIComponent(r[6])}`]);
  if (cars.length) ld.push(ldItemList(`${name} set out at self-service junkyards in ${st} in the last ${days} days`, cars));
  else if (lotYards.length) ld.push(ldItemList(`Self-service junkyards in ${st} with a ${name} on the lot`, lotYards.filter((l) => l.y[0]).map((l) => [l.y[0], `${SITE}/yard/${slugify(l.y[0])}`])));
  return layout({ title, ogTitle: h1, desc, canonical, body, cache: 900, spec: `${md.toUpperCase()} · ${code}`, ld, lastModified: file.scrapedAt, utm: ['model', cmp], tail: landedCountScript(cmp) });
}

/* ---------- /junkyards — "junkyards near me" pages ----------
 *   /junkyards                     every state with yard + car counts
 *   /junkyards/<state>             its tracked yards by metro, top makes this week
 *   /junkyards/<state>/<city>      yards in + near one city, newest arrivals
 * All from docs/data/junkyards.json (written by every scan beside
 * landed.json; ~200 KB). Only yards we track appear — coverage is limited to
 * yards that publish their inventory online, and the pages say so. */
const PROVINCE_NAMES = { AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec', SK: 'Saskatchewan' };
const regionName = (code) => STATE_NAMES[code] || PROVINCE_NAMES[code] || '';
export const stateSlug = (code) => slugify(regionName(code));
const NEAR_MILES = 30;    // "near <city>" on a city page
const METRO_MILES = 30;   // cities this close to a bigger one group under it on a state page
const CITY_NEWEST = 30;   // newest arrivals shown on a city page
/* Metros people search by name whose tracked yards all sit in suburbs, so no
 * city page carries the metro's own name (Seattle → Lynnwood, Las Vegas →
 * North Las Vegas and Henderson, San Diego → Chula Vista; checked against
 * junkyards.json on 2026-11-12). Each gets a "near <metro>" page listing the
 * yards within NEAR_MILES of the city centre, and the page says that none is
 * inside the city. An alias only exists while that is true: a tracked yard
 * in the city itself makes it a normal city page, and with no yard in range
 * the alias is not built. [state code, city, lat, lng of the city centre] */
const METRO_ALIASES = [
  ['WA', 'Seattle', 47.6062, -122.3321],
  ['NV', 'Las Vegas', 36.1699, -115.1398],
  ['CA', 'San Diego', 32.7157, -117.1611],
];

function miles(a, b) {
  if (a.lat == null || b.lat == null || a.lng == null || b.lng == null) return Infinity;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
function centroid(yards) {
  const pts = yards.filter((y) => y.lat != null && y.lng != null);
  if (!pts.length) return { lat: null, lng: null };
  return { lat: pts.reduce((s, y) => s + y.lat, 0) / pts.length, lng: pts.reduce((s, y) => s + y.lng, 0) / pts.length };
}
const sumOf = (rows, k) => rows.reduce((n, r) => n + (r[k] || 0), 0);
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

/** Parse junkyards.json into states → cities → yards, with metro groups.
 * Yards whose state code we can't name are skipped here (they still show on
 * /yards), so every slug below is a real place name. */
export function buildJunkyardIndex(data) {
  const states = new Map();
  (data.yards || []).forEach((row, i) => {
    const [loc, city, code, lat, lng, cars, week] = row;
    const name = regionName(code);
    if (!loc || !name) return;
    const slug = slugify(name);
    if (!states.has(slug)) states.set(slug, { code, name, slug, country: STATE_NAMES[code] ? 'US' : 'CA', yards: [], cities: new Map(), makes: (data.stateMakes || {})[code] || [] });
    const st = states.get(slug);
    const y = { loc, city: city || '', state: code, lat: typeof lat === 'number' ? lat : null, lng: typeof lng === 'number' ? lng : null, cars: cars || 0, week: week || 0, newest: (data.newest || [])[i] || [] };
    st.yards.push(y);
    const cs = slugify(y.city);
    if (!cs) return;
    if (!st.cities.has(cs)) st.cities.set(cs, { name: y.city, slug: cs, yards: [] });
    st.cities.get(cs).yards.push(y);
  });
  const all = [];
  for (const st of states.values()) {
    st.cars = sumOf(st.yards, 'cars'); st.week = sumOf(st.yards, 'week');
    all.push(...st.yards);
    for (const c of st.cities.values()) {
      c.cars = sumOf(c.yards, 'cars'); c.week = sumOf(c.yards, 'week');
      Object.assign(c, centroid(c.yards));
      c.yards.sort((a, b) => b.cars - a.cars || a.loc.localeCompare(b.loc));
    }
    // Metro groups: the city most yards are named after first ("Wrench-A-
    // Part - Austin" sits in Del Valle), then any not-yet-grouped city whose
    // yards sit within METRO_MILES of it. Plain distance, no census metros.
    for (const c of st.cities.values()) {
      const re = new RegExp('\\b' + c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      c.named = st.yards.filter((y) => re.test(y.loc)).length;
    }
    const cities = [...st.cities.values()].sort((a, b) => b.named - a.named || b.yards.length - a.yards.length || b.cars - a.cars || a.name.localeCompare(b.name));
    const taken = new Set();
    st.metros = [];
    for (const c of cities) {
      if (taken.has(c.slug)) continue;
      const members = cities.filter((o) => !taken.has(o.slug) && (o === c || miles(c, o) <= METRO_MILES));
      members.forEach((m) => taken.add(m.slug));
      const yards = members.flatMap((m) => m.yards).sort((a, b) => b.cars - a.cars || a.loc.localeCompare(b.loc));
      st.metros.push({ anchor: c, cities: members, yards, cars: sumOf(members, 'cars') });
    }
    const noCity = st.yards.filter((y) => !slugify(y.city));
    if (noCity.length) st.metros.push({ anchor: null, cities: [], yards: noCity, cars: sumOf(noCity, 'cars') });
  }
  // Added after the metro grouping above, so an alias never becomes a group
  // on its state page; it is a city page of its own with no yards "in" it.
  for (const [code, name, lat, lng] of METRO_ALIASES) {
    const st = states.get(stateSlug(code));
    const slug = slugify(name);
    if (!st || st.cities.has(slug)) continue;
    if (!all.some((y) => miles({ lat, lng }, y) <= NEAR_MILES)) continue;
    st.cities.set(slug, { name, slug, yards: [], lat, lng, cars: 0, week: 0, named: 0, alias: true });
  }
  return { scrapedAt: data.scrapedAt, days: data.days || 7, states, all, byLoc: new Map(all.map((y) => [y.loc, y])) };
}

let junkyardsCache = { at: 0, idx: null };
async function junkyardIndex() {
  if (!junkyardsCache.idx || Date.now() - junkyardsCache.at > 900_000) {
    const data = await dataJson('junkyards.json', 900);
    // A failed refetch keeps serving the last good copy rather than a 503.
    if (data && Array.isArray(data.yards)) junkyardsCache = { at: Date.now(), idx: buildJunkyardIndex(data) };
  }
  return junkyardsCache.idx;
}

/** [name, url] pairs for an ItemList of yard pages. */
const yardItems = (yards) => yards.map((y) => [y.loc, `${SITE}/yard/${slugify(y.loc)}`]);
function yardRows(yards, distFrom) {
  return `<ul class="rowlist">${yards.map((y) => {
    const d = distFrom ? miles(distFrom, y) : Infinity;
    const where = [y.city, y.state].filter(Boolean).join(', ') + (Number.isFinite(d) ? ` · ${Math.round(d)} mi` : '');
    return `<li><a href="${SITE}/yard/${slugify(y.loc)}">${esc(y.loc)}<span class="where">${esc(where)}</span></a><span class="meta">${y.cars.toLocaleString()} cars<br>${y.newest.length ? `${y.week.toLocaleString()} this week` : 'no set-out dates'}</span></li>`;
  }).join('')}</ul>`;
}
/* The junkyards and price pages' two buttons into the app. A state or city
 * page passes its place (nearHash) so the app opens on those yards; the
 * label then names the place instead of asking for a zip. */
function jyCta(medium, campaign, near = '', searchLabel = '') {
  const search = near && searchLabel ? esc(searchLabel) : 'Search near your zip';
  return `<div class="cta">${appBtn(appHref(medium, campaign, near), search, true)}${appBtn(appHref(medium, campaign, '#tab=alerts'), 'Alert me when a car I want lands nearby')}</div>`;
}
/** A point among a group of yards for the app's #near=: the yard with the
 * most of the group within 100 miles (ties: more cars, then name), so the
 * app's default radius around it takes in as many of them as it can. */
export function pointAmongYards(yards) {
  const pts = (yards || []).filter((y) => Number.isFinite(y.lat) && Number.isFinite(y.lng));
  let best = null, bestN = -1;
  for (const y of pts) {
    const n = pts.filter((o) => miles(y, o) <= 100).length;
    if (n > bestN || (n === bestN && (y.cars > best.cars || (y.cars === best.cars && y.loc < best.loc)))) { best = y; bestN = n; }
  }
  return best ? { lat: best.lat, lng: best.lng } : null;
}
function junkyardNote(stamp) {
  return `<p class="note">Counts are the cars on each yard's own published inventory, scanned every 4 hours (as of ${stamp}). YardScout only tracks self-service yards that post their inventory online, so yards that don't aren't listed here. Missing one? <a href="${SITE}/yards#request">Ask for it</a>.</p>`;
}
function junkyardsMissing(title, msg, back, backLabel) {
  return layout({ title: `${title} — YardScout`, desc: msg, canonical: back, status: 404, robots: 'noindex', cache: 120, body: `<h1 class="share-h">${esc(title)}</h1><p class="share-sub">${esc(msg)}</p><div class="cta"><a class="btn btn-primary" href="${back}">${esc(backLabel)}</a></div>` });
}

export async function renderJunkyardsPage(stateArg, cityArg) {
  const [idx, fidx] = await Promise.all([junkyardIndex(), fitsIndex().catch(() => null)]);
  if (!idx) return layout({ title: 'Junkyards — YardScout', desc: 'Self-service junkyards YardScout tracks.', canonical: SITE + '/junkyards', status: 503, robots: 'noindex', cache: 60, body: '<div class="car-card"><h1 class="car-name">Yard list is briefly unavailable</h1><div class="share-sub" style="margin:.4rem 0 0">Try again in a minute.</div></div>' });
  const stamp = esc(fmtStamp(idx.scrapedAt));
  const dec = (s) => { try { return decodeURIComponent(s || '').trim().toLowerCase(); } catch (e) { return '\u0000'; } };
  const stateKey = dec(stateArg), cityKey = dec(cityArg);

  if (!stateKey) {
    const states = [...idx.states.values()].sort((a, b) => a.name.localeCompare(b.name));
    const us = states.filter((s) => s.country === 'US'), ca = states.filter((s) => s.country === 'CA');
    const cars = sumOf(idx.all, 'cars'), week = sumOf(idx.all, 'week');
    const grid = (list) => `<ul class="grid">${list.map((s) => `<li><a href="${SITE}/junkyards/${s.slug}">${esc(s.name)}<small>${plural(s.yards.length, 'yard')} · ${s.cars.toLocaleString()} cars</small></a></li>`).join('')}</ul>`;
    const desc = `${idx.all.length} self-service junkyards in ${us.length} states${ca.length ? ` and ${ca.length} Canadian province${ca.length === 1 ? '' : 's'}` : ''}, ${cars.toLocaleString()} cars on the lots. Live pick-and-pull inventory by state and city, scanned every 4 hours.`;
    const body = `<p class="kicker">Junkyards by state</p>
<h1 class="share-h">Self-service junkyards near you, by state</h1>
<div class="stats-bar"><div class="stat-card"><span class="label">Yards</span><span class="value">${idx.all.length}</span></div><div class="stat-card"><span class="label">Cars on the lots</span><span class="value">${cars.toLocaleString()}</span></div><div class="stat-card"><span class="label">New this week</span><span class="value accent">${week.toLocaleString()}</span></div></div>
<p class="share-sub">Every pick-and-pull yard YardScout tracks, by state: the yards near you, what's on their lots and what set out this week. As of ${stamp}.</p>
<div class="section">United States <span>· ${plural(us.length, 'state')}</span></div>${grid(us)}
${ca.length ? `<div class="section">Canada <span>· ${ca.length} province${ca.length === 1 ? '' : 's'}</span></div>${grid(ca)}` : ''}
${jyCta('state', 'all')}
<p class="links"><a href="${SITE}/yards">All ${idx.all.length} covered yards on one page</a> · <a href="${SITE}/landed">What landed this week, by make</a> · <a href="${SITE}/prices">Yard price lists</a>${fitsHubLink(fidx)}</p>
${storesLine()}${junkyardNote(stamp)}`;
    // This page lists states, so its ItemList is the state pages; the yards
    // themselves are listed (and marked up) on each state and city page.
    return layout({ title: `Self-service junkyards by state: ${plural(idx.all.length, 'yard')} with live inventory, ${cars.toLocaleString()} cars — YardScout`, ogTitle: `${idx.all.length} self-service junkyards with live inventory`, desc, canonical: SITE + '/junkyards', body, cache: 900, spec: `${idx.all.length} YARDS · ${cars.toLocaleString()} CARS`, ld: [ldItemList('Self-service junkyards by state', states.map((s) => [`Junkyards in ${s.name}`, `${SITE}/junkyards/${s.slug}`]))], lastModified: idx.scrapedAt, utm: ['state', 'all'] });
  }

  const st = idx.states.get(stateKey);
  if (!st && /^[a-z]{2}$/.test(stateKey)) {
    // /junkyards/tx → /junkyards/texas (people type the postal code).
    const byCode = [...idx.states.values()].find((s) => s.code.toLowerCase() === stateKey);
    if (byCode) return Response.redirect(`${SITE}/junkyards/${byCode.slug}${cityKey ? '/' + slugify(cityKey) : ''}`, 301);
  }
  if (!st) return junkyardsMissing('No tracked yards there', "YardScout doesn't track any self-service yards in that state yet.", SITE + '/junkyards', 'See every state');
  const stateUrl = `${SITE}/junkyards/${st.slug}`;
  const crumbs = [['Junkyards', SITE + '/junkyards'], [st.name, stateUrl]];

  if (!cityKey) {
    const cityNav = [...st.cities.values()].sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => `<a href="${stateUrl}/${c.slug}">${esc(c.name)}${c.alias ? ' area' : ''}</a>`).join(' · ');
    const makes = st.makes.length ? `<div class="section">What landed this week in ${esc(st.name)} <span>· ${st.week.toLocaleString()} cars</span></div>
<ul class="grid">${st.makes.map(([mk, n]) => `<li><a href="${SITE}/landed/${slugify(mk)}">${esc(mk)}<small>${n.toLocaleString()} set out in ${esc(st.code)}</small></a></li>`).join('')}</ul>
<p class="note" style="margin-top:.5rem">Top makes set out at ${esc(st.name)} yards in the last ${idx.days} days. Each make links to its nationwide list.</p>` : '';
    const groups = st.metros.map((m) => {
      const label = m.anchor ? m.cities.map((c) => c.name).join(' · ') : 'Other yards';
      const links = m.cities.map((c) => `<a href="${stateUrl}/${c.slug}">Junkyards in ${esc(c.name)}</a>`).join(' · ');
      return `<div class="section">${esc(label)} <span>· ${plural(m.yards.length, 'yard')} · ${m.cars.toLocaleString()} cars</span></div>
<div class="car-card">${yardRows(m.yards)}${links ? `<p class="statenav" style="margin:.4rem 0 0">${links}</p>` : ''}</div>`;
    }).join('');
    const yc = st.yards.length;
    const desc = `${plural(yc, 'self-service junkyard')} in ${st.name} with ${st.cars.toLocaleString()} cars on the lots and ${st.week.toLocaleString()} set out in the last ${idx.days} days. Live pick-and-pull inventory by city, scanned every 4 hours.`;
    const body = `<p class="kicker"><a href="${SITE}/junkyards">Junkyards</a> · ${esc(st.name)}</p>
<h1 class="share-h">Self-service junkyards in ${esc(st.name)}</h1>
<div class="stats-bar"><div class="stat-card"><span class="label">Yards</span><span class="value">${yc}</span></div><div class="stat-card"><span class="label">Cars on the lots</span><span class="value">${st.cars.toLocaleString()}</span></div><div class="stat-card"><span class="label">New this week</span><span class="value accent">${st.week.toLocaleString()}</span></div></div>
<p class="share-sub">The ${plural(yc, 'pick-and-pull yard')} in ${esc(st.name)} that YardScout tracks, with what's on each lot right now. As of ${stamp}.</p>
${cityNav ? `<p class="statenav">${cityNav}</p>` : ''}
${makes}${groups}
${jyCta('state', st.slug, nearHash(pointAmongYards(st.yards), st.name), `See the cars in ${st.name} yards`)}
<p class="links"><a href="${SITE}/junkyards">Junkyards in every state</a> · <a href="${SITE}/landed">What landed this week, by make</a>${fitsHubLink(fidx)}</p>
${storesLine()}${junkyardNote(stamp)}`;
    return layout({ title: `Junkyards in ${st.name}: ${plural(yc, 'self-service yard')} with live inventory (${plural(st.cars, 'car')}) — YardScout`, ogTitle: `${plural(yc, 'self-service junkyard')} in ${st.name}`, desc, canonical: stateUrl, body, cache: 900, spec: `${yc} YARD${yc === 1 ? '' : 'S'} · ${st.cars.toLocaleString()} CARS · ${st.code}`, ld: [ldBreadcrumb(crumbs), ldItemList(`Self-service junkyards in ${st.name}`, yardItems(st.metros.flatMap((m) => m.yards)))], lastModified: idx.scrapedAt, utm: ['state', st.slug] });
  }

  const city = st.cities.get(cityKey);
  if (!city) return junkyardsMissing('No tracked yards in that city', `YardScout doesn't track a self-service yard in that city. Here are the ${st.name} yards it does track.`, stateUrl, `Junkyards in ${st.name}`);
  const cityUrl = `${stateUrl}/${city.slug}`;
  const inCity = new Set(city.yards);
  // Nearby can cross a state line (Kansas City, Texarkana, St. Louis).
  const near = city.lat == null ? [] : idx.all.filter((y) => !inCity.has(y) && miles(city, y) <= NEAR_MILES)
    .sort((a, b) => miles(city, a) - miles(city, b));
  const pool = [...city.yards, ...near];
  // Newest first; same-day cars alternate between the yards instead of one
  // yard's whole day filling the list.
  const arrivals = pool.flatMap((y, yi) => y.newest.map((r, n) => ({ r, y, yi, n })))
    .sort((a, b) => String(b.r[4]).localeCompare(String(a.r[4])) || a.n - b.n || a.yi - b.yi)
    .slice(0, CITY_NEWEST);
  const items = arrivals.map(({ r, y }) => {
    const [year, make, model, row, date, key] = r;
    return `<li><a href="${SITE}/car/${encodeURIComponent(key)}">${esc(`${year || ''} ${make || ''} ${model || ''}`.trim())}<span class="where">${esc(y.loc)}</span></a><span class="meta">${row ? 'Row ' + esc(row) + '<br>' : ''}${esc(fmtDate(date))}</span></li>`;
  }).join('');
  const place = `${city.name}, ${st.code}`;
  const yc = city.yards.length;
  // A metro alias (METRO_ALIASES) has no yard inside the city: its figures
  // are the yards within NEAR_MILES, and every line says "near", not "in".
  const alias = !!city.alias;
  const shownYards = alias ? near : city.yards;
  const cars = alias ? sumOf(near, 'cars') : city.cars, week = alias ? sumOf(near, 'week') : city.week;
  const sc = shownYards.length;
  const heading = alias ? `Self-service junkyards near ${place}` : `Self-service junkyards in ${place}`;
  const desc = alias
    ? `${plural(sc, 'self-service junkyard')} within ${NEAR_MILES} miles of ${place} with ${cars.toLocaleString()} cars on the lots and ${week.toLocaleString()} set out in the last ${idx.days} days. YardScout tracks no yard inside ${city.name} itself. Newest arrivals with row numbers, as of ${fmtStamp(idx.scrapedAt)}.`
    : `${plural(yc, 'self-service junkyard')} in ${place} with ${city.cars.toLocaleString()} cars on the lots and ${city.week.toLocaleString()} set out in the last ${idx.days} days${near.length ? `, plus ${plural(near.length, 'yard')} within ${NEAR_MILES} miles` : ''}. Newest arrivals with row numbers, as of ${fmtStamp(idx.scrapedAt)}.`;
  const title = alias
    ? `Junkyards near ${place}: ${plural(sc, 'self-service yard')} within ${NEAR_MILES} miles, live inventory (${plural(cars, 'car')})`
    : `Junkyards in ${place}: ${plural(yc, 'self-service yard')} with live inventory (${plural(cars, 'car')})`;
  const body = `<p class="kicker"><a href="${SITE}/junkyards">Junkyards</a> · <a href="${stateUrl}">${esc(st.name)}</a> · ${esc(city.name)}</p>
<h1 class="share-h">${esc(heading)}</h1>
<div class="stats-bar"><div class="stat-card"><span class="label">${alias ? `Yards within ${NEAR_MILES} mi` : 'Yards'}</span><span class="value">${sc}</span></div><div class="stat-card"><span class="label">Cars on the lots</span><span class="value">${cars.toLocaleString()}</span></div><div class="stat-card"><span class="label">New this week</span><span class="value accent">${week.toLocaleString()}</span></div></div>
<p class="share-sub">${alias
    ? `YardScout tracks no self-service yard inside ${esc(city.name)} itself. The nearest ${sc === 1 ? 'one is' : 'ones are'} below, within ${NEAR_MILES} miles of the city centre, with what's on the lot right now. As of ${stamp}.`
    : `The pick-and-pull ${yc === 1 ? 'yard' : 'yards'} in ${esc(city.name)} that YardScout tracks, with what's on the lot right now. As of ${stamp}.`}</p>
${alias ? '' : `<div class="section">In ${esc(city.name)} <span>· ${plural(yc, 'yard')}</span></div>
<div class="car-card">${yardRows(city.yards)}</div>`}
${near.length ? `<div class="section">Within ${NEAR_MILES} miles <span>· ${plural(near.length, 'yard')}</span></div>
<div class="car-card">${yardRows(near, city)}</div>` : ''}
<div class="section">Newest arrivals <span>· ${pool.length === 1 ? 'this yard' : `${pool.length} yards`}</span></div>
<div class="car-card">${items ? `<ul class="rowlist">${items}</ul><p class="note">The newest set-outs on ${pool.length === 1 ? "the yard's" : "these yards'"} published lists. Each yard's page has its full week; search and alerts are in the app.</p>` : `<p style="margin:0;color:var(--text-dim);font-size:.875rem">${pool.length === 1 ? "This yard doesn't" : "These yards don't"} publish set-out dates, so there's no arrivals list. The cars are on the yard ${pool.length === 1 ? 'page' : 'pages'} above.</p>`}</div>
${jyCta('city', `${st.code}-${city.slug}`, nearHash(city.yards.length ? pointAmongYards(city.yards) : city, place), `See the cars ${alias ? 'near' : 'in'} ${city.name}`)}
<p class="links"><a href="${stateUrl}">All junkyards in ${esc(st.name)}</a> · <a href="${SITE}/landed">What landed this week, by make</a>${fitsHubLink(fidx)}</p>
${storesLine()}${junkyardNote(stamp)}`;
  return layout({ title: `${title} — YardScout`, ogTitle: alias ? `${plural(sc, 'self-service junkyard')} near ${place}` : `${plural(yc, 'self-service junkyard')} in ${place}`, desc, canonical: cityUrl, body, cache: 900, spec: `${sc} YARD${sc === 1 ? '' : 'S'} · ${cars.toLocaleString()} CARS · ${place}`, ld: [ldBreadcrumb([...crumbs, [city.name, cityUrl]]), ldItemList(alias || !near.length ? heading : `Self-service junkyards in and near ${place}`, yardItems(pool))], lastModified: idx.scrapedAt, utm: ['city', `${st.code}-${city.slug}`] });
}

/** Sitemap entries for every /junkyards page (folded into the sitemap). */
function junkyardSitemapUrls(idx) {
  if (!idx) return sitemapUrl('/junkyards');
  const u = (p) => sitemapUrl(p, idx.scrapedAt);
  return u('/junkyards') + [...idx.states.values()].map((st) => u(`/junkyards/${st.slug}`)
    + [...st.cities.values()].map((c) => u(`/junkyards/${st.slug}/${c.slug}`)).join('')).join('');
}

/* ---------- /prices — the yards' own price lists ----------
 *   /prices                      every chain with a list and a tracked yard
 *   /prices/<chain>              the chain's list; for a chain whose yards
 *                                post different lists, the price spread and
 *                                a link to each yard's list
 *   /prices/<chain>/<yard-slug>  one yard's list, where it is not the chain's
 * Data and rules: PRICE_CHAINS and priceRows() above. The price files have
 * no "read on" date, so these pages carry no Last-Modified and no sitemap
 * <lastmod>, and say nothing about when the list was read. */
const PRICES_URL = SITE + '/prices';
const PRICE_FILTER = '<input type="search" id="pl-q" class="pl-q" placeholder="Filter parts…" aria-label="Filter the price list">';
const PRICE_FILTER_JS = `<script>(function(){var q=document.getElementById('pl-q'),rows=[].slice.call(document.querySelectorAll('#pl-rows tbody tr'));if(!q)return;q.addEventListener('input',function(){var v=q.value.trim().toLowerCase();rows.forEach(function(tr){tr.style.display=!v||tr.textContent.toLowerCase().indexOf(v)>-1?'':'none';});});})();</script>`;
function pricesMissing(title, msg, status = 404) {
  return layout({ title: `${title} — YardScout`, desc: msg, canonical: PRICES_URL, status, robots: 'noindex', cache: status === 404 ? 120 : 60, body: `<h1 class="share-h">${esc(title)}</h1><p class="share-sub">${esc(msg)}</p><div class="cta"><a class="btn btn-primary" href="${PRICES_URL}">All price lists</a></div>${HUB_LINKS}` });
}
/** "alternator $32.99 plus $9.99 core, starter $30.99": real rows of the
 * list, for a page description. */
const priceExamples = (rows) => commonParts(rows).slice(0, 3).map((r) => `${r.part.toLowerCase()} ${money(r.price)}${r.core > 0 ? ` plus ${money(r.core)} core` : ''}`).join(', ');
/** Lowest and highest posted price per part across a set of yards' lists. */
function priceRanges(book, locs) {
  const parts = new Map();
  for (const loc of locs) {
    for (const r of book.yards.get(loc)) {
      let s = parts.get(r.part);
      if (!s) parts.set(r.part, s = { part: r.part, lo: r.price, hi: r.price, n: 0 });
      s.n++;
      if (r.price < s.lo) s.lo = r.price;
      if (r.price > s.hi) s.hi = r.price;
    }
  }
  return [...parts.values()].sort((a, b) => a.part.localeCompare(b.part, 'en', { sensitivity: 'base' }));
}
const yardWhere = (y) => [y.city, y.state].filter(Boolean).join(', ');

export async function renderPricesPage(chainArg, yardArg) {
  const [idx, fidx] = await Promise.all([junkyardIndex().catch(() => null), fitsIndex().catch(() => null)]);
  // The chain's tracked yards, from the junkyards index (null: index down).
  const yardsOf = (chain) => (idx ? idx.all.filter((y) => priceChainFor(y.loc) === chain).sort((a, b) => a.loc.localeCompare(b.loc)) : null);

  if (!chainArg) {
    if (!idx) return pricesMissing('Price lists are briefly unavailable', 'Try again in a minute.', 503);
    const chains = PRICE_CHAINS.map((c) => ({ c, yards: yardsOf(c) })).filter((x) => x.yards.length).sort((a, b) => a.c.label.localeCompare(b.c.label));
    const covered = chains.reduce((n, x) => n + x.yards.length, 0);
    const biggest = [...chains].sort((a, b) => b.yards.length - a.yards.length).slice(0, 3).map((x) => x.c.label);
    const desc = `Pull-it-yourself part price lists from ${chains.length} self-service junkyard chains and yards, covering ${covered} of the ${idx.all.length} yards YardScout tracks: ${biggest.join(', ')} and more.`;
    const body = `<p class="kicker">Price lists</p>
<h1 class="share-h">Self-service junkyard price lists</h1>
<p class="share-sub">What a part costs at the counter when you pull it yourself, from the price lists these yards publish. ${chains.length} chains and yards, covering ${covered} of the ${idx.all.length} yards YardScout tracks. The other tracked yards have no price list on YardScout yet.</p>
<div class="car-card"><ul class="rowlist">${chains.map(({ c, yards }) => `<li><a href="${priceUrl(c)}">${esc(c.label)} price list<span class="where">${esc([...new Set(yards.map((y) => y.state))].sort().join(', '))}</span></a><span class="meta">${plural(yards.length, 'yard')}</span></li>`).join('')}</ul></div>
${jyCta('prices', 'all')}
<p class="links"><a href="${SITE}/junkyards">Junkyards by state and city</a> · <a href="${SITE}/yards">All covered yards</a> · <a href="${SITE}/landed">What landed this week</a>${fitsHubLink(fidx)}</p>
${storesLine()}<p class="note">${PRICE_NOTE}</p>`;
    return layout({ title: `Junkyard price lists: pull prices at ${plural(covered, 'self-service yard')} — YardScout`, ogTitle: 'Self-service junkyard price lists', desc, canonical: PRICES_URL, body, cache: 3600, spec: `${chains.length} PRICE LISTS · ${covered} YARDS`, ld: [ldItemList('Self-service junkyard price lists', chains.map(({ c }) => [`${c.label} price list`, priceUrl(c)]))], utm: ['prices', 'all'] });
  }

  const chain = PRICE_CHAINS.find((c) => c.slug === safeDecode(chainArg).toLowerCase());
  if (!chain) return pricesMissing('No price list by that name', 'YardScout has no price list for that chain or yard.');
  const yards = yardsOf(chain);
  if (yards && !yards.length) return pricesMissing(`${chain.label} is not tracked right now`, `YardScout does not track a ${chain.label} yard at the moment, so its price list is not shown.`);
  const book = await priceBook(chain).catch(() => null);
  if (!book) return pricesMissing(`${chain.label} price list is briefly unavailable`, 'Try again in a minute.', 503);
  const chainUrl = priceUrl(chain);
  const hubCrumb = ['Price lists', PRICES_URL];
  const backLinks = `<p class="links"><a href="${PRICES_URL}">All junkyard price lists</a> · <a href="${SITE}/junkyards">Junkyards by state and city</a>${fitsHubLink(fidx)}</p>`;

  if (yardArg) {
    const key = safeDecode(yardArg).toLowerCase();
    // One list for the whole chain: a yard's URL is just that list.
    if (!book.yards) return (!yards || yards.some((y) => slugify(y.loc) === key)) ? Response.redirect(chainUrl, 301) : pricesMissing('No price list for that yard', `YardScout does not track a ${chain.label} yard by that name.`);
    const loc = [...book.yards.keys()].find((l) => slugify(l) === key && (!idx || idx.byLoc.has(l)));
    if (!loc) return pricesMissing('No price list for that yard', `YardScout has no ${chain.label} price list for a yard by that name.`);
    if (!ownPriceList(book, loc)) return Response.redirect(chainUrl, 301);
    const rows = book.yards.get(loc);
    const place = yardPlace(idx, loc);
    const where = place ? [place.city && place.city.name, place.st.code].filter(Boolean).join(', ') : '';
    const canonical = priceUrl(chain, loc);
    const examples = priceExamples(rows);
    const pname = yardPageName(loc);
    const desc = `${pname} self-service price list, ${plural(rows.length, 'part')}${examples ? ': ' + examples : ''}. From the yard's own published list; confirm at the counter.`;
    const body = `${crumbKicker([hubCrumb, [chain.label, chainUrl]], pname)}
<h1 class="share-h">${esc(pname)} price list</h1>
<p class="share-sub">${plural(rows.length, 'part')} on the price list ${esc(chain.label)} publishes for this yard${where ? ` in ${esc(where)}` : ''}. ${esc(chain.label)} prices are not the same at every yard, so this page is this yard's list only.</p>
<p class="links"><a href="${SITE}/yard/${slugify(loc)}">${esc(pname)} inventory</a> · <a href="${chainUrl}">${esc(chain.label)} prices at every yard</a></p>
<div class="car-card">${PRICE_FILTER}${priceTable(rows, 'pl-rows')}<p class="note">${PRICE_NOTE}</p></div>
${jyCta('prices', `${chain.slug}-${loc}`)}${backLinks}${storesLine()}${PRICE_FILTER_JS}`;
    return layout({ title: `${pname} price list: ${plural(rows.length, 'part')} and their pull prices — YardScout`, ogTitle: `${pname} price list`, desc, canonical, body, cache: 3600, spec: `${rows.length} PARTS · ${where || chain.label}`, ld: [ldBreadcrumb([hubCrumb, [chain.label, chainUrl], [pname, canonical]])], utm: ['prices', `${chain.slug}-${loc}`] });
  }

  const source = CHAIN_PRICE_PAGES.find((c) => c[2] === chain.label);
  if (book.rows) {
    // One list: the chain's own, or the one most of its yards post.
    const rows = book.rows;
    const onList = yards ? (book.base ? yards.filter((y) => book.base.locs.has(y.loc)) : yards) : null;
    const ownList = yards && book.base ? yards.filter((y) => ownPriceList(book, y.loc)) : [];
    const examples = priceExamples(rows);
    const desc = `${chain.label} self-service price list, ${plural(rows.length, 'part')}${examples ? ': ' + examples : ''}. From the yard's own published list; confirm at the counter.`;
    const scope = book.base
      ? `${plural(rows.length, 'part')} on the price list posted for ${onList ? onList.length : book.base.locs.size} of the ${onList ? onList.length + ownList.length : book.yards.size} ${esc(chain.label)} yards YardScout tracks.${ownList.length ? ` The other ${ownList.length === 1 ? 'yard posts its' : `${ownList.length} post their`} own list, linked below.` : ''}`
      : `${plural(rows.length, 'part')} on the self-service price list ${esc(chain.label)} publishes.${onList ? ` YardScout shows this list for the ${plural(onList.length, 'yard')} below.` : ''}`;
    const body = `${crumbKicker([hubCrumb], chain.label)}
<h1 class="share-h">${esc(chain.label)} price list</h1>
<p class="share-sub">${scope}${source && !book.base ? ` <a href="${esc(source[1])}" target="_blank" rel="noopener">${esc(chain.label)}'s own price page &#8599;</a>` : ''}</p>
<div class="car-card">${PRICE_FILTER}${priceTable(rows, 'pl-rows')}<p class="note">${PRICE_NOTE}</p></div>
${onList && onList.length ? `<div class="section">Yards on this list <span>· ${plural(onList.length, 'yard')}</span></div>
<div class="car-card">${yardRows(onList)}</div>` : ''}
${ownList.length ? `<div class="section">Yards with their own price list <span>· ${plural(ownList.length, 'yard')}</span></div>
<div class="car-card"><ul class="rowlist">${ownList.map((y) => `<li><a href="${priceUrl(chain, y.loc)}">${esc(y.loc)} price list<span class="where">${esc(yardWhere(y))}</span></a><span class="meta">${plural(book.yards.get(y.loc).length, 'part')}</span></li>`).join('')}</ul></div>` : ''}
${jyCta('prices', chain.slug)}${backLinks}${storesLine()}${PRICE_FILTER_JS}`;
    return layout({ title: `${chain.label} price list: ${plural(rows.length, 'part')} and their pull prices — YardScout`, ogTitle: `${chain.label} price list`, desc, canonical: chainUrl, body, cache: 3600, spec: `${rows.length} PARTS${onList ? ` · ${plural(onList.length, 'YARD').toUpperCase()}` : ''}`, ld: [ldBreadcrumb([hubCrumb, [chain.label, chainUrl]])], utm: ['prices', chain.slug] });
  }

  // Every yard posts its own list and no list covers most of them: show the
  // spread, and send the reader to their yard's exact list.
  const listed = yards ? yards.filter((y) => book.yards.has(y.loc)) : [...book.yards.keys()].map((loc) => ({ loc, city: '', state: '' }));
  if (!listed.length) return pricesMissing(`${chain.label} is not tracked right now`, `YardScout does not track a ${chain.label} yard with a price list at the moment.`);
  const ranges = priceRanges(book, listed.map((y) => y.loc));
  const lists = new Set(listed.map((y) => book.yards.get(y.loc).map((r) => `${r.part}\t${r.price}\t${r.core}`).join('\n'))).size;
  const examples = commonParts(ranges).slice(0, 3).map((r) => `${r.part.toLowerCase()} ${r.lo === r.hi ? money(r.lo) : `${money(r.lo)} to ${money(r.hi)}`}`).join(', ');
  const desc = `${chain.label} self-service price lists for ${plural(listed.length, 'yard')}, ${plural(ranges.length, 'part')}${examples ? ': ' + examples : ''}. Prices differ by yard; each yard's own published list is linked.`;
  const body = `${crumbKicker([hubCrumb], chain.label)}
<h1 class="share-h">${esc(chain.label)} price list</h1>
<p class="share-sub">${esc(chain.label)} posts a price list for each yard, and they are not all the same: ${plural(lists, 'different list')} across the ${plural(listed.length, 'yard')} YardScout tracks. Pick your yard for its exact prices; the table under the yards shows the lowest and highest posted price for each part.</p>
<div class="section">Price list by yard <span>· ${plural(listed.length, 'yard')}</span></div>
<div class="car-card"><ul class="rowlist">${listed.map((y) => `<li><a href="${priceUrl(chain, y.loc)}">${esc(y.loc)} price list<span class="where">${esc(yardWhere(y))}</span></a><span class="meta">${plural(book.yards.get(y.loc).length, 'part')}</span></li>`).join('')}</ul></div>
<div class="section">Lowest and highest posted price <span>· ${plural(ranges.length, 'part')}</span></div>
<div class="car-card">${PRICE_FILTER}<table class="ptable" id="pl-rows"><thead><tr><th>Part</th><th class="num">Low</th><th class="num">High</th><th class="num">Yards</th></tr></thead><tbody>${ranges.map((r) => `<tr><td>${esc(r.part)}</td><td class="num">${money(r.lo)}</td><td class="num">${money(r.hi)}</td><td class="num">${r.n}</td></tr>`).join('')}</tbody></table>
<p class="note">"Yards" is how many of the ${listed.length} lists carry the part. Core charges are on each yard's own list. ${PRICE_NOTE}</p></div>
${jyCta('prices', chain.slug)}${backLinks}${storesLine()}${PRICE_FILTER_JS}`;
  return layout({ title: `${chain.label} price list: ${plural(ranges.length, 'part')}, prices at ${plural(listed.length, 'yard')} — YardScout`, ogTitle: `${chain.label} price lists`, desc, canonical: chainUrl, body, cache: 3600, spec: `${ranges.length} PARTS · ${plural(listed.length, 'YARD').toUpperCase()}`, ld: [ldBreadcrumb([hubCrumb, [chain.label, chainUrl]])], utm: ['prices', chain.slug] });
}

/** Sitemap entries for the price pages: the hub, each chain with a tracked
 * yard, and each yard that has a list of its own. No <lastmod>: the price
 * files do not say when they were read. */
async function priceSitemapUrls(idx) {
  if (!idx) return '';
  const used = new Set(idx.all.map((y) => priceChainFor(y.loc)));
  const chains = PRICE_CHAINS.filter((c) => used.has(c));
  // Only the per-yard files need reading, to know which yards differ.
  const books = await Promise.all(chains.map((c) => (c.kind === 'dict' ? priceBook(c).catch(() => null) : null)));
  return sitemapUrl('/prices') + chains.map((c, i) => sitemapUrl(`/prices/${c.slug}`)
    + (books[i] ? [...books[i].yards.keys()].filter((loc) => idx.byLoc.has(loc) && ownPriceList(books[i], loc)).map((loc) => sitemapUrl(`/prices/${c.slug}/${slugify(loc)}`)).join('') : '')).join('');
}

/* ---------- /fits, /fits/<make>, /fits/<make>/<model> (2026-12-24) ----------
 * Which model years share a part. From docs/data/fits/ (scraper/fits_pages.py,
 * every scan; the format is documented there):
 *   index.json   {scrapedAt, panels, makes: {make: {slug, models: [[model, slug, onLots, windows], ...]}}}
 *   <make>.json  {scrapedAt, make, slug, models: [{model, slug, total, gens, mixed, parts, panels, bodies, shared, more}]}
 * Nothing is decided here: the years are the ones the app shows for free on a
 * car's screen and in the Parts tab, and for bumpers, hood, fenders, doors and
 * lids (panels) the ones a carmaker's part number covers. Years in one group
 * share the part. What lies between two groups is a changed part or one
 * nothing we trust calls the same, and the page says so. In `parts` a group of
 * one year is a year without a known neighbour. No prices, no promise that a
 * part fits. Data without panels gives the page without that section. */
const FIT_TIPS = {
  'Front bumper': 'Fog lamps, parking sensors and sport trims take their own cover, even in the same year.',
  'Grille': 'Trims differ in chrome, mesh and emblem, and some hold a camera or radar.',
  'Hood': 'Check for a scoop, the washer jets and the lamp cutouts.',
  'Front fender': 'Left and right differ. Check the holes for side lamps, badges and flares.',
  'Front door': 'Left and right differ, and so do two- and four-door cars. Glass, motor and wiring go by trim.',
  'Rear door': 'Left and right differ. Glass, motor and wiring go by trim.',
  'Rear bumper': 'Match the exhaust cutouts, the parking sensors and a tow hitch opening.',
  'Trunk lid': 'Match the spoiler holes, the lamps in the lid and the camera.',
  'Liftgate': 'Match the wiper, the opening glass, the camera and a power closer.',
  'Headlights': 'Halogen, HID and LED lamps are different parts, even in the same year.',
  'Coupe headlights': 'Halogen, HID and LED lamps are different parts, even in the same year.',
  'Tail lights': 'Bulb, LED and tinted lamps are different parts, even in the same year.',
  'Side mirrors': 'Match power, heat, turn signal and blind-spot features.',
  'Tailgate': 'Match the lock and the camera. A stepside bed takes another one.',
  'Window regulator and motor': 'Left and right differ, and so do two- and four-door cars.',
  'Power window switch': 'Count the buttons and match the plug.',
  'Climate control panel': 'Manual and automatic panels don\u2019t swap. Match the plugs.',
  'Gauge cluster': 'Match the plugs and the part number. The mileage usually comes with the cluster, and newer ones may need programming.',
  'Third-row seat': 'Not every one was built with a third row. Match the color and how it folds.',
};
/* The Parts tab's own id of a part on these pages (docs/data/interchange.json
 * "categories"; test/fits_pages_unit.mjs compares): "Find one near you" opens
 * that tab with the car and the part filled in, and it asks only for the year.
 * No link where the tab would answer with less than this page says: bumpers,
 * hood, fenders, doors and lids (it still offers every year of the body) and
 * the lamps of one body style (it doesn't ask for the style yet). */
export const FIT_PART_ID = {
  'Headlights': 'headlights', 'Tail lights': 'tail-lights', 'Side mirrors': 'side-mirrors', 'Tailgate': 'tailgate',
  'Third-row seat': 'third-row-seat', 'Window regulator and motor': 'window-regulator', 'Power window switch': 'window-switch',
  'Climate control panel': 'climate-control', 'Gauge cluster': 'gauge-cluster',
};
/** Part ids named in /llms.txt for a link into the Parts tab. */
export const LINK_PARTS = [...Object.values(FIT_PART_ID), 'front-seats', 'radio', 'alternator', 'starter', 'ecm', 'wheels'];
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** [2008, 2012, ...] -> "2008\u20132012", one year -> "2008". */
const yearsText = ([a, b]) => (a === b ? String(a) : `${a}\u2013${b}`);
/** "a", "a and b", "a, b and c" */
const andList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] || '');
const upFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** A part's name inside a sentence. */
const partWord = (p) => (p === 'Window regulator and motor' ? 'window regulator' : p.toLowerCase());

/** What the parts say about the body with the most cars on the lots, in two
 * plain sentences: parts that fit across all its years, and parts that go by
 * groups of at least two years which cover it without a hole. */
export function fitSummary(m) {
  const g = (m.gens || []).slice().sort((a, b) => b[2] - a[2])[0];
  if (!g || g[0] === g[1]) return '';
  const same = [], split = new Map();
  for (const [part, ws] of m.parts) {
    if (ws.some((w) => w[0] <= g[0] && w[1] >= g[1])) { same.push(partWord(part)); continue; }
    const inside = ws.filter((w) => w[1] >= g[0] && w[0] <= g[1]);
    const whole = inside.length > 1 && inside[0][0] <= g[0] && inside[inside.length - 1][1] >= g[1]
      && inside.every((w, i) => w[1] > w[0] && (!i || w[0] <= inside[i - 1][1] + 1));
    if (!whole) continue;
    const key = andList(inside.map(yearsText));
    split.set(key, [...(split.get(key) || []), partWord(part)]);
  }
  const many = (xs) => xs.length > 1 || /s$/.test(xs[0]);
  const out = [];
  if (same.length) out.push(`On the ${yearsText(g)} body the ${andList(same)} ${many(same) ? 'fit' : 'fits'} across all years.`);
  for (const [key, parts] of split) out.push(`${out.length ? '' : `On the ${yearsText(g)} body: `}${upFirst(andList(parts))} ${many(parts) ? 'go' : 'goes'} by ${key}.`);
  return out.join(' ');
}

/** What the /fits pages cover, for the sentences on the hub, the make pages
 * and in /llms.txt. */
const fitWords = (panels) => (panels ? 'headlights, tail lights, mirrors, bumpers, hood, fenders, doors, window and dash parts' : 'headlights, tail lights, mirrors, window and dash parts');

/** The fullest description a search result shows whole (160 characters). */
const fitDesc = (candidates) => candidates.find((d) => d.length <= 160) || candidates[candidates.length - 1];

/** The page's description: the year groups themselves, as many as fit; the
 * front bumper and the hood come right after the headlights. */
function fitDescription(name, m) {
  let d = `Which ${name} years share a part.`;
  const first = (m.panels || []).filter(([part]) => part === 'Front bumper' || part === 'Hood');
  for (const [part, ws] of [...m.parts.slice(0, 1), ...first, ...m.parts.slice(1)]) {
    const more = ` ${part}: ${ws.map(yearsText).join(', ')}.`;
    if ((d + more).length <= 158) d += more;
  }
  return d;
}

const fitsMissing = (status, h1, msg, links = '') => modelMissing('Which years fit', h1, msg, status, `<div class="cta"><a class="btn btn-primary" href="${SITE}/fits">Every model</a></div>${links}`);

/* /fits/facelift: how often a panel keeps its part number at a facelift. The
 * counts are facelift_study.js (scraper/oem_fitment/facelift_study.py says how
 * they are made), not scan data, so the page stands without the fits files;
 * `idx` only adds the links to the example models' own pages. The picture for
 * link previews is drawn from the same counts by tools/facelift_card.mjs. */
const FACELIFT_URL = SITE + '/fits/facelift';
/** The study's panels with their shares, the one that stays the same most often first. */
export const faceliftRows = (study = FACELIFTS) => study.parts.map(([name, changed, both, total]) => {
  const pct = (n) => Math.round((100 * n) / total);
  return { name, total, n: [total - changed - both, both, changed], same: pct(total - changed - both), both: pct(both), changed: pct(changed) };
});
/** "Rear door", "Front door", "Hood" -> "doors and hood": a side's panels come in pairs. */
const panelList = (names) => andList([...new Set(names.map((n) => (/ door$/.test(n) ? 'doors' : n === 'Front fender' ? 'front fenders' : n.toLowerCase())))]);

export function renderFaceliftPage(idx) {
  const rows = faceliftRows(), S = FACELIFTS;
  const names = (test) => rows.filter(test).map((r) => r.name);
  const keep = names((r) => r.same >= 70), either = names((r) => r.same >= 45 && r.same < 70), change = names((r) => r.same < 45);
  const row = (r) => `<li><div class="fl-h"><b>${esc(r.name)}</b><span>${r.same}%</span></div>
<div class="fl-bar" aria-hidden="true">${['same', 'both', 'new'].map((k, i) => (r.n[i] ? `<i class="${k}" style="flex:${r.n[i]}" title="${r.n[i]} of ${r.total}"></i>` : '')).join('')}</div>
<p>${r.both}% both, ${r.changed}% new only. ${r.total.toLocaleString()} compared.</p></li>`;
  const example = ([mk, md, year, body, changed, both, same]) => {
    const url = fitsPageByName(idx, mk, md), name = `${year} ${mk} ${md}`;
    return `<div class="fit"><h3>${url ? `<a href="${url}">${esc(name)}</a>` : esc(name)}</h3>
<p class="fit-on">New: ${esc(panelList(changed))}.${both.length ? ` Old and new: ${esc(panelList(both))}.` : ''} Same: ${esc(panelList(same))}.</p><p>Facelift of the ${yearsText(body)} body.</p></div>`;
  };
  const body = `${crumbKicker([['Which years fit', SITE + '/fits']], 'Facelifts')}
<h1 class="share-h">Which body parts change at a facelift?</h1>
<p class="share-sub">Halfway through a generation most cars get a facelift (a mid-cycle refresh): new lights, often a new nose. Does a door, a hood or a bumper from the years before still fit? We compared the carmakers\u2019 part numbers on both sides of ${S.facelifts.toLocaleString()} facelifts: ${S.makes} makes, ${S.years.join(' to ')}.</p>
<h2 class="section">Same part number before and after</h2>
<div class="car-card"><ul class="fl-key"><li><i class="same"></i>Same number</li><li><i class="both"></i>Old and new both listed</li><li><i class="new"></i>New number only</li></ul>
<ul class="fl" id="facelift-chart">${rows.map(row).join('\n')}</ul></div>
<h2 class="section">At the yard</h2>
<div class="car-card">${[
    [keep, 'Look at every year of the same body', 'These usually carry over.'],
    [either, 'Check the number', 'These can go either way. Your model\u2019s page says which years share one.'],
    [change, 'Stay on your side of the facelift', 'These usually change.'],
  ].filter(([ps]) => ps.length).map(([ps, what, why]) => `<div class="fit"><h3>${upFirst(esc(panelList(ps)))}</h3><p class="fit-on">${what}. ${why}</p></div>`).join('')}</div>
<div class="cta"><a class="btn btn-primary" href="${SITE}/fits">Find your model\u2019s years</a>${appBtn(appHref('fits', 'facelift', '#tab=live'), 'Cars on the lots near you')}</div>
<h2 class="section">Examples <span>· ${S.cars.length}</span></h2>
<div class="car-card">${S.cars.map(example).join('')}</div>
<h2 class="section">How we counted</h2>
<p class="share-sub">A facelift here is a model year in which the headlights and the tail lights changed while the body stayed. For each panel we read the part numbers the carmaker lists before and after it. Same: one number covers both sides and no other one starts. Old and new: the old number stays and another one joins it. Some versions may have got a new part, or the same part a second number; the catalog doesn\u2019t say which. New only: no number covers both sides.</p>
<p class="share-sub">A new number is a new part on paper, and sometimes only there: a door can get one without changing its shape. Where a catalog doesn\u2019t cover both sides, the facelift is left out for that panel, so every line has its own count.</p>
<p class="note">The year tells you where to look, the number on the part tells you it fits. Counted ${fmtDate(S.asOf)}.</p>
${storesLine()}${HUB_LINKS}`;
  return layout({ title: fitTitle([`Which body parts change at a facelift? ${S.facelifts} compared — YardScout`, 'Which body parts change at a facelift? — YardScout']), desc: fitDesc([rows, rows.filter((r) => r.name !== 'Liftgate' && r.name !== 'Trunk lid')].map((rs) => `How often a panel keeps its part number at a facelift: ${rs.map((r) => `${r.name.toLowerCase()} ${r.same}%`).join(', ')}.`)), canonical: FACELIFT_URL, body, cache: 3600, spec: `${S.facelifts} FACELIFTS COMPARED`, ld: [ldBreadcrumb([['Which years fit', SITE + '/fits'], ['What changes at a facelift', FACELIFT_URL]])], lastModified: S.asOf, utm: ['fits', 'facelift'], tail: landedCountScript('fits-facelift'), image: SITE + '/og-facelift.png?v=1' });
}

export async function renderFitsPage(makeArg = '', modelArg = '') {
  const makeSlug = safeDecode(makeArg).toLowerCase(), modelSlug = safeDecode(modelArg).toLowerCase();
  if (makeSlug === 'facelift' && !modelArg) return renderFaceliftPage(await fitsIndex());
  const res = await dataFetch('fits/index.json', 900);
  if (res.status === 404) return modelMissing('Which years fit', 'These pages are not built yet', 'They fill in with the next inventory scan (every 4 hours).', 503);
  const idx = res.data;
  if (!idx || !idx.makes) return modelMissing('Which years fit', 'Briefly unavailable', 'The data could not be read. Try again in a minute.', 503);
  const makes = Object.entries(idx.makes).sort((a, b) => a[0].localeCompare(b[0]));
  const hub = ['Which years fit', SITE + '/fits'];
  const stamp = esc(fmtStamp(idx.scrapedAt));
  const base = 'Match the number on the part before you pay: the years tell you where to look, the number tells you it fits.';
  if (!makeArg) {
    const n = makes.reduce((k, [, e]) => k + e.models.length, 0);
    const canonical = SITE + '/fits';
    const body = `<p class="kicker">Which years fit</p>
<h1 class="share-h">Which model years share a part? ${n.toLocaleString()} models, year by year</h1>
<p class="share-sub">A part from another year only helps if it is the same part. Pick your model to see which years share its ${fitWords(idx.panels)}, which other cars carry the same one, and how many are on self-service junkyard lots right now.</p>
<p class="links"><a href="${FACELIFT_URL}">Which body parts change at a facelift? ${FACELIFTS.facelifts} compared</a></p>
<p class="statenav">Jump to: ${makes.map(([mk, e]) => `<a href="#${esc(e.slug)}">${esc(mk)}</a>`).join(' · ')}</p>
${makes.map(([mk, e]) => `<h2 class="section" id="${esc(e.slug)}"><a href="${SITE}/fits/${e.slug}">${esc(mk)}</a> <span>· ${plural(e.models.length, 'model')}</span></h2>
<ul class="grid">${e.models.map(([md, s, total]) => `<li><a href="${SITE}/fits/${e.slug}/${s}">${esc(md)}<small>${total.toLocaleString()} on lots</small></a></li>`).join('')}</ul>`).join('\n')}
<p class="note">${base} Cars on the lots as of ${stamp}, refreshed every 4 hours.</p>
${storesLine()}${HUB_LINKS}`;
    return layout({ title: 'Which years fit? Junkyard parts by model year — YardScout', desc: fitDesc([', with the cars on self-service junkyard lots now.', ', with cars on the lots now.', '.'].map((end) => `Which model years share ${fitWords(idx.panels)}, for ${n.toLocaleString()} models${end}`)), canonical, body, cache: 900, spec: `${n.toLocaleString()} MODELS BY YEAR`, ld: [ldBreadcrumb([hub])], lastModified: idx.scrapedAt, utm: ['fits', 'all'], tail: landedCountScript('fits') });
  }
  const hit = makes.find(([, e]) => e.slug === makeSlug);
  if (!hit) return fitsMissing(404, 'No page by that name', 'These pages exist for models with enough cars on the lots.');
  const [mk, me] = hit;
  const makeUrl = `${SITE}/fits/${me.slug}`;
  const entry = modelSlug && me.models.find(([, s]) => s === modelSlug);
  const others = (except) => {
    const sib = me.models.filter(([, s]) => s !== except);
    return sib.length ? `<h2 class="section">Other ${esc(mk)} models <span>· ${sib.length}</span></h2>
<ul class="grid">${sib.map(([md, s, total]) => `<li><a href="${makeUrl}/${s}">${esc(md)}<small>${total.toLocaleString()} on lots</small></a></li>`).join('')}</ul>` : '';
  };
  if (modelArg && !entry) return fitsMissing(404, `No ${mk} model by that name here`, `${esc(mk)} models with a page are listed below.`, others(''));
  const file = (await dataFetch(`fits/${me.slug}.json`, 900)).data;
  if (!file || !Array.isArray(file.models)) return fitsMissing(503, 'Briefly unavailable', 'The data could not be read. Try again in a minute.');

  if (!entry) {
    const total = file.models.reduce((k, m) => k + m.total, 0);
    const body = `${crumbKicker([hub], mk)}
<h1 class="share-h">${esc(mk)} parts by year: which model years share a part</h1>
<p class="share-sub">Body and dash parts rarely carry over from one body of a model to the next. These are the bodies of each ${esc(mk)} on the lots we track, by model year. Pick a model for its ${fitWords(file.models.some((m) => m.panels))}, year by year.</p>
<div class="car-card"><ul class="rowlist">${file.models.map((m) => `<li><a href="${makeUrl}/${m.slug}">${esc(m.model)}<span class="where">${esc(m.gens.map(yearsText).join(' · '))}</span></a><span class="meta">${m.total.toLocaleString()}<br>on lots</span></li>`).join('')}</ul></div>
<p class="note">${base} Cars on the lots as of ${stamp}, refreshed every 4 hours.</p>
${storesLine()}<p class="links"><a href="${SITE}/fits">Every make</a> · <a href="${SITE}/landed/${me.slug}">${esc(mk)} arrivals this week</a> · <a href="${SITE}/junkyards">Junkyards by state</a></p>`;
    return layout({ title: fitTitle([`${mk} parts by year: which model years fit — YardScout`, `${mk} parts by year: which years fit`]), desc: fitDesc([` ${total.toLocaleString()} on self-service lots now.`, ` ${total.toLocaleString()} on lots now.`, ''].map((end) => `Which model years share a part, for ${plural(file.models.length, `${mk} model`)}: ${fitWords(file.models.some((m) => m.panels))}.${end}`)), canonical: makeUrl, body, cache: 900, spec: `${file.models.length} ${mk.toUpperCase()} MODELS`, ld: [ldBreadcrumb([hub, [mk, makeUrl]]), ldItemList(`${mk} models: which years share a part`, file.models.map((m) => [`${mk} ${m.model}`, `${makeUrl}/${m.slug}`]))], lastModified: file.scrapedAt, utm: ['fits', me.slug], tail: landedCountScript(`fits-${me.slug}`) });
  }

  const m = file.models.find((x) => x.slug === modelSlug);
  if (!m) return fitsMissing(503, 'Briefly unavailable', 'The data could not be read. Try again in a minute.');
  const md = m.model, name = `${mk} ${md}`, cmp = `${me.slug}-${m.slug}`, canonical = `${makeUrl}/${m.slug}`;
  const cars = (w) => appHref('fits', cmp, `#cars=${encodeURIComponent(mk)}|${encodeURIComponent(md)}${w ? `|${w[0]}${w[1] > w[0] ? '-' + w[1] : ''}` : ''}`);
  const chip = (w) => `<li><a href="${esc(cars(w))}" rel="nofollow" title="${esc(`${yearsText(w)} ${name} on the lots near you`)}">${yearsText(w)} <small>${plural(w[2], 'car')}</small></a></li>`;
  const partsTab = (id = '') => esc(appHref('fits', cmp, `#tab=parts&parts=${encodeURIComponent(mk)}|${encodeURIComponent(md)}${id ? '||' + id : ''}`));
  const byBody = (m.bodies || []).some((b) => b[2].length > 1);
  const partBlock = ([part, ws]) => {
    const groups = ws.filter((w) => w[1] > w[0]), alone = ws.filter((w) => w[1] === w[0]);
    const tip = [FIT_TIPS[part], part === 'Tail lights' && byBody ? 'Sedan, coupe, hatchback and wagon ones usually differ too: match the body style.' : ''].filter(Boolean).join(' ');
    const find = FIT_PART_ID[part] ? `<a href="${partsTab(FIT_PART_ID[part])}" rel="nofollow" aria-label="${esc(`Find one near you: ${name} ${partWord(part)}`)}">Find one near you</a>` : '';
    return `<div class="fit" id="${slugify(part)}"><div class="fit-h"><h3>${esc(part)}</h3>${find}</div>${groups.length ? `<ul>${groups.map(chip).join('')}</ul>` : ''}
${alone.length ? `<p>For ${andList(alone.map((w) => `<a href="${esc(cars(w))}" rel="nofollow">${w[0]}</a>`))} we can only confirm the same year.</p>` : ''}${tip ? `<p>${tip}</p>` : ''}</div>`;
  };
  // A panel's group is covered by one part number; single years come in `open`,
  // the years from which the carmaker lists a second number in `joins`.
  const panelBlock = ([part, ws, open, joins]) => `<div class="fit" id="${slugify(part)}"><h3>${esc(part)}</h3><ul>${ws.map(chip).join('')}</ul>
${open && open.length ? `<p>For ${andList(open.map((w) => `<a href="${esc(cars(w))}" rel="nofollow">${yearsText(w)}</a>`))} we can only confirm the same year.</p>` : ''}${joins && joins.length ? `<p>From ${andList(joins.map(String))} ${esc(mk)} lists a new number next to the older one. Match the number when you cross ${joins.length > 1 ? 'those years' : 'that year'}.</p>` : ''}${FIT_TIPS[part] ? `<p>${FIT_TIPS[part]}</p>` : ''}</div>`;
  const panels = m.panels || [], sheetNames = panels.map(([part]) => part);
  const jump = [...m.parts, ...panels].map(([part]) => `<a href="#${slugify(part)}">${esc(part)}</a>`);
  const pageOf = (mk2, md2) => { const e = idx.makes[mk2]; const r = e && e.models.find(([x]) => x === md2); return r ? `<a href="${SITE}/fits/${e.slug}/${r[1]}">${esc(md2)}</a>` : esc(md2); };
  const shared = (m.shared || []).map(([part, sure, w, cars2, note]) => `<div class="fit"><h3>${esc(part)}, ${yearsText(w)}</h3>
<p class="fit-on">${sure ? 'Same part' : 'Likely the same part, check the number'}: ${cars2.map(([mk2, mds, a, b]) => `${esc(mk2)} ${andList(mds.map((x) => pageOf(mk2, x)))} ${yearsText([a, b])}`).join('; ')}.</p>${note ? `<p>${esc(upFirst(note))}.</p>` : ''}</div>`).join('');
  const styles = (g) => [...new Set((m.bodies || []).filter(([a, b]) => a <= g[1] && b >= g[0]).flatMap((x) => x[2]))];
  const gens = m.gens || [];
  const bodies = `<div class="car-card"><ul class="rowlist">${gens.map((g) => `<li><a href="${esc(cars(g))}" rel="nofollow">${yearsText(g)} ${esc(name)}${styles(g).length > 1 ? `<span class="where">${esc(andList(styles(g)))}</span>` : ''}</a><span class="meta">${g[2].toLocaleString()}<br>on lots</span></li>`).join('')}</ul>
${m.mixed && m.mixed.length ? `<p class="note">The old and the new body were both sold as ${andList(m.mixed)} models: go by the car, not only by the year.</p>` : ''}</div>`;
  const count = gens.length > 1 ? `The ones on the lots come in ${WORDS[gens.length] || gens.length} bodies: ${andList(gens.map(yearsText))}. Body and dash parts rarely carry over from one to the next.`
    : gens.length ? `Nearly all on the lots are one body, ${yearsText(gens[0])}.` : '';
  // The body with the most cars, when it comes in more than one body style:
  // "fits across all years" is about years, a coupe's mirror is not a sedan's.
  const top = gens.slice().sort((a, b) => b[2] - a[2])[0];
  const kinds = top ? styles(top) : [];
  const panelSummary = fitSummary({ gens, parts: panels });
  const summary = [fitSummary(m), kinds.length > 1 ? `The ${yearsText(top)} ${md} comes as ${andList(kinds)}: match the body style too, not only the year.` : ''].filter(Boolean).join(' ');
  const cta =`<div class="cta">${appBtn(cars(), `See every ${esc(md)} near you`, true)}${appBtn(appHref('fits', cmp, `#watch=${encodeURIComponent(mk)}|${encodeURIComponent(md)}`), `Alert me when the next ${esc(md)} sets out near me`)}</div>`;
  const body = `${crumbKicker([hub, [mk, makeUrl]], md)}
<h1 class="share-h">${esc(name)} parts interchange: which years fit</h1>
<p class="share-sub">Which ${esc(name)} years share a part, and which don\u2019t. ${esc(count)}</p>
${summary ? `<p class="share-sub" id="summary">${esc(summary)}</p>` : ''}
${cta}
${jump.length > 5 ? `<p class="statenav" id="jump">Jump to: ${jump.join(' · ')}</p>
` : ''}${m.parts.length ? `<h2 class="section">Years that share each part</h2>
<div class="car-card">${m.parts.map(partBlock).join('\n')}</div>
` : ''}${panels.length ? `<h2 class="section">${esc(upFirst(andList([[['Front bumper', 'Rear bumper'], 'bumpers'], [['Grille'], 'grille'], [['Hood'], 'hood'], [['Front fender'], 'fenders'], [['Front door', 'Rear door'], 'doors'], [['Trunk lid'], 'trunk lid'], [['Liftgate'], 'liftgate']].filter(([ps]) => ps.some((p) => sheetNames.includes(p))).map(([, w]) => w))))}</h2>
${panelSummary || byBody ? `<p class="share-sub" id="panel-summary">${esc([panelSummary, byBody ? 'Match the body style too: a coupe\u2019s panels are not a sedan\u2019s.' : ''].filter(Boolean).join(' '))}</p>
` : ''}<div class="car-card">${panels.map(panelBlock).join('\n')}</div>
<p class="links"><a href="${FACELIFT_URL}">Which body parts usually change at a facelift?</a></p>
` : ''}<p class="note">A part fits across the years of its group. Between two groups the part changed, or nothing we trust says it is the same. Tap a group to see those cars near you.</p>
${shared ? `<h2 class="section">The same part on other cars</h2>
<div class="car-card">${shared}</div>` : ''}
<h2 class="section">${esc(md)} bodies on the lots <span>· ${m.total.toLocaleString()} cars</span></h2>
${bodies}
<h2 class="section">Alternator, starter, engine computer</h2>
<p class="share-sub">These go by the engine, not by the year alone. The Parts tab asks for your year and engine and lists the cars near you that carry the same part.${m.more && m.more.length ? ` It also has matches by part number with the ${esc(andList(m.more))}.` : ''}</p>
<div class="cta"><a class="btn" href="${partsTab()}" rel="nofollow">Find ${esc(md)} parts near you</a></div>
<p class="note">${base} The years come from carmakers\u2019 part numbers, published model-change guides and the body each year shares. Cars on the lots as of ${stamp}, refreshed every 4 hours; yards crush cars to make room, so call before a long drive.</p>
${storesLine()}
${others(m.slug)}
<p class="links"><a href="${SITE}/landed/${me.slug}/${m.slug}">${esc(name)} set out this week, by state</a> · <a href="${makeUrl}">${esc(mk)} by year</a> · <a href="${SITE}/fits">Every make</a> · <a href="${SITE}/prices">Yard price lists</a></p>`;
  return layout({ title: fitTitle([`${name} parts interchange: which years fit — YardScout`, `${name} parts interchange: which years fit`, `${name} parts: which years fit`]), ogTitle: `${name}: which years share parts`, desc: fitDescription(name, m), canonical, body, cache: 900, spec: `${m.total.toLocaleString()} ${md.toUpperCase()} ON LOTS`, ld: [ldBreadcrumb([hub, [mk, makeUrl], [name, canonical]])], lastModified: file.scrapedAt, utm: ['fits', cmp], tail: landedCountScript(`fits-${cmp}`) });
}

/** The index of the /fits pages, or null (callers that only add links leave them out). */
async function fitsIndex() {
  const r = await dataFetch('fits/index.json', 900);
  return r.data && r.data.makes ? r.data : null;
}
/** The /fits page of a model by its /landed slugs, '' when it has none. */
function fitsPageUrl(idx, makeSlug, modelSlug) {
  const e = idx && Object.values(idx.makes).find((x) => x.slug === makeSlug);
  return e && e.models.some(([, s]) => s === modelSlug) ? `${SITE}/fits/${makeSlug}/${modelSlug}` : '';
}
/** The same by the names a yard list carries ("Ford", "Escape"). */
function fitsPageByName(idx, make, model) {
  const e = idx && idx.makes[make], hit = e && e.models.find(([md]) => md === model);
  return hit ? `${SITE}/fits/${e.slug}/${hit[1]}` : '';
}
/** The hub as one more entry of a page's link line, '' while its data is not there. */
const fitsHubLink = (idx) => (idx ? ` · <a href="${SITE}/fits">Which model years share a part</a>` : '');
function fitsSitemapUrls(idx) {
  if (!idx) return '';
  return sitemapUrl('/fits', idx.scrapedAt) + sitemapUrl('/fits/facelift', FACELIFTS.asOf) + Object.values(idx.makes).map((e) => sitemapUrl(`/fits/${e.slug}`, idx.scrapedAt)
    + e.models.map(([, s]) => sitemapUrl(`/fits/${e.slug}/${s}`, idx.scrapedAt)).join('')).join('');
}

/* ---------- /llms.txt (seo/answer-pages-1213) ----------
 * A plain-text summary for AI assistants and answer engines, in the
 * llmstxt.org shape: "# name", a "> " summary, short paragraphs, then "## "
 * sections of "- [title](url): note" links. Every count comes from the data
 * files the pages already read (junkyards.json, landed/index.json) at render
 * time; nothing is hard-coded. No "best", no ratings, no fitment claim. */
/** Yard-name prefix ("Pick-n-Pull" in "Pick-n-Pull - Fresno"), '' for none. */
const yardBrand = (loc) => { const i = String(loc || '').indexOf(' - '); return i > 0 ? loc.slice(0, i).trim() : ''; };
/** Chains = yard-name prefixes shared by two or more tracked yards, most yards first. */
export function chainsOf(yards) {
  const n = new Map();
  for (const y of yards) { const b = yardBrand(y.loc); if (b) n.set(b, (n.get(b) || 0) + 1); }
  return [...n.entries()].filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
/** The chain name a page shows: LKQ's stores are named "Pick Your Part - <town>" in the data. */
const chainLabel = (b) => (b === 'Pick Your Part' ? 'LKQ Pick Your Part' : b);

export async function renderLlmsTxt() {
  const [idx, midx, fidx] = await Promise.all([junkyardIndex().catch(() => null), modelIndex().catch(() => null), fitsIndex().catch(() => null)]);
  const txt = (body, status = 200, extra = {}) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': `public, max-age=${status === 200 ? 3600 : 60}`, ...extra } });
  if (!idx || !idx.all.length) return txt('# YardScout\n\n> Briefly unavailable: the inventory data could not be read. Try again in a minute.\n', 503);
  const states = [...idx.states.values()];
  const us = states.filter((s) => s.country === 'US'), ca = states.filter((s) => s.country === 'CA');
  const cars = sumOf(idx.all, 'cars'), week = sumOf(idx.all, 'week');
  const chains = chainsOf(idx.all);
  const inChains = chains.reduce((k, [, n]) => k + n, 0);
  const where = `${plural(us.length, 'US state')}${ca.length ? ` and ${plural(ca.length, 'Canadian province')}` : ''}`;
  const stamp = fmtStamp(idx.scrapedAt);
  // Example pages, picked from the data: the state with the most yards, its
  // biggest metro, the yard with the most cars, the model with the most cars.
  const topState = us.slice().sort((a, b) => b.yards.length - a.yards.length || b.cars - a.cars)[0] || states[0];
  const city = topState && [...topState.cities.values()].filter((c) => !c.alias && c.yards.length).sort((a, b) => b.yards.length - a.yards.length || b.cars - a.cars || a.name.localeCompare(b.name))[0];
  const topYard = idx.all.slice().sort((a, b) => b.cars - a.cars || a.loc.localeCompare(b.loc))[0];
  const makes = midx ? Object.entries(midx.makes).sort((a, b) => b[1].total - a[1].total) : [];
  const modelPages = makes.reduce((k, [, e]) => k + (e.models || []).length, 0);
  const statePages = makes.reduce((k, [, e]) => k + (e.models || []).reduce((j, r) => j + modelStatesOf(r[4]).length, 0), 0);
  const [mk, me] = makes[0] || [];
  const mrow = me && me.models[0];
  const srow = me && me.models.find((r) => modelStatesOf(r[4]).length);
  const scode = srow && modelStatesOf(srow[4]).sort((a, b) => a.localeCompare(b))[0];
  const usedChains = new Set(idx.all.map((y) => priceChainFor(y.loc)).filter(Boolean));
  const priceChain = PRICE_CHAINS.find((c) => usedChains.has(c));
  const L = [];
  L.push('# YardScout', '');
  L.push(`> YardScout lists the cars on the lots of ${plural(idx.all.length, 'self-service ("you pull it") junkyard')} in ${where}, from each yard's own published inventory, refreshed about every 4 hours. For a car it shows which parts to pull, with the yard's own published part prices where the yard publishes them, and it can alert you when a make and model you want is set out near you.`, '');
  // "Shared yard names", not "chains" (hub review 2026-12-14): a name prefix
  // does not prove one company; "U-Pull-It Auto Parts" is two unrelated
  // businesses (Washington, go2upullit.com; Memphis TN, upullitap.com).
  const rest = idx.all.length - inChains;
  L.push(`Coverage as of ${stamp}: ${cars.toLocaleString()} cars on the lots, ${week.toLocaleString()} set out in the last ${idx.days} days, ${plural(idx.all.length, 'yard')} in ${where}. ${plural(chains.length, 'yard name')} ${chains.length === 1 ? 'is' : 'are each'} used by two or more tracked yards (${inChains.toLocaleString()} yards in all; mostly chains, though a shared name is not always one company). The other ${rest.toLocaleString()} ${rest === 1 ? 'yard has a name of its own' : 'yards each have a name of their own'}. Only yards that publish their inventory online can be listed.`, '');
  if (chains.length) L.push(`Shared yard names, by tracked yards: ${chains.map(([b, n]) => `${chainLabel(b)} ${n}`).join(', ')}.`, '');
  L.push(`Open a search in the app: ${SITE}/#cars=Make|Model${mrow ? ` (for example ${SITE}/#cars=${encodeURIComponent(mk)}|${encodeURIComponent(mrow[0])})` : ''}. ${SITE}/#watch=Make|Model opens an alert for that model.`, '');
  L.push(`Find one part for one car: ${SITE}/#tab=parts&parts=Make|Model|Year|part (for example ${SITE}/#tab=parts&parts=Ford|Focus|2013|headlights) opens the app with the cars near the reader that carry a fitting one, nearest first, each marked with how sure the match is. The part is one of: ${LINK_PARTS.join(', ')}. Leave the year empty and the app asks for it.`, '');
  L.push('What it does not do: it does not guarantee that a part fits a given car (check the part number and the car before you pull), it does not sell or ship parts, and a car on a list may already be crushed or moved: call the yard before a long drive.', '');
  L.push('## Pages', '');
  L.push(`- [Junkyards by state](${SITE}/junkyards): every tracked yard in ${where}, with cars on each lot`);
  if (topState) L.push(`- [Junkyards in ${topState.name}](${SITE}/junkyards/${topState.slug}): a state page (${plural(topState.yards.length, 'yard')}, ${topState.cars.toLocaleString()} cars)`);
  if (topState && city) L.push(`- [Junkyards in ${city.name}, ${topState.name}](${SITE}/junkyards/${topState.slug}/${city.slug}): a city page, yards in and near the city`);
  if (topYard) L.push(`- [${topYard.loc} inventory](${SITE}/yard/${slugify(topYard.loc)}): a yard page, its cars by make and model and its newest arrivals`);
  L.push(`- [All covered yards](${SITE}/yards): one page, by state, with a form to ask for a yard`);
  L.push(`- [What landed this week](${SITE}/landed): cars set out in the last ${idx.days} days, by make`);
  if (mk) L.push(`- [${mk} arrivals this week](${SITE}/landed/${me.slug}): a make page`);
  if (mrow) L.push(`- [${mk} ${mrow[0]} junkyard inventory](${SITE}/landed/${me.slug}/${mrow[1]}): a model page, every one set out this week by state and yard (${modelPages.toLocaleString()} model pages)`);
  if (srow && scode) L.push(`- [${mk} ${srow[0]} at junkyards in ${STATE_NAMES[scode]}](${SITE}/landed/${me.slug}/${srow[1]}/${scode.toLowerCase()}): a model in one state, on the lots and set out this week, by yard (${statePages.toLocaleString()} such pages)`);
  if (fidx) {
    const fits = Object.entries(fidx.makes).flatMap(([fmk, e]) => e.models.map(([md, s, total]) => ({ name: `${fmk} ${md}`, url: `${SITE}/fits/${e.slug}/${s}`, total }))).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    L.push(`- [Which years fit](${SITE}/fits): which model years share ${fitWords(fidx.panels)}, by model (${fits.length.toLocaleString()} model pages)`);
    if (fits[0]) L.push(`- [${fits[0].name}: which years fit](${fits[0].url}): one model, the year groups of each part, the same part on other cars, and the cars on the lots`);
    L.push(`- [Which body parts change at a facelift](${FACELIFT_URL}): how often each panel keeps its part number, ${FACELIFTS.facelifts} facelifts compared`);
  }
  L.push(`- [Yard price lists](${SITE}/prices): each chain's own published part prices`);
  if (priceChain) L.push(`- [${priceChain.label} price list](${SITE}/prices/${priceChain.slug}): a chain's price list`);
  L.push('', '## Optional', '');
  L.push(`- [Sitemap](${SITE}/sitemap.xml): every indexable page`);
  L.push(`- [iPhone app](${IOS_URL})`);
  L.push(`- [Android app](${PLAY_URL})`);
  return txt(L.join('\n') + '\n', 200, idx.scrapedAt && httpDate(idx.scrapedAt) ? { 'last-modified': httpDate(idx.scrapedAt) } : {});
}
