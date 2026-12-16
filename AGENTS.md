# Why Hike?

2D survival hiking platformer in the browser: climb the world's famous peaks, manage food, water, stamina and health, earn coins, buy gear. Rules and numbers: `docs/GDD.md`.

## Commands

- `npm run dev`: dev server on http://localhost:5173
- `npm run check`: typecheck, unit tests, dead-code (knip), duplication (jscpd), agent-doc budget. Run before saying anything is done.
- `npm run test:e2e`: Playwright smoke test, a layout check of every mountain's screens, a touch-screen climb, a phone-size check, and a bot that climbs every mountain up and back down, in random weather and in a week of storms (starts its own server)
- `npm run build`
- Every push to main deploys the game to GitHub Pages, https://chaolin99.github.io/why-hike-game/ (`.github/workflows/pages.yml`). After a merge, also `npm run build:page` and republish `dist/page.html` as `index.html` of the game's Claude artifact (slug `3dd33650-b485-45b5-b771-8b310aa75992`).
- CI (`.github/workflows/ci.yml`) runs `npm run check` and every Playwright test on every PR; screenshots are uploaded as an artifact.

## Layout

- `src/game/`: game rules and data (body stats, items, save, weather, mountains, payout). No Phaser imports, so it can be unit-tested in `tests/`.
- `src/art/`: drawing only (palette, hiker, peaks, scenery). No game rules.
- `src/scenes/`: Phaser scenes, Title → BaseCamp → Climb → Result.
- `src/ui/`: shared widgets.

## Boundaries

- Style is flat and minimal, Sage forest palette only, all colours from `src/art/palette.ts`. References give style only: never copy their shapes, characters or layouts.
- Mountains are real famous peaks with real routes and heights (`src/art/peaks.ts`, `src/game/mountains.ts`). Check a figure before changing it.
- A rule or number that changes in `src/game/` changes in `docs/GDD.md` too.
- The save lives in localStorage under `why-hike/save/v1`. Bump the version if its shape changes incompatibly.

## How to work

- Least code that solves the task. No unrequested features, no abstractions for one-time code, no handling for cases that can't happen.
- Touch only what the task needs and match the existing style. Search for an existing helper before writing one.
- Comments say why, never what.
- A new game rule gets a unit test that checks behaviour through `src/game/`, not mocks. Never delete or weaken a test to make it pass.
- Done means `npm run check` passed and, for anything visible, the game was looked at in the browser. Say what was not checked.

## Gotchas

- Climb controls: A/D walk, W jump, Shift sprint, R sits down or gets up (A/D/W also get up), Q eat, E drink, F first aid, G altitude medicine, L down jacket on/off, S enter a station hut, M sound on/off, Esc pause.
- Static art is drawn once in `create()`; to change it, restart the scene.
- A hidden browser tab throttles `requestAnimationFrame`. In dev, drive the loop by hand with `window.__game.step(time, delta)`.
- TypeScript is 7.x (native). Some lint plugins don't support it yet.
- Vite 8 allows one dev server per project; the Playwright config reuses a running `npm run dev` on :5173.
- Headless Chromium renders WebGL in software, so the smoke test steps the loop in large frames.
