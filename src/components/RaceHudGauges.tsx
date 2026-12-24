import { useMemo } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Zap } from 'lucide-react';
import { TrackSpec } from '../types/game';

/* -------------------------------------------------------------------------- */
/* Top-Center Curved Segmented Nitro / Boost Arc Gauge                        */
/* Matched directly to the user's first HUD screenshot                        */
/* -------------------------------------------------------------------------- */
interface BoostArcGaugeProps {
  nitro: number; // 0..1
  isActive: boolean;
  driftCallout: { label: string; distanceM: number } | null;
}

export function BoostArcGauge({ nitro, isActive, driftCallout }: BoostArcGaugeProps) {
  const segments = 22;
  const filledCount = Math.round(Math.min(1, Math.max(0, nitro)) * segments);

  // Authentic wide curved arch sweeping overhead
  const startAngleDeg = -20;
  const endAngleDeg = 20;
  const radius = 560;
  const cx = 220;
  const cy = 584;

  return (
    <div className="flex flex-col items-center pointer-events-none select-none">
      <div className="relative w-[min(430px,64vw)] h-[52px] flex items-center justify-center">
        {/* Stylized tilted nitrous bottle + lightning icon on left end */}
        <div
          className={`absolute left-0 sm:left-2 top-3 w-8 h-8 flex items-center justify-center rounded-sm border transition-all ${
            isActive
              ? 'border-[#38bdf8] bg-[#38bdf8]/30 text-white shadow-[0_0_20px_rgba(56,189,248,0.9)]'
              : nitro > 0.12
              ? 'border-sky-200/80 bg-[#0b162a]/85 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.4)]'
              : 'border-white/25 bg-[#0b162a]/70 text-slate-400'
          }`}
          style={{ transform: 'rotate(-18deg)' }}
        >
          <Zap className="w-4 h-4 fill-current" />
        </div>

        <svg
          viewBox="0 0 440 62"
          className="w-full h-full overflow-visible"
          aria-label="Nitrous boost arc gauge"
        >
          <defs>
            <filter id="nitroGlow" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {Array.from({ length: segments }).map((_, i) => {
            const t0 = i / segments;
            const t1 = (i + 0.78) / segments;
            const a0 = ((startAngleDeg + (endAngleDeg - startAngleDeg) * t0 - 90) * Math.PI) / 180;
            const a1 = ((startAngleDeg + (endAngleDeg - startAngleDeg) * t1 - 90) * Math.PI) / 180;
            const rOuter = radius;
            const rInner = radius - 20;

            const x0o = cx + Math.cos(a0) * rOuter;
            const y0o = cy + Math.sin(a0) * rOuter;
            const x1o = cx + Math.cos(a1) * rOuter;
            const y1o = cy + Math.sin(a1) * rOuter;
            const x1i = cx + Math.cos(a1) * rInner;
            const y1i = cy + Math.sin(a1) * rInner;
            const x0i = cx + Math.cos(a0) * rInner;
            const y0i = cy + Math.sin(a0) * rInner;

            const isFilled = i < filledCount;
            const fill = isFilled
              ? isActive
                ? '#7dd3fc'
                : '#e0f2fe'
              : 'rgba(15, 23, 42, 0.62)';
            const stroke = isFilled
              ? isActive
                ? '#38bdf8'
                : 'rgba(125,211,252,0.85)'
              : 'rgba(255,255,255,0.28)';

            return (
              <polygon
                key={i}
                points={`${x0o.toFixed(1)},${y0o.toFixed(1)} ${x1o.toFixed(1)},${y1o.toFixed(1)} ${x1i.toFixed(1)},${y1i.toFixed(1)} ${x0i.toFixed(1)},${y0i.toFixed(1)}`}
                fill={fill}
                stroke={stroke}
                strokeWidth="0.9"
                filter={isFilled && isActive ? 'url(#nitroGlow)' : undefined}
              />
            );
          })}
        </svg>
      </div>

      {/* Drift score callout banner tucked neatly below the curved nitro bar */}
      {driftCallout && (
        <div className="blade-shell mt-1 px-5 py-1 bg-[#071022]/90 border border-[#facc15]/55 flex items-center gap-2 shadow-lg">
          <span className="font-display font-extrabold italic text-xs tracking-[0.16em] text-white uppercase">
            {driftCallout.label}
          </span>
          <span className="font-display font-extrabold italic text-xs text-[#facc15] tabular-nums">
            {driftCallout.distanceM}M
          </span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Right-Side Circular RPM x 1000 Tachometer & Digital Speedometer            */
/* -------------------------------------------------------------------------- */
interface TachometerGaugeProps {
  rpm: number; // 0..10000
  speedDisplay: number;
  unitLabel: 'MPH' | 'KPH';
  gear: number; // -1 = R
  isDrifting: boolean;
  currentDriftM: number;
  isNitroActive: boolean;
}

export function TachometerGauge({
  rpm,
  speedDisplay,
  unitLabel,
  gear,
  isDrifting,
  currentDriftM,
  isNitroActive,
}: TachometerGaugeProps) {
  const cx = 110;
  const cy = 110;
  const rOuter = 94;
  const rTicks = 82;
  const rLabels = 67;

  const startDeg = 135;
  const sweepDeg = 270;
  const rpmNorm = Math.min(1, Math.max(0, rpm / 10000));
  const needleAngleDeg = startDeg + rpmNorm * sweepDeg;

  const degToXY = (deg: number, r: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
  };

  const arcPath = (dStart: number, dEnd: number, r: number) => {
    const p0 = degToXY(dStart, r);
    const p1 = degToXY(dEnd, r);
    const largeArc = dEnd - dStart > 180 ? 1 : 0;
    return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  };

  const gearText = gear < 0 ? 'R' : String(gear);

  return (
    <div className="relative w-[138px] h-[138px] sm:w-[164px] sm:h-[164px] pointer-events-none select-none">
      {/* Live DRIFT leader callout */}
      {isDrifting && currentDriftM > 0 && (
        <div className="absolute -left-20 top-1 sm:-left-24 sm:top-2 flex flex-col items-end">
          <span className="font-display font-bold italic text-[10px] tracking-[0.18em] text-amber-300 uppercase">
            Drift
          </span>
          <span className="font-display font-extrabold italic text-lg sm:text-xl text-white tabular-nums leading-none">
            {currentDriftM}
            <span className="text-[11px] ml-0.5 text-[#ff8a42]">M</span>
          </span>
          <div className="mt-0.5 w-16 h-[1.5px] bg-gradient-to-l from-white/75 to-transparent" />
        </div>
      )}

      <svg viewBox="0 0 220 220" className="w-full h-full">
        <defs>
          <radialGradient id="tachBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(16, 28, 52, 0.78)" />
            <stop offset="72%" stopColor="rgba(8, 12, 22, 0.72)" />
            <stop offset="100%" stopColor="rgba(8, 12, 22, 0)" />
          </radialGradient>
        </defs>

        <circle cx={cx} cy={cy} r={rOuter + 6} fill="url(#tachBg)" />
        <path d={arcPath(135, 290, rOuter)} fill="none" stroke={isNitroActive ? '#38bdf8' : 'rgba(147,197,253,0.55)'} strokeWidth="4.2" />
        <path d={arcPath(290, 355, rOuter)} fill="none" stroke="rgba(251,146,60,0.85)" strokeWidth="4.2" />
        <path d={arcPath(355, 405, rOuter)} fill="none" stroke="rgba(239,68,68,0.95)" strokeWidth="5.2" />

        <path
          d={arcPath(startDeg, Math.max(startDeg + 2, needleAngleDeg), rOuter - 5)}
          fill="none"
          stroke={isNitroActive ? '#7dd3fc' : rpmNorm > 0.8 ? '#ef4444' : '#ffffff'}
          strokeWidth="3.2"
          strokeOpacity="0.92"
        />

        {Array.from({ length: 21 }).map((_, idx) => {
          const deg = startDeg + (idx / 20) * sweepDeg;
          const isMajor = idx % 2 === 0;
          const pOut = degToXY(deg, rOuter - 2);
          const pIn = degToXY(deg, isMajor ? rTicks - 4 : rTicks + 2);
          return (
            <line
              key={idx}
              x1={pOut.x}
              y1={pOut.y}
              x2={pIn.x}
              y2={pIn.y}
              stroke={idx >= 16 ? '#fca5a5' : 'rgba(255,255,255,0.88)'}
              strokeWidth={isMajor ? 2.2 : 1.1}
            />
          );
        })}

        {Array.from({ length: 10 }).map((_, idx) => {
          const num = idx + 1;
          const deg = startDeg + (num / 10) * sweepDeg;
          const pos = degToXY(deg, rLabels);
          return (
            <text
              key={num}
              x={pos.x}
              y={pos.y + 4}
              textAnchor="middle"
              fill={num >= 9 ? '#fca5a5' : '#e2e8f0'}
              fontSize="12"
              fontFamily="Oxanium, sans-serif"
              fontWeight="700"
            >
              {num}
            </text>
          );
        })}

        <text
          x={cx}
          y={cy - 10}
          textAnchor="middle"
          fill="rgba(226,232,240,0.82)"
          fontSize="11"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="600"
        >
          rpm x 1000
        </text>

        <g transform={`rotate(${needleAngleDeg} ${cx} ${cy})`}>
          <line x1={cx + 8} y1={cy} x2={cx + 76} y2={cy} stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
        </g>
        <circle cx={cx} cy={cy} r="5" fill="#e2e8f0" />
        <circle cx={cx} cy={cy} r="2.5" fill="#0f172a" />
      </svg>

      <div className="absolute inset-x-0 bottom-[10px] sm:bottom-[14px] flex flex-col items-center leading-none">
        <div
          className={`font-display font-extrabold italic text-3xl sm:text-4xl tabular-nums tracking-tight ${
            isNitroActive ? 'text-[#7dd3fc]' : 'text-white'
          }`}
          style={{ textShadow: '0 2px 14px rgba(0,0,0,0.9)' }}
        >
          {Math.round(speedDisplay)}
        </div>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="font-display font-semibold text-[10px] tracking-[0.16em] text-slate-200 uppercase">
            {unitLabel}
          </span>
          <span className="font-mono-num text-[10px] font-bold text-[#ff8a42]">
            G{gearText}
          </span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Real-time Track Minimap                                                    */
/* -------------------------------------------------------------------------- */
interface TrackMinimapProps {
  trackSpec: TrackSpec;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  playerU: number;
  aiDots: Array<{ x: number; z: number; isLeader: boolean }>;
}

export function TrackMinimap({
  trackSpec,
  playerX,
  playerZ,
  playerHeading,
  playerU,
  aiDots,
}: TrackMinimapProps) {
  const mapData = useMemo(() => {
    const pts = trackSpec.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    const sampled: Array<{ x: number; z: number }> = [];
    const count = 90;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < count; i++) {
      const p = curve.getPointAt(i / count);
      sampled.push({ x: p.x, z: p.z });
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    const pad = 18;
    const size = 128;
    const rangeX = Math.max(1, maxX - minX);
    const rangeZ = Math.max(1, maxZ - minZ);
    const scale = (size - pad * 2) / Math.max(rangeX, rangeZ);
    const offX = (size - rangeX * scale) / 2;
    const offZ = (size - rangeZ * scale) / 2;

    const toSvg = (wx: number, wz: number) => ({
      x: offX + (wx - minX) * scale,
      y: offZ + (wz - minZ) * scale,
    });

    const svgPts = sampled.map((p) => toSvg(p.x, p.z));
    const fullPath =
      svgPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z';
    const startPt = toSvg(sampled[0].x, sampled[0].z);

    return { toSvg, svgPts, fullPath, startPt, size };
  }, [trackSpec]);

  const progressEndIdx = Math.max(2, Math.floor(Math.min(0.99, Math.max(0, playerU)) * mapData.svgPts.length));
  const progressPath = mapData.svgPts
    .slice(0, progressEndIdx)
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const playerSvg = mapData.toSvg(playerX, playerZ);
  const arrowDeg = (-playerHeading * 180) / Math.PI;

  return (
    <div className="w-[100px] h-[112px] sm:w-[126px] sm:h-[138px] pointer-events-none select-none">
      <svg viewBox={`0 0 ${mapData.size} ${mapData.size}`} className="w-full h-full overflow-visible drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
        <path
          d={mapData.fullPath}
          fill="none"
          stroke="rgba(255,255,255,0.92)"
          strokeWidth="12"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={mapData.fullPath}
          fill="none"
          stroke="rgba(35,44,58,0.88)"
          strokeWidth="7.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={progressPath}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="6.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle cx={mapData.startPt.x} cy={mapData.startPt.y} r="3.6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" />

        {aiDots.map((dot, idx) => {
          const p = mapData.toSvg(dot.x, dot.z);
          return dot.isLeader ? (
            <circle key={idx} cx={p.x} cy={p.y} r="5.2" fill="#ef4444" stroke="#ffffff" strokeWidth="1.6" />
          ) : (
            <circle key={idx} cx={p.x} cy={p.y} r="4.2" fill="#0ea5e9" stroke="#e0f2fe" strokeWidth="1.2" />
          );
        })}

        <g transform={`translate(${playerSvg.x.toFixed(1)}, ${playerSvg.y.toFixed(1)}) rotate(${arrowDeg.toFixed(1)})`}>
          <polygon
            points="0,-9 6.5,6.5 0,3.2 -6.5,6.5"
            fill="#facc15"
            stroke="#0f172a"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Image-Matched Racing Controls: < > Circles, Nitro Bottle, Metal Pedals     */
/* -------------------------------------------------------------------------- */
interface ControlButtonHandlers {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onPointerCancel: () => void;
}

export function SteeringCircleButton({
  direction,
  active,
  handlers,
}: {
  direction: 'left' | 'right';
  active: boolean;
  handlers: ControlButtonHandlers;
}) {
  return (
    <button
      {...handlers}
      className={`w-[68px] h-[68px] sm:w-[82px] sm:h-[82px] rounded-full flex items-center justify-center border-2 transition-transform touch-none cursor-pointer ${
        active
          ? 'bg-white/28 border-white scale-95 shadow-[0_0_24px_rgba(255,255,255,0.55)]'
          : 'bg-black/38 border-white/75 hover:bg-white/14'
      }`}
      aria-label={direction === 'left' ? 'Steer Left' : 'Steer Right'}
    >
      {direction === 'left' ? (
        <ChevronLeft className="w-10 h-10 sm:w-12 sm:h-12 text-white stroke-[3]" />
      ) : (
        <ChevronRight className="w-10 h-10 sm:w-12 sm:h-12 text-white stroke-[3]" />
      )}
    </button>
  );
}

export function NitroBottleButton({
  nitro,
  active,
  handlers,
}: {
  nitro: number;
  active: boolean;
  handlers: ControlButtonHandlers;
}) {
  const pct = Math.min(1, Math.max(0, nitro));
  const r = 34;
  const circ = 2 * Math.PI * r;

  return (
    <button
      {...handlers}
      className={`relative w-[68px] h-[68px] sm:w-[78px] sm:h-[78px] rounded-full flex items-center justify-center transition-transform touch-none cursor-pointer ${
        active ? 'scale-95' : 'hover:scale-105'
      }`}
      style={{
        background: active
          ? 'radial-gradient(circle, rgba(56,189,248,0.68) 0%, rgba(14,165,233,0.35) 70%, rgba(5,12,24,0.85) 100%)'
          : 'radial-gradient(circle, rgba(14,165,233,0.4) 0%, rgba(15,23,42,0.72) 72%, rgba(5,12,24,0.85) 100%)',
        boxShadow:
          pct > 0.1
            ? `0 0 ${active ? 30 : 18}px rgba(56,189,248,${active ? 0.95 : 0.6})`
            : 'none',
      }}
      aria-label="Activate Nitrous Boost"
    >
      <svg viewBox="0 0 80 80" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke={active ? '#e0f2fe' : '#38bdf8'}
          strokeWidth="4.5"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          strokeLinecap="round"
        />
      </svg>

      <svg viewBox="0 0 48 48" className="w-9 h-9 sm:w-10 sm:h-10 pointer-events-none">
        <g transform="rotate(28 24 24)">
          <rect x="20" y="6" width="8" height="5" rx="1.5" fill="#e0f2fe" />
          <path d="M 18 11 L 30 11 L 32 16 L 32 37 Q 32 41 28 41 L 20 41 Q 16 41 16 37 L 16 16 Z" fill="#7dd3fc" stroke="#ffffff" strokeWidth="1.6" />
          <Zap x="19" y="21" width="10" height="12" className="text-[#0369a1]" fill="#0369a1" />
        </g>
      </svg>
    </button>
  );
}

export function MetallicBrakePedal({
  active,
  handlers,
}: {
  active: boolean;
  handlers: ControlButtonHandlers;
}) {
  return (
    <button
      {...handlers}
      className={`w-[56px] h-[52px] sm:w-[66px] sm:h-[60px] flex items-center justify-center transition-transform touch-none cursor-pointer ${
        active ? 'scale-92 brightness-125' : 'hover:brightness-110'
      }`}
      aria-label="Brake / Reverse"
    >
      <svg viewBox="0 0 76 68" className="w-full h-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.8)]">
        <defs>
          <linearGradient id="metalBrake" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="45%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>
        <path
          d="M 10 8 Q 10 4 15 4 L 61 4 Q 66 4 66 8 L 62 56 Q 62 63 54 63 L 22 63 Q 14 63 14 56 Z"
          fill="url(#metalBrake)"
          stroke="#1e293b"
          strokeWidth="2.5"
        />
        <rect x="17" y="13" width="42" height="4" rx="2" fill="#1e293b" />
        {[21, 30, 39, 48, 57].map((x) => (
          <circle key={`r1-${x}`} cx={x} cy="29" r="3.4" fill="#1e293b" />
        ))}
        {[23, 32, 41, 50].map((x) => (
          <circle key={`r2-${x}`} cx={x} cy="40" r="3.4" fill="#1e293b" />
        ))}
        {[26, 35, 44, 53].map((x) => (
          <circle key={`r3-${x}`} cx={x} cy="51" r="3.1" fill="#1e293b" />
        ))}
      </svg>
    </button>
  );
}

export function MetallicGasPedal({
  active,
  handlers,
}: {
  active: boolean;
  handlers: ControlButtonHandlers;
}) {
  return (
    <button
      {...handlers}
      className={`w-[56px] h-[84px] sm:w-[66px] sm:h-[100px] flex items-center justify-center transition-transform touch-none cursor-pointer ${
        active ? 'scale-94 brightness-125' : 'hover:brightness-110'
      }`}
      aria-label="Accelerate"
    >
      <svg viewBox="0 0 72 114" className="w-full h-full drop-shadow-[0_8px_16px_rgba(0,0,0,0.85)]">
        <defs>
          <linearGradient id="metalGas" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f1f5f9" />
            <stop offset="50%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>
        <path
          d="M 16 14 Q 16 6 24 6 L 54 10 Q 62 11 60 20 L 54 98 Q 53 108 43 108 L 19 108 Q 10 108 11 98 Z"
          fill="url(#metalGas)"
          stroke="#1e293b"
          strokeWidth="2.5"
        />
        <line x1="25" y1="20" x2="21" y2="92" stroke="#1e293b" strokeWidth="5.5" strokeLinecap="round" />
        <line x1="36" y1="22" x2="32" y2="94" stroke="#1e293b" strokeWidth="5.5" strokeLinecap="round" />
        <line x1="47" y1="24" x2="43" y2="94" stroke="#1e293b" strokeWidth="5.5" strokeLinecap="round" />
        <circle cx="19" cy="100" r="2.2" fill="#334155" />
        <circle cx="45" cy="100" r="2.2" fill="#334155" />
      </svg>
    </button>
  );
}
