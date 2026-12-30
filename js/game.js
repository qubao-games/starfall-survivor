// Starfall Survivor — arena survival: kite, auto-fire, XP, upgrades, boss.
import { ARENA, RUN_LENGTH, BOSS_AT, ENEMY_TYPES, UPGRADE_IDS, xpForLevel } from './world.js';
import { STRINGS, LANGS, detectLang } from './i18n.js';
import { Renderer } from './render.js';
import { Soundscape } from './audio.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'starfall-survivor-v1';
const DEFAULTS = {
  lang: null, master: 1, music: 0.7, sfx: 0.8,
  musicOn: true, sfxOn: true, muted: false, quality: 'auto',
  sensitivity: 1, controlMode: 'drag', swapTouch: false,
  keys: { left: 'KeyA', right: 'KeyD', trimIn: 'KeyW', trimOut: 'KeyS' },
  animations: true, vibration: true, hints: true,
  difficulty: 'normal', autosave: true,
  tutorialDone: false, bestTime: 0, bestKills: 0,
};
const save = loadSave();
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // one-time migration: joystick is the default control now
      if (!parsed.joyMigrated) {
        if (parsed.controlMode === 'both') parsed.controlMode = 'drag';
        parsed.joyMigrated = true;
      }
      return { ...DEFAULTS, ...parsed, keys: { ...DEFAULTS.keys, ...(parsed.keys || {}) } };
    }
  } catch { /* private mode */ }
  return { ...DEFAULTS, keys: { ...DEFAULTS.keys } };
}
function persist(force = false) {
  if (!save.autosave && !force) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}
if (!save.lang || !STRINGS[save.lang]) save.lang = detectLang();
const DIFFICULTY = {
  calm: { spawn: 0.75, hp: 0.85 },
  normal: { spawn: 1, hp: 1 },
  storm: { spawn: 1.35, hp: 1.25 },
};
function vibrate(pattern) {
  if (save.vibration && navigator.vibrate) navigator.vibrate(pattern);
}
const sound = new Soundscape();
sound.setVolumes(save);
const canvas = $('game');
const renderer = new Renderer(canvas);
const isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const state = {
  screen: 'menu', mode: 'run',
  player: null, enemies: [], gems: [], hearts: [], projectiles: [],
  particles: [], texts: [], trails: [], lean: 0, recoil: 0, walkPhase: 0, hurtTimer: 0, velX: 0, velY: 0, speedNow: 0, attackTimer: 0,
  level: 1, xp: 0, kills: 0, elapsed: 0,
  damage: 14, fireRate: 2.2, projectilesPerShot: 1, moveSpeed: 218,
  magnet: 92, orbitLevel: 0, novaLevel: 0,
  fireTimer: 0, spawnTimer: 0, eliteTimer: 55, bossSpawned: false, bossAlive: false,
  dashCd: 0, shake: 0, novaFx: 0, novaTimer: 0, moving: false,
  attackRange: 320, novaRadius: 170,
  quality: save.quality, hints: save.hints, animations: save.animations,
  joy: { active: false, visible: false, baseX: 92, baseY: 0, x: 0, y: 0, dx: 0, dy: 0 },
  pendingLevels: 0,
};
function freshPlayer() {
  return {
    x: 0, y: 0, hp: 100, maxHp: 100, face: -Math.PI / 2,
    invuln: 0, dashTime: 0, dashDx: 0, dashDy: -1,
  };
}
state.player = freshPlayer();
const tut = { active: false, step: 0, moveAccum: 0, gemsGot: 0, killsAtStart: 0, eliteSpawned: false };
let settingsReturn = 'menu';
let toastTimer = null;
const t = () => STRINGS[save.lang];
const fmt = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/* ---------------- UI ---------------- */
function applyI18n() {
  const s = t();
  document.documentElement.lang = save.lang;
  document.title = s.title;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const v = s[el.dataset.i18n];
    if (typeof v === 'string') el.textContent = v;
  });
  for (const sel of [$('langSelect'), $('langSelectMenu')]) {
    sel.innerHTML = '';
    for (const [code, label] of LANGS) {
      const o = document.createElement('option');
      o.value = code; o.textContent = label; o.selected = code === save.lang;
      sel.appendChild(o);
    }
  }
  $('howList').innerHTML = s.how.map((line) => `<li>${line}</li>`).join('');
  $('menuBest').textContent = save.bestTime
    ? `${s.best}: ${fmtTime(save.bestTime)} · ${s.kills} ${save.bestKills}` : '';
  if (tut.active) updateTutCard();
  updateHud(true);
}
function showPanel(name) {
  for (const p of document.querySelectorAll('.panel')) p.hidden = true;
  if (name) $(`panel-${name}`).hidden = false;
  $('overlay').hidden = !name;
}
function toast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function objectiveText() {
  const s = t();
  if (state.mode === 'tutorial' && tut.active) return s.tutTitles[tut.step];
  if (state.bossAlive) return s.bossObjective;
  return fmt(s.surviveObjective, { time: fmtTime(Math.max(0, RUN_LENGTH - state.elapsed)) });
}
let lastHud = '';
function updateHud(force = false) {
  const p = state.player;
  const key = [objectiveText(), state.level, state.kills, Math.floor(state.elapsed),
    Math.ceil(p.hp), state.xp, save.muted].join('|');
  if (!force && key === lastHud) return;
  lastHud = key;
  $('hudObjective').textContent = objectiveText();
  $('hudLevel').textContent = state.mode === 'tutorial' ? `${tut.step + 1}/6` : state.level;
  $('hudTime').textContent = fmtTime(state.elapsed);
  $('hudKills').textContent = state.kills;
  $('hpValue').textContent = `${Math.max(0, Math.ceil(p.hp))}/${p.maxHp}`;
  const need = xpForLevel(state.level);
  $('hudXp').textContent = `${state.xp}/${need}`;
  $('gaugeZone').style.left = '0%';
  $('gaugeZone').style.width = `${clamp(state.xp / need, 0, 1) * 100}%`;
  $('gaugeNeedle').style.display = 'none';
  $('btnSound').classList.toggle('off', save.muted);
}

