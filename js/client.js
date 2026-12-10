'use strict';
// =================== Client : UI, réseau, rendu 3D, quiz ===================
const $ = s => document.querySelector(s);
const PEER_PREFIX = 'turboquizkart-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let myName = localStorage.getItem('tqk_name') || '';
let myPick = { c: 0, k: 0, w: 0, g: 0 };
try { Object.assign(myPick, cleanPick(JSON.parse(localStorage.getItem("tqk_pick") || "{}"))); } catch (e) {}
let myId = 0, isHost = false, host = null, peer = null, conn = null, lobby = null, R = null;

// ---------- Écrans ----------
function show(id) {
  for (const s of ["home", "lobby", "results", "select"]) $('#' + s).classList.toggle('hidden', s !== id);
  $('#hud').classList.toggle('hidden', id !== 'game' && id !== 'results');
}
function setStatus(t) { $('#status').textContent = t || ''; }

// ---------- Écran de sélection (personnage, kart, roues, planeur) avant chaque course ----------
const SEL = { active: false, cat: 0, ready: false, end: 0, stickX: 0, stickY: 0 };
// Portrait 3D (ui.js) si prêt, sinon l'emoji / la pastille de couleur
const pic = (kind, i, fallback) => { const u = typeof portraitURL === 'function' && portraitURL(kind, i); return u ? `<img src="${u}" alt="">` : fallback; };
const SEL_CATS = [
  { key: 'c', el: '#selChars', list: () => CHARS, label: (x, i) => `${pic('c', i, `<span class="emo">${x.emoji}</span>`)}<b>${x.name}</b><small>${WEIGHTS[x.w].name}</small>` },
  // Skins du personnage choisi (la catégorie n'apparaît que s'il en a plus d'un)
  { key: 's', el: '#selSkins', list: () => skinsOf(myPick.c), label: (x, i) => `${pic('s' + myPick.c, i, `<span class="emo">${x.emoji || CHARS[myPick.c].emoji}</span>`)}<b>${x.name}</b><small>${x.desc || ''}</small>` },
  { key: 'k', el: '#selKarts', list: () => VEHICLES.map(i => KARTS[i]), idx: n => VEHICLES[n], locked: n => !vehicleUnlocked(VEHICLES[n]),
    label: (x, i) => `${pic('k', VEHICLES[i], `<i style="background:#${x.color.toString(16).padStart(6, '0')}"></i>`)}<b>${x.name}</b><small>${vehicleUnlocked(VEHICLES[i]) ? x.desc : '🔒 ' + x.unlock + ' courses'}</small>` },
  { key: 'w', el: '#selWheels', list: () => WHEELS, label: (x, i) => `${pic('w', i, '')}<b>${x.name}</b><small>${x.desc}</small>` },
  { key: 'g', el: '#selGliders', list: () => GLIDERS, label: (x, i) => `${pic('g', i, '')}<b>${x.name}</b>` }
];
const catOn = ci => SEL_CATS[ci].key !== 's' || skinsOf(myPick.c).length > 1;
function savePick() { localStorage.setItem('tqk_pick', JSON.stringify(myPick)); }
// Position dans la liste ↔ valeur enregistrée dans myPick (les véhicules sautent la Comète)
const catPos = cat => { const v = myPick[cat.key]; if (!cat.idx) return v | 0; const n = cat.list().map((_, i) => cat.idx(i)).indexOf(v); return n < 0 ? 0 : n; };
const CAROUSEL = { k: 1, w: 1, g: 1 }; // véhicule, roues, planeur : colonnes qui défilent
function renderSelect() {
  if ((myPick.s | 0) >= skinsOf(myPick.c).length) myPick.s = 0;
  if (!vehicleUnlocked(myPick.k)) myPick.k = 0;
  SEL_CATS.forEach((cat, ci) => {
    const el = $(cat.el); el.innerHTML = '';
    el.parentElement.classList.toggle('hidden', !catOn(ci));
    el.parentElement.classList.toggle('focus', ci === SEL.cat);
    const list = cat.list(), cur = catPos(cat), n = list.length;
    const card = (i, cls) => {
      const d = document.createElement('div');
      d.className = 'opt ' + cls + (cat.locked && cat.locked(i) ? ' locked' : '');
      d.innerHTML = cat.label(list[i], i);
      d.onclick = () => { SEL.cat = ci; selChoose(cat.key, i); };
      return d;
    };
    if (CAROUSEL[cat.key]) {
      const arrow = (txt, d) => { const a = document.createElement('button'); a.className = 'carr'; a.textContent = txt; a.onclick = () => { SEL.cat = ci; selStep(ci, d); }; return a; };
      el.append(arrow('▲', -1), card((cur - 1 + n) % n, 'side'), card(cur, 'sel'), card((cur + 1) % n, 'side'), arrow('▼', 1));
    } else list.forEach((x, i) => el.appendChild(card(i, i === cur ? 'sel' : '')));
  });
  const st = kStats({ kart: myPick.k, wheel: myPick.w, char: myPick.c }), bars = statBars(st);
  $('#selStats').innerHTML = Object.keys(bars).map(n => `<div class="stat"><span>${n}</span><div class="sbar"><div style="width:${Math.round(bars[n] * 100)}%"></div></div></div>`).join('');
  const ch = CHARS[myPick.c], sk = skinsOf(myPick.c)[myPick.s | 0];
  $('#selName').innerHTML = `${sk && myPick.s ? sk.name : ch.name} <small>${sk && myPick.s ? '' : ch.title}</small><div>${KARTS[myPick.k].name} · ${WHEELS[myPick.w].name} · ${GLIDERS[myPick.g].name}</div>`;
  const b = $('#btnReady'); b.textContent = SEL.ready ? '✅ Prêt ! (cliquer pour modifier)' : 'Prêt !'; b.classList.toggle('alt', SEL.ready);
  setPreview(myPick, SEL_CATS[SEL.cat].key === 'g');
}
function selChoose(key, i) {
  const cat = SEL_CATS.find(c => c.key === key), x = cat.list()[i];
  if (cat.locked && cat.locked(i)) { toast(`🔒 ${x.name} : termine ${x.unlock} courses pour le débloquer (${progRaces()} faites)`); sfx('bad'); return; }
  const v = cat.idx ? cat.idx(i) : i;
  if (key === 'c' && myPick.c !== v) myPick.s = 0; // nouveau personnage : skin d'origine
  myPick[key] = v; savePick();
  if (SEL.ready) SEL.ready = false;
  toHost({ t: 'pick', p: myPick, ready: SEL.ready });
  renderSelect(); sfx('item');
}
// Élément suivant / précédent d'une catégorie (saute les véhicules verrouillés)
function selStep(ci, d) {
  const cat = SEL_CATS[ci], n = cat.list().length; let p = catPos(cat);
  for (let t = 0; t < n; t++) { p = (p + d + n) % n; if (!cat.locked || !cat.locked(p)) break; }
  selChoose(cat.key, p);
}
function selMove(dx, dy) {
  if (dy) { const n = SEL_CATS.length; do SEL.cat = (SEL.cat + dy + n) % n; while (!catOn(SEL.cat)); renderSelect(); return; }
  selStep(SEL.cat, dx);
}
function selToggleReady() {
  SEL.ready = !SEL.ready;
  toHost({ t: 'pick', p: myPick, ready: SEL.ready });
  renderSelect(); sfx(SEL.ready ? 'go' : 'count');
}
function openSelect(left) {
  endRace(); closeQuiz();
  SEL.active = true; SEL.ready = false; SEL.end = performance.now() + left;
  renderSelect(); show('select');
  toHost({ t: 'pick', p: myPick, ready: false });
}
function renderReady(list) {
  $('#selPlayers').innerHTML = list.map(p => `<span class="${p.ready ? 'ok' : ''}">${CHARS[p.c].emoji} ${p.name} ${p.ready ? '✅' : '⏳'}</span>`).join('');
}

// ---------- Réseau ----------
function genCode() { let s = ''; for (let i = 0; i < 5; i++) s += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]; return s; }
function readName() { myName = cleanName($('#name').value); localStorage.setItem('tqk_name', myName); }
function toHost(m) {
  if (isHost) { if (host) host.onMessage(myId, m); }
  else if (conn && conn.open) conn.send(m);
}
const localConn = { send: m => queueMicrotask(() => onMsg(m)) };

function startHost(code, online) {
  isHost = true;
  host = new GameHost(code);
  const cup0 = cupOf($('#cCup').value);
  host.s = { cc: +$('#cCc').value, track: cup0 ? cup0.tracks[0] : $('#cTrack').value, laps: +$('#cLaps').value, cup: $('#cCup').value, round: 0,
    bots: $('#cBots').value === 'auto' ? 'auto' : +$('#cBots').value };
  host.online = online;
  myId = host.addMember(localConn, myName, myPick);
}

function createRoom() {
  readName();
  if (typeof Peer === 'undefined') { startHost('SOLO', false); return; }
  setStatus('Création du salon…');
  const attempt = () => {
    const code = genCode();
    let opened = false;
    peer = new Peer(PEER_PREFIX + code, { debug: 0 });
    peer.on('open', () => { opened = true; startHost(code, true); });
    peer.on('connection', c => attachGuest(c));
    peer.on('disconnected', () => { if (peer && !peer.destroyed) peer.reconnect(); });
    peer.on('error', err => {
      if (err.type === 'unavailable-id') { peer.destroy(); attempt(); }
      else if (!opened) { // pas de réseau : partie solo hors-ligne
        peer.destroy(); peer = null;
        startHost('SOLO', false);
        setTimeout(() => toast('Hors-ligne : partie solo contre les bots uniquement'), 300);
      } else console.warn('PeerJS', err.type);
    });
  };
  attempt();
}

function attachGuest(c) {
  let id = 0;
  c.on('data', m => {
    if (!host) return;
    if (!id) {
      if (m && m.t === 'join') {
        id = host.addMember({ send: x => { if (c.open) c.send(x); } }, m.name, m.pick);
        if (!id) setTimeout(() => c.close(), 500);
      }
      return;
    }
    host.onMessage(id, m);
  });
  c.on('close', () => { if (id && host) host.removeMember(id); });
  c.on('error', () => {});
}

function joinRoom() {
  readName();
  const code = $('#joinCode').value.trim().toUpperCase();
  if (code.length !== 5) { setStatus('Le code fait 5 caractères.'); return; }
  if (typeof Peer === 'undefined') { setStatus('Connexion internet requise pour jouer en ligne.'); return; }
  setStatus('Connexion…');
  peer = new Peer({ debug: 0 });
  peer.on('open', () => {
    conn = peer.connect(PEER_PREFIX + code, { serialization: 'json', reliable: true });
    conn.on('open', () => conn.send({ t: "join", name: myName, pick: myPick }));
    conn.on('data', onMsg);
    conn.on('close', () => quitToHome('La connexion avec l\'hôte a été perdue.'));
  });
  peer.on('error', err => setStatus(err.type === 'peer-unavailable' ? 'Code introuvable 😕 (vérifie le code)' : 'Erreur réseau : ' + err.type));
}

function quitToHome(msg) {
  endRace();
  if (host) { host.destroy(); host = null; }
  if (peer) { try { peer.destroy(); } catch (e) {} peer = null; }
  conn = null; myId = 0; isHost = false; lobby = null;
  closeQuiz();
  show('home');
  setStatus(msg || '');
}

function onMsg(m) {
  switch (m.t) {
    case 'welcome': myId = m.id; setStatus(''); show('lobby'); break;
    case 'lobby':
      lobby = m; renderLobby();
      if (m.state === "lobby" && SEL.active) SEL.active = false;
      if (m.state === 'lobby' && (R || !$('#results').classList.contains('hidden'))) { endRace(); }
      if (m.state === 'lobby' && !R) show('lobby');
      break;
    case 'wait': $('#lNote').textContent = '⏳ Une course est en cours : tu participeras à la prochaine !'; break;
    case 'err': setStatus(m.m); break;
    case "select": openSelect(m.left); break;
    case "ready": renderReady(m.list); break;
    case "start": SEL.active = false; startRace(m); break;
    case 's': onSnap(m); break;
    case 'feed': addFeed(m.m); break;
    case 'item': if (R) { R.item = m.it; updateItemHud(); if (m.it) sfx('item'); } break;
    case "coins": if (R) {
      R.k.coins = m.n; $("#hCoins").textContent = m.n;
      if (m.got) { const cb = $("#hCoinBox"); sfx("coin"); cb.classList.remove("bump"); void cb.offsetWidth; cb.classList.add("bump"); }
    } break;
    case 'hit': if (R && R.mode === 'drive') { if (R.k.air) { R.k.air = 0; R.k.vy = 0; R.k.y = R.T.y[R.k.idx]; } burst(R.k.x, R.k.y + 1, R.k.z, 0xff5a1f, 40); R.shake = 0.6; rumble(500, 1, 0.6); R.mode = 'spin'; R.spinT = 0.7; R.k.v = 0; R.k.drift = 0; R.quizReason = `Touché par l'obus de ${m.by} !`; sfx('hit'); } break;
    case 'spin': if (R && (R.mode === 'drive' || R.mode === 'done')) { rumble(300, 0.5, 0.5); R.k.stun = Math.max(R.k.stun, m.d); R.k.drift = 0; } break;
    case 'boost': if (R && (R.mode === 'drive' || R.mode === 'done')) R.k.boost = Math.max(R.k.boost, m.d); break;
    case 'toast': toast(m.m); break;
    case 'cd': if (R) R.stealReady = performance.now() + m.s * 1000; sfx('steal'); break;
    case 'stolen':
      if (R) {
        R.stealReady = Math.max(R.stealReady, performance.now() + m.cd * 1000);
        toast(`🦹 ${m.by} t'a volé ton kart ! Tu as maintenant : ${KARTS[m.k].name}`); sfx('hit');
      }
      break;
    case 'end': showResults(m.res, m.gp); break;
  }
}

