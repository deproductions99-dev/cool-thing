import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Home, Coins, AlertTriangle, Timer, Loader2 } from 'lucide-react';
import {
  GameSettings,
  ModelLoadState,
  PendingRaceConfig,
  RaceTelemetry,
  SaveData,
} from '../types/game';
import { CAR_CATALOG, getCarById } from '../data/cars';
import { getTrackById } from '../data/tracks';
import { STORY_CHAPTERS } from '../data/progression';
import { RaceFinishSummary, RacingEngine } from '../three/RacingEngine';
import {
  BoostArcGauge,
  MetallicBrakePedal,
  MetallicGasPedal,
  NitroBottleButton,
  SteeringCircleButton,
  TachometerGauge,
  TrackMinimap,
} from './RaceHudGauges';
import { racingAudio } from '../utils/audio';

interface RaceScreenProps {
  save: SaveData;
  raceConfig: PendingRaceConfig;
  onExitMenu: () => void;
  onRestart: () => void;
  onRaceFinished: (summary: RaceFinishSummary, coinsEarned: number, chapterCleared: boolean) => void;
}

const INITIAL_TELEMETRY: RaceTelemetry = {
  speedMph: 0,
  rpm: 1200,
  gear: 1,
  nitro: 0.72,
  isNitroActive: false,
  isDrifting: false,
  currentDriftM: 0,
  lastDriftCallout: null,
  progressPct: 0,
  lap: 1,
  totalLaps: 2,
  position: 4,
  totalRacers: 4,
  elapsedSec: 0,
  countdown: 3,
  finished: false,
  wrongWay: false,
  collisionFlash: 0,
  playerWorldX: 0,
  playerWorldZ: 0,
  playerHeading: 0,
  playerU: 0,
  carLife: 100,
  aiWorldDots: [],
};

