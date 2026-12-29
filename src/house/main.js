import '../style.css';
import './house.css';

import * as THREE from 'three';
import gsap from 'gsap';
import { createStage } from '../stage.js';
import { applyRoomLook } from '../interior.js';
import { X, Z, M, MAIN_Y, HEIGHTS } from './plan.js';
import { buildHouse, applyLook } from './build.js';
import { buildSite } from './site.js';
import { createUI } from './ui.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const T = (s) => (reduced ? 0.01 : s);
const loader = document.getElementById('loader');
const progress = (p) => { document.getElementById('loader-bar').style.width = `${Math.round(p * 100)}%`; };

let site;
let stage;
try {
  stage = createStage(document.getElementById('stage'), {
    samples: 4,
    scenery: (scene, host, small) => { site = buildSite(small); scene.add(site.root); },
  });
} catch (err) {
  loader.classList.add('is-error');
  loader.insertAdjacentHTML('beforeend', '<p class="sheet__text">This page needs WebGL. Try a current version of Chrome, Edge, Safari or Firefox.</p>');
  throw err;
}
const { renderer, composer, labels, scene, camera, controls, planLight, lights, sky, bloom } = stage;
renderer.localClippingEnabled = true;
sky.renderOrder = 4; // last of the solid things, so its shader only runs where sky shows
// nothing casts a moving shadow unless a level is opening
renderer.shadowMap.autoUpdate = false;
const refreshShadows = () => { renderer.shadowMap.needsUpdate = true; };
renderer.toneMappingExposure = 1.2;
scene.fog = new THREE.Fog(0x2f2940, 80, 420);
scene.environmentIntensity = 1.0;
lights.hemi.color.set(0xb3b6c6);
lights.hemi.groundColor.set(0x3a3228);
lights.hemi.intensity = 1.15;
lights.dusk.intensity = 2.3;
lights.moon.color.set(0xccd0dd);
lights.moon.intensity = 0.9;
lights.moon.position.set(60, 90, 120);
// a house needs a tighter shadow box than the tower
lights.dusk.color.set(0xffbc8c);
lights.dusk.position.set(-150, 78, 92);
Object.assign(lights.dusk.shadow.camera, { left: -34, right: 34, top: 30, bottom: -24, near: 110, far: 290 });
lights.dusk.shadow.camera.updateProjectionMatrix();
lights.dusk.shadow.normalBias = 0.03;
planLight.shadow.mapSize.set(2048, 2048);
Object.assign(planLight.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 10, far: 110 });
planLight.shadow.camera.updateProjectionMatrix();
bloom.strength = 0.38;
progress(0.35);

const house = buildHouse();
scene.add(house.group);
const byN = new Map(house.levels.map((l) => [l.n, l]));
const all = [...house.levels, house.roof];
const ground = { k: 0 };
const redraw = (l) => { applyLook(l); refreshShadows(); };
// compile both the solid and the fading shaders now, so opening a level does not stutter
for (const l of all) { l.look.fade = 0.5; redraw(l); }
renderer.compile(scene, camera);
for (const l of all) { l.look.fade = 1; redraw(l); }
progress(0.8);

// ---------------- state and camera ----------------
const state = { mode: 'house', level: null, room: null, hoverLevel: null, hoverRoom: null, touch, rear: false };
const narrow = () => window.innerWidth <= 760;

// on a phone an open level gets the strip between the level buttons (132 px) and the sheet (38vh) above the dock
const strip = (h) => ({ size: 0.62 * h - 67 - 132, mid: (0.62 * h - 67 + 132) / 2 });

function updateViewOffset() {
  const w = renderer.domElement.clientWidth;
  const h = renderer.domElement.clientHeight;
  if (w > 760) {
    const sheetW = document.getElementById('sheet').getBoundingClientRect().width + 40;
    const stackW = document.querySelector('.stack').offsetWidth + 40;
    const shift = state.mode === 'house' ? 0 : (sheetW - stackW) / 2;
    camera.setViewOffset(w, h, shift, 0, w, h);
  } else camera.setViewOffset(w, h, 0, state.mode === 'house' ? h * 0.02 : h / 2 - strip(h).mid, w, h);
}
window.addEventListener('resize', () => requestAnimationFrame(updateViewOffset));

