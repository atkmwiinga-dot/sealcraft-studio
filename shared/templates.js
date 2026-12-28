// Signature HTML renderer: Outlook-safe table card + animated panel cell.
// Pure shared module (browser + server): no Node APIs, no font data import.
//
// Layout families: aurora, horizon, editorial, minimal — each in two canvases:
//   big   (New Mail) 1228 x 174, panel cell 232 x 174
//   small (Reply)     880 x 176, panel cell 200 x 176

import { CANVAS, getTemplate } from './presets.js';
import { escapeHtml, safeUrl, toTel, mailto, hash53, initialsOf, SOCIAL_NETS } from './schema.js';

export const SORA = "'Sora','Segoe UI',Arial,Helvetica,sans-serif";
export const SERIF = "'DM Serif Display',Georgia,'Times New Roman',serif";

const sp = (w, h) =>
  `<td width="${w}" height="${h}" style="width:${w}px;height:${h}px;padding:0;font-size:1px;line-height:${h}px;mso-line-height-rule:exactly;">&nbsp;</td>`;

const fmt = (n) => String(Math.round(n * 100) / 100);

// ---- geometry (card CSS px) ----
const GEO = {
  aurora: {
    big: {
      W: 1228, H: 174, panelW: 232, contentW: 894, padL: 30, innerW: 858, slack: 6, crestW: 80, padR: 22, crestS: 80,
      mastPT: 13, mastH: 70,
      name: { fs: 27, lh: 29, fw: 800, ls: '0.1px', sans: true },
      suffix: { fs: 13, ls: '0.5px', gap: 2.4 },
      role: { fs: 10.2, lh: 12, ls: '1.35px', pt: 3, fw: 700 },
      t1: { fs: 19.5, lh: 22, fw: 400, sans: false, italic: true },
      t2: { fs: 17.6, lh: 21, fw: 400, sans: false, italic: true },
      g1: { fs: 19.5, lh: 22, fw: 400, sans: false, italic: true },
      g2: { fs: 17.6, lh: 21, fw: 400, sans: false, italic: true },
      orn: 16, ornGap: 6, tgGap: 6, tagW: { tag: 240, greet: 340 }, bar: 1,
      hrGap: 11, ctH: 45, ctGap: 12, icoS: 24, icoCell: 33, labH: 8.2, labGap: 4, labFs: 8.2, labLs: 1.75, valH: 16.4, valFs: 12.8,
      cols: [117, 85, 1, 84, 193, 85, 1, 84, 208], textW: [84, 160, 175],
      sepTop: 4, sepH: 40, folH: 21, folLabW: 85, folFs: 8.2, folLs: 1.9, socS: 21, socGaps: [6, 6, 6], bottom: 14
    },
    small: {
      W: 880, H: 176, panelW: 200, contentW: 598, padL: 28, innerW: 558, slack: 12, crestW: 70, padR: 12, crestS: 70,
      mastPT: 14, mastH: 66,
      name: { fs: 21, lh: 22, fw: 800, ls: '0.1px', sans: true },
      suffix: { fs: 10.5, ls: '0.4px', gap: 1.6 },
      role: { fs: 8.9, lh: 11, ls: '1.15px', pt: 2, fw: 700 },
      t1: { fs: 16.2, lh: 18, fw: 400, sans: false, italic: true },
      t2: { fs: 14.6, lh: 17, fw: 400, sans: false, italic: true },
      g1: { fs: 15.4, lh: 18, fw: 400, sans: false, italic: true },
      g2: { fs: 13.4, lh: 16, fw: 400, sans: false, italic: true },
      orn: 10, ornGap: 3, tgGap: 0, tagW: { tag: 190, greet: 178 }, bar: 1,
      hrGap: 11, ctH: 40, ctGap: 19, icoS: 20, icoCell: 27, labH: 7.4, labGap: 3, labFs: 7.4, labLs: 1.5, valH: 14.8, valFs: 11.4,
      cols: [128, 0, 1, 25, 170, 24, 1, 26, 183], textW: [101, 143, 156],
      sepTop: 4, sepH: 36, folH: 18, folLabW: 76, folFs: 7.4, folLs: 1.7, socS: 18, socGaps: [4, 4, 5], bottom: 21
    }
  },
  horizon: {
    big: {
      W: 1228, H: 174, panelW: 232, contentW: 894, padL: 30, innerW: 858, slack: 6, crestW: 80, padR: 22, crestS: 80,
      mastPT: 12, mastH: 70,
      name: { fs: 28, lh: 30, fw: 800, ls: '-0.2px', sans: true },
      suffix: { fs: 12, ls: '0.5px', gap: 2.6 },
      role: { fs: 10.4, lh: 12, ls: '1.5px', pt: 4, fw: 800 },
      t1: { fs: 18, lh: 21, fw: 700, sans: true },
      t2: { fs: 13.5, lh: 18, fw: 600, sans: true },
      g1: { fs: 16, lh: 19, fw: 700, sans: true },
      g2: { fs: 13.5, lh: 18, fw: 600, sans: true },
      orn: 16, ornGap: 5, tgGap: 4, tagW: { tag: 270, greet: 320 }, bar: 2,
      hrGap: 10, ctH: 45, ctGap: 12, icoS: 24, icoCell: 33, labH: 8.2, labGap: 4, labFs: 8.2, labLs: 1.75, valH: 16.4, valFs: 12.8,
      cols: [159, 44, 1, 44, 283, 44, 1, 44, 238], textW: [126, 250, 205],
      sepTop: 4, sepH: 40, folH: 21, folLabW: 85, folFs: 8.2, folLs: 1.9, socS: 21, socGaps: [7, 7, 7], bottom: 14
    },
    small: {
      W: 880, H: 176, panelW: 200, contentW: 598, padL: 28, innerW: 558, slack: 12, crestW: 70, padR: 12, crestS: 70,
      mastPT: 13, mastH: 66,
      name: { fs: 22, lh: 23, fw: 800, ls: '-0.1px', sans: true },
      suffix: { fs: 10, ls: '0.5px', gap: 1.8 },
      role: { fs: 8.9, lh: 11, ls: '1.3px', pt: 3, fw: 800 },
      t1: { fs: 14.6, lh: 17, fw: 700, sans: true },
      t2: { fs: 11.6, lh: 15, fw: 600, sans: true },
      g1: { fs: 13.4, lh: 16, fw: 700, sans: true },
      g2: { fs: 11.6, lh: 15, fw: 600, sans: true },
      orn: 12, ornGap: 3, tgGap: 2, tagW: { tag: 200, greet: 172 }, bar: 2,
      hrGap: 9, ctH: 40, ctGap: 19, icoS: 20, icoCell: 27, labH: 7.4, labGap: 3, labFs: 7.4, labLs: 1.5, valH: 14.8, valFs: 11.4,
      cols: [111, 34, 1, 34, 175, 34, 1, 34, 134], textW: [84, 148, 107],
      sepTop: 4, sepH: 36, folH: 18, folLabW: 76, folFs: 7.4, folLs: 1.7, socS: 18, socGaps: [5, 5, 5], bottom: 22
    }
  },
  editorial: {
    big: {
      W: 1228, H: 174, panelW: 232, contentW: 894, padL: 26, innerW: 835, slack: 32, crestW: 80, padR: 22, crestS: 80,
      mastPT: 12, mastH: 70,
      name: { fs: 31, lh: 34, fw: 400, ls: '0px', sans: false, italic: false },
      suffix: { fs: 12, ls: '0.5px', gap: 3 },
      role: { fs: 9.6, lh: 12, ls: '1.55px', pt: 3, fw: 700 },
      t1: { fs: 19.5, lh: 22, fw: 400, sans: false, italic: true },
      t2: { fs: 17.4, lh: 20, fw: 400, sans: false, italic: true },
      g1: { fs: 18, lh: 20, fw: 400, sans: false, italic: true },
      g2: { fs: 16.6, lh: 19, fw: 400, sans: false, italic: true },
      orn: 14, ornGap: 5, tgGap: 5, tagW: { tag: 240, greet: 320 }, bar: 1,
      hrGap: 11, ctH: 45, ctGap: 12, icoS: 22, icoCell: 31, labH: 8.2, labGap: 4, labFs: 8.2, labLs: 1.75, valH: 16.4, valFs: 12.8,
      cols: [151, 40, 1, 40, 281, 40, 1, 40, 241], textW: [120, 250, 210],
      sepTop: 4, sepH: 40, folH: 21, folLabW: 82, folFs: 8.2, folLs: 1.9, socS: 20, socGaps: [8, 8, 8], bottom: 14, vrule: true
    },
    small: {
      W: 880, H: 176, panelW: 200, contentW: 598, padL: 22, innerW: 556, slack: 19, crestW: 70, padR: 12, crestS: 70,
      mastPT: 13, mastH: 66,
      name: { fs: 24, lh: 26, fw: 400, ls: '0px', sans: false, italic: false },
      suffix: { fs: 9.5, ls: '0.5px', gap: 2 },
      role: { fs: 8.4, lh: 11, ls: '1.3px', pt: 2.5, fw: 700 },
      t1: { fs: 16.2, lh: 18, fw: 400, sans: false, italic: true },
      t2: { fs: 14.4, lh: 17, fw: 400, sans: false, italic: true },
      g1: { fs: 14.6, lh: 16.5, fw: 400, sans: false, italic: true },
      g2: { fs: 13.4, lh: 15.5, fw: 400, sans: false, italic: true },
      orn: 10, ornGap: 3, tgGap: 2, tagW: { tag: 190, greet: 172 }, bar: 1,
      hrGap: 11, ctH: 40, ctGap: 19, icoS: 19, icoCell: 26, labH: 7.4, labGap: 3, labFs: 7.4, labLs: 1.5, valH: 14.8, valFs: 11.4,
      cols: [106, 28, 1, 28, 181, 28, 1, 28, 155], textW: [80, 155, 129],
      sepTop: 4, sepH: 36, folH: 18, folLabW: 74, folFs: 7.4, folLs: 1.7, socS: 18, socGaps: [6, 6, 6], bottom: 21, vrule: true
    }
  },
  minimal: {
    big: {
      W: 1228, H: 174, panelW: 232, contentW: 996, padL: 30, innerW: 950, slack: 16, crestW: 0, padR: 0, crestS: 0,
      mastPT: 14, mastH: 76,
      name: { fs: 27, lh: 30, fw: 800, ls: '0px', sans: true },
      suffix: { fs: 12.5, ls: '0.5px', gap: 2.4 },
      role: { fs: 10.2, lh: 12, ls: '1.4px', pt: 5, fw: 700 },
      t1: { fs: 18, lh: 21, fw: 700, sans: true },
      t2: { fs: 13.5, lh: 18, fw: 600, sans: true },
      g1: { fs: 16, lh: 19, fw: 700, sans: true },
      g2: { fs: 13.5, lh: 18, fw: 600, sans: true },
      orn: 14, ornGap: 5, tgGap: 4, tagW: { tag: 270, greet: 320 }, bar: 1,
      hrGap: 12, ctH: 45, ctGap: 12, icoS: 24, icoCell: 33, labH: 8.2, labGap: 4, labFs: 8.2, labLs: 1.75, valH: 16.4, valFs: 12.8,
      combined: true, combH: 56, combGap: 24, combFolW: 178, combCols: [160, 290, 250], combTextW: [127, 257, 217],
      cols: [127, 30, 1, 30, 212, 30, 1, 30, 181], textW: [100, 185, 154],
      sepTop: 4, sepH: 36, folH: 21, folLabW: 76, folFs: 8.2, folLs: 1.9, socS: 21, socGaps: [6, 6, 6], bottom: 29
    },
    small: {
      W: 880, H: 176, panelW: 200, contentW: 680, padL: 26, innerW: 642, slack: 12, crestW: 0, padR: 0, crestS: 0,
      mastPT: 13, mastH: 68,
      name: { fs: 22, lh: 24, fw: 800, ls: '0px', sans: true },
      suffix: { fs: 10, ls: '0.4px', gap: 1.8 },
      role: { fs: 8.9, lh: 11, ls: '1.25px', pt: 3, fw: 700 },
      t1: { fs: 14.6, lh: 17, fw: 700, sans: true },
      t2: { fs: 11.6, lh: 15, fw: 600, sans: true },
      g1: { fs: 13.4, lh: 16, fw: 700, sans: true },
      g2: { fs: 11.6, lh: 15, fw: 600, sans: true },
      orn: 12, ornGap: 3, tgGap: 2, tagW: { tag: 200, greet: 172 }, bar: 1,
      hrGap: 11, ctH: 44, ctGap: 12, icoS: 20, icoCell: 27, labH: 7.4, labGap: 3, labFs: 7.4, labLs: 1.5, valH: 14.8, valFs: 11.4,
      cols: [127, 30, 1, 30, 212, 30, 1, 30, 181], textW: [100, 185, 154],
      sepTop: 4, sepH: 36, folH: 18, folLabW: 72, folFs: 7.4, folLs: 1.7, socS: 18, socGaps: [5, 5, 5], bottom: 22
    }
  }
};

