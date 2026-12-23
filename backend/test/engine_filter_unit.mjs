/* Unit test: narrowing the Cars list by engine (docs/app.js ENGINE and the
 * engine words of the CAR SEARCH box).
 *   - engineParts: every form the engine text comes in (VIN decode and yard)
 *   - modelEngines: the choices a model gets, and which one each car has; a
 *     yard's "5.9L 6cyl" where the model has a petrol and a diesel 5.9
 *   - engineIs / engineMaybe: shown, or counted as "does not list its engine"
 *   - carSearchEngineWords: engines as people type them, and names that only
 *     look like one (V60, 9-3, H3, Mazda 3)
 *   - carSearchAnswer: "tacoma 2.7", "toyota 2.7", none with that engine
 *   - #cars=...|engine links and the shared link
 * The words come from a reader's comment under the owner's Reddit post: "I
 * wish the pick/pull description said v6 or v4. I've been trying to track down
 * a 2.7 builder engine in Colorado for a year now."
 * Run: node backend/test/engine_filter_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../../docs/app.js', import.meta.url), 'utf8');
const lines = src.split('\n');
const fn = (name) => {
  const i = lines.findIndex(l => l.startsWith(`function ${name}(`));
  const j = lines.findIndex((l, k) => k > i && l === '}');
  if (i < 0 || j < 0) throw new Error('missing function ' + name);
  return lines.slice(i, j + 1).join('\n');
};
const names = ['engineParts', 'engineOption', 'modelCars', 'modelEngines', 'engineTable', 'engineGroups', 'engineOf', 'engineIs', 'engineMaybe', 'engineOptionText', 'engineUnlisted', 'trimPlural',
  'carSearchSquash', 'parseCarsHash', 'carSearchMatch', 'carSearchTrimMatch', 'carSearchReadings', 'carSearchEngineWords', 'engineWordsLabel', 'enginesAsked',
  'carSearchNamed', 'carSearchAnswer', 'carSearchNames', 'carSearchClearMatch', 'carSearchCars', 'carSearchCount', 'carSearchEngineRows', 'yearsLabel', 'carSearchLabel',
  'intentNames', 'intentMatch', 'listShareUrlFrom'];
const ctx = vm.createContext({ encodeURIComponent, decodeURIComponent });
vm.runInContext(`let _scopedVehicles = [], vehicleExtras = null, extraIdx = { photo: 0, color: 1, engine: 2 };
  const _engTexts = new Map(); let _modelCars = new Map(), _modelCarsOf = null, _engTables = new Map(), _engTablesOf = null, _engTablesEx = null;
  function canonicalModel(make, model) { return model; }
  function notableTrimHitsOf(v) { return v.trim ? [v.trim] : []; }
  function extrasFor(v) { return (vehicleExtras && vehicleExtras[v.id]) || null; }
  ${names.map(fn).join('\n')}
  globalThis.__t = { ${names.join(', ')}, lot(cars, ex) { _scopedVehicles = cars; vehicleExtras = ex; } };`, ctx);
const T = ctx.__t;

let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + d}`); if (!ok) fails++; };
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);

/* ---- the texts ---- */
const P = (t) => { const p = T.engineParts(t); return p && `${p.l || '-'} ${p.c} ${p.f}`; };
same('from the VIN: size and cylinders, size alone, cylinders alone', ['2.7L 4-cyl', '3.7L', '6-cyl', '10.0L 6-cyl Diesel'].map(P), ['2.7 4 g', '3.7 0 g', '- 6 g', '10.0 6 d']);
same('flex fuel, gas and plug-in hybrids are the plain size', ['5.3L 8-cyl Flexible Fuel Vehicle (FFV)', '2.4L 4-cyl Compressed Natural Gas (CNG)', '2.0L 4-cyl Electric'].map(P), ['5.3 8 g', '2.4 4 g', '2.0 4 g']);
same('diesel with or without the rest', ['5.9L 6-cyl Diesel', '4-cyl Diesel', 'Diesel'].map(P), ['5.9 6 d', '- 4 d', '- 0 d']);
same('electric', ['Electric', '0-cyl Electric'].map(P), ['- 0 e', '- 0 e']);
same("a yard's own words never say diesel, so their fuel is open", ['5.9L 6cyl', '4cyl', '0.0L 8cyl'].map(P), ['5.9 6 ?', '- 4 ?', '- 8 ?']);
same('no engine in it', ['', null, 'Not Applicable', 'Fuel Cell', '0.0L 0cyl', 'Automatic'].map(P), [null, null, null, null, null, null]);

