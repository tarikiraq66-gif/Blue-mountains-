// Procedural canvas textures (no external image assets needed).
import * as THREE from 'three';
import { rng, makeNoise2D, fbm } from './core.js';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, { srgb = true, repeat = [1, 1] } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function grain(ctx, w, h, amount, seed) {
  const img = ctx.getImageData(0, 0, w, h);
  const r = rng(seed);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function memo(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key).clone();
}

/** Architectural asphalt shingles. One tile = 1 m x 1 m. */
export function shingles(tint = '#3b3f45') {
  return memo('shingles' + tint, () => {
    const S = 1024, rows = 7;
    const [c, x] = canvas(S, S);
    const r = rng(11);
    const base = new THREE.Color(tint);
    const rowH = S / rows;
    x.fillStyle = '#17191c'; x.fillRect(0, 0, S, S);
    for (let row = 0; row < rows; row++) {
      const y = row * rowH;
      let px = -((row * 97) % 160);
      while (px < S) {
        const w = 110 + r() * 120;
        const k = 0.75 + r() * 0.5;
        const cc = base.clone().multiplyScalar(k);
        const g = x.createLinearGradient(0, y, 0, y + rowH);
        g.addColorStop(0, '#' + cc.clone().multiplyScalar(0.8).getHexString());
        g.addColorStop(0.75, '#' + cc.getHexString());
        g.addColorStop(1, '#' + cc.clone().multiplyScalar(1.12).getHexString());
        x.fillStyle = g;
        x.fillRect(px + 2, y + 2, w - 4, rowH - 6);
        // shadow line at the butt edge
        x.fillStyle = 'rgba(0,0,0,0.55)';
        x.fillRect(px, y + rowH - 6, w, 6);
        px += w;
      }
    }
    grain(x, S, S, 38, 5);
    return toTexture(c);
  });
}

/** Red brick with mortar. One tile = 1 m x 1 m (approx. 5 courses). */
export function brick(tint = '#8f3e2c', mortar = '#cbbfae') {
  return memo('brick' + tint + mortar, () => {
    const S = 1024, courses = 13, perRow = 5;
    const [c, x] = canvas(S, S);
    const r = rng(21);
    const base = new THREE.Color(tint);
    x.fillStyle = mortar; x.fillRect(0, 0, S, S);
    const ch = S / courses, bw = S / perRow, m = 7;
    for (let i = 0; i < courses; i++) {
      const off = (i % 2) * bw * 0.5;
      for (let j = -1; j <= perRow; j++) {
        const k = 0.78 + r() * 0.42;
        const cc = base.clone().multiplyScalar(k);
        cc.offsetHSL((r() - 0.5) * 0.02, (r() - 0.5) * 0.08, 0);
        x.fillStyle = '#' + cc.getHexString();
        x.fillRect(j * bw + off + m / 2, i * ch + m / 2, bw - m, ch - m);
        x.fillStyle = 'rgba(255,255,255,0.06)';
        x.fillRect(j * bw + off + m / 2, i * ch + m / 2, bw - m, 3);
      }
    }
    grain(x, S, S, 30, 7);
    return toTexture(c);
  });
}

/** Horizontal lap siding. One tile = 1 m (approx. 6 boards). */
export function siding(tint = '#c9c4b8') {
  return memo('siding' + tint, () => {
    const S = 512, boards = 6;
    const [c, x] = canvas(S, S);
    const base = new THREE.Color(tint);
    const bh = S / boards;
    for (let i = 0; i < boards; i++) {
      const g = x.createLinearGradient(0, i * bh, 0, (i + 1) * bh);
      g.addColorStop(0, '#' + base.clone().multiplyScalar(0.92).getHexString());
      g.addColorStop(0.85, '#' + base.clone().multiplyScalar(1.03).getHexString());
      g.addColorStop(1, '#' + base.clone().multiplyScalar(0.62).getHexString());
      x.fillStyle = g;
      x.fillRect(0, i * bh, S, bh);
    }
    grain(x, S, S, 10, 3);
    return toTexture(c);
  });
}

