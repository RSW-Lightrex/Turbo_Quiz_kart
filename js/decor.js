'use strict';
// =================== Décors des circuits « au sol » : désert, plage, neige ===================
// Tout est instancié (un appel de rendu par type d'objet) et placé hors de la route.

function noiseCanvasTex(size, base, vary, draw, repeat) {
  return canvasTex(size, size, (g, w) => {
    const img = g.createImageData(w, w), [r, gg, b] = base;
    for (let i = 0; i < w * w; i++) {
      const n = (Math.random() - 0.5) * vary;
      img.data[i * 4] = r + n; img.data[i * 4 + 1] = gg + n; img.data[i * 4 + 2] = b + n * 0.8; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    if (draw) draw(g, w);
  }, repeat);
}

// ---------- Formes organiques pour le décor ----------
// Boule bosselée (rochers, buissons) : sphère déformée par un bruit doux ; normales lissées (direction depuis le centre)
const _geoCache = {};
function lumpGeo(detail, amp, freq, seed) {
  const key = 'l' + detail + '_' + amp + '_' + freq + '_' + seed; if (_geoCache[key]) return _geoCache[key];
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, v.x, v.y, v.z);
    const k = Math.sin(v.x * freq + seed) * Math.sin(v.y * freq * 1.3 + seed * 2) * Math.sin(v.z * freq * 0.9 + seed * 3) + 0.4 * Math.sin((v.x + v.z) * freq * 2.1 + seed);
    v.multiplyScalar(1 + amp * k); p.setXYZ(i, v.x, v.y, v.z);
  }
  return (_geoCache[key] = g);
}
// Montagne : cône à crêtes irrégulières, neige qui descend de façon inégale (couleurs par sommet)
function mountainGeo(rock, snow, snowLine) {
  const key = 'm' + rock + '_' + snow + '_' + snowLine; if (_geoCache[key]) return _geoCache[key];
  const g = new THREE.ConeGeometry(1, 1, 36, 12), p = g.attributes.position, cols = [], cR = new THREE.Color(rock), cS = new THREE.Color(snow), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y + 0.5;
    const r = 1 + 0.13 * Math.sin(a * 5 + 1.3) + 0.07 * Math.sin(a * 11 + 0.4) + 0.05 * Math.sin(a * 23) * (1 - t);
    p.setXYZ(i, x * r, y + 0.04 * Math.sin(a * 7) * t, z * r);
    const sl = snowLine + 0.07 * Math.sin(a * 9 + 2) + 0.04 * Math.sin(a * 17);
    c.copy(cR).lerp(cS, Math.min(1, Math.max(0, (t - sl) * 12))); cols.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
  return (_geoCache[key] = g);
}

function trackCenter(T) {
  let cx = 0, cz = 0, R = 0;
  for (let i = 0; i < T.N; i++) { cx += T.x[i]; cz += T.z[i]; }
  cx /= T.N; cz /= T.N;
  for (let i = 0; i < T.N; i++) R = Math.max(R, Math.hypot(T.x[i] - cx, T.z[i] - cz));
  return { cx, cz, R };
}

// Carte de normales de vaguelettes (bruit lissé), pour l'eau
function waterNormalTex(size) {
  const h = new Float32Array(size * size);
  for (let k = 0; k < 6; k++) { const f = (k + 1) * 2, ph = Math.random() * 6, ph2 = Math.random() * 6, a = 1 / (k + 1);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] += a * Math.sin((x / size) * Math.PI * 2 * f + ph + Math.sin((y / size) * Math.PI * 2 * (f - 1) + ph2)); }
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), img = g.createImageData(size, size), H = (x, y) => h[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * 0.8, dy = (H(x, y + 1) - H(x, y - 1)) * 0.8, l = Math.hypot(dx, dy, 1), o = (y * size + x) * 4;
    img.data[o] = (-dx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ---------- Relief des circuits au sol ----------
// Une grille de hauteurs suit la route : épaulements à sa hauteur, pentes douces autour, falaises entre deux
// niveaux de lacets (jamais au-dessus d'une route), canyon creusé aux trous, dunes / collines au loin.
// Purement visuel (la physique suit la piste). Renvoie la fonction de hauteur pour poser le décor.
function buildTerrain(T, th, g, D, tex, opts) {
  const N = T.N, gy = th.gy, CELL = 6, M = 150;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
  x0 -= M; z0 -= M; x1 += M; z1 += M;
  const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1, H = new Float32Array(nx * nz);
  const idx = []; for (let i = 0; i < N; i += 2) idx.push(i);
  const hills = opts.hills || (() => 0), clampR = opts.clampR;
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
    const x = x0 + a * CELL, z = z0 + b * CELL;
    let fill = gy, cap = 1e9, dmin = 1e9;
    for (const i of idx) {
      const dx = x - T.x[i], dz = z - T.z[i], d = Math.sqrt(dx * dx + dz * dz), w = T.w[i];
      if (d < dmin) dmin = d;
      if (d > 260) continue;
      if (T.gap[i]) { cap = Math.min(cap, gy - 0.5 + Math.max(0, d - w - 3) * 1.3); continue; }
      const flat = w + (T.wall[i] ? 3 : 27), f = T.y[i] - 0.35 - Math.max(0, d - flat) * 0.32;
      if (f > fill) fill = f;
      const c = T.y[i] - 0.35 + Math.max(0, d - w - 2) * 1.1;
      if (c < cap) cap = c;
    }
    let h = Math.max(fill, gy + hills(x, z) * Math.min(1, Math.max(0, (dmin - 30) / 60)));
    h = Math.min(h, cap);
    if (clampR && Math.hypot(x - clampR[0], z - clampR[1]) > clampR[2]) h = gy;
    H[a * nz + b] = Math.max(gy, h);
  }
  // Maillage : on ne garde que les triangles qui dépassent le sol plat
  const pos = [], uv = [], col = [], c = new THREE.Color(), base = new THREE.Color(opts.flat || 0xffffff), steep = new THREE.Color(opts.steep || 0x888888);
  const V = (a, b) => {
    const h = H[a * nz + b], x = x0 + a * CELL, z = z0 + b * CELL;
    const sx = (H[Math.min(nx - 1, a + 1) * nz + b] - H[Math.max(0, a - 1) * nz + b]) / (2 * CELL), sz = (H[a * nz + Math.min(nz - 1, b + 1)] - H[a * nz + Math.max(0, b - 1)]) / (2 * CELL);
    c.copy(base).lerp(steep, Math.min(1, Math.max(0, (Math.hypot(sx, sz) - 0.45) * 1.6)));
    pos.push(x, h, z); uv.push(x / 27.3, z / 27.3); col.push(c.r, c.g, c.b);
  };
  for (let a = 0; a < nx - 1; a++) for (let b = 0; b < nz - 1; b++) {
    const h00 = H[a * nz + b], h10 = H[(a + 1) * nz + b], h01 = H[a * nz + b + 1], h11 = H[(a + 1) * nz + b + 1];
    if (Math.max(h00, h10, h01, h11) < gy + 0.05) continue;
    V(a, b); V(a, b + 1); V(a + 1, b + 1); V(a, b); V(a + 1, b + 1); V(a + 1, b);
  }
  if (pos.length) {
    const geo = D(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, D(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true })));
    mesh.receiveShadow = HQ; g.add(mesh);
  }
  return (x, z) => {
    const fa = (x - x0) / CELL, fb = (z - z0) / CELL;
    if (fa < 0 || fb < 0 || fa >= nx - 1 || fb >= nz - 1) return gy;
    const a = Math.floor(fa), b = Math.floor(fb), u = fa - a, v = fb - b;
    return H[a * nz + b] * (1 - u) * (1 - v) + H[(a + 1) * nz + b] * u * (1 - v) + H[a * nz + b + 1] * (1 - u) * v + H[(a + 1) * nz + b + 1] * u * v;
  };
}
const hillsOf = (amp, sc) => (x, z) => amp * (0.5 + 0.5 * Math.sin(x * sc + 1.3) * Math.cos(z * sc * 0.8 - 0.7)) * (0.6 + 0.4 * Math.sin((x + z) * sc * 2.3));

