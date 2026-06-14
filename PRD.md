# PRD & Build Prompt — "Walking Phoebe": A Browser Paperboy-Style Dog-Walking Arcade Game

> **How to use this document.** This file is a complete, self-contained prompt for Claude Code. Paste it (or point Claude Code at it) and instruct: _"Build the project described in PRD.md, end to end. Test locally with Playwright as you go, and when the milestones are green, deploy to Google Cloud."_ The PRD doubles as the product specification and the agent's operating brief.

---

## 0. Instructions to the Building Agent (Claude Code)

You are building a browser-based, vertically-scrolling arcade game in the spirit of the classic _Paperboy_ (Atari, 1985) — but reimagined as a boy walking his dog. Work through the **Milestones** in §17 in order. After each milestone:

1. Run the unit tests (`npm test`) and the Playwright E2E tests (`npm run test:e2e`) and make them pass before moving on.
2. Show me a short summary of what was built and the test results.

Operating rules:

- **Build incrementally and keep the app runnable at every milestone.** Never leave the project in a broken state between milestones.
- **Prefer a small number of well-chosen dependencies** (see §4). There is **no physics framework** — this is a hand-rolled arcade scroller, not a rigid-body sim. Do not add Matter.js or any heavy framework.
- **Determinism is a hard requirement** (see §6). No `Math.random()` anywhere in `src/engine` or `src/util`.
- **`just` is the single local entry point** (per `~/Projects/CLAUDE.md`). `just dev` (alias `just up`) starts the whole local stack; the front-end must be exercisable against it with no manual multi-terminal setup.
- **Ask me before anything destructive or outward-facing**: the first cloud deploy, enabling paid GCP/Firebase features, or deleting files you did not create. Local file creation, installing npm deps, and running tests need no confirmation.
- For Firebase auth, if the Firebase CLI is not authenticated you cannot log in for me non-interactively — tell me to run `! firebase login` in the session and continue once it succeeds.
- When you need a value you don't have (Firebase project ID), **ask me once**, then proceed.

---

## 1. Product Summary

**Working title:** Walking Phoebe
**Genre:** 2D top-down vertically-scrolling arcade / score-attack
**Platform:** Web browser (desktop-first, responsive down to tablet). No install.
**Vision:** A boy walks **Phoebe** — a cute **brown-and-white Corgi** — down a suburban street that scrolls toward him from the top of the screen. Instead of a paperboy on a bike lobbing newspapers, the boy strolls the dog and **lobs green poop bags** into the neighbours' bins for points. Phoebe is a character in her own right: she **barks randomly** (seeded, deterministic) and **lunges at cats and squirrels**, tugging the leash and dragging the boy sideways. The street is a gauntlet — dodge cars, cats, dogs, skateboarders, bike kids, soccer kids, hydrants, cones, trash cans, puddles, and sprinklers. Survive **Monday → Sunday** (7 days of rising difficulty), rack up the highest score, and don't lose all your "walks" or all your friendly neighbours.

**Source material (for _feel_, not assets):**

- Wikipedia — _Paperboy_: https://en.wikipedia.org/wiki/Paperboy_(video_game)

> ⚠️ **IP note:** Do **not** copy original _Paperboy_ art, sound, level data, or trademarked names/logos. This is an original homage. Use original or properly-licensed (CC0 / MIT / public-domain) art and audio. The product name in the UI must be our own — **"Walking Phoebe"** — never "Paperboy."

---

## 2. The Core Loop (one continuous walk down the street)

1. A **day** loads (Monday first). The street **scrolls toward the boy** from the top of the screen at a baseline walking pace. The boy is pinned at a fixed screen-y (`PLAYER_Y = 712`) and only moves **laterally** along the path; the world flows past him as `dist` increases.
2. **Phoebe walks ahead on the leash** (`CORGI_LEAD = 64` px in front), tracking the boy's lateral position with a springy ease. She barks at pseudo-random intervals and **lunges** when a cat/dog/squirrel appears within `LUNGE_RANGE = 165` px ahead — yanking herself toward it and tugging the boy sideways (`LEASH_TUG_PLAYER = 70` px/s).
3. The player **steers laterally** (left/right), **adjusts pace** (hurry = up, dawdle = down), and **throws green poop bags** left or right into the world.
4. Bags arc into **bins** (clean delivery, +250), **prank grumpy neighbours' windows** (+120), or **shoo critters** (+60). Smashing a _friendly_ neighbour's window **annoys** them: −200 and that neighbour **cancels** (their bin goes dead forever).
5. The boy **dodges obstacles**. A crash costs a **walk** (life), briefly stuns him, and resets the score combo.
6. Grab **pickups** along the way — bag bundles (ammo), treats, bones, and the rare heart (extra walk).
7. Reach the **finish line** (`dist >= dayLength`) to clear the day, see the **Day-Clear** scoring breakdown, and advance. Survive all **7 days** to win.
8. **Game over** if you run out of walks (`lives <= 0`) **or** lose every friendly neighbour (`neighborsActive <= 0`).

