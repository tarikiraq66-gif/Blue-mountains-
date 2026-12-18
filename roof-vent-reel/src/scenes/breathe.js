// Scene F (0:16.7–0:20.4, split screen top): "help keep you and the attic / breathing throughout the winter."
// Orbiting hero shot of the raised vent: rhythmic airflow "breaths", the sun travelling across the sky
// and a Dec→Mar ticker while the snow keeps piling up around it.
import * as THREE from 'three';
import { Pipeline, remap, easeInOut, col, clamp, lerp, makeNoise2D, fbm } from '../lib/core.js';
import { makeSky, makeEnvironment, addLights, makeGround, makeForest, scatter, makeHills, makeSnowfall } from '../lib/world.js';
import { materials, makeRaisedVent, SnowLayer } from '../lib/models.js';
import { Flow } from '../lib/flow.js';
import { v3 } from '../lib/overlay.js';
import * as tex from '../lib/textures.js';

export default {
  id: 'breathe',
  start: 501,
  frames: 111,
  layout: { split: 736, presenter: true },
  captions: [
    [0, 2.0667, 'help keep you<br>and the attic'],
    [2.0667, 9, 'breathing throughout<br>the winter.'],
  ],
  async build({ renderer, W, H, overlay, clean }) {
    const M = materials();
    const scene = new THREE.Scene();
    const sun0 = v3(-0.8, 0.38, 0.25), sun1 = v3(0.55, 0.62, 0.3);
    scene.environment = makeEnvironment(renderer, { sunDir: v3(0, 0.6, 0.3) });
    scene.environmentIntensity = 0.45;
    scene.fog = new THREE.Fog(col('#cfe3f3'), 60, 380);
    const sky = makeSky({ sunDir: sun0, top: '#3a7bc4', mid: '#85b5e0', horizon: '#d2e5f4' });
    scene.add(sky);
    const { sun } = addLights(scene, { sunDir: sun0, sunIntensity: 3.4, shadowBox: 6, shadowCenter: v3(0, 0.5, -1), hemiIntensity: 0.42, bias: -0.0002 });

    const pitch = 0.5, theta = Math.atan(pitch);
    const roof = new THREE.Group();
    roof.rotation.x = theta;
    scene.add(roof);
    const OFF = 3.2, LEN = 13;
    const shingleMat = new THREE.MeshStandardMaterial({ map: tex.shingles(), roughness: 0.82 });
    shingleMat.map.repeat.set(30, LEN);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 0.1, LEN), [M.trim, M.trim, shingleMat, M.trim, M.trim, M.trim]);
    deck.position.set(0, -0.05, OFF);
    deck.receiveShadow = true;
    roof.add(deck);
    const V = { x: 0, z: -1.2 };
    const vent = makeRaisedVent({ snowCap: true, scale: 1.05, lift: 0.36 });
    const holder = new THREE.Group();
    holder.position.set(V.x, -0.06, V.z);
    vent.rotation.x = -theta;
    holder.add(vent);
    roof.add(holder);
    const snow = new SnowLayer({ width: 14, length: LEN, thickness: 0.5, segW: 260, segL: 240, seed: 44, lip: false, bumpAmp: 0.07,
      taper: { l: 0.01, r: 0.01, t: 0.01, b: 0.01 } });
    snow.group.position.z = OFF;
    snow.extra = (x, z) => {
      const h = Math.hypot(x - V.x, z + OFF - V.z);
      return 0.07 * Math.exp(-((h - 0.45) ** 2) / 0.025) - 0.12 * Math.exp(-(h * h) / 0.06);
    };
    roof.add(snow.group);
    const ridgeCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 30, 6, 16).rotateZ(Math.PI / 2), M.snowPlain);
    ridgeCap.scale.set(1, 0.75, 1);
    ridgeCap.position.set(0, 0.34, OFF - LEN / 2 + 0.1);
    ridgeCap.castShadow = true; ridgeCap.receiveShadow = true;
    roof.add(ridgeCap);

    const ground = makeGround({ amp: 0.4 });
    ground.position.y = -8;
    scene.add(ground);
    scene.add(makeForest(scatter(170, { x0: -80, x1: 80, z0: -95, z1: -14, seed: 51, minS: 1.6, maxS: 3.0 }), { seed: 12, y: () => -8 }));
    scene.add(makeHills({ z: -240, count: 9, height: 70 }));
    const snowfall = makeSnowfall({ count: 9000, box: [22, 14, 22], center: [0, 3, 0], size: 0.05, fall: 1.5, wind: 0.7, viewportHeight: H, fov: 30, near: 1.4 });
    scene.add(snowfall);

    // breathing airflow from all four sides of the louvers
    roof.updateMatrixWorld(true);
    const Rw = holder.localToWorld(v3(0, 0, 0));
    const paths = [];
    const tiers = vent.userData.tiers;
    for (let side = 0; side < 8; side++) {
      const a = side * Math.PI / 4 + 0.2;
      const d = v3(Math.cos(a), 0, Math.sin(a));
      const ti = side % 2 ? 1 : 3;
      const p0 = Rw.clone().add(v3(0, tiers[ti] - 0.06, 0));
      paths.push({
        curve: new THREE.CatmullRomCurve3([
          p0,
          p0.clone().addScaledVector(d, 0.42),
          p0.clone().addScaledVector(d, 0.8).add(v3(0.1, 0.3, 0)),
          p0.clone().addScaledVector(d, 1.0).add(v3(0.5, 1.0, -0.1)),
          p0.clone().addScaledVector(d, 1.1).add(v3(1.3, 1.9, -0.3)),
        ], false, 'centripetal'),
        t0: -1.5, speed: 1.5, count: 30, jitter: 0.05, size: 0.05,
      });
    }
    const flow = new Flow(paths, { color: '#8fe8ff', intensity: 1.9, viewportHeight: H, fov: 30, trail: 12, trailGap: 0.012 });
    scene.add(flow.points);

    const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 700);
    const pipeline = new Pipeline(renderer, W, H, { bloom: { strength: 0.45, radius: 0.45, threshold: 1.6 }, vignette: 0.3 });
    const center = Rw.clone().add(v3(0, 0.7, 0));

    if (!clean) {
      const months = overlay.el('div', 'hud months', ['DEC', 'JAN', 'FEB', 'MAR'].map((m) => `<span>${m}</span>`).join(''));
      const spans = [...months.querySelectorAll('span')];
      overlay.widget((t) => {
        const i = Math.min(3, Math.floor((t / 3.7) * 4));
        spans.forEach((s, k) => s.classList.toggle('on', k === i));
        months.style.opacity = remap(t, 0.1, 0.4);
      });
    }

    const sd = v3(0, 0, 0);
    return {
      scene, camera, pipeline,
      update(t) {
        const k = t / 3.7;
        const a = lerp(-0.62, 0.42, easeInOut(k));
        const r = lerp(5.0, 4.4, k);
        camera.position.set(center.x + Math.sin(a) * r, center.y + lerp(0.55, 0.4, k), center.z + Math.cos(a) * r);
        camera.lookAt(center.x + 0.55 * Math.cos(a), center.y + 0.35, center.z - 0.55 * Math.sin(a));
        camera.updateMatrixWorld();
        // sun crosses the sky (time passing)
        sd.lerpVectors(sun0, sun1, easeInOut(k)).normalize();
        sun.position.copy(sun.target.position).addScaledVector(sd, 60);
        sky.material.uniforms.uSunDir.value.copy(sd);
        sky.material.uniforms.uTime.value = t;
        snowfall.update(t);
        snow.update(0, lerp(0.62, 1.0, k));
        // breathing rhythm
        const breath = (tt) => 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(tt * Math.PI * 2 / 1.25 - 1.2), 1.6);
        flow.update(t, () => breath(t));
        return {};
      },
    };
  },
};
