// SealCraft motion engine: deterministic Canvas-2D animations for the signature's animated seal panel.
// Runs identically in the browser preview and in the Playwright frame renderer.
// All motion is a pure function of time t in [0, T), with T = round(duration * 12.5) / 12.5,
// and every animated term completes an integer number of cycles per loop so the GIF loops seamlessly.

export const FPS = 12.5;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;

function windowP(tf, passes) {
  for (const [a, b] of passes) {
    if (tf >= a && tf <= b) return easeInOutSine((tf - a) / (b - a));
  }
  return -1;
}

export function frameCount(duration) {
  return Math.max(1, Math.round(duration * FPS));
}
export function loopSeconds(duration) {
  return frameCount(duration) / FPS;
}

// ---- colour helpers ----
function parseColor(c) {
  if (Array.isArray(c)) return [c[0], c[1], c[2], c.length > 3 ? c[3] : 1];
  if (typeof c === 'string') {
    const s = c.trim();
    if (s[0] === '#') {
      let h = s.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      if (h.length >= 6) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
    }
    const m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) {
      const p = m[1].split(',').map((x) => parseFloat(x));
      return [p[0] || 0, p[1] || 0, p[2] || 0, p.length > 3 ? p[3] : 1];
    }
  }
  return [255, 255, 255, 1];
}
function css(c, a) {
  const p = parseColor(c);
  const alpha = clamp((p[3] === undefined ? 1 : p[3]) * (a === undefined ? 1 : a));
  return `rgba(${Math.round(p[0])},${Math.round(p[1])},${Math.round(p[2])},${alpha.toFixed(3)})`;
}
function mixRgb(a, b, k) {
  const pa = parseColor(a), pb = parseColor(b);
  return [lerp(pa[0], pb[0], k), lerp(pa[1], pb[1], k), lerp(pa[2], pb[2], k), 1];
}
function hexStr(c) {
  const p = parseColor(c);
  return '#' + [p[0], p[1], p[2]].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}
const lighten = (c, k) => mixRgb(c, [255, 255, 255, 1], k);
const darken = (c, k) => mixRgb(c, [0, 0, 0, 1], k);

function seeded(i) {
  const r = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  return r - Math.floor(r);
}

function applyAccent(pal, accent) {
  if (!accent) return pal;
  const a = parseColor(accent);
  const rimB = [lighten(a, 0.35), a, darken(a, 0.28), pal.rimB[3], lighten(a, 0.35)];
  const rimA = [
    [clamp(lerp(a[0], 255, 0.55), 0, 255), clamp(lerp(a[1], 255, 0.55), 0, 255), clamp(lerp(a[2], 255, 0.55), 0, 255), 1],
    [clamp(lerp(a[0], 255, 0.22), 0, 255), clamp(lerp(a[1], 255, 0.22), 0, 255), clamp(lerp(a[2], 255, 0.22), 0, 255), 1],
    pal.rimA[2], pal.rimA[3],
    [clamp(lerp(a[0], 255, 0.55), 0, 255), clamp(lerp(a[1], 255, 0.55), 0, 255), clamp(lerp(a[2], 255, 0.55), 0, 255), 1]
  ];
  return { ...pal, accent: accent, accent2: hexStr(lighten(a, 0.35)), rimA, rimB, glow: [css(a, 0.55), css(darken(a, 0.15), 0.28)] };
}

// ---- primitives ----

// Conic-gradient disc approximated with thin wedges.
function drawConicDisc(ctx, cx, cy, r, stops, fromDeg, segs = 96) {
  const n = stops.length;
  const cols = stops.map(parseColor);
  const base = (fromDeg * Math.PI) / 180;
  for (let i = 0; i < segs; i++) {
    const u = i / segs;
    const f = u * n;
    const i0 = Math.floor(f) % n;
    const i1 = (i0 + 1) % n;
    const k = f - Math.floor(f);
    const c = mixRgb(cols[i0], cols[i1], k);
    const a0 = base + u * TAU;
    const a1 = base + ((i + 1.02) / segs) * TAU;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a0, a1);
    ctx.closePath();
    ctx.fillStyle = css(c, 1);
    ctx.fill();
  }
}

