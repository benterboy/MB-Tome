// MB You – Audio-Engine: Jingle, UI-Sounds, Geschichten-Effekte, 6 Begleitmusiken, Ducking
// Alles wird live mit der Web-Audio-API synthetisiert (keine Fremd-Samples, keine Lizenzen).

const A = {
  ctx: null, master: null, comp: null, reverb: null, revSend: null,
  sfxBus: null, musicBus: null, musicVol: null, duck: null, uiBus: null,
  settings: { sfx: 0.8, ui: 0.6, music: 0.35, duckLevel: 0.3 },
  ksCache: new Map(), noiseBuf: null,
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const n2m = (s) => { const m = s.match(/^([A-G][#b]?)(-?\d)$/); return 12 * (parseInt(m[2]) + 1) + NOTE[m[1]]; };
const rnd = (a, b) => a + Math.random() * (b - a);

function makeImpulse(ctx, seconds = 2.8, decay = 2.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // leicht tiefpassgefiltertes Rauschen -> warmer Saal statt Blechhall
      lp = lp * 0.55 + (Math.random() * 2 - 1) * 0.45;
      const early = i < ctx.sampleRate * 0.08 && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 2 : 0;
      d[i] = (lp + early) * Math.pow(1 - t, decay);
    }
  }
  return buf;
}

export function initAudio() {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return A.ctx; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx({ latencyHint: 'playback' });
  A.ctx = ctx;
  A.comp = ctx.createDynamicsCompressor();
  A.comp.threshold.value = -14; A.comp.ratio.value = 3; A.comp.attack.value = 0.01; A.comp.release.value = 0.25;
  A.master = ctx.createGain(); A.master.gain.value = 0.9;
  A.master.connect(A.comp).connect(ctx.destination);

  A.reverb = ctx.createConvolver(); A.reverb.buffer = makeImpulse(ctx);
  A.revSend = ctx.createGain(); A.revSend.gain.value = 0.9;
  const revOut = ctx.createGain(); revOut.gain.value = 0.55;
  A.revSend.connect(A.reverb).connect(revOut).connect(A.master);

  A.sfxBus = ctx.createGain(); A.sfxBus.gain.value = A.settings.sfx; A.sfxBus.connect(A.master);
  A.uiBus = ctx.createGain(); A.uiBus.gain.value = A.settings.ui; A.uiBus.connect(A.master);
  A.musicVol = ctx.createGain(); A.musicVol.gain.value = A.settings.music;
  A.duck = ctx.createGain(); A.duck.gain.value = 1;
  A.musicBus = ctx.createGain();
  A.musicBus.connect(A.duck).connect(A.musicVol).connect(A.master);

  const len = ctx.sampleRate * 2; A.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const nd = A.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
  return ctx;
}
export const audioCtx = () => A.ctx;
// Sprecherweg: etwas Wärme, Präsenz für Deutlichkeit, sanfte Kompression
export function voiceChain(c, g) { const w = c.createBiquadFilter(); w.type = 'peaking'; w.frequency.value = 180; w.Q.value = 0.8; w.gain.value = 1.5; const pr = c.createBiquadFilter(); pr.type = 'peaking'; pr.frequency.value = 3200; pr.Q.value = 0.7; pr.gain.value = 1.5; const k = c.createDynamicsCompressor(); k.threshold.value = -20; k.ratio.value = 2.5; k.attack.value = 0.008; k.release.value = 0.18; g.connect(w).connect(pr).connect(k); return k; }
export function voiceOut() { if (A.voice) return A.voice; const c = initAudio(); const g = c.createGain(); g.gain.value = 1.5; voiceChain(c, g).connect(A.master); A.voice = g; return g; }
// Kühlmodus: der Raumhall der Begleitmusik rechnet ununterbrochen – abschalten spart Akku und Wärme
export function setEco(on) { if (!A.ctx || A.eco === on) return; A.eco = on; try { if (on) A.revSend.disconnect(); else A.revSend.connect(A.reverb); } catch (e) {} }
export function audioReady() { return A.ctx && A.ctx.state === 'running'; }

export function setVolumes(s) {
  Object.assign(A.settings, s);
  if (!A.ctx) return;
  const t = A.ctx.currentTime;
  A.sfxBus.gain.setTargetAtTime(A.settings.sfx, t, 0.05);
  A.uiBus.gain.setTargetAtTime(A.settings.ui, t, 0.05);
  A.musicVol.gain.setTargetAtTime(A.settings.music, t, 0.08);
}
/** Während der Spracheingabe Musik ganz ausblenden, damit das Mikrofon nur die Stimme hört. */
export function hush(on) { if (A.ctx) A.duck.gain.setTargetAtTime(on ? 0 : 1, A.ctx.currentTime, on ? 0.08 : 0.6); }
export function duckMusic(on) {
  if (!A.ctx) return;
  A.duck.gain.setTargetAtTime(on ? A.settings.duckLevel : 1, A.ctx.currentTime, on ? 0.15 : 0.6);
}

/* ---------------- Instrumente ---------------- */
function out(dest, pan = 0, wet = 0.25) {
  const ctx = A.ctx; const g = ctx.createGain();
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (p) { p.pan.value = pan; g.connect(p); p.connect(dest); } else g.connect(dest);
  if (wet > 0) { const s = ctx.createGain(); s.gain.value = wet; g.connect(s); s.connect(A.revSend); }
  return g;
}

// Flügel: additive Teiltöne mit Inharmonizität, gestaffeltem Abklingen und Hammer-Geräusch
export function piano(t, midi, dur = 2, vel = 0.5, dest = A.musicBus, wet = 0.3) {
  const ctx = A.ctx; const f0 = mtof(midi); const B = 0.00035;
  const bus = out(dest, (midi - 60) / 48, wet);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(9000, 1800 + vel * 5000), t);
  lp.frequency.exponentialRampToValueAtTime(900, t + dur);
  lp.connect(bus);
  const decayBase = 0.6 + 3.2 * Math.pow(Math.max(0.01, 1 - (midi - 30) / 70), 1.2);
  for (let k = 1; k <= 9; k++) {
    const f = f0 * k * Math.sqrt(1 + B * k * k); if (f > 12000) break;
    const o = ctx.createOscillator(); o.frequency.value = f * (1 + rnd(-0.0006, 0.0006));
    const g = ctx.createGain(); const amp = vel * 0.22 / Math.pow(k, 1.15) * (k === 2 ? 1.2 : 1);
    const td = Math.min(dur + 1.5, decayBase / (1 + 0.45 * (k - 1)));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(amp * 0.35, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.2, td * 1.6));
    o.connect(g).connect(lp); o.start(t); o.stop(t + Math.max(0.25, td * 1.6) + 0.05);
  }
  // Hammer
  const n = ctx.createBufferSource(); n.buffer = A.noiseBuf;
  const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = f0 * 4; nf.Q.value = 1.5;
  const ng = ctx.createGain(); ng.gain.setValueAtTime(vel * 0.05, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  n.connect(nf).connect(ng).connect(lp); n.start(t, rnd(0, 1.5)); n.stop(t + 0.06);
}

// Gezupfte Saite (Karplus-Strong) – Harfe, Gitarre, Pizzicato
function ksBuffer(freq, seconds, bright = 0.5, damp = 0.996) {
  const key = `${freq.toFixed(1)}|${seconds}|${bright}|${damp}`;
  if (A.ksCache.has(key)) return A.ksCache.get(key);
  const sr = A.ctx.sampleRate; const len = Math.floor(sr * seconds);
  const buf = A.ctx.createBuffer(1, len, sr); const d = buf.getChannelData(0);
  const N = Math.max(2, Math.round(sr / freq)); const ring = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) { lp = lp * (1 - bright) + (Math.random() * 2 - 1) * bright; ring[i] = lp; }
  let idx = 0, prev = 0;
  for (let i = 0; i < len; i++) {
    const cur = ring[idx]; const nxt = (cur + prev) * 0.5 * damp;
    d[i] = cur; ring[idx] = nxt; prev = cur; idx = (idx + 1) % N;
  }
  A.ksCache.set(key, buf); return buf;
}
export function pluck(t, midi, vel = 0.5, dest = A.musicBus, { seconds = 3, bright = 0.55, damp = 0.997, wet = 0.3, body = true } = {}) {
  const ctx = A.ctx; const src = ctx.createBufferSource();
  src.buffer = ksBuffer(mtof(midi), seconds, bright, damp);
  const g = ctx.createGain(); g.gain.value = vel * 0.6;
  const bus = out(dest, (midi - 62) / 40, wet);
  if (body) { const b = ctx.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = 220; b.gain.value = 5; b.Q.value = 1; src.connect(b).connect(g); }
  else src.connect(g);
  g.connect(bus); src.start(t); src.stop(t + seconds);
}

// Streicher / Flächen: verstimmte Sägezähne, langsamer Filter, Vibrato
export function strings(t, midi, dur, vel = 0.3, dest = A.musicBus, { attack = 0.6, release = 1.2, cutoff = 1800, wet = 0.5, voices = 3, type = 'sawtooth' } = {}) {
  const ctx = A.ctx; const f = mtof(midi);
  const bus = out(dest, rnd(-0.3, 0.3), wet);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(cutoff * 0.4, t); lp.frequency.linearRampToValueAtTime(cutoff, t + attack + 0.3);
  const g = ctx.createGain(); const peak = vel * 0.12 / Math.sqrt(voices);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + Math.max(attack, dur)); g.gain.linearRampToValueAtTime(0, t + Math.max(attack, dur) + release);
  lp.connect(g).connect(bus);
  const vib = ctx.createOscillator(); vib.frequency.value = rnd(4.6, 5.6);
  const vg = ctx.createGain(); vg.gain.value = f * 0.0035; vib.connect(vg);
  for (let v = 0; v < voices; v++) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    o.detune.value = (v - (voices - 1) / 2) * 9 + rnd(-2, 2); vg.connect(o.frequency);
    o.connect(lp); o.start(t); o.stop(t + Math.max(attack, dur) + release + 0.1);
  }
  vib.start(t); vib.stop(t + Math.max(attack, dur) + release + 0.1);
}

