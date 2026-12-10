'use strict';
// =================== Musique et ambiances des circuits ===================
// Musique : un « groupe » joué en direct par WebAudio (aucun fichier, rien de copié) : cuivres, piano électrique,
// basse funk / latine / swing / rock, batterie, et une mélodie composée par motifs (répétés puis variés).
// Chaque circuit a son style (tempo, gamme, groove, instrument soliste) ; les morceaux sont générés une fois,
// de façon déterministe (même morceau à chaque partie).
// Ambiances : boucles sans couture rendues avec earshot (sons libres d'usage), embarquées en base64
// dans assets/audio/amb-*.js → window.KQ_AUDIO[clé] (marche aussi en file://).

if (CFG.music == null) CFG.music = 0.6;
if (CFG.amb == null) CFG.amb = 0.7;

function audioCtx() {
  if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (actx && actx.state === 'suspended') actx.resume(); }, true);

// ---------- Styles des circuits ----------
const MODES = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10], phr: [0, 1, 4, 5, 7, 8, 10] };
// prog : un accord par mesure (degré de la gamme), A puis B (8 + 8 mesures)
const STYLES = {
  prairie:    { bpm: 142, root: 60, mode: 'maj', groove: 'disco', lead: 'brass', seed: 3,  prog: [0, 5, 3, 4, 0, 5, 1, 4,  3, 4, 2, 5, 3, 4, 0, 0] },
  plage:      { bpm: 116, root: 53, mode: 'maj', groove: 'latin', lead: 'steel', seed: 5,  prog: [0, 3, 4, 0, 0, 3, 4, 4,  5, 1, 4, 0, 5, 1, 4, 4] },
  nuages:     { bpm: 150, root: 62, mode: 'maj', groove: 'swing', lead: 'flute', seed: 7,  prog: [0, 5, 1, 4, 2, 5, 1, 4,  3, 3, 2, 5, 1, 4, 0, 0] },
  desert:     { bpm: 132, root: 52, mode: 'dor', groove: 'funk',  lead: 'synth', seed: 9,  prog: [0, 0, 3, 3, 0, 0, 6, 4,  5, 6, 0, 0, 5, 6, 4, 4] },
  foret:      { bpm: 126, root: 57, mode: 'dor', groove: 'march', lead: 'flute', seed: 11, prog: [0, 6, 5, 6, 0, 6, 3, 4,  2, 3, 0, 6, 2, 3, 4, 4] },
  lagon:      { bpm: 108, root: 55, mode: 'maj', groove: 'latin', lead: 'steel', seed: 13, prog: [0, 3, 1, 4, 0, 3, 1, 4,  2, 5, 1, 4, 2, 5, 3, 4] },
  canyon:     { bpm: 152, root: 52, mode: 'min', groove: 'rock',  lead: 'synth', seed: 17, prog: [0, 5, 6, 0, 0, 5, 6, 4,  3, 4, 0, 0, 3, 4, 6, 4] },
  neige:      { bpm: 112, root: 57, mode: 'maj', groove: 'swing', lead: 'bell',  seed: 19, prog: [0, 5, 3, 4, 0, 5, 1, 4,  3, 0, 3, 4, 3, 0, 1, 4] },
  ville:      { bpm: 124, root: 57, mode: 'min', groove: 'disco', lead: 'synth', seed: 23, prog: [0, 5, 3, 4, 0, 5, 3, 4,  5, 6, 0, 0, 5, 6, 4, 4] },
  chateau:    { bpm: 132, root: 58, mode: 'maj', groove: 'march', lead: 'brass', seed: 29, prog: [0, 4, 5, 3, 0, 4, 3, 4,  5, 2, 3, 4, 5, 2, 4, 0] },
  glacier:    { bpm: 118, root: 61, mode: 'dor', groove: 'halftime', lead: 'bell',  seed: 31, prog: [0, 3, 0, 3, 0, 3, 4, 4,  5, 6, 3, 3, 5, 6, 4, 4] },
  volcan:     { bpm: 158, root: 50, mode: 'min', groove: 'rock',  lead: 'brass', seed: 37, prog: [0, 0, 5, 6, 0, 0, 3, 4,  5, 6, 0, 0, 5, 6, 4, 4] },
  jardin:     { bpm: 136, root: 65, mode: 'maj', groove: 'swing', lead: 'flute', seed: 41, prog: [0, 5, 1, 4, 0, 5, 1, 4,  3, 2, 1, 4, 3, 2, 4, 0] },
  metropole:  { bpm: 112, root: 55, mode: 'min', groove: 'funk',  lead: 'sax',   seed: 43, prog: [0, 3, 0, 3, 5, 4, 0, 4,  3, 4, 5, 5, 3, 4, 6, 4] },
  crepuscule: { bpm: 120, root: 64, mode: 'maj', groove: 'disco', lead: 'synth', seed: 47, prog: [0, 3, 5, 4, 0, 3, 5, 4,  1, 4, 0, 5, 1, 4, 3, 4] },
  fournaise:  { bpm: 166, root: 52, mode: 'phr', groove: 'rock',  lead: 'brass', seed: 53, prog: [0, 1, 0, 1, 0, 1, 6, 0,  5, 6, 0, 0, 5, 6, 1, 0] }
};
// Grooves : basse (degrés relatifs à l'accord, 'o' = octave, '.' silence), batterie, accompagnement, swing
const GROOVES = {
  funk:  { bass: ['0 . . 0 . . o . 0 . 7 . 4 . 6 .', '0 . o . . 0 . . 0 . 4 . 5 . 6 .'], drums: ['k . h g s . h k . k h . s g h h', 'k . h g s . h k . k s . s s s s'], comp: 'stab', swing: 0.04 },
  disco: { bass: ['0 o 0 o 0 o 0 o 0 o 0 o 0 o 4 o', '0 o 0 o 0 o 0 o 4 o 4 o 5 o 6 o'], drums: ['k . o . s . o . k . o . s . o .', 'k . o . s . o . k . o . s s s s'], comp: 'epiano', swing: 0 },
  latin: { bass: ['0 . . 4 . . 0 . . . 4 . 0 . . .', '0 . . 4 . . 0 . 4 . 5 . 6 . . .'], drums: ['k . t h . t k . k . t h s . T .', 'k . t h . t k . k T T t s T s s'], comp: 'steel', swing: 0.12 },
  swing: { bass: ['0 . . . 2 . . . 4 . . . 5 . . .', '0 . . . 4 . . . 5 . . . 6 . . .'], drums: ['k . r . s r . r k . r . s r . r', 'k . r . s r . r k . s . s s s s'], comp: 'epiano', swing: 0.22 },
  rock:  { bass: ['0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0', '0 0 0 0 0 0 0 0 4 4 4 4 6 6 6 6'], drums: ['k . h . s . h . k k h . s . h .', 'k . h . s . h . k k s . s s s s'], comp: 'power', swing: 0 },
  march: { bass: ['0 . . . 4 . . . 0 . . . 4 . . .', '0 . . . 4 . . . 5 . 4 . 2 . 1 .'], drums: ['k . s s s . s . k . s s s . s .', 'k . s s s . s . k s s s s s s s'], comp: 'stab', swing: 0 },
  halftime: { bass: ['0 . . . . . . . 0 . . 4 . . 6 .', '0 . . . . . o . 0 . . 4 . 5 6 .'], drums: ['k . h . h . h . s . h . h k h .', 'k . h . h . h . s . s . s s s s'], comp: 'epiano', swing: 0 }
};
// Groove de la partie B (changement de rythme au milieu du morceau)
const ALT_GROOVE = { funk: 'disco', disco: 'funk', latin: 'disco', swing: 'march', rock: 'halftime', march: 'rock', halftime: 'funk' };
// Forme du morceau : intro, A, A' (solo à l'octave + 2e voix), B (autre groove), pont sans batterie, montée, A transposé
const FORM = [
  { sec: 'intro', bars: 2, from: 0, noLead: true },
  { sec: 'A', bars: 8, from: 0 },
  { sec: 'A2', bars: 8, from: 0, oct: 12, harm: true },
  { sec: 'B', bars: 8, from: 8, alt: true },
  { sec: 'break', bars: 4, from: 8, noDrums: true },
  { sec: 'build', bars: 2, from: 14, roll: true, noLead: true },
  { sec: 'A3', bars: 8, from: 0, key: 2, harm: true }
];
const FORM_BARS = FORM.reduce((a, f) => a + f.bars, 0), FORM_LOOP = FORM[0].bars; // on reboucle après l'intro
function formAt(bar) {
  let b = bar < FORM_BARS ? bar : FORM_LOOP + (bar - FORM_LOOP) % (FORM_BARS - FORM_LOOP);
  for (const f of FORM) { if (b < f.bars) return { f, inSec: b }; b -= f.bars; }
  return { f: FORM[1], inSec: 0 };
}

