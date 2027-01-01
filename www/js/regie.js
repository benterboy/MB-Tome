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
// Lautschrift für Wörter, die das Stimmmodell falsch liest (mit Vergleichsaufnahmen geprüft). Wirkt nur auf den Ton, nie auf den Text.
export const RESPELL = [
  [/\bMichael(s?)\b/g, 'Micha-ehl$1'], [/\bMichaela(s?)\b/g, 'Micha-ehla$1'], [/\bRaphael(s?)\b/g, 'Rafa-ehl$1'], [/\bRafael(s?)\b/g, 'Rafa-ehl$1'],
  [/\bChamäleon/g, 'Kamähleon'], [/\bchamäleon/g, 'kamähleon'], [/\bChor(?=s?\b|es\b|gesang|leiter|probe|sänger)/g, 'Kohr'], [/\bChöre/g, 'Köhre'],
  [/(\b|[a-zäöüß])([Cc])harakter/g, (m, a, c) => a + (c === 'C' ? 'K' : 'k') + 'arakter'], [/\bChao(s|t)/g, 'Kao$1'], [/\bchaot/g, 'kaot'], [/\bChroni/g, 'Kroni'], [/\bchroni/g, 'kroni'], [/\bChrist(?!oph)/g, 'Krist'], [/\bchrist/g, 'krist'], [/\bChristoph/g, 'Kristof'], [/\bChrom/g, 'Krom'], [/\bChlor/g, 'Klor'], [/\bCholesterin/g, 'Kolesterin'], [/\bChemnitz/g, 'Kemnitz'],
  [/rchester/g, 'rkester'], [/\bMelanchol/g, 'Melankol'], [/\bmelanchol/g, 'melankol'],
  // Im Hörtest (tools/aussprache-*) als falsch erkannt und mit dieser Schreibung klar besser
  [/(B|b)rise(?=n?\b)/g, '$1riese'], [/\b(P|p)rise(?=n?\b)/g, '$1riese'], [/\bJade(?=\b|n|r)/g, 'Jahde'], [/\bPoet\b/g, 'Po-eet'], [/\bOase(?=n?\b)/g, 'Oahse'], [/\bTage\b/g, 'Tahge'], [/\bKater(?=s?\b)/g, 'Kahter'],
  [/(?<![Mm]a)(D|d)ame\b/g, '$1ahme'], [/\bFee\b/g, 'Feh'], [/\bKaffee\b/g, 'Kaffeh'], [/\bOrchidee\b/g, 'Orchideeh'], [/\bSehnsucht/g, 'Sehn-sucht'], [/\bKaruss?ell/g, 'Karusell'],
  [/([HhMm])äuschen\b/g, (m, a) => (/[Hh]/.test(a) ? a + 'äus-chen' : m)], [/\b(H|N)äschen\b/g, '$1äs-chen'], [/(G|g)läschen\b/g, '$1läs-chen'], [/(R|r)adieschen\b/g, '$1adies-chen'], [/(H|h)ausschuh/g, '$1aus-schuh'], [/(G|g)lasscherbe/g, '$1las-scherbe'],
  [/\b(B|b)eeil/g, '$1e-eil'], [/\b(G|g)eirrt/g, '$1e-irrt'], [/(M|m)aschine\b/g, '$1aschiene'], [/(G|g)ardine\b/g, '$1ardiene'], [/(T|t)urbine\b/g, '$1urbiene'], [/\bRosine\b/g, 'Rosiene'], [/(L|l)awine\b/g, '$1awihne'], [/\bMine\b/g, 'Mihne'], [/\bVioline\b/g, 'Wiolihne'],
  [/\bPinguin\b/g, 'Pingu-in'], [/(J|j)ubiläum/g, '$1ubilä-um'], [/(Z|z)ylinder/g, '$1ülinder'], [/(H|h)ymne/g, '$1ümne'], [/\bZypresse/g, 'Zü-presse'], [/(B|b)equem/g, '$1equehm'], [/\bCousin(?=s?\b)/g, 'Kusäng'], [/(C|c)hampignon/g, (m, c) => (c === 'C' ? 'S' : 's') + 'champinjong'], [/\bIngenieur/g, 'Inschenjör'],
  [/\bMedaillon/g, 'Medalljon'], [/\bCello/g, 'Tschello'], [/\bVatikan/g, 'Watikan'], [/\b(V|v)ase(?=n?\b)/g, (m, c) => (c === 'V' ? 'W' : 'w') + 'ahse'], [/(E|e)idechse/g, '$1idekse'], [/\bService\b/g, 'Sörwis'], [/\bStil\b/g, 'Stiel'], [/\bLust\b/g, 'Lußt'], [/\bOst\b/g, 'Oßt'],
  [/\bschob(?=en\b|st\b|\b)/g, 'schohb'], [/\bzog\b/g, 'zohk'], [/\bNixe\b/g, 'Nix-e'], [/\bRaupe\b/g, 'Raupeh'], [/\bIrrlicht/g, 'Irr-licht'], [/\bKobold/g, 'Kohbold'], [/\bLibelle/g, 'Libbelle'], [/\bDolch\b/g, 'Dollch'], [/\bSteg\b/g, 'Stehg'], [/\bAlibi/g, 'Aliebi'],
  [/^Gras\b/g, ', Gras'], [/([.!?]) Gras\b/g, '$1 , Gras'],
  [/\bLavendel/g, 'Lawenndel'], [/\blavendel/g, 'lawenndel'], [/([a-zäöüß]{3,})lavendel/g, '$1-Lawenndel'],
];
// Fuge vor Vokal hörbar machen: Kräuter|aroma
const FUGE = /([a-zäöüß]{3,})(aroma|aromen|aromas)\b/g;
const rx = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let LEX = [];
/** Eigenes Aussprache-Wörterbuch: [{w:'Gersdorf', s:'Gerstorf'}] */
export function setLexicon(l) { LEX = (l || []).filter((e) => e.w && e.s).map((e) => [new RegExp(`(?<![A-Za-zÄÖÜäöüß])${rx(e.w)}(?![A-Za-zÄÖÜäöüß])`, 'g'), e.s]); }
function respell(t, own = true) { LEX.forEach(([a, b]) => { t = t.replace(a, () => b); }); if (!own) return t; RESPELL.forEach(([a, b]) => { t = t.replace(a, b); }); return t.replace(FUGE, (m, a, b) => `${a} ${b[0].toUpperCase()}${b.slice(1)}`); }
/** Text so aufbereiten, dass er deutlich und richtig ausgesprochen wird. */
/** own=false: für Studio-Stimmen, die Deutsch selbst richtig aussprechen (nur das eigene Wörterbuch gilt). */
export function pronounce(t, own = true) {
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
  t = respell(t.replace(/(^|[\s(])['‘’`´]+/g, '$1').replace(/['‘’`´]+(?=[\s,.!?:]|$)/g, ''), own);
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
const F_NAMES = 'Anna,Lena,Mira,Clara,Klara,Sophie,Sofia,Elif,Johanna,Nora,Amelie,Ida,Greta,Luisa,Marlene,Maria,Marie,Emma,Mia,Hanna,Hannah,Lea,Laura,Julia,Lisa,Sarah,Sara,Katharina,Katrin,Kathrin,Eva,Helga,Ingrid,Renate,Monika,Petra,Sabine,Susanne,Claudia,Andrea,Birgit,Heike,Silke,Nicole,Melanie,Stefanie,Sandra,Nadine,Tanja,Martina,Gabriele,Ursula,Gisela,Elisabeth,Margarete,Charlotte,Mathilda,Frieda,Paula,Leonie,Zoe,Zoey,Isabelle,Isabel,Carla,Vanessa,Morgana,Grimelda,Alina,Lara,Jana,Jasmin,Theresa,Helena,Elena,Elsa,Ella,Lina,Lilly,Lily,Lucy,Luna,Magdalena,Rosa,Ruth,Edith,Hilde,Hildegard,Gerda,Erika,Brigitte,Karin,Kerstin,Anja,Antje,Britta,Dagmar,Doris,Ines,Iris,Judith,Miriam,Agnes,Marta,Martha,Beatrix,Beatrice,Alice,Rebecca,Ronja,Svenja,Merle,Wiebke,Bibi,Bibbi,Mimi,Lilli,Lili,Conny,Uschi,Gabi,Steffi,Susi,Heidi,Trudi,Moni,Rosi,Evi,Fanny,Emily,Emely,Amy,Betty,Molly,Polly,Nelly,Kelly,Jenny,Lucie,Sophia,Emilia,Annika,Annette,Beate,Barbara,Bianca,Carina,Karina,Carolin,Caroline,Denise,Elke,Elli,Finja,Gundula,Hedwig,Janina,Jessica,Jacqueline,Karla,Käthe,Larissa,Linda,Lotte,Louisa,Luise,Madeleine,Manuela,Margit,Marion,Marlies,Meike,Maike,Mareike,Nele,Patricia,Regina,Roswitha,Sabrina,Saskia,Silvia,Sylvia,Tamara,Ulrike,Ute,Verena,Waltraud,Zara,Aylin,Leyla,Fatima,Freya,Ingeborg,Carmen,Vera,Viktoria,Victoria,Valerie,Yvonne,Franziska,Friederike,Henriette,Antonia,Josephine,Pauline,Romy,Selma,Tilda,Thea,Stella,Jule,Kim,Sina,Tina,Bettina,Christina,Christine,Christa,Cornelia,Irene,Irina,Olga,Natascha,Nina,Mona,Ramona,Diana,Daniela,Michaela,Simone,Sonja,Sigrid'.split(',');
const M_NAMES = 'Jonas,Felix,Leon,Emil,Anton,Paul,Theo,Karl,Carl,Matteo,Viktor,Victor,Julian,Konrad,Michael,Thomas,Andreas,Stefan,Stephan,Peter,Klaus,Wolfgang,Hans,Jürgen,Frank,Uwe,Bernd,Martin,Markus,Matthias,Christian,Daniel,Alexander,Tobias,Sebastian,Jan,Tim,Tom,Ben,Lukas,Lucas,Luca,Noah,Finn,Elias,Louis,Luis,Maximilian,Max,Moritz,Oskar,Henry,Heinrich,Friedrich,Fritz,Otto,Wilhelm,Ernst,Walter,Werner,Günter,Günther,Horst,Dieter,Manfred,Helmut,Gerhard,Rolf,Ralf,Jörg,Holger,Torsten,Thorsten,Sven,Lars,Nils,Niklas,Philipp,Simon,David,Johannes,Johann,Jakob,Jacob,Josef,Joseph,Georg,Ludwig,Hugo,Arthur,Artur,Silas,Rocky,Bruno,Kurt,Erik,Eric,Erich,Dirk,Heiko,Heinz,Hermann,Herbert,Hubert,Ingo,Jens,Joachim,Kai,Kevin,Marcel,Marco,Marius,Mario,Mark,Marc,Norbert,Oliver,Olaf,Patrick,Rainer,René,Richard,Robert,Robin,Roland,Rudolf,Samuel,Siegfried,Steffen,Till,Timo,Ulrich,Udo,Vincent,Volker,Adrian,Albert,Alfred,Benjamin,Benedikt,Björn,Christoph,Christopher,Dominik,Edgar,Eduard,Fabian,Florian,Franz,Gabriel,Gregor,Gustav,Jonathan,Justus,Kilian,Leo,Leopold,Linus,Lorenz,Mats,Mathis,Nico,Nikolai,Pascal,Raphael,Rafael,Roman,Ruben,Theodor,Valentin,Xaver,Flo,Florian,Basti,Toni,Willi,Willy,Rudi,Uli,Hansi,Michi,Micha,Andi,Charly,Harry,Teddy,Freddy,Jimmy,Johnny,Achim,Arne,Arno,Axel,Bastian,Bert,Bernhard,Boris,Burkhard,Carsten,Karsten,Claus,Constantin,Konstantin,Detlef,Egon,Emanuel,Enrico,Erwin,Eugen,Falk,Ferdinand,Gerd,Gottfried,Hannes,Harald,Hartmut,Hendrik,Henrik,Henning,Ignaz,Jannik,Jannis,Joschua,Joshua,Julius,Jim,Jack,John,Lennard,Lennart,Levi,Lothar,Magnus,Malte,Manuel,Marvin,Maurice,Milan,Mika,Nikolaus,Ole,Pepe,Pierre,Raimund,Reinhard,Reinhold,Rico,Rüdiger,Sascha,Severin,Sönke,Tilo,Thilo,Tristan,Urs,Veit,Waldemar,Wilfried,Winfried,Yannick,Ali,Mehmet,Mustafa,Emre,Ahmed,Omar'.split(',');
const FS = new Set(F_NAMES), MS = new Set(M_NAMES);
const F_ROLE = /(mutter|mama|oma|großmutter|tante|schwester|tochter|frau|fräulein|dame|mädchen|königin|prinzessin|hexe|fee|nichte|enkelin|witwe|braut|freundin|gräfin|baronin|göttin|nonne|magd|elfe|elfin|ärztin|[a-zäöüß]{3,}in)$/i;
const M_ROLE = /(vater|papa|opa|großvater|onkel|bruder|sohn|mann|herr|junge|könig|prinz|zauberer|magier|neffe|enkel|witwer|bräutigam|freund|graf|baron|ritter|kapitän|kommissar|arzt|doktor|professor|polizist|wächter|wirt|bauer|förster|händler|fremde|fremder|alte|alter|riese|zwerg|teufel|geist|mönch|priester|pfarrer|lehrer|soldat|general|butler|diener|kellner|fahrer|anwalt|richter|direktor|chef|kunde|gast|bote|dieb|räuber|pirat|seemann|matrose|cowboy|sheriff|drache|wolf|fuchs|rabe|hund|kater|roboter|androide)$/i;
const NOT_NAME = new Set('Der Die Das Den Dem Des Ein Eine Einen Einem Einer Er Sie Es Ich Wir Ihr Du Und Aber Doch Dann Da Als Wenn Was Wer Wie Wo Warum Nein Ja Mit Von Vor Nach In Im Am An Auf Aus Bei Für Zu Zum Zur Noch Nur Nun Jetzt Hier Dort Seine Seinen Seiner Sein Ihre Ihren Ihrer Mein Meine Kapitel Gott Alles Nichts Niemand Jemand Plötzlich Schließlich Endlich Langsam Draußen Drinnen Heute Morgen Gestern Abend Nacht Tag Zeit Haus Tür Hand Auge Augen Kopf Stimme Herz Blick Leben Welt Stadt Wind Regen Licht Diese Dieser Dieses Jeder Jede Beide Alle Viele Später Hinter Über Unter Durch Ohne Gegen Während Weil Dass Ob So Auch Denn Selbst Trotzdem Frau Herr Statt Seit Bis'.split(' '));
export function nameGender(n) { const w = String(n || '').trim().split(/\s+/); for (const x of w) { if (/^(Frau|Fräulein|Lady|Madame|Tante|Oma|Schwester|Königin|Prinzessin|Gräfin)$/.test(x)) return 'f'; if (/^(Herr|Onkel|Opa|Bruder|König|Prinz|Graf|Baron|Lord|Kapitän|Kommissar)$/.test(x)) return 'm'; if (FS.has(x)) return 'f'; if (MS.has(x)) return 'm'; } return null; }
function descGender(d) { d = ' ' + String(d || '') + ' '; const f = (d.match(/\b(sie|ihre?[nmrs]?|Frau|Mutter|Schwester|Tochter|Freundin|weiblich|Mädchen|[A-ZÄÖÜ][a-zäöüß]{3,}in)\b/g) || []).length, m = (d.match(/\b(er|seine?[nmrs]?|ihm|Mann|Vater|Bruder|Sohn|männlich|Junge|Kapitän|Seemann)\b/g) || []).length; return f > m ? 'f' : m > f ? 'm' : null; }
const nounGender = (art, noun) => { if (/^(Mädchen|Fräulein|Frau)$/i.test(noun)) return 'f'; if (/^(der|ein|sein|mein|ihr|dein)$/i.test(art) && !F_ROLE.test(noun)) return 'm'; if (/^(die|eine|seine|meine|ihre|deine)$/i.test(art)) return 'f'; return F_ROLE.test(noun) ? 'f' : M_ROLE.test(noun) ? 'm' : null; };

// Geschlecht eines unbekannten Namens aus dem Text ableiten: Womit wird er danach aufgegriffen – „er/sein“ oder „sie/ihr“?
function evidence(paras, name) {
  let m = 0, f = 0; const re = new RegExp(`\\b${rx(name)}\\b`, 'g');
  for (const t of paras) for (const h of t.matchAll(re)) { const pre = t.slice(Math.max(0, h.index - 14), h.index); if (/\b(Frau|Tante|Oma|Schwester|die (kleine|junge|alte))\s$/.test(pre)) f += 3; if (/\b(Herr|Onkel|Opa|Bruder|der (kleine|junge|alte))\s$/.test(pre)) m += 3;
    const nx = t.slice(h.index + name.length, h.index + name.length + 130).replace(Q, ' ').split(/\b[A-ZÄÖÜ][a-zäöü]+\b(?=\s(?:sagte|rief|fragte|und|nahm|ging))/)[0]; const g = nx.match(/\b(er|sein|seine[nmrs]?|ihm|ihn|Er|Sein|Seine)\b|\b(sie|ihre?[nmrs]?|Sie|Ihre?)\b/); if (g) g[1] ? m++ : f++; }
  return m + f < 1 ? null : m > f ? 'm' : f > m ? 'f' : null;
}
/** Alle sprechenden Figuren des Buches finden (Name + Redeverb, Stichwort „Ich bin …“). */
export function speakers(paras) {
  const cnt = {}; const hit = (n) => { if (n && !NOT_NAME.has(n) && !/(te|ten|en)$/.test(n) | (FS.has(n) || MS.has(n))) cnt[n] = (cnt[n] || 0) + 1; }; const a = new RegExp(`\\b(?:${VERB})\\s(?:sich\\s)?(${W})\\b`, 'g'), b = new RegExp(`(?:^|[.!?“”"«]\\s?)(${W})\\s(?:${VERB})\\b`, 'g');
  for (const t of paras) { const n = t.replace(Q, (q) => '“' + ' '.repeat(Math.max(0, q.length - 2)) + '“'); for (const h of n.matchAll(a)) hit(h[1]); for (const h of n.matchAll(b)) hit(h[1]); for (const h of t.matchAll(/(\S+\s+)?\b([A-ZÄÖÜ][a-zäöüß]{2,})\b/g)) { const w = h[2]; if ((FS.has(w) || MS.has(w)) && !/^(am|den|dem|zum|im|vom|einem|einen|beim|ans?|diesem|eine[rn]?)\s/i.test(h[1] || '')) cnt[w] = (cnt[w] || 0) + 0.5; } }
  return cnt;
}
/** Besetzung: Figuren mit Geschlecht und fester Stimme – einmal festgelegt, bleibt sie für das ganze Buch (story.castv).
 *  story.voices = eigene Wahl {Name: {v, g}} hat immer Vorrang. */
export function buildCast(story, narrator = 'm5') {
  const C = new Map(); const has = (w) => [...C.values()].find((c) => c.name === w || `${c.name} ${c.alias || ''}`.split(/\s+/).includes(w));
  const add = (name, g, d = '', role = '') => { name = String(name || '').replace(/\(.*?\)|[„“"]/g, '').trim(); if (!name || name.length > 40) return null; if (!C.has(name)) C.set(name, { name, g: g || null, desc: d, role, n: 0 }); const c = C.get(name); if (!c.g && g) c.g = g; return c; };
  const paras = (story.chapters || []).flatMap((ch) => ch.paras.map((p) => clean(p.text))); const h = story.hero || {}; if (h.name) add(h.name, h.gender === 'm' ? 'm' : 'f', h.age ? h.age + ' Jahre' : '', 'Hauptfigur');
  (story.plan?.characters || []).forEach((c) => { const hero = h.name && String(c.name || '').split(/\s+/).includes(h.name.split(/\s+/)[0]); if (hero) { const e = C.get(h.name.trim()); if (e) { e.alias = c.name; return; } } const first = String(c.name || '').split(/\s+/).find((w) => !/^(Dr\.|Herr|Frau|Der|Die|Das)$/.test(w)) || ''; add(c.name, /^[mf]$/.test(c.gender) ? c.gender : nameGender(c.name) || evidence(paras, first) || descGender(`${c.role} ${c.description}`), c.description || '', c.role || ''); });
  Object.keys(story.castv || {}).forEach((n) => { if (n[0] !== '~' && !has(n)) add(n, story.castv[n].g); });
  Object.entries(speakers(paras)).filter(([w]) => !has(w)).sort((x, y) => y[1] - x[1]).slice(0, 30).forEach(([w]) => { if (F_ROLE.test(w) && !FS.has(w) || M_ROLE.test(w) && !MS.has(w)) return; add(w, nameGender(w) || evidence(paras, w) || (/[^eo]a$|ie$|ina$/.test(w) ? 'f' : null)); });
  (story.chapters || []).forEach((ch) => (ch.regie?.list || []).forEach((r) => r.who && !has(r.who) && !has(r.who.split(/\s+/)[0]) && !F_ROLE.test(r.who) && !M_ROLE.test(r.who) && add(r.who, r.g)));
  const used = {}; const old = (c) => /\b(alt|alte[rnms]?|greis\w*|großvater|großmutter|oma|opa|(6|7|8|9)\d Jahre|\((6|7|8|9)\d)/i.test(`${c.desc} ${c.role} ${c.name}`), young = (c) => /\b(jung\w*|kind|mädchen|junge|teenager|(1\d|2[0-5]|[5-9]) Jahre)/i.test(`${c.desc} ${c.role} ${c.name}`);
  for (const c of C.values()) {
    const o = story.voices?.[c.name], k = story.castv?.[c.name]; if (o?.g) c.g = o.g; else if (k?.g) c.g = k.g; c.g = c.g || 'm'; const v = o?.v || (k && k.v !== narrator ? k.v : null);
    if (v && voiceById(v).g === c.g) { c.v = v; used[v] = (used[v] || 0) + 1; }
  }
  for (const c of C.values()) { if (c.v) continue; c.v = pickVoice(c.g, old(c), young(c), used, narrator); used[c.v] = (used[c.v] || 0) + 1; }
  C.extra = {}; Object.entries(story.castv || {}).forEach(([n, x]) => { if (n[0] === '~') { C.extra[n] = { name: n.slice(1), g: x.g, v: x.v === narrator ? pickVoice(x.g, false, false, used, narrator) : x.v }; used[x.v] = (used[x.v] || 0) + 1; } }); C.used = used; C.narrator = narrator;
  return C;
}
function pickVoice(g, old, young, used, narrator) { const pref = g === 'f' ? (old ? ['f5', 'f3', 'f1', 'f2', 'f4'] : young ? ['f4', 'f2', 'f3', 'f1', 'f5'] : ['f2', 'f3', 'f1', 'f4', 'f5']) : (old ? ['m2', 'm5', 'm4', 'm3', 'm1'] : young ? ['m1', 'm3', 'm4', 'm2', 'm5'] : ['m4', 'm1', 'm2', 'm3', 'm5']); return pref.filter((v) => v !== narrator).sort((a, b) => (used[a] || 0) - (used[b] || 0))[0]; }
/** Festgelegte Besetzung zum Speichern im Buch. */
export function castRecord(cast) { const r = {}; for (const c of cast.values()) r[c.name] = { g: c.g, v: c.v }; Object.entries(cast.extra || {}).forEach(([k, x]) => (r[k] = { g: x.g, v: x.v })); return r; }
export function findChar(cast, w) { if (!w) return null; if (cast.has(w)) return cast.get(w); const f = w.split(/\s+/); for (const c of cast.values()) { const p = `${c.name} ${c.alias || ''}`.split(/\s+/); if (f.some((x) => x.length > 2 && !NOT_NAME.has(x) && p.includes(x))) return c; } return null; }

/* ===================== Stimmung ===================== */
// speed/gain/pitch steuern die eingebaute Stimme, style den Studio-Sprecher
export const MOODS = {
  neutral: { name: 'ruhig', speed: 1, gain: 1, pitch: 1, style: '' },
  shout: { name: 'laut, rufend', speed: 1.05, gain: 1.35, pitch: 1.045, style: 'shouting loudly, forceful' },
  angry: { name: 'wütend', speed: 1.05, gain: 1.25, pitch: 0.985, style: 'angry, sharp, through clenched teeth' },
  whisper: { name: 'flüsternd', speed: 0.92, gain: 0.62, pitch: 0.99, soft: true, style: 'whispering, breathy, secretive' },
  quiet: { name: 'leise', speed: 0.95, gain: 0.78, pitch: 0.99, soft: true, style: 'quietly, subdued, close to the listener' },
  sad: { name: 'traurig', speed: 0.88, gain: 0.82, pitch: 0.97, style: 'sad, voice close to tears, slow' },
  happy: { name: 'fröhlich', speed: 1.03, gain: 1.08, pitch: 1.035, style: 'joyful, smiling, warm' },
  laugh: { name: 'lachend', speed: 1.02, gain: 1.08, pitch: 1.03, style: 'laughing while speaking, amused' },
  scared: { name: 'ängstlich', speed: 1.04, gain: 0.86, pitch: 1.035, style: 'frightened, trembling, short of breath' },
  tender: { name: 'zärtlich', speed: 0.92, gain: 0.8, pitch: 0.99, soft: true, style: 'tender, intimate, soft and loving' },
  firm: { name: 'bestimmt', speed: 0.95, gain: 1.12, pitch: 0.975, style: 'firm, cold, authoritative' },
  tired: { name: 'erschöpft', speed: 0.87, gain: 0.8, pitch: 0.97, style: 'exhausted, heavy, slow' },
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
  const regie = ch.regie ? new Map(ch.regie.list.map((r) => [`${r.pi}:${r.a}`, r])) : null;
  const heroIch = story.pov === 'ich' ? findChar(cast, story.hero?.name) : null;
  const anon = (g, label, old) => { const k = '~' + label; if (!cast.extra) cast.extra = {}; if (!cast.extra[k]) { cast.used = cast.used || {}; const v = pickVoice(g, old, /mädchen|junge|kind/i.test(label), cast.used, nar); cast.used[v] = (cast.used[v] || 0) + 1; cast.extra[k] = { name: label, g, v }; } return cast.extra[k]; };
  const see = (txt) => { for (const m of txt.matchAll(/[A-ZÄÖÜ][a-zäöüßé]{2,}/g)) { if (NOT_NAME.has(m[0])) continue; const c = findChar(cast, m[0]); if (c) { st.last[c.g] = c; st.recent = c; } } };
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
      const vocative = (c) => c && new RegExp(`(^|[,.!?]\\s*)${rx(c.name.split(' ')[0])}\\s*[,.!?]`).test(m[0].slice(1, -1)) && !/ich bin|ich heiße|mein name/i.test(m[0]);
      if (!sp && st.talk.length > 1) sp = [st.talk[st.talk.length - 2], st.talk[st.talk.length - 1]].find((c) => !vocative(c)); // Wechselrede
      if (!sp && st.talk.length === 1) sp = [st.recent, st.last.m, st.last.f].find((x) => x && x !== st.talk[0] && !vocative(x)) || null;
      if (!sp) sp = [st.recent, st.last.f, st.last.m].find((x) => x && !vocative(x)) || null;
      if (!sp) { nar1(pos, a); segs.push({ who: null, v: nar, mood: opts.moods === false ? 'neutral' : mood(m[0].slice(1, -1), cue), a, b, q: true }); pos = b; if (qi === qs.length - 1) see(after); return; } // unklar: lieber die Erzählstimme als die falsche Figur
      inPara = sp; if (st.talk[st.talk.length - 1] !== sp) st.talk.push(sp); if (!sp.name.startsWith('~')) st.last[sp.g] = sp; if (sp.n !== undefined) sp.n++; st.recent = sp;
      nar1(pos, a); const inner = m[0].replace(/^[„“”"»«]|[“”"»«]$/g, '').trim(); let md = opts.moods === false ? 'neutral' : r?.m && MOODS[r.m] ? r.m : mood(inner, cue); if (md === 'neutral' && mPara && opts.moods !== false && !r) md = mPara; mPara = md === 'neutral' ? null : md;
      segs.push({ who: roles ? sp.name : null, v: roles ? sp.v : nar, mood: md, a, b, q: true }); pos = b; if (qi === qs.length - 1) see(after);
    });
    nar1(pos, t.length); return { key: `${ci}:${pi}`, text: t, segs };
  });
}

/** Nach Textänderungen Sprecher-Festlegungen auf die neuen Stellen übertragen. fn(ch) ändert das Kapitel. */
export function editChapter(ch, fn) {
  const idx = () => { const m = {}; listQuotes(ch).forEach((q) => (m[q.pi] = m[q.pi] || []).push(q)); return m; }; const before = ch.regie ? idx() : null; const refs = ch.paras.slice(); fn(ch); if (!before) return; const after = idx(); const out = [];
  ch.regie.list.forEach((r) => { const np = ch.paras.indexOf(refs[r.pi]); const o = before[r.pi], n = after[np]; if (np < 0 || !o || !n || o.length !== n.length) return; const k = o.findIndex((q) => q.a === r.a); if (k >= 0) out.push({ ...r, pi: np, a: n[k].a }); }); ch.regie.list = out; ch.regie.n = ch.paras.length;
}
/** Wort oder Ausdruck im ganzen Buch zählen / ersetzen (Text, Titel, Figuren, Klappentext). */
export function wordRx(find, whole, cs) { return new RegExp(whole ? `(?<![A-Za-zÄÖÜäöüß])${rx(find)}(?![A-Za-zÄÖÜäöüß])` : rx(find), cs ? 'g' : 'gi'); }
export function countWord(story, re) { let n = 0; story.chapters.forEach((c) => [c.title, ...c.paras.map((p) => p.text)].forEach((t) => (n += (t.match(re) || []).length))); return n + (String(story.title).match(re) || []).length; }
export function replaceWord(story, re, to) {
  const r = (t) => (typeof t === 'string' ? t.replace(re, () => to) : t); story.chapters.forEach((ch) => { ch.title = r(ch.title); editChapter(ch, (c) => c.paras.forEach((p) => (p.text = r(p.text)))); (ch.regie?.list || []).forEach((q) => (q.who = r(q.who))); });
  ['title', 'subtitle', 'summary', 'blurb', 'idea', 'cast'].forEach((k) => (story[k] = r(story[k]))); if (story.hero) Object.keys(story.hero).forEach((k) => k !== 'gender' && (story.hero[k] = r(story.hero[k])));
  if (story.plan) { ['title', 'logline', 'setting', 'ending'].forEach((k) => (story.plan[k] = r(story.plan[k]))); (story.plan.characters || []).forEach((c) => ['name', 'role', 'description'].forEach((k) => (c[k] = r(c[k])))); (story.plan.chapters || []).forEach((c) => ['title', 'content'].forEach((k) => (c[k] = r(c[k])))); }
  for (const k of ['voices', 'castv']) if (story[k]) story[k] = Object.fromEntries(Object.entries(story[k]).map(([n, v]) => [r(n), v]));
}
