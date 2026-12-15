/* Unit test: the card slot for cars with no list photo (docs/app.js).
 * The card's photo slot shows:
 *  - a real photo when its source may show on cards (the car's paint under
 *    it, so a failed image leaves paint, not a hole);
 *  - otherwise a slim band in the listed paint (the card surface,
 *    band-plain, when no colour is listed; never a guess), with a "Photo on
 *    car page" chip when a light car-screen-only source has a photo and
 *    "Photo at yard · tap to load" for a heavy source. No lettering, no
 *    drawing. The tile then says in words what is listed: colour · engine ·
 *    transmission (tileSpecText), short forms, nothing guessed;
 *  - before the extras arrive: a full-size steel slot marked pending.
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
  fn('paintHex'), fn('illoBody'), fn('paintWord'), fn('paintSwatchHtml'), one(/^const ICON_CAMERA = /), fn('bandBoxHtml'), fn('pendingBoxHtml'),
  fn('cardPhotoHtml'), fn('illoUnderHtml'), fn('extrasKnown'), fn('cdBadgeHtml'), fn('shortEngine'), fn('shortTrans'), fn('tileSpecText'), fn('tileShowsBand'),
  'globalThis.__t = { paintHex, illoBody, paintSwatchHtml, cardPhotoHtml, cdBadgeHtml, shortEngine, shortTrans, tileSpecText, tileShowsBand, setPublishedPhotoSources, setExtraFields, set: (o) => { __ex = o || {}; vehicleExtras = o; } };',
].join('\n'), ctx);
const T = ctx.__t;

let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + d}`); if (!ok) fails++; };

check('paint: yard spellings map to a colour', ['White', '[White]', 'Field-Black', 'Silver', 'Grey', 'Charcoal', 'Maroon', 'Champagne'].every(c => /^#[0-9A-F]{6}$/.test(T.paintHex(c))));
check('paint: unknown, other, blank -> neutral (no colour)', ['', 'Unknown', 'Other', 'Multi', null, 'Zebra'].every(c => T.paintHex(c) === ''));
check('paint: charcoal is not plain gray, champagne is not gold', T.paintHex('Charcoal') !== T.paintHex('Gray') && T.paintHex('Champagne') !== T.paintHex('Gold'));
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
const DOT = ' · ';
T.set({ 1: ['p123', 'Blue', '2.5L 4-cyl', 'Continuously Variable Transmission (CVT)', 'vin', 'suv'], 2: ['', 'Red', '5.3L 8-cyl Flexible Fuel Vehicle (FFV)', '4-spd Automatic', 'vin', 'pickup'], 3: ['b77', 'White', '', '', '', 'sedan'], 4: ['s9', '', '', '', '', ''] });
let h = T.cardPhotoHtml(car(1), 'k1');
check('card with an on-card photo: the real photo, the paint underneath, no band', /<img src="https:\/\/cdn\.pypapps\.com\/123\.jpg"/.test(h) && /has-illo/.test(h) && /<span class="nb" aria-hidden="true" style="--paint:#2F5D9E"><\/span>/.test(h) && !/photo-band|illo-badge|<svg class="nb|<text/.test(h), h);
check('photo shown: the tile shows no band (and so no spec line)', !T.tileShowsBand(car(1)));
h = T.cardPhotoHtml(car(2), 'k2');
check('no photo: a band in the listed paint, nothing drawn or lettered on it', /^<div class="photo-box photo-band card-photo" /.test(h) && /style="--paint:#B3261E"/.test(h) && !/<img|<svg|<text|illo-badge|nb-|band-plain|data-pending/.test(h), h);
check('screen readers: the car and its colour', /role="img" aria-label="2014 Nissan Rogue &lt;S&gt;, red\. No photo listed"/.test(h), h);
const spec2 = T.tileSpecText(['', 'Red', '5.3L 8-cyl Flexible Fuel Vehicle (FFV)', '4-spd Automatic', 'vin', 'pickup']);
check('no photo: the tile shows the band and says colour · engine · transmission, short forms', T.tileShowsBand(car(2)) && spec2 === ['Red', '5.3L 8-cyl FFV', '4-spd Automatic'].join(DOT), spec2);
h = T.cardPhotoHtml(car(3), 'k3');
check('heavy source: band + "Photo at yard · tap to load" chip; the image is never on the card', /photo-band/.test(h) && /Photo at yard &middot; tap to load/.test(h) && /class="ib-short">Photo</.test(h) && !/Photo on car page/.test(h) && !/<img/.test(h) && !/big\.example/.test(h) && /--paint:#F2F1EC/.test(h), h);
check('photo elsewhere: the label says so', /aria-label="2014 Nissan Rogue &lt;S&gt;, white\. A photo is on the car screen"/.test(h), h);
h = T.cardPhotoHtml(car(4), 'k4');
check('onCards false (light) source: band + "Photo on car page"; no colour: plain band, no paint', /photo-band card-photo band-plain/.test(h) && /Photo on car page/.test(h) && !/Photo at yard/.test(h) && !/<img/.test(h) && !/--paint/.test(h), h);
check('nothing listed but a photo code: the spec line is empty', T.tileSpecText(['s9', '', '', '', '', '']) === '');
const spec6 = T.tileSpecText(['', 'FIELD-DARK BLUE', '6cyl', '5-spd Manual/Standard']);
check('colour words: the yard\'s own colour, tidied ("FIELD-DARK BLUE" -> "Dark Blue"); "6cyl" -> "6-cyl"; manual short', spec6 === ['Dark Blue', '6-cyl', '5-spd Manual'].join(DOT), spec6);
check('a colour that maps to no paint is not said; neither is an unknown one', T.tileSpecText(['', 'Unknown', '2.4L 4-cyl', '']) === '2.4L 4-cyl' && T.tileSpecText(['', 'Zebra', '', 'Automatic']) === 'Automatic' && T.tileSpecText(null) === '');
check('transmissions: CVT, e-CVT, AMT, DCT short; "Not Applicable" dropped; plain ones kept', T.shortTrans('Continuously Variable Transmission (CVT)') === 'CVT' && T.shortTrans('1-spd Continuously Variable Transmission (CVT)') === 'CVT' && T.shortTrans('Automatic (CVT)') === 'CVT' && T.shortTrans('Electronic Continuously Variable (e-CVT)') === 'e-CVT' && T.shortTrans('4-spd Automated Manual Transmission (AMT)') === '4-spd AMT' && T.shortTrans('8-spd Dual-Clutch Transmission (DCT)') === '8-spd DCT' && T.shortTrans('Not Applicable') === '' && T.shortTrans('5-spd Automatic') === '5-spd Automatic' && T.shortTrans('Manual') === 'Manual' && T.shortTrans('') === '');
check('engines: FFV short, "Gasoline" dropped, "0cyl" says nothing', T.shortEngine('5.3L 8-cyl Flexible Fuel Vehicle (FFV)') === '5.3L 8-cyl FFV' && T.shortEngine('2.0L 4-cyl Gasoline') === '2.0L 4-cyl' && T.shortEngine('0cyl') === '' && T.shortEngine('2.0L 4-cyl Diesel') === '2.0L 4-cyl Diesel' && T.shortEngine('3.5L') === '3.5L');
let cd = T.cdBadgeHtml(car(2), ['', 'Red', '', '', '', 'pickup']);
check('car screen, no photo: a slim strip in the listed paint with "No photo from this yard", no lettering, hidden from screen readers', /class="photo-box photo-none photo-illo cd-photo" aria-hidden="true">/.test(cd) && /<span class="nb" aria-hidden="true" style="--paint:#B3261E"><\/span>/.test(cd) && !/<svg|nb-lid/.test(cd) && /No photo from this yard</.test(cd) && !/Color not listed|or color|data-pending/.test(cd), cd);
T.set({});
h = T.cardPhotoHtml(car(5), 'k5');
check('extras in, car has no row: plain band (no colour claimed), no chip', /photo-band card-photo band-plain/.test(h) && !/--paint|illo-badge|data-pending/.test(h), h);
check('no colour: the label names no colour', /aria-label="2014 Nissan Rogue &lt;S&gt;\. No photo listed"/.test(h), h);
check('extras in, no row: band shown, spec line empty', T.tileShowsBand(car(5)) && T.tileSpecText(null) === '');
cd = T.cdBadgeHtml(car(5), null);
check('car screen, extras in, no colour: steel strip, "No photo or color from this yard"', /No photo or color from this yard</.test(cd) && /class="nb nb-steel"/.test(cd) && !/--paint|data-pending/.test(cd), cd);
T.set(null);
h = T.cardPhotoHtml(car(5), 'k5');
check('extras not loaded yet: a full-size steel slot marked pending, no band, no colour claim', /class="photo-box photo-illo card-photo"/.test(h) && /data-pending="1"/.test(h) && /class="nb nb-steel"/.test(h) && !/photo-band|--paint/.test(h), h);
check('extras not loaded yet: no band, so no spec line', !T.tileShowsBand(car(5)));
cd = T.cdBadgeHtml(car(5), null);
check('car screen before the extras: no colour claim, pending', /No photo from this yard</.test(cd) && !/or color/.test(cd) && /data-pending="1"/.test(cd), cd);
check('the paint layer is paint alone', T.paintSwatchHtml(['', 'Black']) === '<span class="nb" aria-hidden="true" style="--paint:#23231F"></span>' && T.paintSwatchHtml(null) === '<span class="nb nb-steel" aria-hidden="true"></span>');

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
