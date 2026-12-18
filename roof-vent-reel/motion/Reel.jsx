// The full 1080x1920 reel: 3D plates + presenter footage + motion graphics over the original audio.
import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Sequence, OffthreadVideo, Audio, staticFile, useCurrentFrame, delayRender, continueRender } from 'remotion';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/800.css';
import { FPS, clamp, remap, keys, easeOut, easeIn } from './lib.js';
import { Caption, Callouts, LogoBug, Seam, ThermalHud, SnowDepthHud, MonthsHud } from './ui.jsx';
import { PanelBackdrop, CanadaPanel, CallPanel, EndCardHeader, RebateBadge } from './panels.jsx';
import street from './data/street.json';
import attic from './data/attic.json';
import vents from './data/vents.json';

const O = easeOut;
// Timeline (frames of the original edit). split = y of the seam for split-screen shots.
export const SEGMENTS = [
  {
    id: 'A', from: 0, len: 121, plate: 'street', split: 872, labels: street.labels, hud: ThermalHud,
    plateZoom: { focal: [[0, [540, 436]]], scale: [[0, 1], [78, 1], [84, 1.05, O], [121, 1.07]] },
    presZoom: { focal: [[0, [540, 1180]]], scale: [[0, 1], [76, 1.05], [84, 1.14, O], [121, 1.17]] },
    captions: [
      [0, 1.2333, 'If the snow on|your roof *melts*'],
      [1.2333, 2.6, 'before *everyone* *else’s*|on your street,'],
      [2.6, 9, 'your attic is *telling*|*you* *something.*'],
    ],
  },
  {
    id: 'B', from: 121, len: 145, plate: 'attic', captionY: 1610, labels: attic.labels,
    plateZoom: { focal: [[0, [540, 900]]], scale: [[0, 1], [58, 1], [66, 1.05, O], [100, 1.04], [145, 1.06]] },
    captions: [
      [0, 2.0, 'Proper insulation|levels of *R-60*'],
      [2.0, 3.3667, 'and balanced|_ventilation_'],
      [3.3667, 9, 'help keep your attic|_cold_ in the winter.'],
    ],
  },
  {
    id: 'C', from: 266, len: 116, split: 580, panel: CanadaPanel,
    presZoom: { focal: [[0, [540, 860]], [75, [540, 860]], [87, [600, 1180], O]], scale: [[0, 1.04], [75, 1.08], [87, 1.17, O], [116, 1.2]] },
    captions: [
      [0, 1.0, 'Here in _Canada,_'],
      [1.0, 2.5333, '*low-profile* roof vents,'],
      [2.5333, 9, 'such as *this,*'],
    ],
  },
  {
    id: 'D', from: 382, len: 119, plate: 'vents', captionY: 1600, labels: vents.labels, hud: SnowDepthHud, shake: [45, 58],
    plateZoom: { focal: [[0, [540, 900]]], scale: [[0, 1], [44, 1], [49, 1.09, O], [58, 1.05], [78, 1], [119, 1]] },
    captions: [
      [0, 1.5, 'can become|_buried_ _in_ _snow,_'],
      [1.5, 2.6667, '!restricting! !airflow.!'],
      [2.6667, 9, 'Raised *Maximum* vents'],
    ],
  },
  {
    id: 'F', from: 501, len: 111, plate: 'breathe', split: 736, hud: MonthsHud,
    plateZoom: { focal: [[0, [540, 368]]], scale: [[0, 1], [111, 1.05]] },
    presZoom: { focal: [[0, [540, 1150]]], scale: [[0, 1.02], [60, 1.06], [67, 1.13, O], [111, 1.16]] },
    captions: [
      [0, 2.0667, 'help keep you|and the attic'],
      [2.0667, 9, '_breathing_ throughout|the winter.'],
    ],
  },
  {
    id: 'G', from: 612, len: 61, split: 580, panel: CallPanel,
    presZoom: { focal: [[0, [540, 880]]], scale: [[0, 1.14], [8, 1.06, O], [26, 1.07], [32, 1.16, O], [61, 1.19]] },
    captions: [
      [0, 0.9, 'Call *Ainger* today'],
      [0.9, 9, 'to book your|*free* *assessment*'],
    ],
  },
  {
    id: 'H', from: 673, len: 130, plate: 'endcard', captionY: 1650, header: true,
    plateZoom: { focal: [[0, [540, 1000]]], scale: [[0, 1.05], [130, 1.0]] },
    captions: [
      [0, 1.3667, 'and find out|if you qualify'],
      [1.3667, 9, 'for an Enbridge rebate|up to *#*', { count: { to: 1200, prefix: '$' } }],
    ],
  },
];
export const TOTAL = 803;

