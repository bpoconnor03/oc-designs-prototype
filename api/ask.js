import { generateText } from 'ai';
import { body, isDataImage, fail } from './_util.js';

const DEFAULTS = ['anthropic/claude-sonnet-5.5', 'google/gemini-3.5-flash'];

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
  const { prompt, images = [], model } = body(req);
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 60000) return fail(res, 400, 'bad_prompt');
  const imgs = (Array.isArray(images) ? images : []).filter(isDataImage).slice(0, 6);
  const content = [{ type: 'text', text: prompt }, ...imgs.map(image => ({ type: 'image', image }))];
  const models = [typeof model === 'string' ? model : null, ...DEFAULTS].filter(Boolean);
  let last;
  for (const m of [...new Set(models)]) {
    try {
      const r = await generateText({ model: m, messages: [{ role: 'user', content }], maxOutputTokens: 8000 });
      return res.status(200).json({ text: r.text, model: m });
    } catch (e) { last = e; }
  }
  return fail(res, 502, 'model_error', { message: String((last && last.message) || last).slice(0, 300) });
}
