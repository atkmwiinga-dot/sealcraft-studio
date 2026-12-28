// AI assistant: provider chain (Anthropic -> custom OpenAI-compatible -> free Pollinations gateway)
// with a deterministic built-in design/copy engine that always answers, even offline.
import { AI_CONFIG } from './config.js';
import { mergeConfig, normalizeConfig, LIMITS, SOCIAL_NETS, initialsOf } from '../shared/schema.js';
import { TEMPLATES, ANIMATIONS, FEATURE_IDS, getTemplate, getAnimation, hasTemplate, hasAnimation } from '../shared/presets.js';

const TONES = ['professional', 'warm', 'festive', 'bold', 'minimal', 'friendly'];

// ---------------------------------------------------------------------------
// Provider chain
// ---------------------------------------------------------------------------

let anthropicDisabled = false;
let lastRemote = null; // { provider, model, at }

const PROVIDER_LABELS = {
  anthropic: 'Anthropic Claude',
  custom: 'Custom LLM',
  pollinations: 'Free AI gateway',
  builtin: 'SealCraft built-in'
};

async function postJson(url, headers, body, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { ok: res.ok, status: res.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

async function callAnthropic({ system, user, maxTokens }) {
  const r = await postJson(
    'https://api.anthropic.com/v1/messages',
    { 'x-api-key': AI_CONFIG.anthropicKey, 'anthropic-version': '2023-06-01' },
    { model: AI_CONFIG.anthropicModel, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] },
    22000
  );
  if (!r.ok) {
    const msg = (r.json && r.json.error && r.json.error.message) || r.text.slice(0, 200);
    if (r.status === 401 || r.status === 403 || (r.status === 400 && /credit|billing|balance|quota|permission|payment/i.test(String(msg)))) anthropicDisabled = true;
    throw new Error(`anthropic ${r.status}: ${msg}`);
  }
  const blocks = (r.json && r.json.content) || [];
  const text = blocks.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n').trim();
  if (!text) throw new Error('anthropic returned no text');
  return { text, provider: 'anthropic', model: AI_CONFIG.anthropicModel };
}

function openaiEndpoint(base) {
  const b = String(base || '').replace(/\/+$/, '');
  if (/\/chat\/completions$/.test(b)) return b;
  if (/\/(v\d+|openai|api)$/.test(b)) return b + '/chat/completions';
  return b + '/v1/chat/completions';
}

async function callOpenAICompat({ system, user, maxTokens }) {
  const headers = {};
  if (AI_CONFIG.llmApiKey) headers.authorization = `Bearer ${AI_CONFIG.llmApiKey}`;
  const model = AI_CONFIG.llmModel || 'default';
  const r = await postJson(
    openaiEndpoint(AI_CONFIG.llmBaseUrl),
    headers,
    { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: maxTokens, temperature: 0.7 },
    22000
  );
  if (!r.ok) throw new Error(`custom llm ${r.status}: ${r.text.slice(0, 200)}`);
  const text = (((r.json && r.json.choices) || [])[0]?.message?.content || '').trim();
  if (!text) throw new Error('custom llm returned no text');
  return { text, provider: 'custom', model };
}

async function callPollinations({ system, user, maxTokens }, model) {
  const r = await postJson(
    'https://text.pollinations.ai/openai',
    { referer: 'sealcraft-studio' },
    { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: maxTokens, temperature: 0.7, private: true },
    26000
  );
  if (!r.ok) throw new Error(`pollinations ${r.status}: ${r.text.slice(0, 160)}`);
  const text = (((r.json && r.json.choices) || [])[0]?.message?.content || '').trim();
  if (!text) throw new Error('pollinations returned no text');
  return { text, provider: 'pollinations', model };
}

// Tries every configured remote provider in order; returns null when all fail / remote is disabled.
async function runChain({ system, user, maxTokens }) {
  if (AI_CONFIG.disableRemote) return null;
  const attempts = [];
  if (AI_CONFIG.anthropicKey && !anthropicDisabled) attempts.push(() => callAnthropic({ system, user, maxTokens }));
  if (AI_CONFIG.llmBaseUrl) attempts.push(() => callOpenAICompat({ system, user, maxTokens }));
  attempts.push(() => callPollinations({ system, user, maxTokens }, 'openai'));
  attempts.push(() => callPollinations({ system, user, maxTokens }, 'openai-fast'));
  for (const fn of attempts) {
    try {
      const r = await fn();
      lastRemote = { provider: r.provider, model: r.model, at: new Date().toISOString() };
      return r;
    } catch { /* next provider */ }
  }
  return null;
}

function extractJson(text) {
  if (!text) return null;
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(s); } catch { /* try substring */ }
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try { return JSON.parse(s.slice(a, b + 1)); } catch { /* give up */ }
  }
  return null;
}

export function aiStatus() {
  const providers = [
    { id: 'anthropic', label: PROVIDER_LABELS.anthropic, available: !!AI_CONFIG.anthropicKey && !anthropicDisabled, model: AI_CONFIG.anthropicModel },
    { id: 'custom', label: PROVIDER_LABELS.custom, available: !!AI_CONFIG.llmBaseUrl, model: AI_CONFIG.llmModel || '' },
    { id: 'pollinations', label: PROVIDER_LABELS.pollinations, available: !AI_CONFIG.disableRemote, model: 'openai' },
    { id: 'builtin', label: PROVIDER_LABELS.builtin, available: true, model: 'rules-v1' }
  ];
  const first = providers.find((p) => p.available && p.id !== 'builtin') || providers[providers.length - 1];
  return { headline: first.label, primary: first.id, providers, lastRemote };
}

// ---------------------------------------------------------------------------
// Prompt building (remote LLMs)
// ---------------------------------------------------------------------------