// Celesta / Glocke (FM)
export function bell(t, midi, dur = 2.5, vel = 0.35, dest = A.musicBus, { ratio = 3.5, index = 2.2, wet = 0.5 } = {}) {
  const ctx = A.ctx; const f = mtof(midi);
  const car = ctx.createOscillator(); car.frequency.value = f;
  const mod = ctx.createOscillator(); mod.frequency.value = f * ratio;
  const mg = ctx.createGain(); mg.gain.setValueAtTime(f * index, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur);
  mod.connect(mg).connect(car.frequency);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.2, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  car.connect(g).connect(out(dest, rnd(-0.4, 0.4), wet));
  car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
}

// Holzbläser-artig (Fagott/Klarinette) für Comedy
export function reed(t, midi, dur, vel = 0.3, dest = A.musicBus) {
  const ctx = A.ctx; const f = mtof(midi);
  const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 5; lp.Q.value = 2;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.09, t + 0.03);
  g.gain.setValueAtTime(vel * 0.08, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur);
  const v = ctx.createOscillator(); v.frequency.value = 5.5; const vg = ctx.createGain(); vg.gain.value = f * 0.006;
  v.connect(vg).connect(o.frequency);
  o.connect(lp).connect(g).connect(out(dest, 0.2, 0.25)); o.start(t); v.start(t); o.stop(t + dur + 0.05); v.stop(t + dur + 0.05);
}

