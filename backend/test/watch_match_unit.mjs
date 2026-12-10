/* Unit test: server watch matching (src/alerts.js watchMatches) follows the
 * app's rule — contains OR canonical-equal — and drops a leading own make.
 * Run: node test/watch_match_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import { watchMatches } from '../src/alerts.js';

let failures = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failures++; };
const car = (make, model, year = 2008) => ({ make, model, year, lat: 40, lng: -111, vpic: null });
const w = (make, model, extra = {}) => ({ make, model, ...extra });

check('Silverado watch matches a Silverado 1500 (contains)', watchMatches(w('Chevrolet', 'Silverado'), car('Chevrolet', 'Silverado 1500')));
check('Accord watch matches Accord Hybrid', watchMatches(w('Honda', 'Accord'), car('Honda', 'Accord Hybrid')));
check('exact names still match', watchMatches(w('Toyota', '4Runner'), car('Toyota', '4Runner')));
check('MX-5 watch matches MX-5 Miata (canonical alias)', watchMatches(w('Mazda', 'MX-5'), car('Mazda', 'MX-5 Miata')));
check('Miata watch matches MX-5 Miata (contains)', watchMatches(w('Mazda', 'Miata'), car('Mazda', 'MX-5 Miata')));
check("'Infiniti G35' watch matches a G35 (own make dropped)", watchMatches(w('Infiniti', 'Infiniti G35'), car('Infiniti', 'G35')));
check('a more specific watch does NOT match the plainer car', !watchMatches(w('Chevrolet', 'Silverado 1500'), car('Chevrolet', 'Silverado')));
check('different model does not match', !watchMatches(w('Toyota', 'Tacoma'), car('Toyota', 'Tundra')));
check('different make does not match', !watchMatches(w('Ford', 'Ranger'), car('Mazda', 'B3000')));
check('year range still applies', !watchMatches(w('Toyota', '4Runner', { year_min: 1996, year_max: 2002 }), car('Toyota', '4Runner', 2005)));
check('radius still applies', !watchMatches(w('Toyota', '4Runner', { lat: 30, lng: -97, radius_mi: 50 }), car('Toyota', '4Runner')));
check('any-model watch (no model) matches the make', watchMatches(w('Toyota', ''), car('Toyota', 'Camry')));
check("'Toyota / Scion tC' watch matches a car now filed Scion / tC", watchMatches(w('Toyota', 'Scion tC'), car('Scion', 'tC')));
check("'Toyota / Scion tC' watch still matches a yard filing it under Toyota", watchMatches(w('Toyota', 'Scion tC'), car('Toyota', 'Scion tC')));
check("'Toyota / Scion tC' watch does not match a Toyota Camry", !watchMatches(w('Toyota', 'Scion tC'), car('Toyota', 'Camry')));
check("a plain Toyota watch does not match Scion", !watchMatches(w('Toyota', '4Runner'), car('Scion', 'tC')));

// 2026-11-04 data-quality merge: watches saved under a pre-merge spelling
// (D1 rows are never rewritten) must still match the car under its new
// canonical name, and the canonical watch must still match an old spelling a
// yard may keep sending.
for (const [wm, wmod, cm, cmod] of [
  ['Dodge', 'Ram1500', 'Dodge', 'Ram 1500'], ['Dodge', 'Ram 1500', 'Dodge', 'Ram1500'],
  ['Dodge', 'D-150', 'Dodge', 'D150'], ['Chevrolet', 'Trail Blazer', 'Chevrolet', 'Trailblazer'],
  ['Chevrolet', 'TrailBlazer', 'Chevrolet', 'Trailblazer'], ['Chevrolet', 'Blazers10', 'Chevrolet', 'Blazer S10'],
  ['Chevrolet', 'C/k 10', 'Chevrolet', 'C/K 10'], ['Nissan', 'X-terra', 'Nissan', 'Xterra'],
  ['BMW', '325-I', 'BMW', '325i'], ['Cadillac', 'Ats', 'Cadillac', 'ATS'], ['Cadillac', "Allante'", 'Cadillac', 'Allante'],
  ['Kia', 'Spectra 5', 'Kia', 'Spectra5'], ['Subaru', 'Legacy/ Outback', 'Subaru', 'Legacy Outback'],
  ['Isuzu', 'I-290', 'Isuzu', 'i-290'], ['Scion', 'Fr-S', 'Scion', 'FR-S'], ['Pontiac', 'Le Mans', 'Pontiac', 'LeMans'],
  ['Triumph', 'TR-7', 'Triumph', 'TR7'], ['Lexus', 'Es300', 'Lexus', 'ES 300'], ['Scion', 'TC', 'Scion', 'tC'],
]) {
  check(`old-spelling watch '${wm} ${wmod}' matches car '${cm} ${cmod}'`, watchMatches(w(wm, wmod), car(cm, cmod)));
}
check("'Ram 1500' watch does not match a Ram 2500", !watchMatches(w('Dodge', 'Ram 1500'), car('Dodge', 'Ram2500')));
check("'Trailblazer' watch also matches a Trailblazer EXT (contains, same rule as Silverado)", watchMatches(w('Chevrolet', 'Trailblazer'), car('Chevrolet', 'Trailblazer EXT')));
check("'Dodge / Ram 1500' watch matches a truck filed under make Ram", watchMatches(w('Dodge', 'Ram 1500'), car('Ram', '1500')));

// Round 5 (alerts first): "Alert me when the next one lands", "Want the next
// one?" and "Watch for another …" create quick watches from the car's RAW
// row strings (make + model, no years) through the app's addQuickWatch, or the
// seeker's model + generation years on the Parts tab. Those shapes must match
// the next car of the same model on the server, and nothing else.
check('car-screen watch from raw row strings matches the next one (BMW X5)', watchMatches(w('BMW', 'X5'), car('BMW', 'X5', 2004)));
check('car-screen watch from a yard spelling matches the canonical car (Ram1500)', watchMatches(w('Dodge', 'Ram1500'), car('Dodge', 'Ram 1500')));
check('parts-tab watch with the generation years matches inside them', watchMatches(w('Honda', 'Accord', { year_min: 1994, year_max: 1997 }), car('Honda', 'Accord', 1996)));
check('parts-tab watch with the generation years does not match outside them', !watchMatches(w('Honda', 'Accord', { year_min: 1994, year_max: 1997 }), car('Honda', 'Accord', 2001)));
check('a next-one watch does not match a different model at the same yard', !watchMatches(w('BMW', 'X5'), car('BMW', 'X3')));

// 2026-12-10 (owner): Ram is a make of its own from the 2011 model year, but
// 2011–12 Ram VINs say Dodge, so many yards list "Dodge / Ram 1500" (and a few
// list later Ram trucks that way). A watch under make Ram reads those as
// Ram "1500"; Dodge Rams before 2011 stay Dodge. The 2011 Dakota (sold under
// Ram, Dodge badges) matches watches under either make, and a watch on just
// "Ram" takes any car filed under Ram. Each case runs through the server
// (alerts.js watchMatches) AND the real app copy (docs/app.js
// watchlistMatches, loaded below), which must agree.
const APP = process.env.APP_JS || new URL('../../docs/app.js', import.meta.url);
const appLines = fs.readFileSync(APP, 'utf8').split('\n');
const appFn = (name) => {   // top-level function: "function NAME(" to the next column-0 "}"
  const i = appLines.findIndex((l) => l.startsWith(`function ${name}(`));
  const j = appLines.findIndex((l, k) => k > i && l === '}');
  if (i < 0 || j < 0) throw new Error('app.js: missing function ' + name);
  return appLines.slice(i, j + 1).join('\n');
};
const appConst = (name) => {   // top-level const: one line, or a block to the next column-0 "};" / "];"
  const i = appLines.findIndex((l) => l.startsWith(`const ${name} = `));
  if (i < 0) throw new Error('app.js: missing const ' + name);
  if (/;\s*$/.test(appLines[i])) return appLines[i];
  const j = appLines.findIndex((l, k) => k > i && (l === '};' || l === '];'));
  return appLines.slice(i, j + 1).join('\n');
};
const appMatcherSrc = [
  ...['MODEL_ALIASES', 'MODEL_RENAMES_2026_10', 'MAKE_ALIASES', 'TRIM_ALIASES', 'RAM_BRAND_FIRST_YEAR', 'RAM_DAKOTA_YEAR'].map(appConst),
  ...['canonicalMake', 'canonMakeLow', 'canonicalModel', 'haversineMiles', 'trimTokens', 'tokensContain', 'trimQueryVariants',
    'trimFilterMatches', 'vpicFilterMatches', 'carReadAs', 'watchlistMatchesAs', 'watchlistMatches'].map(appFn),
];
const appCtx = vm.createContext({});
vm.runInContext([...appMatcherSrc, 'globalThis.__match = watchlistMatches;'].join('\n'), appCtx);
const appMatches = appCtx.__match;

// watch {make, model, yrMin, yrMax, lat, lng, radius, drive, trim}; car [make, model, year, vpic]
// with vpic = [trim, trimQuality, series, driveType] as the shards carry it.
const asServerWatch = (x) => ({ make: x.make, model: x.model, year_min: x.yrMin, year_max: x.yrMax,
  lat: x.lat, lng: x.lng, radius_mi: x.radius, drive_filter: x.drive, trim_filter: x.trim });
const asAppWatch = (x) => ({ make: x.make, model: x.model, yrMin: x.yrMin, yrMax: x.yrMax,
  lat: x.lat, lng: x.lng, radiusMi: x.radius, driveFilter: x.drive, trimFilter: x.trim });
const asServerCar = ([make, model, year, vpic]) => ({ make, model, year, lat: 40, lng: -111, vpic: vpic || null });
const asAppCar = ([make, model, year, vpic]) => ({ make, model, year, lat: 40, lng: -111,
  vpicTrim: vpic?.[0], vpicTrimQuality: vpic?.[1], vpicSeries: vpic?.[2], vpicDriveType: vpic?.[3] });
const RAM = { make: 'Ram', model: '1500' };
const RAM_CASES = [
  ['Ram / 1500 watch, 2011 Dodge "Ram 1500"', RAM, ['Dodge', 'Ram 1500', 2011], true],
  ['Ram / 1500 watch, 2012 Dodge "Ram 1500"', RAM, ['Dodge', 'Ram 1500', 2012], true],
  ['Ram / 1500 watch, 2014 Dodge "Ram 1500" (the yard still says Dodge)', RAM, ['Dodge', 'Ram 1500', 2014], true],
  ['Ram / 1500 watch, 2011 Dodge "Ram 1500 Diesel"', RAM, ['Dodge', 'Ram 1500 Diesel', 2011], true],
  ['Ram / 1500 watch, 2011 Dodge "Ram1500" (yard spelling)', RAM, ['Dodge', 'Ram1500', 2011], true],
  ['Ram / "Ram 1500" watch (own make in the model), 2011 Dodge "Ram 1500"', { make: 'Ram', model: 'Ram 1500' }, ['Dodge', 'Ram 1500', 2011], true],
  ['RAM (capitals) / 1500 watch, 2011 Dodge "Ram 1500"', { make: 'RAM', model: '1500' }, ['Dodge', 'Ram 1500', 2011], true],
  ['Ram / 1500 watch, 2010 Dodge "Ram 1500" (still a Dodge)', RAM, ['Dodge', 'Ram 1500', 2010], false],
  ['Ram / 1500 watch, 2011 Dodge "Ram 2500"', RAM, ['Dodge', 'Ram 2500', 2011], false],
  ['Ram / 1500 watch, 2011 Dodge listed just "Ram" (series unknown)', RAM, ['Dodge', 'Ram', 2011], false],
  ['Ram any-model watch, 2011 Dodge "Ram Pickup"', { make: 'Ram', model: '' }, ['Dodge', 'Ram Pickup', 2011], true],
  ['Ram any-model watch, 2012 Dodge listed just "Ram"', { make: 'Ram', model: '' }, ['Dodge', 'Ram', 2012], true],
  ['Ram any-model watch, 2010 Dodge "Ram 2500"', { make: 'Ram', model: '' }, ['Dodge', 'Ram 2500', 2010], false],
  ['Ram any-model watch, 2011 Dodge Charger', { make: 'Ram', model: '' }, ['Dodge', 'Charger', 2011], false],
  ['Ram any-model watch, 2011 Dodge "Rampage" (not a Ram)', { make: 'Ram', model: '' }, ['Dodge', 'Rampage', 2011], false],
  ['Ram any-model watch, 2011 Chrysler "Ram 1500" (only Dodge is read as Ram)', { make: 'Ram', model: '' }, ['Chrysler', 'Ram 1500', 2011], false],
  ['Ram / C/V watch, 2012 Dodge "Ram C/V"', { make: 'Ram', model: 'C/V' }, ['Dodge', 'Ram C/V', 2012], true],
  ['Ram / ProMaster City watch, 2017 Dodge "Ram Promaster City"', { make: 'Ram', model: 'ProMaster City' }, ['Dodge', 'Ram Promaster City', 2017], true],
  ['Ram / 1500 watch for 2013–2018, 2011 Dodge "Ram 1500" (outside its years)', { ...RAM, yrMin: 2013, yrMax: 2018 }, ['Dodge', 'Ram 1500', 2011], false],
  ['Ram / 1500 watch for 2009–2012, 2011 Dodge "Ram 1500" (inside its years)', { ...RAM, yrMin: 2009, yrMax: 2012 }, ['Dodge', 'Ram 1500', 2011], true],
  ['Ram / 1500 watch within 50 mi of Austin, 2011 Dodge "Ram 1500" in Utah', { ...RAM, lat: 30, lng: -97, radius: 50 }, ['Dodge', 'Ram 1500', 2011], false],
  ['Ram / 1500 4x4-only watch, 2011 Dodge "Ram 1500" decoded 4WD', { ...RAM, drive: '4x4' }, ['Dodge', 'Ram 1500', 2011, ['SLT', 'usable', '', '4WD']], true],
  ['Ram / 1500 4x4-only watch, 2011 Dodge "Ram 1500" decoded RWD', { ...RAM, drive: '4x4' }, ['Dodge', 'Ram 1500', 2011, ['ST', 'usable', '', 'RWD']], false],
  ['Ram / 1500 Laramie watch, 2012 Dodge "Ram 1500" decoded Laramie', { ...RAM, trim: 'Laramie' }, ['Dodge', 'Ram 1500', 2012, ['Laramie', 'usable', '', '4WD']], true],
  ['Ram / 1500 Laramie watch, 2012 Dodge "Ram 1500" decoded ST', { ...RAM, trim: 'Laramie' }, ['Dodge', 'Ram 1500', 2012, ['ST', 'usable', '', '4WD']], false],
  // unchanged paths, both copies
  ['Dodge / "Ram 1500" watch, 2011 Dodge "Ram 1500" (as before)', { make: 'Dodge', model: 'Ram 1500' }, ['Dodge', 'Ram 1500', 2011], true],
  ['Dodge / "Ram 1500" watch, 2011 Ram "1500" (as before)', { make: 'Dodge', model: 'Ram 1500' }, ['Ram', '1500', 2011], true],
  ['Dodge / "Ram 1500" watch, 2008 Dodge "Ram 1500" (as before)', { make: 'Dodge', model: 'Ram 1500' }, ['Dodge', 'Ram 1500', 2008], true],
  ['Ram / 1500 watch, 2015 Ram "1500" (as before)', RAM, ['Ram', '1500', 2015], true],
  ['Ram any-model watch, 2011 Ram "Dakota" (as before)', { make: 'Ram', model: '' }, ['Ram', 'Dakota', 2011], true],
  ['Dodge / Charger watch, 2011 Dodge Charger (as before)', { make: 'Dodge', model: 'Charger' }, ['Dodge', 'Charger', 2011], true],
  ['Chevrolet / Silverado watch, a Silverado 1500 (as before)', { make: 'Chevrolet', model: 'Silverado' }, ['Chevrolet', 'Silverado 1500', 2008], true],
  ['Toyota / "Scion tC" watch, Scion tC (as before)', { make: 'Toyota', model: 'Scion tC' }, ['Scion', 'tC', 2008], true],
  ['Toyota / 4Runner 1996–2002 watch, a 2005 4Runner (as before)', { make: 'Toyota', model: '4Runner', yrMin: 1996, yrMax: 2002 }, ['Toyota', '4Runner', 2005], false],
  ['Ford / Ranger watch, a Mazda B3000 (as before)', { make: 'Ford', model: 'Ranger' }, ['Mazda', 'B3000', 2008], false],
  // a yard that leaves the make blank (5 cars on 2026-12-10): the app used to
  // match them to every any-model watch; the server never did
  ['Toyota any-model watch, a car with no make', { make: 'Toyota', model: '' }, ['', 'Camry', 2008], false],
  ['Ram any-model watch, a 2010 car with no make', { make: 'Ram', model: '' }, ['', 'Challenger', 2010], false],
  ['Dodge / Challenger watch, a car with no make (as before)', { make: 'Dodge', model: 'Challenger' }, ['', 'Challenger', 2010], false],
  // the 2011 Dakota: sold under Ram with Dodge badges, listed 9/9 by yards
  ['Ram / Dakota watch, 2011 Dodge "Dakota"', { make: 'Ram', model: 'Dakota' }, ['Dodge', 'Dakota', 2011], true],
  ['Dodge / Dakota watch, 2011 Ram "Dakota"', { make: 'Dodge', model: 'Dakota' }, ['Ram', 'Dakota', 2011], true],
  ['Ram any-model watch, 2011 Dodge "Dakota"', { make: 'Ram', model: '' }, ['Dodge', 'Dakota', 2011], true],
  ['Dodge any-model watch, 2011 Ram "Dakota"', { make: 'Dodge', model: '' }, ['Ram', 'Dakota', 2011], true],
  ['Ram / Dakota watch, 2011 Dodge "Dakota Quad Cab"', { make: 'Ram', model: 'Dakota' }, ['Dodge', 'Dakota Quad Cab', 2011], true],
  ['Ram / Dakota watch, 2010 Dodge "Dakota" (still a Dodge)', { make: 'Ram', model: 'Dakota' }, ['Dodge', 'Dakota', 2010], false],
  ['Dodge / Dakota 4x4-only watch, 2011 Ram "Dakota" decoded RWD', { make: 'Dodge', model: 'Dakota', drive: '4x4' }, ['Ram', 'Dakota', 2011, ['ST', 'usable', '', 'RWD']], false],
  ['Dodge / Durango watch, 2011 Ram "Dakota"', { make: 'Dodge', model: 'Durango' }, ['Ram', 'Dakota', 2011], false],
  ['Dodge any-model watch, 2011 Ram "1500" (a Ram pickup stays Ram)', { make: 'Dodge', model: '' }, ['Ram', '1500', 2011], false],
  ['Dodge / Dakota watch, 2011 Dodge "Dakota" (as before)', { make: 'Dodge', model: 'Dakota' }, ['Dodge', 'Dakota', 2011], true],
  ['Ram / Dakota watch, 2011 Ram "Dakota" (as before)', { make: 'Ram', model: 'Dakota' }, ['Ram', 'Dakota', 2011], true],
  // a watch on just "Ram" takes any car filed under Ram
  ['Dodge / "Ram" watch, 2015 Ram "1500"', { make: 'Dodge', model: 'Ram' }, ['Ram', '1500', 2015], true],
  ['Dodge / "Ram" watch, 2020 Ram "ProMaster 2500"', { make: 'Dodge', model: 'Ram' }, ['Ram', 'ProMaster 2500', 2020], true],
  ['Ram / "Ram" watch, 2015 Ram "1500"', { make: 'Ram', model: 'Ram' }, ['Ram', '1500', 2015], true],
  ['Ram / "Ram" watch, 2011 Dodge "Ram 2500"', { make: 'Ram', model: 'Ram' }, ['Dodge', 'Ram 2500', 2011], true],
  ['Ram / "Ram" watch, 2011 Dodge "Dakota"', { make: 'Ram', model: 'Ram' }, ['Dodge', 'Dakota', 2011], true],
  ['Ram / "Ram" watch, 2008 Dodge "Ram 1500" (still a Dodge)', { make: 'Ram', model: 'Ram' }, ['Dodge', 'Ram 1500', 2008], false],
  ['Dodge / "Ram" watch, a Dodge Charger', { make: 'Dodge', model: 'Ram' }, ['Dodge', 'Charger', 2011], false],
  ['Dodge / "Ram" watch for 2013–2018, 2011 Ram "1500" (outside its years)', { make: 'Dodge', model: 'Ram', yrMin: 2013, yrMax: 2018 }, ['Ram', '1500', 2011], false],
  ['Dodge / "Ram" watch within 50 mi of Austin, a Ram "1500" in Utah', { make: 'Dodge', model: 'Ram', lat: 30, lng: -97, radius: 50 }, ['Ram', '1500', 2015], false],
  ['Dodge / "Ram" watch, 2008 Dodge "Ram 1500" (as before)', { make: 'Dodge', model: 'Ram' }, ['Dodge', 'Ram 1500', 2008], true],
  ['Hyundai / "Genesis" watch, 2018 Genesis "G80" (only Ram takes a whole make)', { make: 'Hyundai', model: 'Genesis' }, ['Genesis', 'G80', 2018], false],
  ['Hyundai / "Genesis" watch, 2012 Hyundai "Genesis" (as before)', { make: 'Hyundai', model: 'Genesis' }, ['Hyundai', 'Genesis', 2012], true],
];
for (const [name, x, c, want] of RAM_CASES) {
  check(`server: ${name} → ${want ? 'match' : 'no match'}`, watchMatches(asServerWatch(x), asServerCar(c)) === want);
  check(`app:    ${name} → ${want ? 'match' : 'no match'}`, appMatches(asAppWatch(x), asAppCar(c)) === want);
}
// The two copies of the rule stay the same text.
const srvLines = fs.readFileSync(new URL('../src/alerts.js', import.meta.url), 'utf8').split('\n');
const fnText = (lines, name) => {
  const i = lines.findIndex((l) => l.startsWith(`function ${name}(`));
  const j = lines.findIndex((l, k) => k > i && l === '}');
  return i < 0 || j < 0 ? null : lines.slice(i, j + 1).join('\n');
};
const constLine = (lines, name) => lines.find((l) => l.startsWith(`const ${name} = `)) || null;
check('server and app carry the same carReadAs and years',
  ['RAM_BRAND_FIRST_YEAR', 'RAM_DAKOTA_YEAR'].every((n) => constLine(srvLines, n) !== null && constLine(srvLines, n) === constLine(appLines, n))
  && fnText(srvLines, 'carReadAs') !== null && fnText(srvLines, 'carReadAs') === fnText(appLines, 'carReadAs'));

// The app's browser notifications fire for any match not yet marked seen.
// When the rule widens (WATCH_RULE_VERSION), the first check marks matches
// that did not land this week as seen once, instead of notifying one by one
// (watchRuleSeed, the real code); this week's arrivals still notify.
const seedCtx = vm.createContext({});
vm.runInContext([appConst('WATCH_RULE_VERSION'), appConst('WATCH_RULE_SEED_KEY'), appFn('watchRuleSeed'),
  'let liveComplete = false;',
  'const localStorage = { m: { jh_ram_brand_seeded: "x" }, getItem(k) { return k in this.m ? this.m[k] : null; },',
  '  setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } };',
  'function isNewArrival(v) { return !!v.landedThisWeek; }',
  'globalThis.__seed = { watchRuleSeed, localStorage, WATCH_RULE_SEED_KEY, WATCH_RULE_VERSION, setComplete(x) { liveComplete = x; } };',
].join('\n'), seedCtx);
const S = seedCtx.__seed;
const akey = (v) => `${v.id}:${v.year}:${v.make}:${v.model}`;
const oldDodgeRam = { id: 1, year: 2011, make: 'Dodge', model: 'Ram 1500' };
const oldDakota = { id: 2, year: 2011, make: 'Dodge', model: 'Dakota' };
const newDodgeRam = { id: 3, year: 2012, make: 'Dodge', model: 'Ram 1500', landedThisWeek: true };
const seenRam = { id: 4, year: 2015, make: 'Ram', model: '1500' };
const oldRam = { id: 5, year: 2016, make: 'Ram', model: '2500' };
const hitsOf = (list) => [{ entry: { make: 'Ram', model: '' }, hits: list }];
const al = { [akey(seenRam)]: '2026-12-01T10:00:00.000Z' };   // matched before the change: already seen
check('seed (radius shards only): marks the old matches the watch never saw',
  S.watchRuleSeed(hitsOf([oldDodgeRam, oldDakota, newDodgeRam, seenRam]), al) === 2 && !!al[akey(oldDodgeRam)] && !!al[akey(oldDakota)]);
check('seed: leaves the truck that landed this week to notify', !al[akey(newDodgeRam)]);
check('seed: not finished until the whole scan is in', S.localStorage.getItem(S.WATCH_RULE_SEED_KEY) === null);
S.setComplete(true);
check('seed (whole scan): marks the rest and records the rule version',
  S.watchRuleSeed(hitsOf([oldRam, newDodgeRam]), al) === 1 && S.localStorage.getItem(S.WATCH_RULE_SEED_KEY) === S.WATCH_RULE_VERSION);
check("seed: drops the first pass's key (jh_ram_brand_seeded)", S.localStorage.getItem('jh_ram_brand_seeded') === null);
const later = { id: 6, year: 2013, make: 'Dodge', model: 'Ram 2500' };
check('seed: once per rule version; a later match notifies as usual', S.watchRuleSeed(hitsOf([later]), al) === 0 && !al[akey(later)]);
S.localStorage.setItem(S.WATCH_RULE_SEED_KEY, '2026-12-10');
check('seed: an older stored version runs it again', S.watchRuleSeed(hitsOf([later]), al) === 1);

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS');
process.exit(failures ? 1 : 0);
