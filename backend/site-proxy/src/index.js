/**
 * yardscout.io site proxy.
 *
 * WHY THIS EXISTS: GitHub Pages' custom-domain mode 301-redirects the old
 * benvuolo.github.io/yardscout/* URLs, and those 301s carry no CORS headers —
 * which silently breaks every in-app fetch() from shipped native builds
 * (origin capacitor://localhost). So instead of GitHub owning the domain:
 *   - GitHub Pages serves plainly at benvuolo.github.io/yardscout (no
 *     redirect, ACAO:* intact) → shipped builds keep working.
 *   - This Worker serves yardscout.io by proxying that origin, adding
 *     permissive CORS so future builds can fetch from yardscout.io directly.
 * Do NOT re-add a custom domain in the GitHub Pages settings (or a docs/CNAME
 * file) — that reintroduces the redirect and re-breaks shipped apps.
 */
const UPSTREAM = 'https://benvuolo.github.io/yardscout';

// Pro entitlements API (account-less, email-anchored) — see entitlements.js.
// Lives here (not in yardscout-api) so the web app talks same-origin.
import { handleEntitlements } from './entitlements.js';
// Server-rendered share pages (/car/<vin>, /yard/<slug>) — see share.js.
import { renderCarPage, renderYardPage, renderSitemap, renderYardsPage, renderLandedPage, renderLandedModelPage, renderLandedModelStatePage, renderJunkyardsPage, renderLlmsTxt, renderPricesPage, renderFitsPage, IOS_URL, PLAY_URL } from './share.js';
// GET /geo: the visitor's approximate area, for the first view (see geo.js).
import { geoResponse } from './geo.js';

/** The server-rendered pages (share.js): a path → the function that renders
 * it, or null when the path is not one of them. */
function renderedRoute(pathname) {
  let m = pathname.match(/^\/car\/([^/]+)\/?$/);
  if (m) return () => renderCarPage(m[1]);
  m = pathname.match(/^\/yard\/([^/]+)\/?$/);
  if (m) return () => renderYardPage(m[1]);
  // /sitemap.xml is the name crawlers probe; /sitemap-yards.xml is the one
  // robots.txt has always named. Same body.
  if (pathname === '/sitemap.xml' || pathname === '/sitemap-yards.xml') return () => renderSitemap();
  if (/^\/yards\/?$/.test(pathname)) return () => renderYardsPage();
  if (pathname === '/llms.txt') return () => renderLlmsTxt();
  m = pathname.match(/^\/landed(?:\/([^/]+))?\/?$/);
  if (m) return () => renderLandedPage(m[1] || '');
  m = pathname.match(/^\/landed\/([^/]+)\/([^/]+)\/?$/);
  if (m) return () => renderLandedModelPage(m[1], m[2]);
  m = pathname.match(/^\/landed\/([^/]+)\/([^/]+)\/([^/]+)\/?$/);
  if (m) return () => renderLandedModelStatePage(m[1], m[2], m[3]);
  m = pathname.match(/^\/junkyards(?:\/([^/]+))?(?:\/([^/]+))?\/?$/);
  if (m) return () => renderJunkyardsPage(m[1] || '', m[2] || '');
  m = pathname.match(/^\/prices(?:\/([^/]+))?(?:\/([^/]+))?\/?$/);
  if (m) return () => renderPricesPage(m[1] || '', m[2] || '');
  m = pathname.match(/^\/fits(?:\/([^/]+))?(?:\/([^/]+))?\/?$/);
  if (m) return () => renderFitsPage(m[1] || '', m[2] || '');
  return null;
}

// Fixed-allowlist upstream mirror for the scan workflow. Some independent
// yards' hosts (first case: indyupullit.com) hard-block GitHub Actions'
// Azure IP ranges while allowing Cloudflare egress, so the scraper falls
// back to these routes when a direct fetch fails. Deliberately NOT an open
// proxy: only these exact URLs, GET only, cached 1h so even hammering this
// route can't load the yard's site (robots.txt there is allow-all).
const MIRRORS = {
  '/_upstream/indy-inventory': 'https://indyupullit.com/vehicle-inventory/',
  '/_upstream/indy-prices': 'https://indyupullit.com/price-list/',
};
const MIRROR_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/* Universal Links (iOS) + App Links (Android): car share links open the app
 * when it's installed. Apple's CDN and Google's verifier fetch these; both
 * must be 200 application/json with no redirect. */
