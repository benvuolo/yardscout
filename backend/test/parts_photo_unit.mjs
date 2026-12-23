/* Unit test: THE PHOTO THAT SHOWS THE PART (docs/app.js PF_SHOT, 2026-12-23),
 * against the scraper's own category table and photo names.
 *  - every part category is decided: in PF_SHOT, or below in OWN with the
 *    reason. A new category fails here until it is put in one of them.
 *  - no category in two photos, none that the scraper does not publish
 *  - every photo name in PF_SHOT is one the source with several photos
 *    publishes, in each of its patterns that has them (scraper/photo_sources.json)
 *  - pfPartShot: the right photo for a part, null for a part no photo shows,
 *    for a car with one photo, for a source kept off cards, for a photo the
 *    yard's server turned out not to have, and with no part chosen
 * Run: node backend/test/parts_photo_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const lines = fs.readFileSync(path.join(ROOT, 'docs/app.js'), 'utf8').split('\n');
const block = (start, end) => {
  const i = lines.findIndex(l => l.startsWith(start)), j = lines.findIndex((l, k) => k > i && l === end);
  if (i < 0 || j < 0) throw new Error('missing ' + start);
  return lines.slice(i, j + 1).join('\n');
};
const fn = (name) => block(`function ${name}(`, '}');
const one = (re) => { const l = lines.find(x => re.test(x)); if (!l) throw new Error('missing ' + re); return l; };
const { cats, photos } = JSON.parse(execFileSync('python3', ['-c',
  'import json, junkyard_scraper as js; print(json.dumps({"cats": list(js.INTERCHANGE_PART_CATEGORIES), "photos": js.published_photo_sources(js.load_photo_sources())}))'],
{ cwd: path.join(ROOT, 'scraper'), maxBuffer: 1 << 26 }).toString().trim().split('\n').pop());

/* The car's own photo stays for these. */
const OWN = {
  'no photo shows it': ['window-regulator', 'transmission-auto', 'ecm', 'ac-condenser', 'heater-core', 'evaporator', 'blower-motor',
    'fuel-pump-module', 'cv-axle', 'strut', 'wiper-motor', 'sunroof', 'third-row-seat'],
  'the front left corner shows it best': ['side-mirrors', 'tow-mirrors', 'hood', 'fender'],
};

const ctx = vm.createContext({ URL });
vm.runInContext([
  one(/^const PHOTO_RESIZE_HOSTS = /), fn('resizedPhotoUrl'), one(/^let publishedPhotoSources = /), one(/^let _photoRules = /), one(/^const PHOTO_ASPECT = /),
  one(/^let _photoEpoch = /), one(/^function photoEpochBump\(/), fn('setPublishedPhotoSources'), fn('photoInfo'), one(/^const _blankShots = /), fn('photoShots'),
  one(/^let extraIdx = /), 'let pfCat = null, extras = null; const extrasFor = () => extras;', block('const PF_SHOT = {', '};'), fn('pfPartShot'),
  'globalThis.t = { PF_SHOT, setPublishedPhotoSources, _blankShots, shot(cat, code) { pfCat = cat && { id: cat }; extras = code ? [code] : null; return pfPartShot({ id: 1 }); } };',
].join('\n'), ctx);
const { PF_SHOT, setPublishedPhotoSources, _blankShots, shot } = ctx.t;

let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + JSON.stringify(d)}`); if (!ok) fails++; };

const shown = Object.values(PF_SHOT).flat(), own = Object.values(OWN).flat(), all = [...shown, ...own];
check(`all ${cats.length} part categories are decided (PF_SHOT, or OWN in this test)`, cats.every(c => all.includes(c)), cats.filter(c => !all.includes(c)));
check('each once, and only categories the scraper publishes', new Set(all).size === all.length && all.every(c => cats.includes(c)), all.filter((c, i) => all.indexOf(c) !== i || !cats.includes(c)));
const many = Object.values(photos).flatMap(s => s.patterns).filter(p => p.more && p.more.length);
check('a source with several photos per car is published', many.length >= 3, many.length);
for (const p of many) {
  const names = [p.label, ...p.more.map(m => m.label)];
  check(`${p.code}: has every photo named in PF_SHOT`, Object.keys(PF_SHOT).every(n => names.includes(n)), names);
}

setPublishedPhotoSources(photos);
const file = (s) => s && /\/([A-Z-]+)_123_/.exec(s.url)[1];
for (const [cat, want] of [['front-seats', 'INTERIOR'], ['radio', 'INTERIOR'], ['alternator', 'ENGINE'], ['tail-lights', 'CAR-BACK'], ['tailgate', 'CAR-BACK'], ['headlights', 'CAR-FRONT'], ['wheels', 'CAR-LEFT']]) {
  const s = shot(cat, 'p123');
  check(`${cat}: ${s && s.label} photo`, file(s) === want, s);
}
check('the older file names too', file(shot('front-seats', 'pr123')) === 'INTERIOR' && file(shot('front-seats', 'pi123')) === 'INTERIOR', [shot('front-seats', 'pr123'), shot('front-seats', 'pi123')]);
check('card size on the card, never the large file', /\?.*w=640/.test(shot('front-seats', 'p123').url), shot('front-seats', 'p123'));
check('a part no photo shows: the car’s own', own.every(c => shot(c, 'p123') === null));
check('no part chosen, or a car with no photo: null', shot(null, 'p123') === null && shot('front-seats', '') === null && shot('front-seats', null) === null);
check('a car with one photo: its own', shot('front-seats', 'n0123456789abcdef0123456789abcdef') === null && shot('front-seats', 'pfabc.jpg') === null);
_blankShots.add(shot('front-seats', 'p123').url);
check('a photo the yard’s server does not have is not picked again', shot('front-seats', 'p123') === null && file(shot('alternator', 'p123')) === 'ENGINE');
_blankShots.clear();
setPublishedPhotoSources({ ...photos, pyp: { ...photos.pyp, onCards: false } });
check('a source kept off cards stays off', shot('front-seats', 'p123') === null);
setPublishedPhotoSources({});
check('photos switched off in the data: none', shot('front-seats', 'p123') === null);

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
