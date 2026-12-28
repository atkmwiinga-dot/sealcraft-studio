// SealCraft Studio — Express server: API + static SPA + render/export orchestration.
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { ROOT, PORT, HOST, VERSION } from './config.js';
import { rateLimiter, sha1 } from './util.js';
import { normalizeConfig, mergeConfig, LIMITS } from '../shared/schema.js';
import { TEMPLATES, ANIMATIONS, FEATURES, FEATURE_IDS, CANVAS, getAnimation } from '../shared/presets.js';
import { motionSpec } from '../shared/templates.js';
import { ensureIcons, iconPath } from './icons.js';
import { ensurePanel, ensureStatic, panelKey, panelFile, staticFile, resolveFfmpeg, cacheStats, PANEL_KEY_RE } from './render.js';
import { buildExportZip } from './export.js';
import { design, copy, aiStatus } from './ai.js';
import { closeBrowser } from './browser.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Internal origin used for server-side Playwright loads (never depends on proxy headers).
let internalBase = '';

// ---------------------------------------------------------------------------
// Security headers
// ---------------------------------------------------------------------------
const APP_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (!req.path.startsWith('/api/') && req.path !== '/render/motion.html') res.set('Content-Security-Policy', APP_CSP);
  next();
});

app.use(express.json({ limit: '10mb' }));

// ---------------------------------------------------------------------------
// Fonts CSS (browser previews; exported signatures embed base64 fonts instead)
// ---------------------------------------------------------------------------
const FONTS_CSS = [
  "@font-face{font-family:'Sora';src:url('/fonts/sora-latin.woff2') format('woff2');font-weight:100 900;font-style:normal;font-display:swap;}",
  "@font-face{font-family:'DM Serif Display';src:url('/fonts/dm-serif-italic-latin.woff2') format('woff2');font-weight:400;font-style:italic;font-display:swap;}",
  "@font-face{font-family:'DM Serif Display';src:url('/fonts/dm-serif-latin.woff2') format('woff2');font-weight:400;font-style:normal;font-display:swap;}"
].join('\n');

app.get('/fonts/fonts.css', (req, res) => {
  res.set('Content-Type', 'text/css; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=86400');
  res.send(FONTS_CSS);
});
app.use('/fonts', express.static(path.join(ROOT, 'assets', 'fonts'), { maxAge: '7d', fallthrough: true }));
app.use('/shared', express.static(path.join(ROOT, 'shared'), { maxAge: '300', etag: true }));
app.get('/render/motion.html', (req, res) => res.sendFile(path.join(ROOT, 'render', 'motion.html')));

// ---------------------------------------------------------------------------
// Examples (Atcose flagship + festive variant), portrait attached from assets
// ---------------------------------------------------------------------------
let examplesCache = null;
function getExamples() {
  if (examplesCache) return examplesCache;
  let portrait = null;
  try {
    const b64 = fs.readFileSync(path.join(ROOT, 'assets', 'portrait-atcose.jpg')).toString('base64');
    portrait = `data:image/jpeg;base64,${b64}`;
  } catch { /* example works without the photo */ }
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'atcose.json'), 'utf8'));
  } catch { /* fall back to schema defaults */ }
  const atcose = normalizeConfig({
    ...raw,
    animation: { ...(raw.animation || {}), type: 'seal-swirl', portrait }
  });
  const festiveFeatures = {};
  const swirl = getAnimation('seal-swirl').features;
  for (const id of FEATURE_IDS) festiveFeatures[id] = swirl.includes(id) || id === 'snow' || id === 'starFlakes';
  const festive = mergeConfig(atcose, {
    template: 'aurora-crimson',
    message: 'greeting',
    animation: { type: 'seal-swirl', duration: 10, features: festiveFeatures }
  });
  examplesCache = { atcose, festive };
  return examplesCache;
}