export function bass(t, midi, dur, vel = 0.4, dest = A.musicBus) {
  const ctx = A.ctx; const f = mtof(midi);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f / 2;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.25, t + 0.02);
  g.gain.exponentialRampToValueAtTime(vel * 0.08, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
  const g2 = ctx.createGain(); g2.gain.value = 0.6;
  o.connect(g); o2.connect(g2).connect(g); g.connect(out(dest, 0, 0.08));
  o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}

function noise(t, dur, { type = 'bandpass', freq = 1000, q = 1, vel = 0.3, attack = 0.005, dest = A.sfxBus, pan = 0, wet = 0.2, freqEnd = null, rate = 1 } = {}) {
  const ctx = A.ctx; const s = ctx.createBufferSource(); s.buffer = A.noiseBuf; s.loop = true; s.playbackRate.value = rate;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out(dest, pan, wet)); s.start(t, rnd(0, 1.5)); s.stop(t + dur + 0.05);
  return { f, g };
}
function tone(t, freq, dur, { type = 'sine', vel = 0.3, attack = 0.005, dest = A.sfxBus, pan = 0, wet = 0.2, freqEnd = null } = {}) {
  const ctx = A.ctx; const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(dest, pan, wet)); o.start(t); o.stop(t + dur + 0.05); return o;
}

/* ---------------- Splash-Jingle (ca. 4 s, warm, tief-mittig) ---------------- */
export function playJingle() {
  if (!initAudio()) return;
  const ctx = A.ctx; const t0 = ctx.currentTime + 0.08; const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(A.master);
  // Fundament: tiefes C mit weicher Streicherfläche
  bass(t0, n2m('C2'), 3.6, 0.55, bus);
  ['C3', 'G3', 'E4'].forEach((n, i) => strings(t0 + 0.05, n2m(n), 2.6, 0.32 - i * 0.05, bus, { attack: 0.9, release: 1.3, cutoff: 1300, wet: 0.6 }));
  // edle Flügel-Arpeggien (Cmaj9) – bewusst unterhalb ~600 Hz
  ['C3', 'G3', 'B3', 'D4', 'E4'].forEach((n, i) => piano(t0 + 0.25 + i * 0.22, n2m(n), 3.2, 0.55 - i * 0.04, bus, 0.45));
  // Auflösung: Fmaj7/C -> C
  ['F3', 'A3', 'E4'].forEach((n) => piano(t0 + 1.75, n2m(n), 1.6, 0.38, bus, 0.45));
  ['C3', 'E3', 'G3', 'C4'].forEach((n) => piano(t0 + 2.55, n2m(n), 2.2, 0.5, bus, 0.5));
  bass(t0 + 2.55, n2m('C2'), 1.6, 0.4, bus);
  // ein einziger, tiefer Glockenschimmer als „Siegel“
  bell(t0 + 2.6, n2m('G4'), 2.2, 0.22, bus, { ratio: 2.0, index: 1.1, wet: 0.7 });
  bus.gain.setValueAtTime(1, t0 + 3.4); bus.gain.linearRampToValueAtTime(0, t0 + 4.6);
}

