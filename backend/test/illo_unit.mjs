/* Unit test: the name badge for cards with no list photo (docs/app.js).
 * The card's photo slot shows:
 *  - a real photo when its source may show on cards (the badge under it, so
 *    a failed image leaves the badge, not a hole);
 *  - otherwise the badge: the car's own name in SVG chrome lettering on the
 *    listed paint (light paint takes dark chrome), brushed steel and "Color
 *    not listed" when no colour is listed (never a guess); badged "Photo on
 *    car page" when a light car-screen-only source has a photo, "Photo at
 *    yard · tap to load" for a heavy source. Long names step down in size;
 *    over 14 characters they split onto two lines at a space.
 * illoBody (the published body extra) is still checked: it is kept.
 * Run: node backend/test/illo_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';

const lines = fs.readFileSync(new URL('../../docs/app.js', import.meta.url), 'utf8').split('\n');
const block = (start, end) => {
  const i = lines.findIndex(l => l.startsWith(start));
  const j = lines.findIndex((l, k) => k > i && l === end);
  if (i < 0 || j < 0) throw new Error('missing ' + start);
  return lines.slice(i, j + 1).join('\n');
};
const fn = (name) => block(`function ${name}(`, '}');
const one = (re) => { const l = lines.find(x => re.test(x)); if (!l) throw new Error('missing ' + re); return l; };
const ctx = vm.createContext({ URL });
vm.runInContext([
  "function escapeHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;'); }",
  'var __ex = {}, vehicleExtras = null; function extrasFor(v) { return __ex[v.id] || null; }',
  one(/^const PHOTO_RESIZE_HOSTS = /), fn('resizedPhotoUrl'),
  one(/^let publishedPhotoSources = /), one(/^let _photoRules = /), one(/^const PHOTO_ASPECT = /),
  one(/^let _photoEpoch = /), one(/^function photoEpochBump\(/),
  fn('setPublishedPhotoSources'), fn('photoInfo'), one(/^const heavyPhotosLoaded = /), fn('photoSizeText'), fn('photoBoxHtml'),
  one(/^let extraIdx = /), fn('setExtraFields'), one(/^const ILLO_BODIES = /), block('const PAINTS = [', '];'),
  fn('paintHex'), fn('illoBody'), fn('paintWord'), fn('paintIsLight'), one(/^const NB_W = /), fn('nbSize'), fn('nbLines'), fn('nameBadgeHtml'),
  fn('illoBoxHtml'), one(/^const ICON_CAMERA = /), fn('cardPhotoHtml'), fn('illoUnderHtml'), fn('extrasKnown'), fn('cdBadgeHtml'),
  'globalThis.__t = { paintHex, paintIsLight, nbLines, nameBadgeHtml, illoBody, cardPhotoHtml, cdBadgeHtml, setPublishedPhotoSources, setExtraFields, set: (o) => { __ex = o || {}; vehicleExtras = o; } };',
].join('\n'), ctx);
const T = ctx.__t;

let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + d}`); if (!ok) fails++; };

check('paint: yard spellings map to a colour', ['White', '[White]', 'Field-Black', 'Silver', 'Grey', 'Charcoal', 'Maroon', 'Champagne'].every(c => /^#[0-9A-F]{6}$/.test(T.paintHex(c))));
check('paint: unknown, other, blank -> neutral (no colour)', ['', 'Unknown', 'Other', 'Multi', null, 'Zebra'].every(c => T.paintHex(c) === ''));
check('paint: charcoal is not plain gray, champagne is not gold', T.paintHex('Charcoal') !== T.paintHex('Gray') && T.paintHex('Champagne') !== T.paintHex('Gold'));
check('paint lightness: white, silver, cream, yellow light; black, red, blue, gray dark', ['#F2F1EC', '#B9BCC0', '#D8C9A3', '#E2BF3B'].every(c => T.paintIsLight(c)) && !['#23231F', '#B3261E', '#2F5D9E', '#7A7D80'].some(c => T.paintIsLight(c)));
check('body: the 8 classes pass through', ['sedan', 'coupe', 'hatchback', 'wagon', 'suv', 'pickup', 'van', 'convertible'].every(b => T.illoBody(['', '', '', '', '', b]) === b));
check('body: missing, blank or anything else -> generic car', [null, [], ['', '', '', '', '', ''], ['', '', '', '', '', 'Sport Utility Vehicle (SUV)'], ['', '', '', '', '', 'truck']].every(e => T.illoBody(e) === 'car'));
T.setExtraFields(['photo', 'color', 'engine', 'trans', 'transSrc', 'notes', 'body']);
check('body is read by name from extraFields', T.illoBody(['', '', '', '', '', 'x', 'van']) === 'van');
T.setExtraFields(['photo', 'color', 'engine', 'trans', 'transSrc', 'body']);

T.setPublishedPhotoSources({
  pyp: { label: 'Photo: LKQ', host: 'cdn.pypapps.com', patterns: [{ code: 'p(\\d+)', card: 'https://cdn.pypapps.com/{1}.jpg', large: 'https://cdn.pypapps.com/{1}L.jpg' }] },
  side: { label: 'Photo: Side', host: 'side.example', onCards: false, patterns: [{ code: 's(\\d+)', card: 'https://side.example/{1}.jpg', large: 'https://side.example/{1}.jpg' }] },
  big: { label: 'Photo: Big', host: 'big.example', heavy: true, approxKB: 3800, patterns: [{ code: 'b(\\d+)', card: 'https://big.example/{1}.jpg', large: 'https://big.example/{1}.jpg' }] },
});
const car = (id) => ({ id, year: 2014, make: 'Nissan', model: 'Rogue <S>' });
const named = (h) => /<text class="nb-nm" [^>]*>Rogue &lt;S&gt;<\/text>/.test(h);
T.set({ 1: ['p123', 'Blue', '', '', '', 'suv'], 2: ['', 'Red', '', '', '', 'pickup'], 3: ['b77', 'White', '', '', '', 'sedan'], 4: ['s9', '', '', '', '', ''] });
let h = T.cardPhotoHtml(car(1), 'k1');
check('card with an on-card photo: the real photo, the name badge underneath', /<img src="https:\/\/cdn\.pypapps\.com\/123\.jpg"/.test(h) && /has-illo/.test(h) && /class="nb nb-under"/.test(h) && named(h) && /--paint:#2F5D9E/.test(h) && !/illo-badge/.test(h) && !/Color not listed/.test(h), h);
h = T.cardPhotoHtml(car(2), 'k2');
check('no photo: badge on the listed paint, year and name (escaped), light chrome, no photo badge, no note', /photo-illo/.test(h) && /--paint:#B3261E/.test(h) && />2014<\/text>/.test(h) && named(h) && /url\(#nb-chrome\)/.test(h) && !/nb-chrome-dk|ch-dk|nb-steel/.test(h) && !/<img/.test(h) && !/illo-badge/.test(h) && !/Color not listed/.test(h) && !/nb-lift/.test(h) && !/data-pending/.test(h), h);
check('screen readers: the car and its colour; the lettering itself is hidden', /role="img" aria-label="2014 Nissan Rogue &lt;S&gt;, red\. No photo listed"/.test(h) && /<span class="nb[^"]*" aria-hidden="true"/.test(h), h);
check('the body style no longer changes the tile (no drawings)', !/#illo-/.test(h) && !/illo-car/.test(h), h);
h = T.cardPhotoHtml(car(3), 'k3');
check('heavy source: badge + "Photo at yard · tap to load"; white paint takes dark chrome; the image is never on the card', /photo-illo/.test(h) && /Photo at yard &middot; tap to load/.test(h) && !/Photo on car page/.test(h) && !/<img/.test(h) && !/big\.example/.test(h) && /class="nb nb-light nb-lift"/.test(h) && /url\(#nb-chrome-dk\)/.test(h) && !/ch-lt/.test(h), h);
check('photo elsewhere: the label says so', /aria-label="2014 Nissan Rogue &lt;S&gt;, white\. A photo is on the car screen"/.test(h), h);
h = T.cardPhotoHtml(car(4), 'k4');
check('onCards false (light) source: badge + "Photo on car page"; no colour: steel with both chromes (the theme shows one), no note beside a photo badge', /photo-illo/.test(h) && /Photo on car page/.test(h) && !/Photo at yard/.test(h) && !/<img/.test(h) && /class="nb nb-steel nb-lift"/.test(h) && /ch-lt/.test(h) && /ch-dk/.test(h) && !/--paint/.test(h) && !/Color not listed/.test(h), h);
let cd = T.cdBadgeHtml(car(2), ['', 'Red', '', '', '', 'pickup']);
check('car screen, no photo: a slim strip in the listed paint with "No photo from this yard", no lettering (the title under it names the car), hidden from screen readers', /class="photo-box photo-none photo-illo cd-photo" aria-hidden="true">/.test(cd) && /<span class="nb" aria-hidden="true" style="--paint:#B3261E"><\/span>/.test(cd) && !/<svg|nb-lid/.test(cd) && /No photo from this yard</.test(cd) && !/Color not listed|or color|data-pending/.test(cd), cd);
T.set({});
h = T.cardPhotoHtml(car(5), 'k5');
check('extras in, car has no row: steel badge with "Color not listed" in the same box', /photo-illo/.test(h) && /nb-steel/.test(h) && /Color not listed/.test(h) && !/--paint/.test(h) && /card-photo/.test(h) && named(h) && !/data-pending/.test(h), h);
check('no colour: the label names no colour', /aria-label="2014 Nissan Rogue &lt;S&gt;\. No photo listed"/.test(h), h);
cd = T.cdBadgeHtml(car(5), null);
check('car screen, extras in, no colour: steel strip, "No photo or color from this yard"', /No photo or color from this yard</.test(cd) && /class="nb nb-steel"/.test(cd) && !/--paint|data-pending/.test(cd), cd);
T.set(null);
h = T.cardPhotoHtml(car(5), 'k5');
check('extras not loaded yet: plain steel, no "Color not listed" (not known yet), marked pending for the redraw', /photo-illo/.test(h) && /nb-steel/.test(h) && !/Color not listed/.test(h) && /data-pending="1"/.test(h) && named(h), h);
cd = T.cdBadgeHtml(car(5), null);
check('car screen before the extras: no colour claim, pending', /No photo from this yard</.test(cd) && !/or color/.test(cd) && /data-pending="1"/.test(cd), cd);

const size = (m) => {
  const x = T.nameBadgeHtml({ year: 2010, make: 'Ford', model: m }, null);
  const nm = x.match(/<text class="nb-nm"[^>]*>[^<]*<\/text>/g) || [];
  const lt = nm.filter((t, i) => i < nm.length / 2);   // steel carries both chromes: count one set
  const unesc = (t) => t.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  return { lines: lt.map(unesc), fs: +((x.match(/class="nb-nm"[^>]*font-size="([\d.]+)"/) || [])[1]), fit: /class="nb-nm"[^>]*textLength=/.test(x), x };
};
let z = size('Fit');
check('short names letter big', z.fs === 31 && z.lines.length === 1 && !z.fit, z.x);
check('longer names step down: 6, 9, 12 characters', size('Sierra').fs === 26 && size('Silverado').fs === 21 && size('Grand Marquis').fs === 17);
z = size('Silverado 1500');
check('14 characters stay on one line', z.lines.length === 1 && z.fs === 17 && !z.fit, z.x);
z = size('Range Rover Sport');
check('over 14 with a space: two lines, split where the longer line is shortest', z.lines.join('|') === 'Range|Rover Sport' && z.fs === 21, z.x);
z = size('Super Duty F-250 SRW');
check('two lines never letter bigger than 21', z.lines.length === 2 && z.fs <= 21, z.x);
z = size('Aaaaaaaaaaaaaaaaaaaaaaa');
check('over 14 with no space: one line, held to the badge width', z.lines.length === 1 && z.fs === 15 && z.fit, z.x);
check('no model: the make is lettered', size('').lines.join() === 'Ford');
z = T.nameBadgeHtml({ year: 2004, make: 'X', model: 'A&B "C"' }, null);
check('names are escaped inside the SVG', /A&amp;B &quot;C&quot;/.test(z) && !/A&B "C"/.test(z), z);
check('every lettering line fits the badge by the width estimate (or is held to it)', ['Fit', 'Camry', 'Accord', 'Explorer', 'Escalade', 'Trailblazer', 'Grand Cherokee', 'Silverado 2500 HD', 'Town & Country', 'Sportage', 'MMMMM', 'WWWWWWWW'].every(m => { const q = size(m); return q.fit || q.lines.every(l => [...l].length * 0.62 * q.fs <= 154); }));

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
