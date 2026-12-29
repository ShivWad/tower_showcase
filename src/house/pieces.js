// Furniture and fittings, one builder per symbol drawn on the plans. Local frame as in src/furnish.js:
// width along x, back against -z, facing +z, floor at y = 0, sizes in metres.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { B } from '../furnish.js';
import { M, X, Z } from './plan.js';
import { prism } from './geometry.js';

const C = {
  white: 0xf4f1ea, marble: 0xeeeae3, cabinet: 0xe7e2d6, green: 0x4d5a4a, walnut: 0x5b4130, oak: 0xb08d68, nero: 0x2b2927,
  steel: 0x9ba0a6, brass: 0xc9a36b, water: 0xa9d3dc, boucle: 0xd8cfc0, stone: 0xa79b8a, leather: 0x8b5a3c, glass: 0x9fb4ba,
};

function kitFor(pal) {
  const add = (g, geo, m, x, y, z) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };
  return {
    pal,
    mat: (c, r, m) => pal.mat(c, r, m),
    lampMat: pal.lampMat,
    add,
    rb: (g, w, h, d, m, x, y, z, r = 0.05) => add(g, new RoundedBoxGeometry(w, h, d, 2, Math.max(0.004, Math.min(r, h / 2.2, w / 2.2, d / 2.2))), m, x, y + h / 2, z),
    bx: (g, w, h, d, m, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z),
    cyl: (g, rt, rb, h, m, x, y, z, seg = 20) => add(g, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y + h / 2, z),
    blob: (g, r, m, x, y, z) => add(g, new THREE.IcosahedronGeometry(r, 2), m, x, y, z),
  };
}

// a turned profile, optionally squashed into an oval
function lathe(k, g, pts, m, x, y, z, sx = 1, sz = 1) {
  const mesh = k.add(g, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 40), m, x, y, z);
  mesh.scale.set(sx, 1, sz);
  return mesh;
}

// base cabinets: toe kick, doors with reveals and pulls, a stone top with a small overhang
function base(k, g, w, d, { color = C.cabinet, top = C.marble, h = 0.92, doors = true } = {}) {
  k.bx(g, w, 0.1, d - 0.07, k.mat(C.nero, 0.7), 0, 0, -0.035);
  k.bx(g, w, h - 0.14, d - 0.02, k.mat(color, 0.55), 0, 0.1, -0.01);
  k.bx(g, w, 0.04, d + 0.02, k.mat(top, 0.2), 0, h - 0.04, 0.01);
  if (!doors) return;
  const n = Math.max(1, Math.round(w / 0.45));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / n;
    k.rb(g, w / n - 0.02, h - 0.2, 0.02, k.mat(color, 0.5), x, 0.13, d / 2 - 0.01, 0.006);
    k.bx(g, 0.012, 0.14, 0.02, k.mat(C.brass, 0.3, 0.9), x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.05), h - 0.28, d / 2 + 0.01);
  }
}
function tap(k, g, x, y, z, h = 0.28) {
  const m = k.mat(C.brass, 0.25, 0.9);
  k.cyl(g, 0.013, 0.016, h, m, x, y, z, 10);
  k.bx(g, 0.02, 0.02, 0.17, m, x, y + h - 0.02, z + 0.08);
}
const basin = (k, g, w, d, x, y, z) => {
  k.bx(g, w, 0.012, d, k.mat(C.steel, 0.25, 0.8), x, y, z);
  k.bx(g, w - 0.05, 0.004, d - 0.05, k.mat(0x565b60, 0.35, 0.7), x, y + 0.012, z);
};

