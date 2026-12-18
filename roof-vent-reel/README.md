# Roof-vent reel: remastered visuals

New 3D visuals for the 27-second vertical roofing ad (attic heat loss → insulation and ventilation →
snow-buried low-profile vents vs raised vents → end card). The presenter footage, captions' wording,
timing and audio of the original are kept. Every animated shot is rebuilt.

| Shot | Time | Original | Remaster |
|---|---|---|---|
| A street | 0:00–0:04 | flat house, melting roof | street of five homes, hero roof melts first, thermal-camera sweep shows heat leaving the attic |
| B attic | 0:04–0:08.8 | cutaway attic | lit cutaway: R-60 batts grow in with a counting R-value tag, soffit intake and ridge exhaust airflow, cold attic vs warm home |
| C | 0:08.8–0:12.7 | presenter | original (upscaled) |
| D+E vents | 0:12.7–0:16.7 | low vent → raised vent | macro roof shot: snow builds over a low-profile vent with a depth gauge, airflow blocked, crane to a raised vent venting above the snow |
| F breathe | 0:16.7–0:20.4 | vent loop | orbit of a raised vent breathing through a winter (DEC→MAR) |
| G | 0:20.4–0:22.4 | presenter | original (upscaled) |
| H end card | 0:22.4–0:26.75 | logo + text | golden-hour hero home, both vents breathing, rebate counts up to $1,200 |

## How it works

- `src/` is a three.js page. Each scene in `src/scenes/` is deterministic in time, so frame *i* always renders the same.
- `tools/render.js` drives headless Chromium (SwiftShader WebGL2) with Playwright, screenshots each frame and pipes it to ffmpeg.
- Post (`src/lib/core.js`): HDR, bloom, ACES tone mapping, vignette, grain and a thermal-camera mode.
- Captions, callouts and HUD are HTML/CSS (`src/lib/overlay.js`, `src/style.css`), set in Montserrat.

```bash
npm install
tools/build.sh path/to/original.mov     # → out/remastered.mp4, out/compare.mp4
node tools/render.js --scene vents --stills 0.4,1.9,3.2   # quick look at single frames
node tools/render.js --all --clean      # plates with no captions / logo / presenter
```

Needs Node 18+, ffmpeg and Playwright's Chromium.

The presenter footage is upscaled from the 540×960 source. For a sharper result, export the
original camera footage at 1080×1920 and use that as the source.
