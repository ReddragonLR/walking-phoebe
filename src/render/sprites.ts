/**
 * Vector sprite library (PRD §10). Every character and prop is drawn from
 * primitives — no image assets — so the bundle is tiny and the art is crisp at
 * any DPR. Each function draws at an absolute screen (x, y) and manages its own
 * save/restore. The star of the show is `drawCorgi`: Phoebe is brown-and-white,
 * per the brief.
 */
import type { HouseEntity, BinEntity, ObstacleEntity, PickupEntity, Side } from '../engine/types';

type G = CanvasRenderingContext2D;

// ── palette ──────────────────────────────────────────────────────────
const CORGI_TAN = '#cf8a44';
const CORGI_CREAM = '#fbf3e3';
const CORGI_CREAM_DK = '#ecdcc0';
const NOSE = '#33241b';
const TONGUE = '#ec6f88';

function rrect(g: G, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  // roundRect is in every evergreen browser, but fall back gracefully if absent.
  if (typeof g.roundRect === 'function') g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
}

function ellipse(g: G, x: number, y: number, rx: number, ry: number): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

// ── street ───────────────────────────────────────────────────────────
export function drawStreet(g: G, dist: number, w: number, h: number): void {
  // Lawns.
  g.fillStyle = '#6fae54';
  g.fillRect(0, 0, w, h);
  // Subtle lawn stripes that scroll for a sense of motion.
  g.fillStyle = '#67a44d';
  const stripe = 60;
  const off = ((dist * 0.6) % stripe) - stripe;
  for (let y = off; y < h; y += stripe) g.fillRect(0, y, w, stripe / 2);

  // Sidewalk strips on each side of the road.
  g.fillStyle = '#cdc6b4';
  g.fillRect(188, 0, 24, h);
  g.fillRect(428, 0, 24, h);

  // Road.
  g.fillStyle = '#54585f';
  g.fillRect(212, 0, 216, h);
  // Kerbs.
  g.fillStyle = '#e7e1d2';
  g.fillRect(210, 0, 4, h);
  g.fillRect(426, 0, 4, h);

  // Centre dashes scrolling toward the player.
  g.fillStyle = '#e9d873';
  const dash = 46;
  const gap = 34;
  const period = dash + gap;
  const start = (dist % period) - period;
  for (let y = start; y < h; y += period) {
    rrect(g, 318, y, 6, dash, 3);
    g.fill();
  }

  // Sidewalk expansion-joint lines.
  g.strokeStyle = 'rgba(0,0,0,0.10)';
  g.lineWidth = 2;
  const seg = 70;
  const segOff = (dist % seg) - seg;
  g.beginPath();
  for (let y = segOff; y < h; y += seg) {
    g.moveTo(188, y);
    g.lineTo(212, y);
    g.moveTo(428, y);
    g.lineTo(452, y);
  }
  g.stroke();
}

