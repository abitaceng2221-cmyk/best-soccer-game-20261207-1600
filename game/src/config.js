// Shared numbers for the Golden Boot final: pitch geometry, the two
// squads, formations and difficulty tuning. Everything the other
// modules need to agree on lives here so the rules stay in one place.

export const VIEW = { width: 1280, height: 800 };

// The playing surface inside the canvas. Goals sit on the left and
// right edges of this rectangle, centred vertically.
export const PITCH = {
  left: 96,
  right: 1184,
  top: 84,
  bottom: 716,
  goalMouth: 168, // height of each goal opening, in pixels
  goalDepth: 36, // how far the net sticks out behind the line
  boxWidth: 168, // penalty box depth from each goal line
  boxHeight: 392,
  sixWidth: 64,
  sixHeight: 216,
  centreRadius: 92,
  spotDistance: 118, // penalty spot from the goal line
};

export const pitchWidth = () => PITCH.right - PITCH.left;
export const pitchHeight = () => PITCH.bottom - PITCH.top;
export const pitchCentre = () => ({
  x: (PITCH.left + PITCH.right) / 2,
  y: (PITCH.top + PITCH.bottom) / 2,
});

// Formation slots in attacking coordinates: u runs from a team's own
// goal (0) to the goal it attacks (1), v runs across the pitch (0..1).
// Mirroring u by the team's direction gives world positions, which is
// what makes the half-time change of ends a one-line flip.
export const FORMATION = [
  { role: 'GK', u: 0.035, v: 0.50 },
  { role: 'DF', u: 0.20, v: 0.24 },
  { role: 'DF', u: 0.20, v: 0.76 },
  { role: 'MF', u: 0.42, v: 0.36 },
  { role: 'MF', u: 0.42, v: 0.64 },
  { role: 'FW', u: 0.62, v: 0.50 },
];

export const TEAMS = [
  {
    id: 'harbor',
    name: 'Harbor Rovers',
    short: 'HARBOR',
    shirt: '#0e7c86',
    shirtDark: '#09555e',
    shorts: '#0b2e3a',
    trim: '#ffd75e',
    keeperShirt: '#f2b234',
    human: true,
    players: [
      { name: 'Milo', number: 1 },
      { name: 'Raka', number: 4 },
      { name: 'Bimo', number: 5 },
      { name: 'Sena', number: 8 },
      { name: 'Tara', number: 10 },
      { name: 'Damar', number: 9 },
    ],
  },
  {
    id: 'ember',
    name: 'Ember Athletic',
    short: 'EMBER',
    shirt: '#e4572e',
    shirtDark: '#b23d1c',
    shorts: '#2b1608',
    trim: '#ffffff',
    keeperShirt: '#7ac74f',
    human: false,
    players: [
      { name: 'Voss', number: 1 },
      { name: 'Kian', number: 3 },
      { name: 'Rurik', number: 6 },
      { name: 'Alba', number: 7 },
      { name: 'Niko', number: 11 },
      { name: 'Petra', number: 9 },
    ],
  },
];

// Difficulty scales the computer side only: how fast Ember runs, how
// quickly its players decide, and how sharp its keeper is.
export const DIFFICULTY = {
  casual: { aiSpeed: 0.86, aiThink: 0.55, keeperReach: 0.8, press: 0.7 },
  pro: { aiSpeed: 0.97, aiThink: 0.38, keeperReach: 1.0, press: 1.0 },
  legend: { aiSpeed: 1.07, aiThink: 0.26, keeperReach: 1.18, press: 1.25 },
};

export const TUNING = {
  playerRadius: 17,
  ballRadius: 10,
  walkSpeed: 252, // pixels per second
  sprintSpeed: 372,
  keeperSpeed: 330,
  dribbleGap: 26, // how far ahead of the carrier the ball rides
  passSpeed: 560,
  throughSpeed: 470,
  shotMinSpeed: 520,
  shotMaxSpeed: 980,
  ballFriction: 0.62, // velocity kept per second on the grass
  ballBounce: 0.55, // velocity kept after hitting a post or a body
  tackleRange: 34,
  tackleCooldown: 0.85,
  staminaDrain: 0.16, // per second of sprinting
  staminaRegen: 0.055,
  crossbarHeight: 46, // ball height (z) that still counts as under the bar
};