export function RaceScreen({
  save,
  raceConfig,
  onExitMenu,
  onRestart,
  onRaceFinished,
}: RaceScreenProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const [telemetry, setTelemetry] = useState<RaceTelemetry>(INITIAL_TELEMETRY);
  const [paused, setPaused] = useState(false);
  const [activeBtns, setActiveBtns] = useState({
    left: false,
    right: false,
    brake: false,
    throttle: false,
    nitro: false,
  });
  const [finishData, setFinishData] = useState<{
    summary: RaceFinishSummary;
    coinsEarned: number;
    chapterCleared: boolean;
    alreadyClaimed: boolean;
  } | null>(null);
  const [visibleCallout, setVisibleCallout] = useState<{
    label: string;
    distanceM: number;
  } | null>(null);
  const [modelState, setModelState] = useState<ModelLoadState>({ status: 'idle', progress: 100 });
  const lastSeqRef = useRef(0);
  const handledFinishRef = useRef(false);

  const trackSpec = getTrackById(raceConfig.trackId);
  const playerCar = getCarById(save.selectedCarId);
  const chapter = raceConfig.chapterId
    ? STORY_CHAPTERS.find((c) => c.id === raceConfig.chapterId)
    : undefined;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    handledFinishRef.current = false;

    const rivalSpecs = CAR_CATALOG.filter((c) => c.id !== playerCar.id);
    const pickedRivals = [
      {
        spec: raceConfig.rivalCarId
          ? getCarById(raceConfig.rivalCarId)
          : rivalSpecs[Math.min(rivalSpecs.length - 1, Math.max(0, CAR_CATALOG.indexOf(playerCar)))],
        name: raceConfig.rivalName || 'R. Vance',
      },
      {
        spec: rivalSpecs[(CAR_CATALOG.indexOf(playerCar) + 1) % rivalSpecs.length],
        name: 'S. Takahashi',
      },
      {
        spec: rivalSpecs[(CAR_CATALOG.indexOf(playerCar) + 2) % rivalSpecs.length],
        name: 'M. Lindholm',
      },
    ];

    const engine = new RacingEngine({
      container: el,
      trackSpec,
      carSpec: playerCar,
      carColor: playerCar.modelUrl
        ? save.carColors[playerCar.id]
        : save.carColors[playerCar.id] || playerCar.defaultColor,
      rivalCars: pickedRivals,
      aiSpeedScale: raceConfig.aiSpeedScale ?? 0.9,
      settings: save.settings as GameSettings,
      onModelLoadState: (state) => setModelState(state),
      onTelemetry: (t) => {
        setTelemetry(t);
        if (t.lastDriftCallout && t.lastDriftCallout.seq !== lastSeqRef.current) {
          lastSeqRef.current = t.lastDriftCallout.seq;
          setVisibleCallout({
            label: t.lastDriftCallout.label,
            distanceM: t.lastDriftCallout.distanceM,
          });
        }
      },
      onFinish: (summary) => {
        if (handledFinishRef.current) return;
        handledFinishRef.current = true;

        const baseByPlace = [0, 750, 500, 320, 180][summary.position] ?? 150;
        const driftBonus = Math.min(450, Math.round(summary.totalDriftM * 1.4));
        const cleanBonus = summary.collisions === 0 ? 150 : 0;
        const chapterCleared = Boolean(chapter && summary.position <= chapter.requiredPosition);
        const chapterBonus =
          chapter && chapterCleared && !save.completedStoryIds.includes(chapter.id)
            ? chapter.rewardCoins
            : 0;
        const coinsEarned = Math.round(
          (baseByPlace + driftBonus + cleanBonus) * trackSpec.rewardMultiplier + chapterBonus
        );

        const alreadyClaimed = save.claimedRewardIds.includes(raceConfig.raceRunId);
        if (!alreadyClaimed) {
          onRaceFinished(summary, coinsEarned, chapterCleared);
        }
        setFinishData({
          summary,
          coinsEarned: alreadyClaimed ? 0 : coinsEarned,
          chapterCleared,
          alreadyClaimed,
        });
      },
    });
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !handledFinishRef.current) {
        setPaused((p) => {
          const next = !p;
          engine.setPaused(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raceConfig.raceRunId]);

  useEffect(() => {
    if (!visibleCallout) return;
    const t = window.setTimeout(() => setVisibleCallout(null), 2200);
    return () => window.clearTimeout(t);
  }, [visibleCallout]);

  const setControl = (
    key: 'throttle' | 'brake' | 'left' | 'right' | 'nitro',
    active: boolean
  ) => {
    if (engineRef.current) {
      engineRef.current.controls[key] = active;
    }
    setActiveBtns((prev) => ({ ...prev, [key]: active }));
  };

  const bindBtn = (key: 'throttle' | 'brake' | 'left' | 'right' | 'nitro') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setControl(key, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      setControl(key, false);
    },
    onPointerCancel: () => setControl(key, false),
  });

  const togglePause = () => {
    setPaused((p) => {
      const next = !p;
      engineRef.current?.setPaused(next);
      return next;
    });
  };

  const speedDisplay =
    save.settings.units === 'KPH' ? telemetry.speedMph * 1.60934 : telemetry.speedMph;

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  };

  const carLifeColor =
    telemetry.carLife > 60 ? '#22c55e' : telemetry.carLife > 30 ? '#f59e0b' : '#ef4444';

  return (
    <div className="relative w-full h-full bg-[#060911] overflow-hidden select-none">
      {/* Live 3D Track Viewport */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Collision vignette flash */}
      {telemetry.collisionFlash > 0.05 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(239, 68, 68, ${telemetry.collisionFlash * 0.7})`,
          }}
        />
      )}

      {/* Original GLB loading indicator */}
      {modelState.status === 'loading' && (
        <div className="fixed inset-0 z-30 bg-[#05070d]/72 flex items-center justify-center p-5">
          <div className="w-[min(360px,90vw)] bg-[#0b101b]/95 border border-sky-400/35 rounded-lg p-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <Loader2 className="w-5 h-5 text-[#38bdf8] animate-spin shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-display font-bold italic text-sm uppercase tracking-wider text-white truncate">
                  Loading {playerCar.name}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  Fetching original GLB file...
                </div>
              </div>
              <span className="font-mono-num text-sm font-bold text-[#38bdf8] tabular-nums">
                {modelState.progress}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden mt-3.5">
              <div
                className="h-full bg-gradient-to-r from-[#ff6b1a] via-[#f59e0b] to-[#38bdf8] transition-[width] duration-200"
                style={{ width: `${Math.max(4, modelState.progress)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Honest GLB error dialog — no silent placeholder/block car */}
      {modelState.status === 'error' && (
        <div className="fixed inset-0 z-30 bg-[#05070d]/84 flex items-center justify-center p-5">
          <div className="w-[min(460px,92vw)] bg-[#0f1320] border border-red-400/45 rounded-lg p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h2 className="font-display font-bold italic text-base uppercase tracking-wider text-white">
                  Original GLB Model Failed to Load
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed mt-1.5 break-words">
                  {modelState.message || 'Could not download the original GLB file.'}
                </p>
                <p className="text-[11px] text-slate-400 mt-2">
                  Actual error details have been logged to the developer console.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-5">
              <button
                onClick={() => {
                  racingAudio.playUiClick();
                  engineRef.current?.retryPlayerModel();
                }}
                className="px-4 py-2 bg-[#ff6b1a] hover:bg-[#ff7f3b] text-white font-display font-bold italic text-xs uppercase tracking-wider rounded-md cursor-pointer transition-colors"
              >
                Retry Download
              </button>
              <button
                onClick={() => {
                  racingAudio.playUiClick();
                  onExitMenu();
                }}
                className="px-4 py-2 bg-white/10 hover:bg-white/18 text-slate-100 text-xs font-semibold rounded-md cursor-pointer transition-colors"
              >
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* High-impact HUD */}
      <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
        {/* TOP ROW: Pause + POS/LAP + Car Life + Minimap | Curved Nitro Arc | Timer + Drift */}
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left Cluster + Car Life Bar + Minimap */}
          <div className="flex flex-col items-start gap-2.5">
            <div className="flex items-stretch gap-1.5">
              <button
                onClick={togglePause}
                className="pointer-events-auto -skew-x-12 w-11 h-12 sm:w-12 sm:h-14 flex items-center justify-center bg-[#0d1f3c]/88 hover:bg-[#17325e] border border-sky-200/35 text-white cursor-pointer transition-colors"
                aria-label="Pause Race"
              >
                <Pause className="w-5 h-5 skew-x-12 fill-current" />
              </button>

              <div className="-skew-x-12 bg-[#0d1f3c]/85 border border-sky-200/30 px-3.5 py-1.5 flex flex-col justify-center min-w-[112px] sm:min-w-[132px]">
                <div className="skew-x-12 flex items-baseline justify-between gap-3">
                  <span className="font-display font-bold italic text-[11px] sm:text-xs text-slate-200 uppercase">
                    Pos.
                  </span>
                  <span className="font-display font-extrabold italic text-base sm:text-lg text-[#facc15] tabular-nums leading-none">
                    {telemetry.position}
                    <span className="text-white/85">/{telemetry.totalRacers}</span>
                  </span>
                </div>
                <div className="skew-x-12 flex items-baseline justify-between gap-3 mt-1 pt-1 border-t border-white/15">
                  <span className="font-display font-bold italic text-[11px] sm:text-xs text-slate-200 uppercase">
                    Lap.
                  </span>
                  <span className="font-display font-extrabold italic text-base sm:text-lg text-[#facc15] tabular-nums leading-none">
                    {telemetry.lap}
                    <span className="text-white/85">/{telemetry.totalLaps}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Slanted Car Life Bar (100 -> 0) */}
            <div className="-skew-x-12 bg-[#081224]/88 border border-white/20 px-3 py-1.5 w-[154px] sm:w-[178px]">
              <div className="skew-x-12 flex items-center justify-between text-[10px] font-display font-bold italic uppercase tracking-wider mb-1">
                <span className="text-slate-200">Car Life</span>
                <span style={{ color: carLifeColor }} className="tabular-nums">
                  {telemetry.carLife}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-white/12 overflow-hidden">
                <div
                  className="h-full transition-[width] duration-150"
                  style={{
                    width: `${telemetry.carLife}%`,
                    backgroundColor: carLifeColor,
                  }}
                />
              </div>
            </div>

            {/* Real-Time Closed-Loop Track Minimap */}
            <div className="ml-1">
              <TrackMinimap
                trackSpec={trackSpec}
                playerX={telemetry.playerWorldX}
                playerZ={telemetry.playerWorldZ}
                playerHeading={telemetry.playerHeading}
                playerU={telemetry.playerU}
                aiDots={telemetry.aiWorldDots}
              />
            </div>
          </div>

          {/* Top-Center: Authentic Curved Segmented Nitro / Boost Arc Gauge */}
          <div className="flex-1 flex justify-center -mt-0.5">
            <BoostArcGauge
              nitro={telemetry.nitro}
              isActive={telemetry.isNitroActive}
              driftCallout={visibleCallout}
            />
          </div>

          {/* Top-Right: Slanted Timer + Drift */}
          <div className="flex flex-col items-end gap-2">
            <div className="-skew-x-12 bg-[#0d1f3c]/85 border border-sky-200/30 px-3.5 py-2 flex items-center gap-2">
              <Timer className="w-4 h-4 skew-x-12 text-sky-200" />
              <span className="skew-x-12 font-display font-extrabold italic text-base sm:text-xl text-white tabular-nums leading-none">
                {formatTime(telemetry.elapsedSec)}
              </span>
            </div>

            <div className="-skew-x-12 bg-[#071124]/82 border border-white/15 px-3 py-1 flex items-center gap-2.5">
              <span className="skew-x-12 font-display font-bold italic text-[11px] sm:text-xs text-[#facc15] uppercase">
                Drift
              </span>
              <span className="skew-x-12 font-display font-extrabold italic text-xs sm:text-sm text-white tabular-nums">
                {telemetry.currentDriftM} m
              </span>
            </div>
          </div>
        </div>

        {/* Center Countdown / Wrong Way */}
        <div className="flex flex-col items-center justify-center">
          {telemetry.countdown >= 0 && !finishData && (
            <div
              className="font-display font-extrabold italic text-7xl sm:text-9xl uppercase tracking-wider"
              style={{
                color: telemetry.countdown === 0 ? '#38bdf8' : '#facc15',
                textShadow: '0 8px 40px rgba(0,0,0,0.9)',
              }}
            >
              {telemetry.countdown === 0 ? 'GO!' : telemetry.countdown}
            </div>
          )}

          {telemetry.wrongWay && telemetry.countdown < 0 && !finishData && (
            <div className="-skew-x-12 flex items-center gap-2 px-5 py-2 bg-red-600/90 text-white font-display font-bold italic text-sm uppercase tracking-[0.2em]">
              <AlertTriangle className="w-4 h-4 skew-x-12" />
              <span className="skew-x-12">Wrong Way</span>
            </div>
          )}
        </div>

        {/* BOTTOM ROW: < > Steering Circles | Right-Side Circular Speed Gauge + Nitro Bottle + Metal Pedals */}
        <div className="flex items-end justify-between gap-4 pb-1 sm:pb-2">
          {/* Bottom-Left: Steering Circles */}
          <div className="pointer-events-auto flex items-center gap-3 sm:gap-5">
            <SteeringCircleButton
              direction="left"
              active={activeBtns.left}
              handlers={bindBtn('left')}
            />
            <SteeringCircleButton
              direction="right"
              active={activeBtns.right}
              handlers={bindBtn('right')}
            />
          </div>

          {/* Bottom-Right: Circular RPM/Speed Gauge + Nitro Bottle + Brake & Gas Pedals */}
          <div className="flex items-end gap-3 sm:gap-5">
            {/* Circular Tachometer Speed Gauge positioned cleanly on the right-hand side */}
            <div className="mb-1">
              <TachometerGauge
                rpm={telemetry.rpm}
                speedDisplay={speedDisplay}
                unitLabel={save.settings.units}
                gear={telemetry.gear}
                isDrifting={telemetry.isDrifting}
                currentDriftM={telemetry.currentDriftM}
                isNitroActive={telemetry.isNitroActive}
              />
            </div>

            <div className="pointer-events-auto flex flex-col items-end gap-2 sm:gap-3">
              <div className="mr-0.5">
                <NitroBottleButton
                  nitro={telemetry.nitro}
                  active={activeBtns.nitro || telemetry.isNitroActive}
                  handlers={bindBtn('nitro')}
                />
              </div>

              <div className="flex items-end gap-2.5 sm:gap-3.5">
                <MetallicBrakePedal
                  active={activeBtns.brake}
                  handlers={bindBtn('brake')}
                />
                <MetallicGasPedal
                  active={activeBtns.throttle}
                  handlers={bindBtn('throttle')}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pause Overlay */}
      {paused && !finishData && (
        <div className="fixed inset-0 z-30 bg-[#05070d]/84 flex items-center justify-center p-6">
          <div className="w-full max-w-sm bg-[#0c1526] border border-sky-300/25 p-7 text-center shadow-2xl">
            <h2 className="font-display font-extrabold italic text-4xl text-white uppercase tracking-wider">
              Paused
            </h2>
            <p className="text-xs uppercase tracking-[0.2em] text-sky-300 mt-1">{trackSpec.name}</p>

            <div className="mt-6 space-y-3">
              <button
                onClick={() => {
                  racingAudio.playUiClick();
                  togglePause();
                }}
                className="w-full blade-shell relative p-[2px] overflow-hidden cursor-pointer"
              >
                <span aria-hidden="true" className="pointer-events-none absolute -inset-[120%] burn-ring-orange" />
                <span className="blade-inner relative z-10 flex items-center justify-center gap-2 py-3 bg-[#ea580c] text-white font-display font-extrabold italic text-sm uppercase tracking-[0.16em]">
                  <Play className="w-4 h-4 fill-current" />
                  <span>Resume</span>
                </span>
              </button>

              <button
                onClick={() => {
                  racingAudio.playUiClick();
                  onRestart();
                }}
                className="w-full blade-shell relative p-[1.5px] overflow-hidden cursor-pointer"
              >
                <span aria-hidden="true" className="pointer-events-none absolute -inset-[120%] burn-ring-cyan" />
                <span className="blade-inner relative z-10 flex items-center justify-center gap-2 py-3 bg-[#0f1d38] text-white font-display font-bold italic text-sm uppercase tracking-[0.14em]">
                  <RotateCcw className="w-4 h-4" />
                  <span>Restart Race</span>
                </span>
              </button>

              <button
                onClick={() => {
                  racingAudio.playUiClick();
                  onExitMenu();
                }}
                className="w-full py-2.5 text-slate-300 hover:text-white font-display font-bold italic text-sm uppercase tracking-[0.14em] cursor-pointer"
              >
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Race Finish Results Overlay */}
      {finishData && (
        <div className="fixed inset-0 z-30 bg-[#05070d]/88 flex items-center justify-center p-5">
          <div className="w-full max-w-lg bg-[#0c1526] border border-sky-300/25 p-7 shadow-2xl">
            <p className="text-xs font-display font-bold italic uppercase tracking-[0.25em] text-[#facc15]">
              {raceConfig.mode === 'Story Mode' && chapter
                ? `Chapter 0${chapter.chapterNumber} · ${finishData.chapterCleared ? 'Objective Cleared' : 'Try Again'}`
                : 'Race Complete'}
            </p>
            <h2 className="font-display font-extrabold italic text-4xl text-white uppercase tracking-wide mt-1">
              {finishData.summary.position === 1
                ? '1st Place Victory'
                : `${finishData.summary.position}${
                    finishData.summary.position === 2
                      ? 'nd'
                      : finishData.summary.position === 3
                      ? 'rd'
                      : 'th'
                  } Place Finish`}
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              {trackSpec.name} · {playerCar.name}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-6 py-5 border-y border-white/12 font-mono-num">
              <div>
                <div className="text-[11px] font-sans text-slate-400">Time</div>
                <div className="text-lg font-bold text-white">
                  {formatTime(finishData.summary.finishTimeSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-slate-400">Top Speed</div>
                <div className="text-lg font-bold text-white">
                  {finishData.summary.topSpeedMph} MPH
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-slate-400">Best Drift</div>
                <div className="text-lg font-bold text-[#38bdf8]">
                  {finishData.summary.bestDriftM}m
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-slate-400">Car Life</div>
                <div className="text-lg font-bold" style={{ color: carLifeColor }}>
                  {telemetry.carLife}%
                </div>
              </div>
            </div>

            <div className="-skew-x-6 flex items-center justify-between px-4 py-3 bg-[#152238] border border-amber-400/40 mb-6">
              <div className="skew-x-6 flex items-center gap-2 text-sm text-slate-200 font-semibold">
                <Coins className="w-5 h-5 text-[#facc15]" />
                <span>Coins Earned</span>
              </div>
              <span className="skew-x-6 font-display font-extrabold italic text-2xl text-[#facc15] tabular-nums">
                +{finishData.coinsEarned.toLocaleString()}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={onRestart}
                className="flex-1 blade-shell relative p-[2px] overflow-hidden cursor-pointer"
              >
                <span aria-hidden="true" className="pointer-events-none absolute -inset-[120%] burn-ring-orange" />
                <span className="blade-inner relative z-10 flex items-center justify-center gap-2 py-3 bg-[#ea580c] text-white font-display font-extrabold italic text-xs uppercase tracking-[0.16em]">
                  <RotateCcw className="w-4 h-4" />
                  <span>Race Again</span>
                </span>
              </button>
              <button
                onClick={onExitMenu}
                className="flex-1 blade-shell relative p-[1.5px] overflow-hidden cursor-pointer"
              >
                <span aria-hidden="true" className="pointer-events-none absolute -inset-[120%] burn-ring-cyan" />
                <span className="blade-inner relative z-10 flex items-center justify-center gap-2 py-3 bg-[#0f1d38] text-white font-display font-bold italic text-xs uppercase tracking-[0.16em]">
                  <Home className="w-4 h-4" />
                  <span>Main Menu</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