/* ---------------- flow ---------------- */
function resetRun() {
  state.player = freshPlayer();
  state.enemies = []; state.gems = []; state.hearts = [];
  state.projectiles = []; state.particles = []; state.texts = [];
  state.level = 1; state.xp = 0; state.kills = 0; state.elapsed = 0;
  state.damage = 14; state.fireRate = 2.2; state.projectilesPerShot = 1;
  state.moveSpeed = 218; state.magnet = 92;
  state.orbitLevel = 0; state.novaLevel = 0;
  state.fireTimer = 0; state.spawnTimer = 0.4; state.eliteTimer = 55;
  state.bossSpawned = false; state.bossAlive = false;
  state.dashCd = 0; state.shake = 0; state.pendingLevels = 0;
  state.winTimer = 0; state.novaTimer = 0; state.novaFx = 0; state.trails = [];
  state.velX = 0; state.velY = 0; state.lean = 0; state.recoil = 0;
  state.hurtTimer = 0; state.attackTimer = 0; state.walkPhase = 0;
}
function showGameUi() {
  showPanel(null);
  $('hud').hidden = false;
  $('flightHud').hidden = false;
  $('touch').hidden = !isTouch || save.controlMode === 'drag';
  $('btnDash').hidden = !isTouch;
}
function startRun() {
  state.mode = 'run';
  tut.active = false;
  $('tutLayer').hidden = true;
  resetRun();
  state.screen = 'playing';
  showGameUi();
  updateHud(true);
}
function endRun(won) {
  state.screen = 'dayover';
  save.bestTime = Math.max(save.bestTime, Math.floor(state.elapsed));
  save.bestKills = Math.max(save.bestKills, state.kills);
  persist();
  $('dayTitle').textContent = won ? t().victory : t().defeat;
  $('dayText').textContent = won ? t().victoryText : t().defeatText;
  $('dayStats').textContent =
    `${t().time} ${fmtTime(state.elapsed)} · ${t().kills} ${state.kills} · ${t().level} ${state.level}`;
  showPanel('dayover');
  if (won) { sound.door(); vibrate([30, 50, 30]); }
}
function toMenu() {
  state.screen = 'menu';
  tut.active = false;
  $('tutLayer').hidden = true;
  $('hud').hidden = true;
  $('flightHud').hidden = true;
  $('touch').hidden = true;
  $('btnDash').hidden = true;
  resetRun();
  applyI18n();
  showPanel('menu');
}
function pauseGame() {
  if (state.screen !== 'playing') return;
  state.screen = 'paused';
  releaseInput();
  $('tutLayer').hidden = true;
  showPanel('pause');
}
function resumeGame() {
  if (state.screen !== 'paused') return;
  state.screen = 'playing';
  showPanel(null);
  if (tut.active) $('tutLayer').hidden = false;
}

