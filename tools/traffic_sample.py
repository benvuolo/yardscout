#!/usr/bin/env python3
"""Who is behind yardscout.io's traffic? Summarise a `wrangler tail` sample.

Owner, 2026-12-15, on Cloudflare's "2.63k unique visitors" a day against the
app's own ~25 new people a day: "Really? I have thousands of unique ips per
day and you think they're crawlers?" This answers it with data instead of a
guess: every request to yardscout.io passes the yardscout-site Worker, so a
tail of that Worker sees all of them for the sample window.

Input: the raw output of `wrangler tail yardscout-site --format json` (one
JSON object per request, possibly pretty-printed). Output: Markdown tables of
COUNTS ONLY. The repo and its Actions logs are public, so this never prints
an IP address, a browser's user-agent string, a query string or a header
value. Bot names come from the fixed list below, network names from
Cloudflare's ASN data. Client addresses are only hashed in memory to count
distinct clients and are never written anywhere.

Since 2026-12-28 also what each kind of request costs in computing time
(route_of, `cpuTime` of the tail events): the free plan allows 10 ms a
request, and both Workers have had requests cut off for more (ops/hub.md
12-26). --worker yardscout-api reads a tail of the API Worker instead.

Usage: traffic_sample.py <tail-output-file> [--minutes N] [--worker NAME]
Offline test: tools/test_traffic_sample.py
"""
import collections
import hashlib
import json
import re
import sys
from urllib.parse import urlsplit

# Self-declared crawlers by product name. Order matters: first match wins.
BOTS = [
    ('search', 'Googlebot', r'Googlebot|Google-InspectionTool|AdsBot-Google|Storebot-Google|GoogleOther|Mediapartners-Google|APIs-Google|FeedFetcher-Google'),
    ('search', 'Bingbot', r'bingbot|BingPreview|msnbot|adidxbot'),
    ('search', 'Applebot', r'Applebot'),
    ('search', 'DuckDuckBot', r'DuckDuckBot|DuckAssistBot'),
    ('search', 'YandexBot', r'Yandex'),
    ('search', 'Baiduspider', r'Baiduspider'),
    ('search', 'Other search engines', r'Qwantbot|SeznamBot|PetalBot|Sogou|Yeti/|coccocbot|MojeekBot|Bravebot|YisouSpider'),
    ('ai-user', 'ChatGPT reading a page for a person (ChatGPT-User)', r'ChatGPT-User'),
    ('ai', 'OpenAI search index for ChatGPT (OAI-SearchBot)', r'OAI-SearchBot'),
    ('ai', 'OpenAI training crawler (GPTBot)', r'GPTBot'),
    ('ai-user', 'Claude reading a page for a person (Claude-User)', r'Claude-User'),
    ('ai', 'Anthropic crawlers (ClaudeBot, Claude-SearchBot)', r'ClaudeBot|Claude-SearchBot|anthropic-ai'),
    ('ai-user', 'Perplexity reading a page for a person (Perplexity-User)', r'Perplexity-User'),
    ('ai', 'Perplexity crawler (PerplexityBot)', r'PerplexityBot'),
    ('ai', 'Common Crawl (CCBot)', r'CCBot'),
    ('ai', 'ByteDance (Bytespider)', r'Bytespider|TikTokSpider'),
    ('ai', 'Amazon (Amazonbot)', r'Amazonbot'),
    ('ai', 'Meta (meta-externalagent)', r'meta-externalagent|meta-externalfetcher|FacebookBot'),
    ('ai', 'Other AI crawlers', r'cohere-ai|Diffbot|YouBot|MistralAI|AI2Bot|Timpibot|ImagesiftBot|omgili|PanguBot|Kangaroo Bot|Google-CloudVertexBot'),
    ('seo', 'SEO tools (Ahrefs, Semrush, ...)', r'AhrefsBot|AhrefsSiteAudit|SemrushBot|SiteAuditBot|MJ12bot|DotBot|DataForSeoBot|BLEXBot|serpstatbot|Barkrowler|SEOkicks|MegaIndex|rogerbot|Screaming Frog|SiteCheckerBot|Seekport'),
    ('preview', 'Link previews (chat and social apps)', r'facebookexternalhit|Twitterbot|Slackbot|Slack-ImgProxy|Discordbot|WhatsApp|TelegramBot|LinkedInBot|redditbot|Pinterest|Iframely|Embedly|SkypeUriPreview|vkShare|Snapchat|Google-PageRenderer|iMessage|bitlybot'),
    ('monitor', 'Uptime monitors', r'UptimeRobot|Pingdom|StatusCake|Better ?Uptime|Site24x7|Checkly|uptime|HetrixTools|Freshping'),
]
BOT_RES = [(k, n, re.compile(p, re.I)) for k, n, p in BOTS]
TOOL_RE = re.compile(r'^(curl|Wget|python-requests|python-urllib|Python/|Go-http-client|axios|node-fetch|undici|okhttp|Java/|Apache-HttpClient|libwww|PostmanRuntime|aiohttp|httpx|Scrapy|Ruby|PHP|Dart/|reqwest|got )|HeadlessChrome|PhantomJS|Puppeteer|Playwright|Cloudflare-Workers', re.I)
GENERIC_BOT_RE = re.compile(r'bot\b|crawl|spider|slurp|scanner|scan/|fetcher|archiver|checker|monitor|preview|validator|feed', re.I)
BROWSER_RE = re.compile(r'Mozilla/5\.0 \((Windows|Macintosh|X11|Linux|iPhone|iPad|iPod|Android)', re.I)
# Probes for software we do not run: someone scanning for weaknesses.
PROBE_RE = re.compile(r'\.php\b|/wp-|/\.env|/\.git|/xmlrpc|/phpmyadmin|/admin(/|$)|/cgi-bin|/\.aws|/config\.|/vendor/|/actuator|/boaform|/HNAP1|/owa/|/autodiscover', re.I)
# Networks iCloud Private Relay (and similar privacy relays) exit from: a
# browser there is most likely a real person.
RELAY_ORG_RE = re.compile(r'Cloudflare|Akamai|Fastly|Apple', re.I)
HOSTING_ORG_RE = re.compile(r'Amazon|AWS|Google|Microsoft|Azure|DigitalOcean|OVH|Hetzner|Linode|Oracle|Alibaba|Tencent|Huawei Cloud|Contabo|Vultr|Choopa|Constant Company|M247|Leaseweb|Scaleway|Online S\.?A\.?S|Hostinger|IONOS|GoDaddy|Datacamp|CDN77|Psychz|QuadraNet|Hurricane|Zenlayer|Cogent|HostRoyale|Clouvider|Packet|Equinix|Servers\.com|PhoenixNAP|ColoCrossing|Data ?center|Hosting|Cloud|Server|VPS|Selectel|Timeweb|Aeza|Stark Industries|FranTech|BuyVM|Kamatera|Hostwinds|Dedibox|netcup|IPXO|Tzulo|Latitude|Wholesale Internet|Velia|Bunny|Interserver|A100 ROW|Byte ?Dance', re.I)
# Home internet from a company the list above would otherwise call hosting.
HOME_ORG_RE = re.compile(r'Fiber|Fibre|Broadband|Residential|Wireless|Mobile|Cable|Telecom', re.I)
APP_ORIGINS = {'capacitor://localhost': 'iPhone app', 'https://localhost': 'Android app'}

