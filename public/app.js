// SealCraft Studio — single-page studio app (native ES modules, no bundler).
// Imports the same shared modules the server uses, so live preview == rendered output.
import { normalizeConfig, blankConfig, templateConfig, LIMITS } from '/shared/schema.js';
import { TEMPLATES, ANIMATIONS, FEATURES, FEATURE_IDS, CANVAS, getTemplate, getAnimation } from '/shared/presets.js';
import { renderSignature, iconKey, motionSpec } from '/shared/templates.js';
import { prepareMotion, FPS } from '/shared/motion-draw.js';

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'sealcraft.studio.v1';
const TRANSPARENT_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const STAGE_LABELS = {
  queued: 'Queued…',
  icons: 'Preparing icons…',
  setup: 'Setting up the canvas…',
  frames: 'Drawing animation frames…',
  encode: 'Encoding HD & lite GIFs…',
  static: 'Rendering static signature cards…',
  done: 'Done'
};

const state = {
  cfg: null,            // working config (raw edits allowed; normalised view via effectiveCfg())
  size: 'big',          // 'big' = New Mail, 'small' = Reply
  status: null,
  iconKey: '',          // icon cache key currently served by the server
  iconHash: '',         // iconKey(cfg) that state.iconKey corresponds to
  iconPendingFor: '',
  iconSeq: 0,
  job: null,            // { id, status, progress, stage, result, error, cfgJson, slug }
  pollTimer: 0,
  rendering: false,
  aiBusy: false
};

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------
const effectiveCfg = () => normalizeConfig(state.cfg);

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg, kind = 'ok') {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  }, kind === 'error' ? 5200 : 3200);
}

function setBtnBusy(btn, busy, busyLabel) {
  if (!btn) return;
  if (busy) {
    if (btn.dataset.idle === undefined) btn.dataset.idle = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> ${esc(busyLabel || 'Working…')}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.idle !== undefined) {
      btn.innerHTML = btn.dataset.idle;
      delete btn.dataset.idle;
    }
  }
}

function fmtBytes(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function slugOf(name) {
  const s = String(name || 'signature').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'signature';
}

function engineFeatures(animId, snow = false, starFlakes = false) {
  const list = getAnimation(animId).features;
  const f = {};
  for (const id of FEATURE_IDS) f[id] = list.includes(id) || (id === 'snow' && !!snow) || (id === 'starFlakes' && !!starFlakes);
  return f;
}

// ---------------------------------------------------------------------------
// persistence (localStorage) + share links (URL hash)
// ---------------------------------------------------------------------------
function saveLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, size: state.size, cfg: state.cfg }));
  } catch { /* quota or private mode — keep working in memory */ }
}

function readLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || !d.cfg || typeof d.cfg !== 'object') return null;
    return { cfg: d.cfg, size: d.size === 'small' ? 'small' : 'big' };
  } catch {
    return null;
  }
}

