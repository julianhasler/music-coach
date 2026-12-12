import type { ModuleProgress } from '../core/progress/progress';
import type { SrsState } from '../core/srs';
import type { Lang } from '../core/i18n';

export const STORAGE_KEY = 'nlt:v1';
export const SCHEMA_VERSION = 1;

export type Settings = {
  calibrationOffsetMs: number | null;
  englishNoteNames: boolean;
  playSound: boolean;
  octaveFormat: 'scientific' | 'helmholtz';
  bpm: { rhythm: number; musicxml: number };
  /** Short acoustic feedback on taps. */
  tapSound: boolean;
  /** Default number of measures for rhythm exercises. */
  measures: number;
  theme: 'system' | 'light' | 'dark';
  /** Chosen UI language; undefined follows the browser language. */
  language?: Lang;
};

export type AppData = {
  schemaVersion: 1;
  settings: Settings;
  progress: Record<string, ModuleProgress>;
  srs: SrsState;
  /** Serialized recent rhythm exercises (last 5), not repeated by the generator. */
  recentRhythm?: string[];
  /** Response times (ms) per pitch level, for "slow" detection. */
  responseTimes?: Record<string, number[]>;
};

export function defaultData(): AppData {
  return {
    schemaVersion: 1,
    settings: {
      calibrationOffsetMs: null,
      englishNoteNames: false,
      playSound: true,
      octaveFormat: 'helmholtz',
      bpm: { rhythm: 80, musicxml: 80 },
      tapSound: true,
      measures: 2,
      theme: 'dark',
    },
    progress: {},
    srs: {},
    recentRhythm: [],
    responseTimes: {},
  };
}

/** Migration entry point: brings any older stored object to the current schema. */
export function migrate(old: unknown): AppData {
  const d = defaultData();
  if (!old || typeof old !== 'object') return d;
  const o = old as Partial<AppData> & { schemaVersion?: number };
  if (o.schemaVersion !== 1) return d; // future: if (o.schemaVersion === 1) → v2 …
  return {
    ...d,
    ...o,
    schemaVersion: 1,
    settings: {
      ...d.settings,
      ...(o.settings ?? {}),
      bpm: { ...d.settings.bpm, ...(o.settings?.bpm ?? {}) },
    },
    progress: o.progress ?? {},
    srs: o.srs ?? {},
  };
}

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function backend(): KV | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function load(store: KV | null = backend()): AppData {
  try {
    const raw = store?.getItem(STORAGE_KEY);
    if (!raw) return defaultData();
    return migrate(JSON.parse(raw));
  } catch {
    return defaultData();
  }
}

export function save(data: AppData, store: KV | null = backend()): void {
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // storage full or blocked: keep running without persistence
  }
}

export function reset(store: KV | null = backend()): AppData {
  try {
    store?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return defaultData();
}
