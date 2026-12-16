// Turns layouts.json into ready-to-build layouts: resolves mirrored variants,
// computes room areas and derives interior wall runs (with door gaps) from the room rectangles.
import raw from './data/layouts.json';

const STEP = 0.25; // wall grid resolution, metres
const EPS = 1e-6;

const mirrorRect = ([x0, z0, x1, z1]) => [-x1, z0, -x0, z1];

function resolve(id) {
  const src = raw.layouts[id];
  if (!src.mirrorOf) return structuredClone(src);
  const base = resolve(src.mirrorOf);
  const rooms = base.rooms.map((r) => {
    const out = { ...r, rect: mirrorRect(r.rect) };
    if (src.rename?.[r.id]) Object.assign(out, src.rename[r.id]);
    return out;
  });
  const doors = base.doors.map((d) => ({ ...d, at: [-d.at[0], d.at[1]] }));
  const drop = new Set(src.dropFurniture || []);
  const furniture = base.furniture
    .filter((_, i) => !drop.has(i))
    .map((f) => ({ ...f, c: [-f.c[0], f.c[1]] }))
    .concat(src.addFurniture || []);
  return { rooms, doors, furniture, enclosed: base.enclosed && mirrorRect(base.enclosed) };
}

function roomAt(rooms, x, z) {
  return rooms.find((r) => x > r.rect[0] + EPS && x < r.rect[2] - EPS && z > r.rect[1] + EPS && z < r.rect[3] - EPS);
}

function inDoor(doors, along, fixed, t) {
  return doors.some((d) => {
    if (d.along !== along) return false;
    const [dx, dz] = d.at;
    const dFixed = along === 'x' ? dz : dx;
    const dPos = along === 'x' ? dx : dz;
    return Math.abs(dFixed - fixed) < EPS && Math.abs(t - dPos) < d.w / 2 - EPS;
  });
}

// Walls exist on every grid segment with a room on both sides (two different rooms, neither a terrace),
// except inside a door. Segments on the façade or next to the terrace are glass, not walls.
function deriveWalls(rooms, doors) {
  const segs = { x: new Map(), z: new Map() }; // fixed coordinate -> sorted list of segment starts
  const add = (along, fixed, t) => {
    const key = fixed.toFixed(3);
    if (!segs[along].has(key)) segs[along].set(key, new Set());
    segs[along].get(key).add(Math.round(t / STEP));
  };
  for (const r of rooms) {
    const [x0, z0, x1, z1] = r.rect;
    const edges = [
      ['x', z0, x0, x1], ['x', z1, x0, x1],
      ['z', x0, z0, z1], ['z', x1, z0, z1],
    ];
    for (const [along, fixed, a, b] of edges) {
      for (let t = a; t < b - EPS; t += STEP) {
        const mid = t + STEP / 2;
        const [px, pz] = along === 'x' ? [mid, fixed] : [fixed, mid];
        const o = 0.05;
        const s1 = along === 'x' ? roomAt(rooms, px, pz - o) : roomAt(rooms, px - o, pz);
        const s2 = along === 'x' ? roomAt(rooms, px, pz + o) : roomAt(rooms, px + o, pz);
        if (!s1 || !s2 || s1 === s2) continue;
        if (s1.kind === 'terrace' || s2.kind === 'terrace') continue;
        if (inDoor(doors, along, fixed, mid)) continue;
        add(along, fixed, t);
      }
    }
  }
  // merge consecutive grid segments into runs
  const runs = [];
  for (const along of ['x', 'z']) {
    for (const [key, set] of segs[along]) {
      const ks = [...set].sort((a, b) => a - b);
      let start = ks[0];
      let prev = ks[0];
      const flush = () => runs.push({ along, fixed: +key, a: start * STEP, b: (prev + 1) * STEP });
      for (let i = 1; i < ks.length; i++) {
        if (ks[i] !== prev + 1) { flush(); start = ks[i]; }
        prev = ks[i];
      }
      if (ks.length) flush();
    }
  }
  return runs;
}

const area = ([x0, z0, x1, z1]) => (x1 - x0) * (z1 - z0);

export const footprint = raw.footprint;

export const layouts = Object.fromEntries(
  Object.keys(raw.layouts).map((id) => {
    const l = resolve(id);
    for (const r of l.rooms) {
      r.area = area(r.rect);
      r.dims = [r.rect[2] - r.rect[0], r.rect[3] - r.rect[1]];
      r.center = [(r.rect[0] + r.rect[2]) / 2, (r.rect[1] + r.rect[3]) / 2];
    }
    l.walls = deriveWalls(l.rooms, l.doors);
    l.interior = l.rooms.filter((r) => r.kind !== 'core' && r.kind !== 'terrace').reduce((s, r) => s + r.area, 0);
    l.outdoor = l.rooms.filter((r) => r.kind === 'terrace').reduce((s, r) => s + r.area, 0);
    l.selectable = l.rooms.filter((r) => r.kind !== 'core');
    return [id, l];
  }),
);
