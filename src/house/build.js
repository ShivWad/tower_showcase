// Builds the house from plan.js: walls with real openings, windows, doors hung as drawn, floors, stair,
// furniture and a roof whose valleys are worked out from the plan's own outline.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { dimension, fmtArea } from '../interior.js';
import {
  M, X, Z, HEIGHTS, MAIN_Y, LEVELS, MAIN_SLAB, CEILING, STAIR, PORCH_POSTS, REAR_POSTS, PIERS, SIDE_WALL, WING_WALLS, polyArea, feet,
} from './plan.js';
import { box, flat, prism, Bag } from './geometry.js';
import { Palette, floorMap } from './materials.js';
import { placeItems } from './pieces.js';

const COLORS = { siding: 0xe4ddcf, trim: 0xf3efe6, frame: 0x23262a, cedar: 0xffffff, brass: 0xc9a36b, plaster: 0xf2e8d8, poche: 0x1f1b18, roof: 0x8f8b88, porchwood: 0x9a7350 };
const OPEN_CUT = HEIGHTS.cut;

const inPoly = (poly, x, y) => {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i];
    const [c, d] = poly[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) r = !r;
  }
  return r;
};

// ---------------- walls ----------------
// A wall-local frame: u runs along the wall (plan pixels), v across it (metres from the outer face,
// positive outwards), so every trim, sash and door is written once for all four orientations.
function frameOf(w) {
  const alongX = w.x1 - w.x0 >= w.y1 - w.y0;
  const s = w.out === '-x' || w.out === '-z' ? -1 : 1;
  const face = alongX ? Z(s > 0 ? w.y1 : w.y0) : X(s > 0 ? w.x1 : w.x0);
  const thick = (alongX ? w.y1 - w.y0 : w.x1 - w.x0) * M;
  const U = alongX ? X : Z;
  const make = (u0, u1, y0, y1, v0, v1) => {
    const a = face + s * v0;
    const b = face + s * v1;
    const [lo, hi] = a < b ? [a, b] : [b, a];
    return alongX ? box(u0, y0, lo, u1, y1, hi) : box(lo, y0, u0, hi, y1, u1);
  };
  return { alongX, U, thick, make, u0: U(alongX ? w.x0 : w.y0), u1: U(alongX ? w.x1 : w.y1) };
}

function buildWall(w, level, ctx) {
  const { bag, pal, caps } = ctx;
  const f = frameOf(w);
  const H = level.height;
  const upper = level.id === 'main';
  const plaster = pal.int('plaster', COLORS.plaster, { cut: true, rough: 0.9, glow: [1.05, 0.1] });
  const trim = pal.int('trim', COLORS.trim, { cut: true, rough: 0.6, glow: [0.8, 0.08] });
  const skin = upper ? pal.ext('siding', COLORS.siding, { map: 'siding' }) : pal.ext('stone', 0xffffff, { map: 'stone', rough: 0.95 });
  const skinT = upper ? 0.03 : 0.05;
  const foot = upper ? -0.1 : -0.02;
  const skinFoot = upper ? -HEIGHTS.floor - 0.22 : -0.5;

  const solid = (a, b, y0, y1) => {
    if (b - a < 1e-4 || y1 - y0 < 1e-4) return;
    bag.add(plaster, f.make(a, b, y0, y1, -f.thick, 0));
    if (w.out) bag.add(skin, f.make(a, b, y0 <= foot ? skinFoot : y0, y1, 0, skinT));
  };
  const cap = (a, b) => caps.add(ctx.capMat, f.make(a, b, -0.015, 0.012, -f.thick - 0.002, w.out ? skinT + 0.004 : 0.002));

  let u = f.u0;
  for (const o of [...w.open].sort((p, q) => p.a - q.a)) {
    const a = f.U(o.a);
    const b = f.U(o.b);
    solid(u, a, foot, H);
    if (a - u > 1e-4) cap(u, a);
    solid(a, b, o.head, H);
    if (o.sill) solid(a, b, foot, o.sill);
    else if (w.out) bag.add(skin, f.make(a, b, skinFoot, -0.02, 0, skinT));
    opening(o, a, b, f, w, { ...ctx, trim, skinT, H });
    u = b;
  }
  solid(u, f.u1, foot, H);
  if (f.u1 - u > 1e-4) cap(u, f.u1);
}

function casing(o, a, b, f, add, v0, v1, wide = 0.09) {
  const y0 = o.sill || 0;
  add(f.make(a - wide, a, y0, o.head, v0, v1));
  add(f.make(b, b + wide, y0, o.head, v0, v1));
  add(f.make(a - wide - 0.03, b + wide + 0.03, o.head, o.head + wide * 1.35, v0, v1 + Math.sign(v1 - v0) * 0.008));
}

