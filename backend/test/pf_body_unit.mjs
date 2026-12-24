/* Unit test: BODY STYLE in the Parts tab (docs/app.js, 2026-12-24), on the
 * scraper's own table (scraper/body_styles.txt) and part categories.
 *  - every part matched by body is decided: in PF_BODY_PART, or below in SAME
 *    with the reason. A new category fails here until it is put in one of them.
 *  - pfBodies: the styles of a name in a year, however the name is written
 *  - pfCarBody: a car's body from its VIN, another word for it, none, and one
 *    its name was never sold in
 *  - pfBodyDiffers: which parts may differ between which styles
 *  - pfBodyAsk: asked only when the part may differ; an answer the car never
 *    came in is no answer
 *  - pfBodyHead: the words above the list
 *  - the watch it offers ("Accord Coupe") finds the coupe and not the sedan, on
 *    the server and in the app, for every name and style of the table
 * Run: node backend/test/pf_body_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { watchMatches } from '../src/alerts.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const lines = fs.readFileSync(path.join(ROOT, 'docs/app.js'), 'utf8').split('\n');
const block = (start, end) => {
  const i = lines.findIndex(l => l.startsWith(start)), j = lines.findIndex((l, k) => k >= i && l === end);
  if (i < 0 || j < 0) throw new Error('missing ' + start);
  return lines.slice(i, j + 1).join('\n');
};
const fn = (name) => { const l = lines.find(x => x.startsWith(`function ${name}(`)); if (!l) throw new Error('missing ' + name); return /\}$/.test(l) ? l : block(`function ${name}(`, '}'); };
const konst = (name) => { const l = lines.find(x => x.startsWith(`const ${name} = `)); if (!l) throw new Error('missing ' + name); return /;\s*(\/\/.*)?$/.test(l) ? l : block(`const ${name} = `, l.trimEnd().endsWith('[') ? '];' : '};'); };
const { cats, styles } = JSON.parse(execFileSync('python3', ['-c',
  'import json, junkyard_scraper as js; print(json.dumps({"cats": {k: v["kind"] for k, v in js.INTERCHANGE_PART_CATEGORIES.items()}, "styles": js.BODY_STYLES}))'],
{ cwd: path.join(ROOT, 'scraper'), maxBuffer: 1 << 26 }).toString().trim().split('\n').pop());

/* The same in every body of a name. */
const SAME = {
  'the dash and what is under it': ['gauge-cluster', 'climate-control', 'center-console', 'blower-motor', 'wiper-motor', 'airbox'],
  'wheels and suspension': ['wheels', 'strut'],
  'no car sold in several bodies has it': ['tow-mirrors', 'third-row-seat', 'tailgate'],
};

