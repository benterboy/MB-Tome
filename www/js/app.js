// MB You – Deine Geschichte · Bionik-Software · Michael Benter
import * as AU from './audio.js';
import { free, TEXTURES, FRAMES, PALETTES, texture, textureURL, illustration, cover, backCover, drawScene, canvas } from './art.js';
import { GENRES, STYLES, LENGTHS } from './genres.js';
import { generateStory, continueStory, makeSummary, makeBlurb, makeVita } from './engine.js';
import { AI_DEFAULTS, PROVIDERS, normalizeAI, listModels, AI_LENGTHS, aiPlan, aiChapter, aiPlanContinuation, aiExtras, aiRegie, aiTest, aiRevisePlan, aiReviseChapter, aiReviseCheck, applyEdits, aiTry } from './ai.js';
import { createFlipBook } from './flip.js';
import { buildEpub } from './epub.js';
import { buildPlayer, parseImport } from './player.js';
import * as TTS from './tts.js';
import * as SP from './sprecher.js';
import { KI_MODELS, kiAvailable, kiStatus, kiDownload, kiRemove, kiRetryFast, kiLast } from './ki.js';
import { unseen } from './uhr.js';
import { startJob, doneNote, initJobs, running } from './aufgaben.js';
import { initDictation, canDictate } from './diktat.js';
import { listQuotes, editChapter, wordRx, countWord, replaceWord, pronounce, clean } from './regie.js';
import { exportPDF, saveFile, renderBook, layoutBook, drawPage, fileName, b64FromBytes } from './book.js';

const VERSION = '1.9.0';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Speicher voll – bitte alte Geschichten löschen.'); } };
const Cap = window.Capacitor; const isNative = !!Cap?.isNativePlatform?.();
const plugin = (n) => (Cap && typeof Cap.registerPlugin === 'function' ? Cap.registerPlugin(n) : Cap?.Plugins?.[n]);

const ICONS = {
  back: '<path d="M15 18l-6-6 6-6"/>', play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M7 4h4v16H7zM14 4h4v16h-4z"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 000 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A5.6 5.6 0 0022 9.9C22 5.5 17.5 2 12 2z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5z"/><path d="M4 19.5A2.5 2.5 0 006.5 22H20v-5"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>', info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  sound: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14"/>', share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>', length: '<path d="M21 10H3M21 6H3M21 14H3M21 18H3"/>', mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10a7 7 0 01-14 0M12 17v5"/>',
  save: '<path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>', folder: '<path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', moon: '<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;
const ORN = '<svg class="orn" viewBox="0 0 160 14"><path d="M2 7H64M96 7H158" stroke="currentColor" stroke-width="1.4"/><rect x="74" y="1" width="12" height="12" transform="rotate(45 80 7)" fill="currentColor"/><circle cx="2" cy="7" r="2" fill="currentColor"/><circle cx="158" cy="7" r="2" fill="currentColor"/></svg>';

const DEF_SETTINGS = { theme: 'system', uiSound: true, ui: 0.6, sfx: 0.8, music: 0.35, duckLevel: 0.3, track: 'gold', autoMusic: true, autoSfx: true, adultOk: false, ai: { ...AI_DEFAULTS }, tts: { engine: null, voice: '', rate: 1, pitch: 1, volume: 1, paraPause: 250, chapterPause: 900, autoFlip: true, flipSound: true } };
const DEF_DESIGN = { bg: 'parchment', font: 'EB Garamond', headFont: 'Cinzel', textColor: 'auto', accent: 'auto', size: 18, lh: 1.7, frame: 'baroque', tone: 'gold', dropcap: true, pageBg: 'ivory' };
const BODY_FONTS = ['EB Garamond', 'Cormorant Garamond', 'Lora', 'Merriweather', 'Crimson Pro', 'Libre Baskerville', 'Playfair Display', 'IM Fell English', 'Courier Prime', 'Special Elite', 'Raleway', 'Josefin Sans', 'Montserrat', 'Inter', 'Dancing Script'];
const HEAD_FONTS = ['Cinzel', 'Cinzel Decorative', 'Playfair Display', 'Abril Fatface', 'Great Vibes', 'Pinyon Script', 'Uncial Antiqua', 'Creepster', 'Bangers', 'Orbitron', 'Special Elite', 'IM Fell English', 'Dancing Script', 'Josefin Sans', 'Montserrat'];
const COLORS = ['auto', '#231a10', '#1b2330', '#2b2b2b', '#3a1d14', '#0f2a1f', '#1d1a3a', '#efe6d2', '#f5f5f5', '#f3dfa6', '#d9e6ff', '#ffd9e2', '#c8ffef'];
const ACCENTS = ['auto', '#9c6d1c', '#b8913a', '#8a1c2b', '#1d3557', '#2e6b4f', '#5b2a86', '#c2410c', '#0e7490', '#be185d', '#e0c27a'];
const SFX_WORDS = { thunder: ['donner', 'gewitter', 'blitz'], rain: ['regen', 'regnete', 'tropf'], wind: ['wind', 'sturm', 'heulte'], door: ['tür', 'knarr'], knock: ['klopf'], steps: ['schritte', 'schritt'], heart: ['herz', 'herzschlag'], clock: ['uhr', 'tick', 'countdown'], church: ['glocke', 'kirchturm', 'läuteten'], wolf: ['wolf', 'kojote'], owl: ['eule'], birds: ['vögel', 'vogel', 'zwitscher', 'papagei'], waves: ['meer', 'wellen', 'brandung', 'strand', 'hafen'], fire: ['feuer', 'kamin', 'kerze', 'flamme', 'lagerfeuer'], glass: ['glas', 'scherben', 'zerbr'], magic: ['magie', 'zauber', 'runen', 'amulett', 'fee', 'leuchten'], sword: ['schwert', 'klinge'], ghost: ['geist', 'dunkelheit', 'wesen', 'schatten'], gallop: ['pferd', 'ritt', 'galopp', 'herde'], phone: ['telefon', 'handy', 'klingelte', 'anruf'], typewriter: ['schrieb', 'akte', 'brief'], applause: ['applaus', 'applaudier'], boing: ['schwein', 'sprung'], spaceship: ['raumschiff', 'signal', 'station', 'androide'], kiss: ['kuss', 'liebe', 'hand nahm'], splash: ['brunnen', 'wasser', 'platsch'], drone: ['angst', 'kälte', 'stille'] };

const S = { settings: { ...DEF_SETTINGS, ...load('mbyou.settings', {}) }, stories: load('mbyou.stories', []), cur: null, draft: null, stack: [], reading: null, paused: false };
S.settings.ai = normalizeAI(S.settings.ai || {}); S.settings.tts = { ...DEF_SETTINGS.tts, ...(S.settings.tts || {}) }; S.settings.sp = { ...SP.SP_DEFAULTS, ...(S.settings.sp || {}) };
SP.setLexicon(S.settings.lex);
const spCfg = () => ({ ...S.settings.sp, key: S.settings.ai.keys?.gemini || '' });
const saveSettings = () => save('mbyou.settings', S.settings);
const saveStories = () => save('mbyou.stories', S.stories);
const story = () => S.stories.find((x) => x.id === S.cur);

/* ---------------- Grundfunktionen ---------------- */
function applyTheme() {
  const t = S.settings.theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : S.settings.theme;
  document.documentElement.dataset.theme = t;
  if (isNative) { try { const SB = plugin('StatusBar'); SB.setStyle({ style: t === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {}); SB.setBackgroundColor({ color: t === 'dark' ? '#161b25' : '#ffffff' }).catch(() => {}); } catch (e) {} }
}
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); }
function snd(k) { if (S.settings.uiSound) AU.ui(k); if (isNative && (k === 'ok' || k === 'magic')) { try { plugin('Haptics').impact({ style: 'LIGHT' }).catch(() => {}); } catch (e) {} } }
function loader(text, sub = '') { const d = document.createElement('div'); d.className = 'loader'; d.innerHTML = `<div><div class="quill"></div><div>${esc(text)}</div><p>${esc(sub)}</p></div>`; document.body.appendChild(d); return { set: (s) => { $('p', d).textContent = s; }, close: () => d.remove() }; }
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
document.addEventListener('pointerdown', () => AU.initAudio(), { once: false, passive: true });
document.addEventListener('click', (e) => { const b = e.target.closest('button,.chip,.tile,.stylecard,.track,.book'); if (b && !b.dataset.silent) snd('click'); }, true);

function topbar(html) { $('#topbar').innerHTML = html; }
function backBtn() { return `<button class="ib" data-act="back" aria-label="Zurück">${icon('back')}</button>`; }
function go(view, arg, push = true) { stopReading(); closeSheet(); destroyBook(); $('#view').classList.remove('bookview'); if (push && S.view) S.stack.push([S.view, S.arg]); S.view = view; S.arg = arg; $('#toolbar').classList.add('hidden'); $('#view').style.cssText = ''; $('#view').scrollTop = 0; VIEWS[view](arg); }
function back() { if ($('#sheet').classList.contains('show')) return closeSheet(); const p = S.stack.pop(); if (p) { snd('back'); go(p[0], p[1], false); } else if (isNative) { try { plugin('App').minimizeApp(); } catch (e) {} } }
document.addEventListener('click', (e) => { const a = e.target.closest('[data-act]'); if (!a) return; const act = a.dataset.act; if (act === 'back') back(); else if (ACTS[act]) ACTS[act](a, e); });

/* ---------------- Sheets ---------------- */
function openSheet(html, mount) {
  const sh = $('#sheet'), sc = $('#scrim'); sh.innerHTML = `<div class="grab"></div>${html}`; sc.classList.remove('hidden');
  requestAnimationFrame(() => { sc.classList.add('show'); sh.classList.add('show'); }); sh.scrollTop = 0; mount && mount(sh); snd('page');
}
function closeSheet() { const sh = $('#sheet'), sc = $('#scrim'); sh.classList.remove('show'); sc.classList.remove('show'); setTimeout(() => sc.classList.add('hidden'), 250); }
$('#scrim').addEventListener('click', closeSheet);
let dragY = null; $('#sheet').addEventListener('touchstart', (e) => { if ($('#sheet').scrollTop <= 0 && e.target.closest('.grab, h2')) dragY = e.touches[0].clientY; }, { passive: true });
$('#sheet').addEventListener('touchmove', (e) => { if (dragY !== null && e.touches[0].clientY - dragY > 80) { dragY = null; closeSheet(); } }, { passive: true });
$('#sheet').addEventListener('touchend', () => (dragY = null));
function tabs(names, active, onSel) { return `<div class="tabs">${names.map(([k, n]) => `<button data-tab="${k}" class="${k === active ? 'on' : ''}">${n}</button>`).join('')}</div>`; }
function bindTabs(root, fn) { $$('[data-tab]', root).forEach((b) => b.onclick = () => { $$('[data-tab]', root).forEach((x) => x.classList.toggle('on', x === b)); fn(b.dataset.tab); }); }
function range(id, label, min, max, step, val, fmt = (v) => v) { return `<label class="f"><span>${label}</span><div class="range"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${fmt(val)}</output></div></label>`; }
function bindRange(root, id, fn, fmt = (v) => v) { const i = $('#' + id, root); i.oninput = () => { i.nextElementSibling.textContent = fmt(+i.value); fn(+i.value); }; }

/* ---------------- Spracheingabe ---------------- */
initDictation({ start: () => { stopReading(); AU.hush(true); if (!S.settings.micHint) { S.settings.micHint = true; saveSettings(); toast('Sprich einfach los. Zum Beenden noch einmal auf das Mikrofon tippen.', 4500); } }, stop: () => AU.hush(false), say: (m, ms) => toast(m, ms) });

/* ---------------- Ansichten ---------------- */
const VIEWS = {};
VIEWS.home = () => {
  topbar(`<div class="brand"><div class="mono">MB</div><div><h1>MB You</h1><small>Deine Geschichte</small></div></div>
    <button class="ib" data-act="theme" aria-label="Hell/Dunkel">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
    <button class="ib" data-act="files" aria-label="Speichern, Export & Import">${icon('folder')}</button><button class="ib" data-act="settings" aria-label="Einstellungen">${icon('settings')}</button><button class="ib" data-act="about" aria-label="Über">${icon('info')}</button>`);
  const lib = S.stories.slice().sort((a, b) => b.updated - a.updated);
  $('#view').innerHTML = `
    <div class="hero" id="heroArt"><h2>Erzähl mir von dir …</h2><p>Ein paar Worte genügen – MB You webt daraus deine ganz persönliche Geschichte, mit Cover, Bildern, Klang und Stimme.</p>
      <div class="row wrap"><button class="btn gold" data-act="newStory">${icon('sparkle')} Neue Geschichte</button><button class="btn ghost" style="color:#fff;border-color:rgba(255,255,255,.4)" data-act="files">${icon('folder')} Speichern & Import</button></div></div>
    <div class="sec-title">Deine Bibliothek (${lib.length})</div>
    ${lib.length ? `<div class="lib">${lib.map((s) => `<div class="book" data-open="${s.id}"><div class="cv">${s.cover?.thumb ? `<img src="${s.cover.thumb}" alt="">` : ''}</div><b>${esc(s.title)}</b><small>${s.genres.map((g) => GENRES[g]?.icon || '').join(' ')} · ${new Date(s.updated).toLocaleDateString('de-DE')}</small></div>`).join('')}</div>`
      : `<div class="card center muted">Noch keine Geschichten. Tippe auf <b>Neue Geschichte</b> und lass dich überraschen.</div>`}
    <div class="sec-title">Genres</div><div class="chips">${Object.values(GENRES).map((g) => `<span class="chip" data-silent="1">${g.icon} ${g.name}</span>`).join('')}</div>`;
  const hc = canvas(900, 520); drawScene(hc.getContext('2d'), 900, 520, { genre: ['fantasy', 'romance', 'adventure', 'poetic', 'mystery'][new Date().getDate() % 5], seed: 'home' + new Date().toDateString() }); $('#heroArt').prepend(hc);
  $$('[data-open]').forEach((b) => b.onclick = () => { const s = S.stories.find((x) => x.id === b.dataset.open); if (!s.chapters.length) { if (busy.has(s.id)) return toast('Das erste Kapitel wird gerade geschrieben. Gleich kannst du lesen.', 4000);
    return openSheet(`<h2>${esc(s.title)}</h2><p>Dieses Buch ist geplant, aber noch nicht geschrieben.</p><button class="btn gold block" id="oW">${icon('sparkle')} Jetzt schreiben</button><button class="btn ghost block" id="oD" style="margin-top:10px">Löschen</button>`, (sh) => { $('#oW', sh).onclick = async () => { closeSheet(); await aiRun(s, (ui, sg) => writeMissing(s, ui, sg)); if (s.chapters.length) { makeThumb(s); saveStories(); if (S.bg) doneNote(`„${s.title}“ ist fertig`, () => openBook(s), 'Lesen'); else openBook(s); } }; $('#oD', sh).onclick = () => { closeSheet(); S.stories = S.stories.filter((x) => x !== s); saveStories(); VIEWS.home(); }; }); }
    S.cur = b.dataset.open; go('reader'); });
  lib.filter((s) => !s.cover?.thumb).forEach((s) => setTimeout(() => { makeThumb(s); saveStories(); const im = $(`[data-open="${s.id}"] .cv`); if (im) im.innerHTML = `<img src="${s.cover.thumb}">`; }, 50));
};

function makeThumb(s) { s.cover = s.cover || {}; const c = cover({ title: s.title, subtitle: s.subtitle, author: s.author?.name, genre: s.genres[0], seed: s.seed + (s.cover.reseed || ''), text: s.hero.place + ' ' + s.hero.keywords, bg: s.cover.bg || 'leatherNv', frame: s.cover.frame || GENRES[s.genres[0]]?.frame || 'deco', font: s.cover.font || 'Cinzel', tone: s.design?.tone || 'gold', w: 600, h: 900 }); const t = canvas(300, 450); t.getContext('2d').drawImage(c, 0, 0, 300, 450); s.cover.thumb = t.toDataURL('image/jpeg', 0.8); return c; }

