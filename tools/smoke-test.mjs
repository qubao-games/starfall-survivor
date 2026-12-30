// Headless smoke test: stubs DOM/canvas, then plays the full tutorial
// through real key events and step conditions, plus skip/pause/day flow.
const elements = new Map();
function makeEl(id = '') {
  return {
    id, children: [], style: {}, dataset: {}, hidden: false, value: '',
    textContent: '', innerHTML: '', checked: false, disabled: false, className: '',
    listeners: {}, offsetWidth: 100,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
    appendChild(c) { this.children.push(c); return c; },
    querySelector() { return makeEl(); },
    querySelectorAll() { return []; },
    matches() { return false; },
    getContext() { return ctxStub; },
    getBoundingClientRect() { return { left: 400, top: 700, width: 320, height: 54 }; },
    click() { (this.listeners.click || []).forEach((f) => f({})); },
  };
}
const gradient = { addColorStop() {} };
const ctxStub = new Proxy({}, {
  get: (_, prop) => {
    if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient;
    if (prop === 'measureText') return () => ({ width: 10 });
    return () => {};
  },
  set: () => true,
});
const winListeners = {};
globalThis.window = {
  innerWidth: 1280, innerHeight: 800, devicePixelRatio: 2,
  matchMedia: () => ({ matches: false }),
  addEventListener: (ev, fn) => { (winListeners[ev] ||= []).push(fn); },
};
const rebindBtns = ['left','right','trimIn','trimOut'].map((a) => {
  const el = makeEl('rebind-' + a); el.dataset.rebind = a; return el;
});
const tabBtns = ['audio','display','controls','gameplay','data'].map((t2) => {
  const el = makeEl('tab-' + t2); el.dataset.tab = t2; return el;
});
const sectionEls = ['audio','display','controls','gameplay','data'].map((t2) => {
  const el = makeEl('sec-' + t2); el.dataset.section = t2; return el;
});
globalThis.document = {
  title: '', hidden: false, documentElement: {},
  body: makeEl('body'),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  },
  createElement: () => makeEl(),
  querySelectorAll: (sel) => sel === '[data-rebind]' ? rebindBtns
    : sel === '.settings-tabs .tab' ? tabBtns
    : sel === '.settings-section' ? sectionEls : [],
  addEventListener() {},
};
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
};
let rafCb = null;
globalThis.requestAnimationFrame = (cb) => { rafCb = cb; };
globalThis.confirm = () => true;


