// Furnishing for the opened floor: procedural floor finishes, rugs, light pools and furniture built from
// parts (cushions, frames, legs, lamps) instead of single blocks. Pieces are laid out from the layout's
// footprints and turn their back to the nearest wall, so mirrored layouts furnish themselves correctly.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------- floor finishes (canvas textures, generated once) ----------------
// Each texture covers `size` metres square; rooms repeat it to their own dimensions.
let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function canvas(px, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  draw(c.getContext('2d'), px);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const shade = (hex, k) => {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `rgb(${Math.min(255, c.r * 255) | 0},${Math.min(255, c.g * 255) | 0},${Math.min(255, c.b * 255) | 0})`;
};

function planks(base, plankW, gap) {
  return (g, px) => {
    const pw = px * plankW;
    for (let x = 0; x < px; x += pw) {
      let y = -rnd() * px;
      while (y < px) {
        const len = px * (0.45 + rnd() * 0.45);
        g.fillStyle = shade(base, 0.82 + rnd() * 0.3);
        g.fillRect(x, y, pw, len);
        // grain: faint streaks along the plank
        g.globalAlpha = 0.08;
        for (let k = 0; k < 6; k++) {
          g.fillStyle = rnd() > 0.5 ? '#000' : '#fff';
          g.fillRect(x + rnd() * pw, y, 1 + rnd() * 2, len);
        }
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(30,18,10,0.55)';
        g.fillRect(x, y, pw, gap);
        y += len;
      }
      g.fillStyle = 'rgba(30,18,10,0.6)';
      g.fillRect(x, 0, gap, px);
    }
  };
}

function tiles(base, n, grout, veins = 0) {
  return (g, px) => {
    const s = px / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        g.fillStyle = shade(base, 0.94 + rnd() * 0.1);
        g.fillRect(i * s, j * s, s, s);
        // mottling
        for (let k = 0; k < 40; k++) {
          g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '90,80,70'},0.05)`;
          const r = 4 + rnd() * s * 0.15;
          g.beginPath(); g.arc(i * s + rnd() * s, j * s + rnd() * s, r, 0, Math.PI * 2); g.fill();
        }
      }
    }
    // marble veins across tiles
    for (let v = 0; v < veins; v++) {
      g.strokeStyle = `rgba(120,110,100,${0.25 + rnd() * 0.25})`;
      g.lineWidth = 1 + rnd() * 2;
      g.beginPath();
      let x = rnd() * px; let y = 0;
      g.moveTo(x, y);
      while (y < px) { x += (rnd() - 0.5) * 60; y += 20 + rnd() * 40; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = grout;
    for (let i = 0; i <= n; i++) { g.fillRect(i * s - 1, 0, 2, px); g.fillRect(0, i * s - 1, px, 2); }
  };
}

const FINISHES = {};
export function floorFinish(kind) {
  const key = kind;
  if (!FINISHES[key]) {
    const make = {
      living: () => ({ map: canvas(1024, planks(0xc2a27c, 0.09, 2)), size: 2.0 }),
      study: () => ({ map: canvas(1024, planks(0xa8875f, 0.09, 2)), size: 2.0 }),
      bedroom: () => ({ map: canvas(1024, planks(0xcbb08c, 0.09, 2)), size: 2.0 }),
      dressing: () => ({ map: canvas(1024, planks(0xb39470, 0.09, 2)), size: 2.0 }),
      hall: () => ({ map: canvas(1024, tiles(0xd8ccb6, 3, 'rgba(150,135,115,0.8)')), size: 2.4 }),
      kitchen: () => ({ map: canvas(1024, tiles(0xcfc6b6, 3, 'rgba(140,128,112,0.8)')), size: 1.8 }),
      bath: () => ({ map: canvas(1024, tiles(0xe9e5de, 2, 'rgba(170,160,150,0.7)', 10)), size: 2.4 }),
      terrace: () => ({ map: canvas(1024, planks(0x8e6a48, 0.06, 4)), size: 1.6 }),
    }[kind];
    FINISHES[key] = make ? make() : null;
  }
  const f = FINISHES[key];
  if (!f) return null;
  return f;
}

// ---------------- light pools (downlights) ----------------
let poolTex = null;
function poolTexture() {
  if (poolTex) return poolTex;
  poolTex = canvas(128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.4)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
  poolTex.colorSpace = THREE.NoColorSpace;
  return poolTex;
}

// ---------------- furniture ----------------
const P = {
  boucle: 0xd8cfc0, velvet: 0x34503f, sage: 0x8a9583, linen: 0xe8e0d2, white: 0xf6f3ee, throwRust: 0xa4583a,
  ochre: 0xc79a45, navy: 0x2f3d58, walnut: 0x5b4130, oak: 0xb08d68, marble: 0xeeeae3, nero: 0x2b2927,
  brass: 0xc9a36b, leather: 0x8b5a3c, steel: 0x8e9196, leaf: 0x3d5c33, leaf2: 0x56794a, pot: 0xd5cbbb,
  terracotta: 0xa86f4c, teak: 0x8a6a4c, water: 0x9fcbd6, glass: 0xa9c4cc, lacquer: 0xe9e4dc, upholstery: 0x8f8374,
};

// The kit: materials made per interior (so each opened floor can fade on its own) and tiny shape helpers.
export function createKit() {
  const mats = [];
  const cache = new Map();
  const mat = (color, rough = 0.7, metal = 0, glow = 0.12) => {
    const key = `${color}|${rough}|${metal}|${glow}`;
    if (!cache.has(key)) {
      const m = new THREE.MeshStandardMaterial({
        color, roughness: rough, metalness: metal, emissive: color, emissiveIntensity: glow, transparent: true, opacity: 1,
      });
      cache.set(key, m);
      mats.push(m);
    }
    return cache.get(key);
  };
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.82, 0.58).multiplyScalar(1.9), transparent: true, opacity: 1 });
  mats.push(lampMat);
  const poolMats = new Map();
  const poolMat = (strength) => {
    if (!poolMats.has(strength)) {
      const m = new THREE.MeshBasicMaterial({
        map: poolTexture(), color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(strength),
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 1,
      });
      poolMats.set(strength, m);
      mats.push(m);
    }
    return poolMats.get(strength);
  };

  const add = (g, geo, m, x, y, z, { cast = true } = {}) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  // rounded box sitting on y (its base), centred on x/z
  const rb = (g, w, h, d, m, x, y, z, r = 0.05) => {
    const geo = new RoundedBoxGeometry(w, h, d, 2, Math.max(0.005, Math.min(r, h / 2.2, w / 2.2, d / 2.2)));
    return add(g, geo, m, x, y + h / 2, z);
  };
  const bx = (g, w, h, d, m, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
  const cyl = (g, rt, rbm, h, m, x, y, z, seg = 20) => add(g, new THREE.CylinderGeometry(rt, rbm, h, seg), m, x, y + h / 2, z);
  const blob = (g, r, m, x, y, z) => add(g, new THREE.IcosahedronGeometry(r, 1), m, x, y, z);

  return { mats, mat, lampMat, poolMat, add, rb, bx, cyl, blob };
}

// Pieces are built in a local frame: width along x, depth along z, back against -z, floor at y = 0.
export const B = {
  sofa(k, g, w, d, h, o) {
    const fabric = k.mat(o.room.kind === 'study' || o.room.id === 'media' || o.room.id === 'wine' ? P.velvet : P.boucle, 0.95);
    k.rb(g, w, 0.12, d, k.mat(P.nero, 0.6), 0, 0, 0, 0.02); // plinth
    const arm = 0.2;
    k.rb(g, arm, 0.62, d, fabric, -w / 2 + arm / 2, 0.1, 0, 0.07);
    k.rb(g, arm, 0.62, d, fabric, w / 2 - arm / 2, 0.1, 0, 0.07);
    k.rb(g, w - arm * 2, 0.34, 0.26, fabric, 0, 0.1, -d / 2 + 0.13, 0.08); // back base
    const n = Math.max(1, Math.round((w - arm * 2) / 0.95));
    const cw = (w - arm * 2) / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + arm + cw * (i + 0.5);
      k.rb(g, cw - 0.03, 0.2, d - 0.3, fabric, x, 0.24, 0.1, 0.08); // seat cushion
      k.rb(g, cw - 0.05, 0.4, 0.2, fabric, x, 0.42, -d / 2 + 0.2, 0.09); // back cushion
    }
    // throw pillows
    const accents = [P.throwRust, P.ochre, P.navy];
    for (const [i, s] of [[0, -1], [1, 1]]) {
      k.rb(g, 0.42, 0.36, 0.14, k.mat(accents[(i + o.i) % 3], 0.9), s * (w / 2 - arm - 0.3), 0.42, -d / 2 + 0.38, 0.06).rotation.x = -0.25;
    }
  },

  bed(k, g, w, d, h, o) {
    const frame = k.mat(P.walnut, 0.55);
    k.rb(g, w, 0.28, d, frame, 0, 0.04, 0, 0.03);
    k.rb(g, w - 0.08, 0.22, d - 0.12, k.mat(P.white, 0.85), 0, 0.3, 0.02, 0.07); // mattress
    k.rb(g, w + 0.06, 0.07, d * 0.68, k.mat(P.linen, 0.95), 0, 0.5, d * 0.16, 0.035); // duvet
    k.rb(g, w + 0.08, 0.075, 0.5, k.mat(P.throwRust, 0.95), 0, 0.5, d / 2 - 0.42, 0.03); // throw at the foot
    k.rb(g, w + 0.3, 1.05, 0.12, k.mat(P.upholstery, 0.95), 0, 0.04, -d / 2 - 0.02, 0.05); // headboard
    for (const s of [-1, 1]) {
      k.rb(g, w * 0.4, 0.16, 0.42, k.mat(P.white, 0.85), s * w * 0.23, 0.52, -d / 2 + 0.34, 0.07);
      k.rb(g, w * 0.36, 0.13, 0.3, k.mat(P.linen, 0.9), s * w * 0.22, 0.54, -d / 2 + 0.62, 0.06);
      // bedside table with a glowing lamp, outside the bed's footprint
      const bx = s * (w / 2 + 0.36);
      k.rb(g, 0.5, 0.5, 0.42, frame, bx, 0, -d / 2 + 0.26, 0.03);
      k.cyl(g, 0.05, 0.07, 0.22, k.mat(P.brass, 0.3, 0.9), bx, 0.5, -d / 2 + 0.26);
      k.cyl(g, 0.11, 0.15, 0.18, k.lampMat, bx, 0.7, -d / 2 + 0.26);
    }
  },

  coffeeTable(k, g, w, d) {
    k.rb(g, w * 0.7, 0.3, d * 0.6, k.mat(P.nero, 0.4), 0, 0, 0, 0.05);
    k.rb(g, w, 0.07, d, k.mat(P.marble, 0.18), 0, 0.3, 0, 0.03);
    k.cyl(g, 0.08, 0.06, 0.22, k.mat(P.terracotta, 0.6), w * 0.25, 0.37, -d * 0.1);
    k.blob(g, 0.13, k.mat(P.leaf2, 0.9), w * 0.25, 0.68, -d * 0.1);
    k.bx(g, 0.34, 0.08, 0.26, k.mat(P.navy, 0.8), -w * 0.2, 0.37, d * 0.1);
    k.bx(g, 0.3, 0.05, 0.24, k.mat(P.ochre, 0.8), -w * 0.2, 0.45, d * 0.1);
  },

  diningTable(k, g, w, d, h, o) {
    const top = k.mat(o.room.kind === 'study' ? P.walnut : P.oak, 0.5);
    k.rb(g, w, 0.05, d, top, 0, h - 0.05, 0, 0.02);
    const legM = k.mat(P.nero, 0.5, 0.3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.bx(g, 0.06, h - 0.05, 0.06, legM, sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12));
    if (o.desk) {
      k.cyl(g, 0.02, 0.02, 0.4, k.mat(P.brass, 0.3, 0.9), w / 2 - 0.25, h, -d / 2 + 0.15, 8);
      k.cyl(g, 0.09, 0.11, 0.1, k.lampMat, w / 2 - 0.25, h + 0.38, -d / 2 + 0.15);
      k.bx(g, 0.5, 0.02, 0.35, k.mat(P.nero, 0.3), -w * 0.1, h, 0);
      chair(k, g, 0, d / 2 + 0.3, 0, k.mat(P.leather, 0.6));
      return;
    }
    // runner and a centrepiece
    const long = w >= d;
    k.bx(g, long ? w * 0.75 : 0.36, 0.005, long ? 0.36 : d * 0.75, k.mat(P.linen, 0.95), 0, h, 0);
    k.cyl(g, 0.09, 0.07, 0.2, k.mat(P.pot, 0.5), 0, h, 0);
    k.blob(g, 0.16, k.mat(P.leaf2, 0.9), 0, h + 0.3, 0);
    // chairs down both long sides
    const len = long ? w : d;
    const n = Math.max(1, Math.floor((len - 0.2) / 0.7));
    const seatM = k.mat(P.boucle, 0.95);
    for (let i = 0; i < n; i++) {
      const t = -len / 2 + len * ((i + 0.5) / n);
      for (const s of [-1, 1]) {
        if (long) chair(k, g, t, s * (d / 2 + 0.28), s > 0 ? 0 : Math.PI, seatM);
        else chair(k, g, s * (w / 2 + 0.28), t, s > 0 ? -Math.PI / 2 : Math.PI / 2, seatM);
      }
    }
  },

  counter(k, g, w, d, h, o) {
    const kind = o.room.kind;
    if (kind === 'bath') {
      // vanity: walnut box, stone top, a basin and a mirror strip on the wall
      k.rb(g, w, h - 0.06, d, k.mat(P.walnut, 0.55), 0, 0, 0, 0.02);
      k.rb(g, w + 0.02, 0.06, d + 0.02, k.mat(P.marble, 0.15), 0, h - 0.06, 0, 0.01);
      const along = w >= d ? 'x' : 'z';
      const nb = Math.max(1, Math.round((along === 'x' ? w : d) / 0.9));
      for (let i = 0; i < nb; i++) {
        const t = ((i + 0.5) / nb - 0.5) * (along === 'x' ? w : d);
        k.rb(g, 0.44, 0.12, 0.34, k.mat(P.white, 0.2), along === 'x' ? t : 0, h, along === 'x' ? 0.03 : t, 0.06);
      }
      return;
    }
    if (kind === 'dressing') {
      k.rb(g, w, h - 0.03, d, k.mat(P.walnut, 0.5), 0, 0, 0, 0.02);
      k.rb(g, w, 0.03, d, k.mat(P.glass, 0.05, 0.2), 0, h - 0.03, 0, 0.01);
      k.cyl(g, 0.1, 0.12, 0.25, k.lampMat, 0, h, 0);
      return;
    }
    if (kind !== 'kitchen') {
      // wine wall / bar: a dark cabinet with rows of bottles
      k.rb(g, w, h, d, k.mat(P.nero, 0.4), 0, 0, 0, 0.02);
      const bottle = k.mat(0x3b1f1a, 0.25, 0.1);
      for (let x = -w / 2 + 0.08; x < w / 2 - 0.05; x += 0.16) k.cyl(g, 0.035, 0.035, 0.3, bottle, x, h, 0, 8);
      return;
    }
    const island = o.island;
    const body = k.mat(island ? P.walnut : P.lacquer, island ? 0.5 : 0.35);
    k.rb(g, w, h - 0.04, d - (island ? 0 : 0.03), body, 0, 0, island ? 0 : 0.015, 0.015);
    k.rb(g, w + 0.04, 0.04, d + 0.03, k.mat(P.marble, 0.15), 0, h - 0.04, 0, 0.01);
    if (island) {
      // waterfall ends and stools along the front
      for (const s of [-1, 1]) k.bx(g, 0.04, h, d + 0.03, k.mat(P.marble, 0.15), s * (w / 2 + 0.02), 0, 0);
      const n = Math.max(1, Math.floor(w / 0.65));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + w * ((i + 0.5) / n);
        k.cyl(g, 0.02, 0.025, 0.62, k.mat(P.brass, 0.3, 0.9), x, 0, d / 2 + 0.32, 8);
        k.cyl(g, 0.19, 0.17, 0.08, k.mat(P.leather, 0.6), x, 0.62, d / 2 + 0.32);
      }
      k.cyl(g, 0.12, 0.09, 0.14, k.mat(P.pot, 0.5), w * 0.3, h, 0);
      k.blob(g, 0.12, k.mat(P.leaf, 0.9), w * 0.3, h + 0.24, 0);
      return;
    }
    // sink and hob along the run
    k.bx(g, 0.6, 0.01, 0.38, k.mat(P.steel, 0.25, 0.9), -w * 0.22, h, 0.02);
    k.bx(g, 0.6, 0.01, 0.5, k.mat(0x111111, 0.15, 0.2), w * 0.2, h, 0.0);
    for (const [x, z] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]]) {
      k.cyl(g, 0.09, 0.09, 0.004, k.mat(0x2a2a2a, 0.3), w * 0.2 + x, h + 0.01, z);
    }
  },

  cabinet(k, g, w, d, h) {
    k.rb(g, w, h - 0.12, d, k.mat(P.walnut, 0.5), 0, 0.12, 0, 0.02);
    for (const s of [-1, 1]) k.bx(g, 0.03, 0.12, 0.03, k.mat(P.brass, 0.3, 0.9), s * (w / 2 - 0.08), 0, 0);
    k.cyl(g, 0.07, 0.05, 0.3, k.mat(P.pot, 0.5), w * 0.3, h, 0);
    k.bx(g, 0.3, 0.06, 0.22, k.mat(P.navy, 0.8), -w * 0.25, h, 0);
    k.cyl(g, 0.08, 0.1, 0.14, k.lampMat, -w * 0.05, h, 0);
  },

  chair(k, g, w, d) {
    // lounge armchair in cognac leather with a little side table
    const m = k.mat(P.leather, 0.55);
    k.rb(g, w, 0.32, d, m, 0, 0.08, 0, 0.08);
    k.rb(g, w, 0.45, 0.18, m, 0, 0.3, -d / 2 + 0.09, 0.08);
    for (const s of [-1, 1]) k.rb(g, 0.14, 0.24, d - 0.1, m, s * (w / 2 - 0.07), 0.38, 0.05, 0.06);
    k.rb(g, w - 0.3, 0.1, d - 0.3, k.mat(P.linen, 0.9), 0, 0.4, 0.08, 0.05);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(g, 0.02, 0.02, 0.08, k.mat(P.brass, 0.3, 0.9), sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 8);
  },

  bath(k, g, w, d) {
    k.rb(g, w, 0.55, d, k.mat(P.white, 0.15), 0, 0, 0, 0.2);
    k.rb(g, w - 0.18, 0.02, d - 0.18, k.mat(P.water, 0.05, 0.1), 0, 0.5, 0, 0.18);
    k.cyl(g, 0.02, 0.02, 0.9, k.mat(P.brass, 0.3, 0.9), w / 2 + 0.15, 0, 0, 8);
  },

  lounger(k, g, w, d) {
    k.rb(g, w, 0.22, d, k.mat(P.teak, 0.7), 0, 0.06, 0, 0.03);
    k.rb(g, w - 0.08, 0.08, d * 0.62, k.mat(P.white, 0.9), 0, 0.28, d * 0.17, 0.04);
    const back = k.rb(g, w - 0.08, 0.08, d * 0.38, k.mat(P.white, 0.9), 0, 0.36, -d * 0.28, 0.04);
    back.rotation.x = 0.55;
  },

  planter(k, g, w, d, h) {
    k.rb(g, w, h * 0.55, d, k.mat(0x6b4a33, 0.4, 0.7), 0, 0, 0, 0.04);
    k.cyl(g, 0.06, 0.08, 1.0, k.mat(0x4a3826, 0.9), 0, h * 0.55, 0, 8);
    for (const [x, y, z, r] of [[0, 1.75, 0, 0.55], [0.3, 1.5, 0.2, 0.42], [-0.25, 1.55, -0.2, 0.45], [0.05, 1.95, -0.15, 0.38]]) {
      k.blob(g, r, k.mat(P.leaf2, 0.9), x, y + h * 0.3, z);
    }
  },
};

function chair(k, g, x, z, rot, seatM) {
  const c = new THREE.Group();
  c.position.set(x, 0, z);
  c.rotation.y = rot;
  k.rb(c, 0.46, 0.08, 0.46, seatM, 0, 0.42, 0, 0.04);
  k.rb(c, 0.44, 0.38, 0.06, seatM, 0, 0.5, 0.21, 0.03);
  const legM = k.mat(P.walnut, 0.5);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.bx(c, 0.035, 0.42, 0.035, legM, sx * 0.19, 0, sz * 0.19);
  g.add(c);
}

const inside = (r, x, z) => x >= r.rect[0] - 1e-6 && x <= r.rect[2] + 1e-6 && z >= r.rect[1] - 1e-6 && z <= r.rect[3] + 1e-6;

// The side of a footprint nearest a wall of its room: its back. Returns rotation and local width/depth.
function orient(f, room) {
  const [x0, z0, x1, z1] = room.rect;
  const [w, d] = f.s;
  const [cx, cz] = f.c;
  const gaps = [
    ['-z', cz - d / 2 - z0], ['+z', z1 - (cz + d / 2)], ['-x', cx - w / 2 - x0], ['+x', x1 - (cx + w / 2)],
  ].sort((a, b) => a[1] - b[1]);
  const back = gaps[0][0];
  const rot = { '-z': 0, '+z': Math.PI, '-x': Math.PI / 2, '+x': -Math.PI / 2 }[back];
  const swap = back === '-x' || back === '+x';
  return { rot, lw: swap ? d : w, ld: swap ? w : d, minGap: gaps[0][1] };
}

// Furnish one layout into `group` (floor at y = 0). Returns the movable pieces and all materials used.
export function furnish(layout, group, floorY) {
  const kit = createKit();
  const pieces = [];
  const taken = []; // footprints [x0, z0, x1, z1] already used, so plants keep clear of them
  layout.furniture.forEach((f, i) => {
    const room = layout.rooms.find((r) => inside(r, f.c[0], f.c[1])) || layout.rooms[0];
    let { rot, lw, ld, minGap } = orient(f, room);
    if (f.kind === 'counter' && minGap > 0.5) {
      // a free-standing island: work along its long side, stools on the room side
      const [w, d] = f.s;
      const side = w >= d ? (f.c[1] > room.center[1] ? Math.PI : 0) : (f.c[0] > room.center[0] ? -Math.PI / 2 : Math.PI / 2);
      rot = side + Math.PI;
      [lw, ld] = w >= d ? [w, d] : [d, w];
    }
    const g = new THREE.Group();
    g.position.set(f.c[0], floorY, f.c[1]);
    g.rotation.y = rot;
    const o = { room, i, island: f.kind === 'counter' && minGap > 0.5, desk: room.kind === 'study' };
    let kind = f.kind;
    if (kind === 'table') kind = f.h < 0.5 ? 'coffeeTable' : 'diningTable';
    (B[kind] || B.cabinet)(kit, g, lw, ld, f.h, o);
    group.add(g);
    pieces.push(g);
    taken.push([f.c[0] - f.s[0] / 2 - 0.4, f.c[1] - f.s[1] / 2 - 0.4, f.c[0] + f.s[0] / 2 + 0.4, f.c[1] + f.s[1] / 2 + 0.4]);
  });

  const doorClear = (x, z) => layout.doors.every((d) => Math.hypot(x - d.at[0], z - d.at[1]) > d.w / 2 + 0.7);
  const free = (x, z, r) => taken.every(([a, b, c, e]) => x + r < a || x - r > c || z + r < b || z - r > e) && doorClear(x, z);

  for (const r of layout.rooms) {
    if (r.kind === 'core') continue;
    const [x0, z0, x1, z1] = r.rect;
    const [w, d] = r.dims;

    // rugs: under the seating in living rooms, under the lower two thirds of beds
    if (r.kind === 'living' || r.kind === 'study' || r.kind === 'bedroom') {
      const rw = Math.min(w - 1.2, r.kind === 'bedroom' ? 3.0 : 4.4);
      const rd = Math.min(d - 1.2, r.kind === 'bedroom' ? 2.6 : 3.4);
      if (rw > 1.2 && rd > 1.2) {
        const rug = new THREE.Group();
        rug.position.set(r.center[0], floorY, r.center[1]);
        const tone = r.kind === 'bedroom' ? 0xcdbfae : r.id === 'media' || r.id === 'wine' ? 0x6d5b4d : 0xd6ccbc;
        kit.bx(rug, rw, 0.012, rd, kit.mat(new THREE.Color(tone).multiplyScalar(0.8).getHex(), 1), 0, 0, 0).castShadow = false;
        kit.bx(rug, rw - 0.24, 0.014, rd - 0.24, kit.mat(tone, 1), 0, 0, 0).castShadow = false;
        group.add(rug);
        pieces.push(rug);
      }
    }

    // a plant in a free corner of larger rooms, and a floor lamp in living spaces
    if (r.area > 9 && r.kind !== 'bath' && r.kind !== 'terrace') {
      const corners = [[x0 + 0.45, z0 + 0.45], [x1 - 0.45, z0 + 0.45], [x0 + 0.45, z1 - 0.45], [x1 - 0.45, z1 - 0.45]];
      let placed = 0;
      for (const [x, z] of corners) {
        if (placed >= (r.kind === 'living' ? 2 : 1) || !free(x, z, 0.3)) continue;
        const p = new THREE.Group();
        p.position.set(x, floorY, z);
        if (placed === 1 && r.kind === 'living') {
          kit.cyl(p, 0.14, 0.16, 0.03, kit.mat(P.nero, 0.4), 0, 0, 0);
          kit.cyl(p, 0.012, 0.012, 1.45, kit.mat(P.brass, 0.3, 0.9), 0, 0.03, 0, 8);
          kit.cyl(p, 0.17, 0.22, 0.26, kit.lampMat, 0, 1.4, 0);
        } else {
          kit.cyl(p, 0.2, 0.15, 0.42, kit.mat(placed ? P.terracotta : P.pot, 0.6), 0, 0, 0);
          for (const [bx, by, bz, br] of [[0, 0.95, 0, 0.32], [0.14, 0.78, 0.1, 0.24], [-0.12, 0.82, -0.08, 0.26]]) {
            kit.blob(p, br, kit.mat(P.leaf, 0.9), bx, by, bz);
          }
        }
        group.add(p);
        pieces.push(p);
        taken.push([x - 0.4, z - 0.4, x + 0.4, z + 0.4]);
        placed++;
      }
    }

    // downlight pools on the floor
    if (r.kind !== 'terrace') {
      const nx = w > 4.2 ? 2 : 1;
      const nz = d > 4.2 ? 2 : 1;
      const rad = Math.min(w / nx, d / nz) * 0.55;
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < nz; j++) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(rad * 2, rad * 2), kit.poolMat(0.16));
          m.rotation.x = -Math.PI / 2;
          m.position.set(x0 + (w * (i + 0.5)) / nx, floorY + 0.006, z0 + (d * (j + 0.5)) / nz);
          m.renderOrder = 1;
          group.add(m);
        }
      }
    }
  }
  return { pieces, mats: kit.mats };
}
