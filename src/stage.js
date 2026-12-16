// The scene: renderer with bloom, camera, controls, a golden-hour sun and sky, and the landscaped site.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const PALETTE = {
  room: 0x14110e,
  stone: 0xd9ccb4,
  stoneShade: 0xc7b89d,
  bronze: 0x8a6442, // champagne-bronze nosings and mullions, catches the low sun
  plaster: 0xefe9df,
  walnut: 0x2a211a,
  brass: 0xc9a36b,
  glass: 0x4d6476,
  glow: 0xffc68a,
  poche: 0x2b2622,
};

const SKY = {
  top: 0x5f88bd,
  mid: 0xaec3da,
  horizon: 0xf2c9a2,
  haze: 0xe6c6a6, // fog colour: the ground melts into the horizon band
  ground: 0x5d6b45,
};

// Golden-hour sky dome: blue overhead, pale in the middle, a peach band at the horizon,
// with a soft sun glow on the left.
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(SKY.top) },
      mid: { value: new THREE.Color(SKY.mid) },
      horizon: { value: new THREE.Color(SKY.horizon) },
      ground: { value: new THREE.Color(SKY.haze) },
      sunDir: { value: new THREE.Vector3(-0.85, 0.22, 0.48).normalize() },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = h > 0.0
          ? mix(mix(horizon, mid, smoothstep(0.0, 0.16, h)), top, smoothstep(0.16, 0.7, h))
          : ground;
        float sun = max(dot(d, sunDir), 0.0);
        c += vec3(1.0, 0.72, 0.42) * (pow(sun, 24.0) * 0.55 + pow(sun, 4.0) * 0.12);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

function skyEnvironment(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), skyMaterial()));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  return tex;
}

export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  host.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.setSize(host.clientWidth, host.clientHeight);
  labels.domElement.className = 'labels';
  host.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.environment = skyEnvironment(renderer);
  scene.environmentIntensity = 0.75;
  scene.fog = new THREE.Fog(SKY.haze, 320, 1500);
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyMaterial()));

  const camera = new THREE.PerspectiveCamera(30, host.clientWidth / host.clientHeight, 2, 2000);
  camera.position.set(70, 70, 120);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 14;
  controls.maxDistance = 170;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.7;

  // Golden hour: a low warm sun from the left rakes the façade; the blue sky fills the shade.
  scene.add(new THREE.HemisphereLight(0xcfd5dc, 0x6b5a3f, 1.1));
  const sun = new THREE.DirectionalLight(0xffc690, 3.4);
  sun.position.set(-110, 42, 62);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -55; sc.right = 55; sc.top = 60; sc.bottom = -45; sc.near = 40; sc.far = 260;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  scene.add(buildSite());
  scene.add(buildSurroundings());

  // Bloom: only what is brighter than white glows (the selected-floor halo, lamps, sun glints).
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(host.clientWidth, host.clientHeight), 0.55, 0.55, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    labels.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);

  return { renderer, composer, labels, scene, camera, controls };
}