export function geo(cfg, size) {
  return GEO[getTemplate(cfg.template).family][size === 'small' ? 'small' : 'big'];
}

// ---- text width estimation + auto-fit ----
function emWidth(s) {
  let w = 0;
  for (const c of String(s || '')) {
    if (c === ' ') w += 0.27;
    else if ('ilIj.,;:\'!|'.includes(c)) w += 0.3;
    else if ('mwMW'.includes(c)) w += 0.92;
    else if ('ftr()-'.includes(c)) w += 0.4;
    else if (c >= 'A' && c <= 'Z') w += 0.72;
    else if (c >= '0' && c <= '9') w += 0.62;
    else w += 0.58;
  }
  return w;
}

function fitFs(text, maxW, baseFs, o = {}) {
  const s = String(text || '');
  if (!s.trim() || maxW <= 0) return baseFs;
  const factor = o.factor === undefined ? 1 : o.factor;
  const ls = o.ls || 0;
  const est = emWidth(s) * factor * baseFs + ls * Math.max(0, s.length - 1);
  if (est <= maxW) return baseFs;
  const minK = o.min === undefined ? 0.3 : o.min;
  return Math.max(baseFs * minK, baseFs * (maxW / est));
}

// ---- colour / text fragment helpers ----
function words(s) {
  return String(s || '').trim().split(/\s+/).filter(Boolean);
}

