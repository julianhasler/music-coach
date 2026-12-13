import { spellChord, type ChordQuality, type NoteName } from '../chord/chord';
import type { Lang } from '../i18n';
import { midiNumber } from '../model/pitch';
import type { Pitch } from '../model/types';
import { formatNote } from '../pitch/format';
import { diatonicSevenths, diatonicTriads } from './harmony';
import type { Key } from './keys';

/** A sounding note; start and end in whole notes from the beginning of the piece. */
export type TimedNote = { pitch: Pitch; start: number; end: number };
/** Chord for a lead-sheet symbol; bass is set only when it is a chord tone other than the root. */
export type SymbolChord = { root: NoteName; quality: ChordQuality; bass: NoteName | null };
export type PlacedChord = { measure: number; start: number; chord: SymbolChord };

const CANDIDATES: readonly ChordQuality[] = [
  'major',
  'minor',
  'dim',
  'aug',
  'dom7',
  'maj7',
  'min7',
  'halfdim7',
  'dim7',
];
const SEVENTHS = new Set<ChordQuality>(['dom7', 'maj7', 'min7', 'halfdim7', 'dim7']);
const EPS = 1e-9;

const pc = (p: NoteName) => ((midiNumber({ ...p, octave: 4 }) % 12) + 12) % 12;
const sameName = (a: NoteName, b: NoteName) => a.step === b.step && a.alter === b.alter;

/** Bonus share per scale degree: I, IV and V clearly, ii and vi a little; iii and vii rarely. */
const DEGREE_BONUS = [0.3, 0.1, -0.1, 0.3, 0.3, 0.1, -0.1];

/** Scale degree of a chord that belongs to the key (triad or seventh), else -1. */
function degreeIn(key: Key | null, root: NoteName, quality: ChordQuality): number {
  if (!key) return -1;
  try {
    const all = [...diatonicTriads(key), ...diatonicSevenths(key)];
    return all.find((c) => sameName(c.root, root) && c.quality === quality)?.degree ?? -1;
  } catch {
    return -1; // keys whose leading tone needs a double sharp
  }
}

/**
 * Best-fitting chord for the notes sounding between `from` and `to` (whole notes), weighted by
 * how long each note sounds there. Non-chord tones count against a candidate, a seventh must be
 * clearly present, and a root in the bass tips ties. With a key, its usual chords (I, IV, V)
 * win close calls and may lack their third or root, as under a bare melody. Null when nothing fits.
 */
export function bestChord(
  notes: readonly TimedNote[],
  from: number,
  to: number,
  key: Key | null = null,
): SymbolChord | null {
  return fit(notes, from, to, key)?.chord ?? null;
}

