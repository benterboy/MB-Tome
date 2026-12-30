// MB You – Grafik-Engine: prozedurale Texturen, edle Rahmen, Illustrationen, Cover & Rückseite.

export function hash(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
export function rng(seed) { let a = typeof seed === 'string' ? hash(seed) : seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function makeNoise(r) {
  const p = new Uint8Array(512); const v = new Float32Array(256);
  for (let i = 0; i < 256; i++) { p[i] = i; v[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const s = (t) => t * t * (3 - 2 * t);
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); const xf = x - xi, yf = y - yi; const X = xi & 255, Y = yi & 255;
    const a = v[p[p[X] + Y]], b = v[p[p[X + 1] + Y]], c = v[p[p[X] + Y + 1]], d = v[p[p[X + 1] + Y + 1]];
    const u = s(xf), w = s(yf); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
  const fbm = (x, y, o = 5) => { let t = 0, amp = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { t += amp * n2(x * f, y * f); n += amp; amp *= 0.5; f *= 2.03; } return t / n; };
  return { n2, fbm };
}

const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// Bildspeicher sofort freigeben (Android räumt große Zeichenflächen sonst zu spät auf)
export const free = (c) => { if (c) c.width = c.height = 0; };
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/* ===================== TEXTUREN ===================== */
export const TEXTURES = {
  parchment: { name: 'Pergament', c1: '#f3e6c4', c2: '#c9a86a', kind: 'cloud', scale: 3, light: true },
  paper: { name: 'Büttenpapier', c1: '#fbf8f1', c2: '#e2dccd', kind: 'fiber', scale: 8, light: true },
  ivory: { name: 'Elfenbein', c1: '#fffaf0', c2: '#efe4cc', kind: 'cloud', scale: 2, light: true },
  linen: { name: 'Leinen', c1: '#ece6da', c2: '#cfc5b2', kind: 'linen', scale: 1, light: true },
  marbleW: { name: 'Carrara-Marmor', c1: '#f7f7f5', c2: '#8f9196', kind: 'marble', scale: 3, light: true },
  marbleB: { name: 'Nero-Marmor', c1: '#15161a', c2: '#c8b273', kind: 'marble', scale: 3 },
  marbleG: { name: 'Jade-Marmor', c1: '#0f3b33', c2: '#cfe6d8', kind: 'marble', scale: 3 },
  leatherBr: { name: 'Cognac-Leder', c1: '#6b3a1e', c2: '#2c140a', kind: 'leather', scale: 22 },
  leatherBl: { name: 'Schwarzes Leder', c1: '#26262a', c2: '#0b0b0d', kind: 'leather', scale: 22 },
  leatherRd: { name: 'Bordeaux-Leder', c1: '#5c1020', c2: '#22050b', kind: 'leather', scale: 22 },
  leatherNv: { name: 'Navy-Leder', c1: '#1c2c4d', c2: '#0a1122', kind: 'leather', scale: 22 },
  velvet: { name: 'Samt Purpur', c1: '#4a1556', c2: '#12041a', kind: 'velvet', scale: 2 },
  velvetG: { name: 'Samt Smaragd', c1: '#0e4a3a', c2: '#03140f', kind: 'velvet', scale: 2 },
  wood: { name: 'Nussbaum', c1: '#7a4d2b', c2: '#3a2112', kind: 'wood', scale: 1 },
  woodL: { name: 'Eiche hell', c1: '#d6b48a', c2: '#9a7247', kind: 'wood', scale: 1, light: true },
  gold: { name: 'Blattgold', c1: '#f6dd8f', c2: '#8a6418', kind: 'metal', scale: 4, light: true },
  silver: { name: 'Gebürstetes Silber', c1: '#e6e8ec', c2: '#7c828c', kind: 'brushed', scale: 1, light: true },
  copper: { name: 'Kupfer', c1: '#e09a6a', c2: '#5b2a12', kind: 'metal', scale: 4 },
  stone: { name: 'Schiefer', c1: '#4b5058', c2: '#1d2025', kind: 'stone', scale: 5 },
  concrete: { name: 'Beton', c1: '#b9b7b2', c2: '#7d7b76', kind: 'stone', scale: 9, light: true },
  watercolorB: { name: 'Aquarell Blau', c1: '#eaf2fb', c2: '#6f9ccf', kind: 'watercolor', scale: 2, light: true },
  watercolorR: { name: 'Aquarell Rosé', c1: '#fdf0f2', c2: '#e08aa0', kind: 'watercolor', scale: 2, light: true },
  watercolorG: { name: 'Aquarell Salbei', c1: '#f1f6ef', c2: '#86a98a', kind: 'watercolor', scale: 2, light: true },
  night: { name: 'Sternennacht', c1: '#0b1230', c2: '#000005', kind: 'stars', scale: 1 },
  nebula: { name: 'Nebula', c1: '#3b1a6b', c2: '#050214', kind: 'nebula', scale: 2 },
  silk: { name: 'Seide Champagner', c1: '#f4e7d3', c2: '#c8ab84', kind: 'silk', scale: 1, light: true },
  silkN: { name: 'Seide Mitternacht', c1: '#1f2a44', c2: '#070b16', kind: 'silk', scale: 1 },
  deco: { name: 'Art déco', c1: '#101418', c2: '#c9a54c', kind: 'deco', scale: 1 },
  damask: { name: 'Damast', c1: '#2a0f14', c2: '#7a3a2a', kind: 'damask', scale: 1 },
  damaskL: { name: 'Damast hell', c1: '#f4efe6', c2: '#d9cbb2', kind: 'damask', scale: 1, light: true },
  halftone: { name: 'Comic-Raster', c1: '#fff6d6', c2: '#f2b33d', kind: 'halftone', scale: 1, light: true },
  circuit: { name: 'Neon-Schaltkreis', c1: '#05111a', c2: '#18e0d0', kind: 'circuit', scale: 1 },
  blood: { name: 'Gruft', c1: '#1a0c0c', c2: '#5a0d0d', kind: 'stone', scale: 4 },
  bokeh: { name: 'Bokeh Abendrot', c1: '#2b0f2e', c2: '#ff9f68', kind: 'bokeh', scale: 1 },
  sand: { name: 'Wüstensand', c1: '#e9cf9f', c2: '#b88a52', kind: 'dunes', scale: 1, light: true },
  ice: { name: 'Eiskristall', c1: '#eef7fb', c2: '#9cc8de', kind: 'marble', scale: 2, light: true },
  graphite: { name: 'Graphit (Business)', c1: '#2a2d33', c2: '#16181c', kind: 'brushed', scale: 1 },
  pearl: { name: 'Perlmutt', c1: '#f6f2f8', c2: '#c9d6ea', kind: 'silk', scale: 1, light: true },
};

const texCache = new Map();
const NO_MIRROR = new Set(['deco', 'damask', 'halftone', 'circuit', 'bokeh', 'stars', 'nebula', 'linen', 'wood', 'dunes']);
export function texture(id, w = 512, h = 512, seed = 'mb') {
  const key = `${id}|${w}|${h}|${seed}`; if (texCache.has(key)) return texCache.get(key);
  const T = TEXTURES[id] || TEXTURES.parchment;
  if (NO_MIRROR.has(T.kind) || w < 64) { const c = rawTexture(id, w, h, seed); texCache.set(key, c); return c; }
  // Nahtlos kachelbar: halbe Größe erzeugen und vierfach spiegeln
  const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); const src = rawTexture(id, hw, hh, seed); const c = canvas(w, h); const x = c.getContext('2d');
  x.drawImage(src, 0, 0); x.save(); x.translate(w, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); x.restore();
  x.save(); x.translate(0, h); x.scale(1, -1); x.drawImage(src, 0, 0); x.restore(); x.save(); x.translate(w, h); x.scale(-1, -1); x.drawImage(src, 0, 0); x.restore();
  free(src); while (texCache.size > 60) texCache.delete(texCache.keys().next().value); texCache.set(key, c); return c;
}
function rawTexture(id, w, h, seed) {
  const T = TEXTURES[id] || TEXTURES.parchment; const c = canvas(w, h); const x = c.getContext('2d');
  const r = rng(seed + id); const N = makeNoise(r); const A = hex(T.c1), B = hex(T.c2);
  const pixel = (fn) => { const img = x.createImageData(w, h); const d = img.data; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [cr, cg, cb] = fn(i, j); const k = (j * w + i) * 4; d[k] = cr; d[k + 1] = cg; d[k + 2] = cb; d[k + 3] = 255; } x.putImageData(img, 0, 0); };
  const s = T.scale / 256;
  switch (T.kind) {
    case 'cloud': pixel((i, j) => { const n = N.fbm(i * s, j * s, 6); const n2 = N.fbm(i * s * 4 + 7, j * s * 4, 3); return mix(A, B, clamp(n * 0.95 - 0.2 + Math.pow(n2, 3) * 0.5)); }); break;
    case 'fiber': pixel((i, j) => { const n = N.fbm(i * s, j * s * 0.25, 4) * 0.6 + N.n2(i * 0.9, j * 0.06) * 0.4; return mix(A, B, clamp((n - 0.35) * 0.9)); }); break;
    case 'linen': pixel((i, j) => { const a = (Math.sin(i * 1.7) * 0.5 + 0.5) * 0.5 + (Math.sin(j * 1.7) * 0.5 + 0.5) * 0.5; const n = N.fbm(i * 0.02, j * 0.02, 3); return mix(A, B, clamp(a * 0.45 + n * 0.4 - 0.15)); }); break;
    case 'marble': pixel((i, j) => { const n = N.fbm(i * s, j * s, 6); const v = Math.abs(Math.sin((i * 0.006 + j * 0.004 + n * 7) * Math.PI)); const vein = Math.pow(1 - v, 9); const base = mix(A, mix(A, B, 0.12), N.fbm(i * s * 2, j * s * 2, 4)); return mix(base, B, clamp(vein * 0.9)); }); break;
    case 'leather': pixel((i, j) => { const cell = N.n2(i * s * 4, j * s * 4); const cr = Math.abs(N.n2(i * 0.11, j * 0.11) - 0.5) < 0.03 ? 0.35 : 0; const n = N.fbm(i * 0.004, j * 0.004, 4); return mix(A, B, clamp(n * 0.7 + cell * 0.25 + cr)); }); break;
    case 'velvet': pixel((i, j) => { const n = N.fbm(i * 0.006, j * 0.003, 5); const sheen = Math.sin((i + j * 0.6) * 0.012 + n * 6) * 0.5 + 0.5; return mix(B, A, clamp(sheen * 0.8 + N.n2(i, j) * 0.1)); }); break;
    case 'wood': pixel((i, j) => { const n = N.fbm(i * 0.003, j * 0.03, 5); const ring = Math.sin((j * 0.05 + n * 18)) * 0.5 + 0.5; const grain = N.n2(i * 0.02, j * 0.9) * 0.25; return mix(A, B, clamp(ring * 0.6 + grain)); }); break;
    case 'metal': pixel((i, j) => { const n = N.fbm(i * s, j * s, 5); const band = Math.sin((i * 0.004 - j * 0.006) * Math.PI * 2 + n * 3) * 0.5 + 0.5; return mix(B, A, clamp(band * 0.85 + n * 0.3 - 0.1)); }); break;
    case 'brushed': pixel((i, j) => { const n = N.n2(i * 0.004, j * 1.3) * 0.6 + N.fbm(i * 0.003, j * 0.01, 3) * 0.4; const sh = Math.sin(i / w * Math.PI) * 0.3; return mix(B, A, clamp(n * 0.8 + sh)); }); break;
    case 'stone': pixel((i, j) => { const n = N.fbm(i * s, j * s, 6); const sp = N.n2(i * 0.5, j * 0.5) > 0.93 ? 0.3 : 0; return mix(A, B, clamp(n * 1.1 - 0.2 + sp)); }); break;
    case 'watercolor': pixel((i, j) => { const n = N.fbm(i * s, j * s, 6); const blot = clamp((N.fbm(i * s * 0.6 + 5, j * s * 0.6, 4) - 0.45) * 3); const edge = blot > 0.02 && blot < 0.12 ? 0.25 : 0; return mix(A, B, clamp(blot * 0.55 + n * 0.12 + edge)); }); break;
    case 'silk': pixel((i, j) => { const n = N.fbm(i * 0.003, j * 0.003, 4); const f = Math.sin((i * 0.01 + j * 0.004) + n * 9) * 0.5 + 0.5; return mix(B, A, clamp(0.35 + f * 0.65)); }); break;
    case 'dunes': pixel((i, j) => { const n = N.fbm(i * 0.004, j * 0.004, 4); const d = Math.sin(j * 0.03 + Math.sin(i * 0.01) * 3 + n * 6) * 0.5 + 0.5; return mix(A, B, clamp(d * 0.5 + N.n2(i * 0.8, j * 0.8) * 0.12)); }); break;
    case 'stars': case 'nebula': {
      pixel((i, j) => { const n = N.fbm(i * 0.005, j * 0.005, 6); const g = T.kind === 'nebula' ? clamp((n - 0.42) * 2.4) : clamp((n - 0.5) * 0.8); const base = mix(B, A, j / h * 0.6 + g * 0.8); return T.kind === 'nebula' ? mix(base, [255, 120, 180], clamp((N.fbm(i * 0.008 + 9, j * 0.008, 5) - 0.6) * 1.6)) : base; });
      for (let k = 0; k < w * h / 500; k++) { const sx = r() * w, sy = r() * h, sz = Math.pow(r(), 6) * 2.2 + 0.3; x.fillStyle = `rgba(255,${230 + r() * 25},${200 + r() * 55},${0.4 + r() * 0.6})`; x.beginPath(); x.arc(sx, sy, sz, 0, 7); x.fill(); if (sz > 1.8) { const gr = x.createRadialGradient(sx, sy, 0, sx, sy, sz * 6); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(sx - sz * 6, sy - sz * 6, sz * 12, sz * 12); } }
      break;
    }
    case 'deco': {
      x.fillStyle = T.c1; x.fillRect(0, 0, w, h); x.strokeStyle = T.c2; x.lineWidth = 1.2; const R = 48;
      for (let row = -1; row < h / (R * 0.5) + 2; row++) for (let col = -1; col < w / R + 2; col++) { const cx = col * R + (row % 2 ? R / 2 : 0), cy = row * R * 0.5; for (let k = 1; k <= 4; k++) { x.globalAlpha = 0.25 + k * 0.12; x.beginPath(); x.arc(cx, cy, (R / 2) * k / 4, Math.PI, 0); x.stroke(); } }
      x.globalAlpha = 1; break;
    }
    case 'damask': {
      x.fillStyle = T.c1; x.fillRect(0, 0, w, h); x.fillStyle = T.c2; x.globalAlpha = 0.55; const S = 128;
      for (let yy = -S; yy < h + S; yy += S) for (let xx = -S; xx < w + S; xx += S) { const ox = (yy / S) % 2 ? S / 2 : 0; damaskMotif(x, xx + ox + S / 2, yy + S / 2, S * 0.45); }
      x.globalAlpha = 1; break;
    }
    case 'halftone': {
      x.fillStyle = T.c1; x.fillRect(0, 0, w, h); x.fillStyle = T.c2;
      for (let yy = 0; yy < h; yy += 10) for (let xx = 0; xx < w; xx += 10) { const rr = 4.2 * (0.3 + 0.7 * N.fbm(xx * 0.006, yy * 0.006, 3)); x.beginPath(); x.arc(xx + (yy / 10 % 2) * 5, yy, rr, 0, 7); x.fill(); }
      break;
    }
    case 'circuit': {
      x.fillStyle = T.c1; x.fillRect(0, 0, w, h); x.strokeStyle = T.c2; x.lineWidth = 1.5; x.shadowColor = T.c2; x.shadowBlur = 6;
      for (let k = 0; k < 70; k++) { let px = Math.round(r() * w / 16) * 16, py = Math.round(r() * h / 16) * 16; x.globalAlpha = 0.3 + r() * 0.5; x.beginPath(); x.moveTo(px, py); for (let s2 = 0; s2 < 5; s2++) { if (r() < 0.5) px += (r() < 0.5 ? -1 : 1) * 16 * (1 + Math.floor(r() * 4)); else py += (r() < 0.5 ? -1 : 1) * 16 * (1 + Math.floor(r() * 4)); x.lineTo(px, py); } x.stroke(); x.beginPath(); x.arc(px, py, 3, 0, 7); x.fillStyle = T.c2; x.fill(); }
      x.shadowBlur = 0; x.globalAlpha = 1; break;
    }
    case 'bokeh': {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, T.c1); g.addColorStop(1, '#6b2238'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 60; k++) { const bx = r() * w, by = r() * h, br = 8 + r() * 40; const gr = x.createRadialGradient(bx, by, br * 0.6, bx, by, br); const cc = [T.c2, '#ffd48a', '#ff6f91', '#c08bff'][Math.floor(r() * 4)]; gr.addColorStop(0, rgb(hex(cc), 0.12 + r() * 0.15)); gr.addColorStop(0.9, rgb(hex(cc), 0.25)); gr.addColorStop(1, rgb(hex(cc), 0)); x.fillStyle = gr; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill(); }
      x.globalCompositeOperation = 'source-over'; break;
    }
  }
  return c;
}
function damaskMotif(x, cx, cy, s) {
  x.save(); x.translate(cx, cy);
  for (const m of [1, -1]) { x.save(); x.scale(m, 1); x.beginPath(); x.moveTo(0, -s); x.bezierCurveTo(s * 0.6, -s * 0.7, s * 0.2, -s * 0.2, s * 0.55, 0); x.bezierCurveTo(s * 0.9, s * 0.3, s * 0.3, s * 0.8, 0, s); x.bezierCurveTo(s * 0.15, s * 0.4, s * 0.45, s * 0.2, s * 0.25, -s * 0.05); x.bezierCurveTo(s * 0.1, -s * 0.3, s * 0.2, -s * 0.6, 0, -s); x.fill(); x.beginPath(); x.arc(s * 0.62, -s * 0.55, s * 0.09, 0, 7); x.fill(); x.restore(); }
  x.beginPath(); x.ellipse(0, 0, s * 0.08, s * 0.3, 0, 0, 7); x.fill(); x.restore();
}
export const textureURL = (id, w = 512, h = 512, seed) => texture(id, w, h, seed).toDataURL('image/jpeg', 0.88);

