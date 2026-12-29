# Why Hike?

2D survival hiking platformer in the browser: climb the world's famous peaks, manage food, water, stamina and health, earn coins, buy gear. Rules and numbers: `docs/GDD.md`.

## Commands

- `npm run dev`: dev server on http://localhost:5173
- `npm run check`: typecheck, unit tests, dead-code (knip), duplication (jscpd), agent-doc budget. Run before saying anything is done.
- `npm run test:e2e`: Playwright smoke test, a layout check of every mountain's screens, a touch-screen climb, a phone-size check, and a bot that climbs every mountain, in random weather and in a week of storms (starts its own server)
- `npm run build`
- Every push to main deploys the game to GitHub Pages, https://chaolin99.github.io/why-hike-game/ (`.github/workflows/pages.yml`).
- CI (`.github/workflows/ci.yml`) runs `npm run check` and every Playwright test on every PR; screenshots are uploaded as an artifact.

## Layout

- `src/game/`: game rules and data (body stats, items, save, weather, mountains, payout). No Phaser imports, so it can be unit-tested in `tests/`.
- `src/art/`: drawing only (palette, hiker, peaks, scenery). No game rules. `paint.ts` is the brush: art is painted once to a texture (`stamp` keeps it, `paint` drops it with its image), never redrawn each frame.
- `src/scenes/`: Phaser scenes, Title → BaseCamp → Climb → Result, and Goodnight when a session winds down.
- `src/ui/`: shared widgets.

## Boundaries

- Style is a watercolour picture book: soft washes, pencil lines, big simple shapes, pale empty sky. All colours from `src/art/palette.ts`; the four fur colours are the owner's choice. References give style only: never copy their shapes, characters or layouts.
- Mountains are real famous peaks with real routes and heights (`src/art/peaks.ts`, `src/game/mountains.ts`). Check a figure before changing it.
- A rule or number that changes in `src/game/` changes in `docs/GDD.md` too.
- Nothing is stored on the player's device (no localStorage, cookies or network calls; a link the player taps, like the real mountain's page, is fine): `src/game/save.ts` is memory only, so every visit starts fresh with 150 coins. Tests reach it through the dev-only `window.__save`.

## How to work

- Least code that solves the task. No unrequested features, no abstractions for one-time code, no handling for cases that can't happen.
- Touch only what the task needs and match the existing style. Search for an existing helper before writing one.
- Comments say why, never what.
- A new game rule gets a unit test that checks behaviour through `src/game/`, not mocks. Never delete or weaken a test to make it pass.
- Done means `npm run check` passed and, for anything visible, the game was looked at in the browser. Say what was not checked.

## Gotchas

- Climb controls: A/D or ←/→ walk, W or ↑ jump, Shift sprint, R sits down or gets up (A/D/W also get up), Q eat, E drink, F first aid, G altitude medicine, L down jacket on/off, S enter a station hut (inside: S shop, bunks, doors; R the table), B bag, M sound on/off, Esc pause, 1/2/3 answer an encounter.
- Static art is drawn once in `create()`, and the trail in 1,000 px stretches as the camera nears them; `stamp` textures outlive a scene, so reload the page after changing one.
- A hidden browser tab throttles `requestAnimationFrame`. In dev, drive the loop by hand with `window.__game.step(time, delta)`.
- TypeScript is 7.x (native). Some lint plugins don't support it yet.
- Vite 8 allows one dev server per project; the Playwright config reuses a running `npm run dev` on :5173.
- Headless Chromium renders WebGL in software, so the smoke test steps the loop in large frames.
