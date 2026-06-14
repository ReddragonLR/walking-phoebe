# Mechanics Reference — entities, coordinates & tuning

Every magic number the simulation depends on lives in one file,
`src/engine/constants.ts`, so balance is one place and the renderer/tests read
the _same_ numbers the engine does. Entity shapes are in `src/engine/types.ts`;
the step logic is in `src/engine/world.ts`; the street is built in
`src/engine/streetPlan.ts`. This doc quotes the real values from those files.

1 world unit = 1 canvas pixel at 1× scale. The sim runs a fixed **60 Hz**
(`TICK_HZ = 60`, `FIXED_DT_MS = 1000/60`, `DT = 1/60 s`); rendering interpolates.

## Coordinate convention (PRD §6)

The street is a _vertical scroller_, not a free 2-D world. There are three
distinct vertical quantities — keep them straight:

| Quantity  | Meaning                                                                                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dist`    | How far the walk has progressed, in world units. **Only ever grows** (`dist += scroll·DT` each step). The boy lives at `worldY === dist`.                                                                                |
| `worldY`  | The `dist` value at which an entity is _level with the boy_. Fixed for all entities — cars/critters move only laterally (via `vx` + a seeded x-wander); `vy` exists for future worldY drift but is currently always `0`. |
| `screenY` | Where it draws: `screenY(worldY, dist) = PLAYER_Y + (dist − worldY)`. An entity ahead (`worldY > dist`) is higher up the screen and descends toward the boy as `dist` rises.                                             |

The boy is drawn at a **fixed** screen-y `PLAYER_Y = 712` and only moves
laterally. A thrown bag keeps a fixed `worldY`, so it is _left behind in the
world_ as the boy walks on — exactly how a real throw looks. The visible window
is `−120 … PLAYER_Y+260+120` (`isVisible`); entities are culled once
`screenY > PLAYER_Y + 320` (`isPassed`).

Lateral layout (world-x of each band's centre):

| Band                  | x   | const           |
| --------------------- | --- | --------------- |
| Left house            | 78  | `HOUSE_LEFT_X`  |
| Left bin              | 158 | `LEFT_BIN_X`    |
| Path min (boy centre) | 212 | `PATH_LEFT`     |
| Path centre           | 320 | `PATH_CENTER`   |
| Path max (boy centre) | 428 | `PATH_RIGHT`    |
| Right bin             | 482 | `RIGHT_BIN_X`   |
| Right house           | 562 | `HOUSE_RIGHT_X` |

Canvas is `WORLD_W = 640` × `WORLD_H = 920`. Houses are `120 × 142`
(`HOUSE_W`/`HOUSE_H`), spaced `220` apart per side (`HOUSE_SPACING`).

## The boy (player)

| Property          | Value                  | const                      |
| ----------------- | ---------------------- | -------------------------- |
| Sprite size       | 30 × 46                | `PLAYER_W` / `PLAYER_H`    |
| Collision box     | 30 × 36 (hw 15, hh 18) | `playerBox`                |
| Lateral speed     | 235 px/s               | `PLAYER_SPEED`             |
| Lateral clamp     | 212 … 428              | `PATH_LEFT` / `PATH_RIGHT` |
| Crash stun        | 850 ms frozen          | `STUN_MS`                  |
| Post-crash invuln | 1500 ms                | `INVULN_MS`                |

While stunned the boy can't steer (`vx = 0`) and forward pace is forced down to
`STUN_SCROLL = 70`; he can't be crashed again until `invulnMs` runs out. A crash
also zeroes the combo and makes Phoebe yelp (`Yipe!`/`Yelp!`/`Awoo!`, seeded).

## Phoebe (the corgi)

Brown-and-white corgi, `46 × 28` (`CORGI_W`/`CORGI_H`), walking
`CORGI_LEAD = 64` screen-px **ahead** of the boy (`CORGI_SCREEN_Y = PLAYER_Y −
CORGI_LEAD = 648`). She eases toward the boy's x each step at
`CORGI_EASE = 9` (`c.x += (targetX − c.x)·min(1, 9·DT)`), clamped to
`PATH_LEFT−30 … PATH_RIGHT+30`.

**Random barks (seeded).** A countdown `nextBarkMs` starts at 1800; when it
hits 0 she barks one of `BARK_TEXTS` — `Woof!`, `Arf!`, `Bork!`, `Yip!`,
`Woof woof!`, `Rrruff!` — picked from the **seeded PRNG**, and the timer
re-rolls uniformly in **`BARK_MIN_MS = 2400` … `BARK_MAX_MS = 5600`**. The
speech bubble shows for `BARK_SHOW_MS = 950` ms. Because the draw is seeded,
the bark stream is byte-identical across replays.

**Lunge at critters.** Each step `detectLunge()` scans for the nearest _alive_
exciter (cat / dog / squirrel, the `EXCITERS` set) **ahead** of the boy within
`LUNGE_RANGE = 165` world-units. If one is found she lunges for
`LUNGE_MS = 720` ms toward it (`lungeDir = sign(critter.x − corgi.x)`):

- The corgi target-x is offset by `lungeDir · LUNGE_TUG` (**52** px) toward the critter.
- The leash drags the **boy** sideways at `lungeDir · LEASH_TUG_PLAYER` (**70** px/s) — you have to fight the tug to stay on course.
- On the _rising edge_ of a lunge she emits `lunge` and barks a seeded
  `Squirrel!` / `Woof!` / `Bork bork!`.

When no exciter is in range `lungeMs` decays by `FIXED_DT_MS` and `lungeDir`
resets to 0.

## Forward scrolling (pace)

The target pace is `scrollBase` adjusted by the held keys, clamped, then eased:

```
target = scrollBase + (Up ? SPEED_UP : 0) − (Down ? SPEED_DOWN : 0)
target = clamp(target, SCROLL_MIN, SCROLL_MAX)
if stunned: target = min(target, STUN_SCROLL)
scroll  → target at SCROLL_ACCEL·DT per step;  dist += scroll·DT
```

| Knob                  | Value                  | const                       |
| --------------------- | ---------------------- | --------------------------- |
| Baseline pace         | 150 px/s (day 0)       | `SCROLL_BASE`               |
| Per-day baseline bump | +10/day → `scrollBase` | `dayConfig`                 |
| Hurry (Up)            | +110 to target         | `SPEED_UP`                  |
| Dawdle (Down)         | −58 to target          | `SPEED_DOWN`                |
| Clamp                 | 95 … 330               | `SCROLL_MIN` / `SCROLL_MAX` |
| Easing                | 300 px/s²              | `SCROLL_ACCEL`              |
| Stun pace cap         | 70                     | `STUN_SCROLL`               |

## Poop bags (the projectiles)

Throwing fires a green poop bag laterally to one `side`. It starts at
`x = player.x ± 8` with a fixed `worldY = dist + BAG_THROW_AHEAD` (6, so it
leaves the hand just ahead) and flies at **`BAG_SPEED = 520`** px/s in the throw
direction. It dies after **`BAG_LIFETIME_MS = 1100`** ms or when it leaves
`−24 … WORLD_W+24` (then emits `miss`). Bag box is `16 × 18`
(`BAG_W`/`BAG_H`). Throw cadence is gated by `THROW_COOLDOWN_MS = 130` ms and a
brief 180 ms throw animation.

A throw with `ammo ≤ 0` emits `noAmmo` and does nothing. Ammo:

|                   | Value | const         |
| ----------------- | ----- | ------------- |
| Start of run      | 12    | `START_AMMO`  |
| Cap               | 24    | `MAX_AMMO`    |
| Per bundle pickup | +6    | `BUNDLE_AMMO` |

**Bag hit precedence** (first match per step wins, in `resolveBag`):
**bin → window → critter → splat**. A bag matches a bin/window only on the
_same side_ as its throw direction.

1. **Bin** — active, unfilled, same side → delivery (see catch window below).
2. **Window** — house not yet hit, same side → prank (grumpy) or annoy (friendly).
3. **Critter** — alive shooable obstacle → shoo (`alive = false`).
4. **Splat** — any other alive solid obstacle → bag dies, _no points and no `miss`_ (harmless).

## Obstacles

Sizes come from `OBSTACLE_SIZES` in `streetPlan.ts`. Every obstacle is `solid`.
"Crashes you" = overlapping the boy's box costs a life (only when not already
stunned/invulnerable). "Excites Phoebe" = it's in the `EXCITERS` set and makes
her lunge. "Shooable" = a bag scores 60 and removes it (the `SHOOABLE` set ==
the exciter set).

| Type        | Size (w×h) | Crashes you | Excites Phoebe | Shooable | Notes                                                                                                                                                                     |
| ----------- | ---------- | ----------- | -------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `car`       | 96 × 46    | ✓           | —              | —        | Crosses the whole road; `baseX` starts off-screen, `vx = ±(95…150)` px/s. Self-culls once well past either edge. Share of obstacles set by `carChance = 0.18 + 0.03/day`. |
| `skater`    | 30 × 42    | ✓           | —              | —        | Appears day ≥ 1.                                                                                                                                                          |
| `bikeKid`   | 40 × 46    | ✓           | —              | —        | Appears day ≥ 2.                                                                                                                                                          |
| `soccerKid` | 32 × 42    | ✓           | —              | —        | Appears day ≥ 3.                                                                                                                                                          |
| `hydrant`   | 22 × 30    | ✓           | —              | —        | Static.                                                                                                                                                                   |
| `cone`      | 24 × 28    | ✓           | —              | —        | Static.                                                                                                                                                                   |
| `trashcan`  | 30 × 38    | ✓           | —              | —        | Static.                                                                                                                                                                   |
| `puddle`    | 64 × 28    | ✓           | —              | —        | Static; wide.                                                                                                                                                             |
| `sprinkler` | 40 × 38    | ✓           | —              | —        | Appears day ≥ 2.                                                                                                                                                          |
| `cat`       | 30 × 22    | ✓           | ✓              | ✓        | Wanders.                                                                                                                                                                  |
| `dog`       | 42 × 28    | ✓           | ✓              | ✓        | Appears day ≥ 1.                                                                                                                                                          |
| `squirrel`  | 20 × 18    | ✓           | ✓              | ✓        | Appears day ≥ 3; smallest.                                                                                                                                                |

Exciters (cat/dog/squirrel) drift laterally (`vx` ∈ −18…18 px/s) and wander on a
seeded sine: `wanderAmp` ∈ 10…26, `wanderHz` ∈ 0.4…0.9, phased off `spawnStep`
so the motion is deterministic. Non-car obstacles spawn on the path at
`x ∈ PATH_LEFT−6 … PATH_RIGHT+6`. The generator never places two obstacles
closer than `MIN_OBSTACLE_GAP = 130` world-units apart, guaranteeing a dodge is
always possible. Mean spacing is `obstacleGap = max(160, 360 − 26/day)` ±
seeded jitter.

## Pickups

All pickups are `26 × 26` and are collected by walking the boy's box over them
(`taken = true`).

| Type        | Effect                              | const / event                 |
| ----------- | ----------------------------------- | ----------------------------- |
| `bagBundle` | +6 ammo (capped at 24)              | `BUNDLE_AMMO`; emits `bundle` |
| `treat`     | +80 score (flat, no combo)          | `SCORE_TREAT`; emits `pickup` |
| `bone`      | +160 score (flat, no combo)         | `SCORE_BONE`; emits `pickup`  |
| `heart`     | +1 life (capped at `MAX_LIVES = 5`) | emits `extraLife`             |

Pickup spawn weighting (per roll `r`): `r<0.6` bundle, `<0.82` treat, `<0.95`
bone, else heart. Mean spacing `pickupGap = 520 − 18/day` ± seeded jitter. The
generator back-fills extra bundles so there is, in principle, always enough ammo
to deliver to every friendly house.

## Bins & the catch window

A friendly house's neighbour gets a `bin` at `worldY = house.worldY + 8`,
`34 × 42` (`BIN_W`/`BIN_H`). A delivery counts when a same-side bag overlaps a
**generous** catch box centred on the bin:

```
catch = { x: bin.x, y: bin.worldY, hw: bin.w/2 + 5, hh: BIN_CATCH_HH }
       = half-width 22, half-height 44   ⇒  44 × 88 px window
