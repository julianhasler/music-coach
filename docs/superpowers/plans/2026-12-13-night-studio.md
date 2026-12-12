# Night Studio Implementation Plan

> Executed natively in the session (owner: "Yes, build it").

**Goal:** Restyle the dark theme as "night studio", add a logo/favicon and a progress ring per home card, make dark the default.
**Architecture:** Theme-dependent glow lives in tokens (`--glow-amt`, `--glow-btn`: 0% in light, set in dark), so every glow rule is written once and the light theme is unchanged. Module colour already flows through `[data-mod]` → `--accent`.
**Tech Stack:** existing Vite + React + CSS; no new dependencies.
**Spec:** docs/superpowers/specs/2026-12-13-night-studio-design.md

## Global Constraints
- No new dependencies or fonts; colours only via tokens in `src/styles.css`.
- Only `transform`/`opacity` animate; nothing animates on its own.
- Light theme looks unchanged.
- UI text via i18n dictionaries; `core/` gets a test for new logic.

## Review Focus
- Light theme: glow tokens at 0% must leave it visually unchanged.
- Text contrast on new surfaces stays ≥ 4.5:1 for body and muted text.
- Favicon path works under the `/music-coach/` base (relative `./logo.svg`).
- Ring with no attempts shows empty, not NaN.
- Stored `theme: 'system'` for existing users is kept.

### Task 1: Tokens and glow (src/styles.css)
- Replace both dark token blocks with blue-black values; add `--glow-amt`/`--glow-btn` (light 0%, dark 22%/45%).
- Append a "Night studio" section: card light pool, lit edges, tile/button/progress-bar/active-chip glow, stage light at top of `main`.

### Task 2: Logo
- Create `public/logo.svg`; `index.html` links it as icon, plus `public/apple-touch-icon.png` (180 px, rendered from the SVG in the browser); theme-color dark `#0b0c10`.
- `src/app/App.tsx` brand and `src/app/Home.tsx` hero show it (hero brand hidden ≥ 900 px).

### Task 3: Ring
- `overallProgress(progress: ModuleProgress | undefined, levelCount: number): number` in `src/core/progress/progress.ts` (mean of averageQuality per level, unattempted = 0, range 0–1); tests: undefined → 0; one level 1.0 of 2 → 0.5.
- `ProgressRing({ value })` SVG in `src/app/Home.tsx`, in the module card head.

### Task 4: Default theme
- `src/storage/storage.ts` default `theme: 'dark'`.

### Task 5: Verify
- `npm test`, `npm run typecheck`, `npm run lint`; screenshots mobile + desktop, dark and light.
