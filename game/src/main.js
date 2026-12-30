// Button Duel match flow: 8 ends (or the seeded Daily End), alternating stones, hammer,
// drag/keyboard aim with unswept preview, active sweeping with stamina, AI rival turns.
import { SHEET, clamp, distanceToButton, isInHouse, stoppedShortOfHog } from "./sheet-geometry.js";
import { makeStone, launchStone, stepAllStones, anyStoneMoving, simulateShot, speedForDistance } from "./stone-physics.js";
import { scoreEnd, closestStone } from "./scoring-rules.js";
import { planAiShot, aiShouldSweep } from "./ai-shot-planner.js";
import { buildDailyEnd } from "./daily-end.js";
import { VIEW, drawSheet, drawBrushTrail, drawStone, drawAimPreview, drawMinimap } from "./render-sheet.js";
import { unlockAudio, setSoundEnabled, setRumbleLevel, playGraniteClick } from "./sound-effects.js";

const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");
const els = Object.fromEntries(
  ["endLabel", "hammerLabel", "scoreYou", "scoreRival", "stonesYou", "stonesRival", "endsHead", "endsYou",
   "endsRival", "dailyPar", "message", "weightLabel", "weightNeedle", "staminaLabel", "staminaFill",
   "sweepButton", "throwButton", "turnLeft", "turnRight", "modeMatch", "modeDaily", "aiLevel",
   "soundToggle", "newGame", "endOverlay", "overlayTitle", "overlayText", "overlayButton"]
    .map((id) => [id, document.getElementById(id)]),
);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const TIME_SCALE = 1.65;

const state = {
  mode: "match",
  end: 1,
  totalEnds: 8,
  stonesEach: 8,
  hammer: "you",
  stones: [],
  thrown: { you: 0, rival: 0 },
  currentTeam: "rival",
  phase: "aim",
  scores: { you: 0, rival: 0 },
  endScores: [],
  aim: { angle: 0, speed: 5.1, turn: -1, call: "draw" },
  activeStone: null,
  aiPlan: null,
  stamina: 1,
  sweeping: false,
  brushTrail: [],
  cameraY: 19.6,
  counting: new Set(),
  daily: null,
  previewPath: null,
  previewKey: "",
  message: "",
};

function setMessage(text) {
  state.message = text;
  els.message.textContent = text;
}

function stonesLeft(team) {
  return state.stonesEach - state.thrown[team];
}

function aimAtTarget(targetX, targetY, extraSpeed, turn) {
  const distance = Math.hypot(targetX, targetY - SHEET.hackY);
  const curlAllowance = turn * 0.95 * Math.min(1, distance / 21);
  return {
    angle: Math.atan2(targetX - curlAllowance, targetY - SHEET.hackY),
    speed: speedForDistance(distance) + extraSpeed,
  };
}

function applyShotCall(call) {
  state.aim.call = call;
  const rivalBest = closestStone(state.stones.filter((s) => s.team === "rival"));
  let target = { x: 0, y: SHEET.houseY, extra: 0 };
  if (call === "guard") target = { x: 0, y: 18.7, extra: 0 };
  if (call === "freeze") target = rivalBest
    ? { x: rivalBest.x, y: rivalBest.y - SHEET.stoneRadius * 2.05, extra: 0.05 }
    : { x: 0, y: 20.6, extra: 0 };
  if (call === "takeout") target = rivalBest
    ? { x: rivalBest.x, y: rivalBest.y, extra: 1.55 }
    : { x: 0, y: SHEET.houseY, extra: 1.55 };
  Object.assign(state.aim, aimAtTarget(target.x, target.y, target.extra, state.aim.turn));
  document.querySelectorAll("[data-call]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.call === call));
  });
  state.previewKey = "";
  updateMeters();
}

function startMatch() {
  state.mode = "match";
  state.end = 1; state.totalEnds = 8; state.stonesEach = 8;
  state.hammer = Math.random() > 0.5 ? "you" : "rival";
  state.scores = { you: 0, rival: 0 };
  state.endScores = [];
  state.daily = null;
  els.modeMatch.setAttribute("aria-pressed", "true");
  els.modeDaily.setAttribute("aria-pressed", "false");
  els.dailyPar.hidden = true;
  startEnd();
  setMessage(state.hammer === "you"
    ? "You hold the hammer in end 1 — rival throws first. Plan the end, not just the stone."
    : "Rival holds the hammer in end 1, so you throw first. A guard or a draw both play — make them chase.");
}

