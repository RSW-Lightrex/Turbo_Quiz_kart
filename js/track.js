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
  },
  // ---- Circuits générés (tools/gen-tracks.cjs), vérifiés par tools/check-tracks.cjs ----
  prairie: {
    name: 'Prairie Joyeuse', theme: 'grass', solid: true,
    pts: [
      [213, -9, 6, 12, 1], [184, 77, 7, 12, 1], [120, 125, 10, 12, 1], [54, 125, 12, 12, 1], [14, 132, 11, 12, 0],
      [-36, 199, 8, 12, 1], [-129, 261, 5, 12, 1], [-207, 215, 3, 12, 1], [-206, 100, 3, 12, 1], [-180, 7, 4, 12, 1],
      [-171, -72, 3, 12, 1], [-132, -138, 0, 12, 0], [-62, -143, 0, 12, 1], [-15, -143, 0, 12, 1], [36, -200, 2, 12, 1],
      [119, -241, 5, 12, 1], [187, -194, 7, 12, 1], [212, -103, 7, 12, 1]
    ],
    gaps: [[8,0.45,0.72]],
    ramps: [[8,0.17,2],[17,0.5,1],[2,0.5,1]],
    pads: [[0,0.6],[3,0.4],[0,0.5]]
  },
  foret: {
    name: 'Forêt Mousse', theme: 'grass', solid: true, look: 'forest',
    pts: [
      [177, 10, 3, 11, 1], [205, 89, 4, 11, 1], [173, 157, 7, 11, 1], [111, 191, 11, 11, 1], [52, 236, 15, 11, 1],
      [-27, 246, 17, 11, 1], [-85, 171, 16, 11, 1], [-96, 85, 14, 11, 1], [-123, 42, 13, 11, 1], [-196, -11, 13, 11, 1],
      [-253, -109, 12, 11, 1], [-223, -201, 9, 11, 1], [-118, -204, 5, 11, 0], [-33, -151, 1, 11, 1], [17, -160, 0, 11, 0],
      [96, -192, 0, 11, 1], [160, -142, 2, 11, 1], [163, -55, 3, 11, 1]
    ],
    gaps: [[8,0.45,0.72]],
    ramps: [[8,0.17,2],[17,0.5,1],[0,0.5,1]],
    pads: [[0,0.6],[13,0.4],[16,0.5]]
  },
  jardin: {
    name: 'Jardin des Fleurs', theme: 'grass', solid: true, look: 'garden',
    pts: [
      [-104, 180, 2, 11, 1], [-170, 149, 0, 11, 0], [-215, 89, 0, 11, 1], [-190, 12, 0, 11, 1], [-166, -47, 2, 11, 1],
      [-179, -133, 2, 11, 1], [-134, -215, 1, 11, 1], [-36, -195, 1, 11, 1], [24, -132, 2, 11, 1], [76, -132, 4, 11, 1],
      [171, -149, 7, 11, 1], [255, -106, 7, 11, 1], [265, -17, 6, 11, 0], [198, 56, 4, 11, 1], [122, 91, 4, 11, 1],
      [85, 136, 5, 11, 1], [37, 200, 5, 11, 1], [-39, 213, 4, 11, 1]
    ],
    gaps: [[9,0.45,0.72]],
    ramps: [[9,0.17,2],[0,0.5,1],[3,0.5,1]],
    pads: [[0,0.6],[2,0.4],[4,0.5]]
  },
  canyon: {
    name: 'Canyon Rouge', theme: 'desert', solid: true,
    pts: [
      [42, 208, 5, 12, 1], [-31, 238, 3, 12, 1], [-102, 194, 0, 12, 1], [-112, 95, 0, 12, 1], [-118, 38, 0, 12, 0],
      [-189, -13, 2, 12, 0], [-248, -112, 5, 12, 1], [-217, -203, 7, 12, 1], [-121, -216, 8, 12, 1], [-32, -161, 9, 12, 1],
      [17, -130, 11, 12, 1], [84, -161, 14, 12, 1], [179, -152, 16, 12, 1], [207, -67, 15, 12, 1], [182, 13, 12, 12, 1],
      [184, 83, 9, 12, 1], [169, 158, 7, 12, 1], [105, 189, 6, 12, 1]
    ],
    gaps: [[8,0.45,0.72]],
    ramps: [[8,0.17,2],[14,0.5,1],[3,0.5,1]],
    pads: [[0,0.6],[2,0.4],[13,0.5]]
  },
  lagon: {
    name: 'Lagon Corail', theme: 'beach', solid: true,
    pts: [
      [-168, -69, 0, 11, 1], [-159, -157, 0, 11, 1], [-105, -226, 2, 11, 0], [-23, -204, 2, 11, 1], [33, -173, 1, 11, 1],
      [99, -184, 1, 11, 1], [160, -150, 2, 11, 1], [168, -71, 5, 11, 1], [166, -2, 8, 11, 1], [182, 75, 9, 11, 1],
      [171, 169, 8, 11, 1], [111, 238, 6, 11, 1], [27, 234, 6, 11, 1], [-32, 165, 7, 11, 1], [-68, 126, 7, 11, 1],
      [-144, 135, 6, 11, 1], [-216, 91, 3, 11, 0], [-202, 2, 0, 11, 1]
    ],
    gaps: [[8,0.45,0.72]],
    ramps: [[8,0.17,2],[17,0.5,1],[0,0.5,1]],
    pads: [[0,0.6],[3,0.4],[4,0.5]]
  },
  glacier: {
    name: 'Glacier Bleu', theme: 'snow', solid: true,
    pts: [
      [-10, 173, 14, 11, 1], [-90, 206, 16, 11, 1], [-183, 200, 19, 11, 1], [-201, 114, 23, 11, 1], [-171, 36, 26, 11, 1],
      [-201, -25, 25, 11, 1], [-223, -115, 21, 11, 1], [-149, -171, 16, 11, 0], [-50, -152, 13, 11, 1], [7, -125, 10, 11, 1],
      [61, -140, 8, 11, 1], [158, -172, 5, 11, 1], [267, -152, 1, 11, 1], [283, -59, 0, 11, 1], [202, 25, 0, 11, 1],
      [138, 71, 3, 11, 0], [108, 125, 8, 11, 1], [53, 161, 11, 11, 1]
    ],
    gaps: [[10,0.45,0.72]],
    ramps: [[10,0.17,2],[17,0.5,1],[14,0.5,1]],
    pads: [[0,0.6],[0,0.4],[16,0.5]]
  },
  ville: {
    name: 'Ville Néon', theme: 'night', solid: true,
    pts: [
      [80, 198, 0, 12, 1], [25, 199, 0, 12, 1], [-29, 173, 0, 12, 1], [-73, 128, 0, 12, 1], [-141, 101, 0, 12, 0],
      [-227, 35, 0, 12, 1], [-234, -67, 0, 12, 1], [-166, -121, 0, 12, 1], [-116, -154, 0, 12, 1], [-88, -216, 0, 12, 0],
      [-32, -260, 0, 12, 1], [39, -232, 0, 12, 1], [84, -147, 0, 12, 1], [98, -70, 0, 12, 1], [145, -22, 0, 12, 1],
      [230, 66, 0, 12, 1], [244, 178, 0, 12, 1], [161, 213, 0, 12, 1]
    ],
    gaps: [[12,0.45,0.72]],
    ramps: [[12,0.17,2],[7,0.5,1],[3,0.5,1]],
    pads: [[0,0.6],[8,0.4],[6,0.5]]
  },
  metropole: {
    name: 'Métropole Turbo', theme: 'night', solid: true, look: 'rain',
    pts: [
      [30, 181, 11, 11, 1], [-46, 237, 13, 11, 1], [-149, 250, 12, 11, 1], [-192, 161, 10, 11, 1], [-157, 60, 10, 11, 1],
      [-133, 4, 10, 11, 0], [-153, -50, 10, 11, 1], [-165, -131, 8, 11, 1], [-120, -203, 5, 11, 1], [-35, -211, 1, 11, 1],
      [37, -189, 0, 11, 1], [114, -191, 0, 11, 1], [198, -166, 2, 11, 1], [206, -79, 2, 11, 0], [161, -5, 2, 11, 1],
      [158, 51, 2, 11, 1], [153, 122, 4, 11, 1], [94, 160, 7, 11, 1]
    ],
    gaps: [[10,0.45,0.72]],
    ramps: [[10,0.17,2],[14,0.5,1],[4,0.5,1]],
    pads: [[0,0.6],[3,0.4],[6,0.5]]
  },
  chateau: {
    name: 'Château des Nuages', theme: 'sky',
    pts: [
      [136, 78, 7, 10, 1], [66, 101, 4, 10, 1], [23, 161, 1, 10, 1], [-46, 213, 0, 10, 1], [-103, 189, 0, 10, 1],
      [-152, 161, 2, 10, 1], [-238, 147, 6, 10, 1], [-271, 74, 10, 10, 1], [-200, -17, 11, 10, 1], [-134, -77, 13, 10, 1],
      [-96, -149, 16, 10, 1], [-28, -196, 19, 10, 0], [36, -169, 22, 10, 1], [79, -145, 21, 10, 0], [152, -161, 18, 10, 1],
      [245, -152, 14, 10, 1], [290, -79, 10, 10, 1], [241, 21, 9, 10, 1]
    ],
    gaps: [[8,0.45,0.72]],
    ramps: [[8,0.17,2],[17,0.5,1],[0,0.5,1]],
    pads: [[0,0.6],[12,0.4],[1,0.5]]
  },
  fournaise: {
    name: 'Fournaise', theme: 'lava',
    pts: [
      [194, -109, 13, 10, 1], [225, -42, 12, 10, 1], [222, 45, 9, 10, 0], [146, 107, 4, 10, 1], [75, 135, 0, 10, 1],
      [24, 197, 0, 10, 1], [-50, 242, 0, 10, 1], [-103, 192, 2, 10, 1], [-117, 121, 4, 10, 1], [-158, 89, 5, 10, 1],
      [-227, 43, 6, 10, 1], [-252, -51, 9, 10, 1], [-192, -140, 14, 10, 1], [-87, -157, 18, 10, 1], [-16, -131, 19, 10, 1],
      [33, -158, 18, 10, 0], [111, -206, 16, 10, 1], [172, -178, 14, 10, 1]
    ],
    gaps: [[9,0.45,0.72]],
    ramps: [[9,0.17,2],[0,0.5,1],[3,0.5,1]],
    pads: [[0,0.6],[4,0.4],[17,0.5]]
  },
  crepuscule: {
    name: 'Route du Crépuscule', theme: 'sky', look: 'dusk',
    pts: [
      [-70, -163, 10, 10, 1], [-9, -211, 10, 10, 1], [86, -254, 9, 10, 1], [166, -204, 7, 10, 1], [163, -98, 3, 10, 1],
      [137, -29, 0, 10, 1], [158, 20, 0, 10, 1], [191, 95, 0, 10, 1], [174, 182, 3, 10, 1], [93, 217, 4, 10, 1],
      [7, 177, 4, 10, 1], [-50, 149, 5, 10, 0], [-136, 168, 7, 10, 1], [-227, 137, 11, 10, 1], [-225, 47, 15, 10, 0],
      [-175, -22, 16, 10, 1], [-156, -78, 14, 10, 1], [-126, -132, 11, 10, 1]
    ],
    gaps: [[6,0.45,0.72]],
    ramps: [[6,0.17,2],[15,0.5,1],[10,0.5,1]],
    pads: [[0,0.6],[16,0.4],[9,0.5]]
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
  // Virages relevés : pente latérale (m de hauteur par m de largeur, + = monte vers la gauche).
  // Le côté extérieur du virage est surélevé (jusqu'à ~9°), lissé sur ~30 m, nul au départ.
  T.bk = F();
  const raw = F(), oh = Math.max(2, Math.round(18 / step));
  for (let k = 0; k < N; k++) { const d = wrapAngle(T.ang[(k + oh) % N] - T.ang[(k - oh + N) % N]); raw[k] = -Math.max(-0.16, Math.min(0.16, d * 0.32)); }
  const sw = Math.max(2, Math.round(15 / step));
  for (let k = 0; k < N; k++) { let s = 0; for (let o = -sw; o <= sw; o++) s += raw[(k + o + N) % N]; T.bk[k] = s / (2 * sw + 1); }
  for (let o = -12; o <= 12; o++) T.bk[(o + N) % N] *= Math.abs(o) / 12; // grille de départ à plat
  // Rangées de boîtes à objets
  for (const fr of [0.12, 0.42, 0.7]) {
    let i = Math.round(fr * N) % N, g = 0;
    while ((T.gap[i] || T.ramp[i] || T.pad[i] || T.gap[(i + 6) % N] || T.ramp[(i + 6) % N]) && g++ < N) i = (i + 1) % N;
    for (const l of [-0.6, -0.2, 0.2, 0.6]) {
      const lat = l * T.w[i];
      T.boxes.push({ x: T.x[i] + T.nx[i] * lat, z: T.z[i] + T.nz[i] * lat, y: T.y[i] + lat * T.bk[i] });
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
      T.coins.push({ x: T.x[k] + T.nx[k] * lat, z: T.z[k] + T.nz[k] * lat, y: T.y[k] + lat * T.bk[k] });
    }
  }
  T.solid = !!def.solid;
  // Raccourcis (circuits au sol) : deux portions proches et à la même hauteur reliées par une piste en terre.
  // Les murs sont ouverts aux deux bouts ; sur la piste, pas de ralentissement hors route.
  T.cuts = [];
  if (T.solid && !def.noCuts) {
    const used = new Uint8Array(N), lo = Math.round(N * 0.07), hi = Math.round(N * 0.93), stp = 3;
    const cand = [];
    for (let a = lo; a < hi; a += stp) for (let b = a + Math.round(70 / step); b < Math.min(hi, a + Math.round(N * 0.4)); b += stp) {
      const dc = Math.hypot(T.x[a] - T.x[b], T.z[a] - T.z[b]), gapW = dc - T.w[a] - T.w[b];
      if (gapW < 6 || gapW > 38 || Math.abs(T.y[a] - T.y[b]) > 1.2) continue;
      let bad = false; for (let k = a - 12; k <= b + 12 && !bad; k++) { const kk = (k + N) % N; if ((k < a + 8 || k > b - 8) && (T.gap[kk] || T.ramp[kk])) bad = true; } if (bad) continue;
      for (let k = a; k <= b; k++) if (T.gap[k]) { bad = true; break; } if (bad) continue;
      const save = (b - a) * step - dc; if (save < 60) continue;
      cand.push([save, a, b]);
    }
    cand.sort((p, q) => q[0] - p[0]);
    for (const [save, a, b] of cand) {
      if (T.cuts.length >= 2) break;
      if (used[a] || used[b]) continue;
      // bords de route qui se font face, et chemin dégagé des autres portions de route
      const ux = (T.x[b] - T.x[a]) / Math.hypot(T.x[b] - T.x[a], T.z[b] - T.z[a]), uz = (T.z[b] - T.z[a]) / Math.hypot(T.x[b] - T.x[a], T.z[b] - T.z[a]);
      const ax = T.x[a] + ux * T.w[a], az = T.z[a] + uz * T.w[a], bx = T.x[b] - ux * T.w[b], bz = T.z[b] - uz * T.w[b];
      let clear = true;
      for (let s = 0.15; s <= 0.85 && clear; s += 0.05) { const px = ax + (bx - ax) * s, pz = az + (bz - az) * s;
        for (let k = 0; k < N; k += 2) { if (Math.abs(k - a) < 14 || Math.abs(k - b) < 14) continue; if (Math.hypot(T.x[k] - px, T.z[k] - pz) < T.w[k] + 7) { clear = false; break; } } }
      if (!clear) continue;
      T.cuts.push({ a, b, ax, az, bx, bz, ay: T.y[a], by: T.y[b], w: 5, save: Math.round(save) });
      for (let k = -40; k <= 40; k++) { used[Math.max(0, Math.min(N - 1, a + k))] = 1; used[Math.max(0, Math.min(N - 1, b + k))] = 1; }
      for (let k = -4; k <= 4; k++) { T.wall[(a + k + N) % N] = 0; T.wall[(b + k + N) % N] = 0; }
    }
  }
  T.center = def.center || null;
  T.look = def.look || '';
  T.traffic = def.traffic || [];
  T.trafficFrom = def.trafficFrom || 0; T.trafficLen = def.trafficLen || 1;
  _trackCache[key] = T;
  return T;
}

// Recherche locale du point de piste le plus proche (fenêtre autour de l'indice précédent)
// Distance d'un point au raccourci le plus proche (Infinity s'il n'y en a pas)
function cutDist(T, x, z) {
  let best = Infinity;
  for (const c of T.cuts || []) { const dx = c.bx - c.ax, dz = c.bz - c.az, L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - c.ax) * dx + (z - c.az) * dz) / L2));
    best = Math.min(best, Math.hypot(x - c.ax - dx * t, z - c.az - dz * t) - c.w); }
  return best;
}
// Hauteur de la route à l'indice i, décalée de lat mètres (tient compte du dévers)
function yAt(T, i, lat) { return T.y[i] + lat * T.bk[i]; }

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
  out.y = T.y[i] + (T.y[j] - T.y[i]) * a + lat * (T.bk[i] + (T.bk[j] - T.bk[i]) * a);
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
