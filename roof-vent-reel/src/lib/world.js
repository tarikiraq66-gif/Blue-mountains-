// Environment pieces shared by all scenes: sky, image-based light, sun, ground,
// pine trees, distant blue hills and falling snow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, makeNoise2D, fbm, col } from './core.js';
import * as tex from './textures.js';

// --------------------------------------------------------------------------- sky
const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uTop, uMid, uHorizon, uSun;
uniform vec3 uSunDir;
uniform float uCloud, uTime;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a*noise(p); p *= 2.1; a *= 0.5; } return s; }
void main() {
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
  c = mix(c, uTop, smoothstep(0.18, 0.75, h));
  float sd = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
  c += uSun * (pow(sd, 6.0) * 0.35 + pow(sd, 120.0) * 1.5);
  // soft overcast streaks
  vec2 uv = vDir.xz / max(vDir.y + 0.18, 0.05);
  float cl = fbm(uv * 0.9 + vec2(uTime * 0.02, 0.0));
  cl = smoothstep(0.45, 0.85, cl) * smoothstep(0.0, 0.35, h) * uCloud;
  c = mix(c, uHorizon * 1.08, cl * 0.55);
  if (vDir.y < 0.0) c = uHorizon;
  gl_FragColor = vec4(c, 1.0);
}`;

export function makeSky({
  top = '#5d8fc0', mid = '#9dc0de', horizon = '#dde9f2', sun = '#fff1d6',
  sunDir = new THREE.Vector3(0.5, 0.35, -0.6), cloud = 0.8, radius = 900,
} = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: col(top) }, uMid: { value: col(mid) }, uHorizon: { value: col(horizon) },
      uSun: { value: col(sun) }, uSunDir: { value: sunDir.clone().normalize() },
      uCloud: { value: cloud }, uTime: { value: 0 },
    },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.heat = 0.0;
  mesh.userData.isSky = true;
  return mesh;
}

/** Image based lighting baked from a sky + snow ground. */
export function makeEnvironment(renderer, skyOpts = {}) {
  const env = new THREE.Scene();
  env.add(makeSky({ ...skyOpts, radius: 50, cloud: 0 }));
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(49, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: col('#e9eef3') }),
  );
  ground.position.y = -2;
  env.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.03);
  pmrem.dispose();
  return rt.texture;
}

export function addLights(scene, {
  sunDir = new THREE.Vector3(0.55, 0.7, 0.45), sunColor = '#fff2e0', sunIntensity = 2.4,
  hemiSky = '#cfe2f5', hemiGround = '#f2f4f7', hemiIntensity = 0.55,
  shadowBox = 30, shadowCenter = new THREE.Vector3(), mapSize = 2048, bias = -0.0004,
} = {}) {
  const hemi = new THREE.HemisphereLight(col(hemiSky), col(hemiGround), hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(col(sunColor), sunIntensity);
  sun.position.copy(shadowCenter).add(sunDir.clone().normalize().multiplyScalar(60));
  sun.target.position.copy(shadowCenter);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  const s = sun.shadow.camera;
  s.left = -shadowBox; s.right = shadowBox; s.top = shadowBox; s.bottom = -shadowBox;
  s.near = 1; s.far = 160;
  sun.shadow.bias = bias;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  return { hemi, sun };
}

// ------------------------------------------------------------------------ ground
export function makeGround({ size = 400, seg = 160, seed = 2, amp = 0.35, flat = null } = {}) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const n = makeNoise2D(seed);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let h = fbm(n, x * 0.04, z * 0.04, 3) * amp;
    if (flat) h *= flat(x, z);
    p.setY(i, h);
  }
  g.computeVertexNormals();
  const map = tex.snow(); map.repeat.set(size / 4, size / 4);
  const m = new THREE.MeshStandardMaterial({ color: col('#ffffff'), map, roughness: 0.92, metalness: 0 });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.userData.heat = 0.06;
  return mesh;
}

// ------------------------------------------------------------------------- trees
function pineGeometry(seed = 1) {
  const r = rng(seed);
  const parts = [];
  const green = new THREE.Color('#1d3a30'), green2 = new THREE.Color('#2b4d3d');
  const white = new THREE.Color('#f4f7fa');
  const paint = (g, c) => {
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const trunk = new THREE.CylinderGeometry(0.12, 0.18, 1.2, 6).translate(0, 0.6, 0);
  parts.push(paint(trunk.toNonIndexed(), new THREE.Color('#4a3424')));
  const tiers = 4;
  for (let k = 0; k < tiers; k++) {
    const y0 = 0.7 + k * 1.15;
    const rad = 1.9 - k * 0.38;
    const h = 2.1 - k * 0.2;
    const cone = new THREE.ConeGeometry(rad, h, 9, 1).toNonIndexed();
    cone.rotateY(r() * 6.28).translate(0, y0 + h / 2, 0);
    paint(cone, k % 2 ? green2 : green);
    parts.push(cone);
    // snow cap: a slightly fatter, shorter cone on the top part of the tier
    const capH = h * 0.42;
    const cap = new THREE.ConeGeometry(rad * 0.46, capH, 9, 1).toNonIndexed();
    cap.rotateY(r() * 6.28).translate(0, y0 + h - capH / 2 + 0.04, 0);
    paint(cap, white);
    parts.push(cap);
    // drooping snow skirt patches
    const skirt = new THREE.ConeGeometry(rad * 0.98, h * 0.16, 9, 1, true).toNonIndexed();
    skirt.rotateY(r() * 6.28).translate(0, y0 + h * 0.09, 0);
    paint(skirt, white);
    parts.push(skirt);
  }
  const g = mergeGeometries(parts);
  // organic jitter
  const p = g.attributes.position;
  const n = makeNoise2D(seed + 7);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = n(x * 1.3 + y, z * 1.3 - y) * 0.12;
    p.setXYZ(i, x * (1 + d), y, z * (1 + d));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Instanced pine forest. `spots` = array of {x, z, s} or a generator config.
 */
export function makeForest(spots, { seed = 5, y = (x, z) => 0 } = {}) {
  const geo = pineGeometry(seed);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const r = rng(seed * 3 + 1);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
  spots.forEach((sp, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2);
    const sc = sp.s ?? (0.8 + r() * 0.6);
    s.set(sc * (0.9 + r() * 0.2), sc * (0.95 + r() * 0.3), sc * (0.9 + r() * 0.2));
    pos.set(sp.x, y(sp.x, sp.z) - 0.1, sp.z);
    m.compose(pos, q, s);
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.heat = 0.1;
  return mesh;
}

/** Scatter helper: random points in a rectangle, avoiding a list of keep-out boxes. */
export function scatter(count, { x0, x1, z0, z1, seed = 9, avoid = [], minS = 0.8, maxS = 1.5 }) {
  const r = rng(seed);
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 50) {
    const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
    if (avoid.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3])) continue;
    out.push({ x, z, s: minS + r() * (maxS - minS) });
  }
  return out;
}

// -------------------------------------------------------------------- blue hills
export function makeHills({ seed = 4, z = -260, width = 900, height = 70, color = '#8fb0cc', count = 7 } = {}) {
  const g = new THREE.Group();
  const r = rng(seed);
  const n = makeNoise2D(seed);
  for (let i = 0; i < count; i++) {
    const geo = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), zz = p.getZ(k);
      p.setY(k, y * (1 + fbm(n, x * 2 + i * 10, zz * 2, 3) * 0.35));
    }
    geo.computeVertexNormals();
    const shade = new THREE.Color(color).offsetHSL(0, 0, (r() - 0.5) * 0.06);
    const m = new THREE.MeshStandardMaterial({ color: shade, roughness: 1, metalness: 0 });
    const mesh = new THREE.Mesh(geo, m);
    const w = 90 + r() * 140;
    mesh.scale.set(w, height * (0.55 + r() * 0.6), w * 0.5);
    mesh.position.set(-width / 2 + (i + r() * 0.6) * (width / count), -2, z - r() * 80);
    mesh.userData.heat = 0.02;
    g.add(mesh);
  }
  return g;
}

// ------------------------------------------------------------------------- snow
const SNOW_VERT = /* glsl */ `
uniform float uTime, uSize, uFall, uWind, uScale, uNear;
uniform vec3 uBox, uCenter;
attribute vec4 seed;
varying float vAlpha;
void main() {
  vec3 p = seed.xyz * uBox;                     // base position inside box
  float spd = 0.6 + seed.w * 0.8;
  p.y -= uTime * uFall * spd;
  p.x += uTime * uWind * spd + sin(uTime * (0.8 + seed.w) + seed.x * 40.0) * 0.35;
  p.z += cos(uTime * (0.6 + seed.w) + seed.z * 30.0) * 0.25;
  p = mod(p, uBox) - uBox * 0.5 + uCenter;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float size = uSize * (0.45 + seed.w * 0.9);
  gl_PointSize = min(size * uScale / -mv.z, 46.0);
  vAlpha = smoothstep(uNear, uNear * 2.5, -mv.z) * (0.55 + 0.45 * seed.w);
  gl_Position = projectionMatrix * mv;
}`;
const SNOW_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform vec3 uColor;
varying float vAlpha;
void main() {
  float a = texture2D(uMap, gl_PointCoord).a * vAlpha * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
}`;

export function makeSnowfall({
  count = 5000, box = [40, 30, 40], center = [0, 10, 0], size = 0.09, fall = 1.6, wind = 0.5,
  seed = 77, opacity = 0.95, color = '#ffffff', viewportHeight = 1920, fov = 35, near = 1.2,
} = {}) {
  const r = rng(seed);
  const a = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    a[i * 4] = r(); a[i * 4 + 1] = r(); a[i * 4 + 2] = r(); a[i * 4 + 3] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('seed', new THREE.BufferAttribute(a, 4));
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const scale = viewportHeight / (2 * Math.tan((fov * Math.PI) / 360));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSize: { value: size }, uFall: { value: fall }, uWind: { value: wind },
      uScale: { value: scale }, uNear: { value: near }, uBox: { value: new THREE.Vector3(...box) }, uCenter: { value: new THREE.Vector3(...center) },
      uMap: { value: tex.softDot() }, uOpacity: { value: opacity }, uColor: { value: col(color).multiplyScalar(1.15) },
    },
    vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG,
    transparent: true, depthWrite: false,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  pts.userData.thermalHide = true;
  pts.update = (t) => { m.uniforms.uTime.value = t + 10; };
  return pts;
}
