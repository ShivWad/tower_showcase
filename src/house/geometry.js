// Small geometry helpers. All UVs are in metres so textures keep their true scale on every surface.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { X, Z } from './plan.js';

// axis-aligned box from its two corners, in metres
export function box(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  return g;
}

const shapeOf = (poly, holes = []) => {
  const v = (pts) => pts.map(([x, y]) => new THREE.Vector2(X(x), -Z(y)));
  const s = new THREE.Shape(v(poly));
  for (const h of holes) s.holes.push(new THREE.Path(v(h)));
  return s;
};

// flat polygon (plan pixels) at height y, facing up or down
export function flat(poly, y, { holes, down = false } = {}) {
  const g = new THREE.ShapeGeometry(shapeOf(poly, holes)).rotateX(-Math.PI / 2).translate(0, y, 0);
  if (down) {
    const i = g.index;
    for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
    g.computeVertexNormals();
  }
  return g;
}

// polygon (plan pixels) extruded from y0 up to y1
export function prism(poly, y0, y1, holes) {
  return new THREE.ExtrudeGeometry(shapeOf(poly, holes), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0);
}

// Collects geometry by material, then emits one mesh each: a furnished floor is a few dozen draw calls.
export class Bag {
  constructor() { this.by = new Map(); }

  add(mat, geo) {
    if (!this.by.has(mat)) this.by.set(mat, []);
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    this.by.get(mat).push(g);
  }

  // take every mesh out of a group built from ordinary parts
  absorb(group) {
    group.updateMatrixWorld(true);
    group.traverse((o) => { if (o.isMesh) this.add(o.material, o.geometry.clone().applyMatrix4(o.matrixWorld)); });
  }

  into(parent, { cast = true, receive = true } = {}) {
    const out = [];
    for (const [mat, list] of this.by) {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      const solid = !mat.isMeshBasicMaterial && mat.depthWrite;
      m.castShadow = cast && solid;
      m.receiveShadow = receive && solid;
      if (!mat.depthWrite) m.renderOrder = 5; // glass after everything solid
      else if (mat.userData.front) m.renderOrder = -1; // the shell first: it hides most of the rooms
      parent.add(m);
      out.push(m);
    }
    this.by.clear();
    return out;
  }
}