const AASA = JSON.stringify({
  applinks: {
    apps: [],
    details: [{
      appIDs: ['G23Z9MSBUG.com.benvuolo.yardscout'],
      appID: 'G23Z9MSBUG.com.benvuolo.yardscout',
      components: [{ '/': '/car/*', comment: 'shared car pages' }, { '/': '/open', comment: 'open the app' }],
      paths: ['/car/*', '/open'],
    }],
  },
});
const ASSET_LINKS = JSON.stringify([{
  relation: ['delegate_permission/common.handle_all_urls'],
  target: {
    namespace: 'android_app',
    package_name: 'io.yardscout.app',
    // Google Play app-signing certificate (Play Console > App integrity).
    sha256_cert_fingerprints: ['19:7D:A7:E9:5D:E5:36:12:32:E0:D7:69:CC:EE:C0:91:47:F3:78:3D:15:87:BE:DA:22:ED:24:BD:F2:F8:CE:EF'],
  },
}]);
function wellKnown(body) {
  return new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } });
}

/* How long this Worker's edge keeps an upstream file (seconds). 300 for
 * everything, except the two small files that say which scan is current
 * (2026-12-01, the Orem 4Runner alert): an alert can reach a phone while the
 * edge still holds the previous scan's manifest, and the app's plain
 * revalidation of it ('no-cache') is answered from that copy. 30 s keeps the
 * origin shielded (at most two ~130 KB fetches a minute per edge location;
 * no extra Worker requests) and lets
 * a new scan show within half a minute of GitHub Pages deploying it, also in
 * the app versions already on phones. The shards themselves are fetched by
 * their scan (?v=<scrapedAt>) and keep 300.
 * The page itself 30 s too (2026-12-28): each file expires on its own clock,
 * so after a deploy an edge location could hand out the old page with the new
 * app.js for up to 5 minutes. The script then looks for a field the page does
 * not have and stops (seen at one location that day). Now the page is renewed
 * first; the new page with the old script for a few minutes does no harm as
 * long as a deploy adds fields and does not take away one the old script
 * uses. Pure (tested). */
export function edgeCacheTtl(pathname) {
  const p = String(pathname || '');
  return /^\/data\/(inv\/manifest\.json|inventory_meta\.json)$/.test(p) || p === '/' || /^\/[\w-]+\.html$/.test(p) ? 30 : 300;
}

/** Only the utm_* pairs of a URL's query, as sent (''), so a redirect from
 * an iPhone "Open the app" link keeps the page button's source, medium and
 * campaign (seo/assistant-ref-2). At most 5 pairs of 100 characters each.
 * Pure (tested). */