// Sol des circuits au sol (renvoie la texture pour l'animation éventuelle)
function buildGround(T, th, g, D, anim) {
  const { cx, cz, R } = trackCenter(T);
  const lam = (tex, rep) => { tex.repeat.set(rep, rep); const m = D(new THREE.MeshLambertMaterial({ map: tex })); return m; };
  if (th.ground === 'beach') {
    // Mer + île de sable + écume
    const water = D(canvasTex(256, 256, (x, w) => {
      const gr = x.createLinearGradient(0, 0, w, w); gr.addColorStop(0, '#17a6d8'); gr.addColorStop(1, '#0e7fbf'); x.fillStyle = gr; x.fillRect(0, 0, w, w);
      for (let i = 0; i < 120; i++) { x.strokeStyle = `rgba(255,255,255,${0.1 + Math.random() * 0.2})`; x.lineWidth = 2; const yy = Math.random() * w, xx = Math.random() * w; x.beginPath(); x.moveTo(xx, yy); x.quadraticCurveTo(xx + 10, yy - 4, xx + 22, yy); x.stroke(); }
    }, true));
    water.repeat.set(90, 90);
    let seaM;
    if (HQ) { // eau qui reflète le ciel : deux cartes de vaguelettes qui défilent en sens contraire
      const wn = D(waterNormalTex(256)); wn.repeat.set(160, 160);
      seaM = new THREE.MeshStandardMaterial({ color: 0x1aa7d8, map: water, normalMap: wn, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.06, metalness: 0.0, envMapIntensity: 1.35 });
      anim.push(dt => { wn.offset.x += dt * 0.012; wn.offset.y -= dt * 0.009; });
    } else seaM = new THREE.MeshPhongMaterial({ map: water, shininess: 120, specular: 0xbfe8ff });
    const sea = new THREE.Mesh(D(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2)), D(seaM));
    sea.position.y = th.gy - 0.6; g.add(sea);
    anim.push(dt => { water.offset.x += dt * 0.015; water.offset.y += dt * 0.008; });
    const sandT = D(noiseCanvasTex(256, [240, 216, 160], 26, null, true));
    const island = new THREE.Mesh(D(new THREE.CircleGeometry(R + 70, 72).rotateX(-Math.PI / 2)), lam(sandT, 40));
    island.position.set(cx, th.gy - 0.04, cz); island.receiveShadow = HQ; g.add(island);
    const foam = new THREE.Mesh(D(new THREE.RingGeometry(R + 68, R + 80, 72).rotateX(-Math.PI / 2)), D(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })));
    foam.position.set(cx, th.gy - 0.3, cz); g.add(foam);
    const shallow = new THREE.Mesh(D(new THREE.RingGeometry(R + 78, R + 150, 72).rotateX(-Math.PI / 2)), D(new THREE.MeshBasicMaterial({ color: 0x5fd8e8, transparent: true, opacity: 0.45 })));
    shallow.position.set(cx, th.gy - 0.45, cz); g.add(shallow);
    T.groundH = buildTerrain(T, th, g, D, sandT, { hills: hillsOf(3, 0.02), clampR: [cx, cz, R + 55], flat: 0xffffff, steep: 0xb08a5a });
    return water;
  }
  const tex = th.ground === 'grass'
    ? D(noiseCanvasTex(256, [96, 176, 72], 26, (x, w) => { for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(${40 + Math.random() * 40},${110 + Math.random() * 60},40,.5)`; x.lineWidth = 1.5; const xx = Math.random() * w, yy = Math.random() * w; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + (Math.random() - 0.5) * 4, yy - 6); x.stroke(); } }, true))
    : th.ground === 'city'
    ? D(noiseCanvasTex(256, [46, 44, 62], 14, (x, w) => { x.strokeStyle = 'rgba(120,110,180,.35)'; x.lineWidth = 2; for (let i = 0; i <= w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, w); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } }, true))
    : th.ground === 'snow'
    ? D(noiseCanvasTex(256, [236, 243, 251], 18, (x, w) => { for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(160,190,225,.18)'; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * w, 20 + Math.random() * 30, 6, Math.random() * 3, 0, 7); x.fill(); } }, true))
    : D(noiseCanvasTex(256, [222, 170, 108], 30, (x, w) => { for (let i = 0; i < 50; i++) { x.strokeStyle = 'rgba(170,110,60,.18)'; x.lineWidth = 3; x.beginPath(); const yy = Math.random() * w; x.moveTo(0, yy); x.bezierCurveTo(w / 3, yy - 10, w * 2 / 3, yy + 10, w, yy); x.stroke(); } }, true));
  const ground = new THREE.Mesh(D(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2)), lam(tex, 220));
  ground.position.y = th.gy - 0.08; ground.receiveShadow = HQ; g.add(ground); // sous le relief : pas de scintillement
  T.groundH = th.ground === 'grass' ? buildTerrain(T, th, g, D, tex, { hills: hillsOf(T.look === 'garden' ? 4 : 13, 0.018), flat: 0xffffff, steep: 0x7a8a4a })
    : th.ground === 'city' ? buildTerrain(T, th, g, D, tex, { flat: 0xffffff, steep: 0x55507a })
    : th.ground === 'snow'
    ? buildTerrain(T, th, g, D, tex, { hills: hillsOf(16, 0.012), flat: 0xffffff, steep: 0x7d8796 })
    : buildTerrain(T, th, g, D, tex, { hills: hillsOf(7, 0.025), flat: 0xffffff, steep: 0xb0603a });
  return tex;
}

function groundDecor(T, th, g, D, anim) {
  const N = T.N, { cx, cz, R } = trackCenter(T);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), col = new THREE.Color();
  const gy = th.gy, rnd = (a, b) => a + Math.random() * (b - a), GH = (x, z) => T.groundH ? T.groundH(x, z) : gy;
  const farFromTrack = (x, z, r) => { if (cutDist(T, x, z) < r + 4) return false; for (let i = 0; i < N; i += 3) { const dx = T.x[i] - x, dz = T.z[i] - z, m = r + T.w[i] + 5; if (dx * dx + dz * dz < m * m) return false; } return true; };
  // list : [x, y, z, sx, sy, sz, rx, ry, couleur?]
  const inst = (geo, mat, list, shadow) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(D(geo), D(mat), list.length);
    list.forEach((t, i) => {
      e.set(t[6] || 0, t[7] || 0, 0); q.setFromEuler(e);
      im.setMatrixAt(i, m4.compose(p.set(t[0], t[1], t[2]), q, s.set(t[3], t[4], t[5])));
      if (t[8] !== undefined) im.setColorAt(i, col.setHex(t[8]));
    });
    im.castShadow = !!shadow && HQ; im.receiveShadow = HQ;
    g.add(im);
    return im;
  };
  // Points hors route : près de la piste (offMin..offMax du bord)
  const scatter = (n, offMin, offMax, r, fn) => {
    let tries = 0, ok = 0;
    while (ok < n && tries++ < n * 12) {
      const i = (Math.random() * N) | 0, sd = Math.random() < 0.5 ? 1 : -1, off = T.w[i] + rnd(offMin, offMax);
      const x = T.x[i] + T.nx[i] * off * sd, z = T.z[i] + T.nz[i] * off * sd;
      if (th.ground === 'beach' && Math.hypot(x - cx, z - cz) > R + 60) continue;
      if (!farFromTrack(x, z, r)) continue;
      fn(x, z, i); ok++;
    }
  };
  // Modèle fusionné (couleurs par sommet) réutilisable en instances
  const merged = build => withDetail(false, () => { const b = new ModelBuilder(); build(b); return mergeParts(b.parts.toon, 0); }); // formes légères (nombreuses instances)
  const vcol = new THREE.MeshLambertMaterial({ vertexColors: true });

  // --- Gros nuages (tous les thèmes au sol) ---
  const puffs = [];
  for (let c = 0; c < (HQ ? 28 : 14); c++) {
    const a = Math.random() * 6.3, r = rnd(350, 1100), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = rnd(150, 260), k = rnd(25, 55);
    for (let b = 0; b < 6; b++) puffs.push([x + rnd(-1.5, 1.5) * k, y + rnd(0, 0.5) * k, z + rnd(-1, 1) * k, k * rnd(0.7, 1.2), k * rnd(0.5, 0.75), k * rnd(0.7, 1.2)]);
  }
  inst(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6a7280, fog: false }), puffs);

  // --- Panneaux publicitaires ---
  const boardTex = D(canvasTex(512, 256, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1e3a8a'); gr.addColorStop(1, '#db2777'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.fillStyle = '#facc15'; x.font = 'italic 900 70px sans-serif'; x.textAlign = 'center'; x.fillText('TURBO QUIZ', w / 2, 115); x.fillStyle = '#fff'; x.font = 'italic 900 64px sans-serif'; x.fillText('KART', w / 2, 190);
    x.strokeStyle = '#fff'; x.lineWidth = 10; x.strokeRect(5, 5, w - 10, h - 10);
  }));
  const boardM = D(new THREE.MeshLambertMaterial({ map: boardTex, side: THREE.DoubleSide }));
  const legs = [];
  for (let b = 0; b < 6; b++) {
    let i = Math.round((b + 0.3) / 6 * N) % N, guard = 0;
    while ((T.gap[i] || T.ramp[i]) && guard++ < N) i = (i + 3) % N;
    const sd = b & 1 ? 1 : -1, off = (T.w[i] + 9) * sd, x = T.x[i] + T.nx[i] * off, z = T.z[i] + T.nz[i] * off, y = Math.max(GH(x, z), T.y[i] - 1);
    const bd = new THREE.Mesh(D(new THREE.PlaneGeometry(12, 6)), boardM);
    bd.position.set(x, y + 8, z); bd.rotation.y = T.ang[i] + Math.PI - sd * 0.5; bd.castShadow = HQ; g.add(bd);
    for (const l of [-4, 4]) legs.push([x + Math.cos(bd.rotation.y) * l, (y + gy) / 2 + 2.5, z - Math.sin(bd.rotation.y) * l, 0.25, y - gy + 5, 0.25]);
  }
  inst(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshLambertMaterial({ color: 0x666b75 }), legs, true);

  // --- Lampadaires le long des rails (désert, neige) ---
  if (th.ground !== 'beach') {
    const poles = [], arms = [], heads = [];
    for (let i = 0, n = 0; i < N; i += 22, n++) {
      if (!T.wall[i] || T.gap[i]) continue;
      const sd = n & 1 ? 1 : -1, off = (T.w[i] + 2.2) * sd, x = T.x[i] + T.nx[i] * off, z = T.z[i] + T.nz[i] * off, y = yAt(T, i, (T.w[i] + 1.2) * sd);
      poles.push([x, y + 3.6, z, 0.14, 7.2, 0.14]);
      arms.push([x - T.nx[i] * sd * 1.1, y + 7.1, z - T.nz[i] * sd * 1.1, 2.3, 0.14, 0.14, 0, T.ang[i] - Math.PI / 2]);
      heads.push([x - T.nx[i] * sd * 2.2, y + 6.95, z - T.nz[i] * sd * 2.2, 0.9, 0.2, 0.5, 0, T.ang[i] - Math.PI / 2]);
    }
    inst(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshLambertMaterial({ color: 0x8a919c }), poles, true);
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x8a919c }), arms, true);
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xfff6d0 }), heads);
  }

  if (th.ground === 'sand') {
    // Mesas striées au loin (brume chaude grâce au brouillard)
    const mesaTex = D(canvasTex(64, 256, (x, w, h) => {
      const C = ['#c2643a', '#d98a52', '#e9b27a', '#b5532f', '#d4794a', '#f0c38f'];
      for (let y = 0; y < h; y += 8) { x.fillStyle = C[(Math.random() * C.length) | 0]; x.fillRect(0, y, w, 8 + Math.random() * 10); }
    }, true));
    mesaTex.repeat.set(4, 1);
    const mesas = [];
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * 6.28 + rnd(-0.15, 0.15), r = rnd(R + 200, R + 750), h = rnd(55, 130), w = rnd(45, 110);
      mesas.push([cx + Math.cos(a) * r, gy + h / 2, cz + Math.sin(a) * r, w, h, w * rnd(0.6, 1), 0, Math.random() * 6]);
    }
    inst(new THREE.CylinderGeometry(0.8, 1, 1, 24, 1), new THREE.MeshLambertMaterial({ map: mesaTex }), mesas);
    // Cactus, buissons secs, rochers
    const cactus = merged(b => {
      b.t(GP.capsule, 0x3f8f3a, 0, 2.2, 0, 0.9, 3.4, 0.9);
      b.t(GP.capsule, 0x3f8f3a, 0.7, 2.6, 0, 0.55, 1.3, 0.55, 0, 0, -0.2).t(GP.capsule, 0x3f8f3a, 1.0, 3.5, 0, 0.5, 1.2, 0.5);
      b.t(GP.capsule, 0x3f8f3a, -0.65, 1.9, 0, 0.5, 1.1, 0.5, 0, 0, 0.25).t(GP.capsule, 0x3f8f3a, -0.95, 2.6, 0, 0.45, 1.0, 0.45);
      b.t(GP.sphere, 0xf472b6, 0, 4.0, 0, 0.25, 0.2, 0.25);
    });
    const cl = [], bush = [], rocks = [];
    scatter(HQ ? 110 : 55, 6, 140, 2, (x, z) => { const k = rnd(0.8, 1.6); cl.push([x, GH(x, z), z, k, k, k, 0, Math.random() * 6]); });
    scatter(HQ ? 160 : 80, 4, 160, 1.5, (x, z) => { const k = rnd(0.6, 1.4); bush.push([x, GH(x, z) + 0.3 * k, z, k * 1.4, k, k * 1.4, 0, Math.random() * 6, [0x9a8a4a, 0x7d8a3c, 0xa88a50][(Math.random() * 3) | 0]]); });
    scatter(HQ ? 70 : 35, 10, 200, 4, (x, z) => { const k = rnd(1, 6); rocks.push([x, GH(x, z) + k * 0.3, z, k * rnd(1, 1.6), k, k, Math.random(), Math.random() * 6, [0xb5653a, 0xc97a46, 0x9c5530][(Math.random() * 3) | 0]]); });
    inst(cactus, vcol, cl, true);
    inst(lumpGeo(2, 0.14, 3.2, 1), new THREE.MeshLambertMaterial(), bush);
    inst(lumpGeo(2, 0.22, 2.4, 4), new THREE.MeshLambertMaterial(), rocks, true);
    // Panneaux de virage (losange jaune)
    const sp = [], sb = [];
    for (let i = 0; i < N; i += 6) {
      if (T.curv[i] < 0.75 || T.gap[i] || (sp.length && Math.abs(i - sp[sp.length - 1][9]) < 30)) continue;
      const sd = wrapAngle(T.ang[(i + 15) % N] - T.ang[i]) > 0 ? -1 : 1, off = (T.w[i] + 3.2) * sd, x = T.x[i] + T.nx[i] * off, z = T.z[i] + T.nz[i] * off;
      sp.push([x, T.y[i] + 1.4, z, 0.1, 2.8, 0.1, 0, 0, undefined, i]);
      sb.push([x, T.y[i] + 3.1, z, 1.3, 1.3, 0.08, 0, T.ang[i] + Math.PI]);
    }
    inst(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshLambertMaterial({ color: 0x9aa0aa }), sp.map(a => a.slice(0, 8)));
    const signTex = D(canvasTex(64, 64, (x, w) => { x.fillStyle = '#facc15'; x.fillRect(0, 0, w, w); x.strokeStyle = '#111'; x.lineWidth = 5; x.strokeRect(4, 4, w - 8, w - 8); x.fillStyle = '#111'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.fillText('⟳', 32, 46); }));
    const sim = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: signTex }), sb);
    if (sim) { const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 4); sb.forEach((t, i) => { e.set(0, t[7], 0); q.setFromEuler(e).multiply(qz); sim.setMatrixAt(i, m4.compose(p.set(t[0], t[1], t[2]), q, s.set(t[3], t[4], t[5]))); }); }
  } else if (th.ground === 'beach') {
    const palm = merged(b => {
      for (let k = 0; k < 6; k++) b.t(GP.capsule, k & 1 ? 0x8b5e34 : 0xa0703f, k * k * 0.04, 0.9 + k * 1.35, 0, 0.55 - k * 0.03, 1.6, 0.55 - k * 0.03, 0, 0, -0.06 * k);
      const tx = 1.0, ty = 8.6;
      for (let l = 0; l < 7; l++) { const a = l / 7 * 6.28; b.t(GP.cone, l & 1 ? 0x2fae4e : 0x249a3f, tx + Math.cos(a) * 1.6, ty - 0.4, Math.sin(a) * 1.6, 0.7, 3.6, 0.12, Math.PI / 2 - 0.35, -a + Math.PI / 2, 0); }
      for (let c = 0; c < 3; c++) b.t(GP.sphere, 0x5a3a1a, tx + Math.cos(c * 2) * 0.4, ty - 0.5, Math.sin(c * 2) * 0.4, 0.3, 0.3, 0.3);
    });
    const palms = [], umb = [], umbP = [], towels = [], isl = [], boats = [], sails = [];
    scatter(HQ ? 90 : 45, 4, 70, 3, (x, z) => { const k = rnd(0.8, 1.3); palms.push([x, GH(x, z), z, k, k, k, 0, Math.random() * 6]); });
    const UC = [0xef4444, 0xfacc15, 0x3b82f6, 0x22c55e, 0xf472b6, 0xffffff];
    scatter(30, 3, 45, 2.5, (x, z) => {
      const c = UC[(Math.random() * UC.length) | 0];
      const hy = GH(x, z); umb.push([x, hy + 2.6, z, 1.9, 0.8, 1.9, 0, 0, c]); umbP.push([x, hy + 1.3, z, 0.06, 2.6, 0.06]);
      towels.push([x + 1.2, hy + 0.04, z + 0.4, 0.9, 0.05, 1.9, 0, Math.random() * 6, UC[(Math.random() * UC.length) | 0]]);
    });
    for (let k = 0; k < 10; k++) { const a = Math.random() * 6.3, r = R + rnd(180, 600), w = rnd(30, 80); isl.push([cx + Math.cos(a) * r, gy - 2, cz + Math.sin(a) * r, w, rnd(20, 45), w, 0, 0, Math.random() < 0.5 ? 0x3aa655 : 0x2f8f4a]); }
    for (let k = 0; k < 7; k++) { const a = Math.random() * 6.3, r = R + rnd(110, 300), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, ry = Math.random() * 6; boats.push([x, gy - 0.2, z, 2.2, 1, 6, 0, ry]); sails.push([x, gy + 4.5, z, 2.4, 7, 0.2, 0, ry]); }
    inst(palm, vcol, palms, true);
    inst(new THREE.ConeGeometry(1, 1, 10), new THREE.MeshLambertMaterial({ flatShading: true }), umb, true);
    inst(new THREE.CylinderGeometry(1, 1, 1, 5), new THREE.MeshLambertMaterial({ color: 0xeeeeee }), umbP);
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), towels);
    inst(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ flatShading: true }), isl);
    inst(roundedBox(0.3, 2), new THREE.MeshLambertMaterial({ color: 0xffffff }), boats);
    inst(new THREE.ConeGeometry(0.5, 1, 3), new THREE.MeshLambertMaterial({ color: 0xfff3e0 }), sails);
  } else if (th.ground === 'grass') {
    // Prairie / forêt / jardin : arbres ronds, buissons, fleurs, clôtures, collines au loin
    const tree = merged(b => {
      b.t(GP.cyl, 0x7a5232, 0, 1.4, 0, 0.42, 2.8, 0.42);
      b.t(GP.sphere, 0x3fae3a, 0, 4.0, 0, 2.2, 2.0, 2.2).t(GP.sphere, 0x4cc046, 0.9, 4.8, 0.4, 1.5, 1.4, 1.5).t(GP.sphere, 0x36a032, -0.8, 4.6, -0.5, 1.5, 1.4, 1.5);
    });
    const pine = merged(b => { b.t(GP.cyl, 0x6b4a2b, 0, 1, 0, 0.4, 2, 0.4); [[2.2, 3, 3], [1.7, 2.6, 5], [1.2, 2.2, 6.8]].forEach(([r, h, y]) => b.t(GP.cone, 0x2f8f3a, 0, y, 0, r, h, r)); });
    const look = T.look, trees = [], pines = [], bush = [], flowers = [], posts = [], hills = [];
    const nT = (look === 'forest' ? 420 : look === 'garden' ? 70 : 150) * (HQ ? 1 : 0.5);
    scatter(nT, look === 'forest' ? 4 : 8, look === 'forest' ? 90 : 160, 2.5, (x, z) => { const k = rnd(0.8, 1.6), y = GH(x, z); (look === 'forest' && Math.random() < 0.45 ? pines : trees).push([x, y, z, k, k * rnd(0.9, 1.3), k, 0, Math.random() * 6]); });
    scatter((HQ ? 160 : 80), 3, 60, 1.2, (x, z) => { const k = rnd(0.6, 1.3); bush.push([x, GH(x, z) + 0.4 * k, z, k * 1.4, k, k * 1.4, 0, 0, [0x3fae3a, 0x4cc046, 0x2f9a34][(Math.random() * 3) | 0]]); });
    const FC = [0xff4d6d, 0xffd23f, 0xffffff, 0xb36bff, 0xff8a3d, 0x4dc3ff];
    scatter((look === 'garden' ? 900 : 380) * (HQ ? 1 : 0.4), 1.5, look === 'garden' ? 40 : 70, 0.3, (x, z) => { const k = rnd(0.18, 0.3); flowers.push([x, GH(x, z) + 0.25, z, k, k, k, 0, 0, FC[(Math.random() * FC.length) | 0]]); });
    for (let i = 0; i < N; i += 4) { if (T.wall[i] || T.gap[i]) continue; for (const sd of [1, -1]) { const off = (T.w[i] + 6) * sd, x = T.x[i] + T.nx[i] * off, z = T.z[i] + T.nz[i] * off; posts.push([x, GH(x, z) + 0.6, z, 0.18, 1.2, 0.18]); } }
    for (let k = 0; k < 26; k++) { const a = k / 26 * 6.28 + rnd(-0.1, 0.1), r = rnd(R + 260, R + 800), w = rnd(90, 220); hills.push([cx + Math.cos(a) * r, gy - w * 0.3, cz + Math.sin(a) * r, w, rnd(50, 110), w, 0, 0, [0x5cb848, 0x4aa63c, 0x6cc552][k % 3]]); }
    inst(tree, vcol, trees, true); inst(pine, vcol, pines, true);
    inst(lumpGeo(2, 0.12, 3.4, 2), new THREE.MeshLambertMaterial(), bush, true);
    inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ emissive: 0x222222 }), flowers);
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xc98a4b }), posts, true);
    inst(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial(), hills);
  } else if (th.ground === 'city') {
    // Ville de nuit : immeubles aux fenêtres éclairées, ligne d'horizon, barres de néon, pluie (Métropole)
    const winTex = D(canvasTex(64, 128, (x, w, h) => { x.fillStyle = '#1b1830'; x.fillRect(0, 0, w, h); for (let yy = 4; yy < h; yy += 10) for (let xx = 4; xx < w; xx += 10) { const on = Math.random() < 0.45; x.fillStyle = on ? ['#ffe9a3', '#9be7ff', '#ffb3ec'][(Math.random() * 3) | 0] : '#2a2645'; x.fillRect(xx, yy, 6, 6); } }, true));
    winTex.repeat.set(2, 3);
    const bm = new THREE.MeshLambertMaterial({ map: winTex, emissiveMap: winTex, emissive: 0xffffff, emissiveIntensity: 0.85 });
    const blds = [], sky = [], neon = [];
    const NC = [0xff2fb4, 0x21e6ff, 0xfff27a, 0x8a5cff, 0x3dff9b];
    scatter((HQ ? 120 : 60), 22, 150, 14, (x, z) => { const w = rnd(14, 30), h = rnd(24, 95), d = rnd(14, 30), y = GH(x, z); blds.push([x, y + h / 2, z, w, h, d, 0, Math.random() * 6]);
      if (Math.random() < 0.6) neon.push([x, y + h + 0.6, z, w * 0.9, 0.8, 0.8, 0, blds[blds.length - 1][7], NC[(Math.random() * NC.length) | 0]]); });
    for (let k = 0; k < 70; k++) { const a = k / 70 * 6.28, r = rnd(R + 220, R + 520), w = rnd(30, 70), h = rnd(80, 240); sky.push([cx + Math.cos(a) * r, gy + h / 2, cz + Math.sin(a) * r, w, h, w, 0, Math.random() * 6]); }
    inst(new THREE.BoxGeometry(1, 1, 1), bm, blds, true); inst(new THREE.BoxGeometry(1, 1, 1), bm, sky);
    { const nm = new THREE.MeshBasicMaterial(); if (HQ) nm.color.setScalar(2.6); inst(new THREE.BoxGeometry(1, 1, 1), nm, neon); } // > 1 : le halo s'allume
    if (T.look === 'rain') anim.push(dt => { const n = dt * 120 * EMIT; for (let i = 0; i < n; i++) SMOKE.emit(camera.position.x + rnd(-40, 40), camera.position.y + rnd(8, 22), camera.position.z + rnd(-40, 40), 0, -rnd(28, 34), 0, 0x9fc4ff, 0.55, 0.08, 0.9, 0, 0); });
  } else {
    // Neige : sapins enneigés, montagnes au loin, bonhommes de neige, chute de neige
    const pine = merged(b => {
      b.t(GP.cyl, 0x6b4a2b, 0, 0.8, 0, 0.35, 1.6, 0.35);
      [[1.6, 2.4, 3.2], [1.25, 2.2, 4.8], [0.9, 2.0, 6.2]].forEach(([r, h, y]) => { b.t(GP.cone, 0x1f6b45, 0, y, 0, r * 1.6, h, r * 1.6); b.t(GP.cone, 0xf4f8fc, 0, y + h * 0.28, 0, r * 0.9, h * 0.45, r * 0.9); });
    });
    const snowman = merged(b => {
      b.t(GP.sphere, 0xffffff, 0, 0.9, 0, 0.9, 0.85, 0.9).t(GP.sphere, 0xffffff, 0, 2.15, 0, 0.62, 0.6, 0.62).t(GP.sphere, 0xffffff, 0, 3.05, 0, 0.42, 0.42, 0.42);
      b.t(GP.cone, 0xf97316, 0, 3.05, 0.5, 0.08, 0.4, 0.08, Math.PI / 2).ts(GP.sphere, 0x111111, 0.14, 3.15, 0.36, 0.05, 0.05, 0.05);
      b.t(GP.cyl, 0x111111, 0, 3.45, 0, 0.35, 0.1, 0.35).t(GP.cyl, 0x111111, 0, 3.7, 0, 0.25, 0.5, 0.25).t(GP.torus, 0xdc2626, 0, 2.55, 0, 0.5, 0.5, 0.6, Math.PI / 2);
    });
    const trees = [], men = [], mts = [], caps = [];
    scatter(HQ ? 230 : 110, 4, 170, 2.5, (x, z) => { const k = rnd(0.9, 2.0); trees.push([x, GH(x, z), z, k, k, k, 0, Math.random() * 6]); });
    scatter(8, 6, 30, 2, (x, z, i) => men.push([x, GH(x, z), z, 1, 1, 1, 0, T.ang[i] + Math.PI]));
    for (let k = 0; k < 22; k++) {
      const a = k / 22 * 6.28 + rnd(-0.1, 0.1), r = rnd(R + 350, R + 900), w = rnd(140, 280), h = rnd(220, 420), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      mts.push([x, gy + h / 2, z, w, h, w, 0, Math.random() * 6]);
      caps.push([x, gy + h * 0.78, z, w * 0.46, h * 0.44, w * 0.46, 0, mts[k][7]]);
    }
    inst(pine, vcol, trees, true);
    inst(snowman, vcol, men, true);
    inst(mountainGeo(0x7d8aa1, 0xf6f9ff, 0.42), new THREE.MeshLambertMaterial({ vertexColors: true }), mts); // neige incluse dans le modèle
    anim.push((dt) => {
      const n = dt * 45 * EMIT;
      for (let i = 0; i < n; i++) SMOKE.emit(camera.position.x + rnd(-45, 45), camera.position.y + rnd(5, 25), camera.position.z + rnd(-45, 45), rnd(-1, 1), -rnd(2, 4), rnd(-1, 1), 0xffffff, 0.9, 0.35, 6, 0, 0);
    });
  }
}

// ---------- Camions (circulation de l'autoroute) ----------
const TRUCK_COLS = [0xd62828, 0x1d4ed8, 0xf59e0b];
const _truckCache = [];
function truckModel(ci) {
  if (_truckCache[ci]) return _truckCache[ci];
  const b = new ModelBuilder(), C = TRUCK_COLS[ci];
  const pt = (...a) => b.add('paint', ...a);
  pt(GP.rbox, 0x2b2b33, 0, 1.0, 0, 2.3, 0.6, 12.8);
  pt(GP.rbox, C, 0, 2.35, 4.6, 2.6, 2.7, 2.6);
  pt(GP.rbox, C, 0, 1.55, 6.25, 2.5, 1.4, 1.3);
  pt(GP.rbox, 0x1b2a3a, 0, 2.95, 5.92, 2.2, 0.95, 0.12);
  pt(GP.rbox, 0xd0d5dd, 0, 1.5, 6.92, 1.7, 0.95, 0.1);
  b.sym('paint', GP.sphere, 0xfff6c0, 0.95, 1.35, 6.9, 0.2, 0.2, 0.06);
  b.sym('paint', GP.cyl, 0xd0d5dd, 1.25, 3.6, 3.4, 0.12, 2.6, 0.12);
  pt(GP.rbox, 0xeef0f4, 0, 2.6, -1.8, 2.7, 3.3, 9.0);
  pt(GP.rbox, C, 0, 2.0, -1.8, 2.74, 0.35, 8.6);
  for (const z of [5.4, 2.6, -3.6, -5.2]) b.sym('matte', GP.tire, 0x161618, 1.2, 0.58, z, 0.5, 0.58, 0.58);
  return _truckCache[ci] = b.build([], 0);
}

// =================== Décors marquants de chaque circuit ===================
function palmGeo() {
  return withDetail(false, () => {
    const b = new ModelBuilder();
    for (let k = 0; k < 6; k++) b.t(GP.capsule, k & 1 ? 0x8b5e34 : 0xa0703f, k * k * 0.04, 0.9 + k * 1.35, 0, 0.55 - k * 0.03, 1.6, 0.55 - k * 0.03, 0, 0, -0.06 * k);
    for (let l = 0; l < 7; l++) { const a = l / 7 * 6.28; b.t(GP.cone, l & 1 ? 0x2fae4e : 0x249a3f, 1 + Math.cos(a) * 1.6, 8.2, Math.sin(a) * 1.6, 0.7, 3.6, 0.12, Math.PI / 2 - 0.35, -a + Math.PI / 2, 0); }
    return mergeParts(b.parts.toon, 0);
  });
}

function landmarks(T, th, g, D, anim) {
  const N = T.N, gy = th.gy, rnd = (a, b) => a + Math.random() * (b - a), GH = (x, z) => T.groundH ? T.groundH(x, z) : gy;
  const { cx, cz, R } = trackCenter(T);
  const clear = (x, z, r) => { if (cutDist(T, x, z) < r + 4) return false; for (let i = 0; i < N; i += 3) { const dx = T.x[i] - x, dz = T.z[i] - z, m = r + T.w[i] + 3; if (dx * dx + dz * dz < m * m) return false; } return true; };
  const side = (i, off, sd) => ({ x: T.x[i] + T.nx[i] * off * sd, z: T.z[i] + T.nz[i] * off * sd, i });
  const spotNear = (frac, offMin, offMax, r) => {
    for (let t = 0; t < 240; t++) { const i = (Math.round(frac * N) + ((t * 7) % 80) - 40 + N) % N, p = side(i, T.w[i] + rnd(offMin, offMax), t & 1 ? 1 : -1); if (clear(p.x, p.z, r)) return p; }
    return null;
  };
  const mesh = (geo, mat, x, y, z, shadow) => { const m = new THREE.Mesh(D(geo), D(mat)); m.position.set(x, y, z); m.castShadow = shadow !== false && HQ; m.receiveShadow = HQ; g.add(m); return m; };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), eu = new THREE.Euler();
  const inst = (geo, mat, list, shadow) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(D(geo), D(mat), list.length);
    list.forEach((t, i) => { eu.set(t[6] || 0, t[7] || 0, 0); q.setFromEuler(eu); im.setMatrixAt(i, m4.compose(pv.set(t[0], t[1], t[2]), q, sv.set(t[3], t[4], t[5]))); });
    im.castShadow = !!shadow && HQ; im.receiveShadow = HQ; g.add(im); return im;
  };

  if (T.theme === 'sky') {
    // Arcs-en-ciel au-dessus de la route
    const RC = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x3b82f6, 0x6366f1, 0xa855f7];
    const rcM = RC.map(c => D(new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35 })));
    for (const fr of [0.2, 0.72]) {
      let i = Math.round(fr * N) % N, guard = 0;
      while ((T.gap[i] || T.ramp[i] || T.pad[i]) && guard++ < N) i = (i + 3) % N;
      const arch = new THREE.Group();
      RC.forEach((c, k) => arch.add(new THREE.Mesh(D(new THREE.TorusGeometry(T.w[i] + 4 + k * 0.9, 0.48, 6, 40, Math.PI)), rcM[k])));
      arch.position.set(T.x[i], T.y[i], T.z[i]); arch.rotation.y = T.ang[i]; g.add(arch);
    }
    // Montgolfières qui flottent
    const envTex = D(canvasTex(128, 64, (x, w, h) => { const C = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#f472b6', '#ffffff']; for (let k = 0; k < 12; k++) { x.fillStyle = C[k % C.length]; x.fillRect(k * w / 12, 0, w / 12 + 1, h); } }));
    const envM = D(new THREE.MeshLambertMaterial({ map: envTex })), bM = D(new THREE.MeshLambertMaterial({ color: 0x8b5a2b }));
    const envG = D(new THREE.SphereGeometry(7, 18, 12)), bG = D(new THREE.BoxGeometry(3, 2.2, 3)), rG = D(new THREE.CylinderGeometry(0.06, 0.06, 6, 4));
    for (let k = 0; k < (HQ ? 9 : 5); k++) {
      const a = k / 9 * 6.28 + rnd(-0.3, 0.3), r = R + rnd(30, 220), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = rnd(25, 80), ph = Math.random() * 6;
      const b = new THREE.Group(), e = new THREE.Mesh(envG, envM); e.scale.set(1, 1.2, 1); e.position.y = 10; b.add(e, new THREE.Mesh(bG, bM));
      for (const [dx, dz] of [[1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]]) { const rp = new THREE.Mesh(rG, bM); rp.position.set(dx, 3.6, dz); b.add(rp); }
      b.position.set(x, y, z); g.add(b);
      anim.push((dt, now) => { b.position.y = y + Math.sin(now * 0.0006 + ph) * 3; b.rotation.y += dt * 0.05; });
    }
  } else if (T.theme === 'lava') {
    // Coulées de lave sur le volcan (voir buildDecor), lueur du cratère, cristaux d'obsidienne, geysers
    const vx = T.center ? T.center[0] : cx - 20, vz = T.center ? T.center[1] : cz + 10, Hh = 110, rb = 58, rt = 12;
    const fallTex = D(canvasTex(32, 128, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffe066'); gr.addColorStop(0.5, '#ff7a10'); gr.addColorStop(1, '#c2410c'); x.fillStyle = gr; x.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(120,20,0,.5)'; x.fillRect(Math.random() * w, Math.random() * h, 3, 10); } }, true));
    fallTex.repeat.set(1, 3);
    const fm = D(new THREE.MeshBasicMaterial({ map: fallTex, side: THREE.DoubleSide }));
    const slope = Math.atan((rb - rt) / Hh), len = Math.hypot(Hh, rb - rt);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * 6.28 + 0.4, rm = (rb + rt) / 2 + 0.8, p = new THREE.Mesh(D(new THREE.PlaneGeometry(5 + Math.random() * 4, len * 0.92)), fm);
      p.position.set(vx + Math.cos(a) * rm, gy + Hh / 2, vz + Math.sin(a) * rm); p.rotation.order = 'YXZ'; p.rotation.y = Math.PI / 2 - a; p.rotation.x = -slope; g.add(p);
    }
    anim.push(dt => { fallTex.offset.y += dt * 0.35; });
    if (HQ) { const L = new THREE.PointLight(0xff6a20, 1.1, 320, 1.6); L.position.set(vx, gy + Hh + 8, vz); g.add(L); anim.push((dt, now) => { L.intensity = 1.0 + Math.sin(now * 0.007) * 0.15 + Math.random() * 0.1; }); }
    const cr = [];
    for (let k = 0; k < (HQ ? 90 : 45); k++) { const a = Math.random() * 6.28, r = rnd(50, 520), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (!clear(x, z, 4) || Math.hypot(x - vx, z - vz) < rb + 6) continue; const h = rnd(4, 15); cr.push([x, gy + h / 2 - 1, z, h * 0.22, h, h * 0.22, rnd(-0.35, 0.35), Math.random() * 6]); }
    inst(new THREE.ConeGeometry(1, 1, 5), new THREE.MeshPhongMaterial({ color: 0x2b1240, emissive: 0x3a0a55, shininess: 120, specular: 0xd8b4fe, flatShading: true }), cr, true);
    const gey = []; for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28, r = rnd(60, 300), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (clear(x, z, 6)) gey.push([x, z, Math.random() * 4]); }
    anim.push((dt, now) => { for (const G of gey) { const t = (now * 0.001 + G[2]) % 6; if (t < 1.2 && Math.random() < dt * 30 * EMIT) FX.emit(G[0] + rnd(-1, 1), gy + 0.5, G[1] + rnd(-1, 1), rnd(-2, 2), rnd(16, 26), rnd(-2, 2), 0xff8a20, 1, 2, 2.2, 14, 0); } });
  } else if (T.theme === 'desert') {
    // Pyramides au loin, oasis dans l'herbe, virevoltants qui roulent
    const pyrTex = D(canvasTex(64, 64, (x, w) => { x.fillStyle = '#e0b070'; x.fillRect(0, 0, w, w); x.strokeStyle = 'rgba(140,90,40,.5)'; x.lineWidth = 2; for (let y = 4; y < w; y += 8) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } }, true));
    pyrTex.repeat.set(6, 6);
    const pm = D(new THREE.MeshLambertMaterial({ map: pyrTex, flatShading: true }));
    [[R + 150, 0.62, 75], [R + 215, 0.7, 105], [R + 175, 0.79, 58]].forEach(([r, a, h]) => { const an = a * 6.28, p = mesh(new THREE.ConeGeometry(h * 0.85, h, 4), pm, cx + Math.cos(an) * r, gy + h / 2, cz + Math.sin(an) * r); p.rotation.y = Math.PI / 4; });
    let o = null; for (let t = 0; t < 120 && !o; t++) { const x = cx + rnd(-R * 0.5, R * 0.5), z = cz + rnd(-R * 0.5, R * 0.5); if (clear(x, z, 30)) o = { x, z }; }
    if (o) {
      const y = GH(o.x, o.z) + 0.15;
      mesh(new THREE.CircleGeometry(18, 40).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x2bb3c7, shininess: 120, specular: 0xffffff }), o.x, y + 0.05, o.z, false);
      mesh(new THREE.CircleGeometry(26, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7cb342 }), o.x, y, o.z, false);
      const pl = []; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28 + rnd(-0.2, 0.2), r = rnd(19, 24); pl.push([o.x + Math.cos(a) * r, y, o.z + Math.sin(a) * r, 1, rnd(0.8, 1.2), 1, 0, Math.random() * 6]); }
      inst(palmGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }), pl, true);
    }
    const twG = D(new THREE.IcosahedronGeometry(1, 1)), twM = D(new THREE.MeshLambertMaterial({ color: 0x9a7b4f, wireframe: true }));
    for (let k = 0; k < 7; k++) {
      const m = new THREE.Mesh(twG, twM), s = rnd(0.8, 1.4), sp = rnd(3, 6), dir = rnd(0, 6.28); m.scale.setScalar(s); g.add(m);
      let x = cx + rnd(-R, R) * 0.8, z = cz + rnd(-R, R) * 0.8;
      anim.push((dt, now) => {
        x += Math.cos(dir) * sp * dt; z += Math.sin(dir) * sp * dt;
        if (Math.hypot(x - cx, z - cz) > R + 80) { x = cx - Math.cos(dir) * (R + 60); z = cz - Math.sin(dir) * (R + 60); }
        m.position.set(x, GH(x, z) + s + Math.abs(Math.sin(now * 0.004 + k)) * 1.2, z); m.rotation.x += dt * sp / s; m.rotation.z += dt * 0.5;
      });
    }
  } else if (T.theme === 'beach') {
    // Phare sur la falaise, cabanes de plage, ponton
    let top = 0; for (let i = 0; i < N; i++) if (T.y[i] > T.y[top]) top = i;
    let lh = null;
    for (let o = 22; o < 70 && !lh; o += 4) for (const sd of [1, -1]) { const p = side(top, T.w[top] + o, sd); if (Math.hypot(p.x - cx, p.z - cz) > Math.hypot(T.x[top] - cx, T.z[top] - cz) && clear(p.x, p.z, 6)) { lh = p; break; } }
    if (lh) {
      const y = GH(lh.x, lh.z) - 0.5;
      const lt = D(canvasTex(32, 128, (x, w, h) => { for (let k = 0; k < 6; k++) { x.fillStyle = k & 1 ? '#ffffff' : '#e11d48'; x.fillRect(0, k * h / 6, w, h / 6); } }));
      mesh(new THREE.CylinderGeometry(4.5, 5, 3, 16), new THREE.MeshLambertMaterial({ color: 0x9ca3af }), lh.x, y + 1, lh.z);
      mesh(new THREE.CylinderGeometry(2.2, 3.4, 22, 16), new THREE.MeshLambertMaterial({ map: lt }), lh.x, y + 13, lh.z);
      mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.6, 16), new THREE.MeshLambertMaterial({ color: 0x334155 }), lh.x, y + 24.3, lh.z);
      mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.6, 12), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }), lh.x, y + 25.9, lh.z, false);
      mesh(new THREE.ConeGeometry(2.6, 2.4, 16), new THREE.MeshLambertMaterial({ color: 0xe11d48 }), lh.x, y + 28.4, lh.z);
      const beam = new THREE.Mesh(D(new THREE.ConeGeometry(6, 70, 16, 1, true).rotateZ(Math.PI / 2).translate(35, 0, 0)), D(new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })));
      beam.position.set(lh.x, y + 25.9, lh.z); g.add(beam); anim.push(dt => { beam.rotation.y += dt * 0.8; });
    }
    const hutG = D(new THREE.BoxGeometry(3.4, 3.2, 3.4)), roofG = D(new THREE.ConeGeometry(3.2, 1.8, 4).rotateY(Math.PI / 4)), roofM = D(new THREE.MeshLambertMaterial({ color: 0xfff7ed }));
    const HC = [0xf472b6, 0x38bdf8, 0xfacc15, 0x4ade80, 0xfb923c, 0xa78bfa];
    for (let k = 0; k < 8; k++) {
      const p = spotNear((k + 0.3) / 8, 6, 22, 4); if (!p || Math.hypot(p.x - cx, p.z - cz) > R + 45) continue;
      const h = new THREE.Group(), body = new THREE.Mesh(hutG, D(new THREE.MeshLambertMaterial({ color: HC[k % HC.length] }))), roof = new THREE.Mesh(roofG, roofM);
      body.position.y = 1.6; roof.position.y = 4.1; body.castShadow = roof.castShadow = HQ; h.add(body, roof);
      h.position.set(p.x, GH(p.x, p.z), p.z); h.rotation.y = T.ang[p.i]; g.add(h);
    }
    const pa = (lh ? Math.atan2(lh.z - cz, lh.x - cx) : 0) + Math.PI * 0.7, px = cx + Math.cos(pa) * (R + 50), pz = cz + Math.sin(pa) * (R + 50);
    const pier = mesh(new THREE.BoxGeometry(4, 0.4, 60), new THREE.MeshLambertMaterial({ color: 0xa0703f }), px + Math.cos(pa) * 28, gy + 1.2, pz + Math.sin(pa) * 28);
    pier.rotation.y = Math.PI / 2 - pa;
    const posts = []; for (let d = 0; d <= 58; d += 6) for (const s of [-1.8, 1.8]) posts.push([px + Math.cos(pa) * d - Math.sin(pa) * s, gy - 0.5, pz + Math.sin(pa) * d + Math.cos(pa) * s, 0.25, 3.6, 0.25]);
    inst(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), posts, false);
  } else if (T.theme === 'grass') {
    // Moulins à vent qui tournent (prairie), fontaine (jardin)
    const wallM = D(new THREE.MeshLambertMaterial({ color: 0xf6efe4 })), roofM = D(new THREE.MeshLambertMaterial({ color: 0xc0392b })), bladeM = D(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    for (let k = 0; k < (T.look === 'forest' ? 1 : 3); k++) {
      const p = spotNear((k + 0.25) / 3, 30, 70, 9); if (!p) continue;
      const y = GH(p.x, p.z), face = Math.atan2(T.x[p.i] - p.x, T.z[p.i] - p.z);
      mesh(new THREE.CylinderGeometry(3, 4.2, 14, 12), wallM, p.x, y + 7, p.z);
      mesh(new THREE.ConeGeometry(3.6, 4, 12), roofM, p.x, y + 16, p.z);
      const hub = new THREE.Group(); hub.position.set(p.x + Math.sin(face) * 3.4, y + 13, p.z + Math.cos(face) * 3.4); hub.rotation.y = face; g.add(hub);
      const rot = new THREE.Group(); hub.add(rot);
      for (let b = 0; b < 4; b++) { const bl = new THREE.Mesh(D(new THREE.PlaneGeometry(1.6, 7).translate(0, 4, 0)), bladeM); bl.rotation.z = b * Math.PI / 2; rot.add(bl); }
      anim.push(dt => { rot.rotation.z += dt * 0.9; });
    }
    if (T.look === 'garden') {
      let o = null; for (let t = 0; t < 120 && !o; t++) { const x = cx + rnd(-R * 0.5, R * 0.5), z = cz + rnd(-R * 0.5, R * 0.5); if (clear(x, z, 16)) o = { x, z }; }
      if (o) { const y = GH(o.x, o.z); mesh(new THREE.CylinderGeometry(9, 9.5, 1.2, 32), new THREE.MeshLambertMaterial({ color: 0xe8e2d6 }), o.x, y + 0.6, o.z);
        mesh(new THREE.CylinderGeometry(8.4, 8.4, 0.3, 32), new THREE.MeshPhongMaterial({ color: 0x4dc3ff, shininess: 140 }), o.x, y + 1.1, o.z, false);
        mesh(new THREE.CylinderGeometry(0.8, 1.2, 4, 12), new THREE.MeshLambertMaterial({ color: 0xe8e2d6 }), o.x, y + 3, o.z);
        anim.push(() => { if (Math.random() < 0.5 * EMIT) SMOKE.emit(o.x, y + 5, o.z, rnd(-2, 2), rnd(5, 7), rnd(-2, 2), 0xbfe9ff, 0.7, 0.4, 1.2, -9, 0); }); }
    }
  } else if (T.theme === 'night') {
    // Projecteurs qui balaient le ciel
    for (let k = 0; k < 4; k++) {
      const p = spotNear((k + 0.1) / 4, 25, 60, 4); if (!p) continue;
      const y = GH(p.x, p.z), beam = new THREE.Mesh(D(new THREE.ConeGeometry(7, 140, 16, 1, true).translate(0, 70, 0)), D(new THREE.MeshBasicMaterial({ color: [0x21e6ff, 0xff2fb4, 0xfff27a, 0x8a5cff][k], transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })));
      beam.position.set(p.x, y, p.z); g.add(beam); const ph = k * 1.7;
      anim.push((dt, now) => { beam.rotation.z = Math.sin(now * 0.0006 + ph) * 0.45; beam.rotation.x = Math.cos(now * 0.0005 + ph) * 0.3; });
    }
  } else if (T.theme === 'snow') {
    // Chalets éclairés, télésiège qui tourne, lac gelé
    const woodM = D(new THREE.MeshLambertMaterial({ color: 0x8b5a2b })), snowM = D(new THREE.MeshLambertMaterial({ color: 0xf8fbff })), winM = D(new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    const bodyG = D(new THREE.BoxGeometry(6, 4, 5)), roofG = D(new THREE.ConeGeometry(5.2, 3.2, 4).rotateY(Math.PI / 4).scale(1, 1, 0.8)), winG = D(new THREE.BoxGeometry(1.1, 1.1, 0.1)), chG = D(new THREE.BoxGeometry(0.8, 2, 0.8));
    for (let k = 0; k < 8; k++) {
      const p = spotNear((k + 0.15) / 8, 10, 40, 6); if (!p) continue;
      const h = new THREE.Group(), b = new THREE.Mesh(bodyG, woodM), r = new THREE.Mesh(roofG, snowM), c = new THREE.Mesh(chG, woodM);
      b.position.y = 2; r.position.y = 5.6; c.position.set(1.6, 6.4, 0); b.castShadow = r.castShadow = HQ; h.add(b, r, c);
      for (const wx of [-1.5, 1.5]) { const wdw = new THREE.Mesh(winG, winM); wdw.position.set(wx, 2.2, 2.55); h.add(wdw); }
      h.position.set(p.x, GH(p.x, p.z) - 0.2, p.z); h.rotation.y = Math.atan2(T.x[p.i] - p.x, T.z[p.i] - p.z); g.add(h);
    }
    let top = 0, low = 0; for (let i = 0; i < N; i++) { if (T.y[i] > T.y[top]) top = i; if (T.y[i] < T.y[low]) low = i; }
    const A = side(low, T.w[low] + 40, -1), B = side(top, T.w[top] + 40, 1), ya = GH(A.x, A.z), yb = GH(B.x, B.z), PH = 14;
    const pyl = [], cab = [];
    const npy = Math.max(3, Math.round(Math.hypot(B.x - A.x, B.z - A.z) / 45));
    for (let k = 0; k <= npy; k++) { const t = k / npy, x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t; if (!clear(x, z, 1)) continue; const y = GH(x, z); pyl.push([x, y + PH / 2, z, 0.5, PH, 0.5]); pyl.push([x, y + PH, z, 4.4, 0.4, 0.4, 0, Math.atan2(B.z - A.z, B.x - A.x) + Math.PI / 2]); }
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x475569 }), pyl, true);
    const cy = t => ya + (yb - ya) * t + PH;
    for (const s of [-2, 2]) { const pts = []; for (let k = 0; k <= 24; k++) { const t = k / 24, ox = -Math.sin(Math.atan2(B.z - A.z, B.x - A.x)) * s, oz = Math.cos(Math.atan2(B.z - A.z, B.x - A.x)) * s; pts.push(new THREE.Vector3(A.x + (B.x - A.x) * t + ox, cy(t) - Math.sin(t * Math.PI) * 3, A.z + (B.z - A.z) * t + oz)); }
      const ln = new THREE.Line(D(new THREE.BufferGeometry().setFromPoints(pts)), D(new THREE.LineBasicMaterial({ color: 0x1f2937 }))); g.add(ln); }
    const chairG = D(new THREE.BoxGeometry(1.8, 0.3, 1)), chairM = D(new THREE.MeshLambertMaterial({ color: 0xdc2626 })), barG = D(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 4));
    const chairs = [];
    for (let k = 0; k < 12; k++) { const c = new THREE.Group(), s = new THREE.Mesh(chairG, chairM), bar = new THREE.Mesh(barG, D(new THREE.MeshLambertMaterial({ color: 0x1f2937 }))); bar.position.y = 1.1; c.add(s, bar); g.add(c); chairs.push(c); }
    const ang = Math.atan2(B.z - A.z, B.x - A.x);
    anim.push((dt, now) => {
      chairs.forEach((c, k) => { let u = ((now * 0.00003 + k / chairs.length) % 1) * 2, s = 2; if (u > 1) { u = 2 - u; s = -2; }
        c.position.set(A.x + (B.x - A.x) * u - Math.sin(ang) * s, cy(u) - Math.sin(u * Math.PI) * 3 - 2.4, A.z + (B.z - A.z) * u + Math.cos(ang) * s); c.rotation.y = -ang; });
    });
    let o = null; for (let t = 0; t < 120 && !o; t++) { const x = cx + rnd(-R * 0.5, R * 0.5), z = cz + rnd(-R * 0.5, R * 0.5); if (clear(x, z, 26)) o = { x, z }; }
    if (o) mesh(new THREE.CircleGeometry(24, 40).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xbfe6ff, shininess: 160, specular: 0xffffff, transparent: true, opacity: 0.92 }), o.x, GH(o.x, o.z) + 0.12, o.z, false);
  }
}

// =================== Habillage de piste (tous les circuits) ===================
// Portiques à banderoles, tribunes de spectateurs animés au départ, panneaux de virage à chevrons, piles de pneus.
function trackDress(T, th, g, D, anim) {
  const N = T.N, gy = th.gy, GH = (x, z) => T.groundH ? T.groundH(x, z) : gy, rnd = (a, b) => a + Math.random() * (b - a);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), eu = new THREE.Euler(), col = new THREE.Color();
  const inst = (geo, mat, list, shadow) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(D(geo), D(mat), list.length);
    list.forEach((t, i) => { eu.set(t[6] || 0, t[7] || 0, t[9] || 0); q.setFromEuler(eu); im.setMatrixAt(i, m4.compose(pv.set(t[0], t[1], t[2]), q, sv.set(t[3], t[4], t[5]))); if (t[8] !== undefined) im.setColorAt(i, col.setHex(t[8])); });
    im.castShadow = !!shadow && HQ; im.receiveShadow = HQ; g.add(im); return im;
  };
  const busy = i => T.gap[i] || T.ramp[i] || T.pad[i];
  const W1 = th.wall ? th.wall[1] : 0x2b7cff, hex = c => '#' + c.toString(16).padStart(6, '0');
  // --- Portiques à banderoles (tous les ~330 m) ---
  const banTex = D(canvasTex(512, 96, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, hex(W1)); gr.addColorStop(0.5, '#1e1b4b'); gr.addColorStop(1, hex(W1)); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 32; i++) { x.fillStyle = (i & 1) ? '#111' : '#fff'; x.fillRect(i * 16, 0, 16, 10); x.fillStyle = (i & 1) ? '#fff' : '#111'; x.fillRect(i * 16, h - 10, 16, 10); }
    x.fillStyle = '#ffd21f'; x.font = 'italic 900 50px sans-serif'; x.textAlign = 'center'; x.fillText('★ TURBO QUIZ ★', w / 2, 66);
  }));
  const banM = D(new THREE.MeshLambertMaterial({ map: banTex, side: THREE.DoubleSide, emissive: 0x222222 }));
  const pil = [];
  for (let d = 330; d < T.L - 150; d += 330) {
    let i = Math.round(d / T.step) % N, guard = 0; while ((busy(i) || busy((i + 3) % N)) && guard++ < 40) i = (i + 2) % N;
    const w = T.w[i] + 2.4, a = T.ang[i];
    const ban = new THREE.Mesh(D(new THREE.PlaneGeometry(w * 2, 1.9)), banM); ban.position.set(T.x[i], T.y[i] + 7.2, T.z[i]); ban.rotation.y = a; g.add(ban);
    for (const sd of [1, -1]) { const x = T.x[i] + T.nx[i] * w * sd, z = T.z[i] + T.nz[i] * w * sd, base = T.solid ? Math.min(yAt(T, i, w * sd), GH(x, z)) : T.y[i] - 0.2, top = T.y[i] + 8.2;
      pil.push([x, (base + top) / 2, z, 0.55, top - base, 0.55, 0, a, W1]); }
    pil.push([T.x[i], T.y[i] + 8.3, T.z[i], w * 2 + 0.6, 0.35, 0.5, 0, a, 0xd8dde6]);
  }
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), pil, true);
  // --- Panneaux à chevrons à l'extérieur des virages serrés ---
  const chevTex = D(canvasTex(128, 64, (x, w, h) => { x.fillStyle = '#e11d48'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; for (let k = 0; k < 3; k++) { const o = 16 + k * 36; x.beginPath(); x.moveTo(o, 8); x.lineTo(o + 22, h / 2); x.lineTo(o, h - 8); x.lineTo(o + 12, h - 8); x.lineTo(o + 34, h / 2); x.lineTo(o + 12, 8); x.fill(); } }));
  const chevL = [], chevR = [];
  for (let i = 0, last = -99; i < N; i += 3) {
    if (T.curv[i] < 0.65 || busy(i) || !T.wall[i] || i - last < 5) continue;
    const turnL = wrapAngle(T.ang[(i + 8) % N] - T.ang[i]) > 0, sd = turnL ? -1 : 1, off = (T.w[i] + 1.25) * sd; // panneau à l'extérieur
    (turnL ? chevL : chevR).push([T.x[i] + T.nx[i] * off, yAt(T, i, off) + 1.55, T.z[i] + T.nz[i] * off, 2.2, 1.1, 1, 0, T.ang[i] + Math.PI + (turnL ? 0 : Math.PI)]);
    last = i;
  }
  const chevG = new THREE.PlaneGeometry(1, 1);
  inst(chevG, new THREE.MeshLambertMaterial({ map: chevTex, side: THREE.DoubleSide }), chevL);
  const chevG2 = new THREE.PlaneGeometry(1, 1); chevG2.scale(-1, 1, 1);
  inst(chevG2, new THREE.MeshLambertMaterial({ map: chevTex, side: THREE.DoubleSide }), chevR);
  // --- Piles de pneus derrière le mur, aux virages les plus serrés (circuits au sol) ---
  if (T.solid) {
    const tires = [];
    for (let i = 0, last = -99; i < N; i += 2) {
      if (T.curv[i] < 0.9 || busy(i) || i - last < 14) continue;
      const turnL = wrapAngle(T.ang[(i + 8) % N] - T.ang[i]) > 0, sd = turnL ? -1 : 1;
      for (let s = -2; s <= 2; s++) {
        const j = (i + s * 2 + N) % N, off = (T.w[j] + 3.2) * sd, x = T.x[j] + T.nx[j] * off, z = T.z[j] + T.nz[j] * off, y = Math.max(GH(x, z), T.y[j] - 0.4);
        for (let h = 0; h < 3; h++) tires.push([x, y + 0.2 + h * 0.36, z, 0.55, 0.55, 0.9, Math.PI / 2, 0, h === 2 ? W1 : 0x1b1b1f]);
      }
      last = i;
    }
    inst(new THREE.TorusGeometry(0.62, 0.26, 8, 16), new THREE.MeshLambertMaterial(), tires, true);
  }
  // --- Raccourcis : piste en terre + panneau à l'entrée ---
  if (T.cuts.length) {
    const dirt = D(canvasTex(128, 128, (x, w) => { x.fillStyle = '#9a6b3f'; x.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '60,38,20' : '200,160,110'},${Math.random() * 0.35})`; x.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
      x.strokeStyle = 'rgba(50,30,15,.45)'; x.lineWidth = 6; for (const xx of [34, 94]) { x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, w); x.stroke(); } }, true));
    const signTex = D(canvasTex(256, 96, (x, w, h) => { x.fillStyle = '#facc15'; x.fillRect(0, 0, w, h); x.strokeStyle = '#111'; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8);
      x.fillStyle = '#111'; x.font = '900 40px sans-serif'; x.textAlign = 'center'; x.fillText('RACCOURCI ➜', w / 2, 62); }));
    const dm = D(new THREE.MeshLambertMaterial({ map: dirt })), sm = D(new THREE.MeshLambertMaterial({ map: signTex, side: THREE.DoubleSide })), posts = [];
    for (const c of T.cuts) {
      const L = Math.hypot(c.bx - c.ax, c.bz - c.az), ang = Math.atan2(c.bx - c.ax, c.bz - c.az), n = Math.max(2, Math.ceil(L / 3)), pos = [], uv = [];
      const ox = Math.cos(ang) * c.w, oz = -Math.sin(ang) * c.w;
      for (let s = 0; s < n; s++) {
        const t0 = s / n, t1 = (s + 1) / n, P = t => [c.ax + (c.bx - c.ax) * t, c.ay + (c.by - c.ay) * t + 0.04, c.az + (c.bz - c.az) * t];
        const p0 = P(t0), p1 = P(t1), A = [p0[0] - ox, p0[1], p0[2] - oz], B = [p0[0] + ox, p0[1], p0[2] + oz], Cc = [p1[0] + ox, p1[1], p1[2] + oz], Dd = [p1[0] - ox, p1[1], p1[2] - oz];
        pos.push(...A, ...B, ...Cc, ...A, ...Cc, ...Dd); const v0 = t0 * L / 8, v1 = t1 * L / 8; uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
      }
      const geo = D(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, dm); m.receiveShadow = HQ; g.add(m);
      // panneau à l'entrée, face aux pilotes qui arrivent
      const sx = c.ax - Math.sin(T.ang[c.a]) * 6, sz = c.az - Math.cos(T.ang[c.a]) * 6, sy = c.ay;
      const sg = new THREE.Mesh(D(new THREE.PlaneGeometry(4, 1.5)), sm); sg.position.set(sx + ox * 0.9, sy + 2.6, sz + oz * 0.9); sg.rotation.y = T.ang[c.a] + Math.PI; g.add(sg);
      posts.push([sx + ox * 0.9 - Math.cos(T.ang[c.a]) * 1.5, sy + 1, sz + oz * 0.9 + Math.sin(T.ang[c.a]) * 1.5, 0.12, 2, 0.12], [sx + ox * 0.9 + Math.cos(T.ang[c.a]) * 1.5, sy + 1, sz + oz * 0.9 - Math.sin(T.ang[c.a]) * 1.5, 0.12, 2, 0.12]);
    }
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), posts, true);
  }
  // --- Herbe : touffes de brins qui ondulent au vent (prairie, plage, désert) ---
  const GRASS = { grass: [0x2f7d2a, 0x9be05a, 1], beach: [0x7a8a3a, 0xd8d27a, 0.45], sand: [0x6b5a2e, 0xb8a060, 0.3] }[th.ground];
  if (GRASS) {
    const pos = [], colA = [], base = new THREE.Color(GRASS[0]), tip = new THREE.Color(GRASS[1]);
    for (let b = 0; b < 6; b++) { // une touffe = 6 brins (triangles) en éventail
      const a = b / 6 * Math.PI * 2 + 0.3, lean = 0.35, ox = Math.cos(a) * 0.08, oz = Math.sin(a) * 0.08, w = 0.07, h = 0.75 + (b % 3) * 0.2;
      const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      pos.push(ox + px, 0, oz + pz, ox - px, 0, oz - pz, ox + Math.cos(a) * lean, h, oz + Math.sin(a) * lean);
      colA.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3)); gg.computeVertexNormals();
    const list = [], n = Math.round((HQ ? 11000 : 3000) * GRASS[2]);
    let tries = 0;
    while (list.length < n && tries++ < n * 6) {
      const i = (Math.random() * N) | 0, sd = Math.random() < 0.5 ? 1 : -1, off = T.w[i] + 1.6 + Math.pow(Math.random(), 2.2) * 30;
      const x = T.x[i] + T.nx[i] * off * sd, z = T.z[i] + T.nz[i] * off * sd;
      let near = false; for (let o = -24; o <= 24; o += 6) { const j = (i + o + N) % N; if (Math.hypot(T.x[j] - x, T.z[j] - z) < T.w[j] + 1.4) { near = true; break; } }
      if (near || cutDist(T, x, z) < 0.5) continue;
      const k = rnd(0.9, 1.8); list.push([x, GH(x, z), z, k, k * rnd(0.8, 1.3), k, 0, Math.random() * 6]);
    }
    const gm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), GU = { time: { value: 0 } };
    gm.onBeforeCompile = sh => { sh.uniforms.time = GU.time; sh.vertexShader = 'uniform float time;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sway = sin(time * 2.2 + wp.x * 0.15 + wp.z * 0.11) * 0.18 + sin(time * 5.3 + wp.x * 0.7) * 0.05;
      transformed.x += sway * position.y; transformed.z += sway * 0.6 * position.y;`); };
    gm.customProgramCacheKey = () => 'grass';
    const gi = inst(gg, gm, list); if (gi) { gi.receiveShadow = false; T._grass = gi; }
    anim.push((dt, now) => { GU.time.value = now * 0.001; });
  }
  // --- Tribunes au départ, avec une foule qui saute (animée dans le shader) ---
  if (T.solid) {
    const crowd = [], stands = [], CC = [0xef4444, 0xfacc15, 0x3b82f6, 0x22c55e, 0xf472b6, 0xffffff, 0xa855f7, 0xf97316];
    for (const sd of [1, -1]) for (const o of [-18, 0, 18]) {
      const i = (o / T.step + N) % N | 0, off = (T.w[i] + 9) * sd, x = T.x[i] + T.nx[i] * off, z = T.z[i] + T.nz[i] * off, a = T.ang[i];
      let ok = true; for (let j = 0; j < N; j += 3) { const oo = Math.abs(j - i); if (oo < 20 || N - oo < 20) continue; if (Math.hypot(T.x[j] - x, T.z[j] - z) < T.w[j] + 10) { ok = false; break; } }
      if (!ok) continue;
      const y0 = Math.max(GH(x, z), T.y[i] - 0.3);
      for (let r = 0; r < 4; r++) {
        const rx = x + T.nx[i] * sd * r * 1.6, rz = z + T.nz[i] * sd * r * 1.6, ry = y0 + 0.5 + r * 0.9;
        stands.push([rx, ry - 0.25 + 0.0, rz, 17, 0.5 + r * 0.0, 1.6, 0, a, 0x9aa3b5]);
        for (let p = -7; p <= 7; p++) {
          if (Math.random() < 0.12) continue;
          const px = rx + Math.sin(a) * p * 1.1, pz = rz + Math.cos(a) * p * 1.1;
          crowd.push([px, ry + 0.45, pz, 0.24, 0.36, 0.24, 0, 0, CC[(Math.random() * CC.length) | 0]]);
        }
      }
      stands.push([x + T.nx[i] * sd * 3.2, y0 + 5.6, z + T.nz[i] * sd * 3.2, 18, 0.25, 7.5, sd * 0.15, a, W1]); // toit
    }
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), stands, true);
    const cm = new THREE.MeshLambertMaterial(), U = { time: { value: 0 } };
    if (renderer.capabilities.isWebGL2) cm.onBeforeCompile = sh => { sh.uniforms.time = U.time; sh.vertexShader = 'uniform float time;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  float ph = float(gl_InstanceID) * 1.7; transformed.y += abs(sin(time * 7.0 + ph)) * 0.35 * step(0.5, fract(ph * 0.37));'); };
    cm.customProgramCacheKey = () => 'crowd';
    inst(new THREE.CapsuleGeometry(1, 1, 3, 8), cm, crowd);
    anim.push((dt, now) => { U.time.value = now * 0.001; });
  }
}
