import { useEffect, useRef } from 'react';
import {
  Play,
  Car,
  BookOpen,
  Target,
  Settings,
  Database,
  Coins,
  Award,
} from 'lucide-react';
import { SaveData } from '../types/game';
import { getCarById } from '../data/cars';
import { getDriverLevel } from '../utils/storage';
import { ShowroomEngine } from '../three/GarageEngine';

interface MainMenuProps {
  save: SaveData;
  claimableMissionsCount: number;
  onNavigate: (target: 'race' | 'garage' | 'story' | 'missions' | 'settings' | 'data') => void;
}

export function MainMenu({ save, claimableMissionsCount, onNavigate }: MainMenuProps) {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const levelInfo = getDriverLevel(save.xp);
  const selectedCar = getCarById(save.selectedCarId);
  // Hero visual focus: showcase a stunning orange supercar on the main menu arena
  const heroCar = getCarById('solaris_p1_gtr');

  useEffect(() => {
    const el = canvasMountRef.current;
    if (!el) return;
    const engine = new ShowroomEngine({
      container: el,
      initialCar: heroCar,
      color: '#ff6b1a',
      autoRotate: true,
      interactive: false,
      cameraPosition: [5.6, 1.95, 5.1],
      targetOffset: [-0.9, 0.55, 0],
    });
    return () => engine.dispose();
  }, [heroCar]);

  return (
    <div className="relative w-full h-full bg-[#060911] overflow-hidden">
      {/* Live 3D dark arena hero canvas with orange supercar */}
      <div ref={canvasMountRef} className="absolute inset-0" />

      {/* Atmospheric side scrim so menu typography stays razor legible */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(6,9,17,0.94) 0%, rgba(6,9,17,0.72) 34%, rgba(6,9,17,0.14) 68%, rgba(6,9,17,0.35) 100%)',
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#060911] to-transparent pointer-events-none" />

      {/* Clean Top Bar: Brand + Coins + Profile */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-6 md:px-10 py-5">
        <div className="font-display font-extrabold text-xl md:text-2xl tracking-[0.16em] text-white uppercase whitespace-nowrap shrink-0">
          Beyond <span className="text-[#ff6b1a]">Limits</span>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          {/* Coins Display */}
          <div className="flex items-center gap-2 text-sm">
            <Coins className="w-4 h-4 text-[#f59e0b]" />
            <span className="font-mono-num font-bold text-white tabular-nums">
              {save.coins.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400 hidden sm:inline">Coins</span>
          </div>

          <span className="text-white/15 hidden sm:inline">|</span>

          {/* Profile & Level */}
          <button
            onClick={() => onNavigate('data')}
            className="flex items-center gap-2.5 text-left hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Award className="w-4 h-4 text-[#38bdf8]" />
            <div className="leading-tight">
              <div className="text-xs font-semibold text-white whitespace-nowrap">
                {save.driverName} · Lv. {levelInfo.level}
              </div>
              <div className="w-24 h-1 bg-white/15 mt-1 overflow-hidden rounded-full hidden sm:block">
                <div
                  className="h-full bg-[#38bdf8]"
                  style={{ width: `${levelInfo.pct}%` }}
                />
              </div>
            </div>
          </button>
        </div>
      </header>

      {/* Main Left Column Navigation */}
      <main className="relative z-10 h-[calc(100%-76px)] flex flex-col justify-center px-6 md:px-12 pb-10 max-w-xl">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#ff8a42] mb-2">
            Active Garage Vehicle · {selectedCar.carClass}
          </p>
          <h2 className="font-display font-extrabold text-3xl md:text-5xl text-white uppercase tracking-tight leading-none">
            {selectedCar.name}
          </h2>
          <p className="text-sm text-slate-300 mt-2 max-w-md">
            Top Speed {selectedCar.topSpeedMph} MPH · {save.stats.racesWon} Wins ·{' '}
            {save.ownedCarIds.length} Cars Owned
          </p>
        </div>

        {/* Primary Play CTA */}
        <button
          onClick={() => onNavigate('race')}
          className="group w-full sm:w-80 flex items-center justify-between px-6 py-4 bg-[#ff6b1a] hover:bg-[#ff7d36] text-white rounded-md shadow-[0_0_28px_rgba(255,107,26,0.38)] transition-all cursor-pointer mb-3"
        >
          <span className="font-display font-extrabold text-lg uppercase tracking-[0.16em]">
            Play
          </span>
          <Play className="w-5 h-5 fill-current transition-transform group-hover:translate-x-1" />
        </button>

        {/* Secondary Menu Grid: Garage, Story Mode, Missions, Settings, Data */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full sm:w-[460px] mt-1">
          <button
            onClick={() => onNavigate('garage')}
            className="flex flex-col items-start gap-2 px-4 py-3.5 bg-[#0c111c]/88 hover:bg-[#131b2b] border border-white/12 hover:border-[#ff6b1a]/60 rounded-md transition-colors cursor-pointer"
          >
            <Car className="w-4 h-4 text-[#ff6b1a]" />
            <span className="font-display font-semibold text-sm uppercase tracking-wider text-white whitespace-nowrap">
              Garage
            </span>
          </button>

          <button
            onClick={() => onNavigate('story')}
            className="flex flex-col items-start gap-2 px-4 py-3.5 bg-[#0c111c]/88 hover:bg-[#131b2b] border border-white/12 hover:border-[#ff6b1a]/60 rounded-md transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#38bdf8]" />
            <span className="font-display font-semibold text-sm uppercase tracking-wider text-white whitespace-nowrap">
              Story Mode
            </span>
          </button>

          <button
            onClick={() => onNavigate('missions')}
            className="flex flex-col items-start gap-2 px-4 py-3.5 bg-[#0c111c]/88 hover:bg-[#131b2b] border border-white/12 hover:border-[#ff6b1a]/60 rounded-md transition-colors cursor-pointer relative"
          >
            <Target className="w-4 h-4 text-[#f59e0b]" />
            <span className="font-display font-semibold text-sm uppercase tracking-wider text-white whitespace-nowrap">
              Missions
            </span>
            {claimableMissionsCount > 0 && (
              <span className="absolute top-2.5 right-2.5 text-[11px] font-mono-num font-bold text-[#f59e0b]">
                {claimableMissionsCount} ready
              </span>
            )}
          </button>

          <button
            onClick={() => onNavigate('settings')}
            className="flex flex-col items-start gap-2 px-4 py-3.5 bg-[#0c111c]/88 hover:bg-[#131b2b] border border-white/12 hover:border-white/35 rounded-md transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4 text-slate-300" />
            <span className="font-display font-semibold text-sm uppercase tracking-wider text-white whitespace-nowrap">
              Settings
            </span>
          </button>

          <button
            onClick={() => onNavigate('data')}
            className="flex flex-col items-start gap-2 px-4 py-3.5 bg-[#0c111c]/88 hover:bg-[#131b2b] border border-white/12 hover:border-white/35 rounded-md transition-colors cursor-pointer col-span-2 sm:col-span-2"
          >
            <Database className="w-4 h-4 text-slate-300" />
            <span className="font-display font-semibold text-sm uppercase tracking-wider text-white whitespace-nowrap">
              Data
            </span>
          </button>
        </div>
      </main>
    </div>
  );
}