KIND_LABEL = collections.OrderedDict([
    ('browser-home', 'Browsers on home or mobile networks'),
    ('browser-relay', 'Browsers via a privacy relay (iCloud Private Relay and similar)'),
    ('browser-hosting', 'Browser-looking clients on data-centre networks'),
    ('app', 'YardScout iPhone and Android apps'),
    ('search', 'Search engine crawlers'),
    ('ai-user', 'AI assistants reading a page for a person right now'),
    ('ai', 'AI crawlers (training and search indexes)'),
    ('seo', 'SEO tools'),
    ('preview', 'Link previews'),
    ('monitor', 'Uptime monitors'),
    ('tool', 'Scripts and headless tools'),
    ('probe', 'Probes for software we do not run (.php, /wp-, /.env ...)'),
    ('other-bot', 'Other self-declared bots'),
    ('unknown', 'Other (no browser signature)'),
])
PEOPLE_KINDS = ('browser-home', 'browser-relay', 'app')


def parse_events(text):
    """Every JSON object in `text`, in order (wrangler may pretty-print)."""
    dec, i, n, out = json.JSONDecoder(), 0, len(text), []
    while i < n:
        j = text.find('{', i)
        if j < 0:
            break
        try:
            obj, end = dec.raw_decode(text, j)
        except ValueError:
            i = j + 1
            continue
        if isinstance(obj, dict):
            out.append(obj)
        i = end
    return out


def lower_headers(h):
    if isinstance(h, dict):
        return {str(k).lower(): str(v) for k, v in h.items()}
    if isinstance(h, list):  # [[name, value], ...]
        return {str(p[0]).lower(): str(p[1]) for p in h if isinstance(p, (list, tuple)) and len(p) == 2}
    return {}