function taglineLine2Html(card, text) {
  const w = words(text);
  if (!w.length) return '&nbsp;';
  const span = (col, t) => `<span style="color:${col};">${escapeHtml(t)}</span>`;
  if (w.length === 1) return span(card.accent2, w[0]);
  return [span(card.accent, w[0]), ...w.slice(1).map((x) => span(card.accent2, x))].join(' ');
}

function greetingLine1Html(card, text) {
  const w = words(text);
  const n = w.length;
  if (!n) return '&nbsp;';
  const span = (col, t) => `<span style="color:${col};">${escapeHtml(t)}</span>`;
  if (n === 1) return span(card.accent2, w[0]);
  if (n === 2) return [span(card.ink, w[0]), span(card.accent2, w[1])].join(' ');
  const headN = Math.min(2, n - 2);
  const head = w.slice(0, headN).map((x) => span(card.ink, x));
  const mid = w.slice(headN, n - 1).map((x) => span(card.greetA, x));
  return [...head, ...mid, span(card.accent2, w[n - 1])].join(' ');
}

function lineFont(t) {
  if (t.sans) return `font-family:${SORA};font-style:normal;`;
  return `font-family:${SERIF};font-style:italic;`;
}

function nameFont(t) {
  if (t.sans) return `font-family:${SORA};font-style:normal;`;
  return `font-family:${SERIF};font-style:${t.italic === false ? 'normal' : 'italic'};`;
}

