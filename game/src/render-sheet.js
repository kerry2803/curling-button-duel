// Rendering: broadcast top-down camera over the sheet, house rings, stones with team shapes,
// the swept brush trail, dotted aim preview, and a full-sheet minimap strip.
import { SHEET, clamp } from "./sheet-geometry.js";

export const VIEW = { width: 660, height: 700, scale: 82 };

export function worldToScreen(cameraY, x, y) {
  return {
    px: VIEW.width / 2 + x * VIEW.scale,
    py: VIEW.height / 2 - (y - cameraY) * VIEW.scale,
  };
}

function seededSpeckles(count) {
  let state = 987654321;
  const rand = () => { state = Math.imul(state ^ (state >>> 13), 1274126177); return ((state ^= state >>> 16) >>> 0) / 4294967296; };
  return Array.from({ length: count }, () => ({ x: (rand() * 2 - 1) * SHEET.halfWidth, y: rand() * 25 - 1, r: 0.6 + rand() * 1.5 }));
}
const PEBBLE = seededSpeckles(900);

export function drawSheet(ctx, cameraY) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, "#e8f3fa"); grad.addColorStop(0.5, "#d7e9f4"); grad.addColorStop(1, "#c9dfef");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const left = worldToScreen(cameraY, -SHEET.halfWidth, 0).px;
  const right = worldToScreen(cameraY, SHEET.halfWidth, 0).px;
  // Side boards with the rink's own name.
  ctx.fillStyle = "#173a5e"; ctx.fillRect(0, 0, left - 8, VIEW.height); ctx.fillRect(right + 8, 0, VIEW.width - right - 8, VIEW.height);
  ctx.save();
  ctx.fillStyle = "#ffffff"; ctx.font = "900 21px 'Avenir Next', sans-serif"; ctx.textAlign = "center";
  ctx.translate(34, VIEW.height / 2); ctx.rotate(-Math.PI / 2);
  ctx.fillText("BUTTON DUEL RINK", 0, 7);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = "#fbbf24"; ctx.font = "900 21px 'Avenir Next', sans-serif"; ctx.textAlign = "center";
  ctx.translate(VIEW.width - 34, VIEW.height / 2); ctx.rotate(Math.PI / 2);
  ctx.fillText("SWEEP HARD · CURL LATE", 0, 7);
  ctx.restore();

  // Pebbled ice texture.
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (const dot of PEBBLE) {
    const { px, py } = worldToScreen(cameraY, dot.x, dot.y);
    if (py < -4 || py > VIEW.height + 4) continue;
    ctx.beginPath(); ctx.arc(px, py, dot.r, 0, Math.PI * 2); ctx.fill();
  }

  const line = (y, color, width, label) => {
    const { py } = worldToScreen(cameraY, 0, y);
    if (py < -30 || py > VIEW.height + 30) return;
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(left, py); ctx.lineTo(right, py); ctx.stroke();
    if (label) {
      ctx.fillStyle = "#173a5e"; ctx.font = "800 13px 'Avenir Next', sans-serif"; ctx.textAlign = "left";
      ctx.fillText(label, left + 8, py - 7);
    }
  };
  line(SHEET.hogY, "#dc2626", 7, "HOG LINE — stop short and the stone is removed");
  line(SHEET.backY, "#173a5e", 5, "BACK LINE");
  line(SHEET.houseY, "rgba(23,58,94,0.5)", 2, null);
  // Centre line.
  const centreTop = worldToScreen(cameraY, 0, 25).py;
  const centreBottom = worldToScreen(cameraY, 0, -1).py;
  ctx.strokeStyle = "rgba(23,58,94,0.35)"; ctx.lineWidth = 2; ctx.setLineDash([10, 9]);
  ctx.beginPath(); ctx.moveTo(VIEW.width / 2, centreTop); ctx.lineTo(VIEW.width / 2, centreBottom); ctx.stroke();
  ctx.setLineDash([]);
  // Hack.
  const hack = worldToScreen(cameraY, 0, SHEET.hackY);
  if (hack.py < VIEW.height + 30) {
    ctx.fillStyle = "#173a5e"; ctx.fillRect(hack.px - 34, hack.py - 5, 68, 10);
    ctx.font = "800 13px 'Avenir Next', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("HACK", hack.px, hack.py + 26);
  }
  drawHouse(ctx, cameraY);
}

