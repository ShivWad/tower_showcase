// The tower as a presentation model: one group per level (slab, smoked glass, plaster fins, a warm
// interior glow and an invisible hit volume), plus the roof crown. Every level owns its materials so
// it can be lifted away and faded independently.
import * as THREE from 'three';
import { PALETTE } from './stage.js';

export const GROUND = 0.12;
const LOBBY_H = 5.2;
const STOREY_H = 3.4;
const SLAB_T = 0.36;
const W = 22;
const D = 15;

export const levelBase = (n) => (n === 1 ? GROUND : GROUND + LOBBY_H + (n - 2) * STOREY_H);
export const levelHeight = (n) => (n === 1 ? LOBBY_H : STOREY_H);
export const SLAB_TOP = SLAB_T;

// ---- lit interiors seen through the glass ----
// One painted canvas: warm walls with pools of ceiling light and dark furniture silhouettes. It is drawn on
// the inside of a box (BackSide), so through the glass you see the far walls of each floor with real parallax.
let interiorTex = null;
function interiorTexture() {
  if (interiorTex) return interiorTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  const wall = g.createLinearGradient(0, 0, 0, 256);
  wall.addColorStop(0, '#fff6e2');
  wall.addColorStop(0.08, '#ffd9a0');
  wall.addColorStop(0.3, '#d98f4f');
  wall.addColorStop(0.7, '#7a4526');
  wall.addColorStop(1, '#3a2213');
  g.fillStyle = wall;
  g.fillRect(0, 0, 1024, 256);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // pools of light thrown down the walls from ceiling downlights
  for (let x = 40; x < 1024; x += 96 + rnd() * 40) {
    const pool = g.createRadialGradient(x, 0, 2, x, 30, 120);
    pool.addColorStop(0, 'rgba(255,250,235,0.95)');
    pool.addColorStop(0.4, 'rgba(255,226,180,0.45)');
    pool.addColorStop(1, 'rgba(255,210,150,0)');
    g.fillStyle = pool;
    g.fillRect(x - 130, 0, 260, 200);
  }
  // partitions and joinery
  g.fillStyle = 'rgba(120,70,35,0.28)';
  for (let x = 0; x < 1024; x += 180 + rnd() * 140) g.fillRect(x, 20, 6 + rnd() * 10, 236);
  // furniture silhouettes along the floor line: sofas, tables, lamps, plants
  for (let x = 10; x < 1000; x += 60 + rnd() * 90) {
    const kind = rnd();
    g.fillStyle = `rgba(${60 + rnd() * 30},${38 + rnd() * 20},${24 + rnd() * 14},0.85)`;
    if (kind < 0.4) {
      const w = 60 + rnd() * 70;
      g.beginPath(); g.roundRect(x, 200, w, 40, 8); g.fill();
      g.beginPath(); g.roundRect(x, 186, w, 22, 6); g.fill();
    } else if (kind < 0.7) {
      g.fillRect(x, 206, 50 + rnd() * 40, 6);
      g.fillRect(x + 6, 212, 4, 30); g.fillRect(x + 40, 212, 4, 30);
    } else if (kind < 0.85) {
      g.fillRect(x + 10, 150, 3, 92);
      g.fillStyle = 'rgba(255,236,200,0.9)';
      g.beginPath(); g.ellipse(x + 11, 148, 12, 8, 0, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = 'rgba(52,70,40,0.85)';
      g.beginPath(); g.ellipse(x + 14, 196, 18, 26, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(70,44,28,0.9)';
      g.fillRect(x + 6, 214, 16, 28);
    }
  }
  interiorTex = new THREE.CanvasTexture(c);
  interiorTex.colorSpace = THREE.SRGBColorSpace;
  interiorTex.wrapS = THREE.RepeatWrapping;
  interiorTex.anisotropy = 4;
  return interiorTex;
}

// Track every material with the opacity it should return to, so a level can fade as one object.
function tracked(level, mat) {
  mat.userData.base = mat.opacity;
  mat.userData.baseTransparent = mat.transparent;
  level.mats.push(mat);
  return mat;
}

function addMesh(level, geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  level.group.add(m);
  return m;
}

// vertical plaster fins every ~2.2 m around a rectangle [x0, z0, x1, z1]
function finPositions([x0, z0, x1, z1], spacing = 2.2) {
  const pts = [];
  const nx = Math.round((x1 - x0) / spacing);
  const nz = Math.round((z1 - z0) / spacing);
  for (let i = 0; i <= nx; i++) {
    const x = x0 + ((x1 - x0) * i) / nx;
    pts.push([x, z0 - 0.12, 0], [x, z1 + 0.12, 0]);
  }
  for (let i = 1; i < nz; i++) {
    const z = z0 + ((z1 - z0) * i) / nz;
    pts.push([x0 - 0.12, z, 1], [x1 + 0.12, z, 1]);
  }
  return pts;
}

function buildLevel(n, info) {
  const h = levelHeight(n);
  const level = { n, info, group: new THREE.Group(), mats: [], base: levelBase(n), height: h };
  level.group.position.y = level.base;
  const isPH = info.type === 'PH';
  const isLobby = n === 1;
  const enclosed = isPH ? [-11, -7.5, 5, 7.5] : [-11, -7.5, 11, 7.5];
  const ew = enclosed[2] - enclosed[0];
  const ed = enclosed[3] - enclosed[1];
  const ex = (enclosed[0] + enclosed[2]) / 2;
  const inner = h - SLAB_T;

  // slab (the floor of this level)
  // copper-bronze floor nosing that catches the low sun; its emissive brass lights up on hover / open
  const slabMat = tracked(level, new THREE.MeshStandardMaterial({
    color: PALETTE.bronze, roughness: 0.32, metalness: 0.65, emissive: PALETTE.brass, emissiveIntensity: 0,
  }));
  level.slabMat = slabMat;
  const slab = addMesh(level, new THREE.BoxGeometry(W + 0.6, SLAB_T, D + 0.6), slabMat);
  slab.position.y = SLAB_T / 2;
  // the nosing band hangs below the slab as a deeper bronze fascia
  if (n > 1) {
    const fascia = addMesh(level, new THREE.BoxGeometry(W + 0.62, 0.42, D + 0.62), slabMat);
    fascia.position.y = -0.21;
  }

  // the lit interior: inside faces of a box, painted walls, bright ceiling, warm floor.
  // Each floor is a little brighter or dimmer and its wall pattern is offset, so no two read the same.
  const tex = interiorTexture().clone();
  tex.needsUpdate = true;
  tex.offset.x = ((n * 0.37) % 1);
  tex.repeat.x = 1.6;
  const bright = isLobby ? 1 : 0.62 + ((n * 37) % 7) / 24;
  const wallTone = new THREE.Color(1, 1, 1).multiplyScalar(bright);
  const glowMat = tracked(level, new THREE.MeshBasicMaterial({
    map: tex, color: wallTone, side: THREE.BackSide, transparent: true, opacity: 0.96, depthWrite: false,
  }));
  const ceilMat = tracked(level, new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xfff0d8).multiplyScalar(bright), side: THREE.BackSide, transparent: true, opacity: 0.96, depthWrite: false,
  }));
  const floorMat = tracked(level, new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xb07a4c).multiplyScalar(bright), side: THREE.BackSide, transparent: true, opacity: 0.96, depthWrite: false,
  }));
  glowMat.userData.rest = 0.96;
  level.interiorMats = [glowMat, ceilMat, floorMat];
  level.brightness = bright;
  const glow = addMesh(
    level,
    new THREE.BoxGeometry(ew - 0.5, inner - 0.05, ed - 0.5),
    [glowMat, glowMat, ceilMat, floorMat, glowMat, glowMat],
    { cast: false, receive: false },
  );
  glow.position.set(ex, SLAB_T + inner / 2, 0);
  glow.renderOrder = 1;

  // smoked glass skin
  const glassMat = tracked(level, new THREE.MeshPhysicalMaterial({
    color: PALETTE.glass, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.4,
    clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.6, depthWrite: false,
  }));
  // geometry sits on its base so the skin can be cut down to sill height like a sectional model
  // four sides only (box face groups: +x, -x, +y, -y, +z, -z): a lid would grey out the plan once the skin is cut
  const noFace = new THREE.MeshBasicMaterial({ visible: false });
  const glassFaces = [glassMat, glassMat, noFace, noFace, glassMat, glassMat];
  const glass = addMesh(level, new THREE.BoxGeometry(ew, inner, ed).translate(0, inner / 2, 0), glassFaces, { cast: false, receive: false });
  glass.position.set(ex, SLAB_T, 0);
  glass.renderOrder = 2;
  level.glass = glass;
  level.cut = 1.35 / inner;

  // plaster fins (instanced)
  const finMat = tracked(level, new THREE.MeshStandardMaterial({ color: PALETTE.bronze, roughness: 0.38, metalness: 0.75 }));
  const pts = finPositions(enclosed, 2.75);
  const finGeo = new THREE.BoxGeometry(0.05, inner, 0.16).translate(0, inner / 2, 0);
  const fins = new THREE.InstancedMesh(finGeo, finMat, pts.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  pts.forEach(([x, z, rot], i) => {
    q.setFromAxisAngle(yAxis, rot ? Math.PI / 2 : 0);
    m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1));
    fins.setMatrixAt(i, m4);
  });
  fins.castShadow = true;
  fins.receiveShadow = true;
  fins.position.y = SLAB_T;
  level.group.add(fins);
  level.fins = fins;

  // LED halo: a thin frame of light around the floor plate, at floor and ceiling, shown on hover.
  // Its colour is brighter than white, so the bloom pass turns it into a glow.
  const haloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1, 0.9, 0.72).multiplyScalar(3.2), toneMapped: false, transparent: true, opacity: 0, depthWrite: false,
  });
  const halo = new THREE.Group();
  const [hx0, hz0, hx1, hz1] = [enclosed[0] - 0.36, enclosed[1] - 0.36, enclosed[2] + 0.36, enclosed[3] + 0.36];
  const t = 0.07;
  for (const y of [SLAB_T + 0.04, h - 0.04]) {
    for (const [x, z, w, d] of [
      [(hx0 + hx1) / 2, hz0, hx1 - hx0, t], [(hx0 + hx1) / 2, hz1, hx1 - hx0, t],
      [hx0, (hz0 + hz1) / 2, t, hz1 - hz0], [hx1, (hz0 + hz1) / 2, t, hz1 - hz0],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), haloMat);
      bar.position.set(x, y, z);
      halo.add(bar);
    }
  }
  for (const [x, z] of [[hx0, hz0], [hx1, hz0], [hx0, hz1], [hx1, hz1]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(t, h - SLAB_T, t), haloMat);
    post.position.set(x, (h + SLAB_T) / 2, z);
    halo.add(post);
  }
  halo.visible = false;
  halo.renderOrder = 3;
  level.group.add(halo);
  level.halo = halo;
  level.haloMat = haloMat;

  if (isPH) {
    // low glass balustrade around the terrace
    const balMat = tracked(level, new THREE.MeshPhysicalMaterial({
      color: 0x9aa3a6, roughness: 0.1, transparent: true, opacity: 0.35, depthWrite: false,
    }));
    const railMat = tracked(level, new THREE.MeshStandardMaterial({ color: PALETTE.brass, roughness: 0.35, metalness: 0.85 }));
    const bh = 1.1;
    for (const [x, z, w, d] of [[8, -7.6, 6.2, 0.06], [8, 7.6, 6.2, 0.06], [11.1, 0, 0.06, 15.2]]) {
      const b = addMesh(level, new THREE.BoxGeometry(w, bh, d), balMat, { cast: false, receive: false });
      b.position.set(x, SLAB_T + bh / 2, z);
      b.renderOrder = 2;
      const r = addMesh(level, new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04), railMat);
      r.position.set(x, SLAB_T + bh, z);
    }
  }

  if (isPH) {
    const deck = tracked(level, new THREE.MeshStandardMaterial({ color: 0x8a6a4c, roughness: 0.7 }));
    const d = addMesh(level, new THREE.BoxGeometry(6, 0.02, 15), deck, { cast: false });
    d.position.set(8, SLAB_T + 0.01, 0);
    const pool = tracked(level, new THREE.MeshStandardMaterial({
      color: 0x356f73, roughness: 0.05, metalness: 0.1, emissive: 0x1d5458, emissiveIntensity: 0.45, envMapIntensity: 1.5,
    }));
    const p = addMesh(level, new THREE.BoxGeometry(2.6, 0.08, 11), pool, { cast: false });
    p.position.set(8.6, SLAB_T + 0.06, -0.5);
  }

  if (isLobby) {
    const canopyMat = tracked(level, new THREE.MeshStandardMaterial({ color: PALETTE.bronze, roughness: 0.38, metalness: 0.75 }));
    const canopy = addMesh(level, new THREE.BoxGeometry(9, 0.3, 3.4), canopyMat);
    canopy.position.set(0, 3.9, 9.1);
  }

  // invisible hit volume for hover and click
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.6, h, D + 0.6),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.y = h / 2;
  hit.userData.level = level;
  level.group.add(hit);
  level.hit = hit;
  level.glowMat = glowMat;
  level.glassMat = glassMat;
  level.finMat = finMat;
  return level;
}

