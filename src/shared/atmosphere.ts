import type { StageId } from './types.ts';

export type TimeOfDayId = 'dawn' | 'day' | 'dusk' | 'night';

export type WeatherId = 'clear' | 'rain' | 'storm' | 'ember_ash' | 'starfall';

export interface TimeOfDayDefinition {
  id: TimeOfDayId;
  name: string;
  shortLabel: string;
  accentHex: string;
}

export interface WeatherDefinition {
  id: WeatherId;
  name: string;
  shortLabel: string;
  accentHex: string;
}

export interface StageAtmosphereState {
  timeOfDay: TimeOfDayId;
  weather: WeatherId;
  /** Seconds remaining until the next weather or day-night shift */
  nextShiftInSec: number;
  /** Timestamp of the latest weather or lighting transition */
  lastTransitionAt: number;
  /** Short announcement text of the most recent transition */
  lastTransitionText?: string;
}

export const TIME_PHASE_DURATION_MS = 45_000;
export const WEATHER_PHASE_DURATION_MS = 35_000;

export const TIME_OF_DAY_DEFS: Record<TimeOfDayId, TimeOfDayDefinition> = {
  dawn: {
    id: 'dawn',
    name: '晨曦微光',
    shortLabel: '晨曦',
    accentHex: '#fdba74',
  },
  day: {
    id: 'day',
    name: '白晝盛陽',
    shortLabel: '白晝',
    accentHex: '#fde047',
  },
  dusk: {
    id: 'dusk',
    name: '暮光殘霞',
    shortLabel: '黃昏',
    accentHex: '#fb923c',
  },
  night: {
    id: 'night',
    name: '星夜極光',
    shortLabel: '星夜',
    accentHex: '#93c5fd',
  },
};

export const WEATHER_DEFS: Record<WeatherId, WeatherDefinition> = {
  clear: {
    id: 'clear',
    name: '晴朗微風',
    shortLabel: '晴風',
    accentHex: '#fef08a',
  },
  rain: {
    id: 'rain',
    name: '靈雨潤澤',
    shortLabel: '靈雨',
    accentHex: '#38bdf8',
  },
  storm: {
    id: 'storm',
    name: '雷霆風暴',
    shortLabel: '雷暴',
    accentHex: '#c084fc',
  },
  ember_ash: {
    id: 'ember_ash',
    name: '熾焰燼雪',
    shortLabel: '焰燼',
    accentHex: '#fb7185',
  },
  starfall: {
    id: 'starfall',
    name: '星穹流星',
    shortLabel: '流星',
    accentHex: '#67e8f9',
  },
};

const STAGE_TIME_SEQUENCE: Record<StageId, TimeOfDayId[]> = {
  ancient_forest: ['dawn', 'day', 'dusk', 'night'],
  ember_ruins: ['dusk', 'night', 'dawn', 'day'],
  astral_sanctum: ['night', 'dawn', 'day', 'dusk'],
  babel_abyss: ['night', 'dusk', 'night', 'dawn'],
};

const STAGE_WEATHER_SEQUENCE: Record<StageId, WeatherId[]> = {
  ancient_forest: ['clear', 'rain', 'storm', 'clear', 'rain'],
  ember_ruins: ['ember_ash', 'clear', 'storm', 'ember_ash', 'storm'],
  astral_sanctum: ['starfall', 'clear', 'storm', 'starfall', 'rain'],
  babel_abyss: ['ember_ash', 'storm', 'starfall', 'storm', 'ember_ash'],
};

const STAGE_PHASE2_WEATHER: Record<StageId, WeatherId> = {
  ancient_forest: 'storm',
  ember_ruins: 'ember_ash',
  astral_sanctum: 'starfall',
  babel_abyss: 'storm',
};

export function createInitialAtmosphere(stageId: StageId): StageAtmosphereState {
  const timeOfDay = STAGE_TIME_SEQUENCE[stageId][0];
  const weather = STAGE_WEATHER_SEQUENCE[stageId][0];
  return {
    timeOfDay,
    weather,
    nextShiftInSec: Math.round(Math.min(TIME_PHASE_DURATION_MS, WEATHER_PHASE_DURATION_MS) / 1000),
    lastTransitionAt: Date.now(),
  };
}

export function computeAtmosphereForElapsed(
  stageId: StageId,
  elapsedMs: number,
  bossPhase: 1 | 2 | 3,
  prev?: StageAtmosphereState,
): { state: StageAtmosphereState; timeChanged: boolean; weatherChanged: boolean } {
  const safeElapsed = Math.max(0, elapsedMs);
  const timeSeq = STAGE_TIME_SEQUENCE[stageId];
  const weatherSeq = STAGE_WEATHER_SEQUENCE[stageId];

  const timeIdx = Math.floor(safeElapsed / TIME_PHASE_DURATION_MS) % timeSeq.length;
  const weatherIdx = Math.floor(safeElapsed / WEATHER_PHASE_DURATION_MS) % weatherSeq.length;

  const timeOfDay = timeSeq[timeIdx];
  let weather = weatherSeq[weatherIdx];
  if (bossPhase >= 3 && stageId === 'babel_abyss') {
    weather = 'starfall';
  } else if (bossPhase >= 2 && weather === 'clear') {
    weather = STAGE_PHASE2_WEATHER[stageId];
  }

  const msToNextTime = TIME_PHASE_DURATION_MS - (safeElapsed % TIME_PHASE_DURATION_MS);
  const msToNextWeather = WEATHER_PHASE_DURATION_MS - (safeElapsed % WEATHER_PHASE_DURATION_MS);
  const nextShiftInSec = Math.max(1, Math.ceil(Math.min(msToNextTime, msToNextWeather) / 1000));

  const timeChanged = Boolean(prev && prev.timeOfDay !== timeOfDay);
  const weatherChanged = Boolean(prev && prev.weather !== weather);

  const now = Date.now();
  let lastTransitionText = prev?.lastTransitionText;
  let lastTransitionAt = prev?.lastTransitionAt ?? now;

  if (timeChanged && weatherChanged) {
    lastTransitionAt = now;
    lastTransitionText = `天色轉入「${TIME_OF_DAY_DEFS[timeOfDay].name}」・天氣轉為「${WEATHER_DEFS[weather].name}」`;
  } else if (weatherChanged) {
    lastTransitionAt = now;
    lastTransitionText = `天氣轉變為「${WEATHER_DEFS[weather].name}」`;
  } else if (timeChanged) {
    lastTransitionAt = now;
    lastTransitionText = `光影轉入「${TIME_OF_DAY_DEFS[timeOfDay].name}」`;
  }

  return {
    state: {
      timeOfDay,
      weather,
      nextShiftInSec,
      lastTransitionAt,
      lastTransitionText,
    },
    timeChanged,
    weatherChanged,
  };
}
