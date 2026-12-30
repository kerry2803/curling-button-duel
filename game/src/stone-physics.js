// Stone physics: ice friction, speed-dependent curl, sweeping, and stone-on-stone collisions.
import { SHEET, isOutOfPlay } from "./sheet-geometry.js";

export const ICE_FRICTION = 0.62; // m/s^2 of deceleration on unswept ice
export const SWEPT_FRICTION_FACTOR = 0.6; // sweeping cuts friction, so the stone runs farther
export const SWEPT_CURL_FACTOR = 0.45; // sweeping also straightens the line
const RESTITUTION = 0.93;
const STOP_SPEED = 0.045;

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, turn: 0, moving: false, removed: false, touched: false };
}

export function launchStone(stone, angleRadians, speed, turn) {
  stone.vx = Math.sin(angleRadians) * speed;
  stone.vy = Math.cos(angleRadians) * speed;
  stone.turn = turn;
  stone.moving = true;
  stone.touched = false;
  return stone;
}

// Curl grows as the stone slows: late break is what makes line choice matter.
export function curlAcceleration(speed, turn, sweepStrength) {
  const lateBreak = Math.min(1.5, Math.max(0.3, 1.65 - speed / 3.4));
  const swept = 1 - sweepStrength * (1 - SWEPT_CURL_FACTOR);
  return turn * 0.085 * lateBreak * swept;
}

export function stepStone(stone, dt, sweepStrength) {
  if (!stone.moving) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed <= STOP_SPEED) { stone.vx = 0; stone.vy = 0; stone.moving = false; return; }
  const friction = ICE_FRICTION * (1 - sweepStrength * (1 - SWEPT_FRICTION_FACTOR));
  const drag = Math.max(0, speed - friction * dt) / speed;
  stone.vx *= drag;
  stone.vy *= drag;
  // Curl acts across the direction of travel.
  const curl = curlAcceleration(speed, stone.turn, sweepStrength);
  stone.vx += (stone.vy / speed) * curl * dt;
  stone.vy -= (stone.vx / speed) * curl * dt;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  if (Math.hypot(stone.vx, stone.vy) <= STOP_SPEED) { stone.vx = 0; stone.vy = 0; stone.moving = false; }
}

// Equal-mass elastic collision with a little energy loss; returns impact speed (0 = no hit).
export function collideStones(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDistance = SHEET.stoneRadius * 2;
  const distance = Math.hypot(dx, dy);
  if (distance === 0 || distance >= minDistance) return 0;
  const nx = dx / distance;
  const ny = dy / distance;
  const overlap = (minDistance - distance) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return 0;
  const impulse = closing * (1 + RESTITUTION) / 2;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.touched = true; b.touched = true;
  if (Math.hypot(a.vx, a.vy) > STOP_SPEED) a.moving = true;
  if (Math.hypot(b.vx, b.vy) > STOP_SPEED) b.moving = true;
  b.turn = a.turn * 0.4;
  return closing;
}

export function stepAllStones(stones, dt, sweepStrength, onImpact) {
  for (const stone of stones) if (!stone.removed) stepStone(stone, dt, sweepStrength);
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i]; const b = stones[j];
      if (a.removed || b.removed) continue;
      if (!a.moving && !b.moving) continue;
      const impact = collideStones(a, b);
      if (impact > 0.12 && onImpact) onImpact(impact, b);
    }
  }
  for (const stone of stones) {
    if (!stone.removed && stone.moving && isOutOfPlay(stone)) {
      stone.removed = true; stone.moving = false; stone.vx = 0; stone.vy = 0;
    }
  }
}

export function anyStoneMoving(stones) {
  return stones.some((stone) => stone.moving && !stone.removed);
}

export function cloneStones(stones) {
  return stones.filter((s) => !s.removed).map((s) => ({ ...s, vx: 0, vy: 0, moving: false }));
}

// Full unswept simulation used for the dotted aim preview and by the AI planner.
export function simulateShot(stones, angleRadians, speed, turn, team) {
  const simStones = cloneStones(stones);
  const thrown = makeStone(team, 0, SHEET.hackY);
  launchStone(thrown, angleRadians, speed, turn);
  simStones.push(thrown);
  const path = [{ x: thrown.x, y: thrown.y }];
  const dt = 1 / 120;
  for (let step = 0; step < 120 * 16 && anyStoneMoving(simStones); step++) {
    stepAllStones(simStones, dt, 0, null);
    if (step % 14 === 0) path.push({ x: thrown.x, y: thrown.y });
  }
  path.push({ x: thrown.x, y: thrown.y });
  return { path, stones: simStones, thrown };
}

// Speed that stops a stone near a target distance on unswept ice.
export function speedForDistance(distance) {
  return Math.sqrt(2 * ICE_FRICTION * Math.max(0.5, distance));
}