await import('../js/game.js');
const W = globalThis.window.__survivor;
let now = performance.now();
const frame = (n = 1) => {
  for (let i = 0; i < n; i++) { now += 50; const cb = rafCb; rafCb = null; cb(now); }
};
const key = (code, down = true) => {
  const fn = winListeners[down ? 'keydown' : 'keyup'][0];
  fn({ code, target: { matches: () => false }, preventDefault() {} });
};
const assert = (cond, msg) => {
  if (!cond) { console.error('FAIL:', msg); process.exit(1); }
  console.log('ok -', msg);
};
frame();
assert(W.tut.active && W.tut.step === 0, 'first launch auto-starts tutorial step 1/6');
assert(W.save.controlMode === 'drag', 'default control is virtual joystick, not buttons');
key('KeyD');
for (let i = 0; i < 80 && W.tut.step === 0; i++) frame();
key('KeyD', false);
assert(W.tut.step === 1, 'step 1 complete by moving -> step 2/6 (gems)');
// walk to gems (they spawn to the right)
key('KeyD');
for (let i = 0; i < 200 && W.tut.step === 1; i++) frame();
key('KeyD', false);
assert(W.tut.step === 2, 'step 2 complete by collecting gems -> step 3/6 (upgrade)');
assert(W.state.screen === 'levelup', 'level-up choice is open');
const cards = elements.get('upgradeCards').children;
assert(cards.length === 3, 'three upgrade cards offered');
cards[0].click();
frame(2);
assert(W.tut.step === 3 && W.state.screen === 'playing', 'step 3 complete by choosing upgrade -> step 4/6 (dash)');
key('Space'); frame(3);
assert(W.tut.step === 4, 'step 4 complete by dashing -> step 5/6 (wave)');
assert(W.state.enemies.length >= 5, 'wave of 5 spawned');
// kite in a circle until wave cleared
for (let i = 0; i < 2400 && W.tut.step === 4; i++) {
  const dirs = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
  const d = dirs[Math.floor(i / 16) % 4];
  key(d); frame(); key(d, false);
}
assert(W.tut.step === 5, 'step 5 complete by clearing wave -> step 6/6 (elite)');
for (let i = 0; i < 3600 && W.tut.active; i++) {
  const dirs = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
  const d = dirs[Math.floor(i / 16) % 4];
  key(d); frame(); key(d, false);
  if (W.state.screen === 'levelup') elements.get('upgradeCards').children[0].click();
}
assert(!W.tut.active && W.state.screen === 'tutdone', 'tutorial complete after beating elite');
const saved = JSON.parse(store.get('starfall-survivor-v1'));
assert(saved.tutorialDone === true, 'tutorial completion persisted');
elements.get('btnTutDoneStart').click();
frame(30);
assert(W.state.mode === 'run' && W.state.screen === 'playing', 'run mode starts and spawns');
W.startTutorial(); frame(2);
elements.get('btnTutPause').click();
assert(W.state.screen === 'paused', 'tutorial can be paused');
elements.get('btnResume').click(); frame(2);
assert(W.state.screen === 'playing' && W.tut.active, 'tutorial resumes');
elements.get('btnTutSkip').click(); frame(2);
assert(W.state.mode === 'run' && !W.tut.active, 'skip leaves tutorial into run');
const fire = (id, ev, props = {}) => {
  const el = elements.get(id);
  Object.assign(el, props);
  (el.listeners[ev] || []).forEach((f) => f({ target: el }));
};
fire('langSelect', 'change', { value: 'ja' });
assert(globalThis.document.title === '星屑サバイバー', 'language switch applies immediately (ja)');
fire('langSelect', 'change', { value: 'en' });
fire('masterRange', 'input', { value: 40 });
fire('musicRange', 'input', { value: 25 });
fire('sfxRange', 'input', { value: 90 });
assert(W.save.master === 0.4 && W.save.music === 0.25 && W.save.sfx === 0.9, 'volumes saved');
fire('musicCheck', 'change', { checked: false });
assert(W.save.musicOn === false, 'music toggle off');
fire('musicCheck', 'change', { checked: true });
fire('qualitySelect', 'change', { value: 'high' });
assert(W.state.quality === 'high', 'quality applies');
fire('sensitivityRange', 'input', { value: 180 });
assert(W.save.sensitivity === 1.8, 'sensitivity saved');
fire('difficultySelect', 'change', { value: 'storm' });
assert(W.save.difficulty === 'storm', 'difficulty saved');
rebindBtns[0].click();
key('KeyJ');
assert(W.save.keys.left === 'KeyJ', 'key rebinding captures new key');
const xBefore = W.state.player.x;
key('KeyJ'); frame(10); key('KeyJ', false);
assert(W.state.player.x < xBefore, 'rebound key actually moves player');
assert(elements.get('btnFullscreen').disabled === true, 'fullscreen disabled when unsupported');
fire('autosaveCheck', 'change', { checked: false });
const storedBefore = store.get('starfall-survivor-v1');
fire('musicRange', 'input', { value: 11 });
assert(store.get('starfall-survivor-v1') === storedBefore, 'autosave off stops persistence');
fire('autosaveCheck', 'change', { checked: true });
W.save.bestKills = 77;
elements.get('btnRestoreDefaults').click();
assert(W.save.sensitivity === 1 && W.save.difficulty === 'normal' &&
  W.save.keys.left === 'KeyA' && W.save.bestKills === 77,
  'restore defaults resets settings, keeps records');
elements.get('btnReset').click();
assert(W.save.tutorialDone === false && W.save.bestKills === 0, 'clear save wipes records');
W.startRun(); frame();
W.state.enemies = [];
const boss = W.spawnEnemy('boss', W.state.player.x + 150, W.state.player.y);
boss.hp = 1;
for (let i = 0; i < 40 && !boss.dead; i++) frame();
elements.get('btnPause').click(); frame(30);
elements.get('btnResume').click(); frame(30);
assert(W.state.screen === 'dayover', 'boss victory survives a pause');
W.startRun();
for (let i = 0; i < 6200 && W.state.screen !== 'dayover'; i++) {
  W.state.player.hp = W.state.player.maxHp; frame();
  if (W.state.screen === 'levelup') key('Digit1');
}
assert(W.state.screen === 'dayover', 'full run reaches the end');
assert(W.state.gems.length <= 160, 'gem count stays capped');
console.log('ALL SMOKE TESTS PASSED');
process.exit(0);
