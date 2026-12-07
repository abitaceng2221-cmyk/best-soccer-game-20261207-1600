// Match simulation for the Golden Boot final: players, ball physics,
// team shape, pressing, passing, shooting, goalkeepers, restarts and
// the clock. Rendering and sound live elsewhere; this module only
// advances the game and reports events (goals, whistles, commentary)
// for the caller to present.

import {
  PITCH, TEAMS, FORMATION, DIFFICULTY, TUNING,
  pitchWidth, pitchHeight, pitchCentre,
} from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

function makePlayer(teamIndex, slot, info) {
  return {
    team: teamIndex,
    role: slot.role,
    homeU: slot.u,
    homeV: slot.v,
    name: info.name,
    number: info.number,
    x: 0, y: 0, vx: 0, vy: 0,
    face: teamIndex === 0 ? 0 : Math.PI,
    stamina: 1,
    tackleCd: 0,
    thinkIn: Math.random() * 0.4,
    targetX: 0, targetY: 0,
    dive: 0,
    holdTimer: 0,
    runPhase: Math.random() * Math.PI * 2,
  };
}

export function createMatch({ difficulty = 'pro', matchSeconds = 180 } = {}) {
  const teams = TEAMS.map((cfg, i) => ({
    ...cfg,
    dir: i === 0 ? 1 : -1, // +1 attacks the right-hand goal
    score: 0,
    players: FORMATION.map((slot, j) => makePlayer(i, slot, cfg.players[j])),
  }));
  const centre = pitchCentre();
  const state = {
    phase: 'menu', // menu | play | goal | restart | halftime | fulltime
    phaseTimer: 0,
    teams,
    ball: {
      x: centre.x, y: centre.y, vx: 0, vy: 0, z: 0, vz: 0,
      owner: null, receiver: null, lastTouch: 0, spin: 0, shotBy: -1,
    },
    clock: 0, // game minutes, 0..90
    half: 1,
    matchSeconds,
    difficulty: DIFFICULTY[difficulty] || DIFFICULTY.pro,
    difficultyName: difficulty,
    controlled: null,
    charge: 0,
    charging: false,
    crowdExcite: 0.25,
    confetti: [],
    trail: [],
    stats: { shots: [0, 0], onTarget: [0, 0], possession: [0, 0] },
    lastScorer: null,
    restartLabel: '',
    time: 0,
  };
  resetPositions(state);
  state.controlled = teams[0].players[5];
  return state;
}

// World position of a formation slot for a team facing `dir`.
export function slotPosition(team, u, v) {
  const w = pitchWidth();
  const h = pitchHeight();
  const x = team.dir > 0 ? PITCH.left + u * w : PITCH.right - u * w;
  return { x, y: PITCH.top + v * h };
}

export function goalCentre(team) {
  // The goal this team attacks.
  const c = pitchCentre();
  return { x: team.dir > 0 ? PITCH.right : PITCH.left, y: c.y };
}

function ownGoalCentre(team) {
  const c = pitchCentre();
  return { x: team.dir > 0 ? PITCH.left : PITCH.right, y: c.y };
}

// How far up the pitch the ball is, in a team's attacking coordinates.
function ballProgress(state, team) {
  const w = pitchWidth();
  return team.dir > 0
    ? (state.ball.x - PITCH.left) / w
    : (PITCH.right - state.ball.x) / w;
}

export function resetPositions(state) {
  for (const team of state.teams) {
    for (const p of team.players) {
      const pos = slotPosition(team, p.homeU, p.homeV);
      p.x = pos.x; p.y = pos.y; p.vx = 0; p.vy = 0;
      p.face = team.dir > 0 ? 0 : Math.PI;
      p.dive = 0;
    }
  }
}

export function kickoff(state, teamIndex) {
  resetPositions(state);
  const centre = pitchCentre();
  const ball = state.ball;
  ball.x = centre.x; ball.y = centre.y;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.receiver = null; ball.shotBy = -1;
  const taker = state.teams[teamIndex].players[5];
  taker.x = centre.x - state.teams[teamIndex].dir * 30;
  taker.y = centre.y;
  ball.owner = taker;
  ball.lastTouch = teamIndex;
  if (teamIndex === 0) state.controlled = taker;
}

