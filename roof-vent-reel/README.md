# Roof-vent reel: remastered visuals

New visuals for the 27-second vertical roofing ad (attic heat loss → insulation and ventilation →
snow-buried low-profile vents vs raised vents → end card). The presenter footage, wording, timing and
audio of the original are kept. Everything else is rebuilt.

**Look (v2):** blue-hour dusk. A modern farmhouse (white board-and-batten, black roof and window frames,
cedar porch, side wing) sits on floating snowy dioramas, with warm windows against a navy sky. Motion
graphics are composited in [Remotion](https://www.remotion.dev): kinetic captions, callouts pinned to
the 3D scenes, HUDs, an animated logo, keyframed zooms and zoom-blur transitions.

| Shot | Time | Remaster |
|---|---|---|
| A street | 0:00–0:04 | diorama street of three homes, hero roof melts first, thermal-camera sweep; presenter below with keyframed push-in |
| B attic | 0:04–0:08.8 | cutaway attic diorama: insulation grows with an R-value counter, intake/exhaust airflow, cold attic vs warm home |
| C | 0:08.8–0:12.7 | animated Canada map with Ontario pin → low-profile vent getting buried → arrow to the vent he holds (zoom on "such as this") |
| D+E vents | 0:12.7–0:16.7 | night roof close-up, snow-depth gauge, airflow blocked (zoom punch + shake), raised vent venting above the snow |
| F breathe | 0:16.7–0:20.4 | orbit of the raised vent breathing DEC→MAR; presenter below |
| G | 0:20.4–0:22.4 | ringing phone + logo → calendar with check and FREE stamp |
| H end card | 0:22.4–0:26.75 | logo sting (flip-in, rays, sparkles, sheen), headline, turntable of the home, rebate badge counting to $1,200 |

## Pipeline

1. `src/` is a three.js stage. `node tools/render.js --all --plate` renders each 3D scene as a clean
   plate (`out/plates/<scene>.mp4`) plus the per-frame screen position of every callout
   (`out/plates/<scene>.json`).
2. `motion/` is the Remotion project. It layers the plates, the presenter footage (upscaled to 1080×1920),
   the graphics and the original audio. `node tools/motion.mjs render out/remastered_v2.mp4` renders it;
   `node tools/motion.mjs stills 40,300,700` renders single frames.
3. `tools/build.sh original.mov` runs everything and also writes a side-by-side `out/compare_v2.mp4`.

```bash
npm install
tools/build.sh path/to/original.mov
npx remotion studio motion/index.jsx      # interactive timeline preview (after a build)
```

Needs Node 18+, ffmpeg, Python 3 with Pillow, and a Chromium (Playwright's is used by default; set
`REMOTION_CHROME` to point Remotion at another one).

The presenter footage is upscaled from the 540×960 source. Supply the original camera footage and a
vector logo for a sharper result.

Remotion is free for individuals and companies with up to three employees; larger companies need a
company licence (see remotion.dev/license).
