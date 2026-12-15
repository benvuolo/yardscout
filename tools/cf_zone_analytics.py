#!/usr/bin/env python3
"""Cloudflare's own 30-day numbers for yardscout.io, as counts (best effort).

Asks Cloudflare's GraphQL analytics API for the zone's daily requests,
"unique visitors" (Cloudflare counts unique IP addresses), page views, and
page views by browser family and response status. Needs CLOUDFLARE_API_TOKEN
with "Zone: Analytics: Read" and "Zone: Zone: Read"; the Workers deploy
token may not have them, in which case this prints Cloudflare's refusal and
exits 0 so the traffic sample still runs. Prints counts only; never the
token.
"""
import datetime as dt
import json
import os
import sys
import urllib.error
import urllib.request

API = 'https://api.cloudflare.com/client/v4'
ZONE = 'yardscout.io'


def call(url, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None, method='POST' if body else 'GET')
    req.add_header('Authorization', 'Bearer ' + os.environ['CLOUDFLARE_API_TOKEN'])
    req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            return json.load(e)
        except ValueError:
            return {'success': False, 'errors': [{'message': f'HTTP {e.code}'}]}


def errs(j):
    return '; '.join(str(e.get('message', e)) for e in (j.get('errors') or [])) or 'no detail'


def main():
    if not os.environ.get('CLOUDFLARE_API_TOKEN'):
        print('CLOUDFLARE_API_TOKEN not set: skipped.')
        return 0
    z = call(f'{API}/zones?name={ZONE}')
    if not z.get('success') or not z.get('result'):
        print(f"### Cloudflare zone analytics: not available\n\nZone lookup refused: {errs(z)}. "
              "The token needs Zone: Zone: Read and Zone: Analytics: Read for this part.")
        return 0
    tag = z['result'][0]['id']
    since = (dt.date.today() - dt.timedelta(days=30)).isoformat()
    q = """query($z: String!, $since: Date!) { viewer { zones(filter: {zoneTag: $z}) {
      httpRequests1dGroups(limit: 40, orderBy: [date_ASC], filter: {date_geq: $since}) {
        dimensions { date }
        uniq { uniques }
        sum { requests pageViews cachedRequests
              browserMap { uaBrowserFamily pageViews }
              responseStatusMap { edgeResponseStatus requests } } } } } }"""
    j = call(f'{API}/graphql', {'query': q, 'variables': {'z': tag, 'since': since}})
    zones = ((j.get('data') or {}).get('viewer') or {}).get('zones') or []
    if j.get('errors') or not zones:
        print(f"### Cloudflare zone analytics: not available\n\nGraphQL refused: {errs(j)}. "
              "The token needs Zone: Analytics: Read for this part.")
        return 0
    days = zones[0]['httpRequests1dGroups']
    print(f'### Cloudflare zone analytics, {len(days)} days from {since}\n')
    print('| Day (UTC) | Unique IPs | Requests | Page views |')
    print('|---|---:|---:|---:|')
    fam, st = {}, {}
    for d in days:
        s = d['sum']
        print(f"| {d['dimensions']['date']} | {d['uniq']['uniques']} | {s['requests']} | {s['pageViews']} |")
        for b in s.get('browserMap') or []:
            fam[b['uaBrowserFamily'] or '(none)'] = fam.get(b['uaBrowserFamily'] or '(none)', 0) + b['pageViews']
        for r in s.get('responseStatusMap') or []:
            k = str(r['edgeResponseStatus'])
            st[k] = st.get(k, 0) + r['requests']
    tot = sum(fam.values())
    print('\nPage views by browser family (30 days): ' + ', '.join(
        f'{k} {v} ({100 * v / tot:.0f}%)' for k, v in sorted(fam.items(), key=lambda x: -x[1])[:12]) + '\n')
    print('Responses by status (30 days): ' + ', '.join(
        f'{k} {v}' for k, v in sorted(st.items(), key=lambda x: -x[1])[:10]) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