export function startMatch(state) {
  state.teams[0].dir = 1;
  state.teams[1].dir = -1;
  state.teams[0].score = 0;
  state.teams[1].score = 0;
  state.clock = 0;
  state.half = 1;
  state.stats = { shots: [0, 0], onTarget: [0, 0], possession: [0, 0] };
  for (const team of state.teams) {
    for (const p of team.players) p.stamina = 1;
  }
  state.confetti = [];
  state.phase = 'play';
  kickoff(state, 0);
}

function nearestPlayer(state, teamIndex, x, y, { outfieldOnly = false, exclude = null } = {}) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.teams[teamIndex].players) {
    if (outfieldOnly && p.role === 'GK') continue;
    if (p === exclude) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function moveToward(p, tx, ty, speed, dt) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 4) { p.vx *= 0.6; p.vy *= 0.6; return; }
  const step = Math.min(d, speed * dt);
  const a = angleTo(p.x, p.y, tx, ty);
  p.x += Math.cos(a) * step;
  p.y += Math.sin(a) * step;
  p.vx = Math.cos(a) * speed;
  p.vy = Math.sin(a) * speed;
  p.face = a;
  p.runPhase += dt * speed * 0.055;
}

function clampToPitch(p, margin = 14) {
  p.x = clamp(p.x, PITCH.left - 26, PITCH.right + 26);
  p.y = clamp(p.y, PITCH.top - margin, PITCH.bottom + margin);
}

// --- Ball actions ---------------------------------------------------

function strikeBall(state, from, tx, ty, speed, lift, events, kind) {
  const ball = state.ball;
  const a = angleTo(ball.x, ball.y, tx, ty);
  ball.vx = Math.cos(a) * speed;
  ball.vy = Math.sin(a) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.receiver = null;
  ball.lastTouch = from.team;
  ball.shotBy = kind === 'shot' ? from.team : -1;
  from.face = a;
  events.push({ type: 'kick', power: clamp(speed / TUNING.shotMaxSpeed, 0.2, 1) });
}

export function passBall(state, from, aimX, aimY, events, through = false) {
  const team = state.teams[from.team];
  const aimAngle = angleTo(from.x, from.y, aimX, aimY);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === from || mate.role === 'GK') continue;
    const d = dist(from.x, from.y, mate.x, mate.y);
    const align = Math.cos(angleTo(from.x, from.y, mate.x, mate.y) - aimAngle);
    const forward = (mate.x - from.x) * team.dir;
    const score = align * 2.2 - d / 900 + (through ? forward / 500 : forward / 1400);
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  if (!best) return;
  let tx = best.x + best.vx * 0.35;
  let ty = best.y + best.vy * 0.35;
  if (through) {
    tx += team.dir * 150;
    ty = clamp(ty + (ty - pitchCentre().y) * 0.2, PITCH.top + 40, PITCH.bottom - 40);
    tx = clamp(tx, PITCH.left + 30, PITCH.right - 30);
  }
  const d = dist(state.ball.x, state.ball.y, tx, ty);
  const speed = through ? TUNING.throughSpeed : clamp(d * 2.4, 380, TUNING.passSpeed);
  strikeBall(state, from, tx, ty, speed, 0, events, 'pass');
  state.ball.receiver = best;
  if (from.team === 0) state.controlled = best;
  events.push({
    type: 'commentary',
    text: through
      ? `${from.name} slides it into space for ${best.name} to chase!`
      : `${from.name} finds ${best.name}. ${team.name} keep it moving.`,
  });
}

export function shootBall(state, from, aimX, aimY, power, events) {
  const speed = TUNING.shotMinSpeed + (TUNING.shotMaxSpeed - TUNING.shotMinSpeed) * power;
  const lift = 60 + power * 300;
  strikeBall(state, from, aimX, aimY, speed, lift, events, 'shot');
  state.stats.shots[from.team] += 1;
  state.crowdExcite = Math.min(1, state.crowdExcite + 0.35);
  events.push({
    type: 'commentary',
    text: power > 0.75
      ? `${from.name} absolutely leathers it!`
      : `${from.name} lets fly toward the far corner!`,
  });
}