function encodeShare(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function readHashConfig() {
  const m = /[#&]d=([^&]+)/.exec(location.hash || '');
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    if (!obj || typeof obj !== 'object') return null;
    return obj.config && typeof obj.config === 'object' && !obj.text && !obj.animation ? obj.config : obj;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// sidebar: templates, engines, features
// ---------------------------------------------------------------------------
function renderTemplates() {
  const grid = $('tpl-grid');
  grid.innerHTML = '';
  for (const t of TEMPLATES) {
    const p = t.panel;
    const c = t.card;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tpl-card';
    btn.dataset.id = t.id;
    btn.title = `${t.name} — ${t.desc}`;
    btn.setAttribute('role', 'option');
    const crestBg = t.crest ? `linear-gradient(135deg, ${t.crest.face[0]}, ${t.crest.rim[1]})` : 'transparent';
    btn.innerHTML =
      `<span class="tpl-swatch" style="background:${esc(c.bg)}">` +
      `<span class="sw-panel" style="background:linear-gradient(135deg, ${esc(p.bg[0])}, ${esc(p.bg[2])})"></span>` +
      `<span class="sw-card"><i style="background:${esc(c.ink)}"></i><i class="w2" style="background:${esc(c.accent)}"></i><i class="w3" style="background:${esc(c.dim)}"></i>` +
      `<b style="background:${esc(crestBg)}"></b></span></span>` +
      `<span class="tpl-meta"><span class="tpl-name">${esc(t.name)}</span><span class="tpl-badge">${esc(t.badge)}</span></span>`;
    btn.addEventListener('click', () => applyTemplate(t.id));
    grid.appendChild(btn);
  }
}

function renderEngines() {
  const grid = $('eng-grid');
  grid.innerHTML = '';
  for (const a of ANIMATIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'eng-card';
    btn.dataset.id = a.id;
    btn.title = a.hint;
    btn.setAttribute('role', 'option');
    const cv = document.createElement('canvas');
    cv.width = 232;
    cv.height = 174;
    cv.dataset.eng = a.id;
    cv.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'eng-name';
    name.textContent = a.name;
    const hint = document.createElement('span');
    hint.className = 'eng-hint';
    hint.textContent = a.hint;
    btn.append(cv, name, hint);
    btn.addEventListener('click', () => applyEngine(a.id));
    grid.appendChild(btn);
  }
}

let featEngine = '';
let featInputs = {};

function renderFeatures(force = false) {
  const cfg = effectiveCfg();
  const type = cfg.animation.type;
  if (!force && featEngine === type) {
    for (const [id, cb] of Object.entries(featInputs)) cb.checked = !!cfg.animation.features[id];
    return;
  }
  featEngine = type;
  const box = $('feat-list');
  box.innerHTML = '';
  featInputs = {};
  const list = getAnimation(type).features.map((id) => FEATURES.find((f) => f.id === id)).filter(Boolean);
  for (const meta of list) {
    const lab = document.createElement('label');
    lab.className = 'feat';
    lab.title = meta.hint;
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.dataset.feat = meta.id;
    cb.checked = !!cfg.animation.features[meta.id];
    cb.addEventListener('change', () => {
      if (!state.cfg.animation.features || typeof state.cfg.animation.features !== 'object') state.cfg.animation.features = {};
      state.cfg.animation.features[meta.id] = cb.checked;
      commit();
    });
    const txt = document.createElement('span');
    txt.className = 'feat-txt';
    const b = document.createElement('b');
    b.textContent = meta.label;
    const i = document.createElement('i');
    i.textContent = meta.hint;
    txt.append(b, i);
    lab.append(cb, txt);
    box.appendChild(lab);
    featInputs[meta.id] = cb;
  }
}

// ---------------------------------------------------------------------------
// inputs <-> config
// ---------------------------------------------------------------------------
const TEXT_FIELDS = {
  't-name': 'name',
  't-badge': 'badge',
  't-role': 'role',
  't-tagline1': 'tagline1',
  't-tagline2': 'tagline2',
  't-greeting1': 'greeting1',
  't-greeting2': 'greeting2',
  't-socialLabel': 'socialLabel',
  't-mobile1': 'mobile1',
  't-mobile2': 'mobile2',
  't-email': 'email',
  't-website': 'website',
  't-station1': 'station1',
  't-station2': 'station2'
};
const SOCIALS = ['youtube', 'facebook', 'linkedin', 'x'];

function setThumb(img, src) {
  if (src) {
    img.src = src;
    img.hidden = false;
  } else {
    img.removeAttribute('src');
    img.hidden = true;
  }
}

function syncInputs() {
  const cfg = state.cfg;
  for (const [id, key] of Object.entries(TEXT_FIELDS)) $(id).value = cfg.text[key] == null ? '' : cfg.text[key];
  $('l-website').value = cfg.links.website || '';
  $('l-cc').value = cfg.links.countryCode || '';
  for (const n of SOCIALS) {
    $('l-' + n).value = cfg.links[n] || '';
    $('s-' + n).checked = !!cfg.social[n];
  }
  $('b-crestRing').value = cfg.brand.crestRing || '';
  $('b-crestMonogram').value = cfg.brand.crestMonogram || '';
  $('a-ringText').value = cfg.animation.ringText || '';
  $('a-phrases').value = (cfg.animation.phrases || []).join('\n');
  $('a-monogram').value = cfg.animation.monogram || '';
  $('a-duration').value = String(cfg.animation.duration);
  $('copy-kind').value = cfg.message === 'greeting' ? 'greeting' : 'tagline';
  refreshDynamic();
}

function refreshDynamic() {
  const cfg = effectiveCfg();
  const tpl = getTemplate(cfg.template);

  // templates & engines
  for (const el of document.querySelectorAll('.tpl-card')) {
    const on = el.dataset.id === cfg.template;
    el.classList.toggle('active', on);
    el.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  $('tpl-current').textContent = tpl.name;
  for (const el of document.querySelectorAll('.eng-card')) {
    const on = el.dataset.id === cfg.animation.type;
    el.classList.toggle('active', on);
    el.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  $('anim-tag').textContent = getAnimation(cfg.animation.type).name;

  // message style
  for (const el of document.querySelectorAll('#msg-mode .seg-btn')) el.classList.toggle('active', el.dataset.mode === cfg.message);
  $('grp-tagline').hidden = cfg.message !== 'tagline';
  $('grp-greeting').hidden = cfg.message !== 'greeting';
  $('content-tag').textContent = cfg.message === 'greeting' ? 'Greeting' : 'Tagline';

  // duration + accent
  $('a-duration-val').textContent = `${cfg.animation.duration}s`;
  const pick = $('a-accent-pick');
  if (document.activeElement !== pick) pick.value = /^#[0-9a-f]{6}$/.test(cfg.animation.accent) ? cfg.animation.accent : (tpl.panel.accent || '#35b7e9');
  $('a-accent-val').textContent = cfg.animation.accent || 'Template default';
  $('btn-accent-clear').disabled = !cfg.animation.accent;

  // uploads
  setThumb($('a-portrait-thumb'), cfg.animation.portrait);
  $('btn-portrait-clear').hidden = !cfg.animation.portrait;
  $('btn-portrait').textContent = cfg.animation.portrait ? 'Replace portrait' : 'Upload portrait';
  setThumb($('b-crest-thumb'), cfg.brand.crestImage);
  $('btn-crest-clear').hidden = !cfg.brand.crestImage;
  $('btn-crest').textContent = cfg.brand.crestImage ? 'Replace crest image' : 'Upload crest image';

  // features
  renderFeatures(false);

  // stage tabs
  for (const el of document.querySelectorAll('.stage-head .seg-btn')) el.classList.toggle('active', el.dataset.size === state.size);
  $('stage-note').textContent = state.size === 'big' ? 'New Mail · 1228 × 174 px · live canvas preview' : 'Reply · 880 × 176 px · live canvas preview';

  refreshRenderState();
}

// ---------------------------------------------------------------------------
// config mutation entry points
// ---------------------------------------------------------------------------
let previewTimer = 0;
let iconsTimer = 0;
let miniTimer = 0;

function schedulePreview({ immediate = false } = {}) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updatePreview, immediate ? 0 : 150);
  clearTimeout(iconsTimer);
  iconsTimer = setTimeout(ensureIcons, immediate ? 0 : 380);
  clearTimeout(miniTimer);
  miniTimer = setTimeout(rebuildMinis, immediate ? 140 : 340);
}

function commit({ immediate = false } = {}) {
  saveLocal();
  refreshDynamic();
  schedulePreview({ immediate });
}

function loadConfig(input, { size, immediate = true, keepAi = false } = {}) {
  state.cfg = normalizeConfig(input);
  if (size === 'big' || size === 'small') state.size = size;
  if (!keepAi) {
    $('ai-design-out').hidden = true;
    $('ai-design-out').innerHTML = '';
    $('copy-out').hidden = true;
    $('copy-out').innerHTML = '';
  }
  syncInputs();
  commit({ immediate });
  fitPreview();
}

const effectiveType = () => effectiveCfg().animation.type;

function applyTemplate(id) {
  const tpl = getTemplate(id);
  const tc = templateConfig(id);
  const cfg = effectiveCfg();
  const prevType = cfg.animation.type;
  const nextType = tc.anim || prevType;
  cfg.template = id;
  cfg.message = tc.message;
  if (nextType !== prevType) {
    cfg.animation.type = nextType;
    cfg.animation.duration = getAnimation(nextType).defaultDuration;
  }
  cfg.animation.features = engineFeatures(nextType, tc.snow, tc.starFlakes);
  cfg.animation.accent = '';
  state.cfg = cfg;
  syncInputs();
  commit({ immediate: true });
  toast(`Template: ${tpl.name}`);
}

function applyEngine(id) {
  const cfg = effectiveCfg();
  if (cfg.animation.type === id) return;
  const tc = templateConfig(cfg.template);
  cfg.animation.type = id;
  cfg.animation.features = engineFeatures(id, tc.snow, tc.starFlakes);
  state.cfg = cfg;
  syncInputs();
  commit({ immediate: true });
  toast(`Animation: ${getAnimation(id).name}`);
}

// ---------------------------------------------------------------------------
// live preview iframe
// ---------------------------------------------------------------------------
let lastSrcdoc = '';

function updatePreview() {
  if (!state.cfg) return;
  const cfg = effectiveCfg();
  const size = state.size;
  const want = iconKey(cfg);
  if (state.iconKey && state.iconHash !== want) {
    // palette / crest changed: drop stale icons until the new set is generated
    state.iconKey = '';
    state.iconHash = '';
  }
  const html = renderSignature(cfg, {
    size,
    mode: 'live',
    fontCss: '@import url("/fonts/fonts.css");',
    asset: (n) => (state.iconKey ? `/api/icon/${state.iconKey}/${n}.png` : TRANSPARENT_GIF)
  });
  const sig = `${size}|${html}`;
  if (sig !== lastSrcdoc) {
    lastSrcdoc = sig;
    $('preview').srcdoc = html;
  }
  fitPreview();
  refreshRenderState();
}

async function ensureIcons() {
  if (!state.cfg) return;
  const cfg = effectiveCfg();
  const want = iconKey(cfg);
  if (state.iconHash === want && state.iconKey) return;
  if (state.iconPendingFor === want) return;
  state.iconPendingFor = want;
  const seq = ++state.iconSeq;
  try {
    const r = await fetch('/api/icons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: cfg })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.key) throw new Error(data.message || 'Icon generation failed');
    if (seq !== state.iconSeq) return;
    state.iconKey = data.key;
    state.iconHash = want;
    state.iconPendingFor = '';
    clearTimeout(previewTimer);
    updatePreview();
  } catch (err) {
    if (seq === state.iconSeq) state.iconPendingFor = '';
    console.warn('[icons]', err.message);
  }
}

function fitPreview() {
  const { W, H } = CANVAS[state.size];
  const desk = $('desk');
  const avail = Math.max(240, desk.clientWidth - 44);
  const s = Math.min(1, avail / W);
  const holder = $('sig-holder');
  const frameEl = $('sig-frame');
  const ifr = $('preview');
  holder.style.width = `${Math.round(W * s)}px`;
  holder.style.height = `${Math.round(H * s)}px`;
  frameEl.style.width = `${W}px`;
  frameEl.style.height = `${H}px`;
  frameEl.style.transform = `scale(${s})`;
  ifr.style.width = `${W}px`;
  ifr.style.height = `${H}px`;
  $('stage-zoom').textContent = s < 0.995 ? `${Math.round(s * 100)}%` : '100%';
}

// ---------------------------------------------------------------------------
// mini live animation previews on the engine cards
// ---------------------------------------------------------------------------
const minis = [];
let miniRaf = 0;
let miniSig = '';
let miniBuildSeq = 0;

function miniSignature(cfg) {
  const a = cfg.animation;
  const p = a.portrait ? `${a.portrait.length}:${a.portrait.slice(-24)}` : '';
  const c = cfg.brand.crestImage ? `${cfg.brand.crestImage.length}:${cfg.brand.crestImage.slice(-24)}` : '';
  return JSON.stringify([cfg.template, a.type, a.monogram, a.ringText, a.phrases, a.duration, a.accent, a.features, p, c]);
}

function miniSpec(type, cfg) {
  const base = motionSpec(cfg, 'big');
  const tc = templateConfig(cfg.template);
  const features = type === cfg.animation.type ? cfg.animation.features : engineFeatures(type, tc.snow, tc.starFlakes);
  return { ...base, animation: { ...base.animation, type, features } };
}

async function rebuildMinis() {
  if (!state.cfg) return;
  const cfg = effectiveCfg();
  const sig = miniSignature(cfg);
  if (sig === miniSig) return;
  miniSig = sig;
  const seq = ++miniBuildSeq;
  const list = [];
  for (const a of ANIMATIONS) {
    const cv = document.querySelector(`canvas[data-eng="${a.id}"]`);
    if (!cv) continue;
    try {
      const motion = await prepareMotion(miniSpec(a.id, cfg));
      list.push({ cv, ctx: cv.getContext('2d'), motion, last: -1 });
    } catch (err) { /* a broken preview must never block the editor */ }
  }
  if (seq !== miniBuildSeq) return;
  minis.length = 0;
  minis.push(...list);
  if (!miniRaf) miniRaf = requestAnimationFrame(miniTick);
}

function miniTick(now) {
  miniRaf = 0;
  if (!minis.length) return;
  for (const m of minis) {
    const T = m.motion.T;
    const frames = m.motion.frames;
    const frame = Math.floor(((now / 1000) % T) * FPS) % frames;
    if (frame === m.last) continue;
    m.last = frame;
    m.ctx.setTransform(1, 0, 0, 1, 0, 0);
    m.ctx.clearRect(0, 0, m.cv.width, m.cv.height);
    m.motion.draw(m.ctx, frame / FPS);
  }
  miniRaf = requestAnimationFrame(miniTick);
}

// ---------------------------------------------------------------------------
// render job + results
// ---------------------------------------------------------------------------
function refreshRenderState() {
  if (!state.cfg) return;
  const job = state.job;
  const done = !!(job && job.status === 'done' && job.result);
  const stale = done && job.cfgJson !== JSON.stringify(effectiveCfg());
  const dl = $('btn-download');
  dl.disabled = !done || state.rendering;
  dl.title = done ? (stale ? 'Downloads the package from the last render — the design has changed since' : 'Download the complete ZIP package') : 'Render the signature first';
  const zipBtn = $('btn-zip');
  if (zipBtn) {
    zipBtn.disabled = !done || state.rendering;
    zipBtn.textContent = stale ? 'Download ZIP (last render)' : 'Download ZIP package';
  }
  const pill = $('render-state');
  if (state.rendering) {
    pill.textContent = 'Rendering…';
    pill.dataset.state = 'busy';
  } else if (job && job.status === 'failed') {
    pill.textContent = 'Render failed';
    pill.dataset.state = 'error';
  } else if (done) {
    pill.textContent = stale ? 'Design changed — render again' : 'Rendered · up to date';
    pill.dataset.state = stale ? 'stale' : 'ok';
  } else {
    pill.textContent = 'Not rendered yet';
    pill.dataset.state = 'idle';
  }
}

function showRenderError(msg) {
  const box = $('render-error');
  box.hidden = false;
  box.innerHTML = '';
  const b = document.createElement('b');
  b.textContent = 'Render failed';
  const s = document.createElement('span');
  s.textContent = msg || 'Something went wrong. Please try again.';
  box.append(b, s);
}

function updateRenderUI() {
  const job = state.job;
  if (!job) {
    refreshRenderState();
    return;
  }
  if (job.status === 'done') {
    refreshRenderState();
    return;
  }
  if (job.status === 'failed') {
    $('progress').hidden = true;
    showRenderError(job.error);
    refreshRenderState();
    return;
  }
  $('render-error').hidden = true;
  $('render-empty').hidden = true;
  $('progress').hidden = false;
  const pct = Math.max(3, Math.min(99, Math.round(job.progress || 0)));
  $('progress-fill').style.width = `${pct}%`;
  $('progress-label').textContent = `${STAGE_LABELS[job.stage] || 'Working…'} ${pct}%`;
  refreshRenderState();
}

async function startRender() {
  if (state.rendering || !state.cfg) return;
  const cfg = effectiveCfg();
  const cfgJson = JSON.stringify(cfg);
  state.rendering = true;
  state.job = { id: '', status: 'queued', progress: 3, stage: 'queued', result: null, error: null, cfgJson, slug: slugOf(cfg.text.name) };
  $('render-result').hidden = true;
  $('render-result').innerHTML = '';
  $('render-error').hidden = true;
  $('render-empty').hidden = true;
  $('progress').hidden = false;
  $('progress-fill').style.width = '3%';
  $('progress-label').textContent = STAGE_LABELS.queued;
  setBtnBusy($('btn-render'), true, 'Rendering…');
  refreshRenderState();
  $('render-zone').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  try {
    const r = await fetch('/api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: cfg })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.message || 'Render request failed.');
    if (data.status === 'done' && data.result) {
      finishJob({ id: data.jobId, result: data.result }, cfgJson, state.job.slug);
      return;
    }
    state.job.id = data.jobId;
    state.job.status = data.status || 'queued';
    pollJob(data.jobId, cfgJson, state.job.slug);
  } catch (err) {
    failJob(err.message);
  }
}

function pollJob(id, cfgJson, slug, fails = 0) {
  clearTimeout(state.pollTimer);
  state.pollTimer = setTimeout(async () => {
    try {
      const r = await fetch('/api/jobs/' + encodeURIComponent(id), { headers: { Accept: 'application/json' } });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.message || (r.status === 404 ? 'Render job expired. Please render again.' : 'Could not read the render status.'));
      if (!state.job || state.job.id !== id) return;
      state.job.status = data.status;
      state.job.progress = data.progress;
      state.job.stage = data.stage;
      state.job.error = data.error || null;
      if (data.status === 'done' && data.result) {
        finishJob({ id, result: data.result }, cfgJson, slug);
        return;
      }
      if (data.status === 'failed') {
        failJob(data.error || 'The render failed.');
        return;
      }
      updateRenderUI();
      pollJob(id, cfgJson, slug);
    } catch (err) {
      if (fails < 4) pollJob(id, cfgJson, slug, fails + 1);
      else failJob(err.message);
    }
  }, 650);
}

function finishJob(job, cfgJson, slug) {
  clearTimeout(state.pollTimer);
  state.rendering = false;
  state.job = { id: job.id, status: 'done', progress: 100, stage: 'done', result: job.result, error: null, cfgJson, slug, zip: null };
  setBtnBusy($('btn-render'), false);
  $('progress').hidden = true;
  $('render-error').hidden = true;
  $('render-empty').hidden = true;
  renderResult(state.job);
  refreshRenderState();
  toast('Render complete — ready to download');
}

function failJob(msg) {
  clearTimeout(state.pollTimer);
  state.rendering = false;
  if (state.job) {
    state.job.status = 'failed';
    state.job.error = msg;
    state.job.result = null;
  }
  setBtnBusy($('btn-render'), false);
  $('progress').hidden = true;
  showRenderError(msg);
  refreshRenderState();
  toast(msg, 'error');
}

function renderResult(job) {
  const result = job.result;
  const cfg = JSON.parse(job.cfgJson);
  const slug = job.slug || slugOf(cfg.text.name);
  const frames = Math.max(1, Math.round(cfg.animation.duration * FPS));
  const p = result.panels;
  const st = result.static;
  const big = CANVAS.big;
  const small = CANVAS.small;
  const hdBig = { w: Math.round(big.panelW * 1.5), h: Math.round(big.panelH * 1.5) };
  const hdSmall = { w: Math.round(small.panelW * 1.5), h: Math.round(small.panelH * 1.5) };
  const box = $('render-result');
  box.hidden = false;
  box.innerHTML = `
  <div class="res-grid">
    <article class="res-card">
      <header><h3>Animated seal — New Mail</h3><span class="res-meta">HD GIF ${hdBig.w}×${hdBig.h} · ${frames} frames · ${FPS} fps</span></header>
      <div class="res-gif"><img data-res="big-hd" src="${esc(p.big.hd)}" alt="Animated seal for New Mail (HD GIF)" width="${hdBig.w}" height="${hdBig.h}"></div>
      <div class="res-links">
        <a class="btn small" href="${esc(p.big.hd)}" download="${esc(slug)}-newmail-hd.gif">HD GIF 1.5×</a>
        <a class="btn small ghost" href="${esc(p.big.lite)}" download="${esc(slug)}-newmail.gif">Lite GIF 1×</a>
        <a class="btn small ghost" href="${esc(p.big.still)}" download="${esc(slug)}-newmail-still.png">Still PNG 2×</a>
      </div>
    </article>
    <article class="res-card">
      <header><h3>Animated seal — Reply</h3><span class="res-meta">HD GIF ${hdSmall.w}×${hdSmall.h} · ${frames} frames · ${FPS} fps</span></header>
      <div class="res-gif"><img data-res="small-hd" src="${esc(p.small.hd)}" alt="Animated seal for Reply (HD GIF)" width="${hdSmall.w}" height="${hdSmall.h}"></div>
      <div class="res-links">
        <a class="btn small" href="${esc(p.small.hd)}" download="${esc(slug)}-reply-hd.gif">HD GIF 1.5×</a>
        <a class="btn small ghost" href="${esc(p.small.lite)}" download="${esc(slug)}-reply.gif">Lite GIF 1×</a>
        <a class="btn small ghost" href="${esc(p.small.still)}" download="${esc(slug)}-reply-still.png">Still PNG 2×</a>
      </div>
    </article>
  </div>
  <article class="res-card">
    <header><h3>Static signature cards — 2× PNG</h3><span class="res-meta">New Mail ${big.W * 2}×${big.H * 2} · Reply ${small.W * 2}×${small.H * 2}</span></header>
    <div class="res-static"><img data-res="static-big" src="${esc(st.big.url)}" alt="Static New Mail signature card"></div>
    <div class="res-static"><img data-res="static-small" src="${esc(st.small.url)}" alt="Static Reply signature card"></div>
    <div class="res-links">
      <a class="btn small ghost" href="${esc(st.big.url)}" download="${esc(slug)}-newmail-static.png">New Mail PNG</a>
      <a class="btn small ghost" href="${esc(st.small.url)}" download="${esc(slug)}-reply-static.png">Reply PNG</a>
    </div>
  </article>
  <article class="res-card pkg">
    <header><h3>Complete signature package</h3><span class="res-meta">ZIP · Outlook + hosted + email assets + static PNG</span></header>
    <div class="pkg-body">
      <ul>
        <li><b>outlook/</b> HTML + _files for Outlook on Windows (lite GIF, icons)</li>
        <li><b>outlook/HD-optional/</b> same with the sharper 1.5× HD GIF</li>
        <li><b>hosted/</b> webmail HTML with {{ASSET_BASE_URL}} + asset-urls.txt</li>
        <li><b>email-assets/</b> flat HD + lite GIFs, stills and icons for any ESP</li>
        <li><b>static/</b> 2× static PNG cards for print &amp; documents</li>
        <li><b>Install .bat</b>, README.txt and signature.json</li>
      </ul>
      <div class="pkg-cta">
        <button type="button" id="btn-zip" class="btn gold big">Download ZIP package</button>
        <div class="pkg-info" id="pkg-info"></div>
      </div>
    </div>
  </article>`;
  $('btn-zip').addEventListener('click', (e) => downloadZip(e.currentTarget));
  if (job.zip) $('pkg-info').innerHTML = `Last download: <b>${esc(job.zip.name)}</b> · ${esc(fmtBytes(job.zip.size))} · ${Number(job.zip.files) || 0} files`;
}

async function downloadZip(btn) {
  const job = state.job;
  if (!job || job.status !== 'done' || !job.result) {
    toast('Render the signature first.', 'error');
    return;
  }
  const isTop = btn && btn.id === 'btn-download';
  let orig = '';
  if (btn) {
    orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Packaging…';
  }
  if (!isTop) {
    $('progress').hidden = false;
    $('progress-fill').style.width = '40%';
    $('progress-label').textContent = 'Packaging Outlook files, hosted templates & assets…';
  }
  try {
    const r = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: job.id })
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      throw new Error(d.message || 'Export failed.');
    }
    const blob = await r.blob();
    const xf = r.headers.get('X-Export-Filename');
    const cd = r.headers.get('Content-Disposition') || '';
    const m = /filename="?([^";]+)"?/i.exec(cd);
    const name = (xf && xf.trim()) || (m ? m[1] : 'SealCraft-signature.zip');
    job.zip = { name, size: blob.size, files: Number(r.headers.get('X-Export-Files') || 0) };
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    const info = $('pkg-info');
    if (info) info.innerHTML = `Last download: <b>${esc(name)}</b> · ${esc(fmtBytes(blob.size))} · ${job.zip.files} files`;
    toast(`Package ready: ${name}`);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (btn) {
      btn.innerHTML = orig;
      btn.disabled = false;
    }
    if (!isTop) $('progress').hidden = true;
    refreshRenderState();
  }
}

