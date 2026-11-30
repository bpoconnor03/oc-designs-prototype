import { generateText } from 'ai';
import { body, isDataImage, fail } from './_util.js';

// Primary model first; if it errors or runs past its time budget, fall back to a faster one.
const DEFAULTS = ['anthropic/claude-sonnet-5.5', 'google/gemini-3.5-flash'];
const BUDGET_MS = [110000, 90000, 60000];

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
  const { prompt, images = [], model, json } = body(req);
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 60000) return fail(res, 400, 'bad_prompt');
  const imgs = (Array.isArray(images) ? images : []).filter(isDataImage).slice(0, 6);
  const content = [{ type: 'text', text: prompt }, ...imgs.map(d => ({ type: 'file', mediaType: d.slice(5, d.indexOf(';')), data: d.slice(d.indexOf(',') + 1) }))];
  const models = [...new Set([typeof model === 'string' ? model : null, ...DEFAULTS].filter(Boolean))];
  let last;
  for (let n = 0; n < models.length; n++) {
    const m = models[n], t0 = Date.now();
    try {
      const r = await generateText({ model: m, messages: [{ role: 'user', content }], maxOutputTokens: 16000, ...(json && m.startsWith('google/') ? { providerOptions: { google: { responseMimeType: 'application/json' } } } : {}), abortSignal: AbortSignal.timeout(BUDGET_MS[Math.min(n, BUDGET_MS.length - 1)]) });
      console.log('ask ok', m, Date.now() - t0, 'ms');
      return res.status(200).json({ text: r.text, model: m });
    } catch (e) { last = e; console.error('ask failed', m, Date.now() - t0, 'ms', String((e && e.message) || e).slice(0, 200)); }
  }
  return fail(res, 502, 'model_error', { message: String((last && last.message) || last).slice(0, 300) });
}
