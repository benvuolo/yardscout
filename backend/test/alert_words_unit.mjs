/* Unit test: the words of an instant alert when a car was set out days before
 * we saw it (src/alerts.js alertTitle / digestText / setOutLate, 2026-12-28).
 * Run: node backend/test/alert_words_unit.mjs */
import { alertTitle, digestText, setOutLate, buildDigestEmail } from '../src/alerts.js';

let fails = 0;
const same = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' -- got ' + JSON.stringify(got)}`); if (!ok) fails++; };
const now = Date.parse('2026-12-29T02:50:00Z');
const car = (dateAdded, more = {}) => ({ id: 'x', year: 2004, make: 'Toyota', model: 'Tacoma', location: 'Pull-N-Save - Phoenix', row: '12', dateAdded, ...more });

same('set out today, yesterday, three days ago: nothing to say', ['2026-12-29', '2026-12-28', '2026-12-26'].map((d) => setOutLate(car(d), now)), ['', '', '']);
same('four and nine days ago: the day', ['2026-12-25', '2026-12-20'].map((d) => setOutLate(car(d), now)), ['Dec 25', 'Dec 20']);
same('last year', setOutLate(car('2026-12-30'), Date.parse('2027-01-04T10:00:00Z')), 'Dec 30');
same('no date, nonsense, no car', ['', null, 'soon', '2026-13-01'].map((d) => setOutLate(car(d), now)).concat(setOutLate(null, now)), ['', '', '', '', '']);

same('titles for new cars stay as they were', [alertTitle([car('2026-12-28')], now), alertTitle([car('2026-12-28'), car('2026-12-29')], now)], ['1 watched car just hit the yard', '2 watched cars just hit the yard']);
same('a car without a date is new on its list', alertTitle([car('')], now), '1 watched car just hit the yard');
same('only older cars: no "just hit the yard"', [alertTitle([car('2026-12-20')], now), alertTitle([car('2026-12-20'), car('2026-12-21')], now)], ['1 watched car found at the yard', '2 watched cars found at the yard']);
same('one new car among older ones: as before', alertTitle([car('2026-12-20'), car('2026-12-29')], now), '2 watched cars just hit the yard');

same('the line of a new car', digestText([car('2026-12-28')], now), '2004 Toyota Tacoma \u2014 Pull-N-Save - Phoenix (row 12)');
same('the line of an older one says the day', digestText([car('2026-12-20')], now), '2004 Toyota Tacoma \u2014 Pull-N-Save - Phoenix (row 12), set out Dec 20');
same('the weekly summary leaves it out', digestText([car('2026-12-20')]), '2004 Toyota Tacoma \u2014 Pull-N-Save - Phoenix (row 12)');

const mail = buildDigestEmail({ APP_URL: 'https://yardscout.io/' }, 'a@example.com', [car('2026-12-20')], { now });
same('the email of a Pro account without push: subject and line', [mail.subject, mail.text.includes('(row 12), set out Dec 20')], ['1 watched car found at the yard', true]);
console.log(fails ? `\n${fails} FAILURES` : '\nALL PASS');
process.exit(fails ? 1 : 0);
