// Buchsatz: rendert die Geschichte als gestaltete Buchseiten (Cover, Titelei, Inhaltsangabe, Kapitel, Vita, Rückseite) und exportiert als PDF.
import { canvas, texture, cover, backCover, illustration, wrap, drawFrame, TEXTURES } from './art.js';

const PW = 1050, PH = 1488, M = 120;

function pageBase(design, seed) {
  const c = canvas(PW, PH); const x = c.getContext('2d');
  const tex = TEXTURES[design.pageBg]?.light ? design.pageBg : 'ivory';
  x.fillStyle = x.createPattern(texture(tex, 512, 512, seed), 'repeat'); x.fillRect(0, 0, PW, PH);
  const g = x.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, 'rgba(0,0,0,.10)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 60, PH);
  return { c, x };
}
function ornament(x, cx, cy, w, color) {
  x.save(); x.strokeStyle = color; x.fillStyle = color; x.lineWidth = 1.6;
  x.beginPath(); x.moveTo(cx - w / 2, cy); x.lineTo(cx - 14, cy); x.moveTo(cx + 14, cy); x.lineTo(cx + w / 2, cy); x.stroke();
  x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillRect(-6, -6, 12, 12); x.restore();
  x.beginPath(); x.arc(cx - w / 2, cy, 3, 0, 7); x.arc(cx + w / 2, cy, 3, 0, 7); x.fill();
}
function footer(x, n, design) { x.font = `400 22px "${design.font}"`; x.fillStyle = '#6b5a40'; x.textAlign = 'center'; x.fillText(String(n), PW / 2, PH - 60); x.textAlign = 'left'; }

function justify(x, line, X, Y, width, last) {
  const words = line.split(' '); if (last || words.length < 2) { x.fillText(line, X, Y); return; }
  const total = words.reduce((a, w) => a + x.measureText(w).width, 0); const gap = (width - total) / (words.length - 1);
  if (gap > 40) { x.fillText(line, X, Y); return; }
  let px = X; for (const w of words) { x.fillText(w, px, Y); px += x.measureText(w).width + gap; }
}