The defining flavor: **a chaotic, comedic street where the dog has a mind of her own.** You're juggling steering, throwing, and a corgi who keeps lunging at squirrels — all while the road throws cars and cones at you.

---

## 3. Goals & Non-Goals

### In scope (v1)

- A deterministic, fixed-timestep arcade engine (60 Hz) driving a vertically-scrolling street (§5, §6).
- **7 days** (Monday→Sunday) of procedurally-generated streets with a rising difficulty curve, all seeded (§9).
- The full **obstacle catalog** (§7) — car, skater, bikeKid, soccerKid, hydrant, cone, trashcan, puddle, sprinkler, cat, dog, squirrel.
- **Phoebe** as a deterministic character: seeded random barking, lunge-at-critter behavior, leash tug on the boy.
- **Throwing** green poop bags (ammo-limited) with delivery / prank / shoo / annoy resolution and a combo multiplier (§8).
- **Pickups**: bag bundles, treats, bones, hearts.
- Lives ("walks"), score, combo, end-of-day bonuses, and two distinct fail conditions.
- HUD (day, score, walks, ammo, combo), menus (title, day-clear, game-over), and `localStorage` high-score persistence.
- Original cartoon visual style + light WebAudio SFX.
- A test API on `window.__GAME__` (only under `?test=1`) for Playwright (§13).
- Full local test suite (Vitest + Playwright) runnable via the `justfile`.
- One-command deploy to **Firebase Hosting**, gated on lint + unit + e2e.

### Out of scope (v1, note as future work)

- Multiplayer / accounts / server-side persistence (everything is client-side).
- Mobile-phone-portrait layout (tablet/desktop only for v1).
- A level editor or custom-street sharing (streets are procedurally generated from a day seed).
- Online leaderboards (high score is `localStorage` only).

---

## 4. Technology Stack (prescribed)

Use this stack. It is chosen for determinism, browser-native delivery, and testability. **No physics library.**

| Concern             | Choice                                                            | Notes                                                                                      |
| ------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Language            | **TypeScript** (strict mode)                                      |                                                                                            |
| Build / dev server  | **Vite**                                                          | Fast HMR; outputs a static `dist/`. Dev port 5173, preview port 4173.                      |
| Simulation          | **Hand-rolled arcade engine** in `src/engine`                     | Fixed 60 Hz step, plain data + math. No Matter.js — it's a scroller, not a rigid-body sim. |
| Rendering           | **HTML5 Canvas 2D**, custom renderer decoupled from the engine    | Reads `WorldState` and draws; interpolates between fixed steps for smooth 60fps.           |
| UI shell            | Plain TypeScript + HTML/CSS                                       | No heavy SPA framework. DOM UI (HUD, menus) sits over the canvas.                          |
| Fonts               | `@fontsource/fredoka`, `@fontsource/bungee`, `@fontsource/caveat` | Bundled, friendly arcade type.                                                             |
| State               | Small hand-rolled emitter / store (`src/store/emitter.ts`)        | No Redux.                                                                                  |
| RNG                 | Seeded **mulberry32** (`src/util/prng.ts`)                        | The _only_ source of randomness; seeded from the day.                                      |
| Unit tests          | **Vitest**                                                        | Determinism, scoring, street generation, collision, no-`Math.random` guard.                |
| E2E / browser tests | **Playwright** (`@playwright/test`)                               | Drives the real app in Chromium via the `?test=1` hooks.                                   |
| Lint/format         | ESLint (`typescript-eslint`) + Prettier                           | A lint rule forbids `Math.random` in `src/engine` and `src/util`.                          |
| Deploy target       | **Firebase Hosting** (Google Cloud)                               | Static delivery, global CDN, free SSL, atomic deploys. See §16.                            |
| Local entry point   | **`justfile`**                                                    | `just dev`/`just up` starts the stack; `just check` is the deploy gate.                    |
| Node version        | Node 20+                                                          | Pinned in `.nvmrc` and `package.json` `engines`.                                           |

---

## 5. Architecture

Keep the layers cleanly separated so each is independently testable. The **engine is pure** (no DOM, no canvas, no wall-clock, no `Math.random`) so it runs head-less in Vitest and is byte-for-byte reproducible.

