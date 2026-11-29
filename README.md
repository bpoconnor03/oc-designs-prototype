# Home Design Studio (MVP)

Static front end (`index.html`) plus Vercel Functions in `api/`.

- `api/ask.js`: Claude (falls back to Gemini) through Vercel AI Gateway, for vision, briefs, designs and bounding boxes
- `api/image.js`: Nano Banana 2 / Nano Banana Pro image generation and editing through AI Gateway
- `api/search.js`: Google Cloud Vision Web Detection (reverse image search). Needs `GOOGLE_VISION_API_KEY`
- `api/proxy.js`: fetches a product image by https URL so it can be used as a render reference

AI Gateway auth uses the deployment's Vercel OIDC token; no AI key is stored in the code.
