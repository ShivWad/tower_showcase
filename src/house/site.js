// The ground the house sits in. The plans show a walk-out: windows and French doors at the rear of the
// lower floor, solid foundation at the street. So the lawn is level with the main floor in front and
// falls to the lower floor behind. Planting and paving are set dressing, not from the plans.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, X, Z, FOOTPRINT, MAIN_Y } from './plan.js';
import { tex, rnd } from './materials.js';
import { lightPool } from '../stage.js';

const FRONT = MAIN_Y - 0.24;
const REAR = -0.1;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const wave = (x, y) => Math.sin(x * 0.0021 + 1.3) * Math.cos(y * 0.0017 - 0.4) + 0.5 * Math.sin(x * 0.0047 - y * 0.0039);

// ground height at a plan point
export function grade(x, y) {
  let h = REAR + (FRONT - REAR) * smooth(470, 770, y);
  const away = Math.hypot(Math.max(0, Math.abs(x - 515) - 700), Math.max(0, Math.abs(y - 600) - 900));
  h += wave(x, y) * 1.6 * smooth(0, 2600, away);
  h -= 1.3 * smooth(1500, 3200, y);
  return h;
}

function gridLines(lo, hi, fixed, near) {
  const out = new Set(fixed);
  let v = near[0];
  while (v <= near[1]) { out.add(v); v += 32; }
  for (let s = 40, a = near[1]; a < hi; s *= 1.22) { a += s; out.add(Math.min(a, hi)); }
  for (let s = 40, a = near[0]; a > lo; s *= 1.22) { a -= s; out.add(Math.max(a, lo)); }
  const all = [...out].sort((p, q) => p - q);
  return all.filter((p, i) => fixed.includes(p) || !fixed.some((f) => Math.abs(f - p) < 9) || i === 0);
}

const inside = (x, y) => FOOTPRINT.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);

function terrain() {
  const xs = gridLines(-24000, 25000, [...new Set(FOOTPRINT.flatMap((r) => [r[0], r[2]]))], [-700, 1750]);
  const ys = gridLines(-24000, 25000, [...new Set(FOOTPRINT.flatMap((r) => [r[1], r[3]]))], [-900, 2300]);
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const c = new THREE.Color();
  for (const y of ys) for (const x of xs) {
    pos.push(X(x), grade(x, y), Z(y));
    uv.push(X(x), Z(y));
    const v = 0.82 + 0.16 * Math.sin(x * 0.011 + Math.sin(y * 0.007) * 2) * Math.cos(y * 0.009) + (rnd() - 0.5) * 0.08;
    c.setRGB(v * 1.02, v, v * 0.9);
    col.push(c.r, c.g, c.b);
  }
  const n = xs.length;
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    if (inside((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) continue;
    const a = j * n + i;
    idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex('grass'), vertexColors: true, roughness: 1 }));
  m.receiveShadow = true;
  return m;
}

// paving that follows the ground
function drape(x0, y0, x1, y1, mat, lift = 0.035) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / 60));
  const ny = Math.max(1, Math.ceil((y1 - y0) / 60));
  const g = new THREE.PlaneGeometry(1, 1, nx, ny);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = x0 + (p.getX(i) + 0.5) * (x1 - x0);
    const y = y0 + (0.5 - p.getY(i)) * (y1 - y0);
    p.setXYZ(i, X(x), grade(x, y) + lift, Z(y));
    g.attributes.uv.setXY(i, X(x), Z(y));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  return m;
}

// Unindexed icospheres shade as facets: average the normals of vertices that share a position.
function smoothNormals(g) {
  g.computeVertexNormals();
  const [p, n] = [g.attributes.position, g.attributes.normal];
  const sum = new Map();
  const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    if (!sum.has(k)) sum.set(k, new THREE.Vector3());
    sum.get(k).add(new THREE.Vector3().fromBufferAttribute(n, i));
  }
  for (const v of sum.values()) v.normalize();
  for (let i = 0; i < p.count; i++) { const v = sum.get(key(i)); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

// a leafy crown: icospheres pushed about by noise, darker underneath
function crown(blobs, tone, detail = 6) {
  const parts = blobs.map(([x, y, z, r]) => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const [a, b, d] = [p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r];
      const n = Math.sin(a * 7 + x * 3) * Math.sin(b * 8 + y) * Math.sin(d * 7 + z * 2) * 0.16 + Math.sin(a * 19 + d * 13) * Math.sin(b * 17 + a * 5) * 0.09;
      p.setXYZ(i, a * r * (1 + n) + x, b * r * (0.86 + n) + y, d * r * (1 + n) + z);
      const k = 0.52 + 0.42 * (b * 0.5 + 0.5) + n * 1.5;
      c.set(tone).multiplyScalar(k);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return smoothNormals(g);
  });
  return mergeGeometries(parts);
}
function trunk(h, r) {
  const g = new THREE.CylinderGeometry(r * 0.65, r, h, 9).translate(0, h / 2, 0).toNonIndexed();
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [0.13, 0.095, 0.07][i % 3]), 3));
  return g;
}

