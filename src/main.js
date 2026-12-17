import '@fontsource-variable/bodoni-moda/opsz.css';
import '@fontsource-variable/hanken-grotesk';
import './style.css';

import * as THREE from 'three';
import gsap from 'gsap';
import building from './data/building.json';
import { layouts } from './layouts.js';
import { createStage } from './stage.js';
import { buildTower, applyLook, SLAB_TOP } from './tower.js';
import { buildInterior, applyRoomLook } from './interior.js';
import { createUI } from './ui.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const T = (s) => (reduced ? 0.01 : s);

const loaderBar = document.getElementById('loader-bar');
const progress = (p) => { loaderBar.style.width = `${Math.round(p * 100)}%`; };

let stage;
try {
  stage = createStage(document.getElementById('stage'));
} catch (err) {
  const loader = document.getElementById('loader');
  loader.classList.add('is-error');
  loader.insertAdjacentHTML('beforeend', '<p class="sheet__text">This demo needs WebGL. Try a current version of Chrome, Edge, Safari or Firefox.</p>');
  throw err;
}
const { renderer, composer, labels, scene, camera, controls, planLight } = stage;
progress(0.35);

const tower = buildTower(building);
scene.add(tower.group);
const levelByN = new Map(tower.levels.map((l) => [l.n, l]));
for (const l of [...tower.levels, tower.roof]) { l.look = { fade: 1, open: 0, hover: 0 }; applyLook(l); }
progress(0.7);

// ---------------- state ----------------
const state = { mode: 'tower', level: null, room: null, hoverLevel: null, hoverRoom: null, touch };
const interiors = new Map(); // level n -> interior

const isResidence = (n) => building.levels.find((l) => l.n === n)?.type !== 'LOBBY';
const layoutFor = (n) => layouts[building.types[building.levels.find((l) => l.n === n).type].layout];

// ---------------- camera framing ----------------
// The sheet covers the right of the screen and the stacking plan the left: shift the projection so the
// model sits in the free space between them.
function updateViewOffset() {
  const w = renderer.domElement.clientWidth;
  const h = renderer.domElement.clientHeight;
  if (w > 760) {
    const sheetW = document.getElementById('sheet').getBoundingClientRect().width + 40;
    const stackW = document.querySelector('.stack').offsetWidth + 40;
    camera.setViewOffset(w, h, (sheetW - stackW) / 2, 0, w, h);
  } else {
    // phones: the sheet is a bottom plaque, lift the model into the upper part
    camera.setViewOffset(w, h, 0, h * (state.mode === 'tower' ? 0.04 : 0.2), w, h);
  }
}
window.addEventListener('resize', () => requestAnimationFrame(updateViewOffset));

const orbit = (target, r, elevDeg, azDeg) => {
  const el = THREE.MathUtils.degToRad(elevDeg);
  const az = THREE.MathUtils.degToRad(azDeg);
  return new THREE.Vector3(
    target.x + Math.sin(az) * Math.cos(el) * r,
    target.y + Math.sin(el) * r,
    target.z + Math.cos(az) * Math.cos(el) * r,
  );
};

const narrow = () => window.innerWidth <= 760;

function towerView() {
  // low enough to put sky behind the tower, like a street-level golden-hour shot
  const target = new THREE.Vector3(0, tower.height * 0.5, 0);
  const r = narrow() ? 200 : 150;
  return { target, pos: orbit(target, r, 8, 24) };
}
function levelView(n) {
  const l = levelByN.get(n);
  const y = l.base + SLAB_TOP;
  const target = new THREE.Vector3(0, y + 0.4, 0.6);
  return { target, pos: orbit(target, narrow() ? 78 : 57, 54, 22) };
}
function roomView(n, room) {
  const l = levelByN.get(n);
  const y = l.base + SLAB_TOP;
  const [cx, cz] = room.center;
  const target = new THREE.Vector3(cx, y + 0.5, cz);
  const size = Math.max(room.dims[0], room.dims[1]);
  const r = THREE.MathUtils.clamp(size * 2.6 + 13, 22, 40) * (narrow() ? 1.4 : 1);
  return { target, pos: orbit(target, r, 48, 18) };
}

