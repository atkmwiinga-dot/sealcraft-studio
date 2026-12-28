// End-to-end proof: drives the real studio UI in Chromium — load example, edit words,
// swap templates / engines / features / size / duration / accent, upload portrait,
// AI design + copywriter, render GIFs, verify asset dimensions, download and inspect
// the ZIP, share-link roundtrip, reload persistence, JSON export/import.
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import sharp from 'sharp';
import { launch } from '../scripts/chromium.mjs';
import { frameCount, FPS } from '../shared/motion-draw.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAG = process.env.E2E_TAG || 'e2e';
const SHOTS = path.join(ROOT, 'test', 'shots');
const DL = path.join(ROOT, 'var', 'test-e2e', 'dl');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });

const steps = [];
function pass(name, detail = '') {
  steps.push(name);
  console.log(`PASS  ${name}${detail ? '  — ' + detail : ''}`);
}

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

async function waitHealth(base, ms = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(base + '/api/health');
      if (r.ok) return await r.json();
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('server did not become healthy in time');
}

async function ensureServer() {
  if (process.env.BASE_URL) return { base: process.env.BASE_URL.replace(/\/+$/, ''), stop: async () => {} };
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), AI_DISABLE_REMOTE: '1', DATA_DIR: path.join(ROOT, 'var', 'test-e2e', 'data') },
    stdio: 'ignore'
  });
  const base = `http://127.0.0.1:${port}`;
  await waitHealth(base);
  return { base, stop: async () => { child.kill(); } };
}

function slugOf(name) {
  return String(name || 'signature').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'signature';
}

const { base, stop } = await ensureServer();
console.log(`target: ${base}`);
const browser = await launch();
const context = await browser.newContext({
  viewport: { width: 1600, height: 1100 },
  deviceScaleFactor: 2,
  acceptDownloads: true,
  permissions: ['clipboard-read', 'clipboard-write']
});
const page = await context.newPage();
page.setDefaultTimeout(20000);

const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push('console: ' + m.text()); });

const shot = async (name, opts = {}) => {
  await page.screenshot({ path: path.join(SHOTS, `${TAG}-${name}.png`), ...opts });
  console.log(`shot  ${TAG}-${name}.png`);
};

const previewFrame = () => page.frameLocator('#preview');

async function waitPreviewText(text) {
  await page.waitForFunction((t) => {
    const doc = document.getElementById('preview')?.contentDocument;
    return !!doc && !!doc.body && doc.body.innerText.toLowerCase().includes(t.toLowerCase());
  }, text, { timeout: 12000 });
}

async function waitPreviewCanvas(w, h) {
  await page.waitForFunction(([W, H]) => {
    const win = document.getElementById('preview')?.contentWindow;
    const c = win?.document?.getElementById('sc-panel');
    return !!c && c.width === W && c.height === H;
  }, [w, h], { timeout: 12000 });
}

async function waitIconsLoaded() {
  await page.waitForFunction(() => {
    const win = document.getElementById('preview')?.contentWindow;
    if (!win || !win.document) return false;
    const imgs = [...win.document.images];
    const ic = imgs.filter((i) => /\/api\/icon\//.test(i.src));
    return ic.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0);
  }, null, { timeout: 25000 });
}

const activeTpl = () => page.locator('.tpl-card.active').getAttribute('data-id');
const activeEng = () => page.locator('.eng-card.active').getAttribute('data-id');
const feat = (id) => page.locator(`#feat-list input[data-feat="${id}"]`);

