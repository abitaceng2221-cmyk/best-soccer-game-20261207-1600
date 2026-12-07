// Canvas rendering for the Golden Boot final: floodlit pitch with
// mow stripes and marked areas, animated crowd in the stands, ad
// boards, both teams in readable kits, the ball with its shadow and
// trail, and celebration confetti. Pure drawing — no game rules here.

import { PITCH, VIEW, TUNING, pitchCentre } from './config.js';

// Deterministic crowd so the stands look the same on every load.
function seededCrowd() {
  let seed = 20261207;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const palette = ['#e8dcc8', '#c96f4a', '#7fa3b5', '#f2b234', '#0e7c86', '#e4572e', '#d7e8f0', '#8a5a44'];
  const fans = [];
  for (let row = 0; row < 4; row += 1) {
    for (let x = 26; x < VIEW.width - 20; x += 17) {
      fans.push({
        x: x + rand() * 8,
        yTop: 14 + row * 15 + rand() * 5,
        yBottom: VIEW.height - 58 + row * 15 + rand() * 5,
        colour: palette[Math.floor(rand() * palette.length)],
        phase: rand() * Math.PI * 2,
      });
    }
  }
  return fans;
}
const CROWD = seededCrowd();

function drawStands(ctx, state) {
  ctx.fillStyle = '#10283a';
  ctx.fillRect(0, 0, VIEW.width, 76);
  ctx.fillRect(0, VIEW.height - 66, VIEW.width, 66);
  const bounce = 1.5 + state.crowdExcite * 7;
  for (const fan of CROWD) {
    const lift = Math.abs(Math.sin(state.time * (3 + state.crowdExcite * 5) + fan.phase)) * bounce;
    ctx.fillStyle = fan.colour;
    ctx.beginPath();
    ctx.arc(fan.x, fan.yTop - lift * 0.55, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(fan.x, fan.yBottom - lift * 0.55, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Floodlight glow in the corners.
  for (const [gx, gy] of [[60, 40], [VIEW.width - 60, 40], [60, VIEW.height - 40], [VIEW.width - 60, VIEW.height - 40]]) {
    const glow = ctx.createRadialGradient(gx, gy, 4, gx, gy, 190);
    glow.addColorStop(0, 'rgba(255,244,200,0.5)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(gx - 190, gy - 190, 380, 380);
  }
}

function drawBoards(ctx) {
  const boards = [
    ['HARBOR LEAGUE', '#0e7c86'], ['GOLDEN BOOT', '#f2b234'],
    ['EMBER ATHLETIC', '#e4572e'], ['HARBOR ROVERS', '#123c52'],
    ['FLOODLIGHT FINAL', '#7a4d9e'], ['GOLDEN BOOT', '#f2b234'],
  ];
  const w = VIEW.width / boards.length;
  boards.forEach(([text, colour], i) => {
    ctx.fillStyle = colour;
    ctx.fillRect(i * w, 66, w - 3, 17);
    ctx.fillStyle = colour === '#f2b234' ? '#14202b' : '#ffffff';
    ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, i * w + w / 2, 75);
  });
}

function drawPitch(ctx) {
  const { left, right, top, bottom } = PITCH;
  const c = pitchCentre();
  // Apron and mow stripes.
  ctx.fillStyle = '#256b2e';
  ctx.fillRect(0, 76, VIEW.width, VIEW.height - 142);
  const stripes = 12;
  const stripeW = (right - left) / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f8f3a' : '#2a8134';
    ctx.fillRect(left + i * stripeW, top, stripeW + 1, bottom - top);
  }
  // Subtle worn patches near the centre and boxes.
  ctx.fillStyle = 'rgba(214, 196, 140, 0.10)';
  for (const [x, y, r] of [[c.x, c.y, 120], [left + 120, c.y, 95], [right - 120, c.y, 95]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, right - left, bottom - top);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(c.x, top);
  ctx.lineTo(c.x, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.x, c.y, PITCH.centreRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    const lineX = side < 0 ? left : right;
    const inward = -side;
    // Penalty box and six-yard box.
    ctx.strokeRect(
      side < 0 ? lineX : lineX - PITCH.boxWidth,
      c.y - PITCH.boxHeight / 2, PITCH.boxWidth, PITCH.boxHeight,
    );
    ctx.strokeRect(
      side < 0 ? lineX : lineX - PITCH.sixWidth,
      c.y - PITCH.sixHeight / 2, PITCH.sixWidth, PITCH.sixHeight,
    );
    // Penalty spot and arc.
    const spotX = lineX + inward * PITCH.spotDistance;
    ctx.beginPath();
    ctx.arc(spotX, c.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(spotX, c.y, 74, side < 0 ? -0.93 : Math.PI - 0.93, side < 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [top, bottom]) {
      ctx.beginPath();
      ctx.arc(lineX, cy, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoal(ctx, side) {
  const c = pitchCentre();
  const mouthHalf = PITCH.goalMouth / 2;
  const lineX = side < 0 ? PITCH.left : PITCH.right;
  const backX = lineX + side * PITCH.goalDepth;
  // Net.
  ctx.fillStyle = 'rgba(240,248,255,0.20)';
  ctx.fillRect(Math.min(lineX, backX), c.y - mouthHalf, PITCH.goalDepth, PITCH.goalMouth);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const x = lineX + side * (PITCH.goalDepth / 4) * i;
    ctx.beginPath();
    ctx.moveTo(x, c.y - mouthHalf);
    ctx.lineTo(x, c.y + mouthHalf);
    ctx.stroke();
  }
  for (let i = 1; i < 8; i += 1) {
    const y = c.y - mouthHalf + (PITCH.goalMouth / 8) * i;
    ctx.beginPath();
    ctx.moveTo(lineX, y);
    ctx.lineTo(backX, y);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lineX, c.y - mouthHalf);
  ctx.lineTo(backX, c.y - mouthHalf);
  ctx.lineTo(backX, c.y + mouthHalf);
  ctx.lineTo(lineX, c.y + mouthHalf);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const py of [c.y - mouthHalf, c.y + mouthHalf]) {
    ctx.beginPath();
    ctx.arc(lineX, py, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, state, p) {
  const team = state.teams[p.team];
  const shirt = p.role === 'GK' ? team.keeperShirt : team.shirt;
  const dark = p.role === 'GK' ? '#c78d16' : team.shirtDark;
  const r = TUNING.playerRadius;
  const speed = Math.hypot(p.vx, p.vy);
  const bob = speed > 30 ? Math.sin(p.runPhase) * 2.2 : 0;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + r * 0.92, r * 0.95, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled-player ring.
  if (p === state.controlled && state.phase === 'play') {
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.9, r + 7, (r + 7) * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.moveTo(p.x - 8, p.y - r - 17 + bob);
    ctx.lineTo(p.x + 8, p.y - r - 17 + bob);
    ctx.lineTo(p.x, p.y - r - 7 + bob);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  if (p.dive > 0.05) ctx.rotate((p.face > Math.PI / 2 || p.face < -Math.PI / 2 ? -1 : 1) * p.dive * 0.5);
  // Legs in shorts colour, swinging with the run cycle.
  ctx.strokeStyle = team.shorts;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const swing = speed > 30 ? Math.sin(p.runPhase) * 9 : 3;
  ctx.beginPath();
  ctx.moveTo(-4, r * 0.45);
  ctx.lineTo(-5 + swing * 0.4, r + 4);
  ctx.moveTo(4, r * 0.45);
  ctx.lineTo(5 - swing * 0.4, r + 4);
  ctx.stroke();
  // Torso: shirt with a darker sash and trim collar.
  const torso = ctx.createLinearGradient(0, -r, 0, r);
  torso.addColorStop(0, shirt);
  torso.addColorStop(1, dark);
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r - 3.5, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // Head with a skin tone and hair cap.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(0, -r * 0.42, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33241a';
  ctx.beginPath();
  ctx.arc(0, -r * 0.52, r * 0.46, Math.PI, Math.PI * 2);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0, r * 0.34);
  ctx.restore();

  // Name plate for the carrier and the controlled player.
  if (state.ball.owner === p || p === state.controlled) {
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    const label = p.role === 'GK' ? `${p.name} (GK)` : p.name;
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(8,24,38,0.78)';
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y - r - 40, w, 19, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, p.x, p.y - r - 30);
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  // Motion trail for shots and firm passes.
  for (const mark of state.trail) {
    ctx.fillStyle = `rgba(255,255,255,${mark.life * 0.55})`;
    ctx.beginPath();
    ctx.arc(mark.x, mark.y - mark.z * 0.55, TUNING.ballRadius * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow stays on the grass while the ball rises.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x + ball.z * 0.24, ball.y + 7, TUNING.ballRadius * 0.95, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  const liftY = ball.y - ball.z * 0.55;
  const r = TUNING.ballRadius * (1 + ball.z * 0.0022);
  const body = ctx.createRadialGradient(ball.x - 3, liftY - 4, 2, ball.x, liftY, r + 2);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(1, '#c9d4dc');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(ball.x, liftY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,32,43,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Pentagon patches rotating with the spin.
  ctx.fillStyle = '#22303c';
  for (let i = 0; i < 5; i += 1) {
    const a = ball.spin + (i / 5) * Math.PI * 2;
    const px = ball.x + Math.cos(a) * r * 0.58;
    const py = liftY + Math.sin(a) * r * 0.58;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, liftY, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, state) {
  for (const piece of state.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rot);
    ctx.globalAlpha = Math.min(1, piece.life);
    ctx.fillStyle = piece.colour;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Small radar in the corner so off-screen shape still reads.
function drawRadar(ctx, state) {
  const w = 196;
  const h = 122;
  const x = VIEW.width - w - 16;
  const y = VIEW.height - h - 78;
  ctx.fillStyle = 'rgba(8,24,38,0.66)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 8);
  ctx.lineTo(x + w / 2, y + h - 8);
  ctx.stroke();
  const mapX = (px) => x + 8 + ((px - PITCH.left) / (PITCH.right - PITCH.left)) * (w - 16);
  const mapY = (py) => y + 8 + ((py - PITCH.top) / (PITCH.bottom - PITCH.top)) * (h - 16);
  for (const team of state.teams) {
    ctx.fillStyle = team.shirt;
    for (const p of team.players) {
      ctx.beginPath();
      ctx.arc(mapX(p.x), mapY(p.y), p === state.controlled ? 4.4 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (p === state.controlled) {
        ctx.strokeStyle = '#ffd75e';
        ctx.stroke();
      }
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mapX(state.ball.x), mapY(state.ball.y), 3, 0, Math.PI * 2);
  ctx.fill();
}

export function drawMatch(ctx, state) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawStands(ctx, state);
  drawPitch(ctx);
  drawBoards(ctx);
  drawGoal(ctx, -1);
  drawGoal(ctx, 1);
  const everyone = [...state.teams[0].players, ...state.teams[1].players]
    .sort((a, b) => a.y - b.y);
  for (const p of everyone) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  if (state.phase === 'play' || state.phase === 'goal' || state.phase === 'restart') {
    drawRadar(ctx, state);
  }
}