const SCHEMA_GUIDE = `Return ONLY a JSON object: {"patch": {...}, "explanation": "..."}.
"patch" is a PARTIAL config using only these keys (omit anything you do not want to change):
{
  "template": one of ${TEMPLATES.map((t) => `"${t.id}" (${t.name} — ${t.desc})`).join('; ')},
  "message": "tagline" | "greeting",
  "text": { "name", "badge", "role", "tagline1", "tagline2", "greeting1", "greeting2", "socialLabel", "mobile1", "mobile2", "email", "website", "station1", "station2" },
  "social": { "youtube": bool, "facebook": bool, "linkedin": bool, "x": bool },
  "brand": { "crestMonogram", "crestRing" },
  "animation": {
    "type": one of ${ANIMATIONS.map((a) => `"${a.id}" (${a.name}: ${a.hint})`).join('; ')},
    "monogram", "ringText", "phrases": [up to 5 short strings], "duration": 6..14,
    "accent": "" or "#rrggbb",
    "features": { ${FEATURE_IDS.map((f) => `"${f}": bool`).join(', ')} }
  }
}
Rules:
- Character limits: name<=${LIMITS.name}, badge<=${LIMITS.badge}, role<=${LIMITS.role}, tagline1/2<=${LIMITS.tagline}, greeting1/2<=${LIMITS.greeting}, socialLabel<=${LIMITS.socialLabel}, mobile/email/website/station keep short (email<=${LIMITS.email}, website<=${LIMITS.website}, station<=${LIMITS.station}), ringText<=${LIMITS.ringText}, each phrase<=${LIMITS.phrase} (max ${LIMITS.phrasesMax} phrases), monogram<=4 chars.
- tagline lines are a brand slogan (2 lines, title case, no emoji, no quotes). greeting lines are a seasonal greeting where line1 is the wish and line2 starts with "&".
- If you change animation.type, include the FULL features map: set the chosen engine's default features to true, others false; then adjust for the user's wishes. The 16 feature ids are: ${FEATURE_IDS.join(', ')}. Engine default features: ${ANIMATIONS.map((a) => `${a.id}=[${a.features.join(',')}]`).join('; ')}. Only seal-swirl uses snow/starFlakes.
- Never include portrait, crestImage, links, or any key not listed above.
- Preserve the user's existing details unless the prompt gives new ones.
- explanation: 1-2 friendly sentences describing what you changed and why (plain text, <= 400 chars).`;

function cfgSummary(cfg) {
  return JSON.stringify(
    {
      template: cfg.template,
      message: cfg.message,
      text: cfg.text,
      social: cfg.social,
      brand: { crestMonogram: cfg.brand.crestMonogram, crestRing: cfg.brand.crestRing },
      animation: {
        type: cfg.animation.type,
        monogram: cfg.animation.monogram,
        ringText: cfg.animation.ringText,
        phrases: cfg.animation.phrases,
        duration: cfg.animation.duration,
        accent: cfg.animation.accent,
        features: Object.fromEntries(FEATURE_IDS.filter((f) => cfg.animation.features[f]).map((f) => [f, true]))
      }
    },
    null,
    1
  );
}

// ---------------------------------------------------------------------------
// Patch sanitising
// ---------------------------------------------------------------------------

const TEXT_KEYS = ['name', 'badge', 'role', 'tagline1', 'tagline2', 'greeting1', 'greeting2', 'socialLabel', 'mobile1', 'mobile2', 'email', 'website', 'station1', 'station2'];

function completeFeatures(animPatch, cfg) {
  const base = cfg.animation.features || {};
  const typeChanged = animPatch && typeof animPatch.type === 'string' && hasAnimation(animPatch.type) && animPatch.type !== cfg.animation.type;
  const type = animPatch && typeof animPatch.type === 'string' && hasAnimation(animPatch.type) ? animPatch.type : cfg.animation.type;
  const engine = getAnimation(type);
  const given = animPatch && animPatch.features && typeof animPatch.features === 'object' ? animPatch.features : null;
  if (!typeChanged && !given) return undefined;
  const out = {};
  for (const id of FEATURE_IDS) {
    if (given && typeof given[id] === 'boolean') out[id] = given[id];
    else if (typeChanged) out[id] = engine.features.includes(id);
    else out[id] = !!base[id];
  }
  return out;
}

function cleanPatch(raw, cfg) {
  const patch = {};
  if (!raw || typeof raw !== 'object') return patch;
  if (typeof raw.template === 'string' && hasTemplate(raw.template)) patch.template = raw.template;
  if (raw.message === 'tagline' || raw.message === 'greeting') patch.message = raw.message;
  if (raw.text && typeof raw.text === 'object') {
    const t = {};
    for (const k of TEXT_KEYS) if (typeof raw.text[k] === 'string') t[k] = raw.text[k];
    if (Object.keys(t).length) patch.text = t;
  }
  if (raw.social && typeof raw.social === 'object') {
    const s = {};
    for (const n of SOCIAL_NETS) if (typeof raw.social[n] === 'boolean') s[n] = raw.social[n];
    if (Object.keys(s).length) patch.social = s;
  }
  if (raw.brand && typeof raw.brand === 'object') {
    const b = {};
    if (typeof raw.brand.crestMonogram === 'string') b.crestMonogram = raw.brand.crestMonogram;
    if (typeof raw.brand.crestRing === 'string') b.crestRing = raw.brand.crestRing;
    if (Object.keys(b).length) patch.brand = b;
  }
  if (raw.animation && typeof raw.animation === 'object') {
    const a = {};
    if (typeof raw.animation.type === 'string' && hasAnimation(raw.animation.type)) a.type = raw.animation.type;
    if (typeof raw.animation.monogram === 'string') a.monogram = raw.animation.monogram;
    if (typeof raw.animation.ringText === 'string') a.ringText = raw.animation.ringText;
    if (typeof raw.animation.phrases === 'string' || Array.isArray(raw.animation.phrases)) a.phrases = raw.animation.phrases;
    if (raw.animation.duration !== undefined && Number.isFinite(Number(raw.animation.duration))) a.duration = Number(raw.animation.duration);
    if (typeof raw.animation.accent === 'string') a.accent = raw.animation.accent;
    if (raw.animation.features && typeof raw.animation.features === 'object') {
      const f = {};
      for (const id of FEATURE_IDS) if (typeof raw.animation.features[id] === 'boolean') f[id] = raw.animation.features[id];
      a.features = f;
    }
    const full = completeFeatures(a, cfg);
    if (full) a.features = full;
    if (Object.keys(a).length) patch.animation = a;
  }
  return patch;
}

function applyPatch(cfg, patch) {
  return mergeConfig(cfg, patch);
}

// A remote patch only overrides the built-in floor where it actually changes the
// current value; echoing the existing value back means "I did not touch this".
function normVal(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim().toLowerCase()).join('|');
  return String(v == null ? '' : v).trim().toLowerCase();
}

function changedFrom(v, cur) {
  return normVal(v) !== normVal(cur);
}