function buildRoof(topLevel) {
  const roof = { n: 13, group: new THREE.Group(), mats: [], base: topLevel.base + topLevel.height };
  roof.group.position.y = roof.base;
  const mat = tracked(roof, new THREE.MeshStandardMaterial({ color: PALETTE.stone, roughness: 0.6 }));
  const slab = addMesh(roof, new THREE.BoxGeometry(16.6, 0.5, 15.6), mat);
  slab.position.set(-3, 0.25, 0);
  // crown: a thin plaster frame that extends the fins above the roof line
  const crownMat = tracked(roof, new THREE.MeshStandardMaterial({ color: PALETTE.bronze, roughness: 0.38, metalness: 0.75 }));
  for (const [x, z, w, d] of [[-3, -7.75, 16.6, 0.3], [-3, 7.75, 16.6, 0.3], [-11.15, 0, 0.3, 15.8], [5.15, 0, 0.3, 15.8]]) {
    const c = addMesh(roof, new THREE.BoxGeometry(w, 1.6, d), crownMat);
    c.position.set(x, 1.3, z);
  }
  const plant = addMesh(roof, new THREE.BoxGeometry(6, 1.4, 4.5), crownMat);
  plant.position.set(-3.5, 1.2, -3.2);
  // pergola over the terrace's street end
  const brass = tracked(roof, new THREE.MeshStandardMaterial({ color: PALETTE.brass, roughness: 0.35, metalness: 0.85 }));
  for (let i = 0; i < 7; i++) {
    const b = addMesh(roof, new THREE.BoxGeometry(6, 0.12, 0.12), brass);
    b.position.set(8.1, 0.06, 1.5 + i * 0.95);
  }
  return roof;
}