// ── houses ───────────────────────────────────────────────────────────
export function drawHouse(g: G, e: HouseEntity, sx: number, sy: number): void {
  const friendly = e.variant === 'friendly';
  const w = e.w;
  const h = 96;
  const bodyTop = sy - h / 2;
  const wall = friendly ? `hsl(${e.hue}, 55%, 72%)` : '#8a8d94';
  const roof = friendly ? `hsl(${e.hue}, 45%, 42%)` : '#5b5e66';

  g.save();
  // soft ground shadow
  g.fillStyle = 'rgba(0,0,0,0.12)';
  ellipse(g, sx, sy + h / 2 - 4, w / 2 - 4, 12);
  g.fill();

  // wall
  g.fillStyle = wall;
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 3;
  rrect(g, sx - w / 2, bodyTop, w, h, 6);
  g.fill();
  g.stroke();

  // roof
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(sx - w / 2 - 8, bodyTop + 6);
  g.lineTo(sx, bodyTop - 34);
  g.lineTo(sx + w / 2 + 8, bodyTop + 6);
  g.closePath();
  g.fill();
  g.stroke();

  // door
  g.fillStyle = friendly ? '#7a4a2b' : '#3f4148';
  rrect(g, sx - 12, sy + h / 2 - 34, 24, 34, 4);
  g.fill();
  g.stroke();
  g.fillStyle = '#f3d24e';
  ellipse(g, sx + 6, sy + h / 2 - 17, 2.2, 2.2);
  g.fill();

  // the throwable window faces the path
  const wx = sx + (e.side === 'left' ? w / 2 - 18 : -(w / 2) + 18);
  const wy = sy - 8;
  if (e.windowHit && friendly) {
    g.fillStyle = '#b9c4cc';
    rrect(g, wx - 13, wy - 13, 26, 26, 3);
    g.fill();
    g.stroke();
    g.strokeStyle = '#3a4248';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(wx - 10, wy - 11);
    g.lineTo(wx + 9, wy + 10);
    g.moveTo(wx + 8, wy - 12);
    g.lineTo(wx - 9, wy + 9);
    g.stroke();
  } else if (e.windowHit) {
    // pranked grumpy window — green splat
    g.fillStyle = '#9ec6a0';
    rrect(g, wx - 13, wy - 13, 26, 26, 3);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(58,168,80,0.85)';
    ellipse(g, wx, wy, 9, 8);
    g.fill();
    ellipse(g, wx + 6, wy - 5, 3, 3);
    g.fill();
  } else {
    g.fillStyle = friendly ? '#bfe6f2' : '#46484f';
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 3;
    rrect(g, wx - 13, wy - 13, 26, 26, 3);
    g.fill();
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.3)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(wx, wy - 13);
    g.lineTo(wx, wy + 13);
    g.moveTo(wx - 13, wy);
    g.lineTo(wx + 13, wy);
    g.stroke();
  }

  // friendly homes get a cheerful flowerbox; grumpy ones a frowny mat
  if (friendly) {
    g.fillStyle = '#5d8b3a';
    rrect(g, sx - w / 2 + 6, sy + h / 2 - 10, w - 12, 8, 3);
    g.fill();
    const cols = ['#e8607a', '#f2c14e', '#7ec8e3'];
    for (let i = 0; i < 5; i++) {
      g.fillStyle = cols[i % cols.length];
      ellipse(g, sx - w / 2 + 14 + i * ((w - 28) / 4), sy + h / 2 - 10, 3, 3);
      g.fill();
    }
  } else {
    g.fillStyle = '#5b5e66';
    rrect(g, sx - 16, sy + h / 2 - 5, 32, 7, 2);
    g.fill();
  }
  g.restore();
}

// ── bins (delivery targets) ──────────────────────────────────────────
export function drawBin(g: G, e: BinEntity, sx: number, sy: number): void {
  g.save();
  if (!e.active) g.globalAlpha = 0.45;
  // shadow
  g.fillStyle = 'rgba(0,0,0,0.18)';
  ellipse(g, sx, sy + e.h / 2, e.w / 2, 6);
  g.fill();
  // body
  g.fillStyle = e.active ? '#3aa856' : '#7d8a7e';
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 3;
  rrect(g, sx - e.w / 2, sy - e.h / 2 + 6, e.w, e.h - 6, 5);
  g.fill();
  g.stroke();
  // ribs
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(sx - e.w / 2 + 4, sy);
  g.lineTo(sx + e.w / 2 - 4, sy);
  g.stroke();
  // lid
  g.fillStyle = e.active ? '#2e8c47' : '#6c786d';
  rrect(g, sx - e.w / 2 - 3, sy - e.h / 2, e.w + 6, 10, 4);
  g.fill();
  g.stroke();
  // paw badge
  g.fillStyle = 'rgba(255,255,255,0.85)';
  ellipse(g, sx, sy + 4, 5, 5.5);
  g.fill();
  for (let i = -1; i <= 1; i++) {
    ellipse(g, sx + i * 4.5, sy - 2.5, 1.6, 2);
    g.fill();
  }
  if (e.filled) {
    // a delivered bag pokes out + a sparkle
    g.fillStyle = '#3aa856';
    ellipse(g, sx, sy - e.h / 2 - 2, 8, 6);
    g.fill();
    g.fillStyle = '#fff2a8';
    star(g, sx + e.w / 2 - 2, sy - e.h / 2 - 6, 4);
  }
  g.restore();
}