function startDaily() {
  state.mode = "daily";
  state.daily = buildDailyEnd();
  state.end = 1; state.totalEnds = 1; state.stonesEach = state.daily.stonesEach;
  state.hammer = "you";
  state.scores = { you: 0, rival: 0 };
  state.endScores = [];
  els.modeMatch.setAttribute("aria-pressed", "false");
  els.modeDaily.setAttribute("aria-pressed", "true");
  els.dailyPar.hidden = false;
  els.dailyPar.textContent = `Par: score ${state.daily.par}+ with hammer · 4 stones each · ${state.daily.key}`;
  startEnd(state.daily.layout);
  setMessage(state.daily.briefing + " Rival throws first.");
}

function startEnd(layout = []) {
  state.stones = layout.map((spot) => makeStone(spot.team, spot.x, spot.y));
  state.thrown = { you: 0, rival: 0 };
  state.currentTeam = state.hammer === "you" ? "rival" : "you";
  state.activeStone = null;
  state.aiPlan = null;
  state.brushTrail = [];
  state.counting = new Set();
  state.stamina = 1;
  els.endOverlay.hidden = true;
  applyShotCall("draw");
  beginTurn();
  updateScoreboard();
}

function beginTurn() {
  state.stamina = 1;
  state.sweeping = false;
  updateMeters();
  updateScoreboard();
  if (state.currentTeam === "you") {
    state.phase = "aim";
    state.previewKey = "";
    els.throwButton.disabled = false;
    els.sweepButton.disabled = true;
    const left = stonesLeft("you");
    setMessage(left === 1 && state.hammer === "you"
      ? "Last stone, hammer in hand. Drag to aim — dotted line is the unswept path; sweep to stretch it."
      : `Your stone (${left} left this end). Drag for line + weight, release to throw.`);
  } else {
    state.phase = "ai-thinking";
    els.throwButton.disabled = true;
    els.sweepButton.disabled = true;
    setMessage("Rival is reading the house — simulating draws, guards, freezes and takeouts…");
    window.setTimeout(throwAiStone, reducedMotion ? 250 : 850);
  }
}

function throwStone(team, angle, speed, turn) {
  const stone = makeStone(team, 0, SHEET.hackY);
  launchStone(stone, angle, speed, turn);
  state.stones.push(stone);
  state.thrown[team] += 1;
  state.activeStone = stone;
  state.phase = "sliding";
  state.stamina = 1;
  els.throwButton.disabled = true;
  els.sweepButton.disabled = team !== "you";
  updateScoreboard();
  return stone;
}

function throwAiStone() {
  if (state.phase !== "ai-thinking") return;
  const plan = planAiShot(
    state.stones, "rival", stonesLeft("rival"), state.hammer === "rival", els.aiLevel.value,
  );
  state.aiPlan = plan;
  const names = { draw: "draw", guard: "guard", takeout: "takeout", freeze: "freeze", "hit-and-roll": "hit-and-roll", blank: "blank attempt" };
  setMessage(`Rival calls the ${names[plan.kind] || plan.kind}, curling ${plan.turn < 0 ? "left (in-turn)" : "right (out-turn)"}.`);
  throwStone("rival", plan.angle, plan.speed, plan.turn);
}

function describeRestingStone(stone) {
  if (stone.removed) return "removed from play";
  if (isInHouse(stone)) return `${distanceToButton(stone).toFixed(2)} m from the button`;
  if (stone.y > 17.2 && stone.y < 20.2) return "sitting as a guard in front of the house";
  if (stone.y >= SHEET.backY - 0.6) return "through the house to the back";
  return "short of the house";
}

function finishStone() {
  const stone = state.activeStone;
  setRumbleLevel(0, false);
  let note = "";
  if (stone && !stone.removed && stoppedShortOfHog(stone) && !stone.touched) {
    stone.removed = true;
    note = " It stopped short of the hog line, so it is removed.";
  } else if (stone && stone.removed) {
    note = " It left play past the back line or side and is removed.";
  }
  const who = stone && stone.team === "you" ? "Your stone" : "Rival stone";
  const resting = stone ? describeRestingStone(stone) : "";
  state.activeStone = null;
  state.aiPlan = null;
  els.sweepButton.disabled = true;

  if (stonesLeft("you") === 0 && stonesLeft("rival") === 0) {
    finishEnd(`${who} finishes ${resting}.${note}`);
    return;
  }
  state.currentTeam = state.currentTeam === "you" ? "rival" : "you";
  const shot = closestStone(state.stones);
  const shotNote = shot ? ` Shot stone: ${shot.team === "you" ? "yours" : "rival's"} at ${distanceToButton(shot).toFixed(2)} m.` : " House is empty.";
  beginTurn();
  if (state.currentTeam === "you") {
    setMessage(`${who} finishes ${resting}.${note}${shotNote} Your stone — drag to aim.`);
  } else {
    setMessage(`${who} finishes ${resting}.${note}${shotNote} Rival to throw.`);
    // beginTurn already scheduled the AI; keep its thinking message after a beat.
    window.setTimeout(() => {
      if (state.phase === "ai-thinking") setMessage("Rival is simulating candidate shots through the physics…");
    }, 1400);
  }
}

