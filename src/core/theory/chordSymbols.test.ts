import { describe, expect, it } from 'vitest';
import type { Alter, Step } from '../model/types';
import { bestChord, chordSymbol, measureChords, type TimedNote } from './chordSymbols';

const n = (name: string, octave: number, start: number, end: number): TimedNote => {
  const step = name[0] as Step;
  const alter: Alter = name.endsWith('#') ? 1 : name.endsWith('b') && name.length > 1 ? -1 : 0;
  return { pitch: { step, alter, octave }, start, end };
};
const label = (notes: TimedNote[], from = 0, to = 1, lang: 'de' | 'en' = 'en') => {
  const c = bestChord(notes, from, to);
  return c && chordSymbol(c, lang);
};

describe('bestChord', () => {
  it('names a plain triad', () => {
    expect(label([n('C', 3, 0, 1), n('E', 4, 0, 1), n('G', 4, 0, 1)])).toBe('C');
  });

  it('finds a minor chord with doublings', () => {
    expect(label([n('A', 2, 0, 1), n('C', 4, 0, 1), n('E', 4, 0, 1), n('A', 4, 0, 1)])).toBe('Am');
  });

  it('takes a clear seventh', () => {
    expect(label([n('G', 2, 0, 1), n('B', 3, 0, 1), n('D', 4, 0, 1), n('F', 4, 0, 1)])).toBe('G7');
  });

  it('ignores a brief passing seventh', () => {
    const notes = [n('G', 2, 0, 1), n('B', 3, 0, 1), n('D', 4, 0, 1), n('F', 5, 0.9375, 1)];
    expect(label(notes)).toBe('G');
  });

  it('writes a chord tone in the bass as a slash chord', () => {
    expect(label([n('E', 3, 0, 1), n('G', 4, 0, 1), n('C', 5, 0, 1)])).toBe('C/E');
  });

  it('returns null without notes', () => {
    expect(bestChord([], 0, 1)).toBeNull();
  });
});

describe('measureChords', () => {
  it('splits a measure whose halves differ', () => {
    const notes = [
      n('C', 3, 0, 0.5),
      n('E', 4, 0, 0.5),
      n('G', 4, 0, 0.5),
      n('G', 2, 0.5, 1),
      n('B', 3, 0.5, 1),
      n('F', 4, 0.5, 1),
    ];
    const placed = measureChords(notes, [0], 1);
    expect(placed.map((p) => [p.start, chordSymbol(p.chord, 'en')])).toEqual([
      [0, 'C'],
      [0.5, 'G7'],
    ]);
  });

  it('keeps one chord when both halves agree, and skips empty measures', () => {
    const notes = [n('F', 3, 0, 1), n('A', 4, 0, 0.5), n('C', 5, 0.5, 1)];
    const placed = measureChords(notes, [0, 1], 2);
    expect(placed).toHaveLength(1);
    expect(chordSymbol(placed[0]!.chord, 'en')).toBe('F');
  });
});

describe('measureChords with a key', () => {
  it('harmonises a bare melody with the chords of the key', () => {
    const q = 0.25;
    const line: [string, number][] = [
      ['E', q],
      ['E', q],
      ['F', q],
      ['G', q],
      ['G', q],
      ['F', q],
      ['E', q],
      ['D', q],
      ['C', q],
      ['C', q],
      ['D', q],
      ['E', q],
      ['E', 0.375],
      ['D', 0.125],
      ['D', 0.5],
    ];
    let t = 0;
    const notes = line.map(([name, d]) => {
      const note = n(name, 4, t, t + d);
      t += d;
      return note;
    });
    const cMajor = { tonic: { step: 'C', alter: 0 }, mode: 'major' } as const;
    const symbols = measureChords(notes, [0, 1, 2, 3], 4, cMajor).map((p) =>
      chordSymbol(p.chord, 'en'),
    );
    expect(symbols[0]).toBe('C');
    expect(['G', 'G7']).toContain(symbols[1]);
    expect(symbols[2]).toBe('C');
    expect(symbols.at(-1)).toBe('G'); // the half cadence
  });
});

describe('chordSymbol', () => {
  it('uses German note names', () => {
    expect(chordSymbol({ root: { step: 'B', alter: 0 }, quality: 'dom7', bass: null }, 'de')).toBe(
      'H7',
    );
    expect(
      chordSymbol({ root: { step: 'B', alter: -1 }, quality: 'major', bass: null }, 'de'),
    ).toBe('B');
    expect(
      chordSymbol(
        { root: { step: 'E', alter: -1 }, quality: 'major', bass: { step: 'G', alter: 0 } },
        'de',
      ),
    ).toBe('Es/G');
  });

  it('uses English names with accidentals', () => {
    expect(
      chordSymbol({ root: { step: 'B', alter: -1 }, quality: 'major', bass: null }, 'en'),
    ).toBe('B♭');
    expect(chordSymbol({ root: { step: 'F', alter: 1 }, quality: 'minor', bass: null }, 'en')).toBe(
      'F♯m',
    );
  });
});