const ctx = vm.createContext({ Map, Set });
vm.runInContext([
  'let interchangeData = null, pfCat = null, extras = null; const extrasFor = (v) => v.__ex || null;',
  lines.find(l => l.startsWith('let extraIdx = ')),
  ...['MODEL_ALIASES', 'MODEL_RENAMES_2026_10', 'MAKE_ALIASES', 'TRIM_ALIASES', 'RAM_BRAND_FIRST_YEAR', 'RAM_DAKOTA_YEAR', 'RAM_PICKUP_FIRST_YEAR',
    'RAM_WATCH_MEMO', 'BODY_WORDS', 'BODY_WATCH_MEMO', 'PF_BODY_PART'].map(konst),
  ...['canonicalMake', 'canonMakeLow', 'canonicalModel', 'haversineMiles', 'trimTokens', 'tokensContain', 'trimQueryVariants', 'trimFilterMatches',
    'vpicFilterMatches', 'carReadAs', 'ramPickupSeries', 'ramPickupVerdict', 'modelHoldsName', 'watchlistMatchesAs', 'bodyWatchName', 'bodyWatchReads',
    'watchlistMatches', 'pfSquash', 'pfSquashModel', 'pfBodies', 'pfCarBody', 'pfBodyName', 'pfBodyDiffers', 'pfBodyAsk', 'pfBodyHead'].map(fn),
  "let pfMyBody = ''; let _pfBodyMap = null;",
  `globalThis.t = { PF_BODY_PART, pfBodies, pfCarBody, pfBodyName, pfBodyDiffers, pfBodyHead, watchlistMatches,
    table(rows) { interchangeData = rows === undefined ? null : { bodyStyles: rows }; _pfBodyMap = null; },
    ask(id, kind, car, mine) { pfCat = { id, kind }; pfMyBody = mine || ''; return pfBodyAsk(car); } };`,
].join('\n'), ctx);
const t = ctx.t;
let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + JSON.stringify(d)}`); if (!ok) fails++; };

// --- the parts ---------------------------------------------------------------
const body = Object.keys(cats).filter(c => cats[c] === 'body'), asked = Object.values(t.PF_BODY_PART).flat(), same = Object.values(SAME).flat(), all = [...asked, ...same];
check(`all ${body.length} parts matched by body are decided (PF_BODY_PART, or SAME in this test)`, body.every(c => all.includes(c)), body.filter(c => !all.includes(c)));
check('each once, and only such parts', new Set(all).size === all.length && all.every(c => body.includes(c)), all.filter((c, i) => all.indexOf(c) !== i || !body.includes(c)));

// --- the table ----------------------------------------------------------------
t.table(styles);
const B = (mk, md, y) => t.pfBodies(mk, md, y).map(x => x.b).join(' ');
check('2009 Accord: sedan, coupe', B('Honda', 'Accord', 2009) === 'sedan coupe', B('Honda', 'Accord', 2009));
check('the common one first: 2015 Focus', B('Ford', 'Focus', 2015) === 'sedan hatchback', B('Ford', 'Focus', 2015));
check('a name written another way', B('MAZDA', 'MAZDA3', 2010) === B('Mazda', 'Mazda3', 2010) && B('Mazda', 'Mazda3', 2010) !== '', B('MAZDA', 'MAZDA3', 2010));
check('a car of one body, and a year outside: none', B('Toyota', 'Camry', 2009) === '' && B('Honda', 'Accord', 1960) === '');
t.table([]); check('an empty table: none', B('Honda', 'Accord', 2009) === '');
t.table(undefined); check('data from before the table: none', B('Honda', 'Accord', 2009) === '');
t.table(styles);

// --- a listed car ----------------------------------------------------------------
const car = (make, model, year, read) => ({ make, model, year, __ex: read === undefined ? null : ['', '', '', '', '', read] });
const C = (...a) => { const r = t.pfCarBody(car(...a)); return r && r.b + (r.own ? '/' + r.own : ''); };
check('by its VIN', C('Honda', 'Accord', 2009, 'coupe') === 'coupe' && C('Honda', 'Accord', 2009, 'sedan') === 'sedan');
check('no VIN decode, or none that says: null', C('Honda', 'Accord', 2009, '') === null && C('Honda', 'Accord', 2009) === null);
check('where the VIN has another word: a 2005 Eclipse reads as a hatchback and is the coupe', C('Mitsubishi', 'Eclipse', 2005, 'hatchback') === 'coupe', C('Mitsubishi', 'Eclipse', 2005, 'hatchback'));
check('a fox-body Mustang: the notchback reads as a sedan, the hatchback as itself', C('Ford', 'Mustang', 1990, 'sedan') === 'coupe' && C('Ford', 'Mustang', 1990, 'hatchback') === 'hatchback');
check('one its name was never sold in: another car', C('Fiat', '500', 2014, 'suv') === 'suv/all', C('Fiat', '500', 2014, 'suv'));
check('a car of one body: its own word, no more', C('Toyota', 'Camry', 2009, 'sedan') === 'sedan', C('Toyota', 'Camry', 2009, 'sedan'));

// --- which parts differ ---------------------------------------------------------
const S = { sedan: { b: 'sedan' }, coupe: { b: 'coupe' }, wagon: { b: 'wagon' }, conv: { b: 'convertible' }, hatch: { b: 'hatchback' }, hatch3: { b: 'hatchback', doors: '3' }, hatch35: { b: 'hatchback', doors: '3/5' },
  ownFront: { b: 'hatchback', own: 'front' }, other: { b: 'coupe', own: 'all' } };
const D = (part, a, b) => { const x = t.pfBodyDiffers(part, S[a], S[b]), y = t.pfBodyDiffers(part, S[b], S[a]); return x === y ? x : 'not symmetric'; };
for (const [part, a, b, want] of [
  ['rear', 'sedan', 'coupe', true], ['rear', 'sedan', 'wagon', true], ['rear', 'sedan', 'hatch', true], ['rear', 'coupe', 'conv', true], ['rear', 'sedan', 'sedan', false],
  ['side', 'sedan', 'coupe', true], ['side', 'sedan', 'wagon', false], ['side', 'sedan', 'hatch', false], ['side', 'sedan', 'hatch3', true], ['side', 'coupe', 'hatch3', false],
  ['side', 'coupe', 'conv', true], ['side', 'sedan', 'conv', true], ['side', 'sedan', 'hatch35', true], ['side', 'coupe', 'hatch35', true], ['side', 'hatch35', 'hatch35', false],
  ['front', 'sedan', 'coupe', true], ['front', 'sedan', 'conv', true], ['front', 'coupe', 'conv', false], ['front', 'sedan', 'wagon', false], ['front', 'sedan', 'hatch', false],
  ['front', 'coupe', 'hatch3', false], ['front', 'sedan', 'hatch3', false], ['front', 'sedan', 'ownFront', true],
  ['', 'sedan', 'wagon', false], ['', 'sedan', 'coupe', false], ['', 'sedan', 'other', true], ['side', 'coupe', 'other', false],
]) check(`${part || 'any other part'}: ${a} and ${b} ${want ? 'may differ' : 'are the same'}`, D(part, a, b) === want, D(part, a, b));

// --- the question -------------------------------------------------------------------
const ACC = { year: 2009, make: 'Honda', model: 'Accord' }, asks = (id, car, mine, kind = 'body') => { const r = t.ask(id, kind, car, mine); return r.styles.map(x => x.b).join(' ') + (r.mine ? ' = ' + r.mine.b : ''); };
check('tail lights of an Accord: asked, and the answer read', asks('tail-lights', ACC) === 'sedan coupe' && asks('tail-lights', ACC, 'coupe') === 'sedan coupe = coupe', asks('tail-lights', ACC, 'coupe'));
check('its wheels, its radio and its alternator: not asked, whatever was answered before', asks('wheels', ACC, 'coupe') === '' && asks('radio', ACC, 'coupe', 'exact') === '' && asks('alternator', ACC, 'coupe', 'engine') === '');
check('a Focus sedan and five-door: asked for tail lights, not for a door or a headlight', asks('tail-lights', { year: 2015, make: 'Ford', model: 'Focus' }) !== '' && asks('door-front', { year: 2015, make: 'Ford', model: 'Focus' }) === '' && asks('headlights', { year: 2015, make: 'Ford', model: 'Focus' }) === '');
check('an answer this car never came in is none', asks('tail-lights', ACC, 'wagon') === 'sedan coupe', asks('tail-lights', ACC, 'wagon'));
const SEB = { year: 2004, make: 'Chrysler', model: 'Sebring' };
check('two cars under one name (2004 Sebring coupe and sedan): asked for every such part', body.every(c => asks(c, SEB) !== ''), body.filter(c => asks(c, SEB) === ''));
check('a car of one body: never asked', body.every(c => asks(c, { year: 2009, make: 'Toyota', model: 'Camry' }) === ''));

// --- the words above the list ---------------------------------------------------------
const F = 'They carry fitting tail lights for a 2009 Honda Accord coupe.', H = (...n) => t.pfBodyHead('coupe', F, ...n);
for (const [n, want] of [
  [[5, 0, 0], F], [[5, 0, 1], F + ' 1 of another body style follows.'], [[5, 0, 1200], F + ' 1,200 of another body style follow.'],
  [[5, 12, 34], '5 are coupes like yours. The other 12 list no body style: check them first. 34 of another body style follow.'],
  [[1, 1, 0], '1 is a coupe like yours. The other one lists no body style: check it first.'],
  [[0, 3, 0], 'They list no body style: check for a coupe first.'], [[0, 1, 2], 'It lists no body style: check for a coupe first. 2 of another body style follow.'],
]) check(`words: ${n.join('/')}`, H(...n) === want, H(...n));

// --- the watch -----------------------------------------------------------------------------
{
  let n = 0; const bad = [];
  for (const [make, model, lo, hi, sts] of styles) for (const st of sts) {
    if (st.vin) continue;   // offered by the plain name: the server knows the body by the VIN's word
    const w = `${model} ${t.pfBodyName(st)}`, y = hi;
    for (const o of sts) {
      const want = o === st, read = o.vin || o.b;
      const s = !!watchMatches({ make, model: w, year_min: lo, year_max: hi }, { make, model, year: y, lat: 40, lng: -111, vpic: null, body: read });
      const a = !!t.watchlistMatches({ make, model: w, yrMin: lo, yrMax: hi }, { ...car(make, model, y, read), lat: 40, lng: -111 });
      n++;
      if (s !== want || a !== want) bad.push([make, w, read, { server: s, app: a, want }]);
    }
  }
  check(`"<model> <body>" finds that body and no other, server and app (${n} pairs)`, n > 400 && !bad.length, bad.slice(0, 6));
  check('no name on the table says a body itself', !styles.some(r => /\b(sedan|coupe|hatch|hatchback|wagon|convertible|cabrio)\b/i.test(r[1])));
}

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
