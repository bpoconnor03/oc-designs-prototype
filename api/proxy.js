import { body, fail } from './_util.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
  const { url } = body(req);
  let u;
  try { u = new URL(url); } catch { return fail(res, 400, 'bad_url'); }
  if (u.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(u.hostname)) return fail(res, 400, 'bad_url');
  try {
    const r = await fetch(u.href, { headers: { 'user-agent': 'Mozilla/5.0 HomeDesignStudio' }, redirect: 'follow' });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\/(jpeg|png|webp)/.test(type)) return fail(res, 415, 'not_image');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 4_000_000) return fail(res, 413, 'too_large');
    return res.status(200).json({ image: `data:${type.split(';')[0]};base64,${buf.toString('base64')}` });
  } catch (e) {
    return fail(res, 502, 'fetch_error');
  }
}