/* ===================== RAHMEN ===================== */
export const FRAMES = {
  baroque: 'Barock Gold', deco: 'Art déco', victorian: 'Viktorianisch', minimal: 'Klassisch fein', gothic: 'Gotisch',
  film: 'Filmstreifen', polaroid: 'Polaroid', neon: 'Neon', woodframe: 'Holzrahmen', comic: 'Comic', celtic: 'Keltisch', none: 'Ohne Rahmen',
};
function goldGrad(x, x0, y0, x1, y1, tone = 'gold') {
  const P = { gold: ['#fff2b8', '#d9a93a', '#7a5410', '#f7d777', '#9c6d1c', '#ffe9a0'], silver: ['#ffffff', '#b9bec7', '#5b616b', '#e9edf2', '#7d838c', '#f7f9fb'], copper: ['#ffd2b0', '#c76b3a', '#5a2310', '#f0a074', '#7c3a1c', '#ffc39a'] }[tone] || [];
  const g = x.createLinearGradient(x0, y0, x1, y1); P.forEach((c, i) => g.addColorStop(i / (P.length - 1), c)); return g;
}
function bevelRect(x, X, Y, W, H, t, fill) {
  x.save(); x.fillStyle = fill; x.beginPath(); x.rect(X, Y, W, H); x.rect(X + t, Y + H - t, W - 2 * t, -(H - 2 * t)); x.fill('evenodd');
  x.globalAlpha = 0.35; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + W, Y); x.lineTo(X + W - t, Y + t); x.lineTo(X + t, Y + t); x.lineTo(X + t, Y + H - t); x.lineTo(X, Y + H); x.fill();
  x.globalAlpha = 0.4; x.fillStyle = '#000'; x.beginPath(); x.moveTo(X + W, Y); x.lineTo(X + W, Y + H); x.lineTo(X, Y + H); x.lineTo(X + t, Y + H - t); x.lineTo(X + W - t, Y + H - t); x.lineTo(X + W - t, Y + t); x.fill(); x.restore();
}
function cornerScroll(x, s) {
  x.beginPath(); x.moveTo(0, s); x.bezierCurveTo(0, s * 0.3, s * 0.3, 0, s, 0); x.moveTo(s * 0.15, s * 0.85); x.bezierCurveTo(s * 0.2, s * 0.35, s * 0.45, s * 0.25, s * 0.55, s * 0.45);
  x.bezierCurveTo(s * 0.62, s * 0.6, s * 0.4, s * 0.68, s * 0.36, s * 0.52); x.moveTo(s * 0.85, s * 0.15); x.bezierCurveTo(s * 0.35, s * 0.2, s * 0.25, s * 0.45, s * 0.45, s * 0.55); x.stroke();
  x.beginPath(); x.arc(s * 0.22, s * 0.22, s * 0.07, 0, 7); x.fill();
}
export function drawFrame(x, W, H, style = 'baroque', tone = 'gold') {
  const m = Math.min(W, H); x.save();
  switch (style) {
    case 'baroque': {
      const t = m * 0.07; bevelRect(x, 0, 0, W, H, t, goldGrad(x, 0, 0, W, H, tone));
      bevelRect(x, t * 0.25, t * 0.25, W - t * 0.5, H - t * 0.5, t * 0.18, goldGrad(x, W, 0, 0, H, tone));
      x.strokeStyle = 'rgba(70,45,5,.55)'; x.lineWidth = 1; for (let k = 0; k < 3; k++) { const o = t * (0.5 + k * 0.15); x.strokeRect(o, o, W - 2 * o, H - 2 * o); }
      bevelRect(x, t - 3, t - 3, W - 2 * t + 6, H - 2 * t + 6, 4, goldGrad(x, 0, 0, W, 0, tone));
      // Perlstab
      x.fillStyle = goldGrad(x, 0, 0, W, H, tone); const pr = t * 0.07; for (let p = t * 0.8; p < W - t * 0.8; p += pr * 3) { x.beginPath(); x.arc(p, t * 0.82, pr, 0, 7); x.arc(p, H - t * 0.82, pr, 0, 7); x.fill(); } for (let p = t * 0.8; p < H - t * 0.8; p += pr * 3) { x.beginPath(); x.arc(t * 0.82, p, pr, 0, 7); x.arc(W - t * 0.82, p, pr, 0, 7); x.fill(); }
      x.lineWidth = Math.max(2, t * 0.09); x.strokeStyle = goldGrad(x, 0, 0, t * 3, t * 3, tone); x.fillStyle = x.strokeStyle; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 6; x.shadowOffsetY = 2;
      [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]].forEach(([cx, cy, sx, sy]) => { x.save(); x.translate(cx, cy); x.scale(sx, sy); cornerScroll(x, t * 2.6); x.restore(); });
      [[W / 2, 0, 1], [W / 2, H, -1]].forEach(([cx, cy, sy]) => { x.save(); x.translate(cx, cy); x.scale(1, sy); x.beginPath(); x.ellipse(0, t * 0.5, t * 0.6, t * 0.35, 0, 0, 7); x.fill(); x.restore(); });
      break;
    }
    case 'deco': {
      const t = m * 0.05; x.fillStyle = '#0d0f12'; x.beginPath(); x.rect(0, 0, W, H); x.rect(t, H - t, W - 2 * t, -(H - 2 * t)); x.fill('evenodd');
      x.strokeStyle = goldGrad(x, 0, 0, W, H, tone); for (let k = 0; k < 4; k++) { x.lineWidth = k === 0 ? 3 : 1.2; const o = t * 0.15 + k * t * 0.22; x.strokeRect(o, o, W - 2 * o, H - 2 * o); }
      x.lineWidth = 1.5; [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]].forEach(([cx, cy, sx, sy]) => { x.save(); x.translate(cx, cy); x.scale(sx, sy); for (let k = 1; k <= 5; k++) { x.beginPath(); x.arc(t, t, t * 0.4 * k, 0, Math.PI / 2); x.stroke(); } for (let k = 0; k < 7; k++) { const a = (k / 6) * Math.PI / 2; x.beginPath(); x.moveTo(t, t); x.lineTo(t + Math.cos(a) * t * 2.2, t + Math.sin(a) * t * 2.2); x.stroke(); } x.restore(); });
      x.fillStyle = goldGrad(x, 0, 0, W, 0, tone); [[W / 2, t * 0.5], [W / 2, H - t * 0.5]].forEach(([cx, cy]) => { x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillRect(-t * 0.25, -t * 0.25, t * 0.5, t * 0.5); x.restore(); });
      break;
    }
    case 'victorian': {
      const t = m * 0.06; x.fillStyle = '#2a1a12'; x.beginPath(); x.rect(0, 0, W, H); x.rect(t, H - t, W - 2 * t, -(H - 2 * t)); x.fill('evenodd');
      bevelRect(x, t * 0.7, t * 0.7, W - t * 1.4, H - t * 1.4, t * 0.3, goldGrad(x, 0, 0, W, H, tone));
      x.strokeStyle = goldGrad(x, 0, 0, W, H, tone); x.fillStyle = x.strokeStyle; x.lineWidth = 2;
      for (let p = t; p < W - t; p += t * 0.8) { x.beginPath(); x.arc(p, t * 0.35, t * 0.2, 0, Math.PI); x.stroke(); x.beginPath(); x.arc(p, H - t * 0.35, t * 0.2, Math.PI, 0); x.stroke(); }
      for (let p = t; p < H - t; p += t * 0.8) { x.beginPath(); x.arc(t * 0.35, p, t * 0.2, -Math.PI / 2, Math.PI / 2); x.stroke(); x.beginPath(); x.arc(W - t * 0.35, p, t * 0.2, Math.PI / 2, -Math.PI / 2); x.stroke(); }
      [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]].forEach(([cx, cy, sx, sy]) => { x.save(); x.translate(cx, cy); x.scale(sx, sy); x.beginPath(); x.arc(t * 0.7, t * 0.7, t * 0.55, 0, 7); x.fillStyle = '#2a1a12'; x.fill(); x.stroke(); x.beginPath(); x.arc(t * 0.7, t * 0.7, t * 0.25, 0, 7); x.fillStyle = goldGrad(x, 0, 0, t, t, tone); x.fill(); x.restore(); });
      break;
    }
    case 'minimal': { const t = m * 0.035; x.strokeStyle = tone === 'gold' ? '#b8913a' : '#888'; x.lineWidth = 2; x.strokeRect(t, t, W - 2 * t, H - 2 * t); x.lineWidth = 0.8; x.strokeRect(t * 1.5, t * 1.5, W - 3 * t, H - 3 * t); break; }
    case 'gothic': {
      const t = m * 0.07; x.fillStyle = x.createPattern(texture('stone', 256, 256), 'repeat'); x.beginPath(); x.rect(0, 0, W, H); x.moveTo(t, H - t); x.lineTo(W - t, H - t); x.lineTo(W - t, t * 2.5); x.quadraticCurveTo(W - t, t, W / 2, t * 0.7); x.quadraticCurveTo(t, t, t, t * 2.5); x.closePath(); x.fill('evenodd');
      x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 3; x.beginPath(); x.moveTo(t, H - t); x.lineTo(W - t, H - t); x.lineTo(W - t, t * 2.5); x.quadraticCurveTo(W - t, t, W / 2, t * 0.7); x.quadraticCurveTo(t, t, t, t * 2.5); x.closePath(); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1; for (let yy = t * 3; yy < H; yy += t * 0.9) { x.beginPath(); x.moveTo(0, yy); x.lineTo(t, yy); x.moveTo(W - t, yy); x.lineTo(W, yy); x.stroke(); }
      break;
    }
    case 'film': { const t = m * 0.08; x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, t, H); x.fillRect(W - t, 0, t, H); x.fillRect(0, 0, W, t * 0.3); x.fillRect(0, H - t * 0.3, W, t * 0.3); x.fillStyle = '#e9e4d8'; for (let p = t * 0.4; p < H; p += t * 0.7) { roundRect(x, t * 0.3, p, t * 0.4, t * 0.35, 3); x.fill(); roundRect(x, W - t * 0.7, p, t * 0.4, t * 0.35, 3); x.fill(); } break; }
    case 'polaroid': { const t = m * 0.05; x.fillStyle = '#f8f6f0'; x.beginPath(); x.rect(0, 0, W, H); x.rect(t, H - t * 3.5, W - 2 * t, -(H - t * 4.5)); x.fill('evenodd'); x.strokeStyle = 'rgba(0,0,0,.15)'; x.strokeRect(t, t, W - 2 * t, H - 4.5 * t); break; }
    case 'neon': { const t = m * 0.04; x.strokeStyle = tone === 'gold' ? '#ff3fd8' : '#29f0ff'; x.lineWidth = 4; x.shadowColor = x.strokeStyle; for (const b of [30, 15, 5]) { x.shadowBlur = b; roundRect(x, t, t, W - 2 * t, H - 2 * t, t); x.stroke(); } x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.shadowBlur = 4; roundRect(x, t, t, W - 2 * t, H - 2 * t, t); x.stroke(); break; }
    case 'woodframe': { const t = m * 0.075; const tex = texture('wood', 256, 256); x.fillStyle = x.createPattern(tex, 'repeat'); x.beginPath(); x.rect(0, 0, W, H); x.rect(t, H - t, W - 2 * t, -(H - 2 * t)); x.fill('evenodd'); bevelRect(x, 0, 0, W, H, t, 'rgba(0,0,0,0)'); x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(t, t); x.moveTo(W, 0); x.lineTo(W - t, t); x.moveTo(0, H); x.lineTo(t, H - t); x.moveTo(W, H); x.lineTo(W - t, H - t); x.stroke(); break; }
    case 'comic': { const t = m * 0.03; x.fillStyle = '#111'; x.beginPath(); x.rect(0, 0, W, H); x.rect(t, H - t, W - 2 * t, -(H - 2 * t)); x.fill('evenodd'); x.fillStyle = '#ffd23f'; x.fillRect(W - t * 6, 0, t * 6, t); break; }
    case 'celtic': {
      const t = m * 0.06; x.fillStyle = '#0f2a1f'; x.beginPath(); x.rect(0, 0, W, H); x.rect(t, H - t, W - 2 * t, -(H - 2 * t)); x.fill('evenodd');
      x.strokeStyle = goldGrad(x, 0, 0, W, H, tone); x.lineWidth = 2.2; const st = t * 0.9;
      const knot = (len, horiz) => { for (let p = 0; p < len; p += st) { for (const ph of [0, Math.PI]) { x.beginPath(); for (let q = 0; q <= st; q += 2) { const yy = t / 2 + Math.sin((q / st) * Math.PI * 2 + ph) * t * 0.28; horiz ? (q ? x.lineTo(p + q, yy) : x.moveTo(p + q, yy)) : (q ? x.lineTo(yy, p + q) : x.moveTo(yy, p + q)); } x.stroke(); } } };
      knot(W, true); x.save(); x.translate(0, H - t); knot(W, true); x.restore(); knot(H, false); x.save(); x.translate(W - t, 0); knot(H, false); x.restore();
      break;
    }
  }
  x.restore();
}
export function roundRect(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }

