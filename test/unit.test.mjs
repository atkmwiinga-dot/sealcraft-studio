// Unit tests: run with `npm test` (node --test). Forces the built-in AI engine so nothing remote is called.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.AI_DISABLE_REMOTE = '1';

const schema = await import('../shared/schema.js');
const presets = await import('../shared/presets.js');
const templates = await import('../shared/templates.js');
const motion = await import('../shared/motion-draw.js');
const ai = await import('../server/ai.js');

const { LIMITS, normalizeConfig, blankConfig, mergeConfig, templateConfig, baseFeatures, toTel, mailto, safeUrl, safeHex, sanitizeDataUrl, initialsOf, escapeHtml } = schema;
const { TEMPLATES, ANIMATIONS, FEATURES, FEATURE_IDS, CANVAS, getTemplate, getAnimation } = presets;
const { renderSignature, motionSpec, iconKey, iconNames, buildHostedTemplates } = templates;

const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPEG_1PX = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

// ---------------------------------------------------------------------------
// schema / normalisation
// ---------------------------------------------------------------------------
test('normalizeConfig fills defaults for empty / garbage input', () => {
  const c = normalizeConfig(null);
  assert.equal(c.template, 'aurora-seal');
  assert.equal(c.message, 'tagline');
  assert.equal(c.animation.type, 'seal-swirl');
  assert.equal(c.animation.duration, 10);
  assert.equal(c.animation.monogram, 'AM');
  assert.equal(c.text.name, 'ATCOSE MWIINGA');
  assert.deepEqual(c.animation.phrases.length, 3);
  assert.equal(c.links.countryCode, '260');
  assert.equal(c.animation.portrait, null);
  assert.equal(c.brand.crestImage, null);
  // features default from template
  const base = baseFeatures('aurora-seal');
  for (const id of FEATURE_IDS) assert.equal(c.animation.features[id], base[id], id);
  // unknown keys dropped
  const g = normalizeConfig({ template: 'nope', message: 'weird', animation: { type: 'nope' }, extra: 1 });
  assert.equal(g.template, 'aurora-seal');
  assert.equal(g.message, 'tagline');
  assert.equal(g.animation.type, 'seal-swirl');
  assert.equal('extra' in g, false);
});

test('normalizeConfig enforces text limits, strips control chars and caps phrases', () => {
  const long = 'A'.repeat(300);
  const c = normalizeConfig({
    text: { name: '  John\t\n  Doe  ', badge: 'B'.repeat(40), role: long, tagline1: long, tagline2: long, greeting1: long, greeting2: long, mobile1: long, email: long },
    animation: { ringText: long, phrases: ['1', '2', '3', '4', '5', '6', '7', '', '   '], monogram: 'abcdef' },
    brand: { crestRing: 'toolongring', crestMonogram: 'xyzwv' }
  });
  assert.equal(c.text.name, 'John Doe');
  assert.equal(c.text.badge.length, LIMITS.badge);
  assert.equal(c.text.role.length, LIMITS.role);
  assert.equal(c.text.tagline1.length, LIMITS.tagline);
  assert.equal(c.text.greeting1.length, LIMITS.greeting);
  assert.equal(c.animation.ringText.length, LIMITS.ringText);
  assert.deepEqual(c.animation.phrases, ['1', '2', '3', '4', '5']);
  assert.equal(c.animation.monogram, 'ABCD');
  assert.equal(c.brand.crestRing, 'TOOLON');
  assert.equal(c.brand.crestMonogram, 'XYZW');
});

test('normalizeConfig clamps duration, validates accent and message mode', () => {
  assert.equal(normalizeConfig({ animation: { duration: 2 } }).animation.duration, LIMITS.durationMin);
  assert.equal(normalizeConfig({ animation: { duration: 99 } }).animation.duration, LIMITS.durationMax);
  assert.equal(normalizeConfig({ animation: { duration: 'abc' } }).animation.duration, 10);
  assert.equal(normalizeConfig({ animation: { duration: 8.6 } }).animation.duration, 9);
  assert.equal(normalizeConfig({ message: 'greeting' }).message, 'greeting');
  assert.equal(safeHex('#ABC'), '#aabbcc');
  assert.equal(safeHex('#112233'), '#112233');
  assert.equal(safeHex('red'), '');
  assert.equal(safeHex('javascript:alert(1)'), '');
  assert.equal(normalizeConfig({ animation: { accent: '#FF0000' } }).animation.accent, '#ff0000');
  assert.equal(normalizeConfig({ animation: { accent: 'red' } }).animation.accent, '');
});