/* ---------------- UI-Sounds ---------------- */
export function ui(kind = 'click') {
  if (!A.ctx || A.ctx.state !== 'running') return;
  const t = A.ctx.currentTime + 0.005; const d = A.uiBus;
  switch (kind) {
    case 'click': tone(t, 1300, 0.05, { type: 'triangle', vel: 0.12, dest: d, wet: 0.05 }); noise(t, 0.03, { freq: 3000, q: 2, vel: 0.08, dest: d, wet: 0 }); break;
    case 'toggle': tone(t, 520, 0.08, { type: 'sine', vel: 0.16, dest: d }); tone(t + 0.05, 780, 0.1, { vel: 0.12, dest: d }); break;
    case 'ok': piano(t, n2m('G4'), 0.6, 0.3, d, 0.3); piano(t + 0.09, n2m('C5'), 0.9, 0.3, d, 0.3); break;
    case 'back': tone(t, 700, 0.09, { type: 'triangle', vel: 0.12, dest: d, freqEnd: 450 }); break;
    case 'page': noise(t, 0.35, { type: 'bandpass', freq: 2500, freqEnd: 700, q: 0.8, vel: 0.12, attack: 0.08, dest: d, wet: 0.1 }); break;
    case 'error': tone(t, 220, 0.18, { type: 'sawtooth', vel: 0.06, dest: d }); tone(t + 0.12, 180, 0.22, { type: 'sawtooth', vel: 0.06, dest: d }); break;
    case 'magic': [72, 76, 79, 84, 88].forEach((m, i) => bell(t + i * 0.07, m, 1.4, 0.22, d, { ratio: 3.01, index: 1.3, wet: 0.6 })); break;
    case 'done': ['C4', 'E4', 'G4', 'C5'].forEach((n, i) => piano(t + i * 0.08, n2m(n), 1.5, 0.35, d, 0.45)); break;
  }
}

// Realistisches Papier-Umblättern: Rascheln (moduliertes Bandrauschen) + weicher Anschlag
export function pageFlip(vol = 1) {
  if (!A.ctx || A.ctx.state !== 'running') return; const ctx = A.ctx; const t = ctx.currentTime + 0.01; const d = A.uiBus; const dur = 0.42;
  const s = ctx.createBufferSource(); s.buffer = A.noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7;
  bp.frequency.setValueAtTime(1800, t); bp.frequency.exponentialRampToValueAtTime(4200, t + dur * 0.5); bp.frequency.exponentialRampToValueAtTime(1200, t + dur);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * vol, t + 0.06); g.gain.linearRampToValueAtTime(0.12 * vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const am = ctx.createOscillator(); am.type = 'triangle'; am.frequency.setValueAtTime(28, t); am.frequency.linearRampToValueAtTime(11, t + dur); const amg = ctx.createGain(); amg.gain.value = 0.08 * vol; am.connect(amg).connect(g.gain);
  s.connect(bp).connect(hp).connect(g).connect(out(d, 0.15, 0.08)); s.start(t, Math.random()); s.stop(t + dur + 0.05); am.start(t); am.stop(t + dur + 0.05);
  noise(t + dur * 0.85, 0.12, { type: 'lowpass', freq: 380, vel: 0.12 * vol, dest: d, wet: 0.05 });
}

/* ---------------- Geschichten-Soundeffekte ---------------- */
export const SFX = {
  thunder: { name: 'Donner', icon: '⛈️' }, rain: { name: 'Regen', icon: '🌧️' }, wind: { name: 'Wind', icon: '🌬️' },
  door: { name: 'Knarrende Tür', icon: '🚪' }, knock: { name: 'Klopfen', icon: '✊' }, steps: { name: 'Schritte', icon: '👣' },
  heart: { name: 'Herzschlag', icon: '❤️' }, clock: { name: 'Uhrticken', icon: '⏱️' }, church: { name: 'Glockenschlag', icon: '🔔' },
  wolf: { name: 'Wolfsheulen', icon: '🐺' }, owl: { name: 'Eule', icon: '🦉' }, birds: { name: 'Vogelgezwitscher', icon: '🐦' },
  waves: { name: 'Meeresrauschen', icon: '🌊' }, fire: { name: 'Kaminfeuer', icon: '🔥' }, glass: { name: 'Glas zerbricht', icon: '🥂' },
  magic: { name: 'Magie', icon: '✨' }, sword: { name: 'Schwertklirren', icon: '⚔️' }, ghost: { name: 'Geisterhauch', icon: '👻' },
  gallop: { name: 'Galopp', icon: '🐎' }, phone: { name: 'Telefon', icon: '☎️' }, typewriter: { name: 'Schreibmaschine', icon: '⌨️' },
  applause: { name: 'Applaus', icon: '👏' }, boing: { name: 'Comedy-Boing', icon: '🤪' }, harp: { name: 'Harfen-Glissando', icon: '🎼' },
  spaceship: { name: 'Raumschiff', icon: '🚀' }, kiss: { name: 'Romantik-Akkord', icon: '💞' }, drone: { name: 'Spannungston', icon: '🎻' },
  splash: { name: 'Wasserplatschen', icon: '💦' },
};

