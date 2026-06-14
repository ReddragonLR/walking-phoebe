/**
 * The Walking Phoebe simulation (PRD §5/§6). A `World` owns all mutable game
 * state and advances it one fixed 60 Hz step at a time. It is pure data + math:
 * no DOM, no canvas, no wall-clock, no `Math.random`. Feed it the same seed and
 * the same per-step input and it produces byte-identical results forever, which
 * is what the determinism test and the Playwright scenarios rely on.
 */
import { mulberry32, randRange, pick } from '../util/prng';
import { fnv1a, q } from '../util/hash';
import { TAU, approach, boxOverlap, clamp, sign, type Box } from '../util/math';
import { dayConfig, generateStreet, resetIds } from './streetPlan';
import { entityBox, isPassed, isVisible, playerBox } from './collision';
import {
  DT,
  FIXED_DT_MS,
  PATH_LEFT,
  PATH_RIGHT,
  PATH_CENTER,
  PLAYER_SPEED,
  ACTIVATE_LEAD,
  STUN_MS,
  INVULN_MS,
  STUN_SCROLL,
  SCROLL_MIN,
  SCROLL_MAX,
  SCROLL_ACCEL,
  SPEED_UP,
  SPEED_DOWN,
  BAG_SPEED,
  BAG_LIFETIME_MS,
  BAG_W,
  BAG_H,
  BAG_THROW_AHEAD,
  THROW_COOLDOWN_MS,
  WORLD_W,
  START_AMMO,
  MAX_AMMO,
  BUNDLE_AMMO,
  BIN_CATCH_HH,
  HOUSE_W,
  START_LIVES,
  MAX_LIVES,
  SCORE_DELIVERY,
  SCORE_PRANK,
  SCORE_SHOO,
  SCORE_TREAT,
  SCORE_BONE,
  PENALTY_ANNOY,
  COMBO_MAX,
  COMBO_STEP,
  CORGI_LEAD,
  CORGI_EASE,
  CORGI_W,
  CORGI_H,
  BARK_MIN_MS,
  BARK_MAX_MS,
  BARK_SHOW_MS,
  BARK_TEXTS,
  LUNGE_RANGE,
  LUNGE_MS,
  LUNGE_TUG,
  LEASH_TUG_PLAYER,
  PLAYER_Y,
} from './constants';
import type {
  Bag,
  Command,
  DayConfig,
  Entity,
  InputState,
  ObstacleEntity,
  SimEvent,
  SimEventName,
  Side,
  WorldState,
} from './types';
import { SHOOABLE, EXCITERS } from './types';

let bagId = 1;

function freshState(config: DayConfig, entities: Entity[], friendlyTotal: number): WorldState {
  return {
    config,
    day: config.day,
    dayLength: Math.max(
      config.length,
      entities.length ? entities[entities.length - 1].worldY + 300 : config.length,
    ),
    dist: 0,
    scroll: config.scrollBase,
    targetScroll: config.scrollBase,
    player: {
      x: PATH_CENTER,
      vx: 0,
      facing: 'right',
      walkPhase: 0,
      stunMs: 0,
      invulnMs: 0,
      throwCooldownMs: 0,
      throwAnimMs: 0,
    },
    corgi: {
      x: PATH_CENTER,
      vx: 0,
      walkPhase: 0,
      barking: false,
      barkText: '',
      barkShowMs: 0,
      nextBarkMs: 1800,
      lungeMs: 0,
      lungeDir: 0,
      tailWag: 0,
    },
    bags: [],
    entities,
    score: 0,
    combo: 0,
    bestCombo: 0,
    lives: START_LIVES,
    ammo: START_AMMO,
    deliveries: 0,
    friendlyTotal,
    neighborsActive: friendlyTotal,
    finished: false,
    failReason: '',
    stepIndex: 0,
    prng: mulberry32(config.seed ^ 0x5151),
    events: [],
  };
}

export class World {
  state: WorldState;

  constructor(state: WorldState) {
    this.state = state;
  }

  /** Build the full procedurally-generated street for a day (0-based). */
  static forDay(day: number): World {
    resetIds();
    bagId = 1;
    const config = dayConfig(day);
    const { entities, friendlyTotal } = generateStreet(config);
    return new World(freshState(config, entities, friendlyTotal));
  }

