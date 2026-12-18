// Full motion-graphics panels: the "Here in Canada" map, the call / book-an-assessment panel and the
// end-card logo sting with the rebate badge.
import React from 'react';
import { AbsoluteFill, Img, spring } from 'remotion';
import { FPS, clamp, remap, lerp, easeOut, easeInOut, easeOutBack, rand, COLORS } from './lib.js';
import { Icon, Sheen, LOGO } from './ui.jsx';
import canada from './data/canada.json';

const FONT = 'Montserrat, sans-serif';

/** Dusk gradient panel with twinkling stars and falling snow (deterministic). */
export const PanelBackdrop = ({ f, h = 580 }) => {
  const stars = Array.from({ length: 70 }, (_, i) => {
    const tw = 0.5 + 0.5 * Math.sin(f * 0.12 + i * 1.7);
    return <circle key={'s' + i} cx={rand(i, 3) * 1080} cy={rand(i, 4) * h * 0.85} r={0.8 + rand(i, 5) * 1.6} fill="#fff" opacity={(0.25 + 0.6 * rand(i, 6)) * tw} />;
  });
  const flakes = Array.from({ length: 46 }, (_, i) => {
    const sp = 1.2 + rand(i, 7) * 2.2;
    const y = ((rand(i, 8) * (h + 40) + f * sp) % (h + 40)) - 20;
    const x = rand(i, 9) * 1080 + Math.sin(f * 0.05 + i) * 12;
    return <circle key={'f' + i} cx={x} cy={y} r={1.5 + rand(i, 10) * 3} fill="#fff" opacity={0.35 + rand(i, 11) * 0.45} />;
  });
  return (
    <AbsoluteFill style={{ height: h, overflow: 'hidden', background: 'radial-gradient(120% 90% at 50% 105%, #3b4f8f 0%, #1a2b5e 45%, #0a1330 100%)' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h * 0.45, background: 'radial-gradient(70% 100% at 50% 100%, rgba(236,160,130,0.35), transparent 70%)' }} />
      <svg width={1080} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>{stars}{flakes}</svg>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ C: Canada map → low-profile vent → "this one"
const LowVentArt = ({ k, snow, f }) => (
  <svg width={420} height={300} viewBox="0 0 420 300" style={{ overflow: 'visible' }}>
    <defs>
      <linearGradient id="roofG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a3f48" /><stop offset="1" stopColor="#1d2026" /></linearGradient>
      <linearGradient id="ventG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#59606b" /><stop offset="1" stopColor="#22262c" /></linearGradient>
      <linearGradient id="snowG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#cfdcf2" /></linearGradient>
    </defs>
    <g transform={`translate(0 ${(1 - easeOut(k)) * 60})`} opacity={clamp(k * 1.5)}>
      <path d="M0 250 L420 150 L420 300 L0 300 Z" fill="url(#roofG)" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M0 ${262 + i * 14} L420 ${162 + i * 14}`} stroke="#14171b" strokeWidth={2} opacity={0.6} />)}
      {/* low-profile box vent */}
      <path d="M150 214 L250 190 L262 160 L170 182 Z" fill="url(#ventG)" />
      <path d="M150 214 L170 182 L170 196 L156 220 Z" fill="#15181c" />
      <path d="M176 196 L246 179" stroke="#0e1013" strokeWidth={5} />
      {/* snow building up over it */}
      <path d={`M0 ${250 - snow * 30} Q 80 ${236 - snow * 70} 130 ${226 - snow * 60} Q 205 ${170 - snow * 95} 280 ${196 - snow * 50} Q 350 ${178 - snow * 40} 420 ${150 - snow * 30} L420 ${170} L0 ${270} Z`} fill="url(#snowG)" opacity={0.25 + 0.75 * clamp(snow * 1.4)} />
    </g>
  </svg>
);

export const CanadaPanel = ({ t, f }) => {
  const draw = easeInOut(remap(t, 0, 0.85));
  const fill = remap(t, 0.35, 0.9);
  const shrink = easeInOut(remap(t, 1.0, 1.45));
  const mapW = lerp(600, 330, shrink);
  const mapX = lerp(540, 230, shrink), mapY = lerp(270, 300, shrink);
  const s = mapW / canada.w;
  const pinK = spring({ frame: f - 14, fps: FPS, config: { damping: 9, stiffness: 140 } });
  const ventK = remap(t, 1.1, 1.6);
  const snow = easeInOut(remap(t, 1.3, 3.6));
  const arrowK = spring({ frame: f - 78, fps: FPS, config: { damping: 10, stiffness: 120 } });
  const bob = Math.sin(t * 9) * 10;
  const ripple = (t * 1.1) % 1;
  return (
    <AbsoluteFill style={{ height: 580 }}>
      <div style={{ position: 'absolute', left: mapX - mapW / 2, top: mapY - (canada.h * s) / 2, width: mapW, height: canada.h * s }}>
        <svg width={mapW} height={canada.h * s} viewBox={`0 0 ${canada.w} ${canada.h}`} style={{ overflow: 'visible', filter: 'drop-shadow(0 0 18px rgba(120,190,255,0.45))' }}>
          <defs>
            <linearGradient id="caG" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stopColor="#8fd3ff" /><stop offset="1" stopColor="#2f6fd0" /></linearGradient>
          </defs>
          <path d={canada.d} fill="url(#caG)" fillOpacity={fill * 0.85} stroke="#dff3ff" strokeWidth={3.2} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - draw} strokeLinejoin="round" />
          {t > 0.45 && (
            <g transform={`translate(${canada.pin[0]} ${canada.pin[1] - (1 - pinK) * 160})`} opacity={clamp(pinK * 2)}>
              <circle r={30 + 70 * ripple} fill="none" stroke={COLORS.gold} strokeWidth={6} opacity={(1 - ripple) * 0.8} transform={`translate(0 ${(1 - pinK) * 160})`} />
              <path d="M0 0 C -26 -34 -34 -48 -34 -64 A34 34 0 1 1 34 -64 C 34 -48 26 -34 0 0 Z" fill={COLORS.gold} stroke="#fff" strokeWidth={5} />
              <circle cy={-64} r={13} fill="#0b1636" />
            </g>
          )}
        </svg>
      </div>
      <div style={{ position: 'absolute', left: 575, top: 150, transform: `scale(${lerp(0.85, 1, easeOutBack(ventK))})`, transformOrigin: '50% 80%' }}>
        <LowVentArt k={ventK} snow={snow} f={f} />
        <div style={{
          position: 'absolute', left: 120, top: 24, padding: '10px 22px', borderRadius: 999, background: 'rgba(9,16,38,0.85)',
          border: `2px solid ${COLORS.gold}aa`, color: '#fff', fontFamily: FONT, fontWeight: 800, fontSize: 28, letterSpacing: 1.5, whiteSpace: 'nowrap',
          opacity: remap(t, 1.35, 1.6), transform: `translateY(${(1 - easeOut(remap(t, 1.35, 1.65))) * 16}px)`,
        }}>LOW-PROFILE VENT</div>
      </div>
      {f >= 76 && (
        <div style={{ position: 'absolute', left: 660 - 45, top: 430 + bob, opacity: clamp(arrowK * 2), transform: `scale(${0.5 + 0.5 * arrowK})` }}>
          <svg width={90} height={110} viewBox="0 0 90 110">
            <path d="M45 6 V86 M14 60 L45 96 L76 60" stroke={COLORS.gold} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" fill="none" style={{ filter: 'drop-shadow(0 0 12px rgba(255,200,96,0.8))' }} />
          </svg>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ G: call → book a free assessment
export const CallPanel = ({ t, f }) => {
  const inK = spring({ frame: f, fps: FPS, config: { damping: 12, stiffness: 130 } });
  const out = easeInOut(remap(t, 0.85, 1.15));
  const ring = t < 0.85 ? Math.sin(t * 70) * 10 * (1 - remap(t, 0.55, 0.8)) : 0;
  const waves = [0, 1, 2].map((i) => (t * 1.4 + i / 3) % 1);
  const calK = spring({ frame: f - 30, fps: FPS, config: { damping: 13, stiffness: 120 } });
  const tick = easeOut(remap(t, 1.25, 1.55));
  const stampK = spring({ frame: f - 46, fps: FPS, config: { damping: 8, stiffness: 160 } });
  return (
    <AbsoluteFill style={{ height: 580 }}>
      {/* phone + logo */}
      <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 520, transform: `translateX(${-out * 1100}px)`, opacity: 1 - out }}>
        <div style={{ position: 'absolute', left: 210, top: 160, width: 200, height: 200, transform: `scale(${inK}) rotate(${ring}deg)` }}>
          {waves.map((w, i) => <div key={i} style={{ position: 'absolute', left: 100 - (100 + w * 90), top: 100 - (100 + w * 90), width: 2 * (100 + w * 90), height: 2 * (100 + w * 90), borderRadius: '50%', border: `5px solid ${COLORS.go}`, opacity: (1 - w) * 0.6 }} />)}
          <div style={{ position: 'absolute', inset: 0, borderRadius: 54, background: 'linear-gradient(160deg,#7ff0b0,#25b36a)', boxShadow: '0 18px 40px rgba(0,0,0,0.45), inset 0 2px 0 rgba(255,255,255,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width={110} height={110} viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" fill="#fff" /></svg>
          </div>
        </div>
        <div style={{ position: 'absolute', left: 500, top: 175, width: 400, height: 223, transform: `scale(${0.7 + 0.3 * spring({ frame: f - 5, fps: FPS, config: { damping: 12 } })})`, opacity: remap(t, 0.12, 0.3), filter: 'drop-shadow(0 12px 26px rgba(0,0,0,0.5))' }}>
          <Img src={LOGO} style={{ width: '100%', height: '100%' }} />
          <Sheen p={remap(t, 0.3, 0.8)} />
        </div>
      </div>
      {/* calendar */}
      {t > 0.9 && (
        <div style={{ position: 'absolute', left: 540 - 190, top: 95, width: 380, height: 380, transform: `perspective(1000px) rotateX(${(1 - calK) * 75}deg) scale(${0.7 + 0.3 * calK})`, transformOrigin: '50% 0%', opacity: clamp(calK * 2) }}>
          <div style={{ position: 'absolute', inset: 0, borderRadius: 34, background: '#f6f3ee', boxShadow: '0 24px 50px rgba(0,0,0,0.5)', overflow: 'hidden' }}>
            <div style={{ height: 96, background: 'linear-gradient(180deg,#e9b25a,#c98a3a)', color: '#3a1e0c', fontFamily: FONT, fontWeight: 800, fontSize: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', letterSpacing: 3 }}>BOOK NOW</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, padding: '26px 28px' }}>
              {Array.from({ length: 15 }, (_, i) => (
                <div key={i} style={{ height: 40, borderRadius: 10, background: i === 7 ? '#ffe0a8' : '#e3ded6' }} />
              ))}
            </div>
          </div>
          <svg width={380} height={380} style={{ position: 'absolute', left: 0, top: 0 }}>
            <circle cx={190} cy={213} r={58} fill={COLORS.go} opacity={tick} />
            <path d="M162 214 L182 234 L220 194" stroke="#fff" strokeWidth={14} fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - tick} />
          </svg>
          <div style={{
            position: 'absolute', right: -70, top: -40, width: 150, height: 150, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'radial-gradient(circle at 35% 30%, #ff8a6a, #e0413a)', color: '#fff', fontFamily: FONT, fontWeight: 800, fontSize: 40, letterSpacing: 1,
            boxShadow: '0 12px 28px rgba(0,0,0,0.45)', border: '5px solid #fff', transform: `rotate(${-14 + (1 - stampK) * 40}deg) scale(${stampK})`, opacity: clamp(stampK * 3),
          }}>FREE</div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ H: logo sting + headline + rebate badge
export const EndCardHeader = ({ f }) => {
  const k = spring({ frame: f - 1, fps: FPS, config: { damping: 11, stiffness: 85, mass: 0.9 } });
  const settle = easeInOut(remap(f, 26, 46));
  const scale = (0.3 + 0.7 * k) * lerp(1.14, 1, settle);
  const y = lerp(330, 250, settle) + Math.sin(f / 18) * 4 * settle;
  const rays = remap(f, 3, 22) * (1 - 0.45 * settle);
  const words = ['Book', 'your', 'free', 'assessment'];
  const W = 560, H = W * 552 / 992;
  const sparks = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2 + rand(i, 2);
    const p = easeOut(remap(f, 8 + rand(i, 3) * 6, 36 + rand(i, 4) * 10));
    const d = 140 + rand(i, 5) * 260;
    const o = p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0;
    return <circle key={i} cx={540 + Math.cos(a) * d * p} cy={y + Math.sin(a) * d * p * 0.7} r={3 + rand(i, 6) * 5} fill={i % 3 ? '#fff4d6' : COLORS.gold} opacity={o} />;
  });
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 760, background: 'linear-gradient(180deg, rgba(6,10,28,0.55), rgba(6,10,28,0))' }} />
      <div style={{
        position: 'absolute', left: 540 - 420, top: y - 420, width: 840, height: 840, borderRadius: '50%', opacity: rays,
        background: 'repeating-conic-gradient(from 0deg, rgba(255,214,140,0.16) 0deg 7deg, transparent 7deg 18deg)',
        WebkitMaskImage: 'radial-gradient(circle, black 18%, transparent 68%)', maskImage: 'radial-gradient(circle, black 18%, transparent 68%)',
        transform: `rotate(${f * 0.5}deg)`,
      }} />
      <div style={{ position: 'absolute', left: 540 - 330, top: y - 230, width: 660, height: 460, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(255,196,110,0.45), transparent)', opacity: clamp(k) }} />
      <svg width={1080} height={1920} style={{ position: 'absolute', left: 0, top: 0 }}>{sparks}</svg>
      <div style={{
        position: 'absolute', left: 540 - W / 2, top: y - H / 2, width: W, height: H,
        transform: `perspective(1200px) rotateY(${(1 - k) * -100}deg) scale(${scale})`, opacity: clamp(k * 1.6),
        filter: 'drop-shadow(0 16px 30px rgba(0,0,0,0.55))',
      }}>
        <Img src={LOGO} style={{ width: '100%', height: '100%' }} />
        <Sheen p={remap(f, 20, 44)} strength={0.95} />
      </div>
      <div style={{ position: 'absolute', left: 0, width: 1080, top: 452, textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 70, letterSpacing: -1, color: '#fff', textShadow: '0 6px 26px rgba(0,0,0,0.6)' }}>
        {words.map((w, i) => {
          const wk = spring({ frame: f - 14 - i * 3, fps: FPS, config: { damping: 12, stiffness: 140 } });
          const gold = i >= 2;
          return (
            <span key={w} style={{ display: 'inline-block', margin: '0 0.14em', opacity: clamp(wk * 1.5), transform: `translateY(${(1 - wk) * 50}px)`, color: gold ? '#ffcf73' : '#fff' }}>{w}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const RebateBadge = ({ t, f, from = 1.3667, y = 1395 }) => {
  if (t < from) return null;
  const lf = Math.round((t - from) * FPS);
  const k = spring({ frame: lf, fps: FPS, config: { damping: 10, stiffness: 150 } });
  const n = Math.round((1200 * easeOut(remap(t - from, 0.1, 1.0))) / 10) * 10;
  const sheen = remap(t - from, 0.95, 1.5);
  return (
    <div style={{ position: 'absolute', left: 0, width: 1080, top: y, display: 'flex', justifyContent: 'center' }}>
      <div style={{
        position: 'relative', display: 'flex', alignItems: 'center', gap: 22, padding: '14px 40px 16px', borderRadius: 999, overflow: 'hidden',
        background: 'linear-gradient(180deg,#ffe2a1,#f2b14c 55%,#c98a3a)', border: '3px solid #fff3d1',
        boxShadow: '0 18px 44px rgba(0,0,0,0.5), 0 0 40px rgba(255,190,90,0.55)',
        transform: `scale(${0.4 + 0.6 * k})`, opacity: clamp(k * 2), fontFamily: FONT, color: '#3a1e0c',
      }}>
        <div style={{ fontWeight: 800, fontSize: 30, lineHeight: 1, letterSpacing: 2, textAlign: 'right' }}>UP<br />TO</div>
        <div style={{ fontWeight: 800, fontSize: 96, lineHeight: 1, letterSpacing: -2 }}>${n.toLocaleString('en-CA')}</div>
        <div style={{ fontWeight: 800, fontSize: 30, lineHeight: 1, letterSpacing: 2 }}>REBATE</div>
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(110deg, transparent ${sheen * 160 - 40}%, rgba(255,255,255,0.8) ${sheen * 160 - 25}%, transparent ${sheen * 160 - 10}%)` }} />
      </div>
    </div>
  );
};