let camTween = null;
function flyTo({ pos, target }, duration = 1.8) {
  camTween?.kill();
  controls.enabled = false;
  controls.autoRotate = false;
  const from = { p: camera.position.clone(), t: controls.target.clone() };
  const k = { v: 0 };
  camTween = gsap.to(k, {
    v: 1,
    duration: T(duration),
    ease: 'power2.inOut',
    onUpdate: () => {
      camera.position.lerpVectors(from.p, pos, k.v);
      controls.target.lerpVectors(from.t, target, k.v);
      camera.lookAt(controls.target);
    },
    onComplete: () => {
      controls.enabled = true;
      controls.update();
    },
  });
  return camTween;
}

function setOrbitLimits(mode) {
  if (mode === 'tower') {
    controls.minDistance = 40; controls.maxDistance = 220; controls.maxPolarAngle = Math.PI * 0.49; controls.minPolarAngle = 0.15;
  } else {
    controls.minDistance = 12; controls.maxDistance = 90; controls.maxPolarAngle = Math.PI * 0.42; controls.minPolarAngle = 0.05;
  }
}

// ---------------- the model taking itself apart ----------------
function tweenLook(l, look, opts = {}) {
  gsap.to(l.look, { ...look, duration: T(opts.duration ?? 0.9), delay: opts.delay ?? 0, ease: opts.ease ?? 'expo.out', overwrite: 'auto', onUpdate: () => applyLook(l) });
}

// Every level's target pose for "level n is open": everything above lifts away together, as if the
// top of a sales model were lifted off; the open level dissolves its skin.
function stageLevels(openN) {
  const all = [...tower.levels, tower.roof];
  for (const l of all) {
    const above = openN != null && l.n > openN;
    const lift = above ? 16 + (l.n - openN) * 0.6 : 0;
    gsap.to(l.group.position, { y: l.base + lift, duration: T(above ? 1.5 : 1.3), ease: 'power3.inOut', overwrite: 'auto' });
    if (above) tweenLook(l, { fade: 0, open: 0 }, { duration: 0.8, delay: 0.55, ease: 'power2.in' });
    else if (l.n === openN) tweenLook(l, { fade: 1, open: 1, hover: 0 }, { duration: 1.1, delay: 0.25 });
    else tweenLook(l, { fade: 1, open: 0 }, { duration: 0.9, delay: openN == null ? 0.35 : 0 });
  }
}

function showInterior(n) {
  let it = interiors.get(n);
  if (!it) {
    it = buildInterior(layoutFor(n));
    interiors.set(n, it);
  }
  const l = levelByN.get(n);
  l.group.add(it.group);
  const y = l.base + SLAB_TOP;
  planLight.target.position.set(0, y, 0);
  planLight.position.set(18, y + 70, 30);
  gsap.to(planLight, { intensity: 1.7, duration: T(1.2), delay: T(0.6), ease: 'power2.out', overwrite: 'auto' });
  it.group.visible = true;
  for (const e of it.rooms.values()) { e.hover = 0; e.selected = 0; e.dim = 0; applyRoomLook(e); }
  // walls rise out of the slab, furniture settles after them
  gsap.fromTo(it.walls.map((w) => w.scale), { y: 0.001 }, { y: 1, duration: T(0.9), ease: 'expo.out', delay: T(0.7), stagger: reduced ? 0 : 0.012, overwrite: 'auto' });
  gsap.fromTo(it.mats, { opacity: 0 }, { opacity: 1, duration: T(0.8), delay: T(1.15), ease: 'power2.out', overwrite: 'auto' });
  gsap.fromTo(it.furniture.map((m) => m.position), { y: 0.9 }, { y: 0.04, duration: T(0.9), delay: T(1.15), ease: 'expo.out', stagger: reduced ? 0 : 0.01, overwrite: 'auto' });
  gsap.delayedCall(T(1.3), () => { if (state.level === n) labels.domElement.classList.add('is-on'); });
  return it;
}

function hideInterior(n) {
  const it = interiors.get(n);
  if (!it) return;
  labels.domElement.classList.remove('is-on');
  gsap.to(planLight, { intensity: 0, duration: T(0.6), ease: 'power2.in', overwrite: 'auto' });
  for (const el of it.labelEls) el.remove();
  it.plate.visible = false;
  for (const e of it.rooms.values()) if (e.dims) e.dims.visible = false;
  gsap.to(it.walls.map((w) => w.scale), { y: 0.001, duration: T(0.45), ease: 'power2.in', overwrite: 'auto' });
  gsap.to(it.mats, {
    opacity: 0, duration: T(0.3), overwrite: 'auto',
    onComplete: () => {
      if (state.level === n) return;
      it.group.removeFromParent();
      // CSS2D labels are not removed with their parent group: take them out of the DOM ourselves
      for (const el of it.labelEls) el.remove();
    },
  });
}

