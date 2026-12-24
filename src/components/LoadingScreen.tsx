import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ActiveScreen } from '../types/game';
import { racingAudio } from '../utils/audio';

export type LoadingTarget = Exclude<ActiveScreen, 'intro' | 'loading' | 'menu'>;

interface LoadingTheme {
  image: string;
  title: string;
  subtitle: string;
  accentHex: string;
  gradient: string;
  glowRgba: string;
  objectPosition: string;
}

export const LOADING_THEMES: Record<LoadingTarget, LoadingTheme> = {
  race: {
    image: '/assets/aistudio/Screenshot_2026-12-23_131749_c5f64071.png',
    title: 'Play',
    subtitle: 'Igniting the Night Circuit',
    accentHex: '#ff8a2b',
    gradient: 'linear-gradient(90deg, #ea580c 0%, #ff8a2b 55%, #facc15 100%)',
    glowRgba: 'rgba(255, 138, 43, 0.55)',
    objectPosition: 'center 48%',
  },
  garage: {
    image: '/assets/aistudio/Screenshot_2026-12-23_131808_0c54348f.png',
    title: 'Garage',
    subtitle: 'Entering Hypercar Showroom',
    accentHex: '#38bdf8',
    gradient: 'linear-gradient(90deg, #1d4ed8 0%, #3b82f6 52%, #38bdf8 100%)',
    glowRgba: 'rgba(56, 189, 248, 0.55)',
    objectPosition: 'center 46%',
  },
  settings: {
    image: '/assets/aistudio/Screenshot_2026-12-23_131825_b88cf8a0.png',
    title: 'Settings',
    subtitle: 'Tuning Controls & Performance',
    accentHex: '#c084fc',
    gradient: 'linear-gradient(90deg, #7e22ce 0%, #a855f7 55%, #f472b6 100%)',
    glowRgba: 'rgba(168, 85, 247, 0.58)',
    objectPosition: 'center 42%',
  },
  story: {
    image: '/assets/aistudio/Screenshot_2026-12-23_131846_82f84570.png',
    title: 'Story Mode',
    subtitle: 'Loading Career Chapters',
    accentHex: '#f87171',
    gradient: 'linear-gradient(90deg, #dc2626 0%, #ef4444 50%, #f59e0b 100%)',
    glowRgba: 'rgba(239, 68, 68, 0.55)',
    objectPosition: 'center 45%',
  },
  missions: {
    image: '/assets/aistudio/Screenshot_2026-12-23_131907_54b50713.png',
    title: 'Missions',
    subtitle: 'Deploying High-Speed Pursuit',
    accentHex: '#facc15',
    gradient: 'linear-gradient(90deg, #f59e0b 0%, #facc15 52%, #38bdf8 100%)',
    glowRgba: 'rgba(250, 204, 21, 0.52)',
    objectPosition: 'center 44%',
  },
  data: {
    image: '/assets/aistudio/Screenshot_2026-12-23_111200_cddd41a5.png',
    title: 'Data & Profile',
    subtitle: 'Syncing Driver Telemetry',
    accentHex: '#ff6b1a',
    gradient: 'linear-gradient(90deg, #ff6b1a 0%, #ff8f47 55%, #38bdf8 100%)',
    glowRgba: 'rgba(255, 107, 26, 0.55)',
    objectPosition: 'center center',
  },
};

interface LoadingScreenProps {
  target: LoadingTarget;
  durationMs?: number; // Strictly 15,000ms
  onComplete: () => void;
}

