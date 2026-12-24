import { ArrowLeft, CheckCircle2, Coins, Lock, Play } from 'lucide-react';
import { SaveData, StoryChapter } from '../types/game';
import { STORY_CHAPTERS } from '../data/progression';
import { getCarById } from '../data/cars';
import { getTrackById } from '../data/tracks';
import { racingAudio } from '../utils/audio';

interface StoryModeScreenProps {
  save: SaveData;
  onBack: () => void;
  onStartChapter: (chapter: StoryChapter) => void;
}

export function StoryModeScreen({ save, onBack, onStartChapter }: StoryModeScreenProps) {
  const completedCount = save.completedStoryIds.length;

  return (
    <div className="relative w-full h-full bg-[#060911] overflow-y-auto clean-scroll">
      <div className="max-w-5xl mx-auto px-5 md:px-8 py-6 pb-16">
        {/* Top bar */}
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
                Story Mode
              </h1>
              <p className="text-xs text-slate-400">
                {completedCount} of {STORY_CHAPTERS.length} chapters cleared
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

        {/* Chapter List */}
        <div className="mt-6 space-y-4">
          {STORY_CHAPTERS.map((ch, idx) => {
            const completed = save.completedStoryIds.includes(ch.id);
            const prevCompleted = idx === 0 || save.completedStoryIds.includes(STORY_CHAPTERS[idx - 1].id);
            const unlocked = prevCompleted || completed;
            const track = getTrackById(ch.trackId);
            const rivalCar = getCarById(ch.rivalCarId);

            return (
              <div
                key={ch.id}
                className={`flex flex-col md:flex-row md:items-center justify-between gap-5 p-5 rounded-lg border transition-colors ${
                  unlocked
                    ? 'bg-[#0c111c] border-white/12 hover:border-[#ff6b1a]/45'
                    : 'bg-[#080b13] border-white/5 opacity-60'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                    <span className="font-mono-num font-semibold text-[#ff8a42]">
                      Chapter 0{ch.chapterNumber}
                    </span>
                    <span>·</span>
                    <span>{track.name}</span>
                    <span>·</span>
                    <span>{track.laps} Laps</span>
                    <span>·</span>
                    <span>Recommended: {ch.recommendedClass}</span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display font-bold text-xl text-white uppercase tracking-wide">
                      {ch.title}
                    </h2>
                    {completed && (
                      <span className="flex items-center gap-1 text-xs font-medium text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        Cleared
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-slate-300 mt-1.5 max-w-2xl">{ch.description}</p>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-400 mt-3">
                    <span>
                      Rival: <strong className="text-slate-200">{ch.rivalName}</strong> ({rivalCar.name})
                    </span>
                    <span>
                      Goal: <strong className="text-slate-200">Finish Top {ch.requiredPosition}</strong>
                    </span>
                    <span className="text-amber-300 font-mono-num font-semibold">
                      Reward: +{ch.rewardCoins.toLocaleString()} Coins
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  {unlocked ? (
                    <button
                      onClick={() => {
                        racingAudio.playUiClick();
                        onStartChapter(ch);
                      }}
                      className="flex items-center justify-center gap-2 px-6 py-3 bg-[#ff6b1a] hover:bg-[#ff7f3b] text-white font-display font-bold text-xs uppercase tracking-[0.15em] rounded-md transition-colors cursor-pointer whitespace-nowrap w-full md:w-auto"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{completed ? 'Replay' : 'Race Chapter'}</span>
                    </button>
                  ) : (
                    <div className="flex items-center justify-center gap-2 px-5 py-3 bg-white/5 border border-white/10 text-slate-400 text-xs font-semibold rounded-md whitespace-nowrap">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Clear Ch. 0{ch.chapterNumber - 1}</span>
                    </div>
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
