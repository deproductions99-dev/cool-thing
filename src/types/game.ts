export type ActiveScreen =
  | 'intro'
  | 'menu'
  | 'loading'
  | 'race'
  | 'garage'
  | 'story'
  | 'missions'
  | 'settings'
  | 'data';

export type CarClass = 'Beginner' | 'Sports' | 'Supercar' | 'Hypercar';

export type CarBodyStyle =
  | 'starter_hatch'
  | 'coupe_m4'
  | 'gt_sport'
  | 'lamborghini'
  | 'ferrari'
  | 'mclaren'
  | 'bugatti';

export interface CarSpec {
  id: string;
  name: string;
  brand: string;
  carClass: CarClass;
  style: CarBodyStyle;
  price: number;
  defaultColor: string;
  secondaryColor: string;
  caliperColor: string;
  // Display stats (0-100)
  speedRating: number;
  accelRating: number;
  handlingRating: number;
  brakingRating: number;
  // Real physics parameters
  topSpeedMph: number; // max natural top speed in MPH (without nitro)
  nitroBonusMph: number; // extra MPH on nitro
  acceleration: number; // m/s^2 equivalent in game units
  braking: number;
  handling: number; // turn rate factor
  driftFactor: number; // lateral grip reduction while drifting
  nitroCapacity: number; // seconds of boost
  description: string;
  modelUrl?: string;
  modelRotationY?: number;
  modelTargetLength?: number;
  modelBadge?: string;
}

export type ModelLoadStatus = 'idle' | 'loading' | 'loaded' | 'error';

export interface ModelLoadState {
  status: ModelLoadStatus;
  progress: number;
  message?: string;
  carId?: string;
}

export interface TrackSpec {
  id: string;
  name: string;
  location: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  laps: number;
  roadWidth: number;
  lengthLabel: string;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  accentLight: string;
  secondaryLight: string;
  rewardMultiplier: number;
  controlPoints: Array<[number, number, number]>;
}

export interface StoryChapter {
  id: string;
  chapterNumber: number;
  title: string;
  subtitle: string;
  rivalName: string;
  rivalCarId: string;
  trackId: string;
  requiredPosition: number; // 1 = win, 2 = top 2, etc.
  recommendedClass: CarClass;
  rewardCoins: number;
  description: string;
  aiSpeedScale: number;
}

export type MissionMetric =
  | 'races_completed'
  | 'races_won'
  | 'total_drift_m'
  | 'best_single_drift_m'
  | 'nitro_seconds'
  | 'top_speed_mph'
  | 'cars_owned'
  | 'clean_finishes';

export interface MissionDef {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  unit: string;
  rewardCoins: number;
  difficulty: 'Starter' | 'Pro' | 'Elite';
}

export interface RaceHistoryEntry {
  id: string;
  timestamp: number;
  mode: 'Quick Race' | 'Story Mode';
  chapterId?: string;
  trackId: string;
  trackName: string;
  carId: string;
  carName: string;
  position: number;
  totalRacers: number;
  finishTimeSec: number;
  bestDriftM: number;
  totalDriftM: number;
  topSpeedMph: number;
  coinsEarned: number;
}

export interface GameSettings {
  masterVolume: number; // 0..1
  sfxEnabled: boolean;
  units: 'MPH' | 'KPH';
  graphicsQuality: 'Low' | 'Medium' | 'High';
  cameraMode: 'Chase' | 'Far' | 'Hood';
  controlScheme: 'Auto' | 'Touch' | 'Keyboard';
}

export interface SaveData {
  driverName: string;
  coins: number;
  totalCoinsEarned: number;
  xp: number;
  ownedCarIds: string[];
  selectedCarId: string;
  carColors: Record<string, string>;
  completedStoryIds: string[];
  claimedRewardIds: string[]; // prevents duplicate race / mission / story rewards
  claimedMissionIds: string[];
  stats: {
    racesCompleted: number;
    racesWon: number;
    cleanFinishes: number;
    totalDriftM: number;
    bestSingleDriftM: number;
    nitroSeconds: number;
    topSpeedMph: number;
  };
  history: RaceHistoryEntry[];
  settings: GameSettings;
}

export interface RaceTelemetry {
  speedMph: number;
  rpm: number; // 0..10000
  gear: number; // -1 = R, 0 = N, 1..7
  nitro: number; // 0..1
  isNitroActive: boolean;
  isDrifting: boolean;
  currentDriftM: number;
  lastDriftCallout: { label: string; distanceM: number; seq: number } | null;
  progressPct: number; // 0..100
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  elapsedSec: number;
  countdown: number; // 3, 2, 1, 0 (GO), -1 (active)
  finished: boolean;
  wrongWay: boolean;
  collisionFlash: number; // 0..1
  playerWorldX: number;
  playerWorldZ: number;
  playerHeading: number;
  playerU: number;
  carLife: number; // 0..100
  aiWorldDots: Array<{ x: number; z: number; isLeader: boolean }>;
}

export interface PendingRaceConfig {
  raceRunId: string;
  mode: 'Quick Race' | 'Story Mode';
  trackId: string;
  chapterId?: string;
  aiSpeedScale?: number;
  rivalCarId?: string;
  rivalName?: string;
}