```
┌──────────────────────────────────────────────────────────┐
│  UI Shell (DOM)                                           │
│  HUD (day · score · walks · ammo · combo) · Title ·       │
│  Day-Clear breakdown · Game-Over · mute toggle            │
└───────────────▲───────────────────────┬───────────────────┘
                │ events                 │ input / commands
┌───────────────┴───────────────────────▼───────────────────┐
│  Game Controller (orchestration / state machine)           │
│  States: Title → Playing → DayClear → (next day | Win) ·   │
│          Playing → GameOver. Drives the fixed-step loop.    │
└───────────────▲───────────────────────┬───────────────────┘
                │ WorldState             │ step(input, commands)
┌───────────────┴────────────┐ ┌─────────▼───────────────────┐
│  Renderer (Canvas 2D)      │ │  Engine (src/engine)        │
│  Pure: WorldState → pixels │ │  World.step() @ 60 Hz       │
│  Interpolated, 60fps       │ │  Boy · Phoebe · bags ·      │
│                            │ │  entities · scoring · events│
└────────────────────────────┘ └─────────────────────────────┘
                                          ▲
                            ┌─────────────┴──────────────┐
                            │  Street generator (data)    │
                            │  dayConfig() + generateStreet│
                            │  seeded mulberry32          │
                            └─────────────────────────────┘
```

**Engine module map (already scaffolded under `src/engine/`):**

- `constants.ts` — every tuning number (timestep, layout, player, corgi, bags, scoring, days). Renderer and tests read the **same** constants the engine does.
- `types.ts` — the whole data model: `WorldState`, `Player`, `Corgi`, `Bag`, the `Entity` union (`HouseEntity | BinEntity | ObstacleEntity | PickupEntity`), `DayConfig`, `SimEvent`, `DayResult`, plus the `EXCITERS` / `SHOOABLE` sets.
- `streetPlan.ts` — `dayConfig(day)` (difficulty knobs) and `generateStreet(config)` (the seeded list of houses, bins, obstacles, pickups).
- `world.ts` — the `World` class: `step(input, commands)`, `throw(dir)`, `hash()`, and the static builders `World.forDay(day)` and `World.scenario(name)`.
- `collision.ts` — box helpers (`playerBox`, `entityBox`, `isVisible`, `isPassed`).
- `loop.ts` — the fixed-timestep accumulator that calls `step()` and hands interpolation factors to the renderer.

**Util (pure, no `Math.random`):** `prng.ts` (mulberry32 + `randInt`/`randRange`/`pick`/`chance`), `math.ts` (`clamp`, `approach`, `boxOverlap`, `sign`, `TAU`), `hash.ts` (`fnv1a`, quantizer `q`).

---

## 6. Engine & Determinism Rules

**Coordinate convention.** The boy is drawn at a fixed screen-y (`PLAYER_Y`) and only moves laterally. `dist` is how far the walk has progressed (world units) and **only grows**. Every entity has a `worldY` — the `dist` value at which it is level with the boy — so its screen-y is `PLAYER_Y + (dist - worldY)`. An entity ahead (`worldY > dist`) is higher up the screen and approaches as `dist` rises. A thrown bag keeps a **fixed** `worldY`, so it is left behind in the world as the boy walks on — exactly how a real throw looks.

