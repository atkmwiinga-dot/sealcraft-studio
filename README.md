# SealCraft Studio

**AI animated email signature designer.** Design a hybrid signature — an animated GIF seal panel next to an Outlook-safe live HTML card — edit every word, pick one of 8 templates, swap between 4 animation engines, toggle 16 animation layers, upload a portrait or crest, let the built-in AI (or Claude) design it from a sentence, then render and download the complete signature package as a ZIP.

Every design edits **content** (name, badge, role, tagline/greeting, phones, email, website, station, socials, crest text) and **animation** (engine, ring text, phrases, monogram, loop length 6–14 s, accent colour, portrait, per-engine feature toggles) without touching code.

**Live app:** https://sealcraft-studio-production.up.railway.app · **Source:** https://github.com/atkmwiinga-dot/sealcraft-studio

![SealCraft Studio editor — templates, live engines and live preview](docs/screenshot-editor.jpg)
![SealCraft Studio rendered output — HD animated seals, 2× static cards and the downloadable ZIP package](docs/screenshot-rendered.jpg)

## Features

| Area | What you get |
| --- | --- |
| Templates (8) | Aurora Seal (flagship), Aurora Crimson (festive), Aurora Emerald, Aurora Graphite, Horizon Cobalt, Horizon Sunset, Editorial Noir, Minimal Slate — each sets palette, card layout, crest style, message style and a default engine |
| Animation engines (4) | **Seal Swirl**, **Flip Coin**, **Orbit Pulse**, **Kinetic Type** — each with an animated live preview on its card |
| Features (16, toggleable) | `ringText`, `rim`, `aurora`, `ribbons`, `dust`, `glint`, `snow`, `starFlakes`, `orbitDots`, `sparkle`, `pulse`, `orbiters`, `sweep`, `grid`, `bars`, `particles` |
| Sizes | **New Mail** 1228×174 px, **Reply** 880×176 px (both shown as live canvas previews) |
| AI | "Design with AI" (prompt → template/engine/text/animation patch) and a copywriter for taglines & seasonal greetings (6 tones) — uses Anthropic Claude / any OpenAI-compatible LLM via env vars, falls back to a deterministic built-in engine |
| Live preview | Real `<canvas>` animation inside the preview iframe using the same `shared/motion-draw.js` the server renders with — what you see is what is rendered |
| Server render | Deterministic frame capture in headless Chromium → ffmpeg encodes **HD GIF (1.5×)**, **lite GIF (1×)** and a **2× still PNG** per size, plus **static 2× PNG cards** (2456×348 / 1760×352) |
| Export ZIP | `outlook/` (New + Reply `.htm` + `_files`), `outlook/HD-optional/`, `hosted/` (with `{{ASSET_BASE_URL}}` + `asset-urls.txt`), `email-assets/` (flat HD/lite GIFs, stills, icons), `static/` PNGs, `Install-<name>-Signatures.bat`, `README.txt`, re-importable `signature.json` |
| Design portability | Save / import `signature.json`, share links (`#d=…`), automatic localStorage autosave |

## Quick start

Requirements: **Node 20+**, **ffmpeg** (on `PATH`, or via `pip install imageio_ffmpeg`), and a Chromium-family browser (Playwright Chromium or a locally installed Chrome/Edge — the server auto-detects `C:/Program Files/Google/Chrome/...` and Edge).

```bash
npm install
npm start            # http://localhost:8080
```

First run with no system browser: `npx playwright install chromium`.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | HTTP port (Railway injects this) |
| `HOST` | `0.0.0.0` | Bind address |
| `DATA_DIR` | `./var` | Cache + temp directory (panels, icons, static PNGs) |
| `ANTHROPIC_API_KEY` | — | Enables Anthropic Claude for AI design & copywriter |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-5` | Claude model id |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | — | Any OpenAI-compatible chat-completions endpoint |
| `AI_DISABLE_REMOTE` | — | `1` = never call remote LLMs (built-in engine only; used by tests/offline) |
| `FFMPEG_PATH` | `ffmpeg` | Explicit ffmpeg binary (skips discovery) |
| `FFMPEG_NO_PYTHON` | — | `1` = do not probe python `imageio_ffmpeg` |
| `CHROME_PATH` | auto | Explicit Chromium/Chrome/Edge executable |

## How it works

```
shared/            imported by BOTH the browser and the server (single source of truth)
  schema.js        config normalisation, limits, URL/colour/data-URL sanitising
  presets.js       templates, engines, features, canvas geometry
  templates.js     renderSignature() → the signature HTML (live canvas or export <img>), icon list, motion spec
  motion-draw.js   canvas drawing engine for the animated seal panel (FPS 12.5)
