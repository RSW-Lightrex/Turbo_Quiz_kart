'use strict';
// Données et physique partagées (hôte pour les bots, client pour son propre kart)

// Carrosseries (le vol de kart échange carrosserie + roues ; le personnage reste)
const KARTS = [
  { name: 'Standard', speed: 30, accel: 15, turn: 2.15, drift: 1, mass: 1, color: 0x3b82f6, desc: 'Équilibré' },
  { name: 'Plume', speed: 27.5, accel: 21, turn: 2.55, drift: 1.15, mass: 0.85, color: 0x22c55e, desc: 'Accélère et tourne vite' },
  { name: 'Bolide', speed: 33, accel: 12, turn: 1.85, drift: 0.9, mass: 1, color: 0xef4444, desc: 'Vitesse max élevée' },
  { name: 'Titan', speed: 31.5, accel: 10.5, turn: 1.9, drift: 0.85, mass: 1.3, color: 0x8b5cf6, desc: 'Très lourd, pousse les autres' },
  { name: 'Comète Dorée', speed: 35, accel: 18, turn: 2.35, drift: 1.1, mass: 1.1, color: 0xfacc15, desc: 'Légendaire — à voler !', rare: true },
  // Quads et motos : débloqués au fil des courses terminées (unlock = nombre de courses)
  { name: 'Quad Dune', type: 'quad', speed: 29, accel: 17.5, turn: 2.3, drift: 1.05, mass: 1.15, color: 0xf97316, desc: 'Quad tout-terrain', unlock: 2 },
  { name: 'Moto Éclair', type: 'moto', speed: 30.5, accel: 19.5, turn: 2.65, drift: 1.2, mass: 0.8, color: 0xe11d48, desc: 'Moto nerveuse', unlock: 4 },
  { name: 'Quad Tonnerre', type: 'quad', speed: 32, accel: 12.5, turn: 2.0, drift: 0.95, mass: 1.4, color: 0x0ea5e9, desc: 'Quad lourd et rapide', unlock: 6 },
  { name: 'Moto Néon', type: 'moto', speed: 33.5, accel: 14.5, turn: 2.45, drift: 1.15, mass: 0.9, color: 0xa855f7, desc: 'Moto de course', unlock: 9 }
];
// Véhicules qu'on peut choisir (la Comète ne s'obtient qu'en la volant)
const VEHICLES = KARTS.map((_, i) => i).filter(i => !KARTS[i].rare);
// Progression locale : nombre de courses terminées (débloque les quads et motos)
function progRaces() { try { return +(JSON.parse(localStorage.getItem('tqk_prog') || '{}').races || 0); } catch (e) { return 0; } }
function vehicleUnlocked(i) { const k = KARTS[i]; return !!k && !k.rare && (!k.unlock || progRaces() >= k.unlock); }
function addRaceDone() {
  const before = VEHICLES.filter(vehicleUnlocked).length;
  try { localStorage.setItem('tqk_prog', JSON.stringify({ races: progRaces() + 1 })); } catch (e) {}
  return VEHICLES.filter(vehicleUnlocked).slice(before).map(i => KARTS[i]); // nouveaux véhicules débloqués
}
// Coupes : 4 circuits enchaînés, points au classement (Grand Prix)
const CUPS = [
  { key: 'feuille', name: 'Coupe Feuille', icon: '🍃', tracks: ['prairie', 'plage', 'nuages', 'desert'] },
  { key: 'etoile', name: 'Coupe Étoile', icon: '⭐', tracks: ['foret', 'lagon', 'canyon', 'neige'] },
  { key: 'eclair', name: 'Coupe Éclair', icon: '⚡', tracks: ['ville', 'chateau', 'glacier', 'volcan'] },
  { key: 'couronne', name: 'Coupe Couronne', icon: '👑', tracks: ['jardin', 'metropole', 'crepuscule', 'fournaise'] }
];
const GP_POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const cupOf = k => CUPS.find(c => c.key === k) || null;
// Catégories de poids des personnages
const WEIGHTS = [
  { name: 'Léger', speed: -1, accel: 3, turn: 0.15, drift: 0.12, mass: -0.2 },
  { name: 'Moyen', speed: 0, accel: 0, turn: 0, drift: 0, mass: 0 },
  { name: 'Lourd', speed: 1.5, accel: -2.5, turn: -0.12, drift: -0.08, mass: 0.3 }
];
// Personnages originaux. col = couleur principale (étiquette, mini-carte)
const CHARS = [
  { name: 'Rox', title: 'le Renard', emoji: '🦊', w: 0, col: 0xff8a3d },
  { name: 'Pipa', title: 'la Pingouine', emoji: '🐧', w: 0, col: 0x60a5fa },
  { name: 'Zaza', title: 'la Grenouille', emoji: '🐸', w: 0, col: 0x4ade80 },
  { name: 'Coco', title: 'le Singe', emoji: '🐵', w: 0, col: 0xc08552 },
  { name: 'Bolt', title: 'le Robot', emoji: '🤖', w: 1, col: 0x94a3b8 },
  { name: 'Luna', title: 'l\'Astronaute', emoji: '🧑‍🚀', w: 1, col: 0xe2e8f0 },
  { name: 'Kenji', title: 'le Panda', emoji: '🐼', w: 1, col: 0xf8fafc },
  { name: 'Nova', title: 'la Pilote', emoji: '👩‍🦰', w: 1, col: 0xf472b6 },
  { name: 'Ruby', title: 'la Licorne', emoji: '🦄', w: 1, col: 0xf9a8d4 },
  { name: 'Mamie Turbo', title: '', emoji: '👵', w: 2, col: 0xa855f7 },
  { name: 'Brutus', title: 'le Taureau', emoji: '🐂', w: 2, col: 0x92400e },
  { name: 'Gédéon', title: 'le Dragon', emoji: '🐉', w: 2, col: 0x16a34a }
];
const WHEELS = [
  { name: 'Standard', speed: 0, accel: 0, turn: 0, drift: 0, mass: 0, desc: 'Polyvalentes' },
  { name: 'Gros pneus', speed: -0.8, accel: 2, turn: 0.05, drift: -0.05, mass: 0.1, desc: '+ accélération' },
  { name: 'Slicks', speed: 1, accel: -1.5, turn: -0.05, drift: 0.1, mass: 0, desc: '+ vitesse, + drift' },
  { name: 'Néon', speed: 0.3, accel: 0.5, turn: 0.12, drift: -0.05, mass: -0.05, desc: '+ maniabilité' }
];
const GLIDERS = [{ name: 'Classique' }, { name: 'Papillon' }, { name: 'Arc-en-ciel' }, { name: 'Ailes de dragon' }];
// Skins : [0] = le personnage d'origine. Les skins « secret » se débloquent par un code au menu ;
// ils restent en fin de liste pour que leurs numéros ne changent pas (le pick réseau envoie le numéro).
const SKINS = {
  0: [{ name: 'Rox', desc: 'Classique' }, { name: 'SweetieFox', desc: 'Skin secret', emoji: '🖤', secret: true, key: 'sweetiefox' }]
};
function skinUnlocked(key) { try { return (localStorage.getItem('tqk_skins') || '').split(',').includes(key); } catch (e) { return false; } }
// Skins affichés dans la sélection : l'original + les secrets débloqués (index = numéro dans SKINS)
function skinsOf(c) {
  const all = SKINS[c] || [{ name: (CHARS[c] || {}).name, desc: 'Classique' }];
  return all.filter(s => !s.secret || skinUnlocked(s.key));
}

