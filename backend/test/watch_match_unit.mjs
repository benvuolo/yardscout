/* Unit test: server watch matching (src/alerts.js watchMatches) follows the
 * app's rule — contains OR canonical-equal — and drops a leading own make.
 * Run: node test/watch_match_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import { watchMatches, storedVpic, sanitizeVpicFilters, engineFits } from '../src/alerts.js';

let failures = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !d ? '' : '  ' + d}`); if (!ok) failures++; };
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
  ...['MODEL_ALIASES', 'MODEL_RENAMES_2026_10', 'MAKE_ALIASES', 'TRIM_ALIASES', 'RAM_BRAND_FIRST_YEAR', 'RAM_DAKOTA_YEAR',
    'RAM_PICKUP_FIRST_YEAR', 'RAM_WATCH_MEMO', 'BODY_WORDS', 'BODY_WATCH_MEMO'].map(appConst),
  // the app reads the body style from the car's extras row, by column name
  'const extraIdx = { photo: 0, color: 1, engine: 2, trans: 3, transSrc: 4, body: 5 };',
  'function extrasFor(v) { return v.__ex || null; }',
  ...['canonicalMake', 'canonMakeLow', 'canonicalModel', 'haversineMiles', 'trimTokens', 'tokensContain', 'trimQueryVariants',
    'trimFilterMatches', 'vpicFilterMatches', 'carReadAs', 'ramPickupSeries', 'ramPickupVerdict', 'modelHoldsName', 'watchlistMatchesAs',
    'bodyWatchName', 'bodyWatchReads', 'watchlistMatches',
    'engineFits', 'watchEngineKey', 'engineTable', 'engineGroups', 'engineParts', 'engineOption', 'engineKey'].map(appFn),
  // a watch for one engine reads it beside the model's other loaded cars
  'let liveInventory = [], vehicleExtras = {}, _watchEng = new Map(), _watchEngOf = null, _watchEngEx = null; const _engTexts = new Map();',
];
const appCtx = vm.createContext({});
vm.runInContext([...appMatcherSrc, 'globalThis.__match = watchlistMatches; globalThis.__fits = engineFits; globalThis.__key = watchEngineKey;',
  'globalThis.__lot = (cars, ex = {}) => { liveInventory = cars; vehicleExtras = ex; };'].join('\n'), appCtx);
const appMatches = appCtx.__match;

// watch {make, model, yrMin, yrMax, lat, lng, radius, drive, trim}; car [make, model, year, vpic]
// with vpic = [trim, trimQuality, series, driveType] as the shards carry it.
const asServerWatch = (x) => ({ make: x.make, model: x.model, year_min: x.yrMin, year_max: x.yrMax,
  lat: x.lat, lng: x.lng, radius_mi: x.radius, drive_filter: x.drive, trim_filter: x.trim });
const asAppWatch = (x) => ({ make: x.make, model: x.model, yrMin: x.yrMin, yrMax: x.yrMax,
  lat: x.lat, lng: x.lng, radiusMi: x.radius, driveFilter: x.drive, trimFilter: x.trim });
const asServerCar = ([make, model, year, vpic, body]) => ({ make, model, year, lat: 40, lng: -111, vpic: vpic || null, ...(body ? { body } : {}) });
const asAppCar = ([make, model, year, vpic, body]) => ({ make, model, year, lat: 40, lng: -111, __ex: body ? ['', '', '', '', '', body] : null,
  vpicTrim: vpic?.[0], vpicTrimQuality: vpic?.[1], vpicSeries: vpic?.[2], vpicDriveType: vpic?.[3] });
const RAM = { make: 'Ram', model: '1500' };
// 2026-12-23: a Pro watch for one engine. The server gets each new car's
// engine as a key (scraper/engine_text.py), the app reads the listing's words
// beside the model's other cars; engineFits is the one rule, in both files.
{
  const FITS = [
    ['', '3.4:6', true, 'no engine asked for'], ['', '', true, 'no engine asked for, none listed'],
    ['2.7', '2.7:4', true, 'that size'], ['2.7', '2.7:0', true, 'that size, cylinders not said'], ['2.7', '3.4:6', false, 'another size'],
    ['2.7', '', false, 'the listing names none'], ['2.7', ':4', false, 'a 4-cylinder of no stated size'], ['2.7', '12.7:6', false, 'a size that ends the same'],
    ['2.7', '2.7d:4', false, 'a diesel of that size'], ['2.7', '2.7?:4', false, 'gas or diesel not known'],
    ['c6', '3.4:6', true, 'every 6-cylinder'], ['c6', ':6', true, 'a 6-cylinder of no stated size'], ['c6', '5.9?:6', true, 'a 6-cylinder, fuel not known'],
    ['c6', '4.0:0', false, 'cylinders not known'], ['c6', '2.7:4', false, 'a 4-cylinder'], ['c10', '6.8:10', true, 'every 10-cylinder'], ['c4', 'ev:0', false, 'electric'],
    ['d', '5.9d:6', true, 'every diesel'], ['d', 'd:0', true, 'a diesel, nothing else said'], ['d', '5.9?:6', false, 'gas or diesel not known'], ['d', '5.9:8', false, 'a gas engine'],
    ['5.9d', '5.9d:6', true, 'that size in diesel'], ['5.9d', '5.9?:6', false, 'that size, fuel not known'], ['5.9d', '5.9:8', false, 'that size in gas'], ['5.9', '5.9:8', true, 'the gas one of two'],
    ['ev', 'ev:0', true, 'electric'], ['ev', '2.0:4', false, 'a gas engine for an electric watch'],
    ['2.7', '2.7', false, 'not a key'], ['2.7', 'x2.7:4', false, 'not a key either'], ['c6', null, false, 'nothing sent (an older scan)'],
  ];
  for (const [want, key, ok, why] of FITS) check(`engine "${want}" and a car read as "${key}" (${why}) → ${ok ? 'match' : 'no match'}`, engineFits(want, key) === ok && appCtx.__fits(want, key) === ok);
  const serverSrc = fs.readFileSync(new URL('../src/alerts.js', import.meta.url), 'utf8');
  check('engineFits is the same code in the app and the server', serverSrc.includes('export ' + appFn('engineFits')));

  // Whole watches. A Tacoma lot in the listing's own words, and the keys the
  // scan sends for the same cars.
  const T = { make: 'Toyota', model: 'Tacoma' }, R = { make: 'Dodge', model: 'Ram 2500' };
  const LOT = [   // [make, model, year, text, key]
    ['Toyota', 'Tacoma', 2002, '2.7L 4-cyl', '2.7:4'], ['Toyota', 'Tacoma', 1999, '2.7L', '2.7:4'], ['Toyota', 'Tacoma', 2001, '3.4L 6-cyl', '3.4:6'],
    ['Toyota', 'Tacoma', 2008, '4.0L 6-cyl', '4.0:6'], ['Toyota', 'Tacoma', 2003, '6-cyl', ':6'], ['Toyota', 'Tacoma', 2003, '', ''],
    ['Dodge', 'Ram 2500', 2001, '5.9L 6-cyl Diesel', '5.9d:6'], ['Dodge', 'Ram 2500', 1999, '5.9L 8-cyl', '5.9:8'], ['Dodge', 'Ram 2500', 2002, '5.9L 6cyl', '5.9d:6'],
    ['Dodge', 'Ram 2500', 2000, 'Diesel', 'd:0'], ['Dodge', 'Ram 2500', 2002, '5.9L 10cyl', '5.9?:10'],
  ];
  const appLot = LOT.map(([make, model, year, text]) => ({ ...asAppCar([make, model, year]), __ex: ['', '', text] }));
  const serverLot = LOT.map(([make, model, year, , key]) => ({ ...asServerCar([make, model, year]), engine: key }));
  appCtx.__lot(appLot);
  check('the app reads the same key the scan sends, car by car', appLot.every((v, i) => appCtx.__key(v) === LOT[i][4]), appLot.map((v) => appCtx.__key(v)).join(' '));
  const WATCHES = [   // [name, watch, engine, the cars it takes]
    ['a Tacoma watch without an engine takes them all, as before', T, '', [0, 1, 2, 3, 4, 5]],
    ['Tacoma, 2.7L only', T, '2.7', [0, 1]], ['Tacoma, any 6-cylinder', T, 'c6', [2, 3, 4]], ['Tacoma, 4.0L only', T, '4.0', [3]],
    ['Tacoma, 2.7L only, 2000 and up', { ...T, yrMin: 2000 }, '2.7', [0]], ['Tacoma, an engine none has', T, '5.7', []],
    ['Ram 2500, the 5.9 diesel', R, '5.9d', [6, 8]], ['Ram 2500, the 5.9 gas engine', R, '5.9', [7]], ['Ram 2500, any diesel', R, 'd', [6, 8, 9]],
    ['any Toyota, 6-cylinder', { make: 'Toyota', model: '' }, 'c6', [2, 3, 4]],
  ];
  for (const [name, x, eng, want] of WATCHES) {
    const sw = { ...asServerWatch(x), engine_filter: eng || null }, aw = { ...asAppWatch(x), ...(eng ? { engineFilter: eng } : {}) };
    const s = LOT.map((_, i) => i).filter((i) => watchMatches(sw, serverLot[i])), a = LOT.map((_, i) => i).filter((i) => appMatches(aw, appLot[i]));
    check(`server and app: ${name}`, String(s) === String(want) && String(a) === String(want), `server ${s} app ${a}`);
  }
  // Trim and drivetrain still apply beside it.
  const td = { ...asServerWatch({ ...T, drive: '4x4' }), engine_filter: '3.4' };
  check('engine and drivetrain together: both must fit', watchMatches(td, { ...asServerCar(['Toyota', 'Tacoma', 2001, ['', '', '', '4WD']]), engine: '3.4:6' })
    && !watchMatches(td, { ...asServerCar(['Toyota', 'Tacoma', 2001, ['', '', '', 'RWD']]), engine: '3.4:6' }) && !watchMatches(td, { ...asServerCar(['Toyota', 'Tacoma', 2001, ['', '', '', '4WD']]), engine: '2.7:4' }));
  appCtx.__lot(appLot, null);
  check('the app before the engines are in: a watch for one engine lists nothing, a plain one lists on', !appMatches({ ...asAppWatch(T), engineFilter: '2.7' }, appLot[0]) && appMatches(asAppWatch(T), appLot[0]));
  appCtx.__lot([]);

  const E = (engineFilter) => sanitizeVpicFilters({ engineFilter }).engineFilter;
  check('what a client may send: the option ids', ['2.7', '5.9d', '10.0', 'c6', 'c10', 'd', 'ev', 'EV', 'C4'].map(E).join() === '2.7,5.9d,10.0,c6,c10,d,ev,ev,c4');
  check('anything else is "any engine"', ['', null, undefined, '2.7L', '2.7L 4-cyl', 'c', 'c123', '2.7dd', 'dd', 'v6', "2.7' OR 1", 7, {}].every((x) => E(x) === '') && sanitizeVpicFilters(null).engineFilter === '');
  check('stored decode: the engine is the sixth item', storedVpic({ vpic: ['SR5', 'usable', '', '4WD'], body: 'pickup', engine: '2.7:4' }) === '["SR5","usable","","4WD","pickup","2.7:4"]');
  check('stored decode: an engine without a decode or a body', storedVpic({ engine: '2.7:4' }) === '["","","","","","2.7:4"]');
}
// 2026-12-22 (owner: "Do that"): a watch named "<model> Sedan" reads a car
// listed by its plain model when the VIN decode says sedan. Server and app.
{
  const VS = { make: 'Nissan', model: 'Versa Sedan' };
  const cases = [
    ['Versa, VIN says sedan', VS, ['Nissan', 'Versa', 2014, null, 'sedan'], true],
    ['Versa, VIN says hatchback', VS, ['Nissan', 'Versa', 2009, null, 'hatchback'], false],
    ['Versa, no VIN decode', VS, ['Nissan', 'Versa', 2014], false],
    ['a yard\'s own "Versa Sedan" (as before)', VS, ['Nissan', 'Versa Sedan', 2018], true],
    ['Versa Note', VS, ['Nissan', 'Versa Note', 2015, null, 'hatchback'], false],
    ['another Nissan sedan', VS, ['Nissan', 'Sentra', 2014, null, 'sedan'], false],
    ['another make', VS, ['Toyota', 'Versa', 2014, null, 'sedan'], false],
    ['outside its years', { ...VS, yrMin: 2015, yrMax: 2019 }, ['Nissan', 'Versa', 2012, null, 'sedan'], false],
    ['inside its years', { ...VS, yrMin: 2012, yrMax: 2019 }, ['Nissan', 'Versa', 2012, null, 'sedan'], true],
    ['outside its radius', { ...VS, lat: 30, lng: -97, radius: 50 }, ['Nissan', 'Versa', 2014, null, 'sedan'], false],
    ['trim watch, VIN says SV', { ...VS, trim: 'SV' }, ['Nissan', 'Versa', 2014, ['SV', 'usable', '', 'FWD'], 'sedan'], true],
    ['trim watch, no usable trim', { ...VS, trim: 'SV' }, ['Nissan', 'Versa', 2014, null, 'sedan'], false],
    ['own make in the model name', { make: 'Nissan', model: 'Nissan Versa Sedan' }, ['Nissan', 'Versa', 2014, null, 'sedan'], true],
    ['Versa hatch', { make: 'Nissan', model: 'Versa Hatch' }, ['Nissan', 'Versa', 2009, null, 'hatchback'], true],
    ['Civic Wagon, a wagon', { make: 'Honda', model: 'Civic Wagon' }, ['Honda', 'Civic', 1990, null, 'wagon'], true],
    ['Civic Wagon, a sedan', { make: 'Honda', model: 'Civic Wagon' }, ['Honda', 'Civic', 2005, null, 'sedan'], false],
    ['G Coupe, a G37 coupe', { make: 'Infiniti', model: 'G Coupe' }, ['Infiniti', 'G37', 2009, null, 'coupe'], true],
    ['G Coupe, a G35 coupe', { make: 'Infiniti', model: 'G Coupe' }, ['Infiniti', 'G35', 2005, null, 'coupe'], true],
    ['G Coupe, a G37 sedan', { make: 'Infiniti', model: 'G Coupe' }, ['Infiniti', 'G37', 2009, null, 'sedan'], false],
    ['G Coupe, a Q60 coupe', { make: 'Infiniti', model: 'G Coupe' }, ['Infiniti', 'Q60', 2015, null, 'coupe'], false],
    ['a plain Versa watch still takes both bodies', { make: 'Nissan', model: 'Versa' }, ['Nissan', 'Versa', 2009, null, 'hatchback'], true],
    ['Ram Wagon does not take a Ram pickup', { make: 'Dodge', model: 'Ram Wagon' }, ['Dodge', 'Ram', 2001, null, 'pickup'], false],
    ['a watch on just "Sedan"', { make: 'Nissan', model: 'Sedan' }, ['Nissan', 'Versa', 2014, null, 'sedan'], false],
  ];
  for (const [name, x, c, want] of cases) {
    const s = !!watchMatches(asServerWatch(x), asServerCar(c)), a = !!appMatches(asAppWatch(x), asAppCar(c));
    check(`body watch, ${x.make} "${x.model}": ${name} -> ${want ? 'match' : 'no match'} (server and app)`, s === want && a === want);
  }
  check('stored decode: body is the fifth item', storedVpic({ vpic: ['SV', 'usable', '', 'FWD', 'x'], body: 'sedan' }) === '["SV","usable","","FWD","sedan"]');
  check('stored decode: body without a trim decode', storedVpic({ body: 'sedan' }) === '["","","","","sedan"]');
  check('stored decode: no body, as before', storedVpic({ vpic: ['SV', 'usable', '', 'FWD', 'x'] }) === '["SV","usable","","FWD"]' && storedVpic({}) === null);
}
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
  // Ram pickups under every name a yard gives them (owner, 2026-12-10, "Do
  // everything you think"): a "Ram Pickup" watch takes any Ram pickup, a
  // series-only watch takes its series under any name; never the vans
  ...(() => {
    const RP = { make: 'Dodge', model: 'Ram Pickup' };
    const R1500 = { make: 'Dodge', model: 'Ram 1500' };
    return [
      ['Dodge / "Ram Pickup" watch, 2005 Dodge "Ram Pickup" (as before)', RP, ['Dodge', 'Ram Pickup', 2005], true],
      ['Dodge / "Ram Pickup" watch, 2005 Dodge "Ram 1500"', RP, ['Dodge', 'Ram 1500', 2005], true],
      ['Dodge / "Ram Pickup" watch, 2005 Dodge "Ram 2500"', RP, ['Dodge', 'Ram 2500', 2005], true],
      ['Dodge / "Ram Pickup" watch, 2003 Dodge listed just "Ram"', RP, ['Dodge', 'Ram', 2003], true],
      ['Dodge / "Ram Pickup" watch, 2001 Dodge "1500 Pickup"', RP, ['Dodge', '1500 Pickup', 2001], true],
      ['Dodge / "Ram Pickup" watch, 1999 Dodge "D1500"', RP, ['Dodge', 'D1500', 1999], true],
      ['Dodge / "Ram Pickup" watch, 1988 Dodge "W150"', RP, ['Dodge', 'W150', 1988], true],
      ['Dodge / "Ram Pickup" watch, 1975 Dodge "D150" (before the Ram name)', RP, ['Dodge', 'D150', 1975], false],
      ['Dodge / "Ram Pickup" watch, 2015 Ram "1500"', RP, ['Ram', '1500', 2015], true],
      ['Dodge / "Ram Pickup" watch, 2019 Ram "1500 Classic"', RP, ['Ram', '1500 Classic', 2019], true],
      ['Dodge / "Ram Pickup" watch, 2016 Ram "3500 Chassis"', RP, ['Ram', '3500 Chassis', 2016], true],
      ['Dodge / "Ram Pickup" watch, 2008 Dodge "Ram Chassis Cab"', RP, ['Dodge', 'Ram Chassis Cab', 2008], true],
      ['Dodge / "Ram Pickup" watch, 2008 Dodge "Ram 2500 Power Wagon"', RP, ['Dodge', 'Ram 2500 Power Wagon', 2008], true],
      ['Dodge / "Ram Pickup" watch, 2001 Dodge "Ram Van"', RP, ['Dodge', 'Ram Van', 2001], false],
      ['Dodge / "Ram Pickup" watch, 2001 Dodge "Ram Van 1500"', RP, ['Dodge', 'Ram Van 1500', 2001], false],
      ['Dodge / "Ram Pickup" watch, 1999 Dodge "Ram Wagon"', RP, ['Dodge', 'Ram Wagon', 1999], false],
      ['Dodge / "Ram Pickup" watch, 2001 Dodge "1500 Van"', RP, ['Dodge', '1500 Van', 2001], false],
      ['Dodge / "Ram Pickup" watch, 1995 Dodge "Ram B150"', RP, ['Dodge', 'Ram B150', 1995], false],
      ['Dodge / "Ram Pickup" watch, 2017 Dodge "Ram Promaster City"', RP, ['Dodge', 'Ram Promaster City', 2017], false],
      ['Dodge / "Ram Pickup" watch, 2018 Ram "ProMaster 2500"', RP, ['Ram', 'ProMaster 2500', 2018], false],
      ['Dodge / "Ram Pickup" watch, 2013 Ram "C/V"', RP, ['Ram', 'C/V', 2013], false],
      ['Dodge / "Ram Pickup" watch, 1990 Dodge "Ram 50" (Mitsubishi-built)', RP, ['Dodge', 'Ram 50', 1990], false],
      ['Dodge / "Ram Pickup" watch, 1990 Dodge "Ramcharger"', RP, ['Dodge', 'Ramcharger', 1990], false],
      ['Dodge / "Ram Pickup" watch, 2005 Dodge "Dakota"', RP, ['Dodge', 'Dakota', 2005], false],
      ['Dodge / "Ram Pickup" watch, 2011 Ram "Dakota"', RP, ['Ram', 'Dakota', 2011], false],
      ['Dodge / "Ram Pickup" watch, 2006 Dodge "Sprinter 2500"', RP, ['Dodge', 'Sprinter 2500', 2006], false],
      ['Dodge / "Ram Pickup" watch, 2003 Dodge listed just "1500" (van or pickup?)', RP, ['Dodge', '1500', 2003], false],
      ['Dodge / "Ram Pickup" watch, a Dodge Durango', RP, ['Dodge', 'Durango', 2005], false],
      ['Dodge / "Ram Pickup" watch, a Chevrolet "1500 Pickup"', RP, ['Chevrolet', '1500 Pickup', 2005], false],
      ['Dodge / "Ram Pickup" watch, a car with no make', RP, ['', 'Ram 1500', 2005], false],
      ['Dodge / "Ram Pickup" watch for 1994–2001, 2005 Dodge "D1500" (outside its years)', { ...RP, yrMin: 1994, yrMax: 2001 }, ['Dodge', 'D1500', 2005], false],
      ['Dodge / "Ram Pickup" watch within 50 mi of Austin, a Dodge "Ram 1500" in Utah', { ...RP, lat: 30, lng: -97, radius: 50 }, ['Dodge', 'Ram 1500', 2005], false],
      ['Dodge / "Ram Pickup" 4x4-only watch, 2015 Ram "1500" decoded 4WD', { ...RP, drive: '4x4' }, ['Ram', '1500', 2015, ['SLT', 'usable', '', '4WD']], true],
      ['Dodge / "Ram Pickup" 4x4-only watch, 2015 Ram "1500" decoded RWD', { ...RP, drive: '4x4' }, ['Ram', '1500', 2015, ['ST', 'usable', '', 'RWD']], false],
      ['Dodge / "Ram Truck" watch, 2005 Dodge "Ram 1500"', { make: 'Dodge', model: 'Ram Truck' }, ['Dodge', 'Ram 1500', 2005], true],
      ['Dodge / "Ram" watch, 1999 Dodge "D1500"', { make: 'Dodge', model: 'Ram' }, ['Dodge', 'D1500', 1999], true],
      ['Dodge / "Ram" watch, 2001 Dodge "1500 Pickup"', { make: 'Dodge', model: 'Ram' }, ['Dodge', '1500 Pickup', 2001], true],
      ['Dodge / "Ram" watch, 2001 Dodge "Ram Van" (as before)', { make: 'Dodge', model: 'Ram' }, ['Dodge', 'Ram Van', 2001], true],
      ['Ram / "Ram" watch, 2012 Dodge "D1500"', { make: 'Ram', model: 'Ram' }, ['Dodge', 'D1500', 2012], true],
      ['Ram / "Ram" watch, 2005 Dodge "D1500" (still a Dodge)', { make: 'Ram', model: 'Ram' }, ['Dodge', 'D1500', 2005], false],
      // a series-only watch takes its series under any name
      ['Dodge / "Ram 1500" watch, 1999 Dodge "D1500"', R1500, ['Dodge', 'D1500', 1999], true],
      ['Dodge / "Ram 1500" watch, 2003 Dodge "1500 Pickup"', R1500, ['Dodge', '1500 Pickup', 2003], true],
      ['Dodge / "Ram 1500" watch, 2001 Dodge "Ram Pickup 1500 Series"', R1500, ['Dodge', 'Ram Pickup 1500 Series', 2001], true],
      ['Dodge / "Ram 1500" watch, 2010 Dodge "Ram Truck 1500"', R1500, ['Dodge', 'Ram Truck 1500', 2010], true],
      ['Dodge / "Ram 1500" watch, 2014 Dodge "1500 Pu"', R1500, ['Dodge', '1500 Pu', 2014], true],
      ['Dodge / "Ram 1500" watch, 2005 Dodge "Ram 1500 Quad Cab" (as before)', R1500, ['Dodge', 'Ram 1500 Quad Cab', 2005], true],
      ['Dodge / "Ram 1500" watch, 2002 Dodge "D2500"', R1500, ['Dodge', 'D2500', 2002], false],
      ['Dodge / "Ram 1500" watch, 2005 Dodge "Ram Pickup" (series not given)', R1500, ['Dodge', 'Ram Pickup', 2005], false],
      ['Dodge / "Ram 1500" watch, 2005 Dodge listed just "Ram" (series not given)', R1500, ['Dodge', 'Ram', 2005], false],
      ['Dodge / "Ram 1500" watch, 2001 Dodge "1500 Van"', R1500, ['Dodge', '1500 Van', 2001], false],
      ['Dodge / "Ram 1500" watch, 1990 Dodge "Ram 150" (the older half-ton)', R1500, ['Dodge', 'Ram 150', 1990], false],
      ['Dodge / "Ram 1500" Laramie watch, 2004 Dodge "D1500" decoded Laramie', { ...R1500, trim: 'Laramie' }, ['Dodge', 'D1500', 2004, ['Laramie', 'usable', '', '4WD']], true],
      ['Dodge / "Ram 1500" Laramie watch, 2004 Dodge "D1500" decoded ST', { ...R1500, trim: 'Laramie' }, ['Dodge', 'D1500', 2004, ['ST', 'usable', '', '4WD']], false],
      ['Dodge / "D1500" watch, 2004 Dodge "Ram 1500"', { make: 'Dodge', model: 'D1500' }, ['Dodge', 'Ram 1500', 2004], true],
      ['Dodge / "D1500" watch, 2016 Ram "1500"', { make: 'Dodge', model: 'D1500' }, ['Ram', '1500', 2016], true],
      ['Dodge / "D1500" watch, 2004 Dodge "D2500"', { make: 'Dodge', model: 'D1500' }, ['Dodge', 'D2500', 2004], false],
      ['Dodge / "1500 Pickup" watch, 2005 Dodge "Ram 1500 Quad Cab"', { make: 'Dodge', model: '1500 Pickup' }, ['Dodge', 'Ram 1500 Quad Cab', 2005], true],
      ['Dodge / "1500 Pickup" watch, 2020 Ram "1500 Classic"', { make: 'Dodge', model: '1500 Pickup' }, ['Ram', '1500 Classic', 2020], true],
      ['Dodge / "Ram Pickup 1500 Series" watch, 2003 Dodge "Ram 1500"', { make: 'Dodge', model: 'Ram Pickup 1500 Series' }, ['Dodge', 'Ram 1500', 2003], true],
      ['Dodge / "Ram 2500" watch, 2006 Dodge "2500 Pickup"', { make: 'Dodge', model: 'Ram 2500' }, ['Dodge', '2500 Pickup', 2006], true],
      ['Dodge / "Ram 2500" watch, 2006 Dodge "D2500"', { make: 'Dodge', model: 'Ram 2500' }, ['Dodge', 'D2500', 2006], true],
      ['Dodge / "Ram 150" watch, 1987 Dodge "D150"', { make: 'Dodge', model: 'Ram 150' }, ['Dodge', 'D150', 1987], true],
      ['Dodge / "Ram 150" watch, 1985 Dodge "W150"', { make: 'Dodge', model: 'Ram 150' }, ['Dodge', 'W150', 1985], true],
      ['Dodge / "Ram 150" watch, 1978 Dodge "D150" (before the Ram name)', { make: 'Dodge', model: 'Ram 150' }, ['Dodge', 'D150', 1978], false],
      ['Ram / 1500 watch, 2013 Dodge "D1500"', RAM, ['Dodge', 'D1500', 2013], true],
      ['Ram / 1500 watch, 2016 Dodge "1500 Pickup"', RAM, ['Dodge', '1500 Pickup', 2016], true],
      ['Ram / 1500 watch, 2009 Dodge "D1500" (still a Dodge)', RAM, ['Dodge', 'D1500', 2009], false],
      ['Ram / 1500 watch, 2005 Dodge "1500 Pickup" (still a Dodge)', RAM, ['Dodge', '1500 Pickup', 2005], false],
      // a watch with more in its name stays as narrow as before
      ['Ram / "1500 Classic" watch, 2020 Ram "1500" (as before)', { make: 'Ram', model: '1500 Classic' }, ['Ram', '1500', 2020], false],
      ['Ram / "1500 Classic" watch, 2012 Dodge "Ram 1500" (as before)', { make: 'Ram', model: '1500 Classic' }, ['Dodge', 'Ram 1500', 2012], false],
      ['Dodge / "Ram 1500 Quad Cab" watch, 2005 Dodge "D1500" (as before)', { make: 'Dodge', model: 'Ram 1500 Quad Cab' }, ['Dodge', 'D1500', 2005], false],
      ['Dodge / "Ram 2500 Power Wagon" watch, 2008 Dodge "Ram 2500" (as before)', { make: 'Dodge', model: 'Ram 2500 Power Wagon' }, ['Dodge', 'Ram 2500', 2008], false],
      ['Dodge / "Ram Van" watch, 2001 Dodge "Ram 1500" (as before)', { make: 'Dodge', model: 'Ram Van' }, ['Dodge', 'Ram 1500', 2001], false],
      ['Chevrolet / "1500 Pickup" watch, a Dodge "1500 Pickup" (as before)', { make: 'Chevrolet', model: '1500 Pickup' }, ['Dodge', '1500 Pickup', 2005], false],
      ['GMC / "2500 Pickup" watch, a Ram "2500" (as before)', { make: 'GMC', model: '2500 Pickup' }, ['Ram', '2500', 2015], false],
      ['Dodge / Charger watch, a Dodge "Ram 1500" (as before)', { make: 'Dodge', model: 'Charger' }, ['Dodge', 'Ram 1500', 2005], false],
      // a series watch never takes another series or another line (these
      // matched before, by the letters alone)
      ['Dodge / "Ram 1500" watch, 2018 Ram "ProMaster 1500" (a van)', R1500, ['Ram', 'ProMaster 1500', 2018], false],
      ['Ram / 1500 watch, 2018 Ram "ProMaster 1500" (a van)', RAM, ['Ram', 'ProMaster 1500', 2018], false],
      ['Ram / 2500 watch, 2018 Ram "ProMaster 2500" (a van)', { make: 'Ram', model: '2500' }, ['Ram', 'ProMaster 2500', 2018], false],
      ['Dodge / "Ram 3500" watch, 2019 Ram "ProMaster 3500" (a van)', { make: 'Dodge', model: 'Ram 3500' }, ['Ram', 'ProMaster 3500', 2019], false],
      ['Dodge / "Ram 150" watch, 2005 Dodge "Ram 1500" (not the 150)', { make: 'Dodge', model: 'Ram 150' }, ['Dodge', 'Ram 1500', 2005], false],
      ['Dodge / "D150" watch, 1999 Dodge "D1500" (not the 150)', { make: 'Dodge', model: 'D150' }, ['Dodge', 'D1500', 1999], false],
      ['Dodge / "Ram 250" watch, 2005 Dodge "Ram 2500" (not the 250)', { make: 'Dodge', model: 'Ram 250' }, ['Dodge', 'Ram 2500', 2005], false],
      // and keeps everything of its own series and line
      ['Dodge / "Ram 150" watch, 1990 Dodge "Ram 150" (as before)', { make: 'Dodge', model: 'Ram 150' }, ['Dodge', 'Ram 150', 1990], true],
      ['Dodge / "D150" watch, 1975 Dodge "D150" (as before; older than the Ram name)', { make: 'Dodge', model: 'D150' }, ['Dodge', 'D150', 1975], true],
      ['Ram / 1500 watch, 2020 Ram "1500 Classic" (as before)', RAM, ['Ram', '1500 Classic', 2020], true],
      ['Dodge / "Ram 3500" watch, 2016 Ram "3500 Chassis" (as before)', { make: 'Dodge', model: 'Ram 3500' }, ['Ram', '3500 Chassis', 2016], true],
      ['Dodge / "Ram 2500" watch, 2008 Dodge "Ram 2500 Power Wagon" (as before)', { make: 'Dodge', model: 'Ram 2500' }, ['Dodge', 'Ram 2500 Power Wagon', 2008], true],
      ['Dodge / "Ram" watch, 2018 Ram "ProMaster 1500" (as before: "Ram" is any Ram)', { make: 'Dodge', model: 'Ram' }, ['Ram', 'ProMaster 1500', 2018], true],
      ['Ram / ProMaster 1500 watch, 2018 Ram "ProMaster 1500" (as before)', { make: 'Ram', model: 'ProMaster 1500' }, ['Ram', 'ProMaster 1500', 2018], true],
      ['Dodge / "Ram Van" watch, 2001 Dodge "Ram Van 1500" (as before)', { make: 'Dodge', model: 'Ram Van' }, ['Dodge', 'Ram Van 1500', 2001], true],
    ];
  })(),
];
for (const [name, x, c, want] of RAM_CASES) {
  check(`server: ${name} → ${want ? 'match' : 'no match'}`, watchMatches(asServerWatch(x), asServerCar(c)) === want);
  check(`app:    ${name} → ${want ? 'match' : 'no match'}`, appMatches(asAppWatch(x), asAppCar(c)) === want);
}
// The Ram rule keeps each watch's side in a memo; a watch edited in place
// (same object, new make or model) must be read afresh, in both copies.
{
  const sw = asServerWatch({ make: 'Dodge', model: 'Ram 150' }), aw = asAppWatch({ make: 'Dodge', model: 'Ram 150' });
  const sc = asServerCar(['Dodge', 'Ram 1500', 2005]), ac = asAppCar(['Dodge', 'Ram 1500', 2005]);
  const before = !watchMatches(sw, sc) && !appMatches(aw, ac);
  sw.model = 'D1500'; aw.model = 'D1500';
  const edited = watchMatches(sw, sc) && appMatches(aw, ac);
  sw.make = 'Toyota'; aw.make = 'Toyota'; sw.model = 'Tacoma'; aw.model = 'Tacoma';
  check('a watch edited in place is read afresh by the Ram rule', before && edited && !watchMatches(sw, sc) && !appMatches(aw, ac));
}
// The two copies of the rule stay the same text.
const srvLines = fs.readFileSync(new URL('../src/alerts.js', import.meta.url), 'utf8').split('\n');
const fnText = (lines, name) => {
  const i = lines.findIndex((l) => l.startsWith(`function ${name}(`));
  const j = lines.findIndex((l, k) => k > i && l === '}');
  return i < 0 || j < 0 ? null : lines.slice(i, j + 1).join('\n');
};
const constLine = (lines, name) => lines.find((l) => l.startsWith(`const ${name} = `)) || null;
check('server and app carry the same carReadAs, ramPickupSeries, ramPickupVerdict and years',
  ['RAM_BRAND_FIRST_YEAR', 'RAM_DAKOTA_YEAR', 'RAM_PICKUP_FIRST_YEAR', 'RAM_WATCH_MEMO'].every((n) => constLine(srvLines, n) !== null && constLine(srvLines, n) === constLine(appLines, n))
  && ['carReadAs', 'ramPickupSeries', 'ramPickupVerdict'].every((f) => fnText(srvLines, f) !== null && fnText(srvLines, f) === fnText(appLines, f)));

// The app's browser notifications fire for any match not yet marked seen.
// When the rule widens (WATCH_RULE_VERSION), the first check marks matches
// that did not land this week as seen once, instead of notifying one by one
// (watchRuleSeed, the real code); this week's arrivals still notify.
// Support, 2026-12-14: "I set up an alert for Jeep Cherokee and I'm getting
// results that include Grand Cherokee. They are different models." The
// watched name must be a name of its own in the yard's model: not after
// "Grand"/"New", not starting inside another word. Both copies must agree.
for (const [name, x, c, want] of [
  ['Jeep / Cherokee watch, a Grand Cherokee', { make: 'Jeep', model: 'Cherokee' }, ['Jeep', 'Grand Cherokee', 1999], false],
  ['Jeep / Cherokee watch, a "Grand Cherokee Diesel"', { make: 'Jeep', model: 'Cherokee' }, ['Jeep', 'Grand Cherokee Diesel', 2015], false],
  ['Jeep / Cherokee watch, a Cherokee', { make: 'Jeep', model: 'Cherokee' }, ['Jeep', 'Cherokee', 1999], true],
  ['Jeep / Cherokee watch, a "Cherokee Sport"', { make: 'Jeep', model: 'Cherokee' }, ['Jeep', 'Cherokee Sport', 1999], true],
  ['Jeep / Grand Cherokee watch, a Grand Cherokee', { make: 'Jeep', model: 'Grand Cherokee' }, ['Jeep', 'Grand Cherokee', 2005], true],
  ['Jeep / Grand Cherokee watch, a "Grand Cherokee L"', { make: 'Jeep', model: 'Grand Cherokee' }, ['Jeep', 'Grand Cherokee L', 2022], true],
  ['Jeep / Grand Cherokee watch, a Cherokee', { make: 'Jeep', model: 'Grand Cherokee' }, ['Jeep', 'Cherokee', 1999], false],
  ['Jeep / Wagoneer watch, a Grand Wagoneer', { make: 'Jeep', model: 'Wagoneer' }, ['Jeep', 'Grand Wagoneer', 1990], false],
  ['Dodge / Caravan watch, a Grand Caravan', { make: 'Dodge', model: 'Caravan' }, ['Dodge', 'Grand Caravan', 2010], false],
  ['Dodge / Caravan watch, a "Caravan/Grand Caravan"', { make: 'Dodge', model: 'Caravan' }, ['Dodge', 'Caravan/Grand Caravan', 2005], true],
  ['Mercury / Marquis watch, a Grand Marquis', { make: 'Mercury', model: 'Marquis' }, ['Mercury', 'Grand Marquis', 2005], false],
  ['Suzuki / Vitara watch, a Grand Vitara', { make: 'Suzuki', model: 'Vitara' }, ['Suzuki', 'Grand Vitara', 2008], false],
  ['Volkswagen / Beetle watch, a New Beetle', { make: 'Volkswagen', model: 'Beetle' }, ['Volkswagen', 'New Beetle', 2003], false],
  ['Volkswagen / New Beetle watch, a New Beetle Convertible', { make: 'Volkswagen', model: 'New Beetle' }, ['Volkswagen', 'New Beetle Convertible', 2004], true],
  ['Chevrolet / Blazer watch, a Trailblazer', { make: 'Chevrolet', model: 'Blazer' }, ['Chevrolet', 'Trailblazer', 2005], false],
  ['Chevrolet / Blazer watch, a "Blazer S10"', { make: 'Chevrolet', model: 'Blazer' }, ['Chevrolet', 'Blazer S10', 1998], true],
  ['Chevrolet / Blazer watch, an "S10 Blazer"', { make: 'Chevrolet', model: 'Blazer' }, ['Chevrolet', 'S10 Blazer', 1998], true],
  ['Volvo / C70 watch, an XC70', { make: 'Volvo', model: 'C70' }, ['Volvo', 'XC70', 2005], false],
  ['Mercedes-Benz / CLA watch, a C-Class', { make: 'Mercedes-Benz', model: 'CLA' }, ['Mercedes-Benz', 'C-Class', 2010], false],
  ['Mercedes-Benz / CLA watch, a "CLA-Class"', { make: 'Mercedes-Benz', model: 'CLA' }, ['Mercedes-Benz', 'CLA-Class', 2015], true],
  ['Chevrolet / Sonoma-style slash names still match ("S10/S15/Sonoma" for S15)', { make: 'Chevrolet', model: 'S15' }, ['Chevrolet', 'S10/S15/Sonoma', 1995], true],
  ['Chevrolet / 1500 watch, a C1500 (a digit-led name may follow letters)', { make: 'Chevrolet', model: '1500' }, ['Chevrolet', 'C1500', 1995], true],
  ['Subaru / "Lega" watch (a cut-short name), a Legacy', { make: 'Subaru', model: 'Lega' }, ['Subaru', 'Legacy', 2005], true],
  ['Mazda / "Proteg" watch (a cut-short name), a Protege5', { make: 'Mazda', model: 'Proteg' }, ['Mazda', 'Protege5', 2003], true],
  ['Chevrolet / Silverado watch, a "Silverado 1500" (as before)', { make: 'Chevrolet', model: 'Silverado' }, ['Chevrolet', 'Silverado 1500', 2008], true],
]) {
  check(`server: ${name} → ${want ? 'match' : 'no match'}`, watchMatches(asServerWatch(x), asServerCar(c)) === want);
  check(`app:    ${name} → ${want ? 'match' : 'no match'}`, appMatches(asAppWatch(x), asAppCar(c)) === want);
}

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
