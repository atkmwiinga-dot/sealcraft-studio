// Render pipeline: Playwright captures deterministic canvas frames of the animated seal panel,
// ffmpeg encodes HD (1.5x) + lite (1x) GIFs, and full signature cards are screenshotted as 2x PNG stills.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { PANEL_CACHE, ICON_CACHE, STATIC_CACHE, TMP_DIR, FFMPEG_PATH } from './config.js';
import { getBrowser } from './browser.js';
import { sha1, semaphore } from './util.js';
import { ensureIcons } from './icons.js';
import { renderSignature, motionSpec } from '../shared/templates.js';
import { FONT_CSS } from '../shared/fonts-data.js';
import { CANVAS } from '../shared/presets.js';
import { FPS } from '../shared/motion-draw.js';

// Bounds heavy browser/ffmpeg work (concurrent renders + static captures share the pool).
const heavy = semaphore(2);

const exists = (p) => {
  try {
    return fsSync.statSync(p).size > 0;
  } catch {
    return false;
  }
};

// ---- ffmpeg discovery: env override -> PATH -> python imageio_ffmpeg wheel ----
let ffmpegCache;

export function resolveFfmpeg() {
  if (ffmpegCache !== undefined) return ffmpegCache;
  const candidates = [FFMPEG_PATH, 'ffmpeg'].filter(Boolean);
  for (const c of candidates) {
    try {
      const r = spawnSync(c, ['-version'], { stdio: 'ignore', timeout: 8000 });
      if (r.status === 0) {
        ffmpegCache = c;
        return c;
      }
    } catch { /* keep looking */ }
  }
  if (process.env.FFMPEG_NO_PYTHON !== '1') {
    for (const py of ['python', 'python3']) {
      try {
        const r = spawnSync(py, ['-c', 'import imageio_ffmpeg,sys; sys.stdout.write(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8', timeout: 20000 });
        const exe = String(r.stdout || '').trim();
        if (r.status === 0 && exe && fsSync.existsSync(exe)) {
          ffmpegCache = exe;
          return exe;
        }
      } catch { /* keep looking */ }
    }
  }
  ffmpegCache = null;
  return null;
}