/* ---------- Assistent ---------- */
VIEWS.wizard = (step = 0) => {
  const d = S.draft; const useAI = S.settings.ai.provider !== 'off';
  topbar(`${backBtn()}<h1>Neue Geschichte</h1><span class="muted" style="font-size:12px;padding-right:8px">Schritt ${step + 1}/3</span>`);
  const steps = `<div class="steps">${[0, 1, 2].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
  let body = '';
  if (step === 0) {
    const h = d.hero; const f = (k, l, ph, type = 'text') => `<label class="f"><span>${l}</span><input class="inp" data-h="${k}" type="${type}" value="${esc(h[k])}" placeholder="${esc(ph)}"></label>`;
    body = `<h2 style="font-size:20px;margin-bottom:4px">Worum soll es gehen?</h2><p class="muted" style="margin-top:0">Beschreibe deine Idee in eigenen Worten – der KI-Autor setzt sie folgerichtig um.${canDictate() ? ' Statt zu tippen, kannst du bei jedem Feld auf das Mikrofon tippen und sprechen.' : ''}</p>
      <div class="card"><label class="f"><span>Deine Handlungsidee</span><textarea class="inp" data-d="idea" placeholder="z. B. Drei Brüder, die nichts voneinander wissen, werden vom Schicksal in Hamburg zusammengeführt …">${esc(d.idea || '')}</textarea></label>
        <label class="f" style="margin:0"><span>Weitere Figuren (optional)</span><textarea class="inp" data-d="cast" style="min-height:64px" placeholder="z. B. Jonas (34, Seemann), Karl (41, Arzt), Theo (29, Musiker)">${esc(d.cast || '')}</textarea></label>
        ${useAI ? '' : '<p class="muted" style="font-size:12px;margin:10px 0 0">Hinweis: Eine eigene Handlungsidee setzt nur der <b>KI-Autor</b> um (Einstellungen › KI-Autor). Der Offline-Erzähler arbeitet mit Textbausteinen.</p>'}</div>
      <h2 style="font-size:20px;margin:18px 0 4px">Wer ist die Hauptfigur?</h2><p class="muted" style="margin-top:0">Wenige Worte reichen – alles ist optional außer dem Namen.</p>
      <div class="card">${f('name', 'Name *', 'z. B. Michael')}
        <label class="f"><span>Geschlecht</span><div class="seg" id="gender"><button data-g="f" class="${h.gender !== 'm' ? 'on' : ''}">weiblich</button><button data-g="m" class="${h.gender === 'm' ? 'on' : ''}">männlich</button></div></label>
        <div class="grid2">${f('age', 'Alter', 'z. B. 42', 'number')}${f('job', 'Beruf', 'z. B. Tischler')}</div>
        ${f('place', 'Wohnort / Schauplatz', 'z. B. Hamburg, am Meer')}${f('traits', 'Eigenschaften (Adjektive)', 'z. B. mutig, verträumt, humorvoll')}
        ${f('hobby', 'Leidenschaft / Hobby', 'z. B. Segeln und alte Musik')}${f('dream', 'Großer Traum', 'z. B. einmal um die Welt segeln')}
        ${f('companion', 'Begleiter (Mensch oder Tier)', 'z. B. ihr Hund Bruno')}${f('keywords', 'Stichworte für die Handlung', 'z. B. Leuchtturm, Brief, Geheimnis')}</div>`;
  } else if (step === 1) {
    body = `<h2 style="font-size:20px;margin-bottom:4px">Welche Welten?</h2><p class="muted" style="margin-top:0">Wähle ein oder mehrere Genres – sie werden miteinander verwoben.</p>
      <div class="chips" id="genres">${Object.entries(GENRES).map(([k, g]) => `<button class="chip ${d.genres.includes(k) ? 'on' : ''}" data-g="${k}">${g.icon} ${g.name}</button>`).join('')}</div>
      <p class="muted" style="font-size:12.5px;margin-top:16px">Tipp: Im Leser kannst du jederzeit weitere Genres hinzufügen – die Geschichte entwickelt sich dann weiter.</p>`;
  } else {
    body = `<h2 style="font-size:20px;margin-bottom:10px">Stil & Länge</h2>
      <div class="sec-title">Erzählstil</div><div class="grid2" id="styles">${Object.entries(STYLES).map(([k, s]) => `<div class="stylecard ${d.style === k ? 'on' : ''}" data-s="${k}"><b>${s.name}</b><small>${s.desc}</small></div>`).join('')}</div>
      <div class="sec-title">Länge</div><div class="seg" id="len">${Object.entries(LENGTHS).map(([k, l]) => `<button data-l="${k}" class="${d.length === k ? 'on' : ''}">${l.name}<br><small style="font-weight:400">${useAI && d.mode !== 'offline' ? `${AI_LENGTHS[k].chapters} Kap. · je ~${Math.round(AI_LENGTHS[k].words / 300)} S.` : `${l.chapters} Kapitel`}</small></button>`).join('')}</div>
      <p class="muted" style="font-size:12px">${useAI ? 'KI-Autor: „Lang“ = 8 Kapitel mit je ca. 2.800 Wörtern (rund 9 Buchseiten pro Kapitel). Das Schreiben dauert je nach Länge 5–20 Minuten. ' : 'Offline-Erzähler: kurze Skizzen aus Textbausteinen – für lange, schlüssige Bücher den KI-Autor aktivieren. '}Die Länge kannst du später ändern.</p>
      <div class="sec-title">Feinschliff</div><div class="card">
        <label class="f"><span>Eigener Titel (optional)</span><input class="inp" id="dTitle" value="${esc(d.title)}" placeholder="wird sonst automatisch erfunden"></label>
        <label class="f"><span>Autor/in (für Cover & Vita)</span><input class="inp" id="dAuthor" value="${esc(d.author.name)}" placeholder="dein Name"></label>
        ${useAI ? `<label class="f"><span>Schreibmodus</span><div class="seg" id="mode"><button data-m="ai" class="${d.mode !== 'offline' ? 'on' : ''}">✨ KI-Autor</button><button data-m="offline" class="${d.mode === 'offline' ? 'on' : ''}">Offline-Erzähler</button></div></label>
        <label class="f"><span>Perspektive (KI)</span><div class="seg" id="pov"><button data-p="er" class="${d.pov !== 'ich' ? 'on' : ''}">Er/Sie</button><button data-p="ich" class="${d.pov === 'ich' ? 'on' : ''}">Ich-Erzähler</button></div></label>` : `<p class="muted" style="font-size:12px;margin:0">Offline-Erzähler aktiv. Für frei formulierte Geschichten kannst du in den Einstellungen einen KI-Autor verbinden.</p>`}
      </div>`;
  }
  $('#view').innerHTML = steps + body + `<div class="footer-actions">${step > 0 ? `<button class="btn ghost" data-act="wizPrev">Zurück</button>` : ''}<button class="btn ${step === 2 ? 'gold' : ''} grow" data-act="wizNext">${step === 2 ? icon('sparkle') + ' Geschichte erschaffen' : 'Weiter'}</button></div>`;
  const v = $('#view');
  $$('[data-h]', v).forEach((i) => i.oninput = () => (d.hero[i.dataset.h] = i.value));
  $$('[data-d]', v).forEach((i) => i.oninput = () => (d[i.dataset.d] = i.value));
  $$('#gender button', v).forEach((b) => b.onclick = () => { d.hero.gender = b.dataset.g; $$('#gender button', v).forEach((x) => x.classList.toggle('on', x === b)); });
  $$('#genres .chip', v).forEach((b) => b.onclick = () => toggleGenre(b.dataset.g, d.genres, () => b.classList.toggle('on', d.genres.includes(b.dataset.g))));
  $$('#styles .stylecard', v).forEach((b) => b.onclick = () => { d.style = b.dataset.s; $$('#styles .stylecard', v).forEach((x) => x.classList.toggle('on', x === b)); });
  $$('#len button', v).forEach((b) => b.onclick = () => { d.length = b.dataset.l; $$('#len button', v).forEach((x) => x.classList.toggle('on', x === b)); });
  $$('#mode button', v).forEach((b) => b.onclick = () => { d.mode = b.dataset.m; $$('#mode button', v).forEach((x) => x.classList.toggle('on', x === b)); });
  $$('#pov button', v).forEach((b) => b.onclick = () => { d.pov = b.dataset.p; $$('#pov button', v).forEach((x) => x.classList.toggle('on', x === b)); });
  const t = $('#dTitle', v); if (t) t.oninput = () => (d.title = t.value); const a = $('#dAuthor', v); if (a) a.oninput = () => (d.author.name = a.value);
  S.wizStep = step;
};

function toggleGenre(g, arr, after) {
  const doIt = () => { const i = arr.indexOf(g); if (i >= 0) arr.splice(i, 1); else arr.push(g); after(); };
  if (GENRES[g].adult && !arr.includes(g) && !S.settings.adultOk) {
    openSheet(`<h2>🔞 Nur für Erwachsene</h2><div class="age-gate">Das Genre „Erotik“ erzeugt sinnliche Inhalte für Erwachsene (geschmackvoll, ohne explizite Darstellung). Bitte bestätige, dass du mindestens 18 Jahre alt bist.</div>
      <div class="row" style="margin-top:14px"><button class="btn ghost grow" id="ageNo">Abbrechen</button><button class="btn grow" id="ageYes">Ich bin 18+</button></div>`, (sh) => {
      $('#ageNo', sh).onclick = closeSheet; $('#ageYes', sh).onclick = () => { S.settings.adultOk = true; saveSettings(); closeSheet(); doIt(); };
    }); return;
  }
  doIt();
}

/* ---------- Leser ---------- */
const illuCache = new Map();
function illuURL(p, s) { const k = JSON.stringify(p.img) + p.text.length; if (illuCache.has(k)) return illuCache.get(k); const c = illustration({ genre: p.img.genre, seed: p.img.seed, text: p.text + ' ' + s.hero.place, frame: p.img.frame, tone: p.img.tone || s.design.tone, w: 900, h: 640 }); const u = c.toDataURL('image/jpeg', 0.88); free(c); while (illuCache.size > 24) illuCache.delete(illuCache.keys().next().value); illuCache.set(k, u); return u; }

function designVars(s) {
  const D = s.design; const light = !!TEXTURES[D.bg]?.light;
  return { color: D.textColor === 'auto' ? (light ? '#231a10' : '#efe6d2') : D.textColor, accent: D.accent === 'auto' ? (light ? '#8a6418' : '#e0c27a') : D.accent, light };
}
function applyDesign() {
  if (BK) { clearTimeout(applyDesign._t); applyDesign._t = setTimeout(() => renderBookMode(), 250); return; }
  const s = story(); const D = s.design; const v = $('#view'); const dv = designVars(s);
  v.style.backgroundImage = `url(${textureURL(D.bg, 512, 512, s.seed)})`; v.style.backgroundSize = '512px'; v.style.backgroundColor = dv.light ? '#efe6d2' : '#111';
  const p = $('.paper', v); if (!p) return;
  Object.assign(p.style, { color: dv.color, fontFamily: `"${D.font}", serif`, fontSize: D.size + 'px' }); p.style.setProperty('--lh', D.lh); p.style.setProperty('--accent', dv.accent); p.style.setProperty('--dropfont', `"${D.headFont}"`);
  $$('h2,h3', p).forEach((h) => (h.style.fontFamily = `"${D.headFont}", serif`)); $$('.orn,.kap', p).forEach((o) => (o.style.color = dv.accent));
  $$('.p.first', p).forEach((x) => x.classList.toggle('dropcap', !!D.dropcap));
}

VIEWS.reader = (scrollTo) => {
  const s = story(); if (!s) return go('home');
  const bookMode = S.settings.viewMode === 'book';
  topbar(`${backBtn()}<h1>${esc(s.title)}</h1><button class="ib" data-act="viewMode" aria-label="Ansicht wechseln" title="${bookMode ? 'Scroll-Ansicht' : 'Buch-Ansicht (umblättern)'}">${icon(bookMode ? 'length' : 'book')}</button><button class="ib" data-act="more" aria-label="Mehr">${icon('more')}</button>`);
  renderStory(typeof scrollTo === 'string' ? scrollTo : null);
  $('#toolbar').classList.remove('hidden'); if (S.settings.sp.engine !== 'device') setTimeout(() => SP.preload(), 800);
  $('#toolbar').innerHTML = [['read', 'play', 'Vorlesen'], ['music', 'music', 'Klang'], ['cont', 'plus', 'Weiter'], ['design', 'palette', 'Design'], ['bookx', 'book', 'Buch'], ['save', 'save', 'Speichern']].map(([a, i, l]) => `<button class="tool" data-act="${a}" id="tb_${a}">${icon(i)}${l}</button>`).join('');
  updateReadBtn(); { const q = getPos(s.id); if (q && !bookMode && !scrollTo) setTimeout(() => $(`.p[data-ci="${q.ci}"][data-pi="${q.pi}"]`)?.scrollIntoView({ block: 'center' }), 120); }
};

function renderStory(scrollTo) {
  if (S.settings.viewMode === 'book') { const m = scrollTo && scrollTo.match(/#ch(\d+)/); const q = !m && !BK && getPos(story().id); return renderBookMode(m ? `h:${m[1]}` : q ? `${q.ci}:${q.pi}` : null); }
  destroyBook(); const s = story(); const v = $('#view'); v.classList.remove('bookview');
  v.innerHTML = `<article class="paper"><div class="ttl"><small>${s.genres.map((g) => GENRES[g]?.name).join(' · ')}</small><h2>${esc(s.title)}</h2>${s.subtitle ? `<div style="font-style:italic;opacity:.8;margin-top:6px">${esc(s.subtitle)}</div>` : ''}${ORN}<small>${esc(s.author?.name || '')}</small></div>
    ${s.chapters.map((c, ci) => `<section class="chapter" id="ch${ci}"><div class="kap">Kapitel ${ci + 1}</div><h3>${esc(c.title)}</h3>${ORN}
      ${((fi) => c.paras.map((p, pi) => `${p.img ? `<img class="illu" data-ci="${ci}" data-pi="${pi}" alt="Illustration" loading="lazy">` : ''}<p class="p ${pi === fi ? 'first' : ''}" data-ci="${ci}" data-pi="${pi}">${esc(p.text)}${p.sfx?.length ? `<span class="badges">${p.sfx.map((x) => `<span class="badge" data-sfx="${x}">${AU.SFX[x]?.icon} ${AU.SFX[x]?.name}</span>`).join('')}</span>` : ''}</p>`).join(''))(Math.max(0, c.paras.findIndex((p) => p.text.length > 80)))}
    </section>`).join('')}
    <div class="center" style="margin:30px 0 10px">${ORN}<div style="font-family:var(--head);letter-spacing:.3em;font-size:13px;opacity:.7">ENDE … ODER?</div>
    <button class="btn gold" style="margin-top:16px" data-act="cont">${icon('plus')} Geschichte weiterentwickeln</button></div></article>`;
  applyDesign();
  const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { const im = e.target; io.unobserve(im); const p = s.chapters[im.dataset.ci].paras[im.dataset.pi]; setTimeout(() => (im.src = illuURL(p, s)), 10); } }), { rootMargin: '400px' });
  $$('.illu', v).forEach((im) => io.observe(im));
  $$('.p', v).forEach((p) => p.onclick = (e) => { if (e.target.closest('.badge')) { AU.playSfx(e.target.closest('.badge').dataset.sfx); return; } passageSheet(+p.dataset.ci, +p.dataset.pi); });
  $$('.illu', v).forEach((im) => im.onclick = () => passageSheet(+im.dataset.ci, +im.dataset.pi));
  if (scrollTo) { const el = $(scrollTo, v); if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
}
function persist() { const s = story(); s.updated = Date.now(); saveStories(); }

/* ---------- Buch-Ansicht mit realistischem Umblättern ---------- */
let BK = null;
function jumpSheet() {
  const s = story(); const inBook = !!BK; const L = BK?.L; const total = L ? L.pages.length : 0; const cur = BK ? BK.flip.current + 1 : 1;
  openSheet(`<h2>Gehe zu …</h2>
    ${inBook ? `<label class="f"><span>Seite (1–${total})</span><div class="row"><input class="inp" id="jNum" type="number" inputmode="numeric" min="1" max="${total}" value="${cur}" style="max-width:110px"><button class="btn grow" id="jGo">Aufschlagen</button></div></label>
    <div class="range"><input type="range" id="jRange" min="1" max="${total}" value="${cur}"><output>${cur}</output></div>
    <div class="row" style="gap:8px;margin-bottom:6px"><button class="btn ghost small grow" data-j="1">Cover</button><button class="btn ghost small grow" data-j="-10">−10</button><button class="btn ghost small grow" data-j="+10">+10</button><button class="btn ghost small grow" data-j="${total}">Ende</button></div>` : ''}
    <div class="sec-title">Inhaltsverzeichnis</div>
    ${s.chapters.map((c, i) => `<button class="list-btn" data-ch="${i}"><b style="min-width:28px;color:var(--gold)">${i + 1}</b><span class="grow">${esc(c.title)}</span>${inBook ? `<small class="muted">S. ${L.chapterPage[i] + 1}</small>` : ''}</button>`).join('')}`, (sh) => {
    const go = (n) => { n = Math.max(1, Math.min(total, n)); closeSheet(); snd('page'); AU.pageFlip(); BK.flip.goTo(n - 1, Math.abs(n - 1 - BK.flip.current) === 1); };
    if (inBook) { const num = $('#jNum', sh), rg = $('#jRange', sh); rg.oninput = () => { num.value = rg.value; rg.nextElementSibling.textContent = rg.value; }; num.oninput = () => { rg.value = num.value; rg.nextElementSibling.textContent = num.value; };
      $('#jGo', sh).onclick = () => go(+num.value); num.onkeydown = (e) => { if (e.key === 'Enter') go(+num.value); };
      $$('[data-j]', sh).forEach((b) => b.onclick = () => { const v = b.dataset.j; go(v.startsWith('+') || v.startsWith('-') ? BK.flip.current + 1 + +v : +v); }); }
    $$('[data-ch]', sh).forEach((b) => b.onclick = () => { const i = +b.dataset.ch; closeSheet(); if (inBook) { AU.pageFlip(); BK.flip.goTo(L.chapterPage[i], false); } else $(`#ch${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  });
}
function destroyBook() { if (BK) { BK.flip.destroy(); BK.wipe(); BK = null; } }
function renderBookMode(targetKey) {
  const s = story(); const v = $('#view'); const keepKey = targetKey || (BK ? BK.keyAt(BK.flip.current) : null); destroyBook();
  v.innerHTML = ''; v.classList.add('bookview'); v.style.backgroundImage = ''; v.scrollTop = 0;
  const host = document.createElement('div'); host.className = 'bookhost'; v.appendChild(host);
  const D = s.design; const dv = designVars(s); const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const build = () => { const r = host.getBoundingClientRect(); const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    const o = { w: W, h: H, fs: Math.round(D.size * dpr), lh: D.lh, paper: D.bg, ink: dv.color, accent: dv.accent, font: D.font, head: D.headFont, tone: D.tone, margin: Math.round(Math.min(W, H) * 0.08) };
    return { o, L: layoutBook(s, o) }; };
  let { o, L } = build(); const cache = new Map(); let photo = null; photoImg(s).then((p) => { photo = p; });
  const getPage = (i) => { const c = cache.get(i); if (c) { cache.delete(i); cache.set(i, c); return c; } while (cache.size >= 5) { const old = cache.keys().next().value; free(cache.get(old)); cache.delete(old); } const n = drawPage(L, i, s, o, photo); cache.set(i, n); return n; };
  const wipe = () => { cache.forEach(free); cache.clear(); };
  const overlay = (x, i) => { const key = BK && BK.hl; if (!key) return; const fs = L.fs, CW = L.W - 2 * L.M; (L.pages[i].items || []).forEach((it) => { if (it.t !== 'line' || it.key !== key) return; x.fillStyle = 'rgba(201,166,84,.22)'; x.fillRect(L.M - fs * 0.4, it.y - fs * 1.05, CW + fs * 0.8, L.lh); x.fillStyle = o.accent; x.fillRect(L.M - fs * 0.75, it.y - fs * 1.05, Math.max(2, 3 * L.W / 1050), L.lh); }); };
  const flip = createFlipBook(host, { count: L.pages.length, getPage, overlay, sound: (vol) => AU.pageFlip(vol || 1), onTurn: (i) => { pageInfo(i); },
    onTap: () => $('#toolbar').classList.toggle('hidden'), backColor: dv.light ? '#efe7d6' : '#2a2622' });
  BK = { flip, wipe, hl: null, get L() { return L; },
    pagesOf: (key) => [...new Set((L.segs[key] || []).map((x) => x.page).concat(L.paraPage[key] ?? []))],
    keyAt: (i) => Object.keys(L.paraPage).find((k) => L.paraPage[k] === i) || null,
    setHL: (key) => { if (flip.isBusy()) { setTimeout(() => BK && BK.setHL(key), 120); return; } if (BK.hl === key) return; BK.hl = key; flip.redraw(); },
    rebuild: () => { const key = BK.keyAt(flip.current); ({ o, L } = build()); wipe(); flip.count = L.pages.length; flip.current = Math.min(L.pages.length - 1, key && L.paraPage[key] !== undefined ? L.paraPage[key] : flip.current); flip.redraw(); pageInfo(flip.current); } };
  flip.onResize = () => BK && BK.rebuild();
  const info = document.createElement('button'); info.className = 'pageinfo'; info.onclick = () => jumpSheet(); v.appendChild(info);
  const pageInfo = (i) => { const pg = L.pages[i]; info.textContent = (pg.kind === 'cover' ? 'Cover' : pg.kind === 'back' ? 'Rückseite' : `Seite ${i + 1} / ${L.pages.length}`) + '  ▾'; };
  if (keepKey && L.paraPage[keepKey] !== undefined) flip.goTo(L.paraPage[keepKey], false);
  pageInfo(flip.current);
}