- **Fixed timestep.** `TICK_HZ = 60`, `FIXED_DT_MS = 1000/60`, `DT = FIXED_DT_MS/1000`. `loop.ts` uses an accumulator: render at the display refresh rate but step the engine in fixed increments and interpolate render positions between steps. **Never** pass a variable frame delta into `World.step()`.
- **No randomness in the engine.** `Math.random()` is forbidden anywhere in `src/engine` or `src/util`. All jitter — the street layout _and_ Phoebe's "random" barks/lunges — comes from a seeded **mulberry32** PRNG. The world seeds two PRNGs from the day: `mulberry32(config.seed)` builds the street, and `mulberry32(config.seed ^ 0x5151)` lives on `WorldState.prng` to drive in-run barks. This is enforced by an **ESLint rule** _and_ a **unit test** that greps those directories.
- **Determinism test:** the same day (or scenario) plus the same per-step input script must produce a **byte-identical** world after N steps. `World.hash()` returns an FNV-1a fingerprint of the quantized state (dist, scroll, player x, score, combo, lives, ammo, corgi, each entity's key fields, each bag); a Vitest asserts equality across two independent runs.
- **Pace model.** `scroll` (px/s) eases toward `targetScroll` via `approach(..., SCROLL_ACCEL * DT)`. Target = `config.scrollBase` (+`SPEED_UP` if hurrying, −`SPEED_DOWN` if dawdling), clamped to `[SCROLL_MIN, SCROLL_MAX]`. While stunned, pace is forced down to `STUN_SCROLL`.
- **Frozen state.** If `finished` or `failReason` is set, `step()` returns early (the world stops evolving) so the controller can show the appropriate screen.
- **Events out, not effects.** The engine never plays audio or touches the DOM. It pushes `SimEvent`s onto `WorldState.events` each step (`bark`, `throw`, `delivery`, `prank`, `annoy`, `shoo`, `miss`, `crash`, `pickup`, `bundle`, `extraLife`, `lunge`, `noAmmo`, `finish`, `fail`); the controller drains them for SFX/HUD.

---

## 7. Entity & Obstacle Catalog

All sizes are world units (1 unit = 1 canvas px at 1× scale). Lateral bands are fixed: houses sit at `HOUSE_LEFT_X = 78` / `HOUSE_RIGHT_X = 562`, bins at `LEFT_BIN_X = 158` / `RIGHT_BIN_X = 482`, and the walkable path runs `PATH_LEFT = 212` … `PATH_RIGHT = 428` (centre `PATH_CENTER = 320`). World is `WORLD_W = 640` × `WORLD_H = 920`.

### 7.1 The boy (player)

- Fixed screen-y `PLAYER_Y = 712`; `PLAYER_W = 30`, `PLAYER_H = 46`; lateral speed `PLAYER_SPEED = 235` px/s, clamped to the path.
- A crash → `STUN_MS = 850` frozen, then `INVULN_MS = 1500` of immunity.

### 7.2 Phoebe (the corgi) — brown-and-white

- Walks `CORGI_LEAD = 64` px ahead; `CORGI_W = 46`, `CORGI_H = 28`; tracks the boy's x with ease `CORGI_EASE = 9`.
- **Barking:** at a seeded interval between `BARK_MIN_MS = 2400` and `BARK_MAX_MS = 5600`, she barks one of `['Woof!', 'Arf!', 'Bork!', 'Yip!', 'Woof woof!', 'Rrruff!']`, shown for `BARK_SHOW_MS = 950`. Crashes and lunges trigger their own one-off barks (`'Yipe!'`, `'Squirrel!'`, etc.).
- **Lunging:** when a cat/dog/squirrel is within `LUNGE_RANGE = 165` px ahead, she lunges for `LUNGE_MS = 720`, pulling herself `LUNGE_TUG = 52` px toward the critter and dragging the boy `LEASH_TUG_PLAYER = 70` px/s sideways.

### 7.3 Houses & bins (street fixtures, side `left`/`right`)

- **House** (`HouseEntity`, `HOUSE_W = 120` × `HOUSE_H = 142`): `variant` is `'friendly'` or `'grumpy'`, with a seeded `hue` for colour. A `windowHit` latch flips when a bag strikes its window (prank if grumpy, annoy if friendly).
- **Bin** (`BinEntity`, `BIN_W = 34` × `BIN_H = 42`): linked to a friendly house by `houseId`. `filled` flips on a delivery; `active` goes false if its neighbour is annoyed. Catch window is generous (`BIN_CATCH_HH = 44`).

### 7.4 Obstacles (`ObstacleEntity`, `otype` + per-type size)

| `otype`     | size (w×h) | Behaviour                                                                 |
| ----------- | ---------- | ------------------------------------------------------------------------- |
| `car`       | 96×46      | Crosses the whole road from one side at 95–150 px/s; despawns off-screen. |
| `skater`    | 30×42      | Solid mover; lateral wander.                                              |
| `bikeKid`   | 40×46      | Solid mover.                                                              |
| `soccerKid` | 32×42      | Solid mover.                                                              |
| `hydrant`   | 22×30      | Static hazard.                                                            |
| `cone`      | 24×28      | Static hazard.                                                            |
| `trashcan`  | 30×38      | Static hazard.                                                            |
| `puddle`    | 64×28      | Static hazard.                                                            |
| `sprinkler` | 40×38      | Static hazard.                                                            |
| `cat`       | 30×22      | **Exciter** (Phoebe lunges) + **shooable** (bag → +60). Wanders.          |
| `dog`       | 42×28      | Exciter + shooable. Wanders.                                              |
| `squirrel`  | 20×18      | Exciter + shooable. Wanders.                                              |

`EXCITERS = {cat, dog, squirrel}` make Phoebe lunge; `SHOOABLE = {cat, dog, squirrel}` can be shooed for points. Any other live obstacle is **solid**: touching it (when not invulnerable/stunned) costs a walk. A bag that hits a solid non-shooable obstacle is a harmless splat (no points, no miss).

### 7.5 Pickups (`PickupEntity`, `ptype`, all 26×26)

- `bagBundle` → +`BUNDLE_AMMO = 6` ammo (capped at `MAX_AMMO = 24`).
- `treat` → +`SCORE_TREAT = 80` score.
- `bone` → +`SCORE_BONE = 160` score.
- `heart` → +1 walk (capped at `MAX_LIVES = 5`).

### 7.6 Poop bags (the projectile, `Bag`)

- `BAG_SPEED = 520` px/s lateral; `BAG_W = 16` × `BAG_H = 18`; lifetime `BAG_LIFETIME_MS = 1100`; leaves the hand `BAG_THROW_AHEAD = 6` world-y ahead.
- Ammo starts at `START_AMMO = 12`; throwing costs 1 with `THROW_COOLDOWN_MS = 130` between throws. Throwing with no ammo fires a `noAmmo` event.

---

## 8. Scoring

**Per-event base values** (`constants.ts`):

- Delivery into a friendly, active, unfilled bin on the matching side: **+250** (`SCORE_DELIVERY`).
- Prank a **grumpy** neighbour's window: **+120** (`SCORE_PRANK`).
- Shoo a cat/dog/squirrel: **+60** (`SCORE_SHOO`).
- Treat: **+80**, Bone: **+160** (flat, no combo).
- Annoy a **friendly** neighbour's window: **−200** (`PENALTY_ANNOY`), score floored at 0, combo reset, that neighbour's bin deactivated.

**Combo multiplier.** Each bag hit that scores (delivery / prank / shoo) increments `combo`; the multiplier is `1 + min(combo-1, COMBO_MAX=8) * COMBO_STEP=0.2`, so a deep streak pays up to **2.6×**. A crash or an annoy resets the combo to 0. `bestCombo` is tracked for the day-clear screen.

**Bag resolution precedence** (`resolveBag`, first match wins): **bin → window → critter → harmless splat**. Bags only target the side they were thrown toward.

**End-of-day bonuses** (`DayResult`):

- `DELIVERY_BONUS_EACH = 50` per delivery made that day.
- `LIFE_BONUS_EACH = 150` per remaining walk.
- `PERFECT_STREET_BONUS = 1200` if every friendly bin was filled (a perfect street).

**High score** is persisted in `localStorage` (no server).

---

## 9. Day / Difficulty Schema

Days are **0-based internally** (`day 0` = Monday) and there are `TOTAL_DAYS = 7` (`DAY_NAMES = ['Mon'…'Sun']`, `DAY_FULL = ['Monday'…'Sunday']`). `dayConfig(day)` clamps to 0…6 and returns a `DayConfig`:

| Knob             | Formula                     | Effect                                           |
| ---------------- | --------------------------- | ------------------------------------------------ |
| `seed`           | `0x9e37 + d*0x1f1f1f + 101` | Distinct, deterministic street per day.          |
| `length`         | `5200 + d*900`              | Longer streets later in the week.                |
| `scrollBase`     | `SCROLL_BASE(150) + d*10`   | Faster baseline pace later.                      |
| `friendlyHouses` | `5 + d`                     | More deliveries available (and more to protect). |
| `grumpyHouses`   | `3 + d`                     | More prank targets.                              |
| `obstacleGap`    | `max(160, 360 - d*26)`      | Denser hazards later.                            |
| `pickupGap`      | `520 - d*18`                | Slightly more pickups later.                     |
| `carChance`      | `0.18 + d*0.03`             | More crossing cars later.                        |
| `obstacleTypes`  | grows by day (below)        | Variety ramps up.                                |

**Obstacle-type unlocks** (cumulative): base `[cone, trashcan, hydrant, puddle, cat]`; `d>=1` adds `skater, dog`; `d>=2` adds `bikeKid, sprinkler`; `d>=3` adds `soccerKid, squirrel`.

**Street generation** (`generateStreet`, seeded by `config.seed`):

- First content starts `START_AHEAD = 900` units in (a clear warm-up). Obstacles are never closer than `MIN_OBSTACLE_GAP = 130` (so every hazard is dodgeable).
- Houses alternate sides; friendly/grumpy flags are Fisher–Yates shuffled (seeded) so friendlies are spread out. Each friendly house gets a bin at `worldY + 8`.
- Obstacles are placed with `config.obstacleGap ± jitter`; each is a crossing car with probability `carChance`, else a seeded pick from `obstacleTypes`, positioned across the path.
- Pickups skew toward bag bundles (≈60% bundle, 22% treat, 13% bone, 5% heart), with a guarantee of **enough bundles to (in principle) deliver to every friendly house**.
- `dayLength` is `max(config.length, lastHouseY + 380)`; the day clears when `dist >= dayLength`.

**Fail conditions:** `failReason = 'lives'` when `lives <= 0` after a crash; `failReason = 'neighbors'` when `neighborsActive <= 0` (and there were friendlies to begin with). Either ends the run → Game Over.

---

## 10. UI / UX Specification

**Layout (desktop, canvas ~640×920 with letterboxing):**

- **HUD (overlay):** current **day** (e.g. "Monday — Day 1/7"), **score**, **walks** (lives as little dog icons), **ammo** (bag count), and a **combo** indicator that flares on a streak. A floating "+250 / +120 / Combo ×2.0!" toast on scoring events.
- **Play area (canvas):** the scrolling street — houses and bins on both flanks, the path down the middle, the boy near the bottom and Phoebe just ahead on her leash, with a visible leash line. Bark and lunge get speech bubbles ("Woof!", "Squirrel!").
- **Title screen:** product name "Walking Phoebe", Start, high score, brief how-to-play, mute toggle.
- **Day-Clear screen:** the `DayResult` breakdown — deliveries × 50, walks × 150, perfect-street +1200, best combo, running total — then "Next Day".
- **Game-Over screen:** reason ("Out of walks!" / "You've lost the whole neighbourhood!"), final score, new-high-score celebration, "Walk again".

**Controls:**

- **Move:** Arrow keys / WASD left-right (lateral steering).
- **Pace:** Up = hurry, Down = dawdle.
- **Throw:** e.g. `,`/`.` or `Z`/`X` to lob a bag **left**/**right** (queued as a `{type:'throw', dir}` command); `Space` for a quick contextual throw is acceptable.
- **Mute:** `M`. **Pause:** `P`/`Esc`.
- Touch (tablet): on-screen left/right + throw buttons.

**Feel:** snappy and forgiving. The corgi should feel _alive_ — the lunge tug is a real mechanic, not cosmetic. Invulnerability after a crash blinks the boy. Respect `prefers-reduced-motion` (tone down screen shake / toasts).

---

## 11. Visual & Audio Direction

- **Visual:** bright, friendly, lightly cartoonish top-down street — chunky outlines, readable silhouettes, a warm suburban palette. **Phoebe is unmistakably a brown-and-white Corgi**: short legs, long body (`46×28`), big ears, wagging tail (`tailWag` phase). Friendly vs grumpy houses are visually distinct (and not by colour alone — use icons/expressions). Smooth 60fps with interpolation between fixed steps. Bundled fonts: Fredoka (UI), Bungee (headlines), Caveat (bark bubbles).
- **Audio:** light WebAudio SFX for bark, throw, delivery "thunk", prank smash, crash "yipe", pickup chime, combo escalations, day-clear jingle, game-over. Self-generated or CC0/public-domain only. Honor the mute toggle; **no autoplay surprises** (start audio only after the first user interaction).
- **Accessibility:** keyboard-operable; sufficient contrast; never rely on colour alone for friendly/grumpy state; honor `prefers-reduced-motion`.

---

## 12. Project Structure

```
walking-phoebe/
├── PRD.md                  ← this file
├── README.md               ← how to run, test, deploy
├── justfile                ← single local entry point (just dev / up / check / deploy)
├── package.json
├── tsconfig.json
├── vite.config.ts
├── eslint.config.js        ← incl. no-Math.random rule for engine/util
├── .nvmrc                  ← 20
├── firebase.json           ← Hosting config (public: dist, SPA rewrite, cache headers)
├── .firebaserc             ← Firebase project alias (PROJECT_ID)
├── playwright.config.ts    ← webServer: npm run preview (port 4173)
├── index.html
├── public/                 ← static assets (sfx, icons)
├── src/
│   ├── main.ts             ← bootstrap
│   ├── engine/             ← constants · types · streetPlan · world · collision · loop
│   ├── render/             ← canvas renderer + interpolation
│   ├── ui/                 ← HUD, title, day-clear, game-over, input
│   ├── modes/              ← game controller / state machine
│   ├── store/              ← emitter.ts (events) + persistence (localStorage)
│   └── util/               ← prng · math · hash (pure, no Math.random)
├── tests/
│   ├── unit/               ← Vitest
│   └── e2e/                ← Playwright specs
└── scripts/
    └── deploy.sh           ← Firebase deploy helper (PROJECT_ID env/arg)
```

---

## 13. Build, Run & Scripts

**`just` is the single local entry point** (per `~/Projects/CLAUDE.md`). Recipes wrap the npm scripts:

| Recipe                     | Does                                                                            |
| -------------------------- | ------------------------------------------------------------------------------- |
| `just dev` / `just up`     | Install + start the whole local stack (Vite dev server, http://localhost:5173). |
| `just build`               | Type-check + production build to `dist/`.                                       |
| `just preview`             | Build + serve the production build (http://localhost:4173).                     |
| `just test`                | Vitest unit tests (CI mode).                                                    |
| `just test-e2e`            | Playwright E2E (auto-builds + serves preview).                                  |
| `just test-all`            | Unit + e2e.                                                                     |
| `just lint` / `just fmt`   | ESLint / Prettier.                                                              |
| `just check`               | **Deploy gate:** lint + unit + e2e.                                             |
| `just deploy [project_id]` | `check`, then build + deploy to Firebase Hosting.                               |
| `just clean`               | Remove `dist`, `playwright-report`, `test-results`.                             |

**Underlying npm scripts** (names are contractual): `dev`, `build` (`tsc --noEmit && vite build`), `preview` (`vite preview --port 4173 --strictPort`), `test` (`vitest run`), `test:watch`, `test:e2e`, `test:e2e:headed`, `lint` (`eslint .`), `format` (`prettier --write .`), `deploy` (`bash scripts/deploy.sh`).

`README.md` must document each recipe plus prerequisites (Node 20, `just`, Firebase CLI / `firebase-tools`).

---

## 14. Testing Requirements

Testing is part of "done," not an afterthought.

### 14.1 Unit tests (Vitest) — at minimum:

- **Determinism:** `World.forDay(d)` (and `World.scenario(name)`) run twice with an identical per-step input script produce identical `hash()` after N steps (e.g. 600).
- **No-`Math.random` guard:** grep `src/engine` and `src/util` and assert zero `Math.random` occurrences (mirrors the ESLint rule).
- **Street generation:** `generateStreet` yields the expected friendly/grumpy counts; no two obstacles closer than `MIN_OBSTACLE_GAP`; enough bag-bundle pickups to cover the friendly houses; entities sorted by `worldY`.
- **Scoring & combo:** delivery = 250 (×combo multiplier); prank = 120; shoo = 60; annoy = −200 + bin deactivation + combo reset; combo cap at `COMBO_MAX` (≤2.6×).
- **Bag precedence:** a bag over both a bin and a window resolves as a delivery (bin first).
- **Lunge/bark determinism:** with a fixed seed, Phoebe barks/lunges at the same steps every run.
- **Fail conditions:** `lives <= 0` → `failReason='lives'`; losing all friendly neighbours → `failReason='neighbors'`.
- Use `World.scenario('delivery' | 'grumpy' | 'crash' | 'cat' | 'pickup' | 'empty')` for tight, controlled cases.

### 14.2 Playwright E2E — at minimum (run against `npm run preview`):

1. **App boots:** title screen renders; no console errors.
2. **Start a day:** Monday loads; HUD shows day/score/walks/ammo; canvas present.
3. **Throw a bag:** via the test API, throw and assert ammo decrements and a `throw` event fired.
4. **Score a delivery:** drive a controlled delivery (e.g. seed the `delivery` scenario via the test API), assert score jumps by 250 and the bin shows filled.
5. **Crash costs a walk:** force a crash, assert `lives` decrements and the boy is stunned/invulnerable.
6. **Clear a day:** fast-forward `dist` to the finish line, assert the Day-Clear breakdown appears.
7. **Game over:** drain walks (or all neighbours), assert the Game-Over screen and reason.
8. **High-score persistence:** finish a run, reload, assert the high score persisted.

**Test hooks:** expose a minimal API on `window.__GAME__` **only when the page is loaded with `?test=1`** (stripped/guarded otherwise). It must let Playwright: load a specific day or named scenario, push input + throw commands, step the engine N times deterministically, and read `WorldState` (score, lives, ammo, combo, entities, events, `failReason`, `finished`). Document it in `README.md`.

Playwright `webServer` auto-runs `npm run preview` (port 4173). Target Chromium for CI; capture trace/screenshot/video on failure. `test:e2e:headed` for debugging.

---

## 15. Definition of Done (v1 acceptance criteria)

- [ ] `just dev` launches a playable game; `just build` succeeds with **zero TS errors** and **zero ESLint errors**.
- [ ] The full obstacle catalog (§7) and all four pickup types behave per spec; Phoebe barks (seeded) and lunges at critters, tugging the leash.
- [ ] Throwing, the four bag outcomes (delivery/prank/shoo/annoy) with correct precedence, and the combo multiplier all work and match the constants.
- [ ] **7 days** (Monday→Sunday) generate with the rising difficulty curve; both fail conditions and the finish line work; end-of-day bonuses are applied.
- [ ] Determinism verified by test; **no `Math.random`** in `src/engine`/`src/util` (lint + test enforced).
- [ ] HUD, title, day-clear, and game-over screens all functional; high score persists in `localStorage`.
- [ ] All Vitest unit tests and all Playwright E2E specs (§14) pass locally via the `justfile`.
- [ ] `just preview` serves the production build and is playable.
- [ ] Deployed to Firebase Hosting; the public URL loads and is playable; I (the user) can reach it.
- [ ] `README.md` documents run/test/deploy and the `?test=1` test API.

---

## 16. Firebase Deployment (Google Cloud)

**Target: Firebase Hosting** — Google Cloud's purpose-built static/SPA host. It serves the built `dist/` over a **global CDN with edge caching**, **free automatic SSL**, **atomic deploys**, and **instant rollbacks**. A Firebase project _is_ a Google Cloud project. For a fully static browser game this is **cheaper and simpler than Cloud Run** — no per-request compute, no container — and is effectively free at hobby scale.

### 16.1 What the agent must produce

- **`firebase.json`** — `hosting.public = "dist"`, an SPA rewrite of all routes to `/index.html`, and cache headers (long `max-age, immutable` for content-hashed assets; `no-cache` for `index.html`).
- **`.firebaserc`** — default project alias pointing at `PROJECT_ID`.
- **`scripts/deploy.sh`** — builds then deploys; parameterized by `PROJECT_ID` (env var or arg). No Docker/nginx artifacts.
- A "Deploying" section in `README.md` with the exact commands.

### 16.2 Deploy flow (the agent runs this, asking me for `PROJECT_ID` first)

```bash
# 0. One-time setup (I run these myself if needed):
#    ! npm i -g firebase-tools
#    ! firebase login

# 1. Point the CLI at my project
firebase use "$PROJECT_ID"        # first time: firebase use --add

# 2. Build the production bundle (gated on the quality check — see 16.3)
npm run build

# 3. Deploy only Hosting
firebase deploy --only hosting --project "$PROJECT_ID"

# 4. The CLI prints the live URL, e.g. https://$PROJECT_ID.web.app
```

> Prefer a hand-written `firebase.json` so deploys are non-interactive. The `justfile` already wires `just deploy [project_id]` to run the quality gate first.

### 16.3 Pre-deploy gate

**Do not deploy until `just check` passes** — that is `lint` + unit (`test`) + `test-e2e` — **and** `just preview` serves the production build correctly on localhost. Then ask me to confirm the first deploy.

### 16.4 Cost & plan notes

- Firebase Hosting's free **Spark** tier (10 GB stored, ~360 MB/day egress) comfortably covers a hobby game — effectively **$0/month**.
- On **Blaze**, Hosting bills only beyond the free tier with **no compute or per-request charge**; CDN caching keeps egress low. Cheaper than Cloud Run for static delivery.

### 16.5 Post-deploy

- Print the live `*.web.app` URL prominently.
- Add the one-paragraph "Deploying" section to `README.md`.
- Do **not** wire up CI/CD or a custom domain in v1 (note as future work; Firebase **preview channels** are a nice later addition).

---

## 17. Milestones (build in this order; tests green before advancing)

**M1 — Scaffold & harness.**
Vite + TS + ESLint/Prettier scaffold, `justfile`, `package.json` scripts, `.nvmrc`. Empty canvas + page shell. Vitest + Playwright wired with one trivial passing test each (`app boots`). The no-`Math.random` ESLint rule in place. Commit-ready, runnable via `just dev`.

**M2 — Engine + renderer.**
The fixed-step 60 Hz loop (`loop.ts`) with accumulator + interpolated Canvas renderer. Scroll the street past a fixed boy; drop in a few static obstacles. `World.hash()` + the determinism unit test passing. The no-`Math.random` _test_ passing.

**M3 — Player, corgi & throwing.**
Boy lateral steering + pace control; Phoebe follows on the leash, barks (seeded), and lunges at critters with the leash tug. Throw poop bags left/right with ammo + cooldown. `World.scenario(...)` builders. E2E: throw decrements ammo.

**M4 — Targets, collisions & scoring.**
Houses/bins/windows; bag resolution precedence (bin→window→critter→splat); delivery/prank/shoo/annoy with the combo multiplier and friendly-neighbour cancellation; obstacle crash → lose a walk + stun/invuln. Unit tests for each scoring case; E2E: a controlled delivery scores 250.

**M5 — Days, difficulty, pickups & audio.**
Full `dayConfig`/`generateStreet` difficulty curve for all 7 days; pickups (bundle/treat/bone/heart); finish line + both fail conditions + end-of-day `DayResult` bonuses. WebAudio SFX driven by `SimEvent`s; mute toggle. Unit tests for generation invariants.

**M6 — Menus, HUD & persistence.**
Title, Day-Clear breakdown, and Game-Over screens; full HUD (day/score/walks/ammo/combo + toasts); the game-controller state machine; `localStorage` high score. E2E: clear a day, hit game over, verify high-score persistence.

**M7 — Hardening & Firebase deploy.**
Full test pass; accessibility & responsive pass (`prefers-reduced-motion`, contrast, keyboard); verify `just build` + `just preview` serve a correct production build. Add `firebase.json` / `.firebaserc` / `scripts/deploy.sh`. Then (with my go-ahead) deploy to Firebase Hosting and hand me the live URL. Update `README.md`.

After each milestone, report: what was built, test results, and anything you deferred.

---

## 18. Open Questions for the Lord Commander (ask once, then proceed with defaults)

1. **Firebase / GCP project ID** to deploy into? (Needed for §16. Hosting serves from a global CDN — no region to choose.) Default `.firebaserc` alias suggestion: `walking-phoebe`.
2. Any preference on **difficulty tuning** (starting walks, pace ramp) beyond the constants, or should I ship the values in `constants.ts` as-is?
3. **Art direction** — hand-drawn cartoon vs. flat-vector? I'll default to friendly flat-vector with chunky outlines unless you say otherwise.

If I don't answer, use the defaults above (project ID: ask and wait; constants as written; flat-vector art) and keep building everything that doesn't depend on the answer.

---

### Appendix A — Faithfulness checklist (the "feels like Paperboy" test)

- A street scrolls toward a fixed player who steers laterally and throws to the sides. ✔
- Deliveries into friendly targets score big; pranking the grumpy ones scores; harming a friendly _costs_ you (and a neighbour). ✔
- A relentless gauntlet of dodgeable hazards, escalating across days of the week. ✔
- Deterministic from a seed — same day + same inputs ⇒ identical run (replays/tests exact). ✔
- A charming twist all its own: **Phoebe**, a brown-and-white Corgi who barks and lunges at squirrels and tugs you off your line. ✔