// ---------- Salon ----------
function renderLobby() {
  if (!lobby) return;
  const host_ = myId && lobby.players.some(p => p.id === myId && p.host);
  $('#lCode').textContent = lobby.code;
  $('#btnCopy').classList.toggle('hidden', lobby.code === 'SOLO');
  const ul = $('#lPlayers'); ul.innerHTML = '';
  for (const p of lobby.players) {
    const li = document.createElement('li');
    li.innerHTML = `<span>${p.host ? '👑 ' : ''}${p.name}${p.id === myId ? ' (toi)' : ''}</span><span class="tag">${CHARS[p.c].emoji} ${CHARS[p.c].name}</span>`;
    ul.appendChild(li);
  }
  const nb = 12 - lobby.players.length;
  for (let i = 0; i < nb; i++) {
    const li = document.createElement('li'); li.className = 'bot';
    li.innerHTML = `<span>🤖 Bot</span><span class="tag">${lobby.s.bots === 'auto' ? 'auto' : BOT_LEVELS[lobby.s.bots].name}</span>`;
    ul.appendChild(li);
  }
  $('#lCount').textContent = `(${lobby.players.length} joueur${lobby.players.length > 1 ? 's' : ''} + ${nb} bots)`;
  const s = lobby.s;
  $('#sCc').value = s.cc; $('#sTrack').value = s.track; $('#sLaps').value = s.laps; $('#sBots').value = s.bots; $('#sCup').value = s.cup || 'libre';
  for (const id of ['#sCc', '#sTrack', '#sLaps', '#sBots', '#sCup']) $(id).disabled = !host_;
  $('#sTrack').disabled = !host_ || !!cupOf(s.cup);
  const c = CCS[s.cc];
  $('#ccInfo').textContent = `${s.cc}cc : questions « ${QUESTION_LEVELS[c.qlvl]} », ${c.qtime} s pour répondre, recul de ${c.back} m si erreur.`;
  $('#btnStart').classList.toggle('hidden', !host_ || lobby.state !== 'lobby');
  $('#waitHost').classList.toggle('hidden', host_);
  if (lobby.state === 'lobby') $('#lNote').textContent = lobby.code === 'SOLO'
    ? 'Partie solo hors-ligne contre 11 bots.' : 'Donne ce code à tes amis. Les places libres sont remplies par des bots (12 pilotes).';
}
function sendSettings() {
  toHost({ t: 'settings', s: { cc: +$('#sCc').value, track: $('#sTrack').value, laps: +$('#sLaps').value, cup: $('#sCup').value,
    bots: $('#sBots').value === 'auto' ? 'auto' : +$('#sBots').value } });
}

// =================== Rendu 3D ===================
const QUALITY = localStorage.getItem('tqk_q') || 'high';
const HQ = QUALITY === 'high';
// Couleurs « réalistes » : espace sRGB + rendu filmique (couleurs riches, lumière douce)
THREE.ColorManagement.legacyMode = false;
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: HQ, powerPreference: 'high-performance' });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, HQ ? 2 : 1));
if (HQ) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 2200);
const hemi = new THREE.HemisphereLight(0xdfefff, 0x5a6a8a, 0.75);
const sun = new THREE.DirectionalLight(0xffffff, 0.95);
sun.position.set(80, 150, 40);
if (HQ) {
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 10; sc.far = 400;
  sun.shadow.bias = -0.0008;
}
scene.add(hemi, sun, sun.target);
scene.background = new THREE.Color(0x0b1020);

// Ciel en dégradé avec soleil (un seul shader, pas de texture)
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() },
  sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.45, 0.55, 0.3).normalize() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 top, hor, bot, sunCol; uniform vec3 sunDir; varying vec3 vP;
    void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor, bot, pow(-h, 0.45));
    float s = max(dot(vP, sunDir), 0.0); c += sunCol * (pow(s, 900.0) * 2.0 + pow(s, 12.0) * 0.35);
    gl_FragColor = linearToOutputTexel(vec4(c, 1.0)); }`
}));
sky.renderOrder = -1; sky.visible = false; scene.add(sky);

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  PU.scale.value = window.innerHeight * renderer.getPixelRatio() * 0.5;
}

// ---------- Particules (2 systèmes de points, tampons circulaires, 0 allocation par image) ----------
const PU = { scale: { value: 400 } };
const _lin = {}, _lc = new THREE.Color();
function hexLin(hex) { return _lin[hex] || (_lin[hex] = _lc.setHex(hex).toArray()); } // couleur → espace linéaire (mis en cache)
class PSys {
  constructor(max, additive) {
    this.max = max; this.i = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max);
    this.grav = new Float32Array(max); this.grow = new Float32Array(max); this.a0 = new Float32Array(max); this.s0 = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('pcolor', this.aCol); g.setAttribute('size', this.aSize);
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: PU, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute float size; attribute vec4 pcolor; uniform float scale; varying vec4 vC;
        void main(){ vC = pcolor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d); if (r > 0.25) discard;
        gl_FragColor = linearToOutputTexel(vec4(vC.rgb, vC.a * (1.0 - r * 4.0))); }`
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.active = 0;
  }
  emit(x, y, z, vx, vy, vz, hex, a, size, life, grav, grow) {
    const i = this.i; this.i = (i + 1) % this.max;
    const i3 = i * 3, i4 = i * 4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    const L = hexLin(hex);
    this.col[i4] = L[0]; this.col[i4 + 1] = L[1]; this.col[i4 + 2] = L[2]; this.col[i4 + 3] = a;
    this.size[i] = this.s0[i] = size; this.life[i] = this.ml[i] = life; this.grav[i] = grav || 0; this.grow[i] = grow || 0; this.a0[i] = a;
    this.active = 1;
  }
  update(dt) {
    if (!this.active) return;
    let any = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      any = 1;
      const i3 = i * 3, t = this.life[i] / this.ml[i];
      this.vel[i3 + 1] -= this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.col[i * 4 + 3] = this.a0[i] * t;
      this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - t));
    }
    this.active = any;
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true;
  }
}
const FX = new PSys(HQ ? 1600 : 700, true);   // étincelles, feu, turbo
const SMOKE = new PSys(HQ ? 900 : 400, false); // fumée, poussière, confettis
let EMIT = HQ ? 1 : 0.5; // ajusté par le menu Réglages (particules)
window.addEventListener('resize', () => { if (typeof _scalePending !== 'undefined') _scalePending = true; else resize(); }); resize(); // appliqué avant la prochaine image

const G = {}, M = {};
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = HQ ? 8 : 1;
  t.encoding = THREE.sRGBEncoding;
  return t;
}
function noiseTex(size, base, spread, specks) {
  return canvasTex(size, size, (g, w) => {
    const img = g.createImageData(w, w);
    for (let i = 0; i < w * w; i++) {
      const v = base + Math.random() * spread;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < specks; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},.12)`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
  }, true);
}
// Asphalte détaillé : granulats, nuances, fissures fines + carte de relief (normal map) tirée de la même image
function asphaltSet(size) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.fillStyle = '#bdbdbd'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) { const r = 20 + Math.random() * 70, x = Math.random() * size, y = Math.random() * size, gr = g.createRadialGradient(x, y, 0, x, y, r);
    const v = Math.random() < 0.5 ? '0,0,0' : '255,255,255'; gr.addColorStop(0, `rgba(${v},.08)`); gr.addColorStop(1, `rgba(${v},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < size * size / 14; i++) { const l = Math.random(); g.fillStyle = l < 0.5 ? `rgba(60,60,60,${0.08 + l * 0.18})` : `rgba(255,255,255,${(l - 0.5) * 0.22})`; const s = 1 + Math.random() * 1.4; g.fillRect(Math.random() * size, Math.random() * size, s, s); }
  g.strokeStyle = 'rgba(30,30,30,.45)'; g.lineWidth = 1;
  for (let k = 0; k < 7; k++) { let x = Math.random() * size, y = Math.random() * size; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 14; s++) { x += (Math.random() - 0.5) * 22; y += (Math.random() - 0.3) * 18; g.lineTo(x, y); } g.stroke(); }
  const img = g.getImageData(0, 0, size, size).data, n = document.createElement('canvas'); n.width = n.height = size;
  const ng = n.getContext('2d'), out = ng.createImageData(size, size), H = (x, y) => img[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 3, dy = (H(x, y + 1) - H(x, y - 1)) * 3, l = Math.hypot(dx, dy, 1), o = (y * size + x) * 4;
    out.data[o] = (-dx / l * 0.5 + 0.5) * 255; out.data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; out.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[o + 3] = 255;
  }
  ng.putImageData(out, 0, 0);
  const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = HQ ? 8 : 1; if (srgb) t.encoding = THREE.sRGBEncoding; return t; };
  return { map: mk(c, true), normal: mk(n, false) };
}
function stripeTex(c1, c2) {
  return canvasTex(64, 16, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i & 1 ? c2 : c1; g.fillRect(i * 8, 0, 8, h); } });
}
(function initShared() {
  G.box = new THREE.BoxGeometry(1, 1, 1);
  G.wheel = new THREE.CylinderGeometry(0.38, 0.38, 0.34, 14); G.wheel.rotateZ(Math.PI / 2);
  G.rim = new THREE.CylinderGeometry(0.2, 0.2, 0.36, 10); G.rim.rotateZ(Math.PI / 2);
  G.head = new THREE.SphereGeometry(0.38, 14, 10);
  G.torso = new THREE.CylinderGeometry(0.3, 0.42, 0.65, 10);
  G.steer = new THREE.TorusGeometry(0.22, 0.05, 6, 14);
  G.exhaust = new THREE.CylinderGeometry(0.11, 0.13, 0.5, 8); G.exhaust.rotateX(Math.PI / 2);
  G.flame = new THREE.ConeGeometry(0.3, 1.4, 10); G.flame.rotateX(-Math.PI / 2);
  G.shield = new THREE.SphereGeometry(1.8, 20, 14);
  G.shadow = new THREE.PlaneGeometry(2.6, 3.4); G.shadow.rotateX(-Math.PI / 2);
  G.obus = new THREE.SphereGeometry(0.6, 14, 10);
  G.oil = new THREE.CircleGeometry(1.8, 20); G.oil.rotateX(-Math.PI / 2);
  G.qcube = new THREE.BoxGeometry(0.75, 0.75, 0.75);
  // Aile de planeur : plan courbé vers le bas aux extrémités
  G.wing = new THREE.PlaneGeometry(5.2, 2.8, 12, 2); G.wing.rotateX(-Math.PI / 2);
  const wp = G.wing.attributes.position;
  for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), z = wp.getZ(i); wp.setY(i, -0.07 * x * x - 0.12 * z); }
  G.wing.computeVertexNormals();

  M.wheel = new THREE.MeshPhongMaterial({ color: 0x1a1a1a, shininess: 10 });
  M.rim = new THREE.MeshPhongMaterial({ color: 0xd9dde6, shininess: 120, specular: 0xffffff });
  M.dark = new THREE.MeshPhongMaterial({ color: 0x23232d, shininess: 40 });
  M.chrome = new THREE.MeshPhongMaterial({ color: 0x9aa0ad, shininess: 140, specular: 0xffffff });
  M.visor = new THREE.MeshPhongMaterial({ color: 0x0a0f1e, shininess: 160, specular: 0x99ccff });
  M.shield = new THREE.MeshPhongMaterial({ color: 0x66ccff, transparent: true, opacity: 0.3, depthWrite: false, emissive: 0x1a4a7a, shininess: 120 });
  M.flame = new THREE.MeshBasicMaterial({ color: 0xffa62b, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  M.obus = new THREE.MeshPhongMaterial({ color: 0xff3b1f, emissive: 0x991a00, shininess: 100 });
  M.oil = new THREE.MeshPhongMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.9, shininess: 150, specular: 0x8866ff });
  M.shadow = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(64, 64, (g, w) => {
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }) });
  M.kart = KARTS.map(k => new THREE.MeshPhongMaterial({ color: k.color, shininess: k.rare ? 140 : 70, specular: k.rare ? 0xfff2a0 : 0x666666, emissive: k.rare ? 0x3a2a00 : 0x000000 }));
  M.quiz = new THREE.SpriteMaterial({ map: canvasTex(64, 64, g => { g.font = '52px serif'; g.textAlign = 'center'; g.fillText('❓', 32, 52); }), depthTest: false });
  M.box = new THREE.MeshPhongMaterial({ transparent: true, opacity: 0.6, shininess: 120, emissive: 0x332244, depthWrite: false, map: canvasTex(64, 64, (g, w) => {
    const gr = g.createLinearGradient(0, 0, w, w); gr.addColorStop(0, '#ffd84d'); gr.addColorStop(.33, '#ff7ad9'); gr.addColorStop(.66, '#5ad1ff'); gr.addColorStop(1, '#7dff8a');
    g.fillStyle = gr; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, w - 6);
  }) });
  M.q = new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, (g, w) => {
    g.fillStyle = '#fff7d0'; g.fillRect(0, 0, w, w); g.fillStyle = '#e8590c'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.fillText('?', 32, 50);
  }) });
})();

// Modèles des pilotes : voir js/models.js

