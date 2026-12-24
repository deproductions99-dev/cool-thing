import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActiveScreen,
  GameSettings,
  MissionDef,
  PendingRaceConfig,
  SaveData,
  StoryChapter,
} from './types/game';
import { getCarById } from './data/cars';
import { getTrackById, TRACK_CATALOG } from './data/tracks';
import { MISSIONS_CATALOG } from './data/progression';
import { createInitialSave, loadSaveData, persistSaveData } from './utils/storage';
import { racingAudio } from './utils/audio';
import { IntroScreen } from './components/IntroScreen';
import { LOADING_THEMES, LoadingScreen, LoadingTarget } from './components/LoadingScreen';
import { GarageScreen } from './components/GarageScreen';
import { StoryModeScreen } from './components/StoryModeScreen';
import { getMissionProgressValue, MissionsScreen } from './components/MissionsScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { DataScreen } from './components/DataScreen';
import { RaceScreen } from './components/RaceScreen';
import { RaceFinishSummary } from './three/RacingEngine';

function makeRaceRunId(): string {
  return `race_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<ActiveScreen>('intro');
  const [loadingTarget, setLoadingTarget] = useState<LoadingTarget>('race');

  // Preload all 5+ loading screen artworks immediately so transitions never show a blank/black frame
  useEffect(() => {
    Object.values(LOADING_THEMES).forEach((t) => {
      const img = new Image();
      img.src = t.image;
    });
  }, []);
  const [raceConfig, setRaceConfig] = useState<PendingRaceConfig>(() => ({
    raceRunId: makeRaceRunId(),
    mode: 'Quick Race',
    trackId: TRACK_CATALOG[0].id,
    aiSpeedScale: 0.88,
  }));

  // Sync audio & persistence
  useEffect(() => {
    persistSaveData(save);
    racingAudio.configure(save.settings.masterVolume, save.settings.sfxEnabled);
  }, [save]);

  // Every main menu option transitions through the 15-second loading screen as requested
  const openWithLoading = useCallback(
    (target: Exclude<ActiveScreen, 'intro' | 'loading' | 'menu'>, nextRace?: PendingRaceConfig) => {
      racingAudio.unlock();
      racingAudio.playUiClick();
      if (nextRace) setRaceConfig(nextRace);
      setLoadingTarget(target);
      setScreen('loading');
    },
    []
  );

  const handleMenuNavigate = useCallback(
    (target: 'race' | 'garage' | 'story' | 'missions' | 'settings' | 'data') => {
      if (target === 'race') {
        const trackIdx = save.stats.racesCompleted % TRACK_CATALOG.length;
        openWithLoading('race', {
          raceRunId: makeRaceRunId(),
          mode: 'Quick Race',
          trackId: TRACK_CATALOG[trackIdx].id,
          aiSpeedScale: 0.86,
        });
      } else {
        openWithLoading(target);
      }
    },
    [openWithLoading, save.stats.racesCompleted]
  );

  const handleStartChapter = useCallback(
    (ch: StoryChapter) => {
      openWithLoading('race', {
        raceRunId: makeRaceRunId(),
        mode: 'Story Mode',
        trackId: ch.trackId,
        chapterId: ch.id,
        aiSpeedScale: ch.aiSpeedScale,
        rivalCarId: ch.rivalCarId,
        rivalName: ch.rivalName,
      });
    },
    [openWithLoading]
  );

  const handleRestartRace = useCallback(() => {
    openWithLoading('race', {
      ...raceConfig,
      raceRunId: makeRaceRunId(),
    });
  }, [openWithLoading, raceConfig]);

  const handleBuyCar = useCallback((carId: string): boolean => {
    const car = getCarById(carId);
    let bought = false;
    setSave((prev) => {
      if (prev.ownedCarIds.includes(car.id)) return prev;
      if (prev.coins < car.price) return prev;
      bought = true;
      return {
        ...prev,
        coins: Math.max(0, prev.coins - car.price),
        ownedCarIds: [...prev.ownedCarIds, car.id],
        selectedCarId: car.id,
      };
    });
    return bought;
  }, []);

  const handleSelectCar = useCallback((carId: string) => {
    setSave((prev) => {
      if (!prev.ownedCarIds.includes(carId)) return prev;
      return { ...prev, selectedCarId: carId };
    });
  }, []);

  const handleSetCarColor = useCallback((carId: string, hex: string) => {
    setSave((prev) => {
      const nextColors = { ...prev.carColors };
      if (!hex) {
        delete nextColors[carId];
      } else {
        nextColors[carId] = hex;
      }
      return { ...prev, carColors: nextColors };
    });
  }, []);

  const handleRaceFinished = useCallback(
    (summary: RaceFinishSummary, coinsEarned: number, chapterCleared: boolean) => {
      const safeCoins = Math.max(0, Math.round(coinsEarned));
      const track = getTrackById(raceConfig.trackId);
      const car = getCarById(save.selectedCarId);

      setSave((prev) => {
        if (prev.claimedRewardIds.includes(raceConfig.raceRunId)) {
          return prev; // strictly prevent duplicate rewards
        }
        const newCompletedStories =
          raceConfig.chapterId && chapterCleared && !prev.completedStoryIds.includes(raceConfig.chapterId)
            ? [...prev.completedStoryIds, raceConfig.chapterId]
            : prev.completedStoryIds;

        const xpGain = summary.position === 1 ? 260 : summary.position === 2 ? 190 : 140;

        return {
          ...prev,
          coins: prev.coins + safeCoins,
          totalCoinsEarned: prev.totalCoinsEarned + safeCoins,
          xp: prev.xp + xpGain,
          completedStoryIds: newCompletedStories,
          claimedRewardIds: [...prev.claimedRewardIds, raceConfig.raceRunId].slice(-200),
          stats: {
            racesCompleted: prev.stats.racesCompleted + 1,
            racesWon: prev.stats.racesWon + (summary.position === 1 ? 1 : 0),
            cleanFinishes: prev.stats.cleanFinishes + (summary.collisions === 0 ? 1 : 0),
            totalDriftM: prev.stats.totalDriftM + summary.totalDriftM,
            bestSingleDriftM: Math.max(prev.stats.bestSingleDriftM, summary.bestDriftM),
            nitroSeconds: prev.stats.nitroSeconds + summary.nitroUsedSec,
            topSpeedMph: Math.max(prev.stats.topSpeedMph, summary.topSpeedMph),
          },
          history: [
            {
              id: raceConfig.raceRunId,
              timestamp: Date.now(),
              mode: raceConfig.mode,
              chapterId: raceConfig.chapterId,
              trackId: track.id,
              trackName: track.name,
              carId: car.id,
              carName: car.name,
              position: summary.position,
              totalRacers: summary.totalRacers,
              finishTimeSec: summary.finishTimeSec,
              bestDriftM: summary.bestDriftM,
              totalDriftM: summary.totalDriftM,
              topSpeedMph: summary.topSpeedMph,
              coinsEarned: safeCoins,
            },
            ...prev.history,
          ].slice(0, 30),
        };
      });
    },
    [raceConfig, save.selectedCarId]
  );

  const handleClaimMission = useCallback((mission: MissionDef) => {
    setSave((prev) => {
      if (prev.claimedMissionIds.includes(mission.id)) return prev;
      const val = getMissionProgressValue(prev, mission);
      if (val < mission.target) return prev;
      const safeReward = Math.max(0, Math.round(mission.rewardCoins));
      return {
        ...prev,
        coins: prev.coins + safeReward,
        totalCoinsEarned: prev.totalCoinsEarned + safeReward,
        xp: prev.xp + 120,
        claimedMissionIds: [...prev.claimedMissionIds, mission.id],
      };
    });
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSave((prev) => ({ ...prev, settings: next }));
  }, []);

  const handleToggleIntroSfx = useCallback(() => {
    setSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, sfxEnabled: !prev.settings.sfxEnabled },
    }));
  }, []);

  const handleRenameDriver = useCallback((name: string) => {
    setSave((prev) => ({ ...prev, driverName: name }));
  }, []);

  const handleImportSave = useCallback((data: SaveData) => {
    setSave(data);
  }, []);

  const handleResetSave = useCallback(() => {
    setSave(createInitialSave());
  }, []);

  const claimableMissionsCount = useMemo(() => {
    return MISSIONS_CATALOG.filter(
      (m) => !save.claimedMissionIds.includes(m.id) && getMissionProgressValue(save, m) >= m.target
    ).length;
  }, [save]);

  return (
    <div className="w-screen h-screen bg-[#06080d] text-white overflow-hidden">
      {(screen === 'intro' || screen === 'menu') && (
        <IntroScreen
          save={save}
          claimableMissionsCount={claimableMissionsCount}
          onToggleSfx={handleToggleIntroSfx}
          onNavigate={handleMenuNavigate}
        />
      )}

      {screen === 'loading' && (
        <LoadingScreen
          target={loadingTarget}
          durationMs={15000}
          onComplete={() => setScreen(loadingTarget)}
        />
      )}

      {screen === 'garage' && (
        <GarageScreen
          save={save}
          onBack={() => setScreen('menu')}
          onSelectCar={handleSelectCar}
          onBuyCar={handleBuyCar}
          onSetCarColor={handleSetCarColor}
          onPlayNow={() => handleMenuNavigate('race')}
        />
      )}

      {screen === 'story' && (
        <StoryModeScreen
          save={save}
          onBack={() => setScreen('menu')}
          onStartChapter={handleStartChapter}
        />
      )}

      {screen === 'missions' && (
        <MissionsScreen
          save={save}
          onBack={() => setScreen('menu')}
          onClaimMission={handleClaimMission}
          onGoRace={() => handleMenuNavigate('race')}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          settings={save.settings}
          onUpdate={handleUpdateSettings}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'data' && (
        <DataScreen
          save={save}
          onBack={() => setScreen('menu')}
          onRenameDriver={handleRenameDriver}
          onImportSave={handleImportSave}
          onResetSave={handleResetSave}
        />
      )}

      {screen === 'race' && (
        <RaceScreen
          save={save}
          raceConfig={raceConfig}
          onExitMenu={() => setScreen('menu')}
          onRestart={handleRestartRace}
          onRaceFinished={handleRaceFinished}
        />
      )}
    </div>
  );
}
