// Template presets (card themes + panel palettes), animation engines and feature metadata.
// Shared by server and browser.

export const CANVAS = {
  big: { W: 1228, H: 174, panelW: 232, panelH: 174 },
  small: { W: 880, H: 176, panelW: 200, panelH: 176 }
};

export const ANIMATIONS = [
  {
    id: 'seal-swirl',
    name: 'Seal Swirl',
    hint: 'Rotating engraved ring, turning gold rim, gold monogram that swirls into your photo',
    features: ['ringText', 'rim', 'aurora', 'ribbons', 'dust', 'glint', 'snow', 'starFlakes'],
    defaultDuration: 10
  },
  {
    id: 'flip-coin',
    name: 'Flip Coin',
    hint: 'The medallion flips edge-to-edge revealing your photo or crest, with orbiting dots and sparkles',
    features: ['ringText', 'rim', 'aurora', 'ribbons', 'dust', 'orbitDots', 'sparkle'],
    defaultDuration: 8
  },
  {
    id: 'orbit-pulse',
    name: 'Orbit Pulse',
    hint: 'Radar pulse rings radiate from the badge while satellites orbit and a circular wipe reveals your photo',
    features: ['ringText', 'rim', 'aurora', 'dust', 'pulse', 'orbiters', 'sweep'],
    defaultDuration: 8
  },
  {
    id: 'kinetic-type',
    name: 'Kinetic Type',
    hint: 'Your phrases animate letter by letter with sliding transitions, accent bars and drifting particles',
    features: ['ringText', 'aurora', 'dust', 'grid', 'sweep', 'bars', 'particles'],
    defaultDuration: 9
  }
];

export const FEATURES = [
  { id: 'ringText', label: 'Ring text', hint: 'Engraved text around the seal' },
  { id: 'rim', label: 'Gold rim', hint: 'Turning two-tone conic rim' },
  { id: 'aurora', label: 'Aurora glow', hint: 'Drifting colour light pools' },
  { id: 'ribbons', label: 'Ribbons', hint: 'Flowing light ribbons' },
  { id: 'dust', label: 'Gold dust', hint: 'Floating twinkling particles' },
  { id: 'glint', label: 'Photo glint', hint: 'Sheen sliding over the photo' },
  { id: 'snow', label: 'Snow', hint: 'Falling snow inside the panel' },
  { id: 'starFlakes', label: 'Star flakes', hint: 'Gold star-flakes mixed into the snow' },
  { id: 'orbitDots', label: 'Orbit dots', hint: 'Dots circling the medallion' },
  { id: 'sparkle', label: 'Sparkle', hint: 'Twinkling four-point stars' },
  { id: 'pulse', label: 'Pulse rings', hint: 'Rings radiating outward' },
  { id: 'orbiters', label: 'Orbiters', hint: 'Small orbiting satellites' },
  { id: 'grid', label: 'Dot grid', hint: 'Background dot matrix' },
  { id: 'sweep', label: 'Light sweep', hint: 'Diagonal light beam across the panel' },
  { id: 'bars', label: 'Accent bars', hint: 'Decorative gradient bars' },
  { id: 'particles', label: 'Particles', hint: 'Drifting sparkle particles' }
];

export const FEATURE_IDS = FEATURES.map((f) => f.id);

const COIN_MAIN = {
  style: 'coin',
  rim: ['#fff3cf', '#e3b555', '#a5762a', '#f8e3a6', '#d9a44a', '#8f6420', '#ffeec2', '#fff3cf'],
  face: ['#1c4f9e', '#0d3474', '#07214e'],
  socialFace: ['#2f7fd8', '#1258b4', '#0a3478', '#062250'],
  ink: ['#fffdf4', '#ffe9b8', '#f0c470']
};
const CREST_GOLD = {
  rim: ['#fff3cf', '#e3b555', '#a5762a', '#f8e3a6', '#d9a44a', '#8f6420', '#ffeec2', '#fff3cf'],
  face: ['#1a5cb8', '#0c3a86', '#061d4c'],
  ink: ['#fff3cf', '#f3d48a', '#e3b555'],
  outer: '#e1e6ee'
};

