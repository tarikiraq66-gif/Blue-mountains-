// DOM overlay: captions, 3D-anchored callout chips with leader lines, logo and HUD widgets.
import * as THREE from 'three';
import { clamp, remap, easeOutBack, easeOut } from './core.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export class Overlay {
  constructor(root, { width = 1080, height = 1920, glTop = 0, glWidth = 1080, glHeight = 1920 } = {}) {
    this.root = root;
    root.innerHTML = '';
    this.width = width; this.height = height;
    this.gl = { top: glTop, width: glWidth, height: glHeight };
    this.svg = document.createElementNS(SVGNS, 'svg');
    this.svg.setAttribute('class', 'leaders');
    this.svg.setAttribute('width', width);
    this.svg.setAttribute('height', height);
    root.appendChild(this.svg);
    this.labels = [];
    this.widgets = [];
    this.captions = [];
    this.captionEl = null;
  }

  el(tag, cls, html, parent = this.root) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    parent.appendChild(e);
    return e;
  }

  logo({ x = 46, y = 60, width = 196 } = {}) {
    const img = this.el('img', 'logo');
    img.src = '/assets/logo.png';
    Object.assign(img.style, { left: x + 'px', top: y + 'px', width: width + 'px' });
    return img;
  }

  /** list: [[t0, t1, text], ...]; y: vertical centre of the pill in px. */
  setCaptions(list, { y = 1500, maxWidth = 900 } = {}) {
    this.captions = list;
    this.captionEl = this.el('div', 'caption');
    this.captionEl.style.top = y + 'px';
    this.captionEl.style.maxWidth = maxWidth + 'px';
    this.captionInner = this.el('div', 'caption-inner', '', this.captionEl);
    this.captionKey = null;
  }

  /**
   * Callout chip pinned to a 3D point.
   * opts: { text, anchor: Vector3 | (t)=>Vector3, t0, t1, dx, dy, kind: 'light'|'cold'|'warm'|'alert'|'dark', leader }
   */
  label(opts) {
    const e = this.el('div', 'chip ' + (opts.kind || 'light'), opts.text);
    let line = null, dot = null;
    if (opts.leader !== false && (opts.dx || opts.dy)) {
      line = document.createElementNS(SVGNS, 'line');
      line.setAttribute('class', 'leader');
      dot = document.createElementNS(SVGNS, 'circle');
      dot.setAttribute('r', 9);
      dot.setAttribute('class', 'leader-dot');
      this.svg.appendChild(line);
      this.svg.appendChild(dot);
    }
    const L = { e, line, dot, ...opts };
    this.labels.push(L);
    return L;
  }

  project(v, camera) {
    const p = v.clone().project(camera);
    return [(p.x * 0.5 + 0.5) * this.gl.width, (1 - (p.y * 0.5 + 0.5)) * this.gl.height + this.gl.top, p.z];
  }

  widget(update) { this.widgets.push(update); }

  update(t, camera) {
    // captions
    if (this.captionEl) {
      const cur = this.captions.find((c) => t >= c[0] && t < c[1]);
      if (!cur) {
        this.captionEl.style.opacity = 0;
      } else {
        if (this.captionKey !== cur[2]) {
          this.captionInner.innerHTML = cur[2];
          this.captionKey = cur[2];
        }
        const k = remap(t, cur[0], cur[0] + 0.22);
        const s = 0.9 + 0.1 * easeOutBack(k);
        this.captionEl.style.opacity = clamp(k * 2.5);
        this.captionEl.style.transform = `translate(-50%, -50%) translateY(${(1 - easeOut(k)) * 18}px) scale(${s})`;
        if (cur[3]) cur[3](this.captionInner, t - cur[0]);
      }
    }
    // labels
    for (const L of this.labels) {
      const a = typeof L.anchor === 'function' ? L.anchor(t) : L.anchor;
      const [x, y] = this.project(a, camera);
      const inK = remap(t, L.t0 ?? 0, (L.t0 ?? 0) + 0.28);
      const outK = L.t1 != null ? 1 - remap(t, L.t1 - 0.2, L.t1) : 1;
      const vis = Math.min(inK, outK);
      const sc = 0.75 + 0.25 * easeOutBack(inK);
      const cx = x + (L.dx || 0), cy = y + (L.dy || 0);
      L.e.style.opacity = vis;
      L.e.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%) scale(${sc})`;
      if (L.update) L.update(L.e, t);
      if (L.line) {
        const lk = easeOut(remap(t, (L.t0 ?? 0) + 0.05, (L.t0 ?? 0) + 0.4));
        const ex = cx + (x - cx) * lk, ey = cy + (y - cy) * lk;
        L.line.setAttribute('x1', cx); L.line.setAttribute('y1', cy);
        L.line.setAttribute('x2', ex); L.line.setAttribute('y2', ey);
        L.line.style.opacity = vis;
        L.dot.setAttribute('cx', x); L.dot.setAttribute('cy', y);
        L.dot.style.opacity = vis * lk;
      }
    }
    for (const w of this.widgets) w(t, camera);
  }
}

export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
