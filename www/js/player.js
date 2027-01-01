import { later } from './uhr.js';
// Eigenes Format „.mbyou.html“: ein eigenständiges Hörbuch-Buch, das auf jedem Handy im Browser läuft –
// mit realistischem Umblättern, Vorlesen (Gerätestimme), Begleitmusik und Soundeffekten. Lässt sich in MB You wieder importieren.
import { layoutBook, drawPage, printOpts } from './book.js';
import { TRACKS, SFX } from './audio.js';

const strip = (src) => src.replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm, '').replace(/^import .*$/gm, '');

export async function buildPlayer(story, photo, onProgress) {
  const o = { ...printOpts(story), w: 900, h: 1276, fs: 31, margin: 82 }; const L = layoutBook(story, o);
  const pages = [];
  for (let i = 0; i < L.pages.length; i++) { pages.push(drawPage(L, i, story, o, photo).toDataURL('image/jpeg', 0.8)); onProgress && onProgress((i + 1) / L.pages.length); await later(0); }
  // Vorlese-Segmente: Text je Seite, damit beim Vorlesen exakt umgeblättert wird
  const segs = [];
  story.chapters.forEach((ch, ci) => {
    segs.push({ page: L.paraPage[`h:${ci}`], text: `Kapitel ${ci + 1}. ${ch.title}.`, sfx: [] });
    ch.paras.forEach((p, pi) => { (L.segs[`${ci}:${pi}`] || []).forEach((s, k) => segs.push({ page: s.page, text: s.text, sfx: k === 0 ? p.sfx || [] : [] })); });
  });
  const [flipSrc, audioSrc] = await Promise.all([fetch('js/flip.js').then((r) => r.text()), fetch('js/audio.js').then((r) => r.text())]);
  const data = { title: story.title, author: story.author?.name || '', music: story.music || null, pages, segs };
  const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  const storyCopy = { ...story, cover: { ...(story.cover || {}), thumb: undefined } };
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<meta name="generator" content="MB You – Deine Geschichte · Bionik-Software Michael Benter"><title>${esc(story.title)} – MB You</title>
<style>
html,body{margin:0;height:100%;background:#120d09;color:#f3e6c8;font-family:Georgia,serif;overflow:hidden}
body{background:radial-gradient(ellipse at 50% 35%,#3a2716 0%,#1a120b 60%,#0b0805 100%)}
#stage{position:absolute;left:0;right:0;top:env(safe-area-inset-top,0);bottom:calc(76px + env(safe-area-inset-bottom,0));display:grid;place-items:center}
#book{position:relative;box-shadow:0 30px 60px rgba(0,0,0,.65),0 0 0 1px rgba(255,255,255,.04);border-radius:2px 6px 6px 2px;overflow:hidden;background:#efe7d6}
#bar{position:absolute;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0));height:60px;display:flex;align-items:center;gap:4px;background:rgba(20,14,9,.88);border:1px solid rgba(214,178,94,.35);border-radius:16px;padding:0 8px;backdrop-filter:blur(6px)}
#bar button,#bar select{background:none;border:0;color:#f0d58e;font-size:20px;height:44px;min-width:40px;border-radius:10px}
#bar button:active{background:rgba(255,255,255,.08)}#bar select{font-size:13px;max-width:110px;background:#20170f;border:1px solid rgba(214,178,94,.3)}
#pg{flex:1;text-align:center;font-size:12px;color:#cdb880;font-family:sans-serif}
#vol{width:70px;accent-color:#d6b25e}
#load{position:fixed;inset:0;display:grid;place-items:center;background:#0b0805;z-index:9;font-size:15px;letter-spacing:.1em;color:#e0c27a;text-align:center}
#load small{display:block;color:#8d7b5c;margin-top:8px;font-family:sans-serif;letter-spacing:0}
</style></head><body>
<div id="load">${esc(story.title)}<small>Buch wird aufgeschlagen … · MB You</small></div>
<div id="stage"><div id="book"></div></div>
<div id="bar"><button id="b0" title="Anfang">⏮</button><button id="bp" title="Zurück">◀</button><button id="br" title="Vorlesen">🔊</button><button id="bn" title="Weiter">▶</button>
<div id="pg"></div><select id="mu" title="Musik"><option value="">♪ aus</option>${TRACKS.map((t) => `<option value="${t.id}">♪ ${t.name}</option>`).join('')}</select><input id="vol" type="range" min="0" max="1" step="0.01" value="0.3" title="Musiklautstärke"></div>
<script type="application/json" id="mbyou-data">${json(data)}</script>
<script type="application/json" id="mbyou-story">${json(storyCopy)}</script>
<script type="module">
${strip(audioSrc)}
${strip(flipSrc)}
const D = JSON.parse(document.getElementById('mbyou-data').textContent);
const imgs = await Promise.all(D.pages.map((src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; })));
const book = document.getElementById('book');
function fit() { const st = document.getElementById('stage').getBoundingClientRect(); const r = 1276 / 900; let w = st.width * 0.94, h = w * r; if (h > st.height * 0.96) { h = st.height * 0.96; w = h / r; } book.style.width = w + 'px'; book.style.height = h + 'px'; }
fit(); addEventListener('resize', fit);
let reading = null;
const fb = createFlipBook(book, { count: imgs.length, getPage: (i) => imgs[i], onTurn: upd, sound: (v) => { initAudio(); pageFlip(v || 1); } });
function upd() { document.getElementById('pg').textContent = (fb.current + 1) + ' / ' + imgs.length; }
upd(); document.getElementById('load').remove();
const $ = (id) => document.getElementById(id);
$('bn').onclick = () => fb.next(); $('bp').onclick = () => fb.prev(); $('b0').onclick = () => { stopRead(); fb.goTo(0, false); };
$('mu').onchange = (e) => { initAudio(); e.target.value ? playMusic(e.target.value) : stopMusic(); };
$('vol').oninput = (e) => { initAudio(); setVolumes({ music: +e.target.value }); };
addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') fb.next(); if (e.key === 'ArrowLeft') fb.prev(); });
const voice = () => (speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith('de')) || null);
const say = (t) => new Promise((res) => { const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; const v = voice(); if (v) u.voice = v; u.onend = res; u.onerror = res; speechSynthesis.speak(u); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function stopRead() { reading = null; try { speechSynthesis.cancel(); } catch (e) {} duckMusic(false); $('br').textContent = '🔊'; }
$('br').onclick = async () => {
  if (reading) return stopRead(); if (!window.speechSynthesis) { alert('Dieser Browser hat keine Sprachausgabe.'); return; }
  initAudio(); const tok = {}; reading = tok; $('br').textContent = '⏸'; duckMusic(true);
  let start = D.segs.findIndex((s) => s.page >= fb.current); if (start < 0) start = 0;
  for (let i = start; i < D.segs.length && reading === tok; i++) {
    const s = D.segs[i];
    while (fb.current < s.page && reading === tok) { if (!fb.next(650)) break; await wait(720); }
    (s.sfx || []).forEach((k, j) => setTimeout(() => playSfx(k), j * 700));
    await say(s.text); await wait(150);
  }
  if (reading === tok) stopRead();
};
</script></body></html>`;
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function parseImport(text) {
  const m = text.match(/<script type="application\/json" id="mbyou-story">([\s\S]*?)<\/script>/);
  const raw = m ? m[1] : text.trim().startsWith('{') ? text : null; if (!raw) throw new Error('Keine MB-You-Geschichte in dieser Datei gefunden.');
  const s = JSON.parse(raw); if (!s.chapters || !s.title) throw new Error('Ungültige MB-You-Datei.'); return s;
}
