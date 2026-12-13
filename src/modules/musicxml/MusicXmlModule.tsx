import { CheckIcon, CrossIcon, PlayIcon, ScoreIcon } from '../../app/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { correctedTapTime, ensureAudio, tapSound, waitForPiano } from '../../audio';
import { scoreOnsets, wholeNotesToTicks } from '../../core/rhythm/musicxml';
import { scoreTaps, tendencyText, type RhythmScore } from '../../core/rhythm/scoring';
import { useGuardedKeydown, useSpaceTap } from '../../input/tapInput';
import { useStore } from '../../app/store';
import { useLang, useT } from '../../app/i18n';
import { PageHeader, RoundDots, RoundSummary, Segmented, Stat, Toggle } from '../../app/ui';
import { createRng } from '../../core/model/rng';
import {
  addAnswer,
  emptyRound,
  roundStats,
  roundVerdict,
  type Round,
} from '../../core/progress/round';
import { buildPieceQuestions, type PieceQuestion } from '../../core/theory';
import { startPlayback, type Playback } from '../shared/playback';
import {
  createOsmd,
  extract,
  extractSlices,
  fileTempo,
  hasOwnChordSymbols,
  loadFile,
  moveCursorTo,
  setChordSymbols,
  voiceOptions,
  type ExtractedScore,
  type VoiceOption,
} from './osmdScore';

/** Titles and hints come from the dictionary, in the same order. */
const EXAMPLE_FILES = [
  'alle-meine-entchen.musicxml',
  'ode-an-die-freude.musicxml',
  'menuett-rhythmus.musicxml',
];

type Mode = 'listen' | 'tap' | 'quiz';
type Phase = 'idle' | 'countin' | 'running';

