// Quick smoke probe of the SPA in headless Chromium. Usage: node scripts/probe-app.mjs [baseUrl] [outPng]
import { launch } from './chromium.mjs';
const base = process.argv[2] || 'http://127.0.0.1:8091';
const out = process.argv[3] || 'var/tmp/app-probe.png';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[reqfail] ${r.url()} ${r.failure()?.errorText}`));
page.on('response', (r) => { if (r.status() >= 400) logs.push(`[http ${r.status()}] ${r.url()}`); });
await page.goto(base + '/', { waitUntil: 'load' });
await page.waitForTimeout(2500);
const info = await page.evaluate(() => {
  const ifr = document.getElementById('preview');
  const doc = ifr.contentDocument;
  const cv = doc && doc.getElementById('sc-panel');
  const ctx = cv ? cv.getContext('2d') : null;
  let sum = null;
  if (ctx) { const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 0; i < d.length; i += 4001) s += d[i]; sum = s; }
  const imgs = doc ? Array.from(doc.images).map((im) => ({ src: im.getAttribute('src')?.slice(0, 60), ok: im.complete && im.naturalWidth > 0 })) : [];
  return {
    title: document.title,
    srcdocLen: (ifr.getAttribute('srcdoc') || '').length,
    hasCanvas: !!cv, cw: cv && cv.width, ch: cv && cv.height, pixelSum: sum,
    imgs,
    activeTpl: document.querySelector('.tpl-card.active')?.dataset.id,
    activeEng: document.querySelector('.eng-card.active')?.dataset.id,
    featCount: document.querySelectorAll('#feat-list .feat').length,
    aiChip: document.getElementById('ai-chip-text')?.textContent,
    tplCurrent: document.getElementById('tpl-current')?.textContent,
    name: document.getElementById('t-name')?.value,
    toast: Array.from(document.querySelectorAll('.toast')).map((t) => t.textContent),
    zoom: document.getElementById('stage-zoom')?.textContent,
  };
});
console.log(JSON.stringify(info, null, 2));
console.log('LOGS:', logs.length ? '\n' + logs.join('\n') : '(none)');
await page.screenshot({ path: out, fullPage: false });
await browser.close();