function passageSheet(ci, pi) {
  const s = story(); const p = s.chapters[ci].paras[pi]; const pel = $(`.p[data-ci="${ci}"][data-pi="${pi}"]`); $$('.p.sel').forEach((x) => x.classList.remove('sel')); pel?.classList.add('sel');
  const g = s.chapters[ci].genres?.[0] || s.genres[0];
  openSheet(`<h2>Passage gestalten</h2><p class="muted" style="margin-top:-6px;font-size:13px">„${esc(p.text.slice(0, 90))}…“</p>
    ${tabs([['img', 'Grafik'], ['sfx', 'Soundeffekt'], ['txt', 'Text'], ['who', 'Sprecher'], ['go', 'Vorlesen']], 'img')}<div id="pbody"></div>`, (sh) => {
    const body = $('#pbody', sh);
    const showImg = () => {
      const cur = p.img || { genre: g, seed: s.seed + ci + '-' + pi, frame: s.design.frame, tone: s.design.tone };
      body.innerHTML = `<canvas class="preview-canvas" id="ipv" width="900" height="640"></canvas>
        <div class="sec-title">Motiv-Welt</div><div class="chips" id="ig">${Object.keys(PALETTES).map((k) => `<button class="chip ${cur.genre === k ? 'on' : ''}" data-k="${k}">${GENRES[k]?.icon || '🖼️'} ${GENRES[k]?.name || 'Biografie'}</button>`).join('')}</div>
        <div class="sec-title">Rahmen</div><div class="chips" id="if">${Object.entries(FRAMES).map(([k, n]) => `<button class="chip ${cur.frame === k ? 'on' : ''}" data-k="${k}">${n}</button>`).join('')}</div>
        <div class="sec-title">Veredelung</div><div class="seg" id="it">${[['gold', 'Gold'], ['silver', 'Silber'], ['copper', 'Kupfer']].map(([k, n]) => `<button data-k="${k}" class="${cur.tone === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        <div class="row" style="margin-top:16px"><button class="btn ghost" id="iNew">${icon('sparkle')} Neue Variante</button>${p.img ? `<button class="btn ghost" id="iDel">${icon('trash')}</button>` : ''}<button class="btn gold grow" id="iOk">${p.img ? 'Übernehmen' : 'Grafik einfügen'}</button></div>`;
      const draw = () => { const c = illustration({ ...cur, text: p.text + ' ' + s.hero.place, w: 900, h: 640 }); $('#ipv', body).getContext('2d').drawImage(c, 0, 0); };
      setTimeout(draw, 20);
      const grp = (id, key) => $$(`#${id} [data-k]`, body).forEach((b) => b.onclick = () => { cur[key] = b.dataset.k; $$(`#${id} [data-k]`, body).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
      grp('ig', 'genre'); grp('if', 'frame'); grp('it', 'tone');
      $('#iNew', body).onclick = () => { cur.seed = s.seed + Math.random().toString(36).slice(2, 7); snd('magic'); draw(); };
      if ($('#iDel', body)) $('#iDel', body).onclick = () => { p.img = null; persist(); closeSheet(); renderStory(`#ch${ci}`); };
      $('#iOk', body).onclick = () => { p.img = { ...cur }; persist(); snd('ok'); closeSheet(); renderStory(); setTimeout(() => $(`.illu[data-ci="${ci}"][data-pi="${pi}"]`)?.scrollIntoView({ block: 'center' }), 80); };
    };
    const showSfx = () => {
      body.innerHTML = `<p class="muted" style="font-size:13px;margin-top:0">Antippen zum Probehören, Häkchen setzt den Effekt auf diese Passage. Beim Vorlesen erklingt er automatisch.</p>
        <div class="chips">${Object.entries(AU.SFX).map(([k, x]) => `<button class="chip ${p.sfx?.includes(k) ? 'on' : ''}" data-k="${k}" data-silent="1">${x.icon} ${x.name}</button>`).join('')}</div>
        <div class="row" style="margin-top:14px"><button class="btn ghost grow" id="sfxPrev">${icon('sound')} Auswahl anhören</button><button class="btn grow" id="sfxOk">Fertig</button></div>`;
      $$('[data-k]', body).forEach((b) => b.onclick = () => { p.sfx = p.sfx || []; const k = b.dataset.k; const i = p.sfx.indexOf(k); if (i >= 0) p.sfx.splice(i, 1); else { p.sfx.push(k); AU.playSfx(k); } b.classList.toggle('on', p.sfx.includes(k)); });
      $('#sfxPrev', body).onclick = () => (p.sfx || []).forEach((k, i) => setTimeout(() => AU.playSfx(k), i * 600));
      $('#sfxOk', body).onclick = () => { persist(); closeSheet(); renderStory(); $(`.p[data-ci="${ci}"][data-pi="${pi}"]`)?.scrollIntoView({ block: 'center' }); };
    };
    const showTxt = () => {
      body.innerHTML = `<textarea class="inp" id="ptxt" style="min-height:200px">${esc(p.text)}</textarea><div class="row" style="margin-top:12px"><button class="btn ghost" id="pDel">${icon('trash')} Absatz löschen</button><button class="btn grow" id="pSave">Speichern</button></div><button class="list-btn" id="pAll" style="margin-top:12px">${icon('sparkle')} Etwas in der ganzen Geschichte ändern</button>`; $('#pAll', body).onclick = () => { closeSheet(); setTimeout(changeSheet, 300); };
      $('#pSave', body).onclick = () => { if (locked(s)) return; const nt = $('#ptxt', body).value; editChapter(s.chapters[ci], () => (p.text = nt)); persist(); closeSheet(); renderStory(); };
      $('#pDel', body).onclick = () => { if (locked(s)) return; editChapter(s.chapters[ci], (c) => c.paras.splice(pi, 1)); persist(); closeSheet(); renderStory(`#ch${ci}`); };
    };
    const showGo = () => { body.innerHTML = `<button class="btn block gold" id="rdHere">${icon('play')} Ab hier vorlesen</button>`; $('#rdHere', body).onclick = () => { closeSheet(); startReading(ci, pi); }; };
    const showWho = () => {
      const ch = s.chapters[ci]; const cfg = spCfg(); const cast = SP.buildCast(s, cfg.narrator); const now = SP.direct(s, cast, ci, { ...cfg, roles: true })[pi].segs.filter((x) => x.q); const qs = listQuotes(ch).filter((q) => q.pi === pi); const names = [...new Set([...cast.keys(), ...now.map((x) => x.who).filter(Boolean)])];
      body.innerHTML = qs.length ? qs.map((q, i) => { const cur = now.find((x) => x.a === q.a) || {}; return `<div class="castrow"><b style="font-weight:500">${esc(q.text.slice(0, 80))}</b><div class="row"><select class="inp grow" data-w="${i}" aria-label="Wer spricht">${names.map((n) => `<option ${n === cur.who ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><select class="inp grow" data-m="${i}" aria-label="Stimmung">${Object.entries(SP.MOODS).map(([k, m]) => `<option value="${k}" ${k === cur.mood ? 'selected' : ''}>${m.name}</option>`).join('')}</select></div></div>`; }).join('') + '<button class="btn block" id="wOk" style="margin-top:12px">Übernehmen</button>' : '<p class="muted">In diesem Absatz spricht nur die Erzählstimme.</p>';
      if ($('#wOk', body)) $('#wOk', body).onclick = () => { ch.regie = ch.regie || { n: ch.paras.length, list: [] }; qs.forEach((q, i) => { const w = $(`[data-w="${i}"]`, body).value, m = $(`[data-m="${i}"]`, body).value; const c = cast.get(w) || now.find((x) => x.who === w); ch.regie.list = ch.regie.list.filter((r) => !(r.pi === pi && r.a === q.a)); ch.regie.list.push({ pi, a: q.a, who: w, g: c?.g || SP.voiceById(c?.v).g, m }); }); persist(); closeSheet(); toast('Sprecher gemerkt.'); };
    };
    const map = { who: showWho, img: showImg, sfx: showSfx, txt: showTxt, go: showGo }; bindTabs(sh, (k) => map[k]()); showImg();
  });
}

/* ---------- Vorlesen ---------- */
function updateReadBtn() { const b = $('#tb_read'); if (!b) return; const on = !!S.reading; b.classList.toggle('on', on); b.innerHTML = `${icon(on ? 'pause' : 'play')}${on ? 'Pause' : story() && getPos(story().id) ? 'Weiter' : 'Vorlesen'}`; }
const RD = { timers: new Set(), cps: 14 };
function startReading(ci = 0, pi = 0, from = null) {
  stopReading(); const s = story(); const token = {}; S.reading = token; S.paused = false; S.pos = { ci, pi }; updateReadBtn();
  AU.initAudio(); if (S.settings.autoMusic && !AU.musicPlaying()) AU.playMusic(GENRES[s.genres[0]]?.music || S.settings.track);
  AU.duckMusic(true); if (S.settings.sp.screen !== false || S.settings.sp.engine === 'device') TTS.keepAwake(true); SP.session(true, s.title); readFlag(s.id); if (S.settings.sp.engine !== 'device') return performBook(s, token, ci, pi, from);
  const T = { ...DEF_SETTINGS.tts, ...S.settings.tts };
  // Ablaufliste: Kapitelüberschrift, Pausen, Absätze – wird lückenlos in die Sprachwarteschlange gespeist
  const items = [];
  for (let c = ci; c < s.chapters.length; c++) {
    if (pi === 0 || c > ci) { items.push({ kind: 'h', ci: c, text: `Kapitel ${c + 1}. ${s.chapters[c].title}.` }); if (T.chapterPause > 0) items.push({ kind: 'pause', ms: T.chapterPause }); }
    for (let p = c === ci ? pi : 0; p < s.chapters[c].paras.length; p++) { items.push({ kind: 'p', ci: c, pi: p, text: s.chapters[c].paras[p].text }); if (T.paraPause > 0) items.push({ kind: 'pause', ms: T.paraPause }); }
  }
  let next = 0, done = 0; const AHEAD = 3;
  const live = () => S.reading === token;
  const onStart = (it) => {
    if (!live()) return; it.t0 = performance.now();
    if (it.kind === 'h') { if (BK) { if (T.autoFlip) goPage(BK.L.paraPage[`h:${it.ci}`], T); } else $(`#ch${it.ci}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (it.kind !== 'p') return;
    S.pos = { ci: it.ci, pi: it.pi }; setPos(s.id, S.pos); readFlag(s.id); const key = `${it.ci}:${it.pi}`; const para = s.chapters[it.ci].paras[it.pi];
    if (S.settings.autoSfx) (para.sfx || []).forEach((k, n) => setTimeout(() => live() && AU.playSfx(k), n * 700));
    if (BK) {
      const segs = BK.L.segs[key] || [{ page: BK.L.paraPage[key], text: para.text }]; let off = 0; it.segs = segs.map((g) => { const o = off; off += TTS.speakable(g.text).length + 1; return { page: g.page, off: o }; });
      if (T.autoFlip) goPage(it.segs[0].page, T); BK.setHL(key);
      // Falls die Engine keine Positionsmeldungen liefert: Seitenwechsel nach geschätzter Sprechzeit
      it.segs.slice(1).forEach((g) => { const tm = setTimeout(() => { RD.timers.delete(tm); if (live() && !it.gotRange && T.autoFlip) goPage(g.page, T); }, (g.off / (RD.cps * T.rate)) * 1000); RD.timers.add(tm); });
    } else { const el = $(`.p[data-ci="${it.ci}"][data-pi="${it.pi}"]`); $$('.p.reading').forEach((x) => x.classList.remove('reading')); el?.classList.add('reading'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  };
  const onRange = (it, pos) => { if (!live() || !BK || !it.segs || !T.autoFlip) return; it.gotRange = true; let pg = it.segs[0].page; for (const g of it.segs) if (pos >= g.off - 2) pg = g.page; goPage(pg, T); };
  const finish = (ended) => { if (!live()) return; S.reading = null; RD.timers.forEach(clearTimeout); RD.timers.clear(); AU.duckMusic(false); TTS.keepAwake(false); SP.session(false); readFlag(null); $$('.p.reading').forEach((x) => x.classList.remove('reading')); if (BK) BK.setHL(null); updateReadBtn(); if (ended) { setPos(s.id, null); toast('Ende der Geschichte. ✨'); snd('done'); } };
  const feed = () => {
    while (live() && next < items.length && next - done < AHEAD) {
      const idx = next++; const it = items[idx];
      const h = { onStart: () => onStart(it), onRange: (a) => onRange(it, a), onDone: (type) => {
        if (type === 'stop' || !live()) return; done = Math.max(done, idx + 1);
        if (it.kind === 'p' && it.t0) { const sec = (performance.now() - it.t0) / 1000; if (sec > 2) RD.cps = RD.cps * 0.6 + (TTS.speakable(it.text).length / sec / T.rate) * 0.4; }
        if (done >= items.length) finish(true); else feed(); } };
      if (it.kind === 'pause') TTS.enqueueSilence(it.ms, h); else TTS.enqueue(it.text, T, h, idx === 0);
    }
  };
  if (!items.length) return finish(true); feed();
}
// Hörspiel: eigene Sprecherstimmen mit Rollen und Ausdruck; Umblättern satzgenau
// Lesestelle: satzgenau, je Buch dauerhaft gemerkt
const getPos = (id) => load('mbyou.pos', {})[id] || null;
function setPos(id, p) { const all = load('mbyou.pos', {}); if (p) all[id] = p; else delete all[id]; save('mbyou.pos', all); }
const readFlag = (id) => { try { id ? localStorage.setItem('mbyou.reading', JSON.stringify({ id, t: Date.now() })) : localStorage.removeItem('mbyou.reading'); } catch (e) {} };
function resumeReading() { const s = story(), p = getPos(s.id); if (!p || !s.chapters[p.ci]?.paras[p.pi]) return startReading(0, 0); return startReading(p.ci, p.pi, p.a || 0); }
async function regieFor(s, c, manual) { // Regie per KI für ein Kapitel (einmalig, wird im Buch gespeichert)
  const ch = s.chapters[c]; if (!ch || ch.regie || !S.settings.sp.autoRegie || ['off', 'local'].includes(S.settings.ai.provider) || !S.settings.sp.roles) return; const q = listQuotes(ch); if (!q.length || navigator.onLine === false) return; const ac = new AbortController(); const h = setTimeout(() => ac.abort(), manual ? 20000 : 90000);
  try { const list = []; for (let k = 0; k < q.length; k += 80) list.push(...await aiRegie({ ...S.settings.ai, once: true }, s, c, q.slice(k, k + 80), [...SP.buildCast(s, S.settings.sp.narrator).keys()], Object.keys(SP.MOODS), ac.signal)); if (!ch.regie) { ch.regie = { n: ch.paras.length, list }; saveStories(); } } catch (e) { console.warn('Regie', e.message); } finally { clearTimeout(h); }
}
function performBook(s, token, ci, pi, from) {
  const cfg = spCfg(); const live = () => S.reading === token; let lastKey = null;
  const end = () => { if (!live()) return false; stopReading(); return true; };
  SP.play(s, ci, pi, cfg, {
    onWait: (on) => { if (live()) speakerBar(on ? { wait: true } : null); },
    onNote: (t) => toast(t, 6000),
    onError: (e) => { if (end()) { snd('error'); toast(e.message, 7000); } },
    onCast: (r) => { if (JSON.stringify(r) !== JSON.stringify(s.castv)) { s.castv = r; saveStories(); } },
    beforeChapter: async (c, first) => { if (first) { if (!s.chapters[c].regie) speakerBar({ note: 'Die Regie verteilt die Rollen …' }); await regieFor(s, c, true); regieFor(s, c + 1); } else { await Promise.race([regieFor(s, c), pause(15000)]); regieFor(s, c + 1); } },
    onEnd: () => { if (end()) { setPos(s.id, null); toast('Ende der Geschichte. ✨'); snd('done'); } },
    onMark: (it, d) => {
      if (!live()) return; speakerBar({ who: it.head ? null : it.who, v: it.v, mood: it.q ? it.mood : null });
      if (it.head) { if (BK) { if (cfg.autoFlip) goPage(BK.L.paraPage[it.key], cfg); } else $(`#ch${it.ci}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      S.pos = { ci: it.ci, pi: it.pi, a: it.a }; setPos(s.id, S.pos); readFlag(s.id);
      if (it.key !== lastKey) { lastKey = it.key; const para = s.chapters[it.ci].paras[it.pi]; if (S.settings.autoSfx) (para.sfx || []).forEach((k, n) => setTimeout(() => live() && AU.playSfx(k), n * 700));
        if (BK) BK.setHL(it.key); else { $$('.p.reading').forEach((x) => x.classList.remove('reading')); const el = $(`.p[data-ci="${it.ci}"][data-pi="${it.pi}"]`); el?.classList.add('reading'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }
      if (BK && cfg.autoFlip) { const segs = BK.L.segs[it.key] || []; let off = 0; const pages = segs.map((g) => { const o = off; off += g.text.length + 1; return { page: g.page, off: o }; }); if (!pages.length) return;
        let pg = pages[0].page; pages.forEach((g) => { if (it.a >= g.off - 3) pg = g.page; else if (g.off < it.b - 2) { const tm = setTimeout(() => { RD.timers.delete(tm); if (live()) goPage(g.page, cfg); }, (d * (g.off - it.a) / (it.b - it.a)) * 1000); RD.timers.add(tm); } }); goPage(pg, cfg); }
    },
  }, from);
}
function speakerBar(o) { let b = $('#spk'); if (!o) return; if (!b) { b = document.createElement('div'); b.id = 'spk'; document.body.appendChild(b); } if (o.off) { b.remove(); return; }
  b.className = o.wait || o.note ? 'wait' : 'on'; b.textContent = o.note ? o.note : o.wait ? 'Die Sprecher machen sich bereit …' : (o.who || 'Erzählstimme') + (o.mood && o.mood !== 'neutral' ? ' · ' + SP.MOODS[o.mood].name : ''); }
// Nicht blockierendes Umblättern (Sprache läuft dabei weiter)
function goPage(page, T) {
  if (!BK || page === undefined || page === null) return; const f = BK.flip;
  if (page === f.current) return;
  if (f.isBusy()) { const tm = setTimeout(() => { RD.timers.delete(tm); goPage(page, T); }, 120); RD.timers.add(tm); return; }
  if (page === f.current + 1) f.next(T?.flipMs || 620, T?.flipSound === false); else f.goTo(page, false);
}
function stopReading() { if (!S.reading) return; S.reading = null; S.paused = false; RD.timers.forEach(clearTimeout); RD.timers.clear(); TTS.keepAwake(false); SP.stop(); SP.session(false); readFlag(null); speakerBar({ off: true }); TTS.stopSpeak(); AU.duckMusic(false); $$('.p.reading').forEach((x) => x.classList.remove('reading')); if (BK) BK.setHL(null); updateReadBtn(); }

/* ---------- Aktionen ---------- */
const ACTS = {
  theme: () => { const cur = document.documentElement.dataset.theme; S.settings.theme = cur === 'dark' ? 'light' : 'dark'; saveSettings(); applyTheme(); snd('toggle'); VIEWS[S.view](S.arg); },
  settings: () => go('settings'), about: () => go('about'),
  newStory: () => { S.draft = { hero: { name: '', gender: 'f', age: '', job: '', place: '', traits: '', hobby: '', dream: '', companion: '', keywords: '' }, genres: [], style: 'classic', length: 'medium', title: '', author: { name: '' }, mode: 'ai', pov: 'er', idea: '', cast: '' }; go('wizard', 0); },
  wizPrev: () => { snd('back'); VIEWS.wizard(S.wizStep - 1); $('#view').scrollTop = 0; },
  wizNext: async () => {
    const d = S.draft; const st = S.wizStep;
    if (st === 0 && !d.hero.name.trim()) { snd('error'); return toast('Bitte gib mindestens einen Namen ein.'); }
    if (st === 1 && !d.genres.length) { snd('error'); return toast('Wähle mindestens ein Genre.'); }
    if (st < 2) { snd('ok'); VIEWS.wizard(st + 1); $('#view').scrollTop = 0; return; }
    await createStory();
  },
  read: () => {
    if (S.reading) { stopReading(); toast('Pause. „Weiter“ liest genau hier weiter.'); return; }
    const s = story(), p = getPos(s.id); const here = () => { if (!BK) return null; const pg = BK.flip.current; const k = Object.keys(BK.L.paraPage).filter((x) => BK.L.paraPage[x] >= pg).sort((a, b) => BK.L.paraPage[a] - BK.L.paraPage[b] || (a.startsWith('h') ? -1 : 1))[0]; const m = k && k.match(/^(h:)?(\d+):?(\d+)?/); return m ? [+m[2], m[1] ? 0 : +m[3] || 0] : [0, 0]; };
    if (!p) return startReading(...(here() || [0, 0]));
    if (BK) { const pages = BK.pagesOf(`${p.ci}:${p.pi}`); if (!pages.includes(BK.flip.current) && BK.flip.current > 1) return openSheet(`<h2>Wo soll ich lesen?</h2><button class="btn gold block" id="rA">${icon('play')} Weiter, wo ich war (Kapitel ${p.ci + 1}, Seite ${(pages[0] ?? 0) + 1})</button><button class="btn ghost block" id="rB" style="margin-top:10px">Ab dieser Seite (${BK.flip.current + 1})</button>`, (sh) => { $('#rA', sh).onclick = () => { closeSheet(); resumeReading(); }; $('#rB', sh).onclick = () => { closeSheet(); startReading(...here()); }; }); }
    resumeReading();
  },
  viewMode: () => { S.settings.viewMode = S.settings.viewMode === 'book' ? 'scroll' : 'book'; saveSettings(); stopReading(); snd('page'); VIEWS.reader(); toast(S.settings.viewMode === 'book' ? 'Buch-Ansicht: wischen oder Seitenrand antippen zum Umblättern' : 'Scroll-Ansicht'); },
  importBook: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.html,.htm,.mbyou,.json,text/html,application/json'; i.onchange = async () => { const f = i.files[0]; if (!f) return; try { const txt = await f.text(); let list; try { const j = JSON.parse(txt); list = j.type === 'mbyou-library' ? j.stories : null; } catch (e) {} if (!list) list = [parseImport(txt)];
            list.forEach((st, k) => { st.id = 's' + Date.now().toString(36) + k; st.updated = Date.now(); if (!st.cover?.thumb) makeThumb(st); S.stories.push(st); }); saveStories(); toast(list.length > 1 ? `${list.length} Geschichten importiert.` : '„' + list[0].title + '“ importiert.'); snd('done'); VIEWS[S.view] && VIEWS[S.view](S.arg); } catch (e) { toast(e.message, 5000); } }; i.click(); },
  save: () => exportSheet(story()), files: () => go('files'),
  music: () => musicSheet(), cont: () => continueSheet(), design: () => designSheet(), bookx: () => bookSheet(), more: () => moreSheet(),
};


function newStoryObj(d, seed, mode) {
  return { id: 's' + seed, created: Date.now(), updated: Date.now(), seed, mode, hero: { ...d.hero }, genres: d.genres.slice(), style: d.style, length: d.length, pov: d.pov, idea: d.idea || '', cast: d.cast || '',
    title: d.title || '…', subtitle: '', chapters: [],
    author: { name: d.author.name || '', date: new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }), vita: '' },
    design: { ...DEF_DESIGN, ...suggestDesign(d.genres[0]) }, cover: { bg: suggestDesign(d.genres[0]).coverBg, frame: GENRES[d.genres[0]].frame, font: suggestDesign(d.genres[0]).headFont } };
}
async function createStory() {
  const d = S.draft; const useAI = S.settings.ai.provider !== 'off' && d.mode !== 'offline'; const seed = Date.now().toString(36);
  if (useAI) return aiCreate(d, seed);
  const L = loader('Deine Geschichte entsteht …', 'Figuren werden zum Leben erweckt'); snd('magic');
  try {
    await pause(900); L.set('Kapitel werden gesetzt …'); const res = generateStory({ hero: d.hero, genres: d.genres, style: d.style, length: d.length, title: d.title, seed }); await pause(500);
    const s = newStoryObj(d, seed, 'offline'); Object.assign(s, { title: res.title, chapters: res.chapters, ctxSnapshot: res.ctxSnapshot, usedKeys: res.usedKeys });
    s.chapters[0].paras[0].img = { genre: d.genres[0], seed: seed + 'open', frame: GENRES[d.genres[0]].frame, tone: 'gold' };
    makeThumb(s); S.stories.push(s); saveStories(); S.cur = s.id; L.close(); snd('done'); S.stack = [['home']]; go('reader', null, false);
  } catch (e) { L.close(); snd('error'); toast(e.message || 'Fehler beim Erzeugen', 5000); console.error(e); }
}

/* ---------- KI-Autor: Plan + Kapitel einzeln ---------- */
const countWords = (t) => (String(t).match(/\S+/g) || []).length;
// Bücher, an deren Text gerade eine Aufgabe arbeitet: lesen ja, Text ändern erst danach
const busy = new Map(); const locked = (s) => { if (!busy.has(s?.id)) return false; snd('error'); toast(`An diesem Buch wird gerade gearbeitet (${busy.get(s.id)}). Den Text kannst du danach wieder ändern.`, 5000); return true; };
const isOpen = (s) => S.view === 'reader' && S.cur === s.id;
const openBook = (s, at) => { stopReading(); S.cur = s.id; S.stack = [['home']]; go('reader', at || null, false); };
initJobs({ session: (...a) => SP.session(...a), notify: (...a) => SP.notifyDone(...a), small: () => { if (S.view === 'wizard') { S.stack = []; go('home', null, false); } toast('Läuft weiter. Antippen zeigt den Fortschritt.', 3000); } });
async function writeMissing(s, ui, signal) {
  const cfg = { ...S.settings.ai, _onStatus: (t) => ui.note(t) }; const total = s.plan.chapters.length;
  for (let i = s.chapters.length; i < total; i++) {
    ui.title('Der KI-Autor schreibt …'); ui.status(`Kapitel ${i + 1} von ${total}: „${s.plan.chapters[i].title}“`); ui.bar(i / total);
    const prev = s.chapters[i - 1] ? s.chapters[i - 1].paras.map((p) => p.text).join('\n\n') : '';
    const ch = await aiChapter(cfg, s.plan, i, prev, signal, (t) => ui.note('') || ui.words(`${countWords(t).toLocaleString('de-DE')} von ca. ${s.plan.words.toLocaleString('de-DE')} Wörtern`));
    const g = ch.genres?.[0] || s.genres[0];
    ch.paras[0].img = { genre: GENRES[g] ? g : s.genres[0], seed: s.seed + 'k' + i, frame: s.design.frame || GENRES[s.genres[0]].frame, tone: s.design.tone || 'gold' };
    if (s.plan.chapters[i].cont) ch.cont = true;
    s.chapters.push(ch); s.updated = Date.now(); saveStories();
  }
  ui.bar(1);
}
/** Führt eine KI-Aufgabe aus. S.bg sagt danach, ob sie zuletzt nur als kleine Anzeige lief (dann nicht ungefragt die Ansicht wechseln). */
async function aiRun(s, fn, keep = false, stopMsg = '', small = false, short = 'KI schreibt') {
  if (S.settings.ai.provider === 'local' && !(await kiReady())) return false;
  const ui = startJob('Der KI-Autor plant …', short); if (small) ui.shrink(); snd('magic'); busy.set(s.id, short);
  try { await ui.turn(S.settings.ai.provider === 'local' ? 'geraet' : 'ki'); await fn(ui, ui.signal); S.bg = ui.small; if (!unseen()) snd('done'); return true; }
  catch (e) {
    console.error(e); S.bg = ui.small; const was = ui.small; const stopped = ui.signal.aborted; if (!stopped) { snd('error'); await ui.attention('Schreiben angehalten, bitte antippen'); } ui.close(); busy.delete(s.id);
    if (stopped) { toast(stopMsg || 'Abgebrochen – bereits geschriebene Kapitel sind gespeichert. Weiter über ⋯ › „Fehlende Kapitel schreiben“.', 6000); return false; }
    const missing = keep ? 0 : s.plan ? s.plan.chapters.length - s.chapters.length : 0;
    const again = await askRetry(e.message || 'Fehler beim Schreiben', missing, s.plan?.chapters.length || 0);
    if (again) return aiRun(s, missing && s.plan ? (ui2, sig) => writeMissing(s, ui2, sig) : fn, keep, stopMsg, was, short);
    return false;
  }
  finally { ui.close(); busy.delete(s.id); }
}
/** Ist die KI auf dem Handy geladen? Sonst freundlich dorthin führen. */
async function kiReady() {
  let st = {}; try { st = await kiStatus(S.settings.ai.models.local); } catch (e) {} if (st.state === 'ready') return true;
  const busy = ['loading', 'paused', 'check'].includes(st.state);
  openSheet(`<h2>${busy ? 'Die KI wird noch geladen' : 'KI auf dem Handy laden'}</h2><p>${busy ? 'Sobald der Download fertig ist, kann es losgehen.' : 'Die kostenlose KI muss einmal heruntergeladen werden. Danach schreibt sie ohne Internet und ohne Schlüssel.'}</p><button class="btn gold block" id="kS">${busy ? 'Fortschritt ansehen' : 'Jetzt einrichten'}</button>`, (sh) => { $('#kS', sh).onclick = () => { closeSheet(); go('settings', 'ki'); }; });
  return false;
}
function askRetry(msg, missing, total) {
  return new Promise((res) => {
    let answered = false; const done = (v) => { if (answered) return; answered = true; closeSheet(); res(v); };
    openSheet(`<h2>Schreiben unterbrochen</h2><div class="age-gate" style="border-color:var(--gold);background:rgba(201,166,84,.08)">${esc(msg)}</div>
      ${missing ? `<p style="font-size:14px">Fertig: <b>${total - missing} von ${total}</b> Kapiteln – alles Geschriebene ist gespeichert. Es fehlen noch ${missing}.</p>` : ''}
      <p class="muted" style="font-size:12.5px">${/kontingent/i.test(msg) ? 'Bis dahin nimmt Google keine Aufträge mehr an.' : 'Meist ist der KI-Dienst nur kurz überlastet.'} „Weiterschreiben“ macht genau dort weiter, wo es aufgehört hat. Alternativ in den Einstellungen ein anderes Modell wählen.</p>
      ${S.settings.ai.provider !== 'local' && kiAvailable() ? `<button class="btn ghost block" id="rLocal" style="margin-top:12px">Mit der kostenlosen KI auf dem Handy weitermachen</button>` : ''}
      <div class="row" style="margin-top:12px"><button class="btn ghost grow" id="rLater">Später</button><button class="btn gold grow" id="rAgain">${icon('sparkle')} Weiterschreiben</button></div>`, (sh) => {
      $('#rAgain', sh).onclick = () => done(true); $('#rLater', sh).onclick = () => done(false);
      if ($('#rLocal', sh)) $('#rLocal', sh).onclick = async () => { S.settings.ai.provider = 'local'; saveSettings(); done(true); };
    });
    const sc = $('#scrim'); const once = () => { sc.removeEventListener('click', once); done(false); }; sc.addEventListener('click', once);
  });
}
async function aiCreate(d, seed) {
  const s = newStoryObj(d, seed, 'ai');
  await aiRun(s, async (ui, signal) => {
    ui.status('Figuren, Schauplätze und ein lückenloser Kapitelplan entstehen …');
    const plan = await aiPlan({ ...S.settings.ai, _onStatus: (t) => ui.note(t) }, { hero: d.hero, idea: d.idea, cast: d.cast, genres: d.genres, style: d.style, length: d.length, title: d.title, pov: d.pov }, signal, (t) => ui.words(`Plan: ${countWords(t)} Wörter`));
    s.plan = plan; s.title = d.title || plan.title || s.title; s.subtitle = plan.subtitle || '';
    S.stories.push(s); saveStories(); if (S.view === 'home') VIEWS.home();
    await writeMissing(s, ui, signal);
  });
  const fresh = () => { if (S.view === 'home') VIEWS.home(); };
  if (s.chapters.length && S.bg) { makeThumb(s); saveStories(); fresh(); doneNote(s.plan && s.chapters.length < s.plan.chapters.length ? `„${s.title}“: ${s.chapters.length} von ${s.plan.chapters.length} Kapiteln` : `„${s.title}“ ist fertig`, () => openBook(s), 'Lesen'); }
  else if (s.chapters.length) { makeThumb(s); saveStories(); S.cur = s.id; S.stack = [['home']]; go('reader', null, false); if (s.plan && s.chapters.length < s.plan.chapters.length) toast(`${s.chapters.length} von ${s.plan.chapters.length} Kapiteln fertig – Rest über ⋯ › „Fehlende Kapitel schreiben“.`, 6000); }
  else { S.stories = S.stories.filter((x) => x !== s); saveStories(); fresh(); }
}
function suggestDesign(g) {
  return ({ horror: { bg: 'stone', headFont: 'Creepster', font: 'IM Fell English', coverBg: 'leatherBl' }, comedy: { bg: 'halftone', headFont: 'Bangers', font: 'Lora', coverBg: 'halftone' }, romance: { bg: 'watercolorR', headFont: 'Great Vibes', font: 'Cormorant Garamond', coverBg: 'leatherRd' },
    erotic: { bg: 'velvet', headFont: 'Pinyon Script', font: 'Cormorant Garamond', coverBg: 'velvet' }, fantasy: { bg: 'parchment', headFont: 'Cinzel Decorative', font: 'EB Garamond', coverBg: 'leatherNv' }, scifi: { bg: 'circuit', headFont: 'Orbitron', font: 'Montserrat', coverBg: 'nebula' },
    crime: { bg: 'paper', headFont: 'Special Elite', font: 'Courier Prime', coverBg: 'graphite' }, thriller: { bg: 'concrete', headFont: 'Montserrat', font: 'Merriweather', coverBg: 'leatherBl' }, adventure: { bg: 'parchment', headFont: 'Abril Fatface', font: 'Lora', coverBg: 'leatherBr' },
    drama: { bg: 'linen', headFont: 'Playfair Display', font: 'Crimson Pro', coverBg: 'silkN' }, fairy: { bg: 'ivory', headFont: 'Uncial Antiqua', font: 'EB Garamond', coverBg: 'velvetG' }, western: { bg: 'sand', headFont: 'Abril Fatface', font: 'Special Elite', coverBg: 'leatherBr' },
    mystery: { bg: 'damaskL', headFont: 'IM Fell English', font: 'Libre Baskerville', coverBg: 'damask' }, historical: { bg: 'parchment', headFont: 'Cinzel', font: 'IM Fell English', coverBg: 'leatherBr' }, dystopia: { bg: 'concrete', headFont: 'Orbitron', font: 'Josefin Sans', coverBg: 'graphite' },
    kids: { bg: 'watercolorB', headFont: 'Bangers', font: 'Lora', coverBg: 'watercolorB' }, poetic: { bg: 'watercolorG', headFont: 'Pinyon Script', font: 'Cormorant Garamond', coverBg: 'silk' }, satire: { bg: 'paper', headFont: 'Abril Fatface', font: 'Libre Baskerville', coverBg: 'deco' }, biography: { bg: 'linen', headFont: 'Playfair Display', font: 'Crimson Pro', coverBg: 'leatherNv' } }[g]) || { bg: 'parchment', headFont: 'Cinzel', font: 'EB Garamond', coverBg: 'leatherNv' };
}

/* ---------- Fortsetzen ---------- */
function continueSheet() {
  const s = story(); const c = { genres: s.genres.slice(), style: s.style, text: '', person: '', place: '', size: 'short' };
  openSheet(`<h2>Geschichte weiterentwickeln</h2><p class="muted" style="margin-top:-6px;font-size:13px">Füge neue Genres, Ereignisse, Figuren oder Orte hinzu – die Geschichte baut darauf auf.</p>
    <div class="sec-title">Genres für die nächsten Kapitel</div><div class="chips" id="cg">${Object.entries(GENRES).map(([k, g]) => `<button class="chip ${c.genres.includes(k) ? 'on' : ''}" data-g="${k}">${g.icon} ${g.name}</button>`).join('')}</div>
    <div class="sec-title">Neue Angaben</div>
    <label class="f"><span>Was passiert als Nächstes?</span><textarea class="inp" id="cText" placeholder="z. B. Ein Sturm zieht auf und ein altes Geheimnis kommt ans Licht"></textarea></label>
    <div class="grid2"><label class="f"><span>Neue Figur</span><input class="inp" id="cPerson" placeholder="z. B. eine Kapitänin namens Ida"></label><label class="f"><span>Neuer Ort</span><input class="inp" id="cPlace" placeholder="z. B. Lissabon"></label></div>
    <label class="f"><span>Stil ab jetzt</span><select class="inp" id="cStyle">${Object.entries(STYLES).map(([k, x]) => `<option value="${k}" ${k === c.style ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
    <label class="f"><span>Umfang der Fortsetzung</span><div class="seg" id="cSize"><button data-k="short" class="on">1 Kapitel</button><button data-k="medium">2 Kapitel</button><button data-k="long">3 Kapitel</button></div></label>
    <button class="btn gold block" id="cGo">${icon('sparkle')} Weiterschreiben</button>`, (sh) => {
    $$('#cg .chip', sh).forEach((b) => b.onclick = () => toggleGenre(b.dataset.g, c.genres, () => b.classList.toggle('on', c.genres.includes(b.dataset.g))));
    $$('#cSize button', sh).forEach((b) => b.onclick = () => { c.size = b.dataset.k; $$('#cSize button', sh).forEach((x) => x.classList.toggle('on', x === b)); });
    $('#cGo', sh).onclick = async () => {
      if (locked(s)) return; if (!c.genres.length) return toast('Mindestens ein Genre wählen.');
      Object.assign(c, { text: $('#cText', sh).value, person: $('#cPerson', sh).value, place: $('#cPlace', sh).value, style: $('#cStyle', sh).value });
      closeSheet(); const start = s.chapters.length;
      if (s.mode === 'ai' && S.settings.ai.provider !== 'off') {
        const ok = await aiRun(s, async (ui, signal) => { ui.status('Die Fortsetzung wird schlüssig geplant …'); s.plan = await aiPlanContinuation({ ...S.settings.ai, _onStatus: (t) => ui.note(t) }, s, c, signal); s.plan.chapters.slice(start).forEach((x) => (x.cont = true)); persist(); await writeMissing(s, ui, signal); });
        s.genres = [...new Set([...s.genres, ...c.genres])]; s.continuations = [...(s.continuations || []), c]; persist();
        if (s.chapters.length > start) { if (S.bg || !isOpen(s)) doneNote(`„${s.title}“ geht weiter`, () => openBook(s, `#ch${start}`), 'Lesen'); else VIEWS.reader(`#ch${start}`); } return;
      }
      const L = loader('Die Geschichte wächst …', 'neue Wendungen werden eingewoben'); snd('magic');
      try {
        let res;
        { await pause(800); res = continueStory(s, c); s.ctxSnapshot = res.ctxSnapshot; s.usedKeys = res.usedKeys; }
        const ng = c.genres.find((g) => !s.genres.includes(g)) || c.genres[0];
        res.chapters.forEach((ch) => (ch.cont = true)); s.chapters.push(...res.chapters);
        s.genres = [...new Set([...s.genres, ...c.genres])]; s.continuations = [...(s.continuations || []), c];
                s.chapters[start].paras[Math.min(1, s.chapters[start].paras.length - 1)].img = { genre: ng, seed: s.seed + 'c' + start, frame: s.design.frame, tone: s.design.tone };
        persist(); L.close(); snd('done'); VIEWS.reader(`#ch${start}`);
      } catch (e) { L.close(); snd('error'); toast(e.message, 5000); }
    };
  });
}

/* ---------- Mehr: Länge, Auto-Effekte, Löschen ---------- */
function moreSheet() {
  const s = story();
  openSheet(`<h2>Geschichte</h2>
    <button class="btn gold block" id="mChange">${icon('sparkle')} Geschichte ändern</button><p class="muted" style="font-size:12px;margin:6px 2px 0">Sag oder schreib, was anders sein soll. Die ganze Geschichte wird daran angepasst.</p>
    <div class="sec-title">Länge ändern</div><div class="seg" id="mLen">${Object.entries(LENGTHS).map(([k, l]) => `<button data-k="${k}" class="${s.length === k ? 'on' : ''}">${l.name}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px">${s.mode === 'ai' ? 'Das Buch wird vom KI-Autor in der neuen Länge komplett neu geschrieben.' : 'Der Grundteil wird in der neuen Länge neu erzählt. Deine Fortsetzungen bleiben erhalten.'}</p>
    ${s.plan && s.chapters.length < s.plan.chapters.length ? `<button class="list-btn" id="mMiss">${icon('sparkle')} Fehlende Kapitel schreiben (${s.plan.chapters.length - s.chapters.length})</button>` : ''}
    <button class="list-btn" id="mRep">${icon('edit')} Wort im ganzen Buch ersetzen</button>
    <button class="list-btn" id="mLex">${icon('mic')} Aussprache-Wörterbuch</button>
    <button class="list-btn" id="mRestart">${icon('play')} Vorlesen von vorn beginnen</button>
    <button class="list-btn" id="mJump">${icon('book')} Inhaltsverzeichnis / zu Seite springen</button>
    <button class="list-btn" id="mSfx">${icon('sound')} Soundeffekte automatisch vorschlagen</button>
    <button class="list-btn" id="mImg">${icon('image')} Illustration an jeden Kapitelanfang</button>
    <button class="list-btn" id="mClr">${icon('trash')} Alle Effekte & Grafiken entfernen</button>
    <button class="list-btn" id="mTitle">${icon('edit')} Titel bearbeiten</button>
    <button class="list-btn" id="mTxt">${icon('share')} Als Text teilen</button>
    <button class="list-btn" id="mDel" style="color:var(--danger)">${icon('trash')} Geschichte löschen</button>`, (sh) => {
    $('#mChange', sh).onclick = () => { closeSheet(); setTimeout(changeSheet, 300); };
    $$('#mLen button', sh).forEach((b) => b.onclick = async () => {
      const len = b.dataset.k; if (len === s.length || locked(s)) return; closeSheet();
      if (s.mode === 'ai' && S.settings.ai.provider !== 'off') {
        if (!confirm(`Das Buch in „${LENGTHS[len].name}“ komplett neu schreiben? Das dauert einige Minuten.`)) return;
        const d = { ...JSON.parse(JSON.stringify(s)), id: 's' + Date.now().toString(36), title: s.title + ' (neue Fassung)', chapters: [], length: len, castv: null, created: Date.now(), updated: Date.now() }; busy.set(s.id, 'neue Länge');
        await aiRun(d, async (ui, signal) => { ui.status('Neuer Kapitelplan …'); d.plan = await aiPlan({ ...S.settings.ai, _onStatus: (t) => ui.note(t) }, { hero: s.hero, idea: s.idea, cast: s.cast, genres: s.genres, style: s.style, length: len, title: s.title, pov: s.pov, rules: s.rules }, signal); if (!S.stories.includes(d)) S.stories.push(d); saveStories(); if (S.view === 'home') VIEWS.home(); await writeMissing(d, ui, signal); }); busy.delete(s.id);
        const out = () => { S.stories = S.stories.filter((x) => x !== d); saveStories(); if (S.view === 'home') VIEWS.home(); };
        if (!d.chapters.length) return out(); if (d.chapters.length < d.plan.chapters.length) { makeThumb(d); saveStories(); if (S.view === 'home') VIEWS.home(); return toast('Die neue Fassung ist noch unvollständig. Sie liegt als eigenes Buch in der Bibliothek, das alte bleibt erhalten.', 7000); }
        const take = () => { stopReading(); out(); Object.assign(s, { chapters: d.chapters, plan: d.plan, length: len, castv: null }); setPos(s.id, null); s.updated = Date.now(); saveStories(); openBook(s); }; if (S.bg) doneNote(`„${s.title}“ in neuer Länge`, take, 'Übernehmen'); else take(); return;
      }
      const L = loader('Neu erzählt in „' + LENGTHS[len].name + '“ …');
      try {
        const conts = s.chapters.filter((c) => c.cont); let res;
        { await pause(600); res = generateStory({ hero: s.hero, genres: s.genres.slice(0, Math.max(1, s.genres.length - (s.continuations?.length ? 1 : 0))), style: s.style, length: len, title: s.title, seed: s.seed }); s.ctxSnapshot = res.ctxSnapshot; s.usedKeys = res.usedKeys; }
        res.chapters[0].paras[0].img = { genre: s.genres[0], seed: s.seed + 'open', frame: s.design.frame, tone: s.design.tone };
        s.chapters = [...res.chapters, ...conts]; s.length = len; persist(); L.close(); snd('done'); VIEWS.reader();
      } catch (e) { L.close(); toast(e.message, 5000); }
    });
    if ($('#mMiss', sh)) $('#mMiss', sh).onclick = async () => { if (locked(s)) return; closeSheet(); const n0 = s.chapters.length; await aiRun(s, (ui, signal) => writeMissing(s, ui, signal)); s.updated = Date.now(); saveStories(); if (s.chapters.length > n0) { if (S.bg || !isOpen(s)) doneNote(`„${s.title}“: ${s.chapters.length - n0} neue Kapitel`, () => openBook(s, `#ch${n0}`), 'Lesen'); else VIEWS.reader(`#ch${n0}`); } };
    $('#mRep', sh).onclick = () => { closeSheet(); setTimeout(replaceSheet, 300); }; $('#mLex', sh).onclick = () => { closeSheet(); setTimeout(lexSheet, 300); }; $('#mRestart', sh).onclick = () => { closeSheet(); setPos(s.id, null); if (BK) BK.flip.goTo(BK.L.chapterPage[0], false); startReading(0, 0); };
    $('#mJump', sh).onclick = () => { closeSheet(); setTimeout(jumpSheet, 300); };
    $('#mSfx', sh).onclick = () => { let n = 0; s.chapters.forEach((c) => c.paras.forEach((p) => { const t = p.text.toLowerCase(); p.sfx = p.sfx || []; for (const [k, ws] of Object.entries(SFX_WORDS)) if (p.sfx.length < 2 && !p.sfx.includes(k) && ws.some((w) => t.includes(w))) { p.sfx.push(k); n++; } })); persist(); closeSheet(); renderStory(); snd('magic'); toast(`${n} Soundeffekte passend gesetzt.`); };
    $('#mImg', sh).onclick = () => { s.chapters.forEach((c, i) => { if (!c.paras.some((p) => p.img)) c.paras[0].img = { genre: c.genres?.[0] || s.genres[0], seed: s.seed + 'k' + i, frame: s.design.frame, tone: s.design.tone }; }); persist(); closeSheet(); renderStory(); snd('magic'); };
    $('#mClr', sh).onclick = () => { s.chapters.forEach((c) => c.paras.forEach((p) => { p.sfx = []; p.img = null; })); persist(); closeSheet(); renderStory(); };
    $('#mTitle', sh).onclick = () => { closeSheet(); setTimeout(() => openSheet(`<h2>Titel bearbeiten</h2><label class="f"><span>Titel</span><input class="inp" id="tN" value="${esc(s.title)}"></label><button class="btn gold block" id="tOk">Speichern</button>`, (x) => { $('#tOk', x).onclick = () => { const t = $('#tN', x).value.trim(); if (!t) return toast('Bitte einen Titel eingeben.'); s.title = t; makeThumb(s); persist(); closeSheet(); VIEWS.reader(); }; }), 300); };
    $('#mTxt', sh).onclick = async () => { const txt = `${s.title}\n${s.author?.name ? 'von ' + s.author.name + '\n' : ''}\n` + s.chapters.map((c, i) => `Kapitel ${i + 1}: ${c.title}\n\n${c.paras.map((p) => p.text).join('\n\n')}`).join('\n\n\n'); await saveFile(s.title.replace(/\W+/g, '_') + '.txt', btoa(unescape(encodeURIComponent(txt))), 'text/plain'); };
    $('#mDel', sh).onclick = () => { if (locked(s)) return; if (confirm('Diese Geschichte wirklich löschen?')) { S.stories = S.stories.filter((x) => x.id !== s.id); saveStories(); closeSheet(); S.stack = []; go('home', null, false); } };
  });
}

/* ---------- Die ganze Geschichte nachträglich ändern ---------- */
// Gearbeitet wird an einer Kopie; erst das fertige Ergebnis ersetzt das Buch. Der Zwischenstand und die vorige Fassung werden gemerkt.
const stampOf = (s) => { let h = 7; for (const c of s.chapters) for (const q of c.paras) for (let i = 0; i < q.text.length; i++) h = (h * 31 + q.text.charCodeAt(i)) | 0; return h; };
const jobOf = (s) => { const j = load('mbyou.rev', null); return j && j.id === s.id && j.stamp === stampOf(s) ? j : null; };
const undoOf = (s) => { const u = load('mbyou.undo', null); return u && u.id === s.id ? u : null; };
const keepJob = (j) => { try { j ? localStorage.setItem('mbyou.rev', JSON.stringify(j)) : localStorage.removeItem('mbyou.rev'); } catch (e) { try { localStorage.removeItem('mbyou.rev'); } catch (x) {} } };
let undoMem = null;
function undoChange(s) { if (locked(s)) return; const u = undoMem?.id === s.id ? undoMem : undoOf(s); if (!u) return; stopReading(); const o = JSON.parse(u.json); Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, o); undoMem = null; try { localStorage.removeItem('mbyou.undo'); } catch (e) {} setPos(s.id, null); persist(); closeSheet(); VIEWS.reader(); toast('Die vorige Fassung ist wieder da.', 4000); }
function changeSheet() {
  const s = story(); if (locked(s)) return; const open = jobOf(s), un = undoMem?.id === s.id ? undoMem : undoOf(s);
  if (S.settings.ai.provider === 'off') return openSheet(`<h2>Geschichte ändern</h2><p>Damit sich eine Änderung sinnvoll auf alle Kapitel auswirkt, muss die Geschichte verstanden und umgeschrieben werden. Das kann nur der <b>KI-Autor</b>, zum Beispiel Google Gemini.</p><button class="btn gold block" id="gS">${icon('settings')} KI-Autor einrichten</button><button class="btn ghost block" id="gR" style="margin-top:10px">Nur ein Wort im ganzen Buch ersetzen</button>`, (sh) => { $('#gS', sh).onclick = () => { closeSheet(); go('settings'); }; $('#gR', sh).onclick = () => { closeSheet(); setTimeout(replaceSheet, 300); }; });
  openSheet(`<h2>Geschichte ändern</h2><p class="muted" style="font-size:13px;margin-top:-6px">Beschreibe, was anders sein soll. Die KI passt alle betroffenen Stellen in allen Kapiteln an, der übrige Text bleibt, wie er ist.</p>
    ${open ? `<div class="card" style="margin-bottom:14px"><p style="margin:0 0 10px;font-size:14px">${open.done ? 'Fertig, noch nicht übernommen' : 'Angefangen'}: „${esc(open.wish.slice(0, 160))}“</p><button class="btn gold block" id="hC">${open.done ? 'Übernehmen' : 'Fortsetzen'}</button></div>` : ''}
    <label class="f"><span>Was soll anders sein?</span><textarea class="inp" id="hW" style="min-height:120px" placeholder="z. B. Der magische Besen kann nicht sprechen."></textarea></label>
    <button class="btn gold block" id="hGo">${icon('sparkle')} Ganze Geschichte anpassen</button>
    <p class="muted" style="font-size:12px;margin-top:10px">Dauert je nach Länge einige Minuten. Die jetzige Fassung wird aufgehoben, du kannst danach zurück.</p>
    ${s.rules?.length ? `<div class="sec-title">Gilt in diesem Buch</div>${s.rules.map((r, i) => `<div class="castrow row"><span class="grow" style="font-size:14px">${esc(r)}</span><button class="btn ghost small" data-r="${i}" aria-label="Vorgabe entfernen">${icon('trash')}</button></div>`).join('')}<p class="muted" style="font-size:12px">Auch neue Kapitel halten sich daran. Entfernen ändert den geschriebenen Text nicht.</p>` : ''}
    ${un ? '<button class="btn ghost block" id="hU" style="margin-top:12px">Vorige Fassung zurückholen</button>' : ''}`, (sh) => {
    $('#hGo', sh).onclick = () => { const w = $('#hW', sh).value.trim(); if (w.length < 4) return toast('Bitte beschreibe kurz, was anders sein soll.'); closeSheet(); changeStory(s, { id: s.id, stamp: stampOf(s), wish: w, step: 0, log: {} }); };
    if ($('#hC', sh)) $('#hC', sh).onclick = () => { closeSheet(); changeStory(s, open); };
    $$('[data-r]', sh).forEach((b) => b.onclick = () => { s.rules.splice(b.dataset.r, 1); if (s.plan) s.plan.rules = s.rules; persist(); closeSheet(); setTimeout(changeSheet, 300); });
    if ($('#hU', sh)) $('#hU', sh).onclick = () => { if (!un.stamp || un.stamp === s.updated || confirm('Spätere Bearbeitungen gehen dabei verloren. Trotzdem zurück?')) undoChange(s); };
  });
}
async function changeStory(s, job) {
  let left = job.left || []; S.bg = false;
  const ok = job.done || await aiRun(s, async (ui, signal) => {
    const cfg = { ...S.settings.ai, _onStatus: (t) => ui.note(t) }; const clear = (t) => { ui.note(''); ui.words(t ? `${countWords(t).toLocaleString('de-DE')} Wörter geschrieben` : ''); };
    ui.title('Die Geschichte wird angepasst …');
    if (!job.plan) { ui.status('Das Buch wird gelesen und die Folgen deiner Änderung werden durchdacht …'); Object.assign(job, await aiRevisePlan(cfg, s, job.wish, signal, () => clear(''))); job.chapters = JSON.parse(JSON.stringify(s.chapters)); keepJob(job); }
    const draft = { ...s, chapters: job.chapters }; const N = draft.chapters.length; const fix = async (i, focus) => { const e = await aiReviseChapter(cfg, draft, job, i, focus, signal, clear); const n = applyEdits(draft.chapters[i], e); job.log[i] = (job.log[i] || 0) + n; };
    while (job.step < N) { const i = job.step; clear(''); ui.bar((i + 1) / (N + 3)); ui.status(`Kapitel ${i + 1} von ${N}: „${draft.chapters[i].title}“`); await fix(i); if (job.plan.chapters[i]?.title) draft.chapters[i].title = job.plan.chapters[i].title; job.step++; keepJob(job); }
    ui.bar((N + 1) / (N + 3)); clear(''); ui.status('Das ganze Buch wird noch einmal gegengelesen …');
    left = await aiReviseCheck(cfg, draft, job, signal);
    if (left.length) {
      const by = new Map(); left.forEach((p) => by.set(p.chapter - 1, [...(by.get(p.chapter - 1) || []), p.problem])); let k = 0;
      for (const [i, ps] of [...by].sort((a, b) => a[0] - b[0])) { ui.status(`Letzte Unstimmigkeiten: Kapitel ${i + 1} (${++k} von ${by.size})`); await fix(i, ps.join(' | ')); } keepJob(job);
      ui.bar((N + 2) / (N + 3)); clear(''); ui.status('Letzte Kontrolle …'); left = await aiReviseCheck(cfg, draft, job, signal);
    }
    ui.bar(1);
  }, true, 'Angehalten. Dein Buch ist unverändert. Fortsetzen über ⋯ › „Geschichte ändern“.', false, 'KI ändert');
  if (!ok) { // Alle Kapitel sind schon angepasst, nur das Gegenlesen fehlt: nicht umsonst gearbeitet haben
    if (!job.chapters || job.step < job.chapters.length) return;
    const take = await new Promise((res) => { setTimeout(() => openSheet(`<h2>Fast fertig</h2><p>Alle Kapitel sind angepasst. Es fehlt nur das letzte Gegenlesen.</p><button class="btn gold block" id="fY">Jetzt so übernehmen</button><button class="btn ghost block" id="fN" style="margin-top:10px">Später fertig gegenlesen</button>`, (sh) => { $('#fY', sh).onclick = () => { closeSheet(); res(true); }; $('#fN', sh).onclick = () => { closeSheet(); res(false); }; }), 400); });
    if (!take) return; S.bg = false;
  }
  // Lief es nebenbei, erst auf Wunsch übernehmen, damit dir beim Lesen nicht der Text wechselt
  if (ok && !job.done) { job.done = true; job.left = left; keepJob(job); } if (S.bg || !isOpen(s)) { S.bg = false; await new Promise((res) => doneNote(`Änderung an „${s.title}“ ist fertig`, res, 'Übernehmen')); if (!S.stories.includes(s) || stampOf(s) !== job.stamp) return toast('Das Buch wurde inzwischen geändert, die Anpassung passt nicht mehr.', 6000); }
  stopReading(); const was = JSON.stringify(s); const p = job.plan; const oldTitle = s.title;
  Object.assign(s, { chapters: job.chapters, rules: job.rules, title: job.title || s.title, subtitle: job.subtitle || s.subtitle }); if (job.blurb && s.blurb) s.blurb = job.blurb; if (job.summary && s.summary) s.summary = job.summary;
  if (s.plan) s.plan = { ...p, title: s.title, rules: job.rules };
  const q = getPos(s.id); if (q) setPos(s.id, s.chapters[q.ci]?.paras[q.pi] ? { ...q, a: 0 } : null);
  if (s.title !== oldTitle) makeThumb(s); persist(); keepJob(null); undoMem = { id: s.id, stamp: s.updated, json: was }; try { localStorage.setItem('mbyou.undo', JSON.stringify(undoMem)); } catch (e) { try { localStorage.removeItem('mbyou.undo'); } catch (x) {} }
  openBook(s); const hit = s.chapters.map((c, i) => [c, job.log[i] || 0, i]).filter((x) => x[1]);
  setTimeout(() => openSheet(`<h2>Geschichte angepasst</h2><p>${esc(job.understood)}</p>${hit.length ? hit.map(([c, n, i]) => `<button class="list-btn" data-c="${i}">${icon('book')} <span>Kapitel ${i + 1}: ${esc(c.title)}<br><small class="muted">${n} ${n === 1 ? 'Absatz' : 'Absätze'} geändert</small></span></button>`).join('') : '<p class="muted">Im Text war nichts zu ändern. Die Vorgabe gilt für neue Kapitel.</p>'}
    ${left.length ? `<div class="sec-title">Bitte selbst ansehen</div>${left.slice(0, 6).map((x) => `<p style="font-size:13.5px;margin:6px 0">Kapitel ${x.chapter}: ${esc(x.problem)}</p>`).join('')}` : ''}
    <div class="row" style="margin-top:14px"><button class="btn ghost grow" id="kU">Rückgängig</button><button class="btn gold grow" id="kOk">Behalten</button></div>`, (sh) => {
    $('#kOk', sh).onclick = closeSheet; $('#kU', sh).onclick = () => undoChange(s); $$('[data-c]', sh).forEach((b) => b.onclick = () => { closeSheet(); renderStory(`#ch${b.dataset.c}`); });
  }), 400);
}

/* ---------- Wort ersetzen & Aussprache ---------- */
let undoRep = null;
function replaceSheet() {
  const s = story(); openSheet(`<h2>Wort im ganzen Buch ersetzen</h2><label class="f"><span>Falsch geschrieben</span><input class="inp" id="rF" autocapitalize="off" autocomplete="off" placeholder="z. B. Geradorf"></label><label class="f"><span>Richtig</span><input class="inp" id="rT" autocapitalize="off" autocomplete="off" placeholder="z. B. Gersdorf"></label>
    <label class="row" style="margin:6px 0"><input type="checkbox" id="rW" checked> <span>Nur ganze Wörter</span></label><label class="row" style="margin:6px 0"><input type="checkbox" id="rC" checked> <span>Groß- und Kleinschreibung beachten</span></label>
    <p id="rN" class="muted" style="font-size:13px;min-height:1.4em"></p><button class="btn gold block" id="rGo" disabled>Überall ersetzen</button>${undoRep?.id === s.id ? '<button class="btn ghost block" id="rU" style="margin-top:10px">Letztes Ersetzen rückgängig machen</button>' : ''}
    <p class="muted" style="font-size:12px;margin-top:12px">Ersetzt im Text, in Titeln, bei den Figuren und im Klappentext. Klingt ein Wort nur falsch, nutze das Aussprache-Wörterbuch.</p>`, (sh) => {
    const re = () => wordRx($('#rF', sh).value.trim(), $('#rW', sh).checked, $('#rC', sh).checked); const cnt = () => { const f = $('#rF', sh).value.trim(); const n = f ? countWord(s, re()) : 0; $('#rN', sh).textContent = f ? (n ? `${n}-mal gefunden.` : 'Kommt im Buch nicht vor.') : ''; $('#rGo', sh).disabled = !n || !$('#rT', sh).value.trim(); return n; };
    ['rF', 'rT', 'rW', 'rC'].forEach((i) => ($('#' + i, sh).oninput = cnt));
    $('#rGo', sh).onclick = () => { if (locked(s)) return; stopReading(); const n = cnt(); undoRep = { id: s.id, json: JSON.stringify(s) }; replaceWord(s, re(), $('#rT', sh).value.trim()); makeThumb(s); persist(); closeSheet(); VIEWS.reader(); snd('ok'); toast(`${n} Stellen ersetzt.`, 4000); };
    if ($('#rU', sh)) $('#rU', sh).onclick = () => { stopReading(); const o = JSON.parse(undoRep.json); Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, o); undoRep = null; persist(); closeSheet(); VIEWS.reader(); toast('Rückgängig gemacht.'); };
  });
}
function lexSheet() {
  const st = S.settings; st.lex = st.lex || []; const upd = () => { saveSettings(); SP.setLexicon(st.lex); };
  openSheet(`<h2>Aussprache-Wörterbuch</h2><p class="muted" style="font-size:13px;margin-top:-6px">Spricht die Stimme ein Wort falsch, schreib hier, wie es klingen soll. Der Buchtext bleibt unverändert. Beispiel: „Chor“ klingt wie „Kohr“.</p>
    <label class="f"><span>Wort im Buch</span><input class="inp" id="lW" autocapitalize="off" autocomplete="off"></label><label class="f"><span>Klingt wie</span><div class="row"><input class="inp grow" id="lS" autocapitalize="off" autocomplete="off"><button class="btn ghost small" id="lP" aria-label="Anhören">${icon('play')}</button></div></label><button class="btn block" id="lA">Merken</button><div id="lL" style="margin-top:14px"></div>`, (sh) => {
    const hear = async (w) => { if (!w) return; stopReading(); AU.duckMusic(true); try { await SP.sample(`${w}. Da ist das Wort ${w} im Satz.`, st.sp.narrator, 'neutral', spCfg(), { onEnd: () => AU.duckMusic(false) }); } catch (e) { AU.duckMusic(false); toast(e.message, 5000); } };
    const list = () => { $('#lL', sh).innerHTML = st.lex.map((e, i) => `<div class="castrow row"><span class="grow"><b style="display:inline">${esc(e.w)}</b> klingt wie ${esc(e.s)}</span><button class="btn ghost small" data-p="${i}" aria-label="Anhören">${icon('play')}</button><button class="btn ghost small" data-d="${i}" aria-label="Löschen">${icon('trash')}</button></div>`).join(''); $$('[data-p]', sh).forEach((b) => b.onclick = () => hear(st.lex[b.dataset.p].w)); $$('[data-d]', sh).forEach((b) => b.onclick = () => { st.lex.splice(b.dataset.d, 1); upd(); list(); }); };
    $('#lP', sh).onclick = () => hear($('#lS', sh).value.trim() || $('#lW', sh).value.trim()); $('#lA', sh).onclick = () => { const w = $('#lW', sh).value.trim(), x = $('#lS', sh).value.trim(); if (!w || !x) return toast('Bitte beide Felder ausfüllen.'); st.lex = st.lex.filter((e) => e.w !== w); st.lex.unshift({ w, s: x }); upd(); $('#lW', sh).value = $('#lS', sh).value = ''; list(); snd('ok'); }; list();
  });
}

/* ---------- Hörbuch speichern ---------- */
function audiobookSheet(s) {
  const c = S.settings.sp; const words = (i) => countWords(s.chapters[i].paras.map((p) => p.text).join(' ')); const mins = (n) => Math.max(1, Math.round(n / 125 / (c.rate / 0.94)));
  openSheet(`<h2>Hörbuch speichern</h2><p class="muted" style="font-size:13px;margin-top:-6px">Mit denselben Sprechern und Rollen wie beim Vorlesen, als Tondatei (.m4a) für jeden Player. Musik ist nicht enthalten.</p>
    <label class="f"><span>Dateiname</span><input class="inp" id="aN" value="${esc(safeName(s.title))}"></label><label class="f"><span>Umfang</span><select class="inp" id="aC"><option value="all">Ganzes Buch (etwa ${mins(s.chapters.reduce((a, _, i) => a + words(i), 0))} Minuten Hörzeit)</option>${s.chapters.map((x, i) => `<option value="${i}">Kapitel ${i + 1}: ${esc(x.title)} (etwa ${mins(words(i))} Min.)</option>`).join('')}</select></label>
    ${c.engine === 'studio' ? '<p class="muted" style="font-size:12.5px">Studio-Sprecher: Jeder noch nicht gehörte Abschnitt verbraucht Gemini-Kontingent.</p>' : ''}<p class="muted" style="font-size:12.5px">Das Handy rechnet dabei eine Weile. Du kannst währenddessen lesen, die App verlassen oder den Bildschirm ausschalten. Den Ordner dafür legst du unter Einstellungen › Speicherort fest. Im Kühlmodus (Klang › Sprecher) dauert es länger, bleibt aber kühler.</p><button class="btn gold block" id="aGo">${icon('sound')} Hörbuch erstellen</button>`, (sh) => {
    $('#aGo', sh).onclick = () => { const v = $('#aC', sh).value; let n = safeName($('#aN', sh).value); if (v !== 'all') n += `_Kapitel_${+v + 1}`; closeSheet(); stopReading(); AU.stopMusic(); makeAudiobook(s, v === 'all' ? s.chapters.map((_, i) => i) : [+v], n); };
  });
}
async function makeAudiobook(src, chs, base) {
  if (S.settings.sp.engine === 'device') return toast('Handystimmen lassen sich nicht aufnehmen. Wähle unter Klang › Sprecher „Eingebaut“ oder „Studio“.', 6000);
  const s = JSON.parse(JSON.stringify(src)); const cfg = { ...spCfg() }; // Momentaufnahme: das Buch darf währenddessen gelesen und geändert werden
  const ui = startJob('Hörbuch wird aufgenommen …', 'Hörbuch'); const nat = TTS.isNative(); const file = `hoerbuch_${Date.now()}.m4a`; const buf = []; let any = 0, err = null, begun = false;
  const mm = (x) => { x = Math.round(x); return x >= 3600 ? `${Math.floor(x / 3600)} Std. ${Math.round((x % 3600) / 60)} Min.` : x >= 90 ? `${Math.round(x / 60)} Min.` : `${x} Sek.`; };
  try { await ui.turn('geraet'); if (nat) await SP.aac.begin(file); begun = true;
    const r = await SP.renderBook(s, chs, cfg, async (i16) => { any += i16.length; if (nat) await SP.aac.add(i16); else buf.push(i16); }, { signal: ui.signal, beforeChapter: async (c) => { ui.status(`Kapitel ${c + 1}: „${s.chapters[c].title}“`); await regieFor(s, c); const o = src.chapters[c]; if (s.chapters[c].regie && o && !o.regie && !busy.has(src.id) && o.paras.length === s.chapters[c].paras.length) { o.regie = s.chapters[c].regie; saveStories(); } }, onProgress: (f, i) => { ui.bar(f); ui.words(`${Math.round(f * 100)} % · ${mm(i.secs)} Ton fertig${f > 0.02 ? ` · noch etwa ${mm(i.left)}` : ''}`); ui.note(i.thermal >= 3 ? 'Gerät ist heiß – kurze Abkühlpause.' : i.thermal >= 2 ? 'Gerät ist warm – es geht gedrosselt weiter.' : ''); } });
    if (!src.castv) { src.castv = r.castv; saveStories(); } } catch (e) { err = e; console.warn(e); }
  let fin = null; if (nat && begun) { try { fin = await SP.aac.end(); } catch (e) { err = err || e; } }
  const stopped = err?.name === 'AbortError'; if (any < 44100 * 3) { ui.close(); if (err && !stopped) { snd('error'); toast(err.message || 'Hörbuch fehlgeschlagen', 7000); SP.notifyDone('Hörbuch angehalten', err.message || ''); } return; }
  if (err) { if (!stopped) await ui.attention('Hörbuch angehalten, bitte antippen'); ui.close(); snd('error'); const ok = await new Promise((res) => openSheet(`<h2>Aufnahme unterbrochen</h2>${stopped ? '' : `<p class="muted">${esc(err.message || '')}</p>`}<p>${mm(any / 44100)} sind fertig. Möchtest du diesen Teil speichern?</p><div class="row"><button class="btn ghost grow" id="hN">Verwerfen</button><button class="btn gold grow" id="hY">Teil speichern</button></div>`, (sh) => { $('#hN', sh).onclick = () => { closeSheet(); res(false); }; $('#hY', sh).onclick = () => { closeSheet(); res(true); }; })); if (!ok) return; base += '_Teil'; }
  if (nat) { // sofort und ohne Nachfrage sichern, auch bei ausgeschaltetem Bildschirm
    if (!err) ui.status('Wird gespeichert …'); let r; try { r = await TTS.saveDirectCached(fin.path, base + '.m4a', 'audio/mp4', true); } catch (e) { r = null; console.warn(e); } const small = ui.small; ui.close(); if (!unseen()) snd('done');
    const info = `${mm(fin.seconds)}, ${(fin.bytes / 1048576).toFixed(0)} MB`; const sheet = () => openSheet(`<h2>Hörbuch fertig</h2><p>${r ? `Gespeichert unter <b>${esc(r.folder)}</b>:<br>${esc(r.name)} (${info})` : `Das Hörbuch ist fertig (${info}), muss aber noch gespeichert werden.`}${r?.lost ? '<br><span style="color:var(--danger)">Dein gewählter Ordner war nicht erreichbar.</span>' : ''}</p>${r ? `<button class="btn gold block" id="hP">${icon('play')} Anhören</button><button class="btn ghost block" id="hS" style="margin-top:10px">${icon('share')} Teilen</button>` : ''}<button class="btn ghost block" id="hO" style="margin-top:10px">${icon('folder')} ${r ? 'Zusätzlich woanders speichern' : 'Speichern'}</button>`, (sh) => {
      if (r) { $('#hP', sh).onclick = () => TTS.openSaved(r.uri, 'audio/mp4', false).catch((e) => toast(e.message, 5000)); $('#hS', sh).onclick = () => TTS.openSaved(r.uri, 'audio/mp4', true).catch((e) => toast(e.message, 5000)); }
      $('#hO', sh).onclick = async () => { try { const x = await TTS.saveCached(fin.path, base + '.m4a', 'audio/mp4'); if (!x?.cancelled) { closeSheet(); toast(`✔ Gespeichert: ${x.name}`, 5000); } } catch (e) { toast(e.message, 6000); } }; });
    if (small || unseen() || $('#sheet').classList.contains('show')) doneNote(`Hörbuch „${src.title}“ ist fertig`, sheet, 'Öffnen'); else sheet(); }
  else { ui.close(); const n = buf.reduce((a, b) => a + b.length, 0); const h = new DataView(new ArrayBuffer(44)); const w = (o, t) => [...t].forEach((x, i) => h.setUint8(o + i, x.charCodeAt(0))); w(0, 'RIFF'); h.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, 44100, true); h.setUint32(28, 88200, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, n * 2, true); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([h, ...buf], { type: 'audio/wav' })); a.download = base + '.wav'; a.click(); doneNote(`Hörbuch „${src.title}“ ist fertig`, null, 'OK'); }
}

/* ---------- Musik & Vorlese-Einstellungen ---------- */
async function musicSheet(start = 'v') {
  const st = S.settings;
  openSheet(`<h2>Klang & Stimme</h2>${tabs([['v', 'Sprecher'], ['m', 'Begleitmusik']], start)}<div id="mb"></div>`, (sh) => {
    const body = $('#mb', sh);
    const showM = () => {
      const cur = AU.musicPlaying();
      body.innerHTML = AU.TRACKS.map((t) => `<div class="track ${cur === t.id ? 'on' : ''}" data-t="${t.id}"><div class="disc"><i></i></div><div class="grow"><b>${t.name}</b><br><small class="muted">${t.desc}</small></div></div>`).join('') +
        `<div class="row" style="margin:6px 0 4px"><label class="btn ghost small grow" style="cursor:pointer">🎵 Eigene Musikdatei<input type="file" accept="audio/*" id="mFile" hidden></label><button class="btn ghost small grow" id="mOff">${icon('stop')} Musik aus</button></div>
        <div class="sec-title">Lautstärke</div>
        ${range('vMusic', 'Begleitmusik', 0, 1, 0.01, st.music, (v) => Math.round(v * 100) + '%')}
        ${range('vDuck', 'Musik während Sprache (Ducking)', 0.05, 1, 0.01, st.duckLevel, (v) => Math.round(v * 100) + '%')}
        ${range('vSfx', 'Soundeffekte', 0, 1, 0.01, st.sfx, (v) => Math.round(v * 100) + '%')}
        <label class="row" style="margin:8px 0"><input type="checkbox" id="aMusic" ${st.autoMusic ? 'checked' : ''}> <span>Beim Vorlesen passende Musik automatisch starten</span></label>
        <label class="row"><input type="checkbox" id="aSfx" ${st.autoSfx ? 'checked' : ''}> <span>Soundeffekte beim Vorlesen abspielen</span></label>`;
      $$('.track', body).forEach((t) => t.onclick = () => { AU.initAudio(); st.track = t.dataset.t; saveSettings(); AU.playMusic(t.dataset.t); $$('.track', body).forEach((x) => x.classList.toggle('on', x === t)); });
      $('#mOff', body).onclick = () => { AU.stopMusic(); $$('.track', body).forEach((x) => x.classList.remove('on')); };
      $('#mFile', body).onchange = (e) => { const f = e.target.files[0]; if (f) { AU.playMusicFile(f); $$('.track', body).forEach((x) => x.classList.remove('on')); toast('Eigene Musik läuft: ' + f.name); } };
      const upd = () => { saveSettings(); AU.setVolumes(st); };
      bindRange(body, 'vMusic', (v) => { st.music = v; upd(); }, (v) => Math.round(v * 100) + '%'); bindRange(body, 'vDuck', (v) => { st.duckLevel = v; upd(); }, (v) => Math.round(v * 100) + '%'); bindRange(body, 'vSfx', (v) => { st.sfx = v; upd(); AU.playSfx('magic'); }, (v) => Math.round(v * 100) + '%');
      $('#aMusic', body).onchange = (e) => { st.autoMusic = e.target.checked; saveSettings(); }; $('#aSfx', body).onchange = (e) => { st.autoSfx = e.target.checked; saveSettings(); };
    };
    const showSp = () => {
      const c = st.sp, s = story(); const gem = !!st.ai.keys?.gemini; const pct = (v) => Math.round(v * 100) + ' %';
      const opts = (g, cur) => SP.VOICES.filter((v) => !g || v.g === g).map((v) => `<option value="${v.id}" ${v.id === cur ? 'selected' : ''}>${v.name} – ${v.desc}</option>`).join('');
      const seg = `<div class="seg" id="spE" style="margin-bottom:8px">${[['mb', 'Eingebaut'], ['studio', 'Studio'], ['device', 'Handystimme']].map(([k, n]) => `<button data-k="${k}" class="${c.engine === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
      const setE = () => $$('#spE button', body).forEach((b) => b.onclick = () => { c.engine = b.dataset.k; saveSettings(); stopReading(); SP.stop(); showSp(); });
      if (c.engine === 'device') { body.innerHTML = seg + '<div id="dev"></div>'; setE(); showV($('#dev', body)); return; }
      const cast = [...SP.buildCast(s, c.narrator).values()];
      body.innerHTML = seg + `<p class="muted" style="font-size:12.5px;margin:0 0 12px">${c.engine === 'mb' ? 'Fest in MB You eingebaute Sprecher. Laufen ohne Internet und ohne Kosten.' : `Schauspielerische Sprecher über deinen Gemini-Schlüssel: sie flüstern, lachen und zittern hörbar. Braucht Internet, der Text geht an Google, und je nach Tarif entstehen Kosten. Gehörtes bleibt auf dem Gerät gespeichert.${gem ? '' : ' <b>Es fehlt noch der Gemini-Schlüssel (Einstellungen › KI-Autor).</b>'}`}</p>
        <label class="f"><span>Erzählstimme</span><div class="row"><select class="inp grow" id="spN"><optgroup label="Weiblich">${opts('f', c.narrator)}</optgroup><optgroup label="Männlich">${opts('m', c.narrator)}</optgroup></select><button class="btn ghost small" id="spT" aria-label="Erzählstimme anhören">${icon('play')}</button></div></label>
        <label class="row" style="margin:4px 0"><input type="checkbox" id="spR" ${c.roles ? 'checked' : ''}> <span>Figuren mit eigener Stimme sprechen lassen (Männer und Frauen)</span></label>
        <label class="row" style="margin:4px 0 12px"><input type="checkbox" id="spM" ${c.moods ? 'checked' : ''}> <span>Mit Gefühl sprechen (flüstern, rufen, trauern, lachen …)</span></label>
        ${c.engine === 'mb' ? range('spX', 'Stärke des Ausdrucks', 0.3, 1.5, 0.05, c.expr, pct) : ''}${range('spS', 'Sprechtempo', 0.7, 1.25, 0.01, c.rate, (v) => v.toFixed(2) + '×')}${range('spP', 'Pausenlänge', 0.4, 2, 0.05, c.pause, pct)}
        <label class="row" style="margin:4px 0"><input type="checkbox" id="spF" ${c.autoFlip ? 'checked' : ''}> <span>Buch blättert beim Vorlesen mit</span></label><label class="row" style="margin:4px 0"><input type="checkbox" id="spFs" ${c.flipSound ? 'checked' : ''}> <span>Papiergeräusch beim Mitblättern</span></label>
        <label class="row" style="margin:4px 0"><input type="checkbox" id="spSc" ${c.screen !== false ? 'checked' : ''}> <span>Bildschirm beim Vorlesen anlassen (aus spart Akku und Wärme, gelesen wird trotzdem weiter)</span></label>
        ${c.engine === 'mb' ? `<div class="sec-title">Wärme und Leistung</div><div class="seg" id="spH">${[['cool', 'Kühl'], ['auto', 'Automatik'], ['power', 'Beste Güte']].map(([k, n]) => `<button data-k="${k}" class="${c.heat === k ? 'on' : ''}">${n}</button>`).join('')}</div><p class="muted" style="font-size:12px">„Kühl“ rechnet sparsam mit Pausen. „Automatik“ drosselt, sobald das Handy warm wird.</p>` : ''}
        ${!['off', 'local'].includes(st.ai.provider) ? `<label class="row" style="margin:4px 0"><input type="checkbox" id="spA" ${c.autoRegie ? 'checked' : ''}> <span>KI bestimmt vor jedem neuen Kapitel, wer spricht (einmalig, kleiner KI-Aufruf)</span></label>` : ''}
        <button class="list-btn" id="spL">${icon('mic')} Aussprache-Wörterbuch</button>
        ${c.engine === 'studio' ? `<label class="f" style="margin-top:12px"><span>Studio-Qualität</span><select class="inp" id="spQ">${SP.STUDIO_MODELS.map(([k, n]) => `<option value="${k}" ${k === c.studioModel ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button class="btn ghost small" id="spC">Gespeicherte Aufnahmen löschen</button>` : ''}
        <div class="sec-title">Besetzung dieses Buchs</div>${cast.map((x, i) => `<div class="castrow"><b>${esc(x.name)}</b><div class="row"><select class="inp" data-cg="${i}" style="width:92px" aria-label="Geschlecht"><option value="f" ${x.g === 'f' ? 'selected' : ''}>Frau</option><option value="m" ${x.g === 'm' ? 'selected' : ''}>Mann</option></select><select class="inp grow" data-cv="${i}" aria-label="Stimme">${opts(x.g, x.v)}</select><button class="btn ghost small" data-ct="${i}" aria-label="Anhören">${icon('play')}</button></div></div>`).join('') || '<p class="muted">Keine Figuren erkannt.</p>'}
        ${!['off', 'local'].includes(st.ai.provider) ? `<button class="btn block" id="spG" style="margin-top:12px">${icon('sparkle')} Rollen und Gefühle mit KI genau bestimmen</button><p class="muted" style="font-size:12px">Die KI liest das Buch und legt für jede wörtliche Rede fest, wer spricht und wie.${s.chapters.every((x) => x.regie) ? ' <b>Für dieses Buch erledigt.</b>' : ''}</p>` : ''}`;
      setE(); const sv = () => { saveSettings(); }; const chk = (id, k) => ($(id, body).onchange = (e) => { c[k] = e.target.checked; sv(); });
      const test = async (v, txt, m) => { stopReading(); AU.duckMusic(true); try { await SP.sample(txt, v, m, spCfg(), { onEnd: () => AU.duckMusic(false) }); } catch (e) { AU.duckMusic(false); if (e.name !== 'AbortError') toast(e.message, 6000); } };
      $('#spN', body).onchange = (e) => { c.narrator = e.target.value; sv(); showSp(); }; chk('#spR', 'roles'); chk('#spM', 'moods'); chk('#spF', 'autoFlip'); chk('#spSc', 'screen'); if ($('#spA', body)) chk('#spA', 'autoRegie'); $$('#spH button', body).forEach((b) => b.onclick = () => { c.heat = b.dataset.k; sv(); $$('#spH button', body).forEach((x) => x.classList.toggle('on', x === b)); }); $('#spL', body).onclick = () => { closeSheet(); setTimeout(lexSheet, 300); }; chk('#spFs', 'flipSound');
      $('#spT', body).onclick = () => test(c.narrator, 'Der Wind strich leise durch die Gassen, und irgendwo schlug eine Tür. Niemand ahnte, dass diese Nacht alles verändern würde.', 'neutral');
      if (c.engine === 'mb') bindRange(body, 'spX', (v) => { c.expr = v; sv(); }, pct); bindRange(body, 'spS', (v) => { c.rate = v; sv(); }, (v) => v.toFixed(2) + '×'); bindRange(body, 'spP', (v) => { c.pause = v; sv(); }, pct);
      if ($('#spQ', body)) { $('#spQ', body).onchange = (e) => { c.studioModel = e.target.value; sv(); }; $('#spC', body).onclick = async () => { await SP.clearCache(); toast('Aufnahmen gelöscht.'); }; }
      const put = (x, o) => { s.voices = { ...(s.voices || {}), [x.name]: { ...(s.voices?.[x.name] || {}), ...o } }; persist(); };
      $$('[data-cg]', body).forEach((e) => e.onchange = () => { put(cast[e.dataset.cg], { g: e.value, v: undefined }); showSp(); }); $$('[data-cv]', body).forEach((e) => e.onchange = () => { const x = cast[e.dataset.cv]; x.v = e.value; put(x, { g: x.g, v: e.value }); });
      $$('[data-ct]', body).forEach((b) => b.onclick = () => { const x = cast[b.dataset.ct]; test(x.v, `Ich bin ${x.name}. Hör mir gut zu, denn das hier ist auch meine Geschichte!`, 'happy'); });
      if ($('#spG', body)) $('#spG', body).onclick = () => regieRun(s);
    };
    const showV = async (body) => {
      body.innerHTML = '<p class="muted">Lade Sprach-Engines …</p>';
      const { engines, current } = await TTS.getEngines(); const voices = await TTS.getVoices(); const T = (st.tts = { ...DEF_SETTINGS.tts, ...st.tts });
      const ql = (q) => (q >= 400 ? '★★★' : q >= 300 ? '★★' : '★');
      body.innerHTML = `<label class="f"><span>Sprach-Engine</span><select class="inp" id="eng">${engines.map((e) => `<option value="${e.name}" ${(T.engine || current) === e.name ? 'selected' : ''}>${esc(e.label)}</option>`).join('')}</select></label>
        <p class="muted" style="font-size:12px;margin-top:-4px">Alle installierten Engines erscheinen hier – z. B. Google, Samsung oder <b>MB Speaker</b>.</p>
        <label class="f"><span>Stimme (${voices.length})</span><select class="inp" id="voice"><option value="">Standard (Deutsch)</option>${voices.map((v) => `<option value="${esc(v.name)}" ${T.voice === v.name ? 'selected' : ''}>${ql(v.quality)} ${esc(v.name)} · ${v.locale}${v.network ? ' · online' : ''}</option>`).join('')}</select></label>
        <div class="sec-title">Klang der Stimme</div>
        ${range('vRate', 'Sprechtempo', 0.5, 1.8, 0.01, T.rate, (v) => v.toFixed(2) + '×')}${range('vPitch', 'Tonhöhe', 0.6, 1.5, 0.01, T.pitch, (v) => v.toFixed(2))}${range('vVol', 'Lautstärke der Stimme', 0.2, 1, 0.01, T.volume, (v) => Math.round(v * 100) + '%')}
        <div class="sec-title">Pausen & Ablauf</div>
        ${range('vPara', 'Pause zwischen Absätzen', 0, 1500, 50, T.paraPause, (v) => v + ' ms')}${range('vChap', 'Pause nach Kapitelüberschrift', 0, 3000, 100, T.chapterPause, (v) => v + ' ms')}
        <label class="row" style="margin:6px 0"><input type="checkbox" id="vFlip" ${T.autoFlip ? 'checked' : ''}> <span>In der Buch-Ansicht automatisch umblättern – genau dort, wo die Stimme gerade liest</span></label>
        <label class="row" style="margin:6px 0 12px"><input type="checkbox" id="vFs" ${T.flipSound ? 'checked' : ''}> <span>Papiergeräusch beim Umblättern während des Vorlesens</span></label>
        <div class="row"><button class="btn grow" id="vTest">${icon('mic')} Stimme testen</button>${TTS.isNative() ? `<button class="btn ghost" id="vSet">Android</button>` : ''}</div>
        ${TTS.isNative() ? `<button class="list-btn" id="vInst">${icon('plus')} Weitere / bessere Stimmen installieren</button>` : ''}
        <p class="muted" style="font-size:12px">Tipp: ★★★-Stimmen klingen am natürlichsten. Die Absätze werden lückenlos aneinandergereiht – die Pausen oben bestimmen allein den Rhythmus.</p>`;
      $('#eng', body).onchange = async (e) => { T.engine = e.target.value; T.voice = ''; saveSettings(); if (TTS.isNative()) { toast('Engine wird geladen …'); await TTS.setEngine(T.engine); } showV(body); };
      $('#voice', body).onchange = (e) => { T.voice = e.target.value; saveSettings(); };
      const pct = (v) => Math.round(v * 100) + '%';
      bindRange(body, 'vRate', (v) => { T.rate = v; saveSettings(); }, (v) => v.toFixed(2) + '×'); bindRange(body, 'vPitch', (v) => { T.pitch = v; saveSettings(); }, (v) => v.toFixed(2)); bindRange(body, 'vVol', (v) => { T.volume = v; saveSettings(); }, pct);
      bindRange(body, 'vPara', (v) => { T.paraPause = v; saveSettings(); }, (v) => v + ' ms'); bindRange(body, 'vChap', (v) => { T.chapterPause = v; saveSettings(); }, (v) => v + ' ms');
      $('#vFlip', body).onchange = (e) => { T.autoFlip = e.target.checked; saveSettings(); }; $('#vFs', body).onchange = (e) => { T.flipSound = e.target.checked; saveSettings(); };
      $('#vTest', body).onclick = async () => { AU.duckMusic(true); await TTS.speak(`Hallo, ich bin deine Vorlesestimme. Gemeinsam erzählen wir ${story()?.title ? '„' + story().title + '“' : 'deine Geschichte'}. Klingt das gut?`, T); AU.duckMusic(false); };
      if ($('#vSet', body)) $('#vSet', body).onclick = TTS.openTtsSettings; if ($('#vInst', body)) $('#vInst', body).onclick = TTS.installVoices;
    };
    bindTabs(sh, (k) => (k === 'm' ? showM() : showSp())); if (start === 'm') showM(); else showSp();
  });
}

async function regieRun(s) {
  if (locked(s)) return;
  closeSheet(); stopReading(); const ok = await aiRun(s, async (ui, signal) => {
    ui.title('Die Regie liest das Buch …'); const cfg = { ...S.settings.ai, _onStatus: (t) => ui.note(t) }; const names = [...SP.buildCast(s, S.settings.sp.narrator).keys()];
    for (let i = 0; i < s.chapters.length; i++) { const ch = s.chapters[i]; if (ch.regie && ch.regie.n === ch.paras.length) continue; ui.status(`Kapitel ${i + 1} von ${s.chapters.length}: „${ch.title}“`); ui.bar(i / s.chapters.length); const q = listQuotes(ch); const list = [];
      for (let k = 0; k < q.length; k += 80) list.push(...await aiRegie(cfg, s, i, q.slice(k, k + 80), names, Object.keys(SP.MOODS), signal)); ch.regie = { n: ch.paras.length, list }; saveStories(); }
    ui.bar(1); }, true, '', false, 'KI-Regie'); if (ok) { if (unseen()) SP.notifyDone('Fertig', 'Die Besetzung steht.'); toast('Besetzung steht. Bühne frei!', 4000); }
}

/* ---------- Design ---------- */
function designSheet() {
  const s = story(); const D = s.design; const upd = () => { persist(); applyDesign(); };
  openSheet(`<h2>Design</h2>${tabs([['bg', 'Hintergrund'], ['font', 'Schrift'], ['col', 'Farben'], ['gfx', 'Grafik']], 'bg')}<div id="db"></div>`, (sh) => {
    const body = $('#db', sh);
    const views = {
      bg: () => { body.innerHTML = `<div class="tiles">${Object.entries(TEXTURES).map(([k, t]) => `<div class="tile ${D.bg === k ? 'on' : ''}" data-k="${k}"><canvas width="128" height="128"></canvas><span>${t.name}</span></div>`).join('')}</div>`;
        $$('.tile', body).forEach((t, i) => { setTimeout(() => $('canvas', t).getContext('2d').drawImage(texture(t.dataset.k, 128, 128, 'thumb'), 0, 0), i * 15); t.onclick = () => { D.bg = t.dataset.k; $$('.tile', body).forEach((x) => x.classList.toggle('on', x === t)); upd(); }; }); },
      font: () => { body.innerHTML = `<div class="sec-title">Fließtext</div><div class="fontlist" id="bf">${BODY_FONTS.map((f) => `<button data-f="${f}" class="${D.font === f ? 'on' : ''}" style="font-family:'${f}'">Es war einmal<small>${f}</small></button>`).join('')}</div>
        <div class="sec-title">Überschriften</div><div class="fontlist" id="hf">${HEAD_FONTS.map((f) => `<button data-f="${f}" class="${D.headFont === f ? 'on' : ''}" style="font-family:'${f}'">Kapitel I<small>${f}</small></button>`).join('')}</div>
        <div class="sec-title">Satz</div>${range('fSize', 'Schriftgröße', 14, 28, 1, D.size, (v) => v + ' px')}${range('fLh', 'Zeilenabstand', 1.3, 2.2, 0.05, D.lh, (v) => v.toFixed(2))}
        <label class="row"><input type="checkbox" id="fDrop" ${D.dropcap ? 'checked' : ''}> <span>Schmuck-Initiale am Kapitelanfang</span></label>`;
        $$('#bf button', body).forEach((b) => b.onclick = () => { D.font = b.dataset.f; $$('#bf button', body).forEach((x) => x.classList.toggle('on', x === b)); upd(); });
        $$('#hf button', body).forEach((b) => b.onclick = () => { D.headFont = b.dataset.f; $$('#hf button', body).forEach((x) => x.classList.toggle('on', x === b)); upd(); });
        bindRange(body, 'fSize', (v) => { D.size = v; upd(); }, (v) => v + ' px'); bindRange(body, 'fLh', (v) => { D.lh = v; upd(); }, (v) => v.toFixed(2)); $('#fDrop', body).onchange = (e) => { D.dropcap = e.target.checked; upd(); }; },
      col: () => { const sw = (arr, key) => `<div class="sw">${arr.map((c) => `<button data-c="${c}" class="${D[key] === c ? 'on' : ''}" style="background:${c === 'auto' ? 'conic-gradient(#231a10 0 50%,#efe6d2 0)' : c}" title="${c}"></button>`).join('')}<input type="color" data-key="${key}" value="${D[key] === 'auto' ? '#231a10' : D[key]}" style="width:38px;height:34px;border:0;background:none"></div>`;
        body.innerHTML = `<div class="sec-title">Textfarbe</div>${sw(COLORS, 'textColor')}<div class="sec-title">Akzentfarbe (Initialen, Ornamente)</div>${sw(ACCENTS, 'accent')}
          <div class="sec-title">Metall-Veredelung</div><div class="seg" id="tone">${[['gold', 'Gold'], ['silver', 'Silber'], ['copper', 'Kupfer']].map(([k, n]) => `<button data-k="${k}" class="${D.tone === k ? 'on' : ''}">${n}</button>`).join('')}</div>
          <p class="muted" style="font-size:12px">„Auto“ wählt automatisch hell oder dunkel passend zum Hintergrund.</p>`;
        $$('.sw', body).forEach((w) => { const key = $('input', w).dataset.key; $$('button', w).forEach((b) => b.onclick = () => { D[key] = b.dataset.c; $$('button', w).forEach((x) => x.classList.toggle('on', x === b)); upd(); }); $('input', w).oninput = (e) => { D[key] = e.target.value; $$('button', w).forEach((x) => x.classList.remove('on')); upd(); }; });
        $$('#tone button', body).forEach((b) => b.onclick = () => { D.tone = b.dataset.k; $$('#tone button', body).forEach((x) => x.classList.toggle('on', x === b)); persist(); }); },
      gfx: () => { body.innerHTML = `<div class="sec-title">Standard-Rahmen für neue Grafiken</div><div class="tiles" id="fr">${Object.entries(FRAMES).map(([k, n]) => `<div class="tile ${D.frame === k ? 'on' : ''}" data-k="${k}"><canvas width="180" height="180"></canvas><span>${n}</span></div>`).join('')}</div>
        <button class="btn ghost block" style="margin-top:14px" id="applyAll">Rahmen auf alle Grafiken anwenden</button>`;
        $$('#fr .tile', body).forEach((t, i) => { setTimeout(() => $('canvas', t).getContext('2d').drawImage(illustration({ genre: s.genres[0], seed: 'fr' + i, frame: t.dataset.k, tone: D.tone, w: 180, h: 180 }), 0, 0), i * 40); t.onclick = () => { D.frame = t.dataset.k; $$('#fr .tile', body).forEach((x) => x.classList.toggle('on', x === t)); persist(); }; });
        $('#applyAll', body).onclick = () => { s.chapters.forEach((c) => c.paras.forEach((p) => { if (p.img) { p.img.frame = D.frame; p.img.tone = D.tone; } })); persist(); renderStory(); toast('Rahmen übernommen.'); }; },
    };
    bindTabs(sh, (k) => views[k]()); views.bg();
  });
}

/* ---------- Buch: Cover, Rückseite, Inhaltsangabe, Autor, Export ---------- */
let authorPhoto = null;
async function photoImg(s) { if (!s.author?.photo) return null; const im = new Image(); im.src = s.author.photo; await im.decode().catch(() => {}); return im; }
function bookSheet() {
  const s = story(); s.cover = s.cover || {}; const useAI = s.mode === 'ai' && S.settings.ai.provider !== 'off';
  openSheet(`<h2>Buch gestalten</h2>${tabs([['cv', 'Cover'], ['bk', 'Rückseite'], ['sum', 'Inhalt'], ['au', 'Autor'], ['ex', '💾 Speichern']], 'cv')}<div id="bb"></div>`, (sh) => {
    const body = $('#bb', sh);
    const views = {
      cv: () => { body.innerHTML = `<canvas class="preview-canvas" id="cvp" width="600" height="900" style="max-width:300px;margin:0 auto"></canvas>
        <label class="f" style="margin-top:14px"><span>Titel</span><input class="inp" id="cvT" value="${esc(s.title)}"></label><label class="f"><span>Untertitel</span><input class="inp" id="cvS" value="${esc(s.subtitle || '')}" placeholder="z. B. Ein Roman"></label>
        <div class="sec-title">Einband</div><div class="tiles" id="cvBg">${Object.entries(TEXTURES).map(([k, t]) => `<div class="tile ${(s.cover.bg || 'leatherNv') === k ? 'on' : ''}" data-k="${k}"><canvas width="96" height="96"></canvas><span>${t.name}</span></div>`).join('')}</div>
        <div class="sec-title">Bildrahmen</div><div class="chips" id="cvFr">${Object.entries(FRAMES).map(([k, n]) => `<button class="chip ${(s.cover.frame || 'deco') === k ? 'on' : ''}" data-k="${k}">${n}</button>`).join('')}</div>
        <div class="sec-title">Titelschrift</div><div class="fontlist" id="cvF">${HEAD_FONTS.map((f) => `<button data-f="${f}" class="${(s.cover.font || 'Cinzel') === f ? 'on' : ''}" style="font-family:'${f}'">${esc(s.title.slice(0, 14))}<small>${f}</small></button>`).join('')}</div>
        <button class="btn ghost block" id="cvNew" style="margin-top:14px">${icon('sparkle')} Neues Cover-Motiv</button>`;
        const draw = () => { const c = makeThumb(s); $('#cvp', body).getContext('2d').drawImage(c, 0, 0); persist(); };
        setTimeout(draw, 20);
        $$('#cvBg .tile', body).forEach((t, i) => { setTimeout(() => $('canvas', t).getContext('2d').drawImage(texture(t.dataset.k, 96, 96, 'thumb'), 0, 0), i * 15); t.onclick = () => { s.cover.bg = t.dataset.k; $$('#cvBg .tile', body).forEach((x) => x.classList.toggle('on', x === t)); draw(); }; });
        $$('#cvFr .chip', body).forEach((b) => b.onclick = () => { s.cover.frame = b.dataset.k; $$('#cvFr .chip', body).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
        $$('#cvF button', body).forEach((b) => b.onclick = () => { s.cover.font = b.dataset.f; $$('#cvF button', body).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
        $('#cvT', body).onchange = (e) => { s.title = e.target.value; draw(); }; $('#cvS', body).onchange = (e) => { s.subtitle = e.target.value; draw(); };
        $('#cvNew', body).onclick = () => { s.cover.reseed = Math.random().toString(36).slice(2, 6); snd('magic'); draw(); }; },
      bk: async () => { body.innerHTML = `<canvas class="preview-canvas" id="bkp" width="600" height="900" style="max-width:300px;margin:0 auto"></canvas>
        <label class="f" style="margin-top:14px"><span>Kurzbeschreibung (Klappentext)</span><textarea class="inp" id="bkT" style="min-height:150px">${esc(s.blurb || '')}</textarea></label>
        <button class="btn ghost block" id="bkGen">${icon('sparkle')} ${useAI ? 'Mit KI' : 'Automatisch'} erstellen</button>`;
        const ph = await photoImg(s);
        const draw = () => { const c = backCover({ title: s.title, blurb: s.blurb || '', author: s.author?.name, vita: s.author?.vita, date: s.author?.date, genre: s.genres[0], seed: s.seed, bg: s.cover.bg || 'leatherNv', font: s.cover.font || 'Cinzel', bodyFont: s.design.font, tone: s.design.tone, photo: ph, w: 600, h: 900 }); $('#bkp', body).getContext('2d').drawImage(c, 0, 0); };
        setTimeout(draw, 20); $('#bkT', body).oninput = (e) => { s.blurb = e.target.value; persist(); clearTimeout(body._t); body._t = setTimeout(draw, 400); };
        $('#bkGen', body).onclick = async () => { await genExtras(s, useAI, ['blurb']); $('#bkT', body).value = s.blurb; draw(); }; },
      sum: () => { body.innerHTML = `<textarea class="inp" id="smT" style="min-height:260px">${esc(s.summary || '')}</textarea><button class="btn ghost block" id="smGen" style="margin-top:10px">${icon('sparkle')} Inhaltsangabe ${useAI ? 'mit KI' : 'automatisch'} erstellen</button>`;
        $('#smT', body).oninput = (e) => { s.summary = e.target.value; persist(); }; $('#smGen', body).onclick = async () => { await genExtras(s, useAI, ['summary']); $('#smT', body).value = s.summary; }; },
      au: () => { const a = s.author = s.author || {}; const f = (k, l, ph) => `<label class="f"><span>${l}</span><input class="inp" data-a="${k}" value="${esc(a[k] || '')}" placeholder="${ph}"></label>`;
        body.innerHTML = `<div class="row" style="align-items:flex-start"><div style="width:96px;flex:none"><img id="auImg" src="${a.photo || ''}" style="width:96px;height:96px;border-radius:50%;object-fit:cover;background:var(--bg2);display:block"><label class="btn ghost small" style="margin-top:6px;width:96px;cursor:pointer">Foto<input type="file" accept="image/*" id="auF" hidden></label></div>
          <div class="grow">${f('name', 'Autor/in', 'Vor- und Nachname')}<label class="f"><span>Datum</span><input class="inp" data-a="date" value="${esc(a.date || '')}"></label></div></div>
          <div class="grid2">${f('born', 'Geboren', 'z. B. 1978 in Kiel')}${f('home', 'Lebt in', 'z. B. Hamburg')}</div>${f('job', 'Beruf', 'z. B. Softwareentwickler')}${f('likes', 'Inspiration', 'z. B. Musik, Natur und Technik')}${f('motto', 'Motto', 'z. B. Geschichten verbinden Menschen')}
          <label class="f"><span>Kurzvita</span><textarea class="inp" id="auV">${esc(a.vita || '')}</textarea></label><button class="btn ghost block" id="auGen">${icon('sparkle')} Kurzvita ${useAI ? 'mit KI' : 'automatisch'} erstellen</button>`;
        $$('[data-a]', body).forEach((i) => i.oninput = () => { a[i.dataset.a] = i.value; persist(); }); $('#auV', body).oninput = (e) => { a.vita = e.target.value; persist(); };
        $('#auGen', body).onclick = async () => { if (useAI) await genExtras(s, true, ['vita']); else a.vita = makeVita(a); persist(); $('#auV', body).value = a.vita; snd('magic'); };
        $('#auF', body).onchange = async (e) => { const file = e.target.files[0]; if (!file) return; const im = new Image(); im.src = URL.createObjectURL(file); await im.decode(); const c = canvas(320, 320); const m = Math.min(im.width, im.height); c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 320, 320); a.photo = c.toDataURL('image/jpeg', 0.85); $('#auImg', body).src = a.photo; persist(); }; },
      ex: () => { closeSheet(); setTimeout(() => exportSheet(s), 300); },
    };
    bindTabs(sh, (k) => views[k]()); views.cv();
  });
}
async function genExtras(s, useAI, what) {
  const L = loader('Wird formuliert …');
  try {
    if (useAI) { const r = await aiExtras(S.settings.ai, s, s.author || {}); if (what.includes('summary')) s.summary = r.summary; if (what.includes('blurb')) s.blurb = r.blurb; if (what.includes('vita')) s.author.vita = r.vita; if (!s.subtitle && r.subtitle) s.subtitle = r.subtitle; }
    else { await pause(500); if (what.includes('summary')) s.summary = makeSummary(s); if (what.includes('blurb')) s.blurb = makeBlurb(s); if (what.includes('vita')) s.author.vita = makeVita(s.author); }
    persist(); snd('magic');
  } catch (e) { toast(e.message, 5000); } finally { L.close(); }
}

/* ---------- Speichern, Export & Import ---------- */
const FORMATS = [
  { id: 'pdf', name: 'PDF-Buch', desc: 'Gesetztes Buch im A5-Format – zum Lesen, Drucken, Versenden', ext: 'pdf', mime: 'application/pdf', icon: 'book' },
  { id: 'epub', name: 'E-Book (EPUB)', desc: 'Für E-Book-Reader, Google Play Bücher, Apple Books', ext: 'epub', mime: 'application/epub+zip', icon: 'book' },
  { id: 'mbyou', name: 'MB-You-Buch', desc: 'Läuft in jedem Handy-Browser: Umblättern, Vorlesen, Musik – in MB You wieder importierbar', ext: 'mbyou.html', mime: 'text/html', icon: 'play' },
  { id: 'txt', name: 'Reiner Text', desc: 'Nur der Text (.txt)', ext: 'txt', mime: 'text/plain', icon: 'edit' },
  { id: 'cover', name: 'Cover als Bild', desc: 'JPG in hoher Auflösung', ext: 'jpg', mime: 'image/jpeg', icon: 'image' },
  { id: 'back', name: 'Rückseite als Bild', desc: 'JPG mit Klappentext und Vita', ext: 'jpg', mime: 'image/jpeg', icon: 'image' },
];
async function buildExport(s, fmt, L) {
  if (!s.summary) s.summary = makeSummary(s); if (!s.blurb) s.blurb = makeBlurb(s); if (s.author && !s.author.vita && s.author.name) s.author.vita = makeVita(s.author); persistObj(s);
  const ph = await photoImg(s); const co = { title: s.title, subtitle: s.subtitle, author: s.author?.name, genre: s.genres[0], seed: s.seed + (s.cover?.reseed || ''), text: s.hero.place + ' ' + s.hero.keywords, bg: s.cover?.bg || 'leatherNv', frame: s.cover?.frame || 'deco', font: s.cover?.font || 'Cinzel', tone: s.design.tone };
  if (fmt === 'pdf') return (await exportPDF(s, s.design, ph, (p) => L.set(Math.round(p * 100) + ' %'))).base64;
  if (fmt === 'epub') return b64FromBytes(buildEpub(s, ph));
  if (fmt === 'mbyou') return b64FromBytes(new TextEncoder().encode(await buildPlayer(s, ph, (p) => L.set(Math.round(p * 100) + ' %'))));
  if (fmt === 'txt') { const txt = `${s.title}\n${s.author?.name ? 'von ' + s.author.name + '\n' : ''}\n` + s.chapters.map((c, i) => `Kapitel ${i + 1}: ${c.title}\n\n${c.paras.map((p) => p.text).join('\n\n')}`).join('\n\n\n'); return b64FromBytes(new TextEncoder().encode(txt)); }
  if (fmt === 'cover') return cover(co).toDataURL('image/jpeg', 0.92).split(',')[1];
  if (fmt === 'back') return backCover({ ...co, seed: s.seed, blurb: s.blurb || '', vita: s.author?.vita, date: s.author?.date, bodyFont: s.design.font, photo: ph }).toDataURL('image/jpeg', 0.92).split(',')[1];
}
function persistObj(s) { s.updated = Date.now(); saveStories(); }
const safeName = (n) => String(n || 'Geschichte').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'Geschichte';
// Speichern: Android-Dialog „Speichern unter“ (Ordner + Dateiname wählbar) oder Teilen
/** Meldung nach dem Speichern: Ordner nennen, mit einem Tipp öffnen. */
function savedNote(r, mime, share) {
  if (r.lost) toast(`Dein gewählter Ordner war nicht erreichbar. Gesichert unter ${r.folder}.`, 7000);
  doneNote(`${r.name} gespeichert: ${r.folder}`, () => TTS.openSaved(r.uri, mime, share).catch((e) => toast(e.message, 5000)), share ? 'Teilen' : 'Öffnen');
}
async function saveOut(name, b64, mime, share) {
  if (!b64 || !b64.length) { toast('Export leer – bitte erneut versuchen.', 5000); return false; }
  if (TTS.isNative()) {
    const L = loader(share ? 'Wird zum Teilen vorbereitet …' : 'Datei wird übergeben …', '');
    try {
      if (share) { await TTS.shareFile(name, b64, mime, (p) => L.set(Math.round(p * 100) + ' %')); L.close(); return true; }
      if (!S.settings.askSave) { const r = await TTS.saveDirect(name, b64, mime, (p) => L.set(Math.round(p * 100) + ' %')); L.close(); snd('done'); savedNote(r, mime); return true; }
      const r = await TTS.saveAs(name, b64, mime, (p) => L.set(Math.round(p * 100) + ' %')); L.close();
      if (!r || r.cancelled) { toast('Speichern abgebrochen.'); return false; }
      toast(`✔ Gespeichert: ${r.name || name} (${((r.bytes || 0) / 1048576).toFixed(1).replace('.', ',')} MB)`, 4500); snd('done'); return true;
    } catch (e) { L.close(); toast(e.message || 'Speichern fehlgeschlagen', 6000); return false; }
  }
  await saveFile(name, b64, mime); toast('✔ Heruntergeladen: ' + name, 4000); return true;
}
function exportSheet(s) {
  if (!s) return;
  openSheet(`<h2>Speichern & Exportieren</h2><p class="muted" style="margin-top:-6px;font-size:13px">„${esc(s.title)}“ – wähle Dateiname und Format. ${TTS.isNative() ? (S.settings.askSave ? 'Danach fragt Android, wohin die Datei soll.' : 'Den Ordner legst du unter Einstellungen › Speicherort fest.') : ''}</p>
    <label class="f"><span>Dateiname</span><input class="inp" id="xName" value="${esc(safeName(s.title))}"></label>
    <div class="seg" id="xMode" style="margin-bottom:12px"><button data-k="save" class="on">${icon('save')} Auf Gerät speichern</button><button data-k="share">${icon('share')} Teilen</button></div>
    <button class="list-btn" id="xAudio">${icon('sound')}<span class="grow"><b>Hörbuch zum Anhören</b> <small class="muted">.m4a</small><br><small class="muted">Tondatei mit den Vorlesestimmen, ganzes Buch oder einzelne Kapitel</small></span></button>
    ${FORMATS.map((f) => `<button class="list-btn" data-f="${f.id}">${icon(f.icon)}<span class="grow"><b>${f.name}</b> <small class="muted">.${f.ext}</small><br><small class="muted">${f.desc}</small></span></button>`).join('')}`, (sh) => {
    $('#xAudio', sh).onclick = () => { closeSheet(); setTimeout(() => audiobookSheet(s), 300); };
    let mode = 'save'; $$('#xMode button', sh).forEach((b) => b.onclick = () => { mode = b.dataset.k; $$('#xMode button', sh).forEach((x) => x.classList.toggle('on', x === b)); });
    $$('[data-f]', sh).forEach((b) => b.onclick = async () => {
      const f = FORMATS.find((x) => x.id === b.dataset.f); let base = safeName($('#xName', sh).value); if (f.id === 'cover') base += '_Cover'; if (f.id === 'back') base += '_Rueckseite';
      const name = base + '.' + f.ext; closeSheet(); const L = startJob(f.name + ' wird erstellt …', f.name); await pause(60);
      try { const b64 = await buildExport(JSON.parse(JSON.stringify(s)), f.id, L); const away = L.away();
        if (away && TTS.isNative()) { const r = await TTS.saveDirect(name, b64, f.mime); L.close(); savedNote(r, f.mime, mode === 'share'); }
        else { L.close(); await saveOut(name, b64, f.mime, mode === 'share'); } }
      catch (e) { L.close(); snd('error'); toast(e.message || 'Export fehlgeschlagen', 6000); console.error(e); }
    });
  });
}
/** Speicherort: je ein Ordner für Hörbücher und für alle anderen Dateien. */
async function placeCard(el) {
  let p; try { p = await TTS.folders(); } catch (e) { el.textContent = e.message; return; } const row = (k, n) => `<div style="margin-bottom:16px"><b>${n}</b><p style="margin:3px 0 8px;font-size:13.5px;overflow-wrap:anywhere">${esc(p[k].name)}${p[k].ok ? '' : ' <span style="color:var(--danger)">– nicht erreichbar, bitte neu wählen</span>'}</p><div class="row"><button class="btn small" data-o="${k}">${icon('folder')} Ordner wählen</button>${p[k].own ? `<button class="btn ghost small" data-z="${k}">Standard</button>` : ''}</div></div>`;
  el.innerHTML = `${row('ton', 'Hörbücher')}${row('datei', 'Bücher, Bilder und Sicherungen')}<label class="row"><input type="checkbox" id="oAsk" ${S.settings.askSave ? 'checked' : ''}> <span>Bei Büchern, Bildern und Sicherungen jedes Mal fragen</span></label>
    <p class="muted" style="font-size:12px;margin-bottom:0">Android erlaubt den Ordner „Download“ selbst und den Hauptspeicher nicht. Lege dort einfach einen Unterordner an.</p>`;
  $$('[data-o]', el).forEach((b) => b.onclick = async () => { try { const r = await TTS.pickFolder(b.dataset.o); if (!r.cancelled) { snd('ok'); toast(`Ab jetzt: ${r.name}`, 4000); } } catch (e) { toast(e.message, 6000); } if (el.isConnected) placeCard(el); });
  $$('[data-z]', el).forEach((b) => b.onclick = async () => { await TTS.resetFolder(b.dataset.z); placeCard(el); }); $('#oAsk', el).onchange = (e) => { S.settings.askSave = e.target.checked; saveSettings(); };
}
/** Einstellungen der KI auf dem Handy: Modellwahl, Download mit Fortschritt, Probe, Löschen. */
async function localFields(f) {
  const ai = S.settings.ai; const gb = (b) => (b / 1e9).toFixed(1).replace('.', ','); const cur = KI_MODELS[ai.models.local] ? ai.models.local : (ai.models.local = Object.keys(KI_MODELS)[0]); const m = KI_MODELS[cur];
  const WHY = { 1: 'Verbindung unterbrochen, geht gleich weiter', 2: 'Wartet auf Internet', 3: 'Wartet auf WLAN' };
  f.innerHTML = `<div id="kX"></div>
    <p class="muted" style="font-size:12px;margin-bottom:0">Gemma 4 von Google, freie Lizenz. Deine Texte verlassen das Handy nicht. Sie schreibt einfacher als Gemini und das Handy wird dabei warm.</p>`;
  let last = ''; const draw = async () => {
    if (!f.isConnected) return clearInterval(S.kiT); let st; try { st = await kiStatus(cur); } catch (e) { st = { state: 'failed' }; } const x = $('#kX', f); if (!x) return;
    const key = st.state + (st.why ?? ''); const pct = st.total ? Math.min(100, (st.bytes || 0) / st.total * 100) : 0;
    if (key === last && ['loading', 'paused'].includes(st.state)) { $('#kB', x).style.width = pct + '%'; $('#kP', x).textContent = `${gb(st.bytes || 0)} von ${gb(st.total)} GB`; return; } if (key === last) return; last = key;
    if (st.state === 'web') x.innerHTML = '<p class="muted">Diese KI gibt es nur in der Android-App.</p>';
    else if (st.state === 'ready') {
      x.innerHTML = `<p style="margin:4px 0 12px">✔ Geladen und einsatzbereit, auch ohne Internet.</p><div class="row"><button class="btn grow" id="kT">Ausprobieren</button><button class="btn ghost" id="kD" aria-label="Modell löschen">${icon('trash')}</button></div><p id="kO" class="muted" style="font-size:13px;white-space:pre-wrap"></p>`;
      $('#kT', x).onclick = async () => { const o = $('#kO', x), b = $('#kT', x); b.disabled = true; o.textContent = 'Die KI startet. Beim ersten Mal kann das eine Minute dauern …'; const ac = new AbortController(); S.kiAbort = ac; try { await kiRetryFast(); const t = await aiTry(ai, ac.signal, (y) => (o.textContent = y)); o.textContent = `${t}\n\n${Math.round(kiLast.rate * 60 / 6.5)} Wörter pro Minute, gerechnet auf dem ${kiLast.how === 'cpu' ? 'Hauptprozessor (langsamer)' : 'Grafikchip'}.`; snd('ok'); } catch (e) { o.textContent = e.message; snd('error'); } b.disabled = false; };
      $('#kD', x).onclick = async () => { if (!confirm(`Das Modell löschen und ${m.size} Speicher freigeben?`)) return; await kiRemove(cur); last = ''; draw(); };
    } else if (['loading', 'paused'].includes(st.state)) {
      x.innerHTML = `<p style="margin:4px 0 8px">${st.state === 'paused' ? (WHY[st.why] || 'Download wartet') : 'Wird geladen'} … <span id="kP">${gb(st.bytes || 0)} von ${gb(st.total)} GB</span></p><div style="height:8px;background:var(--bg2);border-radius:4px;overflow:hidden"><i id="kB" style="display:block;height:100%;width:${pct}%;background:var(--gold)"></i></div><p class="muted" style="font-size:12px">Läuft auch weiter, wenn du die App verlässt.</p><button class="btn ghost small" id="kD">Abbrechen</button>`; $('#kD', x).onclick = async () => { await kiRemove(cur); last = ''; draw(); };
    } else if (st.state === 'check') x.innerHTML = '<p>Download fertig, die Datei wird noch geprüft …</p>';
    else {
      x.innerHTML = `${st.state === 'failed' ? '<p style="color:var(--danger)">Der Download hat nicht geklappt. Bitte noch einmal versuchen.</p>' : ''}${st.ram && st.ram < m.ram ? '<p class="muted">Dein Handy hat dafür wenig Arbeitsspeicher. Es kann langsam werden oder nicht starten.</p>' : ''}
        <label class="row" style="margin:4px 0 12px"><input type="checkbox" id="kC"> <span>Auch über mobile Daten laden</span></label><button class="btn gold block" id="kG">Einmalig herunterladen (${m.size})</button>`;
      $('#kG', x).onclick = async () => { try { await kiDownload(cur, $('#kC', x).checked); snd('ok'); last = ''; draw(); } catch (e) { toast(e.message, 6000); } };
    }
  };
  await draw(); clearInterval(S.kiT); S.kiT = setInterval(draw, 1500);
}
VIEWS.files = () => {
  topbar(`${backBtn()}<h1>Speichern & Import</h1>`);
  const lib = S.stories.slice().sort((a, b) => b.updated - a.updated);
  $('#view').innerHTML = `
    <div class="sec-title">Importieren</div><div class="card">
      <button class="btn block" data-act="importBook">${icon('folder')} Datei öffnen & importieren</button>
      <p class="muted" style="font-size:12.5px;margin:10px 0 0">Unterstützt: MB-You-Hörbücher (.mbyou.html), MB-You-Geschichten (.json) und Bibliotheks-Sicherungen.</p></div>
    <div class="sec-title">Exportieren & speichern (${lib.length})</div>
    ${lib.length ? lib.map((s) => `<div class="card row" style="padding:12px"><div style="width:52px;flex:none;aspect-ratio:2/3;border-radius:3px 5px 5px 3px;overflow:hidden;background:#223">${s.cover?.thumb ? `<img src="${s.cover.thumb}" style="width:100%;height:100%;object-fit:cover">` : ''}</div>
      <div class="grow" style="min-width:0"><b style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.title)}</b><small class="muted">${s.chapters.length} Kapitel · ${countWords(s.chapters.map((c) => c.paras.map((p) => p.text).join(' ')).join(' ')).toLocaleString('de-DE')} Wörter</small></div>
      <button class="btn small" data-exp="${s.id}">${icon('save')} Speichern</button></div>`).join('') : '<div class="card muted center">Noch keine Geschichten.</div>'}
    <div class="sec-title">Sicherung der ganzen Bibliothek</div><div class="card">
      <button class="btn ghost block" id="bkAll">${icon('save')} Bibliothek sichern (.json)</button>
      <p class="muted" style="font-size:12.5px;margin:10px 0 0">Enthält alle Geschichten mit Design, Grafiken und Effekten. Wiederherstellen über „Datei öffnen & importieren“.</p></div>`;
  $$('[data-exp]').forEach((b) => b.onclick = () => exportSheet(S.stories.find((x) => x.id === b.dataset.exp)));
  $('#bkAll').onclick = async () => { const d = new Date(); const name = `MB_You_Bibliothek_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    await saveOut(name, b64FromBytes(new TextEncoder().encode(JSON.stringify({ type: 'mbyou-library', version: VERSION, stories: S.stories }))), 'application/json'); };
};

/* ---------- Einstellungen ---------- */
VIEWS.settings = (arg) => {
  if (arg === 'ki') setTimeout(() => $('#kiBox')?.scrollIntoView({ block: 'start' }), 80);
  const st = S.settings; const ai = st.ai;
  topbar(`${backBtn()}<h1>Einstellungen</h1>`);
  $('#view').innerHTML = `
    <div class="sec-title">Erscheinungsbild</div><div class="card"><div class="seg" id="th">${[['light', 'Hell'], ['dark', 'Dunkel'], ['system', 'System']].map(([k, n]) => `<button data-k="${k}" class="${st.theme === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="sec-title">Klang</div><div class="card"><label class="row" style="margin-bottom:10px"><input type="checkbox" id="uiS" ${st.uiSound ? 'checked' : ''}> <span>Bedienklänge</span></label>
      ${range('uiV', 'Lautstärke Bedienklänge', 0, 1, 0.01, st.ui, (v) => Math.round(v * 100) + '%')}<button class="btn ghost small" id="jingle">Startmelodie anhören</button></div>
    <div class="sec-title">KI-Autor (optional)</div><div class="card">
      <p class="muted" style="margin-top:0;font-size:13px">Ohne KI arbeitet MB You komplett offline mit dem eingebauten Erzähler. Mit KI entstehen frei formulierte, individuelle Geschichten. Am einfachsten ist die <b>KI auf dem Handy</b>: kostenlos, ohne Anmeldung und ohne Schlüssel.</p>
      <label class="f" id="kiBox"><span>KI-Anbieter</span><select class="inp" id="aiP"><option value="off">Aus – Offline-Erzähler</option>${Object.entries(PROVIDERS).map(([k, p]) => `<option value="${k}">${p.name}${k === 'gemini' ? ' (beste Qualität, begrenzte Gratis-Menge)' : ''}</option>`).join('')}</select></label>
      <div id="aiFields"></div></div>
    <div class="sec-title">Vorlesen</div><div class="card"><p class="muted" style="margin-top:0;font-size:13px">MB You hat eigene, fest eingebaute Sprecher. Auswahl, Besetzung und Ausdruck stellst du im Leser unter <b>Klang › Sprecher</b> ein. Handystimmen wie <b>MB Speaker</b> sind dort weiter wählbar.</p>
      ${TTS.isNative() ? `<button class="btn ghost small" id="ttsSet">Android-Sprachausgabe öffnen</button>` : ''}</div>
    ${TTS.isNative() ? `<div class="sec-title">Speicherort</div><div class="card" id="orte"></div>` : ''}
    <div class="sec-title">Daten</div><div class="card"><div class="kv"><span>Gespeicherte Geschichten</span><b>${S.stories.length}</b></div><div class="kv"><span>Version</span><b>${VERSION}</b></div>
      <button class="btn ghost small" id="wipe" style="margin-top:12px;color:var(--danger)">Alle Geschichten löschen</button></div>`;
  const v = $('#view'); if ($('#orte', v)) placeCard($('#orte', v));
  $$('#th button', v).forEach((b) => b.onclick = () => { st.theme = b.dataset.k; saveSettings(); applyTheme(); $$('#th button', v).forEach((x) => x.classList.toggle('on', x === b)); });
  $('#uiS', v).onchange = (e) => { st.uiSound = e.target.checked; saveSettings(); }; bindRange(v, 'uiV', (x) => { st.ui = x; saveSettings(); AU.setVolumes(st); AU.ui('ok'); }, (x) => Math.round(x * 100) + '%');
  $('#jingle', v).onclick = () => AU.playJingle();
  const sel = $('#aiP', v); sel.value = ai.provider;
  const fields = () => { const f = $('#aiFields', v); const P = ai.provider;
    clearInterval(S.kiT); if (P === 'off') { f.innerHTML = ''; return; } if (P === 'local') return localFields(f);
    const pr = PROVIDERS[P]; const cur = ai.models[P] || pr.models[0] || ''; const list = [...new Set([...(ai.modelLists?.[P] || []), ...pr.models, cur].filter(Boolean))];
    f.innerHTML = (P === 'custom' ? `<label class="f"><span>Server-Adresse</span><input class="inp" id="aiU" value="${esc(ai.baseUrl)}" placeholder="http://192.168.0.10:1234/v1"></label>` : '') +
      `<label class="f"><span>API-Schlüssel ${pr.keyUrl ? `<small style="font-weight:400">– erhältlich unter ${pr.keyUrl}</small>` : ''}</span><div class="row"><input class="inp grow" id="aiK" type="password" autocomplete="off" value="${esc(ai.keys[P] || '')}" placeholder="${pr.keyHint}"><button class="btn ghost small" id="aiShow" type="button">👁</button></div></label>
       <label class="f"><span>Modell</span><div class="row"><select class="inp grow" id="aiM">${list.map((m) => `<option value="${esc(m)}" ${m === cur ? 'selected' : ''}>${esc(m)}</option>`).join('')}<option value="__own">Anderes Modell eingeben …</option></select><button class="btn ghost small" id="aiL" type="button" title="Verfügbare Modelle vom Anbieter laden">↻</button></div></label>
       <div class="row wrap"><button class="btn small" id="aiT">Verbindung testen</button><span class="muted" style="font-size:12px">Der Schlüssel bleibt nur auf diesem Gerät.</span></div>`;
    $('#aiK', f).oninput = (e) => { ai.keys[P] = e.target.value.trim(); saveSettings(); };
    $('#aiShow', f).onclick = () => { const k = $('#aiK', f); k.type = k.type === 'password' ? 'text' : 'password'; };
    $('#aiM', f).onchange = (e) => { if (e.target.value === '__own') { const m = prompt('Modellname (z. B. gemini-3.8-flash)', cur); if (m) { ai.models[P] = m.trim(); saveSettings(); } fields(); return; } ai.models[P] = e.target.value; saveSettings(); };
    $('#aiL', f).onclick = async () => { const L = loader('Modelle werden geladen …'); try { const ms = await listModels(ai); ai.modelLists = { ...(ai.modelLists || {}), [P]: ms }; if (!ms.includes(ai.models[P]) && ms.length) ai.models[P] = ms.find((m) => /flash/.test(m)) || ms[0]; saveSettings(); L.close(); toast(`${ms.length} Modelle gefunden.`); fields(); } catch (e) { L.close(); snd('error'); toast(e.message, 6000); } };
    if ($('#aiU', f)) $('#aiU', f).oninput = (e) => { ai.baseUrl = e.target.value.trim(); saveSettings(); };
    $('#aiT', f).onclick = async () => { const L = loader('Verbinde mit ' + pr.name + ' …'); try { const t = await aiTest(ai); L.close(); snd('ok'); toast('✔ ' + (ai.models[P] || '') + ': ' + t.trim().slice(0, 60), 4000); } catch (e) { L.close(); snd('error'); toast(e.message, 7000); } }; };
  sel.onchange = () => { ai.provider = sel.value; saveSettings(); fields(); }; fields();
  if ($('#ttsSet', v)) $('#ttsSet', v).onclick = TTS.openTtsSettings;
  $('#wipe', v).onclick = () => { if (confirm('Wirklich alle Geschichten löschen?')) { S.stories = []; saveStories(); toast('Gelöscht.'); VIEWS.settings(); } };
};

/* ---------- Über ---------- */
VIEWS.about = () => {
  topbar(`${backBtn()}<h1>Über MB You</h1>`);
  $('#view').innerHTML = `<div class="card center" style="padding-top:22px">
      <img class="about-photo" src="img/michael-benter.jpg" alt="Michael Benter">
      <h2 style="font-size:22px">Michael Benter</h2><div style="color:var(--gold);font-weight:700;letter-spacing:.12em;text-transform:uppercase;font-size:12px;margin-top:6px">Bionik – Software</div>
      ${ORN.replace('class="orn"', 'class="orn" style="color:var(--gold)"')}
      <p class="muted" style="line-height:1.6;margin:0 6px">Konzeption, Gestaltung und Programmierung von <b>MB You – Deine Geschichte</b>. Wie in der Bionik, die von der Natur lernt, lernt MB You von dir: Aus wenigen Worten wächst eine Geschichte, die so einzigartig ist wie der Mensch, um den sie sich dreht.</p></div>
    <div class="card"><div class="kv"><span>App</span><b>MB You – Deine Geschichte</b></div><div class="kv"><span>Version</span><b>${VERSION}</b></div><div class="kv"><span>Entwickler</span><b>Michael Benter</b></div><div class="kv"><span>Studio</span><b>Bionik – Software</b></div><div class="kv" style="border:0"><span>Genres</span><b>${Object.keys(GENRES).length}</b></div></div>
    <div class="card muted" style="font-size:12.5px;line-height:1.55">Alle Grafiken, Texturen, Rahmen, Soundeffekte und die sechs Begleitmusiken werden live auf deinem Gerät erzeugt. Sprecherstimmen: Supertonic 3 (Supertone Inc.) mit sherpa-onnx (Apache 2.0). Schriften: Open-Font-License (Google Fonts via Fontsource). 3D: three.js (MIT).</div>`;
};

/* ---------------- Start ---------------- */
let started = false;
async function boot() {
  const crash = load('mbyou.reading', null); const back2 = crash && Date.now() - crash.t < 45000 && S.stories.some((x) => x.id === crash.id); SP.onControl((e) => { if (e.what === 'pause' && S.reading) stopReading(); if (e.what === 'cancel') running().forEach((j) => j.abort()); });
  const start = () => { if (started) return; started = true; window.__mbStarted = true; document.getElementById('splash')?.remove(); $('#app').classList.remove('hidden'); try { go('home', null, false); if (back2) { S.cur = crash.id; go('reader'); setTimeout(() => { if (!S.reading) resumeReading(); }, 900); } } catch (e) { showFatal(e); } };
  setTimeout(start, 7000); // Sicherheitsnetz
  try { await bootInner(start, back2); } catch (e) { console.error(e); start(); }
}
function showFatal(e) { const d = document.createElement('pre'); d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:999;background:#300;color:#fdd;padding:10px;border-radius:8px;white-space:pre-wrap;font:12px monospace'; d.textContent = 'Fehler: ' + (e && (e.stack || e.message) || e); document.body.appendChild(d); }
async function bootInner(start, quick) {
  applyTheme(); matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => S.settings.theme === 'system' && applyTheme());
  AU.setVolumes(S.settings);
  if (isNative) { try { plugin('App').addListener('backButton', back); } catch (e) {} if (S.settings.tts.engine) TTS.setEngine(S.settings.tts.engine).catch(() => {}); }
  if (quick) { AU.initAudio(); return start(); }
  try { AU.setVolumes(S.settings); } catch (e) {}
  try { await Promise.race([Promise.all(['700 40px "Cinzel Decorative"', '40px "Great Vibes"', '40px "Cinzel"', '40px "Inter"'].map((f) => document.fonts.load(f))), pause(1500)]); } catch (e) {}
  AU.initAudio();
  const sp = $('#splash');
  const ctx = AU.audioCtx(); if (ctx && ctx.state !== 'running') { const hint = document.createElement('div'); hint.id = 'splashTap'; hint.textContent = '🔊 Tippen für Ton'; sp.appendChild(hint); sp.addEventListener('pointerdown', () => { ctx.resume().then(() => AU.playJingle()); hint.remove(); }, { once: true }); }
  try { AU.playJingle(); } catch (e) {}
  try { const { runSplash } = await import('./splash.js'); runSplash(sp, start); } catch (e) { console.error('3D-Splash nicht verfügbar', e); setTimeout(start, 2500); }
}
boot();
