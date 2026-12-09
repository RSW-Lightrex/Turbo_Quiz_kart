'use strict';
// =================== Musique et ambiances des circuits ===================
// Musique : 5 morceaux originaux joués en direct par un petit séquenceur WebAudio (aucun fichier, rien de copié).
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

// ---------- Morceaux ----------
// Notation : une mesure = 16 doubles-croches. Mélodie et basse en degrés de la gamme (0 = tonique,
// 7 = octave, -3 = sous la tonique), '.' = silence, '-' = tenue. Batterie : k = grosse caisse, s = caisse claire,
// h = charleston, t/T = percussions grave/aiguë, b = grelots. Un accord par mesure (degré de la gamme).
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], PHR = [0, 1, 4, 5, 7, 8, 10];
const SONGS = {
  // Circuit des Nuages : pop lumineuse et aérienne, do majeur
  nuages: { bpm: 132, root: 60, scale: MAJ, lead: 'pluck', pad: 'soft', bassV: 'round', swing: 0,
    chords: [0, 4, 5, 3, 0, 4, 3, 4],
    mel: ['4 . 4 5 7 . 5 4 2 . 4 . 2 . . .', '4 . 4 5 7 . 9 7 8 - - - 7 . . .',
          '9 . 7 . 5 . 4 . 5 . 4 . 2 . 0 .', '2 . 4 . 5 . 6 . 7 - - - . . . .',
          '4 . 4 5 7 . 5 4 2 . 4 . 2 . . .', '4 . 4 5 7 . 9 7 8 - - - 7 . . .',
          '9 . 10 . 9 . 7 . 5 . 4 . 5 . 7 .', '6 - - - 4 - - - 7 - - - . . . .'],
    bass: '0 . . 0 . . 0 . 0 . . 0 . . 4 .',
    drums: ['k . h . s . h k . k h . s . h .', 'k . h . s . h k . k h . s . s s'] },
  // Volcan Infernal : rock synthé qui fonce, ré mineur
  volcan: { bpm: 152, root: 50, scale: MIN, lead: 'saw', pad: 'dark', bassV: 'saw', swing: 0,
    chords: [0, 0, 5, 6, 0, 0, 3, 4],
    mel: ['7 . . 7 6 . 7 . 9 . 7 . 6 . 4 .', '5 . 4 . 2 . 4 . 0 - - - . . . .',
          '5 . 5 . 7 . 5 . 4 . 2 . 4 . 5 .', '6 - - - 4 - - - 6 . 8 . 9 . . .',
          '7 . . 7 6 . 7 . 9 . 7 . 6 . 4 .', '5 . 4 . 2 . 4 . 7 - - - . . . .',
          '10 . 9 . 7 . 5 . 9 . 7 . 5 . 3 .', '4 - - - 6 - - - 8 - 9 - 11 - - -'],
    bass: '0 0 7 0 0 0 7 0 0 0 7 0 0 7 0 7',
    drums: ['k . h k s . h . k k h . s . h .', 'k . h k s . h . k k s . s s s s'] },
  // Désert Doré : groove oriental, mi phrygien dominant
  desert: { bpm: 118, root: 52, scale: PHR, lead: 'oud', pad: 'drone', bassV: 'round', swing: 0.12,
    chords: [0, 0, 1, 0, 0, 0, 6, 0],
    mel: ['4 . 5 4 2 . 1 . 2 - - - . . . .', '4 . 5 . 7 . 5 4 5 4 2 1 0 - . .',
          '1 . 2 . 4 . 5 . 4 . 2 . 1 . 2 .', '0 - - - . . . . -1 . 0 . 1 . . .',
          '7 . 8 7 5 . 4 . 5 - - - . . . .', '4 . 5 . 7 . 8 7 8 7 5 4 5 - . .',
          '6 . 5 . 4 . 5 . 4 . 2 . 1 . 2 .', '0 - - - - - - - . . . . . . . .'],
    bass: '0 . . 0 . . 0 . 0 . 0 . . . 0 .',
    drums: ['t . T t . T t . t . T . T t T .', 't . T t . T t . t . T T T t T T'] },
  // Plage Tropicale : calypso ensoleillée, fa majeur
  plage: { bpm: 112, root: 53, scale: MAJ, lead: 'steel', pad: 'soft', bassV: 'round', swing: 0.14,
    chords: [0, 3, 4, 0, 0, 3, 4, 0],
    mel: ['0 . 2 . 4 . 4 . 5 4 . 2 4 - . .', '3 . 3 . 5 . 5 . 7 5 . 3 5 - . .',
          '4 . 4 . 6 . 6 . 8 6 . 4 6 - . .', '7 . 6 . 4 . 2 . 0 - - - . . . .',
          '7 . 7 . 9 . 7 . 5 4 . 2 4 - . .', '5 . 5 . 7 . 5 . 3 2 . 0 2 - . .',
          '4 . 6 . 8 . 6 . 4 . 2 . 1 . 4 .', '0 . 4 . 7 - - - . . . . . . . .'],
    bass: '0 . . 4 . . 0 . 0 . . 4 . 4 . .',
    drums: ['k . h t . h k . k . h t s h . .', 'k . h t . h k . k . h t s h s s'] },
  // Sommet Enneigé : valse de grelots et de clochettes, la majeur
  neige: { bpm: 104, root: 57, scale: MAJ, lead: 'bell', pad: 'soft', bassV: 'round', swing: 0,
    chords: [0, 5, 3, 4, 0, 5, 1, 4],
    mel: ['4 . 3 4 7 . 4 . 2 . 4 . 0 - . .', '5 . 4 5 9 . 7 . 5 . 4 . 2 - . .',
          '3 . 2 3 5 . 7 . 8 . 7 . 5 - . .', '4 . 5 . 6 . 7 . 4 - - - . . . .',
          '4 . 3 4 7 . 4 . 2 . 4 . 0 - . .', '5 . 4 5 9 . 7 . 5 . 4 . 2 - . .',
          '8 . 7 . 5 . 4 . 3 . 1 . 2 . 4 .', '0 - - - - - - - . . . . . . . .'],
    bass: '0 . . . 4 . . . 0 . . . 4 . . .',
    drums: ['k . b . s b b . k . b . s b b .', 'k . b . s b b . k k b . s b s b'] }
};
const AMB_LAYERS = {
  nuages: [['nuages-vent', 0.55], ['nuages-oiseaux', 0.35]],
  volcan: [['volcan-feu', 0.5], ['volcan-grondement', 0.45]],
  desert: [['desert-vent', 0.5]],
  plage: [['plage-vagues', 0.6]],
  neige: [['neige-vent', 0.6]]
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
function osc(c, type, f, t, end, out, det) { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det; o.connect(out); o.start(t); o.stop(end + 0.05); return o; }
function lp(c, f, q, out) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(out); return b; }
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

