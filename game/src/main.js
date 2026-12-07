// Entry point for Golden Boot: wires the match simulation to the
// page — scoreboard, clock, stamina and shot meters, commentary
// ticker, menus — and turns simulation events into sound and banners.
// Also stages the four screenshot scenes when the page is opened
// with ?shot=cover|attack|goal|fulltime.

import { PITCH, pitchCentre } from './config.js';
import { attachInput, consumeActions, input, moveVector, sprintHeld } from './input.js';
import {
  createMatch, startMatch, updateMatch, clockText,
  resetPositions, slotPosition,
} from './world.js';
import { drawMatch } from './render.js';
import {
  unlockAudio, whistle, kick, postClang, crowdCheer, crowdGroan, uiClick,
} from './audio.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const els = {
  score: document.getElementById('score'),
  clock: document.getElementById('clock'),
  half: document.getElementById('half'),
  stamina: document.getElementById('stamina-fill'),
  power: document.getElementById('power-fill'),
  commentary: document.getElementById('commentary'),
  banner: document.getElementById('banner'),
  menu: document.getElementById('menu'),
  fulltime: document.getElementById('fulltime'),
  paused: document.getElementById('paused'),
  finalTitle: document.getElementById('final-title'),
  finalScore: document.getElementById('final-score'),
  finalNote: document.getElementById('final-note'),
};

const settings = { difficulty: 'pro', matchSeconds: 180 };
let state = createMatch(settings);
let paused = false;
let bannerTimer = null;
const shotMode = new URLSearchParams(location.search).get('shot');

function showBanner(text, sub = '', holdMs = 1700) {
  els.banner.innerHTML = sub ? `${text}<small>${sub}</small>` : text;
  els.banner.classList.add('show');
  if (bannerTimer) clearTimeout(bannerTimer);
  if (holdMs > 0) {
    bannerTimer = setTimeout(() => els.banner.classList.remove('show'), holdMs);
  }
}

function say(text) {
  els.commentary.textContent = text;
}

function possessionShare() {
  const [a, b] = state.stats.possession;
  if (a + b < 1) return 50;
  return Math.round((a / (a + b)) * 100);
}

function showFullTime() {
  const [home, away] = state.teams;
  els.finalScore.textContent = `${home.short} ${home.score} – ${away.score} ${away.short}`;
  const shots = `${state.stats.shots[0]} shots (${state.stats.onTarget[0]} on target) to `
    + `${state.stats.shots[1]} (${state.stats.onTarget[1]}), ${possessionShare()}% possession`;
  if (home.score > away.score) {
    els.finalTitle.textContent = 'HARBOR LIFT THE CUP!';
    els.finalNote.textContent = `The Golden Boot is yours. Match stats: ${shots}. `
      + 'The harbor end sings long into the night.';
    crowdCheer(true);
  } else if (home.score < away.score) {
    els.finalTitle.textContent = 'EMBER TAKE THE CUP';
    els.finalNote.textContent = `So close. Match stats: ${shots}. `
      + 'Run it back — finals are won on the second attempt.';
    crowdGroan();
  } else {
    els.finalTitle.textContent = 'HONOURS EVEN';
    els.finalNote.textContent = `A draw in the final, shared spoils. Match stats: ${shots}. `
      + 'One more match to settle it?';
  }
  els.fulltime.hidden = false;
  say(`Full time: ${home.name} ${home.score}, ${away.name} ${away.score}.`);
}

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'commentary') say(event.text);
    else if (event.type === 'kick') kick(event.power);
    else if (event.type === 'post') postClang();
    else if (event.type === 'cheer') crowdCheer(event.big);
    else if (event.type === 'groan') crowdGroan();
    else if (event.type === 'whistle') whistle(event.count, event.long);
    else if (event.type === 'banner') showBanner(event.text, event.sub, 1500);
    else if (event.type === 'goal') {
      const team = state.teams[event.team];
      showBanner('GOAL!', `${event.scorer} · ${team.short} ${state.teams[0].score} – ${state.teams[1].score}`, 2600);
    } else if (event.type === 'fulltime') {
      showBanner('FULL TIME', '', 2200);
      setTimeout(showFullTime, 900);
    }
  }
}