function car(k, g, w, d, suv) {
  // extruded side profile; drawn nose-in, so local +z (its front) points at the house
  const L = d;
  const paint = k.pal.mat(suv ? 0x2f3f4d : 0x7a1f1c, 0.28, 0.45);
  const dark = k.pal.mat(0x0d1013, 0.12, 0.3);
  const side = (pts, width, m, y = 0) => {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a * L, b)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: width - 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 });
    geo.translate(0, y, -(width - 0.12) / 2).rotateY(-Math.PI / 2);
    k.add(g, geo, m, 0, 0, 0);
  };
  const body = suv
    ? [[-0.48, 0.32], [0.47, 0.3], [0.485, 0.62], [0.46, 0.92], [0.24, 1.04], [-0.46, 1.06], [-0.485, 0.7]]
    : [[-0.48, 0.3], [0.47, 0.26], [0.485, 0.52], [0.44, 0.7], [0.2, 0.86], [-0.3, 0.9], [-0.47, 0.84], [-0.485, 0.55]];
  const cabin = suv
    ? [[-0.455, 1.05], [0.23, 1.03], [0.1, 1.56], [-0.05, 1.63], [-0.4, 1.62]]
    : [[-0.33, 0.88], [0.19, 0.85], [0.03, 1.27], [-0.08, 1.32], [-0.2, 1.3]];
  side(body, w * 0.94, paint);
  side(cabin, w * 0.8, dark);
  // roof skin over the glass
  const roof = suv ? [0.1, -0.41, 1.66] : [0.02, -0.2, 1.35];
  k.rb(g, w * 0.76, 0.05, (roof[0] - roof[1]) * L * 0.94, paint, 0, roof[2], ((roof[0] + roof[1]) / 2) * L, 0.02);
  const r = suv ? 0.37 : 0.33;
  for (const sx of [-1, 1]) for (const sz of [-0.3, 0.31]) {
    const tyre = k.cyl(g, r, r, 0.23, k.mat(0x141414, 0.9), sx * (w * 0.47 - 0.1), r - 0.115, sz * L, 28);
    tyre.rotation.z = Math.PI / 2;
    const hub = k.cyl(g, r * 0.62, r * 0.62, 0.24, k.mat(C.steel, 0.3, 0.9), sx * (w * 0.47 - 0.09), r - 0.12, sz * L, 14);
    hub.rotation.z = Math.PI / 2;
  }
  for (const s of [-1, 1]) {
    k.rb(g, 0.34, 0.12, 0.06, k.mat(0xf3f1ea, 0.15), s * w * 0.3, suv ? 0.72 : 0.54, 0.488 * L, 0.03);
    k.rb(g, 0.3, 0.13, 0.05, k.mat(0x8c1512, 0.25), s * w * 0.32, suv ? 0.8 : 0.66, -0.49 * L, 0.03);
    k.rb(g, 0.16, 0.12, 0.2, paint, s * w * 0.5, suv ? 1.08 : 0.88, 0.17 * L, 0.04);
  }
}