// Stats effectives = kart + roues + poids du personnage (mises en cache)
const _statCache = {};
function kStats(k) {
  const key = (k.kart | 0) * 100 + (k.wheel | 0) * 10 + (k.char | 0) * 1000;
  let s = _statCache[key];
  if (s) return s;
  const a = KARTS[k.kart | 0], b = WHEELS[k.wheel | 0], c = WEIGHTS[CHARS[k.char | 0].w];
  s = { speed: a.speed + b.speed + c.speed, accel: a.accel + b.accel + c.accel, turn: a.turn + b.turn + c.turn,
    drift: a.drift + b.drift + c.drift, mass: a.mass + b.mass + c.mass };
  return _statCache[key] = s;
}
// Note 0..1 pour les barres de stats de l'écran de sélection
function statBars(s) {
  const f = (v, lo, hi) => Math.max(0.05, Math.min(1, (v - lo) / (hi - lo)));
  return { Vitesse: f(s.speed, 25, 37), Accélération: f(s.accel, 6, 25), Maniabilité: f(s.turn, 1.6, 2.85),
    Poids: f(s.mass, 0.5, 1.75), Dérapage: f(s.drift, 0.7, 1.4) };
}

// mul : vitesse | back : recul (m) si mauvaise réponse | qtime : secondes pour répondre
// qlvl : difficulté des questions | botQ : bonus/malus de bonne réponse des bots
const CCS = {
  50: { mul: 0.72, back: 45, qtime: 15, qlvl: 0, botQ: 0.1 },
  100: { mul: 0.86, back: 65, qtime: 14, qlvl: 1, botQ: 0 },
  150: { mul: 1.0, back: 85, qtime: 13, qlvl: 2, botQ: -0.08 },
  200: { mul: 1.17, back: 115, qtime: 12, qlvl: 3, botQ: -0.15 }
};

