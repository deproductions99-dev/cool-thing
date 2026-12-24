import { SaveData, GameSettings } from '../types/game';
import { CAR_CATALOG } from '../data/cars';

const STORAGE_KEY = 'beyond_limits_save_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.65,
  sfxEnabled: true,
  units: 'MPH',
  graphicsQuality: 'High',
  cameraMode: 'Chase',
  controlScheme: 'Auto',
};

export function createInitialSave(): SaveData {
  const freeCarIds = CAR_CATALOG.filter((c) => c.price === 0).map((c) => c.id);
  return {
    driverName: 'Driver 01',
    coins: 2200, // Enough to test garage purchasing right away (Strada Coupe S is 1,200)
    totalCoinsEarned: 2200,
    xp: 0,
    ownedCarIds: freeCarIds,
    selectedCarId: CAR_CATALOG[0].id,
    carColors: {},
    completedStoryIds: [],
    claimedRewardIds: [],
    claimedMissionIds: [],
    stats: {
      racesCompleted: 0,
      racesWon: 0,
      cleanFinishes: 0,
      totalDriftM: 0,
      bestSingleDriftM: 0,
      nitroSeconds: 0,
      topSpeedMph: 0,
    },
    history: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

function sanitizeSave(raw: unknown): SaveData {
  const base = createInitialSave();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<SaveData>;

  const validCarIds = new Set(CAR_CATALOG.map((c) => c.id));
  const owned = Array.isArray(obj.ownedCarIds)
    ? Array.from(new Set(obj.ownedCarIds.filter((id): id is string => typeof id === 'string' && validCarIds.has(id))))
    : base.ownedCarIds;
  CAR_CATALOG.filter((c) => c.price === 0).forEach((freeCar) => {
    if (!owned.includes(freeCar.id)) owned.push(freeCar.id);
  });

  const migratedSelectedId =
    obj.selectedCarId === 'lamborghini_centenario_lp770'
      ? 'lamborghini_aventador_svj_sdc'
      : obj.selectedCarId;
  const selected =
    typeof migratedSelectedId === 'string' && owned.includes(migratedSelectedId)
      ? migratedSelectedId
      : owned[0];

  const coins =
    typeof obj.coins === 'number' && Number.isFinite(obj.coins)
      ? Math.max(0, Math.floor(obj.coins))
      : base.coins;

  const settings: GameSettings = {
    masterVolume:
      typeof obj.settings?.masterVolume === 'number'
        ? Math.min(1, Math.max(0, obj.settings.masterVolume))
        : DEFAULT_SETTINGS.masterVolume,
    sfxEnabled: typeof obj.settings?.sfxEnabled === 'boolean' ? obj.settings.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
    units: obj.settings?.units === 'KPH' ? 'KPH' : 'MPH',
    graphicsQuality:
      obj.settings?.graphicsQuality === 'Low' || obj.settings?.graphicsQuality === 'Medium'
        ? obj.settings.graphicsQuality
        : 'High',
    cameraMode:
      obj.settings?.cameraMode === 'Far' || obj.settings?.cameraMode === 'Hood'
        ? obj.settings.cameraMode
        : 'Chase',
    controlScheme:
      obj.settings?.controlScheme === 'Touch' || obj.settings?.controlScheme === 'Keyboard'
        ? obj.settings.controlScheme
        : 'Auto',
  };

  return {
    driverName: typeof obj.driverName === 'string' && obj.driverName.trim() ? obj.driverName.trim().slice(0, 24) : base.driverName,
    coins,
    totalCoinsEarned:
      typeof obj.totalCoinsEarned === 'number' && Number.isFinite(obj.totalCoinsEarned)
        ? Math.max(coins, Math.floor(obj.totalCoinsEarned))
        : base.totalCoinsEarned,
    xp: typeof obj.xp === 'number' && Number.isFinite(obj.xp) ? Math.max(0, Math.floor(obj.xp)) : 0,
    ownedCarIds: owned,
    selectedCarId: selected,
    carColors: obj.carColors && typeof obj.carColors === 'object' ? obj.carColors : {},
    completedStoryIds: Array.isArray(obj.completedStoryIds) ? obj.completedStoryIds : [],
    claimedRewardIds: Array.isArray(obj.claimedRewardIds) ? obj.claimedRewardIds.slice(-200) : [],
    claimedMissionIds: Array.isArray(obj.claimedMissionIds) ? obj.claimedMissionIds : [],
    stats: {
      racesCompleted: Math.max(0, Number(obj.stats?.racesCompleted) || 0),
      racesWon: Math.max(0, Number(obj.stats?.racesWon) || 0),
      cleanFinishes: Math.max(0, Number(obj.stats?.cleanFinishes) || 0),
      totalDriftM: Math.max(0, Number(obj.stats?.totalDriftM) || 0),
      bestSingleDriftM: Math.max(0, Number(obj.stats?.bestSingleDriftM) || 0),
      nitroSeconds: Math.max(0, Number(obj.stats?.nitroSeconds) || 0),
      topSpeedMph: Math.max(0, Number(obj.stats?.topSpeedMph) || 0),
    },
    history: Array.isArray(obj.history) ? obj.history.slice(0, 30) : [],
    settings,
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSave();
    return sanitizeSave(JSON.parse(raw));
  } catch {
    return createInitialSave();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function exportSaveJson(data: SaveData): string {
  return JSON.stringify(data, null, 2);
}

export function parseImportedSave(jsonText: string): SaveData | null {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') return null;
    return sanitizeSave(parsed);
  } catch {
    return null;
  }
}

export function getDriverLevel(xp: number): { level: number; currentXp: number; nextLevelXp: number; pct: number } {
  const perLevel = 500;
  const level = Math.floor(xp / perLevel) + 1;
  const currentXp = xp % perLevel;
  return {
    level,
    currentXp,
    nextLevelXp: perLevel,
    pct: Math.min(100, Math.round((currentXp / perLevel) * 100)),
  };
}
