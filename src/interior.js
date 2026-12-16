// A level's cutaway: room floors, walls cut at 1.35 m with a dark section cap (poché, as on a plan),
// furniture blocks and a label per room. Built on demand when a level is opened.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { PALETTE } from './stage.js';
import { SLAB_TOP } from './tower.js';
import { footprint } from './layouts.js';

const WALL_H = 1.35;
const WALL_T = 0.14;
const FLOOR_T = 0.04;

const FLOOR_TONES = {
  living: 0x9c8166, // oak
  study: 0x927659,
  hall: 0xd6cbb8, // travertine
  bedroom: 0xa48a6f,
  kitchen: 0xcfc7ba, // honed stone
  bath: 0xdcd6cc,
  dressing: 0x977b5f,
  terrace: 0x8a6a4c, // teak deck
  core: 0x5a524a,
};

// [colour, roughness, metalness]
const FURNITURE = {
  sofa: [0x7f8c7f, 0.9, 0], // sage linen
  bed: [0xf3efe8, 0.85, 0],
  table: [0x5b4130, 0.55, 0], // walnut
  counter: [0xebe7e0, 0.25, 0], // marble
  chair: [0x8b5a3c, 0.6, 0], // cognac leather
  cabinet: [0x5b4130, 0.55, 0],
  bath: [0xfbf9f5, 0.2, 0],
  lounger: [0xe9e2d6, 0.85, 0],
  planter: [0x4b3a2a, 0.4, 0.7],
};

const tmpColor = new THREE.Color();
const BRASS = new THREE.Color(PALETTE.brass);


// A drawing-style dimension string: hairline with 45° ticks and extension lines, label at the middle.
// a, b: [x, z] endpoints of the measured edge; n: [x, z] unit normal pointing to where the string sits.
const DIM_MAT = new THREE.LineBasicMaterial({ color: PALETTE.brass });
function dimension(a, b, n, off, text, y) {
  const g = new THREE.Group();
  const p = (pt, k) => new THREE.Vector3(pt[0] + n[0] * k, y, pt[1] + n[1] * k);
  const [a1, b1] = [p(a, off), p(b, off)];
  const dir = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize();
  const tick = new THREE.Vector3(dir.x + n[0], 0, dir.z + n[1]).normalize().multiplyScalar(0.28);
  const pts = [
    a1, b1,
    p(a, off * 0.25), p(a, off + Math.sign(off) * 0.25),
    p(b, off * 0.25), p(b, off + Math.sign(off) * 0.25),
    a1.clone().sub(tick), a1.clone().add(tick),
    b1.clone().sub(tick), b1.clone().add(tick),
  ];
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), DIM_MAT));
  const el = document.createElement('span');
  el.className = 'dim-label';
  el.textContent = text;
  const label = new CSS2DObject(el);
  label.position.copy(a1).lerp(b1, 0.5).add(new THREE.Vector3(n[0], 0, n[1]).multiplyScalar(0.55));
  g.add(label);
  return g;
}
const metres = (v) => `${v.toFixed(1)} m`;

