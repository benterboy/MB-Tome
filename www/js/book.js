import { later } from './uhr.js';
// Buchsatz: Layout (Umbruch, Seitenzuordnung jedes Absatzes) getrennt vom Zeichnen einzelner Seiten.
// Wird für das Blätter-Buch auf dem Bildschirm, den PDF-Export und den MB-You-Player genutzt.
import { canvas, texture, cover, backCover, illustration, fitText, free, TEXTURES } from './art.js';

const measure = canvas(10, 10).getContext('2d');

function wrapLine(x, text, w) {
  const words = text.split(' '); let cur = '';
  for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (x.measureText(t).width > w && cur) return cur; cur = t; }
  return cur;
}

/** o: { w, h, fs, lh, margin, paper, ink, accent, font, head, covers, frontMatter, extras } */
export function layoutBook(story, o) {
  const W = o.w, H = o.h, M = o.margin || Math.round(W * 0.11), fs = o.fs || Math.round(W / 36), lh = fs * (o.lh || 1.5);
  const CW = W - 2 * M; const top = M * 0.9, bottom = H - M * 0.9 - fs * 1.6;
  const font = o.font || 'EB Garamond', head = o.head || 'Cinzel';
  const pages = []; const paraPage = {}; const chapterPage = []; const segs = {};
  let page = null, y = 0;
  const newPage = () => { page = { kind: 'text', items: [], num: 0 }; pages.push(page); y = top + fs; };
  const ensure = (need) => { if (!page || y + need > bottom) newPage(); };
  const body = (italic) => `${italic ? 'italic ' : ''}400 ${fs}px "${font}"`;
  const flow = (text, key, { indent = true, italic = false } = {}) => {
    measure.font = body(italic); let rest = String(text).replace(/\s+/g, ' ').trim(); let first = true;
    while (rest.length) {
      ensure(lh); const w = first && indent ? CW - fs * 1.4 : CW; let ln = wrapLine(measure, rest, w);
      if (measure.measureText(ln).width > w) { // einzelnes überlanges Wort trennen
        let cut = ''; for (const ch of ln) { if (measure.measureText(cut + ch + '-').width > w) break; cut += ch; }
        rest = rest.slice(cut.length); ln = cut + '-';
      } else rest = rest.slice(ln.length);
      rest = rest.trim();
      if (key && paraPage[key] === undefined) paraPage[key] = pages.length - 1;
      page.items.push({ t: 'line', x: M + (first && indent ? fs * 1.4 : 0), y, w, text: ln, last: !rest.length, font: body(italic), key });
      if (key) { const arr = segs[key] || (segs[key] = []); const pi = pages.length - 1; const seg = arr[arr.length - 1];
        if (seg && seg.page === pi) seg.text = seg.text.endsWith('-') ? seg.text.slice(0, -1) + ln : seg.text + ' ' + ln; else { if (seg && seg.text.endsWith('-')) seg.text = seg.text.slice(0, -1); arr.push({ page: pi, text: ln }); } }
      y += lh; first = false;
    }
    y += lh * 0.3;
  };
  const heading = (title, sub, key) => {
    newPage(); y = top + H * 0.12;
    if (sub) { page.items.push({ t: 'center', y, text: sub.toUpperCase(), font: `400 ${fs * 0.85}px "${head}"`, color: 'accent', key }); y += fs * 2; }
    const T = fitText(measure, title, CW, 3, fs * 1.75, fs * 0.9, (z) => `700 ${z}px "${head}"`);
    T.lines.forEach((l) => { page.items.push({ t: 'center', y, text: l, font: `700 ${T.size}px "${head}"`, key }); y += T.size * 1.25; });
    page.items.push({ t: 'orn', y: y + fs * 0.2, w: Math.min(CW * 0.5, fs * 9) }); y += fs * 3;
    if (key && paraPage[key] === undefined) paraPage[key] = pages.length - 1;
  };

  if (o.covers !== false) pages.push({ kind: 'cover' });
  if (o.frontMatter !== false) {
    pages.push({ kind: 'title' });
    if (story.summary && o.extras !== false) { heading('Inhaltsangabe'); story.summary.split(/\n+/).forEach((p) => flow(p, null, { indent: false })); }
    heading('Inhalt');
    story.chapters.forEach((ch, i) => { ensure(lh); const F = fitText(measure, `${i + 1}.  ${ch.title}`, CW, 1, fs, fs * 0.6, (z) => `400 ${z}px "${font}"`); page.items.push({ t: 'line', x: M, y, w: CW, text: F.lines[0], last: true, font: `400 ${F.size}px "${font}"` }); y += lh; });
  }
  story.chapters.forEach((ch, ci) => {
    heading(ch.title, `Kapitel ${ci + 1}`, `h:${ci}`); chapterPage[ci] = pages.length - 1;
    ch.paras.forEach((p, pi) => {
      const key = `${ci}:${pi}`;
      if (p.img) { const ih = CW * 0.71; ensure(ih + lh * 2); paraPage[key] = pages.length - 1; page.items.push({ t: 'img', x: M, y: y - fs * 0.6, w: CW, h: ih, ci, pi }); y += ih + lh * 0.6; }
      flow(p.text, key, { indent: pi > 0 });
    });
  });
  if (o.extras !== false && (story.author?.vita || story.author?.name)) pages.push({ kind: 'author' });
  if (o.covers !== false) pages.push({ kind: 'back' });
  let n = 0; pages.forEach((p) => { if (p.kind === 'text') p.num = ++n + 2; });
  return { pages, paraPage, chapterPage, segs, W, H, M, fs, lh, font, head };
}