function keeperPunt(state, keeper, events) {
  const team = state.teams[keeper.team];
  const target = team.players[4];
  // Aim at the midfielder's feet with a little lead, not into a
  // crowd: a punt the receiver can actually gather.
  const tx = target.x + team.dir * 70;
  const ty = target.y;
  strikeBall(state, keeper, tx, ty, 620, 300, events, 'pass');
  state.ball.receiver = target;
  events.push({ type: 'commentary', text: `${keeper.name} launches it long from the back.` });
}

// --- Goals and restarts ---------------------------------------------

function spawnConfetti(state, x, y, colours) {
  for (let i = 0; i < 160; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 90 + Math.random() * 340;
    state.confetti.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 190,
      life: 1.6 + Math.random() * 1.4,
      size: 4 + Math.random() * 6,
      colour: colours[i % colours.length],
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 12,
    });
  }
}

function awardGoal(state, scoringTeam, events) {
  const team = state.teams[scoringTeam];
  team.score += 1;
  state.phase = 'goal';
  state.phaseTimer = 3.0;
  state.crowdExcite = 1;
  const scorer = state.ball.lastTouch === scoringTeam
    ? nearestPlayer(state, scoringTeam, state.ball.x, state.ball.y)
    : null;
  state.lastScorer = scorer;
  spawnConfetti(state, state.ball.x, state.ball.y,
    [team.shirt, team.trim, '#ffffff', '#ffd75e']);
  events.push({ type: 'goal', team: scoringTeam, scorer: scorer ? scorer.name : '' });
  events.push({ type: 'cheer', big: scoringTeam === 0 });
  if (scoringTeam !== 0) events.push({ type: 'groan' });
  events.push({
    type: 'commentary',
    text: scoringTeam === 0
      ? `GOAL! ${scorer ? scorer.name : 'Harbor'} scores and the harbor end erupts!`
      : `Goal for Ember. ${scorer ? scorer.name : 'Ember'} wheels away in celebration.`,
  });
}

function restartWith(state, teamIndex, x, y, label, events) {
  const ball = state.ball;
  ball.x = clamp(x, PITCH.left + 16, PITCH.right - 16);
  ball.y = clamp(y, PITCH.top + 16, PITCH.bottom - 16);
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.receiver = null; ball.shotBy = -1;
  const taker = nearestPlayer(state, teamIndex, ball.x, ball.y, { outfieldOnly: true });
  taker.x = ball.x - state.teams[teamIndex].dir * 24;
  taker.y = ball.y;
  ball.owner = taker;
  ball.lastTouch = teamIndex;
  if (teamIndex === 0) state.controlled = taker;
  state.phase = 'restart';
  state.phaseTimer = 1.0;
  state.restartLabel = label;
  events.push({ type: 'banner', text: label, sub: state.teams[teamIndex].name });
  events.push({ type: 'commentary', text: `${label} to ${state.teams[teamIndex].name}.` });
}

function checkBoundaries(state, events) {
  const ball = state.ball;
  const c = pitchCentre();
  const mouthHalf = PITCH.goalMouth / 2;
  const inMouth = Math.abs(ball.y - c.y) < mouthHalf;

  // Crossed a goal line.
  if (ball.x < PITCH.left - 6 || ball.x > PITCH.right + 6) {
    const crossedRight = ball.x > PITCH.right;
    const attackingTeam = state.teams[0].dir > 0
      ? (crossedRight ? 0 : 1)
      : (crossedRight ? 1 : 0);
    if (inMouth && ball.z < TUNING.crossbarHeight) {
      if (ball.shotBy === attackingTeam) state.stats.onTarget[attackingTeam] += 1;
      awardGoal(state, attackingTeam, events);
      return;
    }
    if (inMouth && ball.z >= TUNING.crossbarHeight) {
      events.push({ type: 'commentary', text: 'Over the bar! The crowd behind the goal ducks.' });
      events.push({ type: 'groan' });
    }
    const defendingTeam = 1 - attackingTeam;
    if (ball.lastTouch === defendingTeam) {
      const cornerY = ball.y < c.y ? PITCH.top + 18 : PITCH.bottom - 18;
      const cornerX = crossedRight ? PITCH.right - 18 : PITCH.left + 18;
      restartWith(state, attackingTeam, cornerX, cornerY, 'CORNER', events);
    } else {
      const spot = slotPosition(state.teams[defendingTeam], 0.09, 0.5);
      restartWith(state, defendingTeam, spot.x, spot.y, 'GOAL KICK', events);
    }
    return;
  }

  // Crossed a touchline.
  if (ball.y < PITCH.top - 6 || ball.y > PITCH.bottom + 6) {
    const throwTeam = 1 - ball.lastTouch;
    const y = ball.y < PITCH.top ? PITCH.top + 14 : PITCH.bottom - 14;
    restartWith(state, throwTeam, ball.x, y, 'THROW-IN', events);
  }
}

