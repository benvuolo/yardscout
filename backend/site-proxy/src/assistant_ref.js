/* Tagging the clicks that come from an assistant's answer (seo/assistant-pages,
 * 2026-12-17, ops/seo.md "ChatGPT reads us far more than it sends us").
 *
 * The rendered pages' buttons into the app carry utm_source=page (share.js
 * appHref). When the visitor reached the page from chatgpt.com (the
 * browser's document.referrer, nothing else: never the user agent), one
 * small inline script turns that into utm_source=chatgpt before anyone can
 * tap (also when the page's own URL says utm_source=chatgpt.com, the tag
 * ChatGPT puts on its links: its phone app sends no referrer), so the app's first-visit attribution (docs/app.js ATTRIB) and the
 * weekly scorecard count the visit as ChatGPT's. utm_medium and
 * utm_campaign stay the page's own.
 *
 * Why in the browser, not in the Worker: the pages are cached
 * (cache-control public), so a page rendered for one visitor's Referer
 * could be served to the next. The HTML every crawler and every assistant
 * fetches is the same for all.
 *
 * An explicit ?s=<word> on a /landed page (landed_count.js) wins: that
 * script rewrites the same buttons to its own word, and this one then
 * leaves them alone.
 *
 * assistantSource is self-contained (no outside names): the page script is
 * built from its own source text, so the browser and the tests run the
 * same code. */

/** 'chatgpt' when the referrer is chatgpt.com or one of its subdomains, or
 * (2026-12-17, seo/assistant-ref-2) when the page's own URL carries
 * utm_source=chatgpt.com or utm_source=chatgpt: ChatGPT tags the links it
 * shows that way, and its phone app opens them with no referrer. Else ''. */
export function assistantSource(search, referrer) {
  var q = String(search || '');
  if (/[?&]s=[A-Za-z0-9][A-Za-z0-9-]{0,11}(&|#|$)/.test(q)) return '';
  if (/[?&]utm_source=chatgpt(\.com)?(&|#|$)/i.test(q)) return 'chatgpt';
  var host = '';
  try { host = new URL(String(referrer || '')).hostname.toLowerCase(); } catch (e) { host = ''; }
  return /(^|\.)chatgpt\.com$/.test(host) ? 'chatgpt' : '';
}

/** The inline script for every rendered page. Runs where it sits, at the end
 * of <body>: after the buttons exist and before DOMContentLoaded, when the
 * header script turns phone buttons into app links from these same hrefs. */
export function assistantRefScript() {
  // Same guard as landed_count.js: the bundler may name inner functions
  // with a helper the browser does not have.
  return `<script>(function(){try{var __name=function(f){return f;};
var s=(${assistantSource.toString()})(location.search,document.referrer);if(!s)return;
[].forEach.call(document.querySelectorAll('a[href*="utm_source=page"]'),function(a){a.setAttribute('href',a.getAttribute('href').replace('utm_source=page','utm_source='+s));});
}catch(x){}})();</script>`;
}