const VOICES = {
  pluck(c, t, f, d, v, out) { const g = env(c, t, 0.005, 0.22 * v, Math.max(0.25, d), lp(c, 3200, 1, out)); osc(c, 'square', f, t, t + d + 0.3, g); osc(c, 'triangle', f * 2, t, t + d + 0.3, g); },
  saw(c, t, f, d, v, out) { const g = env(c, t, 0.01, 0.16 * v, d + 0.12, lp(c, 2600, 2, out)); osc(c, 'sawtooth', f, t, t + d + 0.2, g, -8); osc(c, 'sawtooth', f, t, t + d + 0.2, g, 8); },
  oud(c, t, f, d, v, out) { const g = env(c, t, 0.003, 0.3 * v, 0.45, lp(c, 1800, 4, out)); osc(c, 'triangle', f, t, t + 0.6, g); osc(c, 'sawtooth', f * 2, t, t + 0.15, env(c, t, 0.002, 0.05 * v, 0.12, out)); },
  steel(c, t, f, d, v, out) { const g = env(c, t, 0.004, 0.26 * v, 0.7, out); osc(c, 'sine', f, t, t + 0.8, g); osc(c, 'sine', f * 2.01, t, t + 0.5, env(c, t, 0.004, 0.09 * v, 0.35, out)); osc(c, 'sine', f * 3.02, t, t + 0.3, env(c, t, 0.003, 0.05 * v, 0.2, out)); },
  bell(c, t, f, d, v, out) { f *= 2; const g = env(c, t, 0.002, 0.2 * v, 1.1, out); osc(c, 'sine', f, t, t + 1.2, g); osc(c, 'sine', f * 2.76, t, t + 0.5, env(c, t, 0.002, 0.07 * v, 0.4, out)); },
  bass(c, t, f, d, v, out, kind) {
    const g = env(c, t, 0.006, (kind === 'saw' ? 0.2 : 0.32) * v, Math.max(0.18, d * 0.9), lp(c, kind === 'saw' ? 700 : 420, kind === 'saw' ? 6 : 1, out));
    osc(c, kind === 'saw' ? 'sawtooth' : 'triangle', f, t, t + d + 0.2, g);
  },
  pad(c, t, fs, d, kind, out) {
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(kind === 'dark' ? 0.05 : 0.04, t + d * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + d);
    const f = lp(c, kind === 'dark' ? 900 : kind === 'drone' ? 700 : 1500, 0.7, out); g.connect(f);
    for (const x of fs) { osc(c, kind === 'drone' ? 'sawtooth' : 'sawtooth', x, t, t + d, g, -6); osc(c, 'triangle', x, t, t + d, g, 7); }
  },
  drum(c, t, k, v, out) {
    if (k === 'k') { const g = env(c, t, 0.002, 0.7 * v, 0.28, out), o = osc(c, 'sine', 150, t, t + 0.3, g); o.frequency.exponentialRampToValueAtTime(42, t + 0.22); return; }
    if (k === 't' || k === 'T') { const g = env(c, t, 0.002, 0.4 * v, 0.16, out), o = osc(c, 'sine', k === 't' ? 190 : 330, t, t + 0.2, g); o.frequency.exponentialRampToValueAtTime(k === 't' ? 120 : 240, t + 0.12); return; }
    const n = c.createBufferSource(); n.buffer = noiseBuf(c);
    const f = c.createBiquadFilter(); f.type = k === 's' ? 'bandpass' : 'highpass'; f.frequency.value = k === 's' ? 1800 : k === 'b' ? 8000 : k === 'h' ? 7000 : 3000;
    const dec = k === 's' ? 0.16 : k === 'b' ? 0.09 : k === 'h' ? 0.04 : 0.03, pk = k === 's' ? 0.35 : k === 'b' ? 0.16 : k === 'h' ? 0.1 : 0.05;
    n.connect(f).connect(env(c, t, 0.001, pk * v, dec, out)); n.start(t); n.stop(t + dec + 0.05);
    if (k === 'b') { const n2 = c.createBufferSource(); n2.buffer = noiseBuf(c); const f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 9000; n2.connect(f2).connect(env(c, t + 0.035, 0.001, pk * 0.7 * v, dec, out)); n2.start(t + 0.035); n2.stop(t + 0.2); }
  }
};

