#!/usr/bin/env node
// Renders scenes frame-by-frame in headless Chromium and pipes them to ffmpeg.
//
//   node tools/render.js --scene street                 # full scene -> out/scenes/street.mp4
//   node tools/render.js --scene street --stills 0,1.5,3 # stills -> out/stills/street_<t>.jpg
//   node tools/render.js --all [--clean]                 # every scene (clean = no captions/logo/presenter)
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const { serve } = require('./server');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'out');
const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };

async function main() {
  const { server, port } = await serve(ROOT);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const clean = flag('clean');
  const plate = flag('plate');
  const suffix = plate ? '_plate' : clean ? '_clean' : '';
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('[page]', m.text()); });
    page.on('pageerror', (e) => console.log('[pageerror]', e.message));
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => window.stageReady === true, null, { timeout: 60000 });
    const list = await page.evaluate(() => window.SCENE_LIST);
    const ids = flag('all') ? list.map((s) => s.id) : [opt('scene')];
    for (const id of ids) {
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.waitForFunction(() => window.stageReady === true);
      const info = await page.evaluate(([id, clean, plate]) => window.setupScene(id, { clean, plate }), [id, clean, plate]);
      const el = await page.$('#frame');
      const presDir = path.join(OUT, 'presenter', id);
      const presSrc = (i) => (!plate && fs.existsSync(presDir) ? `/out/presenter/${id}/${String(i + 1).padStart(4, '0')}.jpg` : null);
      const stills = opt('stills');
      if (stills) {
        fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true });
        for (const s of stills.split(',')) {
          const i = Math.round(parseFloat(s) * 30);
          await page.evaluate(([i, src]) => window.renderFrame(i, src), [i, presSrc(i)]);
          const file = path.join(OUT, 'stills', `${id}${suffix}_${s}.jpg`);
          await el.screenshot({ path: file, type: 'jpeg', quality: 92 });
          console.log('still', file);
        }
        continue;
      }
      const dir = path.join(OUT, plate ? 'plates' : clean ? 'clean' : 'scenes');
      const data = [];
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${id}.mp4`);
      const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', '30', file], { stdio: ['pipe', 'inherit', 'inherit'] });
      const t0 = Date.now();
      const n = Number(opt('frames', info.frames));
      for (let i = 0; i < n; i++) {
        data.push(await page.evaluate(([i, src]) => window.renderFrame(i, src), [i, plate ? null : presSrc(i)]));
        const buf = await el.screenshot({ type: 'jpeg', quality: 96 });
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
        if (i % 15 === 0) console.log(`${id} ${i + 1}/${n}  ${((Date.now() - t0) / (i + 1) / 1000).toFixed(2)}s/frame`);
      }
      ff.stdin.end();
      if (plate) fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ id, frames: n, start: info.start, height: info.glH, labels: data }));
      await new Promise((r) => ff.on('close', r));
      console.log('wrote', file, `${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