const BOT_LEVELS = [
  { name: 'Facile', skill: 0.25 }, { name: 'Moyen', skill: 0.5 },
  { name: 'Difficile', skill: 0.75 }, { name: 'Expert', skill: 0.97 }
];
// Répartition des niveaux de bots en mode "auto" selon la cylindrée
const BOT_MIX = {
  50: [0.6, 0.35, 0.05, 0], 100: [0.2, 0.5, 0.25, 0.05],
  150: [0.05, 0.3, 0.45, 0.2], 200: [0, 0.1, 0.4, 0.5]
};
const ITEM_ICONS = { obus: '🚀', turbo: '⚡', huile: '🛢️', bouclier: '🛡️' };
const ITEM_NAMES = { obus: 'Obus', turbo: 'Turbo', huile: 'Flaque d\'huile', bouclier: 'Bouclier' };
const STEAL_R = 5.5;

function kartRating(kart, wheel) {
  const a = KARTS[kart], b = WHEELS[wheel | 0];
  return a.speed + b.speed + (a.accel + b.accel) * 0.25 + (a.turn + b.turn) * 2;
}

// Drift façon kart : 3 paliers d'étincelles (bleu → orange → violet) = turbo de plus en plus long
const DRIFT_STEPS = [0.9, 1.9, 3.0];
const DRIFT_BOOST = [0, 0.7, 1.2, 1.9];
function driftTier(d) { return d > DRIFT_STEPS[2] ? 3 : d > DRIFT_STEPS[1] ? 2 : d > DRIFT_STEPS[0] ? 1 : 0; }

function newKart(kart, char, wheel) {
  return { x: 0, z: 0, y: 0, h: 0, v: 0, idx: 0, lap: 0, lat: 0, kart: kart | 0, char: char | 0, wheel: wheel | 0,
    boost: 0, stun: 0, drift: 0, ddir: 0, dch: 0, dsteer: 0, falling: 0,
    vy: 0, air: 0, trick: 0, hop: 0, held: false, landed: 0, mt: 0 };
}

// dir : sens de recherche si l'indice tombe sur un trou ou un tremplin (-1 = en arrière, 1 = en avant)
function placeOnTrack(k, T, idx, lat, dir) {
  dir = dir || -1; lat = lat || 0;
  let g = 0;
  while ((T.gap[idx] || T.ramp[idx]) && g++ < T.N) idx = (idx + dir + T.N) % T.N;
  k.idx = idx; k.lat = lat;
  k.x = T.x[idx] + T.nx[idx] * lat; k.z = T.z[idx] + T.nz[idx] * lat; k.y = T.y[idx] + lat * T.bk[idx];
  k.h = T.ang[idx]; k.v = 0; k.drift = 0; k.dch = 0; k.falling = 0; k.stun = 0;
  k.vy = 0; k.air = 0; k.trick = 0; k.hop = 0;
}

function moveBack(k, T, dist) {
  let idx = k.idx - Math.round(dist / T.step);
  if (idx < 0) { idx += T.N; k.lap--; }
  placeOnTrack(k, T, idx, 0, -1);
}

