// Icon set generator: themed contact/social icons (SVG -> PNG at 4x), crest medallion,
// ornament star and gradient line PNGs. Cached by icon key derived from the visual spec.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ICON_CACHE } from './config.js';
import { getBrowser } from './browser.js';
import { iconSpec, iconKey, iconNames } from '../shared/templates.js';
import { escapeHtml } from '../shared/schema.js';

const GLYPHS = {
  phone:
    'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z',
  mail: 'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z',
  pin: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
  youtube:
    'M21.58 7.19a2.51 2.51 0 0 0-1.77-1.77C18.25 5 12 5 12 5s-6.25 0-7.81.42a2.51 2.51 0 0 0-1.77 1.77A26.2 26.2 0 0 0 2 12a26.2 26.2 0 0 0 .42 4.81 2.51 2.51 0 0 0 1.77 1.77C5.75 19 12 19 12 19s6.25 0 7.81-.42a2.51 2.51 0 0 0 1.77-1.77A26.2 26.2 0 0 0 22 12a26.2 26.2 0 0 0-.42-4.81zM10 15V9l5.2 3-5.2 3z',
  facebook:
    'M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.25-1.5 1.55-1.5h1.65V4.6c-.3-.04-1.3-.12-2.4-.12-2.4 0-4 1.45-4 4.1v2.32H7.6V14h2.7v8h3.2z',
  linkedin:
    'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3V9zm7 0h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.38 2.35 4.38 5.45V21h-4v-6.1c0-1.45-.03-3.3-2-3.3-2.02 0-2.33 1.57-2.33 3.2V21h-4V9z',
  x: 'M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64z'
};

const ICON_GLYPH = {
  'ico-phone': 'phone',
  'ico-mail': 'mail',
  'ico-pin': 'pin',
  'soc-youtube': 'youtube',
  'soc-facebook': 'facebook',
  'soc-linkedin': 'linkedin',
  'soc-x': 'x'
};

// ---- colour helpers for SVG ----
function parseColor(c) {
  if (typeof c !== 'string') return { rgb: [0, 0, 0], a: 1 };
  const s = c.trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return { rgb: [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)], a: 1 };
  }
  const m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x));
    return { rgb: [p[0] || 0, p[1] || 0, p[2] || 0], a: p.length > 3 ? p[3] : 1 };
  }
  return { rgb: [0, 0, 0], a: 1 };
}
const rgbStr = (c) => {
  const p = parseColor(c);
  return `rgb(${Math.round(p.rgb[0])},${Math.round(p.rgb[1])},${Math.round(p.rgb[2])})`;
};
const opStr = (c) => String(Math.round(parseColor(c).a * 1000) / 1000);
const stopTag = (c, at, oMul = 1) => {
  const p = parseColor(c);
  const a = Math.round(p.a * oMul * 1000) / 1000;
  return `<stop offset="${at}" stop-color="rgb(${Math.round(p.rgb[0])},${Math.round(p.rgb[1])},${Math.round(p.rgb[2])})" stop-opacity="${a}"/>`;
};

// ---- SVG builders ----
function coinSvg(u, ico, glyphKey, social) {
  const rim = ico.rim || ['#fff3cf', '#e3b555', '#a5762a', '#f8e3a6', '#d9a44a'];
  const face = (social ? ico.socialFace : ico.face) || ['#1c4f9e', '#0d3474', '#07214e'];
  const ink = ico.ink || ['#fffdf4', '#ffe9b8', '#f0c470'];
  return `<svg viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="${u}rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${rim[0]}"/><stop offset=".22" stop-color="${rim[1]}"/><stop offset=".48" stop-color="${rim[2]}"/><stop offset=".62" stop-color="${rim[3]}"/><stop offset=".84" stop-color="${rim[4] || rim[1]}"/><stop offset="1" stop-color="${rim[5] || rim[2]}"/></linearGradient>
<linearGradient id="${u}face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${face[0]}"/><stop offset=".55" stop-color="${face[1]}"/><stop offset="1" stop-color="${face[2]}"/></linearGradient>
<linearGradient id="${u}ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink[0]}"/><stop offset=".55" stop-color="${ink[1]}"/><stop offset="1" stop-color="${ink[2]}"/></linearGradient>
<radialGradient id="${u}gloss" cx=".34" cy=".2" r=".85"><stop offset="0" stop-color="#ffffff" stop-opacity=".5"/><stop offset=".45" stop-color="#ffffff" stop-opacity=".07"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
</defs>
<circle cx="12" cy="12" r="11.7" fill="url(#${u}rim)"/>
<circle cx="12" cy="12" r="10.9" fill="none" stroke="#ffffff" stroke-opacity=".4" stroke-width=".45"/>
<circle cx="12" cy="12" r="9.55" fill="#000000" fill-opacity=".25"/>
<circle cx="12" cy="12" r="9.05" fill="url(#${u}face)"/>
<g transform="translate(6.2 6.2) scale(.483)" fill="url(#${u}ink)"><path d="${GLYPHS[glyphKey]}"/></g>
<circle cx="12" cy="12" r="9.05" fill="url(#${u}gloss)"/>
</svg>`;
}