// ---------- Composition (déterministe) ----------
function rng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const RHYTHMS = [ // positions des notes de la mélodie dans une mesure (16 doubles-croches)
  [0, 3, 6, 8, 10, 12], [0, 2, 4, 7, 10], [0, 4, 6, 8, 11, 14], [2, 4, 6, 8, 12], [0, 3, 6, 10, 12, 14], [0, 6, 8, 10], [0, 2, 3, 6, 8, 11, 14]
];
function compose(key) {
  const st = STYLES[key] || STYLES.prairie, R = rng(st.seed), sc = MODES[st.mode];
  const deg = d => { const n = sc.length, o = Math.floor(d / n), i = ((d % n) + n) % n; return 12 * o + sc[i]; };
  const bars = st.prog.length, mel = [];
  // Motif de 2 mesures (rythme + contour), répété, transposé sur les accords, varié, puis cadence
  const motif = (rhy0, rhy1, base) => [rhy0, rhy1].map(rh => rh.map((p, i) => ({ p, d: base + [0, 2, 4, 2, 1, 4, 3, 5][(i + Math.floor(R() * 2)) % 8] - (i > 3 ? 2 : 0) })));
  const secA = motif(RHYTHMS[(R() * RHYTHMS.length) | 0], RHYTHMS[(R() * RHYTHMS.length) | 0], 4);
  const secB = motif(RHYTHMS[(R() * RHYTHMS.length) | 0], RHYTHMS[(R() * RHYTHMS.length) | 0], 7);
  for (let b = 0; b < bars; b++) {
    const half = b < 8 ? secA : secB, inSec = b % 8, chord = st.prog[b];
    let notes;
    if (inSec === 7) notes = [{ p: 0, d: chord + (b < 8 ? 4 : 7), len: 8 }, { p: 10, d: chord + 2 }, { p: 12, d: chord }];          // cadence
    else {
      const m = half[inSec % 2], shift = inSec >= 4 && inSec < 6 ? (R() < 0.5 ? 2 : -1) : 0;                                         // variation
      notes = m.map(n => ({ p: n.p, d: chord + n.d + shift + (inSec === 6 && n.p > 8 ? 1 : 0) }));
    }
    for (let i = 0; i < notes.length; i++) { const nx = notes[i + 1] ? notes[i + 1].p : 16; notes[i].len = notes[i].len || Math.max(1, Math.min(4, nx - notes[i].p)); }
    mel.push(notes);
  }
  return { st, g: GROOVES[st.groove], mel, deg, bars };
}

