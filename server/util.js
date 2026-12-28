import crypto from 'node:crypto';

export const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex');

export function slugify(s, fallback = 'signature') {
  const x = String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return x || fallback;
}

// "ATCOSE MWIINGA" -> "Atcose-Mwiinga" (used in file names inside the export package)
export function fileBase(name) {
  const w = String(name || '')
    .replace(/[^A-Za-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 3);
  if (!w.length) return 'My-Signature';
  return w.map((x) => x[0].toUpperCase() + x.slice(1).toLowerCase()).join('-').slice(0, 36);
}

export function getIp(req) {
  return String((req.headers['x-forwarded-for'] || '').split(',')[0] || req.ip || (req.socket && req.socket.remoteAddress) || 'unknown').trim();
}

export function rateLimiter({ windowMs = 60000, max = 60, name = 'rl' } = {}) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }, Math.min(windowMs, 60000));
  if (timer.unref) timer.unref();
  return (req, res, next) => {
    const ip = getIp(req);
    const now = Date.now();
    let h = hits.get(ip);
    if (!h || h.reset <= now) {
      h = { n: 0, reset: now + windowMs };
      hits.set(ip, h);
    }
    h.n++;
    if (h.n > max) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((h.reset - now) / 1000))));
      return res.status(429).json({ error: 'rate_limited', message: 'Too many requests. Please wait a moment and try again.' });
    }
    next();
  };
}

// Simple FIFO semaphore for bounding heavy work (browser renders).
export function semaphore(n) {
  let active = 0;
  const q = [];
  const pump = () => {
    if (active >= n || !q.length) return;
    active++;
    const { fn, resolve, reject } = q.shift();
    Promise.resolve()
      .then(fn)
      .then(resolve, reject)
      .finally(() => {
        active--;
        pump();
      });
  };
  return (fn) =>
    new Promise((resolve, reject) => {
      q.push({ fn, resolve, reject });
      pump();
    });
}

export function withTimeout(promise, ms, label = 'timeout') {
  let t;
  const timeout = new Promise((_, rej) => {
    t = setTimeout(() => rej(new Error(label)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
}