function opening(o, a, b, f, w, ctx) {
  const { bag, pal, trim, skinT } = ctx;
  const mid = -f.thick / 2;
  if (w.out && o.t !== 'cased') casing(o, a, b, f, (g) => bag.add(pal.ext('trim', COLORS.trim, { rough: 0.6 }), g), 0, skinT + 0.028, o.t === 'garage' ? 0.14 : 0.1);

  if (o.t === 'win') {
    const fr = pal.ext('frame', COLORS.frame, { rough: 0.4, metal: 0.2 });
    const bar = (u0, u1, y0, y1, d = 0.03) => bag.add(fr, f.make(u0, u1, y0, y1, mid - d, mid + d));
    const e = 0.045;
    bar(a, b, o.sill, o.sill + e, 0.045); bar(a, b, o.head - e, o.head, 0.045);
    bar(a, a + e, o.sill, o.head, 0.045); bar(b - e, b, o.sill, o.head, 0.045);
    const step = (b - a) / o.n;
    const tall = o.head - o.sill;
    for (let i = 0; i < o.n; i++) {
      const l = a + step * i;
      const r = l + step;
      if (i) bar(l - 0.04, l + 0.04, o.sill, o.head, 0.045);
      // a craftsman sash: one transom bar with short muntins above it
      if (step > 0.45) {
        const y = o.sill + tall * 0.7;
        bar(l, r, y - 0.014, y + 0.014, 0.016);
        const m = Math.max(2, Math.round(step / 0.32));
        for (let j = 1; j < m; j++) { const x = l + (step * j) / m; bar(x - 0.009, x + 0.009, y, o.head, 0.014); }
      }
    }
    bag.add(pal.glass(), f.make(a, b, o.sill, o.head, mid - 0.004, mid + 0.004));
    if (w.out) {
      bag.add(pal.ext('trim', COLORS.trim, { rough: 0.6 }), f.make(a - 0.13, b + 0.13, o.sill - 0.07, o.sill, 0, skinT + 0.07));
      bag.add(trim, f.make(a - 0.05, b + 0.05, o.sill - 0.025, o.sill, -f.thick - 0.05, mid));
    }
    return;
  }
  if (o.t === 'niche') { bag.add(trim, f.make(a, b, o.sill - 0.02, o.sill + 0.01, -f.thick - 0.02, 0.02)); return; }
  if (o.t === 'garage') { garageDoor(o, a, b, f, mid, bag, pal); return; }

  // lined and cased on the room sides
  if (f.thick < 0.25) {
    for (const [v0, v1] of w.out ? [[-f.thick, -f.thick - 0.014]] : [[0, 0.014], [-f.thick, -f.thick - 0.014]]) casing(o, a, b, f, (g) => bag.add(trim, g), v0, v1, 0.065);
  }
  if (o.ext || o.t === 'french') { // weathered lining, so the lit plaster does not show around a shut door
    const t = pal.ext('trim', COLORS.trim, { rough: 0.6 });
    for (const [p, q] of [[a, a + 0.02], [b - 0.02, b]]) bag.add(t, f.make(p, q, -0.02, o.head, -f.thick - 0.002, 0.002));
    bag.add(t, f.make(a, b, o.head - 0.015, o.head, -f.thick - 0.002, 0.002));
  }
  if (o.t === 'pocket') {
    for (const [p, q] of o.leaves) bag.add(trim, f.make(f.U(p), f.U(q), 0.01, o.head - 0.01, mid - 0.018, mid + 0.018));
    return;
  }
  if (o.t === 'door') hang(o, o.hinge, o.tip, (o.b - o.a) * M, f, w, ctx);
  if (o.t === 'double' || o.t === 'french') {
    hang(o, o.a, o.tips[0], ((o.b - o.a) / 2) * M, f, w, ctx);
    hang(o, o.b, o.tips[1], ((o.b - o.a) / 2) * M, f, w, ctx);
  }
}

// a door leaf on its hinge, standing open in the drawn direction
function hang(o, hinge, tip, len, f, w, ctx) {
  const { bag, pal, trim, doors } = ctx;
  const c = f.alongX ? (w.y0 + w.y1) / 2 : (w.x0 + w.x1) / 2;
  const [hx, hy] = f.alongX ? [hinge, c] : [c, hinge];
  const g = new THREE.Group();
  const outside = o.ext || o.t === 'french';
  const kind = o.ext || (o.t === 'french' ? 'glazed' : 'panel');
  const brass = pal.int('knob', COLORS.brass, { cut: true, rough: 0.3, metal: 0.9 });
  const at = (mat, x0, x1, y0, y1, d) => g.add(new THREE.Mesh(box(x0, y0, -d, x1, y1, d), mat));
  const h = o.head - 0.015;
  const L = len - 0.01;
  if (kind === 'glazed') {
    const fr = pal.ext('frame', COLORS.frame, { rough: 0.4, metal: 0.2 });
    at(fr, 0, 0.09, 0.01, h, 0.022); at(fr, L - 0.09, L, 0.01, h, 0.022); at(fr, 0, L, 0.01, 0.22, 0.022); at(fr, 0, L, h - 0.1, h, 0.022);
    for (const y of [0.85, 1.48]) at(fr, 0, L, y - 0.012, y + 0.012, 0.016);
    at(pal.glass(), 0.08, L - 0.08, 0.2, h - 0.08, 0.004);
  } else if (kind === 'front') {
    const wood = pal.ext('cedar', COLORS.cedar, { map: 'cedar', rough: 0.55 });
    at(wood, 0, L, 0.01, 1.45, 0.025); at(wood, 0, L, 1.86, h, 0.025); at(wood, 0, 0.13, 1.45, 1.86, 0.025); at(wood, L - 0.13, L, 1.45, 1.86, 0.025);
    for (const x of [1 / 3, 2 / 3]) at(wood, 0.13 + (L - 0.26) * x - 0.014, 0.13 + (L - 0.26) * x + 0.014, 1.45, 1.86, 0.02);
    at(pal.glass(), 0.12, L - 0.12, 1.44, 1.87, 0.004);
    at(wood, 0.04, L - 0.04, 1.39, 1.45, 0.05);
  } else {
    const m = outside ? pal.ext('trim', COLORS.trim, { rough: 0.6 }) : trim;
    at(m, 0, L, 0.01, h, 0.017);
    for (const [y0, y1] of [[0.18, 0.92], [1.08, h - 0.14]]) for (const [x0, x1] of L > 0.6 ? [[0.09, L / 2 - 0.035], [L / 2 + 0.035, L - 0.09]] : [[0.08, L - 0.08]]) at(m, x0, x1, y0, y1, 0.023);
  }
  for (const s of [-1, 1]) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), brass);
    k.position.set(L - 0.07, 1.0, s * 0.055);
    g.add(k);
  }
  const open = Math.atan2(-(tip[1] - hy), tip[0] - hx);
  if (!outside) {
    g.position.set(X(hx), 0, Z(hy));
    g.rotation.y = open;
    bag.absorb(g);
    return;
  }
  // outside doors are shut while the house is closed and swing to the drawn position when its level opens
  const other = hinge === o.a ? o.b : o.a;
  const toward = o.t === 'french' ? (hinge === o.a ? 1 : -1) : Math.sign(other - hinge);
  const shut = f.alongX ? (toward > 0 ? 0 : Math.PI) : (toward > 0 ? -Math.PI / 2 : Math.PI / 2);
  let swing = open - shut;
  while (swing > Math.PI) swing -= Math.PI * 2;
  while (swing < -Math.PI) swing += Math.PI * 2;
  const leaf = new THREE.Group();
  const leafBag = new Bag();
  leafBag.absorb(g);
  leafBag.into(leaf);
  leaf.position.set(X(hx), 0, Z(hy));
  leaf.rotation.y = shut;
  doors.push({ leaf, shut, swing });
}

