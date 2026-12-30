// MB You – Regie: macht aus Buchtext ein Hörspiel-Drehbuch.
// Erkennt wörtliche Rede, wer spricht (männlich/weiblich), die Stimmung – und bereitet den Text für deutliches Deutsch auf.
// Reine Textlogik ohne Browser-Abhängigkeit.

export const VOICES = [ // sid = Stimme im eingebauten Modell, gem = passende Studio-Stimme, k = Tempo-Ausgleich
  { id: 'f1', sid: 0, g: 'f', name: 'Clara', desc: 'klar und ruhig', gem: 'Sulafat', k: 1 },
  { id: 'f2', sid: 1, g: 'f', name: 'Lena', desc: 'hell und lebhaft', gem: 'Leda', k: 0.97 },
  { id: 'f3', sid: 2, g: 'f', name: 'Marlene', desc: 'warm und ausdrucksvoll', gem: 'Vindemiatrix', k: 1 },
  { id: 'f4', sid: 3, g: 'f', name: 'Mia', desc: 'jung und zügig', gem: 'Laomedeia', k: 0.9 },
  { id: 'f5', sid: 4, g: 'f', name: 'Helene', desc: 'tief und reif', gem: 'Gacrux', k: 0.98 },
  { id: 'm1', sid: 5, g: 'm', name: 'Jonas', desc: 'jung, sehr lebhaft', gem: 'Puck', k: 1 },
  { id: 'm2', sid: 6, g: 'm', name: 'Viktor', desc: 'tief und ausdrucksvoll', gem: 'Algenib', k: 1 },
  { id: 'm3', sid: 7, g: 'm', name: 'Felix', desc: 'kräftig und zügig', gem: 'Fenrir', k: 0.88 },
  { id: 'm4', sid: 8, g: 'm', name: 'Martin', desc: 'ausgewogen, freundlich', gem: 'Achird', k: 0.97 },
  { id: 'm5', sid: 9, g: 'm', name: 'Konrad', desc: 'sehr tief, Erzählerton', gem: 'Algieba', k: 1 },
];
export const voiceById = (id) => VOICES.find((v) => v.id === id) || VOICES[9];