  /** Build a small, fully-controlled world for deterministic E2E/unit tests. */
  static scenario(name: string): World {
    resetIds();
    bagId = 1;
    const config: DayConfig = { ...dayConfig(0), length: 9000 };
    let entities: Entity[] = [];
    let friendly = 0;
    if (name === 'delivery') {
      friendly = 1;
      entities = [houseLit('left', 30, 'friendly'), binFor('left', 30, 1)];
    } else if (name === 'grumpy') {
      entities = [houseLit('left', 30, 'grumpy')];
    } else if (name === 'crash') {
      entities = [coneAt(PATH_CENTER, 0)];
    } else if (name === 'cat') {
      entities = [catAt(PATH_CENTER, 120)];
    } else if (name === 'pickup') {
      entities = [bundleAt(PATH_CENTER, 24)];
    }
    // 'empty' → nothing.
    const st = freshState(config, entities, friendly);
    st.ammo = MAX_AMMO;
    return new World(st);
  }

  // ── selectors ─────────────────────────────────────────────────────────
  get visibleEntities(): Entity[] {
    return this.state.entities.filter((e) => isVisible(e, this.state.dist));
  }

  /** Compact deterministic fingerprint of the world (determinism test, PRD §13). */
  hash(): string {
    const s = this.state;
    const parts: (string | number)[] = [
      q(s.dist),
      q(s.scroll),
      q(s.player.x),
      s.player.stunMs | 0,
      s.player.invulnMs | 0,
      s.score,
      s.combo,
      s.lives,
      s.ammo,
      s.deliveries,
      s.neighborsActive,
      q(s.targetScroll),
      s.bestCombo,
      s.player.throwCooldownMs | 0,
      q(s.corgi.x),
      s.corgi.barking ? 1 : 0,
      s.corgi.lungeMs | 0,
      Math.round(s.corgi.nextBarkMs),
      s.finished ? 1 : 0,
      s.failReason,
      s.stepIndex,
      // The PRNG cursor catches any draw-count divergence on the exact step.
      s.prng.state(),
    ];
    for (const e of s.entities) {
      parts.push(e.kind[0], q(e.x), q(e.worldY));
      if (e.kind === 'bin') parts.push(e.filled ? 1 : 0, e.active ? 1 : 0);
      else if (e.kind === 'house') parts.push(e.windowHit ? 1 : 0);
      else if (e.kind === 'obstacle') parts.push(e.alive ? 1 : 0, e.activated ? 1 : 0);
      else if (e.kind === 'pickup') parts.push(e.taken ? 1 : 0);
    }
    for (const b of s.bags)
      parts.push('b', q(b.x), q(b.worldY), q(b.vx), b.ageMs | 0, b.dead ? 1 : 0);
    return fnv1a(parts.join('|'));
  }

  // ── one fixed step ────────────────────────────────────────────────────
  step(input: InputState, commands: Command[] = []): void {
    const s = this.state;
    s.events = [];
    if (s.finished || s.failReason) return;

    const p = s.player;
    const c = s.corgi;

    // Tick down timers.
    p.stunMs = Math.max(0, p.stunMs - FIXED_DT_MS);
    p.invulnMs = Math.max(0, p.invulnMs - FIXED_DT_MS);
    p.throwCooldownMs = Math.max(0, p.throwCooldownMs - FIXED_DT_MS);
    p.throwAnimMs = Math.max(0, p.throwAnimMs - FIXED_DT_MS);

    // ── Forward pace (up = hurry, down = dawdle) ────────────────────────
    let target = s.config.scrollBase + (input.up ? SPEED_UP : 0) - (input.down ? SPEED_DOWN : 0);
    target = clamp(target, SCROLL_MIN, SCROLL_MAX);
    if (p.stunMs > 0) target = Math.min(target, STUN_SCROLL);
    s.targetScroll = target;
    s.scroll = approach(s.scroll, target, SCROLL_ACCEL * DT);
    s.dist += s.scroll * DT;

    // ── Corgi spots a critter (lunge detection) ─────────────────────────
    this.detectLunge();

    // ── Boy lateral movement (with leash tug during a lunge) ────────────
    if (p.stunMs <= 0) {
      let vx = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * PLAYER_SPEED;
      if (c.lungeMs > 0) vx += c.lungeDir * LEASH_TUG_PLAYER;
      p.vx = vx;
      if (input.left && !input.right) p.facing = 'left';
      else if (input.right && !input.left) p.facing = 'right';
    } else {
      p.vx = 0;
    }
    p.x = clamp(p.x + p.vx * DT, PATH_LEFT, PATH_RIGHT);
    p.walkPhase = (p.walkPhase + (s.scroll * DT) / 42) % 1;

    // ── Throw commands ──────────────────────────────────────────────────
    for (const cmd of commands) {
      if (cmd.type === 'throw') this.throw(cmd.dir);
    }

    // ── Integrate & resolve bags ────────────────────────────────────────
    this.updateBags();

    // ── Integrate obstacles & pickups, resolve player collisions ────────
    this.updateEntities();

    // ── Corgi follow + barking ──────────────────────────────────────────
    this.updateCorgi();
    this.updateBarks();

    // ── Cull what has scrolled past ─────────────────────────────────────
    s.entities = s.entities.filter(
      (e) => !isPassed(e, s.dist) && !(e.kind === 'obstacle' && !e.alive),
    );

    // ── Finish line ─────────────────────────────────────────────────────
    if (!s.finished && s.dist >= s.dayLength) {
      s.finished = true;
      this.emit('finish');
    }

    s.stepIndex++;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
  }

