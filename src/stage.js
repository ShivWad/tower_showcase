// The scene at blue hour: renderer with bloom, camera, controls, a dusk sky with clouds and stars,
// a reflecting waterfront, the landscaped site and a distant city with lit windows.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const PALETTE = {
  room: 0x14110e,
  stone: 0xd9ccb4,
  stoneShade: 0xc7b89d,
  bronze: 0x8a6442, // champagne-bronze nosings and mullions
  plaster: 0xefe9df,
  walnut: 0x2a211a,
  brass: 0xc9a36b,
  glass: 0x0b1018, // dark night glass: what shows is the reflection and the lit rooms behind it
  glow: 0xffc68a,
  poche: 0x2b2622,
};

// The sun has just set behind-left of the tower as first seen.
const SUN_DIR = new THREE.Vector3(-0.86, -0.02, -0.5).normalize();
const FOG = 0x2a2440; // dusk violet, close to the sky at the horizon so land and city melt into it
const SHORE_Z = 34; // the quay edge: land behind it, water in front

// Blue-hour sky: deep blue overhead, violet in the middle, an orange-pink glow on the sunset side,
// banks of cloud lit from below, and stars coming out high up.
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sunDir: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir; varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + 7.1; a *= 0.5; } return v; }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec2 sd = normalize(sunDir.xz);
        float toward = clamp(dot(normalize(d.xz + 1e-5), sd) * 0.5 + 0.5, 0.0, 1.0);   // 1 = sunset side; pow() needs it >= 0
        float sunNear = pow(max(dot(d, sunDir), 0.0), 6.0);

        vec3 zenith = vec3(0.012, 0.03, 0.095);
        vec3 upper  = vec3(0.05, 0.085, 0.24);
        vec3 violet = vec3(0.24, 0.16, 0.36);
        vec3 glow   = vec3(1.25, 0.52, 0.24);
        vec3 c = mix(violet, upper, smoothstep(0.02, 0.28, h));
        c = mix(c, zenith, smoothstep(0.25, 0.85, h));
        // sunset band: strongest toward the sun, hugging the horizon
        float band = exp(-max(h, 0.0) * 9.0) * (0.25 + 0.75 * pow(toward, 3.0));
        c = mix(c, glow, band * 0.85);
        c += vec3(1.0, 0.55, 0.3) * sunNear * 0.6;

        // clouds: thin streaks, lit warm underneath on the sunset side, blue-grey elsewhere
        if (h > 0.0) {
          vec2 uv = d.xz / (h + 0.12) * 1.3;
          float n = fbm(uv * vec2(1.0, 2.6) + vec2(3.0, 0.0));
          float cloud = smoothstep(0.5, 0.78, n) * smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(0.35, 0.7, h));
          vec3 lit = mix(vec3(0.16, 0.14, 0.28), vec3(1.1, 0.55, 0.38), pow(toward, 2.5) * exp(-h * 4.0));
          c = mix(c, lit, cloud * 0.75);
        }
        // stars
        if (h > 0.12) {
          vec2 g = d.xz / (h + 0.3) * 160.0;
          float s = hash(floor(g));
          float star = step(0.9965, s) * smoothstep(0.12, 0.45, h) * (0.6 + 0.4 * hash(floor(g) + 3.0));
          c += vec3(star * 1.4);
        }
        // below the horizon the sky only matters for reflections: keep it the fog colour
        if (h < 0.0) c = mix(vec3(0.11, 0.13, 0.26), vec3(0.03, 0.04, 0.08), 1.0 - smoothstep(-0.3, 0.0, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

function skyEnvironment(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), skyMaterial()));
  // a few warm city-light softboxes low down so glass and metal pick up something besides the sky
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.7, 0.4).multiplyScalar(1.4), side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 3), warm);
    m.position.set(Math.cos(a) * 90, 2 + (i % 2) * 2, Math.sin(a) * 90);
    m.lookAt(0, 0, 0);
    scene.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  return tex;
}