/* ===================== Aussprache ===================== */
const EIN = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const ZEH = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
export function num(n) {
  n = Math.floor(Math.abs(n)); const pre = (k) => (k === 1 ? 'ein' : num(k));
  if (n < 20) return EIN[n];
  if (n < 100) return (n % 10 ? pre(n % 10) + 'und' : '') + ZEH[Math.floor(n / 10)];
  if (n < 1000) return pre(Math.floor(n / 100)) + 'hundert' + (n % 100 ? num(n % 100) : '');
  if (n < 1e6) return pre(Math.floor(n / 1000)) + 'tausend' + (n % 1000 ? num(n % 1000) : '');
  if (n < 1e9) { const m = Math.floor(n / 1e6); return (m === 1 ? 'eine Million' : num(m) + ' Millionen') + (n % 1e6 ? ' ' + num(n % 1e6) : ''); }
  return String(n).split('').map((d) => EIN[d]).join(' ');
}
const year = (n) => (n >= 1100 && n < 2000 ? num(Math.floor(n / 100)) + 'hundert' + (n % 100 ? num(n % 100) : '') : num(n));
const ordinal = (n, end) => { const s = { 1: 'erst', 3: 'dritt', 7: 'siebt', 8: 'acht' }[n] || (n < 20 ? num(n) + 't' : num(n) + 'st'); return s + end; };
const MON = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jahrhundert|Stock|Kapitel|Tag|Mal|Etage|Klasse|Geburtstag';
const ABK = [[/\bz\.\s?B\./g, 'zum Beispiel'], [/\bd\.\s?h\./g, 'das heißt'], [/\bu\.\s?a\./g, 'unter anderem'], [/\busw\./g, 'und so weiter'], [/\bbzw\./g, 'beziehungsweise'], [/\bca\./g, 'circa'], [/\bevtl\./g, 'eventuell'], [/\bggf\./g, 'gegebenenfalls'], [/\bDr\./g, 'Doktor'], [/\bProf\./g, 'Professor'], [/\bNr\./g, 'Nummer'], [/\bHr\./g, 'Herr'], [/\bFr\.(?=\s[A-ZÄÖÜ])/g, 'Frau'], [/\bSt\.(?=\s?[A-ZÄÖÜ])/g, 'Sankt'], [/Str\.(?=\s|$)/g, 'Straße'], [/str\.(?=\s|$)/g, 'straße']];
/** Text so aufbereiten, dass er deutlich und richtig ausgesprochen wird. */
export function pronounce(t) {
  t = String(t).replace(/\s+/g, ' ').replace(/[„“”"»«‚‘›‹]/g, '').replace(/[*_#~^|<>\[\]{}\\]/g, ' ');
  ABK.forEach(([a, b]) => { t = t.replace(a, b); });
  t = t.replace(/\b(\d{1,2}):(\d{2})(?:\s*Uhr)?/g, (_, h, m) => (+h === 1 ? 'ein' : num(+h)) + ' Uhr' + (+m ? ' ' + num(+m) : ''))
    .replace(/\b1 Uhr\b/g, 'ein Uhr')
    .replace(new RegExp(`(\\S+\\s)?\\b(\\d{1,3})\\.(?=\\s(?:${MON})\\b)`, 'g'), (_, w = '', n) => w + ordinal(+n, /^(der|die|das|dieser|jeder|jedes)\s$/i.test(w) ? 'e' : /^(ein|sein|ihr|mein|dein)\s$/i.test(w) ? 'er' : 'en'))
    .replace(/(\d+),(\d{2})\s?(?:€|Euro)/g, (_, a, b) => num(+a) + ' Euro' + (+b ? ' ' + num(+b) : '')).replace(/(\d)\s?€/g, '$1 Euro').replace(/(\d)\s?%/g, '$1 Prozent').replace(/&/g, ' und ').replace(/°\s?C?/g, ' Grad ')
    .replace(/\b\d{1,3}(?:\.\d{3})+\b/g, (m) => num(+m.replace(/\./g, '')))
    .replace(/\b(\d+),(\d+)\b/g, (_, a, b) => num(+a) + ' Komma ' + b.split('').map((d) => EIN[d]).join(' '))
    .replace(/\b(1[1-9]\d{2})(er)?\b/g, (_, y, er) => year(+y) + (er || '')).replace(/\b0\d+\b/g, (m) => m.split('').map((d) => EIN[d]).join(' '))
    .replace(/\b1 (?=[A-ZÄÖÜ])/g, 'ein ').replace(/\d+/g, (m) => num(+m));
  if (/[A-ZÄÖÜ]{3}/.test(t) && !/[a-zäöüß]/.test(t) && t.length > 5) t = t[0] + t.slice(1).toLowerCase();
  // GESCHRIENE Wörter normal schreiben (sonst werden sie unverständlich), Kürzel wie LKW bleiben
  t = t.replace(/\b[A-ZÄÖÜ]{4,}\b/g, (m) => m[0] + m.slice(1).toLowerCase());
  t = t.replace(/\s*[–—]\s*|\s-\s/g, ', ').replace(/\s*(?:…|\.{2,})\s*(?=[a-zäöü])/g, ', ').replace(/…|\.{2,}/g, '.').replace(/[()]/g, ', ').replace(/;/g, ',')
    .replace(/([!?])[\s!?.]+(?=\s|$)/g, '$1').replace(/\s+([,.!?:])/g, '$1').replace(/,(?:\s*,)+/g, ',').replace(/,\s*([.!?:])/g, '$1').replace(/([.!?:]),/g, '$1').replace(/^[\s,.:;!?]+/, '').replace(/\s+/g, ' ').trim();
  if (!/[a-zäöüß0-9]/i.test(t)) return '';
  if (/[,:]$/.test(t)) t = t.slice(0, -1) + (/:$/.test(t) ? '.' : ','); else if (!/[.!?]$/.test(t)) t += ',';
  return t;
}

/* ===================== Sätze ===================== */
const NOSPLIT = /(?:\b(?:Dr|Prof|Hr|Fr|St|Nr|ca|z|d|u|bzw|usw|evtl|ggf|Str|str)|\b[A-ZÄÖÜ]|\b\d{1,3})\.$/;
/** Zerlegt in sprechbare Stücke: ganze Sätze, sehr lange an Kommas, sehr kurze zusammengefasst. → [{a,b,end}] */
export function sentences(t, max = 230, min = 22) {
  const cut = []; let a = 0;
  for (let i = 0; i < t.length; i++) {
    if (!/[.!?…]/.test(t[i])) continue; let j = i + 1; while (j < t.length && /[.!?…“”"«‘]/.test(t[j])) j++;
    if (j < t.length && !/\s/.test(t[j])) { i = j - 1; continue; }
    if (t[i] === '.' && NOSPLIT.test(t.slice(Math.max(0, i - 8), i + 1))) { i = j - 1; continue; }
    if (j < t.length && /^\s+[a-zäöüß]/.test(t.slice(j)) && t[i] !== '.') { i = j - 1; continue; }
    cut.push([a, j]); a = j; i = j - 1;
  }
  if (t.slice(a).trim()) cut.push([a, t.length]);
  const out = [];
  for (let [s, e] of cut) {
    while (e - s > max) { const w = t.slice(s, s + max); let k = Math.max(w.lastIndexOf(', '), w.lastIndexOf('; '), w.lastIndexOf(' – '), w.lastIndexOf(': ')); if (k < max * 0.35) k = w.lastIndexOf(' '); if (k < 1) k = max - 1; out.push({ a: s, b: s + k + 1, end: 'comma' }); s += k + 1; }
    const p = out[out.length - 1];
    if (p && p.end !== 'comma' && (e - s < min || p.b - p.a < min) && e - p.a <= max) { p.b = e; continue; }
    out.push({ a: s, b: e, end: 'stop' });
  }
  return out.filter((x) => /[a-zäöüß0-9]/i.test(t.slice(x.a, x.b)));
}

/* ===================== Wer ist wer? ===================== */
const F_NAMES = 'Anna,Lena,Mira,Clara,Klara,Sophie,Sofia,Elif,Johanna,Nora,Amelie,Ida,Greta,Luisa,Marlene,Maria,Marie,Emma,Mia,Hanna,Hannah,Lea,Laura,Julia,Lisa,Sarah,Sara,Katharina,Katrin,Kathrin,Eva,Helga,Ingrid,Renate,Monika,Petra,Sabine,Susanne,Claudia,Andrea,Birgit,Heike,Silke,Nicole,Melanie,Stefanie,Sandra,Nadine,Tanja,Martina,Gabriele,Ursula,Gisela,Elisabeth,Margarete,Charlotte,Mathilda,Frieda,Paula,Leonie,Zoe,Zoey,Isabelle,Isabel,Carla,Vanessa,Morgana,Grimelda,Alina,Lara,Jana,Jasmin,Theresa,Helena,Elena,Elsa,Ella,Lina,Lilly,Lily,Lucy,Luna,Magdalena,Rosa,Ruth,Edith,Hilde,Hildegard,Gerda,Erika,Brigitte,Karin,Kerstin,Anja,Antje,Britta,Dagmar,Doris,Ines,Iris,Judith,Miriam,Agnes,Marta,Martha,Beatrix,Beatrice,Alice,Rebecca,Ronja,Svenja,Merle,Wiebke,Aylin,Leyla,Fatima,Freya,Ingeborg,Carmen,Vera,Viktoria,Victoria,Valerie,Yvonne,Franziska,Friederike,Henriette,Antonia,Josephine,Pauline,Romy,Selma,Tilda,Thea,Stella,Jule,Kim,Sina,Tina,Bettina,Christina,Christine,Christa,Cornelia,Irene,Irina,Olga,Natascha,Nina,Mona,Ramona,Diana,Daniela,Michaela,Simone,Sonja,Sigrid'.split(',');
const M_NAMES = 'Jonas,Felix,Leon,Emil,Anton,Paul,Theo,Karl,Carl,Matteo,Viktor,Victor,Julian,Konrad,Michael,Thomas,Andreas,Stefan,Stephan,Peter,Klaus,Wolfgang,Hans,Jürgen,Frank,Uwe,Bernd,Martin,Markus,Matthias,Christian,Daniel,Alexander,Tobias,Sebastian,Jan,Tim,Tom,Ben,Lukas,Lucas,Luca,Noah,Finn,Elias,Louis,Luis,Maximilian,Max,Moritz,Oskar,Henry,Heinrich,Friedrich,Fritz,Otto,Wilhelm,Ernst,Walter,Werner,Günter,Günther,Horst,Dieter,Manfred,Helmut,Gerhard,Rolf,Ralf,Jörg,Holger,Torsten,Thorsten,Sven,Lars,Nils,Niklas,Philipp,Simon,David,Johannes,Johann,Jakob,Jacob,Josef,Joseph,Georg,Ludwig,Hugo,Arthur,Artur,Silas,Rocky,Bruno,Kurt,Erik,Eric,Erich,Dirk,Heiko,Heinz,Hermann,Herbert,Hubert,Ingo,Jens,Joachim,Kai,Kevin,Marcel,Marco,Marius,Mario,Mark,Marc,Norbert,Oliver,Olaf,Patrick,Rainer,René,Richard,Robert,Robin,Roland,Rudolf,Samuel,Siegfried,Steffen,Till,Timo,Ulrich,Udo,Vincent,Volker,Adrian,Albert,Alfred,Benjamin,Benedikt,Björn,Christoph,Christopher,Dominik,Edgar,Eduard,Fabian,Florian,Franz,Gabriel,Gregor,Gustav,Jonathan,Justus,Kilian,Leo,Leopold,Linus,Lorenz,Mats,Mathis,Nico,Nikolai,Pascal,Raphael,Rafael,Roman,Ruben,Theodor,Valentin,Xaver,Ali,Mehmet,Mustafa,Emre,Ahmed,Omar'.split(',');
const FS = new Set(F_NAMES), MS = new Set(M_NAMES);
const F_ROLE = /(mutter|mama|oma|großmutter|tante|schwester|tochter|frau|fräulein|dame|mädchen|königin|prinzessin|hexe|fee|nichte|enkelin|witwe|braut|freundin|gräfin|baronin|göttin|nonne|magd|elfe|elfin|ärztin|[a-zäöüß]{3,}in)$/i;
const M_ROLE = /(vater|papa|opa|großvater|onkel|bruder|sohn|mann|herr|junge|könig|prinz|zauberer|magier|neffe|enkel|witwer|bräutigam|freund|graf|baron|ritter|kapitän|kommissar|arzt|doktor|professor|polizist|wächter|wirt|bauer|förster|händler|fremde|fremder|alte|alter|riese|zwerg|teufel|geist|mönch|priester|pfarrer|lehrer|soldat|general|butler|diener|kellner|fahrer|anwalt|richter|direktor|chef|kunde|gast|bote|dieb|räuber|pirat|seemann|matrose|cowboy|sheriff|drache|wolf|fuchs|rabe|hund|kater|roboter|androide)$/i;
const NOT_NAME = new Set('Der Die Das Den Dem Des Ein Eine Einen Einem Einer Er Sie Es Ich Wir Ihr Du Und Aber Doch Dann Da Als Wenn Was Wer Wie Wo Warum Nein Ja Mit Von Vor Nach In Im Am An Auf Aus Bei Für Zu Zum Zur Noch Nur Nun Jetzt Hier Dort Seine Seinen Seiner Sein Ihre Ihren Ihrer Mein Meine Kapitel Gott Alles Nichts Niemand Jemand Plötzlich Schließlich Endlich Langsam Draußen Drinnen Heute Morgen Gestern Abend Nacht Tag Zeit Haus Tür Hand Auge Augen Kopf Stimme Herz Blick Leben Welt Stadt Wind Regen Licht Diese Dieser Dieses Jeder Jede Beide Alle Viele Später Hinter Über Unter Durch Ohne Gegen Während Weil Dass Ob So Auch Denn Selbst Trotzdem Frau Herr Statt Seit Bis'.split(' '));
export function nameGender(n) { const w = String(n || '').trim().split(/\s+/); for (const x of w) { if (/^(Frau|Fräulein|Lady|Madame|Tante|Oma|Schwester|Königin|Prinzessin|Gräfin)$/.test(x)) return 'f'; if (/^(Herr|Onkel|Opa|Bruder|König|Prinz|Graf|Baron|Lord|Kapitän|Kommissar)$/.test(x)) return 'm'; if (FS.has(x)) return 'f'; if (MS.has(x)) return 'm'; } return null; }
function descGender(d) { d = ' ' + String(d || '') + ' '; const f = (d.match(/\b(sie|ihre?[nmrs]?|Frau|Mutter|Schwester|Tochter|Freundin|weiblich|Mädchen|[A-ZÄÖÜ][a-zäöüß]{3,}in)\b/g) || []).length, m = (d.match(/\b(er|seine?[nmrs]?|ihm|Mann|Vater|Bruder|Sohn|männlich|Junge|Kapitän|Seemann)\b/g) || []).length; return f > m ? 'f' : m > f ? 'm' : null; }
const nounGender = (art, noun) => { if (/^(Mädchen|Fräulein|Frau)$/i.test(noun)) return 'f'; if (/^(der|ein|sein|mein|ihr|dein)$/i.test(art) && !F_ROLE.test(noun)) return 'm'; if (/^(die|eine|seine|meine|ihre|deine)$/i.test(art)) return 'f'; return F_ROLE.test(noun) ? 'f' : M_ROLE.test(noun) ? 'm' : null; };

/** Besetzung: Figuren mit Geschlecht und fester Stimme. story.voices = eigene Wahl {Name: {v, g}} */
export function buildCast(story, narrator = 'm5') {
  const C = new Map(); const add = (name, g, d = '', role = '') => { name = String(name || '').replace(/\(.*?\)|[„“"]/g, '').trim(); if (!name || name.length > 40) return null; if (!C.has(name)) C.set(name, { name, g: g || null, desc: d, role, n: 0 }); const c = C.get(name); if (!c.g && g) c.g = g; return c; };
  const h = story.hero || {}; if (h.name) add(h.name, h.gender === 'm' ? 'm' : 'f', h.age ? h.age + ' Jahre' : '', 'Hauptfigur');
  (story.plan?.characters || []).forEach((c) => { const hero = h.name && String(c.name || '').split(/\s+/).includes(h.name.split(/\s+/)[0]); if (hero) { const e = C.get(h.name.trim()); if (e) { e.alias = c.name; return; } } add(c.name, /^[mf]$/.test(c.gender) ? c.gender : nameGender(c.name) || descGender(`${c.role} ${c.description}`), c.description || '', c.role || ''); });
  (story.chapters || []).forEach((ch) => (ch.regie?.list || []).forEach((r) => r.who && add(r.who, r.g)));
  // Bekannte Vornamen im Text, die mehrfach vorkommen
  const cnt = {}; (story.chapters || []).forEach((ch) => ch.paras.forEach((p) => (p.text.match(/\b[A-ZÄÖÜ][a-zäöüß]{2,}\b/g) || []).forEach((w) => { if (FS.has(w) || MS.has(w)) cnt[w] = (cnt[w] || 0) + 1; })));
  Object.entries(cnt).filter(([w, n]) => n >= 2 && ![...C.values()].some((c) => `${c.name} ${c.alias || ''}`.split(/\s+/).includes(w))).forEach(([w]) => add(w, FS.has(w) ? 'f' : 'm'));
  const used = {}; const old = (c) => /\b(alt|alte[rnms]?|greis\w*|großvater|großmutter|oma|opa|(6|7|8|9)\d Jahre|\((6|7|8|9)\d)/i.test(`${c.desc} ${c.role} ${c.name}`), young = (c) => /\b(jung\w*|kind|mädchen|junge|teenager|(1\d|2[0-5]|[5-9]) Jahre)/i.test(`${c.desc} ${c.role} ${c.name}`);
  for (const c of C.values()) {
    const o = story.voices?.[c.name]; if (o?.g) c.g = o.g; c.g = c.g || 'm';
    if (o?.v && voiceById(o.v).g === c.g) { c.v = o.v; used[o.v] = (used[o.v] || 0) + 1; }
  }
  for (const c of C.values()) { if (c.v) continue;
    const pref = c.g === 'f' ? (old(c) ? ['f5', 'f3', 'f1', 'f2', 'f4'] : young(c) ? ['f4', 'f2', 'f3', 'f1', 'f5'] : ['f2', 'f3', 'f1', 'f4', 'f5']) : (old(c) ? ['m2', 'm5', 'm4', 'm3', 'm1'] : young(c) ? ['m1', 'm3', 'm4', 'm2', 'm5'] : ['m4', 'm1', 'm2', 'm3', 'm5']);
    c.v = pref.filter((v) => v !== narrator).sort((a, b) => (used[a] || 0) - (used[b] || 0))[0]; used[c.v] = (used[c.v] || 0) + 1; }
  return C;
}
export function findChar(cast, w) { if (!w) return null; if (cast.has(w)) return cast.get(w); const f = w.split(/\s+/); for (const c of cast.values()) { const p = `${c.name} ${c.alias || ''}`.split(/\s+/); if (f.some((x) => x.length > 2 && !NOT_NAME.has(x) && p.includes(x))) return c; } return null; }

/* ===================== Stimmung ===================== */
// speed/gain/pitch steuern die eingebaute Stimme, style den Studio-Sprecher
export const MOODS = {
  neutral: { name: 'ruhig', speed: 1, gain: 1, pitch: 1, style: '' },
  shout: { name: 'laut, rufend', speed: 1.05, gain: 1.35, pitch: 1.045, style: 'shouting loudly, forceful' },
  angry: { name: 'wütend', speed: 1.05, gain: 1.25, pitch: 0.985, style: 'angry, sharp, through clenched teeth' },
  whisper: { name: 'flüsternd', speed: 0.92, gain: 0.62, pitch: 0.99, soft: true, style: 'whispering, breathy, secretive' },
  quiet: { name: 'leise', speed: 0.95, gain: 0.78, pitch: 0.99, soft: true, style: 'quietly, subdued, close to the listener' },
  sad: { name: 'traurig', speed: 0.88, gain: 0.82, pitch: 0.97, tag: '<sigh>', style: 'sad, voice close to tears, slow' },
  happy: { name: 'fröhlich', speed: 1.03, gain: 1.08, pitch: 1.035, style: 'joyful, smiling, warm' },
  laugh: { name: 'lachend', speed: 1.02, gain: 1.08, pitch: 1.03, tag: '<laugh>', style: 'laughing while speaking, amused' },
  scared: { name: 'ängstlich', speed: 1.04, gain: 0.86, pitch: 1.035, tag: '<breath>', style: 'frightened, trembling, short of breath' },
  tender: { name: 'zärtlich', speed: 0.92, gain: 0.8, pitch: 0.99, soft: true, style: 'tender, intimate, soft and loving' },
  firm: { name: 'bestimmt', speed: 0.95, gain: 1.12, pitch: 0.975, style: 'firm, cold, authoritative' },
  tired: { name: 'erschöpft', speed: 0.87, gain: 0.8, pitch: 0.97, tag: '<breath>', style: 'exhausted, heavy, slow' },
  surprised: { name: 'überrascht', speed: 1.02, gain: 1.1, pitch: 1.05, style: 'astonished, incredulous' },
  tense: { name: 'gespannt', speed: 0.94, gain: 0.92, pitch: 0.985, style: 'suspenseful, hushed, tense storytelling' },
};
const CUES = [ // Reihenfolge = Vorrang; Redebegleitsatz
  ['whisper', /flüster|wisper|haucht|raunt|raunen|murmel|tuschel|kaum hörbar/i], ['angry', /bitter|höhn|spött|verächtlich/i], ['laugh', /lacht|lachen|lachend|kicher|prust|schmunzel|grins|amüsier/i],
  ['angry', /zisch|knurr|fauch|fuhr .{0,20}an\b|wütend|zornig|wut\b|zorn|schnaubt|herrscht|gereizt|biss .{0,12}hervor|bellte/i], ['shout', /brüll|schrie|schrei|\brief|\bruft|rufend|kreisch|donnert|laut(?!los)|johl/i],
  ['sad', /schluchz|weint|weinend|tränen|traurig|seufz|bedrückt|wehmütig|erstickt|mit brüchiger|gebrochen/i], ['scared', /stammel|stotter|zitter|bebend|bebte|ängstlich|angst|panisch|panik|erschrocken|keucht|entsetzt/i],
  ['tender', /zärtlich|liebevoll|sanft|zart\b|küsst|streichel|beruhigend/i], ['tired', /erschöpft|müde|matt\b|schwach|stöhnt|ächzt|krächz/i], ['happy', /jubel|strahl|fröhlich|freudig|begeistert|glücklich|lächel|freut/i],
  ['quiet', /leise|gedämpft/i], ['surprised', /überrascht|verblüfft|staun|ungläubig|erstaunt|verwundert/i], ['firm', /befahl|befiehlt|bestimmt|streng|kalt\b|kühl|eisig|entschlossen|ernst\b|drohte|warnte|schneidend/i],
];
const INNER = [['laugh', /\b(haha|hihi|hehe)/i], ['tender', /\b(ich liebe dich|mein liebling|mein schatz|liebste[rn]?)\b/i], ['sad', /\b(es tut mir (so )?leid|verzeih|leb wohl|ich vermisse|gestorben)\b/i], ['scared', /\b(hilfe|bitte nicht|was war das|lauf)\b.*[!?…]/i], ['angry', /\b(verdammt|verschwinde|halt den mund|wie kannst du|lügner|hasse|zur hölle|schweig)\b/i], ['happy', /\b(wunderbar|großartig|endlich|geschafft|herrlich|hurra|juhu)\b.*!/i], ['surprised', /^(was|wie|du|unmöglich|wirklich|nein)\b.{0,25}\?!?$|unglaublich/i]];
export function mood(quote, tag) { for (const [m, re] of CUES) if (re.test(tag)) return m; for (const [m, re] of INNER) if (re.test(quote)) return m; const letters = quote.replace(/[^A-Za-zÄÖÜäöüß]/g, ''); if (letters.length > 4 && letters === letters.toUpperCase()) return 'shout'; if (/!/.test(quote)) return quote.length < 45 ? 'shout' : 'happy'; return 'neutral'; }
const TENSE = /dunkel|finster|schatten|stille|plötzlich|knarr|schrei|blut|kälte|kalte|angst|zitter|gefahr|schritte|lautlos|tot\b|tod|grauen|nebel|atem an/gi, SOFT = /tränen|abschied|grab|trauer|einsam|vermisst|verlor|weinte|sanft|zärtlich|kuss|küsst/gi;
export function narratorMood(t) { const a = (t.match(TENSE) || []).length, b = (t.match(SOFT) || []).length; return a >= 2 && a >= b ? 'tense' : b >= 2 ? 'sad' : 'neutral'; }

/* ===================== Drehbuch ===================== */
const Q = /„[^“”"„]*(?:[“”"]|$)|»[^»«]*(?:«|$)|«[^»«]*(?:»|$)|“[^“”]*(?:”|$)|"[^"]*(?:"|$)/g;
const VERB = 'sagte|sagt|fragte|fragt|rief|ruft|antwortete|antwortet|erwiderte|erwidert|meinte|meint|flüsterte|flüstert|murmelte|murmelt|brüllte|brüllt|schrie|schreit|zischte|zischt|knurrte|knurrt|fauchte|raunte|hauchte|wisperte|seufzte|seufzt|lachte|lacht|kicherte|grinste|lächelte|stammelte|stotterte|keuchte|schluchzte|befahl|erklärte|erklärt|fügte|ergänzte|entgegnete|entgegnet|bemerkte|begann|fuhr|wiederholte|versprach|warnte|drohte|bat|gestand|gab|stellte|krächzte|stöhnte|jubelte|bellte|donnerte|unterbrach|widersprach|bestätigte|nickte|wollte|hörte|dachte|quakte|brummte|piepste|kommentierte|schnaubte|flehte|bettelte|kreischte|höhnte|spottete|scherzte|tröstete|verkündete|forderte|schlug|hakte|setzte|stieß|presste|kam|klang|sprach|spricht|schwor|überlegte|staunte|wunderte|protestierte|mahnte|begrüßte|verabschiedete|stimmte|korrigierte|echote|schnauzte|blaffte|grummelte|plapperte|prustete';
const W = '[A-ZÄÖÜ][a-zäöüßé]+';
const SUBJ = `([Ee]r|[Ss]ie|[Ii]ch|[Ee]s)\\b|((?:Frau|Herr|Doktor|Dr\\.|Professor|Tante|Onkel|Oma|Opa|Kapitän|Kommissar|Lady|Madame|Baron|Graf)\\s${W}|${W}(?:\\s${W})?)|([Dd]er|[Dd]ie|[Dd]as|[Ee]ine?|[Ss]eine?|[Ii]hre?|[Mm]eine?|[Dd]eine?)\\s(?:[a-zäöüß]+e[rns]?\\s){0,2}(${W})`;
const AFTER = new RegExp(`^[\\s,–—-]*(?:${VERB})\\s(?:sich\\s)?(?:${SUBJ})`), BEFORE = new RegExp(`(?:^|[\\s,])(?:${SUBJ})`, 'g');

export function paraKey(t) { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
export function listQuotes(ch) { const out = []; ch.paras.forEach((p, pi) => { const t = clean(p.text); for (const m of t.matchAll(Q)) if (isSpeech(t, m)) out.push({ pi, a: m.index, text: m[0] }); }); return out; }
export const clean = (t) => String(t).replace(/\s+/g, ' ').trim();
// Titel/Begriffe in Anführungszeichen („Glück“) sind keine Rede
function isSpeech(t, m) { const s = m[0].replace(/[„“”"»«]/g, '').trim(); if (!s) return false; const after = t.slice(m.index + m[0].length); const before = t.slice(0, m.index).trim();
  if (/[.!?…,–—]$/.test(s)) return true; if (/^\s*[,–—]/.test(after) || /:$/.test(before) || !before) return new RegExp(`^[\\s,–—]*(?:${VERB})\\b`).test(after) || /:$/.test(before) || s.split(' ').length > 3; return s.split(' ').length > 5; }

/** Kapitel → Absätze → Abschnitte {who, v, mood, a, b, text, q}. st = fortlaufender Gesprächszustand. */
export function direct(story, cast, ci, opts = {}) {
  const ch = story.chapters[ci]; const nar = opts.narrator || 'm5'; const roles = opts.roles !== false; const st = { last: { m: null, f: null }, talk: [] };
  const regie = ch.regie && ch.regie.n === ch.paras.length ? new Map(ch.regie.list.map((r) => [`${r.pi}:${r.a}`, r])) : null;
  const heroIch = story.pov === 'ich' ? findChar(cast, story.hero?.name) : null;
  const anon = (g, label, old) => { const k = '~' + label; if (!st[k]) { const pool = VOICES.filter((v) => v.g === g && v.id !== nar); const load = {}; for (const c of cast.values()) load[c.v] = (load[c.v] || 0) + (c.n || 0) + 1; Object.keys(st).filter((x) => x[0] === '~').forEach((x) => { load[st[x].v] = (load[st[x].v] || 0) + 1; }); const pref = old ? ['m2', 'f5'] : []; pool.sort((x, y) => (pref.includes(y.id) - pref.includes(x.id)) || (load[x.id] || 0) - (load[y.id] || 0)); st[k] = { name: label, g, v: pool[0].id }; } return st[k]; };
  const see = (txt) => { for (const m of txt.matchAll(/[A-ZÄÖÜ][a-zäöüßé]{2,}/g)) { if (NOT_NAME.has(m[0])) continue; const c = findChar(cast, m[0]); if (c) st.last[c.g] = c; } };
  const who = (m) => { if (!m) return null; let [, pro, nm, art, noun] = m;
    if (pro) { pro = pro.toLowerCase(); if (pro === 'er') return st.last.m || anon('m', 'Er'); if (pro === 'sie') return st.last.f || anon('f', 'Sie'); if (pro === 'ich') return heroIch || null; return null; }
    if (nm) { if (NOT_NAME.has(nm.split(' ')[0]) && !/^(Frau|Herr)\s/.test(nm)) return null; const c = findChar(cast, nm); if (c) return c; const g = nameGender(nm) || (F_ROLE.test(nm) ? 'f' : M_ROLE.test(nm) ? 'm' : null); return g ? anon(g, nm) : null; }
    if (noun) { const c = findChar(cast, noun); if (c) return c; const g = nounGender(art, noun); return g && (F_ROLE.test(noun) || M_ROLE.test(noun)) ? anon(g, noun, /\b(alte[rnms]?|greise?)\b/i.test(m[0])) : null; } return null; };
  return ch.paras.map((p, pi) => {
    const t = clean(p.text); const segs = []; let pos = 0; const qs = [...t.matchAll(Q)].filter((m) => isSpeech(t, m)); const nm = opts.moods === false ? 'neutral' : narratorMood(t.replace(Q, ''));
    const nar1 = (a, b) => { if (t.slice(a, b).trim()) segs.push({ who: null, v: nar, mood: nm, a, b, q: false }); };
    if (!qs.length) { see(t); nar1(0, t.length); st.gap = (st.gap || 0) + 1; if (st.gap > 1) st.talk = []; return { key: `${ci}:${pi}`, text: t, segs }; }
    const intro = qs.map((m) => m[0].match(/(?:[Ii]ch bin|[Mm]ein Name ist|[Ii]ch heiße)\s(?:der |die )?([A-ZÄÖÜ][a-zäöüß]+)/)).map((m) => m && findChar(cast, m[1])).find(Boolean);
    let inPara = null, mPara = null; st.gap = 0;
    qs.forEach((m, qi) => {
      const a = m.index, b = a + m[0].length; const before = t.slice(pos, a), nextA = qs[qi + 1]?.index ?? t.length, after = t.slice(b, nextA);
      see(before); let sp = null; const tagEnd = after.search(/[.!?]/); const tag = tagEnd < 0 ? after : after.slice(0, tagEnd + 1); let cue = '';
      const r = regie?.get(`${pi}:${a}`);
      const ma = after.match(AFTER); if (ma) { sp = who(ma); cue = tag; }
      else if (/:\s*$/.test(before) || (before.trim() && qi === 0)) { const s = before.trim().split(/(?<=[.!?])\s/).pop(); const c = [...s.matchAll(BEFORE)].map(who).find(Boolean); if (c && (/:\s*$/.test(before) || !inPara)) sp = c; cue = s; }
      if (r) { sp = findChar(cast, r.who) || (r.who ? anon(r.g === 'f' ? 'f' : 'm', r.who) : sp); }
      if (intro && (!sp || (sp.n === undefined && sp.g === intro.g))) sp = intro;
      if (!sp && inPara) sp = inPara; // gleicher Absatz = gleiche Person
      if (!sp) { const s = after.match(new RegExp(`^\\s*(?:${SUBJ})`)); if (s) { sp = who(s); cue = cue || tag; } }
      if (!sp && st.talk.length > 1) sp = st.talk[st.talk.length - 2]; // Wechselrede
      if (!sp && st.talk.length === 1) sp = [st.last.m, st.last.f].find((x) => x && x !== st.talk[0]) || null;
      if (!sp) sp = st.last.f || st.last.m;
      if (!sp) sp = anon('f', 'Stimme'); inPara = sp; if (st.talk[st.talk.length - 1] !== sp) st.talk.push(sp); if (!sp.name.startsWith('~')) st.last[sp.g] = sp; if (sp.n !== undefined) sp.n++;
      nar1(pos, a); const inner = m[0].replace(/^[„“”"»«]|[“”"»«]$/g, '').trim(); let md = opts.moods === false ? 'neutral' : r?.m && MOODS[r.m] ? r.m : mood(inner, cue); if (md === 'neutral' && mPara && opts.moods !== false && !r) md = mPara; mPara = md === 'neutral' ? null : md;
      segs.push({ who: roles ? sp.name : null, v: roles ? sp.v : nar, mood: md, a, b, q: true }); pos = b; if (qi === qs.length - 1) see(after);
    });
    nar1(pos, t.length); return { key: `${ci}:${pi}`, text: t, segs };
  });
}
