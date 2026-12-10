'use strict';
// =================== Interface des menus (refonte) ===================
// Pilules du menu, cartes « Créer / Rejoindre / Commandes », cylindrée et circuits en écussons et cartes,
// portraits 3D des pilotes et des karts, code secret. Les <select> d'origine restent la source de vérité
// (cachés) : le reste du jeu ne change pas.

// ---------- Menu d'accueil : pilules + cartes latérales ----------
const HOME = { focus: 0, card: null };
const homePills = () => [...document.querySelectorAll('#homeMenu .pill')];
function homeFocus(i) {
  const ps = homePills(); HOME.focus = (i + ps.length) % ps.length;
  ps.forEach((p, k) => p.classList.toggle('focus', k === HOME.focus));
}
function openCard(name) {
  HOME.card = name;
  for (const id of ['homeCreate', 'homeJoin', 'homeHelp']) $('#' + id).classList.toggle('hidden', id !== 'home' + name[0].toUpperCase() + name.slice(1));
}
function closeCard() { HOME.card = null; for (const id of ['homeCreate', 'homeJoin', 'homeHelp']) $('#' + id).classList.add('hidden'); }
function homeGo(what) {
  if (what === 'settings') { closeCard(); if (typeof openMenu === 'function') openMenu(); return; }
  openCard(what);
  if (what === 'join') setTimeout(() => $('#joinCode').focus(), 30);
  sfx('item');
}
homePills().forEach((p, i) => {
  p.onmouseenter = () => homeFocus(i);
  p.onclick = () => { homeFocus(i); homeGo(p.dataset.go); };
});
homeFocus(0); openCard('create');

const homeVisible = () => !$('#home').classList.contains('hidden');
const lobbyVisible = () => !$('#lobby').classList.contains('hidden');
// La boucle de rendu affiche ton pilote en 3D derrière les menus
function menuPreview() {
  if (!homeVisible() && !lobbyVisible()) { PV.offX = 0.22; return false; }
  setPreview(myPick, false);
  PV.offX = homeVisible() ? 0.06 : 0.3; // accueil : entre le menu et la carte ; salon : derrière la carte centrale
  return true;
}

// ---------- Cylindrée, circuits, tours, bots : synchronisés avec les <select> ----------
const CC_STYLE = { 50: ['#22c55e', '50'], 100: ['#3b82f6', '100'], 150: ['#ef4444', '150'], 200: ['#a855f7', '200'] };
const TRACK_ICON = { nuages: '☁️', volcan: '🌋', desert: '🌵', plage: '🌴', neige: '🏔️', prairie: '🌼', foret: '🌲', jardin: '🌷', canyon: '🏜️', lagon: '🐠',
  glacier: '🧊', ville: '🌃', metropole: '🏙️', chateau: '🏰', fournaise: '🔥', crepuscule: '🌅' };