// inp = { up, down, steer (-1..1, + = gauche), drift }
function stepKart(k, inp, dt, T, ccMul) {
  // Chaque pièce (max 10) donne +1,2 % de vitesse max
  const s = kStats(k), top = s.speed * ccMul * (1 + 0.012 * Math.min(10, k.coins | 0));
  let maxV = top;
  if (k.boost > 0) { k.boost -= dt; maxV = top * 1.32; }
  if (k.hop > 0) k.hop -= dt;
  let steer = inp.steer, up = inp.up, dn = inp.down;
  const press = inp.drift && !k.held;
  k.held = !!inp.drift;
  if (k.stun > 0) { k.stun -= dt; steer = 0; up = false; dn = false; k.v -= k.v * 2.5 * dt; }

  if (k.air) {
    // En l'air : pas d'adhérence. Planeur = garde sa vitesse. Appui sur drift en saut = figure.
    if (k.air === 2 && k.v < top * 0.95) k.v += 8 * dt;
    if (press && k.air === 1 && !k.trick && k.stun <= 0) k.trick = 1;
  } else if (k.boost > 0) { if (k.v < maxV) k.v = Math.min(maxV, k.v + s.accel * 2.5 * dt); }
  else if (up) {
    if (k.v < 0) k.v += s.accel * 2 * dt;
    else k.v += s.accel * dt * 1.6 * Math.max(0.2, 1 - k.v / maxV);
  } else if (dn) k.v -= (k.v > 0 ? s.accel * 2.2 : s.accel * 0.8) * dt;
  else { k.v -= k.v * 1.1 * dt; if (k.v > -0.3 && k.v < 0.3) k.v = 0; }
  if (k.v > maxV) k.v = Math.max(maxV, k.v - 25 * dt);
  if (k.v < -top * 0.35) k.v = -top * 0.35;

  // Drift : petit saut à l'appui, puis dérapage si on tourne
  if (!k.air && k.stun <= 0) {
    if (press) k.hop = 0.25;
    // La direction du drift se choisit pendant le petit saut (ou en tournant, drift maintenu)
    if (inp.drift && !k.drift && (steer > 0.25 || steer < -0.25) && k.v > top * 0.35) {
      k.drift = 1; k.ddir = steer > 0 ? 1 : -1; k.dch = 0; k.dsteer = 0;
    }
  }
  if (k.drift && (!inp.drift || k.v < top * 0.3 || k.stun > 0)) {
    const tier = driftTier(k.dch);
    if (tier && k.stun <= 0) { k.boost = Math.max(k.boost, DRIFT_BOOST[tier]); k.mt = tier; }
    k.drift = 0; k.dch = 0;
  }
  let turn;
  if (k.air) turn = s.turn * steer * (k.air === 2 ? 0.8 : 0.35);
  else if (k.drift) {
    // Drift contrôlable : le stick règle la courbe de 0.2 (large) à 1.1 (serré) fois le virage normal,
    // avec un lissage pour éviter les à-coups. Serrer charge le turbo plus vite.
    // Contre-braquer (flèche / stick à l'opposé du dérapage) ouvre la courbe jusqu'à presque tout droit ;
    // braquer dans le sens du dérapage la resserre. Réponse rapide pour pouvoir corriger en plein virage.
    const a = steer * k.ddir;
    k.dsteer += (a - k.dsteer) * Math.min(1, dt * 9);
    turn = s.turn * k.ddir * (k.dsteer >= 0 ? 0.45 + 0.45 * k.dsteer : 0.45 + 0.42 * k.dsteer);
    k.dch += dt * s.drift * (k.dsteer > 0.3 ? 1.45 : k.dsteer < -0.3 ? 0.85 : 1.1);
    k.v -= k.v * 0.04 * dt;
  } else turn = s.turn * steer;
  const spd = k.v < 0 ? -k.v : k.v;
  const tf = Math.min(1, spd / 7) * (1 - 0.3 * Math.min(1, spd / 45));
  k.h = wrapAngle(k.h + turn * tf * (k.v < 0 ? -1 : 1) * dt);
  k.x += Math.sin(k.h) * k.v * dt;
  k.z += Math.cos(k.h) * k.v * dt;
  constrainKart(k, T, dt);
  if (!k.air && !k.falling) {
    const r = T.ramp[k.idx];
    if (r && k.v > 8) {
      k.air = r; k.vy = r === 2 ? 11 : 8;
      if (r === 2) { k.v = Math.max(k.v, top * 0.9); if (k.drift) { k.drift = 0; k.dch = 0; } }
    }
    if (T.pad[k.idx] && k.lat < T.w[k.idx] * 0.7 && k.lat > -T.w[k.idx] * 0.7) k.boost = Math.max(k.boost, 1.0);
  }
}