try {
  // 1 ── load
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('t-name')?.value === 'ATCOSE MWIINGA', null, { timeout: 25000 });
  await waitPreviewCanvas(464, 348);
  await waitIconsLoaded();
  assert.equal(await page.inputValue('#t-name'), 'ATCOSE MWIINGA');
  assert.equal(await activeTpl(), 'aurora-seal');
  assert.equal(await activeEng(), 'seal-swirl');
  assert.match(await page.textContent('#stage-zoom'), /^\d+%$/);
  await shot('01-loaded', { fullPage: true });
  pass('load: atcose example live with canvas 464×348 and icons');

  // 2 ── edit words
  const edits = {
    '#t-name': 'Chanda Mwale',
    '#t-badge': 'HDS',
    '#t-role': 'Head of Digital Services',
    '#t-station1': 'Lusaka Headquarters',
    '#t-email': 'chanda.mwale@example.org',
    '#t-mobile1': '097 7000111',
    '#t-website': 'www.example.org',
    '#t-tagline1': 'Tax Made Simple',
    '#t-tagline2': 'For Every Zambian'
  };
  for (const [sel, val] of Object.entries(edits)) await page.fill(sel, val);
  await waitPreviewText('Chanda Mwale');
  await waitPreviewText('Head of Digital Services');
  await waitPreviewText('Tax Made Simple');
  await waitPreviewText('Lusaka Headquarters');
  const pv = await page.evaluate(() => document.getElementById('preview').contentDocument.body.innerText);
  assert.ok(pv.includes('[HDS]'), 'badge suffix rendered');
  assert.ok(pv.includes('chanda.mwale@example.org'), 'email rendered');
  assert.ok(!pv.includes('ATCOSE'), 'old name gone from preview');
  await waitIconsLoaded();
  await shot('02-edited-tagline', { fullPage: false });
  pass('edit: words propagate to the live preview (name, badge, role, contacts, tagline)');

  // 3 ── template switch → festive crimson, snow features on, greeting mode
  await page.click('.tpl-card[data-id="aurora-crimson"]');
  assert.equal(await activeTpl(), 'aurora-crimson');
  await page.waitForFunction(() => document.querySelector('#msg-mode .seg-btn[data-mode="greeting"]')?.classList.contains('active'));
  await page.locator('#grp-greeting').waitFor({ state: 'visible' });
  assert.equal(await feat('snow').isChecked(), true, 'crimson turns snow on');
  assert.equal(await feat('starFlakes').isChecked(), true, 'crimson turns star flakes on');
  await waitPreviewText('Warm Wishes for a Joyful Christmas');
  await page.click('#feat-list label.feat:has(input[data-feat="snow"])');
  assert.equal(await feat('snow').isChecked(), false, 'snow toggled off');
  await page.click('#feat-list label.feat:has(input[data-feat="snow"])');
  assert.equal(await feat('snow').isChecked(), true, 'snow toggled back on');
  await waitIconsLoaded();
  pass('template: aurora-crimson → greeting mode, snow + star flakes on, toggleable');

  // 4 ── engine switch → flip-coin
  await page.click('.eng-card[data-id="flip-coin"]');
  assert.equal(await activeEng(), 'flip-coin');
  assert.match(await page.textContent('#anim-tag'), /Flip Coin/i);
  const featCount = await page.locator('#feat-list input[data-feat]').count();
  assert.equal(featCount, 7, 'flip-coin exposes 7 features');
  assert.ok(await feat('sparkle').isChecked(), 'flip-coin includes sparkle by default');
  await page.click('#feat-list label.feat:has(input[data-feat="sparkle"])');
  assert.equal(await feat('sparkle').isChecked(), false);
  await page.click('#feat-list label.feat:has(input[data-feat="sparkle"])');
  await shot('03-template-engine', { fullPage: false });
  pass('engine: flip-coin active, feature list swaps to its 7 layers and toggles');

  // 5 ── size toggle
  await page.click('.stage-head .seg-btn[data-size="small"]');
  await waitPreviewCanvas(400, 352);
  assert.equal((await page.textContent('#stage-zoom')).trim(), '100%');
  await shot('04-reply-size', { fullPage: false });
  await page.click('.stage-head .seg-btn[data-size="big"]');
  await waitPreviewCanvas(464, 348);
  pass('size: Reply 880×176 (canvas 400×352) and back to New Mail (canvas 464×348)');

  // 6 ── accent, duration, ring text, monogram, phrases
  await page.locator('#a-accent-pick').evaluate((el) => { el.value = '#ff8800'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForFunction(() => /#FF8800/i.test(document.getElementById('a-accent-val')?.textContent || ''));
  await page.click('#btn-accent-clear');
  await page.waitForFunction(() => /template default/i.test(document.getElementById('a-accent-val')?.textContent || ''));
  await page.fill('#a-duration', '13');
  assert.equal((await page.textContent('#a-duration-val')).trim(), '13s');
  await page.fill('#a-ringText', 'CHANDA MWALE · DIGITAL SERVICES · LUSAKA ·');
  await page.fill('#a-monogram', 'cm');
  await page.waitForFunction(() => document.getElementById('a-monogram')?.value === 'CM');
  await page.fill('#a-phrases', 'CM\nCHANDA\nDIGITAL');
  await waitPreviewText('Head of Digital Services');
  pass('animation controls: accent set/cleared, duration 13 s, ring text, monogram, phrases');

  // 7 ── portrait re-upload, crest upload/remove
  await page.click('#btn-portrait-clear');
  await page.waitForFunction(() => document.getElementById('a-portrait-thumb')?.hidden === true);
  await page.setInputFiles('#file-portrait', path.join(ROOT, 'assets', 'portrait-atcose.jpg'));
  await page.waitForFunction(() => {
    const t = document.getElementById('a-portrait-thumb');
    return t && !t.hidden && /^data:image\/jpeg/.test(t.src);
  }, null, { timeout: 15000 });
  await page.evaluate(() => { document.getElementById('sec-brand').open = true; });
  await page.setInputFiles('#file-crest', path.join(ROOT, 'assets', 'portrait-atcose.jpg'));
  await page.waitForFunction(() => {
    const t = document.getElementById('b-crest-thumb');
    return t && !t.hidden && /^data:image\/(jpeg|png)/.test(t.src);
  }, null, { timeout: 15000 });
  await waitIconsLoaded();
  await page.click('#btn-crest-clear');
  await page.waitForFunction(() => document.getElementById('b-crest-thumb')?.hidden === true);
  await waitIconsLoaded();
  pass('uploads: portrait cleared + re-uploaded (JPEG data URL), crest uploaded + removed');

  // 8 ── AI design (built-in engine, or remote gateway over the built-in floor)
  await page.fill('#ai-prompt', 'Festive crimson and gold signature for a bank manager with a flip-coin seal, snow and a warm Christmas greeting');
  await page.click('#btn-ai-design');
  await page.locator('#ai-design-out').waitFor({ state: 'visible', timeout: 30000 });
  const aiText = await page.textContent('#ai-design-out');
  assert.ok(/SealCraft built-in|Free AI gateway|Anthropic Claude|Custom LLM/i.test(aiText), 'AI provider labelled');
  const builtinAI = /SealCraft built-in/i.test(aiText);
  await page.waitForFunction(() => /bank manager/i.test(document.getElementById('t-role')?.value || ''), null, { timeout: 8000 });
  const aiRole = await page.inputValue('#t-role');
  if (builtinAI) assert.equal(aiRole, 'BANK MANAGER');
  assert.equal(await activeTpl(), 'aurora-crimson');
  assert.equal(await activeEng(), 'flip-coin');
  const storedFeat = await page.evaluate(() => JSON.parse(localStorage.getItem('sealcraft.studio.v1')).cfg.animation.features);
  assert.equal(storedFeat.snow, true, 'AI prompt keeps snow on in the saved config');
  assert.equal(storedFeat.starFlakes, true, 'AI prompt keeps star flakes on in the saved config');
  const g1 = await page.inputValue('#t-greeting1');
  const g2 = await page.inputValue('#t-greeting2');
  if (builtinAI) {
    assert.equal(g1, 'Warm Wishes for a Joyful Christmas');
    assert.equal(g2, '& a Prosperous New Year');
  } else {
    assert.ok(g1.length >= 8, 'remote AI filled a greeting');
    assert.ok(g2.startsWith('&'), 'greeting line 2 continues with &');
  }
  assert.equal(await page.inputValue('#t-name'), 'Chanda Mwale', 'name preserved (not clobbered by role text)');
  assert.equal(await page.inputValue('#a-duration'), '13');
  await waitIconsLoaded();
  await shot('05-ai-design', { fullPage: true });
  pass('AI design: festive prompt → crimson + flip-coin + snow + greeting copy, name kept', `${builtinAI ? 'built-in' : 'remote gateway'} · role "${aiRole}"`);

  // 9 ── AI copywriter
  await page.selectOption('#copy-kind', 'greeting');
  await page.selectOption('#copy-tone', 'warm');
  await page.fill('#copy-prompt', 'christmas wishes for clients');
  await page.click('#btn-ai-copy');
  await page.locator('#copy-out .copy-opt').first().waitFor({ timeout: 20000 });
  const optCount = await page.locator('#copy-out .copy-opt').count();
  assert.equal(optCount, 4, 'copywriter returns 4 options');
  const firstOpt = page.locator('#copy-out .copy-opt').first();
  await firstOpt.click();
  const chosen1 = await page.inputValue('#t-greeting1');
  assert.ok(chosen1.length >= 4, 'greeting applied');
  assert.ok((await firstOpt.innerText()).includes(chosen1), 'clicked option applied to field');
  await waitPreviewText(chosen1.slice(0, 12));
  pass('AI copy: 4 greeting options, clicking one applies it to the signature', JSON.stringify(chosen1));

  // 10 ── render (13 s loop → both sizes; HD + lite + still + static)
  const expectedFrames = frameCount(13);
  await page.click('#btn-render');
  await page.waitForSelector('#render-result:not([hidden])', { timeout: 420000 });
  await page.waitForFunction(() => {
    const box = document.getElementById('render-result');
    const imgs = [...box.querySelectorAll('img')];
    return imgs.length >= 4 && imgs.every((i) => i.complete && i.naturalWidth > 0);
  }, null, { timeout: 60000 });
  assert.equal(await page.getAttribute('#render-state', 'data-state'), 'ok');
  const res = await page.evaluate(() => {
    const get = (k) => document.querySelector(`#render-result img[data-res="${k}"]`)?.src || '';
    return { bigHd: get('big-hd'), smallHd: get('small-hd'), staticBig: get('static-big'), staticSmall: get('static-small') };
  });
  const resultJob = await page.evaluate(async () => {
    // pull the full result URLs from the pages already rendered in the DOM links
    const links = [...document.querySelectorAll('#render-result a[href*="/api/panel/"], #render-result a[href*="/api/static/"]')].map((a) => a.href);
    return links;
  });
  assert.equal(resultJob.length, 8, 'result exposes 8 asset links (3 panels × 2 sizes + 2 static)');

  const fetchMeta = async (url) => {
    const r = await fetch(url);
    assert.equal(r.status, 200, `GET ${url}`);
    const buf = Buffer.from(await r.arrayBuffer());
    const meta = await sharp(buf, { animated: true }).metadata();
    return { buf, meta };
  };
  const expectDim = { bigHd: [348, 261], bigLite: [232, 174], bigStill: [464, 348], smallHd: [300, 264], smallLite: [200, 176], smallStill: [400, 352], staticBig: [2456, 348], staticSmall: [1760, 352] };
  const pick = (name) => resultJob.find((u) => u.endsWith(name));
  const checkAsset = async (label, url, kind) => {
    const { buf, meta } = await fetchMeta(url);
    const [w, h] = expectDim[label];
    const mh = kind === 'gif' ? (meta.pageHeight || meta.height) : meta.height;
    assert.equal(meta.width, w, `${label} width`);
    assert.equal(mh, h, `${label} height`);
    if (kind === 'gif') {
      assert.equal(meta.pages, expectedFrames, `${label} frame count = ${expectedFrames}`);
      assert.ok(meta.delay && meta.delay.length >= expectedFrames, `${label} has frame delays`);
    }
    return buf;
  };
  const bigHd = await checkAsset('bigHd', pick('big/hd'), 'gif');
  await checkAsset('bigLite', pick('big/lite'), 'gif');
  await checkAsset('bigStill', pick('big/still'), 'png');
  const smallHd = await checkAsset('smallHd', pick('small/hd'), 'gif');
  await checkAsset('smallLite', pick('small/lite'), 'gif');
  await checkAsset('smallStill', pick('small/still'), 'png');
  await checkAsset('staticBig', pick('newmail'), 'png');
  await checkAsset('staticSmall', pick('reply'), 'png');
  fs.writeFileSync(path.join(DL, 'panel-big-hd.gif'), bigHd);
  fs.writeFileSync(path.join(DL, 'panel-small-hd.gif'), smallHd);
  await page.locator('#render-zone').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.getElementById('render-zone').scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(400);
  await shot('06-rendered', { fullPage: false });
  pass('render: 8 assets exact — HD 348×261/300×264, lite 232×174/200×176, still 2×, static 2456×348/1760×352', `${expectedFrames} frames @ ${FPS} fps`);

  // 11 ── ZIP download via the UI + inspect contents
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.click('#btn-zip')]);
  const zipPath = path.join(DL, dl.suggestedFilename());
  await dl.saveAs(zipPath);
  await page.waitForFunction(() => /Last download:/.test(document.getElementById('pkg-info')?.innerText || ''), null, { timeout: 10000 });
  await shot('07-zip-downloaded', { fullPage: false });
  const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  const slug = slugOf('Chanda Mwale');
  const has = (re) => names.filter((n) => re.test(n));
  const readme = await zip.file('README.txt').async('string');
  const batName = has(/^Install-.+-Signatures\.bat$/)[0];
  const bat = await zip.file(batName).async('string');
  const sigJson = JSON.parse(await zip.file('signature.json').async('string'));
  const newHtmName = has(new RegExp(`^outlook/[^/]+-New\\.htm$`))[0];
  const baseName = newHtmName.match(/^outlook\/(.+)-New\.htm$/)[1];
  const newHtm = await zip.file(newHtmName).async('string');
  const newFiles = has(new RegExp(`^outlook/${baseName}-New_files/`));
  const hdHtm = await zip.file(`outlook/HD-optional/${baseName}-New.htm`).async('string');
  const hostedNew = await zip.file(`hosted/${slug}-newmail.htm`).async('string');
  const hostedReply = await zip.file(`hosted/${slug}-reply.htm`).async('string');
  const assetUrls = await zip.file('hosted/asset-urls.txt').async('string');
  const emailAssets = has(/^email-assets\//);
  const statics = has(/^static\//);
  assert.ok(names.some((n) => n === 'README.txt'), 'README.txt');
  assert.ok(batName, 'Install *.bat present');
  assert.ok(bat.includes('\r\n'), 'bat uses CRLF');
  assert.match(bat, /Signatures/i);
  assert.equal(sigJson.template, 'aurora-crimson');
  assert.equal(sigJson.animation.type, 'flip-coin');
  assert.equal(sigJson.animation.duration, 13);
  assert.equal(sigJson.text.name, 'Chanda Mwale');
  assert.equal(sigJson.text.role, 'BANK MANAGER');
  assert.ok(sigJson.animation.portrait && sigJson.animation.portrait.startsWith('data:image/jpeg'), 'portrait embedded');
  assert.ok(newHtm.includes(`${baseName}-New_files/panel.gif`), 'outlook HTML references lite panel');
  assert.ok(hdHtm.includes(`${baseName}-New_files/panel.gif`), 'HD HTML references panel (same name, HD gif)');
  assert.ok(newFiles.some((n) => n.endsWith('/panel.gif')), 'New_files has panel.gif');
  assert.ok(newFiles.some((n) => n.endsWith('/panel.gif'.replace('panel.gif', 'ico-phone.png'))), 'New_files has icons');
  assert.ok(has(new RegExp(`^outlook/HD-optional/${baseName}-Reply_files/panel\\.gif$`)).length === 1, 'HD-optional has Reply GIF');
  assert.ok(hostedNew.includes('{{ASSET_BASE_URL}}'), 'hosted newmail keeps placeholder');
  assert.ok(hostedReply.includes('{{ASSET_BASE_URL}}'), 'hosted reply keeps placeholder');
  assert.ok(assetUrls.split(/\r?\n/).filter(Boolean).length >= 8 && assetUrls.split(/\r?\n/).every((l) => !l.trim() || l.startsWith('{{ASSET_BASE_URL}}/')), 'asset-urls.txt lists placeholder URLs');
  assert.equal(emailAssets.filter((n) => n.endsWith('.gif')).length, 4, 'email-assets has 4 GIFs (HD + lite × 2)');
  assert.equal(emailAssets.filter((n) => new RegExp(`^email-assets/${slug}-(newmail|reply)\\.png$`).test(n)).length, 2, 'email-assets has 2 still PNGs');
  assert.ok(emailAssets.some((n) => n.includes('-ico-phone.png')), 'email-assets carries the contact icon PNGs');
  assert.equal(statics.length, 2, 'static/ has 2 PNGs');
  assert.match(readme, /SealCraft/);
  assert.ok(readme.includes('{{ASSET_BASE_URL}}'), 'README explains hosted placeholder');
  // GIFs inside the package: lite = 1×, HD-optional = 1.5×
  const metaOf = async (entry) => {
    const buf = await zip.file(entry).async('nodebuffer');
    return sharp(buf, { animated: true }).metadata();
  };
  const mLite = await metaOf(`outlook/${baseName}-New_files/panel.gif`);
  const mHd = await metaOf(`outlook/HD-optional/${baseName}-New_files/panel.gif`);
  assert.deepEqual([mLite.width, mLite.pageHeight, mLite.pages], [232, 174, expectedFrames]);
  assert.deepEqual([mHd.width, mHd.pageHeight, mHd.pages], [348, 261, expectedFrames]);
  const mStatic = await metaOf(`static/${slug}-newmail.png`);
  assert.deepEqual([mStatic.width, mStatic.height], [2456, 348]);
  fs.writeFileSync(path.join(DL, 'zip-entries.txt'), names.join('\n'));
  pass('ZIP: Outlook + _files (lite), HD-optional (1.5×), hosted placeholders, email-assets, static, .bat CRLF, README, signature.json', `${names.length} files, ${(fs.statSync(zipPath).size / 1024 / 1024).toFixed(2)} MB`);

  // 12 ── share link roundtrip (portrait is stripped when the URL would be too long)
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.click('#btn-share');
  await page.waitForFunction(() => { const t = document.querySelector('#toasts')?.innerText || ''; return /Share link/i.test(t); }, null, { timeout: 10000 });
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(link.startsWith(base + '/') && link.includes('#d='), 'share link shape');
  const p2 = await context.newPage();
  p2.setDefaultTimeout(20000);
  const p2Errors = [];
  p2.on('pageerror', (e) => p2Errors.push(e.message));
  await p2.goto(link, { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => document.getElementById('t-name')?.value === 'Chanda Mwale', null, { timeout: 20000 });
  assert.equal(await p2.inputValue('#t-role'), 'BANK MANAGER');
  assert.equal(await p2.locator('.tpl-card.active').getAttribute('data-id'), 'aurora-crimson');
  assert.equal(await p2.locator('.eng-card.active').getAttribute('data-id'), 'flip-coin');
  assert.equal(await p2.inputValue('#a-duration'), '13');
  if (link.length > 11000) assert.equal(await p2.locator('#a-portrait-thumb').isHidden(), true, 'slim link drops portrait');
  await p2.waitForFunction(() => {
    const win = document.getElementById('preview')?.contentWindow;
    const c = win?.document?.getElementById('sc-panel');
    return !!c && c.width === 464;
  }, null, { timeout: 15000 });
  await p2.screenshot({ path: path.join(SHOTS, `${TAG}-08-share-link.png`), fullPage: false });
  assert.deepEqual(p2Errors, []);
  await p2.close();
  pass('share link: #d= roundtrip reopens template, engine, role, duration', `${link.length} chars, portrait ${link.length > 11000 ? 'stripped' : 'kept'}`);

  // 13 ── reload persistence (localStorage)
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('t-name')?.value === 'Chanda Mwale', null, { timeout: 20000 });
  assert.equal(await activeTpl(), 'aurora-crimson');
  assert.equal(await activeEng(), 'flip-coin');
  assert.equal(await page.inputValue('#a-duration'), '13');
  pass('reload: design restored from localStorage');

  // 14 ── save JSON → New → import JSON
  const [dlJson] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#btn-export-json')]);
  const jsonPath = path.join(DL, dlJson.suggestedFilename());
  await dlJson.saveAs(jsonPath);
  const saved = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  assert.equal(saved.template, 'aurora-crimson');
  assert.equal(saved.text.name, 'Chanda Mwale');
  await page.click('#btn-new');
  await page.waitForFunction(() => document.getElementById('t-name')?.value === 'YOUR NAME', null, { timeout: 10000 });
  assert.equal(await activeTpl(), 'aurora-crimson', 'New keeps current template');
  await page.setInputFiles('#file-import', jsonPath);
  await page.waitForFunction(() => document.getElementById('t-name')?.value === 'Chanda Mwale', null, { timeout: 10000 });
  assert.equal(await activeEng(), 'flip-coin');
  pass('JSON: save → New (blank) → import restores the design');

  // 15 ── console cleanliness
  assert.deepEqual(consoleErrors, [], 'no page errors or console errors during the whole flow');
  pass('console: zero page errors / console errors');

  console.log(`\nE2E OK — ${steps.length} checks passed against ${base}`);
} catch (err) {
  try { await page.screenshot({ path: path.join(SHOTS, `${TAG}-FAIL.png`), fullPage: true }); } catch { /* ignore */ }
  console.error('\nE2E FAILED:', err.message);
  console.error('console errors:', consoleErrors);
  await browser.close();
  await stop();
  process.exit(1);
}
await browser.close();
await stop();
