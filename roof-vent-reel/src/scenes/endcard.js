// Scene H (0:22.4–0:26.75, full frame end card): "Book your free assessment" + "and find out if you
// qualify / for an Enbridge rebate up to $1,200."
// Blue-hour diorama: the farmhouse on a floating slab of snowy ground, warm windows and porch light,
// both raised vents breathing. Slow keyframed turntable. Logo, headline and captions come from Remotion.
import * as THREE from 'three';
import { Pipeline, remap, easeInOut, lerp } from '../lib/core.js';
import { makeForest, scatter, makeSnowfall, makeDiorama } from '../lib/world.js';
import { makeHouse } from '../lib/models.js';
import { setupDusk, addWindowSpill, FARMHOUSE, WING } from '../lib/style.js';
import { Flow } from '../lib/flow.js';
import { v3 } from '../lib/overlay.js';

export default {
  id: 'endcard',
  start: 673,
  frames: 130,
  layout: { full: true },
  logo: false,
  captionY: 1560,
  captions: [
    [0, 1.3667, 'and find out<br>if you qualify'],
    [1.3667, 9, 'for an Enbridge rebate<br>up to <span class="hl">$1,200</span>'],
  ],
  async build({ renderer, W, H }) {
    const scene = new THREE.Scene();
    const env = setupDusk(scene, renderer, { shadowBox: 20, shadowCenter: v3(1, 3, 0), keyIntensity: 1.9, fogNear: 160, fogFar: 600, backdrop: { glowY: 0.62 } });

    const slab = makeDiorama({ w: 30, d: 21, depth: 4.2, seed: 11 });
    slab.position.set(1.3, 0, 0.2);
    scene.add(slab);

    const ventSpots = [{ x: -2.7, z: -0.9 }, { x: 2.7, z: -0.9 }];
    const house = makeHouse({
      ...FARMHOUSE, warm: [0, 2, 3, 4, 5, 6, 7, 9, 12], heat: 0.3,
      snow: { thickness: 0.34, seed: 3, front: {}, back: {} },
      chimney: { x: 3.6, z: -1.6, w: 0.9 },
      vents: ventSpots,
    });
    house.group.position.set(-2, 0, -1.5);
    scene.add(house.group);
    house.vents.forEach((v) => v.scale.setScalar(1.3));
    addWindowSpill(house.group, { W: 11, D: 8 });
    const wing = makeHouse({ ...WING, warm: [0, 1], snow: { thickness: 0.3, seed: 8, front: {}, back: {} } });
    wing.group.position.set(-2 + 5.5 + 3.0, 0, -2.0);
    scene.add(wing.group);
    addWindowSpill(wing.group, { W: 6.2, D: 6.6, intensity: 3, xs: [0] });

    // shovelled walkway to the porch
    const walk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 7.6), new THREE.MeshStandardMaterial({ color: '#b9b4ae', roughness: 0.85 }));
    walk.position.set(-2, 0.04, 6.9);
    walk.receiveShadow = true;
    scene.add(walk);

    scene.add(makeForest([
      ...scatter(16, { x0: -13, x1: 15.5, z0: -9.2, z1: -6.2, seed: 61, minS: 0.6, maxS: 1.05 }),
      { x: -10.6, z: -3.5, s: 0.9 }, { x: -12.2, z: 1.5, s: 0.75 }, { x: 13.6, z: -2.5, s: 0.85 }, { x: 14.2, z: 2.8, s: 0.7 },
      { x: -11.8, z: 7.8, s: 0.6 }, { x: 13.8, z: 8.2, s: 0.55 },
    ], { seed: 21 }));
    const snowfall = makeSnowfall({ count: 1600, box: [40, 26, 40], center: [1, 9, 2], size: 0.075, fall: 1.0, wind: 0.35, viewportHeight: H, fov: 30, near: 2.0 });
    scene.add(snowfall);

    scene.updateMatrixWorld(true);
    const paths = [];
    house.vents.forEach((holder, vi) => {
      const base = holder.localToWorld(v3(0, 0, 0));
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.6 + vi;
        const d = v3(Math.cos(a), 0, Math.sin(a));
        const p0 = base.clone().add(v3(0, 0.85, 0));
        paths.push({
          curve: new THREE.CatmullRomCurve3([
            p0, p0.clone().addScaledVector(d, 0.5), p0.clone().addScaledVector(d, 0.9).add(v3(0.2, 0.6, 0)),
            p0.clone().addScaledVector(d, 1.1).add(v3(0.9, 1.6, 0)), p0.clone().addScaledVector(d, 1.2).add(v3(2.0, 2.6, 0)),
          ], false, 'centripetal'),
          t0: -2, speed: 1.4, count: 22, jitter: 0.07, size: 0.09,
        });
      }
    });
    const flow = new Flow(paths, { color: '#bfefff', intensity: 1.6, viewportHeight: H, fov: 30, trail: 10, trailGap: 0.014 });
    scene.add(flow.points);

    const camera = new THREE.PerspectiveCamera(34, W / H, 0.5, 900);
    const pipeline = new Pipeline(renderer, W, H, { bloom: { strength: 0.7, radius: 0.6, threshold: 1.15 }, vignette: 0.4, saturation: 1.08 });
    const target = v3(1.2, 4.4, 0);

    return {
      scene, camera, pipeline,
      update(t) {
        // keyframed turntable: ease from a 3/4 view round to nearly frontal, with a slow push-in
        const k = easeInOut(remap(t, 0, 4.23));
        const a = lerp(-0.5, -0.12, k), r = lerp(78, 70, k), el = lerp(0.36, 0.3, k);
        camera.position.set(target.x + Math.sin(a) * r * Math.cos(el), target.y + Math.sin(el) * r, target.z + Math.cos(a) * r * Math.cos(el));
        camera.lookAt(target.x, lerp(4.2, 4.6, k), target.z);
        camera.updateMatrixWorld();
        snowfall.update(t);
        env.update(t);
        flow.update(t, () => 0.55 + 0.45 * Math.sin(t * Math.PI * 2 / 1.4));
        return { exposure: 1.05 };
      },
    };
  },
};