test('phrase fallback uses the monogram when the list is empty', () => {
  const c = normalizeConfig({ animation: { monogram: 'kz', phrases: [] } });
  assert.deepEqual(c.animation.phrases, ['KZ']);
  assert.deepEqual(normalizeConfig({ animation: { monogram: 'KZ', phrases: 'one\ntwo' } }).animation.phrases, ['ONE', 'TWO'].map((s) => s) && ['one', 'two']);
  assert.equal(normalizeConfig({ animation: { monogram: '' } }).animation.monogram, 'AM');
});

test('safeUrl only allows http(s) and normalises', () => {
  assert.equal(safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeUrl('http://example.com'), 'http://example.com/');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('data:text/html,<script>'), '');
  assert.equal(safeUrl('example.com'), '');
  assert.equal(safeUrl(''), '');
  const c = normalizeConfig({ links: { website: 'javascript:evil()', facebook: 'https://fb.com/x', youtube: '', countryCode: '260abc' } });
  assert.equal(c.links.website, '');
  assert.equal(c.links.facebook, 'https://fb.com/x');
  assert.equal(c.links.youtube, '');
  assert.equal(c.links.countryCode, '260');
});

test('toTel turns local numbers into international tel: links', () => {
  assert.equal(toTel('097 5235331', '260'), 'tel:+260975235331');
  assert.equal(toTel('076 8150971', '260'), 'tel:+260768150971');
  assert.equal(toTel('+44 7700 900123', '260'), 'tel:+447700900123');
  assert.equal(toTel('07700900123', '44'), 'tel:+447700900123');
  assert.equal(toTel('', '260'), '');
  assert.equal(toTel('abc', '260'), '');
  assert.equal(toTel('975235331', '260'), 'tel:+260975235331');
  assert.equal(toTel('0975235331', ''), 'tel:0975235331');
});

test('mailto validates addresses', () => {
  assert.equal(mailto('a@b.co'), 'mailto:a@b.co');
  assert.equal(mailto('not an email'), '');
  assert.equal(mailto(''), '');
});

test('sanitizeDataUrl accepts real png/jpeg/webp only within limits', () => {
  assert.equal(sanitizeDataUrl(PNG_1PX, 1024 * 1024), PNG_1PX);
  assert.equal(sanitizeDataUrl(JPEG_1PX, 1024 * 1024), JPEG_1PX);
  // wrong magic bytes for declared type
  assert.equal(sanitizeDataUrl(PNG_1PX.replace('image/png', 'image/jpeg'), 1024 * 1024), null);
  // non-image / script payloads
  assert.equal(sanitizeDataUrl('data:image/svg+xml;base64,' + Buffer.from('<svg onload=alert(1)>').toString('base64'), 1024 * 1024), null);
  assert.equal(sanitizeDataUrl('javascript:alert(1)', 1024 * 1024), null);
  // oversize
  assert.equal(sanitizeDataUrl(PNG_1PX, 10), null);
  // truncated / invalid base64
  assert.equal(sanitizeDataUrl('data:image/png;base64,iVBORw0KGgo', 1024 * 1024), null);
  const c = normalizeConfig({ animation: { portrait: 'data:text/html;base64,PGgxPmhpPC9oMT4=' } });
  assert.equal(c.animation.portrait, null);
});