export function renderBook(story, design, photo) {
  const pages = []; const seed = story.seed; const ink = '#231a10'; const accent = '#8a6418';
  const font = design.font || 'EB Garamond'; const head = design.headFont || 'Cinzel'; const fs = 29, lh = fs * 1.5; const CW = PW - 2 * M;
  const tone = design.tone || 'gold';
  pages.push(cover({ title: story.title, subtitle: story.subtitle, author: story.author?.name, genre: story.genres[0], seed, text: story.hero.place + ' ' + story.hero.keywords, bg: story.cover?.bg || 'leatherNv', frame: story.cover?.frame || 'deco', font: story.cover?.font || head, tone, w: PW, h: PH }));
  // Titelseite
  { const { c, x } = pageBase(design, seed); x.textAlign = 'center'; x.fillStyle = ink; let s = 64; x.font = `700 ${s}px "${head}"`; let ls = wrap(x, story.title, CW); while (ls.length > 3 && s > 34) { s -= 4; x.font = `700 ${s}px "${head}"`; ls = wrap(x, story.title, CW); }
    ls.forEach((l, i) => x.fillText(l, PW / 2, PH * 0.32 + i * s * 1.15)); if (story.subtitle) { x.font = `italic 400 34px "${font}"`; x.fillText(story.subtitle, PW / 2, PH * 0.32 + ls.length * s * 1.15 + 20); }
    ornament(x, PW / 2, PH * 0.5, 300, accent); x.font = `400 36px "${head}"`; x.fillText(story.author?.name || '', PW / 2, PH * 0.58);
    x.font = `400 22px "${head}"`; x.fillStyle = '#6b5a40'; x.fillText('MB YOU · DEINE GESCHICHTE', PW / 2, PH * 0.9); pages.push(c); }

  let page = null, y = 0, num = 3;
  const newPage = () => { if (page) { footer(page.x, num++, design); pages.push(page.c); } page = pageBase(design, seed); y = M + 20; page.x.fillStyle = ink; };
  const flow = (text, { indent = true, italic = false, size = fs, center = false } = {}) => {
    const x = () => page.x; x().font = `${italic ? 'italic ' : ''}400 ${size}px "${font}"`;
    text.split('\n').forEach((para, pi) => {
      let first = true; let rest = para.replace(/\s+/g, ' ').trim();
      while (rest.length) {
        if (y + lh > PH - M - 40) { newPage(); x().font = `${italic ? 'italic ' : ''}400 ${size}px "${font}"`; }
        const w = first && indent ? CW - 40 : CW; const ln = wrap(x(), rest, w)[0]; rest = rest.slice(ln.length).trim();
        x().fillStyle = ink; x().textAlign = center ? 'center' : 'left';
        if (center) x().fillText(ln, PW / 2, y); else justify(x(), ln, M + (first && indent ? 40 : 0), y, w, !rest.length);
        y += lh * (size / fs); first = false;
      }
      x().textAlign = 'left'; y += lh * 0.35;
    });
  };
  const heading = (t, sub) => { newPage(); y = M + 160; page.x.textAlign = 'center'; page.x.fillStyle = accent; page.x.font = `400 26px "${head}"`; if (sub) { page.x.fillText(sub.toUpperCase(), PW / 2, y); y += 60; }
    page.x.fillStyle = ink; let s = 52; page.x.font = `700 ${s}px "${head}"`; const ls = wrap(page.x, t, CW); ls.forEach((l) => { page.x.fillText(l, PW / 2, y); y += s * 1.2; }); ornament(page.x, PW / 2, y + 10, 260, accent); y += 90; page.x.textAlign = 'left'; };

  if (story.summary) { heading('Inhaltsangabe'); flow(story.summary, { indent: false }); }
  heading('Inhalt'); page.x.font = `400 ${fs}px "${font}"`;
  story.chapters.forEach((ch, i) => { if (y > PH - M - 60) newPage(); page.x.fillStyle = ink; page.x.fillText(`${i + 1}.  ${ch.title}`, M, y); y += lh; });
  story.chapters.forEach((ch, i) => {
    heading(ch.title, `Kapitel ${i + 1}`);
    ch.paras.forEach((p, pi) => {
      if (p.img) { const ih = CW * 0.71; if (y + ih > PH - M - 40) newPage(); page.x.drawImage(illustration({ genre: p.img.genre, seed: p.img.seed, text: p.text, frame: p.img.frame, tone: p.img.tone || tone, w: 900, h: 640 }), M, y, CW, ih); y += ih + 30; }
      flow(p.text, { indent: pi > 0 });
    });
  });
  if (page) { footer(page.x, num++, design); pages.push(page.c); page = null; }
  // Über die Autorin / den Autor
  if (story.author?.vita || story.author?.name) {
    const { c, x } = pageBase(design, seed); x.textAlign = 'center'; x.fillStyle = accent; x.font = `400 28px "${head}"`; x.fillText('ÜBER DIE AUTORIN / DEN AUTOR', PW / 2, M + 120);
    let yy = M + 180; if (photo) { x.save(); x.beginPath(); x.arc(PW / 2, yy + 140, 140, 0, 7); x.clip(); x.drawImage(photo, PW / 2 - 140, yy, 280, 280); x.restore(); x.strokeStyle = accent; x.lineWidth = 4; x.beginPath(); x.arc(PW / 2, yy + 140, 142, 0, 7); x.stroke(); yy += 330; }
    x.fillStyle = ink; x.font = `700 44px "${head}"`; x.fillText(story.author.name || '', PW / 2, yy + 20); ornament(x, PW / 2, yy + 60, 220, accent);
    x.font = `400 ${fs}px "${font}"`; wrap(x, story.author.vita || '', CW).forEach((l, i) => x.fillText(l, PW / 2, yy + 130 + i * lh));
    x.font = `italic 400 24px "${font}"`; x.fillStyle = '#6b5a40'; x.fillText(story.author.date || '', PW / 2, PH - M - 40);
    pages.push(c);
  }
  pages.push(backCover({ title: story.title, blurb: story.blurb || '', author: story.author?.name, vita: story.author?.vita, date: story.author?.date, genre: story.genres[0], seed, bg: story.cover?.bg || 'leatherNv', font: story.cover?.font || head, bodyFont: font, tone, photo, w: PW, h: PH }));
  return pages;
}

export async function exportPDF(story, design, photo, onProgress) {
  const pages = renderBook(story, design, photo); const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: [148, 210], compress: true });
  for (let i = 0; i < pages.length; i++) { if (i) doc.addPage([148, 210]); doc.addImage(pages[i].toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, 148, 210); onProgress && onProgress((i + 1) / pages.length); await new Promise((r) => setTimeout(r, 0)); }
  doc.setProperties({ title: story.title, author: story.author?.name || '', creator: 'MB You – Deine Geschichte (Bionik-Software, Michael Benter)' });
  const name = (story.title || 'Geschichte').replace(/[^\wäöüÄÖÜß\- ]+/g, '').trim().replace(/\s+/g, '_') + '.pdf';
  await saveFile(name, doc.output('datauristring').split(',')[1], 'application/pdf', () => doc.save(name));
  return pages.length;
}

export async function saveFile(name, base64, mime, webFallback) {
  const Cap = window.Capacitor; const plugin = (n) => (typeof Cap?.registerPlugin === 'function' ? Cap.registerPlugin(n) : Cap?.Plugins?.[n]);
  if (Cap?.isNativePlatform?.()) {
    const FS = plugin('Filesystem'); const Share = plugin('Share');
    const r = await FS.writeFile({ path: name, data: base64, directory: 'CACHE' });
    try { await FS.writeFile({ path: 'MB You/' + name, data: base64, directory: 'DOCUMENTS', recursive: true }); } catch (e) {}
    await Share.share({ title: name, url: r.uri, dialogTitle: 'Teilen oder speichern' });
  } else if (webFallback) webFallback();
  else { const a = document.createElement('a'); a.href = `data:${mime};base64,${base64}`; a.download = name; a.click(); }
}
