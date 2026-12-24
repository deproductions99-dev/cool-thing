import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Coins,
  Lock,
  Check,
  RotateCw,
  Play,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { CarClass, ModelLoadState, SaveData } from '../types/game';
import { CAR_CATALOG, PAINT_SWATCHES, getCarById } from '../data/cars';
import { ShowroomEngine } from '../three/GarageEngine';
import { racingAudio } from '../utils/audio';

interface GarageScreenProps {
  save: SaveData;
  onBack: () => void;
  onSelectCar: (carId: string) => void;
  onBuyCar: (carId: string) => boolean;
  onSetCarColor: (carId: string, hex: string) => void;
  onPlayNow: () => void;
}

const CLASSES: Array<'All' | CarClass> = ['All', 'Beginner', 'Sports', 'Supercar', 'Hypercar'];

export function GarageScreen({
  save,
  onBack,
  onSelectCar,
  onBuyCar,
  onSetCarColor,
  onPlayNow,
}: GarageScreenProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ShowroomEngine | null>(null);
  const [filterClass, setFilterClass] = useState<'All' | CarClass>('All');
  const [viewedCarId, setViewedCarId] = useState<string>(save.selectedCarId);
  const [dockOpen, setDockOpen] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [modelState, setModelState] = useState<ModelLoadState>({ status: 'idle', progress: 100 });

  const viewedCar = getCarById(viewedCarId);
  const isOwned = viewedCar.price === 0 || save.ownedCarIds.includes(viewedCar.id);
  const isSelected = save.selectedCarId === viewedCar.id;
  const customColor = save.carColors[viewedCar.id];
  const activeColor = customColor || viewedCar.defaultColor;
  const canAfford = save.coins >= viewedCar.price;
  const lastSwappedCarIdRef = useRef<string>(save.selectedCarId);

  const filteredCars =
    filterClass === 'All'
      ? CAR_CATALOG
      : CAR_CATALOG.filter((c) => c.carClass === filterClass);

  // Initialize 3D showroom once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const initCar = getCarById(save.selectedCarId);
    const engine = new ShowroomEngine({
      container: el,
      initialCar: initCar,
      color: initCar.modelUrl
        ? save.carColors[save.selectedCarId]
        : save.carColors[save.selectedCarId] || initCar.defaultColor,
      autoRotate: true,
      interactive: true,
      cameraPosition: [5.4, 2.0, 5.2],
      targetOffset: [0, 0.42, 0],
      onModelLoadState: (state) => setModelState(state),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap car model only when the viewed car changes (paint changes update directly without reloading GLB)
  useEffect(() => {
    if (lastSwappedCarIdRef.current === viewedCar.id) return;
    lastSwappedCarIdRef.current = viewedCar.id;
    engineRef.current?.setCar(
      viewedCar,
      viewedCar.modelUrl ? customColor : customColor || viewedCar.defaultColor
    );
  }, [viewedCar, customColor]);

  useEffect(() => {
    engineRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 2600);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const handleAction = () => {
    if (isSelected) {
      onPlayNow();
      return;
    }
    if (isOwned) {
      onSelectCar(viewedCar.id);
      racingAudio.playUiClick();
      setFeedback({ text: `${viewedCar.name} equipped for racing.`, tone: 'ok' });
      return;
    }
    if (!canAfford) {
      setFeedback({
        text: `Need ${(viewedCar.price - save.coins).toLocaleString()} more coins to unlock.`,
        tone: 'err',
      });
      return;
    }
    const ok = onBuyCar(viewedCar.id);
    if (ok) {
      racingAudio.playPurchase();
      setFeedback({ text: `Unlocked ${viewedCar.name}.`, tone: 'ok' });
    }
  };

  const handleColorPick = (hex: string) => {
    if (!isOwned) {
      setFeedback({ text: 'Unlock this vehicle to customize paint.', tone: 'err' });
      return;
    }
    onSetCarColor(viewedCar.id, hex);
    engineRef.current?.setPaintColor(hex);
    racingAudio.playUiClick();
  };

  return (
    <div className="relative w-full h-full bg-[#060911] overflow-hidden">
      {/* Full-viewport interactive 3D orbit canvas */}
      <div ref={mountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

      {/* Minimal Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 md:px-8 py-4 pointer-events-none">
        <div className="flex items-center gap-4 pointer-events-auto">
          <button
            onClick={() => {
              racingAudio.playUiClick();
              onBack();
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-[#0b101b]/90 border border-white/15 hover:border-white/35 text-sm text-white rounded-md cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="whitespace-nowrap">Menu</span>
          </button>
          <div>
            <h1 className="font-display font-bold text-lg md:text-xl uppercase tracking-wider text-white leading-none">
              {viewedCar.name}
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              {viewedCar.carClass} · {viewedCar.topSpeedMph} MPH ·{' '}
              {isSelected ? 'Selected' : isOwned ? 'Owned' : `${viewedCar.price.toLocaleString()} Coins`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 pointer-events-auto">
          <button
            onClick={() => setAutoRotate((v) => !v)}
            className={`hidden sm:flex items-center gap-1.5 px-3 py-2 text-xs rounded-md border transition-colors cursor-pointer ${
              autoRotate
                ? 'bg-[#ff6b1a]/15 border-[#ff6b1a]/50 text-[#ff8a42]'
                : 'bg-[#0b101b]/90 border-white/15 text-slate-300'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Spin</span>
          </button>

          <div className="flex items-center gap-2 px-3.5 py-2 bg-[#0b101b]/90 border border-white/15 rounded-md">
            <Coins className="w-4 h-4 text-[#f59e0b]" />
            <span className="font-mono-num font-bold text-sm text-white tabular-nums">
              {save.coins.toLocaleString()}
            </span>
          </div>
        </div>
      </header>

      {/* Subtle transient feedback toast */}
      {feedback && (
        <div
          className={`fixed top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 text-xs font-semibold rounded-md border ${
            feedback.tone === 'ok'
              ? 'bg-[#0d2219] border-emerald-500/40 text-emerald-200'
              : 'bg-[#2a1012] border-red-500/40 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Drag hint */}
      <div className="absolute top-20 right-6 z-10 text-[11px] text-slate-400 pointer-events-none hidden md:block">
        Drag to rotate · Scroll to zoom
      </div>

      {/* Real-time 3D GLB Loading Indicator */}
      {modelState.status === 'loading' && modelState.carId === viewedCar.id && (
        <div className="fixed left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 z-20 w-[min(340px,86vw)] bg-[#0b101b]/95 border border-sky-400/35 rounded-lg p-5 shadow-2xl pointer-events-none">
          <div className="flex items-center gap-3">
            <Loader2 className="w-5 h-5 text-[#38bdf8] animate-spin shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-sm uppercase tracking-wider text-white truncate">
                {viewedCar.name}
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                Loading 3D GLB model...
              </div>
            </div>
            <span className="font-mono-num font-bold text-sm text-[#38bdf8] tabular-nums">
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
      )}

      {/* Graceful GLB Loading Error State (no substitute placeholder) */}
      {modelState.status === 'error' && modelState.carId === viewedCar.id && (
        <div className="fixed left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 z-20 w-[min(460px,92vw)] bg-[#0f1320]/96 border border-red-400/45 rounded-lg p-5 shadow-2xl">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <h2 className="font-display font-bold text-sm uppercase tracking-wider text-white">
                Original GLB Model Failed to Load
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed mt-1 break-words">
                {modelState.message || 'Could not load the remote GLB file.'}
              </p>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Full error details have been logged to the developer console.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 mt-4">
            <button
              onClick={() => {
                racingAudio.playUiClick();
                engineRef.current?.retryCurrentCar();
              }}
              className="px-4 py-2 bg-[#ff6b1a] hover:bg-[#ff7f3b] text-white text-xs font-display font-bold uppercase tracking-wider rounded-md cursor-pointer transition-colors"
            >
              Retry Download
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (Zero Viewport Occlusion) */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 bottom-4 z-20 w-[min(960px,95vw)] transition-transform duration-300 ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-36px)]'
        }`}
      >
        <div className="flex justify-center">
          <button
            onClick={() => setDockOpen((o) => !o)}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-[#0b101b]/95 border border-b-0 border-white/15 rounded-t-md text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'Hide Garage Controls' : 'Show Garage Controls'}</span>
          </button>
        </div>

        <div className="bg-[#0b101b]/95 border border-white/14 rounded-lg p-3.5 md:p-4 shadow-2xl">
          {/* Top row: Class filter tabs + Stats + Action Button */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex items-center gap-1 overflow-x-auto clean-scroll">
              {CLASSES.map((cls) => (
                <button
                  key={cls}
                  onClick={() => setFilterClass(cls)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    filterClass === cls
                      ? 'bg-[#ff6b1a] text-white'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>

            {/* Compact stats */}
            <div className="grid grid-cols-4 gap-3 flex-1 lg:max-w-md">
              {[
                { label: 'Speed', val: viewedCar.speedRating, col: '#ff6b1a' },
                { label: 'Accel', val: viewedCar.accelRating, col: '#38bdf8' },
                { label: 'Handle', val: viewedCar.handlingRating, col: '#10b981' },
                { label: 'Brake', val: viewedCar.brakingRating, col: '#f59e0b' },
              ].map((st) => (
                <div key={st.label}>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">{st.label}</span>
                    <span className="font-mono-num font-semibold text-white">{st.val}</span>
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${st.val}%`, backgroundColor: st.col }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Primary Buy / Select / Race Button */}
            <button
              onClick={handleAction}
              className={`flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-display font-bold uppercase tracking-wider rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isSelected
                  ? 'bg-[#ff6b1a] hover:bg-[#ff7f3b] text-white'
                  : isOwned
                  ? 'bg-[#0ea5e9] hover:bg-[#38bdf8] text-white'
                  : canAfford
                  ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#060911]'
                  : 'bg-white/10 text-slate-400 hover:bg-white/15'
              }`}
            >
              {isSelected ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Race Now</span>
                </>
              ) : isOwned ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Select Car</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Buy {viewedCar.price.toLocaleString()}</span>
                </>
              )}
            </button>
          </div>

          {/* Car Selector Strip */}
          <div className="flex items-stretch gap-2 overflow-x-auto clean-scroll py-2.5">
            {filteredCars.map((car) => {
              const owned = save.ownedCarIds.includes(car.id);
              const selected = save.selectedCarId === car.id;
              const viewing = viewedCarId === car.id;
              const swatch = save.carColors[car.id] || car.defaultColor;
              return (
                <button
                  key={car.id}
                  onClick={() => {
                    setViewedCarId(car.id);
                    racingAudio.playUiClick();
                  }}
                  className={`flex flex-col justify-between text-left px-3 py-2 min-w-[152px] rounded-md border transition-all cursor-pointer shrink-0 ${
                    viewing
                      ? 'bg-white/12 border-[#ff6b1a]'
                      : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400">
                      {car.carClass}
                      {car.modelBadge ? (
                        <span className="ml-1.5 text-[#38bdf8]">{car.modelBadge}</span>
                      ) : null}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/30"
                      style={{ backgroundColor: swatch }}
                    />
                  </div>
                  <div className="font-display font-bold text-xs text-white truncate mt-1">
                    {car.name}
                  </div>
                  <div className="text-[11px] font-mono-num mt-1">
                    {selected ? (
                      <span className="text-[#ff8a42]">Selected</span>
                    ) : owned ? (
                      <span className="text-emerald-400">Owned</span>
                    ) : (
                      <span className="text-amber-300">{car.price.toLocaleString()} cr</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Paint Swatches Row */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2 overflow-x-auto">
              {viewedCar.modelUrl ? (
                <span className="text-[11px] text-sky-300 whitespace-nowrap">
                  Original GLB materials &amp; textures preserved
                </span>
              ) : (
                <>
                  <span className="text-[11px] text-slate-400 mr-1 whitespace-nowrap">Paint</span>
                  {PAINT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      onClick={() => handleColorPick(sw.hex)}
                      title={sw.name}
                      className={`w-5 h-5 rounded-full cursor-pointer border-2 transition-transform hover:scale-110 shrink-0 ${
                        activeColor.toLowerCase() === sw.hex.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </>
              )}
            </div>
            <span className="text-[11px] text-slate-400 truncate hidden md:inline">
              {viewedCar.description}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