/** The best chord and the share of the sounding time its tones cover. */
function fit(
  notes: readonly TimedNote[],
  from: number,
  to: number,
  key: Key | null,
): { chord: SymbolChord; cover: number } | null {
  const weights = new Map<number, number>();
  const names: NoteName[] = [];
  let total = 0;
  for (const n of notes) {
    let w = Math.min(n.end, to) - Math.max(n.start, from);
    if (w <= EPS) continue;
    if (n.start <= from + EPS) w *= 2; // what sounds on the downbeat counts double
    weights.set(pc(n.pitch), (weights.get(pc(n.pitch)) ?? 0) + w);
    if (!names.some((q) => sameName(q, n.pitch)))
      names.push({ step: n.pitch.step, alter: n.pitch.alter });
    total += w;
  }
  if (total <= EPS) return null;

  const sounding = notes.filter((n) => n.start <= from + EPS && n.end > from + EPS);
  const pool = sounding.length
    ? sounding
    : notes.filter((n) => n.end > from + EPS && n.start < to - EPS);
  const low = pool.reduce((a, b) => (midiNumber(b.pitch) < midiNumber(a.pitch) ? b : a));
  // a single melody line has no bass: its lowest note says nothing about the chord
  const bassPc = pool.length > 1 ? pc(low.pitch) : -1;

  const roots = [...names];
  if (key) {
    try {
      for (const c of diatonicTriads(key))
        if (!roots.some((r) => sameName(r, c.root))) roots.push(c.root);
    } catch {
      // keys whose leading tone needs a double sharp: present notes only
    }
  }

  let best: { chord: SymbolChord; score: number; cover: number } | null = null;
  for (const root of roots) {
    for (const quality of CANDIDATES) {
      const tones = spellChord({ ...root, octave: 4 }, quality);
      if (!tones) continue;
      const pcs = tones.map(pc);
      const w = (i: number) => weights.get(pcs[i]!) ?? 0;
      const degree = degreeIn(key, root, quality);
      if (SEVENTHS.has(quality) && (w(3) <= EPS || w(1) <= EPS)) continue;
      let inside = 0;
      for (const [k, v] of weights) if (pcs.includes(k)) inside += v;
      // outside the key a chord needs its root and third; in the key, two of its tones will do,
      // and I, IV or V even one tone that holds most of the time
      const present = pcs.filter((_, i) => w(i) > EPS).length;
      const main = degree === 0 || degree === 3 || degree === 4;
      const enough =
        degree < 0 ? w(0) > EPS && w(1) > EPS : present >= 2 || (main && inside >= 0.5 * total);
      if (!enough) continue;
      let score = inside - (total - inside);
      if (w(0) <= EPS) score -= 0.2 * total;
      if (w(1) <= EPS) score -= 0.2 * total;
      if (w(2) <= EPS) score -= 0.1 * total;
      if (degree >= 0) score += (DEGREE_BONUS[degree] ?? 0) * total;
      else if (key) score -= 0.2 * total; // foreign to the key: needs clear evidence
      // a dominant seventh is common; other sevenths need clearer evidence
      if (SEVENTHS.has(quality)) score -= (quality === 'dom7' ? 0.15 : 0.3) * total;
      if (quality === 'dim' || quality === 'aug') score -= 0.05 * total;
      if (bassPc === pcs[0]) score += 0.1 * total;
      if (score <= 0 || (best && score <= best.score + EPS)) continue;
      const bassTone =
        bassPc >= 0 && bassPc !== pcs[0] ? tones.find((t) => pc(t) === bassPc) : undefined;
      const bass = bassTone ? { step: bassTone.step, alter: bassTone.alter } : null;
      best = { chord: { root, quality, bass }, score, cover: inside / total };
    }
  }
  return best && { chord: best.chord, cover: best.cover };
}

const sameChord = (a: SymbolChord, b: SymbolChord) =>
  sameName(a.root, b.root) &&
  a.quality === b.quality &&
  (a.bass && b.bass ? sameName(a.bass, b.bass) : a.bass === b.bass);

/**
 * One chord per measure; two when its halves differ and each half fits clearly better.
 * `measureStarts` in whole notes, `end` is where the last measure ends.
 */
export function measureChords(
  notes: readonly TimedNote[],
  measureStarts: readonly number[],
  end: number,
  key: Key | null = null,
): PlacedChord[] {
  const out: PlacedChord[] = [];
  measureStarts.forEach((start, measure) => {
    const stop = measureStarts[measure + 1] ?? end;
    if (stop - start <= EPS) return;
    const whole = fit(notes, start, stop, key);
    const mid = (start + stop) / 2;
    const a = fit(notes, start, mid, key);
    const b = fit(notes, mid, stop, key);
    const better = Math.min(a?.cover ?? 0, b?.cover ?? 0) > (whole?.cover ?? 0) + 0.1;
    if (a && b && better && !sameChord(a.chord, b.chord)) {
      out.push({ measure, start, chord: a.chord }, { measure, start: mid, chord: b.chord });
      return;
    }
    const one = whole?.chord ?? a?.chord ?? b?.chord;
    if (one) out.push({ measure, start, chord: one });
  });
  return out;
}

const SUFFIX: Record<ChordQuality, string> = {
  major: '',
  minor: 'm',
  dim: '°',
  aug: '+',
  dom7: '7',
  maj7: 'maj7',
  min7: 'm7',
  halfdim7: 'ø7',
  dim7: '°7',
  add9: 'add9',
};

/** Lead-sheet symbol: "Am", "G7", "C/E"; German roots and basses ("H7", "Es/G"). */
export function chordSymbol(c: SymbolChord, lang: Lang): string {
  const note = (n: NoteName) => formatNote({ ...n, octave: 4 }, lang);
  return `${note(c.root)}${SUFFIX[c.quality]}${c.bass ? `/${note(c.bass)}` : ''}`;
}