// ---- builders ----

function tagBlockHtml(ctx, availW) {
  const { cfg, card, g } = ctx;
  const t = cfg.text;
  const greet = cfg.message === 'greeting';
  const lead = greet ? g.orn + g.ornGap : 0;
  const textMaxW = Math.max(40, availW - lead - 2);

  if (!greet) {
    const l1 = g.t1, l2 = g.t2;
    const fs1 = fitFs(t.tagline1, textMaxW, l1.fs, { factor: l1.sans ? 1 : 0.95 });
    const fs2 = fitFs(t.tagline2, textMaxW, l2.fs, { factor: l2.sans ? 1 : 0.95 });
    const c1 = l1.sans ? card.ink : card.ink;
    const c2 = l2.sans ? card.accent2 : card.accent2;
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right" style="border-collapse:collapse;">
            <tr><td nowrap style="padding:0;text-align:left;${lineFont(l1)}font-size:${fmt(fs1)}px;line-height:${l1.lh}px;font-weight:${l1.fw};color:${c1};white-space:nowrap;mso-line-height-rule:exactly;">${escapeHtml(t.tagline1) || '&nbsp;'}</td></tr>
            <tr><td nowrap style="padding:0;text-align:left;${lineFont(l2)}font-size:${fmt(fs2)}px;line-height:${l2.lh}px;font-weight:${l2.fw};color:${c2};white-space:nowrap;mso-line-height-rule:exactly;">${taglineLine2Html(card, t.tagline2)}</td></tr>
          </table>`;
  }
  const l1 = g.g1, l2 = g.g2;
  const fs1 = fitFs(t.greeting1, textMaxW, l1.fs, { factor: l1.sans ? 1 : 0.95 });
  const fs2 = fitFs(t.greeting2, textMaxW, l2.fs, { factor: l2.sans ? 1 : 0.95 });
  const ornHtml = `<td width="${g.orn}" height="${g.orn}" valign="middle" style="width:${g.orn}px;height:${g.orn}px;padding:0;font-size:0;line-height:0;vertical-align:middle;"><img src="${ctx.asset('orn-star')}" width="${g.orn}" height="${g.orn}" alt="" border="0" style="display:block;width:${g.orn}px;height:${g.orn}px;border:0;"></td><td width="${g.ornGap}" style="width:${g.ornGap}px;font-size:1px;line-height:1px;">&nbsp;</td>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right" style="border-collapse:collapse;">
            <tr>${ornHtml}<td nowrap valign="middle" style="padding:0;text-align:left;${lineFont(l1)}font-size:${fmt(fs1)}px;line-height:${l1.lh}px;font-weight:${l1.fw};color:${card.ink};white-space:nowrap;vertical-align:middle;mso-line-height-rule:exactly;">${greetingLine1Html(card, t.greeting1)}</td></tr>
            <tr><td colspan="2" width="${lead}" height="${l2.lh}" style="width:${lead}px;height:${l2.lh}px;font-size:1px;line-height:1px;">&nbsp;</td><td nowrap style="padding:0;text-align:left;${lineFont(l2)}font-size:${fmt(fs2)}px;line-height:${l2.lh}px;font-weight:${l2.fw};color:${card.greetA};white-space:nowrap;mso-line-height-rule:exactly;">${escapeHtml(t.greeting2) || '&nbsp;'}</td></tr>
          </table>`;
}

function mastheadHtml(ctx) {
  const { cfg, card, g } = ctx;
  const t = cfg.text;
  const tagW = g.tagW[cfg.message === 'greeting' ? 'greet' : 'tag'];
  const whoW = g.innerW - tagW;
  const sufEst = t.badge ? (emWidth(` [${t.badge}]`) + 0.6) * g.suffix.fs * 1.05 + g.suffix.gap : 0;
  const nameFs = fitFs(t.name, whoW - 12 - sufEst, g.name.fs, { factor: g.name.sans ? 1 : 0.74 });
  const roleFs = fitFs(t.role, whoW - 12, g.role.fs, { factor: 1, ls: parseFloat(g.role.ls) || 0 });
  const suffixHtml = t.badge
    ? `<span style="margin-left:${g.suffix.gap}px;font-family:${SORA};font-style:normal;font-size:${g.suffix.fs}px;line-height:${g.suffix.fs}px;font-weight:700;letter-spacing:${g.suffix.ls};color:${card.suffix};white-space:nowrap;">&nbsp;[${escapeHtml(t.badge)}]</span>`
    : '';
  return `<table role="presentation" width="${g.innerW}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:${g.innerW}px;table-layout:fixed;">
        <tr>
          <td width="${whoW}" valign="top" style="width:${whoW}px;padding:${g.mastPT}px 0 0 0;vertical-align:top;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
              <tr><td nowrap style="padding:0;${nameFont(g.name)}font-size:${fmt(nameFs)}px;line-height:${g.name.lh}px;font-weight:${g.name.fw};letter-spacing:${g.name.ls};color:${card.ink};white-space:nowrap;mso-line-height-rule:exactly;">${escapeHtml(t.name) || '&nbsp;'}${suffixHtml}</td></tr>
              <tr><td nowrap style="padding:${g.role.pt}px 0 0 0;font-family:${SORA};font-size:${fmt(roleFs)}px;line-height:${g.role.lh}px;font-weight:${g.role.fw};letter-spacing:${g.role.ls};color:${card.role};white-space:nowrap;mso-line-height-rule:exactly;">${escapeHtml(t.role) || '&nbsp;'}</td></tr>
            </table>
          </td>
          <td width="${tagW}" valign="top" align="right" style="width:${tagW}px;padding:${g.mastPT}px 0 0 0;vertical-align:top;text-align:right;">
          ${tagBlockHtml(ctx, tagW)}
          </td>
        </tr>
      </table>`;
}

function hairlineRowHtml(ctx) {
  const { card, g } = ctx;
  const grad = `linear-gradient(90deg,${card.hair[0]},${card.hair[1]} 45%,${card.hair[2]})`;
  if (ctx.mode === 'live') {
    return `<tr><td height="${g.bar}" style="height:${g.bar}px;padding:0;font-size:0;line-height:${g.bar}px;background:${grad};mso-line-height-rule:exactly;">&nbsp;</td></tr>`;
  }
  const name = g.bar === 2 ? 'bar' : 'hairline';
  return `<tr><td style="padding:0;font-size:0;line-height:0;"><img src="${ctx.asset(name)}" width="${g.innerW}" height="${g.bar}" alt="" border="0" style="display:block;width:${g.innerW}px;height:${g.bar}px;border:0;"></td></tr>`;
}

function vruleCellHtml(ctx) {
  if (!ctx.g.vrule) return '';
  if (ctx.mode === 'live') {
    const c = ctx.card.hair[0];
    return `<td width="1" height="${ctx.g.H}" style="width:1px;height:${ctx.g.H}px;padding:0;font-size:0;line-height:0;background:linear-gradient(180deg,rgba(0,0,0,0),${c} 14%,${c} 86%,rgba(0,0,0,0));">&nbsp;</td>`;
  }
  return `<td width="1" height="${ctx.g.H}" style="width:1px;height:${ctx.g.H}px;padding:0;font-size:0;line-height:0;"><img src="${ctx.asset('vrule')}" width="1" height="${ctx.g.H}" alt="" border="0" style="display:block;width:1px;height:${ctx.g.H}px;border:0;"></td>`;
}

function anchorHtml(href, color, text) {
  const t = escapeHtml(text || '');
  if (!href) return t || '&nbsp;';
  return `<a href="${escapeHtml(href)}" style="color:${color};text-decoration:none;">${t}</a>`;
}

function contactColHtml(ctx, colW, textW, icon, label, v1, v2) {
  const { card, g, cfg } = ctx;
  const t1 = String(v1 || ''), t2 = String(v2 || '');
  let fs = g.valFs;
  fs = Math.min(fs, fitFs(t1, textW - 2, g.valFs, { factor: 1.02, min: 0.62 }));
  fs = Math.min(fs, fitFs(t2, textW - 2, g.valFs, { factor: 1.02, min: 0.62 }));
  const labFs = fitFs(label, textW - 2, g.labFs, { factor: 1.06, ls: g.labLs, min: 0.55 });
  return `<td width="${colW}" valign="top" style="width:${colW}px;padding:0;vertical-align:top;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
            <tr><td width="${g.icoCell}" height="${g.ctH}" valign="middle" style="width:${g.icoCell}px;height:${g.ctH}px;padding:0;font-size:0;line-height:0;vertical-align:middle;"><img src="${ctx.asset(icon)}" width="${g.icoS}" height="${g.icoS}" alt="" border="0" style="display:block;width:${g.icoS}px;height:${g.icoS}px;border:0;outline:none;text-decoration:none;"></td><td width="${textW}" valign="top" style="width:${textW}px;padding:0;vertical-align:top;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr><td nowrap style="padding:0;font-family:${SORA};font-size:${fmt(labFs)}px;line-height:${g.labH}px;font-weight:800;letter-spacing:${g.labLs}px;color:${card.lab};white-space:nowrap;mso-line-height-rule:exactly;">${escapeHtml(label)}</td></tr>
                <tr><td height="${g.labGap}" style="height:${g.labGap}px;font-size:1px;line-height:${g.labGap}px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
                <tr><td nowrap style="padding:0;font-family:${SORA};font-size:${fmt(fs)}px;line-height:${g.valH}px;font-weight:600;letter-spacing:.1px;color:${card.ink2};white-space:nowrap;mso-line-height-rule:exactly;">${v1 || '&nbsp;'}</td></tr>
                <tr><td nowrap style="padding:0;font-family:${SORA};font-size:${fmt(fs)}px;line-height:${g.valH}px;font-weight:500;letter-spacing:.1px;color:${card.dim};white-space:nowrap;mso-line-height-rule:exactly;">${v2 || '&nbsp;'}</td></tr>
              </table>
            </td></tr>
          </table>
        </td>`;
}

function sepCellHtml(ctx) {
  const { g } = ctx;
  return `<td width="1" valign="top" style="width:1px;padding:${g.sepTop}px 0 0 0;vertical-align:top;font-size:0;line-height:0;"><img src="${ctx.asset('sep')}" width="1" height="${g.sepH}" alt="" border="0" style="display:block;width:1px;height:${g.sepH}px;border:0;"></td>`;
}

function gapCell(w) {
  return w > 0 ? `<td width="${w}" style="width:${w}px;font-size:1px;line-height:1px;">&nbsp;</td>` : '';
}

function contactsTableHtml(ctx) {
  const { cfg, card, g } = ctx;
  const t = cfg.text, l = cfg.links;
  const cc = l.countryCode;
  const v1 = anchorHtml(toTel(t.mobile1, cc), card.ink2, t.mobile1);
  const v2 = anchorHtml(toTel(t.mobile2, cc), card.dim, t.mobile2);
  const v3 = anchorHtml(mailto(t.email), card.ink2, t.email);
  const siteHref = safeUrl(l.website);
  const v4 = siteHref
    ? `<a href="${escapeHtml(siteHref)}" target="_blank" rel="noopener" style="color:${card.dim};text-decoration:none;">${escapeHtml(t.website) || escapeHtml(siteHref)}</a>`
    : escapeHtml(t.website) || '&nbsp;';
  const v5 = escapeHtml(t.station1) || '&nbsp;';
  const v6 = escapeHtml(t.station2) || '&nbsp;';
  return contactColHtml(ctx, g.cols[0], g.textW[0], 'ico-phone', 'MOBILE', v1, v2)
    + gapCell(g.cols[1]) + sepCellHtml(ctx) + gapCell(g.cols[3])
    + contactColHtml(ctx, g.cols[4], g.textW[1], 'ico-mail', 'EMAIL · WEB', v3, v4)
    + gapCell(g.cols[5]) + sepCellHtml(ctx) + gapCell(g.cols[7])
    + contactColHtml(ctx, g.cols[8], g.textW[2], 'ico-pin', 'STATION', v5, v6);
}

function combinedRowHtml(ctx) {
  // minimal big: contacts + follow inline on one row (height combH)
  const { cfg, card, g } = ctx;
  const t = cfg.text, l = cfg.links;
  const cc = l.countryCode;
  const v1 = anchorHtml(toTel(t.mobile1, cc), card.ink2, t.mobile1);
  const v2 = anchorHtml(toTel(t.mobile2, cc), card.dim, t.mobile2);
  const v3 = anchorHtml(mailto(t.email), card.ink2, t.email);
  const siteHref = safeUrl(l.website);
  const v4 = siteHref
    ? `<a href="${escapeHtml(siteHref)}" target="_blank" rel="noopener" style="color:${card.dim};text-decoration:none;">${escapeHtml(t.website) || escapeHtml(siteHref)}</a>`
    : escapeHtml(t.website) || '&nbsp;';
  const v5 = escapeHtml(t.station1) || '&nbsp;';
  const v6 = escapeHtml(t.station2) || '&nbsp;';
  const contacts = contactColHtml(ctx, g.combCols[0], g.combTextW[0], 'ico-phone', 'MOBILE', v1, v2)
    + gapCell(g.combGap)
    + contactColHtml(ctx, g.combCols[1], g.combTextW[1], 'ico-mail', 'EMAIL · WEB', v3, v4)
    + gapCell(g.combGap)
    + contactColHtml(ctx, g.combCols[2], g.combTextW[2], 'ico-pin', 'STATION', v5, v6);
  const nets = SOCIAL_NETS.filter((n) => cfg.social[n]);
  const foll = nets.length
    ? `<td width="${g.combGap}" style="width:${g.combGap}px;font-size:1px;line-height:1px;">&nbsp;</td><td width="${g.combFolW}" height="${g.combH}" valign="middle" style="width:${g.combFolW}px;height:${g.combH}px;padding:0;vertical-align:middle;">${followTableHtml(ctx, g.folLabW, g.socS, g.socGaps, g.folH, g.folFs, g.folLs)}</td>`
    : '';
  return `<table role="presentation" width="${g.innerW}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:${g.innerW}px;table-layout:fixed;">
        <tr>${contacts}${foll}</tr>
      </table>`;
}

function followTableHtml(ctx, labW, socS, gaps, h, fs, ls) {
  const { cfg, card } = ctx;
  const nets = SOCIAL_NETS.filter((n) => cfg.social[n]);
  const label = cfg.text.socialLabel || 'FOLLOW US';
  const labFs = fitFs(label, labW - 4, fs, { factor: 1.06, ls, min: 0.55 });
  const labelTd = `<td width="${labW}" height="${h}" valign="middle" nowrap style="width:${labW}px;height:${h}px;padding:0;font-family:${SORA};font-size:${fmt(labFs)}px;line-height:${fs}px;font-weight:800;letter-spacing:${ls}px;color:${card.folLab};white-space:nowrap;vertical-align:middle;mso-line-height-rule:exactly;">${escapeHtml(label)}</td>`;
  const altName = (n) => (n === 'x' ? 'X' : n[0].toUpperCase() + n.slice(1));
  const cells = nets.map((n, i) => {
    const img = `<img src="${ctx.asset('soc-' + n)}" width="${socS}" height="${socS}" alt="${altName(n)}" border="0" style="display:block;width:${socS}px;height:${socS}px;border:0;outline:none;text-decoration:none;">`;
    const href = safeUrl(cfg.links[n]);
    const inner = href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener" style="text-decoration:none;border:0;outline:none;">${img}</a>` : img;
    const gap = i < nets.length - 1 ? gapCell(gaps[Math.min(i, gaps.length - 1)]) : '';
    return `<td width="${socS}" height="${h}" valign="middle" style="width:${socS}px;height:${h}px;padding:0;font-size:0;line-height:0;vertical-align:middle;">${inner}</td>${gap}`;
  }).join('');
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>${labelTd}${cells}</tr></table>`;
}

// ---- live preview script (browser only, runs inside the srcdoc iframe) ----
function liveScriptHtml(spec) {
  const json = JSON.stringify(spec).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<script id="sc-live-spec" type="application/json">${json}</script>
<script type="module">
import { prepareMotion } from '/shared/motion-draw.js';
const spec = JSON.parse(document.getElementById('sc-live-spec').textContent);
const cv = document.getElementById('sc-panel');
if (cv) {
  const dpr = cv.width / spec.w;
  const ctx = cv.getContext('2d');
  try {
    await Promise.all([document.fonts.load('800 46px Sora'), document.fonts.load('700 12px Sora'), document.fonts.load('400 20px "DM Serif Display"')]);
    await document.fonts.ready;
  } catch (e) {}
  const motion = await prepareMotion(spec);
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t0 = performance.now();
  if (still) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    motion.draw(ctx, motion.T * 0.5);
  } else {
    const tick = (now) => {
      const t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, spec.w, spec.h);
      motion.draw(ctx, t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
</script>`;
}

