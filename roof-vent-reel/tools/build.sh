#!/usr/bin/env bash
# Rebuild the remastered reel from the original ad.
#
#   tools/build.sh path/to/original.mov            # full pipeline
#   SKIP_RENDER=1 tools/build.sh original.mov      # reuse out/scenes/*.mp4, only re-assemble
#
# Output (all under out/, gitignored):
#   out/remastered.mp4   1080x1920 reel: new 3D visuals + original presenter footage + original audio
#   out/compare.mp4      original (left) vs remaster (right), side by side
#
# Segment map of the original (30 fps frame numbers):
#   A street   0-120   split  (new visuals on top, presenter rows 436-960 below)
#   B attic    121-265 full
#   C          266-381 presenter only (kept, upscaled)
#   D+E vents  382-500 full
#   F breathe  501-611 split  (presenter rows 368-960 below)
#   G          612-672 presenter only (kept, upscaled)
#   H endcard  673-799 full
set -euo pipefail
SRC="${1:?usage: tools/build.sh original.mov}"
cd "$(dirname "$0")/.."
OUT=out
mkdir -p "$OUT/presenter" "$OUT/cuts"
UP="flags=lanczos,unsharp=5:5:0.5"

presenter() { # id first last crop scale
  local dir="$OUT/presenter/$1"
  [ -d "$dir" ] && return
  mkdir -p "$dir"
  ffmpeg -v error -i "$SRC" -vf "select='between(n,$2,$3)',crop=$4,scale=$5:$UP" -vsync 0 -q:v 2 "$dir/%04d.jpg"
}
presenter street 0 120 540:524:0:436 1080:1048
presenter breathe 501 611 540:592:0:368 1080:1184

if [ -z "${SKIP_RENDER:-}" ]; then
  node tools/render.js --all
fi

cut() { # name first last
  ffmpeg -v error -y -i "$SRC" -vf "select='between(n,$2,$3)',setpts=N/30/TB,scale=1080:1920:$UP" -an \
    -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p -r 30 "$OUT/cuts/$1.mp4"
}
cut C 266 381
cut G 612 672

S="$OUT/scenes"
ffmpeg -v error -y \
  -i "$S/street.mp4" -i "$S/attic.mp4" -i "$OUT/cuts/C.mp4" -i "$S/vents.mp4" \
  -i "$S/breathe.mp4" -i "$OUT/cuts/G.mp4" -i "$S/endcard.mp4" -i "$SRC" \
  -filter_complex "[0:v][1:v][2:v][3:v][4:v][5:v][6:v]concat=n=7:v=1:a=0,setsar=1,tpad=stop_mode=clone:stop_duration=0.2[v]" \
  -map "[v]" -map 7:a -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -r 30 \
  -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT/remastered.mp4"

ffmpeg -v error -y -i "$SRC" -i "$OUT/remastered.mp4" \
  -filter_complex "[0:v]scale=1080:1920:flags=lanczos,setsar=1[a];[1:v]setsar=1[b];[a][b]hstack=2,scale=1080:960[v]" \
  -map "[v]" -map 0:a -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k \
  -shortest -movflags +faststart "$OUT/compare.mp4"

echo "wrote $OUT/remastered.mp4 and $OUT/compare.mp4"
