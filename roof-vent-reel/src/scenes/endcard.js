// Scene H (0:22.4–0:26.75, full frame end card): "Book your free assessment" + "and find out if you
// qualify / for an Enbridge rebate up to $1,200."
// Golden-hour hero shot of a well-ventilated home: even snow on the roof, raised vents breathing,
// warm windows. The rebate amount counts up.
import * as THREE from 'three';
import { Pipeline, remap, easeInOut, easeOut, col, clamp, lerp } from '../lib/core.js';
import { makeSky, makeEnvironment, addLights, makeGround, makeForest, scatter, makeHills, makeSnowfall } from '../lib/world.js';
import { makeHouse, makeSnowSlab, materials } from '../lib/models.js';
import { Flow } from '../lib/flow.js';
import { v3 } from '../lib/overlay.js';

const countUp = (el, dt) => {
  const span = el.querySelector('.hl');
  if (!span) return;
  const n = Math.round((1200 * easeOut(clamp(dt / 0.9))) / 10) * 10;
  span.textContent = '$' + n.toLocaleString('en-CA');
};

export default {
  id: 'endcard',
  start: 673,
  frames: 127,
  layout: { full: true },
  logo: false,
  captionY: 1560,
  captions: [
    [0, 1.3667, 'and find out<br>if you qualify'],
    [1.3667, 9, 'for an Enbridge rebate<br>up to <span class="hl">$0</span>', countUp],
  ],
  async build({ renderer, W, H, overlay, clean }) {
    const scene = new THREE.Scene();
    const sunDir = v3(-0.62, 0.3, 0.72);
    scene.environment = makeEnvironment(renderer, { sunDir, top: '#5a86bd', mid: '#b4c9e0', horizon: '#f4dcc6', sun: '#ffd7a8' });
    scene.environmentIntensity = 0.5;
    scene.fog = new THREE.Fog(col('#ead9cb'), 110, 420);
    const sky = makeSky({ sunDir, top: '#3f6fae', mid: '#b9bfd8', horizon: '#f6cda6', sun: '#ffc98a', cloud: 0.6 });
    scene.add(sky);
    addLights(scene, { sunDir, sunColor: '#ffd2a1', sunIntensity: 3.0, shadowBox: 22, shadowCenter: v3(0, 4, 0), hemiSky: '#c9daf0', hemiGround: '#f2e9e0', hemiIntensity: 0.5 });

    materials().glassWarm.emissiveIntensity = 1.85;
    const ventSpots = [{ x: -3.0, z: -1.05 }, { x: 3.0, z: -1.05 }];
    const house = makeHouse({
      wall: 'brick', wallTint: '#8f3e2c', warm: [0, 2, 3, 5, 6, 9, 10], heat: 0.3,
      snow: { thickness: 0.32, seed: 3, front: {}, back: {} },
      chimney: { x: 3.9, z: -1.4, w: 0.95 },
      vents: ventSpots,
    });
    scene.add(house.group);
    house.vents.forEach((v) => v.scale.setScalar(1.35));

    scene.add(makeGround({ amp: 0.3 }));
    const bank = makeSnowSlab(14, 0.6, 1.4, { seed: 5, r: 0.45 });
    bank.position.set(0, 0, 5.6);
    scene.add(bank);
    scene.add(makeForest(scatter(110, { x0: -80, x1: 80, z0: -110, z1: -32, seed: 61, minS: 1.3, maxS: 2.5 }), { seed: 21 }));
    scene.add(makeForest([{ x: -10.5, z: 1.5, s: 1.7 }, { x: 10.8, z: 0.5, s: 1.8 }, { x: -13, z: -3, s: 2.1 }, { x: 13.5, z: -4, s: 2.2 }], { seed: 22 }));
    scene.add(makeHills({ z: -250, count: 8, height: 75, color: '#9fb4cc' }));
    const snowfall = makeSnowfall({ count: 6000, box: [50, 30, 50], center: [0, 10, 12], size: 0.1, fall: 1.1, wind: 0.4, viewportHeight: H, fov: 32, near: 2.0 });
    scene.add(snowfall);

    // gentle breathing from both roof vents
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
    const flow = new Flow(paths, { color: '#bfefff', intensity: 1.5, viewportHeight: H, fov: 32, trail: 10, trailGap: 0.014 });
    scene.add(flow.points);

    const camera = new THREE.PerspectiveCamera(32, W / H, 0.5, 700);
    const pipeline = new Pipeline(renderer, W, H, { bloom: { strength: 0.55, radius: 0.6, threshold: 1.25 }, vignette: 0.36 });

    if (!clean) {
      const scrim = overlay.el('div', 'cta-scrim');
      const head = overlay.el('div', 'cta');
      head.style.top = '120px';
      head.innerHTML = `<img src="/assets/logo.png" style="width:430px;filter:drop-shadow(0 10px 24px rgba(40,20,10,.35))"><div class="head">Book your free assessment</div>`;
      overlay.widget((t) => {
        const k = easeOut(remap(t, 0, 0.5));
        head.style.opacity = k;
        scrim.style.opacity = 0.35 + 0.65 * k;
        head.style.transform = `translateY(${(1 - k) * -20}px)`;
      });
    }

    return {
      scene, camera, pipeline,
      update(t) {
        const k = easeInOut(remap(t, 0, 4.23));
        camera.position.set(lerp(-2.4, 0.8, k), lerp(9.6, 10.2, k), lerp(45, 40, k));
        camera.lookAt(lerp(-0.3, 0.2, k), lerp(5.7, 6.0, k), 0);
        camera.updateMatrixWorld();
        snowfall.update(t);
        sky.material.uniforms.uTime.value = t;
        flow.update(t, () => 0.55 + 0.45 * Math.sin(t * Math.PI * 2 / 1.4));
        return { exposure: 0.9 };
      },
    };
  },
};
