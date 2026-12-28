#!/usr/bin/env python3
"""Offline test for tools/traffic_sample.py (run: python3 tools/test_traffic_sample.py)."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import traffic_sample as ts  # noqa: E402

CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'


def ev(path, ua, ip='203.0.113.9', org='Comcast Cable Communications', origin=None, status=200, t=0, asn=7922):
    h = {'user-agent': ua, 'cf-connecting-ip': ip}
    if origin:
        h['origin'] = origin
    return {'outcome': 'ok', 'eventTimestamp': 1765760000000 + t * 1000,
            'event': {'request': {'url': 'https://yardscout.io' + path + '?q=secret', 'method': 'GET', 'headers': h,
                                  'cf': {'asn': asn, 'asOrganization': org, 'country': 'US'}},
                      'response': {'status': status}}}


events = [
    ev('/', CHROME), ev('/app.js', CHROME), ev('/data/vehicles-ut.json', CHROME),
    ev('/', IPHONE, ip='198.51.100.7', org='Cloudflare, Inc.'),
    ev('/', IPHONE, ip='198.51.100.8', org='Google Fiber Inc.'),
    ev('/junkyards/utah', CHROME, ip='192.0.2.50', org='Amazon.com, Inc.'),
    ev('/data/vehicles-az.json', IPHONE, ip='198.51.100.20', org='T-Mobile USA', origin='capacitor://localhost'),
    ev('/junkyards/texas', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', ip='66.249.66.1', org='Google LLC'),
    ev('/junkyards/ohio', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)', ip='20.1.1.1', org='Microsoft Corporation'),
    ev('/wp-login.php', CHROME, ip='192.0.2.99', org='DigitalOcean, LLC', status=404),
    ev('/', 'curl/8.5.0', ip='192.0.2.77', org='Hetzner Online GmbH'),
    ev('/', 'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)', ip='192.0.2.5', org='OVH SAS'),
    ev('/', 'SomeRandomBot/1.0', ip='192.0.2.6', org='Example'),
    ev('/', 'facebookexternalhit/1.1', ip='192.0.2.7', org='Facebook, Inc.'),
    ev('/junkyards/utah', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot', ip='20.2.2.2', org='Microsoft Corporation'),
]
# wrangler pretty-prints; mix in a banner line and a broken fragment.
text = 'Successfully created tail\n' + '\n'.join(json.dumps(e, indent=2) for e in events) + '\n{"broken": \n'
fails = 0


def ok(cond, msg):
    global fails
    print(('  ok   ' if cond else '  FAIL ') + msg)
    fails += 0 if cond else 1


parsed = ts.parse_events(text)
ok(len(parsed) == len(events), f'parses pretty-printed events and skips noise ({len(parsed)})')
kinds = [ts.classify(e['event']['request']['headers']['user-agent'], e['event']['request']['headers'].get('origin', ''),
                     e['event']['request']['cf']['asOrganization'], e['event']['request']['url'].split('yardscout.io')[1].split('?')[0])[0]
         for e in events]
want = ['browser-home'] * 3 + ['browser-relay', 'browser-home', 'browser-hosting', 'app', 'search', 'ai', 'probe', 'tool', 'seo', 'other-bot', 'preview', 'ai-user']
ok(kinds == want, f'classifies each request: {kinds}')
s = ts.summarise(parsed, minutes=5)
rows = {r[0]: r for r in s['rows']}
ok(s['total'] == len(events), 'counts every request')
ok(rows['browser-home'][3] == 2 and rows['browser-home'][5] == 1, 'home browsers: 2 clients, 1 loaded the app')
ok(s['people_clients'] == 4, f"likely people = home + relay + app clients ({s['people_clients']})")
ok(dict((n, r) for n, r, _ in s['bots']).get('Googlebot') == 1, 'Googlebot named')
out = ts.render(s)
ok('203.0.113.9' not in out and '198.51.100' not in out and 'secret' not in out and 'Chrome/131' not in out,
   'output carries no address, query string or browser user-agent')
ok('| Search engine crawlers | 1 |' in out, 'table row for crawlers')
ok('ChatGPT reading a page for a person (ChatGPT-User) | 1 | 1 |' in out and 'OpenAI training crawler (GPTBot) | 1 | 1 |' in out, 'ChatGPT-User told apart from GPTBot')
ok('/junkyards 1' in out and '/data 1' in out, 'first URL segment per group')
# No addresses in the tail: falls back to network + software pairs.
for e in parsed:
    e['event']['request']['headers']['cf-connecting-ip'] = 'REDACTED'
s2 = ts.summarise(parsed)
ok(s2['ip_share'] == 0 and 'network + software' in ts.render(s2), 'REDACTED addresses: approximate clients, said so')
ok(ts.render(ts.summarise([])).endswith('(check the tail step).'), 'empty sample says so')
# What a request costs, per kind: no id, VIN, slug or token in the names.
routes = {'/': '/', '/car/1FTSW21P05EA12345': '/car/...', '/yards': '/yards', '/junkyards/utah': '/junkyards/...', '/x9Y_secret': '/(other)',
          '/v1/vehicles/pap-123': '/v1/vehicles/:id', '/v1/watches/12': '/v1/watches/:id', '/v1/watches': '/v1/watches', '/v1/yards': '/v1/yards',
          '/v1/inventory/shard/17': '/v1/inventory/shard/:id', '/v1/inventory/partsets': '/v1/inventory/partsets',
          '/v1/admin/inventory/shard/yard/12/free': '/v1/admin/inventory/shard/yard', '/v1/admin/inventory/commit': '/v1/admin/inventory/commit',
          '/v1/free-alert/confirm': '/v1/free-alert/confirm', '/v1/a@b.c/x': '/v1/:id/x'}
got = {p: ts.route_of(p) for p in routes}
ok(got == routes, f'route names {[(p, got[p]) for p in routes if got[p] != routes[p]]}')
costly = [ev('/v1/vehicles/1FTSW21P05EA12345', '', t=i) for i in range(10)] + [ev('/v1/yards', '')]
for i, e in enumerate(costly):
    e['cpuTime'] = i + 3
costly[9]['outcome'] = 'exceededCpu'
s3 = ts.summarise(costly)
ok(s3['cost'][0] == ('GET /v1/vehicles/:id', 10, 8, 12, 12, 2, 1), f"cost per kind of request {s3['cost'][0]}")
out3 = ts.render({**s3, 'worker': 'yardscout-api'})
ok('| GET /v1/vehicles/:id | 10 | 8 | 12 | 12 | 2 | 1 |' in out3 and '1FTSW21P05EA12345' not in out3 and out3.startswith('### yardscout-api traffic'),
   'cost table, no VIN in it')
ok('Computing time' not in out, 'no cost table when the tail names no computing time')
print('FAILED' if fails else 'ALL PASS')
sys.exit(1 if fails else 0)