// ── poop bag projectile ──────────────────────────────────────────────
export function drawBag(g: G, x: number, y: number, age: number): void {
  g.save();
  g.translate(x, y);
  const bob = Math.sin(age / 90) * 3;
  g.translate(0, bob);
  g.rotate(Math.sin(age / 70) * 0.5);
  // shadow
  g.fillStyle = 'rgba(0,0,0,0.18)';
  ellipse(g, 0, 12 - bob, 8, 3);
  g.fill();
  // pouch
  g.fillStyle = '#3aa856';
  g.strokeStyle = '#236b36';
  g.lineWidth = 2;
  ellipse(g, 0, 2, 8, 9);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  ellipse(g, -2.5, -1, 2.5, 3.5);
  g.fill();
  // knotted ears at the top
  g.fillStyle = '#2e8c47';
  g.beginPath();
  g.moveTo(-5, -6);
  g.lineTo(-9, -12);
  g.lineTo(-2, -7);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(5, -6);
  g.lineTo(9, -12);
  g.lineTo(2, -7);
  g.closePath();
  g.fill();
  g.restore();
}

// ── obstacles ────────────────────────────────────────────────────────
export function drawObstacle(g: G, e: ObstacleEntity, sx: number, sy: number): void {
  g.save();
  // shared soft shadow
  g.fillStyle = 'rgba(0,0,0,0.16)';
  ellipse(g, sx, sy + e.h / 2 - 2, e.w / 2 - 2, 6);
  g.fill();
  switch (e.otype) {
    case 'car':
      drawCar(g, e, sx, sy);
      break;
    case 'cat':
      drawCat(g, sx, sy, e.id);
      break;
    case 'dog':
      drawDog(g, sx, sy);
      break;
    case 'squirrel':
      drawSquirrel(g, sx, sy);
      break;
    case 'skater':
      drawSkater(g, sx, sy);
      break;
    case 'bikeKid':
      drawBikeKid(g, sx, sy);
      break;
    case 'soccerKid':
      drawSoccerKid(g, sx, sy);
      break;
    case 'hydrant':
      drawHydrant(g, sx, sy);
      break;
    case 'cone':
      drawCone(g, sx, sy);
      break;
    case 'trashcan':
      drawTrashcan(g, sx, sy);
      break;
    case 'puddle':
      drawPuddle(g, sx, sy);
      break;
    case 'sprinkler':
      drawSprinkler(g, sx, sy);
      break;
  }
  g.restore();
}

const CAR_COLORS = ['#d6493f', '#3f72d6', '#e0a93b', '#48a85e', '#9b59b6', '#e06c9f'];
function drawCar(g: G, e: ObstacleEntity, sx: number, sy: number): void {
  const w = e.w;
  const h = e.h;
  const col = CAR_COLORS[e.id % CAR_COLORS.length];
  g.fillStyle = col;
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 3;
  rrect(g, sx - w / 2, sy - h / 2, w, h, 10);
  g.fill();
  g.stroke();
  // roof/cabin
  g.fillStyle = 'rgba(255,255,255,0.85)';
  rrect(g, sx - w / 4, sy - h / 2 + 6, w / 2, h - 12, 6);
  g.fill();
  g.fillStyle = '#2a2e36';
  rrect(g, sx - w / 4 + 3, sy - h / 2 + 9, w / 2 - 6, h - 18, 4);
  g.fill();
  // wheels
  g.fillStyle = '#23262c';
  for (const dx of [-w / 2 + 12, w / 2 - 12]) {
    rrect(g, sx + dx - 7, sy - h / 2 - 4, 14, 8, 3);
    g.fill();
    rrect(g, sx + dx - 7, sy + h / 2 - 4, 14, 8, 3);
    g.fill();
  }
  // headlights point the way it travels
  g.fillStyle = '#fff3b0';
  const dir = e.vx >= 0 ? 1 : -1;
  ellipse(g, sx + dir * (w / 2 - 2), sy - h / 4, 3, 3);
  g.fill();
  ellipse(g, sx + dir * (w / 2 - 2), sy + h / 4, 3, 3);
  g.fill();
}