/* ---- a small lot: [make, model, year, engine text, trim] ---- */
const cars = [], extras = {};
const put = (n, make, model, year, engine, trim) => { for (let i = 0; i < n; i++) { const id = 'c' + cars.length; cars.push({ id, make, model, year, ...(trim ? { trim } : {}) }); if (engine !== null) extras[id] = ['', '', engine]; } };
put(3, 'Toyota', 'Tacoma', 2002, '2.7L 4-cyl'); put(1, 'Toyota', 'Tacoma', 1999, '2.7L 4cyl'); put(4, 'Toyota', 'Tacoma', 2002, '3.4L 6-cyl'); put(2, 'Toyota', 'Tacoma', 2008, '4.0L 6-cyl');
put(2, 'Toyota', 'Tacoma', 1996, '2.4L'); put(1, 'Toyota', 'Tacoma', 1996, '2.4L 4-cyl'); put(1, 'Toyota', 'Tacoma', 2003, '6-cyl'); put(2, 'Toyota', 'Tacoma', 2003, ''); put(1, 'Toyota', 'Tacoma', 2004, null);
put(5, 'Toyota', '4Runner', 2000, '3.4L 6-cyl'); put(3, 'Toyota', '4Runner', 2006, '4.0L 6-cyl'); put(1, 'Toyota', '4Runner', 1997, '2.7L 4-cyl');
put(9, 'Toyota', 'Camry', 2004, '2.4L 4-cyl'); put(6, 'Toyota', 'Corolla', 2005, '1.8L 4-cyl'); put(2, 'Toyota', 'Sequoia', 2003, '4.7L 8-cyl');
put(3, 'Dodge', 'Ram 2500', 1999, '5.9L 8-cyl'); put(2, 'Dodge', 'Ram 2500', 2001, '5.9L 6-cyl Diesel'); put(1, 'Dodge', 'Ram 2500', 2001, '5.9L 6cyl'); put(1, 'Dodge', 'Ram 2500', 1999, '5.9L 8cyl');
put(1, 'Dodge', 'Ram 2500', 2009, '6.7L 6-cyl Diesel'); put(2, 'Dodge', 'Ram 2500', 2005, '5.7L 8-cyl'); put(1, 'Dodge', 'Ram 2500', 2001, '5.9L 10cyl'); put(1, 'Dodge', 'Ram 2500', 2001, 'Diesel');
put(4, 'Volkswagen', 'Jetta', 2012, '2.0L 4-cyl'); put(3, 'Volkswagen', 'Jetta', 2012, '2.0L 4-cyl Diesel'); put(2, 'Volkswagen', 'Jetta', 2012, '2.0L 4cyl'); put(3, 'Volkswagen', 'Jetta', 2003, '1.9L 4-cyl Diesel'); put(2, 'Volkswagen', 'Jetta', 2003, '2.8L 6-cyl');
put(2, 'Ford', 'F-350', 2001, '7.3L 8-cyl Diesel'); put(1, 'Ford', 'F-350', 2000, '7.3L 8cyl'); put(1, 'Ford', 'F-350', 1999, '5.4L 8-cyl');
put(2, 'Chevrolet', 'Bolt EV', 2018, 'Electric'); put(1, 'Ford', 'Focus', 2014, 'Electric'); put(4, 'Ford', 'Focus', 2012, '2.0L 4-cyl');
put(2, 'Volvo', 'V60', 2015, '2.0L 4-cyl'); put(2, 'Volvo', 'S80', 2008, '3.2L 6-cyl'); put(1, 'Volvo', 'S80', 2001, '2.9L 6-cyl'); put(3, 'Saab', '9-3', 2005, '2.0L 4-cyl');
put(2, 'Mazda', 'Mazda3', 2006, '2.3L 4-cyl'); put(3, 'Mazda', 'Mazda3', 2006, '2.0L 4-cyl'); put(1, 'Mazda', '323', 1990, '1.6L 4-cyl');
put(2, 'Subaru', 'Forester', 2006, '2.5L 4-cyl', 'XT'); put(3, 'Subaru', 'Forester', 2006, '2.5L 4-cyl'); put(1, 'Subaru', 'Forester', 2012, '2.0L 4-cyl', 'XT');
put(2, 'Subaru', 'Impreza', 1999, '2.5L 4-cyl', '2.5RS'); put(3, 'Subaru', 'Impreza', 1999, '2.2L 4-cyl');
put(3, 'Honda', 'Fit', 2009, '1.5L 4-cyl'); put(1, 'Honda', 'Fit', 2010, '');
T.lot(cars, extras);