// --- Player brains ----------------------------------------------------

function teamShapeTarget(state, p) {
  const team = state.teams[p.team];
  const progress = ballProgress(state, team);
  const hasBall = state.ball.owner && state.ball.owner.team === p.team;
  let u = p.homeU + (progress - 0.5) * (p.role === 'GK' ? 0.02 : 0.24);
  if (hasBall && p.role !== 'GK') u += 0.07;
  if (!hasBall && p.role === 'FW') u -= 0.05;
  u = clamp(u, 0.03, 0.94);
  const ballV = (state.ball.y - PITCH.top) / pitchHeight();
  const v = clamp(p.homeV + (ballV - 0.5) * 0.16, 0.06, 0.94);
  return slotPosition(team, u, v);
}

function keeperBrain(state, p, dt) {
  const team = state.teams[p.team];
  const goal = ownGoalCentre(team);
  const c = pitchCentre();
  const ball = state.ball;
  const lineX = goal.x + team.dir * 34;
  const mouthHalf = PITCH.goalMouth / 2 - 14;
  const trackY = clamp(c.y + (ball.y - c.y) * 0.62, c.y - mouthHalf, c.y + mouthHalf);
  const speed = TUNING.keeperSpeed * (p.team === 0 ? 1 : state.difficulty.keeperReach);
  p.dive = Math.max(0, p.dive - dt * 2.2);

  // A shot flying at this goal: dive toward where it will cross.
  const incoming = ball.shotBy === 1 - p.team
    && Math.sign(ball.vx) === -team.dir
    && Math.abs(ball.x - goal.x) < 430;
  if (incoming && Math.abs(ball.vx) > 60) {
    const t = (lineX - ball.x) / ball.vx;
    if (t > 0 && t < 0.9) {
      const crossY = clamp(ball.y + ball.vy * t, c.y - mouthHalf - 26, c.y + mouthHalf + 26);
      moveToward(p, lineX, crossY, speed * 1.55, dt);
      if (Math.abs(crossY - p.y) > 42) p.dive = 1;
      return;
    }
  }
  moveToward(p, lineX, trackY, speed, dt);
  p.face = angleTo(p.x, p.y, ball.x, ball.y);
}

function aiCarrierBrain(state, p, dt, events) {
  const team = state.teams[p.team];
  const goal = goalCentre(team);
  const ball = state.ball;
  const presser = nearestPlayer(state, 1 - p.team, p.x, p.y, { outfieldOnly: true });
  const pressDist = presser ? dist(p.x, p.y, presser.x, presser.y) : 999;
  const goalDist = dist(p.x, p.y, goal.x, goal.y);

  p.thinkIn -= dt;
  if (p.thinkIn <= 0) {
    p.thinkIn = state.difficulty.aiThink * (0.7 + Math.random() * 0.6);
    if (goalDist < 335 && Math.abs(p.y - goal.y) < 250) {
      const keeper = state.teams[1 - p.team].players[0];
      const corner = goal.y + (keeper.y < goal.y ? 58 : -58) * (0.7 + Math.random() * 0.5);
      shootBall(state, p, goal.x + team.dir * 10, corner, 0.45 + Math.random() * 0.45, events);
      return;
    }
    if (pressDist < 120 && Math.random() < 0.75) {
      passBall(state, p, goal.x, p.y + (Math.random() - 0.5) * 240, events, Math.random() < 0.3);
      return;
    }
    if (Math.random() < 0.16) {
      passBall(state, p, goal.x, pitchCentre().y + (Math.random() - 0.5) * 320, events, false);
      return;
    }
  }

  // Dribble at goal, veering away from the nearest presser.
  let tx = goal.x;
  let ty = goal.y + Math.sin(state.time * 0.9 + p.number) * 90;
  if (presser && pressDist < 170) {
    ty += (p.y < presser.y ? -1 : 1) * 130;
  }
  ty = clamp(ty, PITCH.top + 46, PITCH.bottom - 46);
  const speed = TUNING.walkSpeed * 0.99 * state.difficulty.aiSpeed
    * (0.72 + p.stamina * 0.28);
  moveToward(p, tx, ty, speed, dt);
  p.stamina = clamp(p.stamina - dt * 0.02, 0.25, 1);
  void ball;
}