function drawCat(g: G, x: number, y: number, id: number): void {
  const col = id % 2 === 0 ? '#6f6f78' : '#d98a3d';
  g.fillStyle = col;
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 2;
  ellipse(g, x, y + 2, 13, 8);
  g.fill();
  // head
  ellipse(g, x, y - 8, 8, 7);
  g.fill();
  // ears
  g.beginPath();
  g.moveTo(x - 7, y - 13);
  g.lineTo(x - 9, y - 20);
  g.lineTo(x - 2, y - 14);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(x + 7, y - 13);
  g.lineTo(x + 9, y - 20);
  g.lineTo(x + 2, y - 14);
  g.closePath();
  g.fill();
  // tail
  g.lineWidth = 4;
  g.strokeStyle = col;
  g.beginPath();
  g.moveTo(x + 11, y + 4);
  g.quadraticCurveTo(x + 22, y + 2, x + 18, y - 8);
  g.stroke();
  // eyes
  g.fillStyle = '#1d6b3a';
  ellipse(g, x - 3, y - 8, 1.6, 2.2);
  g.fill();
  ellipse(g, x + 3, y - 8, 1.6, 2.2);
  g.fill();
}

function drawDog(g: G, x: number, y: number): void {
  g.fillStyle = '#7c5230';
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 2;
  ellipse(g, x, y + 2, 18, 10);
  g.fill();
  ellipse(g, x, y - 9, 10, 8);
  g.fill();
  // floppy ears
  g.fillStyle = '#5e3d22';
  ellipse(g, x - 10, y - 8, 4, 8);
  g.fill();
  ellipse(g, x + 10, y - 8, 4, 8);
  g.fill();
  // snout + nose
  g.fillStyle = '#9a6a40';
  ellipse(g, x, y - 6, 5, 4);
  g.fill();
  g.fillStyle = NOSE;
  ellipse(g, x, y - 9, 2.5, 2);
  g.fill();
  // tail
  g.strokeStyle = '#7c5230';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x + 16, y + 2);
  g.quadraticCurveTo(x + 26, y - 2, x + 22, y - 10);
  g.stroke();
}

function drawSquirrel(g: G, x: number, y: number): void {
  g.fillStyle = '#8a6b4f';
  g.strokeStyle = 'rgba(0,0,0,0.3)';
  g.lineWidth = 1.5;
  // bushy tail
  ellipse(g, x + 9, y - 4, 7, 12);
  g.fill();
  g.stroke();
  // body
  ellipse(g, x - 2, y + 2, 8, 9);
  g.fill();
  // head
  ellipse(g, x - 5, y - 8, 5, 5);
  g.fill();
  g.fillStyle = NOSE;
  ellipse(g, x - 9, y - 9, 1.4, 1.4);
  g.fill();
}

function drawSkater(g: G, x: number, y: number): void {
  // board
  g.fillStyle = '#3a3f47';
  rrect(g, x - 16, y + 10, 32, 6, 3);
  g.fill();
  g.fillStyle = '#1f2228';
  ellipse(g, x - 11, y + 17, 3, 3);
  g.fill();
  ellipse(g, x + 11, y + 17, 3, 3);
  g.fill();
  kid(g, x, y - 4, '#2fa0a8', '#3a2a20');
}

function drawBikeKid(g: G, x: number, y: number): void {
  g.strokeStyle = '#2a2e36';
  g.lineWidth = 3;
  ellipse(g, x - 10, y + 12, 7, 7);
  g.stroke();
  ellipse(g, x + 10, y + 12, 7, 7);
  g.stroke();
  g.beginPath();
  g.moveTo(x - 10, y + 12);
  g.lineTo(x, y + 2);
  g.lineTo(x + 10, y + 12);
  g.moveTo(x, y + 2);
  g.lineTo(x + 6, y - 4);
  g.stroke();
  kid(g, x, y - 6, '#d6493f', '#3a2a20');
}

function drawSoccerKid(g: G, x: number, y: number): void {
  kid(g, x - 4, y - 4, '#e0a93b', '#3a2a20');
  // ball
  g.fillStyle = '#fff';
  g.strokeStyle = '#222';
  g.lineWidth = 1.5;
  ellipse(g, x + 12, y + 12, 7, 7);
  g.fill();
  g.stroke();
  g.fillStyle = '#222';
  ellipse(g, x + 12, y + 12, 2.4, 2.4);
  g.fill();
}

/** Tiny generic kid used by skater/bike/soccer obstacles. */
function kid(g: G, x: number, y: number, shirt: string, hair: string): void {
  g.fillStyle = shirt;
  g.strokeStyle = 'rgba(0,0,0,0.3)';
  g.lineWidth = 2;
  rrect(g, x - 7, y - 4, 14, 16, 5);
  g.fill();
  g.stroke();
  g.fillStyle = '#f0c89a';
  ellipse(g, x, y - 10, 7, 7);
  g.fill();
  g.stroke();
  g.fillStyle = hair;
  g.beginPath();
  g.arc(x, y - 11, 7, Math.PI, 0);
  g.fill();
}

