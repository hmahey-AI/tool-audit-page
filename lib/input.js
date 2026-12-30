// Reads results saved from Apify or DataForSEO, and prints the exact inputs to use with each.
import { readFileSync } from 'node:fs';
import { measureToolPage } from './measure.js';

const flat = x => Array.isArray(x) ? '[' + x.map(flat) + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => k + ':' + flat(x[k])) + '}' : String(x);
export function checksum(facts) { const rest = Object.fromEntries(Object.entries(facts).filter(([k]) => k !== 'sum' && k[0] !== '#')); let n = 7; for (const c of flat(rest)) n = (n * 31 + c.codePointAt(0)) % 1000000007; return n; }

const walk = (x, hit) => { if (!x || typeof x !== 'object') return undefined; if (hit(x)) return x; for (const v of Object.values(x)) { const r = walk(v, hit); if (r) return r; } };
export function readFacts(raw) {
  const f = walk(raw, x => Array.isArray(x.fields) && Array.isArray(x.heads) && x.url);
  if (!f) throw new Error('No page measurements in that file. Run the page check again.');
  if (f.v !== 2 || f.sum !== checksum(f)) throw new Error('The page measurements were changed or cut short while being saved. Copy the full result into the file again, exactly as it came.');
  return f;
}
// Accepts [{ pos, title, url }], Apify pages of organicResults, or a DataForSEO response.
const term = x => x.searchQuery?.term || x['searchQuery.term'], pageOf = x => x.searchQuery?.page || x['searchQuery.page'] || 1;
export function readSerp(raw, site = false) {
  const out = [], add = (pos, title, url) => { if (/^https?:/.test(url || '')) out.push({ pos: +pos || 0, title: String(title || ''), url }); };
  const pages = [].concat(raw).filter(x => x && Array.isArray(x.organicResults) && (!term(x) || /^site:/.test(term(x)) === site));
  if (pages.length) {
    pages.sort((a, b) => pageOf(a) - pageOf(b));
    for (const p of pages) for (const r of p.organicResults) add(out.length + 1, r.title, r.url);
  } else {
    const items = Array.isArray(raw) ? raw : walk(raw, x => Array.isArray(x.items))?.items;
    if (!items || [].concat(raw).some(x => x?.organicResults)) throw new Error('No Google results in that file. Run the search again.');
    items.filter(i => !i.type || i.type === 'organic').forEach((r, i) => add(r.pos || r.rank_group || r.position || i + 1, r.title, r.url));
  }
  return out;
}
export const load = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch (e) { throw new Error(`Could not read ${f}: ${e.message}`); } };

export function siteQuery(url) { const u = new URL(url); return 'site:' + u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, ''); }
export function countryCode(name) {
  if (/^[a-z]{2}$/i.test(name)) return name.toLowerCase();
  const names = new Intl.DisplayNames(['en'], { type: 'region' }), want = name.trim().toLowerCase();
  const alias = { uk: 'gb', usa: 'us', america: 'us', uae: 'ae' }[want]; if (alias) return alias;
  for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const c = String.fromCharCode(a, b); if (names.of(c).toLowerCase() === want) return c.toLowerCase(); }
  throw new Error(`Country not recognised: ${name}. Try a name such as India or United States.`);
}
export function inputs(url, query, country, language) {
  const cc = countryCode(country), full = new Intl.DisplayNames(['en'], { type: 'region' }).of(cc.toUpperCase()), site = siteQuery(url);
  const raw = 'https://raw.githubusercontent.com/hmahey-AI/tool-audit-page/main/lib/measure.js';
  return {
    apify: {
      search: { actor: 'apify/google-search-scraper', input: { queries: `${query}\n${site}`, maxPagesPerQuery: 2, countryCode: cc, languageCode: language, saveHtmlToKeyValueStore: false } },
      page: { actor: 'apify/playwright-scraper', callOptions: { memory: 2048, timeout: 180 }, input: { startUrls: [{ url }], linkSelector: '', maxPagesPerCrawl: 1, maxRequestRetries: 1, waitUntil: 'load', proxyConfiguration: { useApifyProxy: true },
        pageFunction: `async function pageFunction({page}){const s=await(await fetch('${raw}')).text();await page.setViewportSize({width:1366,height:768});await page.waitForTimeout(3000);return page.evaluate('('+s.slice(s.indexOf('function measureToolPage'))+')(1366,768)');}` } }
    },
    dataforseo: {
      search: { endpoint: '/v3/serp/google/organic/live/advanced', body: [{ keyword: query, location_name: full, language_code: language, device: 'desktop', depth: 20 }] },
      indexed: { endpoint: '/v3/serp/google/organic/live/advanced', body: [{ keyword: site, location_name: full, language_code: language, device: 'desktop', depth: 10 }] },
      page: { endpoint: '/v3/on_page/instant_pages', body: [{ url, enable_browser_rendering: true, browser_screen_width: 1366, browser_screen_height: 768, custom_js: `(${measureToolPage.toString().replace(/^\s*\/\/.*$/gm, '').replace(/\n\s*/g, '\n')})(1366, 768);` }] }
    }
  };
}