// layered ridgelines at the edge of the haze, so the ground never ends in bare sky
function hills() {
  const g = new THREE.Group();
  [[620, 30, 0x2c2742], [520, 19, 0x27233a], [430, 9, 0x221f31]].forEach(([r, h, tone], k) => {
    const pos = [];
    const n = 220;
    const top = (i) => { const a = (i / n) * Math.PI * 2; return h * (0.62 + 0.24 * Math.sin(a * 5 + k * 2) + 0.12 * Math.sin(a * 13 + k) + 0.05 * Math.sin(a * 37 + k * 5)); };
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const [p, q] = [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(b) * r, Math.sin(b) * r]];
      const [t, u] = [top(i), top((i + 1) % n)];
      pos.push(p[0], -60, p[1], p[0], t, p[1], q[0], -60, q[1], q[0], -60, q[1], p[0], t, p[1], q[0], u, q[1]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: tone, fog: false, side: THREE.DoubleSide })));
  });
  return g;
}

export function buildSite(small) {
  const root = new THREE.Group();
  const ground = new THREE.Group(); // everything that is squashed when the lower floor is opened
  root.add(ground);
  const riders = []; // things that stand on the ground: { o, h }
  const ride = (o, x, y, lift = 0) => { o.position.set(X(x), grade(x, y) + lift, Z(y)); riders.push({ o, h: grade(x, y), lift }); root.add(o); return o; };

  const lawn = terrain();
  ground.add(lawn);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, ...o });
  const concrete = std({ map: tex('concrete'), color: 0xf0ece4 });
  const flag = std({ map: tex('flagstone') });
  const mulch = std({ color: 0x33261c });
  ground.add(drape(62, 1086, 434, 2300, concrete));
  ground.add(drape(-9000, 2300, 9000, 2720, std({ color: 0x2b2b2e, roughness: 0.8 }), 0.05));
  ground.add(drape(505, 921, 566, 1010, flag), drape(434, 952, 505, 1010, flag));
  ground.add(drape(75, -40, 760, 249, flag, 0.045));
  ground.add(drape(600, 922, 1010, 965, mulch, 0.05), drape(985, 560, 1025, 965, mulch, 0.05), drape(6, 640, 47, 1086, mulch, 0.05), drape(762, 205, 985, 249, mulch, 0.05));

  // boxwood and flowering shrubs in the beds
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: tex('foliage') });
  const shrubs = [0x6c9155, 0x7ea25f, 0x8fac6e].map((t) => crown([[0, 0.3, 0, 0.42], [0.22, 0.26, 0.1, 0.3], [-0.2, 0.25, -0.08, 0.32]], t, 4));
  const beds = [];
  for (let x = 625; x < 1005; x += 40) beds.push([x, 944]);
  for (let y = 600; y < 930; y += 42) beds.push([1007, y]);
  for (let y = 670; y < 1080; y += 44) beds.push([24, y]);
  for (let x = 785; x < 980; x += 40) beds.push([x, 226]);
  beds.forEach(([x, y], i) => {
    const m = new THREE.Mesh(shrubs[i % 3], leaf);
    m.scale.setScalar(0.72 + ((i * 7) % 5) * 0.07);
    m.rotation.y = i * 1.7;
    m.castShadow = m.receiveShadow = true;
    ride(m, x, y, 0.02);
  });

  // garden trees: three shapes, turned and scaled
  const kinds = [
    mergeGeometries([trunk(2.4, 0.16), crown([[0, 3.6, 0, 1.55], [0.9, 3.1, 0.4, 1.05], [-0.8, 3.2, -0.5, 1.15], [0.1, 4.7, 0.1, 1.05], [-0.2, 3.0, 0.9, 0.95]], 0x7fa562)]),
    mergeGeometries([trunk(2.0, 0.14), crown([[0, 3.2, 0, 1.25], [0.5, 2.7, 0.5, 0.95], [-0.5, 2.8, -0.4, 0.95], [0, 4.4, 0, 0.95], [0.05, 5.2, 0, 0.6]], 0x6f9a5c)]),
    mergeGeometries([trunk(1.7, 0.12), crown([[0, 2.6, 0, 1.15], [0.8, 2.4, -0.2, 0.85], [-0.7, 2.5, 0.3, 0.9], [0.2, 3.3, 0.3, 0.8]], 0x9aa85c)]),
  ];
  // the camera circles at about 2700 px, so nearby trees are few and hug the house's blind corners
  const spots = [
    [-270, 520, 1.05, 0], [-420, 900, 1.25, 1], [-190, 40, 0.95, 2], [1230, 560, 1.0, 1], [1330, 60, 1.2, 0], [1010, -260, 0.9, 2],
    [-3300, 1300, 1.9, 0], [-3000, -900, 2.0, 0], [-1700, -2700, 1.9, 1], [400, -3300, 2.0, 0], [2300, -2600, 1.9, 0], [3700, -700, 2.0, 1], [4100, 900, 1.9, 0], [-3500, 3400, 1.8, 0], [3900, 3500, 1.9, 0],
  ];
  spots.forEach(([x, y, s, k], i) => {
    const m = new THREE.Mesh(kinds[k], leaf);
    m.scale.setScalar(s);
    m.rotation.y = i * 2.1;
    m.castShadow = m.receiveShadow = true;
    ride(m, x, y);
  });

  // the wood behind: conifers and round crowns, instanced
  const conifer = mergeGeometries([trunk(1.4, 0.16), ...[0, 1, 2, 3, 4].map((i) => {
    const g = new THREE.ConeGeometry(1.7 - i * 0.3, 2.3, 11, 2).translate(0, 2 + i * 1.25, 0).toNonIndexed();
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let j = 0; j < p.count; j++) {
      const k = 0.55 + 0.4 * Math.abs(Math.sin(p.getX(j) * 9 + p.getZ(j) * 7));
      p.setX(j, p.getX(j) * (0.92 + 0.12 * Math.sin(p.getZ(j) * 6)));
      col.set([0.1 * k, 0.17 * k, 0.105 * k], j * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  })]);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const far = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex('foliage') });
  const wood = (geo, count, near, reach, lo, hi) => {
    const inst = new THREE.InstancedMesh(geo, far, count);
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      // thin out towards the street so the approach stays open
      const open = Math.sin(a) > 0.55 ? 34 : 0;
      const r = near + open + rnd() ** 0.7 * (reach - near);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const s = lo + rnd() * (hi - lo);
      const [px, py] = [x / M + 515.5, z / M + 640];
      const street = py > 2150 && py < 2900 ? 420 : 0;
      m4.compose(new THREE.Vector3(x, grade(px, py + street * 2) - 0.2, z + street * 2 * M), q.setFromAxisAngle(up, rnd() * 6), new THREE.Vector3(s, s * (0.9 + rnd() * 0.35), s));
      inst.setMatrixAt(i, m4);
    }
    root.add(inst);
    return inst;
  };
  const round = mergeGeometries([trunk(2.0, 0.14), crown([[0, 3.2, 0, 1.3], [0.5, 2.7, 0.5, 0.95], [-0.5, 2.8, -0.4, 0.95], [0, 4.5, 0, 1.0]], 0x688f56, 3)]);
  wood(conifer, small ? 300 : 620, 64, 230, 1.4, 2.6);
  wood(round, small ? 60 : 150, 60, 150, 1.6, 2.7);
  root.add(hills());

  // light on the ground: from the lanterns, the porch and the lit rear windows
  const pools = new THREE.Group();
  for (const [x, y, r, k] of [[248, 1120, 5, 0.2], [90, 1115, 3.4, 0.2], [410, 1115, 3.4, 0.2], [535, 960, 3.2, 0.16]]) lightPool(pools, X(x), Z(y), r, 0xffb877, k, grade(x, y) + 0.07);
  for (const [x, y, r, k] of [[532, 170, 4.2, 0.3], [415, 200, 3, 0.2], [650, 200, 3, 0.2], [170, 130, 3.4, 0.14], [868, 190, 2.6, 0.18], [170, 235, 2.2, 0.16]]) lightPool(pools, X(x), Z(y), r, 0xffb877, k, grade(x, y) + 0.08);
  ground.add(pools);

  return {
    root,
    lawn,
    // k: 0 = as built, 1 = the ground drawn down below the lower floor's cut line
    lower(k) {
      const s = 1 - 0.76 * k;
      ground.scale.y = s;
      for (const { o, h, lift } of riders) o.position.y = h * s + lift;
    },
  };
}