/* ===================== ILLUSTRATIONEN ===================== */
export const PALETTES = {
  horror: { sky: ['#05060a', '#1a0f14', '#3b1218'], hill: '#07070a', accent: '#b3122b', light: '#d9d2c0', fog: 'rgba(150,140,140,', moon: true },
  comedy: { sky: ['#5ec8ff', '#9ee0ff', '#fff4c2'], hill: '#3e9a54', accent: '#ffcf3f', light: '#fff7d6', fog: 'rgba(255,255,255,', sun: true },
  romance: { sky: ['#2a1238', '#a33e6a', '#ffb38a'], hill: '#3a1430', accent: '#ff7aa2', light: '#ffe0c8', fog: 'rgba(255,200,210,', sun: true },
  erotic: { sky: ['#0d0510', '#4a0f2a', '#b3264d'], hill: '#14050c', accent: '#ff2d55', light: '#ffc2a8', fog: 'rgba(255,120,150,', moon: true },
  fantasy: { sky: ['#0e1a3d', '#4b3b8f', '#e7a6d9'], hill: '#16213d', accent: '#7ef7d0', light: '#fff3c4', fog: 'rgba(200,220,255,', moon: true },
  scifi: { sky: ['#01030a', '#0a1d3a', '#1b6f8f'], hill: '#030812', accent: '#29f0ff', light: '#bff8ff', fog: 'rgba(80,200,255,', planet: true },
  crime: { sky: ['#0a0c10', '#20252e', '#5a5f6a'], hill: '#0b0d11', accent: '#e0b34a', light: '#ffe8a8', fog: 'rgba(170,180,190,', moon: true },
  thriller: { sky: ['#070809', '#1c2124', '#4b2c22'], hill: '#090a0c', accent: '#ff6a2a', light: '#ffdcb0', fog: 'rgba(160,160,160,', moon: true },
  adventure: { sky: ['#ff9a4d', '#ffcf7a', '#8ed0ff'], hill: '#2f4a3a', accent: '#ffb347', light: '#fff2cc', fog: 'rgba(255,240,220,', sun: true },
  drama: { sky: ['#1d2333', '#55607a', '#c7b8a8'], hill: '#1a1e29', accent: '#c9a46a', light: '#f3e7d3', fog: 'rgba(220,220,230,', sun: true },
  fairy: { sky: ['#1b2a5a', '#6a5acd', '#ffd6e8'], hill: '#1d3b2f', accent: '#ffd76a', light: '#fff8de', fog: 'rgba(255,240,255,', moon: true },
  western: { sky: ['#4a1c0c', '#e0662a', '#ffd27a'], hill: '#3b1d10', accent: '#ffb04a', light: '#fff0c8', fog: 'rgba(255,220,180,', sun: true },
  mystery: { sky: ['#0b1020', '#283048', '#6e7a96'], hill: '#0c111c', accent: '#9fb6ff', light: '#e8edff', fog: 'rgba(190,200,230,', moon: true },
  historical: { sky: ['#3a2a1a', '#8f6a43', '#e7c99a'], hill: '#2a1d12', accent: '#d4a55a', light: '#fbecd0', fog: 'rgba(240,220,190,', sun: true },
  dystopia: { sky: ['#0d0d0b', '#3a3a2a', '#8c7a3a'], hill: '#121210', accent: '#c8ff3a', light: '#f0f0c0', fog: 'rgba(160,160,120,', sun: true },
  kids: { sky: ['#7fd3ff', '#bfeaff', '#fffbe0'], hill: '#5cc46b', accent: '#ff8ab3', light: '#ffffff', fog: 'rgba(255,255,255,', sun: true },
  poetic: { sky: ['#11203a', '#4c6a8f', '#e8d6c2'], hill: '#18253a', accent: '#f2d28a', light: '#fff6e6', fog: 'rgba(235,235,245,', moon: true },
  satire: { sky: ['#f7e08a', '#f6b26b', '#ea7e5d'], hill: '#5c3a2a', accent: '#2a6fdb', light: '#fffbe8', fog: 'rgba(255,245,220,', sun: true },
  biography: { sky: ['#1f2a37', '#5b7083', '#e2d3bd'], hill: '#1c2530', accent: '#c9a46a', light: '#fff6e6', fog: 'rgba(230,230,235,', sun: true },
};
const SCENE_WORDS = {
  forest: ['wald', 'bäume', 'baum', 'forst', 'dschungel', 'park', 'garten', 'natur'],
  sea: ['meer', 'see', 'strand', 'ozean', 'küste', 'insel', 'hafen', 'schiff', 'boot', 'wasser', 'fluss', 'segeln'],
  city: ['stadt', 'berlin', 'paris', 'london', 'new york', 'büro', 'straße', 'hochhaus', 'metropole', 'café', 'bar', 'club', 'hamburg', 'münchen', 'köln'],
  castle: ['burg', 'schloss', 'könig', 'prinz', 'ritter', 'turm', 'mittelalter', 'drache', 'palast'],
  mountain: ['berg', 'alpen', 'gipfel', 'wandern', 'gebirge', 'schnee', 'ski'],
  desert: ['wüste', 'sand', 'western', 'prärie', 'cowboy', 'oase', 'ägypten'],
  space: ['weltall', 'planet', 'raumschiff', 'mars', 'sterne', 'galaxie', 'rakete', 'alien', 'zukunft', 'roboter'],
  village: ['dorf', 'haus', 'hof', 'bauernhof', 'heimat', 'familie', 'hütte', 'zuhause'],
};
function pickScene(text, genre) {
  const t = (text || '').toLowerCase(); let best = null, bc = 0;
  for (const [k, ws] of Object.entries(SCENE_WORDS)) { const c = ws.reduce((a, w) => a + (t.includes(w) ? 1 : 0), 0); if (c > bc) { bc = c; best = k; } }
  if (best) return best;
  return { horror: 'forest', scifi: 'space', crime: 'city', thriller: 'city', western: 'desert', fantasy: 'castle', fairy: 'castle', romance: 'sea', adventure: 'mountain', historical: 'castle', dystopia: 'city', kids: 'village', comedy: 'village' }[genre] || 'mountain';
}
function ridge(x, W, H, base, amp, N, off, color, rough = 1) {
  x.fillStyle = color; x.beginPath(); x.moveTo(0, H);
  for (let i = 0; i <= W; i += 3) { const y = base - (N.fbm(i / W * 2.2 * rough + off, off, 5) - 0.3) * amp; x.lineTo(i, y); }
  x.lineTo(W, H); x.closePath(); x.fill();
}
function pine(x, px, py, h, c) { x.fillStyle = c; x.beginPath(); const lv = 5; for (let k = 0; k < lv; k++) { const y0 = py - h * (k / lv) * 0.85, w = h * 0.32 * (1 - k / lv * 0.75); x.moveTo(px - w, y0); x.lineTo(px, y0 - h * 0.35); x.lineTo(px + w, y0); } x.fill(); x.fillRect(px - h * 0.025, py - h * 0.05, h * 0.05, h * 0.1); }
function deciduous(x, px, py, h, c, r) { x.fillStyle = c; x.fillRect(px - h * 0.03, py - h * 0.5, h * 0.06, h * 0.5); for (let k = 0; k < 7; k++) { x.beginPath(); x.arc(px + (r() - 0.5) * h * 0.4, py - h * 0.6 - r() * h * 0.3, h * (0.15 + r() * 0.12), 0, 7); x.fill(); } }
function mixC(c1, c2, t) { return rgb(mix(hex(c1), hex(c2), t)); }

