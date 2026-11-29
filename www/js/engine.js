// MB You – Offline-Erzähler: baut aus wenigen Angaben eine strukturierte Geschichte.
import { GENRES, STYLES, STYLE_FX, LENGTHS, CHAR_PARAS, TRANSITIONS, NAMES, SEASONS, GENERIC_ATMO } from './genres.js';
import { rng } from './art.js';

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const list = (s) => String(s || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
const capFirst = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function makeCtx(hero, seed, extra = {}) {
  const r = rng(seed + 'ctx'); const f = hero.gender !== 'm';
  const traits = list(hero.traits); const kws = list(hero.keywords);
  const ctx = {
    name: hero.name || (f ? 'Lena' : 'Jonas'),
    N: f ? 'sie' : 'er', A: f ? 'sie' : 'ihn', D: f ? 'ihr' : 'ihm', P: f ? 'ihr' : 'sein',
    alter: hero.age || '35', beruf: hero.job || (f ? 'Buchhändlerin' : 'Buchhändler'), ort: hero.place || 'Lindenhain',
    traits: traits.length ? traits : ['mutig', 'neugierig', 'warmherzig'],
    hobby: hero.hobby || 'das Lesen alter Bücher', wunsch: capFirst(hero.dream || 'einmal im Leben etwas ganz Großes wagen'),
    begleiter: hero.companion || 'ein alter Kater namens Herr Schröder',
    freund: extra.freund || pick(r, NAMES.f.filter((n) => n !== hero.name)),
    fremd: extra.fremd || pick(r, (f ? NAMES.m : NAMES.f).filter((n) => n !== hero.name)),
    gegner: extra.gegner || null,
    kws: kws.length ? kws : ['Lichtblick'],
    zeit: pick(r, SEASONS),
  };
  return ctx;
}

export function fill(t, ctx, r, genreId) {
  const g = GENRES[genreId] || {};
  const gegner = ctx.gegnerBy?.[genreId] || ctx.gegner || pick(r, g.vil || NAMES.villain);
  if (ctx.gegnerBy) ctx.gegnerBy[genreId] = gegner;
  let out = t
    .replace(/\{eig2\}/g, () => ctx.traits[1 % ctx.traits.length])
    .replace(/\{eig\}/g, () => ctx.traits[Math.floor(r() * ctx.traits.length)])
    .replace(/\{stich\}/g, () => pick(r, ctx.kws))
    .replace(/\{(name|N|A|D|P|alter|beruf|ort|hobby|wunsch|begleiter|freund|fremd|zeit)\}/g, (_, k) => ctx[k])
    .replace(/\{gegner\}/g, gegner);
  // Satzanfänge groß
  out = out.replace(/(^|[.!?…]\s+|„|\n)([a-zäöü])/g, (m, a, b) => a + b.toUpperCase());
  return out;
}

class Pool { constructor(r) { this.r = r; this.used = new Set(); }
  take(key, arr, repeat = true) { const free = arr.map((x, i) => i).filter((i) => !this.used.has(key + i)); if (!free.length) return repeat ? pick(this.r, arr) : null; const i = pick(this.r, free); this.used.add(key + i); return arr[i]; }
  atmo(g) { return this.take(g + 'atmo', GENRES[g].atmo, false) || this.take('gatmo', GENERIC_ATMO, false); } }

function plan(n) { return { 3: [['open', 'inc'], ['comp', 'turn'], ['climax', 'end']], 5: [['open'], ['inc'], ['comp', 'turn'], ['climax'], ['end']], 8: [['open'], ['inc'], ['comp'], ['comp'], ['turn'], ['turn'], ['climax'], ['end']] }[n] || null; }
function planN(n) { if (plan(n)) return plan(n); const beats = ['open', 'inc']; while (beats.length < n - 2) beats.push(beats.length % 2 ? 'turn' : 'comp'); beats.push('climax', 'end'); return beats.map((b) => [b]); }

function styleWrap(chText, chIdx, style, ctx, r, pool, dateBase) {
  const fx = STYLE_FX[style] || STYLE_FX.classic; const paras = chText.slice();
  if (style === 'diary') { const d = new Date(dateBase); d.setDate(d.getDate() + chIdx * (2 + Math.floor(r() * 5))); paras.unshift(`Eintrag vom ${d.getDate()}. ${MONTHS[d.getMonth()]}.`); }
  if (style === 'letters') paras.unshift(`Liebe ${ctx.freund},`);
  if (style === 'fairy' && chIdx === 0) paras[0] = paras[0].startsWith('Es war einmal') ? paras[0] : 'Es war einmal … ' + paras[0];
  if (fx.pre.length && r() < 0.6) paras.unshift(fill(pool.take('pre' + style, fx.pre), ctx, r));
  if (fx.post.length) paras.push(fill(pool.take('post' + style, fx.post), ctx, r));
  return paras;
}

function genreOf(genres, i) { return genres[i % genres.length]; }

function buildChapter({ beats, genres, ctx, r, pool, paraCount, style, chIdx, dateBase, event }) {
  const paras = []; const g0 = genreOf(genres, chIdx); let title;
  if (event) {
    if (event.place) { paras.push(fill(`Der Weg führte {name} nach ${event.place}. Alles dort war neu – die Gerüche, die Stimmen, sogar das Licht schien anders zu fallen.`, ctx, r, g0)); ctx.ort = event.place; }
    if (event.person) paras.push(fill(`Da trat ${event.person} in {name}s Leben – und nichts sollte danach mehr so sein wie zuvor.`, ctx, r, g0));
    if (event.text) { let t = event.text.trim(); if (!/[.!?…]$/.test(t)) t += '.'; paras.push(fill(pick(r, TRANSITIONS) + ' ' + capFirst(t), ctx, r, g0)); }
  }
  beats.forEach((b, bi) => { const g = genreOf(genres, chIdx + bi); const G = GENRES[g]; paras.push(fill(pool.take(g + b, G[b]), ctx, r, g)); });
  // Auffüllen mit Figurenzeichnung und Atmosphäre
  let guard = 0;
  while (paras.length < paraCount && guard++ < 20) {
    const g = genreOf(genres, chIdx + paras.length); const G = GENRES[g];
    const atmos = [pool.atmo(g), pool.atmo(g)].filter(Boolean).map((a) => fill(a, ctx, r, g));
    const ch = r() < 0.55 || atmos.length < 2 ? pool.take('char', CHAR_PARAS, false) : null;
    const text = ch ? fill(ch, ctx, r, g) + (atmos[0] ? ' ' + atmos[0] : '') : atmos.join(' ');
    if (!text) break;
    paras.splice(Math.max(1, paras.length - (beats.includes('end') ? 1 : 0)), 0, text);
  }
  const G0 = GENRES[g0]; title = fill(pool.take(g0 + 'title', G0.titles), ctx, r, g0);
  const styled = styleWrap(paras, chIdx, style, ctx, r, pool, dateBase);
  return { title, genres: [...new Set(beats.map((_, bi) => genreOf(genres, chIdx + bi)))], paras: styled.map((text) => ({ text, sfx: [], img: null })) };
}

export function generateStory(input) {
  const seed = input.seed || String(Date.now()); const r = rng(seed);
  const ctx = makeCtx(input.hero, seed); ctx.gegnerBy = {};
  const L = LENGTHS[input.length] || LENGTHS.medium; const pool = new Pool(r);
  const genres = input.genres.length ? input.genres : ['fantasy'];
  const beatsPlan = planN(L.chapters);
  const dateBase = Date.now();
  const chapters = beatsPlan.map((beats, i) => buildChapter({ beats, genres, ctx, r, pool, paraCount: L.paras, style: input.style, chIdx: i, dateBase }));
  const g0 = GENRES[genres[0]];
  const title = input.title || fill(pick(r, g0.story), ctx, r, genres[0]);
  return { seed, title, chapters, ctxSnapshot: { freund: ctx.freund, fremd: ctx.fremd, gegnerBy: ctx.gegnerBy, ort: ctx.ort }, usedKeys: [...pool.used] };
}

export function continueStory(story, { genres, style, text, person, place, size = 'short' }) {
  const seed = story.seed + '|c' + story.chapters.length; const r = rng(seed);
  const ctx = makeCtx(story.hero, story.seed, story.ctxSnapshot || {}); ctx.gegnerBy = { ...(story.ctxSnapshot?.gegnerBy || {}) };
  if (story.ctxSnapshot?.ort) ctx.ort = story.ctxSnapshot.ort;
  const pool = new Pool(r); (story.usedKeys || []).forEach((k) => pool.used.add(k));
  const n = { short: 1, medium: 2, long: 3 }[size] || 1;
  const beatSets = { 1: [['inc', 'climax']], 2: [['inc', 'comp'], ['turn', 'climax']], 3: [['inc'], ['comp', 'turn'], ['climax', 'end']] }[n];
  const L = LENGTHS[story.length] || LENGTHS.medium;
  const newCh = beatSets.map((beats, i) => buildChapter({ beats, genres, ctx, r, pool, paraCount: L.paras, style, chIdx: story.chapters.length + i, dateBase: Date.now(), event: i === 0 ? { text, person, place } : null }));
  if (story.chapters.length && newCh.length) newCh[0].paras.unshift({ text: fill('Doch die Geschichte von {name} war noch nicht zu Ende erzählt.', ctx, r), sfx: [], img: null });
  return { chapters: newCh, ctxSnapshot: { freund: ctx.freund, fremd: ctx.fremd, gegnerBy: ctx.gegnerBy, ort: ctx.ort }, usedKeys: [...pool.used] };
}

export function makeSummary(story) {
  const ctx = makeCtx(story.hero, story.seed, story.ctxSnapshot || {}); const gs = [...new Set(story.chapters.flatMap((c) => c.genres || []))].map((g) => GENRES[g]?.name).filter(Boolean);
  const chs = story.chapters.map((c, i) => `Kapitel ${i + 1} – „${c.title}“: ${firstSentence(c.paras.reduce((a, p) => (p.text.length > a.length ? p.text : a), ''))}`);
  return `„${story.title}“ ist eine Geschichte aus den Welten ${gs.join(', ')} – erzählt im Stil „${STYLES[story.style]?.name || 'Klassisch'}“. Im Mittelpunkt steht ${ctx.name}, ${ctx.alter} Jahre, ${ctx.beruf} aus ${story.hero.place || ctx.ort}: ${ctx.traits.slice(0, 3).join(', ')}.\n\n` + chs.join('\n\n');
}
function firstSentence(t) { const m = t.replace(/\n/g, ' ').match(/^.*?[.!?…](\s|$)/); return (m ? m[0] : t).trim(); }

export function makeBlurb(story) {
  const ctx = makeCtx(story.hero, story.seed, story.ctxSnapshot || {}); const r = rng(story.seed + 'blurb'); const g = story.genres[0];
  const hooks = {
    horror: 'Manche Türen sollte man nie öffnen. {name} hat es getan.', comedy: 'Ein ganz normaler Tag – bis {name} beschließt, mitzumachen.', romance: 'Manchmal verkleidet sich das Schicksal als Zufall.',
    erotic: 'Eine Nacht. Ein Blick. Und keine Regeln mehr.', fantasy: 'Eine Prophezeiung, ein Amulett – und ein Herz, das mutiger ist, als es ahnt.', scifi: 'Die Zukunft hat ein Geheimnis. Und es trägt den Namen {name}.',
    crime: 'Ein verschlossener Raum. Ein Wort auf dem Spiegel. Und sieben Minuten, die alles entscheiden.', thriller: '48 Stunden. Ein Countdown. Und niemand, dem man trauen kann.', adventure: 'Eine alte Karte. Ein rotes X. Und der Mut, loszugehen.',
  };
  const hook = fill(hooks[g] || 'Eine Geschichte, so einzigartig wie der Mensch, um den sie sich dreht.', ctx, r, g);
  const mid = fill(`{name} ist {eig} – und ahnt nicht, dass genau das bald alles verändern wird. In {ort} beginnt eine Reise zwischen ${story.genres.map((x) => GENRES[x]?.name).join(' und ')}, voller überraschender Wendungen, unvergesslicher Begegnungen und Momente, die unter die Haut gehen.`, ctx, r, g);
  return `${hook}\n\n${mid}\n\nEine persönliche Geschichte – erschaffen mit MB You.`;
}

export function makeVita(a) {
  const parts = []; const name = a.name || 'Die Autorin / der Autor';
  parts.push(`${name}${a.born ? `, geboren ${a.born}` : ''}${a.home ? `, lebt in ${a.home}` : ''}.`);
  if (a.job) parts.push(`Hauptberuflich ${a.job}, nebenbei leidenschaftliche Erzählstimme.`);
  if (a.likes) parts.push(`Inspiration findet ${a.name ? a.name.split(' ')[0] : 'sie/er'} in ${a.likes}.`);
  parts.push(`„${a.motto || 'Jeder Mensch ist eine Geschichte wert.'}“`);
  return parts.join(' ');
}