function garageDoor(o, a, b, f, mid, bag, pal) {
  const wood = pal.ext('cedar', COLORS.cedar, { map: 'cedar', rough: 0.55 });
  const dark = pal.ext('groove', 0x2a1a10, { rough: 0.9 });
  const bottom = -HEIGHTS.garageStep;
  const lites = [o.head - 0.52, o.head - 0.14];
  bag.add(wood, f.make(a, b, bottom, lites[0], mid - 0.03, mid + 0.03));
  bag.add(wood, f.make(a, b, lites[1], o.head, mid - 0.03, mid + 0.03));
  const n = 8;
  const s = (b - a) / n;
  for (let i = 0; i <= n; i++) bag.add(wood, f.make(Math.max(a, a + s * i - 0.05), Math.min(b, a + s * i + 0.05), lites[0], lites[1], mid - 0.03, mid + 0.03));
  bag.add(pal.glass(), f.make(a, b, lites[0], lites[1], mid - 0.004, mid + 0.004));
  for (const y of [0.35, 0.86, 1.37, lites[0] - 0.015]) bag.add(dark, f.make(a, b, y - 0.008, y + 0.008, mid, mid + 0.032));
  // carriage-door stiles and strap hinges
  for (const p of [0, 0.25, 0.5, 0.75, 1]) { const u = a + (b - a) * p; bag.add(wood, f.make(Math.max(a, u - 0.07), Math.min(b, u + 0.07), bottom, lites[0], mid + 0.03, mid + 0.05)); }
  const iron = pal.ext('frame', COLORS.frame, { rough: 0.4, metal: 0.2 });
  for (const y of [0.18, 1.5]) for (const [p, q] of [[0.01, 0.16], [0.84, 0.99]]) bag.add(iron, f.make(a + (b - a) * p, a + (b - a) * q, y - 0.025, y + 0.025, mid + 0.05, mid + 0.062));
  for (const p of [0.485, 0.515]) bag.add(iron, f.make(a + (b - a) * p - 0.012, a + (b - a) * p + 0.012, 0.72, 1.05, mid + 0.05, mid + 0.08));
}

// ---------------- stair ----------------
// Two runs around a landing: 8 risers up from the lower hall, 7 more to the main floor.
function buildStair(bag, pal) {
  const wood = pal.int('stairwood', 0xffffff, { cut: true, rough: 0.45, map: floorMap('study'), glow: [0.8, 0.16] });
  const white = pal.int('trim', COLORS.trim, { cut: true, rough: 0.6, glow: [0.8, 0.08] });
  const dark = pal.int('rail', 0x4b3526, { cut: true, rough: 0.4, glow: [0.3, 0.1] });
  const { x0, x1, y0, y1, landing, mid, tread, start } = STAIR;
  const R = HEIGHTS.riser;
  const flight = (n, xFrom, dir, base, ya, yb) => {
    for (let i = 0; i < n; i++) {
      const a = xFrom + dir * tread * i;
      const b = a + dir * tread;
      const [l, r] = [Math.min(X(a), X(b)), Math.max(X(a), X(b))];
      const y = base + R * (i + 1);
      const nose = 0.025;
      bag.add(wood, box(dir > 0 ? l - nose : l, y - 0.04, Z(ya), dir > 0 ? r : r + nose, y, Z(yb)));
      const rx = X(a);
      bag.add(white, box(rx - 0.009, y - R, Z(ya), rx + 0.009, y - 0.04, Z(yb)));
      // balusters on the open side
      for (const t of [0.3, 0.8]) { const bx = X(a + dir * tread * t); bag.add(white, box(bx - 0.014, y, Z(mid) - 0.014, bx + 0.014, y + 0.86 + R * (t - 0.5), Z(mid) + 0.014)); }
    }
    // handrail and closed string, parallel to the pitch
    const len = Math.hypot(n * tread * M, n * R);
    const ang = Math.atan2(n * R, n * tread * M) * dir;
    const cx = X(xFrom + (dir * n * tread) / 2);
    const cy = base + (n * R) / 2 + R / 2;
    const slope = (w, h, d, y, z, m) => bag.add(m, new THREE.BoxGeometry(w, h, d).rotateZ(ang).translate(cx, y, z));
    slope(len, 0.05, 0.065, cy + 0.88, Z(mid), dark);
    for (const e of [ya, yb]) slope(len, 0.26, 0.03, cy - 0.12, Z(e), white);
  };
  flight(7, start, -1, 0, 574, 637);
  bag.add(wood, box(X(x0), R * 8 - 0.05, Z(y0), X(landing), R * 8, Z(y1)));
  bag.add(white, box(X(landing) - 0.03, R * 8 - 0.24, Z(y0), X(landing), R * 8 - 0.05, Z(y1)));
  flight(6, landing, 1, R * 8, 645, 703);
  bag.add(white, box(X(x1) - 0.01, MAIN_Y - R, Z(645), X(x1) + 0.01, MAIN_Y - 0.02, Z(703)));
  // newels where the plans show them
  for (const [x, y, base, h] of [[490, 580, 0, 1.15], [490, 641, 0, 1.15], [landing + 4, mid, R * 8, 1.15]]) {
    bag.add(white, box(X(x) - 0.055, base, Z(y) - 0.055, X(x) + 0.055, base + h, Z(y) + 0.055));
    bag.add(dark, box(X(x) - 0.07, base + h, Z(y) - 0.07, X(x) + 0.07, base + h + 0.04, Z(y) + 0.07));
  }
}