function runFfmpeg(args, timeoutMs = 240000) {
  const bin = resolveFfmpeg();
  if (!bin) return Promise.reject(Object.assign(new Error('ffmpeg is not available on this server'), { code: 'ffmpeg_missing' }));
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => {
      if (err.length < 6000) err += d.toString();
    });
    const timer = setTimeout(() => {
      try { p.kill('SIGKILL'); } catch { /* ignore */ }
      reject(new Error('ffmpeg timed out'));
    }, timeoutMs);
    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${err.slice(-600)}`));
    });
  });
}

async function moveInto(tmpFile, finalFile) {
  await fs.mkdir(path.dirname(finalFile), { recursive: true });
  try {
    await fs.rename(tmpFile, finalFile);
  } catch {
    await fs.copyFile(tmpFile, finalFile);
    await fs.rm(tmpFile, { force: true }).catch(() => {});
  }
}

// ---- panel cache ----
export const PANEL_KEY_RE = /^[a-f0-9]{40}$/;

export function panelKey(spec) {
  return sha1(JSON.stringify(spec));
}

export function panelFile(key, size, variant) {
  const s = size === 'small' ? 'small' : 'big';
  const ext = variant === 'still' ? 'still.png' : variant === 'hd' ? 'hd.gif' : 'lite.gif';
  return path.join(PANEL_CACHE, `${key}-${s}-${ext}`);
}

export function panelContentType(variant) {
  return variant === 'still' ? 'image/png' : 'image/gif';
}

const gifFilter = (pre) =>
  `[0:v]${pre}split[a][b];[a]palettegen=max_colors=256:stats_mode=full:reserve_transparent=1[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle[out]`;

// Renders any missing variants for a motion spec: HD gif (1.5x), lite gif (1x), 2x still PNG.
// `baseUrl` is the local origin used to open /render/motion.html in headless Chromium.
export async function ensurePanel(spec, { baseUrl, onProgress } = {}) {
  const size = spec.size === 'small' ? 'small' : 'big';
  const key = panelKey(spec);
  const files = { hd: panelFile(key, size, 'hd'), lite: panelFile(key, size, 'lite'), still: panelFile(key, size, 'still') };
  const need = { hd: !exists(files.hd), lite: !exists(files.lite), still: !exists(files.still) };
  if (!need.hd && !need.lite && !need.still) return { key, size, cached: true };

  await heavy(async () => {
    // another request may have produced the files while we queued
    need.hd = need.hd && !exists(files.hd);
    need.lite = need.lite && !exists(files.lite);
    need.still = need.still && !exists(files.still);
    if (!need.hd && !need.lite && !need.still) return;
    if ((need.hd || need.lite) && !resolveFfmpeg()) throw Object.assign(new Error('ffmpeg is not available on this server'), { code: 'ffmpeg_missing' });

    await fs.mkdir(TMP_DIR, { recursive: true });
    const tmp = await fs.mkdtemp(path.join(TMP_DIR, `panel-${key.slice(0, 8)}-`));
    try {
      const browser = await getBrowser();
      const ctx = await browser.newContext({ viewport: { width: 420, height: 420 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      try {
        await page.goto(`${baseUrl}/render/motion.html`, { waitUntil: 'load', timeout: 30000 });
        await page.waitForFunction('window.__ready === true', null, { timeout: 15000 });
        onProgress?.({ stage: 'setup', pct: 2 });

        // 2x still (portrait showcase frame)
        if (need.still) {
          const info = await page.evaluate(([s, sc]) => window.__setup(s, sc), [spec, 2]);
          const durl = await page.evaluate((t) => window.__frame(t), info.stillT);
          await fs.writeFile(path.join(tmp, 'still.png'), Buffer.from(durl.slice(durl.indexOf(',') + 1), 'base64'));
        }

        if (need.hd || need.lite) {
          const info = await page.evaluate(([s, sc]) => window.__setup(s, sc), [spec, 1.5]);
          const n = Math.max(1, info.frames | 0);
          onProgress?.({ stage: 'frames', pct: 5, done: 0, total: n });
          for (let i = 0; i < n; i++) {
            const durl = await page.evaluate((t) => window.__frame(t), i / FPS);
            await fs.writeFile(path.join(tmp, `f-${String(i).padStart(4, '0')}.png`), Buffer.from(durl.slice(durl.indexOf(',') + 1), 'base64'));
            if (i % 4 === 0 || i === n - 1) onProgress?.({ stage: 'frames', pct: 5 + Math.round(((i + 1) / n) * 53), done: i + 1, total: n });
          }
          onProgress?.({ stage: 'encode', pct: 62 });
          const input = ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f-%04d.png')];
          const gifTail = ['-gifflags', '+offsetting+transdiff', '-loop', '0'];
          if (need.hd) await runFfmpeg([...input, '-filter_complex', gifFilter(''), '-map', '[out]', ...gifTail, path.join(tmp, 'hd.gif')]);
          onProgress?.({ stage: 'encode', pct: 82 });
          if (need.lite) {
            const pre = `scale=${spec.w}:${spec.h}:flags=lanczos,`;
            await runFfmpeg([...input, '-filter_complex', gifFilter(pre), '-map', '[out]', ...gifTail, path.join(tmp, 'lite.gif')]);
          }
          onProgress?.({ stage: 'encode', pct: 96 });
        }
      } finally {
        await ctx.close().catch(() => {});
      }

      // verify still dimensions before publishing (2x panel box)
      if (need.still) {
        const meta = await sharp(path.join(tmp, 'still.png')).metadata();
        if (meta.width !== spec.w * 2 || meta.height !== spec.h * 2) throw new Error(`still has unexpected size ${meta.width}x${meta.height}`);
      }
      if (need.still) await moveInto(path.join(tmp, 'still.png'), files.still);
      if (need.hd) await moveInto(path.join(tmp, 'hd.gif'), files.hd);
      if (need.lite) await moveInto(path.join(tmp, 'lite.gif'), files.lite);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
    }
  });

  onProgress?.({ stage: 'done', pct: 100 });
  return { key, size, cached: false };
}

// ---- static signature card PNG (2x device scale: 2456x348 / 1760x352) ----
export function staticKey(cfg, size) {
  return sha1(JSON.stringify({ v: 1, size: size === 'small' ? 'small' : 'big', cfg }));
}

export function staticFile(key, size) {
  return path.join(STATIC_CACHE, `${key}-${size === 'small' ? 'small' : 'big'}.png`);
}

export async function ensureStatic(cfg, size, { baseUrl } = {}) {
  const s = size === 'small' ? 'small' : 'big';
  const key = staticKey(cfg, s);
  const file = staticFile(key, s);
  if (exists(file)) return { key, file, cached: true };

  const { key: iconKey } = await ensureIcons(cfg, baseUrl);
  const spec = motionSpec(cfg, s);
  const pKey = panelKey(spec);
  await ensurePanel(spec, { baseUrl });

  const { W, H } = CANVAS[s];
  const html = renderSignature(cfg, {
    size: s,
    mode: 'export',
    panelSrc: `${baseUrl}/api/panel/${pKey}/${s}/still`,
    asset: (n) => `${baseUrl}/api/icon/${iconKey}/${n}.png`,
    fontCss: FONT_CSS
  });

  await heavy(async () => {
    if (exists(file)) return;
    const browser = await getBrowser();
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    try {
      await page.setContent(html, { waitUntil: 'load', timeout: 30000 });
      await page.evaluate(async () => {
        try {
          await Promise.all([
            document.fonts.load('800 27px Sora'),
            document.fonts.load('700 10px Sora'),
            document.fonts.load('600 12px Sora'),
            document.fonts.load('400 24px Sora'),
            document.fonts.load('italic 400 20px "DM Serif Display"'),
            document.fonts.load('400 30px "DM Serif Display"')
          ]);
          await document.fonts.ready;
        } catch { /* fallbacks are fine */ }
        const imgs = Array.from(document.images);
        await Promise.all(imgs.map((im) => (im.complete && im.naturalWidth ? null : new Promise((res) => { im.onload = im.onerror = res; }))));
      });
      await page.waitForTimeout(120);
      const buf = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
      const meta = await sharp(buf).metadata();
      if (meta.width !== W * 2 || meta.height !== H * 2) throw new Error(`static render has unexpected size ${meta.width}x${meta.height}`);
      const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
      await fs.writeFile(tmp, buf);
      await moveInto(tmp, file);
    } finally {
      await ctx.close().catch(() => {});
    }
  });

  return { key, file, cached: false };
}

// ---- cache housekeeping ----
export async function cacheStats() {
  const count = async (dir) => {
    try {
      return (await fs.readdir(dir)).filter((f) => !f.startsWith('.')).length;
    } catch {
      return 0;
    }
  };
  return { panels: await count(PANEL_CACHE), icons: await count(ICON_CACHE), static: await count(STATIC_CACHE) };
}
