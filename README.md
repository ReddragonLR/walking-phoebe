# Walking Phoebe

A browser arcade game in the spirit of the vertically-scrolling _paperboy_ genre — but
instead of a kid on a bike, a boy walks **Phoebe**, a cute brown-and-white Corgi, down a
neighbourhood street. Lob **green poop bags** into the friendly neighbours' bins, prank
the grumpy houses' windows, and shoo off cats and squirrels — all while Phoebe **barks at
random** (seeded, deterministic) and **lunges on the leash** at every critter she spots.
Dodge cars, skateboarders, bike kids, hydrants and puddles. Survive **Monday → Sunday**,
seven days of rising difficulty.

Built with TypeScript, Vite, and a Canvas2D renderer over an original, dependency-free
fixed-timestep engine. No copyrighted assets, level data or names from the genre's
ancestors are used; the in-product name is **Walking Phoebe**.

## Play
You can play for free [here](https://walking-phoebe-597d4.web.app/)

## Features

- **Seven-day campaign** — Monday through Sunday (`DAY_FULL`), each a longer, denser
  street than the last. Streets get faster, gain new obstacle types, and add more houses
  as the week goes on (`dayConfig`: `length` grows `5200 + day*900`, obstacle types ramp
  from cones/cans/hydrants up through skaters, dogs, bike kids, sprinklers, soccer kids
  and squirrels).
- **Deliveries, pranks and shoos** — land a bag in a friendly **bin** for **250**, into a
  **grumpy** neighbour's window for **120**, or on a cat/dog/squirrel to shoo it for
  **60**. Grab **treats** (80), **bones** (160), **bag bundles** (+6 ammo) and the rare
  **heart** (extra walk). Smash a _friendly_ neighbour's window and they cancel on you:
  **−200** and you lose that neighbour.
- **Combo multiplier** — consecutive scoring hits stack up to ×`(1 + 8*0.2)` before a
  miss or crash resets the chain; a flawless street pays a **1200** perfect-street bonus,
  and each remaining walk and delivery pays out again at day's end.
- **Phoebe feels alive** — she walks `64` px ahead of the boy, wags, barks every
  `2.4–5.6` s with seeded lines ("Woof!", "Arf!", "Bork!", "Yip!"…), and lunges up to
  `165` px ahead at any cat, dog or squirrel — tugging the leash and dragging the boy
  sideways. All of it driven by the seeded PRNG, so it is the same every replay.
- **Deterministic engine** — a fixed-timestep simulation at **60 Hz**; the same seed and
  the same inputs produce a byte-identical run. Replays and tests are exact. There is no
  physics library — it is a hand-written arcade scroller.
- **Lives = walks** — start with `3` walks (max `5`). Lose them all, _or_ lose every
  friendly neighbour, and it's game over.

## Getting started

Prerequisites: **Node 20+** (see `.nvmrc`), npm. Optional:
[`just`](https://github.com/casey/just).

```bash
npm install
npm run dev        # dev server at http://localhost:5173
```

### Single entry point: `just`

A root `justfile` is the canonical local-dev entrypoint. Because the game is fully
client-side, `just dev` (alias `just up`) starts the entire local stack — there are no
backend services to orchestrate. Run `just` with no arguments to list every recipe:

| Recipe                  | What it does                                                                      |
| ----------------------- | --------------------------------------------------------------------------------- |
| `just` / `just default` | List every recipe                                                                 |
| `just install`          | Install dependencies (Node 20+)                                                   |
| `just dev`              | Start the whole local stack (Vite dev server, HMR) at http://localhost:5173       |
| `just up`               | Alias for `just dev`                                                              |
| `just build`            | Type-check + production build to `dist/`                                          |
| `just preview`          | Serve the production build at http://localhost:4173                               |
| `just test`             | Unit tests (Vitest, CI mode)                                                      |
| `just test-e2e`         | Playwright E2E (auto-builds + serves the preview)                                 |
| `just test-all`         | Unit + E2E together                                                               |
| `just lint`             | ESLint                                                                            |
| `just fmt`              | Auto-format (Prettier)                                                            |
| `just check`            | lint + unit + e2e — the pre-deploy gate                                           |
| `just deploy`           | Build (gated on `check`) + Firebase deploy (`just deploy my-project` to override) |
| `just clean`            | Remove `dist/`, `playwright-report/`, `test-results/`                             |

Each recipe wraps the matching npm script below, so either tool works.

## Scripts

| Script                            | What it does                                                         |
| --------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                     | Vite dev server with HMR                                             |
| `npm run build`                   | `tsc --noEmit` type-check + production build to `dist/`              |
| `npm run preview`                 | Serve the production build at http://localhost:4173 (`--strictPort`) |
| `npm test`                        | Vitest unit tests (determinism, street generation, scoring, PRNG)    |
| `npm run test:watch`              | Vitest in watch mode                                                 |
| `npm run test:e2e`                | Playwright end-to-end tests (auto-builds + serves the app)           |
| `npm run test:e2e:headed`         | Same, with a visible browser for debugging                           |
| `npm run lint` / `npm run format` | ESLint / Prettier                                                    |
| `npm run deploy`                  | Test-gated deploy to Firebase Hosting (`scripts/deploy.sh`)          |

## Controls

- **Arrow keys** or **WASD** — move the boy laterally across the path.
- **Up / W** — _hurry_ (speed the walk up); **Down / S** — _dawdle_ (slow it down).
- **Z** or **,** — throw a bag to the **left**; **X** or **.** — throw to the **right**
  (or use the on-screen throw buttons).
- **Space** — throw a bag toward the way the boy is **facing**.
- **P** — pause; **M** — mute.

The boy is locked to a fixed screen-y and only moves side to side; the street scrolls up
to meet him. A thrown bag keeps the world position it left from, so it's left behind as
the walk continues — exactly how a real lob looks.

## Testing

Two layers, both runnable locally via the `justfile` against the locally-served build:

- **Unit (Vitest)** — the deterministic core. Same-seed/same-input runs hash identically
  step-for-step; `generateStreet` is exercised for layout invariants (minimum dodge gaps,
  guaranteed ammo for every friendly house, friendly/grumpy counts); scoring, combo and
  end-of-day bonuses are checked against the constants in `src/engine/constants.ts`; and a
  guard test plus an ESLint rule (`no-restricted-properties` on `src/engine/**` and
  `src/util/**`) prove **`Math.random` never touches simulation code** — all jitter comes
  from the seeded `mulberry32` PRNG in `src/util/prng.ts`.
- **E2E (Playwright)** — boot the served bundle, drive a real day with scripted key input,
  and assert deliveries, pranks, day-clear and game-over flows. The app exposes its test
  hooks on **`window.__GAME__` only when loaded with `?test=1`**, so production builds stay
  clean while tests can step the engine and read world state deterministically.

## Deploying (Firebase Hosting)

One-time setup:

```bash
npm i -g firebase-tools
firebase login
```

Then:

```bash
npm run deploy                          # uses the project in .firebaserc (walking-phoebe-597d4)
PROJECT_ID=my-project npm run deploy    # or override the target project
```

`scripts/deploy.sh` runs the full gate (unit + E2E — set `SKIP_CHECKS=1` to bypass, not
recommended), builds the bundle, and deploys `dist/` to Firebase Hosting (global CDN, SSL,
atomic deploys). The site goes live at **https://walking-phoebe-597d4.web.app** (or
`https://<PROJECT_ID>.web.app`). Config: `firebase.json` (SPA rewrite + immutable
`/assets` cache headers, `no-cache` on `index.html`), `.firebaserc` (default project). CI
(`.github/workflows/ci.yml`) mirrors the same gate and auto-deploys on pushes to `main`.

## Project structure

```
src/
├── engine/     deterministic fixed-step simulation: loop (60 Hz accumulator),
│               constants (all balance/tuning), types (world data model),
│               streetPlan (seeded street generator), collision, world (step + scoring)
├── render/     Canvas2D renderer with interpolation (alpha-blended motion)
├── modes/      game controller / day state machine, title + day-clear flow
├── ui/         HUD, on-screen throw buttons, pause/mute, keyboard input, audio
├── store/      event emitter + persistence (high scores, settings)
└── util/       seeded PRNG (mulberry32), math helpers, hashing
tests/
├── unit/       Vitest suites (determinism, street generation, scoring, PRNG guard)
└── e2e/        Playwright specs (driven via window.__GAME__ under ?test=1)
```

All distances are in world units (1 unit = 1 canvas pixel at 1× scale); the engine runs
head-less in Vitest because it touches no DOM or canvas.

## Future work

- Local two-walk co-op and a daily-seed "street of the day" leaderboard.
- More critters and hazards (geese, ice-cream truck, leaf piles), plus weather that
  changes traction.
- Online high-score backend, per-branch preview channels, and a custom domain.
- Mobile-portrait touch layout and haptics (currently keyboard-first desktop/tablet).