// the guard on the main floor, between the foyer and the stair opening
function stairGuard(bag, pal) {
  const white = pal.int('trim', COLORS.trim, { cut: true, rough: 0.6, glow: [0.8, 0.08] });
  const dark = pal.int('rail', 0x4b3526, { cut: true, rough: 0.4, glow: [0.3, 0.1] });
  const x = X(486);
  bag.add(dark, box(x - 0.033, 0.92, Z(573), x + 0.033, 0.97, Z(636)));
  bag.add(white, box(x - 0.02, 0.06, Z(573), x + 0.02, 0.1, Z(636)));
  for (let y = 578; y < 634; y += 6) bag.add(white, box(x - 0.014, 0.1, Z(y) - 0.014, x + 0.014, 0.92, Z(y) + 0.014));
  bag.add(white, box(x - 0.06, 0, Z(640) - 0.06, x + 0.06, 1.1, Z(640) + 0.06));
  bag.add(dark, box(x - 0.075, 1.1, Z(640) - 0.075, x + 0.075, 1.14, Z(640) + 0.075));
}

// ---------------- a level ----------------
export function buildLevel(def) {
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  const pal = new Palette(plane);
  const group = new THREE.Group();
  group.position.y = def.base;
  const bag = new Bag();
  const caps = new Bag();
  const capMat = pal.add(new THREE.MeshStandardMaterial({ color: COLORS.poche, roughness: 0.95 }));
  const chaseMat = pal.add(new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.95 }));
  const level = { ...def, pal, plane, group, doors: [], rooms: new Map(), look: { fade: 1, open: 0, hover: 0, calm: 0 } };
  const ctx = { bag, pal, caps, capMat, doors: level.doors };
  const upper = def.id === 'main';

  for (const w of def.walls) buildWall(w, def, ctx);
  for (const [a, b, c, d] of def.chases) caps.add(chaseMat, box(X(a), -0.02, Z(b), X(c), 0.004, Z(d)));

  const ceilingMat = pal.int('ceiling', 0xf4ecdf, { rough: 1, glow: [1.3, 0.1] });
  const sub = pal.int('sub', 0xffffff, { rough: 0.6, map: floorMap('living'), glow: [0.8, 0.2] });
  if (upper) {
    const { x0, x1, y0, y1 } = STAIR;
    const hole = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const rim = pal.ext('trim', COLORS.trim, { rough: 0.6 });
    bag.add(rim, prism(MAIN_SLAB, -HEIGHTS.floor + 0.02, -0.02, [hole]));
    bag.add(sub, flat(MAIN_SLAB, -0.004, { holes: [hole] }));
    bag.add(ceilingMat, flat(MAIN_SLAB, -HEIGHTS.floor + 0.005, { holes: [hole], down: true }));
    // garage and porch slabs, each a step down
    const conc = pal.ext('slab', 0xffffff, { map: 'concrete' });
    bag.add(conc, box(X(47), -HEIGHTS.garageStep - 0.2, Z(712), X(449), -HEIGHTS.garageStep - 0.01, Z(1086)));
    const stone = pal.ext('stone', 0xffffff, { map: 'stone', rough: 0.95 });
    bag.add(stone, box(X(449), -0.55, Z(785), X(987), -0.16, Z(921)));
    bag.add(conc, box(X(449), -0.16, Z(785), X(989), -0.105, Z(923)));
    for (const [x, y] of PORCH_POSTS) post(bag, pal, x, y, -0.1, 2.05, 17, 9.5, true);
    stairGuard(bag, pal);
    porchLife(bag, pal);
  } else {
    bag.add(sub, prism([[47, 249], [984, 249], [984, 914], [449, 914], [449, 1085], [47, 1085]], -0.25, -0.004));
    buildStair(bag, pal);
    const stone = pal.ext('stone', 0xffffff, { map: 'stone', rough: 0.95 });
    const coping = pal.ext('coping', 0xcfc6b8, { rough: 0.85 });
    const pr = (r, h) => {
      bag.add(stone, box(X(r[0]), -0.4, Z(r[1]), X(r[2]), h, Z(r[3])));
      caps.add(capMat, box(X(r[0]), -0.015, Z(r[1]), X(r[2]), 0.012, Z(r[3])));
    };
    const top = HEIGHTS.lower;
    pr(SIDE_WALL, top);
    PIERS.forEach((p) => pr(p, top));
    WING_WALLS.forEach((r) => {
      bag.add(stone, box(X(r[0]), -0.4, Z(r[1]), X(r[2]), 1.0, Z(r[3])));
      bag.add(coping, box(X(r[0]) - 0.04, 1.0, Z(r[1]) - 0.04, X(r[2]) + 0.04, 1.07, Z(r[3])));
    });
    for (const [x, y] of REAR_POSTS) post(bag, pal, x, y, -0.08, top, 17, 9.5, true);
  }

  // corner boards, where two clad walls meet
  const corners = upper
    ? [[47, 249], [984, 249], [984, 785], [47, 1086], [449, 1086], [349, 216], [717, 216]]
    : [];
  const trimX = pal.ext('trim', COLORS.trim, { rough: 0.6 });
  // the sunroom's corner piers, L-shaped on the plan
  if (upper) for (const r of [[55, 8, 80, 14.5], [55, 8, 64, 30], [259, 8, 282, 14.5], [275, 8, 282, 30]]) {
    bag.add(trimX, box(X(r[0]), -HEIGHTS.floor - 0.22, Z(r[1]), X(r[2]), def.height, Z(r[3])));
    caps.add(capMat, box(X(r[0]), -0.015, Z(r[1]), X(r[2]), 0.0125, Z(r[3])));
  }
  for (const [x, y] of corners) {
    const c = 0.065;
    const ox = X(x) + (x < 400 ? 0.02 : -0.02);
    const oz = Z(y) + (y < 640 ? 0.02 : -0.02);
    bag.add(trimX, box(ox - c, -HEIGHTS.floor - 0.22, oz - c, ox + c, def.height, oz + c));
  }
  // band board along the floor line
  if (upper) for (const w of def.walls) if (w.out) { const f = frameOf(w); bag.add(trimX, f.make(f.u0 - 0.03, f.u1 + 0.03, -HEIGHTS.floor - 0.24, -HEIGHTS.floor - 0.04, 0, 0.055)); }

  // rooms: one finished floor each so a room can light up on its own
  const hits = [];
  for (const r of def.rooms) {
    const drop = r.drop || 0;
    const map = floorMap(r.kind);
    const stoneLike = ['bath', 'hall', 'kitchen'].includes(r.kind);
    const outdoor = r.id === 'porch';
    const mat = pal.add(new THREE.MeshStandardMaterial({
      map, color: 0xffffff, roughness: stoneLike ? 0.32 : 0.6, emissive: outdoor ? 0xffffff : 0xffd9b0, emissiveMap: map, emissiveIntensity: 0.4,
    }), { glow: outdoor ? [0.12, 0.2] : [0.85, 0.2] });
    const floor = new THREE.Mesh(flat(r.poly, 0.012 - drop), mat);
    floor.receiveShadow = true;
    group.add(floor);
    if (r.quiet) continue;
    r.area = polyArea(r.poly);
    const entry = { room: r, mat, base: new THREE.Color(0xffffff), hover: 0, selected: 0, dim: 0 };
    const hit = new THREE.Mesh(prism(r.poly, -drop, OPEN_CUT), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.roomId = r.id;
    group.add(hit);
    hits.push(hit);
    const pts = [...r.poly, r.poly[0]].map(([x, y]) => new THREE.Vector3(X(x), 0.03 - drop, Z(y)));
    entry.outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: COLORS.brass, transparent: true, opacity: 0 }));
    group.add(entry.outline);

    const [bx0, by0, bx1, by1] = r.box;
    r.center = [X((bx0 + bx1) / 2), Z((by0 + by1) / 2)];
    r.span = [(bx1 - bx0) * M, (by1 - by0) * M];
    r.sizeText = r.size ? (r.printed ?? r.size).join(' × ') : `${feet(bx1 - bx0)} × ${feet(by1 - by0)}`;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'room-label';
    el.dataset.room = r.id;
    el.innerHTML = `<span class="room-label__name">${r.label || r.name}</span><span class="room-label__area">${fmtArea(r.area)}</span>`;
    el.setAttribute('aria-label', `${r.name}, ${fmtArea(r.area)}`);
    entry.labelEl = el;
    entry.label = new CSS2DObject(el);
    entry.label.position.set(r.center[0], OPEN_CUT + 0.15, r.center[1]);
    group.add(entry.label);

    entry.dims = new THREE.Group();
    const text = r.size || [feet(bx1 - bx0), feet(by1 - by0)];
    entry.dims.add(dimension([X(bx0), Z(by1)], [X(bx1), Z(by1)], [0, -1], 0.4, text[0], 0.05 - drop));
    entry.dims.add(dimension([X(bx1), Z(by0)], [X(bx1), Z(by1)], [-1, 0], 0.4, text[1], 0.05 - drop));
    entry.dims.visible = false;
    group.add(entry.dims);
    level.rooms.set(r.id, entry);
  }

  const roomAt = (x, y) => def.rooms.find((r) => inPoly(r.poly, x, y));
  const furniture = new THREE.Group();
  placeItems(def.items, pal, furniture, roomAt);
  softenRooms(def, pal, furniture);
  bag.absorb(furniture);
  bag.into(group);

  level.caps = new THREE.Group();
  caps.into(level.caps, { cast: false });
  level.caps.visible = false;
  group.add(level.caps);
  for (const d of level.doors) group.add(d.leaf);

  // a thin frame of light around the level, for hover
  const halo = haloFrame(upper ? CEILING : [[47, 249], [984, 249], [984, 785], [449, 785], [449, 1086], [47, 1086]], upper ? [-0.12, def.height] : [0.12, def.height - 0.1]);
  group.add(halo.mesh);
  level.halo = halo;

  // what the pointer hits while the house is closed
  const solidHit = new THREE.Mesh(
    upper ? prism(CEILING, -0.3, def.height + 2.6) : prism([[47, 249], [984, 249], [984, 785], [47, 785]], 0, def.height),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  solidHit.userData.level = def.n;
  group.add(solidHit);
  level.hit = solidHit;
  level.hits = hits;
  level.labelEls = [];
  group.traverse((o) => { if (o.isCSS2DObject) level.labelEls.push(o.element); });
  return level;
}

