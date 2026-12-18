// Models: dynamic snow layer, houses, raised louvered vent, low-profile box vent.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeNoise2D, fbm, col, worldUV, clamp } from './core.js';
import * as tex from './textures.js';

const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ materials
export const MAT = {};
export function materials() {
  if (MAT.ready) return MAT;
  MAT.trim = new THREE.MeshStandardMaterial({ color: col('#f2f0ea'), roughness: 0.55 });
  MAT.glass = new THREE.MeshStandardMaterial({ color: col('#1c2c3c'), roughness: 0.06, metalness: 0.2, envMapIntensity: 1.6 });
  MAT.glassWarm = new THREE.MeshStandardMaterial({
    color: col('#3a2a1a'), roughness: 0.1, metalness: 0.1, emissive: col('#ffb35c'), emissiveIntensity: 1.9,
  });
  MAT.shutter = new THREE.MeshStandardMaterial({ color: col('#1d2a27'), roughness: 0.6 });
  MAT.concrete = new THREE.MeshStandardMaterial({ color: col('#a8a49c'), roughness: 0.9 });
  MAT.metal = new THREE.MeshStandardMaterial({ color: col('#262a30'), roughness: 0.42, metalness: 0.45, flatShading: true });
  MAT.metalDark = new THREE.MeshStandardMaterial({ color: col('#07080a'), roughness: 0.8, metalness: 0.2 });
  MAT.flashing = new THREE.MeshStandardMaterial({ color: col('#2a2d31'), roughness: 0.5, metalness: 0.5 });
  MAT.snowPlain = new THREE.MeshStandardMaterial({ color: col('#ffffff'), map: tex.snow(), roughness: 0.88 });
  MAT.door = new THREE.MeshStandardMaterial({ color: col('#23313a'), roughness: 0.45 });
  MAT.ready = true;
  return MAT;
}

/** Collects transformed geometries per material and merges them (fewer draw calls). */
export class Builder {
  constructor() { this.parts = new Map(); }
  add(geo, mat, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (matrix) g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  box(w, h, d, mat, x, y, z, { rx = 0, ry = 0, rz = 0, uv = null } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (uv) worldUV(g, uv);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    return this.add(g, mat, m);
  }
  build({ castShadow = true, receiveShadow = true, heat = {} } = {}) {
    const group = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.userData.heat = heat[mat.uuid] ?? heat.default ?? 0.3;
      group.add(mesh);
    }
    return group;
  }
}

// ------------------------------------------------------------------ snow layer
/**
 * A snow blanket in a local frame where the surface is the xz plane (normal +y).
 * x in [-width/2, width/2], z in [-length/2 (top), length/2 (bottom/eave)].
 */
