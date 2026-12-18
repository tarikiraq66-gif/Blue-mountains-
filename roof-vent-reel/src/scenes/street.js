// Scene A (0:00–0:04, split screen top): "If the snow on your roof melts / before everyone else's on
// your street, / your attic is telling you something."
// A snowy street; only the hero house's roof melts. A thermal-camera sweep then reveals the heat leak.
import * as THREE from 'three';
import { Pipeline, makeNoise2D, fbm, remap, easeInOut, easeOut, smooth, col, clamp, lerp } from '../lib/core.js';
import { makeSky, makeEnvironment, addLights, makeGround, makeForest, scatter, makeHills, makeSnowfall } from '../lib/world.js';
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
    const sunDir = v3(-0.45, 0.62, 0.65);
    scene.environment = makeEnvironment(renderer, { sunDir });
    scene.environmentIntensity = 0.45;
    scene.fog = new THREE.Fog(col('#cfe0ee'), 60, 260);
    const sky = makeSky({ sunDir, cloud: 0.9, top: '#4a84c2', mid: '#93bde0', horizon: '#d4e4f1' });
    scene.add(sky);
    addLights(scene, { sunDir, sunIntensity: 3.1, shadowBox: 40, shadowCenter: v3(8, 0, 0), hemiIntensity: 0.5 });

    // street + ground
    const ground = makeGround({ amp: 0.25, flat: (x, z) => clamp(Math.abs(z - 13) / 8) });
    scene.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(400, 7, 1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: col('#6d7178'), roughness: 0.7, metalness: 0 }));
    road.position.set(0, 0.03, 13.5);
    road.receiveShadow = true;
    road.userData.heat = 0.1;
    scene.add(road);
    const curbMat = new THREE.MeshStandardMaterial({ color: col('#f4f6f8'), roughness: 0.9 });
    for (const z of [9.6, 17.4]) {
      const bank = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 400, 4, 8).rotateZ(Math.PI / 2), curbMat);
      bank.scale.set(1, 0.6, 1.4);
      bank.position.set(0, 0.12, z);
      bank.receiveShadow = true; bank.castShadow = true;
      bank.userData.heat = 0.06;
      scene.add(bank);
    }

    // hero roof melt field (slope-local coordinates; z: -L/2 ridge .. +L/2 eave)
    const n = makeNoise2D(91);
    const spots = [
      { x: -0.6, z: -0.4, r: 2.6, k: 1.0 },
      { x: 2.2, z: 0.6, r: 1.3, k: 0.8 },
      { x: -3.4, z: 0.9, r: 1.1, k: 0.7 },
      { x: 3.9, z: -1.0, r: 0.8, k: 0.62 },
    ];
    const meltField = (x, z) => {
      let h = 0;
      for (const s of spots) h = Math.max(h, s.k * Math.exp(-((x - s.x) ** 2 + ((z - s.z) * 1.3) ** 2) / (s.r * s.r)));
      const nn = fbm(n, x * 0.55, z * 0.55, 4) * 0.5 + 0.5;
      return clamp(h * 0.95 + (nn - 0.5) * 0.45);
    };
    const heatField = (x, z) => 0.32 + 0.62 * smooth(clamp((meltField(x, z) - 0.15) / 0.8));

    const houses = [];
    const specs = [
      { x: -17, wall: 'siding', wallTint: '#cfd3d4', seed: 4 },
      { x: 0, wall: 'brick', wallTint: '#8f3e2c', seed: 1, hero: true },
      { x: 17, wall: 'siding', wallTint: '#d6c9b1', seed: 7 },
      { x: 34, wall: 'brick', wallTint: '#7c4a3a', seed: 9 },
      { x: -34, wall: 'siding', wallTint: '#9fb0bd', seed: 12 },
    ];
    let hero = null;
    for (const s of specs) {
      const h = makeHouse({
        wall: s.wall, wallTint: s.wallTint, warm: s.hero ? [1, 6] : [2],
        heat: s.hero ? 0.42 : 0.3,
        snow: {
          thickness: 0.3, seed: s.seed,
          front: s.hero ? { meltField, heatField } : { heatField: () => 0.17 },
          back: { heatField: () => (s.hero ? 0.5 : 0.17) },
        },
        chimney: { x: s.hero ? 3.7 : -3.6, z: -1.4, w: 0.95 },
      });
      h.group.position.set(s.x, 0, 0);
      scene.add(h.group);
      houses.push(h);
      if (s.hero) hero = h;
    }

    // backdrop: forest + hills
    scene.add(makeForest(scatter(140, { x0: -70, x1: 70, z0: -48, z1: -9, seed: 3, minS: 1.1, maxS: 2.2 }), { seed: 5 }));
    scene.add(makeForest(scatter(14, { x0: -50, x1: 50, z0: -8, z1: 7, seed: 8, avoid: specs.map((s) => [s.x - 8, s.x + 8, -7, 9]), minS: 0.7, maxS: 1.2 }), { seed: 6 }));
    scene.add(makeHills({ z: -230, count: 8, height: 60 }));
    const snowfall = makeSnowfall({ count: 6000, box: [60, 34, 60], center: [0, 12, 4], size: 0.11, fall: 1.4, wind: 0.6, viewportHeight: H, fov: 34 });
    scene.add(snowfall);

    const camera = new THREE.PerspectiveCamera(34, W / H, 0.5, 600);
    const pipeline = new Pipeline(renderer, W, H, { bloom: { strength: 0.35, radius: 0.5, threshold: 1.6 }, vignette: 0.3 });

    // thermal render: swap every mesh to an ironbow material
    const thermalMats = new Map();
    const getTM = (heat, attr) => {
      const k = attr ? 'attr' : heat.toFixed(3);
      if (!thermalMats.has(k)) thermalMats.set(k, thermalMaterial(heat, attr));
      return thermalMats.get(k);
    };
    const skyThermal = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.015, 0.12), side: THREE.BackSide, depthWrite: false });
    const thermalRender = (r) => {
      const swapped = [];
      scene.traverse((o) => {
        if (o.isPoints && o.userData.thermalHide) { swapped.push([o, null, o.visible]); o.visible = false; return; }
        if (!o.isMesh) return;
        const mat = o.userData.isSky ? skyThermal : getTM(o.userData.heat ?? 0.2, !!o.userData.heatAttr);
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
      overlay.label({ text: '<span class="ico">📍</span>Your home', anchor: v3(0, 10.4, 0.5), t0: 0.35, t1: 2.55, kind: 'light', dx: 0, dy: -70 });
      overlay.label({ text: 'Neighbours', anchor: v3(17, 9.6, 0), t0: 1.45, t1: 2.55, kind: 'cold', dx: 0, dy: -62 });
      overlay.label({ text: 'Heat escaping<small>from the attic</small>', anchor: v3(0.2, 8.6, 1.6), t0: 3.3, kind: 'warm', dx: 330, dy: 10 });
      const tag = overlay.el('div', 'hud thermal-tag', '<span class="rec"></span>THERMAL VIEW');
      const scale = overlay.el('div', 'hud thermal-scale', '<div class="bar"></div><div class="ends"><span>COLD</span><span>HOT</span></div>');
      overlay.widget((t) => {
        const k = remap(t, 2.95, 3.2);
        tag.style.opacity = k; scale.style.opacity = k;
        tag.querySelector('.rec').style.opacity = (Math.floor(t * 3) % 2) ? 1 : 0.25;
      });
    }

    const camA = { p: v3(-21, 20, 47), l: v3(8, 4.5, -2) };
    const camB = { p: v3(-15.5, 16.5, 37), l: v3(6, 5.2, -2) };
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
        sky.material.uniforms.uTime.value = t;
        // melting: fast at first, keeps creeping
        const melt = 0.06 + 0.66 * easeOut(remap(t, 0.0, 2.9)) + 0.04 * remap(t, 2.9, 4.0);
        hero.front.update(melt);
        const sweep = lerp(-0.05, 1.06, easeInOut(remap(t, 2.62, 3.35)));
        return { thermal: t > 2.6 ? 1 : 0, sweep: t > 3.35 ? 2 : sweep, thermalRender };
      },
    };
  },
};