export function playSfx(id) {
  if (!initAudio()) return 0;
  const ctx = A.ctx; const t = ctx.currentTime + 0.03; const d = A.sfxBus;
  switch (id) {
    case 'thunder': {
      noise(t, 0.25, { type: 'lowpass', freq: 4000, vel: 0.5, dest: d, wet: 0.5 });
      for (let i = 0; i < 6; i++) noise(t + 0.1 + i * rnd(0.15, 0.45), rnd(1.2, 2.5), { type: 'lowpass', freq: rnd(120, 260), q: 0.5, vel: rnd(0.35, 0.7), attack: 0.05, dest: d, wet: 0.6, pan: rnd(-0.5, 0.5) });
      return 4.5;
    }
    case 'rain': {
      noise(t, 6, { type: 'highpass', freq: 2500, vel: 0.12, attack: 1, dest: d, wet: 0.3 });
      noise(t, 6, { type: 'bandpass', freq: 900, q: 0.4, vel: 0.08, attack: 1, dest: d, wet: 0.3 });
      for (let i = 0; i < 140; i++) noise(t + rnd(0, 5.5), 0.02, { freq: rnd(2000, 7000), q: 3, vel: rnd(0.05, 0.15), dest: d, wet: 0.1, pan: rnd(-1, 1) });
      return 6;
    }
    case 'wind': {
      const n = noise(t, 5, { type: 'bandpass', freq: 400, q: 4, vel: 0.35, attack: 1.5, dest: d, wet: 0.5 });
      n.f.frequency.linearRampToValueAtTime(900, t + 1.8); n.f.frequency.linearRampToValueAtTime(350, t + 3.2); n.f.frequency.linearRampToValueAtTime(700, t + 4.6);
      return 5;
    }
    case 'door': {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t);
      o.frequency.linearRampToValueAtTime(140, t + 0.6); o.frequency.linearRampToValueAtTime(70, t + 1.4); o.frequency.linearRampToValueAtTime(120, t + 2);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6;
      const am = ctx.createOscillator(); am.frequency.value = 23; const amg = ctx.createGain(); amg.gain.value = 0.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.1); g.gain.setValueAtTime(0.35, t + 1.8); g.gain.linearRampToValueAtTime(0, t + 2.1);
      am.connect(amg).connect(g.gain); o.connect(bp).connect(g).connect(out(d, 0, 0.4));
      o.start(t); am.start(t); o.stop(t + 2.2); am.stop(t + 2.2);
      noise(t + 2.1, 0.3, { type: 'lowpass', freq: 200, vel: 0.6, dest: d, wet: 0.5 });
      return 2.6;
    }
    case 'knock': [0, 0.22, 0.44].forEach((o) => { tone(t + o, 180, 0.12, { vel: 0.5, dest: d, freqEnd: 90, wet: 0.3 }); noise(t + o, 0.05, { freq: 1200, vel: 0.2, dest: d }); }); return 1;
    case 'steps': for (let i = 0; i < 8; i++) { const tt = t + i * 0.48; noise(tt, 0.09, { type: 'lowpass', freq: 600, vel: 0.5, dest: d, pan: i % 2 ? 0.2 : -0.2, wet: 0.3 }); noise(tt + 0.03, 0.06, { freq: 2500, q: 2, vel: 0.08, dest: d }); } return 4;
    case 'heart': for (let i = 0; i < 6; i++) { const tt = t + i * 0.8; tone(tt, 60, 0.18, { vel: 0.8, dest: d, freqEnd: 40, wet: 0.1 }); tone(tt + 0.22, 55, 0.2, { vel: 0.6, dest: d, freqEnd: 38, wet: 0.1 }); } return 5;
    case 'clock': for (let i = 0; i < 8; i++) { tone(t + i * 0.5, i % 2 ? 2400 : 2000, 0.03, { type: 'square', vel: 0.06, dest: d, wet: 0.3 }); noise(t + i * 0.5, 0.02, { freq: 5000, q: 4, vel: 0.12, dest: d }); } return 4;
    case 'church': for (let i = 0; i < 3; i++) bell(t + i * 1.6, n2m('G2'), 5, 0.7, d, { ratio: 2.76, index: 3, wet: 0.8 }); return 7;
    case 'wolf': {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(620, t + 0.8);
      o.frequency.setValueAtTime(620, t + 2); o.frequency.exponentialRampToValueAtTime(400, t + 3.3);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 3;
      const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 1500;
      const v = ctx.createOscillator(); v.frequency.value = 5; const vg = ctx.createGain(); vg.gain.value = 8; v.connect(vg).connect(o.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.5); g.gain.setValueAtTime(0.25, t + 2.6); g.gain.linearRampToValueAtTime(0, t + 3.4);
      o.connect(f).connect(f2).connect(g).connect(out(d, -0.3, 0.9)); o.start(t); v.start(t); o.stop(t + 3.5); v.stop(t + 3.5);
      return 4;
    }
    case 'owl': [0, 0.45, 0.7].forEach((o, i) => { const fq = i === 0 ? 420 : 380; tone(t + o, fq, i ? 0.25 : 0.4, { vel: 0.3, dest: d, wet: 0.7, freqEnd: fq * 0.9, attack: 0.05 }); }); return 2;
    case 'birds': for (let i = 0; i < 14; i++) { const tt = t + rnd(0, 4); const f0 = rnd(2500, 4200); for (let k = 0; k < 3; k++) tone(tt + k * 0.07, f0, 0.06, { vel: 0.06, dest: d, freqEnd: f0 * rnd(1.2, 1.6), pan: rnd(-0.8, 0.8), wet: 0.4 }); } return 4.5;
    case 'waves': for (let i = 0; i < 3; i++) { const n = noise(t + i * 2.2, 3, { type: 'lowpass', freq: 400, vel: 0.35, attack: 1.2, dest: d, wet: 0.5, freqEnd: 2500 }); } return 7;
    case 'fire': noise(t, 5, { type: 'lowpass', freq: 500, vel: 0.12, attack: 0.6, dest: d, wet: 0.2 }); for (let i = 0; i < 60; i++) noise(t + rnd(0, 4.8), 0.015, { type: 'highpass', freq: rnd(1500, 5000), vel: rnd(0.1, 0.4), dest: d, pan: rnd(-0.5, 0.5), wet: 0.1 }); return 5;
    case 'glass': for (let i = 0; i < 12; i++) tone(t + rnd(0, 0.3), rnd(2500, 6000), rnd(0.2, 0.9), { type: 'sine', vel: 0.08, dest: d, pan: rnd(-0.7, 0.7), wet: 0.5 }); noise(t, 0.4, { type: 'highpass', freq: 3000, vel: 0.4, dest: d, wet: 0.4 }); return 1.5;
    case 'magic': [0, 4, 7, 11, 14, 19, 23].forEach((s, i) => bell(t + i * 0.09, 72 + s, 2, 0.25, d, { ratio: 3.01, index: 1.5, wet: 0.8 })); noise(t, 1.2, { type: 'highpass', freq: 6000, vel: 0.06, attack: 0.3, dest: d, wet: 0.8 }); return 2.5;
    case 'sword': [0, 0.35].forEach((o) => { noise(t + o, 0.08, { freq: 3500, q: 1, vel: 0.5, dest: d }); [1830, 2410, 3170, 4420].forEach((f) => tone(t + o, f * rnd(0.98, 1.02), 1.2, { vel: 0.06, dest: d, wet: 0.5 })); }); return 1.8;
    case 'ghost': {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(400, t);
      [700, 450, 820, 380, 600].forEach((f, i) => o.frequency.linearRampToValueAtTime(f, t + 0.8 * (i + 1)));
      const v = ctx.createOscillator(); v.frequency.value = 6; const vg = ctx.createGain(); vg.gain.value = 15; v.connect(vg).connect(o.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15, t + 1); g.gain.linearRampToValueAtTime(0, t + 4.2);
      o.connect(g).connect(out(d, 0, 1)); o.start(t); v.start(t); o.stop(t + 4.3); v.stop(t + 4.3);
      noise(t, 4, { type: 'bandpass', freq: 600, q: 8, vel: 0.1, attack: 1.5, dest: d, wet: 0.9 }); return 4.5;
    }
    case 'gallop': for (let i = 0; i < 6; i++) [0, 0.09, 0.18].forEach((o) => noise(t + i * 0.55 + o, 0.07, { type: 'lowpass', freq: 700, vel: 0.45, dest: d, wet: 0.2 })); return 3.6;
    case 'phone': for (let r = 0; r < 2; r++) for (let i = 0; i < 18; i++) { const tt = t + r * 1.6 + i * 0.05; tone(tt, 1300, 0.045, { type: 'triangle', vel: 0.1, dest: d }); tone(tt, 1650, 0.045, { type: 'triangle', vel: 0.07, dest: d }); } return 3.2;
    case 'typewriter': for (let i = 0; i < 20; i++) noise(t + i * rnd(0.09, 0.16), 0.03, { freq: rnd(1500, 3000), q: 2, vel: 0.35, dest: d, wet: 0.1 }); bell(t + 2.6, 96, 0.8, 0.2, d, { ratio: 1, index: 0.2 }); return 3.4;
    case 'applause': for (let i = 0; i < 260; i++) noise(t + rnd(0, 3.5) * Math.pow(Math.random(), 0.3), 0.025, { freq: rnd(900, 3000), q: 1.5, vel: rnd(0.05, 0.16), dest: d, pan: rnd(-1, 1), wet: 0.3 }); return 4;
    case 'boing': { const o = tone(t, 180, 0.8, { type: 'triangle', vel: 0.35, dest: d, wet: 0.2 }); const v = ctx.createOscillator(); v.frequency.setValueAtTime(14, t); v.frequency.linearRampToValueAtTime(5, t + 0.8); const vg = ctx.createGain(); vg.gain.value = 70; v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + 0.85); return 1; }
    case 'harp': [n2m('C3'), n2m('D3'), n2m('E3'), n2m('G3'), n2m('A3'), n2m('C4'), n2m('D4'), n2m('E4'), n2m('G4'), n2m('A4'), n2m('C5')].forEach((m, i) => pluck(t + i * 0.06, m, 0.45, d, { seconds: 2.5, bright: 0.4, wet: 0.6 })); return 3;
    case 'spaceship': { const o = tone(t, 60, 4, { type: 'sawtooth', vel: 0.15, attack: 1, dest: d, wet: 0.5, freqEnd: 90 }); noise(t, 4, { type: 'lowpass', freq: 300, vel: 0.3, attack: 1.2, dest: d, wet: 0.5, freqEnd: 1800 }); return 4; }
    case 'kiss': ['F3', 'A3', 'C4', 'E4', 'G4'].forEach((n, i) => { strings(t, n2m(n), 2, 0.25, d, { attack: 0.5, release: 1.5, cutoff: 2200, wet: 0.7 }); piano(t + i * 0.12, n2m(n), 2, 0.3, d, 0.5); }); return 3.5;
    case 'drone': strings(t, n2m('D2'), 3.5, 0.5, d, { attack: 1.5, release: 1.5, cutoff: 700 }); strings(t + 0.5, n2m('Eb2'), 3, 0.35, d, { attack: 1.5, release: 1.5, cutoff: 900 }); strings(t + 1, n2m('A2'), 2.5, 0.25, d, { attack: 1.2, release: 1.5, cutoff: 1200 }); return 5;
    case 'splash': noise(t, 0.5, { type: 'bandpass', freq: 1500, freqEnd: 400, q: 0.8, vel: 0.5, dest: d, wet: 0.4 }); for (let i = 0; i < 20; i++) tone(t + rnd(0.05, 0.6), rnd(800, 2200), 0.06, { vel: 0.05, dest: d, freqEnd: rnd(1500, 3500), pan: rnd(-0.6, 0.6) }); return 1.2;
  }
  return 1;
}

