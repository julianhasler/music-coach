import {
  Beam,
  Dot,
  Accidental,
  Formatter,
  Fraction,
  Renderer,
  Stave,
  StaveNote,
  StaveTie,
  Tuplet,
  Voice,
  type RenderContext,
} from 'vexflow/bravura';
import { measureTicks } from '../core/model/measure';
import type { Clef, Exercise, Pitch, RhythmEvent } from '../core/model/types';
import type { NoteGrade } from '../core/rhythm/scoring';

/** Resolves once the music font (Bravura, bundled) can be used for drawing. */
let fontsReady: Promise<void> | null = null;
export function notationReady(): Promise<void> {
  fontsReady ??= (async () => {
    try {
      await Promise.all([
        document.fonts.load('30px Bravura'),
        document.fonts.load('12px Academico'),
      ]);
    } catch {
      /* draw anyway */
    }
  })();
  return fontsReady;
}

type Palette = {
  ink: string;
  muted: string;
  exact: string;
  ok: string;
  missed: string;
  wrong: string;
};

export function palette(el: HTMLElement): Palette {
  const cs = getComputedStyle(el);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    ink: v('--notation-ink', '#1c1b19'),
    muted: v('--muted', '#77736b'),
    exact: v('--grade-exact', '#1f7a4d'),
    ok: v('--grade-ok', '#b07405'),
    missed: v('--grade-missed', '#c0392b'),
    wrong: v('--grade-wrong', '#c0392b'),
  };
}

export const DURATIONS: Record<number, { d: string; dots: number }> = {
  1920: { d: 'w', dots: 0 },
  1440: { d: 'h', dots: 1 },
  960: { d: 'h', dots: 0 },
  720: { d: 'q', dots: 1 },
  480: { d: 'q', dots: 0 },
  360: { d: '8', dots: 1 },
  240: { d: '8', dots: 0 },
  160: { d: '8', dots: 0 }, // inside a triplet
  120: { d: '16', dots: 0 },
};

export function vexKey(p: Pitch): string {
  return `${p.step.toLowerCase()}${p.alter === 1 ? '#' : p.alter === -1 ? 'b' : ''}/${p.octave}`;
}

export type NotePosition = {
  /** Absolute tick from exercise start. */
  tick: number;
  x: number;
  /** Top of the stave line block, for the cursor. */
  y: number;
  height: number;
  line: number;
  isOnset: boolean;
};

export type RenderResult = {
  width: number;
  height: number;
  /** One entry per event (notes and rests) plus each measure end. Sorted by tick. */
  positions: NotePosition[];
  /** x/y for every target onset, in the order of targetOnsets(). */
  onsetPositions: NotePosition[];
};

export type RhythmRenderOptions = {
  width: number;
  /** Grade per target onset (same order as targetOnsets). */
  grades?: (NoteGrade | undefined)[];
  /** Ticks (absolute) where wrong taps happened. */
  wrongTapTicks?: number[];
  clef?: Clef | 'percussion';
  /** Accessible name of the SVG; defaults to a German description. */
  ariaLabel?: string;
};

const LINE_HEIGHT = 130;
const STAVE_TOP = 20;

function makeNote(e: RhythmEvent, clef: string): StaveNote {
  const dur = DURATIONS[e.duration];
  if (!dur) throw new Error(`Unsupported duration ${e.duration}`);
  const isRest = e.kind === 'rest';
  const key = e.kind === 'note' && e.pitch ? vexKey(e.pitch) : 'b/4';
  const note = new StaveNote({
    keys: [isRest ? (dur.d === 'w' ? 'd/5' : 'b/4') : key],
    duration: isRest ? `${dur.d}r` : dur.d,
    dots: dur.dots,
    clef,
    ...(isRest || (e.kind === 'note' && e.pitch) ? {} : { stemDirection: 1 }),
  });
  if (dur.dots) Dot.buildAndAttach([note], { all: true });
  if (e.kind === 'note' && e.pitch && e.pitch.alter !== 0) {
    note.addModifier(new Accidental(e.pitch.alter === 1 ? '#' : 'b'), 0);
  }
  return note;
}