function tileSvg(u, ico, glyphKey, social) {
  const t = (social ? ico.socialTile : ico.tile) || ['#2f7bf0', '#0b3aa0'];
  const g = ico.glyph || '#ffffff';
  return `<svg viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="${u}t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t[0]}"/><stop offset="1" stop-color="${t[1]}"/></linearGradient>
<radialGradient id="${u}gl" cx=".28" cy=".12" r=".9"><stop offset="0" stop-color="#ffffff" stop-opacity=".3"/><stop offset=".55" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
</defs>
<rect x=".7" y=".7" width="22.6" height="22.6" rx="6.2" fill="url(#${u}t)"/>
<rect x=".7" y=".7" width="22.6" height="22.6" rx="6.2" fill="url(#${u}gl)"/>
<rect x="1" y="1" width="22" height="22" rx="5.9" fill="none" stroke="#ffffff" stroke-opacity=".3" stroke-width=".6"/>
<g transform="translate(6.2 6.2) scale(.483)" fill="${g}"><path d="${GLYPHS[glyphKey]}"/></g>
</svg>`;
}

function plainSvg(ico, glyphKey, social) {
  const col = social ? ico.plainAlt || ico.plain : ico.plain;
  return `<svg viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg"><g fill="${col || '#333333'}"><path d="${GLYPHS[glyphKey]}"/></g></svg>`;
}

function crestSvg(u, c) {
  const rim = c.rim || ['#fff3cf', '#e3b555', '#a5762a', '#f8e3a6', '#d9a44a'];
  const face = c.face || ['#1a5cb8', '#0c3a86', '#061d4c'];
  const ink = c.ink || ['#fff3cf', '#f3d48a', '#e3b555'];
  const chars = Array.from(c.ring || '');
  const R = 33.4;
  const step = chars.length > 4 ? 9.5 : chars.length > 2 ? 13 : 16;
  let ring = '';
  chars.forEach((ch, i) => {
    const ang = (i - (chars.length - 1) / 2) * step;
    ring += `<g transform="rotate(${ang.toFixed(2)} 40 40)"><text x="40" y="${(40 - R + 2.2).toFixed(2)}" text-anchor="middle" font-family="Sora,'Segoe UI',Arial,sans-serif" font-weight="800" font-size="6.2" fill="url(#${u}ink2)">${escapeHtml(ch)}</text></g>`;
  });
  let center;
  if (c.image) {
    center = `<image href="${escapeHtml(c.image)}" x="11.4" y="11.4" width="57.2" height="57.2" preserveAspectRatio="xMidYMid slice" clip-path="url(#${u}clip)"/>`;
  } else {
    const m = c.monogram || 'SC';
    const fs = m.length <= 1 ? 30 : m.length === 2 ? 26 : m.length === 3 ? 20 : 16;
    center = `<text x="40" y="${(40 + fs * 0.36).toFixed(2)}" text-anchor="middle" font-family="Sora,'Segoe UI',Arial,sans-serif" font-weight="800" font-size="${fs}" fill="url(#${u}ink)" stroke="#04102c" stroke-opacity=".45" stroke-width=".7" paint-order="stroke">${escapeHtml(m)}</text>`;
  }
  return `<svg viewBox="0 0 80 80" width="80" height="80" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="${u}rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${rim[0]}"/><stop offset=".25" stop-color="${rim[1]}"/><stop offset=".5" stop-color="${rim[2]}"/><stop offset=".68" stop-color="${rim[3]}"/><stop offset=".88" stop-color="${rim[4] || rim[1]}"/><stop offset="1" stop-color="${rim[5] || rim[2]}"/></linearGradient>
<linearGradient id="${u}face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${face[0]}"/><stop offset=".55" stop-color="${face[1]}"/><stop offset="1" stop-color="${face[2]}"/></linearGradient>
<linearGradient id="${u}ink" x1="0" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="${ink[0]}"/><stop offset=".5" stop-color="${ink[1]}"/><stop offset="1" stop-color="${ink[2]}"/></linearGradient>
<linearGradient id="${u}ink2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ink[1]}"/><stop offset=".5" stop-color="${ink[0]}"/><stop offset="1" stop-color="${ink[1]}"/></linearGradient>
<radialGradient id="${u}gloss" cx=".34" cy=".2" r=".85"><stop offset="0" stop-color="#ffffff" stop-opacity=".42"/><stop offset=".45" stop-color="#ffffff" stop-opacity=".06"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
<clipPath id="${u}clip"><circle cx="40" cy="40" r="28.5"/></clipPath>
</defs>
<circle cx="40" cy="40" r="39.6" fill="url(#${u}rim)"/>
<circle cx="40" cy="40" r="37.3" fill="url(#${u}face)"/>
<circle cx="40" cy="40" r="36.7" fill="none" stroke="#ffffff" stroke-opacity=".22" stroke-width=".6"/>
${ring}
<circle cx="40" cy="40" r="29.7" fill="url(#${u}rim)"/>
<circle cx="40" cy="40" r="28.6" fill="#04102c" fill-opacity=".35"/>
<circle cx="40" cy="40" r="28.1" fill="url(#${u}face)"/>
${center}
<circle cx="40" cy="40" r="28.1" fill="url(#${u}gloss)"/>
</svg>`;
}