/* ---------------- 6 Begleitmusiken (generativ, endlos) ---------------- */
const chord = (root, ...iv) => iv.map((i) => root + i);
export const TRACKS = [
  { id: 'gold', name: 'Goldene Seiten', desc: 'Klavierballade, warm & edel', bpm: 66 },
  { id: 'moon', name: 'Mondlicht-Romanze', desc: 'Harfe & Streicher', bpm: 72 },
  { id: 'fog', name: 'Nebelwald', desc: 'Düster, schwebend – Horror/Mystery', bpm: 54 },
  { id: 'far', name: 'Fernweh', desc: 'Abenteuer-Streicher mit Puls', bpm: 92 },
  { id: 'jolly', name: 'Heiterer Bummel', desc: 'Pizzicato & Fagott – Comedy', bpm: 112 },
  { id: 'stars', name: 'Sternenstaub', desc: 'Celesta & Sphären – Fantasy/Sci-Fi', bpm: 60 },
];

const PROG = {
  gold: [chord(57, 0, 3, 7), chord(53, 0, 4, 7), chord(48, 0, 4, 7, 14), chord(55, 0, 4, 7)],            // Am F C G
  moon: [chord(53, 0, 4, 7, 11), chord(50, 0, 3, 7, 10), chord(58, 0, 4, 7, 14), chord(48, 0, 4, 7, 10)],  // Fmaj7 Dm7 Bbadd9 C7
  fog: [chord(50, 0, 3, 7), chord(46, 0, 4, 7), chord(50, 0, 3, 6), chord(45, 0, 4, 7)],                  // Dm Bb Ddim A
  far: [chord(50, 0, 3, 7), chord(48, 0, 4, 7), chord(46, 0, 4, 7), chord(48, 0, 4, 7)],                  // Dm C Bb C
  jolly: [chord(55, 0, 4, 7), chord(52, 0, 3, 7), chord(48, 0, 4, 7), chord(50, 0, 4, 7, 10)],            // G Em C D7
  stars: [chord(53, 0, 4, 7, 11, 18), chord(55, 0, 4, 7, 14), chord(52, 0, 3, 7, 10), chord(50, 0, 3, 7, 10)], // F(#11) G Em7 Dm7
};