test('escapeHtml escapes markup', () => {
  assert.equal(escapeHtml(`<a href="x" onclick='y'>&`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;');
});

test('mergeConfig merges sections and re-normalises', () => {
  const base = blankConfig('aurora-seal');
  const m = mergeConfig(base, { template: 'aurora-crimson', text: { name: 'New Name' }, animation: { type: 'flip-coin', duration: 12, features: { snow: true } } });
  assert.equal(m.template, 'aurora-crimson');
  assert.equal(m.text.name, 'NEW NAME' === 'New Name' ? 'NEW NAME' : 'New Name');
  assert.equal(m.text.role, base.text.role);
  assert.equal(m.animation.type, 'flip-coin');
  assert.equal(m.animation.duration, 12);
  assert.equal(m.animation.features.snow, true);
});

test('blankConfig is valid for every template', () => {
  for (const t of TEMPLATES) {
    const c = blankConfig(t.id);
    assert.equal(c.template, t.id);
    assert.equal(c.text.name, 'YOUR NAME');
    assert.equal(c.animation.type, t.anim);
    assert.equal(c.animation.duration, getAnimation(t.anim).defaultDuration);
    assert.equal(c.animation.portrait, null);
    assert.equal(c.brand.crestImage, null);
    assert.deepEqual(normalizeConfig(c), c, `blank ${t.id} is already normalised`);
  }
  assert.equal(initialsOf('Atcose Mwiinga'), 'AM');
  assert.equal(initialsOf('Madonna'), 'MA');
  assert.equal(initialsOf(''), '');
});

// ---------------------------------------------------------------------------
// presets
// ---------------------------------------------------------------------------
test('presets: 8 templates, 4 engines, 16 features, consistent cross-references', () => {
  assert.equal(TEMPLATES.length, 8);
  assert.equal(ANIMATIONS.length, 4);
  assert.equal(FEATURES.length, 16);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, 8);
  assert.equal(new Set(ANIMATIONS.map((a) => a.id)).size, 4);
  for (const a of ANIMATIONS) {
    assert.ok(a.features.length >= 5, `${a.id} has features`);
    for (const f of a.features) assert.ok(FEATURE_IDS.includes(f), `${a.id}: unknown feature ${f}`);
    assert.ok(a.defaultDuration >= LIMITS.durationMin && a.defaultDuration <= LIMITS.durationMax);
    assert.equal(getAnimation(a.id).id, a.id);
  }
  for (const t of TEMPLATES) {
    assert.ok(ANIMATIONS.some((a) => a.id === t.anim), `${t.id} anim exists`);
    assert.equal(getTemplate(t.id).id, t.id);
    assert.ok(t.panel && t.card && t.crest !== undefined, `${t.id} has palettes`);
    const tc = templateConfig(t.id);
    assert.equal(tc.anim, t.anim);
    assert.ok(['tagline', 'greeting'].includes(tc.message));
  }
  assert.equal(templateConfig('aurora-crimson').message, 'greeting');
  assert.equal(templateConfig('aurora-crimson').snow, true);
  assert.equal(templateConfig('aurora-seal').snow, false);
  assert.equal(CANVAS.big.W, 1228);
  assert.equal(CANVAS.big.H, 174);
  assert.equal(CANVAS.small.W, 880);
  assert.equal(CANVAS.small.H, 176);
  assert.equal(CANVAS.big.panelW, 232);
  assert.equal(CANVAS.small.panelW, 200);
  assert.equal(CANVAS.big.panelH, 174);
  assert.equal(CANVAS.small.panelH, 176);
});

// ---------------------------------------------------------------------------
// templates (signature HTML)
// ---------------------------------------------------------------------------
test('renderSignature live mode: canvas preview + module script + text', () => {
  const cfg = normalizeConfig({ text: { name: 'Chipili Mwansa', mobile1: '0975235331', email: 'chipili@example.com' }, animation: { ringText: 'ACME CORP · TEST RING ·' } });
  const html = renderSignature(cfg, { size: 'big', mode: 'live', fontCss: '@import url("/fonts/fonts.css");', asset: (n) => `/icon/${n}.png` });
  assert.match(html, /<canvas id="sc-panel" width="464" height="348"/);
  assert.match(html, /import \{ prepareMotion \} from '\/shared\/motion-draw\.js'/);
  assert.match(html, /CHIPILI MWANSA|Chipili Mwansa/);
  assert.match(html, /tel:\+260975235331/);
  assert.match(html, /mailto:chipili@example\.com/);
  assert.match(html, /\/icon\/ico-phone\.png/);
  assert.match(html, /\/fonts\/fonts\.css/);
  assert.doesNotMatch(html, /<script(?![^>]*type="module")[^>]*src=/);
  const small = renderSignature(cfg, { size: 'small', mode: 'live', asset: (n) => `/icon/${n}.png` });
  assert.match(small, /<canvas id="sc-panel" width="400" height="352"/);
});

test('renderSignature export mode: img panel + relative asset paths', () => {
  const cfg = normalizeConfig({ text: { name: 'Export Person' }, animation: { ringText: 'X' } });
  const html = renderSignature(cfg, { size: 'big', mode: 'export', panelSrc: 'Files/panel.gif', asset: (n) => `Files/${n}.png`, fontCss: '' });
  assert.match(html, /<img[^>]+src="Files\/panel\.gif"/);
  assert.match(html, /Files\/ico-phone\.png/);
  assert.doesNotMatch(html, /sc-panel/);
  assert.doesNotMatch(html, /shared\/motion-draw/);
  const base = html;
  // hostile text must be escaped, never raw markup
  const evil = normalizeConfig({ text: { name: '<script>alert(1)</script>', role: '"><img src=x onerror=alert(1)>', station1: '<b>bold</b>' } });
  const evilHtml = renderSignature(evil, { size: 'big', mode: 'export', panelSrc: 'p.gif', asset: (n) => n + '.png', fontCss: '' });
  assert.ok(!evilHtml.includes('<script>alert(1)</script>'));
  assert.ok(!evilHtml.includes('<img src=x'));
  assert.ok(evilHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(evilHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(base.length > 5000);
});

test('motionSpec: per-size geometry, reveal source and normalised animation', () => {
  const cfg = normalizeConfig({ animation: { type: 'flip-coin', duration: 8, ringText: 'RING', phrases: ['A', 'B'], monogram: 'zz', accent: '#123456' }, brand: { crestImage: JPEG_1PX } });
  const big = motionSpec(cfg, 'big');
  const small = motionSpec(cfg, 'small');
  assert.equal(big.w, 232);
  assert.equal(big.h, 174);
  assert.equal(small.w, 200);
  assert.equal(small.h, 176);
  assert.equal(big.animation.type, 'flip-coin');
  assert.equal(big.animation.monogram, 'ZZ');
  assert.deepEqual(big.animation.phrases, ['A', 'B']);
  assert.equal(big.animation.duration, 8);
  assert.equal(big.animation.accent, '#123456');
  assert.equal(big.reveal, JPEG_1PX, 'crest image is the reveal source when no portrait');
  const withPortrait = motionSpec(normalizeConfig({ animation: { portrait: JPEG_1PX }, brand: { crestImage: PNG_1PX } }), 'big');
  assert.equal(withPortrait.reveal, JPEG_1PX, 'portrait takes precedence over crest');
  assert.notEqual(JSON.stringify(big), JSON.stringify(small));
});

test('iconSpec / iconKey / iconNames react to palette, socials and crest', () => {
  const a = normalizeConfig({ template: 'aurora-seal', social: { youtube: true, facebook: true, linkedin: true, x: true } });
  const names = iconNames(a);
  for (const n of ['ico-phone', 'ico-mail', 'ico-pin', 'soc-youtube', 'soc-facebook', 'soc-linkedin', 'soc-x', 'crest']) assert.ok(names.includes(n), `expected ${n} in ${names}`);
  assert.ok(!names.includes('bar'));
  const b = normalizeConfig({ template: 'aurora-seal', social: { youtube: true, facebook: false, linkedin: false, x: false } });
  const namesB = iconNames(b);
  assert.ok(namesB.includes('soc-youtube'));
  assert.ok(!namesB.includes('soc-facebook'));
  assert.match(iconKey(a), /^[a-z0-9]{11}$/);
  assert.notEqual(iconKey(a), iconKey(b), 'socials change the icon key');
  const c = normalizeConfig({ template: 'aurora-crimson' });
  assert.notEqual(iconKey(a), iconKey(c), 'template palette changes the icon key');
  assert.equal(iconKey(a), iconKey(normalizeConfig(a)), 'icon key is deterministic');
  const h = normalizeConfig({ template: 'horizon-cobalt' });
  assert.ok(iconNames(h).includes('bar'), 'horizon templates add the accent bar icon');
  const ed = normalizeConfig({ template: 'editorial-noir' });
  assert.ok(iconNames(ed).includes('vrule'));
  assert.ok(iconNames(ed).includes('crest'), 'editorial-noir carries a crest');
  const m = normalizeConfig({ template: 'minimal-slate' });
  assert.ok(!iconNames(m).includes('crest'), 'minimal-slate has no crest');
});

test('buildHostedTemplates emits {{ASSET_BASE_URL}} placeholders for both sizes', () => {
  const cfg = normalizeConfig({ text: { name: 'Hosted Person' }, animation: { type: 'orbit-pulse' } });
  const out = buildHostedTemplates(cfg, { baseUrl: '{{ASSET_BASE_URL}}', slug: 'hosted-person', fontCss: '' });
  for (const k of ['newmail', 'reply']) {
    assert.ok(out[k] && out[k].length > 3000, `${k} html present`);
    assert.match(out[k], new RegExp(`\\{\\{ASSET_BASE_URL\\}\\}\\/hosted-person-${k}\\.gif`));
    assert.doesNotMatch(out[k], /sc-panel/);
    assert.match(out[k], /Hosted Person/);
    assert.match(out[k], /\{\{ASSET_BASE_URL\}\}\/hosted-person-ico-phone\.png/);
  }
});

// ---------------------------------------------------------------------------
// motion helpers
// ---------------------------------------------------------------------------
test('motion timing helpers', () => {
  assert.equal(motion.FPS, 12.5);
  assert.equal(motion.frameCount(10), 125);
  assert.equal(motion.frameCount(6), 75);
  assert.equal(motion.frameCount(14), 175);
  assert.equal(motion.loopSeconds(10), 10);
  assert.equal(typeof motion.stillTime, 'function');
  const spec = motionSpec(blankConfig('aurora-emerald'), 'big');
  const st = motion.stillTime(spec);
  assert.ok(Number.isFinite(st) && st >= 0 && st <= motion.loopSeconds(spec.animation.duration), `still time ${st}`);
});

// ---------------------------------------------------------------------------
// built-in AI (remote disabled)
// ---------------------------------------------------------------------------
test('builtin AI design responds to a festive flip-coin prompt', async () => {
  const base = blankConfig('aurora-seal');
  const out = await ai.design(base, 'Festive crimson and gold signature for a bank manager with a flip-coin seal, snow and a warm Christmas greeting');
  assert.equal(out.provider, 'SealCraft built-in');
  assert.equal(out.model, 'rules-v1');
  assert.equal(out.config.template, 'aurora-crimson');
  assert.equal(out.config.animation.type, 'flip-coin');
  assert.equal(out.config.message, 'greeting');
  assert.equal(out.config.animation.features.snow, true);
  assert.equal(typeof out.explanation, 'string');
  assert.ok(out.explanation.length > 10);
  assert.deepEqual(normalizeConfig(out.config), out.config, 'result is a normalised config');
});

test('remote AI patch merges over the built-in floor and cannot drop clear prompt details', () => {
  const cfg = normalizeConfig({
    template: 'aurora-crimson',
    message: 'tagline',
    text: { name: 'Chanda Mwale', role: 'Head of Digital Services' },
    animation: { type: 'flip-coin', duration: 13 }
  });
  const prompt = 'Festive crimson and gold signature for a bank manager with a flip-coin seal, snow and a warm Christmas greeting';
  const floor = ai.builtinDesign(cfg, prompt);
  // Shape of the weak patch the free gateway returned live: echoes role/mode/duration
  // back unchanged, adds a gold accent and a tagline the prompt never asked for.
  const echoed = {
    template: 'aurora-crimson',
    message: 'tagline',
    text: { name: 'Chanda Mwale', role: 'Head of Digital Services', tagline1: 'Banking on Trust', tagline2: 'Growing Your Future' },
    animation: { type: 'flip-coin', duration: 13, accent: '#e3b555', features: { ...baseFeatures('flip-coin'), snow: true, starFlakes: true } }
  };
  const merged = normalizeConfig(mergeConfig(cfg, ai.mergeRemoteOverFloor(cfg, floor.patch, echoed)));
  assert.equal(merged.message, 'greeting', 'floor keeps greeting mode when remote echoed tagline');
  assert.equal(merged.text.role, 'BANK MANAGER', 'floor keeps role extracted from the prompt');
  assert.equal(merged.text.greeting1, 'Warm Wishes for a Joyful Christmas');
  assert.equal(merged.text.greeting2, '& a Prosperous New Year');
  assert.equal(merged.animation.duration, 13);
  assert.equal(merged.animation.type, 'flip-coin');
  assert.equal(merged.animation.accent, '#e3b555', 'remote accent that differs from current is kept');
  assert.equal(merged.animation.features.snow, true);
  assert.equal(merged.animation.features.starFlakes, true);
  assert.equal(merged.text.tagline1, 'Banking on Trust', 'remote copy that differs from current is kept');

  // When the remote genuinely changes a field, remote wins — except the snow wish.
  const better = {
    message: 'greeting',
    text: { role: 'Senior Bank Manager', greeting1: 'Merry Christmas', greeting2: '& a Bright New Year' },
    animation: { features: { ...baseFeatures('flip-coin'), snow: false, starFlakes: false, ribbons: false } }
  };
  const merged2 = normalizeConfig(mergeConfig(cfg, ai.mergeRemoteOverFloor(cfg, floor.patch, better)));
  assert.equal(merged2.text.role, 'Senior Bank Manager');
  assert.equal(merged2.text.greeting1, 'Merry Christmas');
  assert.equal(merged2.animation.features.ribbons, false, 'remote can switch a feature off');
  assert.equal(merged2.animation.features.snow, true, 'snow explicitly asked for in the prompt survives');
});

test('builtin AI design keeps text when only style is requested, and handles empty prompts', async () => {
  const cfg = normalizeConfig({ text: { name: 'KEEP ME', role: 'KEEP ROLE' } });
  const out = await ai.design(cfg, 'make it emerald and minimal with orbit pulse');
  assert.equal(out.config.template, 'aurora-emerald');
  assert.equal(out.config.animation.type, 'orbit-pulse');
  assert.equal(out.config.text.name, 'KEEP ME');
  assert.equal(out.config.text.role, 'KEEP ROLE');
  const empty = await ai.design(cfg, '   ');
  assert.deepEqual(empty.patch, {});
  assert.equal(empty.config.text.name, 'KEEP ME');
});

test('builtin AI design extracts explicit details and clamps output', async () => {
  const out = await ai.design(blankConfig(), 'Create a signature for Dr. Chanda Mulenga, Risk Manager at Zanaco Bank in Lusaka. Use the kinetic type animation, a 14 second loop, accent #22aa88 and ring text "ZANACO BANK · RISK ·"');
  const c = out.config;
  assert.equal(c.animation.type, 'kinetic-type');
  assert.equal(c.animation.duration, 14);
  assert.equal(c.animation.accent, '#22aa88');
  assert.ok(out.patch && typeof out.patch === 'object');
  assert.deepEqual(normalizeConfig(c), c);
  // hostile prompt cannot inject markup or URLs
  const evil = await ai.design(blankConfig(), '<script>alert(1)</script> website javascript:alert(2) template: "><img src=x onerror=alert(3)>');
  const html = renderSignature(evil.config, { size: 'big', mode: 'export', panelSrc: 'p.gif', asset: (n) => n + '.png', fontCss: '' });
  assert.ok(!/<img src=x onerror/.test(html));
  assert.ok(!/javascript:alert/.test(html));
});

test('builtin AI copywriter returns 4 valid options for taglines and greetings', async () => {
  const cfg = blankConfig();
  for (const kind of ['tagline', 'greeting']) {
    for (const tone of ['professional', 'warm', 'festive', 'bold', 'minimal', 'friendly']) {
      const out = await ai.copy(cfg, { kind, tone });
      assert.equal(out.kind, kind);
      assert.equal(out.tone, tone);
      assert.equal(out.provider, 'SealCraft built-in');
      assert.equal(out.options.length, 4, `${kind}/${tone} has 4 options`);
      const max = kind === 'greeting' ? LIMITS.greeting : LIMITS.tagline;
      for (const o of out.options) {
        assert.ok(o.line1 && o.line1.length <= max, `${kind}/${tone} line1 len ${o.line1.length}`);
        assert.ok(typeof o.line2 === 'string' && o.line2.length <= max);
      }
    }
  }
  const custom = await ai.copy(cfg, { kind: 'tagline', tone: 'bold', prompt: 'mention trustworthy security audits' });
  assert.equal(custom.options.length, 4);
  assert.ok(custom.options.every((o) => o.line1.length > 0));
});

test('aiStatus reports builtin when remote is disabled', () => {
  const st = ai.aiStatus();
  const builtin = st.providers.find((p) => p.id === 'builtin');
  assert.equal(builtin.available, true);
  assert.equal(typeof st.headline, 'string');
  assert.ok(st.headline.length > 0);
});
