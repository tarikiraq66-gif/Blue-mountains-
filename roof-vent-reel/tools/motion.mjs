#!/usr/bin/env node
// Remotion driver.
//   node tools/motion.mjs stills 40,200,300 [outdir]   # render single frames to PNG
//   node tools/motion.mjs render out/remastered_v2.mp4  # render the whole reel
import path from 'path';
import fs from 'fs';
import { bundle } from '@remotion/bundler';
import { renderStill, renderMedia, selectComposition } from '@remotion/renderer';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const browserExecutable = process.env.REMOTION_CHROME || '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const [mode, arg, outArg] = process.argv.slice(2);

const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'motion/index.jsx'), publicDir: path.join(ROOT, 'public') });
const composition = await selectComposition({ serveUrl, id: 'Reel', browserExecutable });
if (mode === 'stills') {
  const dir = outArg || path.join(ROOT, 'out/motion-stills');
  fs.mkdirSync(dir, { recursive: true });
  for (const fr of arg.split(',').map(Number)) {
    const output = path.join(dir, `f${String(fr).padStart(3, '0')}.png`);
    await renderStill({ serveUrl, composition, frame: fr, output, browserExecutable, scale: 0.5 });
    console.log('still', output);
  }
} else {
  const outputLocation = path.resolve(ROOT, arg || 'out/remastered_v2.mp4');
  let last = 0;
  await renderMedia({
    serveUrl, composition, codec: 'h264', crf: 16, outputLocation, browserExecutable, concurrency: 4,
    audioCodec: 'aac', audioBitrate: '192k', imageFormat: 'jpeg', jpegQuality: 95,
    onProgress: ({ progress }) => { if (progress - last > 0.05) { last = progress; console.log(`${Math.round(progress * 100)}%`); } },
  });
  console.log('wrote', outputLocation);
}