export function drawScene(x, W, H, { genre = 'fantasy', seed = 'x', text = '', mood = null } = {}) {
  const P = PALETTES[genre] || PALETTES.fantasy; const r = rng(seed + genre); const N = makeNoise(r);
  const scene = pickScene(text, genre); const horizon = H * (0.58 + r() * 0.08);
  // Himmel
  const g = x.createLinearGradient(0, 0, 0, horizon); g.addColorStop(0, P.sky[0]); g.addColorStop(0.55, P.sky[1]); g.addColorStop(1, P.sky[2]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // Wolken-/Nebeltextur
  const cl = texture(genre === 'scifi' ? 'nebula' : 'stars', 256, 256, seed); x.globalAlpha = P.sun ? 0.0 : 0.55; x.drawImage(cl, 0, 0, W, horizon); x.globalAlpha = 1;
  x.globalCompositeOperation = P.sun ? 'soft-light' : 'screen';
  for (let k = 0; k < 7; k++) { const cx = r() * W, cy = r() * horizon * 0.7, rw = W * (0.25 + r() * 0.35); const cg = x.createRadialGradient(cx, cy, 0, cx, cy, rw); cg.addColorStop(0, P.fog + '0.35)'); cg.addColorStop(1, P.fog + '0)'); x.fillStyle = cg; x.beginPath(); x.ellipse(cx, cy, rw, rw * 0.28, 0, 0, 7); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  // Himmelskörper
  const bx = W * (0.2 + r() * 0.6), by = horizon * (0.25 + r() * 0.25), br = Math.min(W, H) * (P.planet ? 0.16 : 0.07);
  const halo = x.createRadialGradient(bx, by, br * 0.5, bx, by, br * 5); halo.addColorStop(0, P.fog + '0.45)'); halo.addColorStop(1, P.fog + '0)'); x.fillStyle = halo; x.fillRect(0, 0, W, horizon);
  if (P.planet) { const pg = x.createRadialGradient(bx - br * 0.4, by - br * 0.4, br * 0.1, bx, by, br); pg.addColorStop(0, P.light); pg.addColorStop(1, P.accent); x.fillStyle = pg; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill(); x.strokeStyle = P.fog + '0.6)'; x.lineWidth = br * 0.06; x.beginPath(); x.ellipse(bx, by, br * 1.8, br * 0.35, -0.3, 0, 7); x.stroke(); }
  else { x.fillStyle = P.light; x.shadowColor = P.light; x.shadowBlur = br * 1.5; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill(); x.shadowBlur = 0; if (P.moon) { x.fillStyle = 'rgba(0,0,0,.08)'; for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(bx + (r() - 0.5) * br, by + (r() - 0.5) * br, br * (0.1 + r() * 0.15), 0, 7); x.fill(); } } }
  // Lichtstrahlen
  if (P.sun) { x.save(); x.globalCompositeOperation = 'screen'; x.translate(bx, by); for (let k = 0; k < 14; k++) { x.rotate(Math.PI * 2 / 14 + r() * 0.1); const rg = x.createLinearGradient(0, 0, W, 0); rg.addColorStop(0, P.fog + '0.18)'); rg.addColorStop(1, P.fog + '0)'); x.fillStyle = rg; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, -W * 0.04); x.lineTo(W, W * 0.04); x.fill(); } x.restore(); }
  // Fernes Gebirge (Luftperspektive)
  const far = [P.sky[2], P.hill];
  for (let l = 0; l < 3; l++) ridge(x, W, H, horizon - H * (0.12 - l * 0.04), H * (0.22 - l * 0.05), N, 3 + l * 7.3, mixC(far[0], far[1], 0.35 + l * 0.22), scene === 'mountain' ? 1.6 : 0.8);
  // Szene
  const dark = P.hill; const mid = mixC(P.hill, P.sky[2], 0.25);
  if (scene === 'city' || scene === 'space') {
    for (let l = 0; l < 2; l++) { let px = -10; while (px < W) { const bw = W * (0.04 + r() * 0.07), bh = H * (0.12 + r() * (l ? 0.22 : 0.32)); const col = l ? dark : mid; x.fillStyle = col; x.fillRect(px, horizon - bh + l * H * 0.05, bw, bh + H); if (scene === 'space' && r() < 0.4) { x.beginPath(); x.arc(px + bw / 2, horizon - bh + l * H * 0.05, bw / 2, Math.PI, 0); x.fill(); }
      x.fillStyle = P.accent; for (let wy = horizon - bh + l * H * 0.05 + 6; wy < horizon + l * H * 0.05; wy += 9) for (let wx = px + 4; wx < px + bw - 4; wx += 7) if (r() < 0.28) { x.globalAlpha = 0.4 + r() * 0.6; x.fillRect(wx, wy, 3, 4); } x.globalAlpha = 1; px += bw + r() * 4; } }
  } else if (scene === 'castle') {
    const cx = W * (0.3 + r() * 0.4), cy = horizon - H * 0.02, s = H * 0.28; x.fillStyle = mid;
    ridge(x, W, H, horizon + H * 0.02, H * 0.08, N, 11, mid);
    const tower = (tx, tw, th) => { x.fillRect(tx - tw / 2, cy - th, tw, th + 4); x.beginPath(); x.moveTo(tx - tw * 0.65, cy - th); x.lineTo(tx, cy - th - tw * 1.4); x.lineTo(tx + tw * 0.65, cy - th); x.fill(); };
    x.fillRect(cx - s * 0.6, cy - s * 0.45, s * 1.2, s * 0.5); for (let k = -0.6; k <= 0.55; k += 0.1) x.fillRect(cx + k * s, cy - s * 0.5, s * 0.05, s * 0.06);
    tower(cx - s * 0.6, s * 0.18, s * 0.75); tower(cx + s * 0.6, s * 0.18, s * 0.7); tower(cx, s * 0.24, s * 1.05); tower(cx - s * 0.25, s * 0.12, s * 0.6);
    x.fillStyle = P.accent; for (let k = 0; k < 9; k++) { x.globalAlpha = 0.8; x.fillRect(cx + (r() - 0.5) * s, cy - r() * s * 0.8, 3, 5); } x.globalAlpha = 1;
  } else if (scene === 'sea') {
    const sg = x.createLinearGradient(0, horizon, 0, H); sg.addColorStop(0, P.sky[2]); sg.addColorStop(1, P.hill); x.fillStyle = sg; x.fillRect(0, horizon, W, H);
    x.globalCompositeOperation = 'screen'; for (let k = 0; k < 120; k++) { const yy = horizon + Math.pow(r(), 1.6) * (H - horizon); const ww = (yy - horizon) / (H - horizon) * W * 0.08 + 4; x.fillStyle = P.fog + (0.1 + r() * 0.3) + ')'; x.fillRect(bx + (r() - 0.5) * (yy - horizon) * 1.2 - ww / 2, yy, ww, 1.5); } x.globalCompositeOperation = 'source-over';
    // Segelboot
    const sx = W * (0.15 + r() * 0.7), sy = horizon + H * 0.06; x.fillStyle = dark; x.beginPath(); x.moveTo(sx - 30, sy); x.lineTo(sx + 30, sy); x.lineTo(sx + 22, sy + 8); x.lineTo(sx - 22, sy + 8); x.fill(); x.beginPath(); x.moveTo(sx, sy - 2); x.lineTo(sx, sy - 60); x.lineTo(sx + 26, sy - 6); x.fill(); x.beginPath(); x.moveTo(sx - 2, sy - 55); x.lineTo(sx - 24, sy - 6); x.lineTo(sx - 2, sy - 6); x.fill();
  } else if (scene === 'desert') {
    for (let l = 0; l < 3; l++) ridge(x, W, H, horizon + l * H * 0.08, H * 0.06, N, 20 + l * 4, mixC(P.sky[2], P.hill, 0.3 + l * 0.3), 0.5);
    const kx = W * (0.15 + r() * 0.7), ky = horizon + H * 0.18, kh = H * 0.2; x.fillStyle = dark; roundRect(x, kx - kh * 0.06, ky - kh, kh * 0.12, kh, kh * 0.06); x.fill(); roundRect(x, kx - kh * 0.3, ky - kh * 0.7, kh * 0.1, kh * 0.35, kh * 0.05); x.fill(); x.fillRect(kx - kh * 0.3, ky - kh * 0.4, kh * 0.3, kh * 0.08); roundRect(x, kx + kh * 0.2, ky - kh * 0.8, kh * 0.1, kh * 0.4, kh * 0.05); x.fill(); x.fillRect(kx, ky - kh * 0.48, kh * 0.3, kh * 0.08);
  } else if (scene === 'village') {
    ridge(x, W, H, horizon + H * 0.04, H * 0.1, N, 31, mid, 0.6);
    for (let k = 0; k < 6; k++) { const hx = W * (0.08 + k * 0.16 + r() * 0.05), hy = horizon + H * (0.05 + r() * 0.04), hw = W * (0.07 + r() * 0.04); x.fillStyle = dark; x.fillRect(hx, hy - hw * 0.6, hw, hw * 0.6 + 4); x.beginPath(); x.moveTo(hx - hw * 0.12, hy - hw * 0.6); x.lineTo(hx + hw / 2, hy - hw * 1.1); x.lineTo(hx + hw * 1.12, hy - hw * 0.6); x.fill(); x.fillStyle = P.accent; x.fillRect(hx + hw * 0.3, hy - hw * 0.4, hw * 0.16, hw * 0.16); }
  }
  // Wald / Vordergrund
  const treeCount = scene === 'forest' ? 34 : scene === 'mountain' ? 14 : 8;
  for (let k = 0; k < treeCount; k++) { const tx = r() * W, depth = r(); const ty = horizon + H * (0.03 + depth * 0.14), th = H * (0.08 + depth * 0.22) * (scene === 'forest' ? 1.4 : 1); const col = mixC(P.sky[2], P.hill, 0.55 + depth * 0.45); (genre === 'kids' || genre === 'comedy' || scene === 'village') && r() < 0.6 ? deciduous(x, tx, ty, th, col, r) : pine(x, tx, ty, th, col); }
  ridge(x, W, H, H * 0.9, H * 0.08, N, 50, P.hill, 0.7);
  // Silhouette einer Figur (die Hauptperson)
  const fx = W * (0.35 + r() * 0.3), fy = H * 0.9 - H * 0.01, fh = H * 0.12; x.fillStyle = P.hill;
  x.beginPath(); x.arc(fx, fy - fh * 0.9, fh * 0.1, 0, 7); x.fill(); x.beginPath(); x.moveTo(fx - fh * 0.14, fy - fh * 0.75); x.lineTo(fx + fh * 0.14, fy - fh * 0.75); x.lineTo(fx + fh * 0.2, fy - fh * 0.1); x.lineTo(fx + fh * 0.08, fy + 4); x.lineTo(fx - fh * 0.08, fy + 4); x.lineTo(fx - fh * 0.2, fy - fh * 0.1); x.fill();
  // Atmosphärische Partikel
  const pk = { horror: 'bats', romance: 'hearts', erotic: 'petals', fantasy: 'fireflies', fairy: 'fireflies', scifi: 'sparks', crime: 'rain', thriller: 'rain', mystery: 'fog', kids: 'bubbles', comedy: 'confetti', poetic: 'petals' }[genre] || 'dust';
  for (let k = 0; k < 70; k++) {
    const px = r() * W, py = r() * H, s = 2 + r() * 5; x.globalAlpha = 0.3 + r() * 0.6;
    switch (pk) {
      case 'bats': if (k < 9) { x.fillStyle = '#000'; x.beginPath(); const bs = 8 + r() * 10, bxp = px, byp = py * 0.5; x.moveTo(bxp, byp); x.quadraticCurveTo(bxp - bs, byp - bs * 0.8, bxp - bs * 2, byp); x.quadraticCurveTo(bxp - bs, byp - bs * 0.2, bxp, byp + bs * 0.3); x.quadraticCurveTo(bxp + bs, byp - bs * 0.2, bxp + bs * 2, byp); x.quadraticCurveTo(bxp + bs, byp - bs * 0.8, bxp, byp); x.fill(); } break;
      case 'hearts': x.fillStyle = P.accent; x.save(); x.translate(px, py); x.scale(s / 6, s / 6); x.beginPath(); x.moveTo(0, 3); x.bezierCurveTo(-6, -2, -3, -7, 0, -3); x.bezierCurveTo(3, -7, 6, -2, 0, 3); x.fill(); x.restore(); break;
      case 'petals': x.fillStyle = P.accent; x.beginPath(); x.ellipse(px, py, s, s * 0.45, r() * 3, 0, 7); x.fill(); break;
      case 'fireflies': case 'sparks': { if (k > 45) break; const rr = s * 1.3 * W / 900; const fg = x.createRadialGradient(px, py, 0, px, py, rr); fg.addColorStop(0, '#fffbe6'); fg.addColorStop(0.25, P.accent); fg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = fg; x.fillRect(px - rr, py - rr, rr * 2, rr * 2); break; }
      case 'rain': x.strokeStyle = P.fog + '0.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(px - 4, py + 18); x.stroke(); break;
      case 'bubbles': x.strokeStyle = '#fff'; x.lineWidth = 1.2; x.beginPath(); x.arc(px, py, s * 1.5, 0, 7); x.stroke(); break;
      case 'confetti': x.fillStyle = ['#ff5d8f', '#ffd23f', '#3ec1d3', '#8ac926'][k % 4]; x.save(); x.translate(px, py); x.rotate(r() * 3); x.fillRect(-s / 2, -s / 4, s, s / 2); x.restore(); break;
      default: x.fillStyle = P.light; x.beginPath(); x.arc(px, py, s * 0.3, 0, 7); x.fill();
    }
  }
  x.globalAlpha = 1;
  // Bodennebel
  const fgx = x.createLinearGradient(0, horizon - H * 0.05, 0, horizon + H * 0.2); fgx.addColorStop(0, P.fog + '0)'); fgx.addColorStop(0.5, P.fog + (genre === 'horror' || genre === 'mystery' ? '0.35)' : '0.15)')); fgx.addColorStop(1, P.fog + '0)'); x.fillStyle = fgx; x.fillRect(0, horizon - H * 0.05, W, H * 0.25);
  // Lichtstimmung / Vignette / Korn
  const vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = vg; x.fillRect(0, 0, W, H);
  x.globalAlpha = 0.07; x.globalCompositeOperation = 'overlay'; x.drawImage(texture('paper', 256, 256, seed), 0, 0, W, H); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
}

