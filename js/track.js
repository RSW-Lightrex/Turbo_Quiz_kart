'use strict';
// Circuits : points de contrôle [x, z, y(hauteur), demi-largeur, murs(1) ou vide(0)]
// Un segment sans mur = on peut tomber dans le vide.
const TRACK_DEFS = {
  // 8 couché suspendu dans le ciel : la branche haute passe en pont au-dessus de la branche basse
  nuages: {
    name: 'Circuit des Nuages', theme: 'sky',
    pts: [
      [74, 68, 2, 11, 1], [144, 117, 4, 10, 1], [200, 112, 6, 10, 1], [237, 55, 8, 10, 0], [250, -21, 9, 10, 1],
      [239, -76, 10, 10, 1], [204, -98, 12, 10, 1], [150, -92, 13, 10, 0], [81, -61, 15, 10, 1], [4, -3, 17, 9, 1],
      [-74, 57, 18, 10, 1], [-144, 90, 17, 10, 0], [-200, 99, 16, 10, 1], [-237, 80, 13, 10, 1], [-250, 27, 9, 10, 1],
      [-239, -48, 6, 10, 0], [-204, -109, 3, 10, 1], [-150, -119, 1, 10, 1], [-81, -74, 0, 11, 1], [-4, -3, 1, 11, 1]
    ],
    // [segment, début, fin] (0..1 le long du segment entre deux points de contrôle)
    gaps: [[10, 0.44, 0.8]],
    // [segment, position, type] type 1 = saut (figure possible), 2 = tremplin planeur
    ramps: [[10, 0.14, 2], [3, 0.5, 1], [15, 0.5, 1]],
    pads: [[1, 0.5], [8, 0.4], [17, 0.5]]
  },
  // Montée en spirale autour du cratère, sortie en pont au-dessus du premier tour, retour par l'extérieur
  volcan: {
    name: 'Cratère Volcanique', theme: 'lava', center: [0, 117],
    pts: [
      [0, 0, 0, 10, 1], [57, 18, 2, 10, 1], [97, 61, 4, 9, 1], [109, 117, 6, 9, 0], [92, 170, 8, 9, 1],
      [52, 207, 10, 9, 1], [0, 218, 12, 9, 1], [-49, 203, 14, 8, 0], [-83, 165, 16, 8, 1], [-94, 117, 18, 9, 1],
      [-79, 72, 20, 9, 1], [-44, 40, 22, 9, 1], [0, 31, 24, 9, 0], [42, 45, 26, 9, 1], [70, 77, 28, 9, 1],
      [78, 117, 30, 9, 1], [116, 184, 30, 9, 1], [60, 282, 27, 10, 1], [-79, 287, 22, 10, 1], [-176, 181, 16, 10, 0],
      [-169, 56, 10, 10, 1], [-110, -10, 5, 10, 1], [-50, -12, 1, 10, 1]
    ],
    gaps: [[19, 0.45, 0.66]],
    ramps: [[19, 0.24, 2], [7, 0.5, 1], [12, 0.5, 1]],
    pads: [[1, 0.5], [15, 0.5], [20, 0.5]]
  },
  // Circuits « au sol » (solid) : sans mur = bas-côté (sable, neige) qui ralentit, pas de chute ;
  // on ne tombe que dans les trous (canyon, crevasse…).
  // Autoroute : longues lignes droites avec camions, dunes, canyon à franchir en planeur, chicane
  desert: {
    name: 'Autoroute du Désert', theme: 'desert', solid: true,
    pts: [
      [0, 0, 0, 14, 1], [0, 180, 0, 14, 1], [20, 290, 3, 13, 1], [90, 350, 6, 13, 1], [200, 360, 8, 13, 0],
      [310, 320, 5, 13, 1], [360, 230, 2, 13, 1], [350, 120, 0, 13, 1], [300, 40, 0, 12, 1], [250, -40, 0, 12, 0],
      [300, -130, 0, 12, 1], [230, -210, 2, 13, 1], [120, -220, 4, 13, 1], [40, -170, 2, 14, 1], [0, -90, 0, 14, 1]
    ],
    gaps: [[8, 0.45, 0.74]],
    ramps: [[8, 0.18, 2], [4, 0.5, 1], [12, 0.5, 1]],
    pads: [[0, 0.6], [6, 0.5], [13, 0.4]],
    // Circulation : [départ (fraction du tour), voie (fraction de la demi-largeur), vitesse m/s, couleur]
    // Les camions roulent sur la portion [trafficFrom, trafficFrom + trafficLen] (le canyon est exclu).
    trafficFrom: 0.62, trafficLen: 0.88,
    traffic: [[0.0, 0.5, 14, 0], [0.18, -0.5, 12, 1], [0.37, 0.5, 15, 2], [0.55, -0.5, 13, 0], [0.75, 0.5, 11, 1]]
  },
  // Route côtière : montée sur la falaise du phare, descente, bras de mer à franchir en planeur
  plage: {
    name: 'Plage Tropicale', theme: 'beach', solid: true,
    pts: [
      [0, 0, 0, 12, 1], [0, 120, 0, 12, 1], [-30, 210, 0, 11, 0], [-110, 250, 2, 11, 1], [-190, 220, 5, 11, 1],
      [-220, 140, 8, 11, 1], [-180, 70, 12, 11, 1], [-230, 0, 10, 11, 0], [-250, -90, 6, 11, 1], [-190, -160, 2, 12, 1],
      [-100, -150, 0, 11, 0], [-20, -205, 0, 11, 1], [50, -175, 0, 12, 1], [42, -110, 0, 12, 1], [5, -65, 0, 12, 1]
    ],
    gaps: [[10, 0.42, 0.7]],
    ramps: [[10, 0.16, 2], [2, 0.5, 1], [7, 0.5, 1]],
    pads: [[1, 0.5], [5, 0.5], [12, 0.4]]
  },
  // Col de montagne : lacets jusqu'au sommet, descente rapide, crevasse
  neige: {
    name: 'Pic Enneigé', theme: 'snow', solid: true,
    pts: [
      [0, 0, 0, 11, 1], [0, 110, 4, 11, 1], [-30, 200, 10, 10, 1], [-110, 240, 16, 10, 1], [-190, 210, 22, 10, 1],
      [-200, 140, 26, 10, 1], [-140, 100, 30, 10, 1], [-85, 80, 32, 10, 1], [-60, 40, 34, 10, 1], [-95, 5, 36, 10, 1],
      [-170, -10, 38, 11, 1], [-230, -30, 40, 11, 0], [-270, -90, 38, 11, 1], [-240, -160, 30, 10, 1], [-160, -185, 22, 10, 1],
      [-80, -170, 14, 10, 1], [-30, -120, 8, 11, 1], [0, -60, 3, 11, 1]
    ],
    gaps: [[14, 0.45, 0.74]],
    ramps: [[14, 0.2, 2], [11, 0.5, 1], [16, 0.5, 1]],
    pads: [[1, 0.5], [12, 0.4], [17, 0.4]]
  }
};