export const TEMPLATES = [
  {
    id: 'aurora-seal',
    name: 'Aurora Seal',
    family: 'aurora',
    badge: 'Flagship',
    tags: ['corporate', 'navy', 'gold', 'official', 'government'],
    desc: 'The approved navy & gold look: serif tagline, coin icons, crest medallion.',
    anim: 'seal-swirl',
    card: {
      bg: '#ffffff', ink: '#0a2350', ink2: '#1d3350', dim: '#5b6c84', role: '#5e6f86',
      accent: '#b8892f', accent2: '#c0903c', greetA: '#b0202f', suffix: '#b8892f', lab: '#b8892f', folLab: '#0a3775',
      hair: ['rgba(200,150,58,.7)', 'rgba(200,150,58,.32)', 'rgba(200,150,58,.08)'],
      sep: ['rgba(200,150,50,0)', 'rgba(200,150,58,.55)', 'rgba(200,150,58,0)']
    },
    ico: { ...COIN_MAIN },
    crest: { ...CREST_GOLD },
    panel: {
      bg: ['#1759b0', '#0d4290', '#071f4e'],
      aur: ['rgba(52,190,245,.5)', 'rgba(46,110,230,.42)', 'rgba(246,208,124,.3)'],
      rib: ['rgba(130,208,255,.42)', 'rgba(246,214,140,.52)'],
      glow: ['rgba(96,196,255,.55)', 'rgba(64,150,240,.28)'],
      plate: '#ffffff', ringInk: '#f3d48a',
      rimA: ['#f6d88e', '#e2b350', '#35b7e9', '#1471c9', '#f6d88e'],
      rimB: ['#5fe0f5', '#1b8fe0', '#0d4fa3', '#f2cd72', '#5fe0f5'],
      face: '#062b5c',
      mono: ['#e8c16c', '#fff2c7', '#f3d383', '#d2a040'],
      amBg: ['#1a6cc0', '#0d4a96', '#082f6c'],
      amGlow: 'rgba(58,150,232,.55)',
      dustRgb: [255, 220, 140], glintRgb: [120, 220, 255],
      accent: '#35b7e9', accent2: '#f2cd72',
      star: ['#fffbe9', '#e9bf62', '#c8922e']
    },
    features: {}
  },
  {
    id: 'aurora-crimson',
    name: 'Aurora Crimson',
    family: 'aurora',
    badge: 'Festive',
    tags: ['festive', 'christmas', 'holiday', 'crimson', 'gold'],
    desc: 'Midnight navy, crimson & gold with snow, star-flakes and an ornament greeting.',
    anim: 'seal-swirl',
    card: {
      bg: '#ffffff', ink: '#0a2350', ink2: '#1d3350', dim: '#5b6c84', role: '#5e6f86',
      accent: '#b3202f', accent2: '#bb842c', greetA: '#b0202f', suffix: '#b3202f', lab: '#b3202f', folLab: '#7a1626',
      hair: ['rgba(179,32,47,.72)', 'rgba(227,181,85,.42)', 'rgba(227,181,85,.1)'],
      sep: ['rgba(179,32,47,0)', 'rgba(214,140,64,.6)', 'rgba(179,32,47,0)']
    },
    ico: {
      style: 'coin',
      rim: ['#fff8ea', '#e9bf62', '#b3202f', '#f8e3a6', '#d9a44a', '#8f1f2e', '#ffeec2', '#fff8ea'],
      face: ['#3d55b0', '#1b2f7a', '#0b1745'],
      socialFace: ['#3d55b0', '#1b2f7a', '#0b1745', '#07102e'],
      ink: ['#fffdf4', '#ffe9b8', '#f0c470']
    },
    crest: {
      rim: ['#fff3cf', '#e9bf62', '#b3202f', '#f8e3a6', '#e9bf62', '#8f1f2e', '#ffeec2', '#fff3cf'],
      face: ['#2a44a0', '#14286c', '#0a1438'],
      ink: ['#fff3cf', '#f3d48a', '#e3b555'],
      outer: '#f0e2c2'
    },
    panel: {
      bg: ['#1b2f7c', '#0d1c58', '#2c0c24'],
      aur: ['rgba(233,191,98,.48)', 'rgba(206,44,60,.42)', 'rgba(255,236,190,.28)'],
      rib: ['rgba(246,214,140,.46)', 'rgba(255,176,140,.52)'],
      glow: ['rgba(255,214,140,.55)', 'rgba(224,120,84,.28)'],
      plate: '#fff8ea', ringInk: '#f6d88e',
      rimA: ['#fff3cf', '#e9bf62', '#b3202f', '#e9bf62', '#fff3cf'],
      rimB: ['#fff8e6', '#c8922e', '#e9bf62', '#b3202f', '#fff8e6'],
      face: '#061a44',
      mono: ['#e8c16c', '#fff5d4', '#f3d383', '#d2a040'],
      amBg: ['#153a90', '#0a2360', '#05143a'],
      amGlow: 'rgba(74,116,224,.5)',
      dustRgb: [255, 226, 168], glintRgb: [255, 205, 120],
      accent: '#e9bf62', accent2: '#e0505f',
      star: ['#fffbe9', '#f6d88e', '#c8922e']
    },
    features: { snow: true, starFlakes: true },
    message: 'greeting'
  },
  {
    id: 'aurora-emerald',
    name: 'Aurora Emerald',
    family: 'aurora',
    badge: 'Fresh',
    tags: ['emerald', 'green', 'fresh', 'health', 'finance', 'eco'],
    desc: 'Deep emerald seal with mint aurora and warm gold details.',
    anim: 'seal-swirl',
    card: {
      bg: '#ffffff', ink: '#062a24', ink2: '#0f3d35', dim: '#557069', role: '#587a71',
      accent: '#b8892f', accent2: '#0d8a68', greetA: '#0d6b52', suffix: '#b8892f', lab: '#0d6b52', folLab: '#0a4a3a',
      hair: ['rgba(13,107,82,.62)', 'rgba(184,137,47,.42)', 'rgba(184,137,47,.08)'],
      sep: ['rgba(13,107,82,0)', 'rgba(184,137,47,.55)', 'rgba(184,137,47,0)']
    },
    ico: {
      style: 'coin',
      rim: ['#eafff5', '#8fe0c0', '#0f7a5c', '#f6e2a0', '#d9b25a', '#0a5748', '#fff3cf', '#eafff5'],
      face: ['#14795c', '#0b5642', '#042e24'],
      socialFace: ['#1a8a6a', '#0d6049', '#053526', '#021d16'],
      ink: ['#fffdf4', '#ffe9b8', '#f0c470']
    },
    crest: {
      rim: ['#eafff5', '#8fe0c0', '#0f7a5c', '#f6e2a0', '#d9b25a', '#0a5748', '#fff3cf', '#eafff5'],
      face: ['#12705a', '#0a4c3c', '#04281f'],
      ink: ['#fff3cf', '#f3d48a', '#e3b555'],
      outer: '#d8e9df'
    },
    panel: {
      bg: ['#0f7a5c', '#0a5748', '#04281f'],
      aur: ['rgba(52,211,153,.46)', 'rgba(16,150,120,.42)', 'rgba(246,208,124,.3)'],
      rib: ['rgba(153,246,228,.4)', 'rgba(246,214,140,.5)'],
      glow: ['rgba(94,234,190,.5)', 'rgba(20,150,120,.26)'],
      plate: '#ffffff', ringInk: '#f3d48a',
      rimA: ['#f6e2a0', '#d9b25a', '#2fbf8f', '#0f7a5c', '#f6e2a0'],
      rimB: ['#8ef0cf', '#1f9d7a', '#0b5c47', '#f2cd72', '#8ef0cf'],
      face: '#04281f',
      mono: ['#e8c16c', '#fff2c7', '#f3d383', '#d2a040'],
      amBg: ['#128a64', '#0a5f47', '#043527'],
      amGlow: 'rgba(52,190,140,.5)',
      dustRgb: [255, 220, 140], glintRgb: [120, 240, 200],
      accent: '#2fbf8f', accent2: '#f2cd72',
      star: ['#fffbe9', '#e9bf62', '#c8922e']
    },
    features: {}
  },
  {
    id: 'aurora-graphite',
    name: 'Aurora Graphite',
    family: 'aurora',
    badge: 'Mono',
    tags: ['graphite', 'black', 'grey', 'gray', 'monochrome', 'sleek'],
    desc: 'Brushed graphite and silver with a subtle champagne gold accent.',
    anim: 'seal-swirl',
    card: {
      bg: '#ffffff', ink: '#12161c', ink2: '#1f2630', dim: '#5f6875', role: '#6a7480',
      accent: '#8f6f32', accent2: '#3f4956', greetA: '#8f6f32', suffix: '#8f6f32', lab: '#4c5663', folLab: '#20262e',
      hair: ['rgba(60,70,84,.55)', 'rgba(150,160,175,.35)', 'rgba(150,160,175,.06)'],
      sep: ['rgba(60,70,84,0)', 'rgba(120,132,148,.55)', 'rgba(60,70,84,0)']
    },
    ico: {
      style: 'coin',
      rim: ['#ffffff', '#d7dde6', '#7d8794', '#f2f5f9', '#b6bfca', '#4c5563', '#e8edf3', '#ffffff'],
      face: ['#3a4350', '#222932', '#0e1116'],
      socialFace: ['#424c5a', '#28303b', '#11151b', '#0a0d11'],
      ink: ['#ffffff', '#eef2f7', '#c9d1db']
    },
    crest: {
      rim: ['#ffffff', '#d7dde6', '#7d8794', '#f2f5f9', '#b6bfca', '#4c5563', '#e8edf3', '#ffffff'],
      face: ['#39424f', '#20262f', '#0d1015'],
      ink: ['#f5f7fa', '#dfe5ec', '#b9c3cf'],
      outer: '#dfe3e9'
    },
    panel: {
      bg: ['#3a4250', '#232932', '#0e1116'],
      aur: ['rgba(190,205,225,.4)', 'rgba(120,140,170,.36)', 'rgba(246,208,124,.22)'],
      rib: ['rgba(190,205,225,.34)', 'rgba(246,214,140,.42)'],
      glow: ['rgba(200,215,235,.45)', 'rgba(120,140,170,.24)'],
      plate: '#f7f8fa', ringInk: '#e6ebf2',
      rimA: ['#ffffff', '#c2cad4', '#7d8794', '#e8eef5', '#ffffff'],
      rimB: ['#cfd6df', '#8b95a3', '#4a5361', '#e3b555', '#cfd6df'],
      face: '#141920',
      mono: ['#e6ebf2', '#ffffff', '#c9d1db', '#93a0b0'],
      amBg: ['#4a5361', '#2c333e', '#171b22'],
      amGlow: 'rgba(160,180,205,.42)',
      dustRgb: [235, 240, 248], glintRgb: [220, 232, 248],
      accent: '#c2cad4', accent2: '#e3b555',
      star: ['#ffffff', '#dfe5ec', '#9aa6b5']
    },
    features: {}
  },
  {
    id: 'horizon-cobalt',
    name: 'Horizon Cobalt',
    family: 'horizon',
    badge: 'Modern',
    tags: ['modern', 'tech', 'bold', 'cobalt', 'blue', 'startup'],
    desc: 'Big sans-serif name, bold cobalt accent bar and tile icons.',
    anim: 'flip-coin',
    card: {
      bg: '#ffffff', ink: '#0a2a6b', ink2: '#102f63', dim: '#5a6c88', role: '#1557d6',
      accent: '#1557d6', accent2: '#3b82f6', greetA: '#0b3aa0', suffix: '#1557d6', lab: '#1557d6', folLab: '#0b2a6b',
      hair: ['rgba(21,87,214,.75)', 'rgba(59,130,246,.45)', 'rgba(59,130,246,.08)'],
      sep: ['rgba(21,87,214,0)', 'rgba(59,130,246,.5)', 'rgba(21,87,214,0)']
    },
    ico: {
      style: 'tile',
      tile: ['#2f7bf0', '#0b3aa0'],
      socialTile: ['#1557d6', '#041e5c'],
      glyph: '#ffffff'
    },
    crest: {
      rim: ['#ffe08a', '#ffb347', '#1a6bff', '#e8f3ff', '#4fc3ff', '#0a3fa8', '#ffe08a'],
      face: ['#1557d6', '#0b3aa0', '#041e5c'],
      ink: ['#ffffff', '#e3f1ff', '#a8d4ff'],
      outer: '#dbe6f7'
    },
    panel: {
      bg: ['#1557d6', '#0b3aa0', '#051d55'],
      aur: ['rgba(80,190,255,.5)', 'rgba(60,120,255,.42)', 'rgba(255,205,110,.34)'],
      rib: ['rgba(140,215,255,.45)', 'rgba(255,220,140,.5)'],
      glow: ['rgba(110,200,255,.55)', 'rgba(60,120,255,.28)'],
      plate: '#ffffff', ringInk: '#ffe08a',
      rimA: ['#ffe08a', '#ffb347', '#4fc3ff', '#1a6bff', '#ffe08a'],
      rimB: ['#8fe6ff', '#3b9bff', '#0a3fa8', '#ffd27a', '#8fe6ff'],
      face: '#051d55',
      mono: ['#ffe08a', '#fff8dc', '#ffd27a', '#f0a93a'],
      amBg: ['#1a6bff', '#0e47b8', '#062566'],
      amGlow: 'rgba(90,180,255,.55)',
      dustRgb: [255, 225, 160], glintRgb: [140, 220, 255],
      accent: '#38bdf8', accent2: '#ffd27a',
      star: ['#fffbe9', '#ffd27a', '#f0a93a']
    },
    features: {}
  },
  {
    id: 'horizon-sunset',
    name: 'Horizon Sunset',
    family: 'horizon',
    badge: 'Creative',
    tags: ['violet', 'purple', 'creative', 'sunset', 'vibrant', 'playful', 'artist'],
    desc: 'Violet-to-amber energy with kinetic typography phrases.',
    anim: 'kinetic-type',
    card: {
      bg: '#ffffff', ink: '#3a1a6e', ink2: '#3a1a6e', dim: '#6f6486', role: '#c2410c',
      accent: '#d9480f', accent2: '#c026d3', greetA: '#c026d3', suffix: '#c026d3', lab: '#d9480f', folLab: '#3a1a6e',
      hair: ['rgba(217,72,15,.7)', 'rgba(192,38,211,.42)', 'rgba(192,38,211,.06)'],
      sep: ['rgba(217,72,15,0)', 'rgba(192,38,211,.5)', 'rgba(217,72,15,0)']
    },
    ico: {
      style: 'tile',
      tile: ['#f97316', '#6d28d9'],
      socialTile: ['#8b5cf6', '#4c1d95'],
      glyph: '#ffffff'
    },
    crest: {
      rim: ['#ffe0a0', '#ff9a55', '#ff6fb5', '#c56bff', '#ffd9a0'],
      face: ['#7a2bd6', '#4a1a9a', '#1c0a47'],
      ink: ['#ffe9a8', '#ffd27a', '#ff9a55'],
      outer: '#eedff7'
    },
    panel: {
      bg: ['#7a2bd6', '#4a1a9a', '#1c0a47'],
      aur: ['rgba(255,140,90,.5)', 'rgba(190,90,255,.42)', 'rgba(255,210,120,.36)'],
      rib: ['rgba(255,170,140,.45)', 'rgba(255,220,150,.5)'],
      glow: ['rgba(255,150,110,.55)', 'rgba(200,100,255,.28)'],
      plate: '#fff8f2', ringInk: '#ffe3a3',
      rimA: ['#ffe0a0', '#ff9a55', '#ff6fb5', '#c56bff', '#ffe0a0'],
      rimB: ['#ffc27a', '#ff5f8f', '#8f5bff', '#ffd9a0', '#ffc27a'],
      face: '#1c0a47',
      mono: ['#ffe9a8', '#fff8e0', '#ffc27a', '#ff8a3d'],
      amBg: ['#8f3be6', '#5a23b0', '#2a0f63'],
      amGlow: 'rgba(255,140,90,.5)',
      dustRgb: [255, 220, 160], glintRgb: [255, 170, 140],
      accent: '#ff8a3d', accent2: '#ff6fb5',
      star: ['#fff8e0', '#ffc27a', '#ff8a3d']
    },
    features: {}
  },
  {
    id: 'editorial-noir',
    name: 'Editorial Noir',
    family: 'editorial',
    badge: 'Luxury',
    tags: ['editorial', 'luxury', 'law', 'advocate', 'classic', 'ivory', 'burgundy', 'elegant'],
    desc: 'Ivory card, serif name, burgundy & gold, plain glyph icons and a vertical gold rule.',
    anim: 'seal-swirl',
    card: {
      bg: '#fbf7ef', ink: '#211a16', ink2: '#2b221c', dim: '#7a6a5c', role: '#8a6a3a',
      accent: '#7a1f2e', accent2: '#a5762a', greetA: '#7a1f2e', suffix: '#7a1f2e', lab: '#7a1f2e', folLab: '#211a16',
      hair: ['rgba(165,118,42,.75)', 'rgba(122,31,46,.4)', 'rgba(122,31,46,.06)'],
      sep: ['rgba(165,118,42,0)', 'rgba(165,118,42,.6)', 'rgba(165,118,42,0)']
    },
    ico: {
      style: 'plain',
      plain: '#7a1f2e',
      plainAlt: '#a5762a'
    },
    crest: {
      rim: ['#f7ecd2', '#cfae6e', '#7a1f2e', '#f7ecd2', '#b08a4a', '#7a1f2e', '#f7ecd2'],
      face: ['#3a1a1e', '#241012', '#120809'],
      ink: ['#f7ecd2', '#e9d3a8', '#cfae6e'],
      outer: '#e6dcc6'
    },
    panel: {
      bg: ['#2a1518', '#1a0d10', '#0a0506'],
      aur: ['rgba(200,120,90,.45)', 'rgba(140,50,60,.42)', 'rgba(255,220,170,.28)'],
      rib: ['rgba(230,180,140,.4)', 'rgba(200,90,90,.45)'],
      glow: ['rgba(255,180,120,.5)', 'rgba(180,70,70,.26)'],
      plate: '#fbf7ef', ringInk: '#e9d3a8',
      rimA: ['#f3e2bd', '#cfae6e', '#7a1f2e', '#cfae6e', '#f3e2bd'],
      rimB: ['#f7ecd2', '#b08a4a', '#a5762a', '#7a1f2e', '#f7ecd2'],
      face: '#1a0d10',
      mono: ['#f3e2bd', '#fff6e0', '#d9b878', '#a5762a'],
      amBg: ['#3a1f24', '#241216', '#120809'],
      amGlow: 'rgba(200,120,90,.4)',
      dustRgb: [245, 220, 180], glintRgb: [255, 200, 160],
      accent: '#c9a25e', accent2: '#e9d3a8',
      star: ['#f7ecd2', '#cfae6e', '#a5762a']
    },
    features: {}
  },
  {
    id: 'minimal-slate',
    name: 'Minimal Slate',
    family: 'minimal',
    badge: 'Clean',
    tags: ['minimal', 'clean', 'simple', 'teal', 'compact'],
    desc: 'No crest, teal accents and contacts + social links combined on one line.',
    anim: 'orbit-pulse',
    crest: null,
    card: {
      bg: '#ffffff', ink: '#0f2e2c', ink2: '#123f3c', dim: '#5a7673', role: '#0f766e',
      accent: '#0f766e', accent2: '#0d9488', greetA: '#0f766e', suffix: '#0d9488', lab: '#0f766e', folLab: '#0b5450',
      hair: ['rgba(15,118,110,.7)', 'rgba(20,184,166,.38)', 'rgba(20,184,166,.06)'],
      sep: ['rgba(15,118,110,0)', 'rgba(20,184,166,.45)', 'rgba(15,118,110,0)']
    },
    ico: {
      style: 'coin',
      rim: ['#ecfeff', '#99f6e4', '#0f766e', '#ccfbf1', '#5eead4', '#0b5450', '#d5fff6', '#ecfeff'],
      face: ['#0f766e', '#0b5450', '#042827'],
      socialFace: ['#14968c', '#0c6a62', '#07433e', '#032420'],
      ink: ['#ffffff', '#d5fff6', '#99f6e4']
    },
    panel: {
      bg: ['#0f766e', '#0b5450', '#042827'],
      aur: ['rgba(94,234,212,.45)', 'rgba(20,184,166,.4)', 'rgba(255,255,255,.16)'],
      rib: ['rgba(153,246,228,.4)', 'rgba(255,255,255,.35)'],
      glow: ['rgba(94,234,212,.5)', 'rgba(20,184,166,.25)'],
      plate: '#ffffff', ringInk: '#ccfbf1',
      rimA: ['#ccfbf1', '#5eead4', '#14b8a6', '#0f766e', '#ccfbf1'],
      rimB: ['#99f6e4', '#2dd4bf', '#0d9488', '#ccfbf1', '#99f6e4'],
      face: '#042827',
      mono: ['#ccfbf1', '#ffffff', '#99f6e4', '#5eead4'],
      amBg: ['#12857c', '#0b5a53', '#042e2b'],
      amGlow: 'rgba(94,234,212,.5)',
      dustRgb: [200, 255, 245], glintRgb: [160, 240, 230],
      accent: '#14b8a6', accent2: '#5eead4',
      star: ['#f0fffc', '#99f6e4', '#14b8a6']
    },
    features: {}
  }
];

const TEMPLATE_MAP = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));
const ANIM_MAP = Object.fromEntries(ANIMATIONS.map((a) => [a.id, a]));

export function getTemplate(id) {
  return TEMPLATE_MAP[id] || TEMPLATE_MAP['aurora-seal'];
}
export function getAnimation(id) {
  return ANIM_MAP[id] || ANIM_MAP['seal-swirl'];
}
export function hasTemplate(id) {
  return Object.prototype.hasOwnProperty.call(TEMPLATE_MAP, id);
}
export function hasAnimation(id) {
  return Object.prototype.hasOwnProperty.call(ANIM_MAP, id);
}