function drawHydrant(g: G, x: number, y: number): void {
  g.fillStyle = '#cf3a32';
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 2;
  rrect(g, x - 7, y - 10, 14, 22, 4);
  g.fill();
  g.stroke();
  g.fillStyle = '#a82c25';
  ellipse(g, x, y - 12, 8, 5);
  g.fill();
  rrect(g, x - 12, y - 4, 6, 6, 2);
  g.fill();
  rrect(g, x + 6, y - 4, 6, 6, 2);
  g.fill();
}

function drawCone(g: G, x: number, y: number): void {
  g.fillStyle = '#ef7d2e';
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y - 14);
  g.lineTo(x + 10, y + 10);
  g.lineTo(x - 10, y + 10);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#fff';
  rrect(g, x - 7, y - 2, 14, 5, 2);
  g.fill();
  g.fillStyle = '#ef7d2e';
  rrect(g, x - 13, y + 10, 26, 5, 2);
  g.fill();
  g.stroke();
}

function drawTrashcan(g: G, x: number, y: number): void {
  g.fillStyle = '#9aa1ab';
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 2;
  rrect(g, x - 11, y - 8, 22, 24, 4);
  g.fill();
  g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.22)';
  for (let i = -1; i <= 1; i++) {
    g.beginPath();
    g.moveTo(x + i * 7, y - 6);
    g.lineTo(x + i * 7, y + 14);
    g.stroke();
  }
  g.fillStyle = '#7d848e';
  rrect(g, x - 13, y - 12, 26, 7, 3);
  g.fill();
  g.stroke();
}

function drawPuddle(g: G, x: number, y: number): void {
  g.fillStyle = 'rgba(86,150,196,0.62)';
  ellipse(g, x, y + 4, 30, 12);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 1.5;
  ellipse(g, x, y + 4, 20, 7);
  g.stroke();
  ellipse(g, x - 6, y + 2, 7, 3);
  g.stroke();
}

function drawSprinkler(g: G, x: number, y: number): void {
  g.fillStyle = '#3a6b3a';
  rrect(g, x - 4, y + 4, 8, 12, 2);
  g.fill();
  g.fillStyle = 'rgba(120,190,235,0.8)';
  for (let i = -2; i <= 2; i++) {
    ellipse(g, x + i * 8, y - 6 - Math.abs(i) * 2, 2.4, 3.4);
    g.fill();
  }
  g.strokeStyle = 'rgba(120,190,235,0.6)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(x, y + 6, 16, Math.PI, 0);
  g.stroke();
}

// ── pickups ──────────────────────────────────────────────────────────
export function drawPickup(g: G, e: PickupEntity, sx: number, sy: number, bob: number): void {
  g.save();
  g.translate(sx, sy + Math.sin(bob) * 3);
  g.fillStyle = 'rgba(0,0,0,0.14)';
  ellipse(g, 0, 16, 12, 4);
  g.fill();
  if (e.ptype === 'bagBundle') {
    g.fillStyle = '#2e8c47';
    g.strokeStyle = '#1d5e30';
    g.lineWidth = 2;
    rrect(g, -11, -10, 22, 20, 5);
    g.fill();
    g.stroke();
    g.fillStyle = '#fbf3e3';
    g.font = 'bold 13px Fredoka, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('+', 0, 1);
  } else if (e.ptype === 'treat') {
    g.fillStyle = '#e0a93b';
    g.strokeStyle = '#a87a1f';
    g.lineWidth = 2;
    ellipse(g, 0, 0, 11, 9);
    g.fill();
    g.stroke();
    g.fillStyle = '#7a5118';
    ellipse(g, -3, -2, 2, 2);
    g.fill();
    ellipse(g, 3, 1, 2, 2);
    g.fill();
  } else if (e.ptype === 'bone') {
    g.fillStyle = '#f3ead2';
    g.strokeStyle = '#c9bd9a';
    g.lineWidth = 2;
    rrect(g, -10, -4, 20, 8, 4);
    g.fill();
    g.stroke();
    for (const dx of [-10, 10]) {
      ellipse(g, dx, -4, 4, 4);
      g.fill();
      g.stroke();
      ellipse(g, dx, 4, 4, 4);
      g.fill();
      g.stroke();
    }
  } else {
    // heart (extra life)
    g.fillStyle = '#e0556f';
    heart(g, 0, 0, 12);
  }
  g.restore();
}

