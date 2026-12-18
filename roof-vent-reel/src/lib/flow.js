// Glowing airflow particles that travel along curves, with fading trails.
import * as THREE from 'three';
import { rng, clamp } from './core.js';
import * as tex from './textures.js';

const VERT = /* glsl */ `
attribute float alpha;
attribute float psize;
uniform float uScale;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = psize * uScale / -mv.z;
  vAlpha = alpha;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
varying float vAlpha;
void main() {
  float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}`;

/**
 * paths: array of { curve: THREE.Curve, t0: start time, speed (m/s), count, size, jitter, color? }
 * Particles are spawned along each path; a stream "head" grows from the start at t0 so the flow visibly
 * enters the scene, then runs continuously. `fade(pathIndex, t)` can modulate opacity.
 */
export class Flow {
  constructor(paths, {
    trail = 9, trailGap = 0.035, color = '#7fe3ff', intensity = 2.4, size = 0.11,
    seed = 3, viewportHeight = 1920, fov = 30, blending = THREE.AdditiveBlending,
  } = {}) {
    this.paths = paths.map((p) => {
      const curve = p.curve;
      const len = curve.getLength();
      const N = 256;
      const lut = new Float32Array((N + 1) * 3);
      for (let i = 0; i <= N; i++) {
        const v = curve.getPointAt(i / N);
        lut[i * 3] = v.x; lut[i * 3 + 1] = v.y; lut[i * 3 + 2] = v.z;
      }
      return { ...p, len, lut, N };
    });
    this.trail = trail;
    this.trailGap = trailGap;
    const r = rng(seed);
    this.particles = [];
    this.paths.forEach((p, pi) => {
      const count = p.count ?? 40;
      for (let i = 0; i < count; i++) {
        this.particles.push({
          pi, phase: r(), speed: 0.75 + r() * 0.5,
          off: new THREE.Vector3((r() - 0.5), (r() - 0.5), (r() - 0.5)).multiplyScalar(2 * (p.jitter ?? 0.12)),
          size: (p.size ?? size) * (0.6 + r() * 0.8),
        });
      }
    });
    const total = this.particles.length * trail;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(total), 1));
    g.setAttribute('psize', new THREE.BufferAttribute(new Float32Array(total), 1));
    const scale = viewportHeight / (2 * Math.tan((fov * Math.PI) / 360));
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uScale: { value: scale }, uMap: { value: tex.softDot() },
        uColor: { value: new THREE.Color(color).multiplyScalar(intensity) },
      },
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    this.points.userData.thermalHide = true;
    this.opacity = 1;
  }

  sample(p, s, out) {
    const f = clamp(s) * p.N;
    const i = Math.min(Math.floor(f), p.N - 1), k = f - i;
    const a = i * 3, b = a + 3, L = p.lut;
    out.set(L[a] + (L[b] - L[a]) * k, L[a + 1] + (L[b + 1] - L[a + 1]) * k, L[a + 2] + (L[b + 2] - L[a + 2]) * k);
    return out;
  }

  update(t, fade = () => 1) {
    const pos = this.points.geometry.attributes.position;
    const al = this.points.geometry.attributes.alpha;
    const sz = this.points.geometry.attributes.psize;
    const v = new THREE.Vector3();
    let k = 0;
    for (const q of this.particles) {
      const p = this.paths[q.pi];
      const local = t - (p.t0 ?? 0);
      const f = fade(q.pi, t) * this.opacity;
      const head = local * (p.speed ?? 1) / p.len;           // how far the stream front has travelled (0..1+)
      const s0 = ((q.phase + local * (p.speed ?? 1) * q.speed / p.len) % 1 + 1) % 1;
      for (let j = 0; j < this.trail; j++) {
        const s = s0 - j * this.trailGap * (p.speed ?? 1) / p.len * 2.2;
        let a = 0;
        if (local > 0 && s > 0 && s <= head && f > 0) {
          const ends = Math.min(clamp(s / 0.06), clamp((1 - s) / 0.18));
          a = Math.pow(1 - j / this.trail, 1.6) * ends * f;
        }
        this.sample(p, Math.max(s, 0), v);
        // jitter grows a little along the path so streams feel airy
        const spread = 0.4 + 0.6 * clamp(s);
        pos.setXYZ(k, v.x + q.off.x * spread, v.y + q.off.y * spread, v.z + q.off.z * spread);
        al.setX(k, a);
        sz.setX(k, q.size * (1 - j / this.trail * 0.55));
        k++;
      }
    }
    pos.needsUpdate = true; al.needsUpdate = true; sz.needsUpdate = true;
  }
}
