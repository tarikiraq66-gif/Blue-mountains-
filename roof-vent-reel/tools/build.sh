#!/usr/bin/env bash
# Rebuild the remastered reel (v2: dusk diorama 3D plates + Remotion motion graphics).
#
#   tools/build.sh path/to/original.mov             # full pipeline
#   SKIP_PLATES=1 tools/build.sh original.mov       # reuse out/plates, only re-composite
#
# Output (gitignored): out/remastered_v2.mp4 and out/compare_v2.mp4 (original | remaster).
set -euo pipefail
SRC="${1:?usage: tools/build.sh original.mov}"
cd "$(dirname "$0")/.."
mkdir -p public/plates motion/data out

# 1. 3D plates (three.js in headless Chromium) + per-frame callout anchors
if [ -z "${SKIP_PLATES:-}" ]; then node tools/render.js --all --plate; fi
cp out/plates/*.mp4 public/plates/
cp out/plates/*.json motion/data/

# 2. source media for Remotion: presenter upscaled to 1080x1920, original audio, logo, map
ffmpeg -v error -y -i "$SRC" -an -vf "scale=1080:1920:flags=lanczos,unsharp=5:5:0.6" -c:v libx264 -preset slow -crf 13 -pix_fmt yuv420p public/presenter.mp4
ffmpeg -v error -y -i "$SRC" -vn -c:a copy public/audio.m4a
python3 tools/logo_up.py assets/logo.png public/logo@4x.png
node tools/canada.js

# 3. composite: captions, callouts, HUDs, logo, keyframed zooms, transitions
node tools/motion.mjs render out/remastered_v2.mp4

ffmpeg -v error -y -i "$SRC" -i out/remastered_v2.mp4 \
  -filter_complex "[0:v]scale=1080:1920:flags=lanczos,setsar=1[a];[1:v]setsar=1[b];[a][b]hstack=2,scale=1080:960[v]" \
  -map "[v]" -map 1:a -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k \
  -shortest -movflags +faststart out/compare_v2.mp4
echo "wrote out/remastered_v2.mp4 and out/compare_v2.mp4"
