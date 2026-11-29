import { generateText } from 'ai';
import { body, isDataImage, fail } from './_util.js';

const ALLOWED = ['google/gemini-3.1-flash-image', 'google/gemini-3-pro-image', 'google/gemini-3.1-flash-lite-image'];

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
  const { prompt, images = [], model, aspect } = body(req);
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 12000) return fail(res, 400, 'bad_prompt');
  const m = ALLOWED.includes(model) ? model : ALLOWED[0];
  const imgs = (Array.isArray(images) ? images : []).filter(isDataImage).slice(0, 6);
  const content = [...imgs.map(image => ({ type: 'image', image })), { type: 'text', text: prompt }];
  try {
    const r = await generateText({
      model: m,
      messages: [{ role: 'user', content }],
      providerOptions: { google: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: ['3:2', '4:3', '16:9', '1:1'].includes(aspect) ? aspect : '3:2' } } }
    });
    const f = (r.files || []).find(x => (x.mediaType || '').startsWith('image/'));
    if (!f) return fail(res, 502, 'no_image', { text: (r.text || '').slice(0, 300) });
    return res.status(200).json({ image: `data:${f.mediaType};base64,${f.base64}`, model: m });
  } catch (e) {
    return fail(res, 502, 'model_error', { message: String((e && e.message) || e).slice(0, 300) });
  }
}
