// Scenes D+E (0:12.7–0:16.7, full frame): "can become buried in snow, / restricting airflow. /
// Raised Maximum vents"
// Close on a low-profile vent while snow piles up and buries it (warm air trapped), then a crane move
// reveals a raised louvered vent standing clear of the same snow, breathing freely.
import * as THREE from 'three';
import { Pipeline, remap, easeInOut, easeOut, col, clamp, lerp, pulse, makeNoise2D, fbm } from '../lib/core.js';
import { makeSky, makeEnvironment, addLights, makeGround, makeForest, scatter, makeHills, makeSnowfall } from '../lib/world.js';
import { materials, makeRaisedVent, makeLowVent, SnowLayer } from '../lib/models.js';
import { Flow } from '../lib/flow.js';
import { v3 } from '../lib/overlay.js';
import * as tex from '../lib/textures.js';

export default {
  id: 'vents',
  start: 382,
  frames: 119,
  layout: { full: true },
  captionY: 1600,
  captions: [
    [0, 1.5, 'can become buried<br>in snow,'],
    [1.5, 2.6667, 'restricting airflow.'],
    [2.6667, 9, 'Raised Maximum vents'],
  ],
  async build({ renderer, W, H, overlay, clean }) {
    const M = materials();
    const scene = new THREE.Scene();
    const sunDir = v3(-0.75, 0.55, 0.3);
    scene.environment = makeEnvironment(renderer, { sunDir });
    scene.environmentIntensity = 0.45;
    scene.fog = new THREE.Fog(col('#cfe3f3'), 40, 300);
    const sky = makeSky({ sunDir, top: '#3a7bc4', mid: '#85b5e0', horizon: '#d2e5f4' });
    scene.add(sky);
    addLights(scene, { sunDir, sunIntensity: 3.6, shadowBox: 7, shadowCenter: v3(0, 0, 0), hemiIntensity: 0.42, mapSize: 2048, bias: -0.0002 });

    // roof frame: local x across, z down-slope (towards camera), y = roof normal
    const pitch = 0.58, theta = Math.atan(pitch);
    const roof = new THREE.Group();
    roof.rotation.x = theta;
    scene.add(roof);
    const shingleMat = new THREE.MeshStandardMaterial({ map: tex.shingles(), roughness: 0.82 });
    const OFF = 3.4, LEN = 14;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 0.1, LEN), [M.trim, M.trim, shingleMat, M.trim, M.trim, M.trim]);
    deck.material[2].map.repeat.set(30, LEN);
    deck.position.set(0, -0.05, OFF);
    deck.receiveShadow = true;
    roof.add(deck);

    const low = { x: -0.85, z: 0.9 }, high = { x: 0.6, z: 0.2 };
    const lowVent = makeLowVent();
    lowVent.position.set(low.x, 0, low.z);
    roof.add(lowVent);
    const lift = 0.36;
    const raised = makeRaisedVent({ snowCap: true, scale: 1.05, lift });
    const holder = new THREE.Group();
    holder.position.set(high.x, -0.06, high.z);
    raised.rotation.x = -theta;
    holder.add(raised);
    roof.add(holder);

    // snow blanket that thickens over time; a mound forms over the low vent
    const pn = makeNoise2D(77);
    const snow = new SnowLayer({ width: 12, length: LEN, thickness: 0.44, segW: 300, segL: 330, seed: 21, lip: false, bumpAmp: 0.06,
      taper: { l: 0.01, r: 0.01, t: 0.01, b: 0.01 },
      meltField: (x, z) => clamp(0.5 + fbm(pn, x * 0.9, z * 0.9, 4) * 0.9 - 0.25 * Math.exp(-((x - low.x) ** 2 + (z + OFF - low.z) ** 2) / 0.2)) });
    snow.group.position.z = OFF;
    const ridgeCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 30, 6, 16).rotateZ(Math.PI / 2), M.snowPlain);
    ridgeCap.scale.set(1, 0.75, 1);
    ridgeCap.position.set(0, 0.3, OFF - LEN / 2 + 0.1);
    ridgeCap.castShadow = true; ridgeCap.receiveShadow = true;
    roof.add(ridgeCap);
    roof.add(snow.group);
    let moundK = 0;
    snow.extra = (x, z) => {
      const dz = z + OFF - low.z;
      const dd = (x - low.x) ** 2 + dz * dz;
      const h = Math.hypot(x - high.x, z + OFF - high.z);
      const ring = 0.06 * Math.exp(-((h - 0.42) ** 2) / 0.02);           // small drift ring around raised vent
      return moundK * 0.26 * Math.exp(-dd / 0.24) + ring;
    };
    const surfaceH = (k, thick) => (x, z) => thick + k * 0.26 * Math.exp(-((x - low.x) ** 2 + (z - low.z) ** 2) / 0.24);

    // backdrop below and beyond the ridge
    const ground = makeGround({ amp: 0.4 });
    ground.position.y = -9;
    scene.add(ground);
    scene.add(makeForest(scatter(150, { x0: -70, x1: 70, z0: -90, z1: -16, seed: 31, minS: 1.6, maxS: 2.8 }), { seed: 9, y: () => -9 }));
    scene.add(makeHills({ z: -260, count: 8, height: 55 }));
    const snowfall = makeSnowfall({ count: 9000, box: [24, 16, 28], center: [0, 3, 0], size: 0.05, fall: 1.7, wind: 0.6, viewportHeight: H, fov: 32, near: 1.6 });
    scene.add(snowfall);

    // warm air trying to escape the buried vent (stalls under the snow)
    const lowWorld = () => roof.localToWorld(v3(low.x, 0, low.z));
    roof.updateMatrixWorld(true);
    const Lw = lowWorld();
    const up = v3(0, 1, 0);
    const trapped = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const d = v3(Math.cos(a), 0, Math.sin(a));
      const p0 = Lw.clone().addScaledVector(up, 0.2);
      trapped.push({
        curve: new THREE.CatmullRomCurve3([
          p0,
          p0.clone().addScaledVector(up, 0.35).addScaledVector(d, 0.12),
          p0.clone().addScaledVector(up, 0.5).addScaledVector(d, 0.32),
          p0.clone().addScaledVector(up, 0.42).addScaledVector(d, 0.52),
        ]),
        t0: 1.5 + (i % 3) * 0.06, speed: 0.6, count: 18, jitter: 0.04, size: 0.09,
      });
    }
    const trappedFlow = new Flow(trapped, { color: '#ff8a3d', intensity: 2.8, viewportHeight: H, fov: 32, trail: 8, trailGap: 0.02 });
    scene.add(trappedFlow.points);

    // red pulse ring on the snow above the buried vent
    const ringGeo = new THREE.RingGeometry(0.48, 0.58, 64, 1).rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: col('#ff3b2f'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    roof.add(ring);
    const ringBase = ringGeo.attributes.position.array.slice();

    // fresh air streaming out of the raised vent's louvers
    roof.updateMatrixWorld(true);
    const Rw = holder.localToWorld(v3(0, 0, 0));
    const out = [];
    const tiers = raised.userData.tiers;
    for (let side = 0; side < 4; side++) {
      const a = side * Math.PI / 2 + 0.35;
      const d = v3(Math.cos(a), 0, Math.sin(a));
      for (const ti of [1, 3]) {
        const y = tiers[ti] - 0.06;
        const p0 = Rw.clone().add(v3(0, y, 0));
        out.push({
          curve: new THREE.CatmullRomCurve3([
            p0,
            p0.clone().addScaledVector(d, 0.42),
            p0.clone().addScaledVector(d, 0.78).add(v3(0.12, 0.32, 0)),
            p0.clone().addScaledVector(d, 0.95).add(v3(0.55, 1.05, 0)),
            p0.clone().addScaledVector(d, 1.05).add(v3(1.3, 1.9, 0)),
          ], false, 'centripetal'),
          t0: 2.75 + side * 0.04 + ti * 0.02, speed: 1.6, count: 34, jitter: 0.05, size: 0.045,
        });
      }
    }
    const freshFlow = new Flow(out, { color: '#8fe8ff', intensity: 1.7, viewportHeight: H, fov: 32, trail: 12, trailGap: 0.012 });
    scene.add(freshFlow.points);

    const camera = new THREE.PerspectiveCamera(32, W / H, 0.1, 700);
    const pipeline = new Pipeline(renderer, W, H, { bloom: { strength: 0.45, radius: 0.45, threshold: 1.6 }, vignette: 0.34 });

    const R = (x, y, z) => roof.localToWorld(v3(x, y, z));
    const camA = { p: R(-0.5, 2.0, 5.9), l: R(-0.85, 0.2, 0.75) };
    const camA2 = { p: R(-0.6, 1.8, 5.2), l: R(-0.85, 0.2, 0.8) };
    const camB = { p: R(0.4, 2.4, 7.5), l: R(0.3, 0.6, -0.3) };
    const camB2 = { p: R(0.4, 2.25, 6.9), l: R(0.33, 0.62, -0.3) };
    const tmpL = v3(0, 0, 0);

    if (!clean) {
      const topOf = (obj, dy) => () => obj.localToWorld(v3(0, dy, 0));
      overlay.label({ text: 'Low-profile vent', anchor: topOf(lowVent, 0.2), t0: 0.15, t1: 1.45, kind: 'light', dx: -150, dy: -230 });
      overlay.label({ text: '<span class="ico">⛔</span>Airflow blocked', anchor: () => lowWorld().add(v3(0, 0.62, 0)), t0: 1.62, t1: 2.55, kind: 'alert', dx: 0, dy: -210 });
      const depth = overlay.el('div', 'hud snow-depth', '<div class="k">❄ SNOW DEPTH</div><div class="v">3 cm</div><div class="bar"><i></i></div>');
      overlay.widget((t) => {
        const k = easeInOut(remap(t, 0.25, 1.35));
        depth.querySelector('.v').textContent = `${Math.round(lerp(3, 44, k))} cm`;
        depth.querySelector('i').style.width = `${lerp(6, 100, k)}%`;
        depth.style.opacity = remap(t, 0.0, 0.2) * (1 - remap(t, 2.45, 2.7));
      });
      overlay.label({ text: '<span class="ico">✓</span>Raised vent<small>stays above the snow</small>', anchor: topOf(raised, 1.02), t0: 3.0, kind: 'go', dx: -190, dy: -190 });
    }

    return {
      scene, camera, pipeline,
      update(t) {
        const kA = easeInOut(remap(t, 0, 2.4));
        const kB = easeInOut(remap(t, 2.42, 3.05));
        const kC = easeOut(remap(t, 3.05, 3.97));
        const pA = v3().lerpVectors(camA.p, camA2.p, kA), lA = v3().lerpVectors(camA.l, camA2.l, kA);
        const pB = v3().lerpVectors(camB.p, camB2.p, kC), lB = v3().lerpVectors(camB.l, camB2.l, kC);
        camera.position.lerpVectors(pA, pB, kB);
        tmpL.lerpVectors(lA, lB, kB);
        camera.lookAt(tmpL);
        camera.updateMatrixWorld();
        snowfall.update(t);
        snowfall.material.uniforms.uOpacity.value = lerp(1.0, 0.7, remap(t, 1.3, 2.6));
        sky.material.uniforms.uTime.value = t;

        const acc = easeInOut(remap(t, 0.25, 1.35));
        moundK = acc;
        const thick = lerp(0.07, 1.0, acc);
        snow.update(lerp(0.62, 0, easeInOut(remap(t, 0.15, 1.0))), thick);
        // ring follows the mound surface
        const pr = ringGeo.attributes.position;
        const sh = surfaceH(acc, 0.44 * thick);
        const sc = 1 + 0.25 * ((t * 1.6) % 1);
        for (let i = 0; i < pr.count; i++) {
          const x = ringBase[i * 3] * sc + low.x, z = ringBase[i * 3 + 2] * sc + low.z;
          pr.setXYZ(i, x, sh(x, z) + 0.03, z);
        }
        pr.needsUpdate = true;
        ringMat.opacity = pulse(t, 1.55, 2.62, 0.2, 0.25) * (1 - ((t * 1.6) % 1)) * 0.9;
        trappedFlow.update(t, () => pulse(t, 1.5, 2.65, 0.15, 0.3));
        freshFlow.update(t);
        return {};
      },
    };
  },
};