function finishEnd(leadIn) {
  state.phase = "end-over";
  const result = scoreEnd(state.stones);
  state.counting = new Set(result.counting);
  const youPoints = result.scoringTeam === "you" ? result.points : 0;
  const rivalPoints = result.scoringTeam === "rival" ? result.points : 0;
  state.scores.you += youPoints;
  state.scores.rival += rivalPoints;
  state.endScores.push({ you: youPoints, rival: rivalPoints });
  if (result.scoringTeam) state.hammer = result.scoringTeam === "you" ? "rival" : "you";
  updateScoreboard();

  let title; let text; let button;
  if (state.mode === "daily") {
    const beat = youPoints >= state.daily.par;
    title = beat ? "Par beaten!" : youPoints > 0 ? "Scored, but under par" : rivalPoints > 0 ? "Rival steals the Daily End" : "Blank Daily End";
    text = `${leadIn} Final: you ${youPoints} — ${rivalPoints} rival (par ${state.daily.par}+). ` +
      (beat ? "The seeded layout is solved for today — come back tomorrow for a new one."
        : "Try a freeze on their shot stone, or draw around the guard and sweep it straight.");
    button = "Play the Daily End again";
    setMessage(text);
  } else if (state.end >= state.totalEnds && state.scores.you !== state.scores.rival) {
    const won = state.scores.you > state.scores.rival;
    title = won ? "You win the match!" : "Rival wins the match";
    text = `${leadIn} End ${state.end}: you ${youPoints} — ${rivalPoints} rival. ` +
      `Final score ${state.scores.you}–${state.scores.rival} over ${state.end} ends.`;
    button = "Play another 8-end match";
    setMessage(text);
  } else {
    const blank = result.scoringTeam === null;
    title = blank ? `End ${state.end} blanked` : `End ${state.end}: ${result.scoringTeam === "you" ? "you score" : "rival scores"} ${result.points}`;
    text = `${leadIn} ${blank ? "No stone in the house, so the hammer stays put."
      : `Only the closest team scores — ${result.points} stone${result.points > 1 ? "s" : ""} counted (ringed in gold).`} ` +
      `Match: you ${state.scores.you} — ${state.scores.rival} rival. Hammer next end: ${state.hammer === "you" ? "you" : "rival"}.` +
      (state.end >= state.totalEnds ? " Tied after 8 — extra end decides it." : "");
    button = state.end >= state.totalEnds ? "Play the extra end" : `Start end ${state.end + 1}`;
    setMessage(text);
  }
  els.overlayTitle.textContent = title;
  els.overlayText.textContent = text;
  els.overlayButton.textContent = button;
  window.setTimeout(() => { els.endOverlay.hidden = false; els.overlayButton.focus(); }, reducedMotion ? 60 : 1100);
}

els.overlayButton.addEventListener("click", () => {
  unlockAudio();
  if (state.mode === "daily") { startDaily(); return; }
  if (state.end >= state.totalEnds && state.scores.you !== state.scores.rival) { startMatch(); return; }
  if (state.end >= state.totalEnds) state.totalEnds += 1;
  state.end += 1;
  startEnd();
  setMessage(`End ${state.end}. Hammer: ${state.hammer === "you" ? "you — rival throws first" : "rival — you throw first"}.`);
});

// ---------- scoreboard & meters ----------
function stonePips(team) {
  const left = stonesLeft(team);
  return Array.from({ length: state.stonesEach }, (_, i) =>
    `<i class="${team}${i < state.stonesEach - left ? " spent" : ""}"></i>`).join("");
}

