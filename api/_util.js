export function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}
export function isDataImage(s) {
  return typeof s === 'string' && /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 6_000_000;
}
export function fail(res, status, error, extra = {}) {
  res.status(status).json(Object.assign({ error }, extra));
}