function ornStarSvg(star) {
  const s = star || ['#fffbe9', '#e9bf62', '#c8922e'];
  return `<svg viewBox="0 0 64 64" width="64" height="64" xmlns="http://www.w3.org/2000/svg">
<defs><radialGradient id="os" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="${s[0]}"/><stop offset=".55" stop-color="${s[1]}"/><stop offset="1" stop-color="${s[2]}"/></radialGradient></defs>
<path d="M32 3 L37.4 26.6 L61 32 L37.4 37.4 L32 61 L26.6 37.4 L3 32 L26.6 26.6 Z" fill="url(#os)"/>
<circle cx="32" cy="32" r="4.2" fill="${s[0]}"/>
</svg>`;
}

// ---- line / gradient PNGs via sharp ----
async function makeLinePng(stops, w, h, horizontal) {
  const n = stops.length;
  const grad = stops
    .map((s, i) => {
      const at = s.at !== undefined ? s.at : n === 1 ? 0 : Math.round((i / (n - 1)) * 1000) / 1000;
      return stopTag(s.c, at, s.o === undefined ? 1 : s.o);
    })
    .join('');
  const dir = horizontal ? 'x1="0" y1="0" x2="1" y2="0"' : 'x1="0" y1="0" x2="0" y2="1"';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" ${dir}>${grad}</linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function svgToPng(svg, w, h) {
  return sharp(Buffer.from(svg)).resize(w, h).png().toBuffer();
}

// ---- generation ----
const inflight = new Map();

