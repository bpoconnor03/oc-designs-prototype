import { generateText, gateway } from 'ai';
import { body, fail } from './_util.js';

// Live product search on retailer sites (Exa search through Vercel AI Gateway).
// Returns product pages with their main image, title, retailer domain and a price when the page shows one.

const clean = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 160);
const DOMAIN_RE = /^[a-z0-9.-]+\.[a-z]{2,}$/i;
const SKIP = /\/(search|s|c|cat|category|categories|collections?|shop|browse|stores?|blog|ideas|inspiration)(\/|\?|$)|[?&](q|query|search)=/i;

function priceFrom(text) {
  const m = String(text || '').match(/\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+(?:\.\d{2})?)/);
  if (!m) return null;
  const v = Number(m[1].replace(/,/g, ''));
  return v >= 3 && v <= 50000 ? v : null;
}

async function ogImage(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 3500);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', accept: 'text/html' } });
    if (!r.ok) return {};
    const html = (await r.text()).slice(0, 400000);
    const meta = p => { const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']+)`, 'i')) || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${p}["']`, 'i')); return m ? m[1] : null; };
    const img = meta('og:image') || meta('twitter:image');
    const price = Number(meta('product:price:amount') || meta('og:price:amount') || (html.match(/"price"\s*:\s*"?(\d+(?:\.\d{1,2})?)/) || [])[1]) || null;
    return { img: img ? new URL(img, url).href : null, price };
  } catch { return {}; } finally { clearTimeout(t); }
}

async function search(query, domains, n) {
  const r = await generateText({
    model: 'google/gemini-3.5-flash-lite',
    prompt: `Call the search tool once with exactly this query and nothing else: ${query}`,
    tools: { exa: gateway.tools.exaSearch({ numResults: Math.min(Math.max(n, 4), 25), type: 'auto', ...(domains.length ? { includeDomains: domains } : {}), contents: { text: { maxCharacters: 500 } } }) },
    toolChoice: { type: 'tool', toolName: 'exa' }
  });
  const out = [];
  const take = o => { const rs = o && (o.results || (o.output && o.output.results)); if (Array.isArray(rs)) rs.forEach(x => out.push(x)); };
  (r.steps || []).forEach(s => (s.toolResults || []).forEach(t => take(t.output || t.result)));
  (r.toolResults || []).forEach(t => take(t.output || t.result));
  (r.content || []).forEach(c => { if (c.type === 'tool-result') take(c.output || c.result); });
  const seen = new Set();
  return out.filter(x => x && /^https:\/\//.test(x.url || '') && !seen.has(x.url) && seen.add(x.url));
}

export default async function handler(req, res) {
  const check = req.method === 'GET' && req.query && req.query.check !== undefined;
  if (req.method !== 'POST' && !check) return fail(res, 405, 'method_not_allowed');
  const b = check ? { query: String(req.query.q || 'walnut table lamp'), domains: ['cb2.com', 'westelm.com', 'crateandbarrel.com'], n: 6 } : body(req);
  const query = clean(b.query);
  if (!query) return fail(res, 400, 'bad_query');
  const domains = (Array.isArray(b.domains) ? b.domains : []).map(String).filter(d => DOMAIN_RE.test(d)).slice(0, 20);
  const exclude = (Array.isArray(b.exclude) ? b.exclude : []).map(x => String(x).toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean);
  const n = Math.min(Math.max(Number(b.n) || 10, 1), 20);
  try {
    let rows = await search(query, domains, n + 4);
    rows = rows.filter(x => { const u = x.url.toLowerCase(); return !SKIP.test(new URL(x.url).pathname + new URL(x.url).search) && !exclude.some(e => new URL(u).hostname.replace(/[^a-z]/g, '').includes(e)); }).slice(0, n);
    const items = await Promise.all(rows.map(async x => {
      let img = x.image || (x.extras && x.extras.imageLinks && x.extras.imageLinks[0]) || null;
      let price = priceFrom((x.highlights || []).join(' ') + ' ' + (x.text || ''));
      if (!img || price == null) { const og = await ogImage(x.url); img = img || og.img || null; if (price == null && og.price) price = og.price; }
      return { url: x.url, title: clean(String(x.title || '').split(/\s+\|\s+/)[0].replace(/\s*\+\s*Reviews\s*$/i, '')), img: img && /^https?:\/\//.test(img) ? img.replace(/^http:/, 'https:') : null, price, domain: new URL(x.url).hostname.replace(/^www\d?\./, '') };
    }));
    const list = items.filter(x => x.img);
    if (check) return res.status(200).json({ ok: true, count: list.length, sample: list.slice(0, 3).map(x => ({ title: x.title, domain: x.domain, price: x.price, hasImg: !!x.img })) });
    return res.status(200).json({ items: list, query });
  } catch (e) {
    console.error('products error', e);
    return check ? res.status(200).json({ ok: false, message: String((e && e.message) || e).slice(0, 400) }) : fail(res, 502, 'search_error', { message: String((e && e.message) || e).slice(0, 300) });
  }
}