const orbit = (target, r, elev, az) => {
  const [e, a] = [elev, az].map(THREE.MathUtils.degToRad);
  return new THREE.Vector3(target.x + Math.sin(a) * Math.cos(e) * r, target.y + Math.sin(e) * r, target.z + Math.cos(a) * Math.cos(e) * r);
};
// distance at which a floor area (metres) fits the free part of the screen
function fit(w, d, elev) {
  const v = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const cw = renderer.domElement.clientWidth;
  const ch = renderer.domElement.clientHeight;
  const freeW = narrow() ? cw * 0.94 : cw - document.getElementById('sheet').offsetWidth - document.querySelector('.stack').offsetWidth - 120;
  const freeH = narrow() ? Math.max(strip(ch).size, 160) : ch - 90;
  const tall = d * Math.sin(THREE.MathUtils.degToRad(elev)) + 1.5;
  return Math.max((w * ch) / (2 * v * freeW), (tall * ch) / (2 * v * freeH)) + d * (narrow() ? 0.1 : 0.25);
}
function houseView() {
  const target = new THREE.Vector3(0, state.rear ? 4 : 5, state.rear ? -1 : 1.5);
  const r = narrow() ? 92 : 44;
  return { target, pos: state.rear ? orbit(target, r, 7, 180 + 28) : orbit(target, r, 5.5, 27) };
}
function levelView(n) {
  const l = byN.get(n);
  const target = new THREE.Vector3(0, l.base, narrow() ? -1.2 : n === 2 ? 0 : 0.4);
  return { target, pos: orbit(target, fit(18.4, 21, 64), 64, 0.01) };
}
function roomView(l, r) {
  const target = new THREE.Vector3(r.center[0], l.base + 0.4, r.center[1]);
  const size = Math.max(r.span[0], r.span[1]);
  return { target, pos: orbit(target, THREE.MathUtils.clamp(size * 2.3 + 6, 13, 30) * (narrow() ? 1.35 : 1), 50, 14) };
}
function setOrbitLimits() {
  const inHouse = state.mode === 'house';
  controls.minDistance = inHouse ? 22 : 7;
  controls.maxDistance = inHouse ? (narrow() ? 100 : 58) : 110;
  controls.minPolarAngle = inHouse ? 0.2 : 0.02;
  controls.maxPolarAngle = Math.PI * (inHouse ? 0.485 : 0.42);
}
let camTween = null;
// Moves around the target rather than through the house.
function flyTo({ pos, target }, duration = 1.8) {
  camTween?.kill();
  controls.enabled = false;
  controls.autoRotate = false;
  const t0 = controls.target.clone();
  const a = new THREE.Spherical().setFromVector3(camera.position.clone().sub(t0));
  const b = new THREE.Spherical().setFromVector3(pos.clone().sub(target));
  while (b.theta - a.theta > Math.PI) b.theta -= Math.PI * 2;
  while (b.theta - a.theta < -Math.PI) b.theta += Math.PI * 2;
  const s = new THREE.Spherical();
  const k = { v: 0 };
  camTween = gsap.to(k, {
    v: 1, duration: T(duration), ease: 'power2.inOut',
    onUpdate: () => {
      const m = THREE.MathUtils.lerp;
      s.set(m(a.radius, b.radius, k.v), m(a.phi, b.phi, k.v), m(a.theta, b.theta, k.v));
      controls.target.lerpVectors(t0, target, k.v);
      camera.position.setFromSpherical(s).add(controls.target);
      camera.lookAt(controls.target);
    },
    onComplete: () => { controls.enabled = true; controls.update(); },
  });
  return camTween;
}

