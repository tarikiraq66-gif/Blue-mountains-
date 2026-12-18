// Scene A (0:00–0:04, split screen top): "If the snow on your roof melts / before everyone else's on
// your street, / your attic is telling you something."
// A snowy street; only the hero house's roof melts. A thermal-camera sweep then reveals the heat leak.
import * as THREE from 'three';
import { Pipeline, makeNoise2D, fbm, remap, easeInOut, easeOut, smooth, col, clamp, lerp } from '../lib/core.js';
import { makeForest, scatter, makeSnowfall, makeDiorama, makeBackdrop } from '../lib/world.js';
import { setupDusk, addWindowSpill, FARMHOUSE } from '../lib/style.js';
import { makeHouse } from '../lib/models.js';
import { v3 } from '../lib/overlay.js';

// Ironbow palette for the thermal pass (sRGB values written straight to the thermal buffer).
const THERMAL_FRAG = /* glsl */ `
varying float vHeat; varying vec3 vN; varying vec3 vW;
uniform float uNoise;
vec3 ironbow(float h) {
  vec3 c0 = vec3(0.04, 0.02, 0.18), c1 = vec3(0.23, 0.06, 0.48), c2 = vec3(0.60, 0.12, 0.55);
  vec3 c3 = vec3(0.89, 0.29, 0.16), c4 = vec3(1.0, 0.64, 0.11), c5 = vec3(1.0, 0.95, 0.69);
  h = clamp(h, 0.0, 1.0) * 5.0;
  if (h < 1.0) return mix(c0, c1, h);
  if (h < 2.0) return mix(c1, c2, h - 1.0);
  if (h < 3.0) return mix(c2, c3, h - 2.0);
  if (h < 4.0) return mix(c3, c4, h - 3.0);
  return mix(c4, c5, h - 4.0);
}
float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  float shade = 0.9 + 0.1 * dot(normalize(vN), normalize(vec3(0.2, 1.0, 0.4)));
  float h = vHeat * shade + (hash(floor(vW * 18.0)) - 0.5) * uNoise;
  gl_FragColor = vec4(ironbow(h), 1.0);
}`;
const THERMAL_VERT = /* glsl */ `
attribute float heat;
uniform float uHeat, uUseAttr;
varying float vHeat; varying vec3 vN; varying vec3 vW;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vHeat = mix(uHeat, heat, uUseAttr);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

function thermalMaterial(heat, useAttr = false) {
  return new THREE.ShaderMaterial({
    uniforms: { uHeat: { value: heat }, uUseAttr: { value: useAttr ? 1 : 0 }, uNoise: { value: 0.025 } },
    vertexShader: THERMAL_VERT, fragmentShader: THERMAL_FRAG,
  });
}

export default {
  id: 'street',
  start: 0,
  frames: 121,
  layout: { split: 872, presenter: true },
  captions: [
    [0, 1.2333, 'If the snow on<br>your roof melts'],
    [1.2333, 2.6, 'before everyone else’s<br>on your street,'],
    [2.6, 9, 'your attic is telling<br>you something.'],
  ],
  async build({ renderer, W, H, overlay, clean }) {
    const scene = new THREE.Scene();
    const env = setupDusk(scene, renderer, { shadowBox: 36, shadowCenter: v3(0, 0, 2), keyIntensity: 1.9, fogNear: 160, fogFar: 700, backdrop: { glowY: 0.55, glowW: 0.24 } });

    // floating street block
    const slab = makeDiorama({ w: 60, d: 32, depth: 5, seed: 4 });
    slab.position.set(0, 0, 2.5);
    scene.add(slab);
    const road = new THREE.Mesh(new THREE.BoxGeometry(60.2, 0.5, 6.4),
      new THREE.MeshStandardMaterial({ color: col('#4d5059'), roughness: 0.75, metalness: 0 }));
    road.position.set(0, -0.15, 12.2);
    road.receiveShadow = true;
    road.userData.heat = 0.1;
    scene.add(road);
    const lineMat = new THREE.MeshStandardMaterial({ color: col('#e7c35a'), roughness: 0.6 });
    for (let x = -28; x <= 28; x += 4) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(2, 0.02, 0.16), lineMat);
      dash.position.set(x, 0.11, 12.2);
      dash.userData.heat = 0.1;
      scene.add(dash);
    }
    const bankMat = new THREE.MeshStandardMaterial({ color: col('#f4f6f8'), roughness: 0.9 });
    for (const z of [8.75, 15.65]) {
      const bank = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 59, 4, 8).rotateZ(Math.PI / 2), bankMat);
      bank.scale.set(1, 0.6, 1.3);
      bank.position.set(0, 0.1, z);
      bank.receiveShadow = true; bank.castShadow = true;
      bank.userData.heat = 0.06;
      scene.add(bank);
    }

    // hero roof melt field (slope-local coordinates; z: -L/2 ridge .. +L/2 eave)
    const n = makeNoise2D(91);
    const spots = [
      { x: -0.6, z: -0.4, r: 2.5, k: 1.0 },
      { x: 2.2, z: 0.7, r: 1.3, k: 0.8 },
      { x: -3.4, z: 0.9, r: 1.1, k: 0.7 },
      { x: 3.8, z: -1.0, r: 0.8, k: 0.62 },
    ];
    const meltField = (x, z) => {
      let h = 0;
      for (const s of spots) h = Math.max(h, s.k * Math.exp(-((x - s.x) ** 2 + ((z - s.z) * 1.3) ** 2) / (s.r * s.r)));
      const nn = fbm(n, x * 0.55, z * 0.55, 4) * 0.5 + 0.5;
      return clamp(h * 0.95 + (nn - 0.5) * 0.45);
    };
    const heatField = (x, z) => 0.32 + 0.62 * smooth(clamp((meltField(x, z) - 0.15) / 0.8));

    const specs = [
      { x: -19, wallTint: '#5f666f', seed: 4, warm: [2] },
      { x: 0, wallTint: '#eef0ee', seed: 1, hero: true, warm: [1, 5, 6, 9] },
      { x: 19, wallTint: '#a7b39d', seed: 7, warm: [3] },
    ];
    let hero = null;
    for (const s of specs) {
      const h = makeHouse({
        ...FARMHOUSE, W: s.hero ? 11 : 10, wallTint: s.wallTint, warm: s.warm,
        windowCols: s.hero ? FARMHOUSE.windowCols : [-3.4, -1.15, 1.15, 3.4], bottomCols: s.hero ? FARMHOUSE.bottomCols : [-3.4, -1.9, 1.9, 3.4],
        porch: s.hero ? FARMHOUSE.porch : { w: 6.4, d: 2.1, h: 3.25, light: 4 },
        heat: s.hero ? 0.42 : 0.3,
        snow: {
          thickness: 0.32, seed: s.seed,
          front: s.hero ? { meltField, heatField } : { heatField: () => 0.17 },
          back: { heatField: () => (s.hero ? 0.5 : 0.17) },
        },
        chimney: { x: s.hero ? 3.6 : -3.2, z: -1.5, w: 0.9 },
      });
      h.group.position.set(s.x, 0, -1.5);
      scene.add(h.group);
      addWindowSpill(h.group, { W: 10, D: 8, intensity: s.hero ? 5 : 3 });
      if (s.hero) hero = h;
    }

    scene.add(makeForest([
      ...scatter(30, { x0: -29, x1: 29, z0: -12.6, z1: -8.2, seed: 3, minS: 0.65, maxS: 1.15 }),
      { x: -9.6, z: -2, s: 0.8 }, { x: 9.4, z: -3.2, s: 0.75 }, { x: -28, z: 0, s: 0.9 }, { x: 28, z: 1.5, s: 0.85 },
      { x: -10, z: 4.5, s: 0.55 }, { x: 10.2, z: 5, s: 0.6 },
    ], { seed: 5 }));
    const snowfall = makeSnowfall({ count: 2200, box: [64, 30, 50], center: [0, 12, 6], size: 0.09, fall: 1.4, wind: 0.6, viewportHeight: H, fov: 34 });
    snowfall.userData.thermalHide = true;
    scene.add(snowfall);

    const camera = new THREE.PerspectiveCamera(34, W / H, 0.5, 900);
    const pipeline = new Pipeline(renderer, W, H, { bloom: { strength: 0.6, radius: 0.55, threshold: 1.2 }, vignette: 0.34, saturation: 1.08 });

    // thermal render: swap every mesh to an ironbow material
    const thermalMats = new Map();
    const getTM = (heat, attr) => {
      const k = attr ? 'attr' : heat.toFixed(3);
      if (!thermalMats.has(k)) thermalMats.set(k, thermalMaterial(heat, attr));
      return thermalMats.get(k);
    };
    const skyThermal = makeBackdrop({ top: '#05020d', mid: '#0a0420', glow: '#000000', bottom: '#05020d' }).material;
    const thermalRender = (r) => {
      const swapped = [];
      scene.traverse((o) => {
        if (o.isPoints && o.userData.thermalHide) { swapped.push([o, null, o.visible]); o.visible = false; return; }
        if (!o.isMesh) return;
        const mat = o.userData.isBackdrop ? skyThermal : getTM(o.userData.heat ?? 0.2, !!o.userData.heatAttr);
        swapped.push([o, o.material, o.visible]);
        o.material = mat;
      });
      const fog = scene.fog; scene.fog = null;
      r.render(scene, camera);
      scene.fog = fog;
      for (const [o, m, v] of swapped) { if (m) o.material = m; o.visible = v; }
    };

    // overlay extras
    if (!clean) {
      overlay.label({ text: 'Your home', anchor: v3(0, 10.9, -1.5), t0: 0.35, t1: 2.55, kind: 'light', dx: 0, dy: -90 });
      overlay.label({ text: 'Neighbours', anchor: v3(19, 10.4, -1.5), t0: 1.45, t1: 2.55, kind: 'cold', dx: 0, dy: -80 });
      overlay.label({ text: 'Heat escaping<small>from the attic</small>', anchor: v3(0.2, 8.4, 0.2), t0: 3.3, kind: 'warm', dx: 300, dy: -40 });
      const tag = overlay.el('div', 'hud thermal-tag', '<span class="rec"></span>THERMAL VIEW');
      const scale = overlay.el('div', 'hud thermal-scale', '<div class="bar"></div><div class="ends"><span>COLD</span><span>HOT</span></div>');
      overlay.widget((t) => {
        const k = remap(t, 2.95, 3.2);
        tag.style.opacity = k; scale.style.opacity = k;
        tag.querySelector('.rec').style.opacity = (Math.floor(t * 3) % 2) ? 1 : 0.25;
      });
    }

    const camA = { p: v3(-27, 30, 58), l: v3(3, 2.2, 0) };
    const camB = { p: v3(-17, 22, 41), l: v3(2.5, 3.6, -1) };
    const tmp = v3(0, 0, 0);

    return {
      scene, camera, pipeline,
      update(t) {
        // camera: slow push-in
        const k = easeInOut(remap(t, 0, 4.03));
        camera.position.lerpVectors(camA.p, camB.p, k);
        tmp.lerpVectors(camA.l, camB.l, k);
        camera.lookAt(tmp);
        camera.updateMatrixWorld();
        snowfall.update(t);
        env.update(t);
        // melting: fast at first, keeps creeping
        const melt = 0.06 + 0.66 * easeOut(remap(t, 0.0, 2.9)) + 0.04 * remap(t, 2.9, 4.0);
        hero.front.update(melt);
        const sweep = lerp(-0.05, 1.06, easeInOut(remap(t, 2.62, 3.35)));
        return { thermal: t > 2.6 ? 1 : 0, sweep: t > 3.35 ? 2 : sweep, thermalRender };
      },
    };
  },
};