function drawRingText(ctx, cx, cy, radius, text, rotRad, fill, fs) {
  const chars = Array.from(text || '');
  const n = chars.length;
  if (!n) return;
  const size = clamp(fs + (46 - n) * 0.05, fs, fs * 1.28);
  ctx.save();
  ctx.font = `700 ${size.toFixed(2)}px Sora,'Segoe UI',Arial,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  const step = TAU / n;
  for (let i = 0; i < n; i++) {
    const ch = chars[i];
    if (ch === ' ') continue;
    const a = rotRad + i * step;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.translate(0, -radius);
    ctx.fillText(ch, 0, 0.5);
    ctx.restore();
  }
  ctx.restore();
}

function starPath(ctx, x, y, R, inner = 0.26, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 === 0 ? R : R * inner;
    const a = rot + (i * Math.PI) / 4;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function glowDot(ctx, x, y, r, rgb, alpha) {
  if (!(r > 0)) return;
  const R = Math.round(rgb[0]), G = Math.round(rgb[1]), B = Math.round(rgb[2]);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${R},${G},${B},${clamp(alpha).toFixed(3)})`);
  g.addColorStop(1, `rgba(${R},${G},${B},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// ---- backdrop layers ----

function drawBackdrop(ctx, w, h, pal, t, T, feat) {
  const W = TAU / T;
  const sx = w / 232, sy = h / 174;

  // base gradient (135deg)
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, pal.bg[0]);
  g.addColorStop(0.4, pal.bg[1]);
  g.addColorStop(1, pal.bg[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (feat.aurora) {
    const blobs = [
      { x: 45 * sx + 12 * sx * Math.sin(W * t), y: 23 * sy + 8 * sy * Math.cos(W * t), r: 115 * sx * (1 + 0.07 * Math.sin(W * t + 0.5)), c: pal.aur[0] },
      { x: 115 * sx + 10 * sx * Math.cos(W * t + 0.8), y: 169 * sy + 9 * sy * Math.sin(W * t + 0.4), r: 105 * sx * (1 + 0.06 * Math.sin(W * t + 1.9)), c: pal.aur[1] },
      { x: 179 * sx + 8 * sx * Math.sin(W * t + 2.1), y: 71 * sy + 7 * sy * Math.cos(W * t + 1.3), r: 95 * sx * (1 + 0.1 * Math.sin(W * t + 1.7)), c: pal.aur[2] }
    ];
    for (const b of blobs) {
      const pc = parseColor(b.c);
      const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      rg.addColorStop(0, css(pc, 1));
      rg.addColorStop(0.68, css(pc, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
  }

  if (feat.ribbons) {
    const specs = [
      { base: 26, amp: 9, fr: 0.042, ph: 0.3, m: 2, amp2: 3.5, fr2: 0.085, ph2: 1.2, m2: -1, c: pal.rib[0], lw: 1.1 },
      { base: 56, amp: 12, fr: 0.034, ph: 1.4, m: 1, amp2: 4, fr2: 0.071, ph2: 0.2, m2: 2, c: pal.rib[0], lw: 1.3 },
      { base: 88, amp: 10, fr: 0.046, ph: 2.2, m: 1, amp2: 5, fr2: 0.062, ph2: 2.7, m2: -1, c: pal.rib[1], lw: 1.2 },
      { base: 120, amp: 11, fr: 0.038, ph: 0.9, m: 2, amp2: 4, fr2: 0.08, ph2: 1.9, m2: -2, c: pal.rib[0], lw: 1.0 },
      { base: 148, amp: 9, fr: 0.044, ph: 2.9, m: 1, amp2: 4, fr2: 0.07, ph2: 0.6, m2: 1, c: pal.rib[1], lw: 1.4 }
    ];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const f of specs) {
      ctx.beginPath();
      for (let x = -6; x <= 252; x += 4) {
        const dx = x < 232 ? x : 232 + (x - 232) * 0.4;
        const y = f.base + f.amp * Math.sin(f.fr * x + f.ph + f.m * W * t) + f.amp2 * Math.sin(f.fr2 * x + f.ph2 + f.m2 * W * t);
        const px = dx * sx, py = y * sy;
        if (x === -6) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = css(parseColor(f.c), 1);
      ctx.lineWidth = f.lw;
      ctx.stroke();
    }
    ctx.restore();
  }

  if (feat.dust) {
    for (let i = 0; i < 12; i++) {
      const rx = seeded(i * 1.31), ry = seeded(i * 5.17 + 9);
      const bx = (8 + rx * 200) * sx, by = (6 + ry * 160) * sy;
      const size = (1.8 + (i % 4) * 0.65) * sx;
      const ph = (i * 0.37) % 1;
      const amp = (4 + (i % 5) * 2) * sx;
      const phase = i * 1.73;
      const m = 2 + (i % 3);
      const fr = (ph + t / T) % 1;
      const yy = (6 + ((by / sy - 6 + fr * 162) % 162)) * sy;
      const xx = bx + Math.sin(3 * W * t + phase) * amp;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(m * W * t + phase));
      const alpha = tw * Math.sin(Math.PI * fr) * 0.66;
      if (alpha > 0.01) glowDot(ctx, xx, yy, size * 2.4, pal.dustRgb, alpha);
    }
  }

  // snow + star flakes (festive)
  drawSnow(ctx, w, h, pal, t, T, feat);
}

function drawSnow(ctx, w, h, pal, t, T, feat) {
  if (!feat.snow && !feat.starFlakes) return;
  const R = 174;
  const sx = w / 232, sy = h / 174;
  for (let i = 0; i < 26; i++) {
    const isStar = i % 8 === 3;
    if (isStar && !feat.starFlakes) continue;
    if (!isStar && !feat.snow) continue;
    const x = 4 + seeded(i) * 222;
    const y0 = seeded(i + 50) * R;
    const speed = ((i % 4 === 0) ? 2 : 1) * R / T;
    const size = isStar ? 4.6 + (i % 3) * 0.9 : 1.5 + (i % 5) * 0.42;
    const drift = 4 + (i % 4) * 2.6;
    const dw = 1 + (i % 2);
    const dph = i * 1.7;
    const tw = 2 + (i % 3);
    const tph = i * 2.3;
    const op = isStar ? 0.95 : 0.55 + (i % 3) * 0.15;
    const yy = (((y0 + t * speed) % R) + R) % R - 8;
    const xx = x + Math.sin(t * dw + dph) * drift;
    const k = 0.55 + 0.45 * Math.sin(t * tw * (TAU / T) + tph);
    const alpha = op * (0.72 + 0.28 * k);
    const px = xx * sx, py = yy * sy;
    if (isStar) {
      ctx.save();
      ctx.globalAlpha = clamp(alpha);
      const g = ctx.createRadialGradient(px, py, 0, px, py, size * sx * 0.9);
      g.addColorStop(0, pal.star[0]);
      g.addColorStop(0.55, pal.star[1]);
      g.addColorStop(1, pal.star[2]);
      ctx.fillStyle = g;
      starPath(ctx, px, py, size * sx * (0.72 + 0.36 * k), 0.3, Math.PI / 4 * 0 + (k * 0.3));
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = clamp(alpha);
      const rr = size * sx * 0.62 * (0.72 + 0.36 * k);
      const g = ctx.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, '#f2f8ff');
      g.addColorStop(1, 'rgba(242,248,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, rr, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ---- seal building blocks ----

function drawStairGrid(ctx, cx, cy, r, alpha) {
  // subtle woven staircase pattern (echo of the v11 monogram face)
  const tile = (r * 2) / 2.0; // 62px at 124px face
  const u = tile / 74;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  ctx.strokeStyle = `rgba(255,255,255,${(0.11 * alpha).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.8, r * 0.012);
  const x0 = cx - Math.ceil(r / tile) * tile - tile;
  const y0 = cy - Math.ceil(r / tile) * tile - tile;
  for (let ty = y0; ty < cy + r + tile; ty += tile) {
    for (let tx = x0; tx < cx + r + tile; tx += tile) {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(u, u);
      ctx.beginPath();
      ctx.moveTo(0, 14); ctx.lineTo(14, 14); ctx.lineTo(14, 0);
      ctx.moveTo(14, 28); ctx.lineTo(28, 28); ctx.lineTo(28, 14); ctx.lineTo(42, 14); ctx.lineTo(42, 0);
      ctx.moveTo(28, 42); ctx.lineTo(42, 42); ctx.lineTo(42, 28); ctx.lineTo(56, 28); ctx.lineTo(56, 14); ctx.lineTo(70, 14);
      ctx.moveTo(42, 56); ctx.lineTo(56, 56); ctx.lineTo(56, 42); ctx.lineTo(70, 42); ctx.lineTo(70, 28); ctx.lineTo(84, 28);
      ctx.moveTo(0, 42); ctx.lineTo(14, 42); ctx.lineTo(14, 28); ctx.lineTo(28, 28); ctx.lineTo(28, 14);
      ctx.moveTo(0, 56); ctx.lineTo(14, 56); ctx.lineTo(14, 42);
      ctx.moveTo(56, 28); ctx.lineTo(56, 14); ctx.lineTo(70, 14); ctx.lineTo(70, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawMonoFace(ctx, cx, cy, r, pal, monogram, tf, opts = {}) {
  const m = opts.m || 0;
  const light = !!opts.light;
  const k = r / 62;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();

  const baseScale = (1 + 0.015 * Math.sin(2 * (TAU / opts.T) * tf * opts.T)) + 0.24 * m;
  // breath is computed by caller time via opts.t
  const t = opts.t || 0, T = opts.T || 10;
  const breath = 1 + 0.015 * Math.sin(2 * (TAU / T) * t) + 0.24 * m;
  void baseScale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((10 * m * Math.PI) / 180);
  if (m > 0.001) {
    ctx.scale(breath, breath);
    try { ctx.filter = `blur(${(2.6 * m * k).toFixed(2)}px) brightness(${(1 - 0.12 * m).toFixed(3)})`; } catch { /* ignore */ }
  }
  ctx.translate(-cx, -cy);

  // background
  if (light) {
    const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    g.addColorStop(0, css(lighten(pal.plate, 0.2), 1));
    g.addColorStop(0.5, css(pal.plate, 1));
    g.addColorStop(1, css(lighten(pal.rimA[2], 0.45), 1));
    ctx.fillStyle = g;
    ctx.fillRect(cx - r * 1.6, cy - r * 1.6, r * 3.2, r * 3.2);
  } else {
    const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    g.addColorStop(0, pal.amBg[0]);
    g.addColorStop(0.48, pal.amBg[1]);
    g.addColorStop(1, pal.amBg[2]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2, 0, TAU);
    ctx.fill();
    const rg = ctx.createRadialGradient(cx, cy - r * 0.36, 0, cx, cy - r * 0.36, r * 1.3);
    rg.addColorStop(0, pal.amGlow);
    rg.addColorStop(0.68, css(parseColor(pal.amGlow), 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2, 0, TAU);
    ctx.fill();
  }
  // woven texture
  drawStairGrid(ctx, cx, cy, r, light ? 0.35 : 1);

  // monogram
  const text = monogram || 'AM';
  let fs = 46 * k;
  ctx.font = `800 ${fs.toFixed(2)}px Sora,'Segoe UI',Arial,sans-serif`;
  let tw = ctx.measureText(text).width;
  const maxW = r * 1.46;
  if (tw > maxW) {
    fs = fs * (maxW / tw);
    ctx.font = `800 ${fs.toFixed(2)}px Sora,'Segoe UI',Arial,sans-serif`;
    tw = ctx.measureText(text).width;
  }
  const grad = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
  if (light) {
    grad.addColorStop(0, pal.amBg[0]);
    grad.addColorStop(0.5, pal.amBg[2]);
    grad.addColorStop(1, pal.amBg[0]);
    ctx.shadowColor = 'rgba(0,8,30,.25)';
    ctx.shadowBlur = 2.5 * k;
    ctx.shadowOffsetY = 1.5 * k;
  } else {
    grad.addColorStop(0, pal.mono[0]);
    grad.addColorStop(0.44, pal.mono[1]);
    grad.addColorStop(0.58, pal.mono[2]);
    grad.addColorStop(1, pal.mono[3]);
    ctx.shadowColor = 'rgba(0,8,30,.55)';
    ctx.shadowBlur = 5 * k;
    ctx.shadowOffsetY = 3 * k;
  }
  ctx.fillStyle = grad;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ls = fs * -0.03;
  // manual letter-spacing so the look does not depend on ctx.letterSpacing support
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + ls * Math.max(0, chars.length - 1);
  let px = cx - total / 2;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], px + widths[i] / 2, cy + 1.5 * k);
    px += widths[i] + ls;
  }
  ctx.shadowColor = 'transparent';
  ctx.restore();
  ctx.restore();
}

function drawPortraitInCircle(ctx, cx, cy, r, img, opt = {}) {
  const zoom = opt.zoom === undefined ? 1 : opt.zoom;
  const rot = ((opt.rot || 0) * Math.PI) / 180;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(zoom, zoom);
  const d = 2 * r;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const bk = Math.max(d / iw, d / ih);
  const dw = iw * bk, dh = ih * bk;
  const dx = -dw / 2;
  const dy = -dh / 2 + (d - dh) * 0.08;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function drawFaceOverlay(ctx, cx, cy, r, k, alpha = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  let g = ctx.createLinearGradient(0, cy - r * 0.2, 0, cy + r);
  g.addColorStop(0, 'rgba(3,21,52,0)');
  g.addColorStop(1, `rgba(3,21,52,${(0.42 * alpha).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, `rgba(18,128,212,${(0.13 * alpha).toFixed(3)})`);
  g.addColorStop(0.55, `rgba(255,196,90,${(0.05 * alpha).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  // inner ring highlight
  if (r > 0.6 * k) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.24 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1.1 * k;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.55 * k, 0, TAU);
    ctx.stroke();
  }
  // bottom inner shade
  g = ctx.createLinearGradient(0, cy + r * 0.45, 0, cy + r);
  g.addColorStop(0, 'rgba(2,14,40,0)');
  g.addColorStop(1, `rgba(2,14,40,${(0.4 * alpha).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy + r * 0.45, 2 * r, r * 0.55);
  ctx.restore();
}

function drawShine(ctx, cx, cy, r, p, k, rgb = [255, 255, 255]) {
  if (p < 0) return;
  const a = Math.sin(Math.PI * p) * 0.95;
  if (a <= 0.01) return;
  const kk = r / 62;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.transform(1, 0, Math.tan((-14 * Math.PI) / 180), 1, 0, 0);
  ctx.translate(-cx, -cy);
  const bw = 32 * kk;
  const bx = cx - r + (-36 + p * 134) * kk;
  const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  g.addColorStop(0.38, 'rgba(255,255,255,.34)');
  g.addColorStop(0.5, 'rgba(255,246,220,.66)');
  g.addColorStop(0.62, 'rgba(255,255,255,.30)');
  g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  ctx.globalAlpha = clamp(a);
  ctx.fillStyle = g;
  ctx.fillRect(bx, cy - r * 1.6, bw, r * 3.2);
  ctx.restore();
}

function drawFlash(ctx, cx, cy, r, fl, pal, k) {
  if (fl <= 0.01) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.04, 0, TAU);
  ctx.clip();
  const gR = r * (1.2 + 0.45 * fl);
  const g = ctx.createRadialGradient(cx, cy, gR * 0.5, cx, cy, gR * 0.84);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.42, css(parseColor(pal.rimA[0]), 0.9 * fl));
  g.addColorStop(0.72, css(parseColor(pal.ringInk), 0.55 * fl));
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - r * 1.1, cy - r * 1.1, r * 2.2, r * 2.2);
  ctx.restore();
}

// Draws the seal shell: glow, ring text, plate, rim. Returns nothing; face is drawn by the caller.
function drawSealShell(ctx, cx, cy, k, pal, o) {
  // glow behind
  if (o.glowAlpha > 0.01) {
    const gR = 115 * k * o.glowScale;
    const gc = parseColor(pal.glow[0]), gc2 = parseColor(pal.glow[1]);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, gR);
    g.addColorStop(0, css(gc, o.glowAlpha));
    g.addColorStop(0.38, css(gc2, 0.5 * o.glowAlpha));
    g.addColorStop(0.68, css(gc2, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - gR, cy - gR, gR * 2, gR * 2);
  }
  if (o.drawRing && o.ringText) {
    drawRingText(ctx, cx, cy, 80.5 * k, o.ringText, o.ringRot, pal.ringInk, 8 * k);
  }
  // plate with drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(3,16,44,.42)';
  ctx.shadowBlur = 18 * k;
  ctx.shadowOffsetY = 8 * k;
  ctx.fillStyle = pal.plate;
  ctx.beginPath();
  ctx.arc(cx, cy, 70 * k, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = css(parseColor(pal.rimA[0]), 0.85);
  ctx.lineWidth = 1.4 * k;
  ctx.beginPath();
  ctx.arc(cx, cy, 70 * k, 0, TAU);
  ctx.stroke();
  // rim disc
  if (o.drawRim) {
    drawConicDisc(ctx, cx, cy, 67 * k, o.rimStops, o.rimDeg);
  } else {
    ctx.fillStyle = pal.rimA[0];
    ctx.beginPath();
    ctx.arc(cx, cy, 67 * k, 0, TAU);
    ctx.fill();
  }
}

// =====================================================================================
// Engine 1: seal-swirl — rotating engraved ring, conic rim, swirl reveal monogram <-> photo
// =====================================================================================
function drawSealSwirl(ctx, w, h, pal, anim, feat, img, t, T) {
  const W = TAU / T;
  const tf = t / T;
  const cx = w / 2, cy = h / 2, k = cy / 87;

  // timeline (fractions of the loop)
  let m;
  if (tf < 0.145) m = 0;
  else if (tf < 0.265) m = easeInOutCubic((tf - 0.145) / 0.12);
  else if (tf < 0.715) m = 1;
  else if (tf < 0.835) m = easeInOutCubic((tf - 0.715) / 0.12);
  else m = 0;
  const fl = Math.sin(Math.PI * m);
  const eM = easeOutCubic(clamp(m * 1.12));

  const glowK = 0.55 + 0.45 * fl + 0.1 * Math.sin(3 * W * t);
  const lift = 1 + 0.032 * fl;

  // glint windows on the photo
  const shineP = windowP(tf, [[0.335, 0.41], [0.53, 0.605]]);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(lift, lift);
  ctx.translate(-cx, -cy);

  const kR = 0.5 - 0.5 * Math.cos(W * t + 1.1);
  const rimStops = pal.rimA.map((c, i) => mixRgb(c, pal.rimB[i % pal.rimB.length], kR));
  drawSealShell(ctx, cx, cy, k, pal, {
    glowAlpha: 0.55 + 0.35 * glowK,
    glowScale: 0.92 + 0.14 * glowK,
    drawRing: feat.ringText,
    ringText: anim.ringText,
    ringRot: (360 * tf * Math.PI) / 180 + (14 * fl * Math.PI) / 180,
    drawRim: feat.rim,
    rimStops,
    rimDeg: t * (720 / T) + 150 * fl
  });

  const r = 62 * k;
  // monogram base layer (clipped + transformed inside drawMonoFace)
  drawMonoFace(ctx, cx, cy, r, pal, anim.monogram, tf, { m, t, T });

  // portrait layer
  if (img && m > 0.001) {
    const zoom = 1.34 - 0.32 * eM;
    const rot = -9 + 9 * eM;
    const blur = (1 - m) * 3.2 * k;
    const pAlpha = clamp(m * 2.4);
    ctx.save();
    try { ctx.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px) saturate(1.04) contrast(1.03)` : 'saturate(1.04) contrast(1.03)'; } catch { /* ignore */ }
    if (m >= 0.999) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.clip();
      ctx.globalAlpha = 1;
      drawPortraitInCircle(ctx, cx, cy, r, img, { zoom, rot });
    } else {
      const WEDGES = 48;
      const ang = (((t * 250) % 360) * Math.PI) / 180;
      for (let i = 0; i < WEDGES; i++) {
        const u = (i + 0.5) / WEDGES;
        let a = 1;
        if (u > m) a = u < m + 0.16 ? 1 - (u - m) / 0.16 : 0;
        if (a <= 0.001) continue;
        const a0 = ang + (i / WEDGES) * TAU;
        const a1 = ang + ((i + 1) / WEDGES) * TAU + 0.004;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, a0, a1);
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = clamp(a * pAlpha);
        drawPortraitInCircle(ctx, cx, cy, r, img, { zoom, rot });
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.save();
    try { ctx.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none'; } catch { /* ignore */ }
    drawFaceOverlay(ctx, cx, cy, r, k, m >= 0.999 ? 1 : pAlpha);
    ctx.restore();
  } else if (m > 0.001) {
    // no photo uploaded: an ivory-gold sheen sweeps across the monogram instead
    drawShine(ctx, cx, cy, r, easeInOutSine(clamp(m)), k);
  }
  if (img && m > 0.5) drawFaceOverlay(ctx, cx, cy, r, k, m >= 0.999 ? 1 : 0);

  // photo glints
  if (feat.glint && shineP >= 0 && (m > 0.6 || !img)) drawShine(ctx, cx, cy, r, shineP, k);

  // morph flash
  drawFlash(ctx, cx, cy, r, fl, pal, k);

  ctx.restore();
}

// =====================================================================================
// Engine 2: flip-coin — medallion spins on its vertical axis swapping monogram <-> photo
// =====================================================================================
function drawFlipCoin(ctx, w, h, pal, anim, feat, img, t, T) {
  const tf = t / T;
  const cx = w / 2, cy = h / 2, k = cy / 87;

  // two flips per loop: front->back at 0.14..0.36, back->front at 0.62..0.84
  let p = 0, flipping = false, showBack = false;
  if (tf >= 0.14 && tf <= 0.36) {
    p = easeInOutSine((tf - 0.14) / 0.22);
    flipping = true;
    showBack = p >= 0.5;
  } else if (tf > 0.36 && tf < 0.62) {
    showBack = true;
  } else if (tf >= 0.62 && tf <= 0.84) {
    p = easeInOutSine((tf - 0.62) / 0.22);
    flipping = true;
    showBack = p < 0.5;
  }
  const lift = flipping ? Math.sin(Math.PI * p) : 0;
  const sxFace = flipping ? Math.max(0.06, Math.abs(Math.cos(Math.PI * p))) : 1;

  const shineP = windowP(tf, [[0.42, 0.5], [0.9, 0.98]]);
  const rimK = 0.5 - 0.5 * Math.cos(2 * (TAU / T) * t);
  const rimStops = pal.rimA.map((c, i) => mixRgb(c, pal.rimB[i % pal.rimB.length], rimK));

  ctx.save();
  ctx.translate(cx, cy);
  const liftS = 1 + 0.05 * lift;
  ctx.scale(liftS, liftS);
  ctx.translate(-cx, -cy);

  drawSealShell(ctx, cx, cy, k, pal, {
    glowAlpha: 0.6 + 0.32 * Math.sin(2 * (TAU / T) * t) * 0.5 + 0.35 * lift,
    glowScale: 1 + 0.07 * lift,
    drawRing: feat.ringText,
    ringText: anim.ringText,
    ringRot: (720 * tf * Math.PI) / 180,
    drawRim: feat.rim,
    rimStops,
    rimDeg: (360 * tf + 180 * lift) % 360
  });

  const r = 62 * k;
  // face with horizontal flip scale
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.scale(sxFace * (1 + 0.02 * lift), 1 + 0.02 * lift);
  ctx.translate(-cx, -cy);
  if (!showBack) {
    drawMonoFace(ctx, cx, cy, r, pal, anim.monogram, tf, { m: 0, t, T });
  } else if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    drawPortraitInCircle(ctx, cx, cy, r, img, { zoom: 1.08 - 0.03 * lift, rot: 0 });
    ctx.restore();
    drawFaceOverlay(ctx, cx, cy, r, k, 1);
  } else {
    drawMonoFace(ctx, cx, cy, r, pal, anim.monogram, tf, { m: 0, t, T, light: true });
    drawFaceOverlay(ctx, cx, cy, r, k, 0.35);
  }
  ctx.restore();

  // edge glint while flipping
  if (flipping && lift > 0.05) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    const g = ctx.createLinearGradient(cx - 8 * k, 0, cx + 8 * k, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,250,232,${(0.75 * lift).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 8 * k, cy - r, 16 * k, 2 * r);
    ctx.restore();
    drawFlash(ctx, cx, cy, r, lift * 0.85, pal, k);
  }
  if (feat.glint !== undefined && showBack && img && shineP >= 0) drawShine(ctx, cx, cy, r, shineP, k);

  // orbit dots between plate edge and rim text
  if (feat.orbitDots) {
    const n = 4;
    const orbitR = 76.5 * k;
    const base = (TAU * tf);
    for (let i = 0; i < n; i++) {
      const a = base + (i * TAU) / n;
      const dx = cx + Math.cos(a) * orbitR;
      const dy = cy + Math.sin(a) * orbitR;
      const pulse = 0.75 + 0.25 * Math.sin(4 * TAU * tf + i * 1.6);
      glowDot(ctx, dx, dy, 6.5 * k * pulse, parseColor(pal.accent2), 0.55);
      ctx.fillStyle = pal.rimA[0];
      ctx.beginPath();
      ctx.arc(dx, dy, 2.1 * k * pulse, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(dx - 0.5 * k, dy - 0.5 * k, 0.8 * k * pulse, 0, TAU);
      ctx.fill();
    }
  }

  // twinkling four-point sparkles around the seal
  if (feat.sparkle) {
    const pts = [
      [20, 24, 6.2, 3, 0.4], [212, 30, 5.2, 2, 1.9], [204, 146, 6.8, 3, 3.1],
      [24, 142, 5.0, 4, 4.4], [186, 12, 4.2, 2, 0.9], [40, 158, 4.6, 3, 2.6]
    ];
    const sx = w / 232, sy = h / 174;
    for (const [px, py, size, mlt, ph] of pts) {
      const kk = 0.5 + 0.5 * Math.sin(mlt * TAU * tf + ph);
      const x = px * sx, y = py * sy;
      ctx.save();
      ctx.globalAlpha = clamp(0.12 + 0.88 * kk);
      ctx.fillStyle = kk > 0.5 ? pal.star[0] : pal.star[1];
      starPath(ctx, x, y, size * sx * (0.7 + 0.45 * kk), 0.24, (kk * 20 * Math.PI) / 180);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

// =====================================================================================
// Engine 3: orbit-pulse — pulse rings, orbiting satellites, rotating rays, circular reveal
// =====================================================================================
function drawOrbitPulse(ctx, w, h, pal, anim, feat, img, t, T) {
  const tf = t / T;
  const cx = w / 2, cy = h / 2, k = cy / 87;
  const W = TAU / T;

  let m;
  if (tf < 0.2) m = 0;
  else if (tf < 0.34) m = easeInOutCubic((tf - 0.2) / 0.14);
  else if (tf < 0.68) m = 1;
  else if (tf < 0.82) m = easeInOutCubic((tf - 0.68) / 0.14);
  else m = 0;
  const fl = Math.sin(Math.PI * m);

  // pulse rings radiating from behind the seal
  if (feat.pulse) {
    for (let j = 0; j < 3; j++) {
      const p = (tf * 3 + j / 3) % 1;
      const pr = (70 + p * 24) * k;
      const alpha = (1 - p) * 0.6;
      ctx.save();
      ctx.strokeStyle = css(parseColor(pal.accent2), alpha);
      ctx.lineWidth = (0.6 + 2.4 * (1 - p)) * k;
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // rotating soft rays
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(W * t);
  for (let i = 0; i < 12; i++) {
    if (i % 2) continue;
    const a0 = (i * TAU) / 12 - 0.07;
    const a1 = a0 + 0.14;
    const g = ctx.createRadialGradient(0, 0, 56 * k, 0, 0, 90 * k);
    g.addColorStop(0, css(parseColor(pal.accent), 0.0));
    g.addColorStop(0.35, css(parseColor(pal.accent), 0.3));
    g.addColorStop(1, css(parseColor(pal.accent), 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a0) * 64 * k, Math.sin(a0) * 64 * k);
    ctx.lineTo(Math.cos(a0) * 90 * k, Math.sin(a0) * 90 * k);
    ctx.lineTo(Math.cos(a1) * 90 * k, Math.sin(a1) * 90 * k);
    ctx.lineTo(Math.cos(a1) * 64 * k, Math.sin(a1) * 64 * k);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  const liftS = 1 + 0.028 * fl;
  ctx.translate(cx, cy);
  ctx.scale(liftS, liftS);
  ctx.translate(-cx, -cy);

  const rimK = 0.5 - 0.5 * Math.cos(W * t + 0.6);
  const rimStops = pal.rimA.map((c, i) => mixRgb(c, pal.rimB[i % pal.rimB.length], rimK));
  drawSealShell(ctx, cx, cy, k, pal, {
    glowAlpha: 0.55 + 0.35 * (0.55 + 0.45 * fl),
    glowScale: 0.94 + 0.14 * fl,
    drawRing: feat.ringText,
    ringText: anim.ringText,
    ringRot: (360 * tf * Math.PI) / 180 + (10 * fl * Math.PI) / 180,
    drawRim: feat.rim,
    rimStops,
    rimDeg: (360 * tf + 90 * fl) % 360
  });

  const r = 62 * k;
  // monogram base (breathing); when photo is shown the base dims slightly
  drawMonoFace(ctx, cx, cy, r, pal, anim.monogram, tf, { m: 0, t, T });

  if (img && m > 0.001) {
    const rr = r * clamp(m * 1.02);
    const zoom = 1.14 - 0.1 * easeOutCubic(clamp(m));
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, TAU);
    ctx.clip();
    drawPortraitInCircle(ctx, cx, cy, rr * 1.0, img, { zoom, rot: 0 });
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, TAU);
    ctx.clip();
    drawFaceOverlay(ctx, cx, cy, rr, k, clamp(m * 1.6));
    ctx.restore();
    if (m < 0.98) {
      // glowing expanding ring at the wipe edge
      ctx.save();
      ctx.strokeStyle = `rgba(255,250,235,${(0.8 * (1 - m * 0.4)).toFixed(3)})`;
      ctx.lineWidth = 2.4 * k;
      ctx.shadowColor = css(parseColor(pal.accent2), 0.9);
      ctx.shadowBlur = 9 * k;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.1, rr), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  } else if (m > 0.001) {
    // no photo: pulse flare + sheen
    drawFlash(ctx, cx, cy, r, fl, pal, k);
    drawShine(ctx, cx, cy, r, easeInOutSine(clamp(m)), k);
  }

  // sweep across the face twice per loop
  if (feat.sweep) {
    const sp = (tf * 2) % 1;
    if (sp < 0.42) drawShine(ctx, cx, cy, r, easeInOutSine(sp / 0.42), k);
  }
  if (img) drawFlash(ctx, cx, cy, r, fl * 0.6, pal, k);

  // orbiting satellites
  if (feat.orbiters) {
    const orbitR = 78 * k;
    for (let i = 0; i < 2; i++) {
      const a = TAU * tf + i * Math.PI;
      const dx = cx + Math.cos(a) * orbitR;
      const dy = cy + Math.sin(a) * orbitR;
      // trailing arc
      ctx.save();
      ctx.strokeStyle = css(parseColor(pal.accent2), 0.5);
      ctx.lineWidth = 2.2 * k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, orbitR, a - 0.85, a);
      ctx.stroke();
      ctx.restore();
      glowDot(ctx, dx, dy, 9 * k, parseColor(pal.accent2), 0.7);
      const g = ctx.createRadialGradient(dx - 1 * k, dy - 1 * k, 0, dx, dy, 3.4 * k);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, pal.star[1]);
      g.addColorStop(1, pal.star[2]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(dx, dy, 3.4 * k, 0, TAU);
      ctx.fill();
    }
  }

  ctx.restore();
}

// =====================================================================================
// Engine 4: kinetic-type — cycling phrases with per-letter wave, emblem, bars, grid, sweep
// =====================================================================================
function drawKineticType(ctx, w, h, pal, anim, feat, img, t, T) {
  const tf = t / T;
  const W = TAU / T;
  const sx = w / 232, sy = h / 174, k = Math.min(sx, sy);

  // dot grid
  if (feat.grid) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.15)';
    const step = 13;
    for (let y = 8; y < 174; y += step) {
      for (let x = 8 + ((Math.round(y / step) % 2) ? step / 2 : 0); x < 232; x += step) {
        ctx.beginPath();
        ctx.arc(x * sx, y * sy, 0.85 * k, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // decorative bars
  if (feat.bars) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    const g = ctx.createLinearGradient(w * 0.72, 0, w, h * 0.3);
    g.addColorStop(0, pal.accent);
    g.addColorStop(1, pal.accent2);
    ctx.fillStyle = g;
    for (const [bx, by, bw, bh, rot] of [[176, 16, 34, 3.2, -24], [184, 22, 22, 3.2, -24]]) {
      ctx.save();
      ctx.translate(bx * sx, by * sy);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.fillRect(0, 0, bw * sx, bh * sy);
      ctx.restore();
    }
    ctx.restore();
  }

  // emblem + scrolling ring text strip
  if (feat.ringText || img || true) {
    const ex = 30 * sx, ey = 31 * sy, er = 15 * k;
    ctx.save();
    ctx.shadowColor = 'rgba(0,8,30,.45)';
    ctx.shadowBlur = 8 * k;
    ctx.shadowOffsetY = 3 * k;
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, TAU);
    ctx.fillStyle = pal.plate;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, er - 1.6 * k, 0, TAU);
    ctx.clip();
    if (img) {
      drawPortraitInCircle(ctx, ex, ey, er - 1.6 * k, img, { zoom: 1.05, rot: 0 });
      drawFaceOverlay(ctx, ex, ey, er - 1.6 * k, k * 0.7, 1);
    } else {
      drawMonoFace(ctx, ex, ey, er - 1.6 * k, pal, anim.monogram, tf, { m: 0, t, T });
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = pal.accent2;
    ctx.lineWidth = 1.6 * k;
    ctx.beginPath();
    ctx.arc(ex, ey, er - 0.8 * k, 0, TAU);
    ctx.stroke();
    ctx.restore();

    if (feat.ringText && anim.ringText) {
      const strip = anim.ringText.replace(/\s+/g, ' ').trim();
      ctx.save();
      ctx.beginPath();
      ctx.rect(54 * sx, 12 * sy, w - 62 * sx, 38 * sy);
      ctx.clip();
      ctx.font = `700 ${8.2 * k}px Sora,'Segoe UI',Arial,sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.ringInk;
      const sep = '   ·   ';
      const unit = strip + sep;
      const unitW = Math.max(40, ctx.measureText(unit).width);
      const off = ((t / T) * unitW * 2) % unitW;
      ctx.globalAlpha = 0.92;
      for (let x = 56 * sx - off; x < w; x += unitW) {
        ctx.fillText(unit, x, 31 * sy + 0.5);
      }
      ctx.restore();
    }
  }

  // phrases
  const phrases = (anim.phrases && anim.phrases.length ? anim.phrases : [anim.monogram || 'AM']).map((p) => String(p).toUpperCase());
  const n = phrases.length;
  const slot = tf * n;
  const idx = Math.floor(slot) % n;
  const local = slot - Math.floor(slot);
  const enterD = 0.12, exitD = 0.12;

  const drawPhrase = (text, alpha, yOff, scale) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    const availW = w - 22 * sx;
    let fs = 36 * k;
    ctx.font = `800 ${fs}px Sora,'Segoe UI',Arial,sans-serif`;
    let tw = ctx.measureText(text).width;
    if (tw > availW) {
      fs = Math.max(13 * k, fs * (availW / tw));
      ctx.font = `800 ${fs}px Sora,'Segoe UI',Arial,sans-serif`;
      tw = ctx.measureText(text).width;
    }
    const cy0 = h * 0.56 + yOff;
    const g = ctx.createLinearGradient(w / 2 - tw / 2, 0, w / 2 + tw / 2, 0);
    g.addColorStop(0, pal.mono[1]);
    g.addColorStop(0.45, pal.accent2);
    g.addColorStop(1, pal.accent);
    ctx.fillStyle = g;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,6,24,.5)';
    ctx.shadowBlur = 6 * k;
    ctx.shadowOffsetY = 2 * k;
    const chars = Array.from(text);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0);
    let x = w / 2 - total / 2;
    for (let i = 0; i < chars.length; i++) {
      const wave = Math.sin(2 * (TAU * tf) * (n > 1 ? 1 : 2) + i * 0.55) * 1.7 * k;
      ctx.fillText(chars[i], x, cy0 + wave - (1 - scale) * 10 * k);
      x += widths[i];
    }
    ctx.restore();
  };

  if (n === 1) {
    drawPhrase(phrases[0], 1, 0, 1);
  } else if (local < enterD) {
    const e = local / enterD;
    drawPhrase(phrases[idx], e, (1 - easeOutCubic(e)) * 22 * sy, 1);
  } else if (local > 0.86) {
    const e = (local - 0.86) / 0.14;
    drawPhrase(phrases[idx], 1 - e, -easeOutCubic(e) * 22 * sy, 1);
    drawPhrase(phrases[(idx + 1) % n], e, (1 - e) * 22 * sy, 1);
  } else {
    drawPhrase(phrases[idx], 1, 0, 1);
  }

  // underline accent bar
  {
    const p = local;
    let grow = 1;
    if (n > 1) {
      if (p < 0.22) grow = easeOutCubic(p / 0.22);
      else if (p > 0.86) grow = 1 - easeInOutSine((p - 0.86) / 0.14);
    } else {
      grow = 0.55 + 0.45 * Math.sin(TAU * tf);
    }
    const bw = Math.max(4, 74 * k * grow);
    const by = h * 0.56 + 36 * k + 8 * sy;
    const bg = ctx.createLinearGradient(w / 2 - bw / 2, 0, w / 2 + bw / 2, 0);
    bg.addColorStop(0, pal.accent);
    bg.addColorStop(1, pal.accent2);
    ctx.fillStyle = bg;
    ctx.beginPath();
    const bh = 3.2 * k;
    ctx.roundRect ? ctx.roundRect(w / 2 - bw / 2, by, bw, bh, bh / 2) : ctx.rect(w / 2 - bw / 2, by, bw, bh);
    ctx.fill();
  }

  // drifting particles
  if (feat.particles) {
    for (let i = 0; i < 16; i++) {
      const x0 = seeded(i * 2.13 + 3) * 232;
      const y0 = seeded(i * 3.71 + 11) * 174;
      const cyc = 1 + (i % 2);
      const ph = seeded(i * 9.17) * 1;
      const fr = (ph + (tf * cyc)) % 1;
      const yy = 174 - ((y0 + fr * 174) % 174);
      const xx = x0 + Math.sin(2 * TAU * tf + i * 1.4) * 5;
      const tw = 0.5 + 0.5 * Math.sin((2 + (i % 3)) * TAU * tf + i * 1.9);
      const size = (0.9 + (i % 3) * 0.55) * k;
      ctx.save();
      ctx.globalAlpha = clamp(tw * Math.sin(Math.PI * fr) * 0.85);
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : pal.accent2;
      ctx.beginPath();
      ctx.arc(xx * sx, yy * sy, size, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // diagonal light sweep (two passes per loop)
  if (feat.sweep) {
    const p = windowP(tf, [[0.1, 0.4], [0.6, 0.9]]);
    if (p >= 0) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.transform(1, 0, Math.tan((-16 * Math.PI) / 180), 1, 0, 0);
      ctx.translate(-w / 2, -h / 2);
      const bw = 40 * sx;
      const bx = -bw + p * (w + bw * 2);
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,244,220,${(0.26 * Math.sin(Math.PI * p)).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx, -h, bw, h * 3);
      ctx.restore();
    }
  }
}

// =====================================================================================
// public API
// =====================================================================================

export function stillTime(spec) {
  const anim = spec.animation;
  const T = loopSeconds(anim.duration);
  const tf = anim.type === 'kinetic-type' ? 0.5 / Math.max(1, anim.phrases.length) : anim.type === 'flip-coin' ? 0.49 : 0.5;
  return T * tf;
}

export function createMotion(spec, assets = {}) {
  const w = spec.w, h = spec.h;
  const anim = spec.animation;
  const basePal = spec.palette;
  const pal = applyAccent(basePal, anim.accent || '');
  const feat = anim.features || {};
  const img = assets.revealImg || null;
  const frames = frameCount(anim.duration);
  const T = frames / FPS;

  function draw(ctx, time) {
    const t = ((time % T) + T) % T;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    drawBackdrop(ctx, w, h, pal, t, T, feat);
    if (anim.type === 'flip-coin') drawFlipCoin(ctx, w, h, pal, anim, feat, img, t, T);
    else if (anim.type === 'orbit-pulse') drawOrbitPulse(ctx, w, h, pal, anim, feat, img, t, T);
    else if (anim.type === 'kinetic-type') drawKineticType(ctx, w, h, pal, anim, feat, img, t, T);
    else drawSealSwirl(ctx, w, h, pal, anim, feat, img, t, T);
    ctx.restore();
  }

  return { w, h, T, frames, draw, fps: FPS };
}

export async function prepareMotion(spec) {
  let revealImg = null;
  if (spec.reveal) {
    revealImg = await new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = spec.reveal;
    });
  }
  const m = createMotion(spec, { revealImg });
  m.revealLoaded = !!revealImg;
  return m;
}
