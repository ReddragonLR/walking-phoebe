/**
 * Central tuning for Walking Phoebe (PRD §6/§7). Every magic number the
 * simulation depends on lives here so balance is one file, and so the renderer
 * and tests read the *same* numbers the engine does. All distances are in world
 * units (1 world unit = 1 canvas pixel at 1× scale).
 */

// ── Timestep ──────────────────────────────────────────────────────────
export const TICK_HZ = 60;
export const FIXED_DT_MS = 1000 / TICK_HZ;
export const DT = FIXED_DT_MS / 1000; // seconds per fixed step

// ── World / canvas ────────────────────────────────────────────────────
export const WORLD_W = 640;
export const WORLD_H = 920;

// Lateral layout (world x of each band's centre).
export const HOUSE_LEFT_X = 78;
export const LEFT_BIN_X = 158;
export const PATH_LEFT = 212; // player lateral minimum (centre)
export const PATH_RIGHT = 428; // player lateral maximum (centre)
export const RIGHT_BIN_X = 482;
export const HOUSE_RIGHT_X = 562;
export const PATH_CENTER = (PATH_LEFT + PATH_RIGHT) / 2;

export const HOUSE_W = 120;
export const HOUSE_H = 142;
export const HOUSE_SPACING = 220; // world-units between successive houses on a side

// ── Player (the boy) ──────────────────────────────────────────────────
export const PLAYER_Y = 712; // fixed screen-y where the boy walks
export const PLAYER_W = 30;
export const PLAYER_H = 46;
export const PLAYER_SPEED = 235; // lateral px/s
export const STUN_MS = 850; // frozen after a crash
export const INVULN_MS = 1500; // can't crash again right after

// ── Corgi (Phoebe) ────────────────────────────────────────────────────
export const CORGI_LEAD = 64; // screen-px the corgi walks ahead of the boy
export const CORGI_W = 46;
export const CORGI_H = 28;
export const CORGI_EASE = 9; // how snappily the corgi tracks the boy's x
export const BARK_MIN_MS = 2400;
export const BARK_MAX_MS = 5600;
export const BARK_SHOW_MS = 950;
export const BARK_TEXTS = ['Woof!', 'Arf!', 'Bork!', 'Yip!', 'Woof woof!', 'Rrruff!'] as const;
export const LUNGE_RANGE = 165; // screen-px ahead the corgi spots a cat/squirrel
export const LUNGE_MS = 720;
export const LUNGE_TUG = 52; // lateral pull on the corgi toward the critter
export const LEASH_TUG_PLAYER = 70; // px/s the leash drags the boy during a lunge

// ── Forward scrolling ─────────────────────────────────────────────────
// An obstacle stays parked until it scrolls within this many world units ahead
// of the boy — i.e. just before it enters the top of the screen — and only then
// starts moving/crossing, so cars and critters do their thing on-screen near the
// player instead of crossing (and being culled) while still far off.
export const ACTIVATE_LEAD = PLAYER_Y + 130;

export const SCROLL_BASE = 150; // px/s baseline walking pace
export const SCROLL_MIN = 95;
export const SCROLL_MAX = 330;
export const SCROLL_ACCEL = 300; // px/s² easing toward the target pace
export const SPEED_UP = 110; // added to target when "hurry" held
export const SPEED_DOWN = 58; // subtracted when "dawdle" held
export const STUN_SCROLL = 70; // forced slow pace while stunned

// ── Poop bags (the projectiles) ───────────────────────────────────────
export const BAG_SPEED = 520; // lateral px/s
export const BAG_LIFETIME_MS = 1100;
export const BAG_W = 16;
export const BAG_H = 18;
export const BAG_THROW_AHEAD = 6; // world-y offset so it leaves the hand ahead
export const START_AMMO = 12;
export const MAX_AMMO = 24;
export const BUNDLE_AMMO = 6;
export const THROW_COOLDOWN_MS = 130;

// ── Targets ───────────────────────────────────────────────────────────
export const BIN_W = 34;
export const BIN_H = 42;
export const BIN_CATCH_HH = 44; // generous vertical catch window for deliveries

// ── Lives & scoring ───────────────────────────────────────────────────
export const START_LIVES = 3;
export const MAX_LIVES = 5;

export const SCORE_DELIVERY = 250;
export const SCORE_PRANK = 120; // bag into a grumpy neighbour's window
export const SCORE_SHOO = 60; // bagging a cat/dog/squirrel
export const SCORE_TREAT = 80;
export const SCORE_BONE = 160;
export const PENALTY_ANNOY = -200; // bag into a friendly neighbour's window → they cancel

export const COMBO_MAX = 8;
export const COMBO_STEP = 0.2; // multiplier grows 0.2 per stacked hit
export const PERFECT_STREET_BONUS = 1200;
export const DELIVERY_BONUS_EACH = 50; // end-of-day per delivery
export const LIFE_BONUS_EACH = 150; // end-of-day per remaining life

// ── Days of the week ──────────────────────────────────────────────────
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const DAY_FULL = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;
export const TOTAL_DAYS = DAY_NAMES.length;
