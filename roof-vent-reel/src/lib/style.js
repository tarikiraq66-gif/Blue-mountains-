// Shared art direction: blue-hour dusk. Deep navy sky with a peach afterglow on the horizon, cool
// moonlight key, warm glowing windows and porch lights, stars.
import * as THREE from 'three';
import { col } from './core.js';
import { makeSky, makeEnvironment, addLights, makeStars, makeBackdrop } from './world.js';
import { materials } from './models.js';

export const DUSK = {
  sky: { top: '#0c1838', mid: '#2f4c8c', horizon: '#eea58a', sun: '#ffc29a', cloud: 0.28 },
  glowDir: new THREE.Vector3(0.25, 0.035, -1),
  keyDir: new THREE.Vector3(-0.5, 0.78, 0.55),
  key: '#b7caff',
  hemiSky: '#6f8ccc', hemiGround: '#e3e8f5',
  fog: '#4a5f93',
  envSky: { top: '#1b2d60', mid: '#4d69aa', horizon: '#a897b8', sun: '#ffb98f', cloud: 0 },
  window: '#ffad55',
};

/** Sky, IBL, key + hemi light, stars and a dusk fog. Returns { sky, stars, sun, hemi, update(t) }. */
export function setupDusk(scene, renderer, {
  keyDir = DUSK.keyDir, keyIntensity = 1.9, hemiIntensity = 0.7, envIntensity = 0.55,
  shadowBox = 30, shadowCenter = new THREE.Vector3(), mapSize = 2048, bias = -0.0004,
  fogNear = 120, fogFar = 520, stars = true, windowGlow = 2.6, glowDir = DUSK.glowDir, backdrop = null, skySpread = 1, sky: skyOver = {},
} = {}) {
  const skyOpts = { ...DUSK.sky, sunDir: glowDir, spread: skySpread, ...skyOver };
  scene.environment = makeEnvironment(renderer, { ...DUSK.envSky, sunDir: glowDir });
  scene.environmentIntensity = envIntensity;
  scene.fog = fogFar ? new THREE.Fog(col(DUSK.fog), fogNear, fogFar) : null;
  // diorama shots use a screen-space gradient; roof close-ups use the world sky dome
  const sky = backdrop ? makeBackdrop(backdrop === true ? {} : backdrop) : makeSky(skyOpts);
  scene.add(sky);
  let starPts = null;
  if (stars) { starPts = makeStars(); scene.add(starPts); }
  const { sun, hemi } = addLights(scene, {
    sunDir: keyDir, sunColor: DUSK.key, sunIntensity: keyIntensity,
    hemiSky: DUSK.hemiSky, hemiGround: DUSK.hemiGround, hemiIntensity,
    shadowBox, shadowCenter, mapSize, bias,
  });
  const M = materials();
  M.glassWarm.emissive = col(DUSK.window);
  M.glassWarm.emissiveIntensity = windowGlow;
  return {
    sky, stars: starPts, sun, hemi,
    update(t) {
      if (sky.material.uniforms.uTime) sky.material.uniforms.uTime.value = t;
      if (starPts) starPts.update(t);
    },
  };
}

/** Warm light spilling from the front windows onto the snow. */
export function addWindowSpill(group, { W = 11, D = 8, y = 2.2, intensity = 5, xs = null } = {}) {
  for (const x of xs ?? [-W * 0.3, W * 0.3]) {
    const l = new THREE.PointLight(col('#ffae5c'), intensity, 10, 2);
    l.position.set(x, y, D / 2 + 1.6);
    group.add(l);
  }
}

/** The new hero home: a modern farmhouse with a cedar porch and a one-storey side wing. */
export const FARMHOUSE = {
  W: 11, D: 8, H: 6.5, pitch: 0.82, ohSide: 0.35, ohEave: 0.5,
  wall: 'batten', wallTint: '#eef0ee', roofTint: '#2b2e33', trimColor: '#1a1c20',
  windowStyle: 'modern', shutters: false, winW: 1.0, winH: 1.85,
  windowRows: [0.85, 4.15], windowCols: [-3.7, -1.25, 1.25, 3.7], bottomCols: [-3.7, -2.1, 2.1, 3.7],
  doorStyle: 'wood', porch: { w: 7.6, d: 2.3, h: 3.25 },
  chimneyTint: '#77726d', chimneyMortar: '#57524d',
};
export const WING = {
  W: 6.2, D: 6.6, H: 3.7, pitch: 0.82, ohSide: 0.3, ohEave: 0.45,
  wall: 'batten', wallTint: '#eef0ee', roofTint: '#2b2e33', trimColor: '#1a1c20',
  windowStyle: 'modern', shutters: false, winW: 1.0, winH: 1.6, windowRows: [0.95], windowCols: [-1.5, 1.5],
  door: false, sideWindows: false, chimney: null,
};