function syncHud() {
  els.score.textContent = `${state.teams[0].score} – ${state.teams[1].score}`;
  els.clock.textContent = clockText(state);
  els.half.textContent = state.phase === 'fulltime'
    ? 'Full time'
    : state.half === 1 ? '1st half' : '2nd half';
  const stamina = state.controlled ? state.controlled.stamina : 1;
  els.stamina.style.width = `${Math.round(stamina * 100)}%`;
  els.power.style.width = `${Math.round(state.charge * 100)}%`;
}

function beginMatch() {
  unlockAudio();
  state = createMatch(settings);
  startMatch(state);
  paused = false;
  els.menu.hidden = true;
  els.fulltime.hidden = true;
  els.paused.hidden = true;
  whistle(1);
  say('We are under way in the Harbor League Final. Harbor in teal, attacking right.');
  showBanner('KICK OFF', 'HARBOR ROVERS vs EMBER ATHLETIC', 1400);
}

function wireMenu() {
  document.querySelectorAll('#difficulty-row button').forEach((button) => {
    button.addEventListener('click', () => {
      unlockAudio(); uiClick();
      settings.difficulty = button.dataset.difficulty;
      document.querySelectorAll('#difficulty-row button')
        .forEach((b) => b.classList.toggle('selected', b === button));
    });
  });
  document.querySelectorAll('#length-row button').forEach((button) => {
    button.addEventListener('click', () => {
      unlockAudio(); uiClick();
      settings.matchSeconds = Number(button.dataset.length);
      document.querySelectorAll('#length-row button')
        .forEach((b) => b.classList.toggle('selected', b === button));
    });
  });
  document.getElementById('kickoff').addEventListener('click', beginMatch);
  document.getElementById('rematch').addEventListener('click', beginMatch);
  document.getElementById('to-menu').addEventListener('click', () => {
    els.fulltime.hidden = true;
    els.menu.hidden = false;
    state = createMatch(settings);
  });
  document.getElementById('resume').addEventListener('click', () => {
    paused = false;
    els.paused.hidden = true;
  });
  document.getElementById('restart-paused').addEventListener('click', beginMatch);
  canvas.addEventListener('mousedown', unlockAudio);
}

// --- Screenshot staging -------------------------------------------------
// Each scene is the real game state, arranged mid-moment: a carrier
// shaping a move, a shot rising toward the corner, a goal celebration
// and the full-time result. The simulation is frozen in shot mode so
// the frame holds still; the crowd and confetti keep moving.

function place(teamIndex, playerIndex, u, v, face) {
  const team = state.teams[teamIndex];
  const p = team.players[playerIndex];
  const pos = slotPosition(team, u, v);
  p.x = pos.x; p.y = pos.y;
  if (face !== undefined) p.face = face;
  return p;
}

function scatterConfetti(x, y, count) {
  const colours = ['#0e7c86', '#ffd75e', '#ffffff', '#f2b234'];
  for (let i = 0; i < count; i += 1) {
    state.confetti.push({
      x: x + (Math.random() - 0.5) * 420,
      y: y - Math.random() * 220,
      vx: (Math.random() - 0.5) * 90,
      vy: 40 + Math.random() * 110,
      life: 2.4 + Math.random() * 2,
      size: 5 + Math.random() * 6,
      colour: colours[i % colours.length],
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 9,
    });
  }
}