const THEMES = {
  sky: { top: 0x1f6fd6, hor: 0xcfeaff, bot: 0x8cc4f2, sunCol: 0xfff0c0, fog: 0xc6e6ff, near: 220, far: 1100, gy: -90,
    hemiSky: 0xe6f2ff, hemiGround: 0x6d8fb3, sun: 0xfff6e0,
    road: [0x7d8293, 0x858a9c], kerb: [0xe53935, 0xffffff], skirt: 0xf3f7ff, under: 0x8a7a6a, wall: [0xffffff, 0x3d8bff], line: 0xffffff },
  lava: { top: 0x12060a, hor: 0x9a3412, bot: 0x2a0a04, sunCol: 0xff7a30, fog: 0x5a1c0c, near: 140, far: 800, gy: -40,
    hemiSky: 0xffb48a, hemiGround: 0x4a1408, sun: 0xffc090,
    road: [0x4a4545, 0x524c4c], kerb: [0xff6a00, 0x262626], skirt: 0x3a2620, under: 0x1e120e, wall: [0x5a2a1a, 0xff7a10], line: 0xffc04d },
  // Circuits au sol (gy = niveau du sol). marks : style des marquages
  desert: { top: 0x2a7be0, hor: 0xffdcae, bot: 0xd9a066, sunCol: 0xffe6a8, fog: 0xf3d4a8, near: 260, far: 1400, gy: -0.5,
    hemiSky: 0xfff0d8, hemiGround: 0xc58d52, sun: 0xfff0d2, ground: 'sand', abyss: 0x2a160a,
    road: [0x55585f, 0x5a5d64], kerb: [0xf2f2f2, 0x9ca3af], skirt: 0xc98a4b, under: 0x8a5a30, wall: [0xc9ced6, 0xb3b9c3], line: 0xffc928, marks: 'highway' },
  beach: { top: 0x1677e6, hor: 0xd3f2ff, bot: 0x7fc8f0, sunCol: 0xfff4d0, fog: 0xcdeeff, near: 260, far: 1400, gy: -0.5,
    hemiSky: 0xf2f9ff, hemiGround: 0xd8c08a, sun: 0xfff6e6, ground: 'beach', abyss: 0x0b4f7a,
    road: [0x666a74, 0x6c7079], kerb: [0xff5ca8, 0xffffff], skirt: 0xefd8a0, under: 0xc9a86a, wall: [0xffffff, 0x22c3ee], line: 0xffffff, marks: 'dashed' },
  snow: { top: 0x3f78cf, hor: 0xe8f2ff, bot: 0xdfe9f5, sunCol: 0xffffff, fog: 0xe1ecf8, near: 200, far: 1100, gy: -0.5,
    hemiSky: 0xffffff, hemiGround: 0x9fb4cf, sun: 0xffffff, ground: 'snow', abyss: 0x1a2a40,
    road: [0x59606c, 0x5f6673], kerb: [0xe53935, 0xffffff], skirt: 0xeef4fb, under: 0xd5e1ee, wall: [0xffffff, 0xd63a3a], line: 0xffffff, marks: 'dashed' },
  // Prairie : collines vertes, ciel très bleu (style « jouet » saturé)
  grass: { top: 0x1e7be8, hor: 0xd6f0ff, bot: 0x9fd2ff, sunCol: 0xfff2c8, fog: 0xd2ecff, near: 260, far: 1400, gy: -0.5,
    hemiSky: 0xf4fbff, hemiGround: 0x6fae4a, sun: 0xfff4e0, ground: 'grass', abyss: 0x1f3a14,
    road: [0x5d626d, 0x636873], kerb: [0xffffff, 0x2b7cff], skirt: 0x7cc456, under: 0x5a8f3a, wall: [0xffffff, 0x2b7cff], line: 0xffffff, marks: 'dashed' },
  // Ville de nuit : ciel violet, néons, immeubles éclairés
  night: { top: 0x0b0a2a, hor: 0x5b2a8c, bot: 0x120a24, sunCol: 0xff7ad9, fog: 0x2a1650, near: 160, far: 900, gy: -0.5,
    hemiSky: 0x8a7cff, hemiGround: 0x1a1430, sun: 0xb9a8ff, ground: 'city', abyss: 0x05040c,
    road: [0x2b2d38, 0x30323e], kerb: [0xff2fb4, 0x21e6ff], skirt: 0x3a3550, under: 0x1a1726, wall: [0x21e6ff, 0xff2fb4], line: 0xfff27a, marks: 'highway' }
};
// Variantes d'un thème (couleurs du ciel, ambiance) choisies par circuit
const LOOKS = {
  dusk: { top: 0x2b2a6e, hor: 0xff9a5a, bot: 0xffc48a, sunCol: 0xff7a3d, fog: 0xffb48a, hemiSky: 0xffd6b8, hemiGround: 0x6a4a7a, sun: 0xffb27a, wall: [0xffffff, 0xff7a3d] },
  forest: { top: 0x2a86d8, hor: 0xcfeccd, fog: 0xbfe0c4, near: 140, far: 900, hemiGround: 0x3f7a2e },
  garden: { kerb: [0xff6fb5, 0xffffff], wall: [0xffffff, 0xff6fb5] },
  rain: { fog: 0x241a3e, near: 110, far: 700 }
};