export class SnowLayer {
  constructor({
    width, length, thickness = 0.25, segW = 150, segL = 70, seed = 1,
    meltField = null, heatField = null, holes = [], taper = { l: 0.3, r: 0.3, t: 0.05, b: 0.12 },
    bumpAmp = 0.04, lip = true, wetColor = '#9aa6b2',
  }) {
    materials();
    this.width = width; this.length = length; this.thickness = thickness;
    this.extra = null;
    const g = new THREE.PlaneGeometry(width, length, segW, segL).rotateX(-Math.PI / 2);
    const n = g.attributes.position.count;
    this.geo = g;
    this.base = new Float32Array(n);
    this.edge = new Float32Array(n);
    this.melt = new Float32Array(n);
    this.hole = new Float32Array(n);
    const noise = makeNoise2D(seed);
    const p = g.attributes.position;
    const heat = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), z = p.getZ(i);
      this.base[i] = fbm(noise, x * 0.55, z * 0.55, 3) * bumpAmp + noise(x * 4.1, z * 4.1) * bumpAmp * 0.25;
      const dl = x + width / 2, dr = width / 2 - x, dt = z + length / 2, db = length / 2 - z;
      const e = Math.min(sstep(0, taper.l, dl), sstep(0, taper.r, dr), sstep(0, taper.t, dt), sstep(0, taper.b, db));
      this.edge[i] = Math.sqrt(e);
      this.melt[i] = meltField ? meltField(x, z) : 0;
      let h = 1;
      for (const o of holes) {
        const d = o.w ? Math.max(Math.abs(x - o.x) - o.w / 2, Math.abs(z - o.z) - o.d / 2) : Math.hypot(x - o.x, z - o.z) - o.r;
        h = Math.min(h, sstep(0, o.soft ?? 0.18, d));
      }
      this.hole[i] = h;
      heat[i] = heatField ? heatField(x, z) : 0.15;
    }
    g.setAttribute('heat', new THREE.BufferAttribute(heat, 1));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    this.wet = col(wetColor);
    this.material = new THREE.MeshStandardMaterial({
      color: col('#ffffff'), map: tex.snow(), roughness: 0.86, metalness: 0,
      vertexColors: true, alphaTest: 0.2,
    });
    this.material.map.repeat.set(0.25, 0.25);
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.heatAttr = true;
    this.group = new THREE.Group();
    this.group.add(this.mesh);
    if (lip) {
      const r = thickness * 0.55;
      const cap = new THREE.CapsuleGeometry(r, width - 0.5, 6, 14).rotateZ(Math.PI / 2);
      cap.scale(1, 0.8, 1);
      this.lip = new THREE.Mesh(cap, MAT.snowPlain);
      this.lip.position.set(0, thickness * 0.42, length / 2 - r * 0.6);
      this.lip.castShadow = true;
      this.lip.receiveShadow = true;
      this.lip.userData.heat = 0.15;
      this.group.add(this.lip);
    }
    this.update(0);
  }

  /** p in [0, 1]: melt progress. thicknessScale scales depth (snow accumulation). */
  update(p = 0, thicknessScale = 1) {
    const pos = this.geo.attributes.position;
    const c = this.geo.attributes.color;
    const T = this.thickness * thicknessScale;
    const w = 0.05;
    for (let i = 0; i < pos.count; i++) {
      const m = this.melt[i];
      let cov = sstep(-w, w, 1 + w - p - m) * this.hole[i];
      const x = pos.getX(i), z = pos.getZ(i);
      const extra = this.extra ? this.extra(x, z) : 0;
      const th = T * this.edge[i] * sstep(0, 0.55, cov) + this.base[i] * cov + extra * cov;
      pos.setY(i, Math.max(th, 0.002));
      const wet = 1 - sstep(0.18, 0.55, cov);
      c.setXYZW(i, 1 - (1 - this.wet.r) * wet, 1 - (1 - this.wet.g) * wet, 1 - (1 - this.wet.b) * wet, cov);
    }
    pos.needsUpdate = true;
    c.needsUpdate = true;
    this.geo.computeVertexNormals();
    if (this.lip) this.lip.scale.set(1, thicknessScale, thicknessScale);
  }
}

/**
 * Solid snow slab (box with rounded, bumpy top). Bottom at y = 0.
 * round: which edges get a rounded drop-off { xn, xp, zn, zp } (others stay square, e.g. a cutaway face).
 */
export function makeSnowSlab(w, t, l, { seed = 1, r = 0.14, round = { xn: true, xp: true, zn: true, zp: true }, bump = 0.035, seg = 0.12 } = {}) {
  materials();
  const sw = Math.max(2, Math.round(w / seg)), sl = Math.max(2, Math.round(l / seg));
  const g = new THREE.BoxGeometry(w, t, l, sw, 1, sl).translate(0, t / 2, 0);
  const n = makeNoise2D(seed);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < t - 1e-5) continue;
    const x = p.getX(i), z = p.getZ(i);
    let drop = 0;
    const edge = (d) => { const k = clamp(1 - d / r); return r - Math.sqrt(Math.max(0, r * r - (k * r) ** 2)); };
    if (round.xn) drop = Math.max(drop, edge(x + w / 2));
    if (round.xp) drop = Math.max(drop, edge(w / 2 - x));
    if (round.zn) drop = Math.max(drop, edge(z + l / 2));
    if (round.zp) drop = Math.max(drop, edge(l / 2 - z));
    const b = fbm(n, x * 0.8, z * 0.8, 3) * bump + n(x * 5, z * 5) * bump * 0.2;
    p.setY(i, Math.max(0.01, y - drop * 1.6 + b));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, MAT.snowPlain);
  m.castShadow = true; m.receiveShadow = true;
  m.userData.heat = 0.12;
  return m;
}