const opts = (mk, md) => T.modelEngines(mk, md).opts.map(o => o.id + '=' + o.label);
same('Tacoma: the groups a model needs, then its sizes; "2.4L" takes the count the others give',
  opts('Toyota', 'Tacoma'), ['c4=4-cyl', 'c6=6-cyl', '2.4=2.4L 4-cyl', '2.7=2.7L 4-cyl', '3.4=3.4L 6-cyl', '4.0=4.0L 6-cyl']);
same('4Runner: "All 6-cyl" (two sizes of it), no "All 4-cyl" (one)', opts('Toyota', '4Runner'), ['c6=6-cyl', '2.7=2.7L 4-cyl', '3.4=3.4L 6-cyl', '4.0=4.0L 6-cyl']);
same('Ram 2500: petrol and diesel 5.9 apart; "diesel" once, not again as "6-cyl"', opts('Dodge', 'Ram 2500'),
  ['c8=8-cyl', 'd=diesel', '5.7=5.7L 8-cyl', '5.9=5.9L 8-cyl', '5.9d=5.9L 6-cyl diesel', '6.7d=6.7L 6-cyl diesel']);
same('Corolla: one engine, nothing to choose', [T.modelEngines('Toyota', 'Corolla').many, opts('Toyota', 'Corolla')], [false, ['1.8=1.8L 4-cyl']]);
same('an electric Focus beside the petrol ones', opts('Ford', 'Focus'), ['2.0=2.0L 4-cyl', 'ev=electric']);
same('in the control: "All 6-cyl", "All diesel", "Electric", "2.7L 4-cyl"', ['c6', 'd', 'ev'].map(id => T.engineOptionText(T.engineOption(id))).concat(T.engineOptionText(T.engineOption('2.7', 4))), ['All 6-cyl', 'All diesel', 'Electric', '2.7L 4-cyl']);

const has = (mk, md, id) => { const t = T.modelEngines(mk, md), o = T.engineOf(t, id), l = T.modelCars(mk, md);
  return [l.filter(v => T.engineIs(t.car.get(v), o)).length, l.filter(v => T.engineMaybe(t.car.get(v), o)).length]; };
same("Tacoma 2.7: the VIN's three and the yard's one; three list nothing usable (the 6-cylinder is not one)", has('Toyota', 'Tacoma', '2.7'), [4, 3]);
same('Tacoma 6-cyl: with the one that says only that', has('Toyota', 'Tacoma', 'c6'), [7, 3]);
same('Tacoma 3.4: the "6-cyl" may be one', has('Toyota', 'Tacoma', '3.4'), [4, 4]);
same('Ram 5.9 diesel: the yard\'s "5.9L 6cyl" is one, its "5.9L 8cyl" is not, nor is a "5.9L 10cyl"; the one that says only "Diesel" is left open', has('Dodge', 'Ram 2500', '5.9d'), [3, 1]);
same('Ram 5.9 petrol: with the yard\'s "5.9L 8cyl"; every other one says something else', has('Dodge', 'Ram 2500', '5.9'), [4, 0]);
same('Ram diesel: every one that says so', has('Dodge', 'Ram 2500', 'd'), [5, 1]);
same('Jetta 2.0: a yard\'s "2.0L 4cyl" could be either, so it is neither', [has('Volkswagen', 'Jetta', '2.0'), has('Volkswagen', 'Jetta', '2.0d')], [[4, 2], [3, 2]]);
same('F-350 7.3: only ever a diesel here, so the yard\'s one is too', has('Ford', 'F-350', '7.3d'), [3, 0]);
same('electric: only cars that list nothing could be one', [has('Ford', 'Focus', 'ev'), has('Honda', 'Fit', 'ev')], [[1, 0], [0, 1]]);
same('the note: one, several, a name that ends in s', [T.engineUnlisted('Tacoma', 1), T.engineUnlisted('Tacoma', 1200), T.engineUnlisted('Focus', 2)],
  ['1 Tacoma does not list its engine', '1,200 Tacomas do not list their engine', '2 Focus do not list their engine']);