function ornament(x, cx, cy, w, color, k) {
  x.save(); x.strokeStyle = color; x.fillStyle = color; x.lineWidth = Math.max(1, 1.6 * k);
  x.beginPath(); x.moveTo(cx - w / 2, cy); x.lineTo(cx - 14 * k, cy); x.moveTo(cx + 14 * k, cy); x.lineTo(cx + w / 2, cy); x.stroke();
  x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillRect(-6 * k, -6 * k, 12 * k, 12 * k); x.restore();
  x.beginPath(); x.arc(cx - w / 2, cy, 3 * k, 0, 7); x.arc(cx + w / 2, cy, 3 * k, 0, 7); x.fillStyle = color; x.fill();
}
function paperBase(x, L, o, seed) {
  const tex = o.paper || 'ivory'; x.fillStyle = x.createPattern(texture(tex, 512, 512, seed), 'repeat'); x.fillRect(0, 0, L.W, L.H);
  const g = x.createLinearGradient(0, 0, L.W * 0.07, 0); g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, L.W * 0.07, L.H);
  const g2 = x.createLinearGradient(L.W, 0, L.W * 0.97, 0); g2.addColorStop(0, 'rgba(0,0,0,.08)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.fillRect(L.W * 0.97, 0, L.W * 0.03, L.H);
}