// ---------------- transitions ----------------
function enterTower() {
  const prev = state.level;
  state.mode = 'tower';
  state.level = null;
  state.room = null;
  state.hoverRoom = null;
  if (prev) hideInterior(prev);
  labels.domElement.classList.remove('is-room');
  stageLevels(null);
  setOrbitLimits('tower');
  flyTo(towerView(), 1.9).then(() => { if (state.mode === 'tower') controls.autoRotate = !reduced; });
  render();
}

function enterLevel(n) {
  if (!isResidence(n)) {
    if (state.mode !== 'tower') enterTower();
    setHoverLevel(n);
    return;
  }
  const prev = state.level;
  if (prev && prev !== n) hideInterior(prev);
  const sameLevel = prev === n;
  state.mode = 'level';
  state.level = n;
  state.room = null;
  state.hoverLevel = null;
  state.hoverRoom = null;
  for (const l of tower.levels) if (l.look.hover) tweenLook(l, { hover: 0 }, { duration: 0.4 });
  if (!sameLevel) {
    stageLevels(n);
    showInterior(n);
  } else {
    const it = interiors.get(n);
    for (const e of it.rooms.values()) { e.selected = 0; e.dim = 0; applyRoomLook(e); }
  }
  interiors.get(n).plate.visible = true;
  labels.domElement.classList.remove('is-room');
  setOrbitLimits('level');
  flyTo(levelView(n), sameLevel ? 1.2 : 2.0);
  render();
}

function enterRoom(id) {
  const n = state.level;
  const it = interiors.get(n);
  const room = layoutFor(n).rooms.find((r) => r.id === id);
  if (!it || !room || room.kind === 'core') return;
  state.mode = 'room';
  state.room = id;
  for (const e of it.rooms.values()) {
    e.selected = e.room.id === id ? 1 : 0;
    e.dim = e.room.id === id || e.room.kind === 'core' ? 0 : 1;
    applyRoomLook(e);
  }
  labels.domElement.classList.add('is-room');
  it.plate.visible = false;
  flyTo(roomView(n, room), 1.4);
  render();
}

function back() {
  if (state.mode === 'room') enterLevel(state.level);
  else if (state.mode === 'level') enterTower();
}

// ---------------- hover ----------------
function setHoverLevel(n) {
  if (state.mode !== 'tower') n = null;
  if (state.hoverLevel === n) return;
  const old = state.hoverLevel && levelByN.get(state.hoverLevel);
  if (old) tweenLook(old, { hover: 0 }, { duration: 0.5 });
  state.hoverLevel = n;
  const l = n && levelByN.get(n);
  if (l) tweenLook(l, { hover: 1 }, { duration: 0.45 });
  render();
}

function setHoverRoom(id) {
  if (state.hoverRoom === id) return;
  state.hoverRoom = id;
  const it = state.level && interiors.get(state.level);
  if (it) {
    for (const e of it.rooms.values()) {
      const target = e.room.id === id ? 1 : 0;
      if (e.hover !== target) gsap.to(e, { hover: target, duration: T(0.3), ease: 'expo.out', overwrite: 'auto', onUpdate: () => applyRoomLook(e) });
    }
  }
  render();
}

// ---------------- pointer picking ----------------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const canvas = renderer.domElement;
const stageEl = document.getElementById('stage');
let down = null;

