// Geometry guard: every template × size × message renders at the exact card
// dimensions (1228×174 / 880×176) with all images loaded and nothing clipped.
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from '../scripts/chromium.mjs';
import { blankConfig, normalizeConfig } from '../shared/schema.js';
import { TEMPLATES, CANVAS } from '../shared/presets.js';
import { renderSignature } from '../shared/templates.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'test', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const TRANSPARENT_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitHealth(base, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(base + '/api/health');
      if (r.ok) return await r.json();
    } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('server did not become healthy in time');
}

async function ensureServer() {
  if (process.env.BASE_URL) return { base: process.env.BASE_URL.replace(/\/+$/, ''), stop: async () => {} };
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), AI_DISABLE_REMOTE: '1', DATA_DIR: path.join(ROOT, 'var', 'test-geometry') },
    stdio: 'ignore'
  });
  const base = `http://127.0.0.1:${port}`;
  await waitHealth(base);
  return { base, stop: async () => { child.kill(); } };
}

// Long-but-legal content: proves nothing clips at the schema limits.
function stressConfig(tplId, message) {
  const base = blankConfig(tplId);
  return normalizeConfig({
    ...base,
    template: tplId,
    message,
    text: {
      name: 'Nakambwe Chileshe-Mwansa',
      badge: 'E.O · CSR',
      role: 'Senior Taxpayer Education & Outreach Officer',
      tagline1: 'Your Tax Matters, Every Single Day',
      tagline2: 'Building a Stronger Zambia Together',
      greeting1: 'Warm Wishes for a Joyful Christmas Season',
      greeting2: '& a Happy, Healthy and Prosperous New Year',
      socialLabel: 'CONNECT WITH US',
      mobile1: '+260 977 123 456',
      mobile2: '+260 966 765 432',
      email: 'nakambwe.chileshe@zra.org.zm',
      website: 'www.zra.org.zm/taxpayer-education',
      station1: 'Kazungula Border Post, Lusaka Province',
      station2: 'Zambia Revenue Authority · Debt Management Unit'
    },
    social: { youtube: true, facebook: true, linkedin: true, x: true }
  });
}

const { base, stop } = await ensureServer();
const browser = await launch();
const context = await browser.newContext({ deviceScaleFactor: 1 });
const page = await context.newPage();

const results = [];
let failures = 0;

for (const tpl of TEMPLATES) {
  for (const message of ['tagline', 'greeting']) {
    const cfg = stressConfig(tpl.id, message);
    const iconRes = await fetch(base + '/api/icons', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ config: cfg })
    });
    if (!iconRes.ok) throw new Error(`POST /api/icons failed for ${tpl.id}: ${iconRes.status}`);
    const icons = await iconRes.json();
    for (const size of ['big', 'small']) {
      const W = CANVAS[size].W;
      const H = CANVAS[size].H;
      const html = renderSignature(cfg, {
        size,
        mode: 'export',
        panelSrc: TRANSPARENT_GIF,
        asset: (n) => `${base}/api/icon/${icons.key}/${n}.png`,
        fontCss: `@import url("${base}/fonts/fonts.css");`,
        title: `Geometry ${tpl.id} ${size}`
      });
      await page.setViewportSize({ width: W, height: H });
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const m = await page.evaluate(() => {
        const card = document.querySelector('body > table');
        const cr = card.getBoundingClientRect();
        const imgs = Array.from(document.images);
        const broken = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src'));
        const clipped = [];
        for (const td of Array.from(document.querySelectorAll('td'))) {
          if (td.querySelector('table')) continue;
          const tr = td.getBoundingClientRect();
          if (!tr.width && !tr.height) continue;
          if (tr.right > cr.right + 0.75 || tr.bottom > cr.bottom + 0.75 || tr.left < cr.left - 0.75 || tr.top < cr.top - 0.75) {
            clipped.push(`td out of card: ${td.textContent.trim().slice(0, 30)} right=${tr.right} bottom=${tr.bottom}`);
          } else if (td.scrollWidth > td.clientWidth + 1.5 && td.clientWidth > 0) {
            clipped.push(`td text overflow: "${td.textContent.trim().slice(0, 30)}" scroll=${td.scrollWidth} client=${td.clientWidth}`);
          }
        }
        return {
          cardW: Math.round(cr.width * 100) / 100,
          cardH: Math.round(cr.height * 100) / 100,
          docW: document.documentElement.scrollWidth,
          docH: document.documentElement.scrollHeight,
          images: imgs.length,
          broken,
          clipped: clipped.slice(0, 6)
        };
      });
      const problems = [];
      if (Math.abs(m.cardW - W) > 0.5) problems.push(`card width ${m.cardW} != ${W}`);
      if (Math.abs(m.cardH - H) > 0.5) problems.push(`card height ${m.cardH} != ${H}`);
      if (m.docW > W + 1) problems.push(`horizontal overflow ${m.docW} > ${W}`);
      if (m.docH > H + 1) problems.push(`vertical overflow ${m.docH} > ${H}`);
      if (m.broken.length) problems.push(`broken images: ${m.broken.join(', ')}`);
      if (m.clipped.length) problems.push(`clipped: ${m.clipped.join(' | ')}`);
      const label = `${tpl.id}/${size}/${message}`;
      results.push({ label, cardW: m.cardW, cardH: m.cardH, images: m.images, problems });
      if (problems.length) {
        failures++;
        console.error(`FAIL ${label}: ${problems.join('; ')}`);
      } else {
        console.log(`ok   ${label}  ${m.cardW}x${m.cardH}  imgs=${m.images}`);
      }
      await page.screenshot({ path: path.join(SHOTS, `geometry-${tpl.id}-${size}-${message}.png`) });
    }
  }
}

await browser.close();
await stop();
fs.writeFileSync(path.join(SHOTS, 'geometry-report.json'), JSON.stringify({ base, results }, null, 2));
console.log(failures ? `\nGEOMETRY FAILURES: ${failures} of ${results.length}` : `\nGEOMETRY OK: ${results.length} layouts exact`);
process.exit(failures ? 1 : 0);
