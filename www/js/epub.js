// EPUB-3-Export (E-Book-Reader, Google Play Bücher, Apple Books …) mit eigenem, abhängigkeitsfreiem ZIP-Schreiber.
import { cover, backCover, illustration } from './art.js';

/* ---------- ZIP (Methode „stored“) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const enc = new TextEncoder();
export function zip(files) { // files: [{name, data: Uint8Array|string}]
  const parts = [], central = []; let off = 0; const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data; const name = enc.encode(f.name); const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)]; const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
}
export const jpegBytes = (c, q = 0.86) => { const b = atob(c.toDataURL('image/jpeg', q).split(',')[1]); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

/* ---------- EPUB ---------- */
const X = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const page = (title, body, cls = '') => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="de" lang="de"><head><meta charset="UTF-8"/><title>${X(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body class="${cls}">${body}</body></html>`;
const CSS = `body{font-family:Georgia,"Times New Roman",serif;line-height:1.55;margin:0 5%;color:#231a10}
h1,h2{font-family:Georgia,serif;text-align:center;font-weight:bold;page-break-before:always}
h1{font-size:1.9em;margin-top:30%}h2{font-size:1.5em;margin:2.2em 0 .3em}.kap{text-align:center;letter-spacing:.25em;font-size:.8em;color:#8a6418;margin-top:3em;text-transform:uppercase}
.orn{text-align:center;color:#8a6418;margin:.6em 0 1.6em}p{text-indent:1.3em;margin:0 0 .35em;text-align:justify}p.first{text-indent:0}p.first::first-letter{font-size:3em;float:left;line-height:.9;margin:.05em .08em 0 0;color:#8a6418}
.c{text-align:center;text-indent:0}.ill{text-align:center;margin:1em 0}.ill img{max-width:100%}.full{margin:0;padding:0;text-align:center}.full img{max-width:100%;max-height:100%}.vita{text-indent:0;text-align:center}.ph{width:35%;border-radius:50%}`;

export function buildEpub(story, photo) {
  const uid = 'urn:uuid:' + (crypto.randomUUID ? crypto.randomUUID() : story.id + '-' + Date.now());
  const files = [{ name: 'mimetype', data: 'application/epub+zip' }];
  files.push({ name: 'META-INF/container.xml', data: '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' });
  const manifest = [], spine = [], toc = []; const add = (id, href, type, props = '') => manifest.push(`<item id="${id}" href="${href}" media-type="${type}"${props ? ` properties="${props}"` : ''}/>`);
  const co = { title: story.title, subtitle: story.subtitle, author: story.author?.name, genre: story.genres[0], seed: story.seed + (story.cover?.reseed || ''), text: (story.hero?.place || '') + ' ' + (story.hero?.keywords || ''), bg: story.cover?.bg || 'leatherNv', frame: story.cover?.frame || 'deco', font: story.cover?.font || 'Cinzel', tone: story.design?.tone || 'gold' };
  files.push({ name: 'OEBPS/images/cover.jpg', data: jpegBytes(cover({ ...co, w: 1200, h: 1800 })) }); add('cover-img', 'images/cover.jpg', 'image/jpeg', 'cover-image');
  files.push({ name: 'OEBPS/cover.xhtml', data: page('Cover', '<div class="full"><img src="images/cover.jpg" alt="Cover"/></div>') }); add('cover', 'cover.xhtml', 'application/xhtml+xml'); spine.push('cover');
  files.push({ name: 'OEBPS/title.xhtml', data: page(story.title, `<h1>${X(story.title)}</h1>${story.subtitle ? `<p class="c"><i>${X(story.subtitle)}</i></p>` : ''}<p class="orn">— ◆ —</p><p class="c">${X(story.author?.name || '')}</p>`) }); add('title', 'title.xhtml', 'application/xhtml+xml'); spine.push('title');
  if (story.summary) { files.push({ name: 'OEBPS/summary.xhtml', data: page('Inhaltsangabe', `<h2>Inhaltsangabe</h2><p class="orn">◆</p>${story.summary.split(/\n+/).map((p) => `<p class="first" style="text-indent:0">${X(p)}</p>`).join('')}`) }); add('summary', 'summary.xhtml', 'application/xhtml+xml'); spine.push('summary'); toc.push(['summary.xhtml', 'Inhaltsangabe']); }
  story.chapters.forEach((ch, ci) => {
    const id = 'c' + String(ci + 1).padStart(2, '0'); let body = `<div class="kap">Kapitel ${ci + 1}</div><h2>${X(ch.title)}</h2><p class="orn">— ◆ —</p>`;
    ch.paras.forEach((p, pi) => {
      if (p.img) { const nm = `images/ill_${ci}_${pi}.jpg`; files.push({ name: 'OEBPS/' + nm, data: jpegBytes(illustration({ genre: p.img.genre, seed: p.img.seed, text: p.text, frame: p.img.frame, tone: p.img.tone || co.tone, w: 900, h: 640 }), 0.84) }); add(`i${ci}_${pi}`, nm, 'image/jpeg'); body += `<div class="ill"><img src="${nm}" alt="Illustration"/></div>`; }
      body += `<p${pi === 0 ? ' class="first"' : ''}>${X(p.text).replace(/\n/g, '<br/>')}</p>`;
    });
    files.push({ name: `OEBPS/${id}.xhtml`, data: page(ch.title, body) }); add(id, `${id}.xhtml`, 'application/xhtml+xml'); spine.push(id); toc.push([`${id}.xhtml`, `${ci + 1}. ${ch.title}`]);
  });
  if (story.author?.name || story.author?.vita) {
    let ph = ''; if (photo) { const c = document.createElement('canvas'); c.width = c.height = 400; c.getContext('2d').drawImage(photo, 0, 0, 400, 400); files.push({ name: 'OEBPS/images/author.jpg', data: jpegBytes(c) }); add('author-img', 'images/author.jpg', 'image/jpeg'); ph = '<p class="c"><img class="ph" src="images/author.jpg" alt=""/></p>'; }
    files.push({ name: 'OEBPS/author.xhtml', data: page('Über den Autor', `<h2>Über die Autorin / den Autor</h2>${ph}<p class="c"><b>${X(story.author?.name)}</b></p><p class="orn">◆</p><p class="vita">${X(story.author?.vita || '')}</p><p class="c"><i>${X(story.author?.date || '')}</i></p>`) });
    add('author', 'author.xhtml', 'application/xhtml+xml'); spine.push('author'); toc.push(['author.xhtml', 'Über die Autorin / den Autor']);
  }
  files.push({ name: 'OEBPS/images/back.jpg', data: jpegBytes(backCover({ ...co, seed: story.seed, blurb: story.blurb || '', vita: story.author?.vita, date: story.author?.date, photo, w: 1200, h: 1800 })) }); add('back-img', 'images/back.jpg', 'image/jpeg');
  files.push({ name: 'OEBPS/back.xhtml', data: page('Rückseite', '<div class="full"><img src="images/back.jpg" alt="Rückseite"/></div>') }); add('back', 'back.xhtml', 'application/xhtml+xml'); spine.push('back');
  files.push({ name: 'OEBPS/style.css', data: CSS }); add('css', 'style.css', 'text/css');
  files.push({ name: 'OEBPS/nav.xhtml', data: page('Inhalt', `<nav epub:type="toc" id="toc"><h2>Inhalt</h2><ol>${toc.map(([h, t]) => `<li><a href="${h}">${X(t)}</a></li>`).join('')}</ol></nav>`) }); add('nav', 'nav.xhtml', 'application/xhtml+xml', 'nav');
  files.push({ name: 'OEBPS/toc.ncx', data: `<?xml version="1.0" encoding="UTF-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${uid}"/></head><docTitle><text>${X(story.title)}</text></docTitle><navMap>${toc.map(([h, t], i) => `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>${X(t)}</text></navLabel><content src="${h}"/></navPoint>`).join('')}</navMap></ncx>` }); add('ncx', 'toc.ncx', 'application/x-dtbncx+xml');
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  files.push({ name: 'OEBPS/content.opf', data: `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="de"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${uid}</dc:identifier><dc:title>${X(story.title)}</dc:title><dc:creator>${X(story.author?.name || 'MB You')}</dc:creator><dc:language>de</dc:language><dc:publisher>MB You – Bionik-Software</dc:publisher>${story.blurb ? `<dc:description>${X(story.blurb)}</dc:description>` : ''}<meta property="dcterms:modified">${now}</meta><meta name="cover" content="cover-img"/></metadata><manifest>${manifest.join('')}</manifest><spine toc="ncx">${spine.map((s) => `<itemref idref="${s}"/>`).join('')}</spine></package>` });
  return zip(files);
}