function updateScoreboard() {
  els.endLabel.textContent = state.mode === "daily"
    ? "DAILY END"
    : state.end > 8 ? `EXTRA END ${state.end}` : `END ${state.end} / 8`;
  els.hammerLabel.textContent = `Hammer: ${state.hammer === "you" ? "You" : "Rival"}`;
  els.scoreYou.textContent = state.scores.you;
  els.scoreRival.textContent = state.scores.rival;
  els.stonesYou.innerHTML = stonePips("you");
  els.stonesRival.innerHTML = stonePips("rival");
  const columns = state.mode === "daily" ? 1 : Math.max(8, state.totalEnds);
  els.endsHead.innerHTML = "<th scope=\"col\">End</th>" +
    Array.from({ length: columns }, (_, i) => `<th scope="col">${i + 1}</th>`).join("");
  const row = (team) => `<th scope="row">${team === "you" ? "You" : "Rival"}</th>` +
    Array.from({ length: columns }, (_, i) => {
      const score = state.endScores[i];
      const current = i === state.end - 1 && !score ? " class=\"current\"" : "";
      return `<td${current}>${score ? score[team] : "·"}</td>`;
    }).join("");
  els.endsYou.innerHTML = row("you");
  els.endsRival.innerHTML = row("rival");
}

function weightName(speed) {
  if (speed < 4.72) return "Guard weight";
  if (speed < 5.5) return "Draw weight";
  if (speed < 6.1) return "Firm draw / freeze";
  return "Takeout weight";
}

function updateMeters() {
  els.weightLabel.textContent = `${weightName(state.aim.speed)} · ${state.aim.speed.toFixed(2)} m/s`;
  els.weightNeedle.style.left = `${clamp((state.aim.speed - 2.6) / 5, 0, 1) * 100}%`;
  const percent = Math.round(state.stamina * 100);
  els.staminaLabel.textContent = `${percent}%${state.stamina < 0.3 ? " — tired brushes" : ""}`;
  els.staminaFill.style.width = `${percent}%`;
}

// ---------- input: drag aim, keyboard aim, hold-to-sweep ----------
let dragStart = null;
canvas.addEventListener("pointerdown", (event) => {
  unlockAudio();
  canvas.setPointerCapture(event.pointerId);
  if (state.phase === "aim") {
    dragStart = { x: event.clientX, y: event.clientY, angle: state.aim.angle, speed: state.aim.speed, moved: false };
  } else if (state.phase === "sliding" && state.activeStone?.team === "you") {
    state.sweeping = true;
  }
});
canvas.addEventListener("pointermove", (event) => {
  if (!dragStart || state.phase !== "aim") return;
  const dx = event.clientX - dragStart.x;
  const dy = event.clientY - dragStart.y;
  if (Math.hypot(dx, dy) > 6) dragStart.moved = true;
  state.aim.angle = clamp(dragStart.angle + dx * 0.00038, -0.09, 0.09);
  state.aim.speed = clamp(dragStart.speed - dy * 0.009, 2.6, 7.6);
  state.previewKey = "";
  updateMeters();
});
canvas.addEventListener("pointerup", () => {
  if (dragStart && state.phase === "aim" && dragStart.moved) {
    throwStone("you", state.aim.angle, state.aim.speed, state.aim.turn);
    setMessage("Stone away! Hold Space or SWEEP to stretch it farther and straighter.");
  }
  dragStart = null;
  state.sweeping = false;
});
canvas.addEventListener("pointercancel", () => { dragStart = null; state.sweeping = false; });

function setTurn(turn) {
  state.aim.turn = turn;
  els.turnLeft.setAttribute("aria-pressed", String(turn < 0));
  els.turnRight.setAttribute("aria-pressed", String(turn > 0));
  applyShotCall(state.aim.call);
}
els.turnLeft.addEventListener("click", () => setTurn(-1));
els.turnRight.addEventListener("click", () => setTurn(1));
document.querySelectorAll("[data-call]").forEach((button) => {
  button.addEventListener("click", () => { unlockAudio(); applyShotCall(button.dataset.call); });
});
els.throwButton.addEventListener("click", () => {
  unlockAudio();
  if (state.phase === "aim") {
    throwStone("you", state.aim.angle, state.aim.speed, state.aim.turn);
    setMessage("Stone away! Hold Space or SWEEP to stretch it farther and straighter.");
  }
});
for (const type of ["pointerdown", "keydown"]) {
  els.sweepButton.addEventListener(type, (event) => {
    if (type === "keydown" && event.key !== " " && event.key !== "Enter") return;
    unlockAudio(); state.sweeping = true;
  });
}
for (const type of ["pointerup", "pointerleave", "keyup", "blur"]) {
  els.sweepButton.addEventListener(type, () => { state.sweeping = false; });
}