app.get('/api/examples/:name', (req, res) => {
  const ex = getExamples();
  const name = String(req.params.name || '').toLowerCase();
  if (name === 'atcose' || name === 'flagship') return res.json({ name: 'atcose', config: ex.atcose });
  if (name === 'festive' || name === 'christmas' || name === 'crimson') return res.json({ name: 'festive', config: ex.festive });
  return res.status(404).json({ error: 'not_found', message: 'Unknown example' });
});

// ---------------------------------------------------------------------------
// Health / status
// ---------------------------------------------------------------------------
app.get('/api/health', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, version: VERSION, uptime: Math.round(process.uptime()), ffmpeg: !!resolveFfmpeg() });
});

app.get('/api/status', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  let cache = null;
  try { cache = await cacheStats(); } catch { /* optional */ }
  res.json({
    ok: true,
    version: VERSION,
    ai: aiStatus(),
    render: { ffmpeg: !!resolveFfmpeg(), engine: 'playwright-chromium', encoder: 'ffmpeg' },
    canvases: CANVAS,
    limits: { ...LIMITS, portraitBytes: LIMITS.portraitBytes, crestBytes: LIMITS.crestBytes },
    templates: TEMPLATES,
    animations: ANIMATIONS,
    features: FEATURES,
    cache
  });
});

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------
const rlIcons = rateLimiter({ windowMs: 60000, max: 240, name: 'icons' });
app.post('/api/icons', rlIcons, async (req, res, next) => {
  try {
    const cfg = normalizeConfig(req.body && req.body.config);
    const out = await ensureIcons(cfg, internalBase);
    res.set('Cache-Control', 'no-store');
    res.json({ key: out.key, names: out.names, base: `/api/icon/${out.key}/` });
  } catch (err) {
    next(err);
  }
});

app.get('/api/icon/:key/:file', (req, res) => {
  const { key, file } = req.params;
  if (!/^[a-z0-9]{6,40}$/.test(key) || !/^[a-z0-9-]{2,20}\.png$/.test(file)) return res.status(400).json({ error: 'bad_request' });
  const p = iconPath(key, file.slice(0, -4));
  if (!p) return res.status(404).json({ error: 'not_found' });
  res.set('Content-Type', 'image/png');
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(p);
});

// ---------------------------------------------------------------------------
// Panels (HD / lite GIF, 2x still) + static card PNGs
// ---------------------------------------------------------------------------
app.get('/api/panel/:key/:size/:variant', (req, res) => {
  const { key, size, variant } = req.params;
  if (!PANEL_KEY_RE.test(key) || !['big', 'small'].includes(size) || !['hd', 'lite', 'still'].includes(variant)) return res.status(400).json({ error: 'bad_request' });
  const file = panelFile(key, size, variant);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'not_found', message: 'Panel not rendered yet' });
  res.set('Content-Type', variant === 'still' ? 'image/png' : 'image/gif');
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(file);
});

app.get('/api/static/:key/:kind', (req, res) => {
  const { key, kind } = req.params;
  if (!PANEL_KEY_RE.test(key) || !['newmail', 'reply'].includes(kind)) return res.status(400).json({ error: 'bad_request' });
  const file = staticFile(key, kind === 'newmail' ? 'big' : 'small');
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'not_found', message: 'Static preview not rendered yet' });
  res.set('Content-Type', 'image/png');
  res.set('Cache-Control', 'public, max-age=3600');
  res.sendFile(file);
});

// ---------------------------------------------------------------------------
// Render jobs
// ---------------------------------------------------------------------------
const jobs = new Map();
const MAX_JOBS = 200;
const MAX_ACTIVE = 24;
const JOB_TTL = 60 * 60 * 1000;
const rlRender = rateLimiter({ windowMs: 60000, max: 16, name: 'render' });
const rlExport = rateLimiter({ windowMs: 60000, max: 12, name: 'export' });

function activeJobs() {
  let n = 0;
  for (const j of jobs.values()) if (j.status === 'queued' || j.status === 'running') n++;
  return n;
}

