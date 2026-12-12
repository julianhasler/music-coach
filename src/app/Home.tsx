import { averageQuality, overallProgress, recommendedLevel } from '../core/progress/progress';
import { RHYTHM_LEVELS } from '../core/rhythm/cells';
import { PITCH_LEVELS } from '../core/pitch/pools';
import { INTERVAL_LEVELS } from '../core/interval/levels';
import { CHORD_LEVELS } from '../core/chord/levels';
import { HARMONY_LEVELS, KEY_LEVELS, READING_LEVELS } from '../core/theory';
import { useStore } from './store';
import { useLang, useT } from './i18n';
import type { Localized } from '../core/i18n';
import type { Route } from './router';
import {
  ChordIcon,
  HarmonyIcon,
  IntervalIcon,
  KeysIcon,
  Logo,
  MetronomeIcon,
  NoteIcon,
  ReadingIcon,
  ScoreIcon,
} from './icons';

const MODULES: {
  key: 'rhythm' | 'pitch' | 'reading' | 'intervals' | 'chords' | 'keys' | 'harmony';
  route: Route;
  levels: readonly { level: number; title: Localized }[];
  icon: () => React.JSX.Element;
  tint: string;
}[] = [
  {
    key: 'rhythm',
    route: 'rhythmus',
    levels: RHYTHM_LEVELS,
    icon: MetronomeIcon,
    tint: 'rhythm',
  },
  {
    key: 'pitch',
    route: 'tonhoehe',
    levels: PITCH_LEVELS,
    icon: NoteIcon,
    tint: 'pitch',
  },
  {
    key: 'reading',
    route: 'lesen',
    levels: READING_LEVELS,
    icon: ReadingIcon,
    tint: 'reading',
  },
  {
    key: 'intervals',
    route: 'intervalle',
    levels: INTERVAL_LEVELS,
    icon: IntervalIcon,
    tint: 'intervals',
  },
  {
    key: 'chords',
    route: 'akkorde',
    levels: CHORD_LEVELS,
    icon: ChordIcon,
    tint: 'chords',
  },
  {
    key: 'keys',
    route: 'tonarten',
    levels: KEY_LEVELS,
    icon: KeysIcon,
    tint: 'keys',
  },
  {
    key: 'harmony',
    route: 'harmonik',
    levels: HARMONY_LEVELS,
    icon: HarmonyIcon,
    tint: 'harmony',
  },
];

export function Home() {
  const { data } = useStore();
  const t = useT();
  const lang = useLang();
  return (
    <div className="page">
      <section className="hero">
        <p className="hero-brand">
          <Logo size={32} />
          {t.appName}
        </p>
        <h1>{t.home.heroTitle}</h1>
        <p className="lead">{t.home.heroLead}</p>
        {data.settings.calibrationOffsetMs === null && (
          <p className="notice">
            {t.home.tipBefore}
            <a href="#/kalibrierung">{t.home.tipLink}</a>
            {t.home.tipAfter}
          </p>
        )}
      </section>

      <div className="home-modules">
        <div className="module-grid">
          {MODULES.map((m) => {
            const prog = data.progress[m.key];
            const rec = recommendedLevel(prog, m.levels.length);
            const started = m.levels.some((l) => (prog?.[l.level]?.attempts ?? 0) > 0);
            const title = t.nav[m.key];
            return (
              <article className="module-card" key={m.key} data-mod={m.key}>
                <header className="module-head">
                  <span className={`app-tile tint-${m.tint}`} aria-hidden="true">
                    <m.icon />
                  </span>
                  <h2>
                    <a href={`#/${m.route}`}>{title}</a>
                  </h2>
                  {started && <ProgressRing value={overallProgress(prog, m.levels.length)} />}
                </header>
                <p className="module-text">{t.modules[m.key].home}</p>
                <div className="module-meta">
                  {!started ? (
                    <dl className="facts">
                      <div>
                        <dt>{t.home.levels}</dt>
                        <dd>{m.levels.length}</dd>
                      </div>
                      <div>
                        <dt>{t.home.startsWith}</dt>
                        <dd>{m.levels[0]?.title[lang]}</dd>
                      </div>
                    </dl>
                  ) : (
                    <ol className="progress-list" aria-label={t.home.progressAria(title)}>
                      {m.levels.map((l) => {
                        const p = prog?.[l.level];
                        const avg = averageQuality(p);
                        return (
                          <li
                            key={l.level}
                            title={t.home.attempts(l.title[lang], p?.attempts ?? 0)}
                          >
                            <span className="pl-level">{l.level}</span>
                            <span className="pl-bar" aria-hidden="true">
                              <span style={{ width: `${Math.round((avg ?? 0) * 100)}%` }} />
                            </span>
                            <span className="pl-text">
                              {avg === null ? '–' : `${Math.round(avg * 100)} %`}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
                <footer className="module-foot">
                  <span>{started ? t.home.recommended(rec) : t.home.notStarted}</span>
                  <a className="btn btn-primary" href={`#/${m.route}`}>
                    {started ? t.home.continue : t.home.begin}
                  </a>
                </footer>
              </article>
            );
          })}
        </div>
      </div>
      <section className="pieces-strip" data-mod="pieces">
        <span className="app-tile tint-pieces" aria-hidden="true">
          <ScoreIcon />
        </span>
        <div className="pieces-text">
          <h2>
            <a href="#/musicxml">{t.home.piecesTitle}</a>
          </h2>
          <p>{t.home.piecesText}</p>
        </div>
        <a className="btn" href="#/musicxml">
          {t.home.piecesOpen}
        </a>
      </section>
    </div>
  );
}

/** Lit ring with the module's overall progress; the level list below has the details. */
function ProgressRing({ value }: { value: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const pct = Math.round(value * 100);
  return (
    <svg className="ring" width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <circle className="ring-track" cx="20" cy="20" r={r} fill="none" strokeWidth="3.5" />
      <circle
        className="ring-value"
        cx="20"
        cy="20"
        r={r}
        fill="none"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={`${(c * pct) / 100} ${c}`}
        transform="rotate(-90 20 20)"
      />
      <text className="ring-text" x="20" y="24" textAnchor="middle">
        {pct}
      </text>
    </svg>
  );
}
