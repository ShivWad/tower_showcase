// Surfaces for the house: canvas textures at true scale (one texture unit = `size` metres) and the
// material set each level owns, so a level can fade, be cut and change its glow on its own.
import * as THREE from 'three';
import { floorFinish } from '../furnish.js';

let seed = 11;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function texture(w, h, size, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.repeat.set(1 / size[0], 1 / size[1]); // geometry UVs are in metres
  return t;
}
const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

function speckle(g, w, h, n, lo, hi, a, r = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = grey(lo + rnd() * (hi - lo), a);
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * r, 1 + rnd() * r);
  }
}

const T = {
  // lap siding: 15 cm boards, each with a lit top edge and a shadow under the lap
  siding: () => texture(512, 512, [2.4, 1.2], (g, w, h) => {
    const n = 8;
    const s = h / n;
    for (let i = 0; i < n; i++) {
      const v = 236 + rnd() * 8;
      const gr = g.createLinearGradient(0, i * s, 0, (i + 1) * s);
      gr.addColorStop(0, grey(v - 78));
      gr.addColorStop(0.1, grey(v - 14));
      gr.addColorStop(0.9, grey(v));
      gr.addColorStop(1, grey(v + 8));
      g.fillStyle = gr;
      g.fillRect(0, i * s, w, s);
      for (let k = 0; k < 14; k++) { g.fillStyle = grey(200, 0.12); g.fillRect(rnd() * w, i * s + rnd() * s, 40 + rnd() * 120, 1); }
      g.fillStyle = grey(120, 0.5);
      g.fillRect(rnd() * w, i * s, 1.5, s);
    }
  }),
  // board and batten for the gables
  batten: () => texture(256, 256, [0.8, 2], (g, w, h) => {
    g.fillStyle = grey(236);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) {
      const x = (i + 0.5) * (w / 2);
      g.fillStyle = grey(150); g.fillRect(x + 9, 0, 5, h);
      g.fillStyle = grey(250); g.fillRect(x - 9, 0, 18, h);
    }
  }),
  // coursed fieldstone
  stone: () => texture(1024, 1024, [2.4, 2.4], (g, w, h) => {
    g.fillStyle = '#4b4640';
    g.fillRect(0, 0, w, h);
    const rows = 12;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = 0;
      const widths = [];
      while (x < w) { const s = Math.min(w - x, 60 + rnd() * 130); widths.push(s < 40 ? w - x : s); x += s; }
      x = 0;
      for (const s of widths) {
        const base = [[150, 140, 126], [128, 120, 110], [168, 154, 134], [116, 112, 108], [142, 126, 106]][(rnd() * 5) | 0];
        const k = 0.85 + rnd() * 0.3;
        g.fillStyle = `rgb(${base.map((c) => Math.min(255, c * k) | 0).join(',')})`;
        g.beginPath();
        g.roundRect(x + 4, r * rh + 4, s - 8, rh - 8, 12);
        g.fill();
        g.save();
        g.clip();
        for (let i = 0; i < 26; i++) {
          g.fillStyle = rnd() > 0.5 ? 'rgba(255,248,235,0.08)' : 'rgba(30,26,20,0.1)';
          g.beginPath();
          g.ellipse(x + rnd() * s, (r + rnd()) * rh, 6 + rnd() * 26, 3 + rnd() * 9, rnd() * 3, 0, 7);
          g.fill();
        }
        g.fillStyle = 'rgba(255,250,240,0.16)'; g.fillRect(x + 4, r * rh + 4, s, 5);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 4, (r + 1) * rh - 11, s, 7);
        g.restore();
        x += s;
      }
    }
  }),
  // architectural shingles, 14 cm exposure
  shingle: () => texture(1024, 1024, [2.8, 2.24], (g, w, h) => {
    const rows = 16;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 60;
      while (x < w) {
        const s = 34 + rnd() * 62;
        const v = 128 + rnd() * 70;
        g.fillStyle = `rgb(${v | 0},${(v * 0.97) | 0},${(v * 0.95) | 0})`;
        g.fillRect(x, r * rh, s, rh);
        g.fillStyle = grey(40, 0.4);
        g.fillRect(x, r * rh, 1.5, rh);
        x += s;
      }
      const gr = g.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
      gr.addColorStop(0, grey(0, 0.05));
      gr.addColorStop(0.78, grey(0, 0));
      gr.addColorStop(1, grey(0, 0.62));
      g.fillStyle = gr;
      g.fillRect(0, r * rh, w, rh);
    }
    speckle(g, w, h, 9000, 60, 230, 0.12);
  }),
  cedar: () => texture(512, 512, [1.0, 2.2], (g, w, h) => {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const k = 0.85 + rnd() * 0.3;
      g.fillStyle = `rgb(${(158 * k) | 0},${(98 * k) | 0},${(56 * k) | 0})`;
      g.fillRect((i * w) / n, 0, w / n + 1, h);
      for (let j = 0; j < 22; j++) { g.fillStyle = rnd() > 0.5 ? 'rgba(50,22,8,0.14)' : 'rgba(255,214,160,0.08)'; g.fillRect((i + rnd()) * (w / n), rnd() * h * 0.5, 1 + rnd() * 2, h * (0.3 + rnd() * 0.7)); }
      g.fillStyle = 'rgba(25,12,4,0.75)';
      g.fillRect((i * w) / n, 0, 3, h);
    }
  }),
  concrete: () => texture(512, 512, [2.5, 2.5], (g, w, h) => {
    g.fillStyle = '#8f8a82';
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, 9000, 90, 200, 0.14, 3);
    g.fillStyle = 'rgba(50,46,42,0.6)';
    g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
  }),
  gravel: () => texture(512, 512, [1.6, 1.6], (g, w, h) => {
    g.fillStyle = '#6d655a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const v = 80 + rnd() * 100;
      g.fillStyle = `rgb(${v | 0},${(v * 0.94) | 0},${(v * 0.85) | 0})`;
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 4, rnd() * 3, 0, 7); g.fill();
    }
  }),
  flagstone: () => texture(1024, 1024, [3, 3], (g, w, h) => {
    g.fillStyle = '#57524a';
    g.fillRect(0, 0, w, h);
    const n = 6;
    const s = w / n;
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) {
        const span = c < n - 1 && rnd() > 0.5 ? 2 : 1;
        const v = 140 + rnd() * 46;
        g.fillStyle = `rgb(${v | 0},${(v * 0.95) | 0},${(v * 0.87) | 0})`;
        g.beginPath(); g.roundRect(c * s + 4, r * s + 4, span * s - 8, s - 8, 6); g.fill();
        c += span;
      }
    }
    speckle(g, w, h, 9000, 90, 230, 0.1, 3);
  }),
  foliage: () => texture(512, 512, [0.5, 0.5], (g, w, h) => {
    g.fillStyle = '#c4c4c4';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = grey(rnd() > 0.4 ? 215 + rnd() * 40 : 110 + rnd() * 50, 0.6);
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 5 + rnd() * 7, 2 + rnd() * 3, rnd() * 6, 0, 7); g.fill();
    }
  }),
  grass: () => texture(1024, 1024, [5, 5], (g, w, h) => {
    g.fillStyle = '#5a7040';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30000; i++) {
      const k = 0.6 + rnd() * 0.75;
      g.strokeStyle = `rgba(${(92 * k) | 0},${(116 * k) | 0},${(60 * k) | 0},0.6)`;
      const x = rnd() * w; const y = rnd() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 8, y - 4 - rnd() * 9); g.stroke();
    }
  }),
};
const made = {};
export const tex = (name) => (made[name] ??= T[name]());

