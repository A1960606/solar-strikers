// Solar Strikers — shared constants. Everything is in canvas pixels; the pitch is
// rendered top-down inside a 1280 x 800 frame.

export const WIDTH = 1280;
export const HEIGHT = 800;

export const PITCH = Object.freeze({
  x: 64,
  y: 132,
  w: 1152,
  h: 610,
  get left() { return this.x; },
  get right() { return this.x + this.w; },
  get top() { return this.y; },
  get bottom() { return this.y + this.h; },
  get cx() { return this.x + this.w / 2; },
  get cy() { return this.y + this.h / 2; },
});

// The goal mouth sits in the middle of each end line; the net is drawn behind it.
export const GOAL = Object.freeze({
  mouth: 168,
  depth: 34,
  get top() { return PITCH.cy - this.mouth / 2; },
  get bottom() { return PITCH.cy + this.mouth / 2; },
});

export const CENTER_CIRCLE_R = 78;
export const PENALTY_BOX = Object.freeze({ w: 190, h: 342, areaW: 82, areaH: 202 });
export const CORNER_R = 24;

export const HUD_H = 108;

export const TEAMS = Object.freeze({
  home: {
    id: 'home', name: 'SOLAR STRIKERS', short: 'SOL', dir: 1,
    color: '#ffb02e', color2: '#ffd97a', dark: '#5b3000', trim: '#fff3d0',
    gk: '#d7ff45', gkDark: '#4f5c00', score: '#ffc247',
  },
  away: {
    id: 'away', name: 'HARBOUR CITY', short: 'HAR', dir: -1,
    color: '#20c4b0', color2: '#7ef4e2', dark: '#043b38', trim: '#d6fff9',
    gk: '#b79cff', gkDark: '#31215c', score: '#68e6d4',
  },
});

// Four outfield players plus a keeper, in normalised pitch coordinates. The
// mirror() helper gives the away side the same shape, attacking left.
export const FORMATION = Object.freeze([
  { role: 'GK', x: 0.045, y: 0.50, no: 1 },
  { role: 'DEF', x: 0.235, y: 0.28, no: 2 },
  { role: 'DEF', x: 0.235, y: 0.72, no: 3 },
  { role: 'MID', x: 0.475, y: 0.50, no: 4 },
  { role: 'FWD', x: 0.680, y: 0.38, no: 9 },
]);

export const AWAY_NUMBERS = [1, 5, 6, 8, 10];

export const PLAYER_R = 14;
export const BALL_R = 9;

export const SPEED = Object.freeze({
  base: 228,
  sprint: 326,
  ai: 216,
  forward: 236,
  keeper: 205,
  accel: 10.5,
});

export const BALL = Object.freeze({
  friction: 0.47,      // velocity multiplier per second
  wallBounce: 0.67,
  postBounce: 0.52,
  controlR: 28,        // close enough to dribble
  kickLock: 0.16,      // seconds before the kicker can collect again
  maxSpeed: 1050,
});

export const MATCH_SECONDS = 120;
export const CELEBRATION_SECONDS = 2.5;
export const KICKOFF_DELAY = 0.65;

export const STAMINA = Object.freeze({
  max: 100,
  drain: 31,
  recover: 19,
  idleRecover: 27,
  sprintMin: 8,
});

export const UI = Object.freeze({
  font: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
  ink: '#f7fbff',
  dim: 'rgba(234, 247, 255, 0.62)',
  panel: 'rgba(4, 15, 24, 0.88)',
});

export function teamPlayers(team) {
  const t = TEAMS[team];
  return FORMATION.map((slot, i) => {
    const mirrored = team === 'away';
    return {
      id: `${team}-${i}`,
      team,
      role: slot.role,
      no: mirrored ? AWAY_NUMBERS[i] : slot.no,
      homeX: t.dir === 1 ? slot.x : 1 - slot.x,
      homeY: mirrored ? 1 - slot.y : slot.y,
      dir: t.dir,
    };
  });
}

export function slotPoint(player) {
  // Where this player wants to stand for his team, in pixels.
  return {
    x: PITCH.x + player.homeX * PITCH.w,
    y: PITCH.y + player.homeY * PITCH.h,
  };
}