function constrainKart(k, T, dt) {
  const N = T.N, prev = k.idx;
  let i = trackNearest(T, k.x, k.z, prev);
  // Loin de la route (raccourci) : la recherche locale ne suffit plus, on cherche sur tout le circuit
  if (T.cuts && T.cuts.length) { const ddx = k.x - T.x[i], ddz = k.z - T.z[i]; if (ddx * ddx + ddz * ddz > (T.w[i] + 6) ** 2) i = trackNearest(T, k.x, k.z, -1); }
  if (prev > N * 0.8 && i < N * 0.2) k.lap++;
  else if (prev < N * 0.2 && i > N * 0.8) k.lap--;
  k.idx = i;
  const nx = T.nx[i], nz = T.nz[i], dx = k.x - T.x[i], dz = k.z - T.z[i];
  const lat = dx * nx + dz * nz, along = dx * T.tx[i] + dz * T.tz[i];
  k.off = 0;
  const j = along >= 0 ? (i + 1) % N : (i - 1 + N) % N, f = Math.min(1, Math.abs(along) / T.step);
  k.lat = lat;
  const latC = Math.max(-T.w[i] - 1, Math.min(T.w[i] + 1, lat)); // le dévers s'arrête au bord de la route
  const gy = T.y[i] + (T.y[j] - T.y[i]) * f + latC * (T.bk[i] + (T.bk[j] - T.bk[i]) * f);
  const w = T.w[i];
  if (k.air) {
    k.vy -= (k.air === 2 ? (k.vy > 0 ? 14 : 5) : 26) * dt;
    if (k.air === 2 && k.vy < -4) k.vy = -4;
    k.y += k.vy * dt;
    if (k.y <= gy) {
      if (lat <= w + 1 && lat >= -w - 1 && !T.gap[i]) {
        k.y = gy; k.air = 0; k.vy = 0; k.landed = 1;
        if (k.trick) { k.trick = 0; k.boost = Math.max(k.boost, 0.9); k.mt = 1; }
      } else if (k.y < gy - 1.5) { k.falling = 1; k.trick = 0; }
    }
  } else {
    k.y = gy;
    if (T.gap[i] && lat <= w + 1 && lat >= -w - 1) { k.air = 1; k.vy = 0; } // plus de route : chute
  }
  if (lat > w || lat < -w) {
    if (T.wall[i] && !T.gap[i]) {
      const sg = lat > 0 ? 1 : -1, push = sg * lat - w + 0.02;
      k.x -= nx * sg * push; k.z -= nz * sg * push; k.lat = sg * (w - 0.02);
      const into = (Math.sin(k.h) * nx + Math.cos(k.h) * nz) * sg * (k.v >= 0 ? 1 : -1);
      if (into > 0) {
        k.v -= k.v * Math.min(1, into * 3 * dt);
        let d = wrapAngle(T.ang[i] - k.h);
        if (d > Math.PI / 2 || d < -Math.PI / 2) d = wrapAngle(d + Math.PI);
        k.h += d * Math.min(1, into * 5 * dt);
      }
    } else if (T.solid) {
      // Bas-côté (sable, herbe, neige) : on ralentit, limite invisible à 25 m
      if (!k.air && (lat > w + 0.8 || lat < -w - 0.8) && !(cutDist(T, k.x, k.z) < 0.5)) { k.off = 1; k.v -= k.v * 1.7 * dt; }
      const lim = w + 25;
      if (lat > lim || lat < -lim) { const sg = lat > 0 ? 1 : -1, push = sg * lat - lim; k.x -= nx * sg * push; k.z -= nz * sg * push; k.v *= 0.9; }
    } else if (!k.air && (lat > w + 1 || lat < -w - 1)) k.falling = 1;
  }
}

// Bits d'état envoyés sur le réseau
function kartFlags(k) {
  return (k.drift ? 1 : 0) | (k.boost > 0 ? 16 : 0) | (k.stun > 0 ? 64 : 0) | (k.air ? 256 : 0) |
    (k.air === 2 ? 512 : 0) | ((k.drift ? driftTier(k.dch) : 0) << 10) | (k.trick ? 4096 : 0);
}

// Pilotage automatique (bots et joueurs après l'arrivée)
function autoSteer(k, T, lane) {
  const N = T.N, look = Math.round((6 + Math.abs(k.v) * 0.35) / T.step), ti = (k.idx + look) % N;
  let l = lane * T.w[ti];
  if (!T.wall[ti] || !T.wall[k.idx]) l *= 0.4;
  const tx = T.x[ti] + T.nx[ti] * l, tz = T.z[ti] + T.nz[ti] * l;
  return wrapAngle(Math.atan2(tx - k.x, tz - k.z) - k.h);
}

// Collision avec un camion : renvoie 0 ou le côté (+1/-1) vers lequel le kart est éjecté
const _tp = {};
function trafficHit(k, T, t) {
  if (!T.traffic.length || k.air) return 0;
  for (let i = 0; i < T.traffic.length; i++) {
    const p = trafficPos(T, i, t, _tp);
    if (p.edge < 0.5) continue;
    const dx = k.x - p.x, dz = k.z - p.z, sh = Math.sin(p.h), ch = Math.cos(p.h);
    const along = dx * sh + dz * ch, side = dx * ch - dz * sh;
    if (along > -6.8 && along < 7.0 && side > -2.4 && side < 2.4) {
      const sg = side >= 0 ? 1 : -1, out = 2.5 - Math.abs(side);
      k.x += ch * sg * out; k.z -= sh * sg * out;
      return sg;
    }
  }
  return 0;
}
