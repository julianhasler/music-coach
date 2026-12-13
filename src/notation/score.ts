import {
  Accidental,
  Annotation,
  Barline,
  Beam,
  Dot,
  Formatter,
  Fraction,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Voice,
} from 'vexflow/bravura';
import type { Key } from '../core/theory/keys';
import type { NoteRef, ScoreEvent, ScoreSpec, Staff } from '../core/theory/quiz';
import { accidentalsFor } from './accidentals';
import { DURATIONS, palette, vexKey } from './render';

export type ScoreHit = NoteRef & { x: number; y: number; width: number; height: number };

export type ScoreRenderOptions = {
  width: number;
  /** Colour per note, keyed `${measure}:${staff}:${index}`; plain colours or `var(--token)`. */
  colors?: Map<string, string>;
  ariaLabel: string;
};

/** VexFlow key signature name, e.g. 'Cb', 'F#m'. */
function vexKeySig(key: Key): string {
  const acc = key.tonic.alter === 1 ? '#' : key.tonic.alter === -1 ? 'b' : '';
  return `${key.tonic.step}${acc}${key.mode === 'minor' ? 'm' : ''}`;
}

const REST_KEY: Record<Staff, { whole: string; other: string }> = {
  treble: { whole: 'd/5', other: 'b/4' },
  bass: { whole: 'f/3', other: 'd/3' },
};

function makeNote(e: ScoreEvent, staff: Staff, signs: (('#' | 'b' | 'n') | null)[]): StaveNote {
  const dur = DURATIONS[e.duration];
  if (!dur) throw new Error(`Unsupported duration ${e.duration}`);
  const note =
    e.kind === 'rest'
      ? new StaveNote({
          keys: [dur.d === 'w' ? REST_KEY[staff].whole : REST_KEY[staff].other],
          duration: `${dur.d}r`,
          dots: dur.dots,
          clef: staff,
        })
      : new StaveNote({ keys: e.pitches.map(vexKey), duration: dur.d, dots: dur.dots, clef: staff });
  if (dur.dots) Dot.buildAndAttach([note], { all: true });
  signs.forEach((s, k) => s && note.addModifier(new Accidental(s), k));
  // figures such as '6/4' stack as two lines below the note
  if (e.kind === 'note' && e.annotation) {
    for (const part of e.annotation.split('/')) {
      note.addModifier(
        new Annotation(part).setVerticalJustification(Annotation.VerticalJustify.BOTTOM),
      );
    }
  }
  return note;
}

const STAFF_GAP = 90;
const TOP = 10;
const MIN_EMPTY = 60;
/** Lines break rather than shrink the notation below this factor. */
const MIN_SCALE = 0.85;

/**
 * Renders a quiz score (single or grand staff, wrapping into systems) into `container` with VexFlow.
 * Returns the note hit boxes in CSS pixels relative to the container.
 */
