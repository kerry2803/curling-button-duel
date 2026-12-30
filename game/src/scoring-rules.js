// End scoring: only the team closest to the button scores, one per stone inside the rival's best.
import { distanceToButton, isInHouse } from "./sheet-geometry.js";

export function stonesInHouse(stones, team) {
  return stones
    .filter((stone) => !stone.removed && stone.team === team && isInHouse(stone))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
}

export function closestStone(stones) {
  const inHouse = stones.filter((stone) => !stone.removed && isInHouse(stone));
  if (!inHouse.length) return null;
  return inHouse.sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
}

export function scoreEnd(stones) {
  const closest = closestStone(stones);
  if (!closest) return { scoringTeam: null, points: 0, counting: [] };
  const rivalBest = stonesInHouse(stones, closest.team === "you" ? "rival" : "you")[0];
  const limit = rivalBest ? distanceToButton(rivalBest) : Infinity;
  const counting = stonesInHouse(stones, closest.team).filter((stone) => distanceToButton(stone) < limit);
  return { scoringTeam: closest.team, points: counting.length, counting };
}

// Positional value of a board for one team: shot stone, counters, guards, and buried stones.
export function evaluatePosition(stones, team) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.scoringTeam === team) value += result.points * 10;
  if (result.scoringTeam && result.scoringTeam !== team) value -= result.points * 10;
  for (const stone of stones) {
    if (stone.removed) continue;
    const distance = distanceToButton(stone);
    const sign = stone.team === team ? 1 : -1;
    if (isInHouse(stone)) value += sign * Math.max(0, 3.2 - distance * 1.5);
    else if (stone.y > 17.4 && stone.y < 20.4 && Math.abs(stone.x) < 1.1) value += sign * 1.1; // centre guard
    else if (stone.y >= 20.4 && stone.y < 23.2 && Math.abs(stone.x) < 1.83) value += sign * 0.5; // back-house cover
  }
  return value;
}