def path_kind(path):
    if path.startswith('/data/'):
        return 'data'
    if re.search(r'\.(js|mjs|css|png|jpe?g|webp|svg|ico|woff2?|ttf|json|webmanifest|xml|txt|map)$', path, re.I):
        return 'asset'
    return 'page'


def route_of(path):
    """The kind of request, with every id, VIN, slug and token left out: the
    site's first segment, the API's words."""
    seg = [x for x in path.split('/') if x]
    if not seg:
        return '/'
    if seg[0] != 'v1':
        if not re.fullmatch(r'[a-z][a-z.-]{0,24}', seg[0]):
            return '/(other)'
        return '/' + seg[0] + ('/...' if len(seg) > 1 else '')
    if seg[:4] == ['v1', 'admin', 'inventory', 'shard']:
        return '/v1/admin/inventory/shard/' + (seg[4] if len(seg) > 4 and re.fullmatch(r'[a-z]{1,10}', seg[4]) else ':id')
    if len(seg) > 1 and seg[1] in ('vehicles', 'watches'):
        return '/v1/' + seg[1] + ('/:id' if len(seg) > 2 else '')
    return '/' + '/'.join(x if re.fullmatch(r'[a-z][a-z-]{0,20}', x) or i == 0 else ':id' for i, x in enumerate(seg[:5]))


def quantile(values, p):
    v = sorted(values)
    return v[min(len(v) - 1, int(len(v) * p))]


def classify(ua, origin, org, path):
    """(kind, bot name or '') for one request."""
    if origin in APP_ORIGINS:
        return 'app', ''
    if PROBE_RE.search(path):
        return 'probe', ''
    for kind, name, rx in BOT_RES:
        if rx.search(ua):
            return kind, name
    if not ua.strip() or TOOL_RE.search(ua):
        return 'tool', ''
    if GENERIC_BOT_RE.search(ua):
        return 'other-bot', ''
    if BROWSER_RE.search(ua):
        if RELAY_ORG_RE.search(org):
            return 'browser-relay', ''
        if HOSTING_ORG_RE.search(org) and not HOME_ORG_RE.search(org):
            return 'browser-hosting', ''
        return 'browser-home', ''
    return 'unknown', ''


def summarise(events, minutes=None):
    salt = hashlib.sha256(b'%d' % id(events)).digest()  # per run, never stored
    reqs = collections.Counter()
    clients = collections.defaultdict(set)
    pages = collections.Counter()
    loaded_app = collections.defaultdict(set)   # client fetched app.js/styles/data
    bot_reqs, bot_clients = collections.Counter(), collections.defaultdict(set)
    hosting_orgs = collections.Counter()
    paths = collections.defaultdict(collections.Counter)  # kind -> first URL segment
    status = collections.Counter()
    cost = collections.defaultdict(list)        # kind of request -> ms of computing time
    cut = collections.Counter()                 # ... stopped by Cloudflare for too much of it
    ip_seen = 0
    times = []
    for ev in events:
        e = ev.get('event') or {}
        rq = e.get('request') if isinstance(e, dict) else None
        if not isinstance(rq, dict) or not rq.get('url'):
            continue
        h = lower_headers(rq.get('headers'))
        cf = rq.get('cf') if isinstance(rq.get('cf'), dict) else {}
        ua = h.get('user-agent', '')
        origin = h.get('origin', '')
        org = str(cf.get('asOrganization') or '')
        path = urlsplit(rq['url']).path or '/'
        kind, name = classify(ua, origin, org, path)
        ip = h.get('cf-connecting-ip') or h.get('x-real-ip') or ''
        if ip and ip.upper() != 'REDACTED':
            ip_seen += 1
            key = ip
        else:  # no address in the tail: approximate a client by network + software
            key = f"{cf.get('asn', '')}|{ua}"
        cid = hashlib.sha256(salt + key.encode()).hexdigest()[:16]
        reqs[kind] += 1
        clients[kind].add(cid)
        pk = path_kind(path)
        paths[kind]['/' + path.split('/')[1] if path != '/' else '/'] += 1
        if pk == 'page':
            pages[kind] += 1
        if path in ('/app.js', '/styles.css') or pk == 'data':
            loaded_app[kind].add(cid)
        if name:
            bot_reqs[name] += 1
            bot_clients[name].add(cid)
        if kind not in PEOPLE_KINDS and org:
            hosting_orgs[org] += 1
        resp = e.get('response') if isinstance(e, dict) else None
        if isinstance(resp, dict) and resp.get('status'):
            status[str(resp['status'])[0] + 'xx'] += 1
        if isinstance(ev.get('cpuTime'), (int, float)):
            route = f"{rq.get('method') or 'GET'} {route_of(path)}"
            cost[route].append(ev['cpuTime'])
            cut[route] += str(ev.get('outcome') or '') in ('exceededCpu', 'exceededResources')
        if isinstance(ev.get('eventTimestamp'), (int, float)):
            times.append(ev['eventTimestamp'])
    total = sum(reqs.values())
    span = (max(times) - min(times)) / 60000 if len(times) > 1 else 0
    return {
        'total': total, 'minutes': minutes, 'span_min': span,
        'ip_share': (ip_seen / total) if total else 0,
        'rows': [(k, KIND_LABEL[k], reqs[k], len(clients[k]), pages[k], len(loaded_app[k]))
                 for k in KIND_LABEL if reqs[k]],
        'bots': [(n, bot_reqs[n], len(bot_clients[n])) for n, _ in bot_reqs.most_common(20)],
        'orgs': hosting_orgs.most_common(12),
        'paths': [(KIND_LABEL[k], paths[k].most_common(8)) for k in KIND_LABEL if paths[k]],
        'status': sorted(status.items()),
        'cost': [(r, len(v), quantile(v, .5), quantile(v, .9), max(v), sum(1 for x in v if x > 10), cut[r])
                 for r, v in sorted(cost.items(), key=lambda kv: -sum(kv[1]))[:20]],
        'people_clients': sum(len(clients[k]) for k in PEOPLE_KINDS),
        'all_clients': len(set().union(*clients.values())) if clients else 0,
    }