function aiTeamBrain(state, teamIndex, dt, events) {
  const team = state.teams[teamIndex];
  const ball = state.ball;
  const owner = ball.owner;
  const defending = owner && owner.team !== teamIndex;
  const looseBall = !owner;
  const pressers = [...team.players]
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));

  for (const p of team.players) {
    if (p === owner) {
      if (teamIndex !== 0) aiCarrierBrain(state, p, dt, events);
      continue;
    }
    if (p.role === 'GK') { keeperBrain(state, p, dt); continue; }
    if (p === ball.receiver) {
      moveToward(p, ball.x + ball.vx * 0.18, ball.y + ball.vy * 0.18,
        TUNING.sprintSpeed * 0.92, dt);
      continue;
    }
    const isHumanControlled = teamIndex === 0 && p === state.controlled;
    if (isHumanControlled) continue;
    const pressRank = pressers.indexOf(p);
    const shouldPress = (defending && pressRank === 0)
      || (looseBall && pressRank === 0 && ball.shotBy === -1);
    const shouldCover = defending && pressRank === 1;
    if (shouldPress) {
      const speed = TUNING.sprintSpeed * 0.94
        * (teamIndex === 0 ? 1 : state.difficulty.press)
        * (0.7 + p.stamina * 0.3);
      moveToward(p, ball.x, ball.y, speed, dt);
      p.stamina = clamp(p.stamina - dt * TUNING.staminaDrain * 0.8, 0.15, 1);
    } else if (shouldCover) {
      const goal = ownGoalCentre(team);
      moveToward(p, (ball.x + goal.x) / 2, (ball.y + goal.y) / 2,
        TUNING.walkSpeed * 1.05, dt);
      p.stamina = clamp(p.stamina + dt * TUNING.staminaRegen, 0, 1);
    } else {
      const target = teamShapeTarget(state, p);
      const d = dist(p.x, p.y, target.x, target.y);
      moveToward(p, target.x, target.y,
        d > 190 ? TUNING.sprintSpeed * 0.85 : TUNING.walkSpeed, dt);
      p.stamina = clamp(p.stamina + dt * TUNING.staminaRegen, 0, 1);
    }
    clampToPitch(p);
  }
}

