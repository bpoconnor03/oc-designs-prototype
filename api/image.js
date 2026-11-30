import { generateText } from 'ai';
import { body, isDataImage, fail } from './_util.js';

const ALLOWED = ['google/gemini-3.1-flash-image', 'google/gemini-3-pro-image', 'google/gemini-3.1-flash-lite-image'];

export default async function handler(req, res) {
  if (req.method === 'GET' && req.query && req.query.check !== undefined) {
    // Diagnostic: one small generation, returns timing and size only (costs one image).
    const t0 = Date.now();
    try {
      const r = await generateText({ model: ALLOWED[0], prompt: 'A small photo of a white ceramic vase on a wooden table, soft daylight.', providerOptions: { google: { responseModalities: ['TEXT', 'IMAGE'] } } });
      const f = (r.files || []).find(x => (x.mediaType || '').startsWith('image/'));
      return res.status(200).json({ ok: !!f, ms: Date.now() - t0, mediaType: f && f.mediaType, base64Bytes: f ? f.base64.length : 0, text: (r.text || '').slice(0, 200) });
    } catch (e) { console.error('image check failed', e); return res.status(200).json({ ok: false, ms: Date.now() - t0, message: String((e && e.message) || e).slice(0, 400) }); }
  }
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
  const { prompt, images = [], model, aspect } = body(req);
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 12000) return fail(res, 400, 'bad_prompt');
  const m = ALLOWED.includes(model) ? model : ALLOWED[0];
  const imgs = (Array.isArray(images) ? images : []).filter(isDataImage).slice(0, 6);
  const content = [...imgs.map(d => ({ type: 'file', mediaType: d.slice(5, d.indexOf(';')), data: d.slice(d.indexOf(',') + 1) })), { type: 'text', text: prompt }];
  try {
    const r = await generateText({
      model: m,
      messages: [{ role: 'user', content }],
      providerOptions: { google: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: ['3:2', '4:3', '16:9', '1:1'].includes(aspect) ? aspect : '3:2' } } }
    });
    const f = (r.files || []).find(x => (x.mediaType || '').startsWith('image/'));
    if (!f) { console.error('no_image', m, (r.text || '').slice(0, 300)); return fail(res, 502, 'no_image', { text: (r.text || '').slice(0, 300) }); }
    console.log('image ok', m, f.mediaType, f.base64.length, 'b64 bytes,', imgs.length, 'refs');
    return res.status(200).json({ image: `data:${f.mediaType};base64,${f.base64}`, model: m });
  } catch (e) {
    console.error('model_error', m, e);
    return fail(res, 502, 'model_error', { message: String((e && e.message) || e).slice(0, 300) });
  }
}