const AMB_LAYERS = {
  sky: [['nuages-vent', 0.55], ['nuages-oiseaux', 0.3]], lava: [['volcan-feu', 0.5], ['volcan-grondement', 0.45]],
  desert: [['desert-vent', 0.5]], beach: [['plage-vagues', 0.6]], snow: [['neige-vent', 0.6]],
  grass: [['nuages-oiseaux', 0.5], ['nuages-vent', 0.25]], night: [['desert-vent', 0.18]]
};

// ---------- Instruments ----------
let NOISE = null;
function noiseBuf(c) {
  if (NOISE) return NOISE;
  NOISE = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = NOISE.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return NOISE;
}
function env(c, t, a, peak, dec, out) { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); g.connect(out); return g; }
function hold(c, t, a, peak, d, rel, out) { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, d)); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a, d) + rel); g.connect(out); return g; }
function osc(c, type, f, t, end, out, det) { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det; o.connect(out); o.start(t); o.stop(end + 0.05); return o; }
function lp(c, f, q, out) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(out); return b; }
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function vib(c, o, t, rate, depth) { const l = c.createOscillator(), g = c.createGain(); l.frequency.value = rate; g.gain.value = depth; l.connect(g).connect(o.frequency); l.start(t + 0.12); l.stop(t + 4); }