/* ---------------- spawning & combat ---------------- */
let enemySeed = 1;
function spawnEnemy(type, x, y, hpScale = 1) {
  const base = ENEMY_TYPES[type];
  const diff = DIFFICULTY[save.difficulty];
  const e = {
    type, x, y, r: base.r, seed: enemySeed++ * 1.37,
    hp: base.hp * hpScale * diff.hp, maxHp: base.hp * hpScale * diff.hp, age: 0,
    speed: base.speed * (0.9 + Math.random() * 0.2),
    dmg: base.dmg, xp: base.xp, face: 0, flash: 0, touchCd: 0, orbitCd: 0,
  };
  state.enemies.push(e);
  return e;
}
function spawnAtEdge(type, hpScale) {
  const a = Math.random() * Math.PI * 2;
  const d = Math.max(window.innerWidth, window.innerHeight) * 0.62 + 90;
  const x = clamp(state.player.x + Math.cos(a) * d, -ARENA / 2 + 30, ARENA / 2 - 30);
  const y = clamp(state.player.y + Math.sin(a) * d, -ARENA / 2 + 30, ARENA / 2 - 30);
  return spawnEnemy(type, x, y, hpScale);
}
function burst(x, y, color, n = 10, speed = 130) {
  if (state.particles.length > 220) n = 2;
  if (state.animations === false || state.quality === 'low') n = Math.ceil(n / 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      r: 2 + Math.random() * 3, color, life: 0.55, maxLife: 0.55,
    });
  }
}
const MAX_GEMS = 160;
function dropGem(x, y, value) {
  if (state.gems.length >= MAX_GEMS) {
    // merge into the closest gem so late-game stays smooth and no XP is lost
    const at = { x, y };
    let best = state.gems[0];
    for (const g of state.gems) if (dist2(at, g) < dist2(at, best)) best = g;
    best.value += value;
    return;
  }
  state.gems.push({ x, y, value, vx: 0, vy: 0 });
}
function damageEnemy(e, amount, knockX = 0, knockY = 0) {
  e.hp -= amount;
  e.flash = 0.09;
  e.x += knockX; e.y += knockY;
  if (state.texts.length < 36) {
    state.texts.push({
      x: e.x + (Math.random() - 0.5) * 18, y: e.y - e.r - 6,
      text: String(Math.round(amount)), life: 0.8,
    });
  }
  if (e.hp <= 0 && !e.dead) {
    e.dead = true;
    state.kills++;
    burst(e.x, e.y, ENEMY_TYPES[e.type].color, e.type === 'boss' ? 60 : 12);
    dropGem(e.x, e.y, e.xp);
    if (e.type === 'elite' || e.type === 'boss' || Math.random() < 0.012) {
      state.hearts.push({ x: e.x + 26, y: e.y + 10 });
    }
    sound.step(false);
    if (e.type === 'boss') {
      state.bossAlive = false;
      state.shake = 1;
      state.winTimer = 0.7;
    }
    if (state.mode === 'tutorial') checkTutKill(e);
  }
}
function gainXp(amount) {
  state.xp += amount;
  while (state.xp >= xpForLevel(state.level)) {
    state.xp -= xpForLevel(state.level);
    state.level++;
    state.pendingLevels++;
  }
  if (state.pendingLevels > 0 && state.screen === 'playing') openLevelUp();
}
const UP_ICONS = {
  damage: '💥', rate: '🔫', multi: '✨', speed: '👟',
  magnet: '🧲', vitality: '❤️', orbit: '🗡️', nova: '🌟',
};
function openLevelUp() {
  state.screen = 'levelup';
  $('tutLayer').hidden = true;
  const ids = [...UPGRADE_IDS];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const pool = ids.slice(0, 3);
  const openedAt = performance.now();
  endJoy();
  const box = $('upgradeCards');
  box.innerHTML = '';
  for (const id of pool) {
    const [name, desc] = t().upgrades[id];
    const card = document.createElement('button');
    card.className = 'upgrade-card';
    card.dataset.upgrade = id;
    card.innerHTML = `<span class="up-icon">${UP_ICONS[id]}</span><strong>${name}</strong><span>${desc}</span>`;
    card.addEventListener('click', (ev) => {
      // ignore taps that were already under way when the cards popped up
      if (ev?.isTrusted && performance.now() - openedAt < 350) return;
      chooseUpgrade(id);
    });
    box.appendChild(card);
  }
  showPanel('levelup');
  sound.page();
}
function chooseUpgrade(id) {
  const p = state.player;
  switch (id) {
    case 'damage': state.damage *= 1.25; break;
    case 'rate': state.fireRate *= 1.2; break;
    case 'multi': state.projectilesPerShot++; break;
    case 'speed': state.moveSpeed *= 1.12; break;
    case 'magnet': state.magnet *= 1.6; break;
    case 'vitality': p.maxHp += 25; p.hp = Math.min(p.maxHp, p.hp + 40); break;
    case 'orbit': state.orbitLevel++; break;
    case 'nova': state.novaLevel++; break;
  }
  state.pendingLevels--;
  sound.door();
  vibrate(20);
  if (state.mode === 'tutorial' && tut.active && tut.step === 2) advanceTut();
  if (state.pendingLevels > 0) { openLevelUp(); return; }
  state.screen = 'playing';
  showPanel(null);
  if (tut.active) $('tutLayer').hidden = false;
  updateHud(true);
}
function dash() {
  const p = state.player;
  if (state.screen !== 'playing' || state.dashCd > 0) return;
  const mv = moveVector();
  const len = Math.hypot(mv.x, mv.y);
  if (len > 0.1) { p.dashDx = mv.x / len; p.dashDy = mv.y / len; }
  else { p.dashDx = Math.cos(p.face); p.dashDy = Math.sin(p.face); }
  p.dashTime = 0.22;
  p.invuln = Math.max(p.invuln, 0.34);
  state.dashCd = 1.6;
  sound.ui();
  vibrate(15);
  if (state.mode === 'tutorial' && tut.active && tut.step === 3) advanceTut();
}