export function LoadingScreen({
  target,
  durationMs = 15000,
  onComplete,
}: LoadingScreenProps) {
  const theme = LOADING_THEMES[target] ?? LOADING_THEMES.race;
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Smooth fade-in on mount
  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    setProgress(0);
    setFadingOut(false);
    setImageReady(false);
    completedRef.current = false;

    const start = performance.now();
    racingAudio.playEngineRevSweep(2.3);

    const interval = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);

      if (elapsed >= durationMs - 380 && !fadingOut) {
        setFadingOut(true);
      }

      if (elapsed >= durationMs && !completedRef.current) {
        completedRef.current = true;
        window.clearInterval(interval);
        onCompleteRef.current();
      }
    }, 60);

    return () => {
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, durationMs]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#05070d] overflow-hidden flex flex-col justify-between transition-opacity duration-500 ${
        visible && !fadingOut ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Full-screen themed background image for the selected option */}
      <div className="absolute inset-0 overflow-hidden bg-[#070b14]">
        <img
          src={theme.image}
          alt={`${theme.title} loading screen`}
          referrerPolicy="no-referrer"
          onLoad={() => setImageReady(true)}
          onError={() => setImageReady(true)}
          className={`w-full h-full object-cover scale-[1.13] animate-ken-burns transition-opacity duration-500 ${
            imageReady ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ objectPosition: theme.objectPosition }}
        />

        {/* Measured cinematic edge scrims keeping the hero car vivid & framing edges cleanly */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(5,7,13,0.72) 0%, rgba(5,7,13,0.10) 26%, rgba(5,7,13,0.14) 58%, rgba(5,7,13,0.88) 84%, rgba(5,7,13,0.99) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at 50% 42%, transparent 45%, rgba(5,7,13,0.72) 100%)',
          }}
        />
        {/* Clean corner masks over source screenshot UI badges */}
        <div
          className="absolute top-0 right-0 w-36 h-24 pointer-events-none"
          style={{
            background: 'radial-gradient(ellipse at top right, rgba(5,7,13,0.96) 28%, transparent 80%)',
          }}
        />
        <div
          className="absolute bottom-0 left-0 w-48 h-24 pointer-events-none"
          style={{
            background: 'radial-gradient(ellipse at bottom left, rgba(5,7,13,0.98) 32%, transparent 82%)',
          }}
        />
      </div>

      {/* Top-Left Brand Crest */}
      <header className="relative z-10 flex items-center justify-between px-6 md:px-10 pt-6">
        <div className="font-display font-extrabold italic text-xl md:text-2xl tracking-[0.14em] text-white uppercase -skew-x-6 select-none">
          Beyond <span style={{ color: theme.accentHex }}>Limits</span>
        </div>

        <div className="flex items-center gap-2 font-mono-num text-xs uppercase tracking-[0.22em] text-slate-300">
          <span>Loading</span>
        </div>
      </header>

      {/* Bottom: Matching Option Title + Animated Loading Spinner + Progress Bar */}
      <footer className="relative z-10 w-full max-w-3xl mx-auto px-6 pb-9 md:pb-12">
        <div className="flex items-end justify-between gap-4 mb-3.5">
          <div className="flex items-center gap-3.5">
            <div
              className="w-11 h-11 flex items-center justify-center rounded-full border border-white/25 bg-[#060b16]/82 shrink-0"
              style={{ boxShadow: `0 0 22px ${theme.glowRgba}` }}
            >
              <Loader2
                className="w-6 h-6 animate-spin"
                style={{ color: theme.accentHex }}
              />
            </div>

            <div>
              <h2
                className="font-display font-extrabold italic text-3xl sm:text-4xl text-white uppercase tracking-[0.12em] leading-none"
                style={{
                  transform: 'skewX(-10deg)',
                  textShadow: `0 4px 24px rgba(0,0,0,0.9), 0 0 24px ${theme.glowRgba}`,
                }}
              >
                {theme.title}
              </h2>
              <p className="text-xs sm:text-sm uppercase tracking-[0.2em] text-slate-200/90 mt-1">
                {theme.subtitle}
              </p>
            </div>
          </div>

          <span
            className="font-display font-extrabold italic text-3xl sm:text-4xl text-white tabular-nums leading-none shrink-0"
            style={{ textShadow: '0 4px 18px rgba(0,0,0,0.9)' }}
          >
            {Math.floor(progress)}
            <span className="text-lg ml-0.5" style={{ color: theme.accentHex }}>
              %
            </span>
          </span>
        </div>

        {/* Slanted chamfered progress track */}
        <div className="relative h-2.5 w-full bg-white/15 overflow-hidden -skew-x-12 border border-white/15">
          <div
            className="h-full transition-[width] duration-75 relative overflow-hidden"
            style={{
              width: `${progress}%`,
              background: theme.gradient,
              boxShadow: `0 0 18px ${theme.glowRgba}`,
            }}
          >
            <div
              className="absolute inset-0 animate-shimmer"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.6) 50%, transparent 100%)',
              }}
            />
          </div>
        </div>
      </footer>
    </div>
  );
}