function minMeasureWidth(ex: Exercise): number {
  const maxEvents = Math.max(...ex.measures.map((m) => m.events.length));
  return Math.max(170, 46 + maxEvents * 34);
}

/**
 * Renders a rhythm exercise into `container` (replacing its content) using VexFlow.
 * Beams follow the beats, tuplets get a "3", dots and ties are real VexFlow modifiers.
 */
export function renderExercise(
  container: HTMLElement,
  ex: Exercise,
  opts: RhythmRenderOptions,
): RenderResult {
  container.innerHTML = '';
  const pal = palette(container);
  const width = Math.max(300, Math.floor(opts.width));
  const ts = ex.timeSignature;
  const clefName = opts.clef ?? ex.clef ?? 'percussion';
  const firstExtra = 70; // clef + time signature
  const minW = minMeasureWidth(ex);
  const perLine = Math.max(1, Math.min(4, Math.floor((width - firstExtra - 10) / minW)));
  const lines = Math.ceil(ex.measures.length / perLine);
  const height = STAVE_TOP + lines * LINE_HEIGHT;

  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(width, height);
  const ctx: RenderContext = renderer.getContext();
  ctx.setFillStyle(pal.ink);
  ctx.setStrokeStyle(pal.ink);

  const positions: NotePosition[] = [];
  const onsetPositions: NotePosition[] = [];
  // gap between a plain barline and the first note slot of the next measure
  const plainPad = new Stave(0, 0, 200).getNoteStartX();
  const perMeasure = measureTicks(ts);
  let onsetIndex = 0;
  const marks: { x: number; y: number; grade: NoteGrade }[] = [];
  let prevNote: StaveNote | null = null;
  let prevLine = -1;

  ex.measures.forEach((m, mi) => {
    const line = Math.floor(mi / perLine);
    const col = mi % perLine;
    const inLine = Math.min(perLine, ex.measures.length - line * perLine);
    const usable = width - 10 - firstExtra;
    const mW = usable / inLine;
    const x = 5 + (col === 0 ? 0 : firstExtra + col * mW);
    const w = col === 0 ? firstExtra + mW : mW;
    const y = STAVE_TOP + line * LINE_HEIGHT;
    const stave = new Stave(x, y, w);
    stave.setDefaultLedgerLineStyle({ strokeStyle: pal.ink, fillStyle: pal.ink, lineWidth: 1.4 });
    if (col === 0) stave.addClef(clefName);
    if (mi === 0) stave.addTimeSignature(`${ts.beats}/${ts.beatUnit}`);
    if (mi === ex.measures.length - 1) stave.setEndBarType(3); // BarlineType.END
    stave.setContext(ctx).draw();

    const notes = m.events.map((e) => makeNote(e, clefName === 'percussion' ? 'treble' : clefName));
    const tuplets = (m.tuplets ?? []).map(
      (t) =>
        new Tuplet(notes.slice(t.startIndex, t.startIndex + t.count), {
          numNotes: t.count,
          notesOccupied: t.notesOccupied,
          bracketed: false,
          ratioed: false,
        }),
    );

    // grade colors
    let tick = mi * perMeasure;
    const eventTicks: number[] = [];
    m.events.forEach((e, ei) => {
      eventTicks.push(tick);
      // stems default to black in VexFlow, so every note gets an explicit stem colour
      let color = pal.ink;
      if (e.kind === 'note' && !e.tiedFromPrevious) {
        const g = opts.grades?.[onsetIndex];
        if (g) color = g === 'exact' ? pal.exact : g === 'ok' ? pal.ok : pal.missed;
      }
      const style = { fillStyle: color, strokeStyle: color };
      notes[ei]!.setStyle(style).setStemStyle(style);
      tick += e.duration;
      if (e.kind === 'note' && !e.tiedFromPrevious) onsetIndex++;
    });

    const voice = new Voice({ numBeats: ts.beats, beatValue: ts.beatUnit });
    voice.setMode(Voice.Mode.SOFT);
    voice.addTickables(notes);
    const beamGroups = ts.beatUnit === 8 ? [new Fraction(3, 8)] : [new Fraction(1, 4)];
    const beams = Beam.generateBeams(notes, { groups: beamGroups, maintainStemDirections: true });
    const noteStart = stave.getNoteStartX();
    const formatWidth = Math.max(40, x + w - noteStart - 14);
    new Formatter().joinVoices([voice]).format([voice], formatWidth);
    // Space notes strictly by time, so a beat has the same width across the barline and
    // the cursor moves at one speed. Inside a line the span runs to where the next
    // measure's first note sits; the line's last measure ends at its barline.
    const tcs = notes.map((n) => n.getTickContext());
    const base = tcs[0]?.getX() ?? 0;
    const lineEnd = col === inLine - 1;
    const span = lineEnd ? x + w - noteStart - base : x + w + plainPad - noteStart;
    const px = span / perMeasure;
    tcs.forEach((tc, i) => tc.setX(base + (eventTicks[i]! - mi * perMeasure) * px));
    voice.draw(ctx, stave);
    beams.forEach((b) => b.setContext(ctx).draw());
    tuplets.forEach((t) => t.setContext(ctx).draw());

    // ties (only within one line)
    m.events.forEach((e, ei) => {
      const cur = notes[ei]!;
      if (e.kind === 'note' && e.tiedFromPrevious && prevNote && prevLine === line) {
        new StaveTie({ firstNote: prevNote, lastNote: cur, firstIndexes: [0], lastIndexes: [0] })
          .setContext(ctx)
          .draw();
      }
      if (e.kind === 'note') {
        prevNote = cur;
        prevLine = line;
      } else {
        prevNote = null;
      }
    });

    let onsetCounter =
      onsetIndex - m.events.filter((e) => e.kind === 'note' && !e.tiedFromPrevious).length;
    m.events.forEach((e, ei) => {
      const n = notes[ei]!;
      const nx = n.getAbsoluteX() + 6;
      const isOnset = e.kind === 'note' && !e.tiedFromPrevious;
      const pos: NotePosition = {
        tick: eventTicks[ei]!,
        x: nx,
        y,
        height: LINE_HEIGHT - 30,
        line,
        isOnset,
      };
      positions.push(pos);
      if (isOnset) {
        onsetPositions.push(pos);
        const g = opts.grades?.[onsetCounter];
        if (g) marks.push({ x: nx, y: stave.getYForLine(4) + 38, grade: g });
        onsetCounter++;
      }
    });
    positions.push({
      tick: (mi + 1) * perMeasure,
      x: lineEnd ? x + w - 6 : noteStart + base + span + 6,
      y,
      height: LINE_HEIGHT - 30,
      line,
      isOnset: false,
    });
  });

  // grade symbols below the stave: feedback never relies on colour alone
  // drawn as strokes (check, wave, cross) in one weight, not font glyphs
  ctx.save();
  ctx.setLineWidth(2);
  ctx.setLineCap('round');
  for (const mk of marks) {
    const color = mk.grade === 'exact' ? pal.exact : mk.grade === 'ok' ? pal.ok : pal.missed;
    ctx.setStrokeStyle(color);
    const { x, y } = mk;
    const cy = y - 5;
    ctx.beginPath();
    if (mk.grade === 'exact') {
      ctx.moveTo(x - 5, cy);
      ctx.lineTo(x - 1.5, cy + 3.5);
      ctx.lineTo(x + 5, cy - 4);
    } else if (mk.grade === 'ok') {
      for (const dy of [-2.5, 2.5]) {
        ctx.moveTo(x - 5, cy + dy);
        ctx.bezierCurveTo(x - 2.5, cy + dy - 3, x + 0, cy + dy - 3, x, cy + dy);
        ctx.bezierCurveTo(x, cy + dy + 3, x + 2.5, cy + dy + 3, x + 5, cy + dy);
      }
    } else {
      ctx.moveTo(x - 4, cy - 4);
      ctx.lineTo(x + 4, cy + 4);
      ctx.moveTo(x + 4, cy - 4);
      ctx.lineTo(x - 4, cy + 4);
    }
    ctx.stroke();
  }
  // wrong taps: small triangles under the system
  ctx.setFillStyle(pal.wrong);
  for (const t of opts.wrongTapTicks ?? []) {
    const p = tickToPosition(positions, t);
    if (!p) continue;
    const ty = p.y + 100;
    ctx.beginPath();
    ctx.moveTo(p.x, ty - 7);
    ctx.lineTo(p.x - 5, ty + 2);
    ctx.lineTo(p.x + 5, ty + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const svg = container.querySelector('svg');
  svg?.setAttribute('role', 'img');
  svg?.setAttribute(
    'aria-label',
    opts.ariaLabel ?? `Rhythmus, ${ex.measures.length} Takte im ${ts.beats}/${ts.beatUnit}-Takt`,
  );
  return { width, height, positions, onsetPositions };
}

/** Interpolated x/y for an absolute tick (for the cursor and wrong-tap markers). */
export function tickToPosition(
  positions: readonly NotePosition[],
  tick: number,
): { x: number; y: number; height: number } | null {
  if (positions.length === 0) return null;
  const first = positions[0]!;
  if (tick <= first.tick) return first;
  for (let i = 1; i < positions.length; i++) {
    const a = positions[i - 1]!;
    const b = positions[i]!;
    if (tick <= b.tick) {
      if (a.line !== b.line || b.tick === a.tick) return tick === b.tick ? b : a;
      const f = (tick - a.tick) / (b.tick - a.tick);
      return { x: a.x + f * (b.x - a.x), y: a.y, height: a.height };
    }
  }
  return positions[positions.length - 1]!;
}

export type NotesRenderOptions = {
  clef: Clef;
  /** Each column is one chord (harmonic interval) or a single note. */
  columns: Pitch[][];
  width: number;
  /** Colour per column (CSS color), e.g. for feedback. */
  colors?: (string | undefined)[];
  ariaLabel?: string;
};

/** Single notes / intervals as whole notes, with clef and ledger lines (VexFlow). */
export function renderNotes(container: HTMLElement, opts: NotesRenderOptions): void {
  container.innerHTML = '';
  const pal = palette(container);
  const scale = 1.4;
  const outerWidth = Math.max(200, Math.floor(opts.width));
  const width = outerWidth / scale;
  const height = 150;
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(outerWidth, height * scale);
  const ctx = renderer.getContext();
  ctx.scale(scale, scale);
  ctx.setFillStyle(pal.ink);
  ctx.setStrokeStyle(pal.ink);
  const stave = new Stave(5, 25, width - 10);
  stave.setDefaultLedgerLineStyle({ strokeStyle: pal.ink, fillStyle: pal.ink, lineWidth: 1.4 });
  stave.addClef(opts.clef).setContext(ctx).draw();
  const notes = opts.columns.map((col, i) => {
    const sorted = [...col];
    const n = new StaveNote({ keys: sorted.map(vexKey), duration: 'w', clef: opts.clef });
    sorted.forEach((p, k) => {
      if (p.alter !== 0) n.addModifier(new Accidental(p.alter === 1 ? '#' : 'b'), k);
    });
    const c = opts.colors?.[i];
    if (c) n.setStyle({ fillStyle: c, strokeStyle: c });
    return n;
  });
  const voice = new Voice({ numBeats: 4 * notes.length, beatValue: 4 });
  voice.setMode(Voice.Mode.SOFT);
  voice.addTickables(notes);
  const start = stave.getNoteStartX();
  new Formatter().joinVoices([voice]).format([voice], Math.max(40, width - 10 - (start - 5) - 30));
  voice.draw(ctx, stave);
  const svg = container.querySelector('svg');
  svg?.setAttribute('role', 'img');
  if (opts.ariaLabel) svg?.setAttribute('aria-label', opts.ariaLabel);
}
