import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import { GameSettings } from '../types/game';
import { racingAudio } from '../utils/audio';

interface SettingsScreenProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onBack: () => void;
}

export function SettingsScreen({ settings, onUpdate, onBack }: SettingsScreenProps) {
  const patch = (p: Partial<GameSettings>) => {
    const next = { ...settings, ...p };
    onUpdate(next);
    racingAudio.configure(next.masterVolume, next.sfxEnabled);
  };

  return (
    <div className="relative w-full h-full bg-[#060911] overflow-y-auto clean-scroll">
      <div className="max-w-3xl mx-auto px-5 md:px-8 py-6 pb-16">
        <header className="flex items-center gap-4 pb-6 border-b border-white/10">
          <button
            onClick={() => {
              racingAudio.playUiClick();
              onBack();
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white/5 hover:bg-white/10 border border-white/15 rounded-md text-sm text-white cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Menu</span>
          </button>
          <div>
            <h1 className="font-display font-extrabold text-2xl md:text-3xl uppercase tracking-wider text-white">
              Settings
            </h1>
            <p className="text-xs text-slate-400">Audio, graphics, camera, and driving preferences</p>
          </div>
        </header>

        <div className="mt-6 space-y-5">
          {/* Audio */}
          <section className="p-5 bg-[#0c111c] border border-white/12 rounded-lg space-y-5">
            <h2 className="font-display font-bold text-sm uppercase tracking-[0.16em] text-[#ff8a42]">
              Audio
            </h2>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-white">Engine & Game Sound Effects</div>
                <div className="text-xs text-slate-400">Procedural engine revs, drift screech, nitro & collisions</div>
              </div>
              <button
                onClick={() => {
                  const nextVal = !settings.sfxEnabled;
                  patch({ sfxEnabled: nextVal });
                  if (nextVal) racingAudio.playUiClick();
                }}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border cursor-pointer transition-colors ${
                  settings.sfxEnabled
                    ? 'bg-[#ff6b1a] border-[#ff6b1a] text-white'
                    : 'bg-white/5 border-white/15 text-slate-300'
                }`}
              >
                {settings.sfxEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{settings.sfxEnabled ? 'On' : 'Off'}</span>
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-2">
                <span className="text-slate-300 font-medium">Master Volume</span>
                <span className="font-mono-num text-white">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.masterVolume * 100)}
                onChange={(e) => patch({ masterVolume: Number(e.target.value) / 100 })}
                className="w-full accent-[#ff6b1a] cursor-pointer"
              />
            </div>
          </section>

          {/* Gameplay & Display */}
          <section className="p-5 bg-[#0c111c] border border-white/12 rounded-lg space-y-5">
            <h2 className="font-display font-bold text-sm uppercase tracking-[0.16em] text-[#38bdf8]">
              Driving & Visuals
            </h2>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">Speed Units</div>
                <div className="text-xs text-slate-400">Displayed on tachometer and stats</div>
              </div>
              <div className="flex gap-1.5">
                {(['MPH', 'KPH'] as const).map((u) => (
                  <button
                    key={u}
                    onClick={() => patch({ units: u })}
                    className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      settings.units === u ? 'bg-[#ff6b1a] text-white' : 'bg-white/6 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">Graphics Quality</div>
                <div className="text-xs text-slate-400">Controls shadows, pixel ratio, and scenery density</div>
              </div>
              <div className="flex gap-1.5">
                {(['Low', 'Medium', 'High'] as const).map((q) => (
                  <button
                    key={q}
                    onClick={() => patch({ graphicsQuality: q })}
                    className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      settings.graphicsQuality === q
                        ? 'bg-[#ff6b1a] text-white'
                        : 'bg-white/6 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">Camera View</div>
                <div className="text-xs text-slate-400">Default angle during races</div>
              </div>
              <div className="flex gap-1.5">
                {(['Chase', 'Far', 'Hood'] as const).map((cam) => (
                  <button
                    key={cam}
                    onClick={() => patch({ cameraMode: cam })}
                    className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      settings.cameraMode === cam
                        ? 'bg-[#ff6b1a] text-white'
                        : 'bg-white/6 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    {cam}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">Controls Overlay</div>
                <div className="text-xs text-slate-400">On-screen touch buttons for steering, drift & nitro</div>
              </div>
              <div className="flex gap-1.5">
                {(['Auto', 'Touch', 'Keyboard'] as const).map((cs) => (
                  <button
                    key={cs}
                    onClick={() => patch({ controlScheme: cs })}
                    className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      settings.controlScheme === cs
                        ? 'bg-[#ff6b1a] text-white'
                        : 'bg-white/6 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    {cs}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Keybinding Reference */}
          <section className="p-5 bg-[#0c111c] border border-white/12 rounded-lg">
            <h2 className="font-display font-bold text-sm uppercase tracking-[0.16em] text-slate-300 mb-3">
              Desktop Controls
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {[
                ['W / Up', 'Accelerate'],
                ['S / Down', 'Brake / Reverse'],
                ['A / D or Arrows', 'Steer Left / Right'],
                ['Space', 'Drift'],
                ['Shift / N', 'Nitrous Boost'],
                ['Esc', 'Pause Race'],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col gap-0.5 py-2 border-b border-white/5">
                  <span className="font-mono-num font-semibold text-white">{k}</span>
                  <span className="text-slate-400">{v}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
