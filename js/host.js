'use strict';
// Logique de partie autoritaire : tourne dans le navigateur de l'hôte (pas de serveur).
// Les autres joueurs se connectent en pair-à-pair (WebRTC via PeerJS) avec le code.

const MAX_RACERS = 12;
const SELECT_MS = 30000; // temps pour choisir perso + kart avant chaque course

const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
function fmtTime(ms) { const s = ms / 1000, m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0'); }
// Durée de l'intro cinématique du circuit (plans de caméra) avant le compte à rebours
const INTRO_MS = 7000;
function cleanName(n) { n = String(n || '').replace(/[<>&"]/g, '').trim().slice(0, 16); return n || 'Pilote'; }
function clampKart(k) { k = k | 0; return VEHICLES.includes(k) ? k : 0; }
const clampN = (v, n) => { v = v | 0; return v >= 0 && v < n ? v : 0; };
function cleanPick(p) {
  p = p || {};
  const c = clampN(p.c, CHARS.length);
  return { c, k: clampKart(p.k), w: clampN(p.w, WHEELS.length), g: clampN(p.g, GLIDERS.length), s: clampN(p.s, (SKINS[c] || [0]).length) };
}

class GameHost {
  constructor(code) {
    this.code = code;
    this.members = new Map();
    this.nextId = 1; this.hostId = 0;
    this.s = { cc: 150, track: 'prairie', laps: 3, bots: 'auto', cup: 'feuille', round: 0 };
    this.state = 'lobby';
    this.ents = []; this.byId = new Map(); this.order = [];
    this.proj = []; this.oils = []; this.uid = 1; this.boxOn = [];
    this.last = 0;
    this._startTicker();
  }

  // Un Worker sert d'horloge : il n'est pas ralenti si l'onglet de l'hôte passe en arrière-plan
  _startTicker() {
    const tick = () => this.tick();
    const fallback = () => { if (!this.interval) this.interval = setInterval(tick, 50); };
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50);'], { type: 'text/javascript' }));
      this.worker = new Worker(url);
      this.worker.onmessage = tick;
      this.worker.onerror = () => { this.worker.terminate(); this.worker = null; fallback(); };
    } catch (e) { fallback(); }
  }
  destroy() { if (this.worker) this.worker.terminate(); if (this.interval) clearInterval(this.interval); }

  // ---------- Salon ----------
  addMember(conn, name, pick) {
    if (this.members.size >= MAX_RACERS) { conn.send({ t: 'err', m: 'Le salon est plein (12 joueurs max).' }); return 0; }
    const id = this.nextId++;
    this.members.set(id, { id, name: cleanName(name), conn, pick: cleanPick(pick), ready: false });
    if (!this.hostId) this.hostId = id;
    conn.send({ t: 'welcome', id, code: this.code, host: id === this.hostId });
    this.sendLobby();
    if (this.state === 'select') { conn.send({ t: 'select', left: this.selEnd - performance.now() }); this.sendReady(); }
    else if (this.state !== 'lobby') conn.send({ t: 'wait' });
    else if (id !== this.hostId) this.feed(`👋 ${cleanName(name)} a rejoint le salon`);
    return id;
  }
  removeMember(id) {
    const m = this.members.get(id);
    if (!m) return;
    this.members.delete(id);
    const e = this.byId.get(id);
    if (e && !e.bot) { // le joueur parti est remplacé par un bot
      e.bot = true; e.level = 1; e.skill = 0.5; e.name += ' (bot)';
      if (e.flags & (2 | 4 | 128)) { e.flags = 0; placeOnTrack(e, this.T, e.idx, 0, 1); }
    }
    this.feed(`🚪 ${m.name} a quitté la partie`);
    this.sendLobby();
    if (this.state === 'select') this.sendReady();
  }
  sendReady() {
    const list = [...this.members.values()].map(m => ({ id: m.id, name: m.name, c: m.pick.c, ready: m.ready }));
    this.broadcast({ t: 'ready', list });
  }
  broadcast(o) { for (const m of this.members.values()) m.conn.send(o); }
  sendTo(id, o) { const m = this.members.get(id); if (m) m.conn.send(o); }
  feed(msg) { this.broadcast({ t: 'feed', m: msg }); }
  sendLobby() {
    const players = [...this.members.values()].map(m => ({ id: m.id, name: m.name, c: m.pick.c, host: m.id === this.hostId }));
    this.broadcast({ t: 'lobby', code: this.code, players, s: this.s, state: this.state });
  }

  onMessage(id, m) {
    const mem = this.members.get(id);
    if (!mem || !m || typeof m !== 'object') return;
    const e = this.byId.get(id);
    switch (m.t) {
      case 'pick':
        mem.pick = cleanPick(m.p);
        if (this.state === 'select') { mem.ready = !!m.ready; this.sendReady(); }
        else this.sendLobby();
        break;
      case 'settings':
        if (id === this.hostId && this.state === 'lobby' && m.s) {
          const s = m.s;
          if (CCS[s.cc]) this.s.cc = +s.cc;
          if (TRACK_DEFS[s.track]) this.s.track = s.track;
          if (s.cup === 'libre' || cupOf(s.cup)) { this.s.cup = s.cup; this.s.round = 0; if (cupOf(s.cup)) this.s.track = cupOf(s.cup).tracks[0]; }
          if (s.laps >= 1 && s.laps <= 5) this.s.laps = s.laps | 0;
          if (s.bots === 'auto' || (s.bots >= 0 && s.bots <= 3)) this.s.bots = s.bots === 'auto' ? 'auto' : s.bots | 0;
          this.sendLobby();
        }
        break;
      case 'start':
        if (id === this.hostId && this.state === 'lobby') { // écran de sélection pour tout le monde
          if (cupOf(this.s.cup)) { this.s.round = 0; this.s.track = cupOf(this.s.cup).tracks[0]; this.gp = new Map(); this.gpBots = []; } else this.gp = null;
          this.openSelect();
        }
        break;
      case 'next': // Grand Prix : course suivante de la coupe
        if (id === this.hostId && this.state === 'results' && cupOf(this.s.cup) && this.s.round < 3) {
          this.s.round++; this.s.track = cupOf(this.s.cup).tracks[this.s.round];
          this.openSelect();
        }
        break;
      case 'lobby':
        if (id === this.hostId && this.state === 'results') {
          this.state = 'lobby'; this.ents = []; this.byId.clear(); this.s.round = 0; this.gp = null; this.sendLobby();
        }
        break;
      case 'st': if (e && !e.bot && Array.isArray(m.d)) this.applyState(e, m.d); break;
      case 'use': if (e && this.state === 'race') this.useItem(e); break;
      case 'steal': if (e && this.state === 'race') this.trySteal(e); break;
      case "fall": if (e) { e.immune = 3; this.loseCoins(e, 3); this.feed(`💨 ${e.name} est tombé dans le vide ! Question !`); } break;
      case 'quizEnd':
        if (e) { e.immune = 1.5; this.feed(m.ok ? `✅ ${e.name} a bien répondu et repart` : `❌ ${e.name} s'est trompé et recule !`); }
        break;
    }
  }

  applyState(e, d) {
    for (let i = 0; i < 8; i++) if (typeof d[i] !== 'number' || !isFinite(d[i])) return;
    const T = this.T;
    e.x = d[0]; e.z = d[1]; e.y = d[2]; e.h = d[3]; e.v = d[4];
    e.idx = Math.max(0, Math.min(T.N - 1, d[5] | 0)); e.lap = d[6] | 0;
    e.flags = d[7] & (1 | 2 | 4 | 16 | 64 | 128 | 256 | 512 | 1024 | 2048 | 4096);
    e.lat = (e.x - T.x[e.idx]) * T.nx[e.idx] + (e.z - T.z[e.idx]) * T.nz[e.idx];
  }

  openSelect() {
    this.state = 'select'; this.selEnd = performance.now() + SELECT_MS;
    for (const mm of this.members.values()) mm.ready = false;
    this.broadcast({ t: 'select', left: SELECT_MS }); this.sendReady(); this.sendLobby();
  }
  // ---------- Démarrage ----------
  pickLevel() {
    if (this.s.bots !== 'auto') return this.s.bots;
    const w = BOT_MIX[this.s.cc]; let r = Math.random();
    for (let i = 0; i < 4; i++) { r -= w[i]; if (r <= 0) return i; }
    return 3;
  }
  makeEnt(id, name, bot, p) {
    return Object.assign(newKart(p.k, p.c, p.w), {
      id, name, bot, glider: p.g, skin: p.s | 0, color: CHARS[p.c].col, level: -1, skill: 0.5, item: null, itemT: 0, shield: 0, immune: 0,
      coins: 0, stealCd: 6, stealImm: 0, flags: 0, finished: 0, finishTime: 0, rank: 0,
      fallT: 0, fell: 0, quizT: 0, quizOk: false, lane: 0, laneT: 0, noise: 0, noiseT: 0, stuckT: 0,
      inp: { up: false, down: false, steer: 0, drift: false }
    });
  }
  startRace() {
    const T = this.T = buildTrack(this.s.track);
    this.ents = []; this.byId.clear(); this.proj = []; this.oils = [];
    this.boxOn = T.boxes.map(() => 0);
    this.coinOn = T.coins.map(() => 0); this.coinDirty = true;
    for (const mem of this.members.values()) this.ents.push(this.makeEnt(mem.id, mem.name, false, mem.pick));
    // Les bots prennent d'abord les personnages que personne n'a choisis
    const used = new Set(this.ents.map(e => e.char));
    const free = shuffle(CHARS.map((_, i) => i).filter(i => !used.has(i)));
    const rest = shuffle(CHARS.map((_, i) => i));
    let bi = 0;
    while (this.ents.length < MAX_RACERS) {
      const c = bi < free.length ? free[bi] : rest[(bi - free.length) % rest.length];
      // En Grand Prix, chaque bot garde son pilote et son véhicule d'une course à l'autre
      const p = (this.gp && this.gpBots && this.gpBots[bi]) || { c, k: VEHICLES[(Math.random() * VEHICLES.length) | 0], w: (Math.random() * WHEELS.length) | 0, g: (Math.random() * GLIDERS.length) | 0 };
      if (this.gp && this.gpBots) this.gpBots[bi] = p;
      const e = this.makeEnt(1000 + bi, CHARS[p.c].name, true, p);
      e.level = this.pickLevel();
      e.skill = Math.min(1, BOT_LEVELS[e.level].skill + (Math.random() - 0.5) * 0.08);
      e.stealCd = 6 + Math.random() * 6;
      this.ents.push(e); bi++;
    }
    // Une Comète Dorée légendaire est confiée à un bot : à vous de la voler !
    const bots = this.ents.filter(e => e.bot), pool = bots.length ? bots : this.ents;
    pool[(Math.random() * pool.length) | 0].kart = 4;
    shuffle(this.ents);
    const gap = Math.round(6 / T.step);
    this.ents.forEach((e, s) => {
      const row = s >> 1, col = s & 1, idx = ((T.N - 3 - row * gap) % T.N + T.N) % T.N;
      placeOnTrack(e, T, idx, (col ? -0.45 : 0.45) * T.w[idx]);
      e.lap = 0; this.byId.set(e.id, e);
    });
    this.order = this.ents.slice();
    this.state = 'countdown'; this.goAt = performance.now() + 4500 + INTRO_MS; this.endAt = 0; this.finCount = 0;
    const list = this.ents.map(e => ({ id: e.id, name: e.name, bot: e.bot, lvl: e.level, kart: e.kart, color: e.color,
      char: e.char, wheel: e.wheel, glider: e.glider, skin: e.skin,
      x: r2(e.x), z: r2(e.z), y: r2(e.y), h: r3(e.h), idx: e.idx, lat: r2(e.lat) }));
    for (const mem of this.members.values()) mem.conn.send({ t: 'start', you: mem.id, s: this.s, ents: list, go: 4500 + INTRO_MS });
  }

  // ---------- Boucle (20 Hz) ----------
  // Pause (solo) : on décale toutes les échéances de la durée de la pause
  shiftTime(s) {
    for (const k of ["goAt", "raceStart", "selEnd"]) if (this[k]) this[k] += s;
    if (this.endAt) this.endAt += s;
    for (const a of [this.boxOn, this.coinOn]) if (a) for (let i = 0; i < a.length; i++) if (a[i]) a[i] += s;
    this.last = performance.now();
  }
  tick() {
    if (this.paused) { this.last = performance.now(); return; }
    const now = performance.now();
    let dt = (now - (this.last || now)) / 1000; this.last = now;
    if (dt > 0.1) dt = 0.1;
    if (this.state === 'select') {
      const all = [...this.members.values()].every(m => m.ready);
      if (all || now >= this.selEnd) this.startRace();
      return;
    }
    if (this.state === 'countdown') {
      if (now >= this.goAt) { this.state = 'race'; this.raceStart = now; }
      this.snap(); return;
    }
    if (this.state !== 'race' || dt <= 0) return;
    for (const e of this.ents) {
      if (e.stealCd > 0) e.stealCd -= dt;
      if (e.stealImm > 0) e.stealImm -= dt;
      if (e.shield > 0) e.shield -= dt;
      if (e.immune > 0) e.immune -= dt;
    }
    this.raceT = (now - this.goAt) / 1000; // horloge commune pour la circulation
    for (const e of this.ents) if (e.bot) this.botUpdate(e, dt);
    this.updateProj(dt); this.updateOils(dt); this.updateBoxes(now); this.updateCoins(now);
    this.rankAndFinish(now);
    if (this.state === 'race') this.snap();
  }

  targetable(e) { return !e.finished && !(e.flags & (2 | 4)) && e.fallT <= 0 && e.quizT <= 0; }

  botUpdate(b, dt) {
    const T = this.T, cc = CCS[this.s.cc];
    if (b.fallT > 0) {
      b.fallT -= dt; b.y -= dt * 25;
      if (b.fallT <= 0) this.startBotQuiz(b);
    } else if (b.quizT > 0) {
      b.quizT -= dt;
      if (b.quizT <= 0) this.endBotQuiz(b);
    } else {
      const sub = 2, h = dt / sub;
      for (let s = 0; s < sub; s++) {
        this.botInput(b, h);
        stepKart(b, b.inp, h, T, cc.mul);
        if (b.stun <= 0 && trafficHit(b, T, this.raceT)) { b.stun = 0.9; b.v *= 0.25; b.drift = 0; this.loseCoins(b, 2); }
        if (b.falling) {
          b.falling = 0; b.fell = 1; b.fallT = 0.9; b.drift = 0; this.loseCoins(b, 3);
          this.feed(`💨 ${b.name} est tombé dans le vide !`);
          break;
        }
      }
      if (!b.fell) {
        this.pushApart(b);
        // Anti-blocage
        if (Math.abs(b.v) < 1.5 && b.stun <= 0 && !b.air) { b.stuckT += dt; if (b.stuckT > 2.5) { placeOnTrack(b, T, b.idx, 0); b.stuckT = 0; } }
        else b.stuckT = 0;
        if (!b.finished) { this.botItems(b, dt); this.botSteal(b); }
      }
    }
    b.flags = (b.fallT > 0 || b.quizT > 0 ? kartFlags(b) & ~(1 | 256 | 512 | 3072 | 4096) : kartFlags(b)) |
      (b.fallT > 0 ? 2 : 0) | (b.quizT > 0 ? 4 : 0) | (b.fell ? 128 : 0);
  }

  botInput(b, dt) {
    const T = this.T, inp = b.inp, sk = b.skill, top = kStats(b).speed * CCS[this.s.cc].mul;
    b.laneT -= dt;
    if (b.laneT <= 0) { b.lane = (Math.random() * 2 - 1) * 0.45; b.laneT = 2 + Math.random() * 3; }
    b.noiseT -= dt;
    if (b.noiseT <= 0) { b.noise = (Math.random() * 2 - 1) * (1 - sk) * 0.6; b.noiseT = 0.3 + Math.random() * 0.7; }
    // Évite les camions devant lui (en changeant de voie)
    if (T.traffic.length && b.laneT > 0.3) for (let i = 0; i < T.traffic.length; i++) {
      const p = trafficPos(T, i, this.raceT, this._tp || (this._tp = {}));
      const dx = p.x - b.x, dz = p.z - b.z, fw = dx * Math.sin(b.h) + dz * Math.cos(b.h);
      if (fw > 0 && fw < 30 && Math.abs(p.lat - b.lat) < 4) { b.lane = p.lat > 0 ? -0.5 : 0.5; b.laneT = 1.5; }
    }
    let steer = autoSteer(b, T, b.lane) * 2.5 + b.noise;
    // Prudence au bord du vide (les bots forts corrigent mieux)
    const w = T.w[b.idx];
    if (!T.wall[b.idx] && Math.abs(b.lat) > w * 0.6) steer -= Math.sign(b.lat) * (0.3 + sk);
    if (b.finished) steer = autoSteer(b, T, 0) * 2.5;
    inp.steer = steer > 1 ? 1 : steer < -1 ? -1 : steer;
    const curv = T.curv[b.idx];
    let frac = 0.84 + 0.16 * sk - Math.max(0, curv - 0.3) * (0.6 - 0.3 * sk);
    if (frac < 0.45) frac = 0.45;
    if (b.finished) frac = 0.6;
    inp.up = b.v < top * frac;
    inp.down = b.v > top * frac + 5;
    // Les bons bots dérapent dans les virages protégés par des murs → mini-turbo
    if (!b.drift) inp.drift = sk > 0.55 && curv > 0.6 && T.wall[b.idx] && b.v > top * 0.6 && Math.abs(inp.steer) > 0.4;
    else inp.drift = curv > 0.3 && T.wall[b.idx] === 1;
  }

  pushApart(b) {
    for (const o of this.ents) {
      if (o === b || b.air || (o.flags & (2 | 128 | 256))) continue;
      const dx = b.x - o.x, dz = b.z - o.z, d2 = dx * dx + dz * dz;
      if (d2 < 3.6 && d2 > 0.0001) {
        const d = Math.sqrt(d2), p = (1.9 - d) * 0.5;
        b.x += dx / d * p; b.z += dz / d * p;
      }
    }
  }

  botItems(b, dt) {
    if (!b.item) return;
    b.itemT -= dt;
    if (b.itemT > 0) return;
    const N = this.T.N, it = b.item;
    if (it === 'bouclier') return this.useItem(b);
    if (it === 'turbo') { if (this.T.curv[b.idx] < 0.3 || b.itemT < -6) this.useItem(b); return; }
    let ahead = false, behind = false;
    for (const o of this.ents) {
      if (o === b || !this.targetable(o)) continue;
      let d = o.idx - b.idx; if (d < -N / 2) d += N; else if (d > N / 2) d -= N;
      if (d > 2 && d < 30 && Math.abs(o.lat - b.lat) < 6) ahead = true;
      if (d < -1 && d > -14) behind = true;
    }
    if (it === 'obus' && (ahead || b.itemT < -8)) this.useItem(b);
    if (it === 'huile' && (behind || b.itemT < -10)) this.useItem(b);
  }

  botSteal(b) {
    if (b.stealCd > 0 || Math.random() > 0.04 + b.skill * 0.1) return;
    const R2 = STEAL_R * STEAL_R * 0.8, my = kartRating(b.kart, b.wheel);
    for (const o of this.ents) {
      if (o === b || !this.targetable(o) || o.stealImm > 0) continue;
      const dx = o.x - b.x, dz = o.z - b.z;
      if (dx * dx + dz * dz < R2 && (kartRating(o.kart, o.wheel) > my + 0.3 || Math.random() < 0.15)) { this.doSteal(b, o); return; }
    }
  }

  startBotQuiz(b) {
    const cc = CCS[this.s.cc];
    b.quizT = 0.7 + 1.5 + (1 - b.skill) * 4 + Math.random() * 2.5;
    const p = Math.min(0.97, Math.max(0.15, 0.25 + b.skill * 0.72 + cc.botQ));
    b.quizOk = Math.random() < p;
    b.v = 0; b.drift = 0; b.boost = 0; b.fallT = 0; b.air = 0; b.vy = 0; b.trick = 0;
  }
  endBotQuiz(b) {
    if (b.quizOk) { placeOnTrack(b, this.T, b.idx, 0, 1); b.boost = 0.8; }
    else moveBack(b, this.T, CCS[this.s.cc].back);
    b.fell = 0; b.quizT = 0; b.immune = 1.5;
    this.feed(b.quizOk ? `✅ ${b.name} a bien répondu` : `❌ ${b.name} s'est trompé et recule !`);
  }

  // ---------- Objets ----------
  giveItem(e) {
    const r = this.ents.length > 1 ? e.rank / (this.ents.length - 1) : 0;
    const w = { obus: 30, turbo: 10 + 45 * r, huile: 35 - 25 * r, bouclier: 20 };
    let tot = 0; for (const k in w) tot += w[k];
    let x = Math.random() * tot, it = 'obus';
    for (const k in w) { x -= w[k]; if (x <= 0) { it = k; break; } }
    e.item = it;
    if (e.bot) e.itemT = 1 + Math.random() * 3 * (1.2 - e.skill);
    else this.sendTo(e.id, { t: 'item', it });
  }
  useItem(e) {
    const it = e.item;
    if (!it) return;
    e.item = null;
    if (it === 'obus') this.proj.push({ id: this.uid++, owner: e.id, f: (e.idx + 2) % this.T.N, lat: e.lat, t: 0, sp: 72, x: e.x, z: e.z, y: e.y });
    else if (it === 'turbo') { if (e.bot) e.boost = Math.max(e.boost, 1.6); else this.sendTo(e.id, { t: 'boost', d: 1.6 }); }
    else if (it === 'huile') {
      this.oils.push({ id: this.uid++, owner: e.id, x: e.x - Math.sin(e.h) * 3.2, z: e.z - Math.cos(e.h) * 3.2, y: e.y, t: 0 });
      if (this.oils.length > 20) this.oils.shift();
    } else if (it === 'bouclier') e.shield = 10;
    if (!e.bot) this.sendTo(e.id, { t: 'item', it: null });
  }
  updateBoxes(now) {
    const B = this.T.boxes;
    for (let i = 0; i < B.length; i++) {
      if (this.boxOn[i]) { if (now >= this.boxOn[i]) this.boxOn[i] = 0; else continue; }
      const bx = B[i];
      for (const e of this.ents) {
        if (e.item || !this.targetable(e)) continue;
        const dx = e.x - bx.x, dz = e.z - bx.z;
        if (dx * dx + dz * dz < 5.3) { this.boxOn[i] = now + 2500; this.giveItem(e); break; }
      }
    }
  }
  // Pièces : +1 (max 10), réapparaissent après 8 s
  updateCoins(now) {
    const C = this.T.coins;
    for (let i = 0; i < C.length; i++) {
      if (this.coinOn[i]) { if (now >= this.coinOn[i]) { this.coinOn[i] = 0; this.coinDirty = true; } else continue; }
      const c = C[i];
      for (const e of this.ents) {
        if (!this.targetable(e)) continue;
        const dx = e.x - c.x, dz = e.z - c.z;
        if (dx * dx + dz * dz < 3.6) {
          this.coinOn[i] = now + 8000; this.coinDirty = true;
          if (e.coins < 10) { e.coins++; if (!e.bot) this.sendTo(e.id, { t: "coins", n: e.coins, got: 1 }); }
          break;
        }
      }
    }
  }
  loseCoins(e, n) {
    if (!e.coins) return;
    e.coins = Math.max(0, e.coins - n);
    if (!e.bot) this.sendTo(e.id, { t: "coins", n: e.coins });
  }
  updateProj(dt) {
    const T = this.T, N = T.N;
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const p = this.proj[i];
      p.t += dt;
      if (p.t > 4.5) { this.proj.splice(i, 1); continue; }
      p.f += p.sp * dt / T.step; if (p.f >= N) p.f -= N;
      const fi = p.f | 0; let tgt = null, bd = 40 / T.step;
      for (const e of this.ents) { // guidage léger vers le kart devant
        if (e.id === p.owner || !this.targetable(e)) continue;
        let d = e.idx - fi; if (d < -N / 2) d += N; else if (d > N / 2) d -= N;
        if (d > -1 && d < bd) { bd = d; tgt = e; }
      }
      if (tgt) { const dl = tgt.lat - p.lat, mx = 10 * dt; p.lat += dl > mx ? mx : dl < -mx ? -mx : dl; }
      trackPoint(T, p.f, p.lat, p);
      for (const e of this.ents) {
        if (!this.targetable(e) || e.immune > 0 || (e.id === p.owner && p.t < 1)) continue;
        const dx = e.x - p.x, dz = e.z - p.z;
        if (dx * dx + dz * dz < 4.4) { this.hitEnt(e, p.owner); this.proj.splice(i, 1); break; }
      }
    }
  }
  hitEnt(e, ownerId) {
    const o = this.byId.get(ownerId), on = o ? o.name : '?';
    if (e.shield > 0) { e.shield = 0; this.feed(`🛡️ Le bouclier de ${e.name} a bloqué l'obus de ${on}`); return; }
    e.immune = 3; e.flags |= 4; this.loseCoins(e, 3);
    this.feed(`🚀 ${on} a touché ${e.name} ! Question !`);
    if (e.bot) this.startBotQuiz(e);
    else this.sendTo(e.id, { t: 'hit', by: on });
  }
  updateOils(dt) {
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const o = this.oils[i];
      o.t += dt;
      if (o.t > 30) { this.oils.splice(i, 1); continue; }
      for (const e of this.ents) {
        if (!this.targetable(e) || e.immune > 0 || (e.id === o.owner && o.t < 1.2)) continue;
        const dx = e.x - o.x, dz = e.z - o.z;
        if (dx * dx + dz * dz < 3.2) {
          if (e.shield > 0) e.shield = 0;
          else {
            const d = kStats(e).mass > 1.15 ? 0.6 : kStats(e).mass < 0.85 ? 1.6 : 1.3;
            if (e.bot) { e.stun = d; e.drift = 0; } else this.sendTo(e.id, { t: 'spin', d });
          }
          this.oils.splice(i, 1); break;
        }
      }
    }
  }

  // ---------- Vol de kart ----------
  trySteal(e) {
    if (e.stealCd > 0 || !this.targetable(e)) { this.sendTo(e.id, { t: 'toast', m: 'Vol pas encore prêt' }); return; }
    let best = null, bd = STEAL_R * STEAL_R;
    for (const o of this.ents) {
      if (o === e || !this.targetable(o) || o.stealImm > 0) continue;
      const dx = o.x - e.x, dz = o.z - e.z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = o; }
    }
    if (!best) { this.sendTo(e.id, { t: 'toast', m: 'Aucun kart à portée (approche-toi à moins de 5 m)' }); return; }
    this.doSteal(e, best);
  }
  doSteal(a, b) {
    const k = a.kart, w = a.wheel; a.kart = b.kart; a.wheel = b.wheel; b.kart = k; b.wheel = w;
    a.stealCd = a.bot ? 12 : 8; b.stealImm = 4; a.stealImm = 2;
    if (b.stealCd < 3) b.stealCd = 3;
    if (b.bot) { b.stun = 1; b.drift = 0; } else this.sendTo(b.id, { t: 'spin', d: 1 });
    if (a.bot) a.boost = Math.max(a.boost, 0.5); else this.sendTo(a.id, { t: 'boost', d: 0.5 });
    this.feed(`🦹 ${a.name} a volé le kart ${KARTS[a.kart].name} de ${b.name} !`);
    this.sendTo(a.id, { t: 'cd', s: a.stealCd });
    this.sendTo(b.id, { t: "stolen", by: a.name, k: b.kart, cd: b.stealCd });
  }

  // ---------- Classement / fin ----------
  rankAndFinish(now) {
    const N = this.T.N;
    for (const e of this.ents) {
      if (!e.finished && e.lap > this.s.laps) {
        e.finished = 1; e.finishTime = now - this.raceStart; this.finCount++;
        this.feed(`🏁 ${e.name} termine ${this.finCount === 1 ? '1er' : this.finCount + 'e'} en ${fmtTime(e.finishTime)}`);
      }
      e._p = e.finished ? 1e9 - e.finishTime : e.lap * N + e.idx;
    }
    this.order = this.ents.slice().sort((a, b) => b._p - a._p);
    for (let i = 0; i < this.order.length; i++) this.order[i].rank = i;
    const humans = this.ents.filter(e => !e.bot);
    const allDone = humans.length > 0 && humans.every(e => e.finished);
    if (allDone && (!this.endAt || this.endAt > now + 3000)) this.endAt = now + 3000;
    else if (!this.endAt && humans.some(e => e.finished)) { this.endAt = now + 40000; this.feed('⏱️ Plus que 40 secondes pour finir la course !'); }
    else if (!this.endAt && (!humans.length || now - this.raceStart > this.s.laps * 180000)) this.endAt = now;
    if (this.endAt && now >= this.endAt) this.finishRace();
  }
  finishRace() {
    this.state = 'results'; this.proj = []; this.oils = [];
    const res = this.order.map(e => ({ id: e.id, name: e.name, bot: e.bot, lvl: e.level, kart: e.kart, char: e.char, time: e.finished ? e.finishTime : null }));
    let gp = null;
    if (this.gp && cupOf(this.s.cup)) {
      this.order.forEach((e, i) => { const g = this.gp.get(e.id) || { id: e.id, name: e.name, char: e.char, bot: e.bot, pts: 0 }; g.pts += GP_POINTS[i] || 0; g.last = GP_POINTS[i] || 0; g.name = e.name; this.gp.set(e.id, g); });
      gp = { cup: this.s.cup, round: this.s.round, list: [...this.gp.values()].sort((a, b) => b.pts - a.pts) };
    }
    this.broadcast({ t: 'end', res, gp });
  }

  snap() {
    const e = [];
    for (const x of this.ents) e.push([x.id, r2(x.x), r2(x.z), r2(x.y), r3(x.h), x.kart | (x.wheel << 4),
      x.flags | (x.shield > 0 ? 8 : 0) | (x.finished ? 32 : 0), x.lap, x.idx]);
    const p = this.proj.map(q => [q.id, r2(q.x), r2(q.z), r2(q.y)]);
    const o = this.oils.map(q => [q.id, r2(q.x), r2(q.z), r2(q.y)]);
    let b = 0; for (let i = 0; i < this.boxOn.length; i++) if (!this.boxOn[i]) b |= 1 << i;
    const msg = { t: "s", e, p, o, b, r: this.order.map(x => x.id) };
    if (this.coinDirty && this.coinOn) { msg.c = this.coinOn.map(v => v ? 0 : 1).join(""); this.coinDirty = false; }
    this.broadcast(msg);
  }
}