export function drawHouse(ctx, cameraY) {
  const centre = worldToScreen(cameraY, 0, SHEET.houseY);
  const ring = (radius, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.arc(centre.px, centre.py, radius * VIEW.scale, 0, Math.PI * 2); ctx.fill();
  };
  ring(SHEET.houseRadius, "#1d4ed8");
  ring(SHEET.eightFootRadius, "#ffffff");
  ring(SHEET.fourFootRadius, "#dc2626");
  ring(SHEET.buttonRadius, "#ffffff");
  ctx.strokeStyle = "rgba(16,35,59,0.55)"; ctx.lineWidth = 2;
  for (const radius of [SHEET.houseRadius, SHEET.eightFootRadius, SHEET.fourFootRadius]) {
    ctx.beginPath(); ctx.arc(centre.px, centre.py, radius * VIEW.scale, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = "#10233b"; ctx.font = "900 14px 'Avenir Next', sans-serif"; ctx.textAlign = "center";
  ctx.fillText("BUTTON", centre.px, centre.py - SHEET.houseRadius * VIEW.scale - 10);
}

// Swept ice: a pale polished band plus the two brush heads working ahead of the stone.
export function drawBrushTrail(ctx, cameraY, trail, activeStone, sweeping) {
  if (trail.length > 1) {
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (let i = 1; i < trail.length; i++) {
      const a = worldToScreen(cameraY, trail[i - 1].x, trail[i - 1].y);
      const b = worldToScreen(cameraY, trail[i].x, trail[i].y);
      const fade = clamp(trail[i].life, 0, 1);
      ctx.strokeStyle = `rgba(255,255,255,${0.34 * fade})`;
      ctx.lineWidth = 34;
      ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
      ctx.strokeStyle = `rgba(125,211,252,${0.5 * fade})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a.px - 14, a.py); ctx.lineTo(b.px - 14, b.py); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(a.px + 14, a.py); ctx.lineTo(b.px + 14, b.py); ctx.stroke();
    }
  }
  if (activeStone && sweeping && activeStone.moving) {
    const ahead = worldToScreen(cameraY, activeStone.x, activeStone.y + 0.42);
    const wiggle = Math.sin(performance.now() / 45) * 9;
    for (const offset of [-17, 17]) {
      ctx.save();
      ctx.translate(ahead.px + offset + wiggle * Math.sign(offset), ahead.py);
      ctx.rotate(offset < 0 ? -0.16 : 0.16);
      ctx.fillStyle = "#14532d"; ctx.fillRect(-16, -6, 32, 12);
      ctx.fillStyle = "#fbbf24"; ctx.fillRect(-16, -6, 32, 4);
      ctx.strokeStyle = "#052e16"; ctx.lineWidth = 2; ctx.strokeRect(-16, -6, 32, 12);
      ctx.restore();
    }
    ctx.fillStyle = "#14532d"; ctx.font = "900 15px 'Avenir Next', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("SWEEPING!", ahead.px, ahead.py - 24);
  }
}

export function drawStone(ctx, cameraY, stone, isCounting) {
  if (stone.removed) return;
  const { px, py } = worldToScreen(cameraY, stone.x, stone.y);
  if (py < -40 || py > VIEW.height + 40) return;
  const r = SHEET.stoneRadius * VIEW.scale;
  ctx.fillStyle = "rgba(16,35,59,0.28)";
  ctx.beginPath(); ctx.ellipse(px + 3, py + 5, r, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  const granite = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.2, px, py, r);
  granite.addColorStop(0, "#9fb2c3"); granite.addColorStop(0.65, "#5d7285"); granite.addColorStop(1, "#33475f");
  ctx.fillStyle = granite;
  ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#10233b"; ctx.lineWidth = 2; ctx.stroke();
  // Handle colour plus a shape, so team is never colour alone.
  ctx.fillStyle = stone.team === "you" ? "#f59e0b" : "#14b8a6";
  ctx.beginPath(); ctx.arc(px, py, r * 0.58, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#10233b"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#ffffff";
  if (stone.team === "you") {
    ctx.beginPath(); ctx.arc(px, py, r * 0.2, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.4); ctx.restore();
  }
  if (isCounting) {
    ctx.strokeStyle = "#facc15"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, py, r + 6, 0, Math.PI * 2); ctx.stroke();
  }
}

export function drawAimPreview(ctx, cameraY, path, turn) {
  if (!path || path.length < 2) return;
  for (let i = 0; i < path.length; i++) {
    const { px, py } = worldToScreen(cameraY, path[i].x, path[i].y);
    if (py < -10 || py > VIEW.height + 10) continue;
    ctx.fillStyle = i === path.length - 1 ? "#dc2626" : "rgba(16,35,59,0.85)";
    ctx.beginPath(); ctx.arc(px, py, i === path.length - 1 ? 7 : 4.2, 0, Math.PI * 2); ctx.fill();
    if (i === path.length - 1) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.stroke(); }
  }
  const end = path[path.length - 1];
  const endScreen = worldToScreen(cameraY, end.x, end.y);
  ctx.fillStyle = "#10233b"; ctx.font = "900 14px 'Avenir Next', sans-serif"; ctx.textAlign = "center";
  const label = end.y < SHEET.hogY ? "SHORT OF HOG!" : `unswept stop · curls ${turn < 0 ? "left" : "right"}`;
  ctx.fillText(label, clamp(endScreen.px, 110, VIEW.width - 110), clamp(endScreen.py - 16, 24, VIEW.height - 12));
}

// Full-sheet minimap: hack, hog, house, and every stone as a team-shaped dot.
export function drawMinimap(ctx, stones, activeStone) {
  const x0 = 52; const y0 = 18; const w = 54; const h = 300;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.strokeStyle = "#173a5e"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 9); ctx.fill(); ctx.stroke();
  const mapY = (y) => y0 + h - ((y + 1) / 25.5) * h;
  const mapX = (x) => x0 + w / 2 + (x / SHEET.halfWidth) * (w / 2 - 5);
  ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x0 + 4, mapY(SHEET.hogY)); ctx.lineTo(x0 + w - 4, mapY(SHEET.hogY)); ctx.stroke();
  ctx.fillStyle = "#1d4ed8";
  ctx.beginPath(); ctx.arc(mapX(0), mapY(SHEET.houseY), 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(mapX(0), mapY(SHEET.houseY), 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#dc2626";
  ctx.beginPath(); ctx.arc(mapX(0), mapY(SHEET.houseY), 4.5, 0, Math.PI * 2); ctx.fill();
  for (const stone of stones) {
    if (stone.removed) continue;
    ctx.fillStyle = stone.team === "you" ? "#f59e0b" : "#14b8a6";
    ctx.strokeStyle = "#10233b"; ctx.lineWidth = 1.2;
    if (stone.team === "you") {
      ctx.beginPath(); ctx.arc(mapX(stone.x), mapY(stone.y), 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.save(); ctx.translate(mapX(stone.x), mapY(stone.y)); ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3.6, -3.6, 7.2, 7.2); ctx.strokeRect(-3.6, -3.6, 7.2, 7.2); ctx.restore();
    }
  }
  ctx.fillStyle = "#ffffff"; ctx.font = "800 11px 'Avenir Next', sans-serif"; ctx.textAlign = "center";
  ctx.fillText("SHEET", x0 + w / 2, y0 + h + 16);
  if (activeStone && activeStone.moving) ctx.fillText("● sliding", x0 + w / 2, y0 - 5);
}
