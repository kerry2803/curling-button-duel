// AI rival: simulates candidate draws, guards, freezes and takeouts through the real physics,
// scores each resulting board, then adds level-based execution error. Never a random shot.
import { SHEET, distanceToButton, isInHouse } from "./sheet-geometry.js";
import { simulateShot, speedForDistance } from "./stone-physics.js";
import { evaluatePosition } from "./scoring-rules.js";

export const AI_LEVELS = {
  club: { label: "Club", angleError: 0.0062, speedError: 0.085, sweepSkill: 0.45 },
  pro: { label: "Pro", angleError: 0.0034, speedError: 0.05, sweepSkill: 0.75 },
  elite: { label: "Elite", angleError: 0.0018, speedError: 0.028, sweepSkill: 0.95 },
};

function gaussian() {
  let u = 0; let v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Aim a stone so its unswept curl brings it to (targetX, targetY) at the chosen weight.
function aimAtTarget(targetX, targetY, extraSpeed, turn) {
  const distance = Math.hypot(targetX, targetY - SHEET.hackY);
  const speed = speedForDistance(distance) + extraSpeed;
  // Start the line against the curl: the stone breaks toward `turn` late.
  const curlAllowance = turn * 0.95 * Math.min(1, distance / 21);
  const angle = Math.atan2(targetX - curlAllowance, targetY - SHEET.hackY);
  return { angle, speed, turn };
}

export function buildCandidateShots(stones, team, stonesLeft, hasHammer) {
  const candidates = [];
  const rival = team === "you" ? "rival" : "you";
  const rivalInHouse = stones.filter((s) => !s.removed && s.team === rival && isInHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const ownInHouse = stones.filter((s) => !s.removed && s.team === team && isInHouse(s));

  // Draws: button, four-foot edges, and buried spots behind existing cover.
  for (const turn of [-1, 1]) {
    for (const [tx, ty] of [[0, 21], [-0.45, 20.8], [0.45, 20.8], [0, 21.55], [-0.8, 21.3], [0.8, 21.3]]) {
      candidates.push({ kind: "draw", ...aimAtTarget(tx, ty, 0, turn) });
    }
    // Guards: centre guard and corner guards protecting the house.
    for (const [tx, ty] of [[0, 18.6], [-0.85, 19.1], [0.85, 19.1], [0, 19.4]]) {
      candidates.push({ kind: "guard", ...aimAtTarget(tx, ty, 0, turn) });
    }
  }
  // Takeouts and freezes on every rival stone in or near the house.
  for (const target of rivalInHouse.slice(0, 4)) {
    for (const turn of [-1, 1]) {
      candidates.push({ kind: "takeout", ...aimAtTarget(target.x, target.y, 1.55, turn) });
      candidates.push({ kind: "hit-and-roll", ...aimAtTarget(target.x + turn * 0.12, target.y, 1.05, turn) });
      const freezeY = target.y - SHEET.stoneRadius * 2.05;
      candidates.push({ kind: "freeze", ...aimAtTarget(target.x, freezeY, 0.06, turn) });
    }
  }
  // With hammer and the last stone, a blank can be worth more than a forced one.
  if (hasHammer && stonesLeft === 1 && ownInHouse.length === 0 && rivalInHouse.length === 0) {
    candidates.push({ kind: "blank", ...aimAtTarget(0, 24.5, 1.2, 1) });
  }
  return candidates;
}

export function planAiShot(stones, team, stonesLeft, hasHammer, levelKey) {
  const level = AI_LEVELS[levelKey] || AI_LEVELS.pro;
  const candidates = buildCandidateShots(stones, team, stonesLeft, hasHammer);
  let best = null;
  for (const candidate of candidates) {
    const outcome = simulateShot(stones, candidate.angle, candidate.speed, candidate.turn, team);
    let value = evaluatePosition(outcome.stones, team);
    // Small preferences that mirror real strategy: guards early, takeouts when trailing in the house.
    if (candidate.kind === "guard" && stonesLeft > 4) value += 0.7;
    if (candidate.kind === "takeout") value += 0.25;
    if (candidate.kind === "blank") value += 4;
    if (!best || value > best.value) best = { ...candidate, value };
  }
  // Execution error by level: Elite misses by centimetres, Club by a stone or more.
  return {
    kind: best.kind,
    angle: best.angle + gaussian() * level.angleError,
    speed: best.speed * (1 + gaussian() * level.speedError),
    turn: best.turn,
    sweepSkill: level.sweepSkill,
  };
}

// The rival sweeps when its stone is light or curling off line, harder at higher levels.
export function aiShouldSweep(stone, plan, stamina) {
  if (!stone.moving || stamina <= 0.05) return 0;
  const speed = Math.hypot(stone.vx, stone.vy);
  const projectedStopY = stone.y + (speed * speed) / (2 * 0.62);
  const wantsDistance = plan.kind !== "takeout" && projectedStopY < 20.2;
  const curlingOff = Math.abs(stone.x) > 0.85 && stone.y > 14;
  if (wantsDistance || curlingOff) return plan.sweepSkill;
  return 0;
}
