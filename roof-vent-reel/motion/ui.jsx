// Motion-graphics building blocks: kinetic captions, 3D-pinned callouts, logo bug, HUD widgets.
import React from 'react';
import { AbsoluteFill, Img, staticFile, spring } from 'remotion';
import { FPS, clamp, remap, lerp, easeOut, easeInOut, easeOutBack, COLORS } from './lib.js';

const FONT = 'Montserrat, sans-serif';
export const LOGO = staticFile('logo@4x.png');

// ------------------------------------------------------------------ icons (24x24, stroked)
const P = {
  snow: 'M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5',
  flame: 'M12 2.5c.8 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.6 1.4-4 2.2-5.6.9 1.6 1.6 2.4 2.8 2.8-.4-3 .1-5.6.5-8.2z',
  wind: 'M3 8.5h11.5a3 3 0 1 0-3-3M3 12.5h15.5a3 3 0 1 1-3 3M3 16.5h7',
  stop: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM6.5 12h11',
  check: 'M4.5 12.5l4.8 4.8L19.5 7',
  home: 'M3.5 11L12 3.8l8.5 7.2M6 9.2V20h12V9.2M10 20v-5.5h4V20',
  layers: 'M12 3.5l9 4.8-9 4.8-9-4.8 9-4.8zM3 12.6l9 4.8 9-4.8M3 16.8l9 4.8 9-4.8',
};
export const Icon = ({ name, size = 30, color = '#fff', width = 2.4 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
    <path d={P[name]} />
  </svg>
);

const kindColor = (k) => ({ light: COLORS.gold, cold: COLORS.cold, warm: COLORS.warm, alert: COLORS.alert, go: COLORS.go }[k] || COLORS.gold);
const iconFor = (text, kind) => {
  const s = text.toLowerCase();
  if (/^r-\d/.test(s)) return 'layers';
  if (/home|neighbour/.test(s)) return 'home';
  if (/air (in|out)/.test(s)) return 'wind';
  if (/heat|warm/.test(s)) return 'flame';
  if (/cold/.test(s)) return 'snow';
  if (kind === 'alert') return 'stop';
  if (kind === 'go') return 'check';
  return null;
};

// ------------------------------------------------------------------ captions
// Text markup: '|' = line break, *warm*, _cold_, !alert!, # = counter (opts.count).
const parseWord = (w) => {
  const m = w.match(/^([*_!]?)(.*?)([*_!]?)([.,]?)$/);
  const mark = m[1] || m[3];
  const tone = mark === '*' ? 'warm' : mark === '_' ? 'cold' : mark === '!' ? 'alert' : null;
  return { text: m[2] + m[4], tone };
};
const toneColor = { warm: '#ffbf5e', cold: '#8fe6ff', alert: '#ff7a7a' };

export const Caption = ({ list, t, y }) => {
  const cur = list.find((c) => t >= c[0] && t < c[1]);
  if (!cur) return null;
  const [t0, , text, opts = {}] = cur;
  const lt = t - t0;
  const lines = text.split('|').map((l) => l.trim().split(/\s+/).map(parseWord));
  const n = lines.flat().length;
  const stagger = Math.min(0.055, 0.3 / n);
  const pk = remap(lt, 0, 0.2);
  const scale = 0.86 + 0.14 * easeOutBack(pk, 2.2);
  let wi = 0;
  return (
    <div style={{ position: 'absolute', left: 0, width: 1080, top: y, display: 'flex', justifyContent: 'center', transform: 'translateY(-50%)' }}>
      <div style={{
        position: 'relative', padding: '20px 38px 24px', borderRadius: 30, textAlign: 'center',
        background: 'linear-gradient(180deg, rgba(18,28,62,0.9), rgba(9,15,38,0.92))',
        border: '2px solid rgba(255,255,255,0.13)',
        boxShadow: '0 22px 50px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.18)',
        transform: `scale(${scale})`, opacity: clamp(pk * 2.2),
        fontFamily: FONT, fontWeight: 800, fontSize: 54, lineHeight: 1.16, color: '#fff', letterSpacing: -0.6,
      }}>
        {lines.map((line, li) => (
          <div key={li} style={{ whiteSpace: 'nowrap' }}>
            {line.map((w, i) => {
              const k = remap(lt, (wi++) * stagger, (wi - 1) * stagger + 0.2);
              let txt = w.text;
              if (txt.includes('#') && opts.count) {
                const { to, dur = 0.9, prefix = '' } = opts.count;
                const v = Math.round((to * easeOut(remap(lt, 0.1, 0.1 + dur))) / 10) * 10;
                txt = txt.replace('#', prefix + v.toLocaleString('en-CA'));
              }
              const c = w.tone ? toneColor[w.tone] : '#fff';
              const under = w.tone ? easeOut(remap(lt, (wi - 1) * stagger + 0.25, (wi - 1) * stagger + 0.55)) : 0;
              return (
                <span key={i} style={{
                  display: 'inline-block', position: 'relative', margin: '0 0.13em', color: c,
                  transform: `translateY(${(1 - easeOut(k)) * 30}px) scale(${0.72 + 0.28 * easeOutBack(k, 2)})`,
                  opacity: clamp(k * 2.2), filter: `blur(${(1 - k) * 5}px)`,
                  textShadow: w.tone ? `0 0 22px ${c}88` : 'none',
                }}>
                  {txt}
                  {w.tone && (
                    <span style={{ position: 'absolute', left: 0, right: 0, bottom: 2, height: 6, borderRadius: 3, background: c, opacity: 0.85, transform: `scaleX(${under})`, transformOrigin: 'left' }} />
                  )}
                </span>
              );
            })}
          </div>
        ))}
        <div style={{
          position: 'absolute', left: '50%', bottom: -3, width: '62%', height: 5, borderRadius: 3,
          background: 'linear-gradient(90deg, transparent, #ffcf73, #fff3d1, #ffcf73, transparent)',
          transform: `translateX(-50%) scaleX(${easeOut(remap(lt, 0.05, 0.4))})`,
        }} />
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ callouts pinned to 3D anchors
export const Callouts = ({ data, f, height = 1920 }) => {
  const labels = data[Math.min(f, data.length - 1)] || [];
  const t = f / FPS;
  const lines = [], chips = [];
  labels.forEach((L, i) => {
    const inK = remap(t, L.t0, L.t0 + 0.32);
    const outK = L.t1 != null ? 1 - remap(t, L.t1 - 0.22, L.t1) : 1;
    const vis = Math.min(inK, outK);
    if (vis <= 0.001 || L.z > 1) return;
    const html = L.html.replace(/<span class="ico">.*?<\/span>/g, '');
    const plain = html.replace(/<[^>]+>/g, ' ');
    const icon = iconFor(plain.trim(), L.kind);
    const col = kindColor(L.kind);
    // keep chips inside the frame (estimated chip width from the text length)
    const [mainTxt, subTxt = ''] = html.split('<small>').map((x) => x.replace(/<[^>]+>/g, '').trim());
    const estW = Math.max(mainTxt.length * 24, subTxt.length * 15) + (icon ? 96 : 64);
    const cx = clamp(L.x + L.dx, estW / 2 + 24, 1080 - estW / 2 - 24), cy = clamp(L.y + L.dy, 60, height - 60);
    const lk = easeOut(remap(t, L.t0, L.t0 + 0.34));
    const ck = remap(t, L.t0 + 0.08, L.t0 + 0.42);
    if (L.leader && (L.dx || L.dy)) {
      const ex = L.x + (cx - L.x) * lk, ey = L.y + (cy - L.y) * lk;
      const ph = (t * 0.9 + i * 0.37) % 1;
      lines.push(
        <g key={i} opacity={vis}>
          <line x1={L.x} y1={L.y} x2={ex} y2={ey} stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity={0.9} />
          <circle cx={L.x} cy={L.y} r={8 + 26 * ph} fill="none" stroke={col} strokeWidth={3} opacity={(1 - ph) * 0.7} />
          <circle cx={L.x} cy={L.y} r={9} fill="#fff" stroke={col} strokeWidth={4} />
        </g>,
      );
    }
    const small = /<small>/.test(html);
    const [main, sub] = small ? html.split('<small>') : [html, null];
    chips.push(
      <div key={i} style={{
        position: 'absolute', left: cx, top: cy,
        transform: `translate(-50%, -50%) scale(${(0.55 + 0.45 * easeOutBack(ck, 2.4)) * (0.9 + 0.1 * outK)})`,
        opacity: clamp(ck * 2) * vis,
        display: 'flex', alignItems: 'center', gap: 14, padding: icon ? '12px 28px 12px 12px' : '14px 30px',
        borderRadius: 999, background: 'rgba(9,16,38,0.82)', border: `2px solid ${col}aa`,
        boxShadow: `0 14px 34px rgba(0,0,0,0.45), 0 0 26px ${col}55`, whiteSpace: 'nowrap',
        fontFamily: FONT, color: '#fff',
      }}>
        {icon && (
          <div style={{ width: 50, height: 50, borderRadius: 25, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `radial-gradient(circle at 35% 30%, ${col}, ${col}99)` }}>
            <Icon name={icon} size={30} color="#0b1636" width={2.6} />
          </div>
        )}
        <div style={{ lineHeight: 1.05 }}>
          <div style={{ fontWeight: 800, fontSize: 38, letterSpacing: -0.4 }} dangerouslySetInnerHTML={{ __html: main.trim() }} />
          {sub && <div style={{ fontWeight: 600, fontSize: 24, opacity: 0.78, marginTop: 4 }} dangerouslySetInnerHTML={{ __html: sub.replace('</small>', '') }} />}
        </div>
      </div>,
    );
  });
  return (
    <AbsoluteFill style={{ height }}>
      <svg width={1080} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>{lines}</svg>
      {chips}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ logo bug with sheen
export const Sheen = ({ p, src = LOGO, strength = 0.85 }) => (
  <div style={{
    position: 'absolute', inset: 0, mixBlendMode: 'screen', pointerEvents: 'none',
    WebkitMaskImage: `url(${src})`, WebkitMaskSize: '100% 100%', maskImage: `url(${src})`, maskSize: '100% 100%',
    background: `linear-gradient(110deg, transparent ${p * 160 - 40}%, rgba(255,250,235,${strength}) ${p * 160 - 22}%, transparent ${p * 160 - 4}%)`,
  }} />
);

export const LogoBug = ({ f, x = 40, y = 40, w = 210 }) => {
  const k = spring({ frame: f - 2, fps: FPS, config: { damping: 13, stiffness: 110 } });
  const cyc = ((f - 14) % 165 + 165) % 165;
  return (
    <div style={{
      position: 'absolute', left: x, top: y, width: w, height: w * 552 / 992,
      transform: `perspective(900px) rotateY(${(1 - k) * -80}deg) scale(${0.6 + 0.4 * k})`, opacity: clamp(k * 1.5),
      filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.5))',
    }}>
      <Img src={LOGO} style={{ width: '100%', height: '100%' }} />
      <Sheen p={remap(cyc, 0, 26)} />
    </div>
  );
};

// ------------------------------------------------------------------ split seam
export const Seam = ({ y, f }) => {
  const g = ((f * 14) % 1500) - 200;
  return (
    <div style={{ position: 'absolute', left: 0, top: y - 4, width: 1080, height: 8, overflow: 'hidden', background: 'linear-gradient(90deg, #8a5a24, #e7b45c, #fff0c8, #e7b45c, #8a5a24)', boxShadow: '0 0 22px rgba(255,200,120,0.55)' }}>
      <div style={{ position: 'absolute', left: g, top: 0, width: 180, height: 8, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.95), transparent)' }} />
    </div>
  );
};

// ------------------------------------------------------------------ HUD widgets
const glass = {
  background: 'rgba(9,16,38,0.78)', border: '2px solid rgba(255,255,255,0.14)', borderRadius: 22,
  boxShadow: '0 16px 36px rgba(0,0,0,0.42)', fontFamily: FONT, color: '#fff',
};

export const ThermalHud = ({ t }) => {
  const k = easeOut(remap(t, 2.95, 3.25));
  if (k <= 0) return null;
  const blink = Math.floor(t * 3) % 2 ? 1 : 0.25;
  return (
    <div style={{ position: 'absolute', right: 40, top: 46, width: 330, padding: '16px 22px', ...glass, opacity: k, transform: `translateX(${(1 - k) * 60}px)` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 800, fontSize: 26, letterSpacing: 2 }}>
        <span style={{ width: 16, height: 16, borderRadius: 8, background: '#ff4d4d', opacity: blink, boxShadow: '0 0 12px #ff4d4d' }} /> THERMAL VIEW
      </div>
      <div style={{ height: 14, borderRadius: 7, marginTop: 12, background: 'linear-gradient(90deg,#140540,#5a1a8a,#c2307a,#f0602a,#ffb13a,#fff3b0)' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontWeight: 700, fontSize: 18, opacity: 0.8, letterSpacing: 1.5 }}><span>COLD</span><span>HOT</span></div>
    </div>
  );
};

export const SnowDepthHud = ({ t }) => {
  const k = easeInOut(remap(t, 0.25, 1.35));
  const vis = remap(t, 0, 0.2) * (1 - remap(t, 2.45, 2.7));
  if (vis <= 0) return null;
  const cm = Math.round(lerp(3, 44, k));
  const warn = cm > 28;
  const col = warn ? COLORS.alert : COLORS.cold;
  return (
    <div style={{ position: 'absolute', right: 40, top: 46, width: 250, padding: '18px 22px', ...glass, opacity: vis, borderColor: warn ? '#ff5d5d88' : 'rgba(255,255,255,0.14)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: 20, letterSpacing: 2, opacity: 0.85 }}>
        <Icon name="snow" size={22} color={col} /> SNOW DEPTH
      </div>
      <div style={{ fontWeight: 800, fontSize: 64, lineHeight: 1.05, marginTop: 6, color: warn ? '#ffb0b0' : '#fff' }}>{cm}<span style={{ fontSize: 30, marginLeft: 6 }}>cm</span></div>
      <div style={{ height: 12, borderRadius: 6, background: 'rgba(255,255,255,0.15)', marginTop: 10, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${lerp(6, 100, k)}%`, borderRadius: 6, background: `linear-gradient(90deg, ${COLORS.cold}, ${col})` }} />
      </div>
    </div>
  );
};

export const MonthsHud = ({ t }) => {
  const months = ['DEC', 'JAN', 'FEB', 'MAR'];
  const p = clamp(t / 3.7);
  const i = Math.min(3, Math.floor(p * 4));
  const vis = remap(t, 0.1, 0.4);
  return (
    <div style={{ position: 'absolute', right: 40, top: 46, padding: '14px 18px 18px', ...glass, opacity: vis }}>
      <div style={{ display: 'flex', gap: 8 }}>
        {months.map((m, k) => (
          <div key={m} style={{
            width: 74, textAlign: 'center', padding: '8px 0', borderRadius: 12, fontWeight: 800, fontSize: 24, letterSpacing: 1,
            background: k === i ? 'linear-gradient(180deg,#8fe6ff,#4fb8e6)' : 'transparent', color: k === i ? '#0b1636' : 'rgba(255,255,255,0.6)',
            transform: `scale(${k === i ? 1.06 : 1})`,
          }}>{m}</div>
        ))}
      </div>
      <div style={{ height: 6, borderRadius: 3, marginTop: 12, background: 'rgba(255,255,255,0.15)' }}>
        <div style={{ height: '100%', width: `${p * 100}%`, borderRadius: 3, background: '#8fe6ff' }} />
      </div>
    </div>
  );
};