def render(s):
    out = []
    t = s['total']
    win = f"{s['minutes']} min sample" if s['minutes'] else 'sample'
    out.append(f"### {s.get('worker') or 'yardscout.io'} traffic: {win}, {t} requests\n")
    if not t:
        out.append('No requests were captured (check the tail step).')
        return '\n'.join(out)
    pct = lambda a, b: f"{100 * a / b:.0f}%" if b else '-'
    how = ('distinct addresses' if s['ip_share'] > 0.9
           else 'distinct network + software pairs (the tail carried no addresses)')
    out.append(f"Clients are counted as {how}. Events span {s['span_min']:.0f} min.\n")
    out.append('| Who | Requests | Share | Clients | Page loads | Clients that loaded the app (app.js, styles or car data) |')
    out.append('|---|---:|---:|---:|---:|---:|')
    for _, label, r, c, p, la in s['rows']:
        out.append(f'| {label} | {r} | {pct(r, t)} | {c} | {p} | {la} |')
    out.append(f"\nLikely people (browsers on home, mobile or relay networks, plus the apps): "
               f"**{s['people_clients']} of {s['all_clients']} clients** ({pct(s['people_clients'], s['all_clients'])}).\n")
    if s['bots']:
        out.append('| Crawler | Requests | Clients |')
        out.append('|---|---:|---:|')
        for n, r, c in s['bots']:
            out.append(f'| {n} | {r} | {c} |')
        out.append('')
    if s['orgs']:
        out.append('Networks of the non-people traffic (Cloudflare ASN names), by requests: '
                   + ', '.join(f'{o} {n}' for o, n in s['orgs']) + '\n')
    if s.get('paths'):
        out.append('What each group asked for (first part of the URL, by requests):\n')
        for label, top in s['paths']:
            out.append(f'- {label}: ' + ', '.join(f'{p} {n}' for p, n in top))
        out.append('')
    if s['status']:
        out.append('Responses: ' + ', '.join(f'{k} {v}' for k, v in s['status']) + '\n')
    if s.get('cost'):
        out.append('Computing time per kind of request, in ms, most in total first (the free plan allows 10 a request):\n')
        out.append('| Request | Count | Median | 90% under | Highest | Over 10 ms | Cut off |')
        out.append('|---|---:|---:|---:|---:|---:|---:|')
        for r, n, p50, p90, top, over, cut in s['cost']:
            out.append(f'| {r} | {n} | {p50:.0f} | {p90:.0f} | {top:.0f} | {over} | {cut} |')
    return '\n'.join(out)


def main(argv):
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__)
        return 2
    minutes, worker = None, None
    if '--minutes' in argv:
        minutes = int(argv[argv.index('--minutes') + 1])
    if '--worker' in argv:
        worker = argv[argv.index('--worker') + 1]
    with open(argv[0], encoding='utf-8', errors='replace') as f:
        events = parse_events(f.read())
    print(render({**summarise(events, minutes), 'worker': worker}))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