// Finishing pass: a soft vignette and a whisper of grain so the image reads as a render, not a viewport.
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 q = vUv - 0.5;
      c.rgb *= mix(1.0, 0.72, smoothstep(0.25, 0.85, dot(q, q) * 2.2));
      c.rgb += (hash(vUv * 1024.0 + time) - 0.5) * 0.018;
      gl_FragColor = c;
    }`,
};

// `scenery(scene, host, small)` puts the ground and surroundings in; the tower's own site is the default.
export function createStage(host, { scenery = towerScenery, samples = 0 } = {}) {
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.75 : 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.setSize(host.clientWidth, host.clientHeight);
  labels.domElement.className = 'labels';
  host.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.environment = skyEnvironment(renderer);
  scene.environmentIntensity = 0.9;
  scene.fog = new THREE.Fog(FOG, 500, 2600);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3200, 64, 32), skyMaterial());
  scene.add(sky);

  const camera = new THREE.PerspectiveCamera(30, host.clientWidth / host.clientHeight, 2, 6000);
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

  // Light: blue sky fill, the last warm light from the sunset raking in low from behind-left (with
  // shadows), and a cool moonlit key from the viewer's side so the facade keeps its form.
  const hemi = new THREE.HemisphereLight(0x5d6fa8, 0x15110d, 0.65);
  scene.add(hemi);
  const dusk = new THREE.DirectionalLight(0xff9c6b, 1.25);
  dusk.position.copy(SUN_DIR).multiplyScalar(220).setY(28);
  dusk.castShadow = true;
  dusk.shadow.mapSize.set(2048, 2048);
  Object.assign(dusk.shadow.camera, { left: -70, right: 70, top: 70, bottom: -40, near: 60, far: 420 });
  dusk.shadow.bias = -0.0004;
  dusk.shadow.normalBias = 0.04;
  scene.add(dusk);
  const moon = new THREE.DirectionalLight(0xa9bbec, 0.45);
  moon.position.set(90, 140, 160);
  scene.add(moon);

  // Lights the open floor's plan from above; main.js brings it up when a level is opened.
  const planLight = new THREE.DirectionalLight(0xffe4c4, 0);
  planLight.castShadow = true;
  planLight.shadow.mapSize.set(1024, 1024);
  Object.assign(planLight.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 10, far: 120 });
  planLight.shadow.bias = -0.0005;
  planLight.shadow.normalBias = 0.03;
  scene.add(planLight, planLight.target);

  scenery(scene, host, small);

  // Bloom: only what is brighter than white glows (lit ceilings, lamps, the selected-floor halo).
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer, samples ? new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples }) : undefined);
  if (samples) composer.setSize(host.clientWidth, host.clientHeight); // a custom target is measured in device pixels, the composer in CSS pixels
  // only the scene itself needs multisampling, and it is drawn into the read buffer; two swaps a frame keep it there
  if (samples) composer.writeBuffer.samples = 0;
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(host.clientWidth, host.clientHeight), 0.5, 0.45, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(FinishShader);
  composer.addPass(finish);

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

  const tick = (t) => { finish.uniforms.time.value = t % 100; };

  return { renderer, composer, labels, scene, camera, controls, planLight, lights: { hemi, dusk, moon }, sky, bloom, tick };
}

function towerScenery(scene, host, small) {
  scene.add(buildSite(), buildSurroundings(), buildWater(host, small));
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

// A soft additive pool of light on the ground, for lamps and uplights (cheaper than real lights).
let poolTex = null;
export function lightPool(g, x, z, r, color = 0xffc58a, strength = 0.55, y = 0.14) {
  if (!poolTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    poolTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({
      map: poolTex, color: new THREE.Color(color).multiplyScalar(strength), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.renderOrder = 1;
  g.add(m);
  return m;
}

// The site: paving, lawns, hedges, a boulevard with lamps, reflecting pools, a promenade and the quay.
function buildSite() {
  const g = new THREE.Group();
  const paving = std(0x6f675d, 0.7);
  box(g, paving, [72, 0.12, 52], [0, 0.06, 0]);
  const lawn = std(0x34452a, 0.95);
  for (const [x, z, w, d] of [[-24, -7, 18, 30], [24, -7, 18, 30], [0, -19, 26, 10]]) box(g, lawn, [w, 0.16, d], [x, 0.16, z]);
  const hedge = std(0x2a3b22, 0.9);
  for (const [x, z, w, d] of [[-24, 8.4, 18, 0.9], [24, 8.4, 18, 0.9], [-33.4, -7, 0.9, 30], [33.4, -7, 0.9, 30]]) {
    box(g, hedge, [w, 0.9, d], [x, 0.55, z], { cast: true });
  }
  // boulevard: slightly glossy asphalt so lamp light streaks on it
  box(g, std(0x1f1f22, 0.45, { metalness: 0.1 }), [500, 0.1, 9], [0, 0.15, 21.5]);
  box(g, std(0xb5ab9b, 0.8), [500, 0.22, 0.35], [0, 0.2, 16.8]);
  box(g, std(0xb5ab9b, 0.8), [500, 0.22, 0.35], [0, 0.2, 26.2]);
  const mark = std(0xd8cfbf, 0.7);
  for (let x = -120; x <= 120; x += 6) box(g, mark, [3, 0.02, 0.18], [x, 0.21, 21.5], { receive: false });
  // promenade between road and water, and the stone quay edge
  box(g, std(0x6f675d, 0.75), [500, 0.12, SHORE_Z - 26.4], [0, 0.06, (26.4 + SHORE_Z) / 2]);
  box(g, std(0xb9ae9c, 0.6), [500, 0.5, 0.8], [0, -0.05, SHORE_Z - 0.2]);
  // quay railing lights: a string of warm points that doubles in the water
  const dot = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(3), toneMapped: false });
  const post = std(PALETTE.bronze, 0.4, { metalness: 0.7 });
  for (let x = -150; x <= 150; x += 5) {
    box(g, post, [0.08, 1.0, 0.08], [x, 0.7, SHORE_Z - 0.4]);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), dot);
    b.position.set(x, 1.22, SHORE_Z - 0.4);
    g.add(b);
  }
  box(g, post, [300, 0.04, 0.05], [0, 1.18, SHORE_Z - 0.4]);

  // reflecting pools at the entrance, lit from under the water
  const water = new THREE.MeshStandardMaterial({
    color: 0x0f2a33, roughness: 0.04, metalness: 0.2, envMapIntensity: 2.0, emissive: 0x1f7f8f, emissiveIntensity: 0.55,
  });
  const rimMat = std(0xc8bca6, 0.6);
  for (const x of [-8.5, 8.5]) {
    box(g, rimMat, [7.4, 0.3, 3.4], [x, 0.2, 12.2]);
    box(g, water, [6.8, 0.06, 2.8], [x, 0.36, 12.2], { receive: false });
    lightPool(g, x, 12.2, 6, 0x5fd0e0, 0.25);
  }
  // warm wash at the foot of the tower, as if from the lobby and facade uplights
  lightPool(g, 0, 9, 16, 0xffb877, 0.32);
  lightPool(g, 0, -9, 14, 0xffb877, 0.3);
  lightPool(g, -12.5, 0, 10, 0xffb877, 0.3);
  lightPool(g, 12.5, 0, 10, 0xffb877, 0.3);

  const greens = [0x2c4122, 0x34492a, 0x3b5230, 0x304526].map((c) => std(c, 0.9, { flatShading: true }));
  const trunk = std(0x3a2b20, 0.9);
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
    // a garden uplight under every tree
    lightPool(g, x, z, r * 2.2, 0xffcf96, 0.18, 0.2);
  });

  // street lamps: bulbs brighter than white so the bloom picks them up, with a pool of light below
  const pole = std(PALETTE.bronze, 0.4, { metalness: 0.7 });
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd7a1).multiplyScalar(3), toneMapped: false });
  for (let x = -84; x <= 84; x += 14) {
    for (const z of [17.3, 25.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 6), pole);
      p.position.set(x, 1.8, z);
      p.castShadow = true;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), bulb);
      b.position.set(x, 3.65, z);
      g.add(p, b);
      lightPool(g, x, z + (z < 20 ? 1.6 : -1.6), 6, 0xffc07a, 0.28, 0.22);
    }
  }
  return g;
}

// The bay in front of the site: a planar mirror with a little procedural ripple.
function buildWater(host, small) {
  const geo = new THREE.PlaneGeometry(4000, 2000);
  const scale = small ? 0.35 : 0.5;
  const water = new Reflector(geo, {
    textureWidth: Math.round(host.clientWidth * scale * Math.min(window.devicePixelRatio, 2)),
    textureHeight: Math.round(host.clientHeight * scale * Math.min(window.devicePixelRatio, 2)),
    clipBias: 0.003,
    multisample: 0,
    shader: {
      name: 'WaterShader',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        time: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUv; varying vec3 vWorld;
        void main(){
          vUv = textureMatrix * vec4(position, 1.0);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color; uniform sampler2D tDiffuse; uniform float time;
        varying vec4 vUv; varying vec3 vWorld;
        void main(){
          vec2 p = vWorld.xz;
          // layered ripples, stretched across the view like real water
          vec2 n = vec2(0.0);
          n += vec2(sin(p.x * 0.31 + time * 0.8 + sin(p.y * 0.17) * 2.0), cos(p.y * 0.9 + time * 1.1));
          n += vec2(sin(p.x * 0.83 - time * 1.3 + p.y * 0.4), cos(p.y * 2.1 + time * 1.7 + p.x * 0.2)) * 0.6;
          n += vec2(sin(p.x * 2.7 + time * 2.1), cos(p.y * 4.3 - time * 2.3)) * 0.25;
          float dist = length(cameraPosition - vWorld);
          vec4 uv = vUv;
          uv.xy += n * vec2(0.004, 0.012) * uv.w * (1.0 - smoothstep(150.0, 1400.0, dist));
          vec3 refl = texture2DProj(tDiffuse, uv).rgb;
          vec3 view = normalize(cameraPosition - vWorld);
          float fres = 0.25 + 0.75 * pow(1.0 - clamp(view.y, 0.0, 1.0), 4.0);
          vec3 deep = vec3(0.008, 0.016, 0.035);
          vec3 c = mix(deep, refl * vec3(0.82, 0.88, 0.95), fres);
          // far water fades into the haze at the horizon
          float fogF = smoothstep(380.0, 1700.0, dist);
          c = mix(c, vec3(0.1, 0.085, 0.16), fogF * 0.85);
          gl_FragColor = vec4(c, 1.0);
        }`,
    },
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.25, SHORE_Z + 1000);
  const render = water.onBeforeRender;
  water.onBeforeRender = (...a) => {
    water.material.uniforms.time.value = (performance.now() / 1000) % 1000;
    render.call(water, ...a);
  };
  return water;
}