export function buildTower(building) {
  const group = new THREE.Group();
  const levels = building.levels
    .slice()
    .sort((a, b) => a.n - b.n)
    .map((info) => buildLevel(info.n, info));
  for (const l of levels) group.add(l.group);
  const roof = buildRoof(levels[levels.length - 1]);
  group.add(roof.group);
  const height = roof.base + 2;
  return { group, levels, roof, height };
}

// A level's look is three numbers, tweened from main.js:
//   fade  1 = as built, 0 = gone (lifted away)
//   open  1 = cut open for the plan view (glass and glow dissolve, fins thin out)
//   hover 1 = lit (interior glow up)
export function applyLook(level) {
  const { fade = 1, open = 0, hover = 0 } = level.look || {};
  for (const m of level.mats) {
    let base = m.userData.base;
    if (level.interiorMats?.includes(m)) base = m.userData.base * (1 - open);
    else if (m === level.glassMat) base *= (1 - hover * 0.75) * (1 - open * 0.35);
    m.opacity = base * fade;
    const wantTransparent = m.userData.baseTransparent || m.opacity < 0.999;
    if (m.transparent !== wantTransparent) {
      m.transparent = wantTransparent;
      m.depthWrite = !wantTransparent;
      m.needsUpdate = true;
    }
  }
  // opened: the skin and fins are cut down to sill height, as on a sectional model
  if (level.glass) {
    const s = 1 - open * (1 - level.cut);
    level.glass.scale.y = s;
    level.fins.scale.y = s;
  }
  if (level.slabMat) level.slabMat.emissiveIntensity = Math.max(hover * 0.6, open * 0.3);
  if (level.interiorMats) {
    // hovered floors brighten: lights up full
    const k = level.brightness + (1.3 - level.brightness) * hover;
    level.interiorMats[0].color.setScalar(k);
  }
  if (level.halo) {
    level.haloMat.opacity = hover * fade;
    level.halo.visible = hover * fade > 0.01;
  }
  level.group.visible = fade > 0.01;
}
