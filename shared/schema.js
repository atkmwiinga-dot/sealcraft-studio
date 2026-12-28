// Config schema: defaults, normalisation, validation and small safe-format helpers.
// Shared by server and browser.

import { TEMPLATES, ANIMATIONS, FEATURE_IDS, getTemplate, getAnimation } from './presets.js';

export const LIMITS = {
  name: 34,
  badge: 10,
  role: 40,
  tagline: 44,
  greeting: 48,
  socialLabel: 14,
  mobile: 22,
  email: 34,
  website: 34,
  station: 32,
  crestMonogram: 4,
  crestRing: 6,
  ringText: 96,
  phrase: 18,
  phrasesMax: 5,
  durationMin: 6,
  durationMax: 14,
  portraitBytes: 2 * 1024 * 1024,
  crestBytes: 1.5 * 1024 * 1024
};

const TEXT_LIMITS = {
  name: LIMITS.name,
  badge: LIMITS.badge,
  role: LIMITS.role,
  tagline1: LIMITS.tagline,
  tagline2: LIMITS.tagline,
  greeting1: LIMITS.greeting,
  greeting2: LIMITS.greeting,
  socialLabel: LIMITS.socialLabel,
  mobile1: LIMITS.mobile,
  mobile2: LIMITS.mobile,
  email: LIMITS.email,
  website: LIMITS.website,
  station1: LIMITS.station,
  station2: LIMITS.station
};

const TEXT_DEFAULTS = {
  name: 'ATCOSE MWIINGA',
  badge: 'E.O',
  role: 'DEBT MANAGEMENT UNIT',
  tagline1: 'Your Tax Matters',
  tagline2: 'for National Development',
  greeting1: 'Warm Wishes for a Joyful Christmas',
  greeting2: '& a Prosperous New Year',
  socialLabel: 'FOLLOW ZRA',
  mobile1: '097 5235331',
  mobile2: '076 8150971',
  email: 'MWIINGAA@zra.org.zm',
  website: 'www.zra.org.zm',
  station1: 'Kazungula Border Post',
  station2: 'Zambia Revenue Authority'
};

const LINK_DEFAULTS = {
  countryCode: '260',
  website: 'https://www.zra.org.zm',
  youtube: 'https://www.youtube.com/channel/UCl33kV0hh-0mrNSl4aPJM_A',
  facebook: 'https://www.facebook.com/ZambiaRevenueAuthority/',
  linkedin: 'https://www.linkedin.com/company/zambia-revenue-authority-zra',
  x: 'https://x.com/zambiarev'
};

export const SOCIAL_NETS = ['youtube', 'facebook', 'linkedin', 'x'];

export const DEFAULT_CONFIG = {
  template: 'aurora-seal',
  message: 'tagline',
  text: { ...TEXT_DEFAULTS },
  links: { ...LINK_DEFAULTS },
  social: { youtube: true, facebook: true, linkedin: true, x: true },
  brand: { crestImage: null, crestMonogram: '', crestRing: 'ZRA' },
  animation: {
    type: 'seal-swirl',
    monogram: 'AM',
    portrait: null,
    ringText: 'ZAMBIA REVENUE AUTHORITY · DEBT MANAGEMENT UNIT · KAZUNGULA BORDER POST ·',
    phrases: ['AM', 'ATCOSE', 'DEBT MANAGEMENT'],
    duration: 10,
    accent: '',
    features: {}
  }
};

export function baseFeatures(templateId) {
  const tpl = getTemplate(templateId);
  const f = {};
  for (const id of FEATURE_IDS) f[id] = id !== 'snow' && id !== 'starFlakes';
  return { ...f, ...(tpl.features || {}) };
}

export function templateConfig(templateId) {
  const tpl = getTemplate(templateId);
  return { message: tpl.message || 'tagline', snow: !!(tpl.features && tpl.features.snow), starFlakes: !!(tpl.features && tpl.features.starFlakes), anim: tpl.anim };
}

function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  // strip control characters, collapse whitespace, trim, cap length
  let s = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > max) s = s.slice(0, max).trim();
  return s;
}

export function escapeHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeUrl(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim().slice(0, 300);
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
  } catch { /* invalid */ }
  return '';
}

export function safeHex(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  return '';
}