export function illustration({ genre, seed, text, frame = 'baroque', tone = 'gold', w = 900, h = 640 }) {
  const c = canvas(w, h); const x = c.getContext('2d');
  const inset = frame === 'none' ? 0 : Math.min(w, h) * (frame === 'polaroid' ? 0.05 : frame === 'minimal' ? 0.06 : 0.07);
  const inner = canvas(w - inset * 2, h - inset * 2 - (frame === 'polaroid' ? inset * 2.5 : 0));
  drawScene(inner.getContext('2d'), inner.width, inner.height, { genre, seed, text });
  if (frame !== 'none') { x.fillStyle = '#111'; x.fillRect(0, 0, w, h); }
  x.drawImage(inner, inset, inset); const iw = inner.width, ih = inner.height; free(inner);
  // Passepartout-Schatten
  if (frame !== 'none') { x.save(); x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 6; x.shadowColor = '#000'; x.shadowBlur = 14; x.strokeRect(inset - 3, inset - 3, iw + 6, ih + 6); x.restore(); }
  drawFrame(x, w, h, frame, tone); return c;
}

/* ===================== TYPOGRAFIE / COVER ===================== */
export function wrap(x, text, maxW) { const words = String(text).split(/\s+/); const lines = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; }
function foilText(x, text, cx, cy, font, tone = 'gold', size = 80) {
  x.save(); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(0,0,0,.65)'; x.fillText(text, cx + size * 0.03, cy + size * 0.04);
  x.fillStyle = 'rgba(255,255,255,.25)'; x.fillText(text, cx - size * 0.015, cy - size * 0.02);
  x.fillStyle = tone === 'plain' ? '#fff' : goldGrad(x, cx - size * 2, cy - size, cx + size * 2, cy + size, tone); x.fillText(text, cx, cy); x.restore();
}
// Text so setzen, dass er garantiert in maxW × maxLines passt (verkleinert, trennt notfalls lange Wörter)
export function fitText(x, text, maxW, maxLines, size, minSize, fontFn) {
  text = String(text || '').trim(); if (!text) return { size, lines: [] };
  const split = (sz) => { x.font = fontFn(sz); const out = [];
    for (const w of text.split(/\s+/)) { if (x.measureText(w).width <= maxW) { out.push(w); continue; }
      let cur = ''; for (const ch of w) { if (x.measureText(cur + ch + '-').width > maxW && cur) { out.push(cur + '-'); cur = ch; } else cur += ch; } if (cur) out.push(cur); }
    const lines = []; let cur = ''; for (const w of out) { const t = cur ? cur + (cur.endsWith('-') ? '' : ' ') + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; };
  let sz = size, lines = split(sz);
  while ((lines.length > maxLines || lines.some((l) => x.measureText(l).width > maxW)) && sz > minSize) { sz = Math.max(minSize, sz * 0.93); lines = split(sz); }
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + ' …'; }
  x.font = fontFn(sz); return { size: sz, lines };
}