/* ---------------- tutorial ---------------- */
const TUT_STEPS = 6;
function startTutorial() {
  state.mode = 'tutorial';
  tut.active = true;
  resetRun();
  state.screen = 'playing';
  showGameUi();
  $('tutLayer').hidden = false;
  setTutStep(0);
  updateHud(true);
}
function setTutStep(step) {
  tut.step = step;
  tut.moveAccum = 0;
  tut.gemsGot = 0;
  tut.killsAtStart = state.kills;
  tut.eliteSpawned = false;
  const p = state.player;
  if (step === 1) {
    for (let i = 0; i < 5; i++) {
      state.gems.push({ x: p.x + 120 + i * 46, y: p.y - 60 + (i % 2) * 90, value: 1, vx: 0, vy: 0 });
    }
  }
  if (step === 4) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      spawnEnemy('chaser', p.x + Math.cos(a) * 330, p.y + Math.sin(a) * 330, 0.7);
    }
  }
  if (step === 5) {
    tut.eliteSpawned = true;
    spawnEnemy('elite', p.x + 360, p.y - 120, 0.45);
  }
  updateTutCard();
  updateHud(true);
}
function updateTutCard() {
  const s = t();
  $('tutProgress').textContent = fmt(s.tutStep, { n: tut.step + 1, total: TUT_STEPS });
  $('tutDots').innerHTML = Array.from({ length: TUT_STEPS }, (_, i) =>
    `<span class="${i <= tut.step ? 'on' : 'off'}">●</span>`).join('');
  $('tutTitle').textContent = s.tutTitles[tut.step];
  $('tutBody').textContent = s.tutBodies[tut.step];
  $('tutHint').textContent = isTouch ? s.touchHint : s.keysHint;
  const card = $('tutCard');
  card.style.animation = 'none';
  void card.offsetWidth;
  card.style.animation = '';
}
function tutTarget() {
  const p = state.player;
  const sx = p.x - renderer.camX, sy = p.y - renderer.camY;
  if (tut.step <= 1 || tut.step >= 4) return { x: sx, y: sy, r: 104 };
  if (tut.step === 2) return { x: window.innerWidth / 2, y: window.innerHeight / 2, r: 150 };
  // dash button / hint area
  return isTouch
    ? { x: window.innerWidth - 58, y: window.innerHeight - 154, r: 58 }
    : { x: sx, y: sy, r: 104 };
}
function positionTutSpot() {
  if (!tut.active || state.screen !== 'playing') return;
  const spot = $('tutSpot');
  const target = tutTarget();
  spot.style.display = 'block';
  const margin = 54;
  spot.style.left = `${clamp(target.x, margin, window.innerWidth - margin)}px`;
  spot.style.top = `${clamp(target.y, margin, window.innerHeight - margin)}px`;
  spot.style.width = `${target.r * 2}px`;
  spot.style.height = `${target.r * 2}px`;
  const card = $('tutCard');
  const landscapeShort = window.innerHeight <= 480 && window.innerWidth > window.innerHeight;
  if (!landscapeShort) {
    const cardAtBottom = target.y < window.innerHeight * 0.44;
    card.style.top = cardAtBottom ? 'auto' : '';
    card.style.bottom = cardAtBottom
      ? `calc(${isTouch ? 196 : 96}px + env(safe-area-inset-bottom))` : '';
  } else {
    card.style.top = '';
    card.style.bottom = '';
  }
}
function advanceTut() {
  sound.page();
  vibrate(25);
  if (tut.step >= TUT_STEPS - 1) finishTutorial(true);
  else {
    setTutStep(tut.step + 1);
    toast(`${tut.step + 1}/${TUT_STEPS}`, 900);
  }
}
function finishTutorial(completed) {
  tut.active = false;
  save.tutorialDone = true;
  persist();
  $('tutLayer').hidden = true;
  if (completed) {
    state.screen = 'tutdone';
    showPanel('tutdone');
    sound.door();
  } else startRun();
}
function checkTutKill(e) {
  if (!tut.active) return;
  if (tut.step === 4 && state.kills - tut.killsAtStart >= 5) advanceTut();
  else if (tut.step === 5 && e.type === 'elite') advanceTut();
}

