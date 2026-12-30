# Button Duel — 8-End Curling with Sweep Stamina and a Daily End

[![make.fun competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/kerry2803/curling-button-duel/rank.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/kerry2803/curling-button-duel/reward.svg)](https://make.fun/c/best-curling-game-20261228-2125)

A complete original curling game in plain static files — no build step, no network.
Serve `game/` with any static HTTP server and open `index.html` in desktop Chrome.

## The game

- **8-end match, 8 stones a side**, alternating throws, hammer to the team that does not
  score (a blank end keeps it), extra end if tied after 8.
- **Drag aim + weight** with a dotted preview of the unswept path; curl grows as the stone
  slows. Keyboard aim works too (arrows, Q/E, Space).
- **In-turn / out-turn** genuinely change the line; shot calls preset guard, draw, freeze
  and takeout weights.
- **Active sweeping with stamina**: hold Space or the SWEEP button — the stone runs farther
  and straighter, brushes leave a visible trail, and tired brushes do less.
- **Real collisions**: takeouts, hit-and-rolls, guards and freezes through elastic
  stone-on-stone physics; hog-line, back-line and side removals enforced.
- **AI rival that simulates candidate shots** (draws, guards, freezes, takeouts) through
  the same physics and scores each resulting board, with Club/Pro/Elite execution error.
- **Correct end scoring**: only the team closest to the button scores, one per stone inside
  the rival's best.
- **Daily End**: a date-seeded layout with guards already out, 4 stones a side, you hold
  hammer and must beat par — a fresh tactical problem each day.
- Procedural sound (rumble, granite clicks), tabular-numeral scoreboard, team shapes as
  well as colours, reduced-motion support.

## Layout

- `game/index.html`, `game/styles.css` — page and scoreboard rail.
- `game/src/sheet-geometry.js` — sheet dimensions and line rules.
- `game/src/stone-physics.js` — friction, curl, sweeping, collisions, shot simulation.
- `game/src/scoring-rules.js` — end scoring and positional evaluation.
- `game/src/ai-shot-planner.js` — candidate-shot simulation and level error.
- `game/src/daily-end.js` — date-seeded Daily End layout.
- `game/src/render-sheet.js` — top-down rink, house, brush trail, minimap.
- `game/src/sound-effects.js` — procedural WebAudio.
- `game/src/main.js` — match flow and input.
- `main.ts` hands `game/` and `screenshots/` in via `vendor/makefun-game.ts`.

MIT licensed — see `LICENSE`.