const LEADS = {
  // section de cuivres : deux scies désaccordées, filtre qui s'ouvre (attaque « wah »)
  brass(c, t, f, d, out) {
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 2; fl.frequency.setValueAtTime(500, t); fl.frequency.exponentialRampToValueAtTime(3200, t + 0.06); fl.frequency.exponentialRampToValueAtTime(1600, t + d);
    fl.connect(hold(c, t, 0.025, 0.13, d, 0.08, out));
    for (const dt of [-9, 0, 9]) osc(c, 'sawtooth', f, t, t + d + 0.1, fl, dt);
    osc(c, 'sawtooth', f / 2, t, t + d + 0.1, fl, 4);
  },
  sax(c, t, f, d, out) {
    const fl = lp(c, 1900, 3, hold(c, t, 0.04, 0.16, d, 0.1, out));
    const o = osc(c, 'sawtooth', f, t, t + d + 0.12, fl); vib(c, o, t, 5.5, f * 0.012); osc(c, 'square', f, t, t + d + 0.12, fl, 5);
  },
  flute(c, t, f, d, out) {
    f *= 2; const g = hold(c, t, 0.05, 0.16, d, 0.12, out), o = osc(c, 'sine', f, t, t + d + 0.15, g); vib(c, o, t, 5, f * 0.008);
    osc(c, 'triangle', f * 2, t, t + d + 0.15, hold(c, t, 0.05, 0.03, d, 0.1, out));
  },
  synth(c, t, f, d, out) { const g = hold(c, t, 0.01, 0.12, d, 0.12, lp(c, 2600, 4, out)); osc(c, 'square', f, t, t + d + 0.15, g, -6); osc(c, 'sawtooth', f * 2, t, t + d + 0.15, g, 7); },
  steel(c, t, f, d, out) { f *= 2; osc(c, 'sine', f, t, t + 0.8, env(c, t, 0.004, 0.24, 0.7, out)); osc(c, 'sine', f * 2.01, t, t + 0.5, env(c, t, 0.004, 0.08, 0.35, out)); osc(c, 'sine', f * 3.02, t, t + 0.3, env(c, t, 0.003, 0.05, 0.2, out)); },
  bell(c, t, f, d, out) { f *= 2; osc(c, 'sine', f, t, t + 1.2, env(c, t, 0.002, 0.2, 1.1, out)); osc(c, 'sine', f * 2.76, t, t + 0.5, env(c, t, 0.002, 0.07, 0.4, out)); }
};
function bassNote(c, t, f, d, groove, out) {
  if (groove === 'rock') { const g = env(c, t, 0.005, 0.2, Math.max(0.12, d), lp(c, 900, 3, out)); osc(c, 'sawtooth', f, t, t + d + 0.2, g); return; }
  // basse « slap » : attaque claquée + corps rond
  const g = env(c, t, 0.004, 0.36, Math.max(0.16, d * 0.95), lp(c, groove === 'funk' ? 1100 : 520, groove === 'funk' ? 5 : 1, out));
  osc(c, 'triangle', f, t, t + d + 0.2, g); osc(c, 'square', f, t, t + 0.06, env(c, t, 0.002, 0.08, 0.05, out));
}
function comp(c, t, freqs, d, kind, out) {
  if (kind === 'epiano') { for (const f of freqs) { osc(c, 'sine', f, t, t + d, env(c, t, 0.005, 0.045, d * 0.9, out)); osc(c, 'sine', f * 4, t, t + 0.2, env(c, t, 0.002, 0.012, 0.15, out)); } return; }
  if (kind === 'steel') { for (const f of freqs) osc(c, 'sine', f * 2, t, t + 0.4, env(c, t, 0.003, 0.04, 0.35, out)); return; }
  if (kind === 'power') { const g = env(c, t, 0.005, 0.06, d, lp(c, 1500, 2, out)); for (const f of freqs.slice(0, 2)) { osc(c, 'sawtooth', f, t, t + d + 0.1, g, -8); osc(c, 'sawtooth', f, t, t + d + 0.1, g, 8); } return; }
  // stab de cuivres courte
  const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(700, t); fl.frequency.exponentialRampToValueAtTime(2800, t + 0.04); fl.connect(env(c, t, 0.01, 0.07, 0.16, out));
  for (const f of freqs) osc(c, 'sawtooth', f, t, t + 0.22, fl, (Math.random() - 0.5) * 14);
}
function drum(c, t, k, out) {
  if (k === 'k') { const o = osc(c, 'sine', 150, t, t + 0.3, env(c, t, 0.002, 0.75, 0.26, out)); o.frequency.exponentialRampToValueAtTime(44, t + 0.2); return; }
  if (k === 't' || k === 'T') { const o = osc(c, 'sine', k === 't' ? 200 : 340, t, t + 0.2, env(c, t, 0.002, 0.4, 0.15, out)); o.frequency.exponentialRampToValueAtTime(k === 't' ? 130 : 250, t + 0.12); return; }
  const n = c.createBufferSource(); n.buffer = noiseBuf(c);
  const f = c.createBiquadFilter(), P = { s: ['bandpass', 1900, 0.16, 0.36], g: ['bandpass', 2200, 0.06, 0.08], h: ['highpass', 7500, 0.035, 0.09], o: ['highpass', 6500, 0.16, 0.09], r: ['bandpass', 6000, 0.22, 0.06] }[k];
  if (!P) return;
  f.type = P[0]; f.frequency.value = P[1];
  n.connect(f).connect(env(c, t, 0.001, P[3], P[2], out)); n.start(t); n.stop(t + P[2] + 0.05);
  if (k === 's') osc(c, 'triangle', 190, t, t + 0.1, env(c, t, 0.002, 0.12, 0.08, out));
}