window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLSelectElement) return;
  unlockAudio();
  if (state.phase === "aim") {
    if (event.key === "ArrowLeft") state.aim.angle = clamp(state.aim.angle - 0.0016, -0.09, 0.09);
    else if (event.key === "ArrowRight") state.aim.angle = clamp(state.aim.angle + 0.0016, -0.09, 0.09);
    else if (event.key === "ArrowUp") state.aim.speed = clamp(state.aim.speed + 0.07, 2.6, 7.6);
    else if (event.key === "ArrowDown") state.aim.speed = clamp(state.aim.speed - 0.07, 2.6, 7.6);
    else if (event.key === "q" || event.key === "Q") { setTurn(-1); return; }
    else if (event.key === "e" || event.key === "E") { setTurn(1); return; }
    else if (event.key === " " && !event.repeat) {
      event.preventDefault();
      throwStone("you", state.aim.angle, state.aim.speed, state.aim.turn);
      setMessage("Stone away! Keep holding Space to sweep.");
      state.sweeping = true;
      return;
    } else return;
    event.preventDefault();
    state.previewKey = "";
    updateMeters();
  } else if (state.phase === "sliding" && event.key === " ") {
    event.preventDefault();
    state.sweeping = true;
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === " ") state.sweeping = false;
});

els.modeMatch.addEventListener("click", () => { unlockAudio(); startMatch(); });
els.modeDaily.addEventListener("click", () => { unlockAudio(); startDaily(); });
els.newGame.addEventListener("click", () => { unlockAudio(); state.mode === "daily" ? startDaily() : startMatch(); });
els.soundToggle.addEventListener("click", () => {
  const on = els.soundToggle.getAttribute("aria-pressed") !== "true";
  els.soundToggle.setAttribute("aria-pressed", String(on));
  els.soundToggle.textContent = on ? "Sound on" : "Sound off";
  setSoundEnabled(on);
  if (on) unlockAudio();
});

// ---------- main loop ----------
let lastTime = performance.now();
function frame(now) {
  const realDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  let sweepStrength = 0;
  if (state.phase === "sliding" && state.activeStone) {
    if (state.activeStone.team === "you" && state.sweeping && state.stamina > 0) {
      sweepStrength = 0.3 + 0.7 * state.stamina;
      state.stamina = Math.max(0, state.stamina - realDt * 0.3);
    } else if (state.activeStone.team === "rival" && state.aiPlan) {
      sweepStrength = aiShouldSweep(state.activeStone, state.aiPlan, state.stamina);
      if (sweepStrength > 0) state.stamina = Math.max(0, state.stamina - realDt * 0.3);
    }
    els.sweepButton.classList.toggle("sweeping", sweepStrength > 0 && state.activeStone.team === "you");
    const simDt = realDt * TIME_SCALE;
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      stepAllStones(state.stones, simDt / steps, sweepStrength, (impact) => playGraniteClick(impact));
    }
    if (sweepStrength > 0 && state.activeStone.moving) {
      state.brushTrail.push({ x: state.activeStone.x, y: state.activeStone.y, life: 1 });
      if (state.brushTrail.length > 260) state.brushTrail.shift();
    }
    setRumbleLevel(Math.hypot(state.activeStone.vx, state.activeStone.vy), sweepStrength > 0);
    updateMeters();
    if (!anyStoneMoving(state.stones)) finishStone();
  }
  for (const point of state.brushTrail) point.life -= realDt * 0.1;
  state.brushTrail = state.brushTrail.filter((point) => point.life > 0);

  // Camera: house view while aiming, follows the sliding stone, settles on the house.
  let cameraTarget = 19.6;
  if (state.phase === "sliding" && state.activeStone) {
    cameraTarget = clamp(state.activeStone.y + 1.6, 4.6, 20.1);
  }
  state.cameraY = reducedMotion ? cameraTarget : state.cameraY + (cameraTarget - state.cameraY) * Math.min(1, realDt * 3.2);

  drawSheet(ctx, state.cameraY);
  drawBrushTrail(ctx, state.cameraY, state.brushTrail, state.activeStone, sweepStrength > 0);
  if (state.phase === "aim") {
    const key = `${state.aim.angle}|${state.aim.speed}|${state.aim.turn}|${state.stones.length}|${state.thrown.you}`;
    if (key !== state.previewKey) {
      state.previewKey = key;
      state.previewPath = simulateShot(state.stones, state.aim.angle, state.aim.speed, state.aim.turn, "you").path;
    }
    drawAimPreview(ctx, state.cameraY, state.previewPath, state.aim.turn);
  }
  for (const stone of state.stones) drawStone(ctx, state.cameraY, stone, state.counting.has(stone));
  drawMinimap(ctx, state.stones, state.activeStone);
  requestAnimationFrame(frame);
}

startMatch();
requestAnimationFrame(frame);