// ------------------------------------------------------------------ house
/**
 * Two-storey house, front facade facing +z, origin at ground centre.
 * Returns { group, front: SnowLayer, back: SnowLayer, slopeFrame(x, zLocal) }.
 */
export function makeHouse(o = {}) {
  const M = materials();
  const {
    W = 12, D = 9, H = 6.6, pitch = 0.52, ohSide = 0.45, ohEave = 0.6, roofT = 0.16,
    wall = 'brick', wallTint = '#8f3e2c', foundation = 0.5,
    windowRows = [1.25, 4.3], windowCols = [-4.3, -1.5, 1.5, 4.3], bottomCols = [-4.3, -2.2, 2.2, 4.3], winW = 1.15, winH = 1.6,
    warm = [], door = true, chimney = { x: 3.6, z: -1.3, w: 0.95 },
    snow = {}, shutters = true, sideWindows = true, heat = 0.3, vents = [],
    roofTint = '#3b3f45', trimColor = null, windowStyle = 'classic', porch = null, doorStyle = 'classic',
    chimneyTint = '#8a3a2a', chimneyMortar = '#cbbfae', frameColor = '#15171a',
  } = o;
  const modern = windowStyle === 'modern';
  const T = trimColor ? new THREE.MeshStandardMaterial({ color: col(trimColor), roughness: 0.5 }) : M.trim;
  const frameMat = modern ? new THREE.MeshStandardMaterial({ color: col(frameColor), roughness: 0.45, metalness: 0.2 }) : M.trim;
  const cedar = new THREE.MeshStandardMaterial({ map: tex.wood('#b9774a'), roughness: 0.6 });
  const g = new THREE.Group();
  const b = new Builder();
  const wallMat = new THREE.MeshStandardMaterial({
    map: wall === 'brick' ? tex.brick(wallTint) : wall === 'batten' ? tex.batten(wallTint) : tex.siding(wallTint),
    roughness: 0.88,
  });
  const brickChim = new THREE.MeshStandardMaterial({ map: tex.brick(chimneyTint, chimneyMortar), roughness: 0.9 });
  const theta = Math.atan(pitch);
  const rise = (D / 2) * pitch;

  // foundation + walls
  b.box(W + 0.12, foundation, D + 0.12, M.concrete, 0, foundation / 2, 0);
  b.box(W, H - foundation, D, wallMat, 0, foundation + (H - foundation) / 2, 0, { uv: 1 });
  // gables
  for (const s of [1, -1]) {
    const sh = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, rise)]);
    const gg = new THREE.ShapeGeometry(sh);
    gg.rotateY((s * Math.PI) / 2).translate((s * W) / 2, H, 0);
    b.add(gg, wallMat);
  }
  // windows
  const winIndex = { i: 0 };
  const addWindow = (x, y, z, face) => {
    const warmOne = warm.includes(winIndex.i++);
    const ry = face === 'front' ? 0 : face === 'left' ? -Math.PI / 2 : Math.PI / 2;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
    const part = (w, h, d, mat, px, py, pz) => {
      const gg = new THREE.BoxGeometry(w, h, d).translate(px, py, pz);
      b.add(gg, mat, m);
    };
    if (modern) {
      part(winW + 0.16, winH + 0.16, 0.12, frameMat, 0, winH / 2, 0.02);
      part(winW, winH, 0.05, warmOne ? M.glassWarm : M.glass, 0, winH / 2, 0.07);
      part(0.05, winH, 0.04, frameMat, 0, winH / 2, 0.1);
      part(winW, 0.05, 0.04, frameMat, 0, winH * 0.64, 0.1);
      part(winW + 0.3, 0.07, 0.18, frameMat, 0, -0.06, 0.1);
      return;
    }
    part(winW + 0.2, winH + 0.2, 0.1, M.trim, 0, winH / 2, 0.02);
    part(winW, winH, 0.05, warmOne ? M.glassWarm : M.glass, 0, winH / 2, 0.06);
    part(0.05, winH, 0.04, M.trim, 0, winH / 2, 0.1);
    part(winW, 0.05, 0.04, M.trim, 0, winH * 0.52, 0.1);
    part(0.04, winH, 0.04, M.trim, -winW / 4, winH / 2, 0.1);
    part(0.04, winH, 0.04, M.trim, winW / 4, winH / 2, 0.1);
    part(winW + 0.42, 0.08, 0.2, M.trim, 0, -0.1, 0.1);
    part(winW + 0.32, 0.1, 0.12, M.trim, 0, winH + 0.15, 0.05);
    if (shutters) {
      part(0.42, winH + 0.08, 0.05, M.shutter, -(winW / 2 + 0.34), winH / 2, 0.04);
      part(0.42, winH + 0.08, 0.05, M.shutter, winW / 2 + 0.34, winH / 2, 0.04);
    }
  };
  windowRows.forEach((y, ri) => {
    for (const x of (ri === 0 && door ? bottomCols : windowCols)) addWindow(x, y + foundation * 0.4, D / 2, 'front');
  });
  if (sideWindows) for (const s of [-1, 1]) for (const y of windowRows) addWindow((s * W) / 2, y + foundation * 0.4, 0, s < 0 ? 'left' : 'right');
  if (door && doorStyle === 'wood') {
    b.box(1.45, 2.55, 0.14, frameMat, 0, foundation + 1.22, D / 2 + 0.03);
    b.box(1.15, 2.35, 0.1, cedar, 0, foundation + 1.15, D / 2 + 0.07);
    b.box(0.22, 1.5, 0.04, M.glassWarm, 0.3, foundation + 1.4, D / 2 + 0.13);
    if (!porch) b.box(2.2, 0.2, 1.1, M.concrete, 0, foundation - 0.12, D / 2 + 0.55);
  } else if (door) {
    b.box(1.5, 2.6, 0.14, M.trim, 0, foundation + 1.25, D / 2 + 0.03);
    b.box(1.1, 2.3, 0.1, M.door, 0, foundation + 1.15, D / 2 + 0.07);
    b.box(2.2, 0.2, 1.1, M.concrete, 0, foundation - 0.12, D / 2 + 0.55);
    b.box(2.4, 0.12, 0.9, M.trim, 0, foundation + 2.85, D / 2 + 0.4);
  }
  // covered front porch: cedar posts and ceiling, dark metal shed roof
  let porchInfo = null;
  if (porch) {
    const pw = porch.w ?? 7, pd = porch.d ?? 2.2, ph = porch.h ?? 3.2, z0 = D / 2, zf = D / 2 + pd;
    b.box(pw, 0.22, pd, cedar, 0, foundation * 0.85, z0 + pd / 2, { uv: 1 });
    b.box(2.0, 0.16, 0.6, cedar, 0, foundation * 0.4, zf + 0.3, { uv: 1 });
    const posts = porch.posts ?? [-pw / 2 + 0.2, -1.1, 1.1, pw / 2 - 0.2];
    for (const px of posts) b.box(0.24, ph - foundation, 0.24, cedar, px, foundation + (ph - foundation) / 2, zf - 0.2, { uv: 1 });
    b.box(pw + 0.1, 0.3, 0.3, cedar, 0, ph, zf - 0.2, { uv: 1 });
    const drop = 0.5, ang = Math.atan2(drop, pd + 0.4);
    b.box(pw + 0.5, 0.1, (pd + 0.45) / Math.cos(ang), cedar, 0, ph + 0.18 + drop / 2, z0 + (pd + 0.4) / 2, { rx: ang });
    const pr = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.6, 0.12, (pd + 0.5) / Math.cos(ang)), new THREE.MeshStandardMaterial({ color: col('#24272c'), roughness: 0.4, metalness: 0.5 }));
    pr.position.set(0, ph + 0.3 + drop / 2, z0 + (pd + 0.4) / 2);
    pr.rotation.x = ang;
    pr.castShadow = true; pr.receiveShadow = true; pr.userData.heat = heat;
    g.add(pr);
    const ps = makeSnowSlab(pw + 0.4, 0.22, (pd + 0.35) / Math.cos(ang), { seed: 77, r: 0.12 });
    ps.position.set(0, ph + 0.36 + drop / 2, z0 + (pd + 0.4) / 2);
    ps.rotation.x = ang;
    g.add(ps);
    // lantern + warm spill light under the porch
    b.box(0.22, 0.34, 0.16, M.glassWarm, -1.0, foundation + 2.05, D / 2 + 0.12);
    const pl = new THREE.PointLight(col('#ffb766'), porch.light ?? 7, 9, 2);
    pl.position.set(0, ph - 0.4, z0 + pd * 0.6);
    g.add(pl);
    porchInfo = { light: pl, w: pw, d: pd, h: ph };
  }
  // eave trim
  const ye = H - ohEave * pitch, ze = D / 2 + ohEave, Wr = W + 2 * ohSide;
  for (const s of [1, -1]) {
    b.box(Wr, 0.26, 0.06, T, 0, ye - 0.1, s * ze);
    b.box(Wr, 0.12, 0.14, T, 0, ye - 0.16, s * (ze + 0.08));
  }
  // chimney
  if (chimney) {
    const top = H + rise + 1.1;
    const bottom = H;
    b.box(chimney.w, top - bottom, chimney.w, brickChim, chimney.x, (top + bottom) / 2, chimney.z, { uv: 1 });
    b.box(chimney.w + 0.16, 0.12, chimney.w + 0.16, M.concrete, chimney.x, top + 0.06, chimney.z);
  }
  const body = b.build({ heat: { default: heat, [M.glassWarm.uuid]: heat + 0.22, [M.glass.uuid]: heat + 0.12, [brickChim.uuid]: heat + 0.25 } });
  g.add(body);

  // roof slopes
  const L = (D / 2 + ohEave) / Math.cos(theta);
  const shingleMat = new THREE.MeshStandardMaterial({ map: tex.shingles(roofTint), roughness: 0.82 });
  const soffitMat = new THREE.MeshStandardMaterial({ color: col('#e9ebe8'), roughness: 0.7 });
  const slopes = [];
  for (const s of [1, -1]) {
    const outer = new THREE.Group();
    outer.rotation.y = s > 0 ? 0 : Math.PI;
    const frame = new THREE.Group();
    const R = new THREE.Vector3(0, H + rise, 0), E = new THREE.Vector3(0, ye, ze);
    frame.position.copy(R).add(E).multiplyScalar(0.5);
    frame.rotation.x = theta;
    outer.add(frame);
    const rg = new THREE.BoxGeometry(Wr, roofT, L);
    worldUV(rg, 1);
    const roof = new THREE.Mesh(rg, [T, T, shingleMat, porch ? cedar : soffitMat, T, T]);
    roof.castShadow = true; roof.receiveShadow = true;
    roof.userData.heat = heat + 0.05;
    frame.add(roof);
    // holes for chimney / vents (in slope-local coords)
    const holes = [];
    const toLocal = (wx, wz) => {
      // local x = world x * s, local z: distance along slope from frame centre
      const lz = (s * wz - (R.z + E.z) / 2) / Math.cos(theta);
      return { x: wx * s, z: lz };
    };
    if (chimney) {
      const c = toLocal(chimney.x, chimney.z);
      holes.push({ x: c.x, z: c.z, w: chimney.w + 0.1, d: chimney.w / Math.cos(theta) + 0.1, soft: 0.25 });
    }
    const sOpts = s > 0 ? (snow.front || {}) : (snow.back || {});
    for (const v of (s > 0 ? vents : [])) holes.push({ x: v.x, z: v.z, r: v.r ?? 0.32, soft: 0.2 });
    const layer = new SnowLayer({
      width: Wr + 0.1, length: L + 0.05, thickness: snow.thickness ?? 0.28, seed: (snow.seed ?? 1) + (s > 0 ? 0 : 50),
      holes, ...sOpts,
    });
    layer.group.position.y = roofT / 2;
    frame.add(layer.group);
    g.add(outer);
    slopes.push({ frame, layer, outer, toLocal });
  }
  // vents on the front slope (upright bodies)
  const ventObjs = [];
  for (const v of vents) {
    const vent = v.type === 'low' ? makeLowVent() : makeRaisedVent({ snowCap: true });
    const holder = new THREE.Group();
    holder.position.set(v.x, roofT / 2, v.z);
    slopes[0].frame.add(holder);
    if (v.type === 'low') holder.add(vent);
    else {
      vent.rotation.x = -theta; // stand upright
      vent.position.y = -0.05;
      holder.add(vent);
      const flash = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.02, 0.85), M.flashing);
      flash.position.y = 0.01;
      holder.add(flash);
    }
    ventObjs.push(holder);
  }
  g.userData = { W, D, H, rise, theta, L, Wr, ye, ze, porch: porchInfo };
  return { group: g, front: slopes[0].layer, back: slopes[1].layer, frontFrame: slopes[0].frame, slopes, vents: ventObjs, info: g.userData };
}