/** Zeichnet Seite i. highlight = Absatzschlüssel "ci:pi" (beim Vorlesen). */
export function drawPage(L, i, story, o, photo, highlight) {
  const pg = L.pages[i]; const c = canvas(L.W, L.H); const x = c.getContext('2d'); const k = L.W / 1050;
  const ink = o.ink || '#231a10', accent = o.accent || '#8a6418', seed = story.seed; const tone = o.tone || 'gold';
  const covOpts = { title: story.title, subtitle: story.subtitle, author: story.author?.name, genre: story.genres[0], seed: story.seed + (story.cover?.reseed || ''), text: (story.hero?.place || '') + ' ' + (story.hero?.keywords || ''), bg: story.cover?.bg || 'leatherNv', frame: story.cover?.frame || 'deco', font: story.cover?.font || L.head, tone, w: L.W, h: L.H };
  if (pg.kind === 'cover') { const k0 = cover(covOpts); x.drawImage(k0, 0, 0); free(k0); return c; }
  if (pg.kind === 'back') { const k0 = backCover({ ...covOpts, seed: story.seed, blurb: story.blurb || '', vita: story.author?.vita, date: story.author?.date, bodyFont: L.font, photo }); x.drawImage(k0, 0, 0); free(k0); return c; }
  paperBase(x, L, o, seed); x.textBaseline = 'alphabetic';
  const CW = L.W - 2 * L.M;
  if (pg.kind === 'title') { // Titelei: Blöcke werden untereinander gesetzt – nichts kann sich überschneiden
    x.textAlign = 'center'; const T = fitText(x, story.title, CW, 4, L.fs * 2.3, L.fs, (z) => `700 ${z}px "${L.head}"`);
    const S = story.subtitle ? fitText(x, story.subtitle, CW, 2, L.fs * 1.1, L.fs * 0.6, (z) => `italic 400 ${z}px "${L.font}"`) : { lines: [], size: 0 };
    const A = fitText(x, story.author?.name || '', CW, 2, L.fs * 1.25, L.fs * 0.6, (z) => `400 ${z}px "${L.head}"`);
    const gap = L.fs * 1.6; const hT = T.lines.length * T.size * 1.15, hS = S.lines.length * S.size * 1.35, hA = A.lines.length * A.size * 1.3;
    const total = hT + gap + L.fs * 0.5 + (hS ? gap * 0.7 + hS : 0) + gap * 1.4 + hA; let y = Math.max(L.M * 1.2, (L.H * 0.82 - total) / 2);
    x.fillStyle = ink; x.textBaseline = 'top'; x.font = `700 ${T.size}px "${L.head}"`; T.lines.forEach((l) => { x.fillText(l, L.W / 2, y); y += T.size * 1.15; });
    y += gap * 0.6; ornament(x, L.W / 2, y, CW * 0.45, accent, k); y += gap * 0.9;
    if (hS) { x.fillStyle = ink; x.font = `italic 400 ${S.size}px "${L.font}"`; S.lines.forEach((l) => { x.fillText(l, L.W / 2, y); y += S.size * 1.35; }); y += gap * 0.9; } else y += gap * 0.4;
    x.fillStyle = ink; x.font = `400 ${A.size}px "${L.head}"`; A.lines.forEach((l) => { x.fillText(l, L.W / 2, y); y += A.size * 1.3; });
    x.textBaseline = 'alphabetic'; const F = fitText(x, 'MB YOU · DEINE GESCHICHTE', CW, 1, L.fs * 0.75, L.fs * 0.4, (z) => `400 ${z}px "${L.head}"`); x.fillStyle = accent; x.fillText(F.lines[0], L.W / 2, L.H - L.M * 0.8);
    return c;
  }
  if (pg.kind === 'author') {
    x.textAlign = 'center'; x.fillStyle = accent; const H1 = fitText(x, 'ÜBER DIE AUTORIN / DEN AUTOR', CW, 1, L.fs, L.fs * 0.5, (z) => `400 ${z}px "${L.head}"`); x.fillText(H1.lines[0], L.W / 2, L.M + L.fs * 3);
    let yy = L.M + L.fs * 5; const r = Math.min(L.W * 0.14, 140 * k);
    if (photo) { x.save(); x.beginPath(); x.arc(L.W / 2, yy + r, r, 0, 7); x.clip(); x.drawImage(photo, L.W / 2 - r, yy, r * 2, r * 2); x.restore(); x.strokeStyle = accent; x.lineWidth = 4 * k; x.beginPath(); x.arc(L.W / 2, yy + r, r + 2, 0, 7); x.stroke(); yy += r * 2 + L.fs * 2.4; }
    x.fillStyle = ink; const N = fitText(x, story.author?.name || '', CW, 1, L.fs * 1.5, L.fs * 0.6, (z) => `700 ${z}px "${L.head}"`); x.fillText(N.lines[0] || '', L.W / 2, yy); ornament(x, L.W / 2, yy + L.fs * 1.2, CW * 0.35, accent, k);
    x.fillStyle = ink; const V = fitText(x, story.author?.vita || '', CW, 99, L.fs, L.fs, (z) => `400 ${z}px "${L.font}"`); V.lines.forEach((l, j) => x.fillText(l, L.W / 2, yy + L.fs * 3.4 + j * L.lh));
    x.font = `italic 400 ${L.fs * 0.85}px "${L.font}"`; x.fillStyle = accent; x.fillText(story.author?.date || '', L.W / 2, L.H - L.M);
    return c;
  }
  for (const it of pg.items) {
    if (highlight && it.key === highlight && it.t === 'line') { x.fillStyle = 'rgba(201,166,84,.24)'; x.fillRect(L.M - L.fs * 0.4, it.y - L.fs * 1.05, CW + L.fs * 0.8, L.lh); x.fillStyle = accent; x.fillRect(L.M - L.fs * 0.75, it.y - L.fs * 1.05, Math.max(2, 3 * k), L.lh); }
    if (it.t === 'line') { x.font = it.font; x.fillStyle = ink; x.textAlign = 'left'; justify(x, it.text, it.x, it.y, it.w, it.last); }
    else if (it.t === 'center') { x.font = it.font; x.fillStyle = it.color === 'accent' ? accent : ink; x.textAlign = 'center'; x.fillText(it.text, L.W / 2, it.y); }
    else if (it.t === 'orn') ornament(x, L.W / 2, it.y, it.w, accent, k);
    else if (it.t === 'img') { const p = story.chapters[it.ci].paras[it.pi]; if (p?.img) { x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 16 * k; x.shadowOffsetY = 6 * k; const im = illustration({ genre: p.img.genre, seed: p.img.seed, text: p.text, frame: p.img.frame, tone: p.img.tone || tone, w: 900, h: 640 }); x.drawImage(im, it.x, it.y, it.w, it.h); free(im); x.restore(); } }
  }
  x.font = `400 ${L.fs * 0.75}px "${L.font}"`; x.fillStyle = accent; x.textAlign = 'center'; x.fillText(String(pg.num), L.W / 2, L.H - L.M * 0.55);
  return c;
}
function justify(x, line, X, Y, width, last) {
  const words = line.split(' '); if (last || words.length < 2) { x.fillText(line, X, Y); return; }
  const total = words.reduce((a, w) => a + x.measureText(w).width, 0); const gap = (width - total) / (words.length - 1);
  if (gap > x.measureText('    ').width * 1.6) { x.fillText(line, X, Y); return; }
  let px = X; for (const w of words) { x.fillText(w, px, Y); px += x.measureText(w).width + gap; }
}