export default function MusicXmlModule() {
  const { data, setSettings } = useStore();
  const hostRef = useRef<HTMLDivElement>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [voiceId, setVoiceId] = useState<string>('');
  const [score, setScore] = useState<ExtractedScore | null>(null);
  const [range, setRange] = useState<[number, number]>([1, 1]);
  const [loop, setLoop] = useState(false);
  const [showChords, setShowChords] = useState(true);
  const [ownChords, setOwnChords] = useState(false);
  const [mode, setMode] = useState<Mode>('listen');
  const [phase, setPhase] = useState<Phase>('idle');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [result, setResult] = useState<{ score: RhythmScore; missedMeasures: number[] } | null>(
    null,
  );
  const [questions, setQuestions] = useState<PieceQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [round, setRound] = useState<Round>(emptyRound);
  const pb = useRef<Playback | null>(null);
  const taps = useRef<number[]>([]);
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const bpm = data.settings.bpm.musicxml;
  const t = useT();
  const lang = useLang();
  const examples = EXAMPLE_FILES.map((file, i) => ({
    file,
    title: t.pieces.exampleTitles[i]!,
    hint: t.pieces.exampleHints[i]!,
  }));

  useEffect(() => () => pb.current?.stop(), []);

  // chord symbols follow the toggle and the language; hidden in the quiz, which asks for chords
  const chordsOn = showChords && mode !== 'quiz' && !ownChords;
  const sheetLoaded = !!score;
  useEffect(() => {
    const o = osmdRef.current;
    if (!sheetLoaded || !o?.Sheet) return;
    setChordSymbols(o, chordsOn, lang);
    o.render();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only on these inputs
  }, [chordsOn, lang]);

  function osmd(): OpenSheetMusicDisplay {
    if (!osmdRef.current && hostRef.current) osmdRef.current = createOsmd(hostRef.current);
    return osmdRef.current!;
  }

  async function open(load: (o: OpenSheetMusicDisplay) => Promise<void>, name: string) {
    stop();
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const o = osmd();
      await load(o);
      const own = hasOwnChordSymbols(o);
      setOwnChords(own);
      setChordSymbols(o, !own && showChords && mode !== 'quiz', lang);
      o.render();
      if (!o.cursor) o.enableOrDisableCursors(true);
      if (!o.cursor) throw new Error(t.pieces.noCursor);
      const vs = voiceOptions(o, t.pieces);
      if (vs.length === 0) throw new Error(t.pieces.noVoices);
      setVoices(vs);
      setTitle(o.Sheet.TitleString || name);
      const tempo = fileTempo(o);
      if (tempo)
        setSettings({ bpm: { ...data.settings.bpm, musicxml: Math.min(200, Math.max(30, tempo)) } });
      selectVoice(vs[0]!, o);
      if (mode === 'quiz') newRound(o);
    } catch (e) {
      setScore(null);
      setVoices([]);
      setTitle(null);
      const msg = e instanceof Error ? e.message : String(e);
      setError(t.pieces.loadFailed(msg));
    } finally {
      setLoading(false);
    }
  }

  function selectVoice(v: VoiceOption, o = osmd()) {
    setVoiceId(v.id);
    const ex = extract(o, v, t.pieces);
    if (!ex.entries.some((e) => !e.isRest)) {
      setError(t.pieces.emptyVoice);
    } else setError(null);
    setScore(ex);
    setRange([1, ex.measureCount]);
    o.cursor.reset();
    o.cursor.hide();
  }

  const plan = useMemo(() => {
    if (!score) return null;
    const from = range[0] - 1;
    const to = range[1] - 1;
    const onsets = scoreOnsets(score.entries, from, to);
    const startW = score.measureStarts[from] ?? 0;
    const endW = score.measureStarts[to + 1] ?? score.totalWholeNotes;
    const totalTicks = wholeNotesToTicks(endW - startW);
    const firstStep = score.steps.findIndex((s) => s.measure >= from);
    const steps = score.steps
      .map((s, i) => ({ ...s, i, tick: wholeNotesToTicks(s.wholeNotes - startW) }))
      .filter((s) => s.measure >= from && s.measure <= to);
    return { from, to, onsets, totalTicks, firstStep: Math.max(0, firstStep), steps };
  }, [score, range]);

  function showQuestion(q: PieceQuestion | undefined, o = osmd()) {
    if (q?.cursorStep === undefined) o.cursor.hide();
    else moveCursorTo(o, q.cursorStep);
  }

  function newRound(o = osmd()) {
    const qs = buildPieceQuestions(extractSlices(o), createRng(), lang);
    setQuestions(qs);
    setQIndex(0);
    setPicked(null);
    setRound(emptyRound());
    showQuestion(qs[0], o);
  }

  function pick(id: string) {
    const q = questions[qIndex];
    if (!q || picked || q.answer.kind !== 'choice') return;
    setPicked(id);
    setRound((r) => addAnswer(r, id === q.answer.correct));
  }

  function advance() {
    const next = qIndex + 1;
    setQIndex(next);
    setPicked(null);
    showQuestion(questions[next]);
  }

  function stop() {
    pb.current?.stop();
    pb.current = null;
    setPhase('idle');
    osmdRef.current?.cursor?.hide();
  }

  async function start() {
    if (!plan || !score || plan.onsets.length === 0) return;
    await ensureAudio();
    await waitForPiano();
    pb.current?.stop();
    setResult(null);
    taps.current = [];
    const o = osmd();
    const cursor = o.cursor;
    cursor.reset();
    for (let k = 0; k < plan.firstStep; k++) cursor.next();
    cursor.show();
    setPhase('countin');
    const listen = mode === 'listen';
    pb.current = startPlayback({
      bpm,
      beatsPerMeasure: score.beatsPerMeasure,
      countInBeats: score.beatsPerMeasure,
      totalTicks: plan.totalTicks,
      onsetTicks: plan.onsets.map((x) => x.tick),
      metronome: !listen,
      notes: listen ? plan.onsets : undefined,
      drawAt: plan.steps.slice(1).map((s) => ({ tick: s.tick, draw: () => cursor.next() })),
      onCountdown: (n) => {
        setCountdown(n);
        if (n === null) setPhase((p) => (p === 'countin' ? 'running' : p));
      },
      onEnd: () => {
        const p = pb.current;
        if (!listen && p) evaluate(p);
        pb.current = null;
        setPhase('idle');
        if (listen && loopRef.current) void start();
        else cursor.hide();
      },
    });
  }

  function evaluate(p: Playback) {
    if (!plan) return;
    const abs = plan.onsets.map((x) => p.exerciseStart + x.tick * p.secPerTick);
    const s = scoreTaps(abs, taps.current, 60 / bpm);
    const missed = [
      ...new Set(
        s.grades.flatMap((g, i) => (g === 'missed' ? [(plan.onsets[i]?.measure ?? 0) + 1] : [])),
      ),
    ];
    setResult({ score: s, missedMeasures: missed });
  }

  const current = questions[qIndex];
  const question =
    current?.answer.kind === 'choice' ? { ...current, answer: current.answer } : null;

  useGuardedKeydown(
    (e) => {
      if (!question) return;
      if (e.key === 'Enter' || e.key === 'ArrowRight') {
        if (!picked) return; // leave Enter to focused buttons
        advance();
        return true;
      }
      const opt = question.answer.options[Number(e.key) - 1];
      if (!picked && opt && /^[1-9]$/.test(e.key)) {
        pick(opt.id);
        return true;
      }
    },
    mode === 'quiz' && !!question,
  );

  const tapping = mode === 'tap' && phase !== 'idle';
  const onTap = (ts: number) => {
    if (!tapping) return;
    taps.current.push(correctedTapTime(ts, data.settings.calibrationOffsetMs));
    if (data.settings.tapSound) tapSound();
  };
  useSpaceTap(onTap, tapping);

  async function openExample(file: string, name: string) {
    await open(async (o) => {
      const res = await fetch(`${import.meta.env.BASE_URL}examples/${file}`);
      if (!res.ok) throw new Error(t.pieces.exampleMissing);
      await o.load(await res.text(), name);
    }, name);
  }

  return (
    <div className="page">
      <PageHeader title={t.nav.pieces} tint="pieces" icon={ScoreIcon} />
      <p className="lead">{t.pieces.lead}</p>

      {!score ? (
        <>
          <div className="loader">
            <label className="btn btn-primary file-btn">
              {t.pieces.openFile}
              <input
                type="file"
                accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void open((o) => loadFile(o, f, t.pieces), f.name);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          <section className="list-section" aria-labelledby="mx-examples">
            <h2 className="list-header" id="mx-examples">
              {t.pieces.examples}
            </h2>
            <div className="list">
              {examples.map((ex) => (
                <button
                  key={ex.file}
                  type="button"
                  className="list-row list-button"
                  disabled={loading}
                  onClick={() => void openExample(ex.file, ex.title)}
                >
                  <span className="row-text">
                    {ex.title}
                    <small>{ex.hint}</small>
                  </span>
                  <span className="chevron" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        </>
      ) : (
        <div className="loader">
          <label className="btn btn-primary file-btn">
            {t.pieces.openFile}
            <input
              type="file"
              accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void open((o) => loadFile(o, f, t.pieces), f.name);
                e.target.value = '';
              }}
            />
          </label>
          <span className="muted">{t.pieces.orExample}</span>
          {examples.map((ex) => (
            <button
              key={ex.file}
              type="button"
              className="btn"
              onClick={() => void openExample(ex.file, ex.title)}
              title={ex.hint}
            >
              {ex.title}
            </button>
          ))}
        </div>
      )}

      {loading && <p className="muted">{t.common.loading}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {score && plan && (
        <div className="mx-controls">
          {mode !== 'quiz' && (
            <>
              <label className="field">
                <span>{t.pieces.voice}</span>
                <select
                  value={voiceId}
                  disabled={phase !== 'idle'}
                  onChange={(e) => {
                    const v = voices.find((x) => x.id === e.target.value);
                    if (v) selectVoice(v);
                  }}
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="field">
                <span>{t.pieces.bars}</span>
                <div className="row tight">
                  <input
                    type="number"
                    min={1}
                    max={range[1]}
                    value={range[0]}
                    aria-label={t.pieces.fromBar}
                    disabled={phase !== 'idle'}
                    onChange={(e) =>
                      setRange([
                        Math.min(Math.max(1, Number(e.target.value) || 1), range[1]),
                        range[1],
                      ])
                    }
                  />
                  <span>{t.pieces.to}</span>
                  <input
                    type="number"
                    min={range[0]}
                    max={score.measureCount}
                    value={range[1]}
                    aria-label={t.pieces.toBar}
                    disabled={phase !== 'idle'}
                    onChange={(e) =>
                      setRange([
                        range[0],
                        Math.max(
                          range[0],
                          Math.min(score.measureCount, Number(e.target.value) || range[0]),
                        ),
                      ])
                    }
                  />
                </div>
              </div>
              <label className="field">
                <span>
                  {t.common.tempo} <strong>{bpm} BPM</strong>
                </span>
                <input
                  type="range"
                  min={30}
                  max={200}
                  step={2}
                  value={bpm}
                  disabled={phase !== 'idle'}
                  onChange={(e) =>
                    setSettings({ bpm: { ...data.settings.bpm, musicxml: Number(e.target.value) } })
                  }
                />
              </label>
            </>
          )}
          <Segmented
            label={t.pieces.mode}
            value={mode}
            options={[
              { value: 'listen', label: t.pieces.listen },
              { value: 'tap', label: t.pieces.tap },
              { value: 'quiz', label: t.pieces.quiz },
            ]}
            onChange={(m) => {
              stop();
              setMode(m);
              if (m === 'quiz') newRound();
            }}
          />
          {mode === 'listen' && <Toggle label={t.pieces.loop} checked={loop} onChange={setLoop} />}
          {mode !== 'quiz' && !ownChords && (
            <Toggle
              label={t.pieces.chordSymbols}
              checked={showChords}
              onChange={(v) => {
                stop();
                setShowChords(v);
              }}
            />
          )}
          {mode !== 'quiz' && (
            <div className="row">
              {phase === 'idle' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void start()}
                  disabled={plan.onsets.length === 0}
                >
                  {mode === 'listen' ? (
                    <>
                      <PlayIcon /> {t.pieces.play}
                    </>
                  ) : (
                    t.common.start
                  )}
                </button>
              ) : (
                <button type="button" className="btn" onClick={stop}>
                  {t.common.stop}
                </button>
              )}
              <span className="countdown" aria-live="assertive">
                {countdown ?? ''}
              </span>
            </div>
          )}
        </div>
      )}

      {mode === 'quiz' &&
        score &&
        (questions.length === 0 ? (
          <p className="muted">{t.pieces.noQuestions}</p>
        ) : qIndex >= questions.length ? (
          <RoundSummary
            right={roundStats(round, questions.length).right}
            length={questions.length}
            verdict={roundVerdict(round, questions.length)}
            onAgain={() => newRound()}
          />
        ) : (
          question && (
            <section aria-label={t.pieces.questionsAria}>
              <RoundDots results={round.results} length={questions.length} />
              <h2>{question.prompt}</h2>
              <div className="feedback-line" aria-live="assertive">
                {picked &&
                  (picked === question.answer.correct ? (
                    <span className="ok-text">
                      <CheckIcon /> {question.solution}
                    </span>
                  ) : (
                    <span className="bad-text">
                      <CrossIcon /> {t.common.correctIs}{' '}
                      {question.answer.options.find((o) => o.id === question.answer.correct)?.label}.{' '}
                      {question.solution}
                    </span>
                  ))}
              </div>
              <div className="answer-grid quality" role="group" aria-label={t.common.answers}>
                {question.answer.options.map((o) => {
                  const isRight = picked && o.id === question.answer.correct;
                  const isWrong = picked && picked !== question.answer.correct && o.id === picked;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      className={`answer${isRight ? ' is-correct' : ''}${isWrong ? ' is-wrong' : ''}`}
                      onClick={() => pick(o.id)}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!picked}
                  onClick={advance}
                >
                  {t.common.next}
                </button>
              </div>
            </section>
          )
        ))}

      {mode === 'tap' && score && (
        <button
          type="button"
          className={`tap-pad ${tapping ? 'is-live' : ''}`}
          disabled={!tapping}
          onPointerDown={(e) => {
            e.preventDefault();
            onTap(e.timeStamp);
          }}
        >
          {tapping ? t.common.tapHere : t.common.tapIdle}
        </button>
      )}

      {result && (
        <div className="result" aria-live="polite">
          <p className="tendency">{tendencyText(result.score.meanSignedMs, lang)}</p>
          <div className="stats">
            <Stat
              tone="good"
              label={t.common.hits}
              value={`${result.score.hits}/${result.score.total}`}
            />
            <Stat
              tone="accent"
              label={t.common.accuracy}
              value={`${Math.round(result.score.accuracy * 100)} %`}
            />
            <Stat tone="bad" label={t.common.wrongTaps} value={result.score.wrongTaps} />
            <Stat
              label={t.common.meanDeviation}
              value={
                result.score.meanAbsMs === null ? '–' : `${Math.round(result.score.meanAbsMs)} ms`
              }
            />
          </div>
          {result.missedMeasures.length > 0 && (
            <p className="muted">
              {t.pieces.missedIn(result.missedMeasures.join(', '))}
            </p>
          )}
        </div>
      )}

      {title && <h2 className="sr-only">{title}</h2>}
      <div className={`osmd-host ${score ? '' : 'is-empty'}`} ref={hostRef} />
    </div>
  );
}
