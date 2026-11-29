// Optionaler KI-Modus: Anthropic Claude oder beliebiger OpenAI-kompatibler Endpunkt (auch lokal, z. B. LM Studio/Ollama).
import { GENRES, STYLES, LENGTHS } from './genres.js';

export const AI_DEFAULTS = { provider: 'off', key: '', model: 'claude-sonnet-5-5', baseUrl: 'https://api.openai.com/v1', oaModel: 'gpt-4o-mini' };

async function call(cfg, system, user, maxTokens = 8000) {
  if (cfg.provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: cfg.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!res.ok) throw new Error(`KI-Fehler ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j = await res.json(); return j.content.map((c) => c.text || '').join('');
  }
  const res = await fetch(cfg.baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json', ...(cfg.key ? { authorization: 'Bearer ' + cfg.key } : {}) },
    body: JSON.stringify({ model: cfg.oaModel, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  if (!res.ok) throw new Error(`KI-Fehler ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json(); return j.choices[0].message.content;
}

function parseJSON(t) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); return JSON.parse(t.slice(a, b + 1)); }

const SYSTEM = `Du bist eine preisgekrönte deutschsprachige Autorin. Du schreibst lebendige, bildreiche, gut lesbare Geschichten mit echten Figuren, Dialogen und Spannungsbogen. Du antwortest ausschließlich mit gültigem JSON ohne Markdown. Bei erotischen Geschichten schreibst du sinnlich und geschmackvoll für Erwachsene, ohne explizite Darstellungen; alle Beteiligten sind erwachsen.`;

function heroText(h) {
  return [`Name: ${h.name}`, `Geschlecht: ${h.gender === 'm' ? 'männlich' : 'weiblich'}`, h.age && `Alter: ${h.age}`, h.job && `Beruf: ${h.job}`, h.place && `Ort: ${h.place}`, h.traits && `Eigenschaften: ${h.traits}`, h.hobby && `Leidenschaft: ${h.hobby}`, h.dream && `Traum: ${h.dream}`, h.companion && `Begleiter: ${h.companion}`, h.keywords && `Stichworte: ${h.keywords}`].filter(Boolean).join('\n');
}
const gNames = (gs) => gs.map((g) => GENRES[g]?.name || g).join(', ');
const FORMAT = `Antwortformat: {"title":"…","chapters":[{"title":"…","paras":["Absatz 1","Absatz 2", …]}]}`;

export async function aiGenerate(cfg, input) {
  const L = LENGTHS[input.length];
  const user = `Schreibe eine Geschichte über diese Person:\n${heroText(input.hero)}\n\nGenres: ${gNames(input.genres)}\nErzählstil: ${STYLES[input.style]?.name} (${STYLES[input.style]?.desc})\nPerspektive: ${input.pov === 'ich' ? 'Ich-Erzähler' : 'dritte Person'}\nUmfang: ${L.chapters} Kapitel mit je ${L.paras + 2}–${L.paras + 4} Absätzen.\n${input.title ? 'Titel: ' + input.title : 'Erfinde einen packenden Titel.'}\n${FORMAT}`;
  const j = parseJSON(await call(cfg, SYSTEM, user, L.chapters * 1600 + 1000));
  return { title: j.title, chapters: j.chapters.map((c) => ({ title: c.title, genres: input.genres, paras: c.paras.map((t) => ({ text: t, sfx: [], img: null })) })) };
}

export async function aiContinue(cfg, story, opts) {
  const n = { short: 1, medium: 2, long: 3 }[opts.size] || 1;
  const prev = story.chapters.map((c, i) => `Kapitel ${i + 1}: ${c.title}\n` + c.paras.map((p) => p.text).join('\n')).join('\n\n');
  const trimmed = prev.length > 24000 ? '…' + prev.slice(-24000) : prev;
  const user = `Bisherige Geschichte „${story.title}“:\n${trimmed}\n\nSchreibe ${n} weitere(s) Kapitel, das nahtlos anschließt.\nNeue Genres: ${gNames(opts.genres)}\nStil: ${STYLES[opts.style]?.name}\n${opts.text ? 'Neues Ereignis: ' + opts.text : ''}\n${opts.person ? 'Neue Figur: ' + opts.person : ''}\n${opts.place ? 'Neuer Ort: ' + opts.place : ''}\nAntwortformat: {"chapters":[{"title":"…","paras":["…"]}]}`;
  const j = parseJSON(await call(cfg, SYSTEM, user, n * 1800 + 500));
  return { chapters: j.chapters.map((c) => ({ title: c.title, genres: opts.genres, paras: c.paras.map((t) => ({ text: t, sfx: [], img: null })) })) };
}

export async function aiExtras(cfg, story, author) {
  const text = story.chapters.map((c) => c.title + ': ' + c.paras.map((p) => p.text).join(' ')).join('\n').slice(0, 20000);
  const user = `Geschichte „${story.title}“:\n${text}\n\nErstelle: 1) eine Inhaltsangabe (Fließtext, 150–250 Wörter), 2) einen Klappentext für die Buchrückseite (60–100 Wörter, spannend, ohne Spoiler), 3) eine Kurzvita für ${author.name || 'die Autorin/den Autor'} aus diesen Angaben: ${JSON.stringify(author)} (50–80 Wörter, dritte Person), 4) einen Untertitel.\nAntwortformat: {"summary":"…","blurb":"…","vita":"…","subtitle":"…"}`;
  return parseJSON(await call(cfg, SYSTEM, user, 2000));
}

export async function aiTest(cfg) { const t = await call(cfg, 'Antworte knapp.', 'Sag nur: OK', 20); return t; }