// ---------- Séquenceur ----------
const MUS = { key: null, song: null, step: 0, next: 0, timer: null, bus: null, ambBus: null, amb: [], rate: 1 };
const _songs = {};
const parseBar = s => s.trim().split(/\s+/);
// Chaîne d'effets de la musique : entrée → pompe (sidechain) → passe-bas → passe-haut → volume → compresseur,
// avec un départ de réverbération dont la taille dépend de la zone.
function musicBuses(c) {
  if (MUS.bus) return;
  const comp_ = c.createDynamicsCompressor(); comp_.threshold.value = -16; comp_.ratio.value = 4; comp_.connect(c.destination);
  MUS.bus = c.createGain(); MUS.bus.connect(comp_);
  MUS.inp = c.createGain(); MUS.duck = c.createGain();
  MUS.lp = c.createBiquadFilter(); MUS.lp.type = 'lowpass'; MUS.lp.frequency.value = 18000; MUS.lp.Q.value = 0.9;
  MUS.hp = c.createBiquadFilter(); MUS.hp.type = 'highpass'; MUS.hp.frequency.value = 20; MUS.hp.Q.value = 0.9;
  MUS.inp.connect(MUS.duck).connect(MUS.lp).connect(MUS.hp).connect(MUS.bus);
  MUS.rev = c.createConvolver(); MUS.revGain = c.createGain(); MUS.revGain.gain.value = 0.25;
  MUS.hp.connect(MUS.revGain).connect(MUS.rev).connect(MUS.bus);
  MUS.ambBus = c.createGain(); MUS.ambBus.connect(c.destination);
}
// Réverbération de la zone : grands espaces (ciel, neige) = longue queue, prairie = courte
const ZONE_REV = { sky: [2.8, 0.26], snow: [3.0, 0.24], lava: [1.6, 0.22], desert: [2.0, 0.22], beach: [1.5, 0.2], grass: [1.2, 0.16], night: [2.2, 0.28] };
function setZoneReverb(c, theme) {
  const [dur, amt] = ZONE_REV[theme] || [1.5, 0.2], n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
  MUS.rev.buffer = buf; MUS.revGain.gain.value = amt;
}
// Effets de section : ouverture du filtre (intro), son étouffé (pont), montée (passe-haut + bruit + sirène), drop (impact + pompe)
function sectionFx(c, f, t, sd) {
  const lp = MUS.lp.frequency, hp = MUS.hp.frequency, bar = 16 * sd;
  for (const p of [lp, hp]) { p.cancelScheduledValues(t); }
  if (f.sec === 'intro') { lp.setValueAtTime(450, t); lp.exponentialRampToValueAtTime(18000, t + bar * 2); hp.setValueAtTime(20, t); }
  else if (f.sec === 'break') { lp.setValueAtTime(18000, t); lp.exponentialRampToValueAtTime(800, t + 0.4); hp.setValueAtTime(20, t); }
  else if (f.sec === 'build') {
    lp.setValueAtTime(800, t); lp.exponentialRampToValueAtTime(18000, t + bar * 0.5);
    hp.setValueAtTime(20, t); hp.exponentialRampToValueAtTime(900, t + bar * 2 - 0.02);
    const dur = bar * 2, n = c.createBufferSource(); n.buffer = noiseBuf(c); n.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + dur); g.gain.setValueAtTime(0.0001, t + dur + 0.01);
    n.connect(bp).connect(g).connect(MUS.bus); n.start(t); n.stop(t + dur + 0.05);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(1500, t + dur);
    const og = c.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.05, t + dur); og.gain.setValueAtTime(0.0001, t + dur + 0.01);
    o.connect(og).connect(MUS.lp); o.start(t); o.stop(t + dur + 0.05);
  } else {
    lp.setValueAtTime(18000, t); hp.setValueAtTime(20, t);
    if (f.sec === 'A3') { // drop : impact grave + cymbale
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(75, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.7);
      const g = c.createGain(); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.connect(g).connect(MUS.bus); o.start(t); o.stop(t + 1);
      const n = c.createBufferSource(); n.buffer = noiseBuf(c); n.loop = true; const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 5000;
      const ng = c.createGain(); ng.gain.setValueAtTime(0.25, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.6); n.connect(h).connect(ng).connect(MUS.bus); n.start(t); n.stop(t + 1.7);
    }
  }
}
function musicVolumes() {
  if (!MUS.bus) return;
  const t = actx.currentTime;
  MUS.bus.gain.setTargetAtTime(MUS.key ? CFG.music * 0.55 : 0, t, 0.3);
  MUS.ambBus.gain.setTargetAtTime(MUS.amb.length ? CFG.amb : 0, t, 0.5);
}
function scheduleStep(c, S, step, t, sd, out) {
  const st = S.st, gbar = Math.floor(step / 16), { f, inSec } = formAt(gbar), i = step % 16;
  const bar = (f.from + inSec) % S.bars, ch = st.prog[bar], root = st.root + (f.key || 0);
  const G = f.alt ? GROOVES[ALT_GROOVE[st.groove]] : S.g;
  const fillBar = inSec % 4 === 3 || inSec === f.bars - 1;
  if (i === 0 && inSec === 0 && MUS.lp && out === MUS.inp) sectionFx(c, f, t, sd);
  // pompe (sidechain) sur chaque temps pendant le drop : la musique « respire » avec la grosse caisse
  if (f.sec === 'A3' && i % 4 === 0 && MUS.duck && out === MUS.inp) { const g = MUS.duck.gain; g.cancelScheduledValues(t); g.setValueAtTime(0.45, t); g.linearRampToValueAtTime(1, t + sd * 3.2); }
  const chordTones = [0, 2, 4, 6].map(x => hz(root + S.deg(ch + x) - 12)); // accord de septième
  // accompagnement
  const chordTones2 = chordTones;
  if (f.sec === 'break') { if (i === 0) comp(c, t, chordTones2, sd * 14, 'epiano', out); }
  else if (G.comp === 'stab' || G.comp === 'power' ? (i === 2 || i === 10 || (i === 7 && bar % 2)) : G.comp === 'steel' ? (i % 4 === 2) : (i === 0 || i === 6 || i === 10))
    comp(c, t, chordTones2, sd * (G.comp === 'epiano' ? 4 : 2), G.comp, out);
  // basse
  const B = parseBar(G.bass[fillBar ? 1 : 0]), b = B[i];
  if (b && b !== '.' && !(f.sec === 'break' && i % 4)) { const semis = b === 'o' ? 12 : S.deg(ch + (+b)) - S.deg(ch); bassNote(c, t, hz(root + S.deg(ch) - 24 + semis), sd * (G.comp === 'power' ? 1 : 2), f.alt ? ALT_GROOVE[st.groove] : st.groove, out); }
  // batterie : roulement de caisse claire qui s'accélère pendant la montée, rien pendant le pont (sauf charleston)
  if (f.roll) { if (i % (inSec ? 1 : 2) === 0) drum(c, t, 's', out); if (i === 0) drum(c, t, 'k', out); }
  else if (f.noDrums) { if (i % 4 === 2) drum(c, t, 'h', out); }
  else {
    const D = parseBar(G.drums[fillBar ? 1 : 0]), dk = D[i];
    if (dk && dk !== '.') drum(c, t, dk, out);
    const g2 = f.alt ? ALT_GROOVE[st.groove] : st.groove;
    if (i % 2 === 1 && (g2 === 'funk' || g2 === 'disco')) drum(c, t, 'h', out);
    if (i === 0 && inSec === 0) drum(c, t, 'o', out); // cymbale en début de partie
  }
  // mélodie : à l'octave dans A', avec une 2e voix (tierce au-dessus) dans A' et A3 ; pas de solo pendant l'intro et la montée
  if (!f.noLead) for (const n of S.mel[bar]) if (n.p === i) {
    const note = root + S.deg(n.d) + (f.oct || 0) - (f.sec === 'break' ? 12 : 0);
    LEADS[st.lead](c, t, hz(note), n.len * sd * 0.92, out);
    if (f.harm) LEADS[st.lead](c, t, hz(root + S.deg(n.d + 2) + (f.oct || 0)), n.len * sd * 0.9, out);
  }
}
function musicTick() {
  const c = actx, S = MUS.song; if (!c || !S) return;
  const sd = 60 / (S.st.bpm * MUS.rate) / 4;
  while (MUS.next < c.currentTime + 0.15) {
    const sw = (MUS.step % 2) ? S.g.swing * sd * 2 : 0;
    try { scheduleStep(c, S, MUS.step, MUS.next + sw, sd, MUS.inp); } catch (e) {}
    MUS.step++; MUS.next += sd;
  }
}
function songFor(track) { return _songs[track] || (_songs[track] = compose(track)); }
function musicStart(track) {
  const c = audioCtx(); musicBuses(c);
  if (MUS.key === track && MUS.timer) return;
  MUS.key = track; MUS.song = songFor(track); MUS.step = 0; MUS.rate = 1; MUS.next = c.currentTime + 0.08;
  setZoneReverb(c, (TRACK_DEFS[track] || {}).theme); MUS.duck.gain.cancelScheduledValues(0); MUS.duck.gain.value = 1;
  clearInterval(MUS.timer); MUS.timer = setInterval(musicTick, 30); musicTick();
  musicVolumes();
}
function musicFinalLap() { if (MUS.song && MUS.rate === 1) MUS.rate = 1.08; }
const AMB_CACHE = {};
function ambienceStart(track) {
  const c = audioCtx(); musicBuses(c); ambienceStop();
  const def = TRACK_DEFS[track] || {}, lay = (def.look === 'rain' ? [['rain-street', 0.55]] : AMB_LAYERS[def.theme]) || [];
  MUS.amb = lay.map(([key, vol]) => {
    const h = { key, src: null, dead: false };
    const url = window.KQ_AUDIO && KQ_AUDIO[key]; if (!url) return h;
    (AMB_CACHE[key] || (AMB_CACHE[key] = fetch(url).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)))).then(buf => {
      if (h.dead) return;
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true; g.gain.value = vol;
      s.connect(g).connect(MUS.ambBus); s.start(c.currentTime + 0.05, Math.random() * buf.duration); h.src = s;
    }).catch(() => {});
    return h;
  });
  musicVolumes();
}
function ambienceStop() { for (const h of MUS.amb) { h.dead = true; try { h.src && h.src.stop(); } catch (e) {} } MUS.amb = []; }
function musicStop() {
  clearInterval(MUS.timer); MUS.timer = null; MUS.key = null; MUS.song = null;
  ambienceStop(); musicVolumes();
}