const CUP_ICON = { feuille: '🍃', etoile: '⭐', eclair: '⚡', couronne: '👑', libre: '🏁' };
const TRACK_INFO = {
  nuages: 'Un 8 dans le ciel : sous le pont, puis par-dessus, entre les arcs-en-ciel.', volcan: 'Grimpe en spirale autour du volcan, puis saute au-dessus de la lave.',
  desert: 'Autoroute, dunes et camions, canyon à franchir en planeur.', plage: 'Route côtière, falaise du phare et bras de mer à survoler.', neige: 'Lacets jusqu\'au sommet, descente rapide et crevasse.',
  prairie: 'Collines vertes, moulins et champs de fleurs.', foret: 'Sous-bois épais, troncs géants et virages en S.', jardin: 'Allées fleuries, haies et fontaines.',
  canyon: 'Gorges rouges, mesas et saut au-dessus du ravin.', lagon: 'Eau turquoise, récifs et pontons.', glacier: 'Montée sur la glace bleue, descente vertigineuse.',
  ville: 'Avenues illuminées et néons la nuit.', metropole: 'Ponts, gratte-ciel et pluie de néons.', chateau: 'Remparts flottants au-dessus des nuages.',
  fournaise: 'Ponts suspendus au-dessus d\'un lac de lave.', crepuscule: 'Route céleste au coucher du soleil.'
};
// Listes de circuits générées depuis TRACK_DEFS (plus besoin de les écrire dans index.html)
for (const id of ['cTrack', 'sTrack']) { const sel = document.getElementById(id), v = sel.value; sel.innerHTML = Object.keys(TRACK_DEFS).map(k => `<option value="${k}">${TRACK_DEFS[k].name}</option>`).join(''); sel.value = TRACK_DEFS[v] ? v : 'prairie'; }
// Coupe choisie : la liste des circuits montre ses 4 courses (numérotées), sinon tous les circuits
const cupSelFor = id => document.getElementById(id === 'cTrack' ? 'cCup' : 'sCup');
for (const id of ['cCup']) document.getElementById(id).addEventListener('change', e => { const c = cupOf(e.target.value); if (c) document.getElementById('cTrack').value = c.tracks[0]; syncPickers(true); });
{ const c = cupOf(document.getElementById('cCup').value); if (c) document.getElementById('cTrack').value = c.tracks[0]; }
function setSel(sel, v) { if (sel.disabled || sel.value === v) return; sel.value = v; sel.dispatchEvent(new Event('change')); syncPickers(true); sfx('item'); }
function buildPicker(box) {
  const sel = document.getElementById(box.dataset.for), opts = [...sel.options];
  box.innerHTML = '';
  if (box.classList.contains('ccrow')) {
    for (const o of opts) {
      const [col, n] = CC_STYLE[o.value] || ['#64748b', o.value];
      const d = document.createElement('div'); d.className = 'ccpill'; d.dataset.v = o.value;
      d.innerHTML = `<span class="badge" style="background:${col}">${n}</span>${o.textContent}`;
      d.onclick = () => setSel(sel, o.value); box.appendChild(d);
    }
  } else if (box.classList.contains('emblems')) {
    const isCup = box.classList.contains('cups'), cup = !isCup && cupOf(cupSelFor(sel.id).value);
    box.dataset.cup = cup ? cup.key : '';
    for (const o of (cup ? cup.tracks.map(k => opts.find(x => x.value === k)) : opts)) {
      const d = document.createElement('div'); d.className = 'emblem' + (isCup ? ' cup' : ''); d.dataset.v = o.value; d.title = o.textContent;
      d.innerHTML = (isCup ? CUP_ICON[o.value] : TRACK_ICON[o.value]) || '🏁';
      if (cup) { d.innerHTML += `<sup>${cup.tracks.indexOf(o.value) + 1}</sup>`; d.onclick = () => {}; d.classList.add('ro'); }
      else d.onclick = () => setSel(sel, o.value);
      box.appendChild(d);
    }
  } else if (box.classList.contains('chips')) {
    for (const o of opts) {
      const d = document.createElement('div'); d.className = 'chip'; d.dataset.v = o.value;
      d.textContent = o.textContent; d.onclick = () => setSel(sel, o.value); box.appendChild(d);
    }
  }
}
// Vignette d'un circuit : le tracé vu de dessus, aux couleurs de son thème
const TRACK_COL = { sky: ['#bfeaff', '#7cc8f0'], lava: ['#5a1d10', '#2a0d07'], desert: ['#f2cf86', '#d9a957'], beach: ['#5fd6ea', '#f6e2a8'], snow: ['#eef6ff', '#bcd6ee'], grass: ['#a7e36a', '#4fa83a'], night: ['#3b2a78', '#120c2e'] };
const _thumbs = {};
function trackThumb(key) {
  if (_thumbs[key]) return _thumbs[key];
  const T = buildTrack(key), c = document.createElement('canvas'); c.width = 300; c.height = 192;
  const g = c.getContext('2d'), [a, b] = TRACK_COL[T.theme] || ['#9ad', '#579'];
  const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < T.N; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
  const s = Math.min((c.width - 40) / (x1 - x0), (c.height - 36) / (z1 - z0)), ox = (c.width - (x1 - x0) * s) / 2, oz = (c.height - (z1 - z0) * s) / 2;
  const P = i => [ox + (T.x[i] - x0) * s, c.height - (oz + (T.z[i] - z0) * s)];
  const path = () => { g.beginPath(); for (let i = 0; i <= T.N; i++) { const [x, y] = P(i % T.N); i ? g.lineTo(x, y) : g.moveTo(x, y); } };
  g.lineJoin = 'round';
  path(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 16; g.stroke();
  path(); g.strokeStyle = '#fff'; g.lineWidth = 12; g.stroke();
  path(); g.strokeStyle = '#3a4152'; g.lineWidth = 8; g.stroke();
  for (let i = 0; i < T.N; i++) if (T.gap[i]) { const [x, y] = P(i); g.fillStyle = '#111'; g.fillRect(x - 4, y - 4, 8, 8); }
  const [sx, sy] = P(0); g.fillStyle = '#ffd21f'; g.beginPath(); g.arc(sx, sy, 7, 0, 7); g.fill(); g.strokeStyle = '#13224f'; g.lineWidth = 3; g.stroke();
  return (_thumbs[key] = c.toDataURL());
}
function syncPickers(force) {
  for (const box of document.querySelectorAll('[data-for]')) {
    const sel = document.getElementById(box.dataset.for);
    if (!sel) continue;
    if (box.classList.contains('emblems') && !box.classList.contains('cups') && (box.dataset.cup || '') !== ((cupOf(cupSelFor(sel.id).value) || {}).key || '')) box.innerHTML = '';
    if (!box.children.length && !box.classList.contains('trackcard')) buildPicker(box);
    const v = sel.value, dis = sel.disabled;
    if (box.classList.contains('trackcard')) {
      if (force || box.dataset.v !== v) {
        box.dataset.v = v;
        box.innerHTML = `<img src="${trackThumb(v)}" alt="" style="width:150px;height:96px;border-radius:10px;display:block">` +
          `<div><b>${TRACK_ICON[v] || ''} ${sel.options[sel.selectedIndex].textContent}</b><small>${TRACK_INFO[v] || ''}</small></div>`;
      }
      continue;
    }
    for (const d of box.children) { d.classList.toggle('on', d.dataset.v === v); d.classList.toggle('disabled', dis); }
  }
}
// Le salon met à jour les <select> à distance (message de l'hôte) : on resynchronise souvent, c'est léger
setInterval(() => { if (homeVisible() || lobbyVisible()) syncPickers(false); }, 250);
syncPickers(true);

// Ligne « Graphismes » ajoutée à la carte Créer (le <select> #quality est caché)
(function () {
  const row = document.createElement('div'); row.className = 'chiprow';
  row.innerHTML = '<span>Image</span><div class="chips" data-for="quality"></div>';
  const rows = document.querySelectorAll('#homeCreate .chiprow'); rows[rows.length - 1].after(row); syncPickers(true);
})();

// ---------- Clavier sur l'accueil ----------
// Code secret : ← ← → → ↑ ↓ ↑ ↓ (clavier ou croix de la manette) sur le menu d'accueil
const SECRET = ['L', 'L', 'R', 'R', 'U', 'D', 'U', 'D'];
let secretBuf = [];
function secretPush(k) {
  secretBuf.push(k); if (secretBuf.length > SECRET.length) secretBuf.shift();
  if (secretBuf.join() === SECRET.join()) { secretBuf = []; unlockSkin('sweetiefox', 0, 1); }
}
function unlockSkin(key, c, s) {
  const list = (localStorage.getItem('tqk_skins') || '').split(',').filter(Boolean);
  const fresh = !list.includes(key);
  if (fresh) { list.push(key); localStorage.setItem('tqk_skins', list.join(',')); }
  myPick.c = c; myPick.s = s; savePick();
  toast(fresh ? '🖤🧡 Skin secret débloqué : SweetieFox ! (Rox → Skin)' : '🖤🧡 SweetieFox équipé !');
  sfx('ultra'); PORTRAITS.dirty = true;
}
window.addEventListener('keydown', e => {
  if (!homeVisible() || (typeof MENU !== 'undefined' && MENU.open)) return;
  const k = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' }[e.code];
  if (k && e.target.tagName !== 'INPUT') secretPush(k);
  if (e.target.tagName === 'INPUT') { if (e.code === 'Escape') { e.target.blur(); e.stopImmediatePropagation(); } return; }
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { e.preventDefault(); homeFocus(HOME.focus + (e.code === 'ArrowUp' ? -1 : 1)); sfx('count'); }
  else if (e.code === 'Enter') {
    e.preventDefault();
    const go = homePills()[HOME.focus].dataset.go;
    if (HOME.card === 'create' && go === 'create') { $('#btnCreate').click(); return; }
    homeGo(go);
  } else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && HOME.card === 'create') {
    e.preventDefault();
    const sel = $('#cTrack'), n = sel.options.length; setSel(sel, sel.options[(sel.selectedIndex + (e.code === 'ArrowLeft' ? -1 : 1) + n) % n].value);
  } else if (e.code === 'Escape' && HOME.card && HOME.card !== 'create') { e.preventDefault(); e.stopImmediatePropagation(); openCard('create'); homeFocus(0); }
}, true);