function b64ToBytes(b64, headOnly) {
  const clean = b64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
  const len = clean.length;
  if (len % 4 !== 0) return null;
  let bytes = (len / 4) * 3;
  if (clean.endsWith('==')) bytes -= 2;
  else if (clean.endsWith('=')) bytes -= 1;
  if (headOnly) {
    let bin;
    try { bin = atob(clean.slice(0, 24)); } catch { return null; }
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return { bytes, head: arr };
  }
  return { bytes };
}

// Validates an uploaded image data URL (png / jpeg / webp) and returns a normalised copy or null.
export function sanitizeDataUrl(v, maxBytes) {
  if (typeof v !== 'string') return null;
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(v.trim());
  if (!m) return null;
  const mime = m[1];
  const info = b64ToBytes(m[2], true);
  if (!info || info.bytes > maxBytes || info.bytes < 24) return null;
  const h = info.head;
  let ok = false;
  if (mime === 'png') ok = h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47;
  else if (mime === 'jpeg') ok = h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff;
  else if (mime === 'webp') ok = h[0] === 0x52 && h[1] === 0x49 && h[2] === 0x46 && h[3] === 0x46 && h[8] === 0x57 && h[9] === 0x45 && h[10] === 0x42 && h[11] === 0x50;
  if (!ok) return null;
  return `data:image/${mime};base64,${m[2].replace(/\s+/g, '')}`;
}

