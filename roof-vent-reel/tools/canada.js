#!/usr/bin/env node
// Builds motion/data/canada.json: an SVG outline of Canada (world-atlas 50m, Lambert conformal conic)
// plus the projected position of a pin in southern Ontario.
const fs = require('fs');
const path = require('path');
const { feature } = require('topojson-client');
const topo = require('world-atlas/countries-50m.json');

const rad = Math.PI / 180;
const [lat1, lat2, lat0, lon0] = [49 * rad, 77 * rad, 63 * rad, -96 * rad];
const n = Math.log(Math.cos(lat1) / Math.cos(lat2)) / Math.log(Math.tan(Math.PI / 4 + lat2 / 2) / Math.tan(Math.PI / 4 + lat1 / 2));
const F = (Math.cos(lat1) * Math.pow(Math.tan(Math.PI / 4 + lat1 / 2), n)) / n;
const rho = (lat) => F / Math.pow(Math.tan(Math.PI / 4 + lat / 2), n);
const rho0 = rho(lat0);
const proj = ([lon, lat]) => {
  const r = rho(lat * rad), th = n * (lon * rad - lon0);
  return [r * Math.sin(th), rho0 - r * Math.cos(th)];
};

const canada = feature(topo, topo.objects.countries).features.find((f) => f.properties.name === 'Canada');
let polys = canada.geometry.type === 'Polygon' ? [canada.geometry.coordinates] : canada.geometry.coordinates;
// keep the larger landmasses only (tiny Arctic islets add noise at this size)
const area = (ring) => { let a = 0; for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]; return Math.abs(a / 2); };
const projected = polys.map((p) => p[0].map(proj)).filter((r) => area(r) > 2e-5);
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
for (const r of projected) for (const [x, y] of r) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
const W = 1000, s = W / (maxX - minX), H = Math.round((maxY - minY) * s);
const tx = ([x, y]) => [(x - minX) * s, H - (y - minY) * s];
const d = projected.map((r) => 'M' + r.map((p) => tx(p).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z').join('');
const pin = tx(proj([-79.4, 43.7])).map((v) => Math.round(v));
fs.mkdirSync(path.join(__dirname, '..', 'motion', 'data'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'motion', 'data', 'canada.json'), JSON.stringify({ d, w: W, h: H, pin }));
console.log('canada.json', W, H, 'pin', pin, 'polys', projected.length, 'bytes', d.length);