// ── the boy ──────────────────────────────────────────────────────────
export function drawBoy(
  g: G,
  x: number,
  y: number,
  o: { facing: Side; walkPhase: number; throwing: boolean; blink: boolean },
): void {
  if (o.blink) return; // invulnerability flash
  g.save();
  g.translate(x, y);
  const swing = Math.sin(o.walkPhase * Math.PI * 2) * 4;
  // shadow
  g.fillStyle = 'rgba(0,0,0,0.2)';
  ellipse(g, 0, 22, 15, 5);
  g.fill();
  // legs (back view)
  g.fillStyle = '#34507a';
  rrect(g, -8, 8, 7, 16 + swing, 3);
  g.fill();
  rrect(g, 1, 8, 7, 16 - swing, 3);
  g.fill();
  // torso (hoodie)
  g.fillStyle = '#d6493f';
  g.strokeStyle = 'rgba(0,0,0,0.3)';
  g.lineWidth = 2;
  rrect(g, -11, -10, 22, 24, 7);
  g.fill();
  g.stroke();
  // bag strap
  g.strokeStyle = '#3a2a20';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-7, -8);
  g.lineTo(6, 10);
  g.stroke();
  // arms
  g.fillStyle = '#d6493f';
  const dir = o.facing === 'left' ? -1 : 1;
  if (o.throwing) {
    g.save();
    g.translate(dir * 11, -4);
    g.rotate(dir * -0.9);
    rrect(g, -3, -3, 16, 7, 3);
    g.fill();
    g.restore();
  } else {
    rrect(g, -14, -6, 6, 18, 3);
    g.fill();
    rrect(g, 8, -6, 6, 18, 3);
    g.fill();
  }
  // head + hair (back of head)
  g.fillStyle = '#f0c89a';
  ellipse(g, 0, -16, 9, 9);
  g.fill();
  g.fillStyle = '#5a3b22';
  g.beginPath();
  g.arc(0, -17, 9.2, Math.PI * 0.92, Math.PI * 0.08);
  g.fill();
  g.fillStyle = '#5a3b22';
  rrect(g, -9, -19, 18, 7, 4);
  g.fill();
  g.restore();
}