// a stone-based post with a square timber shaft, sized from the two squares on the plan
function post(bag, pal, x, y, y0, y1, outer, inner, stoneBase) {
  const [cx, cz] = [X(x), Z(y)];
  const a = (outer / 2) * M;
  const b = (inner / 2) * M;
  const t = pal.ext('trim', COLORS.trim, { rough: 0.6 });
  if (stoneBase) {
    bag.add(pal.ext('stone', 0xffffff, { map: 'stone', rough: 0.95 }), box(cx - a, y0, cz - a, cx + a, y0 + 0.85, cz + a));
    bag.add(pal.ext('coping', 0xcfc6b8, { rough: 0.85 }), box(cx - a - 0.03, y0 + 0.85, cz - a - 0.03, cx + a + 0.03, y0 + 0.91, cz + a + 0.03));
  }
  bag.add(t, box(cx - b, y0 + 0.91, cz - b, cx + b, y1, cz + b));
  bag.add(t, box(cx - b - 0.03, y1 - 0.12, cz - b - 0.03, cx + b + 0.03, y1, cz + b + 0.03));
}

// not on the plans: rugs, a few plants and the porch lights
function softenRooms(def, pal, group) {
  const rug = (x, y, w, d, c, rot = 0) => {
    for (const [k, col, h] of [[0, c, 0.022], [0.12, new THREE.Color(c).multiplyScalar(1.18).getHex(), 0.025]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * M - k * 2, 0.012, d * M - k * 2), pal.mat(col, 1));
      m.position.set(X(x), h, Z(y));
      m.rotation.y = rot;
      group.add(m);
    }
  };
  const plant = (x, y, s = 1) => {
    const add = (geo, c, yy, dx = 0, dz = 0) => { const m = new THREE.Mesh(geo, pal.mat(c, 0.9)); m.position.set(X(x) + dx, yy, Z(y) + dz); group.add(m); };
    add(new THREE.CylinderGeometry(0.16 * s, 0.12 * s, 0.34 * s, 20), 0xd5cbbb, 0.17 * s);
    for (const [dx, h, dz, r] of [[0, 0.82, 0, 0.26], [0.12, 0.66, 0.09, 0.19], [-0.1, 0.7, -0.08, 0.2], [0.02, 1.02, -0.03, 0.17]]) add(new THREE.IcosahedronGeometry(r * s, 2), 0x46653a, h * s, dx * s, dz * s);
  };
  if (def.id === 'main') {
    rug(566, 385, 150, 190, 0xb9ab97); rug(415.5, 374, 110, 160, 0x9c8f80); rug(885, 374, 120, 160, 0xc2b5a4); rug(683, 690, 150, 120, 0x8c5a45); rug(168, 103, 120, 120, 0xa89f8c);
    rug(533, 640, 60, 110, 0x7d6a58);
    plant(379, 239, 0.95); plant(686, 239, 0.95); plant(86, 226, 1); plant(957, 268, 0.9); plant(598, 556, 0.8);
  } else {
    rug(585, 374, 170, 170, 0x8f8472); rug(427, 374, 110, 110, 0xa89f8c); rug(150, 374, 130, 140, 0xb3a693); rug(880, 374, 130, 140, 0xc2b5a4); rug(530, 725, 90, 70, 0x8c5a45);
    plant(369, 273, 1); plant(334, 280, 1); plant(772, 272, 0.9); plant(468, 756, 0.7);
  }
}

