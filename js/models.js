'use strict';
// =================== Modèles 3D : personnages, karts, roues, planeurs, aperçu de sélection ===================
// Formes simples FUSIONNÉES en quelques maillages par pilote (couleurs par sommet) avec des matériaux
// « physiques » (peinture laquée, chrome, caoutchouc, peau) éclairés par le ciel du circuit.
// Deux niveaux de détail : formes lisses de près, formes légères au loin.

// Petite carte de reflets de secours (qualité « Bas » / avant la génération du ciel)
const ENV = (() => {
  const face = (top, bot) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; };
  const side = face('#eaf4ff', '#4b5563');
  const t = new THREE.CubeTexture([side, side, face("#ffffff", "#ffffff"), face("#2b2f3a", "#2b2f3a"), side, side]);
  t.encoding = THREE.sRGBEncoding; t.needsUpdate = true;
  return t;
})();

// Éclairage par le ciel : on « photographie » un ciel en dégradé (avec soleil) et on le convertit
// en carte d'environnement préfiltrée (PMREM) → reflets et lumière ambiante réalistes.
let _pmrem = null;
function makeSkyEnv(top, hor, bot, sunCol, ground) {
  if (!_pmrem) _pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene(), U = {
    top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(hor) }, bot: { value: new THREE.Color(ground || bot) },
    sunCol: { value: new THREE.Color(sunCol) }, sunDir: { value: new THREE.Vector3(0.45, 0.55, 0.3).normalize() } };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, hor, bot, sunCol; uniform vec3 sunDir; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor, bot, pow(-h, 0.3));
      float d = max(dot(vP, sunDir), 0.0); c += sunCol * (pow(d, 300.0) * 12.0 + pow(d, 8.0) * 0.5);
      gl_FragColor = vec4(c, 1.0); }`
  })));
  const rt = _pmrem.fromScene(s, 0.02);
  s.children[0].geometry.dispose(); s.children[0].material.dispose();
  return rt;
}

const MM = HQ ? {
  // peau, fourrure, tissu : velours doux (sheen) pour un rendu lisse « jouet »
  toon: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, sheen: 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xfff4ea) }),
  paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06 }), // peinture laquée
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),                // caoutchouc
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 1 })                 // chrome
} : {
  toon: new THREE.MeshLambertMaterial({ vertexColors: true }),
  paint: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x666666, envMap: ENV, combine: THREE.MixOperation, reflectivity: 0.22 }),
  matte: new THREE.MeshLambertMaterial({ vertexColors: true }),
  metal: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 140, specular: 0xffffff, envMap: ENV, combine: THREE.MixOperation, reflectivity: 0.5 })
};
// Liseré de lumière sur les contours (rim light) : les volumes paraissent ronds et lisses, comme des jouets laqués
for (const [k, rim] of [['toon', 0.42], ['paint', 0.3], ['matte', 0.18], ['metal', 0.12]]) {
  MM[k].onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <output_fragment>',
      `{ float rimF = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
         outgoingLight += vec3(1.0, 0.96, 0.9) * pow(rimF, 2.6) * ${rim.toFixed(2)}; }
       #include <output_fragment>`);
  };
  MM[k].customProgramCacheKey = () => 'rim-' + k;
}

// Boîte aux coins arrondis (les normales suivent l'arrondi = reflets doux)
function roundedBox(r, seg) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg), p = g.attributes.position, n = g.attributes.normal;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), lim = 0.5 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-lim, Math.min(lim, v.x)), Math.max(-lim, Math.min(lim, v.y)), Math.max(-lim, Math.min(lim, v.z)));
    d.subVectors(v, c);
    if (d.lengthSq() > 1e-8) { d.normalize(); p.setXYZ(i, c.x + d.x * r, c.y + d.y * r, c.z + d.z * r); n.setXYZ(i, d.x, d.y, d.z); }
  }
  return g;
}
const makeGP = hi => ({
  sphere: new THREE.SphereGeometry(1, hi ? 22 : 12, hi ? 15 : 8),
  cone: new THREE.ConeGeometry(1, 1, hi ? 18 : 9),
  cyl: new THREE.CylinderGeometry(1, 1, 1, hi ? 18 : 9),
  capsule: new THREE.CapsuleGeometry(0.5, 1, hi ? 4 : 2, hi ? 14 : 8),
  torus: new THREE.TorusGeometry(1, 0.25, hi ? 8 : 5, hi ? 22 : 12),
  arc: new THREE.TorusGeometry(1, 0.22, hi ? 8 : 4, hi ? 16 : 6, Math.PI),
  rbox: roundedBox(0.25, hi ? 4 : 2),
  tire: new THREE.CylinderGeometry(1, 1, 1, hi ? 22 : 12).rotateZ(Math.PI / 2)
});
const GP_HI = makeGP(true), GP_LO = makeGP(false);
Sculpt.register(GP_HI); Sculpt.register(GP_LO);
const GP = Object.assign({}, GP_HI); // jeu de formes « courant » utilisé par les constructeurs
let CUR_HI = true;
function withDetail(hi, fn) { Object.assign(GP, hi ? GP_HI : GP_LO); CUR_HI = hi; try { return fn(); } finally { Object.assign(GP, GP_HI); CUR_HI = true; } }