async function manifestOk(dir, names) {
  try {
    const m = JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8'));
    if (!Array.isArray(m.names) || m.names.length !== names.length) return false;
    for (const n of names) {
      if (!m.names.includes(n)) return false;
      if (!fsSync.existsSync(path.join(dir, n + '.png'))) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function generate(cfg, key, names, dir, baseUrl) {
  const spec = iconSpec(cfg);
  const tmpDir = path.join(ICON_CACHE, `.tmp-${key}-${process.pid}-${Date.now()}`);
  await fs.mkdir(tmpDir, { recursive: true });
  try {
    const out = {};
    // 1) gradient lines and ornament star via sharp
    if (names.includes('hairline') || names.includes('bar')) {
      const hairPng = await makeLinePng(
        [
          { c: spec.hair[0], at: 0, o: 1 },
          { c: spec.hair[1], at: 0.45, o: 1 },
          { c: spec.hair[2], at: 1, o: 1 }
        ],
        960,
        8,
        true
      );
      for (const n of ['hairline', 'bar']) if (names.includes(n)) out[n] = hairPng;
    }
    if (names.includes('sep')) out.sep = await makeLinePng([{ c: spec.sep[0], at: 0, o: 1 }, { c: spec.sep[1], at: 0.5, o: 1 }, { c: spec.sep[2], at: 1, o: 1 }], 8, 80, false);
    if (names.includes('vrule'))
      out.vrule = await makeLinePng(
        [
          { c: spec.vrule, at: 0, o: 0 },
          { c: spec.vrule, at: 0.14, o: 0.85 },
          { c: spec.vrule, at: 0.86, o: 0.85 },
          { c: spec.vrule, at: 1, o: 0 }
        ],
        8,
        352,
        false
      );
    if (names.includes('orn-star')) out['orn-star'] = await svgToPng(ornStarSvg(spec.star), 64, 64);

    // 2) themed icons + crest via the shared browser
    const needPage = names.filter((n) => ICON_GLYPH[n] || n === 'crest');
    if (needPage.length) {
      const browser = await getBrowser();
      const ctx = await browser.newContext({ viewport: { width: 900, height: 300 }, deviceScaleFactor: 4 });
      const page = await ctx.newPage();
      try {
        const cells = needPage
          .map((name) => {
            let svg = '';
            if (name === 'crest') svg = crestSvg('c', spec.crest);
            else {
              const gk = ICON_GLYPH[name];
              const social = name.startsWith('soc-');
              const style = spec.ico.style || 'coin';
              svg = style === 'tile' ? tileSvg(name.replace(/[^a-z0-9]/g, ''), spec.ico, gk, social) : style === 'plain' ? plainSvg(spec.ico, gk, social) : coinSvg(name.replace(/[^a-z0-9]/g, ''), spec.ico, gk, social);
            }
            const size = name === 'crest' ? 80 : 24;
            return `<div class="cell" data-icon="${name}" style="width:${size}px;height:${size}px;">${svg}</div>`;
          })
          .join('');
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${baseUrl}/fonts/fonts.css"><style>
html,body{margin:0;padding:0;background:transparent;}
#wrap{display:inline-flex;align-items:flex-start;gap:10px;padding:6px;background:transparent;}
.cell{flex:0 0 auto;overflow:hidden;background:transparent;line-height:0;}
.cell svg{display:block;width:100%;height:100%;}
</style></head><body><div id="wrap">${cells}</div></body></html>`;
        await page.setContent(html, { waitUntil: 'load' });
        await page.evaluate(async () => {
          try {
            await document.fonts.load('800 26px Sora');
            await document.fonts.ready;
          } catch (e) { /* ignore */ }
        });
        for (const name of needPage) {
          const buf = await page.locator(`[data-icon="${name}"]`).screenshot({ type: 'png', omitBackground: true });
          out[name] = buf;
        }
      } finally {
        await ctx.close().catch(() => {});
      }
    }

    // 3) write + manifest
    for (const [name, buf] of Object.entries(out)) await fs.writeFile(path.join(tmpDir, name + '.png'), buf);
    await fs.writeFile(path.join(tmpDir, 'manifest.json'), JSON.stringify({ key, names, generatedAt: new Date().toISOString() }, null, 2));
    // move into place (replace any partial older dir)
    const oldTmp = `${dir}.old-${process.pid}-${Date.now()}`;
    let movedOld = false;
    try {
      await fs.rename(dir, oldTmp);
      movedOld = true;
    } catch { /* dir did not exist */ }
    await fs.rename(tmpDir, dir);
    if (movedOld) await fs.rm(oldTmp, { recursive: true, force: true }).catch(() => {});
  } catch (err) {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
}

export async function ensureIcons(cfg, baseUrl) {
  const names = iconNames(cfg);
  const key = iconKey(cfg);
  const dir = path.join(ICON_CACHE, key);
  if (await manifestOk(dir, names)) return { key, names, dir };
  if (inflight.has(key)) {
    await inflight.get(key);
    return { key, names, dir };
  }
  const p = generate(cfg, key, names, dir, baseUrl).finally(() => inflight.delete(key));
  inflight.set(key, p);
  await p;
  return { key, names, dir };
}

export function iconPath(key, name) {
  if (!/^[a-z0-9]{6,40}$/.test(key) || !/^[a-z0-9-]{2,20}$/.test(name)) return null;
  const p = path.join(ICON_CACHE, key, name + '.png');
  return fsSync.existsSync(p) ? p : null;
}