T.lot(cars, null);
same('before the extras are in there is no table', T.modelEngines('Toyota', 'Tacoma'), null);
T.lot(cars, extras);

/* ---- as people type them ---- */
const W = (q) => { const w = T.carSearchEngineWords(q); return w && `${T.engineWordsLabel(w)} | ${w.rest}`; };
same('sizes', ['tacoma 2.7', '2.7 tacoma', '2.7L tacoma', 'tacoma 2.7 liter', 'jetta 1.8t', '325 3.0i'].map(W), ['2.7L | tacoma', '2.7L | tacoma', '2.7L | tacoma', '2.7L | tacoma', '1.8L | jetta', '3.0L | 325']);
same('cylinders', ['tacoma v6', 'tacoma V-6', '4runner v 6', 'golf vr6', 'cherokee inline 6', 'cherokee straight-six', 'cherokee i6', 'civic 4 cyl', 'civic 4cyl', 'civic four cylinder', 'ranger 4 banger', 'forester flat 4', 'outback h6'].map(W),
  ['6-cyl | tacoma', '6-cyl | tacoma', '6-cyl | 4runner', '6-cyl | golf', '6-cyl | cherokee', '6-cyl | cherokee', '6-cyl | cherokee', '4-cyl | civic', '4-cyl | civic', '4-cyl | civic', '4-cyl | ranger', '4-cyl | forester', '6-cyl | outback']);
same('diesel, by any name', ['jetta tdi', 'jetta 1.9tdi', 'ram 2500 cummins', 'f250 7.3 powerstroke', 'f250 power stroke', 'silverado 2500 duramax', 'e320 cdi', 'ram 5.9 diesel'].map(W),
  ['diesel | jetta', '1.9L diesel | jetta', 'diesel | ram 2500', '7.3L diesel | f250', 'diesel | f250', 'diesel | silverado 2500', 'diesel | e320', '5.9L diesel | ram']);
same("the box's own words read back", ['Toyota Tacoma \u00b7 2.7L 4-cyl', 'Dodge Ram 2500 \u00b7 5.9L 6-cyl diesel', 'Ford Focus \u00b7 electric'].map(W), ['2.7L 4-cyl | Toyota Tacoma \u00b7', '5.9L 6-cyl diesel | Dodge Ram 2500 \u00b7', 'electric | Ford Focus \u00b7']);
same('names, years and parts of words are not engines', ['volvo v60', 'volvo v70', 'hummer h3', 'mazda 3', 'bmw 325i', 's10', 'f150', '2002 tacoma', '99-04 civic', 'impreza 2.5rs', 'evo', 'sc400', 'tacoma', '', null].map(W), Array(15).fill(null));

/* ---- what the box answers ---- */
const E = (make, model) => ({ make, model, n: cars.filter(v => v.make === make && (!model || v.model === model)).length, alts: { Volkswagen: ['vw'], Chevrolet: ['chevy'] }[make] || [],
  ...(model ? (() => { const m = new Map(); for (const v of cars) if (v.make === make && v.model === model && v.trim) m.set(v.trim, (m.get(v.trim) || 0) + 1); return m.size ? { trims: [...m] } : {}; })() : {}) });
