// Small timing helpers shared by the motion-graphics layer.
export const FPS = 30;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const remap = (x, a, b) => clamp((x - a) / (b - a));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (x) => 1 - Math.pow(1 - x, 3);
export const easeIn = (x) => x * x * x;
export const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOutBack = (x, s = 1.70158) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
export const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

/**
 * Keyframe track: [[frame, value, ease?], ...]. The ease on a key shapes the segment that ends there.
 * Values can be numbers or arrays of numbers (e.g. a focal point).
 */
export function keys(f, ks) {
  const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : lerp(a, b, t));
  if (f <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (f <= ks[i][0]) {
      const [f0, v0] = ks[i - 1];
      const [f1, v1, e] = ks[i];
      return mix(v0, v1, (e || easeInOut)((f - f0) / (f1 - f0)));
    }
  }
  return ks[ks.length - 1][1];
}

/** Deterministic pseudo-random in [0, 1). */
export const rand = (i, seed = 1) => {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const COLORS = {
  gold: '#ffc860', warm: '#ff9a4a', cold: '#6fd8ff', alert: '#ff5d5d', go: '#5de39a',
  ink: 'rgba(9, 16, 38, 0.8)', navy: '#0b1636',
};
