# Night studio look — short design

**Why:** the owner wants the app to look cooler. Today it is tidy but plain (warm grey dark theme, flat cards). Picked direction: "night studio", the feel of a dark room lit by keyboard and mixing-desk lights.

**Goals**
- Deeper, slightly blue-black background and surfaces; hairline lit edges on cards instead of flat blocks.
- Each module's colour glows: a soft light pool in the card corner, a lit icon tile, a glowing progress bar and primary button in the module colour.
- A faint "stage light" at the top of each module page in that module's colour.
- Tactile press feedback on buttons, level chips and answer buttons (scale 0.97, under 160 ms, ease-out).
- A small lit progress ring per module on the home cards (replaces nothing; sits beside the "practised / not yet" line).
- A logo: a simple mark (a lit eighth note on a dark rounded square, like a glowing key) that works at 16 px. It is the browser-tab icon (favicon, plus an apple-touch icon), and it sits beside the "Music Coach" name in the sidebar and on top of the mobile home screen.
- Night studio becomes the default for new users (theme default `dark`); stored choices are untouched.

**Non-goals**
- No change to the light theme, layout, copy, exercises or notation rendering.
- No new fonts or dependencies; system font stays.

**Anti-goals**
- Neon overload: glow stays soft, one module colour per screen, text contrast stays at WCAG AA.
- No looping or pulsing glow; nothing animates on its own. Reduced motion drops the press scale.

**Approaches considered**
1. Sheet-music look (paper, serif, staff lines). Not picked.
2. Night studio (dark, glowing module colours). **Picked by the owner.**
3. Bold and playful (chunky type, bouncy motion). Not picked.

**How (my calls)**
- All colour through the existing tokens in `src/styles.css`: replace the dark token values, add `--glow-*` tokens built from the existing `--mod-*-dk` palette.
- Glow is `radial-gradient` backgrounds and `box-shadow`, static; only `transform`/`opacity` animate.
- The ring is a small SVG in the home module card, fed by the progress the card already shows.
- The logo is one hand-written SVG (`public/logo.svg`), linked from `index.html` as the favicon and reused inline in the app shell; the apple-touch icon is a PNG rendered from it.
- Change `theme: 'system'` default to `'dark'` in `src/storage/storage.ts` (no schema bump; default only).

**Left to the builder:** exact tint values, within AA contrast; verify by screenshots in dark mode on mobile and desktop widths.