export function utmQuery(url) {
  return String(url.search || '').replace(/^\?/, '').split('&')
    .filter((kv) => /^utm_[a-z]{1,12}=[^&]{0,100}$/.test(kv)).slice(0, 5).join('&');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/ent/')) return handleEntitlements(req, env, url);
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (url.pathname === '/.well-known/apple-app-site-association' || url.pathname === '/apple-app-site-association') return wellKnown(AASA);
      if (url.pathname === '/.well-known/assetlinks.json') return wellKnown(ASSET_LINKS);
      if (url.pathname === '/geo') return geoResponse(req);
      // App-button landings. Reached only when the app did NOT claim the
      // link (not installed, or an older build): send the visitor on to the
      // web app (car links) or their store (the header button).
      // yardscout.io/app — the link to say out loud (2026-11-02: people who
      // searched the store by name sometimes landed on another app). Phones
      // go straight to their store; everything else to the site.
      if (/^\/(app|get)\/?$/i.test(url.pathname)) {
        const ua = req.headers.get('user-agent') || '';
        // Campaign tags survive: the site keeps the query string, Play gets
        // it as the install referrer (Apple has no equivalent).
        const q = url.search.replace(/^\?/, '');
        const to = /iPhone|iPad|iPod/.test(ua) ? IOS_URL
          : /Android/.test(ua) ? PLAY_URL + (q ? '&referrer=' + encodeURIComponent(q) : '')
          : 'https://yardscout.io/' + (q ? '?' + q : '');
        return Response.redirect(to, 302);
      }
      if (url.pathname === '/open' || url.pathname === '/open/') {
        const ua = req.headers.get('user-agent') || '';
        // The page button's utm_* tags survive (2026-12-17) like /app's: the
        // site gets them, Play gets them as the install referrer. Apple's
        // store link has no place for them.
        const q = utmQuery(url);
        const to = /iPhone|iPad|iPod|Macintosh/.test(ua) && url.searchParams.get('app') === '1' ? IOS_URL
          : /Android/.test(ua) ? PLAY_URL + (q ? '&referrer=' + encodeURIComponent(q) : '') : 'https://yardscout.io/' + (q ? '?' + q : '');
        return Response.redirect(to, 302);
      }
      if (url.searchParams.get('app') === '1') {
        const cm = url.pathname.match(/^\/car\/([^/]+)\/?$/);
        if (cm) { const q = utmQuery(url); return Response.redirect('https://yardscout.io/' + (q ? '?' + q : '') + '#car=' + cm[1], 302); }
      }
      const page = renderedRoute(url.pathname);
      if (page) {
        // One indexable host: the rendered pages answer on the apex only.
        // This sits AFTER /open and ?app=1 above on purpose. iPhone "Open
        // the app" buttons point at www.yardscout.io (iOS only hands a link
        // to the app across domains), and those two landings must keep
        // answering on www with their own redirects.
        if (url.hostname === 'www.yardscout.io') {
          url.hostname = 'yardscout.io';
          return Response.redirect(url.toString(), 301);
        }
        return page();
      }
    }
    const mirror = MIRRORS[url.pathname];
    if (mirror) {
      if (req.method !== 'GET') return new Response('GET only', { status: 405 });
      const r = await fetch(mirror, {
        headers: {
          'user-agent': MIRROR_UA,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
          'cache-control': 'no-cache',
          referer: 'https://indyupullit.com/',
        },
        cf: { cacheTtl: 3600, cacheEverything: true },
      });
      const h = new Headers({ 'content-type': 'text/html; charset=utf-8' });
      h.set('access-control-allow-origin', '*');
      return new Response(r.body, { status: r.status, headers: h });
    }
    // Normalize www → apex.
    if (url.hostname === 'www.yardscout.io') {
      url.hostname = 'yardscout.io';
      return Response.redirect(url.toString(), 301);
    }
    const upstream = UPSTREAM + url.pathname + url.search;
    const r = await fetch(upstream, {
      method: req.method,
      headers: { accept: req.headers.get('accept') || '*/*' },
      cf: { cacheTtl: edgeCacheTtl(url.pathname), cacheEverything: true },
    });
    const h = new Headers(r.headers);
    h.set('access-control-allow-origin', '*');
    // App-shell files must revalidate on every load. Without this, the zone's
    // 4-hour browser TTL (max-age=14400) meant a deploy could be invisible to
    // returning visitors for hours (owner-reported: new Alerts-tab feature
    // missing on a browser that had the site cached). ETags pass through from
    // GitHub Pages, so revalidation is a cheap 304 — and the edge cache above
    // (cacheTtl 300) still shields the origin. The big /data/ inventory files
    // keep their long cache deliberately: the app refreshes those itself
    // (cache-first + background revalidate in its jh-data store).
    const p = url.pathname;
    if (!p.startsWith('/data/') && (p === '/' || /\.(html|js|css|webmanifest)$/.test(p))) {
      h.set('cache-control', 'no-cache');
    }
    return new Response(r.body, { status: r.status, headers: h });
  },
};
