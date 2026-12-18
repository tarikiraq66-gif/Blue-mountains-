// Scene B (0:04–0:08.9, full frame): "Proper insulation levels of R-60 / and balanced ventilation /
// help keep your attic cold in the winter."
// Cutaway bungalow: insulation grows to R-60, cold air enters at the soffits, sweeps under the roof
// deck and leaves through a raised vent; the attic turns cold while the home stays warm.
import * as THREE from 'three';
import { Pipeline, remap, easeInOut, easeOut, col, clamp, lerp, makeNoise2D, worldUV } from '../lib/core.js';
import { makeSky, makeEnvironment, addLights, makeGround, makeForest, scatter, makeHills, makeSnowfall } from '../lib/world.js';
import { Builder, materials, makeRaisedVent, makeSnowSlab } from '../lib/models.js';
import { Flow } from '../lib/flow.js';
import { v3 } from '../lib/overlay.js';
import * as tex from '../lib/textures.js';

export default {
  id: 'attic',
  start: 121,
  frames: 145,
  layout: { full: true },
  captionY: 1610,
  captions: [
    [0, 2.0, 'Proper insulation<br>levels of R-60'],
    [2.0, 3.3667, 'and balanced<br>ventilation'],
    [3.3667, 9, 'help keep your attic<br>cold in the winter.'],
  ],
  async build({ renderer, W: VW, H: VH, overlay, clean }) {
    const M = materials();
    const scene = new THREE.Scene();
    const sunDir = v3(0.55, 0.55, 0.6);
    scene.environment = makeEnvironment(renderer, { sunDir });
    scene.environmentIntensity = 0.42;
    scene.fog = new THREE.Fog(col('#cfe3f3'), 120, 520);
    const sky = makeSky({ sunDir, top: '#3f7fc4', mid: '#86b6e0', horizon: '#cfe3f3' });
    scene.add(sky);
    addLights(scene, { sunDir, sunIntensity: 3.4, shadowBox: 16, shadowCenter: v3(0, 3, -5), hemiIntensity: 0.4, mapSize: 2048 });

    // ---------------------------------------------------------------- dimensions
    const W = 8.4, D = 10, F = 0.9, Hw = 3.9, pitch = 0.62, oh = 0.7;
    const theta = Math.atan(pitch);
    const ridge = Hw + (W / 2) * pitch;
    const deckY = (x) => ridge - Math.abs(x) * pitch;     // underside line of the roof deck
    const Z0 = 0, Zb = -D;

    const sidingMat = new THREE.MeshStandardMaterial({ map: tex.siding('#8ea4b5'), roughness: 0.8 });
    const paintMat = new THREE.MeshStandardMaterial({ color: col('#efe1c8'), roughness: 0.9, emissive: col('#ff9a4a'), emissiveIntensity: 0.12 });
    const cutMat = new THREE.MeshStandardMaterial({ color: col('#f1ede6'), roughness: 0.8 });
    const woodMat = new THREE.MeshStandardMaterial({ map: tex.wood(), roughness: 0.75 });
    const osbMat = new THREE.MeshStandardMaterial({ map: tex.osb(), roughness: 0.85 });
    const shingleMat = new THREE.MeshStandardMaterial({ map: tex.shingles(), roughness: 0.82 });
    const floorMat = new THREE.MeshStandardMaterial({ map: tex.floor(), roughness: 0.6, emissive: col('#ff8f3a'), emissiveIntensity: 0.08 });
    const soffitMat = new THREE.MeshStandardMaterial({ map: tex.soffit(), roughness: 0.6 });
    const baffleMat = new THREE.MeshStandardMaterial({ color: col('#bfe3f2'), roughness: 0.6 });
    const sectionDark = new THREE.MeshStandardMaterial({ color: col('#4c3b2d'), roughness: 0.9 });

    const b = new Builder();
    // foundation
    b.box(W + 0.1, F, D, M.concrete, 0, F / 2, -D / 2);
    // floor
    b.box(W - 0.44, 0.12, D - 0.22, floorMat, 0, F + 0.06, -D / 2 - 0.11, { uv: 1 });
    // exterior walls (siding outside, paint inside, light section on the cut)
    const wallH = Hw - F;
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.22, wallH, D);
      worldUV(g, 1);
      const mats = s > 0 ? [sidingMat, paintMat, cutMat, cutMat, cutMat, cutMat] : [paintMat, sidingMat, cutMat, cutMat, cutMat, cutMat];
      const m = new THREE.Mesh(g, mats);
      m.position.set(s * (W / 2 - 0.11), F + wallH / 2, -D / 2);
      m.castShadow = true; m.receiveShadow = true;
      scene.add(m);
    }
    {
      const g = new THREE.BoxGeometry(W, wallH, 0.22);
      worldUV(g, 1);
      const m = new THREE.Mesh(g, [cutMat, cutMat, cutMat, cutMat, paintMat, sidingMat]);
      m.position.set(0, F + wallH / 2, Zb + 0.11);
      m.castShadow = true; m.receiveShadow = true;
      scene.add(m);
      // back gable (attic end wall, inside face is sheathing)
      const sh = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, ridge - Hw)]);
      const gg = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false });
      gg.translate(0, Hw, Zb);
      const gm = new THREE.Mesh(gg, [osbMat, cutMat]);
      gm.castShadow = true; gm.receiveShadow = true;
      osbMat.map.repeat.set(0.6, 0.6);
      scene.add(gm);
    }
    // ceiling drywall
    b.box(W - 0.44, 0.05, D - 0.22, cutMat, 0, Hw + 0.025, -D / 2 - 0.11);

    // trusses
    const span = W / 2 + oh;
    const rafterL = span / Math.cos(theta);
    for (let z = -0.25; z > Zb + 0.2; z -= 0.6) {
      b.box(W, 0.16, 0.05, woodMat, 0, Hw + 0.13, z);
      for (const s of [-1, 1]) {
        const cx = s * span / 2, cy = ridge - (span / 2) * pitch - 0.1;
        b.box(rafterL, 0.16, 0.05, woodMat, cx, cy, z, { rz: -s * theta });
        // webs
        const wx = s * W * 0.25;
        const web = (x0, y0, x1, y1) => {
          const len = Math.hypot(x1 - x0, y1 - y0);
          b.box(0.12, len, 0.045, woodMat, (x0 + x1) / 2, (y0 + y1) / 2, z, { rz: -Math.atan2(x1 - x0, y1 - y0) });
        };
        web(wx, Hw + 0.2, s * W * 0.12, deckY(s * W * 0.12) - 0.18);
        web(wx, Hw + 0.2, s * W * 0.37, deckY(s * W * 0.37) - 0.18);
      }
      b.box(0.12, ridge - Hw - 0.35, 0.045, woodMat, 0, (ridge + Hw) / 2 - 0.05, z);
    }
    // soffits + fascia + baffles
    for (const s of [-1, 1]) {
      b.box(oh, 0.04, D + 0.4, soffitMat, s * (W / 2 + oh / 2), Hw - oh * pitch - 0.1, -D / 2 - 0.2, { uv: 0.5 });
      b.box(0.05, 0.32, D + 0.4, M.trim, s * (W / 2 + oh + 0.02), Hw - oh * pitch + 0.02, -D / 2 - 0.2);
      b.box(0.14, 0.12, D + 0.4, M.trim, s * (W / 2 + oh + 0.1), Hw - oh * pitch - 0.05, -D / 2 - 0.2);
      // rafter-vent baffles keep an air channel open above the insulation
      const bl = 1.5 / Math.cos(theta);
      const bx = s * (W / 2 - 0.75);
      b.box(bl, 0.02, D - 0.3, baffleMat, bx, deckY(bx) - 0.19, -D / 2 - 0.1, { rz: -s * theta });
    }
    const body = b.build();
    body.children.forEach((m) => { m.userData.heat = 0.3; });
    scene.add(body);

    // roof deck + shingles + snow, per slope (slope-local: x along slope, toward eave)
    const roofLen = D + 0.4;
    for (const s of [1, -1]) {
      const outer = new THREE.Group();
      if (s < 0) outer.scale.x = -1;
      const frame = new THREE.Group();
      frame.position.set(span / 2, ridge - (span / 2) * pitch, -roofLen / 2 + 0.0);
      frame.rotation.z = -theta;
      outer.add(frame);
      const dg = new THREE.BoxGeometry(rafterL + 0.06, 0.07, roofLen);
      worldUV(dg, 1);
      const deck = new THREE.Mesh(dg, [M.trim, sectionDark, shingleMat, osbMat, sectionDark, sectionDark]);
      deck.position.y = 0.035;
      deck.castShadow = true; deck.receiveShadow = true;
      frame.add(deck);
      const slab = makeSnowSlab(rafterL + 0.1, 0.3, roofLen, { seed: 3 + s, round: { xn: false, xp: true, zn: true, zp: false } });
      slab.position.set(0.02, 0.07, 0);
      frame.add(slab);
      scene.add(outer);
    }
    // ridge cap snow + vent
    const ventZ = -1.25;
    const vent = makeRaisedVent({ snowCap: true, scale: 1.25 });
    vent.position.set(0, ridge + 0.08, ventZ);
    scene.add(vent);
    {
      const ring = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.05, 1.25), M.flashing);
      ring.position.set(0, ridge + 0.1, ventZ);
      scene.add(ring);
    }

    // insulation (extruded fluffy profile, grows upward)
    const insH = 0.62;
    const n = makeNoise2D(5);
    const pts = [];
    const x0 = -W / 2 + 0.23, x1 = W / 2 - 0.23;
    pts.push(new THREE.Vector2(x1, 0));
    pts.push(new THREE.Vector2(x0, 0));
    for (let i = 0; i <= 120; i++) {
      const x = x0 + (x1 - x0) * (i / 120);
      const cap = deckY(x) - Hw - 0.3;
      const y = Math.min(insH + n(x * 2.2, 0.3) * 0.035 + n(x * 7, 4) * 0.015, cap);
      pts.push(new THREE.Vector2(x, Math.max(0.02, y)));
    }
    const ig = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: D - 0.25, bevelEnabled: false, curveSegments: 1 });
    ig.translate(0, 0, -(D - 0.25));
    const insTex = tex.insulation(); insTex.repeat.set(0.9, 0.9);
    const insMat = new THREE.MeshStandardMaterial({ map: insTex, roughness: 1, emissive: col('#000000') });
    const insulation = new THREE.Mesh(ig, insMat);
    insulation.position.set(0, Hw + 0.05, 0);
    insulation.castShadow = true; insulation.receiveShadow = true;
    scene.add(insulation);

    // room furniture (simple, warm)
    const fb = new Builder();
    const sofaMat = new THREE.MeshStandardMaterial({ color: col('#3f5c66'), roughness: 1, emissive: col('#ff8a3c'), emissiveIntensity: 0.05 });
    const rugMat = new THREE.MeshStandardMaterial({ color: col('#b96a4a'), roughness: 1, emissive: col('#ff8a3c'), emissiveIntensity: 0.06 });
    const lampMat = new THREE.MeshStandardMaterial({ color: col('#fff1d8'), emissive: col('#ffc27a'), emissiveIntensity: 2.6 });
    const zb = Zb + 0.7;
    fb.box(2.6, 0.45, 0.95, sofaMat, -0.9, F + 0.12 + 0.3, zb);
    fb.box(2.6, 0.55, 0.22, sofaMat, -0.9, F + 0.12 + 0.75, zb - 0.38);
    fb.box(0.24, 0.62, 0.95, sofaMat, -2.32, F + 0.12 + 0.38, zb);
    fb.box(0.24, 0.62, 0.95, sofaMat, 0.52, F + 0.12 + 0.38, zb);
    fb.box(3.4, 0.015, 2.4, rugMat, -0.6, F + 0.13, zb + 1.6);
    fb.box(0.05, 1.5, 0.05, M.metal, 1.6, F + 0.12 + 0.75, zb - 0.1);
    fb.add(new THREE.CylinderGeometry(0.22, 0.32, 0.38, 20, 1, false).translate(1.6, F + 0.12 + 1.65, zb - 0.1), lampMat);
    // back-wall window with bright winter light
    fb.box(1.6, 1.3, 0.06, M.trim, 2.6, F + 1.9, Zb + 0.24);
    fb.add(new THREE.BoxGeometry(1.4, 1.1, 0.02).translate(2.6, F + 1.9, Zb + 0.28),
      new THREE.MeshStandardMaterial({ color: col('#dfeefa'), emissive: col('#cfe6ff'), emissiveIntensity: 0.9 }));
    // exterior window on the right wall
    fb.box(0.1, 1.5, 1.4, M.trim, W / 2 + 0.03, F + 1.7, -5.5);
    fb.add(new THREE.BoxGeometry(0.06, 1.3, 1.2).translate(W / 2 + 0.06, F + 1.7, -5.5), M.glassWarm);
    const furn = fb.build();
    furn.children.forEach((m) => { m.userData.heat = 0.5; });
    scene.add(furn);
    const lamp = new THREE.PointLight(col('#ffb066'), 9, 6, 1.6);
    lamp.position.set(1.4, F + 1.4, zb + 0.6);
    scene.add(lamp);

    // tinted air volumes (warm room, cold attic)
    const prism = new THREE.Shape([new THREE.Vector2(-W / 2 + 0.25, 0), new THREE.Vector2(W / 2 - 0.25, 0), new THREE.Vector2(0, ridge - Hw - 0.25)]);
    const coldGeo = new THREE.ExtrudeGeometry(prism, { depth: D - 0.4, bevelEnabled: false });
    coldGeo.translate(0, Hw + 0.05, -(D - 0.4) - 0.05);
    const coldMat = new THREE.MeshBasicMaterial({ color: col('#4fa8ff'), transparent: true, opacity: 0, depthWrite: false });
    const cold = new THREE.Mesh(coldGeo, coldMat);
    cold.renderOrder = 3;
    scene.add(cold);
    const warmMat = new THREE.MeshBasicMaterial({ color: col('#ffb36b'), transparent: true, opacity: 0.1, depthWrite: false });
    const warmVol = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, Hw - F - 0.2, D - 0.5), warmMat);
    warmVol.position.set(0, (Hw + F) / 2 + 0.05, -D / 2 - 0.1);
    warmVol.renderOrder = 3;
    scene.add(warmVol);

    // surroundings
    scene.add(makeGround({ amp: 0.3, flat: (x, z) => clamp((Math.hypot(x, z + 5) - 9) / 8) }));
    const bank = makeSnowSlab(W + 2.2, 0.5, 1.2, { seed: 9, r: 0.4 });
    bank.position.set(0, 0, 0.3); bank.scale.z = 0.8;
    scene.add(bank);
    scene.add(makeForest(scatter(90, { x0: -110, x1: 110, z0: -140, z1: -45, seed: 13, minS: 1.0, maxS: 2.0 }), { seed: 3 }));
    scene.add(makeForest(scatter(16, { x0: -34, x1: 34, z0: -30, z1: 4, seed: 14, avoid: [[-15, 15, -30, 8]], minS: 0.9, maxS: 1.5 }), { seed: 4 }));
    scene.add(makeHills({ z: -260, count: 8, height: 70 }));
    const snowfall = makeSnowfall({ count: 5000, box: [40, 26, 46], center: [3, 9, 4], size: 0.07, fall: 1.3, wind: 0.5, viewportHeight: VH, fov: 30 });
    scene.add(snowfall);

    // ---------------------------------------------------------------- airflow
    const intake = [], exhaust = [];
    for (const s of [1, -1]) {
      for (const z of [-0.35, -2.4, -4.6, -7.0]) {
        const pts = [
          v3(s * (W / 2 + 1.9), Hw - 1.6, z),
          v3(s * (W / 2 + 0.55), Hw - oh * pitch - 0.18, z),
          v3(s * (W / 2 + 0.05), Hw + 0.05, z),
          v3(s * (W / 2 - 0.75), deckY(W / 2 - 0.75) - 0.11, z),
          v3(s * (W / 2 - 1.6), deckY(W / 2 - 1.6) - 0.15, lerp(z, ventZ, 0.15)),
          v3(s * 1.3, deckY(1.3) - 0.22, lerp(z, ventZ, 0.55)),
          v3(s * 0.35, ridge - 0.5, lerp(z, ventZ, 0.9)),
          v3(0, ridge + 0.15, ventZ),
        ];
        intake.push({ curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), t0: 1.95 + (z === -0.35 ? 0 : 0.06 * Math.abs(z)), speed: 5.4, count: 70, jitter: 0.08, size: 0.11 });
      }
    }
    const vTop = ridge + 0.08 + vent.userData.height;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const pts = [
        v3(0, ridge + 0.5, ventZ),
        v3(Math.cos(a) * 0.55, ridge + 0.75 + (i % 3) * 0.16, ventZ + Math.sin(a) * 0.55),
        v3(Math.cos(a) * 1.1 + 0.3, vTop + 0.5, ventZ + Math.sin(a) * 0.9),
        v3(Math.cos(a) * 1.4 + 1.1, vTop + 1.7, ventZ + Math.sin(a) * 1.1),
        v3(Math.cos(a) * 1.6 + 2.4, vTop + 2.8, ventZ + Math.sin(a) * 1.2),
      ];
      exhaust.push({ curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), t0: 3.25 + (i % 3) * 0.05, speed: 2.8, count: 45, jitter: 0.14, size: 0.13 });
    }
    const flowIn = new Flow(intake, { color: '#7fe3ff', intensity: 3.2, viewportHeight: VH, fov: 26, trail: 14, trailGap: 0.011 });
    const flowOut = new Flow(exhaust, { color: '#aeeeff', intensity: 2.8, viewportHeight: VH, fov: 26, trail: 12, trailGap: 0.016 });
    scene.add(flowIn.points, flowOut.points);

    // ---------------------------------------------------------------- camera
    const camera = new THREE.PerspectiveCamera(26, VW / VH, 0.5, 700);
    const pipeline = new Pipeline(renderer, VW, VH, { bloom: { strength: 0.6, radius: 0.5, threshold: 1.5 }, vignette: 0.32 });
    const lookA = v3(1.7, 4.35, -1.2), lookB = v3(0.7, 5.2, -3.2);
    const look = v3(0, 0, 0);
    const camPos = (t) => {
      const k = easeInOut(remap(t, 1.55, 3.7));
      const drift = remap(t, 0, 4.83);
      look.lerpVectors(lookA, lookB, k);
      const yaw = lerp(0.36, 0.2, k) - drift * 0.04, pitchA = lerp(0.16, 0.115, k), dist = lerp(21, 43, k) + drift * 1.5;
      return v3(look.x + Math.sin(yaw) * Math.cos(pitchA) * dist, look.y + Math.sin(pitchA) * dist, look.z + Math.cos(yaw) * Math.cos(pitchA) * dist);
    };

    // ---------------------------------------------------------------- overlay
    if (!clean) {
      const bx = W / 2 - 1.05;
      const svgNS = 'http://www.w3.org/2000/svg';
      const bracket = document.createElementNS(svgNS, 'path');
      bracket.setAttribute('class', 'leader');
      bracket.setAttribute('fill', 'none');
      overlay.svg.appendChild(bracket);
      const grow = (t) => easeOut(remap(t, 0.15, 1.7));
      overlay.label({
        text: 'R-0', kind: 'light', dx: 130, dy: 0, leader: false, t0: 0.25,
        anchor: (t) => v3(bx, Hw + 0.05 + insH * grow(t) * 0.5, 0),
        update: (e, t) => { const r = Math.round((grow(t) * 60) / 5) * 5; e.innerHTML = r >= 60 ? 'R-60 <small>insulation</small>' : `R-${r}`; },
      });
      overlay.widget((t, cam) => {
        const k = grow(t);
        const [ax, ay] = overlay.project(v3(bx, Hw + 0.05, 0.02), cam);
        const [, by] = overlay.project(v3(bx, Hw + 0.05 + insH * Math.max(k, 0.02), 0.02), cam);
        const x = ax + 52;
        bracket.setAttribute('d', `M ${x - 16} ${ay} L ${x} ${ay} L ${x} ${by} L ${x - 16} ${by}`);
        bracket.style.opacity = remap(t, 0.15, 0.4);
      });
      overlay.label({ text: 'Air in', anchor: v3(W / 2 + 0.45, Hw - oh * pitch - 0.15, 0), t0: 2.15, kind: 'cold', dx: 70, dy: 110 });
      overlay.label({ text: 'Air in', anchor: v3(-W / 2 - 0.45, Hw - oh * pitch - 0.15, 0), t0: 2.25, kind: 'cold', dx: -40, dy: 110 });
      overlay.label({ text: 'Air out', anchor: v3(0.2, vTop + 1.2, ventZ), t0: 3.45, kind: 'cold', dx: -170, dy: -40 });
      overlay.label({ text: '<span class="ico">❄</span>Cold attic', anchor: v3(-1.2, Hw + 1.05, -0.2), t0: 3.75, kind: 'cold', leader: false });
      overlay.label({ text: '<span class="ico">🔥</span>Warm home', anchor: v3(-1.0, F + 1.5, -0.2), t0: 3.95, kind: 'warm', leader: false });
    }

    return {
      scene, camera, pipeline,
      update(t) {
        camera.position.copy(camPos(t));
        camera.lookAt(look);
        camera.updateMatrixWorld();
        snowfall.update(t);
        sky.material.uniforms.uTime.value = t;
        insulation.scale.y = Math.max(0.02, easeOut(remap(t, 0.15, 1.7)));
        flowIn.update(t);
        flowOut.update(t);
        coldMat.opacity = 0.11 * easeInOut(remap(t, 3.35, 4.1));
        return {};
      },
    };
  },
};
