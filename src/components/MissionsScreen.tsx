import { ArrowLeft, CheckCircle2, Coins, Play } from 'lucide-react';
import { MissionDef, SaveData } from '../types/game';
import { MISSIONS_CATALOG } from '../data/progression';
import { racingAudio } from '../utils/audio';

interface MissionsScreenProps {
  save: SaveData;
  onBack: () => void;
  onClaimMission: (mission: MissionDef) => void;
  onGoRace: () => void;
}

export function getMissionProgressValue(save: SaveData, mission: MissionDef): number {
  switch (mission.metric) {
    case 'races_completed':
      return save.stats.racesCompleted;
    case 'races_won':
      return save.stats.racesWon;
    case 'clean_finishes':
      return save.stats.cleanFinishes;
    case 'total_drift_m':
      return Math.round(save.stats.totalDriftM);
    case 'best_single_drift_m':
      return Math.round(save.stats.bestSingleDriftM);
    case 'nitro_seconds':
      return Math.floor(save.stats.nitroSeconds);
    case 'top_speed_mph':
      return Math.round(save.stats.topSpeedMph);
    case 'cars_owned':
      return save.ownedCarIds.length;
    default:
      return 0;
  }
}

export function MissionsScreen({ save, onBack, onClaimMission, onGoRace }: MissionsScreenProps) {
  const claimedCount = save.claimedMissionIds.length;

  return (
    <div className="relative w-full h-full bg-[#060911] overflow-y-auto clean-scroll">
      <div className="max-w-5xl mx-auto px-5 md:px-8 py-6 pb-16">
        <header className="flex items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div className="flex items-center gap-4">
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
                Missions
              </h1>
              <p className="text-xs text-slate-400">
                {claimedCount} of {MISSIONS_CATALOG.length} completed and claimed
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-2 bg-white/5 border border-white/15 rounded-md">
            <Coins className="w-4 h-4 text-[#f59e0b]" />
            <span className="font-mono-num font-bold text-sm text-white tabular-nums">
              {save.coins.toLocaleString()}
            </span>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
          {MISSIONS_CATALOG.map((m) => {
            const val = getMissionProgressValue(save, m);
            const pct = Math.min(100, Math.round((val / m.target) * 100));
            const done = val >= m.target;
            const claimed = save.claimedMissionIds.includes(m.id);

            return (
              <div
                key={m.id}
                className="flex flex-col justify-between p-5 bg-[#0c111c] border border-white/12 rounded-lg"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span>{m.difficulty}</span>
                    <span className="font-mono-num font-semibold text-amber-300">
                      +{m.rewardCoins.toLocaleString()} Coins
                    </span>
                  </div>
                  <h2 className="font-display font-bold text-lg text-white uppercase tracking-wide">
                    {m.title}
                  </h2>
                  <p className="text-sm text-slate-300 mt-1">{m.description}</p>

                  <div className="mt-4">
                    <div className="flex justify-between text-xs mb-1.5 font-mono-num">
                      <span className="text-slate-400">Progress</span>
                      <span className="text-white tabular-nums">
                        {Math.min(val, m.target)} / {m.target} {m.unit}
                      </span>
                    </div>
                    <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          claimed || done ? 'bg-emerald-400' : 'bg-[#38bdf8]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex justify-end">
                  {claimed ? (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      Claimed
                    </span>
                  ) : done ? (
                    <button
                      onClick={() => {
                        racingAudio.playPurchase();
                        onClaimMission(m);
                      }}
                      className="flex items-center gap-2 px-5 py-2.5 bg-[#f59e0b] hover:bg-[#fbbf24] text-[#060911] font-display font-bold text-xs uppercase tracking-wider rounded-md cursor-pointer transition-colors"
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>Claim Reward</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        racingAudio.playUiClick();
                        onGoRace();
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-semibold text-white rounded-md cursor-pointer transition-colors"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Race</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