/* ---------- Druck-Layout (A5) ---------- */
export const PRINT = { w: 1050, h: 1488 };
export function printOpts(story) { const D = story.design || {}; return { w: PRINT.w, h: PRINT.h, fs: 29, lh: 1.5, paper: TEXTURES[D.pageBg]?.light ? D.pageBg : 'ivory', ink: '#231a10', accent: '#8a6418', font: D.font || 'EB Garamond', head: D.headFont || 'Cinzel', tone: D.tone }; }
export function renderBook(story, design, photo) { const o = printOpts(story); const L = layoutBook(story, o); return L.pages.map((_, i) => drawPage(L, i, story, o, photo)); }

export async function exportPDF(story, design, photo, onProgress) {
  const o = printOpts(story); const L = layoutBook(story, o); const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: [148, 210], compress: true });
  for (let i = 0; i < L.pages.length; i++) { if (i) doc.addPage([148, 210]); const c = drawPage(L, i, story, o, photo); doc.addImage(c.toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, 148, 210); free(c); onProgress && onProgress((i + 1) / L.pages.length); await later(0); }
  doc.setProperties({ title: story.title, author: story.author?.name || '', creator: 'MB You – Deine Geschichte (Bionik-Software, Michael Benter)' });
  return { base64: doc.output('datauristring').split(',')[1], pages: L.pages.length };
}
export const fileName = (story, ext) => (story.title || 'Geschichte').replace(/[^\wäöüÄÖÜß\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60) + '.' + ext;

export async function saveFile(name, base64, mime) {
  const Cap = window.Capacitor; const plugin = (n) => (typeof Cap?.registerPlugin === 'function' ? Cap.registerPlugin(n) : Cap?.Plugins?.[n]);
  if (Cap?.isNativePlatform?.()) {
    const FS = plugin('Filesystem'); const Share = plugin('Share');
    const r = await FS.writeFile({ path: name, data: base64, directory: 'CACHE' });
    try { await FS.writeFile({ path: 'MB You/' + name, data: base64, directory: 'DOCUMENTS', recursive: true }); } catch (e) {}
    await Share.share({ title: name, url: r.uri, dialogTitle: 'Teilen oder speichern' }).catch(() => {});
  } else {
    const bin = atob(base64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
}
export function b64FromBytes(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