export function mergeRemoteOverFloor(cfg, floor, remote) {
  const out = { ...floor };
  const curT = cfg.text;
  const curA = cfg.animation;
  const fb = floor.animation || {};
  const rb = remote.animation || {};

  if (remote.template && (changedFrom(remote.template, cfg.template) || !floor.template)) out.template = remote.template;
  if (remote.message && (changedFrom(remote.message, cfg.message) || !floor.message)) out.message = remote.message;

  const text = { ...(floor.text || {}) };
  if (remote.text) {
    for (const [k, v] of Object.entries(remote.text)) {
      if (k in text && !changedFrom(v, curT[k])) continue;
      if (!changedFrom(v, curT[k])) continue;
      text[k] = v;
    }
  }
  if (Object.keys(text).length) out.text = text;
  if (remote.social) out.social = { ...(floor.social || {}), ...remote.social };
  if (floor.brand || remote.brand) out.brand = { ...(floor.brand || {}), ...(remote.brand || {}) };

  const anim = { ...fb };
  const finalType = rb.type && (changedFrom(rb.type, curA.type) || !fb.type) ? rb.type : fb.type || curA.type;
  anim.type = finalType;
  const remoteTypeChanged = !!rb.type && changedFrom(rb.type, curA.type);

  let floorFeat;
  if (finalType === fb.type && fb.features) floorFeat = fb.features;
  else {
    floorFeat = {};
    for (const id of FEATURE_IDS) floorFeat[id] = getAnimation(finalType).features.includes(id);
    if (fb.features) {
      if (fb.features.snow) floorFeat.snow = true;
      if (fb.features.starFlakes) floorFeat.starFlakes = true;
    }
  }
  const curFeat = curA.features || {};
  const feat = { ...floorFeat };
  if (rb.features) {
    for (const id of FEATURE_IDS) {
      if (typeof rb.features[id] !== 'boolean') continue;
      if (floorFeat[id] === true && (id === 'snow' || id === 'starFlakes')) continue;
      if (rb.features[id] === floorFeat[id]) continue;
      if (rb.features[id] === !!curFeat[id] && !remoteTypeChanged) continue;
      feat[id] = rb.features[id];
    }
  }
  anim.features = feat;

  for (const k of ['monogram', 'ringText', 'accent']) {
    if (typeof rb[k] !== 'string') continue;
    if (fb[k] === undefined || changedFrom(rb[k], curA[k])) anim[k] = rb[k];
  }
  if (rb.phrases !== undefined && (fb.phrases === undefined || changedFrom(rb.phrases, curA.phrases))) anim.phrases = rb.phrases;
  if (rb.duration !== undefined && Number.isFinite(Number(rb.duration)) && (fb.duration === undefined || Number(rb.duration) !== Number(curA.duration))) anim.duration = rb.duration;

  out.animation = anim;
  return out;
}

// Deterministic, truthful summary of whatever patch ends up being applied.
function explainPatch(cfg, prompt, patch) {
  const p = String(prompt || '');
  const festive = isFestive(p);
  const animId = patch.animation && patch.animation.type ? patch.animation.type : cfg.animation.type;
  const anim = getAnimation(animId);
  const tpl = getTemplate(patch.template || cfg.template);
  const bits = [];
  if ((patch.template || cfg.template) !== cfg.template) bits.push(`the ${tpl.name} template`);
  if (patch.animation && patch.animation.type && patch.animation.type !== cfg.animation.type) {
    const dur = patch.animation.duration !== undefined ? patch.animation.duration : cfg.animation.duration;
    bits.push(`the ${anim.name} animation (${dur}s loop)`);
  }
  const pt = patch.text || {};
  if (pt.name && pt.name !== cfg.text.name) bits.push(`your name “${pt.name}”`);
  if (pt.role && pt.role !== cfg.text.role) bits.push(`role “${shorten(pt.role, 40)}”`);
  const message = patch.message || cfg.message;
  if (message === 'greeting' && pt.greeting1) bits.push(festive ? 'festive greeting copy' : 'greeting copy');
  else if ((pt.tagline1 && pt.tagline1 !== cfg.text.tagline1) || (pt.tagline2 && pt.tagline2 !== cfg.text.tagline2)) bits.push('new tagline copy');
  const accent = patch.animation && patch.animation.accent ? patch.animation.accent : '';
  if (accent) bits.push(`accent ${accent}`);
  const ex = (patch.animation && patch.animation.features) || cfg.animation.features;
  const on = FEATURE_IDS.filter((id) => ex[id] && anim.features.includes(id));
  const snow = ex.snow || ex.starFlakes ? ' with snow' + (ex.starFlakes ? ' and star-flakes' : '') : '';
  let explanation;
  if (bits.length) explanation = `I set up ${bits.join(', ')}. Active effects: ${on.join(', ') || 'none'}${snow}.`;
  else explanation = `Kept your current template but tuned the ${anim.name} animation${snow} (${on.join(', ') || 'minimal effects'}).`;
  if (/\b(pro|business|corporate|company|professional)\b/i.test(p) && !bits.length) explanation += ' Copy stays professional and concise.';
  return explanation.slice(0, 600);
}

// ---------------------------------------------------------------------------
// Public: design
// ---------------------------------------------------------------------------