const P = {
  sofa: (k, g, w, d, o) => B.sofa(k, g, w, d, 0.8, o),
  bed: (k, g, w, d, o) => B.bed(k, g, w, d, 0.55, o),
  armchair: (k, g, w, d, o) => B.chair(k, g, w, d, 0.7, o),
  coffeeTable: (k, g, w, d) => B.coffeeTable(k, g, w, d),
  console: (k, g, w, d) => B.cabinet(k, g, w, d, 0.82),
  dresser: (k, g, w, d) => { base(k, g, w, d, { color: C.walnut, top: C.walnut, h: 0.85 }); k.cyl(g, 0.07, 0.05, 0.24, k.mat(C.white, 0.5), w * 0.28, 0.85, 0); },
  credenza: (k, g, w, d) => {
    base(k, g, w, d, { color: C.walnut, top: C.walnut, h: 0.75 });
    const tones = [0xa4583a, 0x2f3d58, 0xc79a45, 0x8a9583, 0xd8cfc0];
    for (let i = 0; i < 16; i++) k.bx(g, 0.03, 0.19 + (i % 4) * 0.02, 0.17, k.mat(tones[i % 5], 0.85), -w * 0.4 + i * 0.036, 0.75, -0.05);
    k.cyl(g, 0.1, 0.13, 0.17, k.lampMat, w * 0.33, 1.0, 0);
    k.cyl(g, 0.025, 0.06, 0.25, k.mat(C.brass, 0.3, 0.9), w * 0.33, 0.75, 0);
  },

  dchair(k, g, w, d, o) {
    const seat = k.mat(o.desk ? C.leather : C.boucle, 0.9);
    const leg = k.mat(o.desk ? C.nero : C.walnut, 0.5);
    k.rb(g, w, 0.07, d, seat, 0, 0.42, 0, 0.03);
    k.rb(g, w, 0.4, 0.05, seat, 0, 0.5, -d / 2 + 0.03, 0.025).rotation.x = -0.1;
    if (o.desk) { k.cyl(g, 0.03, 0.03, 0.4, leg, 0, 0.03, 0, 10); k.bx(g, w, 0.04, 0.05, leg, 0, 0, 0); k.bx(g, 0.05, 0.04, d, leg, 0, 0, 0); return; }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(g, 0.018, 0.013, 0.43, leg, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), 8);
  },
  ovalTable(k, g, w, d) {
    // a racetrack top, as drawn: straight sides and round ends
    const r = w / 2;
    const s = new THREE.Shape();
    s.absarc(0, d / 2 - r, r, 0, Math.PI);
    s.absarc(0, -(d / 2 - r), r, Math.PI, Math.PI * 2);
    k.add(g, new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 24 }).rotateX(-Math.PI / 2), k.mat(C.oak, 0.4), 0, 0.71, 0);
    for (const z of [-1, 1]) { k.cyl(g, 0.05, 0.05, 0.66, k.mat(C.walnut, 0.5), 0, 0.05, z * d * 0.24, 16); k.rb(g, w * 0.62, 0.05, 0.09, k.mat(C.walnut, 0.5), 0, 0, z * d * 0.24, 0.02); }
    k.cyl(g, 0.1, 0.07, 0.17, k.mat(C.white, 0.5), 0, 0.755, 0);
    k.blob(g, 0.15, k.mat(0x56794a, 0.9), 0, 1.03, 0);
    for (const z of [-1, 1]) k.cyl(g, 0.02, 0.025, 0.2, k.lampMat, 0, 0.755, z * 0.32, 10);
  },
  roundTable(k, g, w) {
    k.cyl(g, w / 2, w / 2, 0.035, k.mat(C.oak, 0.4), 0, 0.71, 0, 48);
    k.cyl(g, 0.045, 0.06, 0.68, k.mat(C.nero, 0.5, 0.3), 0, 0.03, 0, 16);
    k.cyl(g, 0.24, 0.27, 0.03, k.mat(C.nero, 0.5, 0.3), 0, 0, 0, 32);
    k.cyl(g, 0.08, 0.06, 0.15, k.mat(C.white, 0.5), 0, 0.745, 0);
    k.blob(g, 0.13, k.mat(0x56794a, 0.9), 0, 0.98, 0);
  },
  sideTable(k, g, w) {
    k.cyl(g, w / 2, w / 2, 0.03, k.mat(C.marble, 0.2), 0, 0.47, 0, 40);
    k.cyl(g, 0.025, 0.025, 0.46, k.mat(C.brass, 0.3, 0.9), 0, 0.01, 0, 12);
    k.cyl(g, w * 0.3, w * 0.32, 0.02, k.mat(C.brass, 0.3, 0.9), 0, 0, 0, 32);
    k.bx(g, 0.2, 0.03, 0.15, k.mat(0x2f3d58, 0.8), 0.03, 0.5, 0.02);
  },
  desk(k, g, w, d) {
    k.rb(g, w, 0.04, d, k.mat(C.walnut, 0.4), 0, 0.72, 0, 0.012);
    for (const s of [-1, 1]) k.rb(g, 0.4, 0.62, d - 0.08, k.mat(C.walnut, 0.5), s * (w / 2 - 0.23), 0.1, 0, 0.01);
    k.bx(g, 0.52, 0.02, 0.33, k.mat(C.nero, 0.4), 0, 0.76, -0.1);
    k.bx(g, 0.5, 0.3, 0.015, k.mat(C.nero, 0.3), 0, 0.77, 0.06);
    k.cyl(g, 0.012, 0.05, 0.34, k.mat(C.brass, 0.3, 0.9), w * 0.36, 0.76, 0.08, 10);
    k.cyl(g, 0.07, 0.11, 0.12, k.lampMat, w * 0.36, 1.08, 0.08);
  },

  // ---- kitchen ----
  counterL(k, g, w, d, o) {
    base(k, g, w, d);
    if (o.dishwasher) k.rb(g, w - 0.04, 0.74, 0.03, k.mat(C.steel, 0.3, 0.8), 0, 0.12, d / 2, 0.008);
    else { k.cyl(g, 0.07, 0.07, 0.2, k.mat(C.white, 0.5), -w * 0.3, 0.92, -0.1); k.bx(g, 0.24, 0.22, 0.02, k.mat(C.oak, 0.6), w * 0.2, 0.92, -d / 2 + 0.06); }
  },
  range(k, g, w, d) {
    k.rb(g, w, 0.9, d, k.mat(C.steel, 0.3, 0.8), 0, 0, 0, 0.01);
    k.bx(g, w - 0.14, 0.4, 0.01, k.mat(0x101214, 0.15), 0, 0.22, d / 2);
    k.bx(g, w - 0.1, 0.025, 0.03, k.mat(C.steel, 0.2, 0.9), 0, 0.68, d / 2 + 0.03);
    k.bx(g, w, 0.02, d, k.mat(0x17181a, 0.4), 0, 0.9, 0);
    for (const x of [-0.36, 0.36]) for (const z of [-0.14, 0.14]) k.add(g, new THREE.TorusGeometry(0.085, 0.012, 8, 24).rotateX(Math.PI / 2), k.mat(0x3a3b3d, 0.5, 0.5), x * w * 0.85, 0.935, z);
    k.bx(g, 0.22, 0.015, d * 0.75, k.mat(0x3a3b3d, 0.4, 0.5), 0, 0.92, 0);
    for (let i = 0; i < 6; i++) k.cyl(g, 0.02, 0.02, 0.03, k.mat(C.brass, 0.3, 0.9), -w * 0.4 + (i * w * 0.8) / 5, 0.8, d / 2 + 0.01, 12).rotation.x = Math.PI / 2;
  },
  sinkBase(k, g, w, d) {
    base(k, g, w, d);
    for (const s of [-1, 1]) basin(k, g, w * 0.44, d * 0.62, s * w * 0.23, 0.921, 0.03);
    tap(k, g, 0, 0.92, -d / 2 + 0.09);
  },
  island(k, g, w, d) {
    base(k, g, w - 0.06, d - 0.06, { color: C.green, doors: false });
    k.bx(g, w, 0.05, d, k.mat(C.marble, 0.15), 0, 0.88, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.rb(g, w / 4 - 0.05, 0.68, 0.02, k.mat(C.green, 0.5), -w / 2 + (w * (i + 0.5)) / 4, 0.14, s * (d / 2 - 0.04), 0.006);
    k.cyl(g, 0.17, 0.09, 0.08, k.mat(C.oak, 0.6), w * 0.2, 0.93, 0, 32);
    for (const [x, z] of [[0, 0], [0.07, 0.03], [-0.06, 0.04], [0.01, -0.07]]) k.blob(g, 0.04, k.mat(0xc79a45, 0.6), w * 0.2 + x, 1.03, z);
  },
  shelf(k, g, w, d) { base(k, g, w, d, { h: 0.92 }); },
  fridge(k, g, w, d) {
    k.rb(g, w - 0.02, 1.86, d, k.mat(C.steel, 0.28, 0.85), 0, 0, 0, 0.015);
    k.bx(g, 0.006, 1.2, 0.01, k.mat(C.nero, 0.5), 0, 0.62, d / 2);
    k.bx(g, w - 0.06, 0.008, 0.01, k.mat(C.nero, 0.5), 0, 0.6, d / 2);
    for (const s of [-1, 1]) k.bx(g, 0.02, 0.7, 0.03, k.mat(C.steel, 0.2, 0.9), s * 0.05, 0.85, d / 2 + 0.02);
  },
  tallUnit(k, g, w, d) {
    k.rb(g, w - 0.02, 1.86, d, k.mat(C.cabinet, 0.55), 0, 0, 0, 0.01);
    for (const s of [-1, 1]) { k.rb(g, w / 2 - 0.04, 1.72, 0.02, k.mat(C.cabinet, 0.5), (s * w) / 4, 0.1, d / 2, 0.006); k.bx(g, 0.012, 0.3, 0.02, k.mat(C.brass, 0.3, 0.9), s * 0.05, 0.9, d / 2 + 0.02); }
  },

  // ---- baths and laundry ----
  vanity(k, g, w, d) {
    base(k, g, w, d, { color: C.walnut, h: 0.86 });
    lathe(k, g, [[0, 0.01], [0.14, 0.012], [0.2, 0.04], [0.215, 0.06], [0.2, 0.06]], k.mat(C.white, 0.12), 0, 0.85, 0.02, 1.1, 0.8);
    tap(k, g, 0, 0.86, -d / 2 + 0.06, 0.2);
  },
  toilet(k, g, w, d) {
    const m = k.mat(C.white, 0.12);
    k.rb(g, w, 0.4, 0.18, m, 0, 0.4, -d / 2 + 0.1, 0.04);
    k.rb(g, w + 0.02, 0.03, 0.2, m, 0, 0.8, -d / 2 + 0.1, 0.012);
    lathe(k, g, [[0.0, 0], [0.12, 0], [0.11, 0.12], [0.17, 0.32], [0.2, 0.4], [0.2, 0.44], [0, 0.45]], m, 0, 0, 0.09, 0.95, 1.3);
    k.rb(g, 0.24, 0.36, 0.3, m, 0, 0, -d / 2 + 0.26, 0.05);
  },
  ovalTub(k, g, w, d) {
    const prof = [[0.0, 0], [0.36, 0], [0.43, 0.2], [0.48, 0.5], [0.5, 0.58], [0.465, 0.58], [0.4, 0.3], [0.3, 0.14], [0, 0.12]];
    lathe(k, g, prof, k.mat(C.white, 0.1), 0, 0, 0, w, d);
    lathe(k, g, [[0, 0], [0.43, 0]].reverse(), k.mat(C.water, 0.05, 0.1), 0, 0.42, 0, w, d);
    tap(k, g, 0, 0.5, -d / 2 + 0.02, 0.32);
  },
  tub(k, g, w, d) {
    // built-in, along an alcove: rim, inner shell, water
    const m = k.mat(C.white, 0.12);
    k.bx(g, w, 0.5, d, m, 0, 0, 0);
    k.rb(g, w - 0.16, 0.02, d - 0.18, k.mat(C.water, 0.05, 0.1), 0, 0.495, 0, 0.18);
    for (const s of [-1, 1]) { k.rb(g, w, 0.05, 0.09, m, 0, 0.5, s * (d / 2 - 0.045), 0.02); k.rb(g, 0.08, 0.05, d, m, s * (w / 2 - 0.04), 0.5, 0, 0.02); }
    tap(k, g, w / 2 - 0.05, 0.55, 0, 0.14);
  },
  barSink(k, g, w, d) {
    base(k, g, w, d, { color: C.green });
    basin(k, g, 0.36, 0.34, 0, 0.921, 0.02);
    tap(k, g, 0, 0.92, -d / 2 + 0.07);
    k.rb(g, 0.58, 0.8, 0.03, k.mat(C.steel, 0.3, 0.8), -w / 2 + 0.32, 0.08, d / 2, 0.01); // under-counter fridge, on the plan's right
    for (let i = 0; i < 5; i++) k.cyl(g, 0.032, 0.035, 0.24, k.mat([0x2e4632, 0x5a2f1c, 0x30434f][i % 3], 0.2), w * 0.24 + i * 0.09, 0.92, -d / 2 + 0.1, 12);
  },
  laundryL(k, g, w, d) { base(k, g, w, d); basin(k, g, 0.5, 0.44, w / 2 - 0.55, 0.921, 0); tap(k, g, w / 2 - 0.55, 0.92, -d / 2 + 0.07); },
  laundryRun(k, g, w, d) {
    k.bx(g, w, 0.04, d + 0.02, k.mat(C.marble, 0.2), 0, 0.88, 0.01);
    for (const s of [-1, 1]) {
      k.rb(g, 0.66, 0.84, d - 0.04, k.mat(C.white, 0.3), s * w * 0.24, 0.02, 0, 0.02);
      k.add(g, new THREE.TorusGeometry(0.2, 0.03, 10, 32), k.mat(C.steel, 0.25, 0.9), s * w * 0.24, 0.45, d / 2 - 0.01);
      k.cyl(g, 0.18, 0.18, 0.02, k.mat(0x1a2024, 0.1), s * w * 0.24, 0.44, d / 2 - 0.02, 28).rotation.x = Math.PI / 2;
    }
  },
  ironing(k, g, w, d) {
    lathe(k, g, [[0, 0], [0.5, 0], [0.5, 0.03], [0, 0.03]].reverse(), k.mat(0xb9c3c4, 0.95), 0, 0.86, 0, w, d);
    k.bx(g, 0.03, 0.86, 0.03, k.mat(C.steel, 0.3, 0.8), 0, 0, -d * 0.2);
  },

  // ---- storage ----
  rail(k, g, w, d) {
    // hanging rail with clothes; kept just below the cut so an opened closet reads
    k.cyl(g, 0.014, 0.014, w, k.mat(C.brass, 0.3, 0.9), 0, 1.3 - w / 2, 0, 10).rotation.z = Math.PI / 2;
    k.bx(g, w, 0.03, d, k.mat(C.oak, 0.6), 0, 0.12, 0);
    const tones = [0xd8cfc0, 0x2f3d58, 0x8a9583, 0xa4583a, 0xf4f1ea, 0x5d5148, 0x8f8374];
    const n = Math.floor(w / 0.075);
    for (let i = 0; i < n; i++) {
      if (i % 9 === 7) continue;
      const len = 0.62 + ((i * 7) % 5) * 0.07;
      k.rb(g, 0.045, len, d * (0.8 + ((i * 3) % 4) * 0.05), k.mat(tones[(i * 5 + ((i / 4) | 0)) % 7], 0.95), -w / 2 + 0.06 + i * 0.075, 1.27 - len, 0, 0.02);
    }
  },
  builtin(k, g, w, d) {
    base(k, g, w, d, { h: 0.8, top: C.oak });
    k.bx(g, w, 0.52, 0.03, k.mat(C.cabinet, 0.6), 0, 0.8, -d / 2 + 0.015);
    for (const s of [-1, 1]) k.bx(g, 0.03, 0.52, d * 0.6, k.mat(C.cabinet, 0.6), s * (w / 2 - 0.015), 0.8, -d * 0.2);
    const tones = [0xa4583a, 0x2f3d58, 0xc79a45, 0x8a9583, 0xd8cfc0];
    for (const y of [1.3]) k.bx(g, w, 0.025, d * 0.6, k.mat(C.oak, 0.6), 0, y, -d * 0.2);
    for (const y of [0.8, 1.325]) for (let i = 0; i < 11; i++) k.bx(g, 0.032, 0.2 + ((i * 5) % 4) * 0.018, 0.16, k.mat(tones[(i * 3 + ((y * 10) | 0)) % 5], 0.85), -w * 0.42 + i * 0.04 + (y > 1 ? w * 0.38 : 0), y, -d * 0.2);
    k.cyl(g, 0.07, 0.05, 0.2, k.mat(C.white, 0.5), w * 0.25, 0.8, 0);
  },
  bench(k, g, w, d) {
    k.rb(g, w, 0.42, d, k.mat(C.oak, 0.6), 0, 0, 0, 0.01);
    k.rb(g, w - 0.04, 0.07, d - 0.03, k.mat(0x8a9583, 0.95), 0, 0.42, 0, 0.03);
    for (const s of [-1, 0, 1]) k.rb(g, w / 3 - 0.05, 0.24, 0.02, k.mat(C.leather, 0.8), (s * w) / 3, 0.08, d / 2, 0.02);
  },
  step(k, g, w, d) { k.bx(g, w, 0.16, d, k.mat(0xa9a49a, 0.85), 0, -0.16 + 0.005, 0); },

  fireplace(k, g, w, d, o) {
    // splayed firebox between the two short walls drawn either side, raised hearth in front
    const stone = k.mat(C.stone, 0.8);
    const soot = k.mat(0x1b1816, 0.95);
    const hearth = o.hearth * M;
    k.rb(g, w + 0.04, 0.12, hearth + 0.04, stone, 0, 0, d / 2 + hearth / 2, 0.015);
    k.bx(g, w, 0.02, d, soot, 0, 0.1, 0);
    k.bx(g, w * 0.72, 1.0, 0.04, soot, 0, 0.1, -d / 2 + 0.05);
    for (const s of [-1, 1]) {
      const cheek = k.bx(g, 0.04, 1.0, d * 0.98, soot, s * w * 0.42, 0.1, 0);
      cheek.rotation.y = s * -0.28;
      k.bx(g, 0.1, 1.0, 0.1, stone, s * (w / 2 - 0.05), 0.1, d / 2 - 0.05);
    }
    k.bx(g, w, 0.3, 0.12, stone, 0, 1.03, d / 2 - 0.06);
    k.rb(g, w + 0.5, 0.09, 0.24, k.mat(C.walnut, 0.5), 0, 1.24, d / 2 + 0.02, 0.012);
    for (const [x, r, y] of [[-0.12, 0.3, 0.17], [0.1, -0.25, 0.17], [0, 0.1, 0.27]]) { const log = k.cyl(g, 0.05, 0.055, 0.5, k.mat(0x4a3322, 0.95), x, y - 0.25, 0, 10); log.rotation.set(0, r, Math.PI / 2); }
    for (const [x, z, h] of [[-0.14, 0, 0.3], [0, 0.04, 0.42], [0.13, -0.02, 0.33], [0.05, 0.08, 0.24], [-0.06, 0.07, 0.26]]) k.add(g, new THREE.ConeGeometry(0.055, h, 8), k.pal.lamp(3.2), x, 0.3 + h / 2, z);
  },
  // shower tray with a glass front; the door stands open where the plan shows one
  shower(k, g, w, d) {
    k.bx(g, w, 0.05, d, k.mat(0xd9d5cc, 0.5), 0, 0, 0);
    k.bx(g, 0.12, 0.006, 0.12, k.mat(C.steel, 0.3, 0.9), 0, 0.05, 0);
    k.cyl(g, 0.012, 0.012, 1.25, k.mat(C.brass, 0.3, 0.9), w * 0.2, 0.05, -d / 2 + 0.05, 10);
  },

  suv: (k, g, w, d) => car(k, g, w, d, true),
  sedan: (k, g, w, d) => car(k, g, w, d, false),
};