export function buildInterior(layout) {
  const group = new THREE.Group();
  group.position.y = SLAB_TOP;
  const rooms = new Map();
  const walls = [];
  const furniture = [];

  // room floors + hit volumes + outlines + labels
  for (const r of layout.rooms) {
    const [x0, z0, x1, z1] = r.rect;
    const [w, d] = r.dims;
    const [cx, cz] = r.center;
    // a little emissive stands in for the apartment's own lighting, so the plan reads warm even in shade
    const tone = FLOOR_TONES[r.kind] ?? 0xd0c8ba;
    const mat = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.75, emissive: tone, emissiveIntensity: 0.28 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, FLOOR_T, d - 0.02), mat);
    floor.position.set(cx, FLOOR_T / 2, cz);
    floor.receiveShadow = true;
    group.add(floor);

    const entry = { room: r, floor, mat, base: new THREE.Color(mat.color), hover: 0, selected: 0, dim: 0 };

    if (r.kind === 'core') {
      // lifts and stair: two shaft outlines in plaster with section caps, no label
      for (const [sx, sw] of [[x0 + w * 0.27, w * 0.42], [x1 - w * 0.25, w * 0.38]]) {
        const shaft = new THREE.Mesh(
          new THREE.BoxGeometry(sw, 0.9, d * 0.7).translate(0, 0.45, 0),
          new THREE.MeshStandardMaterial({ color: 0x8f8579, roughness: 0.8 }),
        );
        shaft.position.set(sx, 0, cz - d * 0.08);
        shaft.castShadow = true;
        group.add(shaft);
        walls.push(shaft);
      }
      rooms.set(r.id, entry);
      continue;
    }

    const hit = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(cx, WALL_H / 2, cz);
    hit.userData.roomId = r.id;
    group.add(hit);
    entry.hit = hit;

    // brass outline, shown on hover/selection
    const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, z]) => new THREE.Vector3(x, FLOOR_T + 0.02, z));
    const outline = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: PALETTE.brass, transparent: true, opacity: 0 }),
    );
    group.add(outline);
    entry.outline = outline;

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'room-label';
    el.dataset.room = r.id;
    el.innerHTML = `<span class="room-label__name">${r.name}</span><span class="room-label__area">${fmtArea(r.area)}</span>`;
    el.setAttribute('aria-label', `${r.name}, ${fmtArea(r.area)}`);
    const label = new CSS2DObject(el);
    label.position.set(cx, WALL_H + 0.2, cz);
    group.add(label);
    entry.label = label;
    entry.labelEl = el;

    // the room's own dimensions, drawn inside its south and east edges when it is selected
    entry.dims = new THREE.Group();
    entry.dims.add(dimension([x0, z1], [x1, z1], [0, -1], 0.55, metres(w), FLOOR_T + 0.03));
    entry.dims.add(dimension([x1, z0], [x1, z1], [-1, 0], 0.55, metres(d), FLOOR_T + 0.03));
    entry.dims.visible = false;
    group.add(entry.dims);
    if (r.area < 13) el.classList.add('is-minor');

    rooms.set(r.id, entry);
  }

  // overall plate dimensions, outside the street and east façades
  const [fx0, fz0, fx1, fz1] = footprint;
  const plate = new THREE.Group();
  plate.add(dimension([fx0, fz1], [fx1, fz1], [0, 1], 1.6, metres(fx1 - fx0), 0.02));
  plate.add(dimension([fx0, fz0], [fx0, fz1], [-1, 0], 1.6, metres(fz1 - fz0), 0.02));
  group.add(plate);

  // walls (plaster) with a dark section cap
  const wallMat = new THREE.MeshStandardMaterial({ color: PALETTE.plaster, roughness: 0.8, emissive: 0xffe6c4, emissiveIntensity: 0.16 });
  const capMat = new THREE.MeshStandardMaterial({ color: PALETTE.poche, roughness: 0.9 });
  for (const run of layout.walls) {
    const len = run.b - run.a + WALL_T;
    const mid = (run.a + run.b) / 2;
    const sx = run.along === 'x' ? len : WALL_T;
    const sz = run.along === 'x' ? WALL_T : len;
    const geo = new THREE.BoxGeometry(sx, WALL_H, sz);
    geo.translate(0, WALL_H / 2, 0);
    const wall = new THREE.Mesh(geo, wallMat);
    wall.position.set(run.along === 'x' ? mid : run.fixed, 0, run.along === 'x' ? run.fixed : mid);
    wall.castShadow = true;
    wall.receiveShadow = true;
    const capGeo = new THREE.BoxGeometry(sx + 0.005, 0.035, sz + 0.005);
    capGeo.translate(0, WALL_H, 0);
    wall.add(new THREE.Mesh(capGeo, capMat));
    group.add(wall);
    walls.push(wall);
  }

  // furniture: soft rounded blocks, like a model-maker's furniture
  for (const f of layout.furniture) {
    const [w, d] = f.s;
    const h = f.h;
    const [tone, rough, metal] = FURNITURE[f.kind] ?? [0xefe8dc, 0.7, 0];
    const mat = new THREE.MeshStandardMaterial({
      color: tone, roughness: rough, metalness: metal, transparent: true, opacity: 1, emissive: tone, emissiveIntensity: 0.14,
    });
    const geo = new RoundedBoxGeometry(w, h, d, 2, Math.min(0.08, h / 3, w / 4, d / 4));
    geo.translate(0, h / 2, 0);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(f.c[0], FLOOR_T, f.c[1]);
    m.castShadow = true;
    m.receiveShadow = true;
    if (f.kind === 'bed') {
      // pillows along the head end (the long side nearest a wall is unknown; use the shorter dimension's end)
      const alongZ = d >= w;
      const pg = new RoundedBoxGeometry(alongZ ? w * 0.8 : 0.35, 0.14, alongZ ? 0.35 : d * 0.8, 2, 0.05);
      pg.translate(0, h + 0.07, 0);
      const p = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, transparent: true }));
      const sign = alongZ ? Math.sign(-f.c[1]) || 1 : Math.sign(-f.c[0]) || 1;
      // headboard faces the façade: pillows sit on the side away from the plan's centre line
      if (alongZ) p.position.z = (-sign * (d / 2 - 0.3));
      else p.position.x = (-sign * (w / 2 - 0.3));
      p.castShadow = true;
      m.add(p);
    }
    group.add(m);
    furniture.push(m);
  }

  const labelEls = [];
  group.traverse((o) => { if (o.isCSS2DObject) labelEls.push(o.element); });
  return { group, rooms, walls, furniture, plate, labelEls, hits: [...rooms.values()].filter((e) => e.hit).map((e) => e.hit) };
}

// Room tone from three numbers: hover and selected warm it towards brass, dim darkens the rest.
export function applyRoomLook(entry) {
  const { hover, selected, dim } = entry;
  const warm = Math.max(hover * 0.35, selected * 0.5);
  tmpColor.copy(entry.base).lerp(BRASS, warm).multiplyScalar(1 - dim * 0.45);
  entry.mat.color.copy(tmpColor);
  if (entry.outline) entry.outline.material.opacity = Math.max(hover * 0.9, selected);
  if (entry.dims) entry.dims.visible = selected > 0.5;
  if (entry.labelEl) {
    entry.labelEl.classList.toggle('is-hover', hover > 0.5);
    entry.labelEl.classList.toggle('is-selected', selected > 0.5);
    entry.labelEl.classList.toggle('is-dim', dim > 0.5);
  }
}

export const fmtArea = (a) => `${Math.round(a)} m²`;