// floor finishes shared with the tower come with a repeat per room; here UVs are metres
const floors = {};
export function floorMap(kind) {
  if (T[kind]) return tex(kind);
  if (!floors[kind]) {
    const f = floorFinish(kind);
    const t = f.map.clone();
    t.repeat.set(1 / f.size, 1 / f.size);
    t.needsUpdate = true;
    floors[kind] = t;
  }
  return floors[kind];
}

const WARM = new THREE.Color(1, 0.66, 0.36);

// One level's materials. `glow` = [with the house closed, with any level open]: how strongly a surface
// shows the rooms' own warm lighting. Surfaces are opaque except while fading: drawn as transparent they would
// be painted back to front, every hidden room included.
export class Palette {
  constructor(plane) {
    this.plane = plane;
    this.all = [];
    this.cache = new Map();
  }

  add(m, { glow = null, cut = false } = {}) {
    m.transparent = m.opacity < 1;
    if (cut) { m.clippingPlanes = [this.plane]; m.clipShadows = true; }
    this.all.push({ m, opacity: m.opacity, glow });
    return m;
  }

  get(key, make, opts) {
    if (!this.cache.has(key)) this.cache.set(key, this.add(make(), opts));
    return this.cache.get(key);
  }

  // outside surface
  ext(name, color, { map = null, rough = 0.8, metal = 0, cut = true } = {}) {
    return this.get(`x${name}${cut}`, () => {
      const m = new THREE.MeshStandardMaterial({ color, map: map && tex(map), roughness: rough, metalness: metal });
      m.userData.front = true;
      return m;
    }, { cut });
  }

  // inside surface, warmed by the rooms' lights
  int(name, color, { rough = 0.8, metal = 0, cut = false, glow = [0.9, 0.12], map = null } = {}) {
    return this.get(`i${name}${cut}`, () => new THREE.MeshStandardMaterial({
      color, map, roughness: rough, metalness: metal, emissive: new THREE.Color(color).multiply(WARM), emissiveMap: map, emissiveIntensity: glow[0],
    }), { cut, glow });
  }

  glass(cut = true) {
    return this.get(`glass${cut}`, () => new THREE.MeshStandardMaterial({
      color: 0x20303c, roughness: 0.04, metalness: 0.1, opacity: 0.24, envMapIntensity: 1.7, depthWrite: false, side: THREE.DoubleSide,
    }), { cut });
  }

  lamp(k = 1.9) {
    return this.get(`lamp${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(k) }));
  }

  // the interface src/furnish.js pieces expect
  mat(color, rough = 0.7, metal = 0) {
    return this.int(`f${color}|${rough}|${metal}`, color, { rough, metal, glow: [0.75, 0.12] });
  }
  get lampMat() { return this.lamp(); }

  look(fade, calm) {
    for (const { m, opacity, glow } of this.all) {
      m.opacity = opacity * fade;
      const see = m.opacity < 0.999;
      if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
      if (glow) m.emissiveIntensity = glow[0] + (glow[1] - glow[0]) * calm;
    }
  }
}