export async function design(cfgInput, promptInput) {
  const cfg = normalizeConfig(cfgInput);
  const prompt = String(promptInput || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
  if (!prompt) {
    return { config: cfg, patch: {}, explanation: 'Describe the signature you want and I will design it for you.', provider: PROVIDER_LABELS.builtin, model: 'rules-v1' };
  }

  const remote = await runChain({
    system: `You are SealCraft Studio's expert email-signature designer. You design hybrid animated signatures: an animated seal panel (GIF) on the left and an Outlook-safe HTML card on the right (name, role, tagline or greeting, contact details, social icons, optional crest).\n${SCHEMA_GUIDE}`,
    user: `Current configuration:\n${cfgSummary(cfg)}\n\nUser request:\n${prompt}`,
    maxTokens: 1600
  });

  if (remote) {
    const parsed = extractJson(remote.text);
    if (parsed && parsed.patch && typeof parsed.patch === 'object') {
      const remotePatch = cleanPatch(parsed.patch, cfg);
      if (Object.keys(remotePatch).length) {
        // The built-in heuristic is the quality floor: remote LLMs refine what they
        // actually change, but never blank out details the prompt clearly asked for
        // (role, greeting mode, snow, duration…) by echoing the old value back.
        const floor = builtinDesign(cfg, prompt);
        const patch = mergeRemoteOverFloor(cfg, floor.patch, remotePatch);
        const merged = applyPatch(cfg, patch);
        const explanation = explainPatch(cfg, prompt, patch);
        return { config: merged, patch, explanation, provider: PROVIDER_LABELS[remote.provider], model: remote.model };
      }
    }
  }

  const b = builtinDesign(cfg, prompt);
  const merged = applyPatch(cfg, b.patch);
  return { config: merged, patch: b.patch, explanation: b.explanation, provider: PROVIDER_LABELS.builtin, model: 'rules-v1' };
}

// ---------------------------------------------------------------------------
// Public: copy
// ---------------------------------------------------------------------------

export async function copy(cfgInput, opts = {}) {
  const cfg = normalizeConfig(cfgInput);
  const kind = opts.kind === 'greeting' || opts.mode === 'greeting' ? 'greeting' : 'tagline';
  const tone = TONES.includes(opts.tone) ? opts.tone : 'professional';
  const prompt = String(opts.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  const maxLen = kind === 'greeting' ? LIMITS.greeting : LIMITS.tagline;

  const remote = await runChain({
    system: `You are SealCraft Studio's copywriter for professional email signatures. Write ${kind === 'greeting' ? 'seasonal greeting' : 'brand tagline'} copy. Return ONLY JSON: {"options":[{"line1":"...","line2":"..."}]} with exactly 4 options. Rules: line1 and line2 each <= ${maxLen} characters; ${kind === 'greeting' ? 'line1 is a warm seasonal wish and line2 starts with "&" as a continuation' : 'the two lines together form a short brand slogan'}; title case, no emoji, no quotes, no trailing punctuation; tone: ${tone}; keep it specific and original, never generic filler.`,
    user: `Name: ${cfg.text.name}\nRole: ${cfg.text.role}\nCompany/Station: ${cfg.text.station1}, ${cfg.text.station2}\nWebsite: ${cfg.text.website}\nCurrent mode: ${cfg.message}\n${prompt ? 'Extra instructions: ' + prompt : ''}`,
    maxTokens: 700
  });

  const options = [];
  let remoteUsed = false;
  if (remote) {
    const parsed = extractJson(remote.text);
    const list = parsed && Array.isArray(parsed.options) ? parsed.options : [];
    for (const o of list) {
      const line1 = polishCopy(cleanLine(o && o.line1, maxLen));
      const line2 = polishCopy(cleanLine(o && o.line2, maxLen));
      if (line1 && !options.some((x) => x.line1.toLowerCase() === line1.toLowerCase())) options.push({ line1, line2 });
      if (options.length >= 4) break;
    }
    remoteUsed = options.length > 0;
  }
  const builtin = builtinCopyOptions(cfg, { kind, tone, prompt });
  for (const o of builtin) {
    if (options.length >= 4) break;
    if (!options.some((x) => x.line1.toLowerCase() === o.line1.toLowerCase())) options.push(o);
  }
  const provider = remoteUsed ? PROVIDER_LABELS[remote.provider] : PROVIDER_LABELS.builtin;
  return { options: options.slice(0, 4), provider, model: remoteUsed ? remote.model : 'rules-v1', kind, tone };
}

function cleanLine(v, max) {
  let s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  s = s.replace(/^["'\u201c\u201d\u2018\u2019]+|["'\u201c\u201d\u2018\u2019]+$/g, '').trim();
  if (s.length > max) s = s.slice(0, max).trim();
  return s;
}

const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'for', 'of', 'to', 'in', 'on', 'at', 'with', 'from', 'your', 'our', 'this', 'that']);

// Free gateways drift on style: stale years and all-lowercase lines. Bring copy
// back in line with the rest of the app (current year, title case).
function polishCopy(s) {
  if (!s) return s;
  const year = String(new Date().getFullYear());
  let out = s.replace(/\b(19|20)\d{2}\b/g, (y) => (Number(y) < Number(year) ? year : y));
  const letters = out.replace(/[^A-Za-z]/g, '');
  const uppers = (letters.match(/[A-Z]/g) || []).length;
  if (!letters || uppers > 1) return out;
  out = out
    .split(' ')
    .map((w, i) => {
      const bare = w.replace(/^[^A-Za-z]+/, '').toLowerCase();
      if (i > 0 && SMALL_WORDS.has(bare)) return w.toLowerCase();
      return w.replace(/[A-Za-z]+/g, (m) => m[0].toUpperCase() + m.slice(1));
    })
    .join(' ');
  return out;
}

// ---------------------------------------------------------------------------
// Built-in deterministic engine
// ---------------------------------------------------------------------------

const TAGLINE_LIB = {
  professional: [
    ['Committed to Excellence', 'Dedicated to Your Success'],
    ['Professional Service', 'Lasting Relationships'],
    ['Precision. Integrity. Results.', 'Your Success, Our Priority'],
    ['Trusted Expertise', 'Delivering Real Value']
  ],
  warm: [
    ['Here to Help, Always', 'With Warm Regards'],
    ['Serving You with Care', 'Building Brighter Tomorrows'],
    ['A Helping Hand', 'Whenever You Need One'],
    ['Care in Every Detail', 'Service from the Heart']
  ],
  festive: [
    ["Season's Greetings", '& Best Wishes for the New Year'],
    ['Warm Wishes This Season', '& Joy Throughout the Year'],
    ['Peace, Joy & Prosperity', 'For You and Your Family'],
    ['Wishing You a Merry Christmas', '& a Bright New Year']
  ],
  bold: [
    ['Think Bold. Act Now.', 'Results That Speak.'],
    ['Lead the Way', 'Own Every Moment'],
    ['Built to Win', 'Driven by Purpose'],
    ['Make It Happen', 'No Excuses. Just Results.']
  ],
  minimal: [
    ['Simple. Clear. Done.', 'Nothing More, Nothing Less'],
    ['Less Noise,', 'More Value'],
    ['Focused on What Matters', 'Every Single Time'],
    ['Clear Thinking', 'Better Outcomes']
  ],
  friendly: [
    ['Great to Meet You', "Let's Stay in Touch"],
    ["Let's Build Something Great", 'Together'],
    ['Always Happy to Chat', 'Just Say Hello'],
    ['Good Things Start with Hello', "Let's Talk Soon"]
  ]
};

const GREETING_LIB = {
  professional: [
    ["Season's Greetings", '& Best Wishes for the New Year'],
    ['Wishing You a Wonderful Holiday', '& a Successful Year Ahead'],
    ['With Warm Regards This Holiday Season', '& Every Good Wish for the New Year'],
    ['Happy Holidays', '& Prosperous New Year Wishes']
  ],
  warm: [
    ['Warm Wishes for a Joyful Christmas', '& a Prosperous New Year'],
    ['May Your Home Be Filled with Joy', '& Your Heart with Peace This Season'],
    ['Sending You Love and Warm Wishes', '& Bright Blessings for the New Year'],
    ['Wishing You a Season of Comfort', '& a Year of Happiness']
  ],
  festive: [
    ['Merry Christmas', '& a Happy and Prosperous New Year'],
    ['Warm Wishes for a Joyful Christmas', '& a Prosperous New Year'],
    ['Peace, Love and Joy This Christmas', '& Bright Blessings for the New Year'],
    ["Season's Greetings", '& Best Wishes for a Joyful New Year']
  ],
  bold: [
    ['Celebrate Big This Season', '& Charge into the New Year'],
    ['Cheers to a Bold New Year', '& a Season Full of Joy'],
    ['Make This Season Unforgettable', '& the New Year Even Bigger'],
    ['Happy Holidays!', '& Onward to a Winning New Year']
  ],
  minimal: [
    ["Season's Greetings", '& Happy New Year'],
    ['Happy Holidays', '& Best Wishes'],
    ['Warm Wishes This Season', '& a Bright New Year'],
    ['Joy & Peace', '& a Wonderful New Year']
  ],
  friendly: [
    ['Happy Holidays from All of Us', '& Cheers to a Great New Year'],
    ['Wishing You a Merry Christmas', '& Lots of Laughter in the New Year'],
    ['Hope Your Holidays Are Amazing', '& Your New Year Even Better'],
    ['Warmest Holiday Hugs', '& Happy New Year Wishes']
  ]
};

// keyword → template preset
const TEMPLATE_HINTS = [
  [/\b(festive|festival|christmas|xmas|holiday|holidays|season'?s greetings|noel)\b/i, 'aurora-crimson'],
  [/\b(emerald|green|eco|fresh|health|wellness|organic)\b/i, 'aurora-emerald'],
  [/\b(graphite|monochrome|mono|black|sleek|silver|grey|gray)\b/i, 'aurora-graphite'],
  [/\b(cobalt|modern|tech|technology|startup|bold|corporate blue)\b/i, 'horizon-cobalt'],
  [/\b(sunset|violet|purple|creative|vibrant|playful|artist|artistic|colorful|colourful)\b/i, 'horizon-sunset'],
  [/\b(editorial|luxury|premium|elegant|classic|ivory|burgundy|law|legal|advocate|attorney|lawyer)\b/i, 'editorial-noir'],
  [/\b(minimal|minimalist|clean|simple|compact|teal|understated)\b/i, 'minimal-slate'],
  [/\b(navy|gold|government|official|classic corporate|flagship|aurora seal)\b/i, 'aurora-seal']
];

const ANIM_HINTS = [
  [/\b(flip|flips|coin|flipping|spin|spins|spin the|heads or tails)\b/i, 'flip-coin'],
  [/\b(orbit|orbits|orbiting|pulse|pulsing|radar|satellite|satellites)\b/i, 'orbit-pulse'],
  [/\b(kinetic|typography|type animation|animated text|animated words|letter by letter|letters animate|scrolling words|phrases)\b/i, 'kinetic-type'],
  [/\b(swirl|seal|medallion|rotate|rotating|rotation|classic seal|circular)\b/i, 'seal-swirl']
];

const INDUSTRY_LIB = [
  [/\b(tax|taxes|revenue|tribut|inland revenue)\b/i, [['Your Tax Matters', 'for National Development'], ['Numbers You Can Trust', 'Growth You Can See']]],
  [/\b(accounting|accountant|audit|auditor|bookkeep)/i, [['Accurate. Accountable. Assured.', 'Your Numbers in Safe Hands'], ['Counting on Quality', 'Assuring Your Success']]],
  [/\b(bank|banking)\b/i, [['Banking on Trust', 'Growing Your Future'], ['Your Money, Our Care', 'Banking with Confidence']]],
  [/\b(software|app|tech|technology|digital|it |developer|startup|saas|ai)\b/i, [['Building Tomorrow', 'One Idea at a Time'], ['Smart Technology', 'Simpler Business']]],
  [/\b(law|legal|advocate|attorney|lawyer|justice|solicitor)\b/i, [['Justice with Integrity', 'Counsel You Can Trust'], ['Defending What Matters', 'With Proven Expertise']]],
  [/\b(health|medical|medicine|clinic|hospital|doctor|nurse|pharma|dental|dentist|care)\b/i, [['Caring for Life', 'Health You Can Trust'], ['Where Care Comes First', 'Healthy Lives, Brighter Futures']]],
  [/\b(education|school|college|university|tutor|teacher|academy|training)\b/i, [['Inspiring Minds', 'Shaping Futures'], ['Learn. Grow. Lead.', 'Knowledge for Life']]],
  [/\b(real estate|property|properties|realtor|estate agent|housing)\b/i, [['Your Home, Our Mission', 'Doors to New Beginnings'], ['Finding Your Place', 'One Key at a Time']]],
  [/\b(consult|consulting|strategy|advisory|business)\b/i, [['Strategy that Delivers', 'Results You Can Measure'], ['Insight into Action', 'Turning Plans into Results']]],
  [/\b(creative|design|designer|marketing|brand|branding|media|advertis|content)\b/i, [['Ideas that Move People', 'Design with Purpose'], ['Creativity with Intent', 'Stories that Sell']]],
  [/\b(logistics|transport|delivery|courier|freight|shipping|supply chain)\b/i, [['Moving Your World', 'On Time, Every Time'], ['Delivering More', 'Than Just Packages']]],
  [/\b(agriculture|agri|farm|farming|agro)\b/i, [['Growing Quality', 'Feeding the Future'], ['From Our Land', 'For Your Table']]],
  [/\b(hospitality|hotel|travel|tourism|resort|lodge)\b/i, [['Where Comfort Meets Care', 'Making Every Stay Memorable'], ['Discover More', 'Travel with Us']]],
  [/\b(ngo|charity|non-?profit|community|church|ministry|foundation|outreach)\b/i, [['Serving with Heart', 'Hope in Action'], ['Together We Can', 'Build a Better Tomorrow']]],
  [/\b(insurance|insure|underwrit)\b/i, [['Cover You Can Count On', 'Protecting What Matters'], ['Peace of Mind', 'Every Step of the Way']]],
  [/\b(construction|contractor|engineering|architect|builder)\b/i, [['Building Strength', 'Engineering Trust'], ['Built Right', 'From the Ground Up']]],
  [/\b(mining|miner|energy|solar|power|oil|gas)\b/i, [['Powering Progress', 'Responsible by Nature'], ['Energising Tomorrow', 'Bright Ideas, Clean Power']]],
  [/\b(telecom|telecommunication|mobile network|network provider|internet)\b/i, [['Connecting People', 'Powering Possibilities'], ['Always Close', 'Always Connected']]],
  [/\b(retail|shop|store|sales|wholesale|trading)\b/i, [['Quality You Can Count On', 'Service You Deserve'], ['Great Value', 'Every Single Day']]],
  [/\b(fashion|beauty|salon|cosmetic|style|boutique)\b/i, [['Style with Confidence', 'Beauty in Every Detail'], ['Look Good, Feel Great', 'Style Made for You']]],
  [/\b(food|catering|restaurant|bakery|cafe|kitchen)\b/i, [['Serving Fresh Every Day', 'Taste You Will Love'], ['Made with Passion', 'Served with Pride']]]
];

const COLOR_MAP = {
  gold: '#e3b555',
  champagne: '#e9d3a8',
  navy: '#1b4fa8',
  blue: '#2f7bf0',
  sky: '#38bdf8',
  red: '#d33a3a',
  crimson: '#b3202f',
  burgundy: '#7a1f2e',
  green: '#1a8a6a',
  emerald: '#0f8a66',
  teal: '#14b8a6',
  mint: '#5eead4',
  purple: '#7a2bd6',
  violet: '#8b5cf6',
  orange: '#f97316',
  amber: '#f59e0b',
  pink: '#ec4899',
  silver: '#c2cad4',
  graphite: '#4a5361'
};

function shorten(s, max) {
  const x = String(s || '').trim();
  if (x.length <= max) return x;
  return x.slice(0, max).trim().replace(/[\s·&-]+$/, '');
}

// Finds "label: value" / "label is value" style captures from a free-text prompt.
function captureAfter(text, keywords, { titleCase = false } = {}) {
  const lower = text.toLowerCase();
  let best = null;
  for (const kw of keywords) {
    const i = lower.indexOf(kw);
    if (i < 0) continue;
    if (best && best.i <= i) continue;
    best = { i, end: i + kw.length };
  }
  if (!best) return '';
  const rest = text.slice(best.end);
  const m = /^[\s:=-]*([^\n,;|]+)/.exec(rest);
  if (!m) return '';
  let v = m[1].trim().replace(/\s+/g, ' ');
  if (titleCase) {
    const caps = /^([A-Z][A-Za-z'.-]+(?:\s+[A-Z][A-Za-z'.-]+){0,3})/.exec(v);
    v = caps ? caps[1] : v.split(' ').slice(0, 3).join(' ');
  }
  return v.replace(/^(?:is|am|are|a|an|the)\s+/i, '').trim();
}

function cleanName(v) {
  const stop = new Set(['and', 'i', "i'm", 'am', 'from', 'at', 'with', 'for', 'who', 'works', 'work', 'is', 'in', 'of', 'the', 'a', 'an', 'signature', 'email', 'company']);
  const ws = String(v || '').replace(/[^A-Za-z'.-]+/g, ' ').split(/\s+/).filter(Boolean);
  const out = [];
  for (const w of ws) {
    if (out.length && !/^[A-Z]/.test(w)) break;
    if (stop.has(w.toLowerCase()) && out.length) break;
    out.push(w);
    if (out.length >= 4) break;
  }
  return out.join(' ');
}

function extractDetails(cfg, prompt) {
  const d = {};
  // name
  const roleKw = new Set(['signature for', 'designed for', "i'm ", 'i am ']);
  for (const kw of ['my name is', 'name is', 'name:', 'name -', 'signature for', 'designed for', "i'm ", 'i am ']) {
    const v = captureAfter(prompt, [kw], { titleCase: true });
    if (roleKw.has(kw) && v && !/^[A-Z]/.test(v)) continue;
    const nm = cleanName(v);
    if (nm && nm.length >= 2) {
      d.name = nm;
      break;
    }
  }
  // role (+company via "at/with/for")
  const roleRaw = captureAfter(prompt, ['job title:', 'job title is', 'role:', 'role is', 'role -', 'title:', 'title is', 'position:', 'position is', 'working as', 'work as', 'i work as']);
  if (roleRaw) {
    const m = /^(.+?)(?:\s+(?:at|with|for)\s+(.+))?$/i.exec(roleRaw);
    if (m) {
      d.role = m[1].trim();
      if (m[2]) d.company = m[2].trim();
    }
  }
  const roleIAm = /\bi(?:'m| am)\s+(?:a|an)\s+([a-z][a-z\s/-]{2,40}?)(?:\s+(?:at|with|for)\s+([^,.;\n]+))?(?:[,.;\n]|$)/.exec(prompt);
  if (!d.role && roleIAm) {
    d.role = roleIAm[1].trim();
    if (roleIAm[2]) d.company = roleIAm[2].trim();
  }
  const roleFor = /\b(?:signature|card|design|template)\s+for\s+(?:a|an|the)\s+([a-z][a-z\s/-]{2,40}?)(?=\s+(?:at|with|for|in|and|using|featuring)\b|[,.;\n]|$)/.exec(prompt);
  if (!d.role && roleFor) d.role = roleFor[1].trim();
  if (!d.company) {
    const c = captureAfter(prompt, ['company:', 'company is', 'works at', 'work at', 'working at', 'works for', 'work for', 'organization:', 'organisation:', 'employer:'], { titleCase: false });
    if (c) d.company = c;
  }
  if (!d.company) {
    const at = /\b(?:works?|working|based)\s+at\s+([A-Z][^,.;\n]{1,36})/.exec(prompt);
    if (at) d.company = at[1].trim();
  }
  // contact bits
  const em = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(prompt);
  if (em) d.email = em[0];
  const web = /(?:https?:\/\/|www\.)[^\s,;)]+/i.exec(prompt.replace(em ? em[0] : '', ' '));
  if (web) d.website = web[0].replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const ph = /(?:\+?\d[\d\s()-]{7,16}\d)/.exec(prompt.replace(em ? em[0] : '', ' '));
  if (ph) d.phone = ph[0].replace(/\s+/g, ' ').trim();
  return d;
}

function pickTemplate(prompt, current) {
  const t = prompt.toLowerCase();
  for (const tpl of TEMPLATES) if (t.includes(tpl.name.toLowerCase()) || t.includes(tpl.id)) return tpl.id;
  for (const [re, id] of TEMPLATE_HINTS) if (re.test(prompt)) return id;
  return current;
}

function pickAnimation(prompt, templateId) {
  const tpl = getTemplate(templateId);
  for (const anim of ANIMATIONS) if (prompt.toLowerCase().includes(anim.name.toLowerCase()) || prompt.toLowerCase().includes(anim.id)) return anim.id;
  for (const [re, id] of ANIM_HINTS) if (re.test(prompt)) return id;
  return tpl.anim || 'seal-swirl';
}

function isFestive(prompt) {
  return /\b(festive|christmas|xmas|holiday|holidays|season'?s greetings|new year|eid|diwali|easter|festival|celebrat)\b/i.test(prompt);
}

function festiveGreeting(prompt) {
  const p = prompt.toLowerCase();
  if (/christmas|xmas|noel/.test(p)) {
    if (/merry christmas/.test(p)) return ['Merry Christmas', '& a Happy and Prosperous New Year'];
    return ['Warm Wishes for a Joyful Christmas', '& a Prosperous New Year'];
  }
  if (/new year/.test(p)) return ['Happy New Year', '& Every Success in the Year Ahead'];
  if (/eid/.test(p)) return ['Eid Mubarak', '& Warm Blessings to You and Family'];
  if (/diwali/.test(p)) return ['Happy Diwali', '& a Bright and Prosperous Year Ahead'];
  if (/easter/.test(p)) return ['Happy Easter', '& a Joyful Spring Season'];
  if (/independence/.test(p)) return ['Happy Independence Day', '& Best Wishes to You and Yours'];
  if (/womens day|women's day/.test(p)) return ["Happy Women's Day", '& Warm Wishes from All of Us'];
  return ["Season's Greetings", '& Best Wishes for the New Year'];
}

function industryTagline(prompt) {
  for (const [re, lines] of INDUSTRY_LIB) if (re.test(prompt)) return lines[0];
  return null;
}

function detectTone(prompt) {
  const p = prompt.toLowerCase();
  if (/\b(luxur|premium|elegant|sophisticat)/.test(p)) return 'premium';
  if (/\b(fun|playful|cheerful|quirky|light-?hearted)\b/.test(p)) return 'friendly';
  if (/\b(bold|strong|punchy|confident|powerful)\b/.test(p)) return 'bold';
  if (/\b(minimal|simple|understated|subtle)\b/.test(p)) return 'minimal';
  if (/\b(warm|friendly|kind|caring)\b/.test(p)) return 'warm';
  return '';
}

function buildAccent(prompt) {
  const hex = /#[0-9a-fA-F]{6}\b/.exec(prompt);
  if (hex) return hex[0].toLowerCase();
  if (/\b(?:no|without|remove|default)\s+(?:accent|colour|color|tint)\b|\bdefault\s+(?:accent|colour|color)\b/i.test(prompt)) return '';
  // "accent colour red" / "red accent" / "in blue"
  const m = /\b(?:accent(?:\s+colou?r)?(?:\s+to|\s+as|\s+of|\s+in)?|colou?r\s+accent\s+(?:of|to)?|in)\s+(gold|champagne|navy|blue|sky|red|crimson|burgundy|green|emerald|teal|mint|purple|violet|orange|amber|pink|silver|graphite)\b/i.exec(prompt);
  if (m) return COLOR_MAP[m[1].toLowerCase()] || '';
  const m2 = /\b(gold|champagne|crimson|burgundy|emerald|teal|violet|purple|orange|amber|pink)\s+(?:accent|glow|rim|highlights?)\b/i.exec(prompt);
  if (m2) return COLOR_MAP[m2[1].toLowerCase()] || '';
  return '';
}

function buildDuration(prompt, animId, current) {
  const anim = getAnimation(animId);
  const cur = Math.min(LIMITS.durationMax, Math.max(LIMITS.durationMin, Math.round(Number(current)) || anim.defaultDuration));
  const sec = /(\d+(?:\.\d+)?)\s*(?:s\b|sec|secs|seconds?)/i.exec(prompt);
  if (sec) return Math.min(LIMITS.durationMax, Math.max(LIMITS.durationMin, Math.round(Number(sec[1]))));
  if (/\b(faster|quicker|quick|snappy|energetic|fast)\b/i.test(prompt)) return Math.max(LIMITS.durationMin, cur - 2);
  if (/\b(slower|slow|calm|calmer|relaxed|unhurried)\b/i.test(prompt)) return Math.min(LIMITS.durationMax, cur + 2);
  return cur;
}

function buildFeatures(prompt, animId, templateId, festive) {
  const p = prompt.toLowerCase();
  const engine = getAnimation(animId);
  const tpl = getTemplate(templateId);
  const f = {};
  for (const id of FEATURE_IDS) f[id] = engine.features.includes(id);
  const noSnow = /\bno snow\b|\bwithout snow\b|\bremove (?:the )?snow\b/.test(p);
  const wantSnow = !noSnow && (festive || !!tpl.features.snow || /\bsnow(?:flakes?|y)?\b/i.test(p) || /\bstar[-\s]?flakes?\b/.test(p));
  if (wantSnow) {
    f.snow = true;
    f.starFlakes = true;
  }
  const minimal = /\b(minimal|simple|subtle|understated|less motion|less busy|clean|fewer effects|calm)\b/i.test(p);
  if (minimal) {
    const keep = {
      'seal-swirl': ['ringText', 'rim', 'aurora', 'dust'],
      'flip-coin': ['ringText', 'rim', 'aurora'],
      'orbit-pulse': ['ringText', 'aurora', 'pulse', 'orbiters'],
      'kinetic-type': ['ringText', 'grid', 'bars', 'particles']
    }[animId];
    for (const id of FEATURE_IDS) f[id] = keep.includes(id);
    if (wantSnow) {
      f.snow = true;
      f.starFlakes = /\bstar/.test(p) || /\bstar[-\s]?flakes?\b/.test(p) || festive ? true : f.starFlakes;
    }
  }
  const rich = /\b(rich|full|more effects|lively|festive|extra|fancy|colourful|colorful|vibrant)\b/i.test(p);
  if (rich) for (const id of engine.features) f[id] = true;

  // explicit on/off phrases
  const toggle = (ids, on) => ids.forEach((id) => (f[id] = on));
  if (noSnow) toggle(['snow', 'starFlakes'], false);
  if (/\bsnow(?:flakes?)?\b/.test(p) && !noSnow) toggle(['snow'], true);
  if (/\bstar[-\s]?flakes?\b/.test(p) && !/no star/.test(p)) toggle(['starFlakes'], true);
  if (/\bno (?:ring|ring text|ring lettering|curved text)\b|\bwithout (?:the )?ring text\b|\bremove (?:the )?ring text\b/.test(p)) toggle(['ringText'], false);
  if (/\bno (?:glow|aurora)\b|\bwithout (?:the )?aurora\b/.test(p)) toggle(['aurora'], false);
  if (/\bno (?:dust|gold dust|particles)\b|\bwithout (?:the )?dust\b/.test(p)) toggle(['dust'], false);
  if (/\bno (?:ribbons?|ribbon)\b/.test(p)) toggle(['ribbons'], false);
  if (/\bno (?:glint|shine)\b/.test(p)) toggle(['glint'], false);
  if (/\bno (?:sparkle|sparkles|stars)\b/.test(p)) toggle(['sparkle'], false);
  if (/\bno (?:grid|dots|dot grid)\b/.test(p)) toggle(['grid'], false);
  if (/\bno (?:sweep|light sweep|shine sweep)\b/.test(p)) toggle(['sweep'], false);
  if (/\bno (?:bars?|accent bars?)\b/.test(p)) toggle(['bars'], false);
  if (/\bno (?:orbit|orbiters|dots)\b/.test(p)) toggle(['orbiters', 'orbitDots'], false);
  if (/\bno (?:pulse|pulses|pulse rings?)\b/.test(p)) toggle(['pulse'], false);
  return f;
}

export function builtinDesign(cfg, prompt) {
  const p = prompt;
  const templateId = pickTemplate(p, cfg.template);
  const tpl = getTemplate(templateId);
  const animId = pickAnimation(p, templateId);
  const anim = getAnimation(animId);
  const festive = isFestive(p);
  const details = extractDetails(cfg, p);

  let message = cfg.message;
  if (/\b(greeting|seasonal greeting|christmas greeting|new year greeting|wish(?:es)?)\b/i.test(p)) message = 'greeting';
  if (/\b(tagline|slogan|motto)\b/i.test(p) && !/\bgreeting\b/i.test(p)) message = 'tagline';
  if (festive && !/\btagline\b/i.test(p)) message = 'greeting';
  if (templateId === 'aurora-crimson' && !/\btagline\b/i.test(p)) message = 'greeting';

  const patch = { template: templateId, message, text: {}, animation: { type: animId, features: buildFeatures(p, animId, templateId, festive) } };
  const reasons = [];
  if (templateId !== cfg.template) reasons.push(`template ${tpl.name}`);
  if (animId !== cfg.animation.type) reasons.push(`${anim.name} animation`);

  // ---- text: extracted details first ----
  let name = cfg.text.name;
  if (details.name) {
    name = details.name.toUpperCase().slice(0, LIMITS.name);
    if (!/^(your name|your role · company)$/i.test(cfg.text.name) || true) patch.text.name = name;
  }
  const roleParts = [];
  if (details.role) roleParts.push(details.role.toUpperCase());
  if (details.company) roleParts.push(details.company.toUpperCase());
  if (roleParts.length) {
    patch.text.role = shorten(roleParts.join(' · '), LIMITS.role);
  } else if (details.company === undefined && details.name && /your role · company/i.test(cfg.text.role)) {
    patch.text.role = 'YOUR ROLE';
  }
  if (details.company) patch.text.station2 = shorten(details.company.replace(/^the\s+/i, ''), LIMITS.station);
  if (details.email) patch.text.email = details.email.slice(0, LIMITS.email);
  if (details.website) patch.text.website = details.website.slice(0, LIMITS.website);
  if (details.phone) patch.text.mobile1 = details.phone.slice(0, LIMITS.mobile);

  // ---- copy: tagline / greeting ----
  if (message === 'greeting') {
    const g = festive ? festiveGreeting(p) : GREETING_LIB[detectTone(p) === 'premium' ? 'professional' : detectTone(p) || 'warm'][0];
    patch.text.greeting1 = g[0].slice(0, LIMITS.greeting);
    patch.text.greeting2 = g[1].slice(0, LIMITS.greeting);
    reasons.push(festive ? 'festive greeting copy' : 'greeting copy');
  } else {
    const ind = industryTagline(p);
    const tone = detectTone(p);
    let pair = ind;
    if (!pair) {
      if (tone === 'premium') pair = ['Elegance in Every Detail', 'Excellence as Standard'];
      else if (tone) pair = TAGLINE_LIB[tone][0];
      else pair = /\b(pro|business|corporate|company|professional)\b/i.test(p) ? TAGLINE_LIB.professional[0] : null;
    }
    if (pair) {
      patch.text.tagline1 = pair[0].slice(0, LIMITS.tagline);
      patch.text.tagline2 = pair[1].slice(0, LIMITS.tagline);
      reasons.push('new tagline');
    }
  }

  // ---- animation text/inputs ----
  const ini = initialsOf(name, 2) || cfg.animation.monogram;
  if (details.name) {
    patch.animation.monogram = ini.slice(0, 4);
    if (tpl.crest) patch.brand = { crestMonogram: ini.slice(0, 4) };
  }
  const ringPieces = [];
  const comp = details.company || (!/^(your role · company|company name)$/i.test(cfg.text.station2) ? cfg.text.station2 : '');
  const roleForRing = details.role || (!/your role|company/i.test(cfg.text.role) ? cfg.text.role : '');
  const station1 = details.company ? cfg.text.station1 : !/^company name$/i.test(cfg.text.station1) ? cfg.text.station1 : '';
  for (const x of [comp, roleForRing, station1]) {
    const s = String(x || '').toUpperCase().replace(/\s+/g, ' ').trim();
    if (s && !ringPieces.includes(s)) ringPieces.push(s);
  }
  if (ringPieces.length && (details.name || details.role || details.company)) {
    patch.animation.ringText = shorten(ringPieces.join(' · ') + ' ·', LIMITS.ringText);
  }
  if (details.name || details.role || details.company) {
    const phr = [];
    const push = (s) => {
      const x = shorten(String(s || '').toUpperCase().trim(), LIMITS.phrase);
      if (x && !phr.includes(x) && phr.length < LIMITS.phrasesMax) phr.push(x);
    };
    push(ini);
    push(name.replace(/^(DR|MR|MRS|MS|MISS|PROF|ENG)\.?\s+/i, ''));
    if (details.role) push(details.role.split(/\s+/).slice(0, 2).join(' '));
    else if (details.company) push(String(details.company).split(/\s+/).slice(0, 2).join(' '));
    if (phr.length) patch.animation.phrases = phr;
  }
  patch.animation.duration = buildDuration(p, animId, cfg.animation.duration);
  const accent = buildAccent(p);
  if (accent || /\b(?:no|without|remove|default)\s+(?:accent|colou?r|tint)\b/i.test(p)) patch.animation.accent = accent;

  // ---- explanation ----
  return { patch, explanation: explainPatch(cfg, p, patch) };
}

export function builtinCopyOptions(cfg, { kind = 'tagline', tone = 'professional', prompt = '' } = {}) {
  const t = TONES.includes(tone) ? tone : 'professional';
  const maxLen = kind === 'greeting' ? LIMITS.greeting : LIMITS.tagline;
  const lib = kind === 'greeting' ? GREETING_LIB : TAGLINE_LIB;
  let base = (lib[t] || lib.professional).map(([a, b]) => ({ line1: cleanLine(a, maxLen), line2: cleanLine(b, maxLen) }));
  if (kind === 'greeting' && t === 'festive') {
    const fg = festiveGreeting(prompt || 'christmas');
    base = [{ line1: fg[0], line2: fg[1] }, ...base];
  }
  if (prompt) {
    const clauses = prompt.split(/[;\n]|\s+-\s+|,\s*(?=(?:with|and|or|use|then|tone)\b)/i).map((s) => s.replace(/^(?:write|make|use|create|give me|a|an|the|tagline|greeting)\s+/i, '').trim()).filter((s) => s.length >= 3);
    if (clauses.length) {
      const line1 = cleanLine(clauses[0], maxLen);
      const rest = clauses.slice(1).join(', ');
      const line2 = cleanLine(rest || base[0].line2, maxLen);
      if (line1) base = [{ line1, line2: line2 || base[0].line2 }, ...base.filter((b) => b.line1.toLowerCase() !== line1.toLowerCase())];
    }
  }
  const out = [];
  for (const o of base) {
    if (!out.some((x) => x.line1.toLowerCase() === o.line1.toLowerCase())) out.push(o);
    if (out.length >= 4) break;
  }
  return out;
}