// ---- panel & motion specs ----

export function motionSpec(cfg, size) {
  const s = size === 'small' ? 'small' : 'big';
  const tpl = getTemplate(cfg.template);
  const anim = cfg.animation;
  return {
    v: 1,
    templateId: tpl.id,
    size: s,
    w: CANVAS[s].panelW,
    h: CANVAS[s].panelH,
    palette: tpl.panel,
    animation: {
      type: anim.type,
      monogram: anim.monogram,
      ringText: anim.ringText,
      phrases: anim.phrases,
      duration: anim.duration,
      accent: anim.accent || '',
      features: anim.features
    },
    reveal: anim.portrait || cfg.brand.crestImage || null
  };
}

export function iconSpec(cfg) {
  const tpl = getTemplate(cfg.template);
  const card = tpl.card;
  return {
    v: 1,
    names: iconNames(cfg),
    ico: tpl.ico,
    crest: tpl.crest
      ? {
          ...tpl.crest,
          image: cfg.brand.crestImage || null,
          monogram: (cfg.brand.crestMonogram || initialsOf(cfg.text.name) || cfg.animation.monogram || 'SC').slice(0, 4),
          ring: (cfg.brand.crestRing || '').slice(0, 6)
        }
      : null,
    hair: card.hair,
    sep: card.sep,
    vrule: card.hair[0],
    star: tpl.panel.star,
    accent: card.accent,
    accent2: card.accent2
  };
}