  // ── actions ───────────────────────────────────────────────────────────
  throw(dir: Side): boolean {
    const s = this.state;
    const p = s.player;
    if (p.stunMs > 0 || p.throwCooldownMs > 0 || s.finished || s.failReason) return false;
    if (s.ammo <= 0) {
      this.emit('noAmmo');
      return false;
    }
    s.ammo--;
    p.throwCooldownMs = THROW_COOLDOWN_MS;
    p.throwAnimMs = 180;
    p.facing = dir;
    s.bags.push({
      id: bagId++,
      x: p.x + (dir === 'left' ? -8 : 8),
      worldY: s.dist + BAG_THROW_AHEAD,
      vx: (dir === 'left' ? -1 : 1) * BAG_SPEED,
      ageMs: 0,
      dir,
      dead: false,
    });
    this.emit('throw', { side: dir });
    return true;
  }

  // ── internals ─────────────────────────────────────────────────────────
  private emit(name: SimEventName, extra: Partial<SimEvent> = {}): void {
    this.state.events.push({ name, ...extra });
  }

  private scoreHit(base: number): number {
    const s = this.state;
    s.combo++;
    const mult = 1 + Math.min(s.combo - 1, COMBO_MAX) * COMBO_STEP;
    const pts = Math.round(base * mult);
    s.score += pts;
    return pts;
  }

  private bagBox(b: Bag): Box {
    return { x: b.x, y: b.worldY, hw: BAG_W / 2, hh: BAG_H / 2 };
  }

  private updateBags(): void {
    const s = this.state;
    for (const b of s.bags) {
      if (b.dead) continue;
      b.ageMs += FIXED_DT_MS;
      b.x += b.vx * DT;
      if (this.resolveBag(b)) continue; // hit something
      if (b.ageMs > BAG_LIFETIME_MS || b.x < -24 || b.x > WORLD_W + 24) {
        b.dead = true;
        this.emit('miss');
      }
    }
    s.bags = s.bags.filter((b) => !b.dead);
  }

  /** Returns true if the bag struck a target this step. Precedence: bin → window → critter → splat. */
  private resolveBag(b: Bag): boolean {
    const s = this.state;
    const box = this.bagBox(b);
    // 1) Bins (a clean delivery).
    for (const e of s.entities) {
      if (e.kind !== 'bin' || !e.active || e.filled || e.side !== b.dir) continue;
      const catch_ = { x: e.x, y: e.worldY, hw: e.w / 2 + 5, hh: BIN_CATCH_HH };
      if (boxOverlap(box, catch_)) {
        e.filled = true;
        s.deliveries++;
        const pts = this.scoreHit(SCORE_DELIVERY);
        this.emit('delivery', { amount: pts, side: b.dir });
        b.dead = true;
        return true;
      }
    }
    // 2) House windows.
    for (const e of s.entities) {
      if (e.kind !== 'house' || e.windowHit || e.side !== b.dir) continue;
      const winX = e.x + (e.side === 'left' ? HOUSE_W / 2 - 12 : -(HOUSE_W / 2) + 12);
      const win = { x: winX, y: e.worldY, hw: 18, hh: 22 };
      if (boxOverlap(box, win)) {
        e.windowHit = true;
        b.dead = true;
        if (e.variant === 'grumpy') {
          const pts = this.scoreHit(SCORE_PRANK);
          this.emit('prank', { amount: pts, side: b.dir });
        } else {
          // Annoyed a friendly neighbour → they cancel; their bin is void.
          s.combo = 0;
          s.score = Math.max(0, s.score + PENALTY_ANNOY);
          for (const bin of s.entities) {
            if (bin.kind === 'bin' && bin.houseId === e.id && bin.active) {
              bin.active = false;
              s.neighborsActive = Math.max(0, s.neighborsActive - 1);
            }
          }
          this.emit('annoy', { side: b.dir });
          if (s.neighborsActive <= 0 && s.friendlyTotal > 0) {
            s.failReason = 'neighbors';
            this.emit('fail');
          }
        }
        return true;
      }
    }
    // 3) Critters (shoo for points).
    for (const e of s.entities) {
      if (e.kind !== 'obstacle' || !e.alive || !SHOOABLE.has(e.otype)) continue;
      if (boxOverlap(box, entityBox(e))) {
        e.alive = false;
        const pts = this.scoreHit(SCORE_SHOO);
        this.emit('shoo', { amount: pts });
        b.dead = true;
        return true;
      }
    }
    // 4) Anything else solid → harmless splat (no points, no miss).
    for (const e of s.entities) {
      if (e.kind !== 'obstacle' || !e.alive) continue;
      if (boxOverlap(box, entityBox(e))) {
        b.dead = true;
        return true;
      }
    }
    return false;
  }