function stageShot(name) {
  els.menu.hidden = true;
  state.phase = 'play';
  resetPositions(state);
  const c = pitchCentre();

  if (name === 'cover') {
    state.teams[0].score = 1;
    state.clock = 38.4;
    const tara = place(0, 4, 0.58, 0.44, 0.25);
    place(0, 5, 0.76, 0.58, 0);
    place(0, 3, 0.46, 0.68, -0.3);
    place(1, 3, 0.50, 0.33, Math.PI);
    place(1, 4, 0.36, 0.62, Math.PI);
    place(1, 5, 0.58, 0.52, Math.PI);
    state.ball.owner = tara;
    state.ball.x = tara.x + 26;
    state.ball.y = tara.y + 6;
    state.controlled = tara;
    state.crowdExcite = 0.55;
    say('Tara carries it through midfield, Damar peeling off the last defender…');
  } else if (name === 'attack') {
    state.teams[0].score = 1;
    state.teams[1].score = 1;
    state.clock = 44.2;
    const damar = place(0, 5, 0.80, 0.56, -0.35);
    place(0, 4, 0.66, 0.34, 0.2);
    place(1, 1, 0.16, 0.66, Math.PI);
    const voss = state.teams[1].players[0];
    voss.x = PITCH.right - 40;
    voss.y = c.y - 52;
    voss.dive = 1;
    voss.face = Math.PI;
    state.ball.owner = null;
    state.ball.x = PITCH.right - 150;
    state.ball.y = c.y - 38;
    state.ball.z = 26;
    state.ball.shotBy = 0;
    for (let i = 1; i <= 7; i += 1) {
      state.trail.push({
        x: state.ball.x - i * 26,
        y: state.ball.y + i * 11,
        z: Math.max(0, 26 - i * 4),
        life: 0.3,
      });
    }
    state.controlled = damar;
    state.charge = 0.82;
    state.crowdExcite = 0.9;
    say('Damar lets fly toward the far corner — Voss at full stretch!');
  } else if (name === 'goal') {
    state.half = 2;
    state.teams[0].dir = -1;
    state.teams[1].dir = 1;
    state.teams[0].score = 2;
    state.teams[1].score = 1;
    state.clock = 84.6;
    resetPositions(state);
    const damar = place(0, 5, 0.90, 0.42, Math.PI);
    place(0, 4, 0.78, 0.60, Math.PI);
    place(0, 3, 0.66, 0.36, Math.PI);
    state.ball.owner = null;
    state.ball.x = PITCH.left - 14;
    state.ball.y = c.y - 34;
    state.ball.z = 6;
    state.lastScorer = damar;
    state.controlled = damar;
    state.phase = 'goal';
    state.crowdExcite = 1;
    scatterConfetti(PITCH.left + 190, c.y, 170);
    showBanner('GOAL!', 'Damar · HARBOR 2 – 1', 0);
    say('GOAL! Damar scores and the harbor end erupts!');
  } else if (name === 'fulltime') {
    state.half = 2;
    state.teams[0].dir = -1;
    state.teams[1].dir = 1;
    state.teams[0].score = 2;
    state.teams[1].score = 1;
    state.clock = 90;
    state.stats.shots = [11, 8];
    state.stats.onTarget = [6, 4];
    state.stats.possession = [104, 76];
    resetPositions(state);
    state.ball.owner = state.teams[0].players[4];
    state.ball.x = state.ball.owner.x + 24;
    state.ball.y = state.ball.owner.y;
    state.phase = 'fulltime';
    state.crowdExcite = 1;
    scatterConfetti(c.x, c.y - 60, 150);
    showFullTime();
  }
  syncHud();
}

// --- Main loop ------------------------------------------------------------

attachInput(canvas);
wireMenu();
if (shotMode) stageShot(shotMode);
else say('Welcome to the Harbor League Final. Pick a difficulty and kick off.');

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const actions = consumeActions();

  if (actions.pause && state.phase === 'play') {
    paused = !paused;
    els.paused.hidden = !paused;
  }
  if (actions.restart && state.phase !== 'menu') beginMatch();

  if (!paused && !shotMode) {
    const controls = {
      move: moveVector(),
      sprint: sprintHeld(),
      pass: actions.pass,
      through: actions.through,
      switchPlayer: actions.switchPlayer,
      shootHeld: input.shootHeld,
      mouse: input.mouse,
    };
    handleEvents(updateMatch(state, dt, controls));
  } else if (shotMode) {
    // Frozen scene, living crowd: advance only the presentation clock.
    state.time += dt;
    for (const piece of state.confetti) {
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.rot += piece.spin * dt;
      if (piece.y > PITCH.bottom) piece.y = PITCH.top - 30;
    }
  }

  drawMatch(ctx, state);
  syncHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing in a headless browser.
window.__goldenBoot = {
  get state() { return state; },
  beginMatch,
  settings,
  input,
};