function pick(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (state.mode === 'tower') {
    const hits = ray.intersectObjects(tower.levels.map((l) => l.hit), false);
    return hits.length ? { level: hits[0].object.userData.level.n } : null;
  }
  const it = interiors.get(state.level);
  if (!it) return null;
  const hits = ray.intersectObjects(it.hits, false);
  return hits.length ? { room: hits[0].object.userData.roomId } : null;
}

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || camTween?.isActive()) return;
  const p = pick(e);
  if (state.mode === 'tower') setHoverLevel(p?.level ?? null);
  else setHoverRoom(p?.room ?? null);
  stageEl.classList.toggle('is-pointing', !!p);
});
canvas.addEventListener('pointerleave', (e) => {
  // touch pointers "leave" every time the finger lifts: only a mouse leaving should clear the preview
  if (e.pointerType !== 'mouse') return;
  if (state.mode === 'tower') setHoverLevel(null);
  else setHoverRoom(null);
  stageEl.classList.remove('is-pointing');
});
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; controls.autoRotate = false; });
canvas.addEventListener('pointerup', (e) => {
  // a tap, not a drag (fingers wobble more than a mouse)
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (e.pointerType === 'mouse' ? 6 : 12)) return;
  down = null;
  const p = pick(e);
  if (state.mode === 'tower') {
    if (!p) return setHoverLevel(null);
    // touch: the first tap previews a level, the second opens it
    if (e.pointerType !== 'mouse' && state.hoverLevel !== p.level) return setHoverLevel(p.level);
    enterLevel(p.level);
  } else if (p?.room) {
    if (e.pointerType !== 'mouse' && state.mode === 'level' && state.hoverRoom !== p.room) return setHoverRoom(p.room);
    enterRoom(p.room);
  }
});

// room labels are buttons too
labels.domElement.addEventListener('click', (e) => {
  const b = e.target.closest('.room-label');
  if (b) enterRoom(b.dataset.room);
});
labels.domElement.addEventListener('pointerover', (e) => {
  const b = e.target.closest('.room-label');
  if (b) setHoverRoom(b.dataset.room);
});

document.getElementById('back').addEventListener('click', back);
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (ui.drawerOpen()) ui.closeDrawer();
  else back();
});

// ---------------- UI ----------------
const ui = createUI(building, layouts, {
  hoverLevel: (n) => setHoverLevel(n),
  openLevel: (n) => enterLevel(n),
  openRoom: (id) => enterRoom(id),
  hoverRoom: (id) => setHoverRoom(id),
  currentLevel: () => state.level,
});
function render() {
  ui.render(state);
  if (narrow()) updateViewOffset();
}
for (const el of document.querySelectorAll('.brand, .enquire-btn, .stack, .sheet, .dock, .demo-note')) el.classList.add('ui-in');
render();
updateViewOffset();

// ---------------- loop ----------------
controls.autoRotateSpeed = 0.35;
const sheetEl = document.getElementById('sheet');
const stackEl = document.querySelector('.stack');
const v = new THREE.Vector3();
function cullLabels() {
  const it = state.level && interiors.get(state.level);
  if (!it) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const blocks = [sheetEl, stackEl]
    .filter((el) => !el.classList.contains('is-idle') && el.offsetParent !== null)
    .map((el) => el.getBoundingClientRect());
  for (const e of it.rooms.values()) {
    if (!e.label) continue;
    e.label.getWorldPosition(v).project(camera);
    const x = ((v.x + 1) / 2) * w;
    const y = ((1 - v.y) / 2) * h;
    const half = e.labelEl.offsetWidth / 2 + 4;
    const top = narrow() ? 185 : 0; // phones: the wordmark scrim and level strip own the top band
    const off = x - half < 0 || x + half > w || y - 10 < top || y + 10 > h ||
      blocks.some((r) => x + half > r.left && x - half < r.right && y + 10 > r.top && y - 10 < r.bottom);
    e.labelEl.classList.toggle('is-off', off);
  }
}
renderer.setAnimationLoop((t) => {
  stage.tick(t / 1000);
  controls.update();
  composer.render();
  labels.render(scene, camera);
  cullLabels();
});

// ---------------- intro: the camera comes in to the model, then the interface settles ----------------
const rest = towerView();
camera.position.copy(orbit(rest.target, rest.pos.distanceTo(rest.target) * 1.7, 34, 78));
controls.target.copy(rest.target.clone().add(new THREE.Vector3(0, 10, 0)));
camera.lookAt(controls.target);
setOrbitLimits('tower');
progress(1);
document.fonts.ready.then(() => {
  requestAnimationFrame(() => {
    updateViewOffset();
    document.getElementById('loader').classList.add('is-done');
    flyTo(rest, reduced ? 0.01 : 3.4).then(() => { if (state.mode === 'tower') controls.autoRotate = !reduced; });
    gsap.delayedCall(T(1.9), () => document.body.classList.add('is-ready'));
  });
});

// for quick checks from the console / headless capture
window.__demo = { state, enterLevel, enterRoom, enterTower, setHoverLevel, tower, interiors, camera };
