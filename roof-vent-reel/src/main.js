// Render stage: builds one scene at a time and renders deterministic frames on request.
// Driven by tools/render.js through window.setupScene / window.renderFrame.
import * as THREE from 'three';
import { FPS } from './lib/core.js';
import { Overlay } from './lib/overlay.js';
import street from './scenes/street.js';
import attic from './scenes/attic.js';
import vents from './scenes/vents.js';
import breathe from './scenes/breathe.js';
import endcard from './scenes/endcard.js';

export const SCENES = { street, attic, vents, breathe, endcard };
window.SCENE_LIST = Object.values(SCENES).map((s) => ({ id: s.id, start: s.start, frames: s.frames, layout: s.layout }));

const W = 1080, H = 1920;
let current = null;

window.setupScene = async (id, opts = {}) => {
  await Promise.all(['600', '700', '800'].map((w) => document.fonts.load(`${w} 40px Montserrat`)));
  const def = SCENES[id];
  if (!def) throw new Error('unknown scene ' + id);
  // plate: picture only (no captions/logo/presenter); callouts are still built, hidden, and their
  // projected anchors are returned per frame so Remotion can draw them.
  const plate = !!opts.plate;
  const clean = !!opts.clean || plate;
  const split = !clean && def.layout.split ? def.layout.split : null;
  const glH = clean ? (def.layout.split || H) : (split || H);

  const canvas = document.getElementById('gl');
  const frame = document.getElementById('frame');
  frame.style.height = (clean ? glH : H) + 'px';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, glH, false);
  canvas.style.width = W + 'px';
  canvas.style.height = glH + 'px';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const pres = document.getElementById('presenter');
  const seam = document.getElementById('seam');
  if (split) {
    pres.style.display = 'block';
    pres.style.top = split + 'px';
    pres.style.height = H - split + 'px';
    seam.style.display = 'block';
    seam.style.top = split - 3 + 'px';
  }

  const overlay = new Overlay(document.getElementById('overlay'), { width: W, height: clean ? glH : H, glTop: 0, glWidth: W, glHeight: glH });
  overlay.root.style.visibility = plate ? 'hidden' : 'visible';
  const ctx = { renderer, W, H: glH, overlay, clean: !!opts.clean, split, opts };
  const built = await def.build(ctx);
  if (!clean) {
    if (def.logo !== false) overlay.logo(def.logo || {});
    overlay.setCaptions(def.captions, { y: split ? split : def.captionY ?? 1500 });
  }
  current = { def, built, renderer, overlay, split, pres, clean, plate };
  return { id, frames: def.frames, start: def.start, glH };
};

window.renderFrame = async (i, presenterSrc) => {
  const { built, overlay, split, pres } = current;
  const t = i / FPS;
  if (split && presenterSrc) {
    pres.src = presenterSrc;
    await pres.decode();
  }
  const o = built.update(t) || {};
  built.pipeline.render(built.scene, built.camera, { ...o, time: t });
  overlay.update(t, built.camera);
  if (!current.plate) return true;
  return overlay.labels.map((L) => {
    const a = typeof L.anchor === 'function' ? L.anchor(t) : L.anchor;
    const [x, y, z] = overlay.project(a, built.camera);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z, html: L.e.innerHTML, kind: L.kind || 'light', t0: L.t0 ?? 0, t1: L.t1 ?? null, dx: L.dx || 0, dy: L.dy || 0, leader: L.leader !== false };
  });
};

window.stageReady = true;