export function renderScore(
  container: HTMLElement,
  spec: ScoreSpec,
  opts: ScoreRenderOptions,
): { hits: ScoreHit[] } {
  container.innerHTML = '';
  const pal = palette(container);
  const cs = getComputedStyle(container);
  // SVG attributes cannot hold var(--x), so resolve custom properties here
  const resolveColor = (c?: string) =>
    c?.replace(/^var\((--[\w-]+)\)$/, (all, name: string) => cs.getPropertyValue(name).trim() || all);
  const staves: Staff[] = spec.staves === 'grand' ? ['treble', 'bass'] : [spec.staves];
  const time = spec.time;

  // width of clef + key (+ time), measured on a throwaway stave
  const startWidth = (withTime: boolean) => {
    const probe = new Stave(0, 0, 500).addClef('treble');
    if (spec.key) probe.addKeySignature(vexKeySig(spec.key));
    if (time && withTime) probe.addTimeSignature(`${time.beats}/${time.beatUnit}`);
    return probe.getNoteStartX() + 5;
  };
  const extra = [startWidth(false), startWidth(true)] as const;
  const left = staves.length === 2 ? 20 : 5; // room for the brace
  const contentW = spec.measures.map((m) => {
    const n = Math.max(0, ...staves.map((s) => m[s]?.length ?? 0));
    return n === 0 ? MIN_EMPTY : 30 + n * 34;
  });

  // greedy line breaks so that no line needs to shrink below MIN_SCALE
  const outerWidth = Math.max(120, Math.floor(opts.width));
  const lines: { from: number; to: number; natural: number }[] = [];
  contentW.forEach((cw, mi) => {
    const line = lines[lines.length - 1];
    if (line && (line.natural + cw) * MIN_SCALE <= outerWidth) {
      line.natural += cw;
      line.to = mi + 1;
    } else {
      lines.push({ from: mi, to: mi + 1, natural: left + extra[mi === 0 ? 1 : 0] + cw + 10 });
    }
  });
  const scale = Math.min(1.3, ...lines.map((l) => outerWidth / l.natural));
  const width = outerWidth / scale;
  const hasAnnotation = spec.measures.some((m) =>
    staves.some((s) => m[s]?.some((e) => e.kind === 'note' && e.annotation)),
  );
  const systemHeight = (staves.length - 1) * STAFF_GAP + 120 + (hasAnnotation ? 30 : 0);
  const height = TOP + lines.length * systemHeight;

  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(outerWidth, Math.ceil(height * scale));
  const ctx = renderer.getContext();
  ctx.scale(scale, scale);
  ctx.setFillStyle(pal.ink);
  ctx.setStrokeStyle(pal.ink);

  const hits: ScoreHit[] = [];
  const prev: Partial<Record<Staff, { note: StaveNote; count: number; line: number }>> = {};
  let x = left;

  spec.measures.forEach((m, mi) => {
    const li = lines.findIndex((l) => mi < l.to);
    const line = lines[li]!;
    const lineStart = mi === line.from;
    if (lineStart) x = left;
    // spread the spare width of the line proportionally over its measures
    const lineExtra = extra[line.from === 0 ? 1 : 0];
    const fixed = left + lineExtra + 10;
    const stretch = (width - fixed) / (line.natural - fixed);
    const w = contentW[mi]! * stretch + (lineStart ? lineExtra : 0);
    const last = mi === spec.measures.length - 1;
    const row = staves.map((staff, si) => {
      const stave = new Stave(x, TOP + li * systemHeight + si * STAFF_GAP, w);
      stave.setDefaultLedgerLineStyle({ strokeStyle: pal.ink, fillStyle: pal.ink, lineWidth: 1.4 });
      if (lineStart) {
        stave.addClef(staff);
        if (spec.key) stave.addKeySignature(vexKeySig(spec.key));
        if (time && mi === 0) stave.addTimeSignature(`${time.beats}/${time.beatUnit}`);
      }
      if (last && spec.measures.length > 1) stave.setEndBarType(Barline.type.END);
      stave.setContext(ctx).draw();
      return stave;
    });
    if (staves.length === 2) {
      const [top, bottom] = row as [Stave, Stave];
      const connect = (type: 'brace' | 'singleLeft' | 'singleRight' | 'boldDoubleRight') =>
        new StaveConnector(top, bottom).setType(type).setContext(ctx).draw();
      if (lineStart) {
        connect('brace');
        connect('singleLeft');
      }
      connect(last && spec.measures.length > 1 ? 'boldDoubleRight' : 'singleRight');
    }

    const voices: Voice[] = [];
    const drawn: { staff: Staff; stave: Stave; events: ScoreEvent[]; notes: StaveNote[]; voice: Voice }[] = [];
    staves.forEach((staff, si) => {
      const events = m[staff] ?? [];
      if (events.length === 0) return;
      const signs = accidentalsFor(events, spec.key);
      const notes = events.map((e, ei) => {
        const n = makeNote(e, staff, signs[ei]!);
        const c = resolveColor(opts.colors?.get(`${mi}:${staff}:${ei}`));
        if (c) {
          const style = { fillStyle: c, strokeStyle: c };
          n.setStyle(style).setStemStyle(style);
          n.setLedgerLineStyle({ ...style, lineWidth: 1.4 });
          // accidentals, dots and figures are modifiers, not style children
          n.getModifiers().forEach((mod) => mod.setStyle(style));
        } else {
          // stems default to black in VexFlow, invisible on the dark theme
          n.setStemStyle({ fillStyle: pal.ink, strokeStyle: pal.ink });
        }
        return n;
      });
      const total = events.reduce((a, e) => a + e.duration, 0);
      const voice = time
        ? new Voice({ numBeats: time.beats, beatValue: time.beatUnit })
        : new Voice({ numBeats: total / 480, beatValue: 4 });
      voice.setMode(Voice.Mode.SOFT);
      voice.addTickables(notes);
      voices.push(voice);
      drawn.push({ staff, stave: row[si]!, events, notes, voice });
    });

    // both staves of a system start their notes at the same x
    const start = Math.max(...row.map((st) => st.getNoteStartX()));
    row.forEach((st) => st.setNoteStartX(start));
    if (voices.length) {
      const formatter = new Formatter();
      voices.forEach((v) => formatter.joinVoices([v]));
      formatter.format(voices, Math.max(30, x + w - start - 18));
    }
    for (const { staff, stave, events, notes, voice } of drawn) {
      const groups = time?.beatUnit === 8 ? [new Fraction(3, 8)] : [new Fraction(1, 4)];
      const beams = Beam.generateBeams(notes, { groups });
      // a beam takes the colour only when all its notes share it
      for (const b of beams) {
        const styles = new Set(b.getNotes().map((n) => n.getStyle()?.fillStyle));
        const [only] = styles;
        if (styles.size === 1 && only) b.setStyle({ fillStyle: only, strokeStyle: only });
      }
      voice.draw(ctx, stave);
      beams.forEach((b) => b.setContext(ctx).draw());
      events.forEach((e, ei) => {
        const note = notes[ei]!;
        if (e.kind === 'rest') {
          delete prev[staff];
          return;
        }
        const p = prev[staff];
        if (e.tiedFromPrevious && p && p.line === li) {
          const idx = Array.from({ length: Math.min(p.count, e.pitches.length) }, (_, k) => k);
          new StaveTie({ firstNote: p.note, lastNote: note, firstIndexes: idx, lastIndexes: idx })
            .setContext(ctx)
            .draw();
        }
        prev[staff] = { note, count: e.pitches.length, line: li };
        const bb = note.getBoundingBox();
        hits.push({
          measure: mi,
          staff,
          index: ei,
          x: bb.getX() * scale,
          y: bb.getY() * scale,
          width: bb.getW() * scale,
          height: bb.getH() * scale,
        });
      });
    }
    x += w;
  });

  const svg = container.querySelector('svg');
  svg?.setAttribute('role', 'img');
  svg?.setAttribute('aria-label', opts.ariaLabel);
  return { hits };
}