// Manette sur l'accueil : croix haut/bas = choisir, A = valider (et le code secret à la croix)
let padPrev = [];
(function padLoop() {
  requestAnimationFrame(padLoop);
  if (!homeVisible() || (typeof MENU !== 'undefined' && MENU.open)) return;
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (!gp) return;
  const b = gp.buttons.map(x => x.pressed), was = i => padPrev[i], now = i => b[i] && !was(i);
  if (now(12)) { homeFocus(HOME.focus - 1); secretPush('U'); }
  if (now(13)) { homeFocus(HOME.focus + 1); secretPush('D'); }
  if (now(14)) { secretPush('L'); } if (now(15)) { secretPush('R'); }
  if (now(0)) { const go = homePills()[HOME.focus].dataset.go; if (HOME.card === 'create' && go === 'create') $('#btnCreate').click(); else homeGo(go); }
  padPrev = b;
})();

// ---------- Portraits 3D (cartes de la sélection) ----------
// Rendus une fois, hors écran, pendant les menus, puis gardés en mémoire (images).
const PORTRAITS = { c: [], k: [], w: [], g: [], dirty: false, r: null };
function portraitURL(kind, i) { return (PORTRAITS[kind] || [])[i] || null; }
function portraitRenderer() {
  if (PORTRAITS.r) return PORTRAITS.r;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(192, 192); r.setPixelRatio(1);
  r.outputEncoding = renderer.outputEncoding; r.toneMapping = renderer.toneMapping; r.toneMappingExposure = renderer.toneMappingExposure;
  const s = new THREE.Scene();
  if (HQ && typeof makeSkyEnv === 'function') s.environment = makeSkyEnv(0x6a8cff, 0xdfe8ff, 0x22284a, 0xfff4dd, 0x3a4270).texture;
  s.add(new THREE.HemisphereLight(0xeef4ff, 0x30344a, 0.7));
  const k = new THREE.DirectionalLight(0xffffff, 1.0); k.position.set(3, 6, 6); s.add(k);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  return (PORTRAITS.r = { r, s, cam });
}
function shoot(obj, pos, look) {
  const P = portraitRenderer(); P.s.add(obj);
  P.cam.position.set(...pos); P.cam.lookAt(...look); P.r.render(P.s, P.cam);
  const url = P.r.domElement.toDataURL('image/png'); P.s.remove(obj); return url;
}
const PORTRAIT_JOBS = [];
function queuePortraits() {
  PORTRAIT_JOBS.length = 0;
  CHARS.forEach((_, c) => PORTRAIT_JOBS.push(() => { const d = makeDriver(c, true, 0); PORTRAITS.c[c] = shoot(d, [0.55, 1.75, 2.6], [0, 1.6, 0]); }));
  for (const c in SKINS) SKINS[c].forEach((_, s) => PORTRAIT_JOBS.push(() => {
    (PORTRAITS['s' + c] = PORTRAITS['s' + c] || [])[s] = shoot(makeDriver(+c, true, s), [0.55, 1.75, 2.6], [0, 1.6, 0]);
  }));
  VEHICLES.forEach(k => PORTRAIT_JOBS.push(() => { PORTRAITS.k[k] = shoot(meshesFrom(kartModel(k, 0, true), false), [4.6, 2.6, 5.2], [0, 0.6, 0]); }));
  WHEELS.forEach((_, w) => PORTRAIT_JOBS.push(() => { PORTRAITS.w[w] = shoot(meshesFrom(kartModel(0, w, true), false), [3.4, 0.9, 2.6], [0.9, 0.4, 0.9]); }));
  GLIDERS.forEach((_, gi) => PORTRAIT_JOBS.push(() => {
    const v = makeRacer({ kart: 0, wheel: 0, char: myPick.c, glider: gi, skin: myPick.s | 0 }); v.glider.visible = true;
    PORTRAITS.g[gi] = shoot(v.group, [0, 6, -7.5], [0, 2.2, 0]);
  }));
}
queuePortraits();
(function portraitLoop() {
  const later = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 40));
  const run = () => {
    if (PORTRAITS.dirty) { PORTRAITS.dirty = false; queuePortraits(); }
    if (typeof R !== 'undefined' && R) return setTimeout(run, 1500); // jamais pendant la course (ni l'intro, ni le compte à rebours)
    const t0 = performance.now(); let did = 0;
    while (PORTRAIT_JOBS.length && performance.now() - t0 < 30) { try { PORTRAIT_JOBS.shift()(); did++; } catch (e) { console.warn('portrait', e); } }
    if (did && SEL.active) renderSelect();
    if (PORTRAIT_JOBS.length) later(run); else setTimeout(run, 1000);
  };
  setTimeout(run, 1200);
})();
