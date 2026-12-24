import { useEffect, useRef } from 'react';
import {
  Play,
  Car,
  BookOpen,
  Target,
  Settings,
  Coins,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SaveData } from '../types/game';
import { racingAudio } from '../utils/audio';

interface IntroScreenProps {
  save: SaveData;
  claimableMissionsCount: number;
  onToggleSfx: () => void;
  onNavigate: (target: 'race' | 'garage' | 'story' | 'missions' | 'settings' | 'data') => void;
}

interface BladeButtonProps {
  label: string;
  icon: React.ReactNode;
  hero?: boolean;
  ringVariant?: 'orange' | 'cyan';
  badge?: string;
  onClick: () => void;
}

function BurningBladeButton({
  label,
  icon,
  hero = false,
  ringVariant = 'orange',
  badge,
  onClick,
}: BladeButtonProps) {
  return (
    <div
      className={`group relative inline-flex transition-transform duration-200 hover:scale-[1.06] ${
        hero ? 'burn-glow-hero' : ''
      }`}
    >
      {/* Animated burning outer light shell clipped to pointed blade shape */}
      <button
        onClick={onClick}
        className={`relative p-[2.5px] overflow-hidden cursor-pointer ${
          hero ? 'blade-shell-hero' : 'blade-shell'
        }`}
      >
        {/* Continuously rotating fiery energy border */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-[120%] ${
            ringVariant === 'orange' ? 'burn-ring-orange' : 'burn-ring-cyan'
          }`}
        />

        {/* Sharp inner obsidian/molten core */}
        <span
          className={`relative z-10 flex items-center justify-center gap-2.5 whitespace-nowrap transition-all ${
            hero
              ? 'blade-inner-hero px-11 py-3.5 text-white font-display font-extrabold italic text-base sm:text-lg uppercase tracking-[0.2em]'
              : 'blade-inner px-7 py-3 text-white font-display font-bold italic text-sm uppercase tracking-[0.16em] group-hover:brightness-125'
          }`}
          style={{
            background: hero
              ? 'linear-gradient(125deg, #c2410c 0%, #ff6b1a 48%, #7c2d12 100%)'
              : 'linear-gradient(135deg, #0b1326 0%, #111c36 55%, #070d1c 100%)',
          }}
        >
          {/* Subtle top specular blade streak */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 opacity-30"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.45) 0%, transparent 100%)',
            }}
          />
          <span className="relative flex items-center gap-2.5">
            {icon}
            <span>{label}</span>
            {badge && (
              <span className="font-mono-num text-[11px] font-bold text-[#facc15]">
                {badge}
              </span>
            )}
          </span>
        </span>
      </button>
    </div>
  );
}

export function IntroScreen({
  save,
  claimableMissionsCount,
  onToggleSfx,
  onNavigate,
}: IntroScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Live drifting fire sparkles over the opening supercar
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const embers = Array.from({ length: 56 }, () => ({
      x: Math.random(),
      y: 0.38 + Math.random() * 0.62,
      r: 1 + Math.random() * 3,
      vx: -0.028 - Math.random() * 0.07,
      vy: -0.025 - Math.random() * 0.075,
      alpha: 0.38 + Math.random() * 0.62,
      orange: Math.random() > 0.2,
    }));

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      for (const e of embers) {
        e.x += e.vx * 0.016;
        e.y += e.vy * 0.016;
        if (e.x < -0.05 || e.y < -0.05) {
          e.x = 0.65 + Math.random() * 0.4;
          e.y = 0.72 + Math.random() * 0.32;
        }
        ctx.beginPath();
        ctx.arc(e.x * w, e.y * h, e.r, 0, Math.PI * 2);
        ctx.fillStyle = e.orange
          ? `rgba(255, 138, 48, ${e.alpha})`
          : `rgba(56, 189, 248, ${e.alpha * 0.78})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const handleSelect = (target: 'race' | 'garage' | 'story' | 'missions' | 'settings' | 'data') => {
    racingAudio.unlock();
    racingAudio.playEngineRevSweep(1.6);
    onNavigate(target);
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#05070c] overflow-hidden flex flex-col justify-between">
      {/* Live opening supercar background image with lighting & smoke */}
      <div className="absolute inset-0 overflow-hidden">
        <img
          src="/assets/aistudio/Screenshot_2026-12-23_103017_c48aedad.png"
          alt="Beyond Limits supercar ignition showcase"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-[1.12] animate-ken-burns"
          style={{ objectPosition: 'center 52%' }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 58% 45%, rgba(5,7,12,0.03) 0%, rgba(5,7,12,0.46) 62%, rgba(5,7,12,0.94) 100%)',
          }}
        />
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#05070c] via-[#05070c]/82 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#05070c] via-[#05070c]/92 to-transparent" />
      </div>

      {/* Sweeping theatrical light beam */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="animate-beam absolute -top-20 bottom-0 w-72"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(255,107,26,0.2) 50%, transparent 100%)',
          }}
        />
      </div>

      {/* Live fire sparkles canvas overlay */}
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />

      {/* Top bar: Slanted Brand + Coins + Sound */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-6 md:px-10 py-5">
        <div className="font-display font-extrabold italic text-xl md:text-2xl tracking-[0.14em] text-white uppercase whitespace-nowrap shrink-0 -skew-x-6">
          Beyond <span className="text-[#ff6b1a]">Limits</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => handleSelect('data')}
            className="blade-shell relative p-[1.5px] overflow-hidden cursor-pointer"
            title="Profile & Data"
          >
            <span aria-hidden="true" className="pointer-events-none absolute -inset-[120%] burn-ring-orange" />
            <span className="blade-inner relative z-10 flex items-center gap-2 px-5 py-1.5 bg-[#091122]">
              <Coins className="w-4 h-4 text-[#facc15]" />
              <span className="font-display font-bold italic text-xs md:text-sm text-white tabular-nums">
                {save.coins.toLocaleString()}
              </span>
            </span>
          </button>

          <button
            onClick={() => {
              racingAudio.unlock();
              onToggleSfx();
            }}
            className="blade-shell relative p-[1.5px] overflow-hidden cursor-pointer"
            aria-label="Toggle Sound"
          >
            <span aria-hidden="true" className="pointer-events-none absolute -inset-[120%] burn-ring-cyan" />
            <span className="blade-inner relative z-10 flex items-center justify-center w-12 h-8 bg-[#091122]">
              {save.settings.sfxEnabled ? (
                <Volume2 className="w-4 h-4 text-[#ff6b1a]" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </span>
          </button>
        </div>
      </header>

      {/* Aggressive Slanted Crest + Pointed Burning Blade Options */}
      <main className="relative z-10 px-6 md:px-10 pb-10 md:pb-12 flex flex-col items-center text-center">
        <div className="relative mb-7 flex flex-col items-center">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-12 h-[3px] -skew-x-12 bg-gradient-to-r from-transparent to-[#ff6b1a]" />
            <span className="font-display font-bold italic text-[11px] sm:text-xs uppercase tracking-[0.34em] text-[#38bdf8]">
              Extreme Night Racing
            </span>
            <span className="w-12 h-[3px] -skew-x-12 bg-gradient-to-l from-transparent to-[#ff6b1a]" />
          </div>

          <h1
            className="font-display font-extrabold italic uppercase animate-title-reveal leading-none select-none"
            style={{
              fontSize: 'clamp(2.9rem, 7.2vw, 6rem)',
              transform: 'skewX(-12deg)',
              textShadow: '0 10px 38px rgba(0,0,0,0.92), 0 0 34px rgba(255,107,26,0.4)',
            }}
          >
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage: 'linear-gradient(180deg, #ffffff 15%, #cbd5e1 62%, #64748b 100%)',
              }}
            >
              Beyond
            </span>{' '}
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage: 'linear-gradient(180deg, #fef08a 8%, #ff6b1a 58%, #9a3412 100%)',
              }}
            >
              Limits
            </span>
          </h1>

          <div className="flex items-center gap-1.5 mt-2 -skew-x-12">
            <div className="w-32 sm:w-48 h-1 bg-gradient-to-r from-transparent via-[#ff6b1a] to-[#facc15]" />
            <div className="w-5 h-1 bg-[#38bdf8]" />
            <div className="w-2.5 h-1 bg-white" />
          </div>
        </div>

        {/* Pointed Burning Blade Menu Options */}
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 max-w-5xl">
          <BurningBladeButton
            hero
            ringVariant="orange"
            label="Play"
            icon={<Play className="w-4 h-4 fill-current" />}
            onClick={() => handleSelect('race')}
          />

          <BurningBladeButton
            ringVariant="orange"
            label="Garage"
            icon={<Car className="w-4 h-4 text-[#ff8a42]" />}
            onClick={() => handleSelect('garage')}
          />

          <BurningBladeButton
            ringVariant="cyan"
            label="Story Mode"
            icon={<BookOpen className="w-4 h-4 text-[#38bdf8]" />}
            onClick={() => handleSelect('story')}
          />

          <BurningBladeButton
            ringVariant="orange"
            label="Missions"
            icon={<Target className="w-4 h-4 text-[#facc15]" />}
            badge={claimableMissionsCount > 0 ? `+${claimableMissionsCount}` : undefined}
            onClick={() => handleSelect('missions')}
          />

          <BurningBladeButton
            ringVariant="cyan"
            label="Settings"
            icon={<Settings className="w-4 h-4 text-slate-300" />}
            onClick={() => handleSelect('settings')}
          />
        </div>
      </main>
    </div>
  );
}
