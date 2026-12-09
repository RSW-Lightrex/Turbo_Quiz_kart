'use strict';
// =================== Plugin « Sculpt » : modélisation façon pâte à modeler ===================
// Au lieu d'empiler des sphères et des cylindres, chaque forme devient un « champ de distance »
// (SDF). Les formes sont FONDUES entre elles (union douce) : le museau se fond dans la tête,
// les oreilles dans le crâne, les bras dans le torse… Le volume obtenu est ensuite converti en
// maillage lisse (algorithme « surface nets ») avec des normales calculées à partir du champ.
//
// Utilisation :
//   const geo = Sculpt.mesh(parts, { cell: 0.03, blend: 0.06 });
//   parts = [[géométrieDeBase, matrice4, couleurHex], ...]  (formes reconnues : sphère, capsule,
//   cône, cylindre, tore, boîte arrondie, roue). Renvoie une BufferGeometry (position, normal, color).

const Sculpt = (() => {
  // ---------- Champs de distance des formes unitaires (repère local) ----------
  const len2 = (x, y) => Math.sqrt(x * x + y * y);
  const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
  const SDF = {
    sphere: (x, y, z) => len3(x, y, z) - 1,
    capsule: (x, y, z) => { const cy = y < -0.5 ? -0.5 : y > 0.5 ? 0.5 : y; return len3(x, y - cy, z) - 0.5; },
    cyl: (x, y, z) => { const dx = len2(x, z) - 1, dy = Math.abs(y) - 0.5; return Math.min(Math.max(dx, dy), 0) + len2(Math.max(dx, 0), Math.max(dy, 0)); },
    tire: (x, y, z) => { const dx = len2(y, z) - 1, dy = Math.abs(x) - 0.5; return Math.min(Math.max(dx, dy), 0) + len2(Math.max(dx, 0), Math.max(dy, 0)); },
    torus: (x, y, z) => len2(len2(x, y) - 1, z) - 0.25,
    rbox: (x, y, z) => {
      const qx = Math.abs(x) - 0.25, qy = Math.abs(y) - 0.25, qz = Math.abs(z) - 0.25;
      return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.25;
    },
    // Cône (rayon 1 en bas à y = -0.5, pointe à y = +0.5) — formule « capped cone » d'Inigo Quilez
    cone: (x, y, z) => {
      const qx = len2(x, z), qy = y, h = 0.5, r1 = 1, r2 = 0;
      const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - h;
      const k2x = r2 - r1, k2y = 2 * h, t = Math.max(0, Math.min(1, ((r2 - qx) * k2x + (h - qy) * k2y) / (k2x * k2x + k2y * k2y)));
      const cbx = qx - r2 + k2x * t, cby = qy - h + k2y * t;
      const s = (cbx < 0 && cay < 0) ? -1 : 1;
      return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
    }
  };
  // Rayon englobant de chaque forme unitaire
  const BOUND = { sphere: 1, capsule: 1, cyl: 1.12, tire: 1.12, torus: 1.25, rbox: 0.87, cone: 1.12 };
  const kinds = new Map(); // géométrie → nom de forme
  function register(geoSet) { for (const k in geoSet) if (SDF[k]) kinds.set(geoSet[k], k); }
  const canSculpt = geo => kinds.has(geo);

  // ---------- Préparation des formes ----------
  const inv = new THREE.Matrix4(), cen = new THREE.Vector3(), sc = new THREE.Vector3(), q = new THREE.Quaternion();
  function prep(parts, blend) {
    return parts.map(([geo, m, col]) => {
      m.decompose(cen, q, sc);
      const smin = Math.min(Math.abs(sc.x), Math.abs(sc.y), Math.abs(sc.z)), smax = Math.max(Math.abs(sc.x), Math.abs(sc.y), Math.abs(sc.z));
      const e = inv.copy(m).invert().elements;
      return { f: SDF[kinds.get(geo)], e: e.slice(), s: smin, cx: cen.x, cy: cen.y, cz: cen.z, r: BOUND[kinds.get(geo)] * smax,
        k: smin < 0.09 ? blend * 0.35 : blend, col: new THREE.Color(col || 0xffffff) };
    });
  }
  // Distance d'une forme au point (approximation : distance locale × plus petite échelle)
  function dist(P, x, y, z) {
    const e = P.e, lx = e[0] * x + e[4] * y + e[8] * z + e[12], ly = e[1] * x + e[5] * y + e[9] * z + e[13], lz = e[2] * x + e[6] * y + e[10] * z + e[14];
    return P.f(lx, ly, lz) * P.s;
  }
  // Union douce (polynôme) : rayon de fusion k
  function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function field(PS, x, y, z) {
    let d = 1e9;
    for (let i = 0; i < PS.length; i++) {
      const P = PS[i], dx = x - P.cx, dy = y - P.cy, dz = z - P.cz;
      // on saute les formes trop loin pour influencer le résultat
      const lb = Math.sqrt(dx * dx + dy * dy + dz * dz) - P.r;
      if (lb > d + P.k) continue;
      d = d === 1e9 ? dist(P, x, y, z) : smin(d, dist(P, x, y, z), P.k);
    }
    return d;
  }
  // Couleur au point : forme la plus proche, avec un léger fondu aux frontières
  const tmpC = new THREE.Color();
  function colorAt(PS, x, y, z, out) {
    let best = 1e9;
    const ds = PS.map(P => { const d = dist(P, x, y, z); if (d < best) best = d; return d; });
    let w = 0; out.setRGB(0, 0, 0);
    for (let i = 0; i < PS.length; i++) {
      const wi = Math.exp(-(ds[i] - best) / 0.006);
      if (wi < 1e-3) continue;
      out.r += PS[i].col.r * wi; out.g += PS[i].col.g * wi; out.b += PS[i].col.b * wi; w += wi;
    }
    out.r /= w; out.g /= w; out.b /= w;
    return out;
  }

  // ---------- Maillage : « surface nets » ----------
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  function mesh(parts, opts) {
    opts = opts || {};
    const h = opts.cell || 0.03, PS = prep(parts, opts.blend || 0.06);
    if (!PS.length) return null;
    // Boîte englobante
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (const P of PS) { x0 = Math.min(x0, P.cx - P.r); y0 = Math.min(y0, P.cy - P.r); z0 = Math.min(z0, P.cz - P.r); x1 = Math.max(x1, P.cx + P.r); y1 = Math.max(y1, P.cy + P.r); z1 = Math.max(z1, P.cz + P.r); }
    x0 -= 2 * h; y0 -= 2 * h; z0 -= 2 * h;
    const nx = Math.ceil((x1 - x0) / h) + 3, ny = Math.ceil((y1 - y0) / h) + 3, nz = Math.ceil((z1 - z0) / h) + 3;
    const F = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[I(i, j, k)] = field(PS, x0 + i * h, y0 + j * h, z0 + k * h);
    // Un sommet par cellule traversée par la surface (moyenne des croisements d'arêtes)
    const V = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), C = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
    const pos = [], g = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { const v = F[I(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]; g[c] = v; if (v < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of EDGES) {
        const va = g[a], vb = g[b];
        if ((va < 0) === (vb < 0)) continue;
        const t = va / (va - vb);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
      }
      V[C(i, j, k)] = pos.length / 3;
      pos.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
    }
    // Normales (gradient du champ) + recalage du sommet sur la surface + couleurs
    const nv = pos.length / 3, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), COL = new Float32Array(nv * 3), e = h * 0.5;
    for (let v = 0; v < nv; v++) {
      let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      for (let it = 0; it < 2; it++) {
        const gx = field(PS, x + e, y, z) - field(PS, x - e, y, z), gy = field(PS, x, y + e, z) - field(PS, x, y - e, z), gz = field(PS, x, y, z + e) - field(PS, x, y, z - e);
        const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1, d = field(PS, x, y, z);
        const step = Math.max(-h, Math.min(h, d));
        x -= gx / gl * step; y -= gy / gl * step; z -= gz / gl * step;
        if (it === 1) { N[v * 3] = gx / gl; N[v * 3 + 1] = gy / gl; N[v * 3 + 2] = gz / gl; }
      }
      P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
      colorAt(PS, x, y, z, tmpC); COL[v * 3] = tmpC.r; COL[v * 3 + 1] = tmpC.g; COL[v * 3 + 2] = tmpC.b;
    }
    // Faces : un quadrilatère par arête de grille qui traverse la surface
    const idx = [];
    const tri = (a, b, c) => {
      // orientation : la normale de la face doit suivre la normale du champ
      const ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2];
      const bx = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2];
      const fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
      const dot = fx * (N[a * 3] + N[b * 3] + N[c * 3]) + fy * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + fz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
      if (dot >= 0) idx.push(a, b, c); else idx.push(a, c, b);
    };
    const quad = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; tri(a, b, c); tri(a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const f0 = F[I(i, j, k)] < 0;
      if (i < nx - 1 && f0 !== (F[I(i + 1, j, k)] < 0)) quad(V[C(i, j - 1, k - 1)], V[C(i, j, k - 1)], V[C(i, j, k)], V[C(i, j - 1, k)]);
      if (j < ny - 1 && f0 !== (F[I(i, j + 1, k)] < 0)) quad(V[C(i - 1, j, k - 1)], V[C(i, j, k - 1)], V[C(i, j, k)], V[C(i - 1, j, k)]);
      if (k < nz - 1 && f0 !== (F[I(i, j, k + 1)] < 0)) quad(V[C(i - 1, j - 1, k)], V[C(i, j - 1, k)], V[C(i, j, k)], V[C(i - 1, j, k)]);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    out.setAttribute('color', new THREE.BufferAttribute(COL, 3));
    out.setIndex(nv > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
    out.computeBoundingSphere();
    return out;
  }

  // Concatène plusieurs géométries (position / normal / color / index) en une seule
  function combine(list) {
    list = list.filter(Boolean);
    if (list.length === 1) return list[0];
    let n = 0, ni = 0;
    for (const g of list) { n += g.attributes.position.count; ni += g.index.count; }
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), X = new Uint32Array(ni);
    let o = 0, oi = 0;
    for (const g of list) {
      P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3);
      const ix = g.index.array; for (let i = 0; i < ix.length; i++) X[oi++] = ix[i] + o;
      o += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    out.setAttribute('color', new THREE.BufferAttribute(C, 3));
    out.setIndex(new THREE.BufferAttribute(X, 1));
    out.computeBoundingSphere();
    return out;
  }

  return { mesh, combine, register, canSculpt, SDF };
})();