/* ---------------- update ---------------- */
const held = new Set();
function moveVector() {
  let x = (held.has('left') ? -1 : 0) + (held.has('right') ? 1 : 0);
  let y = (held.has('trimIn') ? -1 : 0) + (held.has('trimOut') ? 1 : 0);
  if (state.joy.active && (Math.abs(state.joy.dx) > 0.12 || Math.abs(state.joy.dy) > 0.12)) {
    x = state.joy.dx; y = state.joy.dy;
  }
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y };
}
function update(dt) {
  const p = state.player;
  state.elapsed += dt;
  state.shake = Math.max(0, state.shake - dt * 2.2);
  state.novaFx = Math.max(0, state.novaFx - dt * 2.4);
  state.dashCd = Math.max(0, state.dashCd - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  if (state.winTimer > 0) {
    state.winTimer -= dt;
    p.invuln = 1;
    if (state.winTimer <= 0) { endRun(true); return; }
  }
  // movement
  const mv = moveVector();
  state.moving = Math.hypot(mv.x, mv.y) > 0.1;
  // realistic motion: smooth acceleration / deceleration, no instant velocity jumps
  const targetVx = mv.x * state.moveSpeed * save.sensitivity;
  const targetVy = mv.y * state.moveSpeed * save.sensitivity;
  const accel = state.moving ? 11 : 15; // snappier stop than start
  const blend = 1 - Math.exp(-accel * dt);
  state.velX += (targetVx - state.velX) * blend;
  state.velY += (targetVy - state.velY) * blend;
  let vx = state.velX;
  let vy = state.velY;
  if (p.dashTime > 0) {
    p.dashTime -= dt;
    vx = p.dashDx * 640; vy = p.dashDy * 640;
    state.velX = vx * 0.55; state.velY = vy * 0.55; // carry momentum out of dash
    state.trails.push({ x: p.x, y: p.y, face: p.face, life: 0.3 });
    burst(p.x, p.y, '#bfe8dd', 2, 40);
  }
  state.speedNow = Math.hypot(vx, vy);
  // stride frequency follows actual speed, like real walking
  state.walkPhase += state.speedNow * dt * 0.042;
  // body lean into movement / turns
  const leanTarget = clamp(state.velX / 260, -1, 1) * 0.09;
  state.lean += (leanTarget - state.lean) * Math.min(1, dt * 8);
  state.hurtTimer = Math.max(0, state.hurtTimer - dt);
  state.recoil = Math.max(0, state.recoil - dt * 6);
  state.attackTimer = Math.max(0, state.attackTimer - dt);
  for (const tr of state.trails) tr.life -= dt;
  state.trails = state.trails.filter((tr) => tr.life > 0);
  p.x = clamp(p.x + vx * dt, -ARENA / 2 + 24, ARENA / 2 - 24);
  p.y = clamp(p.y + vy * dt, -ARENA / 2 + 24, ARENA / 2 - 24);
  if (state.moving) p.face = Math.atan2(mv.y, mv.x);
  if (state.mode === 'tutorial' && tut.active && tut.step === 0) {
    tut.moveAccum += Math.hypot(vx, vy) * dt;
    if (tut.moveAccum > 340) advanceTut();
  }
  // spawning (run mode)
  if (state.mode === 'run') {
    const diff = DIFFICULTY[save.difficulty];
    state.spawnTimer -= dt;
    const interval = Math.max(0.32, 1.5 - state.elapsed * 0.004) / diff.spawn;
    if (state.spawnTimer <= 0 && state.enemies.length < 100) {
      state.spawnTimer = interval;
      const hpScale = 1 + state.elapsed / 75;
      const roll = Math.random();
      const type = state.elapsed > 90 && roll < 0.16 ? 'brute'
        : state.elapsed > 35 && roll < 0.42 ? 'runner' : 'chaser';
      spawnAtEdge(type, hpScale);
      if (state.elapsed > 150 && Math.random() < 0.5) spawnAtEdge('chaser', hpScale);
    }
    state.eliteTimer -= dt;
    if (state.eliteTimer <= 0 && state.elapsed < BOSS_AT) {
      state.eliteTimer = 60;
      spawnAtEdge('elite', 1 + state.elapsed / 120);
      toast(t().eliteWarn);
      vibrate(40);
    }
    if (!state.bossSpawned && state.elapsed >= BOSS_AT) {
      state.bossSpawned = true;
      state.bossAlive = true;
      spawnAtEdge('boss', 1);
      toast(t().bossWarn, 3400);
      state.shake = 0.8;
      vibrate([60, 60, 60]);
    }
    if (state.elapsed >= RUN_LENGTH) { endRun(true); return; }
  }
  // auto-fire
  state.fireTimer -= dt;
  if (state.fireTimer <= 0 && state.enemies.length) {
    let nearest = null, nd = Infinity;
    for (const e of state.enemies) {
      const d = dist2(p, e);
      if (d < nd) { nd = d; nearest = e; }
    }
    if (nearest && nd < state.attackRange * state.attackRange) {
      state.fireTimer = 1 / state.fireRate;
      const baseA = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      p.face = baseA;
      for (let i = 0; i < state.projectilesPerShot; i++) {
        const a = baseA + (i - (state.projectilesPerShot - 1) / 2) * 0.13;
        state.projectiles.push({
          x: p.x + Math.cos(a) * 22, y: p.y - 8 + Math.sin(a) * 22,
          vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, life: state.attackRange / 620 + 0.12,
        });
      }
      state.recoil = 1;
      state.attackTimer = 0.45;
      sound.step(true);
    } else state.fireTimer = 0.08;
  }
  // projectiles
  for (const pr of state.projectiles) {
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
    if (pr.life <= 0) continue;
    for (const e of state.enemies) {
      if (e.dead) continue;
      if (dist2(pr, e) < (e.r + 5) ** 2) {
        pr.life = 0;
        const kb = 7;
        damageEnemy(e, state.damage, (pr.vx / 620) * kb, (pr.vy / 620) * kb);
        break;
      }
    }
  }
  state.projectiles = state.projectiles.filter((pr) => pr.life > 0);
  // orbit blades
  if (state.orbitLevel > 0) {
    const blades = 1 + state.orbitLevel;
    for (const e of state.enemies) {
      e.orbitCd = Math.max(0, e.orbitCd - dt);
      if (e.dead || e.orbitCd > 0) continue;
      for (let i = 0; i < blades; i++) {
        const a = state.elapsed * 4.2 + (i / blades) * 6.283;
        const bx = p.x + Math.cos(a) * 74, by = p.y + Math.sin(a) * 74;
        if ((e.x - bx) ** 2 + (e.y - by) ** 2 < (e.r + 14) ** 2) {
          e.orbitCd = 0.45;
          damageEnemy(e, state.damage * 0.8, Math.cos(a) * 10, Math.sin(a) * 10);
          break;
        }
      }
    }
  }
  // nova
  if (state.novaLevel > 0) {
    state.novaTimer -= dt;
    if (state.novaTimer <= 0) {
      state.novaTimer = Math.max(2.2, 4.6 - state.novaLevel * 0.5);
      state.novaFx = 1;
      for (const e of state.enemies) {
        if (!e.dead && dist2(p, e) < state.novaRadius * state.novaRadius) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          damageEnemy(e, state.damage * (1 + state.novaLevel * 0.5),
            Math.cos(a) * 26, Math.sin(a) * 26);
        }
      }
      sound.bump();
    }
  }
  // enemies chase + touch damage
  for (const e of state.enemies) {
    e.age += dt;
    e.phase = (e.phase ?? e.seed * 3) + e.speed * dt * 0.038;
    e.flash = Math.max(0, e.flash - dt);
    e.touchCd = Math.max(0, e.touchCd - dt);
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    e.face = a;
    e.x += Math.cos(a) * e.speed * dt;
    e.y += Math.sin(a) * e.speed * dt;
    if (dist2(p, e) < (e.r + 17) ** 2 && e.touchCd <= 0 && p.invuln <= 0) {
      e.touchCd = 0.8;
      p.hp -= e.dmg;
      p.invuln = 0.55;
      state.hurtTimer = 0.32;
      state.shake = Math.max(state.shake, 0.45);
      burst(p.x, p.y, '#e05f7a', 8, 110);
      sound.bump();
      vibrate(45);
      if (p.hp <= 0) {
        p.hp = 0;
        if (state.mode === 'tutorial') {
          p.hp = p.maxHp;
          toast(t().defeatText, 1800);
        } else { endRun(false); return; }
      }
    }
  }
  state.enemies = state.enemies.filter((e) => !e.dead);
  separateEnemies();
  // gems magnet + collect
  for (const gem of state.gems) {
    const d = Math.sqrt(dist2(p, gem));
    if (d < state.magnet) {
      const a = Math.atan2(p.y - gem.y, p.x - gem.x);
      const pull = 420 * (1 - d / state.magnet) + 120;
      gem.x += Math.cos(a) * pull * dt;
      gem.y += Math.sin(a) * pull * dt;
    }
    if (d < 30 && !gem.got) {
      gem.got = true;
      sound.gem();
      if (state.mode === 'tutorial' && tut.active && tut.step === 1) {
        tut.gemsGot++;
        gainXp(gem.value);
        if (tut.gemsGot >= 3 && tut.step === 1) {
          // force the level-up choice as step 3
          state.xp = Math.max(state.xp, xpForLevel(state.level) - 1);
          gainXp(1);
          if (tut.step === 1) advanceTut();
        }
      } else gainXp(gem.value);
    }
  }
  state.gems = state.gems.filter((g) => !g.got);
  for (const heart of state.hearts) {
    if (dist2(p, heart) < 34 * 34 && !heart.got) {
      heart.got = true;
      p.hp = Math.min(p.maxHp, p.hp + 30);
      burst(p.x, p.y, '#e05f7a', 10, 90);
      sound.door();
    }
  }
  state.hearts = state.hearts.filter((h) => !h.got);
  // fx
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= 0.92; pt.vy *= 0.92; pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const txt of state.texts) { txt.y -= 34 * dt; txt.life -= dt; }
  state.texts = state.texts.filter((txt) => txt.life > 0);
  positionTutSpot();
}