server/
  index.js         Express API + static SPA + render-job queue
  render.js        Playwright frame capture → ffmpeg palettegen/paletteuse GIFs + sharp-verified stills
  icons.js         PNG icon sheet generator (hash-keyed cache)
  export.js        JSZip package builder (Outlook / hosted / email-assets / static / README / .bat)
  ai.js            design + copy assistants (Anthropic → custom LLM → free gateway → built-in)
public/            index.html + app.css + app.js (no bundler, native ES modules)
render/motion.html headless page used by the renderer (window.__setup / window.__frame)
```

**Live preview** embeds the real drawing engine: the preview iframe's inline module imports `/shared/motion-draw.js`, loads the portrait, and runs the same `createMotion(spec).draw(ctx, t)` loop the renderer samples at `FPS = 12.5`.

**Render pipeline**: `POST /api/render` queues a job; for each size the server opens `render/motion.html`, captures every frame as PNG, encodes `hd.gif` (1.5×) and `lite.gif` (1×) with a generated palette, captures a 2× still at the showcase moment, then screenshots the static HTML card at 2× device scale. Results are cached by content hash.

### API

| Method & path | Purpose |
| --- | --- |
| `GET /api/health` | `{ ok, version, uptime, ffmpeg }` |
| `GET /api/status` | AI providers, ffmpeg, canvases, limits, templates, engines, features, cache stats |
| `GET /api/examples/:name` | `atcose` (flagship) / `festive` example configs |
| `POST /api/icons` | `{config}` → `{key, names, base}` (PNG icons, cached) |
| `GET /api/icon/:key/:file.png` | icon PNG |
| `GET /api/panel/:key/:size/:variant` | `hd` GIF, `lite` GIF, `still` PNG |
| `GET /api/static/:key/:kind` | static card PNG (`newmail` / `reply`) |
| `POST /api/render` | `{config}` → `202 {jobId, status}` or `200 {cached:true, result}` |
| `GET /api/jobs/:id` | `{status, progress, stage, result, error}` |
| `POST /api/export` / `GET /api/export/:id` | ZIP package for a finished job |
| `POST /api/ai/design` | `{config, prompt}` → `{config, patch, explanation, provider, model}` |
| `POST /api/ai/copy` | `{config, kind:'tagline'|'greeting', tone, prompt}` → `{options:[{line1,line2}×4]}` |

## Tests

```bash
npm test               # unit tests (node --test, forces the built-in AI engine)
BASE_URL=http://127.0.0.1:8091 npm run geometry   # all 8 templates × 2 sizes exact geometry & no overflow
BASE_URL=http://127.0.0.1:8091 npm run e2e        # full browser flow: edit → AI → render → download ZIP → verify assets
```

Both browser suites launch a local Chrome/Edge/Chromium automatically; without `BASE_URL` they start their own server on a free port. Screenshots land in `test/shots/`.

## Deploy

### Docker

```bash
docker build -t sealcraft-studio .
docker run -p 8080:8080 -e ANTHROPIC_API_KEY=... sealcraft-studio
```

The image is `node:22-bookworm-slim` + `ffmpeg` + Playwright Chromium.

### Railway

`railway.json` pins the Dockerfile builder and the `/api/health` healthcheck.

```bash
railway init          # inside this folder
railway up            # builds the Dockerfile and deploys
railway domain        # generate a public URL
railway variables --set NODE_ENV=production --set ANTHROPIC_API_KEY=...   # optional AI key
```

Without any AI key the app still works: AI requests use the built-in deterministic engine (set `AI_DISABLE_REMOTE=1` to also skip the free gateway). Set `DATA_DIR=/data` with a Railway volume to persist the render cache across deploys.

## Notes

- The animated panel is a GIF (renderer-side, deterministic); everything to the right of the panel is live HTML/text that stays crisp at any zoom or DPI.
- Phone numbers starting with `0` become `tel:` links with the country code (default 260, editable in Brand & links).
- Uploaded images are resized client-side (portrait → 720 px square JPEG; crest → 420 px PNG/JPEG) and validated against the size limits in `shared/schema.js`.
- Rate limits: icons 240/min, render 16/min, export 12/min, AI 24/min per IP.
