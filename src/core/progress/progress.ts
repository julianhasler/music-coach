export type LevelProgress = { attempts: number; last20: number[] };
export type ModuleProgress = Record<number, LevelProgress>;

export function recordAttempt(p: LevelProgress | undefined, quality: number): LevelProgress {
  const q = Math.max(0, Math.min(1, quality));
  const prev = p ?? { attempts: 0, last20: [] };
  return { attempts: prev.attempts + 1, last20: [...prev.last20, q].slice(-20) };
}

/** Recommend the next level when the last 10 attempts all reached ≥ 80 %. */
export function shouldRecommendNext(p: LevelProgress | undefined): boolean {
  if (!p || p.last20.length < 10) return false;
  return p.last20.slice(-10).every((q) => q >= 0.8);
}

export function averageQuality(p: LevelProgress | undefined): number | null {
  if (!p || p.last20.length === 0) return null;
  return p.last20.reduce((s, q) => s + q, 0) / p.last20.length;
}

/** Suggested level: the first level not yet mastered (no hard lock). */
export function recommendedLevel(progress: ModuleProgress | undefined, maxLevel: number): number {
  for (let l = 1; l <= maxLevel; l++) {
    if (!shouldRecommendNext(progress?.[l])) return l;
  }
  return maxLevel;
}

/** Module progress 0–1: mean quality over all levels, unpractised levels count as 0. */
export function overallProgress(progress: ModuleProgress | undefined, levelCount: number): number {
  if (levelCount <= 0) return 0;
  let sum = 0;
  for (let l = 1; l <= levelCount; l++) sum += averageQuality(progress?.[l]) ?? 0;
  return sum / levelCount;
}
