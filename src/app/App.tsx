import { lazy, Suspense, useEffect } from 'react';
import { StoreProvider } from './store';
import { useLang, useT } from './i18n';
import type { Dict } from './i18n/de';
import { useRoute, type Route } from './router';
import { stopAllNotes } from '../audio';
import { Home } from './Home';
import { SettingsPage } from './SettingsPage';
import { CalibrationPage } from './CalibrationPage';
import { RhythmModule } from '../modules/rhythm/RhythmModule';
import { PitchModule } from '../modules/pitch/PitchModule';
import { IntervalModule } from '../modules/intervals/IntervalModule';
import { ChordModule } from '../modules/chords/ChordModule';
import { DemoPage } from '../modules/rhythm/DemoPage';
import { QuizModule } from '../modules/quiz/QuizModule';
import { HARMONY_LEVELS, KEY_LEVELS, READING_LEVELS } from '../core/theory';
import {
  ChordIcon,
  GearIcon,
  HarmonyIcon,
  HomeIcon,
  IntervalIcon,
  KeysIcon,
  MetronomeIcon,
  NoteIcon,
  ReadingIcon,
  ScoreIcon,
  Logo,
} from './icons';

// OSMD is large: load the MusicXML module only when needed.
const MusicXmlModule = lazy(() => import('../modules/musicxml/MusicXmlModule'));

const NAV: {
  route: Route;
  label: keyof Dict['nav'];
  icon: () => React.JSX.Element;
  tint: string;
}[] = [
  { route: 'home', label: 'home', icon: HomeIcon, tint: 'brand' },
  { route: 'rhythmus', label: 'rhythm', icon: MetronomeIcon, tint: 'rhythm' },
  { route: 'tonhoehe', label: 'pitch', icon: NoteIcon, tint: 'pitch' },
  { route: 'lesen', label: 'reading', icon: ReadingIcon, tint: 'reading' },
  { route: 'intervalle', label: 'intervals', icon: IntervalIcon, tint: 'intervals' },
  { route: 'akkorde', label: 'chords', icon: ChordIcon, tint: 'chords' },
  { route: 'tonarten', label: 'keys', icon: KeysIcon, tint: 'keys' },
  { route: 'harmonik', label: 'harmony', icon: HarmonyIcon, tint: 'harmony' },
  { route: 'musicxml', label: 'pieces', icon: ScoreIcon, tint: 'pieces' },
];

const MODULE_OF: Partial<Record<Route, string>> = {
  rhythmus: 'rhythm',
  kalibrierung: 'rhythm',
  tonhoehe: 'pitch',
  intervalle: 'intervals',
  akkorde: 'chords',
  lesen: 'reading',
  tonarten: 'keys',
  harmonik: 'harmony',
  musicxml: 'pieces',
};

const href = (r: Route) => `#/${r === 'home' ? '' : r}`;

function Shell() {
  const { route, query } = useRoute();
  const t = useT();
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang === 'de' ? 'de-CH' : 'en';
  }, [lang]);
  // leaving a module silences whatever it scheduled
  useEffect(() => () => stopAllNotes(), [route]);
  // nine tabs overflow on phones: keep the active one visible
  useEffect(() => {
    document
      .querySelector('.tabbar [aria-current="page"]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [route]);
  return (
    <div className="app" data-mod={MODULE_OF[route]}>
      <a className="skip" href="#main">
        {t.nav.skip}
      </a>
      <aside className="sidebar">
        <a className="brand" href="#/">
          <Logo size={28} />
          {t.appName}
        </a>
        <nav aria-label={t.nav.main} className="side-nav">
          {NAV.map((n) => (
            <a
              key={n.route}
              href={href(n.route)}
              aria-current={route === n.route ? 'page' : undefined}
            >
              <span className={`side-tile tint-${n.tint}`} aria-hidden="true">
                <n.icon />
              </span>
              {t.nav[n.label]}
            </a>
          ))}
        </nav>
        <nav aria-label={t.nav.more} className="side-nav side-foot">
          <a href="#/einstellungen" aria-current={route === 'einstellungen' ? 'page' : undefined}>
            <span className="side-tile tint-gray" aria-hidden="true">
              <GearIcon />
            </span>
            {t.nav.settings}
          </a>
        </nav>
      </aside>
      {route !== 'einstellungen' && (
        <a className="settings-fab" href="#/einstellungen" aria-label={t.nav.settings}>
          <GearIcon />
        </a>
      )}
      <nav aria-label={t.nav.tabBar} className="tabbar">
        {NAV.map((n) => (
          <a
            key={n.route}
            href={href(n.route)}
            aria-current={route === n.route ? 'page' : undefined}
          >
            <n.icon />
            <span>{t.nav[n.label]}</span>
          </a>
        ))}
      </nav>
      <main id="main" tabIndex={-1}>
        {route === 'home' && <Home />}
        {route === 'rhythmus' && <RhythmModule />}
        {route === 'tonhoehe' && <PitchModule />}
        {route === 'intervalle' && <IntervalModule />}
        {route === 'akkorde' && <ChordModule />}
        {route === 'lesen' && (
          <QuizModule
            key="reading"
            moduleKey="reading"
            title={t.nav.reading}
            subtitle={t.modules.reading.subtitle}
            tint="reading"
            icon={ReadingIcon}
            levels={READING_LEVELS}
          />
        )}
        {route === 'tonarten' && (
          <QuizModule
            key="keys"
            moduleKey="keys"
            title={t.nav.keys}
            subtitle={t.modules.keys.subtitle}
            tint="keys"
            icon={KeysIcon}
            levels={KEY_LEVELS}
          />
        )}
        {route === 'harmonik' && (
          <QuizModule
            key="harmony"
            moduleKey="harmony"
            title={t.nav.harmony}
            subtitle={t.modules.harmony.subtitle}
            tint="harmony"
            icon={HarmonyIcon}
            levels={HARMONY_LEVELS}
          />
        )}
        {route === 'musicxml' && (
          <Suspense fallback={<p className="muted">{t.nav.loadingPieces}</p>}>
            <MusicXmlModule />
          </Suspense>
        )}
        {route === 'einstellungen' && <SettingsPage />}
        {route === 'kalibrierung' && <CalibrationPage returnTo={query.get('zurueck')} />}
        {import.meta.env.DEV && route === 'demo' && <DemoPage />}
      </main>
    </div>
  );
}

export function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