// ---------------------------------------------------------------------------
// AI assistant + copywriter
// ---------------------------------------------------------------------------
async function runAiDesign() {
  const prompt = $('ai-prompt').value.trim();
  if (!prompt) {
    $('ai-prompt').focus();
    toast('Describe the signature you want first.', 'error');
    return;
  }
  if (state.aiBusy) return;
  state.aiBusy = true;
  const btn = $('btn-ai-design');
  setBtnBusy(btn, true, 'Designing…');
  try {
    const r = await fetch('/api/ai/design', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: effectiveCfg(), prompt })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.message || 'The AI design request failed.');
    loadConfig(data.config, { immediate: true, keepAi: true });
    const out = $('ai-design-out');
    out.hidden = false;
    out.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'ai-out-head';
    const sp = document.createElement('span');
    sp.className = 'ai-spark';
    sp.textContent = '\u2726';
    const prov = document.createElement('span');
    prov.className = 'ai-prov';
    prov.textContent = data.provider || 'SealCraft built-in';
    const model = document.createElement('span');
    model.className = 'ai-model';
    model.textContent = data.model || '';
    head.append(sp, prov, model);
    const p = document.createElement('p');
    p.textContent = data.explanation || 'Design updated from your request.';
    out.append(head, p);
    toast('AI design applied');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    state.aiBusy = false;
    setBtnBusy(btn, false);
  }
}