// ---------- Séquenceur ----------
const MUS = { key: null, song: null, step: 0, next: 0, timer: null, bus: null, ambBus: null, amb: [], rate: 1, parsed: null };
const parseBar = s => s.trim().split(/\s+/);
function songParsed(S) {
  if (S._p) return S._p;
  return (S._p = { mel: S.mel.map(parseBar), bass: parseBar(S.bass), drums: S.drums.map(parseBar) });
}
function degMidi(S, d) { const n = S.scale.length, o = Math.floor(d / n), i = ((d % n) + n) % n; return S.root + 12 * o + S.scale[i]; }
function noteLen(bar, i) { let n = 1; while (i + n < bar.length && bar[i + n] === '-') n++; return n; }
function musicBuses(c) {
  if (MUS.bus) return;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(c.destination);
  MUS.bus = c.createGain(); MUS.bus.connect(comp);
  MUS.ambBus = c.createGain(); MUS.ambBus.connect(c.destination);
}
function musicVolumes() {
  if (!MUS.bus) return;
  const t = actx.currentTime;
  MUS.bus.gain.setTargetAtTime(MUS.key ? CFG.music * 0.55 : 0, t, 0.3);
  MUS.ambBus.gain.setTargetAtTime(MUS.amb.length ? CFG.amb : 0, t, 0.5);
}
function scheduleStep(c, S, P, step, t, sd) {
  const bar = Math.floor(step / 16) % S.chords.length, i = step % 16, ch = S.chords[bar];
  if (i === 0) VOICES.pad(c, t, [0, 2, 4].map(x => hz(degMidi(S, ch + x) - 12)), sd * 16, S.pad, MUS.bus);
  const m = P.mel[bar][i];
  if (m !== '.' && m !== '-') VOICES[S.lead](c, t, hz(degMidi(S, +m) + 12), noteLen(P.mel[bar], i) * sd, 1, MUS.bus);
  const b = P.bass[i];
  if (b !== '.' && b !== '-') VOICES.bass(c, t, hz(degMidi(S, ch + +b) - 24), noteLen(P.bass, i) * sd, 1, MUS.bus, S.bassV);
  const dr = P.drums[bar === S.chords.length - 1 ? 1 : 0][i];
  if (dr !== '.') VOICES.drum(c, t, dr, 1, MUS.bus);
}
function musicTick() {
  const c = actx, S = MUS.song; if (!c || !S) return;
  const P = songParsed(S), sd = 60 / (S.bpm * MUS.rate) / 4;
  while (MUS.next < c.currentTime + 0.15) {
    const sw = (MUS.step % 2) ? S.swing * sd : 0;
    try { scheduleStep(c, S, P, MUS.step, MUS.next + sw, sd); } catch (e) {}
    MUS.step++; MUS.next += sd;
  }
}
function musicStart(track) {
  const S = SONGS[track]; if (!S) return;
  const c = audioCtx(); musicBuses(c);
  if (MUS.key === track && MUS.timer) return;
  MUS.key = track; MUS.song = S; MUS.step = 0; MUS.rate = 1; MUS.next = c.currentTime + 0.08;
  clearInterval(MUS.timer); MUS.timer = setInterval(musicTick, 30); musicTick();
  musicVolumes();
}
function musicFinalLap() { if (MUS.song && MUS.rate === 1) { MUS.rate = 1.08; } }
function ambienceStart(track) {
  const c = audioCtx(); musicBuses(c); ambienceStop();
  const lay = AMB_LAYERS[track] || [];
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
const AMB_CACHE = {};
function ambienceStop() { for (const h of MUS.amb) { h.dead = true; try { h.src && h.src.stop(); } catch (e) {} } MUS.amb = []; }
function musicStop() {
  clearInterval(MUS.timer); MUS.timer = null; MUS.key = null; MUS.song = null;
  ambienceStop(); musicVolumes();
}