/** Soft snow albedo with faint blue variation. One tile = 4 m. */
export function snow() {
  return memo('snow', () => {
    const S = 512;
    const [c, x] = canvas(S, S);
    const n = makeNoise2D(3);
    const img = x.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      // tileable via 4D-ish trick: sample on a torus-ish mapping
      const a = (i / S) * Math.PI * 2, b = (j / S) * Math.PI * 2;
      const v = fbm(n, Math.cos(a) * 1.6 + Math.sin(b) * 0.7, Math.sin(a) * 1.6 + Math.cos(b) * 1.7, 4);
      const k = 238 + v * 14;
      const o = (j * S + i) * 4;
      img.data[o] = k - 6; img.data[o + 1] = k - 2; img.data[o + 2] = Math.min(255, k + 8); img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    grain(x, S, S, 10, 9);
    return toTexture(c);
  });
}

/** Light framing lumber. */
export function wood(tint = '#d8b07a') {
  return memo('wood' + tint, () => {
    const W = 256, H = 1024;
    const [c, x] = canvas(W, H);
    const base = new THREE.Color(tint);
    x.fillStyle = '#' + base.getHexString(); x.fillRect(0, 0, W, H);
    const r = rng(31);
    for (let i = 0; i < 70; i++) {
      const px = r() * W;
      x.strokeStyle = `rgba(120,70,30,${0.05 + r() * 0.12})`;
      x.lineWidth = 1 + r() * 3;
      x.beginPath();
      x.moveTo(px, 0);
      for (let y = 0; y <= H; y += 32) x.lineTo(px + Math.sin(y * 0.01 + i) * 6, y);
      x.stroke();
    }
    grain(x, W, H, 14, 13);
    return toTexture(c);
  });
}

/** Oriented strand board (roof deck underside). */
export function osb() {
  return memo('osb', () => {
    const S = 512;
    const [c, x] = canvas(S, S);
    x.fillStyle = '#c49a62'; x.fillRect(0, 0, S, S);
    const r = rng(41);
    for (let i = 0; i < 900; i++) {
      x.save();
      x.translate(r() * S, r() * S);
      x.rotate(r() * Math.PI);
      const k = 0.75 + r() * 0.4;
      x.fillStyle = `rgb(${190 * k | 0},${145 * k | 0},${90 * k | 0})`;
      x.fillRect(-18, -4, 36 + r() * 20, 7 + r() * 5);
      x.restore();
    }
    grain(x, S, S, 16, 17);
    return toTexture(c);
  });
}

/** Fluffy blown-in insulation. */
export function insulation() {
  return memo('insulation', () => {
    const S = 512;
    const [c, x] = canvas(S, S);
    const n = makeNoise2D(51);
    const img = x.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const a = (i / S) * Math.PI * 2, b = (j / S) * Math.PI * 2;
      const v = fbm(n, Math.cos(a) * 3 + Math.sin(b) * 2, Math.sin(a) * 3 + Math.cos(b) * 3, 5);
      const k = 0.82 + v * 0.3;
      const o = (j * S + i) * 4;
      img.data[o] = 246 * k; img.data[o + 1] = 214 * k; img.data[o + 2] = 140 * k; img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    grain(x, S, S, 34, 19);
    return toTexture(c);
  });
}

/** Perforated soffit panel. */
export function soffit() {
  return memo('soffit', () => {
    const S = 256;
    const [c, x] = canvas(S, S);
    x.fillStyle = '#eef0ee'; x.fillRect(0, 0, S, S);
    x.fillStyle = '#7d8486';
    for (let j = 8; j < S; j += 16) for (let i = 6; i < S; i += 12) x.fillRect(i, j, 6, 3);
    return toTexture(c);
  });
}

/** Wood floor planks. */
export function floor() {
  return memo('floor', () => {
    const S = 512;
    const [c, x] = canvas(S, S);
    const r = rng(61);
    for (let i = 0; i < 8; i++) {
      const k = 0.8 + r() * 0.35;
      x.fillStyle = `rgb(${150 * k | 0},${98 * k | 0},${60 * k | 0})`;
      x.fillRect(0, i * 64, S, 62);
      x.fillStyle = 'rgba(0,0,0,0.35)';
      x.fillRect(0, i * 64 + 62, S, 2);
      x.fillRect((r() * S) | 0, i * 64, 2, 64);
    }
    grain(x, S, S, 18, 23);
    return toTexture(c);
  });
}

/** Round soft sprite for particles (alpha in all channels). */
export function softDot() {
  if (cache.has('dot')) return cache.get('dot');
  const S = 64;
  const [c, x] = canvas(S, S);
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  cache.set('dot', t);
  return t;
}