// ---------------- opening a level: what is above lifts off, the walls are cut, the ground draws down ----------------
function tweenLook(l, look, o = {}) {
  gsap.to(l.look, { ...look, duration: T(o.duration ?? 0.9), delay: T(o.delay ?? 0), ease: o.ease ?? 'expo.out', overwrite: 'auto', onUpdate: () => redraw(l) });
}
function stageLevels(openN) {
  for (const l of all) {
    const above = openN != null && l.n > openN;
    gsap.to(l.group.position, { y: l.base + (above ? 11 + (l.n - openN) * 2 : 0), duration: T(above ? 1.5 : 1.3), ease: 'power3.inOut', overwrite: 'auto', onUpdate: () => redraw(l) });
    if (above) tweenLook(l, { fade: 0, open: 0, hover: 0 }, { duration: 0.8, delay: 0.5, ease: 'power2.in' });
    else tweenLook(l, { fade: 1, calm: openN == null ? 0 : 1, open: l.n === openN ? 1 : 0, hover: 0 }, { duration: 1.1, delay: openN == null ? 0.3 : 0.45, ease: 'power2.inOut' });
  }
  gsap.to(ground, { k: openN === 1 ? 1 : 0, duration: T(1.2), delay: T(openN === 1 ? 0.3 : 0), ease: 'power2.inOut', overwrite: 'auto', onUpdate: () => { site.lower(ground.k); refreshShadows(); } });
}

function showLabels(l) {
  for (const o of house.levels) for (const el of o.labelEls) el.hidden = o !== l;
  labels.domElement.classList.remove('is-on');
  if (l) gsap.delayedCall(T(1.5), () => { if (state.level === l.n) labels.domElement.classList.add('is-on'); });
}
function clearRooms(l) {
  for (const e of l.rooms.values()) { e.hover = e.selected = e.dim = 0; applyRoomLook(e); }
}

function enterHouse() {
  const prev = byN.get(state.level);
  Object.assign(state, { mode: 'house', level: null, room: null, hoverRoom: null });
  if (prev) clearRooms(prev);
  showLabels(null);
  labels.domElement.classList.remove('is-room');
  gsap.to(planLight, { intensity: 0, duration: T(0.6), overwrite: 'auto' });
  stageLevels(null);
  setOrbitLimits();
  flyTo(houseView(), 1.9).then(() => { if (state.mode === 'house') controls.autoRotate = !reduced; });
  render();
}
function enterLevel(n) {
  const l = byN.get(n);
  const same = state.level === n;
  if (state.level) clearRooms(byN.get(state.level));
  Object.assign(state, { mode: 'level', level: n, room: null, hoverLevel: null, hoverRoom: null });
  labels.domElement.classList.remove('is-room');
  if (!same) {
    showLabels(l);
    stageLevels(n);
    planLight.target.position.set(0, l.base, 0);
    planLight.position.set(-16, l.base + 56, 22);
    refreshShadows();
    gsap.to(planLight, { intensity: 1.9, duration: T(1.2), delay: T(0.6), ease: 'power2.out', overwrite: 'auto' });
  }
  setOrbitLimits();
  flyTo(levelView(n), same ? 1.2 : 2.0);
  render();
}
function enterRoom(id) {
  const l = byN.get(state.level);
  const entry = l?.rooms.get(id);
  if (!entry) return;
  Object.assign(state, { mode: 'room', room: id });
  for (const e of l.rooms.values()) { e.hover = 0; e.selected = e === entry ? 1 : 0; e.dim = e === entry ? 0 : 1; applyRoomLook(e); }
  labels.domElement.classList.add('is-room');
  flyTo(roomView(l, entry.room), 1.4);
  render();
}
function back() {
  if (state.mode === 'room') enterLevel(state.level);
  else if (state.mode === 'level') enterHouse();
}
function turn() {
  state.rear = !state.rear;
  flyTo(houseView(), 2.4).then(() => { if (state.mode === 'house') controls.autoRotate = !reduced; });
  render();
}