const Zoom = ({ f, track, children, style, shake }) => {
  const s = keys(f, track.scale);
  const [fx, fy] = keys(f, track.focal);
  let sx = 0, sy = 0;
  if (shake && f >= shake[0] && f <= shake[1]) {
    const d = 1 - remap(f, shake[0], shake[1]);
    sx = Math.sin(f * 2.7) * 9 * d; sy = Math.cos(f * 3.3) * 7 * d;
  }
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transform: `translate(${sx}px, ${sy}px) scale(${s})`, transformOrigin: `${fx}px ${fy}px`, ...style }}>
      {children}
    </div>
  );
};

/** Presenter footage (pre-upscaled full frame) seen through a window from `top` to the bottom. */
const Presenter = ({ seg, f }) => (
  <div style={{ position: 'absolute', left: 0, top: seg.split, width: 1080, height: 1920 - seg.split, overflow: 'hidden', background: '#000' }}>
    <div style={{ position: 'absolute', left: 0, top: -seg.split, width: 1080, height: 1920 }}>
      <Zoom f={f} track={seg.presZoom}>
        <OffthreadVideo src={staticFile('presenter.mp4')} trimBefore={seg.from} muted style={{ width: 1080, height: 1920 }} />
      </Zoom>
    </div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 90, background: 'linear-gradient(180deg, rgba(0,0,0,0.45), transparent)' }} />
  </div>
);

/** Picture of one shot (plate and/or presenter and/or graphics panel) with zoom-through transitions. */
const Shot = ({ seg, first, last }) => {
  const f = useCurrentFrame();
  const L = seg.len;
  const zin = !first && f < 7 ? 1 + 0.14 * (1 - easeOut(f / 7)) : 1;
  const zout = !last && f > L - 6 ? 1 + 0.1 * easeIn((f - (L - 6)) / 6) : 1;
  const blur = Math.max(!first && f < 7 ? 10 * (1 - f / 7) : 0, !last && f > L - 6 ? 8 * ((f - (L - 6)) / 6) : 0);
  const plateH = seg.split || 1920;
  return (
    <AbsoluteFill style={{ transform: `scale(${zin * zout})`, filter: blur > 0.2 ? `blur(${blur}px)` : undefined, background: '#050914' }}>
      {seg.plate && (
        <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: plateH, overflow: 'hidden' }}>
          <Zoom f={f} track={seg.plateZoom} shake={seg.shake}>
            <OffthreadVideo src={staticFile(`plates/${seg.plate}.mp4`)} muted style={{ width: 1080, height: plateH }} />
            {seg.labels && <Callouts data={seg.labels} f={f} height={plateH} />}
          </Zoom>
        </div>
      )}
      {seg.panel && (
        <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: plateH, overflow: 'hidden' }}>
          <PanelBackdrop f={f} h={plateH} />
          <seg.panel t={f / FPS} f={f} />
        </div>
      )}
      {seg.split && <Presenter seg={seg} f={f} />}
    </AbsoluteFill>
  );
};

/** Things that ride on top of a shot without being zoomed by it: seam, HUD, captions, end-card header. */
const Graphics = ({ seg }) => {
  const f = useCurrentFrame();
  const t = f / FPS;
  return (
    <AbsoluteFill>
      {seg.split && <Seam y={seg.split} f={f} />}
      {seg.hud && <seg.hud t={t} />}
      {seg.header && <EndCardHeader f={f} />}
      {seg.header && <RebateBadge t={t} f={f} />}
      <Caption list={seg.captions} t={t} y={seg.split || seg.captionY} />
    </AbsoluteFill>
  );
};

const Flash = () => {
  const f = useCurrentFrame();
  const cuts = SEGMENTS.slice(1).map((s) => s.from);
  let o = 0;
  for (const c of cuts) if (f >= c - 1 && f <= c + 5) o = Math.max(o, f < c ? 0.12 : 0.3 * (1 - (f - c) / 5));
  return o > 0 ? <AbsoluteFill style={{ background: '#e8f4ff', opacity: o, mixBlendMode: 'screen' }} /> : null;
};

const Bug = () => {
  const f = useCurrentFrame();
  return <LogoBug f={f} />;
};

export const Reel = () => {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all(['600', '700', '800'].map((w) => document.fonts.load(`${w} 50px Montserrat`))).then(() => continueRender(handle));
  }, [handle]);
  return (
    <AbsoluteFill style={{ background: '#050914' }}>
      {SEGMENTS.map((s, i) => (
        <Sequence key={s.id} from={s.from} durationInFrames={s.len} name={`shot ${s.id}`}>
          <Shot seg={s} first={i === 0} last={i === SEGMENTS.length - 1} />
          <Graphics seg={s} />
        </Sequence>
      ))}
      <Sequence from={0} durationInFrames={673} name="logo bug"><Bug /></Sequence>
      <Flash />
      <Audio src={staticFile('audio.m4a')} />
    </AbsoluteFill>
  );
};