function porchLife(bag, pal) {
  // wall lanterns beside the front door and the garage doors
  const iron = pal.ext('frame', COLORS.frame, { rough: 0.4, metal: 0.2 });
  const lamp = pal.get('lantern', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.4).multiplyScalar(2.6) }), { cut: true });
  for (const [x, y] of [[487, 785], [600, 785], [65, 1086], [248, 1086], [432, 1086]]) {
    const [cx, cz] = [X(x), Z(y) + 0.13];
    bag.add(iron, box(cx - 0.05, 1.62, cz - 0.1, cx + 0.05, 1.86, cz - 0.08));
    bag.add(iron, box(cx - 0.08, 1.92, cz - 0.08, cx + 0.08, 1.96, cz + 0.08));
    bag.add(iron, box(cx - 0.065, 1.58, cz - 0.065, cx + 0.065, 1.6, cz + 0.065));
    bag.add(lamp, box(cx - 0.045, 1.6, cz - 0.045, cx + 0.045, 1.92, cz + 0.045));
  }
}

function haloFrame(poly, ys) {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.85, 0.6).multiplyScalar(2.6), toneMapped: false, transparent: true, opacity: 0, depthWrite: false });
  const bag = new Bag();
  const t = 0.025;
  for (const y of ys) poly.forEach(([a, b], i) => {
    const [c, d] = poly[(i + 1) % poly.length];
    bag.add(mat, box(Math.min(X(a), X(c)) - t - 0.1, y - t, Math.min(Z(b), Z(d)) - t - 0.1, Math.max(X(a), X(c)) + t + 0.1, y + t, Math.max(Z(b), Z(d)) + t + 0.1));
  });
  const group = new THREE.Group();
  bag.into(group);
  group.visible = false;
  return { mesh: group, mat };
}

// ---------------- roof ----------------
const PITCH = 8 / 12;
const PORCH_PITCH = 0.2;
const INNER_CEILING = [[67, 16], [272, 16], [272, 250], ...CEILING.slice(3, -1), [67, 250]];
const OV = 25; // overhang, plan pixels (about 46 cm)
const ROOF_T = 0.2;