function tryTackles(state, dt, events) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (!carrier || carrier.role === 'GK') return;
  for (const team of state.teams) {
    if (team === state.teams[carrier.team]) continue;
    for (const p of team.players) {
      p.tackleCd = Math.max(0, p.tackleCd - dt);
      if (p.role === 'GK' || p.tackleCd > 0) continue;
      if (dist(p.x, p.y, carrier.x, carrier.y) > TUNING.tackleRange) continue;
      p.tackleCd = TUNING.tackleCooldown;
      const isControlled = p === state.controlled;
      // The human carrier gets a fairer duel: shielding the ball
      // under direct control beats an automatic press more often.
      const carrierShield = carrier === state.controlled ? 0.68 : 1;
      const chance = (isControlled ? 0.62 : 0.4) * carrierShield
        * (0.55 + p.stamina * 0.45)
        * (carrier.stamina < 0.35 ? 1.25 : 1);
      if (Math.random() < chance) {
        ball.owner = p;
        ball.lastTouch = p.team;
        ball.receiver = null;
        ball.shotBy = -1;
        carrier.stamina = clamp(carrier.stamina - 0.05, 0, 1);
        if (p.team === 0) {
          state.controlled = p;
        } else {
          // Hand the human the nearest defender so they can press
          // straight away instead of watching from upfield.
          state.controlled = nearestPlayer(state, 0, ball.x, ball.y, { outfieldOnly: true });
        }
        events.push({
          type: 'commentary',
          text: `${p.name} wins it back with a clean tackle!`,
        });
        events.push({ type: 'cheer', big: false });
        return;
      }
      // Beaten: the carrier rides the challenge and the tackler stumbles.
      p.stamina = clamp(p.stamina - 0.04, 0, 1);
      events.push({
        type: 'commentary',
        text: `${carrier.name} shrugs off ${p.name} and drives on.`,
      });
    }
  }
}

// --- Ball physics -----------------------------------------------------

function updateBall(state, dt, events) {
  const ball = state.ball;
  if (ball.owner) {
    const owner = ball.owner;
    const gap = TUNING.dribbleGap;
    ball.x = owner.x + Math.cos(owner.face) * gap;
    ball.y = owner.y + Math.sin(owner.face) * gap;
    ball.z = 0; ball.vz = 0;
    ball.vx = owner.vx; ball.vy = owner.vy;
    ball.spin += dt * 6;
    state.stats.possession[owner.team] += dt;
    if (owner.role === 'GK') {
      owner.holdTimer += dt;
      if (owner.holdTimer > 1.15) {
        owner.holdTimer = 0;
        keeperPunt(state, owner, events);
      }
    }
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = Math.abs(ball.vz) > 120 ? -ball.vz * 0.42 : 0; }
  }
  const keep = Math.pow(TUNING.ballFriction, dt);
  if (ball.z === 0) { ball.vx *= keep; ball.vy *= keep; }
  ball.spin += dt * Math.hypot(ball.vx, ball.vy) * 0.02;

  state.trail.push({ x: ball.x, y: ball.y, z: ball.z, life: 0.28 });
  if (state.trail.length > 26) state.trail.shift();

  // Posts: two circles at each goal mouth.
  const c = pitchCentre();
  const mouthHalf = PITCH.goalMouth / 2;
  for (const gx of [PITCH.left, PITCH.right]) {
    for (const gy of [c.y - mouthHalf, c.y + mouthHalf]) {
      const d = dist(ball.x, ball.y, gx, gy);
      if (d < TUNING.ballRadius + 6 && ball.z < TUNING.crossbarHeight + 14) {
        const a = angleTo(gx, gy, ball.x, ball.y);
        const speed = Math.hypot(ball.vx, ball.vy) * TUNING.ballBounce;
        ball.vx = Math.cos(a) * speed;
        ball.vy = Math.sin(a) * speed;
        ball.x = gx + Math.cos(a) * (TUNING.ballRadius + 7);
        ball.y = gy + Math.sin(a) * (TUNING.ballRadius + 7);
        if (ball.shotBy !== -1) {
          events.push({ type: 'post' });
          events.push({ type: 'commentary', text: 'Off the post! So close!' });
          events.push({ type: 'groan' });
          state.crowdExcite = Math.min(1, state.crowdExcite + 0.4);
        }
        ball.shotBy = -1;
      }
    }
  }

  checkBoundaries(state, events);
  if (state.phase !== 'play') return;

  // Collection: the intended receiver gathers it, keepers catch or
  // parry, and anyone else blocks a slow ball.
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const team of state.teams) {
    for (const p of team.players) {
      const reach = p.role === 'GK' ? 30 : 24;
      if (dist(p.x, p.y, ball.x, ball.y) > reach || ball.z > 52) continue;
      if (p.role === 'GK' && ball.shotBy === 1 - p.team) {
        if (speed > 700 && Math.random() < 0.72) {
          const a = angleTo(p.x, p.y, ball.x, ball.y) + (Math.random() - 0.5) * 1.5;
          ball.vx = Math.cos(a) * speed * 0.42;
          ball.vy = Math.sin(a) * speed * 0.42;
          ball.shotBy = -1;
          ball.lastTouch = p.team;
          p.dive = 1;
          events.push({ type: 'commentary', text: `${p.name} parries it away! What a stop!` });
          events.push({ type: 'cheer', big: p.team === 0 });
          state.crowdExcite = Math.min(1, state.crowdExcite + 0.45);
          return;
        }
        ball.owner = p;
        ball.lastTouch = p.team;
        ball.shotBy = -1;
        p.holdTimer = 0;
        p.dive = 1;
        state.stats.onTarget[1 - p.team] += 1;
        events.push({ type: 'commentary', text: `Held by ${p.name}! Safe hands.` });
        events.push({ type: 'cheer', big: p.team === 0 });
        return;
      }
      if (p === ball.receiver || speed < 300) {
        if (ball.shotBy !== -1 && p.team === ball.shotBy) continue;
        ball.owner = p;
        ball.lastTouch = p.team;
        ball.receiver = null;
        ball.shotBy = -1;
        p.face = angleTo(p.x, p.y, goalCentre(team).x, goalCentre(team).y);
        if (p.team === 0 && p.role !== 'GK') state.controlled = p;
        if (p.team !== 0 && p.role !== 'GK') {
          state.controlled = nearestPlayer(state, 0, ball.x, ball.y, { outfieldOnly: true });
        }
        return;
      }
      // A body in the way of a firm pass or shot deflects it.
      if (speed >= 300) {
        const a = angleTo(p.x, p.y, ball.x, ball.y) + (Math.random() - 0.5) * 0.9;
        ball.vx = Math.cos(a) * speed * TUNING.ballBounce;
        ball.vy = Math.sin(a) * speed * TUNING.ballBounce;
        ball.lastTouch = p.team;
        ball.receiver = null;
        if (ball.shotBy !== -1) {
          events.push({ type: 'commentary', text: `Blocked by ${p.name}! Bodies on the line.` });
          ball.shotBy = -1;
        }
        return;
      }
    }
  }
}

