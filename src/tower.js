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

// ---- lit rooms behind the glass ----
// "Interior mapping": the facade stays a flat box, but each pixel of glass casts the view ray into a
// virtual grid of rooms and shades whichever ceiling, floor or wall it hits. You see furnished, lit
// rooms with real parallax as the camera moves, for the cost of one material. Each room gets its own
// light colour, brightness, curtains and furniture from a hash of its grid cell; some are dark.
// Keep pow() bases non-negative and smoothstep() edges ascending: GLSL leaves the rest undefined, Apple GPUs
// can return NaN for it, and the bloom pass spreads a single NaN pixel over the whole picture.
const ROOM_GLSL = /* glsl */ `
  uniform vec3 uBoxMin; uniform vec3 uRoom; uniform float uSeed; uniform float uHover; uniform float uOpen; uniform float uLobby;
  varying vec3 vRoomPos; varying vec3 vRoomCam; varying vec3 vRoomN;
  float rh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719)) + uSeed) * 43758.5453); }
  vec3 roomLight(vec3 pos, vec3 cam) {
    vec3 d = normalize(pos - cam);
    vec3 q = pos - uBoxMin + d * 0.002;
    vec3 id = floor(q / uRoom);
    vec3 lo = id * uRoom;
    vec3 t1 = (lo - q) / d, t2 = (lo + uRoom - q) / d;
    vec3 tf = max(t1, t2);
    float t = min(tf.x, min(tf.y, tf.z));
    vec3 uvw = (q + d * t - lo) / uRoom;

    float h1 = rh(id), h2 = rh(id + 7.3), h3 = rh(id + 13.1), h4 = rh(id + 21.7);
    float lit = max(step(h1, 0.62), max(uLobby, uHover));
    vec3 warm = mix(vec3(1.0, 0.66, 0.38), vec3(1.0, 0.82, 0.62), h2);
    float level = mix(0.3, 0.62, h3) * (1.0 + uHover * 0.5) * (uLobby > 0.5 ? 1.2 : 1.0);

    vec3 c;
    if (t == tf.y) {
      if (d.y > 0.0) {
        // ceiling: cove glow at the edges, a grid of downlights
        float edge = min(min(uvw.x, 1.0 - uvw.x), min(uvw.z, 1.0 - uvw.z));
        vec2 g = fract(uvw.xz * vec2(2.0, 2.0)) - 0.5;
        float spot = 1.0 - smoothstep(0.0, 0.09, length(g));
        c = vec3(0.3, 0.25, 0.21) + warm * ((1.0 - smoothstep(0.0, 0.1, edge)) * 1.1 + spot * 3.0);
      } else {
        // floor: warm timber or stone, pooled light, a rug in the middle
        vec3 fl = mix(vec3(0.32, 0.2, 0.12), vec3(0.55, 0.5, 0.44), step(0.6, h4));
        vec2 r = abs(uvw.xz - 0.5);
        float rug = step(r.x, 0.28) * step(r.y, 0.22);
        fl = mix(fl, vec3(0.62, 0.56, 0.48), rug * 0.7);
        c = fl * (0.6 + 0.6 * (1.0 - length(uvw.xz - 0.5)));
      }
    } else {
      // walls: the horizontal coordinate along whichever wall we hit
      float u = (t == tf.x) ? uvw.z : uvw.x;
      float v = uvw.y;
      vec3 wall = mix(vec3(0.78, 0.68, 0.56), vec3(0.42, 0.33, 0.26), step(0.75, h2));
      float wu = (fract(u * 2.0) - 0.5) * 3.2;
      float wash = exp(-wu * wu) * smoothstep(0.25, 0.95, v);
      c = wall * (0.45 + 0.9 * wash + 0.8 * smoothstep(0.88, 1.0, v));
      // artwork
      vec2 a = abs(vec2(u - (0.3 + 0.4 * h3), v - 0.58));
      if (a.x < 0.12 && a.y < 0.12) c = mix(vec3(0.18, 0.2, 0.26), vec3(0.6, 0.45, 0.3), h4) * 0.9;
      // furniture along the wall: a low sofa or sideboard, a floor lamp, a plant
      float s0 = 0.15 + 0.3 * h4, s1 = s0 + 0.35 + 0.2 * h1;
      if (v < 0.3 && u > s0 && u < s1) c = mix(vec3(0.16, 0.12, 0.1), vec3(0.52, 0.46, 0.4), step(0.5, h3)) * (v > 0.24 ? 1.3 : 0.8);
      float lx = s1 + 0.08;
      if (abs(u - lx) < 0.006 && v < 0.55) c = vec3(0.1);
      if (length(vec2((u - lx) * 2.2, v - 0.58)) < 0.05) c = warm * 4.0;
      if (h2 > 0.5 && length(vec2((u - 0.08) * 1.6, (v - 0.3) * 0.9)) < 0.1) c = vec3(0.06, 0.1, 0.05);
      c *= 1.0 - 0.35 * smoothstep(0.0, 1.0, t / max(uRoom.x, uRoom.z));
    }
    c *= warm * level;

    // sheer curtains drawn partly across the glass, glowing from the room light
    vec3 fp = pos - uBoxMin;
    float along = fract(abs(vRoomN.x) > 0.5 ? fp.z / uRoom.z : fp.x / uRoom.x);
    float drawn = (1.0 - uLobby) * step(0.35, h4) * (0.18 + 0.3 * h1);
    float curtain = 1.0 - smoothstep(drawn - 0.02, drawn, along) + smoothstep(1.0 - drawn, 1.0 - drawn + 0.02, along);
    c = mix(c, warm * level * vec3(0.95, 0.85, 0.72), clamp(curtain, 0.0, 1.0) * 0.8);

    vec3 dark = vec3(0.006, 0.008, 0.014) + vec3(0.05, 0.07, 0.12) * step(0.93, h2) * smoothstep(0.0, 0.5, uvw.y);
    return mix(dark, c, lit) * (1.0 - uOpen);
  }
`;