// ---------- Construction du circuit ----------
function buildWorld(T) {
  const th = Object.assign({}, THEMES[T.theme], LOOKS[T.look] || {}), g = new THREE.Group(), dispose = [], anim = [];
  const D = o => { dispose.push(o); return o; };
  skyU.top.value.setHex(th.top); skyU.hor.value.setHex(th.hor); skyU.bot.value.setHex(th.bot); skyU.sunCol.value.setHex(th.sunCol);
  sky.visible = true;
  scene.fog = new THREE.Fog(th.fog, th.near, th.far);
  // Éclairage par le ciel du circuit (reflets sur la peinture, le chrome, les yeux…)
  if (HQ) { if (scene.userData.envRT) scene.userData.envRT.dispose(); scene.userData.envRT = makeSkyEnv(th.top, th.hor, th.bot, th.sunCol, th.hemiGround); scene.environment = scene.userData.envRT.texture; }
  if (typeof postGrade === 'function') postGrade(T.theme, T.look);
  hemi.color.setHex(th.hemiSky); hemi.groundColor.setHex(th.hemiGround); sun.color.setHex(th.sun);
  sun.intensity = T.theme === 'night' ? 0.45 : T.theme === 'lava' ? 0.75 : T.solid ? 1.25 : 0.95;
  hemi.intensity = T.solid ? 0.8 : 0.75;

  // Sol : mer, lave, ou terrain (sable / plage / neige) pour les circuits au sol
  const gg = D(new THREE.PlaneGeometry(5000, 5000)); gg.rotateX(-Math.PI / 2);
  let groundTex;
  if (T.solid) {
    groundTex = buildGround(T, th, g, D, anim);
  } else if (T.theme === 'sky') {
    groundTex = D(canvasTex(256, 256, (x, w) => {
      x.fillStyle = '#2a78d0'; x.fillRect(0, 0, w, w);
      for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.15})`; x.lineWidth = 2; const yy = Math.random() * w, xx = Math.random() * w; x.beginPath(); x.moveTo(xx, yy); x.quadraticCurveTo(xx + 10, yy - 4, xx + 22, yy); x.stroke(); }
    }, true));
    groundTex.repeat.set(80, 80);
  } else {
    groundTex = D(canvasTex(256, 256, (x, w) => {
      x.fillStyle = '#b3260a'; x.fillRect(0, 0, w, w);
      for (let i = 0; i < 70; i++) { const r = 8 + Math.random() * 30, xx = Math.random() * w, yy = Math.random() * w; const gr = x.createRadialGradient(xx, yy, 0, xx, yy, r); gr.addColorStop(0, 'rgba(255,230,90,.95)'); gr.addColorStop(.5, 'rgba(255,120,20,.6)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = gr; x.fillRect(xx - r, yy - r, r * 2, r * 2); }
      x.strokeStyle = 'rgba(40,5,0,.55)'; x.lineWidth = 3; for (let i = 0; i < 25; i++) { x.beginPath(); let xx = Math.random() * w, yy = Math.random() * w; x.moveTo(xx, yy); for (let s = 0; s < 4; s++) { xx += (Math.random() - .5) * 50; yy += (Math.random() - .5) * 50; x.lineTo(xx, yy); } x.stroke(); }
    }, true));
    groundTex.repeat.set(60, 60);
  }
  if (!T.solid) {
    const gm = D(T.theme === 'sky' ? new THREE.MeshPhongMaterial({ map: groundTex, shininess: 80, specular: 0x88aaff }) : new THREE.MeshBasicMaterial({ map: groundTex }));
    if (T.theme !== 'sky' && HQ) { gm.color.setScalar(1.3); anim.push((dt, now) => gm.color.setScalar(1.25 + Math.sin(now * 0.0015) * 0.15)); } // lave qui pulse et brille (halo)
    const ground = new THREE.Mesh(gg, gm); ground.position.y = th.gy; g.add(ground);
    anim.push(dt => { groundTex.offset.x += dt * (T.theme === 'sky' ? 0.02 : 0.006); groundTex.offset.y += dt * 0.01; });
  }

  // Piste : une seule géométrie texturée (route, bordures, flancs, murs) + couleurs par sommet
  const N = T.N, pos = [], col = [], uv = [], c = new THREE.Color();
  const P = (i, lat, dy) => [T.x[i] + T.nx[i] * lat, T.y[i] + dy + Math.max(-T.w[i] - 1.4, Math.min(T.w[i] + 1.4, lat)) * T.bk[i], T.z[i] + T.nz[i] * lat];
  const quad = (a, b, cc, d, hex, u0, u1, v0, v1) => {
    c.setHex(hex);
    const pts = [a, b, cc, a, cc, d], uvs = [[u0, v0], [u0, v1], [u1, v1], [u0, v0], [u1, v1], [u1, v0]];
    for (let q = 0; q < 6; q++) { const p = pts[q]; pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); uv.push(uvs[q][0], uvs[q][1]); }
  };
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, wi = T.w[i], wj = T.w[j], v0 = i * T.step / 8, v1 = (i + 1) * T.step / 8;
    // Profondeur des flancs : 3 m (route flottante) ou jusqu'au sol (talus) pour les circuits au sol
    const di = T.solid ? Math.min(-0.4, th.gy - T.y[i] - 0.1 - (wi + 1.4) * Math.abs(T.bk[i])) : -3, dj = T.solid ? Math.min(-0.4, th.gy - T.y[j] - 0.1 - (wj + 1.4) * Math.abs(T.bk[j])) : -3;
    if (T.gap[i]) { // trou : fond sombre au niveau du sol
      if (T.solid) quad(P(i, wi + 3, th.gy - T.y[i] + 0.06), P(j, wj + 3, th.gy - T.y[j] + 0.06), P(j, -wj - 3, th.gy - T.y[j] + 0.06), P(i, -wi - 3, th.gy - T.y[i] + 0.06), th.abyss, 0, 1, v0, v1);
      continue;
    }
    const endCap = T.gap[j];
    quad(P(i, wi, 0), P(j, wj, 0), P(j, -wj, 0), P(i, -wi, 0), th.road[(i >> 3) & 1], 0, wi / 4, v0, v1);
    const line = (l0, l1, col) => quad(P(i, l0, 0.035), P(j, l0, 0.035), P(j, l1, 0.035), P(i, l1, 0.035), col, 0, 0.1, v0, v1);
    if (th.marks === 'highway') { // double ligne jaune + pointillés blancs + lignes de rive
      line(0.42, 0.24, th.line); line(-0.24, -0.42, th.line);
      if ((i >> 2) & 1) { line(wi * 0.5 + 0.12, wi * 0.5 - 0.12, 0xf5f5f5); line(-wi * 0.5 + 0.12, -wi * 0.5 - 0.12, 0xf5f5f5); }
      line(wi - 0.45, wi - 0.75, 0xf5f5f5); line(-wi + 0.75, -wi + 0.45, 0xf5f5f5);
    } else {
      if ((i >> 2) & 1) line(0.18, -0.18, th.line);
      if (th.marks) { line(wi - 0.45, wi - 0.7, 0xf5f5f5); line(-wi + 0.7, -wi + 0.45, 0xf5f5f5); }
    }
    const kc = th.kerb[(i >> 1) & 1];
    quad(P(i, wi, 0.01), P(i, wi + 1, 0.06), P(j, wj + 1, 0.06), P(j, wj, 0.01), kc, 0, 0.3, v0, v1);
    quad(P(i, -wi, 0.01), P(j, -wj, 0.01), P(j, -wj - 1, 0.06), P(i, -wi - 1, 0.06), kc, 0, 0.3, v0, v1);
    quad(P(i, wi + 1, 0), P(j, wj + 1, 0), P(j, wj + 1, dj), P(i, wi + 1, di), th.skirt, 0, 0.5, v0, v1);
    quad(P(i, -wi - 1, 0), P(i, -wi - 1, di), P(j, -wj - 1, dj), P(j, -wj - 1, 0), th.skirt, 0, 0.5, v0, v1);
    if (!T.solid) quad(P(i, wi + 1, -3), P(j, wj + 1, -3), P(j, -wj - 1, -3), P(i, -wi - 1, -3), th.under, 0, 1, v0, v1);
    if (endCap || T.gap[(i - 1 + N) % N]) { // bord du trou
      const e = endCap ? j : i, de = endCap ? dj : di;
      quad(P(e, T.w[e] + 1, 0), P(e, T.w[e] + 1, de), P(e, -T.w[e] - 1, de), P(e, -T.w[e] - 1, 0), T.solid ? th.skirt : 0xffcc00, 0, 1, 0, 0.3);
    }
    if (T.wall[i]) {
      const wc = th.wall[(i >> 1) & 1];
      quad(P(i, wi + 1, 0), P(j, wj + 1, 0), P(j, wj + 1, 1.1), P(i, wi + 1, 1.1), wc, 0, 0.3, v0, v1);
      quad(P(i, -wi - 1, 0), P(i, -wi - 1, 1.1), P(j, -wj - 1, 1.1), P(j, -wj - 1, 0), wc, 0, 0.3, v0, v1);
      quad(P(i, wi + 1, 1.1), P(j, wj + 1, 1.1), P(j, wj + 1.4, 1.1), P(i, wi + 1.4, 1.1), 0xd0d4dc, 0, 0.1, v0, v1);
      quad(P(i, -wi - 1, 1.1), P(i, -wi - 1.4, 1.1), P(j, -wj - 1.4, 1.1), P(j, -wj - 1, 1.1), 0xd0d4dc, 0, 0.1, v0, v1);
    }
  }
  const tg = D(new THREE.BufferGeometry());
  tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  tg.computeVertexNormals();
  const AS = asphaltSet(HQ ? 512 : 256); D(AS.map); D(AS.normal);
  const wet = T.theme === 'night' || T.look === 'rain';
  const tm = D(HQ ? new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, map: AS.map, normalMap: AS.normal, normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: wet ? 0.32 : 0.78, metalness: 0, envMapIntensity: wet ? 1.4 : 0.45 })
    : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: AS.map }));
  const trackMesh = new THREE.Mesh(tg, tm); trackMesh.receiveShadow = HQ; g.add(trackMesh);

  // Tremplins (bleu = planeur, orange = saut), plaques turbo, anneaux au-dessus des trous
  const runs = (arr) => { const out = []; for (let i = 0; i < N; i++) if (arr[i] && !arr[(i - 1 + N) % N]) { let e = i; while (arr[(e + 1) % N] && e - i < 40) e++; out.push([i, e, arr[i]]); } return out; };
  const rampTex = [null, D(chevronTex('#ff9f1c', '#ffe066')), D(chevronTex('#2f7dff', '#9fe7ff'))];
  const rampMats = [null, D(new THREE.MeshLambertMaterial({ map: rampTex[1], side: THREE.DoubleSide })), D(new THREE.MeshLambertMaterial({ map: rampTex[2], side: THREE.DoubleSide }))];
  for (const [a, b0, type] of runs(T.ramp)) {
    const b = (b0 + 1) % N, h = type === 2 ? 1.6 : 1.1, w = T.w[a] * 0.95, rp = [], ru = [];
    const tri = (p, q, r, uvp) => { rp.push(...p, ...q, ...r); ru.push(...uvp); };
    const A1 = P(a, w, 0.04), A2 = P(a, -w, 0.04), B1 = P(b, w, h), B2 = P(b, -w, h), B1d = P(b, w, 0), B2d = P(b, -w, 0);
    tri(A1, B1, B2, [0, 0, 0, 1, 1, 1]); tri(A1, B2, A2, [0, 0, 1, 1, 1, 0]);
    tri(A1, B1d, B1, [0, 0, 0.1, 1, 0, 1]); tri(A2, B2, B2d, [0, 0, 0, 1, 0.1, 1]);
    tri(B1, B1d, B2d, [0, 0, 0, 0.1, 1, 0.1]); tri(B1, B2d, B2, [0, 0, 1, 0.1, 1, 0]);
    const rg = D(new THREE.BufferGeometry()); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); rg.computeVertexNormals();
    const rm = new THREE.Mesh(rg, rampMats[type]); rm.receiveShadow = HQ; g.add(rm);
  }
  const padTex = D(chevronTex('#ffb000', '#fff5a0')); padTex.wrapT = THREE.RepeatWrapping; padTex.repeat.set(1, 2);
  const padMat = D(new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.95 }));
  anim.push(dt => { padTex.offset.y -= dt * 2.5; });
  for (const [a, b0] of runs(T.pad)) {
    const b = (b0 + 1) % N, w = T.w[a] * 0.6, pp = [], pu = [];
    for (const [p, u] of [[P(a, w, 0.05), [0, 0]], [P(b, w, 0.05), [0, 1]], [P(b, -w, 0.05), [1, 1]], [P(a, w, 0.05), [0, 0]], [P(b, -w, 0.05), [1, 1]], [P(a, -w, 0.05), [1, 0]]]) { pp.push(...p); pu.push(...u); }
    const pg = D(new THREE.BufferGeometry()); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(pu, 2));
    g.add(new THREE.Mesh(pg, padMat));
  }
  const ringG = D(new THREE.TorusGeometry(7, 0.5, 8, 32)), ringM = D(new THREE.MeshPhongMaterial({ color: 0xffd23f, emissive: 0x6a4a00, shininess: 100 }));
  for (const [a, b] of runs(T.gap)) {
    for (const f of [0.3, 0.75]) {
      const i = Math.round(a + (b - a) * f) % N, r = new THREE.Mesh(ringG, ringM);
      r.position.set(T.x[i], T.y[i] + 6, T.z[i]); r.rotation.y = T.ang[i]; g.add(r);
      anim.push((dt, now) => { r.rotation.z = now * 0.001; });
    }
  }

  // Ligne de départ + arche
  const chk = D(canvasTex(128, 32, (x) => { for (let a = 0; a < 16; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) & 1 ? '#111' : '#fff'; x.fillRect(a * 8, b * 8, 8, 8); } }));
  const sg = D(new THREE.PlaneGeometry(T.w[0] * 2, 2.5)); sg.rotateX(-Math.PI / 2);
  const sm = D(new THREE.MeshBasicMaterial({ map: chk }));
  const start = new THREE.Mesh(sg, sm); start.position.set(T.x[0], T.y[0] + 0.04, T.z[0]); start.rotation.y = T.ang[0]; g.add(start);
  const arch = new THREE.Group();
  const banTex = D(canvasTex(512, 64, (x, w, h) => { const gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#1e3a8a'); gr.addColorStop(1, '#7c3aed'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.fillStyle = '#facc15'; x.font = 'italic 900 44px sans-serif'; x.textAlign = 'center'; x.fillText('TURBO QUIZ KART', w / 2, 48); }));
  const banM = D(new THREE.MeshBasicMaterial({ map: banTex }));
  const ban = new THREE.Mesh(D(new THREE.PlaneGeometry(T.w[0] * 2 + 2, 2.2)), banM); ban.position.y = 7; ban.rotation.y = Math.PI; arch.add(ban);
  const ban2 = ban.clone(); ban2.rotation.y = 0; ban2.position.z = 0.04; arch.add(ban2); // lisible des deux côtés
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(G.box, M.chrome); p.scale.set(0.6, 8, 0.6); p.position.set(sx * (T.w[0] + 1.3), 4, 0); p.castShadow = HQ; arch.add(p); }
  // Feux de départ (rouge, rouge, rouge → vert)
  const lampG = D(new THREE.SphereGeometry(0.45, 16, 12)), lamps = [];
  const housing = new THREE.Mesh(G.box, M.dark); housing.scale.set(4.2, 1.3, 0.6); housing.position.set(0, 9.0, 0); arch.add(housing);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x331111 }); D(m);
    const l = new THREE.Mesh(lampG, m); l.position.set((i - 1) * 1.3, 9.0, -0.35); arch.add(l); lamps.push(m);
  }
  arch.position.set(T.x[0], T.y[0], T.z[0]); arch.rotation.y = T.ang[0]; g.add(arch);

  // Fanions colorés le long des murs (2 appels de rendu instanciés)
  const poles = [], flags = [];
  for (let i = 6; i < N; i += 14) {
    if (!T.wall[i] || T.gap[i]) continue;
    const sd = (i / 14 | 0) & 1 ? 1 : -1, l = (T.w[i] + 1.6) * sd;
    poles.push([T.x[i] + T.nx[i] * l, yAt(T, i, l) + 2.2, T.z[i] + T.nz[i] * l]);
    flags.push([T.x[i] + T.nx[i] * l, yAt(T, i, l) + 3.7, T.z[i] + T.nz[i] * l, T.ang[i] + Math.PI / 2 * -sd]);
  }
  if (poles.length) {
    const pm = new THREE.InstancedMesh(D(new THREE.CylinderGeometry(0.07, 0.07, 4.4, 6)), D(new THREE.MeshLambertMaterial({ color: 0xdddddd })), poles.length);
    const fg = D(new THREE.ConeGeometry(0.55, 1.6, 3)); fg.rotateZ(-Math.PI / 2); fg.translate(0.8, 0, 0); fg.scale(1, 1, 0.15);
    const fm = new THREE.InstancedMesh(fg, D(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })), flags.length);
    const mm = new THREE.Matrix4(), qf = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), cc = new THREE.Color();
    const FC = [0xef4444, 0xfacc15, 0x3b82f6, 0x22c55e, 0xa855f7, 0xf97316];
    poles.forEach((p, i) => { pm.setMatrixAt(i, mm.compose(pv.set(p[0], p[1], p[2]), qf.identity(), one)); });
    flags.forEach((f, i) => { qf.setFromAxisAngle(up, f[3]); fm.setMatrixAt(i, mm.compose(pv.set(f[0], f[1], f[2]), qf, one)); fm.setColorAt(i, cc.setHex(FC[i % FC.length])); });
    pm.castShadow = fm.castShadow = HQ;
    g.add(pm, fm);
    anim.push((dt, now) => { // les fanions ondulent
      for (let i = 0; i < flags.length; i++) { const f = flags[i]; qf.setFromAxisAngle(up, f[3] + Math.sin(now * 0.004 + i) * 0.35); fm.setMatrixAt(i, mm.compose(pv.set(f[0], f[1], f[2]), qf, one)); }
      fm.instanceMatrix.needsUpdate = true;
    });
  }

  buildDecor(T, th, g, D, anim);
  landmarks(T, th, g, D, anim);
  trackDress(T, th, g, D, anim);

  // Boîtes à objets : cube de verre arc-en-ciel + cube « ? » à l'intérieur (2 appels de rendu en tout)
  const boxes = new THREE.InstancedMesh(G.box, M.box, T.boxes.length);
  const qboxes = new THREE.InstancedMesh(G.qcube, M.q, T.boxes.length);
  g.add(qboxes, boxes);
  // Pièces dorées (instanciées) + camions
  const coinG = D(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 20).rotateX(Math.PI / 2));
  const coinM = D(new THREE.MeshPhongMaterial({ color: 0xffc21a, emissive: 0x6a4300, shininess: 140, specular: 0xfff2b0, envMap: ENV, combine: THREE.MixOperation, reflectivity: 0.3 }));
  const coins = new THREE.InstancedMesh(coinG, coinM, T.coins.length); coins.castShadow = HQ; g.add(coins);
  const trucks = T.traffic.map(c => { const m = meshesFrom(truckModel(c[3] % TRUCK_COLS.length), HQ); g.add(m); return m; });
  scene.add(g);
  return { group: g, boxes, qboxes, dispose, anim, lamps, coins, trucks };
}

function chevronTex(c1, c2) {
  return canvasTex(64, 64, (x, w) => {
    x.fillStyle = c1; x.fillRect(0, 0, w, w); x.strokeStyle = c2; x.lineWidth = 9; x.lineJoin = 'round';
    for (const y0 of [12, 44]) { x.beginPath(); x.moveTo(8, y0 + 14); x.lineTo(32, y0 - 6); x.lineTo(56, y0 + 14); x.stroke(); }
  }, true);
}

// Décor instancié : îles flottantes, nuages, rochers, piliers, volcan (peu d'appels de rendu)
function buildDecor(T, th, g, D, anim) {
  if (T.solid) return groundDecor(T, th, g, D, anim);
  const N = T.N, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  let cx = 0, cz = 0; for (let i = 0; i < N; i++) { cx += T.x[i]; cz += T.z[i]; } cx /= N; cz /= N;
  const farFromTrack = (x, z, r) => { for (let i = 0; i < N; i += 4) { const dx = T.x[i] - x, dz = T.z[i] - z; if (dx * dx + dz * dz < (r + T.w[i] + 8) ** 2) return false; } return true; };
  // Ponts : rien ne doit pendre sous la route là où une autre portion passe en dessous
  const overRoad = (i, r) => { for (let j = 0; j < N; j += 2) { const o = Math.abs(j - i); if (o < 40 || N - o < 40) continue;
    if (T.y[j] < T.y[i] - 4 && Math.hypot(T.x[j] - T.x[i], T.z[j] - T.z[i]) < T.w[i] + T.w[j] + (r || 10)) return true; } return false; };
  const inst = (geo, mat, list, shadow) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(D(geo), D(mat), list.length);
    list.forEach((t, i) => { e.set(t[6] || 0, t[7] || 0, 0); q.setFromEuler(e); im.setMatrixAt(i, m4.compose(p.set(t[0], t[1], t[2]), q, s.set(t[3], t[4], t[5]))); });
    im.castShadow = shadow && HQ; im.receiveShadow = HQ;
    g.add(im);
  };
  if (T.theme === 'sky') {
    // Rochers sous la route (route « flottante »)
    const under = [];
    for (let i = 0; i < N; i += 9) if (!T.gap[i] && !overRoad(i)) under.push([T.x[i], T.y[i] - 3 - 6, T.z[i], T.w[i] + 1.2, 12 + Math.random() * 6, T.w[i] * 0.7, Math.PI, T.ang[i]]);
    const coneG = new THREE.ConeGeometry(1, 1, 7);
    inst(coneG, new THREE.MeshLambertMaterial({ color: 0x8b7560, flatShading: true }), under, false);
    // Îles flottantes avec arbres
    const rocks = [], grass = [], trunks = [], leaves = [];
    let tries = 0;
    while (rocks.length < (HQ ? 22 : 12) && tries++ < 400) {
      const i = (Math.random() * N) | 0, side = Math.random() < 0.5 ? 1 : -1, off = T.w[i] + 35 + Math.random() * 120, r = 9 + Math.random() * 16;
      const x = T.x[i] + T.nx[i] * off * side, z = T.z[i] + T.nz[i] * off * side, y = T.y[i] - 25 + Math.random() * 30;
      if (!farFromTrack(x, z, r)) continue;
      rocks.push([x, y - r * 0.7, z, r, r * 1.4, r, Math.PI, Math.random() * 6]);
      grass.push([x, y, z, r * 1.02, 1.6, r * 1.02]);
      const nt = 2 + ((Math.random() * 5) | 0);
      for (let t = 0; t < nt; t++) {
        const a = Math.random() * 6.3, d = Math.random() * r * 0.7, tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d, ts = 0.8 + Math.random() * 0.8;
        trunks.push([tx, y + 2 * ts, tz, ts, 3 * ts, ts]);
        leaves.push([tx, y + 5.5 * ts, tz, 2.6 * ts, 4.5 * ts, 2.6 * ts]);
      }
    }
    inst(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshLambertMaterial({ color: 0x9a7b5c, flatShading: true }), rocks, true);
    inst(new THREE.CylinderGeometry(1, 0.9, 1, 12), new THREE.MeshLambertMaterial({ color: 0x5cc24a }), grass, false);
    inst(new THREE.CylinderGeometry(0.25, 0.35, 1, 6), new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), trunks, true);
    inst(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshLambertMaterial({ color: 0x2f9e44, flatShading: true }), leaves, true);
    // Nuages (grappes de boules)
    const puffs = [];
    for (let c = 0; c < (HQ ? 70 : 35); c++) {
      const a = Math.random() * 6.3, r = 120 + Math.random() * 700, up = Math.random() < 0.55;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = up ? 55 + Math.random() * 70 : -45 - Math.random() * 30;
      const k = 8 + Math.random() * 12;
      for (let b = 0; b < 5; b++) puffs.push([x + (Math.random() - 0.5) * k * 3, y + Math.random() * k * 0.4, z + (Math.random() - 0.5) * k * 2, k * (0.7 + Math.random() * 0.6), k * 0.6, k * (0.7 + Math.random() * 0.6)]);
    }
    inst(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a4a5a }), puffs, false);
  } else {
    // Piliers de pierre jusqu'à la lave
    const pil = [];
    for (let i = 0; i < N; i += 12) if (!T.gap[i] && !overRoad(i)) { const h = T.y[i] - 3 - th.gy; pil.push([T.x[i], th.gy + h / 2, T.z[i], T.w[i] * 0.35, h, T.w[i] * 0.35]); }
    inst(new THREE.CylinderGeometry(1, 1.25, 1, 9), new THREE.MeshLambertMaterial({ color: 0x3b2a24, flatShading: true }), pil, true);
    const rk = [];
    for (let i = 0; i < (HQ ? 160 : 80); i++) {
      const a = Math.random() * 6.3, r = 40 + Math.random() * 520, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, k = 5 + Math.random() * 22;
      if (!farFromTrack(x, z, k * 0.6)) continue;
      rk.push([x, th.gy + k * 0.25, z, k, k * (0.5 + Math.random() * 1.2), k, Math.random(), Math.random() * 6]);
    }
    inst(lumpGeo(1, 0.3, 2.2, 3), new THREE.MeshLambertMaterial({ color: 0x2e1d18, flatShading: true }), rk, true); // roche volcanique irrégulière
    // Volcan avec cratère lumineux + fumée
    const vx = T.center ? T.center[0] : cx - 20, vz = T.center ? T.center[1] : cz + 10;
    const vol = new THREE.Mesh(D(new THREE.CylinderGeometry(12, 58, 110, 20, 1, true)), D(new THREE.MeshLambertMaterial({ color: 0x2a1812, flatShading: true, side: THREE.DoubleSide })));
    vol.position.set(vx, th.gy + 55, vz); g.add(vol);
    const crater = new THREE.Mesh(D(new THREE.CircleGeometry(12, 20)), D(new THREE.MeshBasicMaterial({ color: 0xffa020 })));
    crater.rotation.x = -Math.PI / 2; crater.position.set(vx, th.gy + 109, vz); g.add(crater);
    anim.push((dt, now) => {
      if (Math.random() < dt * 8 * EMIT) SMOKE.emit(vx + (Math.random() - 0.5) * 12, th.gy + 112, vz + (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 2, 6 + Math.random() * 4, (Math.random() - 0.5) * 2, 0x3a3030, 0.55, 14, 7, -0.3, 2.5);
      if (Math.random() < dt * 6 * EMIT) FX.emit(vx + (Math.random() - 0.5) * 8, th.gy + 110, vz + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 14, 18 + Math.random() * 10, (Math.random() - 0.5) * 14, 0xff8a20, 1, 2.5, 2.5, 12, 0);
    });
  }
}

// =================== Course ===================
function startRace(m) {
  endRace();
  closeQuiz();
  const T = buildTrack(m.s.track);
  if (typeof ambienceStart === 'function') { musicStop(); ambienceStart(m.s.track); }
  R = { s: m.s, T, ccd: CCS[m.s.cc], goAt: performance.now() + m.go, mode: 'count', ents: new Map(), me: null, k: null,
    item: null, stealReady: performance.now() + 6000, lastSend: 0, lastHud: 0, rank: [], proj: new Map(), oils: new Map(),
    boxMask: -1, coinMask: null, fallT: 0, spinT: 0, fell: false, q: null, quizReason: '', camInit: false, lastBanner: '', shake: 0 };
  R.world = buildWorld(T);
  R.intro = makeIntro(T); R.introSkip = false; R.introOn = false;
  // Préchauffage : on rend une fois chaque plan de l'intro (et la vue de poursuite) dans une petite image invisible,
  // pour que géométries et textures soient déjà sur la carte graphique quand les plans s'enchaînent.
  try { const rt = new THREE.WebGLRenderTarget(96, 54), keep = camera.position.clone();
    for (const sh of R.intro) { sh(0.5); camera.position.copy(_iv); camera.lookAt(_il); camera.updateMatrixWorld(); renderer.setRenderTarget(rt); renderer.render(scene, camera); }
    renderer.setRenderTarget(null); rt.dispose(); camera.position.copy(keep); } catch (e) { renderer.setRenderTarget(null); }
  for (const d of m.ents) {
    const ent = { id: d.id, name: d.name, bot: d.bot, lvl: d.lvl, kart: d.kart, wheel: d.wheel, char: d.char, color: d.color, vis: makeKartVis(d),
      buf: [[0, d.x, d.z, d.y, d.h]], flags: 0, rx: d.x, rz: d.z, ry: d.y, rh: d.h };
    R.ents.set(d.id, ent);
    if (d.id === myId) {
      R.me = ent; R.k = newKart(d.kart, d.char, d.wheel);
      Object.assign(R.k, { x: d.x, z: d.z, y: d.y, h: d.h, idx: d.idx, lat: d.lat, lap: 0 });
      ent.vis.label.visible = false;
    }
  }
  buildMinimap(T);
  // Compile tous les shaders pendant le compte à rebours (sinon chaque nouvelle matière fige l'image en course)
  try { renderer.compile(scene, camera); } catch (e) {}
  // Envoie toutes les textures à la carte graphique maintenant (sinon chaque nouvelle texture vue pendant l'intro fait un à-coup)
  try { const seen = new Set(); scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) for (const k of ['map', 'normalMap', 'emissiveMap', 'alphaMap', 'roughnessMap']) { const t = m[k]; if (t && t.isTexture && !seen.has(t)) { seen.add(t); renderer.initTexture(t); } } }); } catch (e) {}
  updateItemHud();
  $("#hCoins").textContent = "0";
  $('#feed').innerHTML = '';
  show('game');
}

function endRace() {
  $('#introCard').classList.remove('on'); $('#hud').classList.remove('intro');
  if (!R) return;
  for (const e of R.ents.values()) {
    scene.remove(e.vis.group); e.vis.labelTex.dispose(); e.vis.label.material.dispose();
  }
  for (const p of R.proj.values()) scene.remove(p.mesh);
  for (const o of R.oils.values()) scene.remove(o.mesh);
  scene.remove(R.world.group);
  for (const d of R.world.dispose) d.dispose();
  R.world.boxes.dispose(); R.world.qboxes.dispose(); R.world.coins.dispose();
  sky.visible = false; scene.fog = null;
  if (scene.userData.envRT) { scene.userData.envRT.dispose(); scene.userData.envRT = null; scene.environment = null; }
  R = null;
  if (typeof musicStop === 'function') musicStop();
  banner('');
  $('#fx').className = '';
}

function onSnap(m) {
  if (!R) return;
  const now = performance.now();
  for (const a of m.e) {
    const e = R.ents.get(a[0]);
    if (!e) continue;
    e.flags = a[6]; e.lap = a[7]; e.idx = a[8];
    const kk = a[5] & 15, ww = a[5] >> 4;
    if (e.kart !== kk || e.wheel !== ww) {
      e.kart = kk; e.wheel = ww; setKartBody(e.vis, kk, ww);
      if (e === R.me) { R.k.kart = kk; R.k.wheel = ww; }
      burst(e.rx, e.ry + 1, e.rz, 0xffd23f, 25);
    }
    if (e !== R.me) { e.buf.push([now, a[1], a[2], a[3], a[4]]); if (e.buf.length > 6) e.buf.shift(); }
  }
  syncList(R.proj, m.p, now, true, () => { const o = new THREE.Mesh(G.obus, M.obus); o.castShadow = HQ; return o; });
  syncList(R.oils, m.o, now, false, () => new THREE.Mesh(G.oil, M.oil));
  // Boîte ramassée → confettis
  if (R.boxMask !== -1) {
    const gone = R.boxMask & ~m.b, B = R.T.boxes;
    for (let i = 0; i < B.length; i++) if ((gone >> i) & 1) confetti(B[i].x, B[i].y + 1.3, B[i].z);
  }
  if (m.c) { // pièces ramassées → étincelles dorées
    if (R.coinMask) for (let i = 0; i < m.c.length; i++) if (R.coinMask[i] === "1" && m.c[i] === "0") { const c = R.T.coins[i]; burst(c.x, c.y + 1, c.z, 0xffd23f, 10); }
    R.coinMask = m.c;
  }
  R.boxMask = m.b; R.rank = m.r;
}
function syncList(map, arr, now, interp_, make) {
  const seen = new Set();
  for (const a of arr) {
    let o = map.get(a[0]);
    if (!o) { o = { mesh: make(), buf: [] }; scene.add(o.mesh); map.set(a[0], o); }
    if (interp_) { o.buf.push([now, a[1], a[2], a[3], 0]); if (o.buf.length > 5) o.buf.shift(); }
    else o.mesh.position.set(a[1], a[3] + 0.06, a[2]);
    seen.add(a[0]);
  }
  for (const [id, o] of map) if (!seen.has(id)) {
    if (interp_ && o.buf.length) { const b = o.buf[o.buf.length - 1]; burst(b[1], b[3] + 0.8, b[2], 0xff5a1f, 30); }
    scene.remove(o.mesh); map.delete(id);
  }
}

// Interpolation entre deux instantanés reçus (rendu 110 ms dans le passé = fluide)
const _tpc = {};
const tmp = [0, 0, 0, 0];
function interp(buf, rt) {
  const n = buf.length;
  if (!n) return false;
  let a = buf[0], b = buf[0];
  if (rt >= buf[n - 1][0]) a = b = buf[n - 1];
  else for (let i = n - 1; i >= 1; i--) if (buf[i - 1][0] <= rt) { a = buf[i - 1]; b = buf[i]; break; }
  const f = b === a ? 0 : Math.min(1, Math.max(0, (rt - a[0]) / (b[0] - a[0])));
  tmp[0] = a[1] + (b[1] - a[1]) * f; tmp[1] = a[2] + (b[2] - a[2]) * f; tmp[2] = a[3] + (b[3] - a[3]) * f;
  tmp[3] = a[4] + wrapAngle(b[4] - a[4]) * f;
  return true;
}

// ---------- Effets ----------
const TIER_COL = [0xdddddd, 0x3fa9ff, 0xff8a1f, 0xc04dff];
function burst(x, y, z, hex, n) {
  n = Math.round(n * EMIT);
  for (let i = 0; i < n; i++) FX.emit(x, y, z, (Math.random() - 0.5) * 16, Math.random() * 10, (Math.random() - 0.5) * 16, hex, 1, 0.9, 0.6 + Math.random() * 0.4, 14, 0);
  for (let i = 0; i < n / 3; i++) SMOKE.emit(x, y, z, (Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4, 0x555555, 0.5, 2.5, 1.2, -1, 2);
}
const CONF = [0xffd84d, 0xff7ad9, 0x5ad1ff, 0x7dff8a, 0xffffff];
function confetti(x, y, z) {
  const n = Math.round(22 * EMIT);
  for (let i = 0; i < n; i++) SMOKE.emit(x, y, z, (Math.random() - 0.5) * 10, 3 + Math.random() * 6, (Math.random() - 0.5) * 10, CONF[i % 5], 1, 0.45, 1.1, 12, 0);
}
function dust(x, y, z, n) {
  n = Math.round(n * EMIT);
  for (let i = 0; i < n; i++) SMOKE.emit(x + (Math.random() - 0.5) * 2, y + 0.2, z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6, R && R.T.theme === 'lava' ? 0x5a4a44 : 0xe8eef5, 0.6, 1.6, 0.8, 0, 2.2);
}
// Particules d'un kart (étincelles de drift, flammes du turbo, traînée du planeur)
function kartParticles(x, y, z, h, fl, dt) {
  const fx = Math.sin(h), fz = Math.cos(h), lx = Math.cos(h), lz = -Math.sin(h);
  const rate = dt * 60 * EMIT;
  if (fl & 1) {
    const tier = (fl >> 10) & 3, colr = TIER_COL[tier];
    for (const sd of [1, -1]) {
      if (Math.random() > rate * (tier ? 1.4 : 0.5)) continue;
      const px = x - fx * 1.1 + lx * 0.9 * sd, pz = z - fz * 1.1 + lz * 0.9 * sd;
      if (tier) FX.emit(px, y + 0.25, pz, lx * sd * (2 + Math.random() * 3) - fx * 3, 2 + Math.random() * 4, lz * sd * (2 + Math.random() * 3) - fz * 3, colr, 1, 0.55, 0.3, 18, 0);
      else SMOKE.emit(px, y + 0.2, pz, -fx * 2, 1, -fz * 2, 0xf0f0f0, 0.35, 1, 0.5, 0, 2);
    }
  }
  if (fl & 16 && Math.random() < rate) {
    FX.emit(x - fx * 2.1, y + 0.55, z - fz * 2.1, -fx * 6 + (Math.random() - 0.5) * 2, 1 + Math.random(), -fz * 6 + (Math.random() - 0.5) * 2, Math.random() < 0.5 ? 0xffb02e : 0xff4d1a, 1, 1.1, 0.35, 0, -0.5);
  }
  if (fl & 512 && Math.random() < rate * 0.6) {
    for (const sd of [1, -1]) SMOKE.emit(x + lx * 2.4 * sd, y + 2.7, z + lz * 2.4 * sd, -fx * 3, 0, -fz * 3, 0xffffff, 0.5, 0.6, 0.6, 0, 1);
  }
}

// ---------- Manette ----------
const PAD = { prev: [], on: false };
window.addEventListener("gamepadconnected", e => {
  PAD.on = true;
  // Manettes PlayStation (DualSense / DualShock) : symboles ✕ ○ □ △ au lieu de A B X Y
  PAD.ps = /054c|dualsense|dualshock|playstation|wireless controller/i.test(e.gamepad.id);
  toast(PAD.ps ? "🎮 Manette PlayStation connectée" : "🎮 Manette connectée");
});
const padGlyph = i => (PAD.ps ? ["✕", "○", "□", "△"] : ["A", "B", "X", "Y"])[i];
window.addEventListener('gamepaddisconnected', () => { PAD.on = false; toast('🎮 Manette déconnectée'); });
function getPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) if (p && p.connected) return p;
  return null;
}
const btn = (p, i) => { const b = p.buttons[i]; return !!b && (b.pressed || b.value > 0.4); };
function rumble(ms, strong, weak) {
  if (cfgOk() && !CFG.rumble) return;
  const p = getPad();
  if (p && p.vibrationActuator && p.vibrationActuator.playEffect) p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
}
// Boutons (disposition standard) : A=0 B=1 X=2 Y=3 LB=4 RB=5 LT=6 RT=7 Select=8 Start=9 Croix=12..15
function pollPad() {
  const p = getPad();
  if (!p) return null;
  const pressed = i => btn(p, i) && !PAD.prev[i];
  if (cfgOk() && MENU.open) { menuPad(p, pressed); for (let i = 0; i < p.buttons.length; i++) PAD.prev[i] = btn(p, i); return p; }
  if (SEL.active) {
    // Navigation du menu : croix ou stick (avec répétition au relâchement)
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0, sx = ax > 0.6 ? 1 : ax < -0.6 ? -1 : 0, sy = ay > 0.6 ? 1 : ay < -0.6 ? -1 : 0;
    if (pressed(15) || (sx === 1 && SEL.stickX !== 1)) selMove(1, 0);
    if (pressed(14) || (sx === -1 && SEL.stickX !== -1)) selMove(-1, 0);
    if (pressed(13) || (sy === 1 && SEL.stickY !== 1)) selMove(0, 1);
    if (pressed(12) || (sy === -1 && SEL.stickY !== -1)) selMove(0, -1);
    if (pressed(0) || pressed(9)) selToggleReady();
    SEL.stickX = sx; SEL.stickY = sy;
    for (let i = 0; i < p.buttons.length; i++) PAD.prev[i] = btn(p, i);
    return p;
  }
  if (R && R.mode === 'count' && R.introOn && (pressed(0) || pressed(1) || pressed(9))) { // passer l'intro
    R.introSkip = true; if (R.T._grass) R.T._grass.visible = true; R.introOn = false; $('#introCard').classList.remove('on'); $('#hud').classList.remove('intro'); R.camInit = false;
    for (let i = 0; i < p.buttons.length; i++) PAD.prev[i] = btn(p, i); return p;
  }
  if (R && R.mode === 'quiz') { for (let i = 0; i < 4; i++) if (pressed(i)) answerQuiz(i); }
  else if (R && R.mode === 'drive') {
    if (pressed(4) || pressed(2)) useItem();
    if (pressed(3)) tryStealKart();
    if (pressed(8)) respawn();
  }
  if (pressed(9) || (!R && pressed(0))) {
    let clicked = false;
    for (const id of ["#btnStart", "#btnNext", "#btnAgain"]) { const b = $(id); if (b.offsetParent && !b.classList.contains("hidden")) { b.click(); clicked = true; break; } }
    if (!clicked && pressed(9) && R) openMenu(); // Start en course = Réglages / pause
  }
  for (let i = 0; i < p.buttons.length; i++) PAD.prev[i] = btn(p, i);
  return p;
}

// ---------- Entrées ----------
const keys = new Set();
const inp = { up: false, down: false, steer: 0, drift: false };
function useItem() { if (R && R.item && R.mode === 'drive') { toHost({ t: 'use' }); R.item = null; updateItemHud(); } }
function tryStealKart() { if (R && R.mode === 'drive' && performance.now() >= R.stealReady) { R.stealReady = performance.now() + 600; toHost({ t: 'steal' }); } }
// ---------- Intro du circuit : plusieurs plans de caméra « coupés », titre du circuit ----------
const _iv = new THREE.Vector3(), _il = new THREE.Vector3();
function makeIntro(T) {
  const N = T.N, { cx, cz, R: rad } = trackCenter(T), shots = [], P = (f, lat, up) => { const i = ((Math.round(f * N) % N) + N) % N; return [T.x[i] + T.nx[i] * lat, yAt(T, i, 0) + up, T.z[i] + T.nz[i] * lat, i]; };
  let my = 0; for (let i = 0; i < N; i++) my += T.y[i]; my /= N;
  let bank = 0; for (let i = Math.round(N * 0.2); i < N * 0.85; i++) if (Math.abs(T.bk[i]) > Math.abs(T.bk[bank])) bank = i;
  const a0 = Math.random() * 6.28;
  // 1. vue aérienne qui tourne autour du circuit
  shots.push(t => { const a = a0 + t * 0.35; _iv.set(cx + Math.cos(a) * rad * 0.95, my + rad * 0.42 + 40, cz + Math.sin(a) * rad * 0.95); _il.set(cx, my, cz); });
  // 2. travelling bas le long de la route (la caméra file entre les murs)
  const f2 = 0.3 + Math.random() * 0.2;
  shots.push(t => { const f = f2 + t * 0.045, p = P(f, 0, 2.2), q = P(f + 0.03, 0, 1.2); _iv.set(p[0], p[1], p[2]); _il.set(q[0], q[1], q[2]); });
  // 3. plan fixe à l'extérieur du virage relevé le plus marqué
  shots.push(t => { const i = bank, sd = T.bk[i] < 0 ? -1 : 1, lat = (T.w[i] + 14) * sd, j = (i - 10 + N) % N;
    _iv.set(T.x[j] + T.nx[j] * lat, T.y[j] + 3 + t * 1.5, T.z[j] + T.nz[j] * lat); _il.set(T.x[i], T.y[i] + 1, T.z[i]); });
  // 4. la grille de départ : on arrive de face sur les pilotes
  shots.push(t => { const p = P(0.012 - t * 0.008, 0, 4.5 - t * 2.2), q = P(-0.01, 0, 1); _iv.set(p[0], p[1], p[2]); _il.set(q[0], q[1], q[2]); });
  return shots;
}
function introCam(now, dt) {
  if (!R.intro || R.introSkip) return false;
  const start = R.goAt - 3800 - INTRO_MS_C, t = (now - start) / INTRO_MS_C;
  if (t >= 1 || t < 0) { if (t >= 1 && R.introOn) { if (R.T._grass) R.T._grass.visible = true; R.introOn = false; $('#introCard').classList.remove('on'); $('#hud').classList.remove('intro'); R.camInit = false; } return false; }
  if (!R.introOn) { R.introOn = true; const c = $('#introCard'), cup = lobby && lobby.s && cupOf(lobby.s.cup);
    $('#hud').classList.add('intro');
    c.innerHTML = `<small>${cup ? `${cup.icon} ${cup.name} — course ${(lobby.s.round | 0) + 1}/4` : 'Course libre'}</small><b>${R.T.name}</b>`; c.classList.add('on'); }
  const n = R.intro.length, k = Math.min(n - 1, Math.floor(t * n)), lt = t * n - k;
  R.intro[k](lt);
  if (R.T._grass) R.T._grass.visible = k !== 0;
  camera.position.copy(_iv); camera.lookAt(_il);
  if (Math.abs(camera.fov - 62) > 0.2) { camera.fov = 62; camera.updateProjectionMatrix(); }
  return true;
}
const INTRO_MS_C = 7000;
addEventListener('keydown', () => { if (R && R.mode === 'count' && R.introOn) { R.introSkip = true; if (R.T._grass) R.T._grass.visible = true; R.introOn = false; $('#introCard').classList.remove('on'); $('#hud').classList.remove('intro'); R.camInit = false; } });
function respawn() { if (R && R.mode === 'drive' && !R.k.air) { placeOnTrack(R.k, R.T, R.k.idx, 0, -1); R.k.stun = 0.4; R.camInit = false; } }
window.addEventListener('keydown', e => {
  if (e.target.tagName === "INPUT") return;
  if (e.code === "Escape" || e.code === "F1") { e.preventDefault(); toggleMenu(); return; }
  if (e.code === "F2") { e.preventDefault(); CFG.perf = !CFG.perf; saveCfg(); updatePerfOverlay(); return; }
  if (MENU.open) { e.preventDefault(); menuKey(e.code); return; }
  keys.add(e.code);
  if (SEL.active) {
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }[e.code];
    if (mv) { e.preventDefault(); selMove(mv[0], mv[1]); }
    if (e.code === "Enter" || e.code === "Space") { e.preventDefault(); selToggleReady(); }
    return;
  }
  // Écran des résultats : Entrée = course suivante (Grand Prix) ou retour au salon
  if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !$('#results').classList.contains('hidden')) {
    for (const id of ['#btnNext', '#btnAgain']) { const b = $(id); if (!b.classList.contains('hidden') && b.offsetParent) { e.preventDefault(); b.click(); break; } }
    return;
  }
  if (!R) return;
  if (R.mode === 'quiz') {
    const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 }[e.code];
    if (n !== undefined) answerQuiz(n);
    return;
  }
  if (e.code === 'Space') { e.preventDefault(); useItem(); }
  if (e.code === 'KeyE') tryStealKart();
  if (e.code === 'KeyR') respawn();
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
let kbSteer = 0;
function readInput(p, dt) {
  inp.up = keys.has('KeyW') || keys.has('ArrowUp');
  inp.down = keys.has('KeyS') || keys.has('ArrowDown');
  // Clavier : direction lissée → on peut doser un virage ou un drift en tapotant
  const target = ((keys.has("KeyA") || keys.has("ArrowLeft")) ? 1 : 0) - ((keys.has("KeyD") || keys.has("ArrowRight")) ? 1 : 0);
  kbSteer += (target - kbSteer) * Math.min(1, (dt || 0.016) * (target === 0 ? 14 : 9));
  inp.steer = Math.abs(kbSteer) < 0.02 ? 0 : kbSteer;
  inp.drift = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (p) {
    if (btn(p, 0) || btn(p, 7)) inp.up = true;
    if (btn(p, 1) || btn(p, 6)) inp.down = true;
    if (btn(p, 5)) inp.drift = true;
    let ax = p.axes[0] || 0;
    const dz = 0.15;
    ax = Math.abs(ax) < dz ? 0 : (ax - Math.sign(ax) * dz) / (1 - dz);
    if (btn(p, 14)) ax = -1; if (btn(p, 15)) ax = 1;
    if (ax) inp.steer = -ax;
  }
  return inp;
}
const NO_INPUT = { up: false, down: false, steer: 0, drift: false };
const autoInp = { up: true, down: false, steer: 0, drift: false };
function autoInput(k, T) {
  const s = autoSteer(k, T, 0) * 2.5;
  autoInp.steer = s > 1 ? 1 : s < -1 ? -1 : s;
  autoInp.up = k.v < kStats(k).speed * R.ccd.mul * 0.6;
  return autoInp;
}

// Les karts se repoussent (seul notre kart bouge côté client)
function collideOthers(k) {
  if (k.air) return;
  for (const e of R.ents.values()) {
    if (e === R.me || (e.flags & (2 | 128 | 256))) continue;
    const dx = k.x - e.rx, dz = k.z - e.rz, d2 = dx * dx + dz * dz;
    if (d2 < 3.6 && d2 > 0.0001) {
      // Le plus lourd pousse le plus léger (poids du personnage + kart + roues)
      const my = kStats(k).mass, ot = kStats(e).mass, share = Math.min(1.6, 2 * ot / (my + ot));
      const d = Math.sqrt(d2), p = (1.9 - d) * share;
      k.x += dx / d * p; k.z += dz / d * p; k.v *= 1 - 0.03 * share;
      if (p > 0.3) { R.shake = Math.max(R.shake, 0.15); rumble(80, 0.2, 0.4); }
    }
  }
}

// ---------- Boucle principale ----------
const camPos = new THREE.Vector3(), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), vs = new THREE.Vector3(), vp = new THREE.Vector3();
let lastT = performance.now(), lastDraw = 0;
const cfgOk = () => typeof CFG !== "undefined";
function loop(t) {
  requestAnimationFrame(loop);
  if (cfgOk()) { screenTick(t); flushScale(); }
  // Limite d'images : on saute les images qui arrivent trop tôt (marge de 1,5 ms pour suivre l'écran)
  if (cfgOk() && CFG.fps && t - lastDraw < 1000 / CFG.fps - 1.5) return;
  lastDraw = t;
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  if (cfgOk()) perfFrame(t);
  const pad = pollPad();
  if (SEL.active) { updateSelectTimer(t); renderPreview(dt); return; }
  if (!R && typeof menuPreview === 'function' && menuPreview()) { renderPreview(dt); return; } // menus : ton pilote en 3D
  if (!R) return;
  const w0 = performance.now();
  if (!(cfgOk() && MENU.paused)) { updateRace(dt, t, pad); FX.update(dt); SMOKE.update(dt); }
  if (typeof renderFrame === 'function') renderFrame(scene, camera); else renderer.render(scene, camera);
  if (cfgOk()) perfWork(performance.now() - w0, t);
}
requestAnimationFrame(loop);

function myFlags() {
  const k = R.k, mo = R.mode;
  const base = (mo === 'drive' || mo === 'done') ? kartFlags(k) : (k.boost > 0 ? 16 : 0);
  return base | (mo === 'fall' ? 2 : 0) | (mo === 'quiz' || mo === 'spin' ? 4 : 0) | (R.fell ? 128 : 0);
}

function updateRace(dt, now, pad) {
  const k = R.k, T = R.T;
  if (!k) return;
  // --- notre kart ---
  if (R.mode === 'count') {
    const left = R.goAt - now, n = Math.ceil(left / 1000), L = R.world.lamps;
    if (left > 0) {
      if (n <= 3 && R.lastBanner !== n) { R.lastBanner = n; banner(n); sfx('count'); }
      for (let i = 0; i < 3; i++) L[i].color.setHex(n <= 3 - i ? 0xff2020 : 0x331111);
    } else {
      R.mode = 'drive'; banner('GO !'); sfx('go'); if (typeof musicStart === 'function') musicStart(R.s.track); rumble(200, 0.5, 0.5);
      for (const l of L) l.color.setHex(0x22ff55);
      setTimeout(() => { if (R && R.mode !== 'done') banner(''); }, 900);
    }
  } else if (R.mode === 'drive' || R.mode === 'done') {
    const input = R.mode === "done" ? autoInput(k, T) : (cfgOk() && MENU.open) ? NO_INPUT : readInput(pad, dt);
    const wasAir = k.air, wasBoost = k.boost > 0;
    let rem = dt;
    while (rem > 0.0001) { const h = Math.min(rem, 1 / 60); rem -= h; stepKart(k, input, h, T, R.ccd.mul); if (k.falling) break; }
    if (!k.falling) collideOthers(k);
    // Camions : choc = tête-à-queue
    if (T.traffic.length && k.stun <= 0 && !k.falling && trafficHit(k, T, (now - R.goAt) / 1000)) {
      k.stun = 0.9; k.v *= 0.25; k.drift = 0; burst(k.x, k.y + 1, k.z, 0xffffff, 20); sfx("hit"); rumble(350, 0.8, 0.5); R.shake = 0.5;
    }
    if (k.off && Math.abs(k.v) > 6 && Math.random() < 0.6 * EMIT) dust(k.x, k.y, k.z, 1);
    if (k.air && !wasAir) { sfx(k.air === 2 ? 'glide' : 'jump'); dust(k.x, k.y, k.z, 8); }
    if (k.landed) { k.landed = 0; R.squash = 1; dust(k.x, k.y, k.z, 14); R.shake = Math.max(R.shake, 0.25); rumble(120, 0.4, 0.3); }
    if (k.mt) { sfx(k.mt >= 3 ? 'ultra' : 'boost'); rumble(150 + k.mt * 80, 0.3 + k.mt * 0.15, 0.6); R.shake = Math.max(R.shake, 0.1 * k.mt); k.mt = 0; }
    else if (k.boost > 0 && !wasBoost) sfx('boost');
    if (k.falling) {
      if (R.mode === 'drive') { R.mode = 'fall'; R.fallT = 0; R.fell = true; k.drift = 0; k.boost = 0; k.air = 0; toHost({ t: 'fall' }); sfx('fall'); rumble(400, 0.7, 0.3); }
      else placeOnTrack(k, T, k.idx, 0, 1);
    }
    if (R.mode === 'drive' && k.lap > R.s.laps) {
      R.mode = 'done'; sfx('go');
      const pos = R.rank.indexOf(myId) + 1;
      banner('🏁 ARRIVÉE !'); setTimeout(() => R && banner(pos ? `${pos}${pos === 1 ? 'er' : 'e'} / 12` : '', true), 1800);
    }
  } else if (R.mode === 'fall') {
    R.fallT += dt; k.y -= dt * (6 + R.fallT * 30);
    k.x += Math.sin(k.h) * k.v * dt * 0.5; k.z += Math.cos(k.h) * k.v * dt * 0.5;
    if (R.fallT > 1.0) openQuiz('Tu es tombé dans le vide !');
  } else if (R.mode === 'spin') {
    R.spinT -= dt; k.h += dt * 11;
    if (R.spinT <= 0) openQuiz(R.quizReason);
  } else if (R.mode === 'quiz') updateQuizTimer(now);

  if (now - R.lastSend > 50) {
    R.lastSend = now;
    toHost({ t: 'st', d: [r2(k.x), r2(k.z), r2(k.y), r3(k.h), Math.round(k.v * 10) / 10, k.idx, k.lap, myFlags()] });
  }

  // --- tous les karts ---
  const rt = now - 110;
  let near = false;
  for (const e of R.ents.values()) {
    const v = e.vis, mine = e === R.me;
    let x, z, y, h, fl;
    if (mine) { x = k.x; z = k.z; y = k.y; h = k.h; fl = myFlags() | (e.flags & 8); }
    else {
      if (!interp(e.buf, rt)) continue;
      x = tmp[0]; z = tmp[1]; y = tmp[2]; h = tmp[3]; fl = e.flags;
      if (!(fl & (2 | 4 | 32 | 128)) && R.mode === 'drive') { const dx = x - k.x, dz = z - k.z; if (dx * dx + dz * dz < STEAL_R * STEAL_R) near = true; }
    }
    e.rx = x; e.rz = z; e.ry = y;
    const vis = !((fl & 128) && (fl & 4)) && !(T.solid && y < THEMES[T.theme].gy - 0.3);
    v.group.visible = vis;
    if (!vis) continue;
    v.group.position.set(x, y, z);
    let yaw = h;
    if (fl & 64) yaw += now * 0.015;
    else if ((fl & 4) && !(fl & 128) && !mine) yaw += now * 0.006;
    // Angle de dérapage visuel (lissé, plus de saut brusque au début/fin du drift)
    if (mine) { const target = (fl & 1) ? k.ddir * 0.28 : 0; R.visYaw = (R.visYaw || 0) + (target - (R.visYaw || 0)) * Math.min(1, dt * 7); yaw += R.visYaw; }
    v.group.rotation.y = yaw;
    // Le kart épouse le dévers de la route (roulis), sauf en l'air
    { const bi = mine ? k.idx : (e.idx || 0), bk = T.bk[bi] || 0, al = Math.cos(wrapAngle(h - T.ang[bi]));
      v.group.rotation.order = 'YXZ'; const tz = (fl & 256) ? 0 : Math.atan(bk) * al; v.group.rotation.z += (tz - v.group.rotation.z) * Math.min(1, dt * 10); }
    // Saut du drift, inclinaison, figure en l'air
    // Petit saut du drift, suspension qui vibre à haute vitesse, écrasement à l'atterrissage
    const spd = mine ? Math.abs(k.v) : 20, bob = !(fl & 256) ? Math.sin(now * 0.031 + e.id * 1.3) * 0.018 * Math.min(1, spd / 20) : 0;
    if (mine) R.squash = Math.max(0, (R.squash || 0) - dt * 4);
    const sq = mine ? Math.sin((R.squash || 0) * Math.PI) * 0.12 : 0;
    v.root.position.y = (mine && k.hop > 0 ? Math.sin((0.25 - k.hop) / 0.25 * Math.PI) * 0.6 : 0) + bob;
    v.root.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
    if (fl & 4096) v.root.rotation.z += dt * 14;
    else {
      // Vitesse de rotation (lissée) : le pilote se penche et tourne la tête dans les virages
      const tr = dt > 0 ? wrapAngle(h - (e.prevH === undefined ? h : e.prevH)) / dt : 0;
      e.tr = (e.tr || 0) + (Math.max(-3, Math.min(3, tr)) - (e.tr || 0)) * Math.min(1, dt * 6);
      const st = mine ? inp.steer : Math.max(-1, Math.min(1, e.tr * 0.6));
      v.root.rotation.z = !(fl & 256) ? -st * 0.07 : 0;
      const look = (fl & 1 ? (mine ? k.ddir : Math.sign(e.tr)) * 0.35 : 0) + st * 0.3;
      for (const hd of v.heads) { hd.rotation.y += (look - hd.rotation.y) * Math.min(1, dt * 8); hd.rotation.x = Math.sin(now * 0.004 + e.id) * 0.03 - (fl & 16 ? 0.08 : 0); hd.rotation.z = -st * 0.1; }
    }
    e.prevH = h;
    v.root.rotation.x = (fl & 256) && !(fl & 512) ? -0.15 : 0;
    // Ombre posée sur la route même en l'air
    v.shadow.position.y = (fl & 256) ? Math.max(-8, T.y[e === R.me ? k.idx : (e.idx || 0)] - y) + 0.05 : 0.05;
    v.shadow.visible = !(fl & 2);
    v.flame.visible = !!(fl & 16);
    if (fl & 16) { const f = 0.8 + Math.random() * 0.7; v.flame.scale.set(1, 1, f); }
    v.shield.visible = !!(fl & 8);
    const gt = (fl & 512) ? 1 : 0; v.gl += (gt - v.gl) * Math.min(1, dt * 8);
    v.glider.visible = v.gl > 0.03; if (v.glider.visible) v.glider.scale.set(v.gl, v.gl, v.gl);
    v.quiz.visible = !!(fl & 4) && !mine;
    const dcx = x - camera.position.x, dcz = z - camera.position.z, cd2 = dcx * dcx + dcz * dcz;
    if (!mine) { v.label.visible = cd2 > 70 && cd2 < 9000; if (cd2 < 26) v.group.visible = false; } // rien ne colle à la caméra
    const far = cd2 > 1225; // au-delà de 35 m : modèles légers
    if (v.far !== far) v.setLod(far);
    if (cd2 < 8000) kartParticles(x, y, z, h, fl, dt);
  }
  for (const p of R.proj.values()) if (interp(p.buf, rt)) {
    p.mesh.position.set(tmp[0], tmp[2] + 0.7, tmp[1]);
    if (Math.random() < EMIT) FX.emit(tmp[0], tmp[2] + 0.7, tmp[1], (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, 0xff6a1a, 1, 1.2, 0.35, 0, -0.5);
  }
  for (const f of R.world.anim) f(dt, now);
  if (T.theme === 'lava' && Math.random() < dt * 25 * EMIT) // braises autour de la caméra
    FX.emit(camera.position.x + (Math.random() - 0.5) * 80, T.y[k.idx] - 10, camera.position.z + (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 2, 3 + Math.random() * 3, (Math.random() - 0.5) * 2, 0xff7a1a, 0.9, 0.35, 4, -0.2, 0);

  // Boîtes (instanciées)
  const B = T.boxes, bm = R.world.boxes, qm = R.world.qboxes;
  qq.setFromAxisAngle(vs.set(0.3, 1, 0.2).normalize(), now * 0.002);
  for (let i = 0; i < B.length; i++) {
    const on = (R.boxMask >> i) & 1, sc = on ? 1.5 : 0.001;
    vp.set(B[i].x, B[i].y + 1.3 + Math.sin(now * 0.003 + i) * 0.2, B[i].z);
    bm.setMatrixAt(i, m4.compose(vp, qq, vs.set(sc, sc, sc)));
    qm.setMatrixAt(i, m4.compose(vp, qq, vs.set(sc, sc, sc)));
  }
  bm.instanceMatrix.needsUpdate = qm.instanceMatrix.needsUpdate = true;
  // Pièces qui tournent
  const CM = R.world.coins, CC = T.coins;
  qq.setFromAxisAngle(vs.set(0, 1, 0), now * 0.004);
  for (let i = 0; i < CC.length; i++) {
    const sc = !R.coinMask || R.coinMask[i] === "1" ? 1 : 0.001;
    CM.setMatrixAt(i, m4.compose(vp.set(CC[i].x, CC[i].y + 1.1 + Math.sin(now * 0.004 + i * 0.7) * 0.15, CC[i].z), qq, vs.set(sc, sc, sc)));
  }
  CM.instanceMatrix.needsUpdate = true;
  // Camions (position calculée à partir du temps de course)
  for (let i = 0; i < R.world.trucks.length; i++) {
    const tp = trafficPos(T, i, (now - R.goAt) / 1000, _tpc), m = R.world.trucks[i];
    m.position.set(tp.x, tp.y - Math.max(0, 1 - tp.edge) * 6, tp.z); m.rotation.y = tp.h;
  }

  // Intro cinématique (avant le « 3 ») : on saute la caméra de poursuite
  if (R.mode === 'count' && introCam(now, dt)) { sky.position.copy(camera.position); return; }
  // Caméra de poursuite (recul au planeur, décalage en drift, tremblement)
  // Caméra fluide : elle suit un cap lissé (pas les à-coups du volant ni du drift)
  if (R.camH === undefined || !R.camInit) R.camH = k.h;
  R.camH += wrapAngle(k.h - R.camH) * Math.min(1, dt * 5);
  const ch = R.camH, fx = Math.sin(ch), fz = Math.cos(ch), lx = Math.cos(ch), lz = -Math.sin(ch);
  const glide = k.air === 2 && R.mode === 'drive';
  const back = glide ? 9 : 6.8, up = glide ? 7 : 2.9;
  R.camSide = (R.camSide || 0) + ((k.drift ? -k.ddir * 1.1 : 0) - (R.camSide || 0)) * Math.min(1, dt * 3);
  const side = R.camSide;
  const tx = k.x - fx * back + lx * side, tz = k.z - fz * back + lz * side, ty = k.y + up;
  if (R.mode !== 'fall' && R.mode !== 'quiz' && R.mode !== 'spin') {
    if (!R.camInit) { camPos.set(tx, ty, tz); R.camInit = true; }
    const a = 1 - Math.exp(-dt * 9);
    camPos.x += (tx - camPos.x) * a; camPos.y += (ty - camPos.y) * a; camPos.z += (tz - camPos.z) * a;
  }
  R.shake *= Math.exp(-dt * 6);
  camera.position.set(camPos.x + (Math.random() - 0.5) * R.shake, camPos.y + (Math.random() - 0.5) * R.shake, camPos.z + (Math.random() - 0.5) * R.shake);
  if (R.mode === 'fall' || R.mode === 'quiz') camera.lookAt(k.x, k.y, k.z);
  else camera.lookAt(k.x + fx * 4, k.y + 1.2, k.z + fz * 4);
  const fov = (cfgOk() ? CFG.fov : 71) + (k.boost > 0 ? 12 : 0) + Math.abs(k.v) * 0.12;
  if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
  sky.position.copy(camera.position);
  { const s = 110 / 2048 * 2, sx = Math.round(k.x / s) * s, sy = Math.round(k.y / s) * s, sz = Math.round(k.z / s) * s; // ombre calée sur la grille de l'ombre (pas de scintillement)
    sun.position.set(sx + 60, sy + 110, sz + 35); sun.target.position.set(sx, sy, sz); }
  $('#fx').className = k.boost > 0 && (R.mode === 'drive' || R.mode === 'done') ? 'boost' : '';

  // HUD (10 fois par seconde suffit)
  if (now - R.lastHud > 100) { R.lastHud = now; updateHud(now, near); }
}

// ---------- HUD ----------
let lastHudKey = '';
function updateHud(now, near) {
  const k = R.k, pos = R.rank.indexOf(myId) + 1 || 12, laps = R.s.laps;
  const key = pos + '|' + k.lap + '|' + k.kart;
  if (key !== lastHudKey) {
    lastHudKey = key;
    $('#hPos').innerHTML = `${pos}<sup>${pos === 1 ? 'er' : 'e'}</sup><small>/12</small>`;
    $('#hLap').textContent = `Tour ${Math.min(laps, Math.max(1, k.lap))}/${laps}`;
    if (k.lap === laps && laps > 1 && typeof musicFinalLap === 'function') musicFinalLap();
    $("#hKart").textContent = CHARS[k.char].emoji + " " + CHARS[k.char].name + " · " + KARTS[k.kart].name;
  }
  $('#hSpeed').textContent = (R.mode === 'drive' || R.mode === 'done' ? Math.round(Math.abs(k.v) * 3.6) : 0) + ' km/h';
  const tier = k.drift ? driftTier(k.dch) : 0, dm = $('#hDrift');
  dm.className = 'drift t' + tier; dm.style.opacity = k.drift ? 1 : 0;
  const st = $('#hSteal'), cd = Math.ceil((R.stealReady - now) / 1000), key2 = PAD.on ? padGlyph(3) : "E";
  if (cd > 0) { st.className = 'steal'; st.textContent = `${key2} : vol dans ${cd}s`; }
  else { st.className = 'steal ' + (near ? 'hot' : 'ready'); st.textContent = near ? `${key2} : VOLE CE KART !` : `${key2} : voler un kart`; }
  $("#hItemKey").textContent = PAD.on ? (PAD.ps ? "L1 / □" : "LB / X") : "Espace";
  if (R.mode === 'drive') {
    const dot = Math.sin(k.h) * R.T.tx[k.idx] + Math.cos(k.h) * R.T.tz[k.idx];
    const wrong = dot < -0.3 && Math.abs(k.v) > 3;
    if (wrong) banner('⟲ Mauvais sens', true); else if ($('#banner').textContent === '⟲ Mauvais sens') banner('');
  }
  drawMinimap();
}
function updateItemHud() {
  const s = $('#hItem'), it = R && R.item;
  s.textContent = it ? ITEM_ICONS[it] : '';
  s.title = it ? ITEM_NAMES[it] : '';
  s.classList.toggle('full', !!it);
}
function banner(t, small) {
  const b = $('#banner'); b.textContent = t; b.classList.toggle('small', !!small);
  b.classList.remove('pop'); void b.offsetWidth; if (t !== '') b.classList.add('pop');
}
let toastTimer = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2600); }
function addFeed(t) {
  const f = $('#feed'), d = document.createElement('div'); d.textContent = t; f.appendChild(d);
  while (f.children.length > 5) f.removeChild(f.firstChild);
  setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 500); }, 5000);
}

// ---------- Mini-carte ----------
let mmBase = null, mmT = null;
function buildMinimap(T) {
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < T.N; i++) { minX = Math.min(minX, T.x[i]); maxX = Math.max(maxX, T.x[i]); minZ = Math.min(minZ, T.z[i]); maxZ = Math.max(maxZ, T.z[i]); }
  const S = 150 / Math.max(maxX - minX, maxZ - minZ);
  mmT = { S, ox: 10 + (150 - (maxX - minX) * S) / 2, oz: 10 + (150 - (maxZ - minZ) * S) / 2, maxX, maxZ };
  mmBase = document.createElement('canvas'); mmBase.width = mmBase.height = 170;
  const g = mmBase.getContext('2d');
  g.lineJoin = 'round'; g.lineCap = 'round';
  const path = (w, c) => { g.beginPath(); for (let i = 0; i <= T.N; i++) { const j = i % T.N; const [x, y] = mmXY(T.x[j], T.z[j]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
  path(9, 'rgba(255,255,255,.3)'); path(5, 'rgba(30,40,80,.9)');
  g.fillStyle = '#ffcc00';
  for (let i = 0; i < T.N; i++) if (T.gap[i]) { const [x, y] = mmXY(T.x[i], T.z[i]); g.fillRect(x - 2, y - 2, 4, 4); }
  const [sx, sy] = mmXY(T.x[0], T.z[0]); g.fillStyle = '#fff'; g.fillRect(sx - 3, sy - 3, 6, 6);
}
function mmXY(x, z) { return [mmT.ox + (mmT.maxX - x) * mmT.S, mmT.oz + (mmT.maxZ - z) * mmT.S]; }
function drawMinimap() {
  const g = $('#minimap').getContext('2d');
  g.clearRect(0, 0, 170, 170); g.drawImage(mmBase, 0, 0);
  for (const e of R.ents.values()) {
    if (e === R.me) continue;
    const [x, y] = mmXY(e.rx, e.rz);
    g.fillStyle = e.kart === 4 ? '#facc15' : '#' + e.color.toString(16).padStart(6, '0');
    g.beginPath(); g.arc(x, y, e.kart === 4 ? 4.5 : 3.2, 0, 7); g.fill();
  }
  const [x, y] = mmXY(R.k.x, R.k.z);
  g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
  g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
}

// ---------- Quiz ----------
const recentQ = [];
function openQuiz(reason) {
  if (!R) return;
  R.mode = 'quiz';
  const lvl = R.ccd.qlvl, bank = QUESTIONS[lvl];
  let i, tries = 0;
  do { i = (Math.random() * bank.length) | 0; } while (recentQ.includes(lvl + ':' + i) && ++tries < 30);
  recentQ.push(lvl + ':' + i); if (recentQ.length > 15) recentQ.shift();
  const q = bank[i], order = shuffle([1, 2, 3, 4]);
  R.q = { correct: order.indexOf(1), deadline: performance.now() + R.ccd.qtime * 1000, answered: false, dur: R.ccd.qtime * 1000 };
  $('#qReason').textContent = reason;
  $('#qLevel').textContent = `QUESTION ${QUESTION_LEVELS[lvl].toUpperCase()} · ${R.s.cc}cc`;
  $('#qText').textContent = q[0];
  const box = $('#qAns'); box.innerHTML = '';
  const labels = PAD.on ? [0, 1, 2, 3].map(padGlyph) : ["1", "2", "3", "4"];
  order.forEach((qi, j) => {
    const b = document.createElement('button');
    b.innerHTML = `<span class="k${PAD.on ? j : ''}">${labels[j]}</span>`; b.appendChild(document.createTextNode(q[qi]));
    b.onclick = () => answerQuiz(j);
    box.appendChild(b);
  });
  $('#qInfo').textContent = `✅ Bonne réponse : tu repars d'ici avec un turbo · ❌ Mauvaise : recul de ${R.ccd.back} m`;
  $('#qBar').style.transform = 'scaleX(1)';
  $('#quiz').classList.remove('hidden');
  sfx('quiz');
}
function updateQuizTimer(now) {
  if (!R.q || R.q.answered) return;
  const left = (R.q.deadline - now) / R.q.dur;
  $('#qBar').style.transform = `scaleX(${Math.max(0, left)})`;
  if (left <= 0) answerQuiz(-1);
}
function answerQuiz(j) {
  if (!R || !R.q || R.q.answered) return;
  R.q.answered = true;
  const ok = j === R.q.correct, btns = $('#qAns').children;
  btns[R.q.correct].classList.add('ok');
  if (!ok && j >= 0) btns[j].classList.add('bad');
  sfx(ok ? 'good' : 'bad');
  rumble(ok ? 120 : 350, ok ? 0.2 : 0.8, 0.4);
  if (j < 0) $('#qInfo').textContent = '⏰ Temps écoulé !';
  setTimeout(() => finishQuiz(ok), ok ? 700 : 1600);
}
function finishQuiz(ok) {
  closeQuiz();
  if (!R || R.mode !== 'quiz') return;
  const k = R.k;
  if (ok) { placeOnTrack(k, R.T, k.idx, 0, 1); k.boost = 0.9; }
  else moveBack(k, R.T, R.ccd.back);
  R.mode = 'drive'; R.fell = false; R.q = null; R.camInit = false;
  toHost({ t: 'quizEnd', ok });
  toast(ok ? 'Bonne réponse ! C\'est reparti 🚀' : `Raté… retour ${R.ccd.back} m en arrière`);
}
function closeQuiz() { $('#quiz').classList.add('hidden'); }

// ---------- Résultats ----------
function showResults(res, gp) {
  for (const k of addRaceDone()) setTimeout(() => { toast(`🔓 Nouveau véhicule débloqué : ${k.name} !`); sfx('ultra'); }, 1200);
  closeQuiz();
  if (R) { R.mode = 'done'; }
  banner('');
  const tb = $('#resTable'); tb.innerHTML = '';
  res.forEach((r, i) => {
    const tr = document.createElement('tr'); if (r.id === myId) tr.className = 'me';
    tr.innerHTML = `<td>${i + 1}</td><td class="${r.bot ? 'bot' : ''}">${CHARS[r.char] ? CHARS[r.char].emoji + " " : ""}${r.name}${r.bot && r.lvl >= 0 ? ' · ' + BOT_LEVELS[r.lvl].name : ''}</td>` +
      `<td>${KARTS[r.kart].name}</td><td>${r.time != null ? fmtTime(r.time) : '—'}</td>`;
    tb.appendChild(tr);
  });
  // Grand Prix : classement cumulé de la coupe
  const gb = $('#gpBox'), cup = gp && cupOf(gp.cup);
  gb.classList.toggle('hidden', !cup);
  if (cup) {
    $('#gpTitle').textContent = `${cup.icon} ${cup.name} — course ${gp.round + 1}/4`;
    $('#gpTable').innerHTML = gp.list.map((g, i) => `<tr class="${g.id === myId ? 'me' : ''}"><td>${i + 1}</td><td>${CHARS[g.char] ? CHARS[g.char].emoji + ' ' : ''}${g.name}</td><td class="pts">+${g.last}</td><td class="pts"><b>${g.pts}</b></td></tr>`).join('');
    if (gp.round === 3) { const me = gp.list.findIndex(g => g.id === myId); if (me >= 0) setTimeout(() => toast(me < 3 ? `🏆 ${['1re', '2e', '3e'][me]} place de la ${cup.name} !` : `${cup.name} terminée : ${me + 1}e`), 600); }
  }
  const more = cup && gp.round < 3;
  $('#btnNext').classList.toggle('hidden', !isHost || !more);
  $('#btnNext').textContent = more ? `Course suivante (${gp.round + 2}/4) : ${TRACK_DEFS[cup.tracks[gp.round + 1]].name}` : '';
  $('#btnAgain').classList.toggle('hidden', !isHost);
  $('#btnAgain').textContent = more ? 'Abandonner la coupe' : 'Retour au salon';
  $('#resWait').classList.toggle('hidden', isHost);
  show('results');
}

// ---------- Sons (WebAudio, aucun fichier) ----------
let actx = null;
function sfx(type) {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const S = { count: [440, 0.15, 'square'], go: [880, 0.35, 'square'], item: [990, 0.12, 'triangle'], hit: [140, 0.35, 'sawtooth'],
      fall: [220, 0.5, 'sine'], quiz: [660, 0.2, 'triangle'], good: [1040, 0.3, "triangle"], coin: [1300, 0.12, "square"], bad: [160, 0.45, 'sawtooth'], steal: [700, 0.25, 'square'],
      boost: [300, 0.35, 'sawtooth'], ultra: [380, 0.5, 'sawtooth'], jump: [520, 0.18, 'triangle'], glide: [440, 0.5, 'triangle'] }[type];
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = S[2]; o.frequency.setValueAtTime(S[0], t);
    if (type === 'fall' || type === 'bad') o.frequency.exponentialRampToValueAtTime(S[0] / 3, t + S[1]);
    if (type === 'coin' || type === 'good' || type === 'steal' || type === 'boost' || type === 'ultra' || type === 'jump' || type === 'glide') o.frequency.exponentialRampToValueAtTime(S[0] * 2, t + S[1]);
    const vol = cfgOk() ? CFG.sfx : 0.8; if (vol <= 0) return;
    g.gain.setValueAtTime((type === "boost" || type === "ultra" ? 0.05 : 0.08) * vol / 0.8, t); g.gain.exponentialRampToValueAtTime(0.001, t + S[1]);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + S[1]);
  } catch (e) {}
}

// ---------- Initialisation UI ----------
$('#name').value = myName;
$('#quality').value = QUALITY;
$('#quality').onchange = e => { localStorage.setItem('tqk_q', e.target.value); location.reload(); };
$('#btnCreate').onclick = createRoom;
$('#btnJoin').onclick = joinRoom;
$('#joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom(); });
$('#btnStart').onclick = () => toHost({ t: 'start' });
$('#btnLeave').onclick = () => quitToHome('');
$('#btnAgain').onclick = () => toHost({ t: 'lobby' });
$('#btnNext').onclick = () => toHost({ t: 'next' });
$('#btnCopy').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(lobby.code); toast('Code copié !'); };
for (const id of ['#sCc', '#sTrack', '#sLaps', '#sBots', '#sCup']) $(id).onchange = sendSettings;
show('home');

function updateSelectTimer(now) {
  const left = Math.max(0, Math.ceil((SEL.end - now) / 1000));
  const el = $('#selTimer');
  if (el.textContent !== String(left)) { el.textContent = left; el.classList.toggle('urgent', left <= 5); }
}
$('#btnReady').onclick = selToggleReady;