// --- Human control ------------------------------------------------------

function humanControl(state, dt, controls, events) {
  const ball = state.ball;
  const me = state.controlled;
  if (!me) return;

  if (controls.switchPlayer && ball.owner?.team !== 0) {
    const sorted = state.teams[0].players
      .filter((p) => p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    const idx = sorted.indexOf(me);
    state.controlled = sorted[(idx + 1) % sorted.length];
  }
  const player = state.controlled;
  const sprinting = controls.sprint && player.stamina > 0.04
    && (controls.move.x !== 0 || controls.move.y !== 0);
  const speed = (sprinting ? TUNING.sprintSpeed : TUNING.walkSpeed)
    * (0.74 + player.stamina * 0.26);
  if (controls.move.x !== 0 || controls.move.y !== 0) {
    player.x += controls.move.x * speed * dt;
    player.y += controls.move.y * speed * dt;
    player.vx = controls.move.x * speed;
    player.vy = controls.move.y * speed;
    player.face = Math.atan2(controls.move.y, controls.move.x);
    player.runPhase += dt * speed * 0.055;
  } else {
    player.vx *= 0.7; player.vy *= 0.7;
    if (ball.owner === player) {
      player.face = angleTo(player.x, player.y, controls.mouse.x, controls.mouse.y);
    }
  }
  clampToPitch(player);
  player.stamina = clamp(
    player.stamina + dt * (sprinting ? -TUNING.staminaDrain : TUNING.staminaRegen),
    0.05, 1,
  );

  if (ball.owner !== player) {
    state.charge = 0;
    state.charging = false;
    if (controls.pass) {
      // A lunging tackle: quicker recovery if it lands.
      player.tackleCd = Math.min(player.tackleCd, 0.15);
    }
    return;
  }

  if (controls.pass) {
    passBall(state, player, controls.mouse.x, controls.mouse.y, events, false);
    state.charge = 0;
    state.charging = false;
    return;
  }
  if (controls.through) {
    passBall(state, player, controls.mouse.x, controls.mouse.y, events, true);
    state.charge = 0;
    state.charging = false;
    return;
  }
  if (controls.shootHeld) {
    state.charging = true;
    state.charge = clamp(state.charge + dt / 0.85, 0, 1);
  } else if (state.charging) {
    const goal = goalCentre(state.teams[0]);
    const aimX = clamp(controls.mouse.x, goal.x - 60, goal.x + 60);
    const aimY = clamp(controls.mouse.y,
      pitchCentre().y - PITCH.goalMouth / 2 - 30,
      pitchCentre().y + PITCH.goalMouth / 2 + 30);
    shootBall(state, player, aimX, aimY, Math.max(0.22, state.charge), events);
    state.charge = 0;
    state.charging = false;
  }
}

// --- Main update --------------------------------------------------------

export function updateMatch(state, dt, controls) {
  const events = [];
  state.time += dt;
  state.crowdExcite = clamp(state.crowdExcite - dt * 0.14, 0.18, 1);
  for (const piece of state.confetti) {
    piece.life -= dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.vy += 260 * dt;
    piece.vx *= 0.985;
    piece.rot += piece.spin * dt;
  }
  state.confetti = state.confetti.filter((piece) => piece.life > 0);
  for (const mark of state.trail) mark.life -= dt;
  state.trail = state.trail.filter((mark) => mark.life > 0);

  if (state.phase === 'menu' || state.phase === 'fulltime') return events;

  if (state.phase === 'goal' || state.phase === 'restart' || state.phase === 'halftime') {
    state.phaseTimer -= dt;
    // Players drift back toward their shape while play is stopped.
    for (const team of state.teams) {
      for (const p of team.players) {
        if (p.role === 'GK') continue;
        const target = teamShapeTarget(state, p);
        moveToward(p, target.x, target.y, TUNING.walkSpeed * 0.8, dt);
      }
    }
    if (state.phase === 'goal') {
      const scorerTeam = state.lastScorer ? state.lastScorer.team : 0;
      const mates = state.teams[scorerTeam].players;
      mates.forEach((p, i) => {
        if (p.role === 'GK') return;
        p.y += Math.sin(state.time * 9 + i * 1.7) * 26 * dt;
      });
    }
    if (state.phaseTimer <= 0) {
      if (state.phase === 'goal') {
        const conceding = state.lastScorer ? 1 - state.lastScorer.team : 1;
        kickoff(state, conceding);
        state.phase = 'play';
        events.push({ type: 'whistle', count: 1 });
      } else if (state.phase === 'halftime') {
        state.phase = 'play';
        events.push({ type: 'whistle', count: 1 });
        events.push({ type: 'commentary', text: 'Second half under way. Harbor now attack the left-hand goal.' });
      } else {
        state.phase = 'play';
      }
    }
    return events;
  }

  // Live play.
  state.clock += dt * (90 / state.matchSeconds);
  if (state.half === 1 && state.clock >= 45) {
    state.half = 2;
    state.clock = 45;
    state.teams[0].dir = -1;
    state.teams[1].dir = 1;
    state.phase = 'halftime';
    state.phaseTimer = 2.4;
    kickoff(state, 1);
    events.push({ type: 'whistle', count: 2 });
    events.push({ type: 'banner', text: 'HALF TIME', sub: `${state.teams[0].short} ${state.teams[0].score} – ${state.teams[1].score} ${state.teams[1].short}` });
    events.push({ type: 'commentary', text: 'Half time. A breather, a team talk, and the ends change.' });
    for (const team of state.teams) {
      for (const p of team.players) p.stamina = clamp(p.stamina + 0.35, 0, 1);
    }
    return events;
  }
  if (state.clock >= 90) {
    state.clock = 90;
    state.phase = 'fulltime';
    events.push({ type: 'whistle', count: 3, long: true });
    events.push({ type: 'fulltime' });
    return events;
  }

  humanControl(state, dt, controls, events);
  aiTeamBrain(state, 0, dt, events);
  aiTeamBrain(state, 1, dt, events);
  tryTackles(state, dt, events);
  updateBall(state, dt, events);
  return events;
}

export function clockText(state) {
  const totalSeconds = Math.floor(state.clock * 60);
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