```

That vertical slack (`BIN_CATCH_HH = 44`) is deliberately forgiving so a
slightly early/late toss still lands. A bin fills once (`filled = true`); a
filled or inactive bin is ignored. Smashing the **friendly** owner's window
cancels the neighbour and sets their bin `active = false` (see penalty below).

## Houses & windows

Each house has one window box, `36 × 44` px (hw 18, hh 22), inset toward the
path side: `winX = house.x ± (HOUSE_W/2 − 12)`. A same-side bag that hits an
unhit window latches `windowHit = true` and resolves by variant:

- **Grumpy** → **prank**, scores `SCORE_PRANK = 120` (× combo).
- **Friendly** → **annoy**: combo resets to 0, score takes
  `PENALTY_ANNOY = −200` (floored at 0), and every bin linked to that house goes
  `active = false`, dropping `neighborsActive`. If `neighborsActive` reaches 0
  (and you had any friendlies), the day **fails** with reason `neighbors`.

Houses get a deterministic `hue` (`randInt(rng,0,359)`) for the renderer.
Per day: `friendlyHouses = 5 + day`, `grumpyHouses = 3 + day`, placed on
alternating sides and shuffled (seeded Fisher–Yates) so friendlies are spread.

## Lives & scoring

`START_LIVES = 3`, `MAX_LIVES = 5`. Lose all lives → fail (`lives`). Lose all
friendly neighbours → fail (`neighbors`). Reach `dayLength` → `finish`.

**Combo multiplier.** Every _scoring bag hit_ (`scoreHit`) increments `combo`
and multiplies the base by `1 + min(combo−1, COMBO_MAX)·COMBO_STEP`, i.e.
**+0.2 per stacked hit, capped at +8 stacks → ×2.6**. Points are rounded.
The combo resets to 0 on a crash and on annoying a friendly. Treats, bones and
bundles do **not** touch the combo (flat awards).

| Action                    | Base points             | Combo?       | Event      | const            |
| ------------------------- | ----------------------- | ------------ | ---------- | ---------------- |
| Deliver bag into a bin    | **250**                 | ✓            | `delivery` | `SCORE_DELIVERY` |
| Prank a grumpy window     | **120**                 | ✓            | `prank`    | `SCORE_PRANK`    |
| Shoo a cat/dog/squirrel   | **60**                  | ✓            | `shoo`     | `SCORE_SHOO`     |
| Grab a treat              | **80**                  | —            | `pickup`   | `SCORE_TREAT`    |
| Grab a bone               | **160**                 | —            | `pickup`   | `SCORE_BONE`     |
| Smash a _friendly_ window | **−200** (floored at 0) | resets combo | `annoy`    | `PENALTY_ANNOY`  |

**End-of-day bonuses** (shown on the Day-Clear screen, `DayResult`):
`DELIVERY_BONUS_EACH = 50` per delivery, `LIFE_BONUS_EACH = 150` per remaining
life, and `PERFECT_STREET_BONUS = 1200` for a perfect street.

## Days of the week

Seven days, `Mon → Sun` (`DAY_NAMES` / `DAY_FULL`, `TOTAL_DAYS = 7`). Difficulty
scales with the 0-based `day` index in `dayConfig`: longer streets
(`length = 5200 + 900/day`), faster baseline pace (+10/day), denser obstacles
(`obstacleGap` shrinks 26/day), more & nastier obstacle types unlocked by day,
more houses, and a higher `carChance`.

## Determinism

The engine is pure data + math: no DOM, no canvas, no wall-clock, **no
`Math.random`** in `src/engine` or `src/util` (enforced by ESLint _and_ a unit
test). All jitter comes from a seeded **mulberry32** PRNG:

- The street is generated from `config.seed = 0x9e37 + day·0x1f1f1f + 101`
  (`streetPlan.ts`) — same day ⇒ same houses, bins, obstacles, pickups.
- The live world's PRNG is seeded `config.seed ^ 0x5151`, and drives **only**
  the "random" feel: Phoebe's bark choices, the re-rolled bark interval, lunge
  barks, and crash yelps.

Given the same seed and the same per-step `InputState` + `Command` queue, the
sim produces byte-identical results forever. `World.hash()` folds the salient
state (dist, scroll, player, score, combo, lives, ammo, every entity's
position/flags, every bag) through FNV-1a; the determinism test asserts the
hash is stable across replays, and the `?test=1` Test API on `window.__GAME__`
lets Playwright drive exact scenarios (`World.scenario('delivery' | 'grumpy' |
'crash' | 'cat' | 'pickup' | 'empty')`).