export function buildRoof() {
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  const pal = new Palette(plane);
  const group = new THREE.Group();
  const base = MAIN_Y + HEIGHTS.main;
  group.position.y = base;
  const bag = new Bag();
  const shingle = pal.ext('shingle', COLORS.roof, { map: 'shingle', rough: 0.95, cut: false });
  const trim = pal.ext('trim', COLORS.trim, { rough: 0.6, cut: false });
  const wood = pal.ext('cedar', COLORS.cedar, { map: 'cedar', rough: 0.55, cut: false });
  const batten = pal.ext('batten', COLORS.siding, { map: 'batten', cut: false });

  // One roof plane: `h(x, y)` is its height over any plan point, `run` the distance (px) up from the eave.
  // Every plane shares pitch and eave height, so valleys fall on the plan's 45° lines and meet exactly.
  const slope = (poly, run, along, pitch = PITCH) => {
    const h = (x, y) => run(x, y) * M * pitch;
    const pts = poly.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(pts, []);
    const face = (lift, mat, flip) => {
      const pos = [];
      const uv = [];
      for (const t of tris) {
        const o = [t[0], t[1], t[2]].map((i) => poly[i]);
        const [p, q, r] = o;
        const ccw = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0;
        const ord = ccw !== flip ? [p, q, r] : [p, r, q];
        for (const [x, y] of ord) { pos.push(X(x), h(x, y) + lift, Z(y)); uv.push((along === 'x' ? x : y) * M, run(x, y) * M * Math.hypot(1, pitch)); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      bag.add(mat, g);
    };
    face(ROOF_T, shingle, false);
    face(0, trim, true);
    // fascia and rake boards
    const pos = [];
    const uv = [];
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    poly.forEach(([a, b], i) => {
      const [c, d] = poly[(i + 1) % poly.length];
      const A = [X(a), h(a, b), Z(b)]; const D = [X(c), h(c, d), Z(d)];
      const quad = [A, D, [D[0], D[1] + ROOF_T, D[2]], [A[0], A[1] + ROOF_T, A[2]]];
      // outward: compare against the polygon's middle
      const nx = -(d - b); const ny = c - a;
      const outward = nx * ((a + c) / 2 - cx) + ny * ((b + d) / 2 - cy) > 0;
      const idx = outward ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const k of idx) { pos.push(...quad[k]); uv.push(quad[k][0] + quad[k][2], quad[k][1]); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    bag.add(trim, g);
  };

  const [L, R, F, K] = [47, 984, 785, 249]; // main body: left, right, front, back
  const ridge = (F + K) / 2;
  const garageMid = (47 + 449) / 2;
  const garageTop = F - (449 - 47) / 2; // where the garage ridge runs into the main roof
  const bayMid = (349 + 717) / 2;
  const bayTop = K + (717 - 349) / 2;
  const sunMid = (56 + 283) / 2;
  const sunTop = K + (283 - 56) / 2;

  slope([[L - OV, ridge], [R + OV, ridge], [R + OV, F], [449, F], [garageMid, garageTop], [L, F], [L - OV, F]], (x, y) => F - y, 'x');
  slope([[L - OV, ridge], [L - OV, K - OV], [L + 0.1, K - OV], [56, K], [sunMid, sunTop], [283 + OV, K - OV], [349 - OV, K - OV], [bayMid, bayTop], [717 + OV, K - OV], [R + OV, K - OV], [R + OV, ridge]], (x, y) => y - K, 'x');
  slope([[449, F], [R + OV, F], [R + OV, 918 + OV], [449, 918 + OV]], (x, y) => F - y, 'x', PORCH_PITCH);
  slope([[garageMid, garageTop], [garageMid, 1086 + OV], [L - OV, 1086 + OV], [L - OV, F], [L, F]], (x) => x - 47, 'y');
  slope([[garageMid, garageTop], [449, F], [449 + OV, F], [449 + OV, 1086 + OV], [garageMid, 1086 + OV]], (x) => 449 - x, 'y');
  slope([[bayMid, bayTop], [349 - OV, K - OV], [349 - OV, 216 - OV], [bayMid, 216 - OV]], (x) => x - 349, 'y');
  slope([[bayMid, bayTop], [bayMid, 216 - OV], [717 + OV, 216 - OV], [717 + OV, K - OV]], (x) => 717 - x, 'y');
  slope([[sunMid, sunTop], [56, K], [56 - OV, K], [56 - OV, 7 - OV], [sunMid, 7 - OV]], (x) => x - 56, 'y');
  slope([[sunMid, sunTop], [sunMid, 7 - OV], [283 + OV, 7 - OV], [283 + OV, K - OV]], (x) => 283 - x, 'y');

  // ridge caps
  const cap = (x0, y0, x1, y1, rise) => bag.add(shingle, box(X(x0) - (x0 === x1 ? 0.1 : 0), rise + ROOF_T - 0.05, Z(y0) - (y0 === y1 ? 0.1 : 0), X(x1) + (x0 === x1 ? 0.1 : 0), rise + ROOF_T + 0.035, Z(y1) + (y0 === y1 ? 0.1 : 0)));
  const mainRise = ((F - K) / 2) * M * PITCH;
  const gRise = ((449 - 47) / 2) * M * PITCH;
  const bRise = ((717 - 349) / 2) * M * PITCH;
  const sRise = ((283 - 56) / 2) * M * PITCH;
  cap(L - OV, ridge, R + OV, ridge, mainRise);
  cap(garageMid, garageTop, garageMid, 1086 + OV, gRise);
  cap(bayMid, 216 - OV, bayMid, bayTop, bRise);
  cap(sunMid, 7 - OV, sunMid, sunTop, sRise);

  // gable walls
  const gable = (axis, at, a, b, rise, sign, mat = batten) => {
    const U = axis === 'x' ? Z : X; // the wall's own horizontal axis
    const [u0, u1] = [U(a), U(b)];
    const s = new THREE.Shape([new THREE.Vector2(u0, -0.02), new THREE.Vector2(u1, -0.02), new THREE.Vector2((u0 + u1) / 2, rise)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false });
    if (axis === 'x') g.rotateY(-Math.PI / 2).scale(1, 1, 1).translate(X(at) + (sign > 0 ? 0.06 : 0.05), 0, 0);
    else g.translate(0, 0, Z(at) + (sign > 0 ? -0.05 : -0.05));
    bag.add(mat, g);
  };
  gable('x', L, K, F, mainRise, -1);
  gable('x', R, K, F, mainRise, 1);
  gable('z', 1086, 47, 449, gRise, 1);
  gable('z', 216, 349, 717, bRise, -1);
  gable('z', 14, 56, 283, sRise, -1);
  // frieze boards under the gables, a louvred vent in each big one
  bag.add(trim, box(X(47) - 0.02, -0.1, Z(1086), X(449) + 0.02, 0.08, Z(1086) + 0.08));
  bag.add(trim, box(X(349) - 0.02, -0.1, Z(216) - 0.08, X(717) + 0.02, 0.08, Z(216)));
  bag.add(trim, box(X(56), -0.12, Z(14) - 0.08, X(283), 0.06, Z(14)));
  for (const x of [L, R]) { const s = x === L ? -1 : 1; bag.add(trim, box(X(x) - (s < 0 ? 0.08 : 0), -0.1, Z(K), X(x) + (s > 0 ? 0.08 : 0), 0.08, Z(F))); }
  const vent = (axis, at, c, y, sign) => {
    const add = (m, u0, u1, y0, y1, d) => {
      const [p, q] = sign > 0 ? [0.04, 0.04 + d] : [-0.04 - d, -0.04];
      bag.add(m, axis === 'x' ? box(X(at) + p, y0, Z(c) + u0, X(at) + q, y1, Z(c) + u1) : box(X(c) + u0, y0, Z(at) + p, X(c) + u1, y1, Z(at) + q));
    };
    const iron = pal.ext('frame', COLORS.frame, { rough: 0.5, cut: false });
    add(trim, -0.36, 0.36, y - 0.08, y + 0.86, 0.05);
    add(iron, -0.28, 0.28, y, y + 0.78, 0.06);
    for (let i = 0; i < 7; i++) add(trim, -0.28, 0.28, y + 0.04 + i * 0.11, y + 0.075 + i * 0.11, 0.075);
  };
  vent('z', 1086, garageMid, 0.42, 1);
  vent('x', L, ridge, 1.35, -1);
  vent('x', R, ridge, 1.35, 1);
  vent('z', 216, bayMid, 0.3, -1);

  // timber trusses in the street and garden gables
  const truss = (y, a, b, rise, sign) => {
    const z = Z(y) + sign * 0.36;
    const cx = X((a + b) / 2);
    const half = ((b - a) / 2) * M;
    const yc = rise * 0.66;
    const w = half * (1 - yc / rise) + 0.05;
    bag.add(wood, box(cx - w, yc - 0.08, z - 0.05, cx + w, yc + 0.08, z + 0.05));
    bag.add(wood, box(cx - 0.07, yc - 0.12, z - 0.045, cx + 0.07, rise + 0.02, z + 0.045));
  };
  truss(1086, 47, 449, gRise, 1);
  truss(216, 349, 717, bRise, -1);
  truss(9, 56, 283, sRise, -1);

  // porch beam on its posts, with small downlights
  const beamY = (y) => (F - y) * M * PORCH_PITCH;
  bag.add(trim, box(X(449), beamY(895) - 0.32, Z(895), X(975), beamY(909) + 0.02, Z(909)));
  bag.add(trim, box(X(960), beamY(895) - 0.32, Z(785), X(974), beamY(895) - 0.02, Z(895)));
  const can = pal.lamp(2.4);
  for (const x of [532, 683, 867]) {
    const y = 840;
    bag.add(can, new THREE.CylinderGeometry(0.06, 0.06, 0.012, 20).translate(X(x), beamY(y) - 0.012, Z(y)));
  }

  // chimney, directly over the two fireplaces drawn one above the other
  const stone = pal.ext('stone', 0xffffff, { map: 'stone', rough: 0.95, cut: false });
  const chTop = mainRise + 0.95;
  bag.add(stone, box(X(698), 0.6, Z(338), X(741), chTop, Z(410)));
  bag.add(pal.ext('coping', 0xcfc6b8, { rough: 0.85, cut: false }), box(X(698) - 0.07, chTop, Z(338) - 0.07, X(741) + 0.07, chTop + 0.1, Z(410) + 0.07));
  for (const z of [358, 390]) bag.add(pal.ext('flue', 0x8c5438, { rough: 0.9, cut: false }), new THREE.CylinderGeometry(0.11, 0.13, 0.32, 20).translate(X(719.5), chTop + 0.26, Z(z)));

  // the main floor's ceiling goes up with the roof
  bag.add(pal.int('ceiling', 0xf4ecdf, { rough: 1, glow: [1.3, 1.3] }), flat(INNER_CEILING, -0.012, { down: true }));
  bag.add(trim, flat(CEILING, -0.004, { down: true })); // soffit where the sunroom's roof oversails its walls
  bag.into(group);
  return { n: 3, id: 'roof', base, group, pal, plane, look: { fade: 1, open: 0, hover: 0, calm: 0 } };
}

export function buildHouse() {
  const group = new THREE.Group();
  const levels = LEVELS.map(buildLevel);
  const roof = buildRoof();
  for (const l of [...levels, roof]) group.add(l.group);
  return { group, levels, roof };
}

// fade 1 = as built, 0 = lifted away · calm 1 = evening glow turned down for a plan view · open 1 = cut at 1.35 m for the plan view · hover 1 = outlined
export function applyLook(l) {
  const { fade, open, hover, calm } = l.look;
  l.pal.look(fade, calm);
  l.group.visible = fade > 0.01;
  if (!l.height) return;
  const cut = l.height + 0.05 + (OPEN_CUT - l.height - 0.05) * open;
  l.plane.constant = open > 0.001 ? l.group.position.y + cut : 1e4;
  l.caps.visible = open > 0.02;
  l.caps.position.y = cut;
  for (const d of l.doors) d.leaf.rotation.y = d.shut + d.swing * open;
  l.halo.mat.opacity = hover * fade;
  l.halo.mesh.visible = hover * fade > 0.01;
}