const M = { playing: null, timer: null, nextTime: 0, step: 0, fileEl: null, fileNode: null };

function scheduleStep(id, step, t, beat) {
  const bar = Math.floor(step / 8) % 4; const s = step % 8; const ch = PROG[id][bar]; const root = ch[0];
  const r = Math.random();
  switch (id) {
    case 'gold':
      if (s === 0) { bass(t, root - 24, beat * 7.5, 0.45); strings(t, root - 12, beat * 7, 0.18, A.musicBus, { attack: 1.5, release: 2, cutoff: 1200 }); }
      { const pat = [0, 2, 1, 2, 3, 2, 1, 2]; const n = ch[pat[s] % ch.length] + (s === 3 ? 12 : 0); piano(t, n - 12 + 12 * (s > 3 ? 0 : 0), beat * 2.5, 0.28 + (s % 4 === 0 ? 0.08 : 0)); }
      if (s === 4 && r < 0.6) piano(t, ch[2] + 12, beat * 4, 0.24);
      break;
    case 'moon':
      if (s === 0) { ch.forEach((n, i) => strings(t, n - 12 + (i > 1 ? 12 : 0), beat * 7.5, 0.13, A.musicBus, { attack: 2, release: 2.5, cutoff: 1500, wet: 0.7 })); bass(t, root - 24, beat * 8, 0.35); }
      { const seq = [0, 1, 2, 3, 2, 1, 2, 3]; pluck(t, ch[seq[s] % ch.length], 0.42, A.musicBus, { seconds: 3.5, bright: 0.35, wet: 0.55 }); }
      if (s === 6 && r < 0.4) pluck(t + beat * 0.5, ch[ch.length - 1] + 12, 0.3, A.musicBus, { seconds: 3, bright: 0.3, wet: 0.7 });
      break;
    case 'fog':
      if (s === 0) { strings(t, root - 24, beat * 8, 0.4, A.musicBus, { attack: 3, release: 3, cutoff: 500, wet: 0.8 }); strings(t, root - 12 + 7, beat * 8, 0.16, A.musicBus, { attack: 3, release: 3, cutoff: 700, wet: 0.9 }); }
      if ((s === 0 || s === 3 || s === 6) && r < 0.7) piano(t, ch[Math.floor(Math.random() * ch.length)] - 12, beat * 5, 0.22, A.musicBus, 0.75);
      if (s === 5 && r < 0.25) bell(t, root + 13, 4, 0.12, A.musicBus, { ratio: 1.41, index: 2.5, wet: 0.95 });
      if (s % 4 === 0) tone(t, 42, beat * 0.6, { vel: 0.18, dest: A.musicBus, wet: 0.3, freqEnd: 34 });
      break;
    case 'far':
      if (s === 0) { ch.forEach((n) => strings(t, n - 12, beat * 8, 0.15, A.musicBus, { attack: 0.4, release: 1, cutoff: 2200, wet: 0.45 })); }
      bass(t, root - 24 + (s % 2 ? 12 : 0), beat * 0.45, 0.4);
      strings(t, ch[[0, 1, 2, 1][s % 4]] + 12, beat * 0.4, 0.12, A.musicBus, { attack: 0.03, release: 0.15, cutoff: 3000, wet: 0.3, voices: 2 });
      if (s === 0 || s === 4) noise(t, 0.35, { type: 'lowpass', freq: 140, vel: 0.5, dest: A.musicBus, wet: 0.25 });
      if (s === 2 || s === 6) noise(t, 0.12, { type: 'bandpass', freq: 2200, q: 0.6, vel: 0.06, dest: A.musicBus, wet: 0.3 });
      if (s === 0 && bar % 2 === 0) [0, 7, 12].forEach((iv, i) => strings(t + i * beat, root + iv, beat * 1.8, 0.13, A.musicBus, { attack: 0.08, release: 0.6, cutoff: 2600, wet: 0.5 }));
      break;
    case 'jolly':
      bass(t, (s % 2 ? root - 5 : root) - 24 + (s % 2 ? 12 : 0), beat * 0.4, 0.35);
      if (s % 2 === 1) ch.slice(1, 3).forEach((n) => pluck(t, n, 0.3, A.musicBus, { seconds: 0.6, bright: 0.7, damp: 0.985, wet: 0.15 }));
      if (s === 0 || s === 3 || s === 4 || s === 6) { const mel = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12]; reed(t, mel[(s + bar) % 4] - 12, beat * 0.7, 0.35); }
      if (s === 7 && r < 0.4) bell(t, ch[2] + 24, 0.4, 0.1, A.musicBus, { ratio: 4, index: 0.6, wet: 0.2 });
      break;
    case 'stars':
      if (s === 0) { ch.forEach((n, i) => strings(t, n - 12, beat * 8, 0.1, A.musicBus, { attack: 2.5, release: 3, cutoff: 1100, wet: 0.85, type: i % 2 ? 'triangle' : 'sawtooth' })); bass(t, root - 24, beat * 8, 0.3); }
      if (r < 0.55) bell(t, ch[Math.floor(Math.random() * ch.length)] + 12, 3, 0.16, A.musicBus, { ratio: 3.5, index: 1.6, wet: 0.8 });
      if (s === 4 && r < 0.5) piano(t, ch[1], beat * 4, 0.2, A.musicBus, 0.7);
      break;
  }
}