// Beyond the site: dark parkland running back to a lit city skyline across the haze.
function buildSurroundings() {
  const g = new THREE.Group();
  // land: everything behind the quay line
  const land = new THREE.Mesh(new THREE.PlaneGeometry(4000, 2000), std(0x0d1411, 1));
  land.rotation.x = -Math.PI / 2;
  land.position.set(0, 0, SHORE_Z - 0.5 - 1000);
  land.receiveShadow = true;
  g.add(land);

  // deterministic scatter so every visit looks the same
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();

  // groves: trees gathered in clumps, the way a landscape is actually planted
  const treeCount = 300;
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std(0x223019, 0.95, { flatShading: true }), treeCount);
  const groves = [];
  while (groves.length < 34) {
    const x = (rnd() - 0.5) * 700;
    const z = -40 - rnd() ** 0.8 * 380;
    if (Math.abs(x) < 50 && z > -45) continue;
    groves.push([x, z]);
  }
  for (const [x, z] of [[-60, 0], [60, -4], [-75, 18], [80, 16], [-110, -10], [120, 4]]) groves.push([x, z]);
  for (let i = 0; i < treeCount; i++) {
    const [gx, gz] = groves[i % groves.length];
    const x = gx + (rnd() - 0.5) * 18;
    const z = Math.min(gz + (rnd() - 0.5) * 18, 12);
    const s = 1.8 + rnd() * 2.4;
    m4.compose(new THREE.Vector3(x, s * 0.9, z), q, new THREE.Vector3(s, s * (0.85 + rnd() * 0.4), s));
    trees.setMatrixAt(i, m4);
  }
  trees.castShadow = true;
  g.add(trees);

  // the city: towers with a procedural grid of windows, about a third of them lit
  const towers = 140;
  const cityMat = std(0x161b26, 0.6, { metalness: 0.2 });
  cityMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCityPos; varying vec3 vCityN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 cp = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vCityPos = cp.xyz; vCityN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCityPos; varying vec3 vCityN;
        float cityHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float side = abs(vCityN.y) < 0.5 ? 1.0 : 0.0;
          float u = abs(vCityN.x) > 0.5 ? vCityPos.z : vCityPos.x;
          vec2 cell = vec2(u / 3.2, vCityPos.y / 3.6);
          vec2 f = fract(cell);
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.22, f.y) * step(f.y, 0.78);
          float h = cityHash(vec3(floor(cell), floor(u / 40.0)));
          float lit = step(0.74, h);
          vec3 tone = mix(vec3(1.0, 0.68, 0.38), vec3(0.85, 0.9, 1.0), step(0.9, h));
          totalEmissiveRadiance += tone * win * lit * side * (0.5 + 0.9 * fract(h * 7.0));
        }`);
  };
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), cityMat, towers);
  for (let i = 0; i < towers; i++) {
    const a = -Math.PI * (0.08 + rnd() * 0.84); // behind the tower as first seen
    const r = 1300 + rnd() * 700;
    const w = 16 + rnd() * 26;
    const h = 24 + rnd() ** 2.2 * 150;
    m4.compose(new THREE.Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r), q, new THREE.Vector3(w, h, w * (0.7 + rnd() * 0.6)));
    city.setMatrixAt(i, m4);
  }
  g.add(city);
  return g;
}