const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function box(g, mat, [w, h, d], [x, y, z], { cast = false, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  g.add(m);
  return m;
}

// The site: paving, lawns, hedges, a boulevard with lamps, reflecting pools at the entrance, trees.
function buildSite() {
  const g = new THREE.Group();
  box(g, std(0xa89c8a, 0.85), [72, 0.12, 52], [0, 0.06, 0]);
  const lawn = std(0x5f7a3c, 0.95);
  for (const [x, z, w, d] of [[-24, -7, 18, 30], [24, -7, 18, 30], [0, -19, 26, 10]]) box(g, lawn, [w, 0.16, d], [x, 0.16, z]);
  const hedge = std(0x3f5a2e, 0.9);
  for (const [x, z, w, d] of [[-24, 8.4, 18, 0.9], [24, 8.4, 18, 0.9], [-33.4, -7, 0.9, 30], [33.4, -7, 0.9, 30]]) {
    box(g, hedge, [w, 0.9, d], [x, 0.55, z], { cast: true });
  }
  box(g, std(0x3a3835, 0.9), [400, 0.1, 9], [0, 0.15, 21.5]);
  box(g, std(0xc4b9a8, 0.8), [400, 0.22, 0.35], [0, 0.2, 16.8]);
  box(g, std(0xc4b9a8, 0.8), [400, 0.22, 0.35], [0, 0.2, 26.2]);
  const mark = std(0xe2d9c8, 0.7);
  for (let x = -90; x <= 90; x += 6) box(g, mark, [3, 0.02, 0.18], [x, 0.21, 21.5], { receive: false });

  const water = new THREE.MeshStandardMaterial({ color: 0x24404d, roughness: 0.03, metalness: 0.2, envMapIntensity: 1.8 });
  const rimMat = std(0xd4c8b2, 0.6);
  for (const x of [-8.5, 8.5]) {
    box(g, rimMat, [7.4, 0.3, 3.4], [x, 0.2, 12.2]);
    box(g, water, [6.8, 0.06, 2.8], [x, 0.36, 12.2], { receive: false });
  }

  const greens = [0x4b6a33, 0x5c7a3c, 0x6b8645, 0x557236].map((c) => std(c, 0.9, { flatShading: true }));
  const trunk = std(0x5a4330, 0.9);
  const spots = [
    [-30, -16, 2.4], [-24, -19, 2.0], [-18, -13, 2.3], [-29, 1, 2.1], [-21, 4, 2.5], [-16, -3, 1.8],
    [30, -15, 2.3], [23, -19, 1.9], [18, -10, 2.4], [28, 3, 2.2], [21, 5, 1.9], [-12, -21, 1.8], [12, -21, 1.8],
  ];
  for (let x = -31; x <= 31; x += 7.75) if (Math.abs(x) > 4) spots.push([x, 15.5, 1.5]);
  spots.forEach(([x, z, r], i) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, r * 1.3, 6), trunk);
    t.position.set(x, r * 0.65, z);
    t.castShadow = true;
    g.add(t);
    for (let k = 0; k < 3; k++) {
      const a = (i * 2.3 + k * 2.1) % (Math.PI * 2);
      const rr = r * (0.7 + 0.12 * k);
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(rr, 1), greens[(i + k) % greens.length]);
      c.position.set(x + Math.cos(a) * r * 0.35, r * 1.3 + rr * 0.7 + k * r * 0.25, z + Math.sin(a) * r * 0.35);
      c.castShadow = true;
      c.receiveShadow = true;
      g.add(c);
    }
  });

  // lamps: bulbs brighter than white so the bloom picks them up
  const pole = std(PALETTE.bronze, 0.4, { metalness: 0.7 });
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd7a1).multiplyScalar(2.2), toneMapped: false });
  for (let x = -28; x <= 28; x += 14) {
    for (const z of [17.3, 25.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 6), pole);
      p.position.set(x, 1.8, z);
      p.castShadow = true;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), bulb);
      b.position.set(x, 3.65, z);
      g.add(p, b);
    }
  }
  return g;
}

// Beyond the site: open grass running to a hazy horizon, scattered tree clumps and a low distant skyline.
function buildSurroundings() {
  const g = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1200, 64), std(SKY.ground, 1));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  g.add(ground);

  // deterministic scatter so every visit looks the same
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();

  // fairways: broad lighter patches so the ground is not one flat green
  const fair = std(0x7d9450, 1);
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 70 + rnd() * 240;
    const patch = new THREE.Mesh(new THREE.CircleGeometry(1, 32), fair);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rnd() * Math.PI;
    patch.scale.set(30 + rnd() * 50, 10 + rnd() * 18, 1);
    patch.position.set(Math.cos(a) * r, 0.03, Math.sin(a) * r);
    if (Math.abs(patch.position.z - 21) < 30 && Math.abs(patch.position.x) < 120) patch.position.z -= 60;
    patch.receiveShadow = true;
    g.add(patch);
  }

  // groves: trees gathered in clumps, the way a landscape is actually planted
  const treeCount = 260;
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std(0x4a6634, 0.95, { flatShading: true }), treeCount);
  const groves = [];
  while (groves.length < 30) {
    const a = rnd() * Math.PI * 2;
    const r = 55 + rnd() ** 0.8 * 280;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (z > 8 && z < 34) continue; // keep the boulevard clear
    groves.push([x, z]);
  }
  for (let i = 0; i < treeCount; i++) {
    const [gx, gz] = groves[i % groves.length];
    const x = gx + (rnd() - 0.5) * 18;
    const z = gz + (rnd() - 0.5) * 18;
    const s = 1.8 + rnd() * 2.4;
    m4.compose(new THREE.Vector3(x, s * 0.9, z), q, new THREE.Vector3(s, s * (0.85 + rnd() * 0.4), s));
    trees.setMatrixAt(i, m4);
  }
  trees.castShadow = true;
  g.add(trees);

  // a low, generic skyline far behind the tower, softened by the haze
  const towers = 90;
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xd9c8b6, 0.9), towers);
  for (let i = 0; i < towers; i++) {
    const a = -Math.PI * (0.18 + rnd() * 0.64); // behind the tower as seen from the street
    const r = 900 + rnd() * 250;
    const w = 8 + rnd() * 12;
    const h = 10 + rnd() ** 2.4 * 55;
    m4.compose(new THREE.Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r), q, new THREE.Vector3(w, h, w * (0.7 + rnd() * 0.6)));
    city.setMatrixAt(i, m4);
  }
  g.add(city);
  return g;
}