  private updateEntities(): void {
    const s = this.state;
    const pBox = playerBox(s);
    for (const e of s.entities) {
      if (e.kind === 'obstacle') {
        if (!e.alive) continue;
        // Stay parked off-screen until we scroll near it. Integrating motion from
        // step 0 made cars cross (and get culled) long before the boy arrived, and
        // let critters drift off the path — so a car/critter does its thing only
        // once it is about to enter the screen near the player.
        if (!e.activated) {
          if (e.worldY - s.dist > ACTIVATE_LEAD) continue;
          e.activated = true;
          e.spawnStep = s.stepIndex; // wander phase starts at zero on appearance
          if (e.otype === 'car') {
            // (re)enter from the correct kerb so the crossing happens on-screen
            e.baseX = e.vx >= 0 ? -e.w : WORLD_W + e.w;
          } else {
            e.baseX = clamp(e.baseX, PATH_LEFT - 40, PATH_RIGHT + 40);
          }
        }
        e.baseX += e.vx * DT;
        e.worldY += e.vy * DT;
        if (e.otype !== 'car') e.baseX = clamp(e.baseX, PATH_LEFT - 40, PATH_RIGHT + 40);
        if (e.wanderAmp > 0) {
          const t = (s.stepIndex - e.spawnStep) * DT;
          e.x = e.baseX + Math.sin(t * e.wanderHz * TAU) * e.wanderAmp;
        } else {
          e.x = e.baseX;
        }
        if (e.otype === 'car' && (e.x < -e.w - 40 || e.x > WORLD_W + e.w + 40)) {
          e.alive = false;
          continue;
        }
        // Crash?
        if (s.player.invulnMs <= 0 && s.player.stunMs <= 0 && boxOverlap(pBox, entityBox(e))) {
          this.crash();
        }
      } else if (e.kind === 'pickup') {
        if (e.taken) continue;
        if (boxOverlap(pBox, entityBox(e))) this.takePickup(e.ptype, e);
      }
    }
  }

  private crash(): void {
    const s = this.state;
    s.lives--;
    s.combo = 0;
    s.player.stunMs = STUN_MS;
    s.player.invulnMs = INVULN_MS;
    this.bark(pick(s.prng, ['Yipe!', 'Yelp!', 'Awoo!']));
    this.emit('crash');
    if (s.lives <= 0) {
      s.failReason = 'lives';
      this.emit('fail');
    }
  }

  private takePickup(ptype: string, e: Entity): void {
    const s = this.state;
    (e as { taken: boolean }).taken = true;
    if (ptype === 'bagBundle') {
      s.ammo = Math.min(MAX_AMMO, s.ammo + BUNDLE_AMMO);
      this.emit('bundle', { amount: BUNDLE_AMMO });
    } else if (ptype === 'treat') {
      s.score += SCORE_TREAT;
      this.emit('pickup', { amount: SCORE_TREAT, text: 'treat' });
    } else if (ptype === 'bone') {
      s.score += SCORE_BONE;
      this.emit('pickup', { amount: SCORE_BONE, text: 'bone' });
    } else if (ptype === 'heart') {
      s.lives = Math.min(MAX_LIVES, s.lives + 1);
      this.emit('extraLife');
    }
  }