// soft push-apart so the horde doesn't collapse into one unreadable stack
function separateEnemies() {
  const list = state.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let k = i + 1; k < list.length; k++) {
      const b = list[k];
      const min = (a.r + b.r) * 0.8;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = ((min - d) / d) * 0.25;
      const wa = (2 * b.r) / (a.r + b.r), wb = 2 - wa;
      a.x -= dx * push * wa; a.y -= dy * push * wa;
      b.x += dx * push * wb; b.y += dy * push * wb;
    }
  }
}

/* ---------------- input ---------------- */
const ARROW_KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'trimIn', ArrowDown: 'trimOut' };
let rebinding = null;
function keyAction(code) {
  if (ARROW_KEYS[code]) return ARROW_KEYS[code];
  for (const [action, bound] of Object.entries(save.keys)) {
    if (bound === code) return action;
  }
  return null;
}
window.addEventListener('keydown', (e) => {
  if (rebinding) {
    e.preventDefault();
    if (e.code !== 'Escape') {
      const other = Object.keys(save.keys).find((k) => k !== rebinding && save.keys[k] === e.code);
      if (other) save.keys[other] = save.keys[rebinding];
      save.keys[rebinding] = e.code;
      persist();
    }
    rebinding = null;
    syncSettingsUI();
    return;
  }
  if (e.target.matches('select, input')) return;
  sound.ensure();
  const pick = state.screen === 'levelup' && /^(?:Digit|Numpad)([123])$/.exec(e.code);
  if (pick) {
    e.preventDefault();
    if (!e.repeat) $('upgradeCards').children[pick[1] - 1]?.click();
    return;
  }
  if (e.code === 'Space') { e.preventDefault(); dash(); return; }
  const action = keyAction(e.code);
  if (action) { e.preventDefault(); held.add(action); return; }
  switch (e.code) {
    case 'Escape': case 'KeyP':
      if (state.screen === 'playing') pauseGame();
      else if (state.screen === 'paused') resumeGame();
      break;
    case 'KeyM': toggleMute(); break;
    case 'KeyR':
      if (state.screen === 'playing' || state.screen === 'paused') {
        if (state.mode === 'tutorial') startTutorial(); else startRun();
      }
      break;
    case 'Enter':
      if (state.screen === 'menu') startFromMenu();
      break;
  }
});
window.addEventListener('keyup', (e) => {
  const action = keyAction(e.code);
  if (action) held.delete(action);
});
function bindHold(id, action) {
  const el = $(id);
  const start = (e) => {
    e.preventDefault(); sound.ensure();
    held.add(action); el.classList.add('held');
  };
  const stop = () => { held.delete(action); el.classList.remove('held'); };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointerleave', stop);
  el.addEventListener('pointercancel', stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindHold('btnLeft', 'left');
bindHold('btnRight', 'right');
bindHold('btnTrimIn', 'trimIn');
bindHold('btnTrimOut', 'trimOut');
$('btnDash').addEventListener('pointerdown', (e) => {
  e.preventDefault(); sound.ensure(); dash();
});
// fixed virtual joystick (bottom-left, or bottom-right when swapped)
function layoutJoystick() {
  const j = state.joy;
  j.baseX = save.swapTouch
    ? window.innerWidth - 92 : 92;
  j.baseY = window.innerHeight - 128;
  j.visible = isTouch && save.controlMode !== 'buttons';
  if (!j.active) { j.x = j.baseX; j.y = j.baseY; }
}
canvas.addEventListener('pointerdown', (e) => {
  sound.ensure();
  if (save.controlMode === 'buttons') return;
  layoutJoystick();
  const j = state.joy;
  if (Math.hypot(e.clientX - j.baseX, e.clientY - j.baseY) > 120) return;
  if (j.active) return;
  j.active = true;
  j.pointerId = e.pointerId;
  canvas.setPointerCapture?.(e.pointerId);
  updateJoy(e);
});
function updateJoy(e) {
  const j = state.joy;
  const dx = e.clientX - j.baseX, dy = e.clientY - j.baseY;
  const len = Math.hypot(dx, dy);
  const cap = 46;
  const cl = len > cap ? cap / len : 1;
  j.x = j.baseX + dx * cl;
  j.y = j.baseY + dy * cl;
  j.dx = clamp(dx / cap, -1, 1);
  j.dy = clamp(dy / cap, -1, 1);
}
canvas.addEventListener('pointermove', (e) => {
  if (state.joy.active && e.pointerId === state.joy.pointerId) updateJoy(e);
});
function endJoy(e) {
  const j = state.joy;
  if (e && e.pointerId !== j.pointerId) return;
  j.active = false; j.dx = 0; j.dy = 0;
  j.x = j.baseX; j.y = j.baseY;
}
function releaseInput() {
  held.clear();
  endJoy();
}
window.addEventListener('blur', () => { releaseInput(); pauseGame(); });
canvas.addEventListener('pointerup', endJoy);
canvas.addEventListener('pointercancel', endJoy);

/* ---------------- buttons & settings ---------------- */
function toggleMute() {
  save.muted = !save.muted;
  $('muteCheck').checked = save.muted;
  sound.setVolumes(save);
  persist();
  updateHud(true);
}
function startFromMenu() {
  if (!save.tutorialDone) startTutorial();
  else startRun();
}
const on = (id, fn) => $(id).addEventListener('click', () => { sound.ensure(); sound.ui(); fn(); });
on('btnStart', startFromMenu);
on('btnTutorial', startTutorial);
on('btnSettingsTutorial', startTutorial);
on('btnPauseTutorial', startTutorial);
on('btnHow', () => showPanel('how'));
on('btnSettings', () => { settingsReturn = 'menu'; syncSettingsUI(); showPanel('settings'); });
on('btnPause', pauseGame);
on('btnHudSettings', () => {
  if (state.screen === 'playing') pauseGame();
  settingsReturn = 'pause';
  syncSettingsUI();
  showPanel('settings');
});
on('btnTutPause', pauseGame);
on('btnTutSkip', () => finishTutorial(false));
on('btnTutDoneStart', startRun);
on('btnRestart', () => { if (state.mode === 'tutorial') startTutorial(); else startRun(); });
on('btnSound', toggleMute);
on('btnResume', resumeGame);
on('btnPauseRestart', () => { if (state.mode === 'tutorial') startTutorial(); else startRun(); });
on('btnPauseSettings', () => { settingsReturn = 'pause'; syncSettingsUI(); showPanel('settings'); });
on('btnPauseMenu', toMenu);
on('btnAgain', startRun);
on('btnDayMenu', toMenu);
on('btnSettingsBack', () => showPanel(settingsReturn));
on('btnSettingsReturnGame', () => resumeGame());
on('btnSettingsMenu', () => toMenu());
document.querySelectorAll('[data-back]').forEach((b) =>
  b.addEventListener('click', () => { sound.ensure(); sound.ui(); showPanel(b.dataset.back); }));

function resolvedQuality() {
  if (save.quality !== 'auto') return save.quality;
  return isTouch ? 'medium' : 'high';
}
function applySettings() {
  sound.setVolumes(save);
  state.quality = resolvedQuality();
  state.hints = save.hints;
  state.animations = save.animations;
  renderer.setQuality(state.quality);
  document.body.classList.toggle('no-anim', !save.animations);
  $('touch').style.flexDirection = save.swapTouch ? 'row-reverse' : '';
  if (state.screen === 'playing' || state.screen === 'paused') {
    $('touch').hidden = !isTouch || save.controlMode === 'drag';
    $('btnDash').hidden = !isTouch;
  }
  $('btnSettingsReturnGame').hidden = settingsReturn !== 'pause';
  resize();
  updateHud(true);
}
function keyLabel(code) {
  return code.replace(/^Key/, '').replace(/^Digit/, '');
}
function syncSettingsUI() {
  $('masterRange').value = save.master * 100;
  $('musicRange').value = save.music * 100;
  $('sfxRange').value = save.sfx * 100;
  $('musicCheck').checked = save.musicOn;
  $('sfxCheck').checked = save.sfxOn;
  $('muteCheck').checked = save.muted;
  $('qualitySelect').value = save.quality;
  $('animCheck').checked = save.animations;
  $('sensitivityRange').value = save.sensitivity * 100;
  $('controlModeSelect').value = save.controlMode;
  $('swapTouchCheck').checked = save.swapTouch;
  $('difficultySelect').value = save.difficulty;
  $('hintsCheck').checked = save.hints;
  $('vibrationCheck').checked = save.vibration;
  $('autosaveCheck').checked = save.autosave;
  document.querySelectorAll('[data-rebind]').forEach((btn) => {
    const action = btn.dataset.rebind;
    btn.textContent = rebinding === action ? t().pressKey : keyLabel(save.keys[action]);
    btn.classList.toggle('listening', rebinding === action);
  });
  $('btnFullscreen').disabled =
    !(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  applySettings();
}
document.querySelectorAll('.settings-tabs .tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    sound.ensure(); sound.ui();
    document.querySelectorAll('.settings-tabs .tab').forEach((x) =>
      x.classList.toggle('active', x === tab));
    document.querySelectorAll('.settings-section').forEach((sec) => {
      sec.hidden = sec.dataset.section !== tab.dataset.tab;
    });
  });
});
const bindRange = (id, apply) => $(id).addEventListener('input', (e) => {
  sound.ensure(); apply(e.target.value / 100); persist(); applySettings();
});
bindRange('masterRange', (v) => { save.master = v; });
bindRange('musicRange', (v) => { save.music = v; });
bindRange('sfxRange', (v) => { save.sfx = v; });
bindRange('sensitivityRange', (v) => { save.sensitivity = v; });
const bindCheck = (id, apply) => $(id).addEventListener('change', (e) => {
  sound.ensure(); apply(e.target.checked); persist(true); applySettings();
});
bindCheck('musicCheck', (v) => { save.musicOn = v; });
bindCheck('sfxCheck', (v) => { save.sfxOn = v; });
bindCheck('muteCheck', (v) => { save.muted = v; });
bindCheck('animCheck', (v) => { save.animations = v; });
bindCheck('swapTouchCheck', (v) => { save.swapTouch = v; });
bindCheck('hintsCheck', (v) => { save.hints = v; });
bindCheck('vibrationCheck', (v) => { save.vibration = v; if (v) vibrate(20); });
bindCheck('autosaveCheck', (v) => { save.autosave = v; });
$('langSelect').addEventListener('change', (e) => {
  save.lang = e.target.value; persist(); applyI18n(); syncSettingsUI();
});
$('langSelectMenu').addEventListener('change', (e) => {
  save.lang = e.target.value; persist(); applyI18n();
});
$('qualitySelect').addEventListener('change', (e) => {
  save.quality = e.target.value; persist(); applySettings();
});
$('controlModeSelect').addEventListener('change', (e) => {
  save.controlMode = e.target.value; persist(); applySettings();
});
$('difficultySelect').addEventListener('change', (e) => {
  save.difficulty = e.target.value; persist(); applySettings();
});
document.querySelectorAll('[data-rebind]').forEach((btn) => {
  btn.addEventListener('click', () => { rebinding = btn.dataset.rebind; syncSettingsUI(); });
});
$('btnFullscreen').addEventListener('click', async () => {
  sound.ensure();
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { /* unsupported / denied */ }
  setTimeout(resize, 80);
});
document.addEventListener('fullscreenchange', () => setTimeout(resize, 80));
function resetSettings(keep) {
  Object.assign(save, {
    master: 1, music: 0.7, sfx: 0.8, musicOn: true, sfxOn: true, muted: false,
    quality: 'auto', sensitivity: 1, controlMode: 'drag', swapTouch: false,
    keys: { left: 'KeyA', right: 'KeyD', trimIn: 'KeyW', trimOut: 'KeyS' },
    animations: true, vibration: true, hints: true,
    difficulty: 'normal', autosave: true,
  }, keep);
}
$('btnRestoreDefaults').addEventListener('click', () => {
  if (!confirm(t().restoreDefaults + '?')) return;
  resetSettings({
    lang: save.lang, tutorialDone: save.tutorialDone,
    bestTime: save.bestTime, bestKills: save.bestKills,
  });
  persist(true);
  applyI18n(); syncSettingsUI();
  toast(t().defaultsDone);
});
$('btnReset').addEventListener('click', () => {
  if (!confirm(t().clearSaveConfirm)) return;
  if (!confirm(t().clearSaveConfirm2)) return;
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  resetSettings({ tutorialDone: false, bestTime: 0, bestKills: 0 });
  persist(true);
  applyI18n(); syncSettingsUI();
  toast(t().saveCleared);
});
document.addEventListener('pointerdown', () => sound.ensure(), { once: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.screen === 'playing') pauseGame();
});