// ------------------------------------------------------------------ vents
const SQ = Math.SQRT2;
function frustum(topHalf, botHalf, h, open = false) {
  return new THREE.CylinderGeometry(topHalf * SQ, botHalf * SQ, h, 4, 1, open).rotateY(Math.PI / 4);
}

/** Raised louvered static roof vent (tower with stacked flared louvers). Origin at base, +y up. */
export function makeRaisedVent({ snowCap = true, scale = 1, lift = 0 } = {}) {
  const M = materials();
  const g = new THREE.Group();
  const add = (geo, mat, y) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y; m.castShadow = true; m.receiveShadow = true;
    m.userData.heat = 0.35;
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(0.44, 0.34 + lift, 0.44), M.metal, (0.34 + lift) / 2);
  const tiers = 4, th = 0.105, gap = 0.128, y0 = 0.31 + lift;
  add(new THREE.BoxGeometry(0.4, 0.5, 0.4), M.metalDark, y0 + 0.24);
  for (let i = 0; i < tiers; i++) {
    const y = y0 + i * gap + th / 2;
    add(frustum(0.255, 0.335, th, true), M.metal, y);
    // rolled lip at the louver edge
    add(frustum(0.338, 0.342, 0.012, true), M.metal, y - th / 2 + 0.006);
  }
  const capY = y0 + tiers * gap + 0.01;
  add(new THREE.BoxGeometry(0.74, 0.03, 0.74), M.metal, capY);
  add(frustum(0.07, 0.37, 0.11), M.metal, capY + 0.07);
  if (snowCap) {
    const s = new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    s.scale(1.05, 0.28, 1.05);
    const m = add(s, M.snowPlain, capY + 0.09);
    m.userData.heat = 0.12;
  }
  g.scale.setScalar(scale);
  g.userData.height = (capY + 0.12) * scale;
  g.userData.tiers = Array.from({ length: tiers }, (_, i) => (y0 + i * gap + th / 2) * scale);
  return g;
}

/** Low-profile box vent sitting on the roof plane (local frame, +y = roof normal). */
export function makeLowVent() {
  const M = materials();
  const g = new THREE.Group();
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 0.75), M.flashing);
  flash.position.y = 0.01;
  if (!MAT.lowVent) MAT.lowVent = new THREE.MeshStandardMaterial({ color: col('#2b3036'), roughness: 0.42, metalness: 0.25, flatShading: true });
  const hood = new THREE.Mesh(frustum(0.2, 0.26, 0.13), MAT.lowVent);
  hood.position.y = 0.085;
  hood.scale.set(1, 1, 0.85);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.02), M.metalDark);
  slot.position.set(0, 0.05, 0.225);
  for (const m of [flash, hood, slot]) { m.castShadow = true; m.receiveShadow = true; m.userData.heat = 0.35; g.add(m); }
  return g;
}