export function cover({ title, subtitle = '', author, genre, seed, text = '', bg = 'leatherNv', frame = 'deco', font = 'Cinzel', tone = 'gold', w = 1200, h = 1800 }) {
  const c = canvas(w, h); const x = c.getContext('2d'); const k = w / 1200;
  x.fillStyle = x.createPattern(texture(bg, 512, 512, seed), 'repeat'); x.fillRect(0, 0, w, h);
  const sh = x.createRadialGradient(w / 2, h * 0.45, w * 0.2, w / 2, h / 2, h * 0.75); sh.addColorStop(0, 'rgba(255,255,255,.06)'); sh.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = sh; x.fillRect(0, 0, w, h);
  const m = w * 0.05; const inner = w - 2 * m; const tw = inner * 0.86; // nutzbare Textbreite innerhalb der Zierlinien
  const iw = w * 0.74, ih = Math.min(h * 0.46, iw * 0.95), ix = (w - iw) / 2, iy = h * 0.3;
  x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 40 * k; x.shadowOffsetY = 18 * k; x.drawImage(illustration({ genre, seed, text, frame, tone, w: Math.round(iw), h: Math.round(ih) }), ix, iy); x.restore();
  x.strokeStyle = goldGrad(x, 0, 0, w, 0, tone); x.lineWidth = Math.max(1.5, 3 * k); x.strokeRect(m, m, w - 2 * m, h - 2 * m); x.lineWidth = Math.max(1, k); x.strokeRect(m * 1.3, m * 1.3, w - 2.6 * m, h - 2.6 * m);
  // Titelblock zwischen oberer Zierlinie und Bildfenster
  const subH = subtitle ? 46 * k : 0; const top = m * 1.3 + 26 * k, bottom = iy - 22 * k - subH; const areaH = bottom - top;
  let T = fitText(x, title, tw, 3, 120 * k, 22 * k, (z) => `700 ${z}px "${font}"`);
  while (T.lines.length * T.size * 1.12 > areaH && T.size > 18 * k) T = fitText(x, title, tw, 3, T.size * 0.92, 16 * k, (z) => `700 ${z}px "${font}"`);
  const lh = T.size * 1.12; const ty0 = top + (areaH - T.lines.length * lh) / 2 + lh / 2;
  T.lines.forEach((l, i) => foilText(x, l, w / 2, ty0 + i * lh, `700 ${T.size}px "${font}"`, tone, T.size));
  if (subtitle) { const S = fitText(x, subtitle, tw, 1, 40 * k, 14 * k, (z) => `italic 400 ${z}px "Cormorant Garamond"`); x.fillStyle = 'rgba(255,240,210,.9)'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(S.lines[0], w / 2, iy - 26 * k); }
  // Ornament & Autor im unteren Feld
  const by = iy + ih; const free = h - 1.3 * m - by; const oy = by + free * 0.28;
  x.strokeStyle = goldGrad(x, w * 0.3, 0, w * 0.7, 0, tone); x.lineWidth = Math.max(1, 2 * k); x.beginPath(); x.moveTo(w * 0.28, oy); x.lineTo(w * 0.45, oy); x.moveTo(w * 0.55, oy); x.lineTo(w * 0.72, oy); x.stroke();
  x.save(); x.translate(w / 2, oy); x.rotate(Math.PI / 4); x.fillStyle = x.strokeStyle; x.fillRect(-9 * k, -9 * k, 18 * k, 18 * k); x.restore();
  const A = fitText(x, author || 'Unbekannt', tw, 1, 58 * k, 12 * k, (z) => `400 ${z}px "${font}"`); foilText(x, A.lines[0], w / 2, by + free * 0.55, `400 ${A.size}px "${font}"`, tone, A.size);
  if ('letterSpacing' in x) x.letterSpacing = Math.round(5 * k) + 'px'; const F = fitText(x, 'MB YOU · DEINE GESCHICHTE', tw, 1, 24 * k, 8 * k, (z) => `400 ${z}px "Cinzel"`); x.fillStyle = 'rgba(255,235,190,.7)'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(F.lines[0], w / 2, by + free * 0.82); if ('letterSpacing' in x) x.letterSpacing = '0px';
  return c;
}
export function backCover({ title, blurb, author, vita, date, genre, seed, bg = 'leatherNv', font = 'Cinzel', bodyFont = 'Cormorant Garamond', tone = 'gold', photo = null, w = 1200, h = 1800 }) {
  const c = canvas(w, h); const x = c.getContext('2d'); const k = w / 1200; const m = w * 0.05; const tw = (w - 2 * m) * 0.86;
  x.fillStyle = x.createPattern(texture(bg, 512, 512, seed), 'repeat'); x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, w, h);
  x.strokeStyle = goldGrad(x, 0, 0, w, 0, tone); x.lineWidth = Math.max(1.5, 3 * k); x.strokeRect(m, m, w - 2 * m, h - 2 * m);
  const T = fitText(x, title, tw, 2, 64 * k, 14 * k, (z) => `700 ${z}px "${font}"`);
  T.lines.forEach((l, i) => foilText(x, l, w / 2, h * 0.085 + (i - (T.lines.length - 1) / 2) * T.size * 1.1, `700 ${T.size}px "${font}"`, tone, T.size));
  // Klappentext auf Pergamentkarte
  const px = w * 0.11, py = h * 0.155, pw = w * 0.78, ph = h * 0.43;
  x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 30 * k; x.fillStyle = x.createPattern(texture('parchment', 512, 512, seed), 'repeat'); roundRect(x, px, py, pw, ph, 14 * k); x.fill(); x.restore();
  x.save(); x.translate(px, py); drawFrame(x, pw, ph, 'minimal', tone); x.restore();
  const bw = pw * 0.8; const paras = String(blurb || '').split(/\n+/).filter(Boolean); let fs = 40 * k, L = [];
  const lay = (z) => { x.font = `italic 400 ${z}px "${bodyFont}"`; const out = []; paras.forEach((p, i) => { out.push(...fitText(x, p, bw, 99, z, z, (q) => `italic 400 ${q}px "${bodyFont}"`).lines); if (i < paras.length - 1) out.push(''); }); return out; };
  L = lay(fs); while (L.length * fs * 1.35 > ph * 0.84 && fs > 12 * k) { fs *= 0.94; L = lay(fs); }
  x.font = `italic 400 ${fs}px "${bodyFont}"`; x.fillStyle = '#2b1d10'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const sy = py + ph / 2 - (L.length - 1) * fs * 0.675; L.forEach((l, i) => x.fillText(l, w / 2, sy + i * fs * 1.35));
  // Autor
  const ay = h * 0.63; const pr = 85 * k; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  if (photo) { x.save(); x.beginPath(); x.arc(w * 0.2, ay + pr + 5 * k, pr, 0, 7); x.clip(); x.drawImage(photo, w * 0.2 - pr, ay + 5 * k, pr * 2, pr * 2); x.restore(); x.strokeStyle = goldGrad(x, 0, 0, w, 0, tone); x.lineWidth = 4 * k; x.beginPath(); x.arc(w * 0.2, ay + pr + 5 * k, pr + 2 * k, 0, 7); x.stroke(); }
  const ax = photo ? w * 0.33 : w * 0.11; const aw = photo ? w * 0.56 : w * 0.78;
  const A = fitText(x, author || '', aw, 1, 40 * k, 12 * k, (z) => `700 ${z}px "${font}"`); x.fillStyle = goldGrad(x, ax, 0, ax + aw, 0, tone); x.fillText(A.lines[0] || '', ax, ay + 30 * k);
  let vs = 28 * k; let V = fitText(x, vita || '', aw, 99, vs, vs, (z) => `400 ${z}px "${bodyFont}"`); while (V.lines.length * vs * 1.3 > h * 0.22 && vs > 11 * k) { vs *= 0.93; V = fitText(x, vita || '', aw, 99, vs, vs, (z) => `400 ${z}px "${bodyFont}"`); }
  x.fillStyle = 'rgba(255,240,215,.92)'; x.font = `400 ${vs}px "${bodyFont}"`; V.lines.forEach((l, i) => x.fillText(l, ax, ay + 80 * k + i * vs * 1.3));
  x.textAlign = 'center'; x.fillStyle = 'rgba(255,235,190,.75)';
  const D = fitText(x, `${date || ''}  ·  Erstellt mit MB You – Deine Geschichte`, w - 2.6 * m, 1, 26 * k, 8 * k, (z) => `400 ${z}px "Cinzel"`); x.fillText(D.lines[0], w / 2, h * 0.92);
  const B = fitText(x, 'Bionik-Software · Michael Benter', w - 2.6 * m, 1, 22 * k, 8 * k, (z) => `400 ${z}px "Cinzel"`); x.fillText(B.lines[0], w / 2, h * 0.95);
  return c;
}
