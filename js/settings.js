'use strict';
// =================== Menu Réglages, pause (solo), overlay de performances, résolution dynamique ===================
// Idées reprises du projet MKW-THWOMP (menu de réglages façon console, overlay avec 1 % / 0,1 % bas,
// mise à l'échelle de la résolution) mais entièrement recodées pour ce jeu navigateur.

const CFG = Object.assign({ scale: 'auto', fps: 120, fov: 71, sfx: 0.8, rumble: true, perf: false, parts: 1 },
  (() => { try { return JSON.parse(localStorage.getItem('tqk_cfg') || '{}'); } catch (e) { return {}; } })());
// v2 : la limite par défaut passe de 60 à 120 images/s (un réglage enregistré à 60 par l'ancienne version suit)
if (!CFG.v) { if (CFG.fps === 60) CFG.fps = 120; CFG.v = 2; }
function saveCfg() { localStorage.setItem('tqk_cfg', JSON.stringify(CFG)); }

// ---------- Résolution de rendu ----------
const BASE_PR = Math.min(window.devicePixelRatio, HQ ? 2 : 1);
let renderScale = CFG.scale === 'auto' ? 1 : CFG.scale;
// Le changement de taille est appliqué au début de l'image suivante, AVANT de dessiner : redimensionner le canevas
// après l'avoir dessiné l'efface, et l'écran affichait alors une image noire.
let _scalePending = false;
function applyScale(s) { renderScale = Math.max(0.5, Math.min(1, s)); _scalePending = true; }
function flushScale() { if (!_scalePending) return; _scalePending = false; renderer.setPixelRatio(BASE_PR * renderScale); resize(); }
applyScale(renderScale); flushScale();
EMIT = (HQ ? 1 : 0.5) * CFG.parts;

// ---------- Mesures de performances ----------
const PERF = { times: new Float32Array(1200), n: 0, i: 0, last: 0, work: 0, workAvg: 8, autoT: 0, low: 0, el: null };
function perfFrame(t) {
  if (PERF.last) { PERF.times[PERF.i] = t - PERF.last; PERF.i = (PERF.i + 1) % PERF.times.length; PERF.n = Math.min(PERF.n + 1, PERF.times.length); }
  PERF.last = t;
}
// Temps de travail réel d'une image (calcul + envoi au GPU), indépendant de la synchro écran
function perfWork(ms, t) {
  PERF.workAvg += (ms - PERF.workAvg) * 0.05;
  // Résolution auto : baisse si on n'arrive plus à suivre, remonte quand il y a de la marge
  if (CFG.scale !== 'auto' || !R || t - PERF.autoT < 500) return;
  PERF.autoT = t;
  if (!R.t0) R.t0 = t;
  if (t - R.t0 < 3000) return; // début de course : compilation des shaders = saccades normales, on attend
  // Objectif = la limite choisie, mais jamais plus vite que l'écran (un écran 60 Hz ne peut pas afficher 120 FPS :
  // sans ça, la résolution baisserait pour rien)
  const target = Math.max(CFG.fps ? 1000 / CFG.fps : 0, screenMs()), recent = medFrame(30);
  if (document.hidden || recent > 120) return; // onglet en arrière-plan : mesures faussées, on ne touche à rien
  // Si la baisse précédente n'a rien changé, la lenteur ne vient pas du GPU (écran limité, onglet ralenti…) :
  // on remet la résolution et on arrête d'essayer pendant 20 s.
  if (PERF.tried) {
    const helped = recent < PERF.tried.med * 0.9; const prev = PERF.tried.scale; PERF.tried = null;
    if (!helped) { applyScale(prev); PERF.noAuto = t; return; }
  }
  if (PERF.noAuto && t - PERF.noAuto < 60000) return;
  // on ne baisse qu'après deux mesures lentes d'affilée (évite les allers-retours 100 % ↔ 90 %)
  const slow = recent > Math.max(target * 1.15, 1000 / 55); // on ne sacrifie la netteté que si on passe sous ~55 images/s PERF.slowN = slow ? (PERF.slowN || 0) + 1 : 0;
  if (slow && PERF.slowN >= 2 && renderScale > 0.5) { PERF.slowN = 0; PERF.tried = { med: recent, scale: renderScale }; applyScale(renderScale - 0.1); PERF.low = t; }
  else if (!slow && PERF.workAvg < target * 0.5 && recent < target * 1.05 && t - PERF.low > 8000 && renderScale < 1) applyScale(renderScale + 0.1);
}
// Fréquence de l'écran : plus petit écart médian entre deux rappels requestAnimationFrame (avant la limite d'images)
const SCREEN = { last: 0, d: [], ms: 1000 / 60 };
function screenTick(t) {
  if (SCREEN.last) { const d = t - SCREEN.last; if (d > 2 && d < 50) { SCREEN.d.push(d); if (SCREEN.d.length >= 60) { SCREEN.d.sort((a, b) => a - b); SCREEN.ms = SCREEN.d[30]; SCREEN.d.length = 0; } } }
  SCREEN.last = t;
}
function screenMs() { return SCREEN.ms; }
function medFrame(n) {
  n = Math.min(n, PERF.n); if (!n) return 16.7;
  const a = []; for (let k = 1; k <= n; k++) a.push(PERF.times[(PERF.i - k + PERF.times.length) % PERF.times.length]);
  return a.sort((x, y) => x - y)[n >> 1];
}
function avgFrame(n) {
  n = Math.min(n, PERF.n); if (!n) return 16.7;
  let s = 0; for (let k = 1; k <= n; k++) s += PERF.times[(PERF.i - k + PERF.times.length) % PERF.times.length];
  return s / n;
}
function updatePerfOverlay() {
  const el = $('#perf');
  el.classList.toggle('hidden', !CFG.perf);
  if (!CFG.perf || !PERF.n) return;
  const arr = Array.from(PERF.times.subarray(0, PERF.n)).sort((a, b) => a - b);
  const pct = q => arr[Math.min(arr.length - 1, Math.floor(arr.length * q))];
  const avg = avgFrame(60), info = renderer.info.render;
  el.innerHTML = `<b>${Math.round(1000 / avg)}</b> FPS · ${avg.toFixed(1)} ms<br>` +
    `1 % bas : ${Math.round(1000 / pct(0.99))} · 0,1 % bas : ${Math.round(1000 / pct(0.999))}<br>` +
    `Calcul : ${PERF.workAvg.toFixed(1)} ms · Appels : ${info.calls} · Triangles : ${(info.triangles / 1000).toFixed(0)} k<br>` +
    `Rendu : ${renderer.domElement.width}×${renderer.domElement.height} (${Math.round(renderScale * 100)} %${CFG.scale === 'auto' ? ' auto' : ''}) · ${QUALITY === 'high' ? 'Élevé' : 'Bas'}`;
}
setInterval(updatePerfOverlay, 250);

