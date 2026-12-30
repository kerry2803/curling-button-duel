// Daily End: a date-seeded layout (guards and counters already out), 4 stones a side,
// you hold the hammer and must beat par. A fresh tactical problem each day, not a famous-shot recreation.

export function dailySeed(date = new Date()) {
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  let hash = 2166136261;
  for (const ch of key) { hash ^= ch.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return { key, seed: hash >>> 0 };
}

function seededRandom(seed) {
  let state = seed || 1;
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822519);
    state = Math.imul(state ^ (state >>> 13), 3266489917);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
}

export function buildDailyEnd(date = new Date()) {
  const { key, seed } = dailySeed(date);
  const rand = seededRandom(seed);
  const side = rand() > 0.5 ? 1 : -1;
  const jitter = (amount) => (rand() - 0.5) * 2 * amount;
  const layout = [
    // Rival shot stone buried behind a centre guard: the problem to solve.
    { team: "rival", x: side * (0.32 + rand() * 0.25), y: 20.75 + jitter(0.18) },
    { team: "rival", x: side * 0.18 + jitter(0.1), y: 18.75 + jitter(0.2) },
    { team: "you", x: -side * (0.75 + rand() * 0.4), y: 21.45 + jitter(0.2) },
    { team: "you", x: -side * 0.55 + jitter(0.12), y: 19.35 + jitter(0.2) },
    { team: "rival", x: -side * (1.15 + rand() * 0.3), y: 20.35 + jitter(0.25) },
  ];
  const par = 2;
  return {
    key,
    layout,
    par,
    stonesEach: 4,
    briefing: `Daily End ${key}: rival sits shot behind a guard. You have hammer and 4 stones — score ${par}+ to beat par.`,
  };
}
