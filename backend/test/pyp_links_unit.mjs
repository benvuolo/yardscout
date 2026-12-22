/* The links into Pick Your Part's site (2026-12-22): each yard has its own
 * page, and a car's own page is that address + its name + its VIN. Checked on
 * the published data, with the app's code and the share pages' code, which
 * must give the same answer.
 *   node backend/test/pyp_links_unit.mjs
 * "a yard without its own page" or "at its address there": a yard opened or
 * changed its address; run  python3 scraper/gen_yard_site_links.py */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const app = read('docs/app.js'), share = read('backend/site-proxy/src/share.js');
const links = JSON.parse(read('docs/data/yard_site_links.json'));
const stores = JSON.parse(read('docs/data/pyp_stores.json')).stores;
const inv = JSON.parse(read('docs/data/inventory_live.json'));
const f = Object.fromEntries(inv.fields.map((n, i) => [n, i]));

let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + String(more).slice(0, 600)}`); };
const fn = (src, name) => { const m = src.match(new RegExp(`^function ${name}\\([\\s\\S]*?^\\}`, 'm')); if (!m) throw new Error(`${name} not found`); return m[0]; };
const table = app.match(/^const YARD_INVENTORY_PAGES = \[[\s\S]*?^\];/m)[0];
const A = vm.runInNewContext(`${table}\n${fn(app, 'pypCarUrl')}\n${fn(app, 'yardPageUrl')}\n({ YARD_INVENTORY_PAGES, pypCarUrl, yardPageUrl })`, { encodeURIComponent });
const S = vm.runInNewContext(`${fn(share, 'pypCarUrl')}\n({ pypCarUrl })`, { encodeURIComponent });
const shared = links.map(([src, u]) => [new RegExp(src, 'i'), u]);
const shareYard = (loc) => { const hit = shared.find(([re]) => re.test(loc)); return hit ? hit[1] : null; };

const GENERAL = 'https://www.pyp.com/yard-inventory/';
const cars = inv.vehicles.map((r) => ({ id: r[f.id], vin: r[f.vin], year: r[f.year], make: r[f.make], model: r[f.model], location: inv.yards[r[f.yard]][0] }));
const pyp = cars.filter((v) => /^pick your part - /i.test(v.location));
const pypYards = [...new Set(pyp.map((v) => v.location))];
const plain = (x) => JSON.stringify(x);

check('the app and the share pages have the same table', plain(A.YARD_INVENTORY_PAGES.map(([re, u]) => [re.source, u])) === plain(shared.map(([re, u]) => [re.source, u])));
check('every yard of the scan\u2019s Pick Your Part list has its own page, at its address there',
  stores.length >= 50 && stores.every((s) => shareYard(s.name) === GENERAL + encodeURIComponent(s.slug)), plain(stores.filter((s) => shareYard(s.name) !== GENERAL + encodeURIComponent(s.slug))));
check(`none of the ${pypYards.length} yards with cars is a yard without its own page`, pypYards.length >= 50 && pypYards.every((y) => shareYard(y) !== GENERAL), plain(pypYards.filter((y) => shareYard(y) === GENERAL)));
check('no two yards share a page', new Set(stores.map((s) => shareYard(s.name))).size === stores.length);

const pageOf = new Map(pypYards.map((y) => [y, shareYard(y)]));
const bad = pyp.filter((v) => {
  const a = A.yardPageUrl(v), b = S.pypCarUrl(pageOf.get(v.location), v);
  return !a || a.tier !== 1 || plain(a) !== plain(b) || !a.url.endsWith('/' + v.vin)
    || !/^https:\/\/www\.pyp\.com\/yard-inventory\/[A-Za-z0-9%-]+\/\d{4}-[a-z0-9-]+\/[A-Za-z0-9]{5,17}$/.test(a.url);
});
check(`all ${pyp.length} cars open their own page, the same from the app and from a share page`, pyp.length > 50000 && !bad.length, plain(bad.slice(0, 5).map((v) => [v, A.yardPageUrl(v)])));

const v = { id: '1231-16396', vin: 'JTHBD192140083745', year: 2004, make: 'Lexus', model: 'IS 300', location: 'Pick Your Part - Denver 52nd Ave' };
const D = 'https://www.pyp.com/yard-inventory/1355-w-52nd-ave';
const at = (over) => A.yardPageUrl({ ...v, ...over });
check('the address of one car', plain(at({})) === plain({ url: `${D}/2004-lexus-is-300/JTHBD192140083745`, tier: 1 }), plain(at({})));
check('signs in a name become one dash', at({ make: 'Chrysler', model: 'Town & Country', year: 2010 }).url === `${D}/2010-chrysler-town-country/${v.vin}`);
check('without a VIN: the yard\u2019s list, searched for make and model', plain(at({ vin: '' })) === plain({ url: `${D}?search=Lexus+IS+300`, tier: 2 }), plain(at({ vin: '' })));
check('...make only where our model name has punctuation', at({ vin: '', make: 'Ford', model: 'F-150' }).url === `${D}?search=Ford`);
check('without a year: the list too, never a page that does not open', at({ year: null }).tier === 2 && at({ year: 0 }).tier === 2);
check('nothing to search for: the yard\u2019s page', plain(at({ vin: '', make: '', model: '' })) === plain({ url: D, tier: 3 }), plain(at({ vin: '', make: '', model: '' })));
check('a VIN that is not one never goes into the address', ['../x', 'a b', '12', 'x'.repeat(18), 'AB/CD12345'].every((vin) => at({ vin }).tier === 2));
check('a yard we have no page for yet: their general page', plain(at({ location: 'Pick Your Part - Somewhere New' })) === plain({ url: GENERAL, tier: 3 }));
const others = [...new Map(cars.filter((c) => !/^pick your part/i.test(c.location)).map((c) => [c.location, c])).values()];
check(`the ${others.length} other yards never get this kind of link`, others.length > 200 && others.every((c) => { const a = A.yardPageUrl(c); return a && !/pyp\.com/.test(a.url) && S.pypCarUrl(shareYard(c.location), c) === null; }));

console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