  private detectLunge(): void {
    const s = this.state;
    const c = s.corgi;
    const wasLunging = c.lungeMs > 0;
    let nearest: ObstacleEntity | null = null;
    let nearestDy = Infinity;
    for (const e of s.entities) {
      if (e.kind !== 'obstacle' || !e.alive || !EXCITERS.has(e.otype)) continue;
      const dy = e.worldY - s.dist; // ahead of the boy
      if (dy > 0 && dy <= LUNGE_RANGE && dy < nearestDy) {
        nearest = e;
        nearestDy = dy;
      }
    }
    if (nearest) {
      c.lungeMs = LUNGE_MS;
      c.lungeDir = sign(nearest.x - c.x) || (nearest.x < PATH_CENTER ? -1 : 1);
      if (!wasLunging) {
        this.emit('lunge');
        this.bark(pick(s.prng, ['Squirrel!', 'Woof!', 'Bork bork!']));
      }
    } else {
      c.lungeMs = Math.max(0, c.lungeMs - FIXED_DT_MS);
      if (c.lungeMs === 0) c.lungeDir = 0;
    }
  }

  private updateCorgi(): void {
    const s = this.state;
    const c = s.corgi;
    const offset = c.lungeMs > 0 ? c.lungeDir * LUNGE_TUG : 0;
    const targetX = clamp(s.player.x + offset, PATH_LEFT - 30, PATH_RIGHT + 30);
    c.x += (targetX - c.x) * Math.min(1, CORGI_EASE * DT);
    c.walkPhase = (c.walkPhase + (s.scroll * DT) / 38) % 1;
    c.tailWag = (c.tailWag + DT * 7) % TAU;
  }

  private bark(text: string): void {
    const c = this.state.corgi;
    c.barking = true;
    c.barkText = text;
    c.barkShowMs = BARK_SHOW_MS;
    this.emit('bark', { text });
  }

  private updateBarks(): void {
    const s = this.state;
    const c = s.corgi;
    c.nextBarkMs -= FIXED_DT_MS;
    if (c.nextBarkMs <= 0) {
      this.bark(pick(s.prng, BARK_TEXTS as readonly string[]));
      c.nextBarkMs = randRange(s.prng, BARK_MIN_MS, BARK_MAX_MS);
    }
    c.barkShowMs = Math.max(0, c.barkShowMs - FIXED_DT_MS);
    if (c.barkShowMs === 0) c.barking = false;
  }
}

// ── scenario entity helpers ─────────────────────────────────────────────
let scenarioId = 1000;
function sid(): number {
  return scenarioId++;
}
function houseLit(side: Side, worldY: number, variant: 'friendly' | 'grumpy'): Entity {
  return {
    kind: 'house',
    id: side === 'left' ? 1 : sid(),
    side,
    worldY,
    x: side === 'left' ? 78 : 562,
    w: HOUSE_W,
    h: 142,
    variant,
    hue: 40,
    windowHit: false,
  };
}
function binFor(side: Side, worldY: number, houseId: number): Entity {
  return {
    kind: 'bin',
    id: sid(),
    side,
    worldY,
    x: side === 'left' ? 158 : 482,
    w: 34,
    h: 42,
    houseId,
    filled: false,
    active: true,
  };
}
function coneAt(x: number, worldY: number): Entity {
  return mkObstacle('cone', x, worldY, 24, 28);
}
function catAt(x: number, worldY: number): Entity {
  return mkObstacle('cat', x, worldY, 30, 22);
}
function mkObstacle(
  otype: ObstacleEntity['otype'],
  x: number,
  worldY: number,
  w: number,
  h: number,
): ObstacleEntity {
  return {
    kind: 'obstacle',
    id: sid(),
    otype,
    worldY,
    x,
    w,
    h,
    vx: 0,
    vy: 0,
    wanderAmp: 0,
    wanderHz: 0,
    baseX: x,
    spawnStep: 0,
    activated: false,
    alive: true,
    solid: true,
  };
}
function bundleAt(x: number, worldY: number): Entity {
  return { kind: 'pickup', id: sid(), ptype: 'bagBundle', worldY, x, w: 26, h: 26, taken: false };
}

/** Convenience for the renderer/testapi: screen position of the corgi. */
export const CORGI_SCREEN_Y = PLAYER_Y - CORGI_LEAD;
export const CORGI_DIMS = { w: CORGI_W, h: CORGI_H };