// ---------------- hover and picking ----------------
function setHoverLevel(n) {
  if (state.mode !== 'house') n = null;
  if (state.hoverLevel === n) return;
  const old = byN.get(state.hoverLevel);
  if (old) tweenLook(old, { hover: 0 }, { duration: 0.5 });
  state.hoverLevel = n;
  if (n) tweenLook(byN.get(n), { hover: 1 }, { duration: 0.45 });
  render();
}
function setHoverRoom(id) {
  if (state.hoverRoom === id) return;
  state.hoverRoom = id;
  const l = byN.get(state.level);
  if (l) for (const e of l.rooms.values()) {
    const to = e.room.id === id ? 1 : 0;
    if (e.hover !== to) gsap.to(e, { hover: to, duration: T(0.3), ease: 'expo.out', overwrite: 'auto', onUpdate: () => applyRoomLook(e) });
  }
  render();
}

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const canvas = renderer.domElement;
const stageEl = document.getElementById('stage');
function pick(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (state.mode === 'house') {
    // the lawn is in the way of the lower floor from the street side
    const [hit] = ray.intersectObjects([...house.levels.map((l) => l.hit), site.lawn], false);
    return hit?.object.userData.level ? { level: hit.object.userData.level } : null;
  }
  const [hit] = ray.intersectObjects(byN.get(state.level).hits, false);
  return hit ? { room: hit.object.userData.roomId } : null;
}
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || camTween?.isActive()) return;
  const p = pick(e);
  if (state.mode === 'house') setHoverLevel(p?.level ?? null);
  else setHoverRoom(p?.room ?? null);
  stageEl.classList.toggle('is-pointing', !!p);
});
canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType !== 'mouse') return; // a lifted finger also "leaves"
  if (state.mode === 'house') setHoverLevel(null);
  else setHoverRoom(null);
  stageEl.classList.remove('is-pointing');
});
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; controls.autoRotate = false; });
canvas.addEventListener('pointerup', (e) => {
  const mouse = e.pointerType === 'mouse';
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (mouse ? 6 : 12)) return;
  down = null;
  const p = pick(e);
  if (state.mode === 'house') {
    if (!p) return setHoverLevel(null);
    if (!mouse && state.hoverLevel !== p.level) return setHoverLevel(p.level); // first tap previews
    enterLevel(p.level);
  } else if (p) {
    if (!mouse && state.mode === 'level' && state.hoverRoom !== p.room) return setHoverRoom(p.room);
    enterRoom(p.room);
  }
});
labels.domElement.addEventListener('click', (e) => { const b = e.target.closest('.room-label'); if (b) enterRoom(b.dataset.room); });
labels.domElement.addEventListener('pointerover', (e) => { const b = e.target.closest('.room-label'); if (b) setHoverRoom(b.dataset.room); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });

// ---------------- UI and loop ----------------
const ui = createUI(house.levels.map((l) => ({ ...l, rooms: l.rooms ? [...l.rooms.values()].map((e) => e.room) : [] })), {
  hoverLevel: setHoverLevel, openLevel: enterLevel, openRoom: enterRoom, hoverRoom: setHoverRoom, back, turn,
});
function render() {
  ui.render(state);
  updateViewOffset();
}
showLabels(null);
for (const el of document.querySelectorAll('.brand, .stack, .sheet, .dock, .demo-note')) el.classList.add('ui-in');
render();
controls.autoRotateSpeed = 0.3;

const v = new THREE.Vector3();
const blockers = [document.getElementById('sheet'), document.querySelector('.stack'), document.querySelector('.brand')];
function cullLabels() {
  const l = byN.get(state.level);
  if (!l) return;
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  const rects = blockers.filter((el) => !el.classList.contains('is-idle')).map((el) => el.getBoundingClientRect());
  for (const e of l.rooms.values()) {
    e.label.getWorldPosition(v).project(camera);
    const x = ((v.x + 1) / 2) * w;
    const y = ((1 - v.y) / 2) * h;
    const half = e.labelEl.offsetWidth / 2 + 4;
    const off = x - half < 0 || x + half > w || y < 10 || y > h - 10 || rects.some((r) => x + half > r.left && x - half < r.right && y + 10 > r.top && y - 10 < r.bottom);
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

// ---------------- intro ----------------
const rest = houseView();
camera.position.copy(orbit(rest.target, rest.pos.distanceTo(rest.target) * 1.5, 26, 74));
controls.target.copy(rest.target);
camera.lookAt(controls.target);
setOrbitLimits();
progress(1);
document.fonts.ready.then(() => requestAnimationFrame(() => {
  updateViewOffset();
  loader.classList.add('is-done');
  flyTo(rest, reduced ? 0.01 : 3.2).then(() => { if (state.mode === 'house') controls.autoRotate = !reduced; });
  gsap.delayedCall(T(1.7), () => document.body.classList.add('is-ready'));
}));

// for checks from the console / headless capture
window.__demo = { state, enterLevel, enterRoom, enterHouse, setHoverLevel, turn, house, site, stage, THREE, plan: { X, Z, M, MAIN_Y, HEIGHTS } };