const near = [...new Set(cars.map(v => v.make))].flatMap(mk => [E(mk, ''), ...[...new Set(cars.filter(v => v.make === mk).map(v => v.model))].map(md => E(mk, md))]);
const scan = [...near, { make: 'Honda', model: 'Civic', n: 900, alts: [] }];
const say = (e) => `${T.yearsLabel(e.yrMin, e.yrMax)} ${e.make} ${e.model || '*'}${e.trim ? ' \u00b7 ' + e.trim : ''}${e.engLabel ? ' \u00b7 ' + e.engLabel : ''}${e.every ? ' (every year)' : ''}${e.anyEng ? ' (any engine)' : ''} ${e.n}`.trim();
const ans = (q) => T.carSearchAnswer(near, q, { count: T.carSearchCount, far: (t) => T.intentMatch(scan, t, 1), engines: T.carSearchEngineRows });
const ask = (q) => ans(q).rows.map(say);
same('tacoma 2.7', ask('tacoma 2.7'), ['Toyota Tacoma \u00b7 2.7L 4-cyl 4']);
same('the same with the engine first, the make, or its own label', ['2.7 tacoma', 'toyota tacoma 2.7l', 'Toyota Tacoma \u00b7 2.7L 4-cyl'].map(q => ask(q).join()), Array(3).fill('Toyota Tacoma \u00b7 2.7L 4-cyl 4'));
same('tacoma v6: every six, the one that says no size too', ask('tacoma v6'), ['Toyota Tacoma \u00b7 6-cyl 7']);
same('every car of the model fits: the plain row', [ask('corolla 1.8'), ask('sequoia v8')], [['Toyota Corolla 6'], ['Toyota Sequoia 2']]);
same('one engine, but a car that lists none: the engine is said', ask('fit 1.5'), ['Honda Fit \u00b7 1.5L 4-cyl 3']);
same('petrol and diesel of one size are two rows', ask('ram 2500 5.9'), ['Dodge Ram 2500 \u00b7 5.9L 8-cyl 4', 'Dodge Ram 2500 \u00b7 5.9L 6-cyl diesel 3']);
same('ram 2500 5.9 cummins, jetta tdi', [ask('ram 2500 5.9 cummins'), ask('jetta tdi')], [['Dodge Ram 2500 \u00b7 5.9L 6-cyl diesel 3'], ['Volkswagen Jetta \u00b7 diesel 6']]);
same("a make and an engine: that make's models, most cars first", ask('toyota 2.7'), ['Toyota Tacoma \u00b7 2.7L 4-cyl 4', 'Toyota 4Runner \u00b7 2.7L 4-cyl 1']);
same('...by a nickname, and for a kind', ask('vw diesel'), ['Volkswagen Jetta \u00b7 diesel 6']);
same('with a year', ask('2002 tacoma 2.7'), ['2002 Toyota Tacoma \u00b7 2.7L 4-cyl 3', 'Toyota Tacoma \u00b7 2.7L 4-cyl (every year) 4']);
same('with a trim', ask('forester xt 2.5'), ['Subaru Forester \u00b7 XT \u00b7 2.5L 4-cyl 2']);
same('a trim that is written like an engine stays a trim', [ask('impreza 2.5rs'), ask('impreza 2.5 rs')], [['Subaru Impreza \u00b7 2.5RS 2'], ['Subaru Impreza \u00b7 2.5RS 2']]);
same('...and on the way to it both are offered', ask('impreza 2.5'), ['Subaru Impreza \u00b7 2.5L 4-cyl 2', 'Subaru Impreza \u00b7 2.5RS 2']);
{
  const a = ans('tacoma 5.7');
  same('none with that engine: the model with any engine', a.rows.map(say), ['Toyota Tacoma (any engine) 17']);
  same('...and what to say: which car, which engine, how many do not say (three list nothing, one only "6-cyl")', [a.noEngine.car.model, a.noEngine.label, a.noEngine.unlisted], ['Tacoma', '5.7L', 4]);
  const y = ans('2008 tacoma 2.7');
  same('none from that year with it, but from other years', [y.rows.map(say), y.noEngine.car.yrMin], [['Toyota Tacoma \u00b7 2.7L 4-cyl (every year) 4', '2008 Toyota Tacoma (any engine) 2'], 2008]);
  const m = ans('1980 tacoma 2.7');
  same('none from that year at all: said about the year, the rows still keep to the engine first', [m.miss && m.miss.yrMin, m.noEngine, m.rows.map(say)], [1980, null, ['Toyota Tacoma \u00b7 2.7L 4-cyl (every year) 4', 'Toyota Tacoma (every year) (any engine) 17']]);
  check('Enter picks "tacoma 2.7", and nothing when only "any engine" is left', T.carSearchClearMatch(ans('tacoma 2.7').rows).eng === '2.7' && !a.rows.some(r => r.tier === 0));
}
same('names that hold the word: V60, 9-3, Bolt EV', [ask('v60'), ask('volvo v6'), ask('saab 9.3'), ask('chevy bolt ev')],
  [['Volvo V60 2'], ['Volvo S80 3', 'Volvo V60 2'], ['Saab 9-3 3'], ['Chevrolet Bolt EV 2']]);
