import { body, isDataImage, fail } from './_util.js';

const clean = s => String(s || '').replace(/<[^>]+>/g, '').slice(0, 200);

export default async function handler(req, res) {
  const key = process.env.GOOGLE_VISION_API_KEY;
  if (req.method === 'GET' && req.query && req.query.check !== undefined) {
    // Health check: confirms the key is set and Vision accepts it, using a 1x1 test image. Returns no data.
    if (!key) return res.status(200).json({ ok: false, error: 'missing_key' });
    const px = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
    try {
      const r = await fetch('https://vision.googleapis.com/v1/images:annotate?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requests: [{ image: { content: px }, features: [{ type: 'WEB_DETECTION', maxResults: 1 }] }] }) });
      const j = await r.json();
      return res.status(200).json(r.ok && !j.error ? { ok: true } : { ok: false, error: 'vision_error', message: clean(j.error && j.error.message) });
    } catch (e) { return res.status(200).json({ ok: false, error: 'vision_error' }); }
  }
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
  if (!key) return fail(res, 503, 'missing_key');
  const { image } = body(req);
  if (!isDataImage(image)) return fail(res, 400, 'bad_image');
  try {
    const r = await fetch('https://vision.googleapis.com/v1/images:annotate?key=' + encodeURIComponent(key), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requests: [{ image: { content: image.replace(/^data:[^,]+,/, '') }, features: [{ type: 'WEB_DETECTION', maxResults: 30 }] }] })
    });
    const j = await r.json();
    if (!r.ok || j.error) return fail(res, 502, 'vision_error', { message: clean(j.error && j.error.message) });
    const w = (j.responses && j.responses[0] && j.responses[0].webDetection) || {};
    return res.status(200).json({
      best: (w.bestGuessLabels || []).map(l => l.label).filter(Boolean),
      entities: (w.webEntities || []).map(e => e.description).filter(Boolean).slice(0, 10),
      pages: (w.pagesWithMatchingImages || []).map(p => ({ url: p.url, title: clean(p.pageTitle), img: ((p.fullMatchingImages || [])[0] || (p.partialMatchingImages || [])[0] || {}).url || null })).filter(p => /^https:\/\//.test(p.url || '')),
      similar: (w.visuallySimilarImages || []).map(i => i.url).filter(u => /^https:\/\//.test(u || '')).slice(0, 12)
    });
  } catch (e) {
    return fail(res, 502, 'vision_error', { message: String((e && e.message) || e).slice(0, 200) });
  }
}