export function toTel(mobile, countryCode) {
  const raw = String(mobile || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return 'tel:+' + digits.slice(1).replace(/\D/g, '');
  const d = digits.replace(/\D/g, '');
  if (!d) return '';
  const cc = String(countryCode || '').replace(/\D/g, '').slice(0, 4);
  if (cc && d.startsWith('0')) return 'tel:+' + cc + d.slice(1);
  if (cc && d.length <= 11 && !d.startsWith('0')) return 'tel:+' + cc + d;
  return 'tel:' + d;
}

export function mailto(email) {
  const s = String(email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return '';
  return 'mailto:' + s;
}

export function hash53(str) {
  const s = String(str);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, '0');
}

export function initialsOf(name, max = 2) {
  const words = String(name || '').toUpperCase().replace(/[^A-Z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  if (words.length === 1) return words[0].slice(0, max);
  return (words[0][0] + words[words.length - 1][0]).slice(0, max);
}

function normPhrases(v, fallback) {
  let list = [];
  if (typeof v === 'string') list = v.split(/\r?\n/);
  else if (Array.isArray(v)) list = v;
  const out = [];
  for (const item of list) {
    const s = cleanText(typeof item === 'string' ? item : '', LIMITS.phrase);
    if (s) out.push(s);
    if (out.length >= LIMITS.phrasesMax) break;
  }
  return out.length ? out : fallback;
}

// Full normalisation: result is a clean, safe config object; unknown keys are dropped.
export function normalizeConfig(input) {
  const src = input && typeof input === 'object' ? input : {};
  const template = TEMPLATES.some((t) => t.id === src.template) ? src.template : DEFAULT_CONFIG.template;
  const message = src.message === 'greeting' ? 'greeting' : 'tagline';

  const tSrc = src.text && typeof src.text === 'object' ? src.text : {};
  const text = {};
  for (const [k, max] of Object.entries(TEXT_LIMITS)) {
    const raw = typeof tSrc[k] === 'string' ? tSrc[k] : TEXT_DEFAULTS[k];
    text[k] = cleanText(raw, max);
  }

  const lSrc = src.links && typeof src.links === 'object' ? src.links : {};
  const links = {
    countryCode: String(typeof lSrc.countryCode === 'string' ? lSrc.countryCode : DEFAULT_CONFIG.links.countryCode).replace(/\D/g, '').slice(0, 4) || DEFAULT_CONFIG.links.countryCode
  };
  for (const k of ['website', ...SOCIAL_NETS]) {
    const raw = typeof lSrc[k] === 'string' ? lSrc[k] : DEFAULT_CONFIG.links[k];
    links[k] = safeUrl(raw) || (lSrc[k] === '' ? '' : '');
  }
  if (!links.website && typeof lSrc.website !== 'string') links.website = DEFAULT_CONFIG.links.website;

  const sSrc = src.social && typeof src.social === 'object' ? src.social : {};
  const social = {};
  for (const n of SOCIAL_NETS) social[n] = sSrc[n] === undefined ? true : !!sSrc[n];

  const bSrc = src.brand && typeof src.brand === 'object' ? src.brand : {};
  const brand = {
    crestImage: sanitizeDataUrl(bSrc.crestImage, LIMITS.crestBytes),
    crestMonogram: cleanText(typeof bSrc.crestMonogram === 'string' ? bSrc.crestMonogram : '', LIMITS.crestMonogram).toUpperCase(),
    crestRing: cleanText(typeof bSrc.crestRing === 'string' ? bSrc.crestRing : DEFAULT_CONFIG.brand.crestRing, LIMITS.crestRing).toUpperCase()
  };

  const aSrc = src.animation && typeof src.animation === 'object' ? src.animation : {};
  const type = ANIMATIONS.some((a) => a.id === aSrc.type) ? aSrc.type : DEFAULT_CONFIG.animation.type;
  const monogram = cleanText(typeof aSrc.monogram === 'string' ? aSrc.monogram : DEFAULT_CONFIG.animation.monogram, 4).toUpperCase() || DEFAULT_CONFIG.animation.monogram;
  let duration = Number(aSrc.duration);
  if (!Number.isFinite(duration)) duration = DEFAULT_CONFIG.animation.duration;
  duration = Math.min(LIMITS.durationMax, Math.max(LIMITS.durationMin, Math.round(duration)));
  const ringText = cleanText(typeof aSrc.ringText === 'string' ? aSrc.ringText : DEFAULT_CONFIG.animation.ringText, LIMITS.ringText);
  const phrases = normPhrases(aSrc.phrases !== undefined ? aSrc.phrases : DEFAULT_CONFIG.animation.phrases, [monogram]);
  const fSrc = aSrc.features && typeof aSrc.features === 'object' ? aSrc.features : {};
  const features = {};
  const base = baseFeatures(template);
  for (const id of FEATURE_IDS) features[id] = fSrc[id] === undefined ? base[id] : !!fSrc[id];

  return {
    template,
    message,
    text,
    links,
    social,
    brand,
    animation: {
      type,
      monogram,
      portrait: sanitizeDataUrl(aSrc.portrait, LIMITS.portraitBytes),
      ringText,
      phrases,
      duration,
      accent: safeHex(aSrc.accent),
      features
    }
  };
}

// A neutral starting point for "New signature".
export function blankConfig(templateId = 'aurora-seal') {
  const tpl = getTemplate(templateId);
  const tc = templateConfig(templateId);
  return normalizeConfig({
    template: templateId,
    message: tc.message,
    text: {
      name: 'YOUR NAME',
      badge: '',
      role: 'YOUR ROLE · COMPANY',
      tagline1: 'Building Trust',
      tagline2: 'Delivering Value',
      greeting1: 'Warm Wishes for a Joyful Season',
      greeting2: '& a Prosperous New Year',
      socialLabel: 'FOLLOW US',
      mobile1: '+1 555 010 0100',
      mobile2: '',
      email: 'you@company.com',
      website: 'www.company.com',
      station1: 'Company Name',
      station2: 'City, Country'
    },
    links: {
      countryCode: '',
      website: 'https://www.company.com',
      youtube: 'https://www.youtube.com',
      facebook: 'https://www.facebook.com',
      linkedin: 'https://www.linkedin.com',
      x: 'https://x.com'
    },
    social: { youtube: true, facebook: true, linkedin: true, x: true },
    brand: { crestImage: null, crestMonogram: initialsOf('YOUR NAME') || 'YN', crestRing: '' },
    animation: {
      type: tpl.anim || 'seal-swirl',
      monogram: initialsOf('YOUR NAME') || 'YN',
      portrait: null,
      ringText: 'YOUR COMPANY · YOUR ROLE · YOUR CITY ·',
      phrases: [initialsOf('YOUR NAME') || 'YN', 'YOUR NAME', 'YOUR ROLE'],
      duration: getAnimation(tpl.anim).defaultDuration,
      accent: '',
      features: {}
    }
  });
}

export function mergeConfig(base, patch) {
  // shallow-per-section merge (used for AI patches)
  const out = normalizeConfig(base);
  if (!patch || typeof patch !== 'object') return out;
  const merged = {
    ...out,
    ...(patch.template ? { template: patch.template } : {}),
    ...(patch.message ? { message: patch.message } : {}),
    text: { ...out.text, ...(patch.text || {}) },
    links: { ...out.links, ...(patch.links || {}) },
    social: { ...out.social, ...(patch.social || {}) },
    brand: { ...out.brand, ...(patch.brand || {}) },
    animation: {
      ...out.animation,
      ...(patch.animation || {}),
      features: { ...out.animation.features, ...((patch.animation && patch.animation.features) || {}) }
    }
  };
  return normalizeConfig(merged);
}
