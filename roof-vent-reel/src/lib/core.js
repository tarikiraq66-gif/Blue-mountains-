// Core helpers: math/easing, deterministic noise, and the render pipeline
// (HDR render -> bloom -> optional thermal-camera mix -> ACES + sRGB + vignette + grain).
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const FPS = 30;

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const remap = (x, a, b) => clamp((x - a) / (b - a));
export const smooth = (x) => x * x * (3 - 2 * x);
export const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
export const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOut = (x) => 1 - Math.pow(1 - x, 3);
export const easeIn = (x) => x * x * x;
export const easeOutBack = (x) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
/** 0 -> 1 -> 0 window with soft edges. */
export const pulse = (t, t0, t1, fadeIn = 0.2, fadeOut = 0.2) =>
  Math.min(remap(t, t0, t0 + fadeIn), 1 - remap(t, t1 - fadeOut, t1));

export function rng(seed = 1) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRAD = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
/** 2D simplex noise in [-1, 1]. */
export function makeNoise2D(seed = 1) {
  const r = rng(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  return function (xin, yin) {
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s), j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t), y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    const g0 = GRAD[perm[ii + perm[jj]] % 8];
    const g1 = GRAD[perm[ii + i1 + perm[jj + j1]] % 8];
    const g2 = GRAD[perm[ii + 1 + perm[jj + 1]] % 8];
    let n = 0, tt;
    tt = 0.5 - x0 * x0 - y0 * y0; if (tt > 0) { tt *= tt; n += tt * tt * (g0[0] * x0 + g0[1] * y0); }
    tt = 0.5 - x1 * x1 - y1 * y1; if (tt > 0) { tt *= tt; n += tt * tt * (g1[0] * x1 + g1[1] * y1); }
    tt = 0.5 - x2 * x2 - y2 * y2; if (tt > 0) { tt *= tt; n += tt * tt * (g2[0] * x2 + g2[1] * y2); }
    return 70 * n;
  };
}

export function fbm(noise, x, y, octaves = 4) {
  let a = 0.5, f = 1, s = 0, norm = 0;
  for (let i = 0; i < octaves; i++) { s += a * noise(x * f, y * f); norm += a; f *= 2.03; a *= 0.5; }
  return s / norm;
}

/** Linear-space THREE.Color from an sRGB hex string. */
export const col = (hex) => new THREE.Color(hex);

// ---------------------------------------------------------------------------
// Render pipeline
// ---------------------------------------------------------------------------

const FINAL_FRAG = /* glsl */ `
uniform sampler2D tA;
uniform sampler2D tB;
uniform float uExposure, uSweep, uThermal, uVignette, uGrain, uTime, uLift, uSat;
uniform vec3 uTint;
varying vec2 vUv;

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 c) {
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= uExposure / 0.6;
  c = IN * c; c = RRTAndODTFit(c); c = OUT * c;
  return clamp(c, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec3 c = toSRGB(aces(texture2D(tA, vUv).rgb));
  c = c * uTint + uLift;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(mix(vec3(luma), c, uSat), 0.0, 1.0);
  if (uThermal > 0.0) {
    vec3 th = texture2D(tB, vUv).rgb;
    float m = (1.0 - smoothstep(uSweep - 0.003, uSweep + 0.003, vUv.x)) * uThermal;
    c = mix(c, th, m);
    float d = (vUv.x - uSweep) * 140.0;
    float line = exp(-d * d) + 0.35 * exp(-d * d * 0.02) * step(vUv.x, uSweep);
    float onScreen = step(0.0, uSweep) * step(uSweep, 1.0);
    c += vec3(0.55, 0.85, 1.0) * line * onScreen * uThermal * 0.9;
  }
  vec2 q = vUv - 0.5;
  c *= 1.0 - uVignette * dot(q, q) * 1.8;
  c += (hash(vUv * 1931.7 + uTime * 13.1) - 0.5) * uGrain;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Pipeline {
  constructor(renderer, w, h, opts = {}) {
    this.renderer = renderer;
    this.w = w; this.h = h;
    const rtOpts = { type: THREE.HalfFloatType, samples: 4 };
    this.rtA = new THREE.WebGLRenderTarget(w, h, rtOpts);
    this.rtB = new THREE.WebGLRenderTarget(w, h, rtOpts);
    const b = { strength: 0.45, radius: 0.55, threshold: 1.6, ...(opts.bloom || {}) };
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), b.strength, b.radius, b.threshold);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tA: { value: this.rtA.texture },
        tB: { value: this.rtB.texture },
        uExposure: { value: opts.exposure ?? 1.0 },
        uSweep: { value: -1 },
        uThermal: { value: 0 },
        uVignette: { value: opts.vignette ?? 0.35 },
        uGrain: { value: opts.grain ?? 0.018 },
        uTime: { value: 0 },
        uLift: { value: 0 },
        uSat: { value: opts.saturation ?? 1.12 },
        uTint: { value: new THREE.Vector3(1, 1, 1) },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FINAL_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /**
   * @param {object} o  { time, thermalRender: fn(renderer, rt) | null, sweep, thermal }
   */
  render(scene, camera, o = {}) {
    const r = this.renderer;
    r.setRenderTarget(this.rtA);
    r.clear();
    r.render(scene, camera);
    if (this.bloom.strength > 0) this.bloom.render(r, null, this.rtA, 0, false);

    const u = this.material.uniforms;
    u.uTime.value = o.time ?? 0;
    u.uThermal.value = o.thermal ?? 0;
    u.uSweep.value = o.sweep ?? -1;
    if (o.exposure != null) u.uExposure.value = o.exposure;
    if (o.thermal > 0 && o.thermalRender) {
      r.setRenderTarget(this.rtB);
      r.clear();
      o.thermalRender(r, this.rtB);
    }
    r.setRenderTarget(null);
    this.quad.render(r);
  }

  dispose() {
    this.rtA.dispose(); this.rtB.dispose(); this.bloom.dispose(); this.material.dispose();
  }
}

/** Write world-space UVs on a geometry: uv = projection of position on the face plane / scale. */
export function worldUV(geometry, scale = 1, offset = [0, 0]) {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u, v;
    if (ny >= nx && ny >= nz) { u = x; v = z; } else if (nx >= nz) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / scale + offset[0];
    uv[i * 2 + 1] = v / scale + offset[1];
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}