// Assemble des pièces colorées, puis fusionne (une géométrie par matière)
const _mo = new THREE.Object3D();
const HEAD_C = new THREE.Vector3(0, 1.62, -0.12), NECK = new THREE.Vector3(0, 1.3, -0.15);
class ModelBuilder {
  constructor() { this.parts = { toon: [], paint: [], matte: [], metal: [] }; this.forceBody = false; this.sculptToon = true; this.sculptPaint = false; this.blend = 0.06; }
  add(list, geo, col, x, y, z, sx, sy, sz, rx, ry, rz) {
    _mo.position.set(x, y, z); _mo.rotation.set(rx || 0, ry || 0, rz || 0); _mo.scale.set(sx, sy, sz); _mo.updateMatrix();
    // Les pièces proches de la tête iront dans la tête (animée séparément)
    const head = !this.forceBody && y > 1.3 && _mo.position.distanceTo(HEAD_C) < 0.72;
    // Formes « sculptées » : fondues entre elles par le plugin Sculpt (peau/fourrure, coque de kart)
    const sculpt = Sculpt.canSculpt(geo) && ((list === "toon" && this.sculptToon) || (list === "paint" && this.sculptPaint));
    this.parts[list].push([geo, _mo.matrix.clone(), col, head, sculpt]);
    return this;
  }
  // Pièce + son symétrique (côté gauche/droit)
  sym(list, geo, col, x, y, z, sx, sy, sz, rx, ry, rz) {
    this.add(list, geo, col, x, y, z, sx, sy, sz, rx, ry, rz);
    return this.add(list, geo, col, -x, y, z, sx, sy, sz, rx, -(ry || 0), -(rz || 0));
  }
  t(...a) { return this.add('toon', ...a); }
  ts(...a) { return this.sym('toon', ...a); }
  // Grands yeux expressifs : blanc, iris coloré, pupille, deux reflets brillants
  eye(x, y, z, s, iris) {
    this.sym('paint', GP.sphere, 0xffffff, x, y, z, s, s * 1.25, s * 0.75);
    this.sym('paint', GP.sphere, iris || 0x6b3e1f, x, y + s * 0.05, z + s * 0.42, s * 0.64, s * 0.8, s * 0.42);
    this.sym('paint', GP.sphere, 0x0b0b0f, x, y + s * 0.05, z + s * 0.58, s * 0.34, s * 0.44, s * 0.3);
    this.sym('paint', GP.sphere, 0xffffff, x + s * 0.18, y + s * 0.36, z + s * 0.72, s * 0.17, s * 0.17, s * 0.1);
    return this.sym('paint', GP.sphere, 0xffffff, x - s * 0.12, y - s * 0.2, z + s * 0.7, s * 0.08, s * 0.08, s * 0.06);
  }
  smile(y, z, w, col) { return this.add('toon', GP.arc, col || 0x3a1414, 0, y, z, w, w * 0.8, w * 0.5, 0, 0, Math.PI); }
  geoFor(list, keep) {
    const ps = this.parts[list].filter(keep);
    if (!ps.length) return null;
    const sc = ps.filter(p => p[4]), rest = ps.filter(p => !p[4]);
    return Sculpt.combine([sc.length ? Sculpt.mesh(sc, { cell: CUR_HI ? (this.cellHi || 0.028) : (this.cellLo || 0.06), blend: this.blend }) : null, rest.length ? mergeParts(rest, 0) : null]);
  }
  build() {
    const out = [];
    for (const k of ["toon", "paint", "matte", "metal"]) { const g = this.geoFor(k, () => true); if (g) out.push([g, MM[k]]); }
    return out;
  }
  // Sépare corps et tête (tête recentrée sur le cou pour pouvoir la tourner)
  buildSplit() {
    const body = [], head = [];
    for (const k of ["toon", "paint", "matte", "metal"]) {
      const b = this.geoFor(k, p => !p[3]), h = this.geoFor(k, p => p[3]);
      if (b) body.push([b, MM[k]]);
      if (h) { h.translate(-NECK.x, -NECK.y, -NECK.z); head.push([h, MM[k]]); }
    }
    return { body, head };
  }
}
function mergeParts(list, offset) {
  let n = 0, ni = 0;
  for (const [g] of list) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = new Uint32Array(ni);
  const v = new THREE.Vector3(), w = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color();
  let o = 0, oi = 0;
  for (const [g, m, hex] of list) {
    const p = g.attributes.position, nn = g.attributes.normal;
    // hex === null : on garde les couleurs propres de la géométrie (modèles venus de Blender)
    const own = hex === null && g.attributes.color ? g.attributes.color : null;
    nm.getNormalMatrix(m); c.setHex(hex || 0xffffff);
    for (let i = 0; i < p.count; i++) {
      w.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      if (offset) v.addScaledVector(w, offset);
      const j = (o + i) * 3;
      pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z; nor[j] = w.x; nor[j + 1] = w.y; nor[j + 2] = w.z;
      if (own) { col[j] = own.getX(i); col[j + 1] = own.getY(i); col[j + 2] = own.getZ(i); }
      else { col[j] = c.r; col[j + 1] = c.g; col[j + 2] = c.b; }
    }
    // Une matrice miroir (échelle négative) retourne les faces : on inverse l'ordre des sommets
    const flip = m.determinant() < 0, cnt = g.index ? g.index.count : p.count, at = k => g.index ? g.index.getX(k) : k;
    for (let i = 0; i < cnt; i += 3) {
      idx[oi++] = at(i) + o;
      idx[oi++] = at(flip ? i + 2 : i + 1) + o;
      idx[oi++] = at(flip ? i + 1 : i + 2) + o;
    }
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}


// ---------- Personnages (assis dans le kart, regardent vers +z) ----------
// Repères : corps (0, 1.0, -0.2) · tête (0, 1.62, -0.12) · mains sur le volant (±0.22, 1.0, 0.4)
function seated(b, body, belly, arm, hand) {
  b.t(GP.sphere, body, 0, 1.0, -0.2, 0.42, 0.42, 0.36);
  if (belly) b.t(GP.sphere, belly, 0, 0.98, -0.02, 0.3, 0.32, 0.2);
  b.ts(GP.capsule, arm, 0.29, 1.06, 0.12, 0.22, 0.26, 0.22, 1.35, -0.25, 0);
  b.ts(GP.sphere, hand, 0.22, 1.0, 0.4, 0.11, 0.11, 0.11);
}
const CHAR_BUILD = [
  b => { // Rox le Renard
    const O = 0xff7a2e, W = 0xfff3e6;
    seated(b, O, W, O, 0x3a2a20);
    b.t(GP.sphere, O, 0, 1.62, -0.12, 0.44, 0.4, 0.4);
    b.ts(GP.sphere, W, 0.17, 1.52, 0.12, 0.2, 0.15, 0.16);
    b.t(GP.sphere, W, 0, 1.54, 0.27, 0.17, 0.13, 0.25);
    b.t(GP.sphere, 0x1a1a1a, 0, 1.58, 0.5, 0.065, 0.055, 0.055);
    b.ts(GP.cone, O, 0.24, 2.02, -0.12, 0.17, 0.34, 0.1, 0, 0, -0.35);
    b.ts(GP.cone, 0x3a2a20, 0.235, 1.99, -0.07, 0.09, 0.2, 0.05, 0, 0, -0.35);
    b.eye(0.15, 1.7, 0.24, 0.095, 0x3f9a3a);
    b.smile(1.47, 0.48, 0.07);
    b.t(GP.capsule, O, 0, 1.08, -0.78, 0.36, 0.5, 0.36, -0.9);
    b.t(GP.sphere, W, 0, 1.33, -1.02, 0.17, 0.17, 0.17);
  },
  b => { // Pipa la Pingouine
    const K = 0x1f2937, W = 0xffffff;
    seated(b, K, W, K, K);
    b.t(GP.sphere, K, 0, 1.62, -0.12, 0.42, 0.42, 0.42);
    b.t(GP.sphere, W, 0, 1.58, 0.06, 0.34, 0.3, 0.27);
    b.t(GP.cone, 0xf59e0b, 0, 1.54, 0.42, 0.08, 0.22, 0.08, Math.PI / 2);
    b.eye(0.13, 1.67, 0.27, 0.085, 0x2563eb);
    b.t(GP.torus, 0xef4444, 0, 1.28, -0.16, 0.34, 0.34, 0.5, Math.PI / 2);
    b.t(GP.capsule, 0xef4444, 0.18, 1.12, 0.1, 0.12, 0.2, 0.1, 0.3, 0, 0.4);
    b.t(GP.sphere, 0x3b82f6, 0, 1.9, -0.13, 0.42, 0.24, 0.42);
    b.t(GP.sphere, W, 0, 2.13, -0.13, 0.11, 0.11, 0.11);
  },
  b => { // Zaza la Grenouille
    const G1 = 0x4ade80, G2 = 0x16a34a, P = 0xd9f99d;
    seated(b, G1, P, G1, G1);
    b.t(GP.sphere, G1, 0, 1.58, -0.1, 0.5, 0.34, 0.42);
    b.ts(GP.sphere, G1, 0.21, 1.84, 0.02, 0.16, 0.16, 0.16);
    b.eye(0.21, 1.88, 0.1, 0.11, 0x854d0e);
    b.t(GP.sphere, 0x14532d, 0, 1.47, 0.27, 0.26, 0.03, 0.12);
    b.ts(GP.sphere, 0xf9a8d4, 0.3, 1.53, 0.22, 0.07, 0.05, 0.04);
    b.ts(GP.sphere, G2, 0.25, 1.75, -0.32, 0.07, 0.05, 0.07);
    b.t(GP.sphere, G2, 0, 1.82, -0.38, 0.09, 0.06, 0.09);
    b.t(GP.cyl, 0xfacc15, 0, 1.95, -0.2, 0.17, 0.1, 0.17);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; b.t(GP.cone, 0xfacc15, Math.cos(a) * 0.14, 2.05, -0.2 + Math.sin(a) * 0.14, 0.05, 0.12, 0.05); }
  },
  b => { // Coco le Singe
    const B = 0x8b5a2b, F = 0xf1c27d;
    seated(b, B, F, B, F);
    b.t(GP.sphere, B, 0, 1.62, -0.12, 0.42, 0.42, 0.42);
    b.t(GP.sphere, F, 0, 1.58, 0.15, 0.3, 0.28, 0.2);
    b.t(GP.sphere, F, 0, 1.49, 0.29, 0.2, 0.14, 0.15);
    b.ts(GP.sphere, B, 0.42, 1.65, -0.1, 0.14, 0.16, 0.07);
    b.ts(GP.sphere, F, 0.43, 1.65, -0.06, 0.09, 0.1, 0.04);
    b.eye(0.12, 1.68, 0.29, 0.08);
    b.smile(1.45, 0.43, 0.08);
    b.t(GP.sphere, 0xdc2626, 0, 1.88, -0.12, 0.43, 0.2, 0.43);
    b.t(GP.rbox, 0xdc2626, 0, 1.85, -0.52, 0.3, 0.05, 0.28);
    b.t(GP.torus, B, 0, 1.3, -0.82, 0.22, 0.22, 0.4, 0, Math.PI / 2);
  },
  b => { // Bolt le Robot
    const S = 0x94a3b8, D = 0x334155;
    b.t(GP.rbox, S, 0, 1.0, -0.2, 0.75, 0.7, 0.6);
    b.t(GP.rbox, D, 0, 1.05, 0.1, 0.42, 0.3, 0.06);
    b.t(GP.sphere, 0xef4444, -0.1, 1.07, 0.14, 0.045, 0.045, 0.03).t(GP.sphere, 0x22c55e, 0.05, 1.07, 0.14, 0.045, 0.045, 0.03);
    b.ts(GP.capsule, S, 0.33, 1.06, 0.12, 0.2, 0.26, 0.2, 1.35, -0.25, 0);
    b.ts(GP.sphere, D, 0.22, 1.0, 0.4, 0.12, 0.12, 0.12);
    b.t(GP.rbox, S, 0, 1.65, -0.1, 0.72, 0.56, 0.6);
    b.add('paint', GP.rbox, 0x22d3ee, 0, 1.68, 0.2, 0.56, 0.17, 0.08);
    b.t(GP.cyl, D, 0, 2.04, -0.1, 0.03, 0.36, 0.03);
    b.t(GP.sphere, 0xef4444, 0, 2.25, -0.1, 0.08, 0.08, 0.08);
    b.ts(GP.cyl, D, 0.38, 1.65, -0.1, 0.1, 0.12, 0.1, 0, 0, Math.PI / 2);
  },
  b => { // Luna l'Astronaute
    const W = 0xf1f5f9, O = 0xf97316;
    seated(b, W, null, W, W);
    b.t(GP.rbox, 0x475569, 0, 1.08, 0.12, 0.26, 0.17, 0.06);
    b.ts(GP.torus, O, 0.27, 1.1, 0.05, 0.12, 0.12, 0.3, 1.35, -0.25, 0);
    b.t(GP.rbox, W, 0, 1.08, -0.56, 0.5, 0.55, 0.25);
    b.t(GP.sphere, W, 0, 1.64, -0.12, 0.47, 0.47, 0.47);
    b.add('paint', GP.sphere, 0xd4a017, 0, 1.64, 0.13, 0.35, 0.28, 0.26);
    b.t(GP.cyl, 0x94a3b8, 0.3, 2.0, -0.25, 0.025, 0.3, 0.025);
    b.t(GP.sphere, O, 0.3, 2.16, -0.25, 0.05, 0.05, 0.05);
  },
  b => { // Kenji le Panda
    const W = 0xf8fafc, K = 0x111827;
    seated(b, W, null, K, K);
    b.ts(GP.sphere, K, 0.25, 1.22, -0.2, 0.17, 0.14, 0.2);
    b.t(GP.sphere, W, 0, 1.62, -0.12, 0.45, 0.42, 0.42);
    b.ts(GP.sphere, K, 0.3, 1.98, -0.16, 0.14, 0.14, 0.1);
    b.ts(GP.sphere, K, 0.15, 1.66, 0.26, 0.11, 0.14, 0.07, 0, 0, -0.4);
    b.eye(0.15, 1.68, 0.3, 0.06, 0x3b2a1a);
    b.smile(1.49, 0.42, 0.055);
    b.t(GP.sphere, W, 0, 1.53, 0.31, 0.16, 0.12, 0.12);
    b.t(GP.sphere, K, 0, 1.57, 0.42, 0.05, 0.04, 0.04);
    b.t(GP.torus, 0xdc2626, 0, 1.8, -0.12, 0.43, 0.43, 0.35, Math.PI / 2 - 0.15);
    b.t(GP.capsule, 0xdc2626, 0.05, 1.7, -0.58, 0.07, 0.25, 0.05, -0.8, 0, 0.3);
  },
  b => { // Nova la Pilote
    const P = 0xec4899, S = 0xf2c29b;
    seated(b, P, 0xffffff, P, 0xffffff);
    b.add('paint', GP.sphere, P, 0, 1.66, -0.16, 0.48, 0.48, 0.46);
    b.add('paint', GP.sphere, 0xffffff, 0, 1.67, -0.16, 0.1, 0.49, 0.47);
    b.t(GP.sphere, S, 0, 1.58, 0.13, 0.32, 0.3, 0.22);
    b.eye(0.11, 1.63, 0.29, 0.07, 0x1d4ed8);
    b.smile(1.5, 0.33, 0.065, 0xbe123c);
    b.ts(GP.sphere, 0xfda4af, 0.19, 1.53, 0.27, 0.05, 0.03, 0.02);
    b.add('paint', GP.sphere, 0x111827, 0, 1.95, 0.1, 0.38, 0.12, 0.2, -0.3);
    b.t(GP.capsule, 0xea580c, 0, 1.55, -0.66, 0.22, 0.32, 0.22, -0.6);
    b.t(GP.torus, 0xfacc15, 0, 1.7, -0.56, 0.1, 0.1, 0.2, -0.6);
  },
  b => { // Ruby la Licorne
    const W = 0xfdf2f8, M1 = 0xf472b6, M2 = 0xa78bfa, M3 = 0x67e8f9;
    seated(b, W, null, W, 0xfbcfe8);
    b.t(GP.sphere, W, 0, 1.62, -0.14, 0.42, 0.42, 0.42);
    b.t(GP.sphere, 0xfbcfe8, 0, 1.52, 0.24, 0.25, 0.21, 0.26);
    b.ts(GP.sphere, 0x9d174d, 0.08, 1.55, 0.47, 0.03, 0.03, 0.02);
    b.eye(0.16, 1.7, 0.22, 0.09, 0x7c3aed);
    b.smile(1.45, 0.48, 0.065);
    b.t(GP.cone, 0xfacc15, 0, 2.08, 0.06, 0.07, 0.38, 0.07, 0.35);
    b.ts(GP.cone, W, 0.24, 2.0, -0.18, 0.08, 0.2, 0.06, 0, 0, -0.3);
    [[M1, 1.95, -0.32], [M2, 1.78, -0.5], [M3, 1.55, -0.55], [M1, 1.32, -0.5]].forEach(([c, y, z]) => b.t(GP.sphere, c, 0, y, z, 0.17, 0.17, 0.17));
    b.t(GP.sphere, M2, 0.08, 2.0, -0.05, 0.14, 0.12, 0.14);
  },
  b => { // Mamie Turbo
    const S = 0xf2c9a0, H = 0xd1d5db, C = 0xa855f7;
    seated(b, C, null, C, S);
    b.t(GP.sphere, S, 0, 1.62, -0.12, 0.42, 0.42, 0.42);
    b.t(GP.sphere, H, 0, 1.75, -0.2, 0.44, 0.32, 0.44);
    b.t(GP.sphere, H, 0, 2.07, -0.33, 0.18, 0.18, 0.18);
    b.t(GP.sphere, S, 0, 1.57, 0.38, 0.08, 0.08, 0.08);
    b.ts(GP.sphere, 0xfda4af, 0.22, 1.52, 0.28, 0.07, 0.05, 0.03);
    b.ts(GP.sphere, 0x111111, 0.14, 1.66, 0.36, 0.035, 0.04, 0.03);
    b.ts(GP.torus, 0x1f2937, 0.14, 1.66, 0.38, 0.1, 0.1, 0.25);
    b.t(GP.cyl, 0x1f2937, 0, 1.67, 0.39, 0.02, 0.08, 0.02, 0, 0, Math.PI / 2);
    b.t(GP.torus, 0xffffff, 0, 1.3, -0.14, 0.3, 0.3, 0.4, Math.PI / 2);
    b.t(GP.rbox, 0xfacc15, 0, 1.9, 0.08, 0.5, 0.1, 0.12);
  },
  b => { // Brutus le Taureau
    const B = 0x7c3f12, M = 0xe7c9a9;
    b.t(GP.sphere, B, 0, 1.0, -0.2, 0.5, 0.46, 0.4);
    b.t(GP.sphere, M, 0, 0.98, 0.0, 0.34, 0.32, 0.22);
    b.ts(GP.capsule, B, 0.33, 1.06, 0.12, 0.28, 0.28, 0.28, 1.35, -0.25, 0);
    b.ts(GP.sphere, 0x1f1307, 0.22, 1.0, 0.4, 0.13, 0.13, 0.13);
    b.t(GP.sphere, B, 0, 1.64, -0.12, 0.48, 0.44, 0.44);
    b.t(GP.sphere, M, 0, 1.5, 0.3, 0.3, 0.2, 0.2);
    b.ts(GP.sphere, 0x3b2410, 0.1, 1.5, 0.48, 0.04, 0.05, 0.03);
    b.t(GP.torus, 0xfacc15, 0, 1.4, 0.48, 0.08, 0.08, 0.3);
    b.ts(GP.cone, 0xfef3c7, 0.44, 1.92, -0.1, 0.1, 0.36, 0.1, 0, 0, -1.05);
    b.ts(GP.sphere, B, 0.47, 1.66, -0.12, 0.15, 0.08, 0.1);
    b.eye(0.17, 1.74, 0.27, 0.075, 0x7f1d1d);
    b.ts(GP.rbox, 0x1f1307, 0.17, 1.86, 0.31, 0.16, 0.04, 0.04, 0, 0, 0.35);
  },
  b => { // Gédéon le Dragon
    const G1 = 0x22c55e, G2 = 0x15803d, Y = 0xfde68a, P = 0x7c3aed;
    seated(b, G1, Y, G1, G1);
    b.t(GP.sphere, G1, 0, 1.62, -0.14, 0.44, 0.4, 0.44);
    b.t(GP.sphere, G1, 0, 1.52, 0.27, 0.3, 0.22, 0.3);
    b.ts(GP.sphere, G2, 0.1, 1.58, 0.55, 0.04, 0.04, 0.03);
    b.ts(GP.cone, 0xfef08a, 0.18, 2.02, -0.26, 0.07, 0.32, 0.07, -0.5);
    b.eye(0.17, 1.72, 0.2, 0.1, 0xd97706);
    b.smile(1.45, 0.55, 0.11);
    [[1.95, -0.48], [1.62, -0.6], [1.28, -0.62]].forEach(([y, z]) => b.t(GP.cone, G2, 0, y, z, 0.08, 0.22, 0.08, -1.2));
    b.forceBody = true; // ailes et queue restent sur le corps
    b.ts(GP.cone, P, 0.52, 1.4, -0.55, 0.38, 0.65, 0.05, 0, 0.4, -1.0);
    b.t(GP.capsule, G1, 0, 0.88, -0.92, 0.3, 0.5, 0.3, -1.2);
    b.forceBody = false;
  }
];
const _charCache = {};
// Personnage = { body, head } (tête recentrée sur le cou) ; hi = formes lisses, sinon formes légères
// Arrondi des personnages vus de près : chaque triangle est coupé en 4 et les nouveaux points sont poussés sur la
// courbure donnée par les normales (tessellation de Phong). Les contours facettés deviennent ronds, sans fissure aux
// coutures (les points d'arête sont calculés à partir de la position et de la normale moyenne en ce point).
const _rounded = new WeakMap();
function roundGeo(src, alpha) {
  if (_rounded.has(src)) return _rounded.get(src);
  const P = src.attributes.position.array, Nn = src.attributes.normal.array, C = src.attributes.color.array, I = src.index.array, nv = P.length / 3;
  const grp = new Map(), gid = new Int32Array(nv);
  for (let i = 0; i < nv; i++) { const k = Math.round(P[i * 3] * 4000) + ',' + Math.round(P[i * 3 + 1] * 4000) + ',' + Math.round(P[i * 3 + 2] * 4000); let g = grp.get(k); if (g === undefined) { g = grp.size; grp.set(k, g); } gid[i] = g; }
  const SN = new Float32Array(grp.size * 3);
  for (let i = 0; i < nv; i++) { const g = gid[i] * 3; SN[g] += Nn[i * 3]; SN[g + 1] += Nn[i * 3 + 1]; SN[g + 2] += Nn[i * 3 + 2]; }
  for (let g = 0; g < grp.size; g++) { const l = Math.hypot(SN[g * 3], SN[g * 3 + 1], SN[g * 3 + 2]) || 1; SN[g * 3] /= l; SN[g * 3 + 1] /= l; SN[g * 3 + 2] /= l; }
  const pos = Array.from(P), nor = Array.from(Nn), col = Array.from(C), idx = [], edges = new Map();
  const mid = (a, b) => {
    const key = a < b ? a * nv + b : b * nv + a; let m = edges.get(key); if (m !== undefined) return m;
    const ga = gid[a] * 3, gb = gid[b] * 3, q = [0, 0, 0], r = [0, 0, 0];
    for (let k = 0; k < 3; k++) q[k] = (P[a * 3 + k] + P[b * 3 + k]) / 2;
    const d0 = (q[0] - P[a * 3]) * SN[ga] + (q[1] - P[a * 3 + 1]) * SN[ga + 1] + (q[2] - P[a * 3 + 2]) * SN[ga + 2];
    const d1 = (q[0] - P[b * 3]) * SN[gb] + (q[1] - P[b * 3 + 1]) * SN[gb + 1] + (q[2] - P[b * 3 + 2]) * SN[gb + 2];
    for (let k = 0; k < 3; k++) r[k] = (1 - alpha) * q[k] + alpha * (q[k] - (d0 * SN[ga + k] + d1 * SN[gb + k]) / 2);
    let nx = Nn[a * 3] + Nn[b * 3], ny = Nn[a * 3 + 1] + Nn[b * 3 + 1], nz = Nn[a * 3 + 2] + Nn[b * 3 + 2]; const l = Math.hypot(nx, ny, nz) || 1;
    m = pos.length / 3; pos.push(r[0], r[1], r[2]); nor.push(nx / l, ny / l, nz / l);
    col.push((C[a * 3] + C[b * 3]) / 2, (C[a * 3 + 1] + C[b * 3 + 1]) / 2, (C[a * 3 + 2] + C[b * 3 + 2]) / 2);
    edges.set(key, m); return m;
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    idx.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  _rounded.set(src, g); return g;
}
function charModel(c, hi, s) {
  s = s | 0;
  const key = c + (hi ? "h" : "l") + (s ? 's' + s : '');
  if (_charCache[key]) return _charCache[key];
  // Personnage modélisé dans Blender (kiln) : deux fichiers, corps et tête (tête recentrée sur le cou).
  // Un skin a ses propres fichiers ; de loin (LOD bas), il garde aussi son modèle (pas de repli sur l'original).
  const ca = s ? SKIN_ASSETS[c + ':' + s] : hi && CHAR_ASSETS[c], cb = ca && assetGeoms(ca + '-body'), ch = ca && assetGeoms(ca + '-head');
  if (cb && ch) return _charCache[key] = {
    body: Object.keys(cb).map(k => [hi ? roundGeo(cb[k], 0.75) : cb[k], MM[k]]),
    head: Object.keys(ch).map(k => { const g = (hi ? roundGeo(ch[k], 0.75) : ch[k]).clone(); g.translate(-NECK.x, -NECK.y, -NECK.z); return [g, MM[k]]; })
  };
  return _charCache[key] = withDetail(hi, () => { const b = new ModelBuilder(); CHAR_BUILD[c](b); return b.buildSplit(); });
}

// ---------- Karts (carrosserie arrondie + roues) ----------
// [forme, couleur ('m' principale, 'a' accent, 'd' sombre, 'c' chrome ou hex), x, y, z, sx, sy, sz, rx]
const KART_SHAPES = [
  [['rbox', 'm', 0, 0.48, 0, 1.6, 0.42, 2.4], ['rbox', 'm', 0, 0.5, 1.4, 1.2, 0.32, 0.8], ['rbox', 'd', 0, 0.85, -0.58, 1.0, 0.55, 0.3],
    ['rbox', 'd', 0, 0.45, -1.3, 1.75, 0.3, 0.32], ['rbox', 'a', 0, 0.72, 0.3, 0.35, 0.06, 1.8], ['sphere', 'c', 0.42, 0.56, 1.78, 0.1, 0.1, 0.06], ['sphere', 'c', -0.42, 0.56, 1.78, 0.1, 0.1, 0.06]],
  [['rbox', 'm', 0, 0.42, 0, 1.3, 0.32, 2.1], ['rbox', 'm', 0, 0.46, 1.3, 0.8, 0.26, 0.85], ['rbox', 'a', 0, 0.97, -0.92, 2.1, 0.09, 0.55],
    ['rbox', 'd', 0.42, 0.72, -0.92, 0.08, 0.45, 0.12], ['rbox', 'd', -0.42, 0.72, -0.92, 0.08, 0.45, 0.12], ['rbox', 'd', 0, 0.8, -0.55, 0.85, 0.45, 0.25]],
  [['rbox', 'm', 0, 0.42, 0.1, 1.5, 0.34, 2.95], ['rbox', 'm', 0, 0.42, 1.85, 1.05, 0.22, 1.05], ['rbox', 'a', 0, 1.07, -1.32, 1.95, 0.1, 0.48],
    ['rbox', 'd', 0.6, 0.8, -1.3, 0.12, 0.5, 0.12], ['rbox', 'd', -0.6, 0.8, -1.3, 0.12, 0.5, 0.12], ['rbox', 'a', 0, 0.6, 0.2, 0.3, 0.06, 2.7],
    ['rbox', 'd', 0.78, 0.48, 0.2, 0.15, 0.25, 0.9], ['rbox', 'd', -0.78, 0.48, 0.2, 0.15, 0.25, 0.9], ['rbox', 'd', 0, 0.82, -0.6, 0.9, 0.45, 0.25]],
  [['rbox', 'm', 0, 0.65, 0, 1.95, 0.66, 2.6], ['rbox', 'm', 0, 0.62, 1.5, 1.75, 0.46, 0.65], ['rbox', 'c', 0, 0.5, 1.9, 1.95, 0.24, 0.26],
    ['cyl', 'd', 0.92, 1.0, -0.8, 0.06, 0.75, 0.06], ['cyl', 'd', -0.92, 1.0, -0.8, 0.06, 0.75, 0.06], ['rbox', 'd', 0, 1.36, -0.8, 1.95, 0.12, 0.12],
    ['cyl', 'c', 0.6, 1.25, -1.2, 0.1, 0.8, 0.1], ['cyl', 'c', -0.6, 1.25, -1.2, 0.1, 0.8, 0.1], ['rbox', 'a', 0, 0.99, 0.6, 1.5, 0.06, 0.9]],
  [['rbox', 'm', 0, 0.46, 0, 1.6, 0.36, 2.75], ['rbox', 'm', 0, 0.48, 1.75, 1.1, 0.26, 1.05], ['rbox', 'a', 0.76, 0.92, -1.0, 0.1, 0.72, 0.9],
    ['rbox', 'a', -0.76, 0.92, -1.0, 0.1, 0.72, 0.9], ['rbox', 'm', 0, 1.22, -1.22, 1.75, 0.1, 0.38], ['sphere', 0x67e8f9, 0, 0.62, 0.9, 0.22, 0.1, 0.5],
    ['rbox', 'd', 0, 0.82, -0.55, 0.9, 0.45, 0.25]]
];
const KART_ACCENT = [0xffffff, 0xfacc15, 0xffffff, 0xfacc15, 0xffffff];
// [rayon, largeur, couleur jante]
const WHEEL_SHAPES = [[0.38, 0.34, 0xd9dde6], [0.46, 0.5, 0x4b5563], [0.35, 0.26, 0xfacc15], [0.38, 0.34, 0x22d3ee]];
const _kartCache = {};
function kartModel(kart, wheel, hi) {
  const key = kart * 10 + wheel + (hi ? 1000 : 0);
  if (_kartCache[key]) return _kartCache[key];
  return _kartCache[key] = withDetail(hi, () => buildKart(kart, wheel, hi));
}
function buildKart(kart, wheel, hi) {
  if (KARTS[kart] && KARTS[kart].type === 'moto') return buildMoto(kart, wheel, hi);
  if (KARTS[kart] && KARTS[kart].type === 'quad') return buildQuad(kart, wheel, hi);
  const ka = hi && KART_ASSETS[kart] ? assetGeoms(KART_ASSETS[kart]) : null;
  if (ka) return buildKartAsset(kart, wheel, ka);
  const b = new ModelBuilder(), cols = { m: KARTS[kart].color, a: KART_ACCENT[kart], d: 0x23232d, c: 0xc0c6d0 };
  b.forceBody = true; b.blend = 0.12; b.cellHi = 0.06; b.cellLo = 0.12;
  // Les pièces de couleur principale forment une seule coque lisse (plugin Sculpt)
  for (const [shape, cl, x, y, z, sx, sy, sz, rx] of KART_SHAPES[kart]) { b.sculptPaint = cl === "m"; b.add(cl === "c" ? "metal" : "paint", GP[shape], typeof cl === "number" ? cl : cols[cl], x, y, z, sx, sy, sz, rx); }
  b.sculptPaint = false;
  const [r, w, rim] = WHEEL_SHAPES[wheel], big = kart === 3 ? 1.15 : 1, wx = (kart === 3 ? 1.0 : 0.85) + (w - 0.34) * 0.5;
  // Garde-boue galbés au-dessus des roues, fondus dans la coque
  b.sculptPaint = true;
  for (const z of [0.85, -0.85]) b.sym("paint", GP.sphere, cols.m, wx, r * big * 2 + 0.02, z, w * big * 0.75 + 0.06, 0.13, r * big * 1.25);
  b.sym("paint", GP.capsule, cols.m, wx * 0.62, 0.55, 0, 0.32, 1.0, 0.32, Math.PI / 2);
  b.sculptPaint = false;
  // Roue modélisée dans Blender (kiln), si son fichier est chargé : de près seulement (LOD)
  const wa = hi && WHEEL_ASSETS[wheel] ? assetGeoms(WHEEL_ASSETS[wheel]) : null;
  for (const [x, z] of [[wx, 0.85], [-wx, 0.85], [wx, -0.85], [-wx, -0.85]]) {
    if (wa) { // face extérieure (+X dans Blender) tournée vers l'extérieur : miroir côté -X
      for (const cls in wa) b.add(cls, wa[cls], null, x, r * big, z, Math.sign(x) * big, big, big);
      continue;
    }
    b.add('matte', GP.tire, 0x161618, x, r * big, z, w * big, r * big, r * big);
    const sx = Math.sign(x), rr = r * big;
    b.add("metal", GP.tire, rim, x + sx * 0.02, rr, z, w * big * 1.04, rr * 0.58, rr * 0.58);
    b.add("paint", GP.tire, 0x2a2a30, x + sx * 0.03, rr, z, w * big * 1.06, rr * 0.2, rr * 0.2);
    if (hi) for (let s = 0; s < 5; s++) b.add("metal", GP.rbox, rim, x + sx * (w * big * 0.53), rr, z, 0.04, rr * 1.0, 0.07, s / 5 * Math.PI);
  }
  // Siège, plaque avant blanche et phares
  b.add("paint", GP.rbox, 0x1f2029, 0, 0.78, -0.35, 0.75, 0.16, 0.6);
  b.sym("paint", GP.sphere, 0xfffbe6, 0.48, 0.6, 1.72, 0.09, 0.09, 0.05);
  b.add("paint", GP.torus, 0x23232d, 0, 1.0, 0.45, 0.22, 0.22, 0.3, -0.9);
  for (const x of [0.35, -0.35]) b.add("metal", GP.cyl, 0xd8dde6, x, 0.55, -1.45, 0.12, 0.5, 0.12, Math.PI / 2);
  return b.build();
}
// Roue simple (pneu, jante colorée, moyeu, rayons) pour quads et motos ; l'axe de la roue est X
function vehWheel(b, wheel, x, y, z, r, w, hi) {
  const rim = WHEEL_SHAPES[wheel][2], sx = Math.sign(x) || 1;
  b.add('matte', GP.tire, 0x161618, x, y, z, w, r, r);
  b.add('metal', GP.tire, rim, x, y, z, w * 1.04, r * 0.6, r * 0.6);
  b.add('paint', GP.tire, 0x2a2a30, x, y, z, w * 1.08, r * 0.22, r * 0.22);
  if (hi) for (let s = 0; s < 6; s++) b.add('metal', GP.rbox, rim, x, y, z, w * 1.06, r * 1.02, 0.06, s / 6 * Math.PI);
}
// Moto : deux roues dans l'axe, réservoir entre les jambes, carénage lisse (coque fondue avec Sculpt), guidon aux mains
function buildMoto(kart, wheel, hi) {
  const b = new ModelBuilder(), m = KARTS[kart].color, a = 0xffffff, d = 0x23232d;
  b.forceBody = true; b.blend = 0.14; b.cellHi = 0.05; b.cellLo = 0.11;
  const big = WHEEL_SHAPES[wheel][0] / 0.38, r = 0.42 * Math.min(1.15, big), w = 0.2 + (WHEEL_SHAPES[wheel][1] - 0.34) * 0.4;
  b.sculptPaint = true;
  b.add('paint', GP.capsule, m, 0, 0.86, 0.42, 0.42, 0.9, 0.36, Math.PI / 2 - 0.25);   // réservoir
  b.add('paint', GP.rbox, m, 0, 0.78, 1.0, 0.62, 0.5, 0.7, 0.35);                       // carénage avant
  b.add('paint', GP.capsule, m, 0, 0.72, -0.85, 0.42, 0.7, 0.3, Math.PI / 2 + 0.3);   // coque arrière
  b.add('paint', GP.capsule, m, 0, 0.55, 0.1, 0.36, 1.5, 0.3, Math.PI / 2);           // cadre bas
  b.sculptPaint = false;
  b.add('paint', GP.rbox, a, 0, 0.95, 1.05, 0.5, 0.06, 0.5, 0.35);                     // bande blanche
  b.add('paint', GP.rbox, 0x67e8f9, 0, 1.08, 0.95, 0.46, 0.06, 0.32, 0.9);             // bulle
  b.add('paint', GP.rbox, 0x1f2029, 0, 0.8, -0.28, 0.5, 0.14, 0.75);                    // selle
  b.add('paint', GP.sphere, 0xfffbe6, 0, 0.82, 1.38, 0.16, 0.13, 0.06);                 // phare
  b.add('paint', GP.sphere, 0xef4444, 0, 0.82, -1.3, 0.1, 0.06, 0.04);                  // feu arrière
  // fourche + guidon aux mains du pilote
  b.sym('metal', GP.cyl, 0xd8dde6, 0.13, 0.72, 0.98, 0.05, 0.75, 0.05, -0.35);
  b.add('metal', GP.cyl, 0xd8dde6, 0, 1.02, 0.5, 0.035, 0.62, 0.035, 0, 0, Math.PI / 2);
  b.sym('paint', GP.cyl, d, 0.27, 1.02, 0.46, 0.05, 0.16, 0.05, 0, 0, Math.PI / 2);
  b.sym('metal', GP.cyl, 0xd8dde6, 0.12, 0.5, -1.0, 0.07, 0.6, 0.07, Math.PI / 2 - 0.15); // pots
  b.add('paint', GP.rbox, d, 0, 0.42, -0.6, 0.12, 0.08, 0.9, 0.3);                     // bras oscillant
  vehWheel(b, wheel, 0, r, 1.12, r, w, hi); vehWheel(b, wheel, 0, r, -1.0, r * 1.04, w * 1.2, hi);
  b.sculptPaint = true; b.add('paint', GP.sphere, m, 0, r * 2 + 0.06, 1.12, w * 0.75, 0.1, r * 1.05); b.sculptPaint = false; // garde-boue
  return b.build();
}
// Quad : quatre gros pneus, garde-boue enveloppants fondus dans la coque, porte-bagages, guidon
function buildQuad(kart, wheel, hi) {
  const b = new ModelBuilder(), m = KARTS[kart].color, d = 0x23232d;
  b.forceBody = true; b.blend = 0.16; b.cellHi = 0.06; b.cellLo = 0.12;
  const r = WHEEL_SHAPES[wheel][0] * 1.12, w = WHEEL_SHAPES[wheel][1] * 1.3, wx = 0.86 + (w - 0.44) * 0.5;
  b.sculptPaint = true;
  b.add('paint', GP.rbox, m, 0, 0.72, 0.05, 1.05, 0.42, 1.9);                          // coque
  b.add('paint', GP.capsule, m, 0, 0.92, 0.5, 0.5, 0.7, 0.42, Math.PI / 2 - 0.2);      // réservoir
  for (const z of [0.8, -0.8]) b.sym('paint', GP.sphere, m, wx * 0.97, r * 2 + 0.02, z, w * 0.6 + 0.06, 0.2, r * 1.2); // garde-boue
  b.sym('paint', GP.capsule, m, wx * 0.55, 0.78, 0, 0.36, 1.2, 0.3, Math.PI / 2);      // marchepieds
  b.sculptPaint = false;
  b.add('paint', GP.rbox, 0x1f2029, 0, 0.98, -0.3, 0.55, 0.16, 0.8);                    // selle
  for (const z of [1.25, -1.2]) {                                                       // porte-bagages
    b.add('metal', GP.cyl, 0xd8dde6, 0, 1.12, z, 0.04, 1.2, 0.04, 0, 0, Math.PI / 2);
    b.sym('metal', GP.cyl, 0xd8dde6, 0.55, 1.0, z, 0.04, 0.3, 0.04);
  }
  b.add('metal', GP.rbox, 0xd8dde6, 0, 0.62, 1.42, 1.1, 0.12, 0.12);                   // pare-chocs
  b.sym('paint', GP.sphere, 0xfffbe6, 0.3, 0.88, 1.32, 0.12, 0.1, 0.05);               // phares
  b.add('metal', GP.cyl, 0xd8dde6, 0, 1.05, 0.5, 0.035, 0.66, 0.035, 0, 0, Math.PI / 2);   // guidon
  b.sym('paint', GP.cyl, d, 0.29, 1.05, 0.46, 0.05, 0.16, 0.05, 0, 0, Math.PI / 2);
  b.add('metal', GP.cyl, 0xd8dde6, 0, 0.92, 0.62, 0.05, 0.3, 0.05, -0.5);
  b.sym('metal', GP.cyl, 0xd8dde6, 0.3, 0.55, -1.35, 0.1, 0.45, 0.1, Math.PI / 2);     // pots
  for (const [x, z] of [[wx, 0.8], [-wx, 0.8], [wx, -0.8], [-wx, -0.8]]) vehWheel(b, wheel, x, r, z, r, w, hi);
  return b.build();
}
// Kart dont la carrosserie vient de Blender : coque + garde-boue (un seul, posé et mis à l'échelle sur chaque roue)
function buildKartAsset(kart, wheel, ka) {
  const b = new ModelBuilder();
  for (const cls in ka) b.add(cls, ka[cls], null, 0, 0, 0, 1, 1, 1);
  // Le Titan a des roues 15 % plus grandes, plus écartées (comme le kart construit en code)
  const big = kart === 3 ? 1.15 : 1, r = WHEEL_SHAPES[wheel][0] * big, w = WHEEL_SHAPES[wheel][1] * big, wx = (kart === 3 ? 1.0 : 0.85) + (w - 0.34 * big) * 0.5;
  const fa = assetGeoms(KART_ASSETS[kart] + '-fender'), wa = WHEEL_ASSETS[wheel] ? assetGeoms(WHEEL_ASSETS[wheel]) : null;
  for (const [x, z] of [[wx, 0.85], [-wx, 0.85], [wx, -0.85], [-wx, -0.85]]) {
    const sx = Math.sign(x), sz = Math.sign(z); // garde-boue modélisé pour l'avant droit : miroirs pour les autres
    if (fa) for (const cls in fa) b.add(cls, fa[cls], null, x, r, z, sx * w / 0.34, r / 0.38, sz * r / 0.38);
    if (wa) { for (const cls in wa) b.add(cls, wa[cls], null, x, r, z, sx * big, big, big); continue; }
    b.add('matte', GP.tire, 0x161618, x, r, z, w, r, r);
    b.add("metal", GP.tire, WHEEL_SHAPES[wheel][2], x + sx * 0.02, r, z, w * 1.04, r * 0.58, r * 0.58);
    b.add("paint", GP.tire, 0x2a2a30, x + sx * 0.03, r, z, w * 1.06, r * 0.2, r * 0.2);
    for (let s = 0; s < 5; s++) b.add("metal", GP.rbox, WHEEL_SHAPES[wheel][2], x + sx * (w * 0.53), r, z, 0.04, r, 0.07, s / 5 * Math.PI);
  }
  return b.build();
}
// ---------- Modèles venus de Blender (kiln → tools/glb2js.mjs → assets/*.js) ----------
// Index = type de kart / de roue (0 Standard…). Absent ou fichier non chargé → modèle construit en code.
const KART_ASSETS = ['kart-standard', 'kart-plume', 'kart-bolide', 'kart-titan', 'kart-comete'];
const CHAR_ASSETS = ['rox','pipa','zaza','coco','bolt','luna','kenji','nova','ruby','mamie','brutus','gedeon'];
const SKIN_ASSETS = { '0:1': 'rox-sweetie' }; // "personnage:skin" → fichiers assets/<clé>-body.js et -head.js // index = personnage (0 Rox…) → assets/<clé>-body.js et <clé>-head.js
const WHEEL_ASSETS = ['wheel-standard'];
const _assetCache = {};
function b64bytes(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
// Renvoie { classe: BufferGeometry } (classes : paint, metal, matte, toon) ou null si le fichier n'est pas chargé
function assetGeoms(key) {
  if (key in _assetCache) return _assetCache[key];
  const A = window.KQ_ASSETS && window.KQ_ASSETS[key];
  if (!A) return (_assetCache[key] = null);
  const out = {}, c = new THREE.Color();
  for (const p of A.parts) {
    const P = new Float32Array(b64bytes(p.p).buffer), N = new Float32Array(b64bytes(p.n).buffer), C8 = b64bytes(p.c);
    const I = p.i32 ? new Uint32Array(b64bytes(p.i).buffer) : new Uint16Array(b64bytes(p.i).buffer);
    const C = new Float32Array(C8.length);
    for (let i = 0; i < C8.length; i += 3) { // sRGB (octets) → espace de travail linéaire
      c.setRGB(C8[i] / 255, C8[i + 1] / 255, C8[i + 2] / 255, THREE.SRGBColorSpace);
      C[i] = c.r; C[i + 1] = c.g; C[i + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    out[p.m] = g;
  }
  return (_assetCache[key] = out);
}
function meshesFrom(parts, shadow) {
  const g = new THREE.Group();
  for (const [geo, mat] of parts) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; g.add(m); }
  return g;
}

// ---------- Planeurs (motifs) ----------
const _gliderTex = {};
function gliderTex(type, col) {
  const key = type + '_' + col;
  if (_gliderTex[key]) return _gliderTex[key];
  const hex = '#' + col.toString(16).padStart(6, '0');
  const t = canvasTex(256, 128, (g, w, h) => {
    if (type === 0) { for (let i = 0; i < 8; i++) { g.fillStyle = i & 1 ? '#ffffff' : hex; g.fillRect(i * 32, 0, 32, h); } }
    else if (type === 1) {
      const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#7c3aed'); gr.addColorStop(.5, '#f472b6'); gr.addColorStop(1, '#7c3aed');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (const [x, y, r] of [[50, 50, 26], [206, 50, 26], [80, 95, 16], [176, 95, 16]]) { g.fillStyle = '#fde047'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#1e1b4b'; g.beginPath(); g.arc(x, y, r * 0.5, 0, 7); g.fill(); }
    } else if (type === 2) { const c = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6']; c.forEach((cc, i) => { g.fillStyle = cc; g.fillRect(0, i * h / 6, w, h / 6 + 1); }); }
    else {
      g.fillStyle = '#3b0764'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a855f7'; g.lineWidth = 5;
      for (let i = 0; i <= 6; i++) { g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(i * w / 6, h); g.stroke(); }
      g.fillStyle = '#16a34a'; g.fillRect(0, 0, w, 12);
    }
  });
  return _gliderTex[key] = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
}

// ---------- Assemblage d'un pilote ----------
function setKartBody(v, kart, wheel) {
  if (v.body) v.root.remove(v.body);
  v.body = new THREE.Group();
  v.bodyHi = meshesFrom(kartModel(kart, wheel | 0, true), HQ);
  v.bodyLo = meshesFrom(kartModel(kart, wheel | 0, false), HQ);
  v.body.add(v.bodyHi, v.bodyLo);
  v.root.add(v.body);
  if (v.setLod) v.setLod(!!v.far);
}
function makeDriver(c, hi, s) {
  const m = charModel(c, hi, s), g = meshesFrom(m.body, HQ), head = meshesFrom(m.head, HQ);
  head.position.copy(NECK); head.scale.setScalar(1.15); g.add(head); g.userData.head = head; // grosse tête « cartoon »
  return g;
}
function makeRacer(d, withExtras) {
  const group = new THREE.Group(), root = new THREE.Group();
  group.add(root);
  const v = { group, root, body: null, gl: 0 };
  setKartBody(v, d.kart, d.wheel);
  // Deux niveaux de détail : lisse de près, léger au loin (bascule selon la distance à la caméra)
  v.driverHi = makeDriver(d.char | 0, true, d.skin); v.driverLo = makeDriver(d.char | 0, false, d.skin);
  root.add(v.driverHi, v.driverLo);
  v.heads = [v.driverHi.userData.head, v.driverLo.userData.head];
  v.setLod = far => { v.far = far; v.driverHi.visible = v.bodyHi.visible = !far; v.driverLo.visible = v.bodyLo.visible = far; };
  v.setLod(false);
  v.driver = v.driverHi;
  v.glider = new THREE.Group();
  const wing = new THREE.Mesh(G.wing, gliderTex(d.glider | 0, CHARS[d.char | 0].col)); wing.position.set(0, 3.0, -0.3); wing.rotation.x = 0.4; v.glider.add(wing);
  for (const x of [0.7, -0.7]) { const s = new THREE.Mesh(G.box, M.dark); s.scale.set(0.06, 1.7, 0.06); s.position.set(x, 2.05, -0.2); s.rotation.z = x * 0.3; v.glider.add(s); }
  v.glider.visible = false; root.add(v.glider);
  return v;
}
function makeKartVis(d) {
  const v = makeRacer(d);
  const hex = '#' + d.color.toString(16).padStart(6, '0'), label = (CHARS[d.char | 0] ? CHARS[d.char | 0].emoji + ' ' : '') + d.name;
  const sh = new THREE.Mesh(G.shadow, M.shadow); sh.position.y = 0.05; v.group.add(sh); v.shadow = sh;
  v.flame = new THREE.Mesh(G.flame, M.flame); v.flame.position.set(0, 0.55, -1.95); v.root.add(v.flame);
  v.shield = new THREE.Mesh(G.shield, M.shield); v.shield.position.y = 0.8; v.group.add(v.shield);
  v.labelTex = canvasTex(256, 64, g => {
    g.font = 'bold 30px Segoe UI, sans-serif'; g.textAlign = 'center';
    g.fillStyle = 'rgba(0,0,0,.55)'; const w = Math.min(250, g.measureText(label).width + 24); g.fillRect(128 - w / 2, 10, w, 44);
    g.fillStyle = hex; g.fillText(label, 128, 43);
  });
  v.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: v.labelTex, depthWrite: false }));
  v.label.scale.set(4, 1, 1); v.label.position.y = 2.9; v.group.add(v.label);
  v.quiz = new THREE.Sprite(M.quiz); v.quiz.scale.set(1.8, 1.8, 1); v.quiz.position.y = 4.0; v.group.add(v.quiz);
  scene.add(v.group);
  return v;
}

// =================== Aperçu 3D de l'écran de sélection ===================
const PV = { scene: null, cam: null, racer: null, key: '', spin: 0 };
function initPreview() {
  if (PV.scene) return;
  const s = PV.scene = new THREE.Scene();
  // Fond des menus : ciel clair + larges bandes diagonales (style de l'interface)
  s.background = canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w * 0.4, h); gr.addColorStop(0, '#7fd8ff'); gr.addColorStop(.45, '#39b8ff'); gr.addColorStop(1, '#1d63d0');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.09)';
    for (let x = -h; x < w + h; x += 92) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 34, h); g.lineTo(x + 34 + h * 0.7, 0); g.lineTo(x + h * 0.7, 0); g.fill(); }
  });
  if (HQ) s.environment = makeSkyEnv(0x6a8cff, 0xdfe8ff, 0x22284a, 0xfff4dd, 0x3a4270).texture; // reflets « studio »
  s.add(new THREE.HemisphereLight(0xe6efff, 0x2a2f45, HQ ? 0.35 : 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 0.9); key.position.set(4, 8, 6); s.add(key);
  const rim = new THREE.DirectionalLight(0x88aaff, 0.6); rim.position.set(-6, 4, -6); s.add(rim);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.3, 0.5, 48), new THREE.MeshPhongMaterial({ color: 0x2a3570, shininess: 60, envMap: ENV, combine: THREE.MixOperation, reflectivity: 0.15 }));
  pod.position.y = -0.25; s.add(pod);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.06, 8, 64), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; s.add(ring);
  PV.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  PV.cam.position.set(0, 3.4, 12.5); PV.cam.lookAt(0, 1.0, 0);
}
function setPreview(p, showGlider) {
  initPreview();
  const key = [p.c, p.k, p.w, p.g, p.s | 0, showGlider ? 1 : 0].join(',');
  if (key === PV.key) return;
  PV.key = key;
  if (PV.racer) PV.scene.remove(PV.racer.group);
  PV.racer = makeRacer({ kart: p.k, wheel: p.w, char: p.c, glider: p.g, skin: p.s | 0 });
  PV.racer.glider.visible = !!showGlider;
  PV.scene.add(PV.racer.group);
}
function renderPreview(dt) {
  if (!PV.racer) return;
  PV.spin += dt * 0.7;
  PV.racer.group.rotation.y = PV.spin;
  PV.racer.root.position.y = Math.sin(PV.spin * 3) * 0.04;
  for (const h of PV.racer.heads) { h.rotation.y = Math.sin(PV.spin * 1.7) * 0.45; h.rotation.z = Math.sin(PV.spin * 2.3) * 0.08; }
  const W = window.innerWidth, H = window.innerHeight, wide = W > 900;
  PV.cam.aspect = W / H;
  const gl = PV.racer.glider.visible;
  PV.cam.position.set(0, gl ? 4.2 : 3.4, gl ? 14 : 12.5); PV.cam.lookAt(0, gl ? 1.7 : 1.0, 0);
  // Décale la vue pour placer le kart dans la moitié droite (le panneau occupe la gauche)
  // PV.offX : décalage horizontal (sélection : kart à droite du panneau ; menus : kart au centre, entre menu et carte)
  const ox = PV.offX === undefined ? 0.22 : PV.offX;
  if (wide) PV.cam.setViewOffset(W, H, -W * ox, 0, W, H); else PV.cam.setViewOffset(W, H, 0, H * 0.28, W, H);
  PV.cam.updateProjectionMatrix();
  renderer.render(PV.scene, PV.cam);
}

// ---------- Pré-calcul en tâche de fond ----------
// La sculpture d'un modèle prend quelques dizaines de ms : on prépare tous les personnages et karts
// pendant les menus (jamais pendant la course) pour que le lancement soit instantané.
(function prewarm() {
  const jobs = [];
  const order = [myPick.c, ...CHARS.map((_, i) => i).filter(i => i !== myPick.c)];
  jobs.push(() => kartModel(myPick.k, myPick.w, true));
  for (const c of order) jobs.push(() => charModel(c, true), () => charModel(c, false));
  for (let k = 0; k < KARTS.length; k++) for (let w = 0; w < WHEELS.length; w++) jobs.push(() => kartModel(k, w, true), () => kartModel(k, w, false));
  const later = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 500 }) : setTimeout(f, 30));
  const run = () => {
    if (R && R.mode !== 'count') return setTimeout(run, 2000); // pas pendant la course
    const t0 = performance.now();
    while (jobs.length && performance.now() - t0 < 25) jobs.shift()();
    if (jobs.length) later(run);
  };
  setTimeout(run, 600);
})();
