# Days — difficulty design & QA notes (spoilers!)

⚠️ This file documents the _intended_ difficulty curve and the generation
guarantees the engine makes. The game never shows any of this to players. Every
day's street is built deterministically from a single seed: same seed ⇒ same
houses, bins, obstacles, pickups and corgi barks, every time. That is what makes
replays and the determinism test (`World.hash()`, see `src/engine/world.ts`)
byte-identical. No `Math.random` anywhere in `src/engine` or `src/util` — all
jitter comes from the seeded `mulberry32` PRNG, enforced by eslint and a unit
test.

The week runs **Monday → Sunday** (`day` index `0..6`). The whole difficulty
curve is a single pure function: `dayConfig(day)` in
`src/engine/streetPlan.ts`. It clamps `day` to `0..6`, then derives every knob
below by linear formula. `generateStreet(config)` consumes that config to emit
the entity list.

---

## The curve at a glance

`dayConfig(day)` (with `d = clamp(day, 0, 6)`):

| Field            | Formula                                      |
| ---------------- | -------------------------------------------- |
| `seed`           | `0x9e37 + d*0x1f1f1f + 101`                  |
| `length`         | `5200 + d*900`                               |
| `scrollBase`     | `SCROLL_BASE (150) + d*10`                   |
| `friendlyHouses` | `5 + d`                                      |
| `grumpyHouses`   | `3 + d`                                      |
| `obstacleGap`    | `max(MIN_OBSTACLE_GAP+30 (160), 360 - d*26)` |
| `pickupGap`      | `520 - d*18`                                 |
| `carChance`      | `0.18 + d*0.03`                              |
| `obstacleTypes`  | base 5, +2 at d≥1, +2 at d≥2, +2 at d≥3      |

Resolved per day (the real numbers `dayConfig` returns):

| Day | d   | seed (hex / dec)      | length | scrollBase | friendly | grumpy | obstacleGap | pickupGap | carChance | #types |
| --- | --- | --------------------- | ------ | ---------- | -------- | ------ | ----------- | --------- | --------- | ------ |
| Mon | 0   | `0x9e9c` / 40604      | 5200   | 150        | 5        | 3      | 360         | 520       | 0.18      | 5      |
| Tue | 1   | `0x1fbdbb` / 2080187  | 6100   | 160        | 6        | 4      | 334         | 502       | 0.21      | 7      |
| Wed | 2   | `0x3edcda` / 4119770  | 7000   | 170        | 7        | 5      | 308         | 484       | 0.24      | 9      |
| Thu | 3   | `0x5dfbf9` / 6159353  | 7900   | 180        | 8        | 6      | 282         | 466       | 0.27      | 11     |
| Fri | 4   | `0x7d1b18` / 8198936  | 8800   | 190        | 9        | 7      | 256         | 448       | 0.30      | 11     |
| Sat | 5   | `0x9c3a37` / 10238519 | 9700   | 200        | 10       | 8      | 230         | 430       | 0.33      | 11     |
| Sun | 6   | `0xbb5956` / 12278102 | 10600  | 210        | 11       | 9      | 204         | 412       | 0.36      | 11     |

Notes on the columns:

- **length** is the street length in world-units. The finish line is
  `dayLength = max(config.length, worldY_of_last_entity + 300)`, computed in
  `freshState()` (`src/engine/world.ts`). Entities are sorted by `worldY` in
  `generateStreet`, so the last entity may be an obstacle or pickup, not
  necessarily the last house — the `+300` just keeps the finish clear of it.
  Houses (and their bins) are spread evenly across `[START_AHEAD, length - 620]`
  with seeded jitter, so deliveries are interleaved with the obstacle run for the
  whole day rather than packed at the start.
- **scrollBase** is the baseline walking pace (px/s). The player can hurry
  (`+SPEED_UP 110`) or dawdle (`-SPEED_DOWN 58`), always clamped to
  `[SCROLL_MIN 95, SCROLL_MAX 330]`. Sunday's base of 210 means even at a
  dawdle (210−58 = 152) you are moving faster than Monday's full base pace.
- **carChance** is the per-slot probability an obstacle slot spawns a road-
  crossing **car** instead of a `pick()` from `obstacleTypes`. Cars spawn off
  one edge (`-w` or `WORLD_W+w`) and drive across at `randRange(95, 150)` px/s.
- **#types** is the size of `obstacleTypes`, the menu the non-car obstacle is
  picked from.

### Obstacle unlock schedule

The base menu is always present:
`cone`, `trashcan`, `hydrant`, `puddle`, `cat`. Then:

| Unlocks at    | Adds                                        |
| ------------- | ------------------------------------------- |
| **Mon** (d≥0) | cone, trashcan, hydrant, puddle, cat (base) |
| **Tue** (d≥1) | `skater`, `dog`                             |
| **Wed** (d≥2) | `bikeKid`, `sprinkler`                      |
| **Thu** (d≥3) | `soccerKid`, `squirrel`                     |

From Thursday on the full 11-type roster is in play; Fri/Sat/Sun keep the same
roster but tighten `obstacleGap`, widen `carChance`, and lengthen the street.
The _exciter_ critters that make Phoebe lunge are `cat`, `dog`, `squirrel`
(`EXCITERS` in `types.ts`); the same three are `SHOOABLE` for points.

### Reading the placement loop

For a given day, `generateStreet`:

1. Lays out `friendlyHouses + grumpyHouses` houses, alternating `left`/`right`
   side, stepping `HOUSE_SPACING` (220) down each side starting `START_AHEAD`
   (900) in. Friendly/grumpy flags are seeded **Fisher–Yates shuffled** so
   friendlies are spread out, not clustered. Each friendly house also gets a
   **bin** 8 units past it.
2. Drops obstacles down the street from `START_AHEAD + 260` (a warm-up clear
   zone) with a jittered gap `max(MIN_OBSTACLE_GAP, obstacleGap + randRange(-70, 90))`.
3. Drops pickups from `START_AHEAD + 180` with gap `pickupGap + randRange(-60, 90)`,
   weighted **60% bag bundle / 22% treat / 13% bone / 5% heart**.

---

## Generation guarantees

These are the invariants QA relies on. They are enforced by the generator
itself, not by hand-authored data.

### 1. Every street is physically dodgeable (min obstacle gap)

`MIN_OBSTACLE_GAP = 130` world-units. Two independent guards uphold it:

- The per-day `obstacleGap` can never floor below `MIN_OBSTACLE_GAP + 30 = 160`
  (the `max(...)` in `dayConfig`). Even Sunday's nominal `360 - 6*26 = 204`
  stays well above the cap; the cap only ever bites past a hypothetical day 8.
- In the placement loop the candidate spacing is `max(MIN_OBSTACLE_GAP, ...)`,
  **and** a new obstacle is only emitted when `y - prevY >= MIN_OBSTACLE_GAP`.
  So no two obstacles are ever closer than 130 world-units apart in `worldY`,
  regardless of how the jitter rolls.

Why 130 is enough: at the worst legal pace (`SCROLL_MAX = 330` px/s) a 130-unit
gap is ≈ 0.39 s of travel, and the boy moves laterally at `PLAYER_SPEED = 235`
px/s across a path only `PATH_RIGHT − PATH_LEFT = 216` units wide — comfortably
crossable inside one gap. The street also opens with a `START_AHEAD = 900`
clear run plus a `+260` warm-up, and the loop stops `length - 140` short of the
finish, so the player never spawns into or finishes on top of an obstacle.

### 2. A perfect street is always possible (ammo sufficiency)

A "perfect" day means delivering into **every** friendly bin. That needs at
least `friendlyHouses` bags available. The generator guarantees the bags exist:

- The player starts each day with `START_AMMO = 12`, capped at `MAX_AMMO = 24`,
  and each `bagBundle` pickup grants `BUNDLE_AMMO = 6`.
- After placing the weighted pickups, the generator counts the bundles it laid
  and tops up if short:
  `needed = ceil((friendlyHouses + 3 - START_AMMO) / BUNDLE_AMMO)`.
  While `bundles < needed` it injects extra guaranteed `bagBundle` pickups
  (staggered down the left lane). The `+3` is slack so the player can afford a
  few misses or prank-throws and still finish perfect.

In practice the formula only _forces_ extra bundles late in the week: Mon–Fri
have `friendlyHouses + 3 ≤ 12 = START_AMMO`, so `needed = 0` and starting ammo
alone covers the day; Saturday (10 friendly) and Sunday (11 friendly) each force
**1** guaranteed top-up bundle on top of whatever the weighted roll produced.
Because the 60%-weighted bundle drops almost always exceed this, the top-up is a
floor, not the norm — but it makes "perfect is reachable" a hard guarantee the
solvability QA can lean on.

Land them all and you bank `PERFECT_STREET_BONUS = 1200` on top of the
per-delivery (`DELIVERY_BONUS_EACH = 50`) and per-life (`LIFE_BONUS_EACH = 150`)
end-of-day bonuses.

### 3. Determinism