/* ---------------- sizing & loop ---------------- */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const rawDpr = window.devicePixelRatio || 1;
  const q = resolvedQuality();
  const cap = q === 'low' ? 1 : q === 'medium' ? 1.25 : 2;
  renderer.resize(w, h, Math.min(rawDpr, cap));
  // attack range must stay inside the screen: based on the smaller side
  state.attackRange = clamp(Math.min(w, h) * 0.44, 170, 520);
  state.novaRadius = Math.min(200, state.attackRange * 0.78);
  layoutJoystick();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 60));
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

let lastTime = performance.now();
let lastDashKey = -1;
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (state.screen === 'playing') update(dt);
  else if (state.screen === 'menu') {
    // ambient enemies drifting behind menu
    if (state.enemies.length < 9 && Math.random() < 0.02) {
      spawnEnemy(['chaser', 'runner', 'brute'][Math.floor(Math.random() * 3)],
        (Math.random() - 0.5) * 900, (Math.random() - 0.5) * 700, 1);
    }
    for (const e of state.enemies) {
      e.x += Math.cos(e.seed) * 22 * dt;
      e.y += Math.sin(e.seed * 2) * 18 * dt;
      e.face = e.seed;
    }
  }
  updateHud();
  const dashBtn = $('btnDash');
  const dashKey = Math.ceil(state.dashCd * 20);
  if (!dashBtn.hidden && dashKey !== lastDashKey) {
    lastDashKey = dashKey;
    const ready = 1 - clamp(state.dashCd / 1.6, 0, 1);
    dashBtn.style.background =
      `conic-gradient(rgba(216,106,48,.92) ${ready * 360}deg, rgba(70,80,90,.75) ${ready * 360}deg)`;
    dashBtn.style.opacity = ready >= 1 ? '1' : '0.75';
    dashBtn.textContent = ready >= 1 ? '⚡' : Math.ceil(state.dashCd * 10) / 10;
  }
  renderer.draw(state, now);
  requestAnimationFrame(frame);
}

applyI18n();
syncSettingsUI();
resize();
if (!save.tutorialDone) startTutorial();
else toMenu();
requestAnimationFrame(frame);

window.__survivor = {
  state, tut, save, startRun, startTutorial, setTutStep, finishTutorial,
  chooseUpgrade, dash, spawnEnemy,
};