const FACE = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };

// Builds every item of a level into `group`, which the caller then merges.
export function placeItems(items, pal, group, roomAt) {
  const k = kitFor(pal);
  items.forEach(([kind, x, y, w, d, face, o = {}], i) => {
    if (kind === 'cornerUnit') { cornerUnit(k, group, o.poly); return; }
    const f = Array.isArray(face) ? face : FACE[face];
    const g = new THREE.Group();
    const room = roomAt(x, y) || {};
    g.position.set(X(x), -(room.drop || 0), Z(y));
    g.rotation.y = Math.atan2(f[0], f[1]);
    P[kind](k, g, w * M, d * M, { room, i, ...o });
    group.add(g);
    if (kind === 'shower') screen(k, group, y, d, o);
  });
}

function screen(k, group, y, d, o) {
  const glass = k.pal.glass(false);
  const pane = (ax, ay, bx, by) => {
    const len = Math.hypot(bx - ax, by - ay) * M;
    const p = new THREE.Group();
    p.position.set(X((ax + bx) / 2), 0, Z((ay + by) / 2));
    p.rotation.y = Math.atan2(-(by - ay), bx - ax);
    k.bx(p, len, 1.95, 0.012, glass, 0, 0.05, 0);
    k.bx(p, len, 0.02, 0.025, k.mat(C.brass, 0.3, 0.9), 0, 2.0, 0);
    group.add(p);
  };
  const end = y + d / 2;
  if (o.door) {
    pane(o.screen, o.from, o.screen, o.door[0]);
    pane(o.screen, o.door[1], o.tip[0], o.tip[1]);
  } else pane(o.screen, o.from, o.screen, end);
}

function cornerUnit(k, group, poly) {
  const add = (geo, m) => group.add(new THREE.Mesh(geo, m));
  add(prism(poly, 0, 0.8), k.mat(C.cabinet, 0.55));
  add(prism(poly, 0.8, 0.84), k.mat(C.oak, 0.5));
  // a screen facing the sofa across the angled front
  const g = new THREE.Group();
  g.position.set(X(674), 0.84, Z(457));
  g.rotation.y = Math.atan2(-0.71, -0.71);
  k.rb(g, 1.05, 0.62, 0.05, k.mat(0x0c0d0f, 0.12, 0.2), 0, 0.05, 0, 0.012);
  k.bx(g, 0.4, 0.05, 0.2, k.mat(C.nero, 0.5), 0, 0, 0);
  group.add(g);
}