async function runAiCopy() {
  if (state.aiBusy) return;
  const kind = $('copy-kind').value === 'greeting' ? 'greeting' : 'tagline';
  const tone = $('copy-tone').value;
  const prompt = $('copy-prompt').value.trim();
  state.aiBusy = true;
  const btn = $('btn-ai-copy');
  setBtnBusy(btn, true, 'Writing…');
  try {
    const r = await fetch('/api/ai/copy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: effectiveCfg(), kind, tone, prompt })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.message || 'The copywriter request failed.');
    renderCopyOptions(data, kind);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    state.aiBusy = false;
    setBtnBusy(btn, false);
  }
}

function renderCopyOptions(data, kind) {
  const out = $('copy-out');
  out.hidden = false;
  out.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'copy-head';
  const hb = document.createElement('b');
  hb.textContent = kind === 'greeting' ? 'Pick a greeting — click to apply' : 'Pick a tagline — click to apply';
  const hs = document.createElement('span');
  hs.textContent = `${data.provider || ''}${data.model ? ' · ' + data.model : ''}`;
  head.append(hb, hs);
  out.appendChild(head);
  const opts = Array.isArray(data.options) ? data.options : [];
  if (!opts.length) {
    const em = document.createElement('div');
    em.className = 'fine';
    em.textContent = 'No options came back — try again or pick another tone.';
    out.appendChild(em);
    return;
  }
  for (const o of opts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'copy-opt';
    b.title = 'Click to apply to the signature';
    const l1 = document.createElement('b');
    l1.textContent = o.line1 || '';
    const l2 = document.createElement('i');
    l2.textContent = o.line2 || '';
    b.append(l1, l2);
    b.addEventListener('click', () => applyCopy(kind, o));
    out.appendChild(b);
  }
}

function applyCopy(kind, o) {
  const cfg = effectiveCfg();
  if (kind === 'greeting') {
    cfg.message = 'greeting';
    cfg.text.greeting1 = o.line1 || '';
    cfg.text.greeting2 = o.line2 || '';
  } else {
    cfg.message = 'tagline';
    cfg.text.tagline1 = o.line1 || '';
    cfg.text.tagline2 = o.line2 || '';
  }
  state.cfg = cfg;
  syncInputs();
  commit({ immediate: true });
  toast(kind === 'greeting' ? 'Greeting applied' : 'Tagline applied');
}

// ---------------------------------------------------------------------------
// image uploads (client-side resize + validation)
// ---------------------------------------------------------------------------
async function processImage(file, { max = 720, square = false, mime = 'image/jpeg', q = 0.88, maxBytes }) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Please choose a PNG, JPG or WebP image.');
  if (file.size > 14 * 1024 * 1024) throw new Error('That image is too large — please pick one under 14 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('Could not read that image file.'));
      im.src = url;
    });
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih) throw new Error('That image appears to be empty.');
    let sx = 0, sy = 0, sw = iw, sh = ih;
    if (square) {
      const d = Math.min(iw, ih);
      sx = (iw - d) / 2;
      sy = (ih - d) / 2;
      sw = sh = d;
    }
    const scale = Math.min(1, max / Math.max(sw, sh));
    const cw = Math.max(1, Math.round(sw * scale));
    const ch = Math.max(1, Math.round(sh * scale));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    let out = c.toDataURL(mime, q);
    for (const nq of [0.78, 0.68, 0.58]) {
      if (out.length * 0.75 <= maxBytes) break;
      out = c.toDataURL(mime, nq);
    }
    if (out.length * 0.75 > maxBytes) throw new Error('That image is still too large after resizing — try a smaller one.');
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function onPortraitFile(file) {
  if (!file) return;
  try {
    const dataUrl = await processImage(file, { max: 720, square: true, mime: 'image/jpeg', q: 0.88, maxBytes: LIMITS.portraitBytes });
    state.cfg.animation.portrait = dataUrl;
    commit({ immediate: true });
    toast('Portrait added');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function onCrestFile(file) {
  if (!file) return;
  try {
    const keepPng = file.type === 'image/png' || file.type === 'image/webp';
    const dataUrl = await processImage(file, { max: 420, square: false, mime: keepPng ? 'image/png' : 'image/jpeg', q: 0.9, maxBytes: LIMITS.crestBytes });
    state.cfg.brand.crestImage = dataUrl;
    commit({ immediate: true });
    toast('Crest image added');
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---------------------------------------------------------------------------
// import / export / share / examples
// ---------------------------------------------------------------------------
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function exportJson() {
  const cfg = effectiveCfg();
  downloadBlob(new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' }), `sealcraft-${slugOf(cfg.text.name)}.json`);
  toast('signature.json saved');
}

async function importJsonFile(file) {
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    toast('That file is too large to be a signature design.', 'error');
    return;
  }
  try {
    const obj = JSON.parse(await file.text());
    const cfg = obj && obj.config && typeof obj.config === 'object' ? obj.config : obj;
    if (!cfg || typeof cfg !== 'object' || (!cfg.text && !cfg.animation && !cfg.template)) throw new Error('That file does not look like a SealCraft signature.json design.');
    loadConfig(cfg, { immediate: true });
    toast('Design imported');
  } catch (err) {
    toast(err instanceof SyntaxError ? 'That file is not valid JSON.' : err.message, 'error');
  }
}

async function shareLink() {
  const cfg = effectiveCfg();
  const build = (c) => `${location.origin}${location.pathname}#d=${encodeShare(c)}`;
  let link = build(cfg);
  let note = 'Share link copied to clipboard';
  if (link.length > 11000) {
    const slim = { ...cfg, animation: { ...cfg.animation, portrait: null }, brand: { ...cfg.brand, crestImage: null } };
    link = build(slim);
    note = 'Share link copied without the uploaded images (too large for a URL)';
  }
  let copied = false;
  try {
    await navigator.clipboard.writeText(link);
    copied = true;
  } catch { /* fall through */ }
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = link;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      ta.remove();
    } catch { copied = false; }
  }
  if (copied) toast(note);
  else window.prompt('Copy this share link:', link);
}

async function loadExample(name) {
  try {
    const r = await fetch('/api/examples/' + encodeURIComponent(name));
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.config) throw new Error(data.message || 'Could not load the example.');
    loadConfig(data.config, { immediate: true });
    toast(name === 'festive' ? 'Festive example loaded' : 'Atcose example loaded');
  } catch (err) {
    if (!state.cfg) loadConfig(blankConfig(), { immediate: true });
    toast(err.message, 'error');
  }
}

function startNew() {
  const tpl = state.cfg ? effectiveCfg().template : 'aurora-seal';
  loadConfig(blankConfig(tpl), { immediate: true });
  toast('New blank signature — fill in your details');
}

// ---------------------------------------------------------------------------
// status chip
// ---------------------------------------------------------------------------
async function refreshStatus() {
  try {
    const r = await fetch('/api/status');
    if (!r.ok) throw new Error('status ' + r.status);
    state.status = await r.json();
    updateStatusChip();
  } catch {
    $('ai-chip-text').textContent = 'Server offline';
    $('ai-chip').classList.add('warn');
  }
}

function updateStatusChip() {
  const st = state.status;
  if (!st) return;
  const ai = st.ai || {};
  const chip = $('ai-chip');
  $('ai-chip-text').textContent = `AI: ${ai.headline || 'Built-in'}`;
  chip.title = (ai.providers || []).map((p) => `${p.label}: ${p.available ? 'available' : 'not configured'}${p.model ? ' · ' + p.model : ''}`).join('\n');
  if (st.render && st.render.ffmpeg === false) {
    $('ai-chip-text').textContent = 'GIF encoder unavailable';
    chip.classList.add('warn');
    chip.title = 'ffmpeg was not found on the server — animated GIF rendering is disabled.';
  }
  $('sidebar-foot').textContent = `SealCraft Studio v${st.version || '1.0'} — hybrid animated signature: GIF seal panel + live HTML card.`;
}

// ---------------------------------------------------------------------------
// wiring
// ---------------------------------------------------------------------------
function wireEvents() {
  // top bar
  $('btn-example-atcose').addEventListener('click', () => loadExample('atcose'));
  $('btn-example-festive').addEventListener('click', () => loadExample('festive'));
  $('btn-new').addEventListener('click', startNew);
  $('btn-import').addEventListener('click', () => $('file-import').click());
  $('file-import').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    importJsonFile(f);
  });
  $('btn-export-json').addEventListener('click', exportJson);
  $('btn-share').addEventListener('click', shareLink);
  $('btn-render').addEventListener('click', startRender);
  $('btn-download').addEventListener('click', (e) => downloadZip(e.currentTarget));

  // stage size tabs
  for (const btn of document.querySelectorAll('.stage-head .seg-btn')) {
    btn.addEventListener('click', () => {
      if (state.size === btn.dataset.size) return;
      state.size = btn.dataset.size;
      saveLocal();
      refreshDynamic();
      schedulePreview({ immediate: true });
      fitPreview();
    });
  }

  // message mode
  for (const btn of document.querySelectorAll('#msg-mode .seg-btn')) {
    btn.addEventListener('click', () => {
      state.cfg.message = btn.dataset.mode === 'greeting' ? 'greeting' : 'tagline';
      $('copy-kind').value = state.cfg.message;
      commit({ immediate: true });
    });
  }

  // text fields
  for (const [id, key] of Object.entries(TEXT_FIELDS)) {
    $(id).addEventListener('input', (e) => {
      state.cfg.text[key] = e.target.value;
      commit();
    });
  }

  // links + socials
  $('l-website').addEventListener('input', (e) => {
    state.cfg.links.website = e.target.value;
    commit();
  });
  $('l-cc').addEventListener('input', (e) => {
    const v = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (e.target.value !== v) e.target.value = v;
    state.cfg.links.countryCode = v;
    commit();
  });
  for (const n of SOCIALS) {
    $('l-' + n).addEventListener('input', (e) => {
      state.cfg.links[n] = e.target.value;
      commit();
    });
    $('s-' + n).addEventListener('change', (e) => {
      state.cfg.social[n] = e.target.checked;
      commit({ immediate: true });
    });
  }

  // brand
  $('b-crestRing').addEventListener('input', (e) => {
    const v = e.target.value.toUpperCase();
    if (e.target.value !== v) e.target.value = v;
    state.cfg.brand.crestRing = v;
    commit();
  });
  $('b-crestMonogram').addEventListener('input', (e) => {
    const v = e.target.value.toUpperCase();
    if (e.target.value !== v) e.target.value = v;
    state.cfg.brand.crestMonogram = v;
    commit();
  });
  $('btn-crest').addEventListener('click', () => $('file-crest').click());
  $('file-crest').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    onCrestFile(f);
  });
  $('btn-crest-clear').addEventListener('click', () => {
    state.cfg.brand.crestImage = null;
    commit({ immediate: true });
    toast('Crest image removed');
  });

  // animation
  $('a-ringText').addEventListener('input', (e) => {
    state.cfg.animation.ringText = e.target.value;
    commit();
  });
  $('a-phrases').addEventListener('input', (e) => {
    state.cfg.animation.phrases = e.target.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    commit();
  });
  $('a-monogram').addEventListener('input', (e) => {
    const v = e.target.value.toUpperCase();
    if (e.target.value !== v) e.target.value = v;
    state.cfg.animation.monogram = v;
    commit();
  });
  $('a-monogram').addEventListener('blur', () => {
    const m = effectiveCfg().animation.monogram;
    $('a-monogram').value = m;
  });
  $('a-duration').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    state.cfg.animation.duration = v;
    $('a-duration-val').textContent = `${v}s`;
    commit();
  });
  $('a-accent-pick').addEventListener('input', (e) => {
    state.cfg.animation.accent = e.target.value;
    commit();
  });
  $('btn-accent-clear').addEventListener('click', () => {
    state.cfg.animation.accent = '';
    commit({ immediate: true });
  });
  $('btn-portrait').addEventListener('click', () => $('file-portrait').click());
  $('file-portrait').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    onPortraitFile(f);
  });
  $('btn-portrait-clear').addEventListener('click', () => {
    state.cfg.animation.portrait = null;
    commit({ immediate: true });
    toast('Portrait removed');
  });

  // AI
  $('btn-ai-design').addEventListener('click', runAiDesign);
  $('btn-ai-copy').addEventListener('click', runAiCopy);
  $('ai-prompt').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') runAiDesign();
  });

  // layout
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => fitPreview()).observe($('desk'));
  }
  window.addEventListener('resize', fitPreview);
}

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------
async function boot() {
  renderTemplates();
  renderEngines();
  wireEvents();
  refreshStatus();

  const shared = readHashConfig();
  if (shared) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch { /* ignore */ }
    loadConfig(shared, { immediate: true });
    toast('Shared design loaded');
    return;
  }
  const saved = readLocal();
  if (saved) {
    loadConfig(saved.cfg, { size: saved.size, immediate: true });
    return;
  }
  await loadExample('atcose');
}

boot().catch((err) => {
  console.error(err);
  toast('Failed to start: ' + (err && err.message ? err.message : err), 'error');
});
