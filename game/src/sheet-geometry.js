// Sheet geometry in metres: hack at y=0, house centre (tee) at y=21, play runs toward +y.
export const SHEET = {
  halfWidth: 2.375,
  hackY: 0,
  hogY: 7,
  houseY: 21,
  backY: 23.2,
  houseRadius: 1.83,
  eightFootRadius: 1.22,
  fourFootRadius: 0.61,
  buttonRadius: 0.15,
  stoneRadius: 0.145,
  guardZoneY: 18.2,
};

export function distanceToButton(stone) {
  return Math.hypot(stone.x, stone.y - SHEET.houseY);
}

export function isInHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
}

export function isOutOfPlay(stone) {
  return Math.abs(stone.x) > SHEET.halfWidth + SHEET.stoneRadius || stone.y > SHEET.backY + SHEET.stoneRadius;
}

export function stoppedShortOfHog(stone) {
  return stone.y < SHEET.hogY - SHEET.stoneRadius;
}

export function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}