function pruneJobs() {
  const now = Date.now();
  for (const [id, j] of jobs) if (now - j.createdAt > JOB_TTL) jobs.delete(id);
  while (jobs.size > MAX_JOBS) {
    const oldest = jobs.keys().next().value;
    if (oldest === undefined) break;
    if (['queued', 'running'].includes(jobs.get(oldest).status)) break;
    jobs.delete(oldest);
  }
}

function jobView(job) {
  return { id: job.id, status: job.status, progress: job.progress, stage: job.stage, result: job.status === 'done' ? job.result : null, error: job.error || null, createdAt: job.createdAt };
}

function refreshProgress(job) {
  const a = job.parts.big;
  const b = job.parts.small;
  const pa = a ? a.pct || 0 : 0;
  const pb = b ? b.pct || 0 : 0;
  job.progress = Math.min(99, Math.max(job.progress, Math.round(4 + ((pa + pb) / 2) * 0.9)));
  const cur = pa >= pb ? a : b;
  if (cur && cur.stage) job.stage = cur.stage;
}

async function runJob(job) {
  const cfg = job.cfg;
  const base = internalBase;
  try {
    job.status = 'running';
    job.stage = 'icons';
    job.progress = 3;
    const icons = await ensureIcons(cfg, base);
    job.parts = {};
    const sizes = ['big', 'small'];
    const panels = {};
    await Promise.all(
      sizes.map(async (size) => {
        const spec = motionSpec(cfg, size);
        const key = panelKey(spec);
        job.parts[size] = { pct: 0, stage: 'setup' };
        await ensurePanel(spec, {
          baseUrl: base,
          onProgress: (p) => {
            job.parts[size] = { pct: p.pct || 0, stage: p.stage || 'render' };
            refreshProgress(job);
          }
        });
        panels[size] = { key, hd: `/api/panel/${key}/${size}/hd`, lite: `/api/panel/${key}/${size}/lite`, still: `/api/panel/${key}/${size}/still` };
      })
    );
    job.stage = 'static';
    job.progress = Math.max(job.progress, 94);
    const stills = {};
    await Promise.all(
      sizes.map(async (size) => {
        const st = await ensureStatic(cfg, size, { baseUrl: base });
        stills[size] = { key: st.key, url: `/api/static/${st.key}/${size === 'big' ? 'newmail' : 'reply'}` };
      })
    );
    job.result = {
      keys: { big: panels.big.key, small: panels.small.key },
      panels,
      static: stills,
      icons: { key: icons.key, base: `/api/icon/${icons.key}/`, names: icons.names },
      iconsKey: icons.key
    };
    job.status = 'done';
    job.stage = 'done';
    job.progress = 100;
  } catch (err) {
    job.status = 'failed';
    job.stage = 'failed';
    job.error = err && err.code === 'ffmpeg_missing' ? 'The GIF encoder (ffmpeg) is not available on this server.' : String((err && err.message) || err).slice(0, 300);
    job.progress = 100;
    console.error('[render] job failed:', job.error);
  }
}

app.post('/api/render', rlRender, (req, res) => {
  const cfg = normalizeConfig(req.body && req.body.config);
  pruneJobs();
  if (activeJobs() >= MAX_ACTIVE) return res.status(429).json({ error: 'busy', message: 'The renderer is busy right now. Please try again in a moment.' });
  const existingDone = [...jobs.values()].find((j) => j.status === 'done' && j.cfgHash === sha1(JSON.stringify(cfg)));
  if (existingDone) {
    // same design already rendered recently: hand back the finished job
    return res.json({ jobId: existingDone.id, cached: true, status: 'done', result: existingDone.result });
  }
  const id = crypto.randomBytes(12).toString('hex');
  const job = { id, status: 'queued', progress: 0, stage: 'queued', cfg, cfgHash: sha1(JSON.stringify(cfg)), result: null, error: null, createdAt: Date.now(), parts: null };
  jobs.set(id, job);
  res.status(202).json({ jobId: id, status: 'queued' });
  setImmediate(() => runJob(job));
});