`World.forDay(day)` calls `resetIds()` and reseeds, so entity ids and PRNG
streams are stable across runs. The street RNG is seeded from `config.seed`; the
_gameplay_ RNG (barks, crash yelps) is a separate stream seeded
`config.seed ^ 0x5151` so cosmetic randomness can't desync the street layout.
`World.hash()` folds the whole state — distances quantised via `q()`, scores,
lives, ammo, every entity's position and flags — into one FNV-1a string the
determinism test compares step-for-step.

---

## Deterministic test scenarios — `World.scenario(name)`

For unit and Playwright tests we don't want a full 5000+-unit procedural street;
we want a tiny, fully-controlled world that isolates one mechanic. `World.scenario(name)`
(in `src/engine/world.ts`) builds exactly that. Every scenario:

- starts from `dayConfig(0)` but overrides `length` to **9000** (so nothing
  finishes early while a test drives it),
- sets `ammo = MAX_AMMO` (24) so a test never runs dry mid-assertion,
- uses hand-placed entities with fixed ids (left house id `1`, others from a
  `sid()` counter starting at 1000) and **no wander/velocity** on obstacles, so
  positions are trivially predictable,
- resets ids and `bagId` first, so hashes are stable.

The placements use the static lateral bands from `constants.ts`
(`PATH_CENTER = 320`, left house x `78`, left bin x `158`).

| `name`       | Contents                                                                                       | What it verifies                                                                                                                                                                                                                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `'delivery'` | One **friendly** house (left, worldY 30) **+ its bin** (left, worldY 30). `friendlyTotal = 1`. | A bag thrown `left` lands in the bin: `bin.filled`, `deliveries++`, `+SCORE_DELIVERY (250)` × combo, `delivery` event. Also the happy path for combo/score math and the perfect-street bonus.                                                                                                    |
| `'grumpy'`   | One **grumpy** house (left, worldY 30), no bin. `friendlyTotal = 0`.                           | A bag into the window scores `+SCORE_PRANK (120)` and emits `prank` — and, critically, does **not** trigger the friendly-cancel path. Counterpart to `delivery`.                                                                                                                                 |
| `'crash'`    | A single **cone** parked dead-centre (`PATH_CENTER`, worldY 0).                                | Player–obstacle collision: `lives--`, combo reset, `stunMs = STUN_MS (850)`, `invulnMs = INVULN_MS (1500)`, a yelp bark, `crash` event; and the `fail`/`failReason = 'lives'` path once lives hit 0. The cone is _not_ shooable, so it also checks a bag just splats on it (no points, no miss). |
| `'cat'`      | A single **cat** at `PATH_CENTER`, worldY 120 (an exciter/shooable).                           | Two mechanics at once: (a) the corgi's **lunge** — within `LUNGE_RANGE (165)` ahead, `detectLunge` fires `lunge`, sets `lungeMs`, tugs the leash and barks "Squirrel!/Woof!/Bork bork!"; (b) **shooing** — a bag overlapping the cat kills it for `+SCORE_SHOO (60)` and a `shoo` event.         |
| `'pickup'`   | A single **bag bundle** at `PATH_CENTER`, worldY 24.                                           | Walking over a pickup: `takePickup` grants `+BUNDLE_AMMO (6)` ammo (clamped at `MAX_AMMO`) and emits `bundle`. The template for the other pickup types (treat `+80`, bone `+160`, heart `+1 life`).                                                                                              |
| `'empty'`    | No entities at all.                                                                            | A baseline / control street: scrolling, pacing (`up`/`down`), corgi follow, the periodic **idle bark** schedule (`BARK_MIN_MS 2400`…`BARK_MAX_MS 5600`), and the pure-determinism hash with nothing to collide. Also the "nothing happens, no false positives" guard.                            |

Each scenario is reached the same deterministic way the real days are: build it,
then `step(input, commands)` it frame-by-frame and assert on `state` and the
per-step `events` array (or on `World.hash()` for determinism). When the test
harness is loaded with `?test=1`, these are exposed on `window.__GAME__` for the
Playwright suite to drive headlessly.

---

## Running the day/scenario checks locally

The project's single entry point is the **`justfile`**:

- `just test` — unit tests (`vitest run`): determinism, the no-`Math.random`
  guard, day-config formulas, and the scenario mechanics above.
- `just test-e2e` — Playwright (`playwright test`) against the built game with
  the `?test=1` API.
- `just test-all` / `just check` — both, in the order the deploy gate uses.
- `just deploy` runs `check` first, so a broken day or scenario blocks the
  Firebase Hosting deploy.