export function playMusic(id) {
  stopMusic();
  if (!initAudio() || !id) return;
  const tr = TRACKS.find((x) => x.id === id); if (!tr) return;
  M.playing = id; M.step = 0; M.nextTime = A.ctx.currentTime + 0.1;
  const beat = 60 / tr.bpm / 2; // Achtel
  M.timer = setInterval(() => {
    while (M.nextTime < A.ctx.currentTime + 0.6) { scheduleStep(id, M.step, M.nextTime, beat); M.step++; M.nextTime += beat * (id === 'jolly' && M.step % 2 ? 0.92 : 1); }
  }, 120);
}
export function playMusicFile(file) {
  stopMusic(); if (!initAudio()) return;
  const el = new Audio(); el.src = URL.createObjectURL(file); el.loop = true; el.crossOrigin = 'anonymous';
  M.fileEl = el; M.fileNode = A.ctx.createMediaElementSource(el); M.fileNode.connect(A.musicBus); el.play(); M.playing = 'file';
}
export function stopMusic() {
  if (M.timer) clearInterval(M.timer); M.timer = null; M.playing = null;
  if (M.fileEl) { M.fileEl.pause(); try { M.fileNode.disconnect(); } catch (e) {} M.fileEl = null; }
  if (A.ctx) { const g = A.musicBus; g.gain.cancelScheduledValues(A.ctx.currentTime); g.gain.setValueAtTime(g.gain.value, A.ctx.currentTime); g.gain.linearRampToValueAtTime(0, A.ctx.currentTime + 0.6);
    // laufende Noten ausklingen lassen: neuer Bus für den nächsten Titel
    const old = A.musicBus; A.musicBus = A.ctx.createGain(); A.musicBus.connect(A.duck); setTimeout(() => { try { old.disconnect(); } catch (e) {} }, 900); }
}
export const musicPlaying = () => M.playing;