export function iconKey(cfg) {
  return hash53(JSON.stringify(iconSpec(cfg)));
}

export function iconNames(cfg) {
  const tpl = getTemplate(cfg.template);
  const names = ['ico-phone', 'ico-mail', 'ico-pin'];
  for (const n of SOCIAL_NETS) if (cfg.social[n]) names.push('soc-' + n);
  if (tpl.crest) names.push('crest');
  names.push(tpl.family === 'horizon' ? 'bar' : 'hairline');
  names.push('sep');
  if (tpl.family === 'editorial') names.push('vrule');
  if (cfg.message === 'greeting') names.push('orn-star');
  return names;
}

// ---- main renderer ----

export function renderSignature(cfg, opts = {}) {
  const size = opts.size === 'small' ? 'small' : 'big';
  const mode = opts.mode === 'live' ? 'live' : 'export';
  const tpl = getTemplate(cfg.template);
  const card = tpl.card;
  const g = geo(cfg, size);
  const family = tpl.family;
  const asset = opts.asset || ((n) => `${opts.iconBase || ''}${n}.png`);
  const fontCss = opts.fontCss || '';
  const t = cfg.text;
  const title = opts.title || `${t.name || 'Signature'} — ${size === 'big' ? 'New Mail' : 'Reply'}`;
  const ctx = { cfg, tpl, card, g, size, family, mode, asset };

  let panelCell;
  if (mode === 'live') {
    const spec = motionSpec(cfg, size);
    panelCell = `<canvas id="sc-panel" width="${g.panelW * 2}" height="${g.H * 2}" aria-label="${escapeHtml(t.name || 'Signature')} animated seal" style="display:block;width:${g.panelW}px;height:${g.H}px;background:${tpl.panel.bg[0]};"></canvas>`;
  } else {
    const alt = opts.panelAlt || `${t.name || 'Personal'} animated seal`;
    panelCell = `<img src="${escapeHtml(opts.panelSrc || '')}" width="${g.panelW}" height="${g.H}" alt="${escapeHtml(alt)}" border="0" style="display:block;width:${g.panelW}px;height:${g.H}px;border:0;outline:none;text-decoration:none;background:${tpl.panel.bg[0]};font-family:${SORA};font-size:11px;line-height:14px;color:#ffffff;">`;
  }

  const nets = SOCIAL_NETS.filter((n) => cfg.social[n]);
  const useCombined = !!g.combined;
  const followRow = !useCombined && nets.length
    ? `<tr><td height="${g.ctGap}" style="height:${g.ctGap}px;font-size:1px;line-height:${g.ctGap}px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
        <tr><td style="padding:0;font-size:0;line-height:0;">
      ${followTableHtml(ctx, g.folLabW, g.socS, g.socGaps, g.folH, g.folFs, g.folLs)}
        </td></tr>`
    : '';
  const afterContacts = useCombined
    ? `<tr><td height="${g.combH}" style="height:${g.combH}px;padding:0;vertical-align:top;">
      ${combinedRowHtml(ctx)}
        </td></tr>`
    : `<tr><td height="${g.ctH}" style="height:${g.ctH}px;padding:0;vertical-align:top;">
      <table role="presentation" width="${g.innerW}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:${g.innerW}px;table-layout:fixed;">
        <tr>${contactsTableHtml(ctx)}</tr>
      </table>
        </td></tr>${followRow}`;
  // keep total height constant when the follow row is absent
  const bottomH = !useCombined && !nets.length ? g.bottom + g.ctGap + g.folH : g.bottom;

  const crestCell = tpl.crest
    ? `<td width="${g.crestW}" valign="middle" align="center" style="width:${g.crestW}px;padding:0;font-size:0;line-height:0;vertical-align:middle;">
      <img src="${ctx.asset('crest')}" width="${g.crestS}" height="${g.crestS}" alt="${escapeHtml((cfg.brand.crestRing || t.name || 'Company') + ' crest')}" border="0" style="display:block;width:${g.crestS}px;height:${g.crestS}px;border:0;outline:none;text-decoration:none;">
    </td>
    ${sp(g.padR, 1)}`
    : '';

  const liveTail = mode === 'live' ? liveScriptHtml(motionSpec(cfg, size)) : '';

  return `<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${escapeHtml(title)}</title>
<style>
${fontCss}
html,body{margin:0;padding:0;background:${card.bg};}
</style>
</head>
<body style="margin:0;padding:0;background:${card.bg};">
<table role="presentation" width="${g.W}" cellpadding="0" cellspacing="0" border="0" align="left" style="border-collapse:collapse;width:${g.W}px;max-width:${g.W}px;table-layout:fixed;background:${card.bg};">
  <tr>
    <td width="${g.panelW}" valign="top" style="width:${g.panelW}px;padding:0;font-size:0;line-height:0;vertical-align:top;">
      ${panelCell}
    </td>
    <td width="${g.contentW}" valign="top" style="width:${g.contentW}px;padding:0;font-family:${SORA};font-size:12px;line-height:16px;color:${card.ink2};background:${card.bg};vertical-align:top;">
      <table role="presentation" width="${g.contentW}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:${g.contentW}px;table-layout:fixed;background:${card.bg};">
        <tr>
          ${vruleCellHtml(ctx)}
          ${sp(g.padL, 1)}
          <td width="${g.innerW}" valign="top" style="width:${g.innerW}px;padding:0;vertical-align:top;background:${card.bg};">
      <table role="presentation" width="${g.innerW}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:${g.innerW}px;background:${card.bg};">
        <tr><td height="${g.mastH}" style="height:${g.mastH}px;padding:0;vertical-align:top;">
      ${mastheadHtml(ctx)}
        </td></tr>
        ${hairlineRowHtml(ctx)}
        <tr><td height="${g.hrGap}" style="height:${g.hrGap}px;font-size:1px;line-height:${g.hrGap}px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
        ${afterContacts}
        <tr><td height="${bottomH}" style="height:${bottomH}px;font-size:1px;line-height:${bottomH}px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
      </table>
          </td>
          ${sp(g.slack, 1)}
        </tr>
      </table>
    </td>
    ${crestCell}
  </tr>
</table>
${liveTail}
</body>
</html>
`;
}

export function buildHostedTemplates(cfg, opts = {}) {
  const base = String(opts.baseUrl || '').replace(/\/+$/, '');
  const slug = opts.slug || 'signature';
  const mk = (size) =>
    renderSignature(cfg, {
      size,
      mode: 'export',
      panelSrc: `${base}/${slug}-${size === 'big' ? 'newmail' : 'reply'}.gif`,
      asset: (n) => `${base}/${slug}-${n}.png`,
      fontCss: opts.fontCss || '',
      title: opts.title
    });
  return { newmail: mk('big'), reply: mk('small') };
}