// ---------- Menu Réglages ----------
const MENU = { open: false, paused: false, pauseStart: 0, row: 0, stickY: 0, stickX: 0 };
const pct = v => Math.round(v * 100) + ' %';
const SETTINGS_ROWS = [
  { label: 'Qualité graphique', get: () => QUALITY === 'high' ? 'Élevée' : 'Basse', adj: () => { localStorage.setItem('tqk_q', HQ ? 'low' : 'high'); location.reload(); }, note: 'recharge la page' },
  { label: 'Résolution de rendu', get: () => CFG.scale === 'auto' ? `Auto (${pct(renderScale)})` : pct(CFG.scale),
    adj: d => { const L = [0.5, 0.6, 0.7, 0.8, 0.9, 1, "auto"]; let i = L.indexOf(CFG.scale); i = (i + d + L.length) % L.length; CFG.scale = L[i]; applyScale(CFG.scale === 'auto' ? renderScale : CFG.scale); } },
  { label: 'Limite d\'images', get: () => CFG.fps ? CFG.fps + ' FPS' : 'Illimitée', adj: d => { const L = [30, 60, 120, 0]; CFG.fps = L[(L.indexOf(CFG.fps) + d + L.length) % L.length]; } },
  { label: 'Champ de vision', get: () => CFG.fov + '°', adj: d => { CFG.fov = Math.max(60, Math.min(90, CFG.fov + d * 3)); } },
  { label: 'Effets de lumière (halo, étalonnage)', get: () => !HQ ? 'Indispo. (qualité basse)' : CFG.post !== false ? 'Oui' : 'Non', adj: () => { if (!HQ) return; CFG.post = CFG.post === false; POST.on = CFG.post; } },
  { label: 'Particules', get: () => ['Aucune', 'Réduites', 'Normales'][Math.round(CFG.parts * 2)], adj: d => { CFG.parts = Math.max(0, Math.min(1, CFG.parts + d * 0.5)); EMIT = (HQ ? 1 : 0.5) * CFG.parts; } },
  { label: 'Volume des effets', get: () => pct(CFG.sfx), adj: d => { CFG.sfx = Math.max(0, Math.min(1, Math.round((CFG.sfx + d * 0.1) * 10) / 10)); sfx('item'); } },
  { label: 'Volume de la musique', get: () => pct(CFG.music), adj: d => { CFG.music = Math.max(0, Math.min(1, Math.round((CFG.music + d * 0.1) * 10) / 10)); musicVolumes(); } },
  { label: 'Volume des ambiances', get: () => pct(CFG.amb), adj: d => { CFG.amb = Math.max(0, Math.min(1, Math.round((CFG.amb + d * 0.1) * 10) / 10)); musicVolumes(); } },
  { label: 'Vibrations manette', get: () => CFG.rumble ? 'Oui' : 'Non', adj: () => { CFG.rumble = !CFG.rumble; if (CFG.rumble) rumble(200, 0.6, 0.6); } },
  { label: 'Afficher les performances', get: () => CFG.perf ? 'Oui' : 'Non', adj: () => { CFG.perf = !CFG.perf; updatePerfOverlay(); }, note: 'F2' },
  { label: 'Reprendre', btn: () => closeMenu() },
  { label: 'Quitter la partie', btn: () => { closeMenu(); quitToHome(''); }, danger: true, inRace: true }
];
function menuRows() { return SETTINGS_ROWS.filter(r => !r.inRace || R || lobby); }
function renderMenu() {
  const rows = menuRows();
  MENU.row = Math.max(0, Math.min(rows.length - 1, MENU.row));
  $('#setRows').innerHTML = rows.map((r, i) => r.btn
    ? `<button class="setbtn${r.danger ? ' danger' : ''}${i === MENU.row ? ' focus' : ''}" data-i="${i}">${r.label}</button>`
    : `<div class="setrow${i === MENU.row ? ' focus' : ''}" data-i="${i}"><span>${r.label}${r.note ? ` <small>${r.note}</small>` : ''}</span>` +
      `<span class="setval"><button class="arr" data-d="-1" data-i="${i}">‹</button><b>${r.get()}</b><button class="arr" data-d="1" data-i="${i}">›</button></span></div>`).join('');
  $('#setPause').classList.toggle('hidden', !MENU.paused);
}
function menuActivate(i, d) {
  const r = menuRows()[i]; if (!r) return;
  if (r.btn) r.btn(); else { r.adj(d || 1); saveCfg(); renderMenu(); }
}
function openMenu() {
  if (MENU.open) return;
  MENU.open = true; MENU.row = 0; keys.clear();
  // Pause seulement en solo (sinon la course continue pour les autres joueurs)
  if (isHost && host && host.members.size === 1 && (host.state === 'race' || host.state === 'countdown')) {
    MENU.paused = true; MENU.pauseStart = performance.now(); host.paused = true;
  }
  renderMenu();
  $('#settings').classList.remove('hidden');
}
function closeMenu() {
  if (!MENU.open) return;
  MENU.open = false;
  $('#settings').classList.add('hidden');
  if (MENU.paused) { // on décale toutes les horloges de la durée de la pause
    const s = performance.now() - MENU.pauseStart;
    MENU.paused = false;
    if (host) { host.shiftTime(s); host.paused = false; }
    if (R) { R.goAt += s; R.stealReady += s; if (R.q) R.q.deadline += s; for (const e of R.ents.values()) for (const b of e.buf) b[0] += s; }
  }
}
function toggleMenu() { MENU.open ? closeMenu() : openMenu(); }
$('#setRows').addEventListener('click', ev => {
  const el = ev.target.closest('[data-i]'); if (!el) return;
  MENU.row = +el.dataset.i; menuActivate(MENU.row, +(el.dataset.d || 1));
});
$('#btnSettings').onclick = openMenu;
function menuKey(code) {
  const n = menuRows().length;
  if (code === 'ArrowDown' || code === 'KeyS') { MENU.row = (MENU.row + 1) % n; renderMenu(); }
  else if (code === 'ArrowUp' || code === 'KeyW') { MENU.row = (MENU.row - 1 + n) % n; renderMenu(); }
  else if (code === 'ArrowLeft' || code === 'KeyA') menuActivate(MENU.row, -1);
  else if (code === 'ArrowRight' || code === 'KeyD' || code === 'Enter' || code === 'Space') menuActivate(MENU.row, 1);
}
// Manette dans le menu : croix/stick, A = valider, B ou Start = fermer
function menuPad(p, pressed) {
  const ay = p.axes[1] || 0, ax = p.axes[0] || 0, sy = ay > 0.6 ? 1 : ay < -0.6 ? -1 : 0, sx = ax > 0.6 ? 1 : ax < -0.6 ? -1 : 0;
  if (pressed(13) || (sy === 1 && MENU.stickY !== 1)) menuKey('ArrowDown');
  if (pressed(12) || (sy === -1 && MENU.stickY !== -1)) menuKey('ArrowUp');
  if (pressed(14) || (sx === -1 && MENU.stickX !== -1)) menuKey('ArrowLeft');
  if (pressed(15) || (sx === 1 && MENU.stickX !== 1)) menuKey('ArrowRight');
  if (pressed(0)) menuKey('Enter');
  if (pressed(1) || pressed(9)) closeMenu();
  MENU.stickY = sy; MENU.stickX = sx;
}