const TRACK_STEP = 2;
const _trackCache = {};

function crm(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function wrapAngle(a) {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

// Échantillonne la spline en points espacés régulièrement (~2 m) : toutes les
// requêtes (position, murs, hauteur) deviennent de simples lectures de tableaux.
function buildTrack(key) {
  if (_trackCache[key]) return _trackCache[key];
  const def = TRACK_DEFS[key], P = def.pts, n = P.length, SUB = 40, dense = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
    for (let s = 0; s < SUB; s++) {
      const t = s / SUB;
      dense.push([crm(a[0], b[0], c[0], d[0], t), crm(a[1], b[1], c[1], d[1], t),
        crm(a[2], b[2], c[2], d[2], t), b[3] + (c[3] - b[3]) * t, b[4], i, t]);
    }
  }
  const m = dense.length, cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const p = dense[i], q = dense[(i + 1) % m];
    cum[i + 1] = cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  const L = cum[m], N = Math.round(L / TRACK_STEP), step = L / N;
  const F = () => new Float32Array(N);
  const T = {
    key, name: def.name, theme: def.theme, N, step, L,
    x: F(), z: F(), y: F(), w: F(), wall: new Uint8Array(N),
    tx: F(), tz: F(), nx: F(), nz: F(), ang: F(), curv: F(), boxes: [],
    gap: new Uint8Array(N), ramp: new Uint8Array(N), pad: new Uint8Array(N)
  };
  const seg = new Int16Array(N), segT = F();
  let j = 0;
  for (let k = 0; k < N; k++) {
    const d = k * step;
    while (j < m - 1 && cum[j + 1] < d) j++;
    const p = dense[j], q = dense[(j + 1) % m], f = (d - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
    T.x[k] = p[0] + (q[0] - p[0]) * f; T.z[k] = p[1] + (q[1] - p[1]) * f;
    T.y[k] = p[2] + (q[2] - p[2]) * f; T.w[k] = p[3] + (q[3] - p[3]) * f; T.wall[k] = p[4];
    seg[k] = p[5]; segT[k] = p[6];
  }
  // Trous (pas de route), tremplins et plaques turbo
  const firstAt = (s, t) => { for (let k = 0; k < N; k++) if (seg[k] === s && segT[k] >= t) return k; return -1; };
  for (const [s, a, b] of def.gaps || []) for (let k = 0; k < N; k++) if (seg[k] === s && segT[k] >= a && segT[k] <= b) T.gap[k] = 1;
  for (const [s, t, type] of def.ramps || []) {
    const k0 = firstAt(s, t), len = type === 2 ? 5 : 3;
    if (k0 >= 0) for (let o = 0; o < len; o++) T.ramp[(k0 + o) % N] = type;
  }
  for (const [s, t] of def.pads || []) {
    const k0 = firstAt(s, t);
    if (k0 >= 0) for (let o = 0; o < 3; o++) T.pad[(k0 + o) % N] = 1;
  }
  for (let k = 0; k < N; k++) {
    const a = (k - 1 + N) % N, b = (k + 1) % N;
    let dx = T.x[b] - T.x[a], dz = T.z[b] - T.z[a];
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    T.tx[k] = dx; T.tz[k] = dz; T.nx[k] = dz; T.nz[k] = -dx; T.ang[k] = Math.atan2(dx, dz);
  }
  // Courbure à venir (sur ~35 m) : sert aux bots pour freiner avant les virages
  const ah = Math.max(1, Math.round(35 / step));
  for (let k = 0; k < N; k++) {
    let mx = 0;
    for (let o = 4; o <= ah; o += 4) {
      const v = Math.abs(wrapAngle(T.ang[(k + o) % N] - T.ang[k]));
      if (v > mx) mx = v;
    }
    T.curv[k] = mx;
  }
  // Rangées de boîtes à objets
  for (const fr of [0.12, 0.42, 0.7]) {
    let i = Math.round(fr * N) % N, g = 0;
    while ((T.gap[i] || T.ramp[i] || T.pad[i] || T.gap[(i + 6) % N] || T.ramp[(i + 6) % N]) && g++ < N) i = (i + 1) % N;
    for (const l of [-0.6, -0.2, 0.2, 0.6]) {
      const lat = l * T.w[i];
      T.boxes.push({ x: T.x[i] + T.nx[i] * lat, z: T.z[i] + T.nz[i] * lat, y: T.y[i] });
    }
  }
  // Pièces : 12 lignes de 4, sur des voies qui alternent (même placement chez tous les joueurs)
  T.coins = [];
  const nearBox = i => { for (const fr of [0.12, 0.42, 0.7]) { const b = Math.round(fr * N); if (Math.abs(i - b) < 8) return true; } return false; };
  for (let g = 0; g < 12; g++) {
    let i = Math.round((g + 0.55) / 12 * N) % N, guard = 0;
    while ((T.gap[i] || T.ramp[i] || T.pad[i] || T.gap[(i + 10) % N] || T.ramp[(i + 10) % N] || nearBox(i)) && guard++ < N) i = (i + 1) % N;
    const lane = [-0.45, 0, 0.45][g % 3];
    for (let c = 0; c < 4; c++) {
      const k = (i + c * 3) % N, lat = lane * T.w[k];
      T.coins.push({ x: T.x[k] + T.nx[k] * lat, z: T.z[k] + T.nz[k] * lat, y: T.y[k] });
    }
  }
  T.solid = !!def.solid;
  T.center = def.center || null;
  T.traffic = def.traffic || [];
  T.trafficFrom = def.trafficFrom || 0; T.trafficLen = def.trafficLen || 1;
  _trackCache[key] = T;
  return T;
}

// Recherche locale du point de piste le plus proche (fenêtre autour de l'indice précédent)
function trackNearest(T, x, z, hint) {
  const N = T.N, X = T.x, Z = T.z;
  let best = 0, bd = Infinity;
  if (!(hint >= 0 && hint < N)) {
    for (let i = 0; i < N; i++) {
      const dx = X[i] - x, dz = Z[i] - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  for (let o = -14; o <= 14; o++) {
    let i = hint + o;
    if (i < 0) i += N; else if (i >= N) i -= N;
    const dx = X[i] - x, dz = Z[i] - z, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// Point sur la piste à un indice flottant f avec un décalage latéral
function trackPoint(T, f, lat, out) {
  const N = T.N, i = Math.floor(f) % N, j = (i + 1) % N, a = f - Math.floor(f);
  out.x = T.x[i] + (T.x[j] - T.x[i]) * a + T.nx[i] * lat;
  out.z = T.z[i] + (T.z[j] - T.z[i]) * a + T.nz[i] * lat;
  out.y = T.y[i] + (T.y[j] - T.y[i]) * a;
  return out;
}

// Position d'un camion à l'instant t (secondes depuis le départ) : calcul déterministe,
// identique chez l'hôte et chaque joueur → aucune donnée réseau nécessaire.
function trafficPos(T, i, t, out) {
  const c = T.traffic[i], N = T.N, len = T.trafficLen * N;
  const along = ((c[0] * len + c[2] * Math.max(0, t) / T.step) % len + len) % len;
  out.f = (T.trafficFrom * N + along) % N;
  out.edge = Math.min(along, len - along) / (6 / T.step); // < 1 près des bouts (apparition/disparition)
  const i0 = Math.floor(out.f) % N;
  out.lat = c[1] * T.w[i0];
  trackPoint(T, out.f, out.lat, out);
  out.h = T.ang[i0];
  return out;
}