same('mazda 3 2.3 is a Mazda3, not a 323', ask('mazda 3 2.3'), ['Mazda Mazda3 \u00b7 2.3L 4-cyl 2']);
same('just an engine so far', ['2.7', 'v8', 'diesel', '2002 2.7'].map(q => ans(q).engineOnly), [true, true, true, true]);
same('"v6" on the way to "v60" shows the V60', [ask('v6'), ans('v6').engineOnly], [['Volvo V60 2'], false]);
same('other words are still left out, and said', [ask('blue tacoma 2.7'), ans('blue tacoma 2.7').dropped], [['Toyota Tacoma \u00b7 2.7L 4-cyl 4'], 'blue']);
{
  const a = ans('civic 2.0');
  same('a car that is only elsewhere: no rows, and the engine with the rest of the text for the watch', [a.rows, a.engine.rest, T.engineWordsLabel(a.engine)], [[], 'civic', '2.0L']);
}
same('without an engine in it the answer is the one of names and years', [ask('tacoma'), ask('2002 tacoma')], [['Toyota Tacoma 17'], ['2002 Toyota Tacoma 7', 'Toyota Tacoma (every year) 17']]);
same('before the extras are in, the engine is a word like any other', (({ rows, dropped }) => [rows.map(say), dropped])(T.carSearchAnswer(near, 'tacoma 2.7', { count: T.carSearchCount, far: () => ({ rows: [], dropped: '' }) })), [['Toyota Tacoma 17'], '2.7']);

/* ---- links and labels ---- */
same('#cars= with an engine', T.parseCarsHash('#cars=Toyota|Tacoma|1995-2004||2.7'), { make: 'Toyota', model: 'Tacoma', yrMin: 1995, yrMax: 2004, engine: '2.7' });
same('...with a trim too, percent-encoded', T.parseCarsHash('#cars=Subaru%7CForester%7C%7CXT%7C2.5L%204-cyl'), { make: 'Subaru', model: 'Forester', yrMin: null, yrMax: null, trim: 'XT', engine: '2.5L 4-cyl' });
same('an engine without a model means nothing', T.parseCarsHash('#cars=Toyota||||2.7'), { make: 'Toyota', model: '', yrMin: null, yrMax: null });
same('the label', [T.carSearchLabel('Toyota', ['Tacoma'], '', '', '2.7L 4-cyl'), T.carSearchLabel('Subaru', ['Forester'], 'XT', '2006', '2.5L 4-cyl'), T.carSearchLabel('Toyota', [], '', '', '2.7L')], ['Toyota Tacoma \u00b7 2.7L 4-cyl', '2006 Subaru Forester \u00b7 XT \u00b7 2.5L 4-cyl', 'Toyota']);
{
  const idx = { makes: { Toyota: { slug: 'toyota', models: [['Tacoma', 'tacoma']] } } };
  const url = T.listShareUrlFrom(idx, 'Toyota', 'Tacoma', '1995-2004||2.7L 4-cyl');
  same('sharing: the model page, or the link once the list is narrower', [T.listShareUrlFrom(idx, 'Toyota', 'Tacoma', ''), url],
    ['https://yardscout.io/landed/toyota/tacoma', 'https://yardscout.io/?utm_source=share&utm_medium=list#cars=Toyota|Tacoma|1995-2004||2.7L%204-cyl']);
  same('...and the link opens the same list', T.parseCarsHash(new URL(url).hash), { make: 'Toyota', model: 'Tacoma', yrMin: 1995, yrMax: 2004, engine: '2.7L 4-cyl' });
}

console.log(fails ? `\n${fails} FAILURES` : '\nALL PASS');
process.exit(fails ? 1 : 0);