// ── PHOEBE — the brown-and-white corgi ───────────────────────────────
export function drawCorgi(
  g: G,
  x: number,
  y: number,
  o: { walkPhase: number; barking: boolean; lungeDir: number; tailWag: number },
): void {
  g.save();
  g.translate(x, y);
  const lean = o.lungeDir * 0.12;
  g.rotate(lean);
  const step = Math.sin(o.walkPhase * Math.PI * 2) * 3;

  // shadow
  g.fillStyle = 'rgba(0,0,0,0.2)';
  ellipse(g, 0, 16, 22, 6);
  g.fill();

  // back legs (cream)
  g.fillStyle = CORGI_CREAM_DK;
  rrect(g, -15, 8, 7, 10 + step, 3);
  g.fill();
  rrect(g, 8, 8, 7, 10 - step, 3);
  g.fill();

  // tail — fluffy, wagging, white tip
  g.save();
  g.translate(0, 13);
  g.rotate(Math.sin(o.tailWag) * 0.5);
  g.fillStyle = CORGI_TAN;
  ellipse(g, 0, 8, 6, 9);
  g.fill();
  g.fillStyle = CORGI_CREAM;
  ellipse(g, 0, 13, 4, 5);
  g.fill();
  g.restore();

  // body — brown back
  g.fillStyle = CORGI_TAN;
  g.strokeStyle = 'rgba(0,0,0,0.28)';
  g.lineWidth = 2.5;
  ellipse(g, 0, 2, 21, 14);
  g.fill();
  g.stroke();
  // white belly/chest stripe down the middle
  g.fillStyle = CORGI_CREAM;
  ellipse(g, 0, 6, 9, 11);
  g.fill();

  // front legs (cream)
  g.fillStyle = CORGI_CREAM;
  g.strokeStyle = 'rgba(0,0,0,0.22)';
  g.lineWidth = 1.5;
  rrect(g, -12, -6 + 0, 7, 12 - step, 3);
  g.fill();
  g.stroke();
  rrect(g, 5, -6, 7, 12 + step, 3);
  g.fill();
  g.stroke();

  // head (brown) sitting at the front/top
  g.fillStyle = CORGI_TAN;
  g.strokeStyle = 'rgba(0,0,0,0.28)';
  g.lineWidth = 2.5;
  ellipse(g, 0, -15, 13, 12);
  g.fill();
  g.stroke();

  // big upright ears — brown outside, cream inside
  for (const sgn of [-1, 1]) {
    g.fillStyle = CORGI_TAN;
    g.beginPath();
    g.moveTo(sgn * 6, -24);
    g.lineTo(sgn * 13, -34);
    g.lineTo(sgn * 13, -22);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = CORGI_CREAM;
    g.beginPath();
    g.moveTo(sgn * 8, -25);
    g.lineTo(sgn * 11, -31);
    g.lineTo(sgn * 11, -23);
    g.closePath();
    g.fill();
  }

  // white blaze down the face
  g.fillStyle = CORGI_CREAM;
  g.beginPath();
  g.moveTo(0, -25);
  g.lineTo(-4, -8);
  g.lineTo(4, -8);
  g.closePath();
  g.fill();

  // muzzle + nose
  g.fillStyle = CORGI_CREAM;
  ellipse(g, 0, -9, 6, 5);
  g.fill();
  g.fillStyle = NOSE;
  ellipse(g, 0, -12, 2.6, 2);
  g.fill();

  // eyes
  g.fillStyle = NOSE;
  ellipse(g, -5, -16, 2, 2.4);
  g.fill();
  ellipse(g, 5, -16, 2, 2.4);
  g.fill();
  g.fillStyle = '#fff';
  ellipse(g, -5.6, -16.7, 0.8, 0.9);
  g.fill();
  ellipse(g, 4.4, -16.7, 0.8, 0.9);
  g.fill();

  // happy open mouth + tongue when barking
  if (o.barking) {
    g.fillStyle = NOSE;
    g.beginPath();
    g.arc(0, -8, 3.4, 0, Math.PI);
    g.fill();
    g.fillStyle = TONGUE;
    ellipse(g, 0, -6, 2.2, 2.8);
    g.fill();
  }
  g.restore();
}

/** Speech bubble with the bark text, drawn above the corgi. */
export function drawBark(g: G, x: number, y: number, text: string): void {
  g.save();
  g.font = 'bold 15px Bungee, Fredoka, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = Math.max(46, g.measureText(text).width + 20);
  const h = 26;
  const bx = x;
  const by = y - 44;
  g.fillStyle = '#fff';
  g.strokeStyle = '#2d2a26';
  g.lineWidth = 2.5;
  rrect(g, bx - w / 2, by - h / 2, w, h, 9);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(bx - 5, by + h / 2 - 1);
  g.lineTo(bx + 2, by + h / 2 + 9);
  g.lineTo(bx + 6, by + h / 2 - 1);
  g.closePath();
  g.fillStyle = '#fff';
  g.fill();
  g.strokeStyle = '#2d2a26';
  g.stroke();
  g.fillStyle = '#2d2a26';
  g.fillText(text, bx, by);
  g.restore();
}

export function drawLeash(g: G, x1: number, y1: number, x2: number, y2: number): void {
  g.save();
  g.strokeStyle = '#c0392b';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x1, y1);
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2 + 8;
  g.quadraticCurveTo(midX, midY, x2, y2);
  g.stroke();
  g.restore();
}

// ── little helpers ───────────────────────────────────────────────────
function star(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const a2 = a + Math.PI / 5;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.lineTo(x + Math.cos(a2) * r * 0.45, y + Math.sin(a2) * r * 0.45);
  }
  g.closePath();
  g.fill();
}

function heart(g: G, x: number, y: number, s: number): void {
  g.beginPath();
  g.moveTo(x, y + s * 0.35);
  g.bezierCurveTo(x + s, y - s * 0.4, x + s * 0.5, y - s, x, y - s * 0.35);
  g.bezierCurveTo(x - s * 0.5, y - s, x - s, y - s * 0.4, x, y + s * 0.35);
  g.closePath();
  g.fill();
}