app.get('/api/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'job_not_found', message: 'Render job not found or expired.' });
  res.set('Cache-Control', 'no-store');
  res.json(jobView(job));
});

// ---------------------------------------------------------------------------
// Export (zip package)
// ---------------------------------------------------------------------------
async function sendExport(req, res, next) {
  try {
    const job = jobs.get(req.params.id || req.body.jobId);
    if (!job) return res.status(404).json({ error: 'job_not_found', message: 'Render job not found or expired. Please render again.' });
    if (job.status === 'failed') return res.status(422).json({ error: 'render_failed', message: job.error || 'Render failed.' });
    if (job.status !== 'done') return res.status(409).json({ error: 'need_render', message: 'The signature is still rendering. Please wait for the render to finish.' });
    const out = await buildExportZip(job.cfg, { baseUrl: internalBase });
    res.set('Content-Type', 'application/zip');
    // Chromium turns any fetch/XHR response with `Content-Disposition: attachment` into a
    // browser download (fetch then sees 204 + empty body), so the header is only sent on the
    // direct GET route; the studio UI reads the filename from X-Export-Filename instead.
    if (req.method === 'GET') res.set('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.set('X-Export-Filename', out.filename);
    res.set('Content-Length', String(out.buffer.length));
    res.set('X-Export-Files', String(out.entries.length));
    res.set('Cache-Control', 'no-store');
    res.end(out.buffer);
  } catch (err) {
    next(err);
  }
}
app.post('/api/export', rlExport, sendExport);
app.get('/api/export/:id', rlExport, sendExport);

// ---------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------
const rlAi = rateLimiter({ windowMs: 60000, max: 24, name: 'ai' });

app.post('/api/ai/design', rlAi, async (req, res, next) => {
  try {
    const prompt = String((req.body && req.body.prompt) || '').trim().slice(0, 1500);
    if (!prompt) return res.status(400).json({ error: 'empty_prompt', message: 'Describe what you would like the signature to look like.' });
    const cfg = normalizeConfig(req.body && req.body.config);
    const out = await design(cfg, prompt);
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (err) {
    next(err);
  }
});

app.post('/api/ai/copy', rlAi, async (req, res, next) => {
  try {
    const b = req.body || {};
    const cfg = normalizeConfig(b.config);
    const out = await copy(cfg, { kind: b.kind === 'greeting' || b.mode === 'greeting' ? 'greeting' : 'tagline', tone: b.tone, prompt: b.prompt });
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Static SPA
// ---------------------------------------------------------------------------
app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'], maxAge: '300', etag: true }));

app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', message: 'Unknown API endpoint' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large', message: 'The design payload is too large. Use smaller images.' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json', message: 'Invalid JSON body.' });
  console.error('[error]', err && err.message ? err.message : err);
  if (res.headersSent) return res.end();
  res.status(500).json({ error: 'server_error', message: 'Something went wrong on the server. Please try again.' });
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
const server = app.listen(PORT, HOST, () => {
  const addr = server.address();
  const port = addr && typeof addr === 'object' ? addr.port : PORT;
  internalBase = `http://127.0.0.1:${port}`;
  console.log(`SealCraft Studio v${VERSION} listening on http://${HOST}:${port}`);
  // warm up encoder discovery in the background (python fallback can take a second)
  setTimeout(() => {
    const f = resolveFfmpeg();
    if (!f) console.warn('[render] ffmpeg not found — GIF rendering will be unavailable');
  }, 50);
});

const cleanup = setInterval(pruneJobs, 10 * 60 * 1000);
cleanup.unref();

let closing = false;
async function shutdown(sig) {
  if (closing) return;
  closing = true;
  console.log(`[server] ${sig} received, shutting down`);
  clearInterval(cleanup);
  server.close(() => {});
  await closeBrowser();
  setTimeout(() => process.exit(0), 150).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export { app, server };