function facadeMaterial(level, box) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: PALETTE.glass, roughness: 0.04, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6,
  });
  const u = {
    uBoxMin: { value: box.min }, uRoom: { value: box.room }, uSeed: { value: level.n * 1.37 },
    uHover: { value: 0 }, uOpen: { value: 0 }, uLobby: { value: level.n === 1 ? 1 : 0 },
  };
  mat.userData.u = u;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos; varying vec3 vRoomCam; varying vec3 vRoomN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRoomPos = position; vRoomN = normal; vRoomCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + ROOM_GLSL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomLight(vRoomPos, vRoomCam);');
  };
  return mat;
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
  // a warm LED line along the underside of each floor edge
  const ledMat = tracked(level, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.42).multiplyScalar(1.15) }));
  const led = addMesh(level, new THREE.BoxGeometry(W + 0.66, 0.035, D + 0.66), ledMat, { cast: false, receive: false });
  led.position.y = n > 1 ? -0.41 : 0.02;

  // night glass with lit rooms behind it (see facadeMaterial); rooms are about 5.5 m wide
  const box = {
    min: new THREE.Vector3(-ew / 2, 0, -ed / 2),
    room: new THREE.Vector3(ew / Math.max(1, Math.round(ew / 5.5)), inner, ed / Math.max(1, Math.round(ed / 5))),
  };
  const glassMat = tracked(level, facadeMaterial(level, box));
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
      color: 0x2b5c62, roughness: 0.05, metalness: 0.1, emissive: 0x1a4a50, emissiveIntensity: 0.3, envMapIntensity: 1.5,
    }));
    const p = addMesh(level, new THREE.BoxGeometry(2.6, 0.08, 11), pool, { cast: false });
    p.position.set(8.6, SLAB_T + 0.06, -0.5);
  }

  if (isLobby) {
    const canopyMat = tracked(level, new THREE.MeshStandardMaterial({ color: PALETTE.bronze, roughness: 0.38, metalness: 0.75 }));
    const canopy = addMesh(level, new THREE.BoxGeometry(9, 0.3, 3.4), canopyMat);
    canopy.position.set(0, 3.9, 9.1);
    const soffit = addMesh(level, new THREE.BoxGeometry(8.4, 0.02, 2.9), tracked(level, new THREE.MeshBasicMaterial({
      color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(1.6),
    })), { cast: false, receive: false });
    soffit.position.set(0, 3.74, 9.1);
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
  // a warm line of light along the top of the crown, the tower's signature at night
  const crownLed = tracked(roof, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(2.6), toneMapped: false }));
  for (const [x, z, w, d] of [[-3, -7.75, 16.7, 0.34], [-3, 7.75, 16.7, 0.34], [-11.15, 0, 0.34, 15.9], [5.15, 0, 0.34, 15.9]]) {
    const c = addMesh(roof, new THREE.BoxGeometry(w, 0.06, d), crownLed, { cast: false, receive: false });
    c.position.set(x, 2.12, z);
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
    if (m === level.glassMat) base *= 1 - open * 0.45;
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
  if (level.glassMat?.userData.u) {
    // hovered: every room on the floor lights up; opened: the rooms give way to the real plan
    level.glassMat.userData.u.uHover.value = hover;
    level.glassMat.userData.u.uOpen.value = open;
  }
  if (level.halo) {
    level.haloMat.opacity = hover * fade;
    level.halo.visible = hover * fade > 0.01;
  }
  level.group.visible = fade > 0.01;
}
