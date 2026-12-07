// The four deterministic screenshot states selected by ?shot=. They set up
// the same World the interactive game uses, with fixed scores, clocks and
// spread-out players, plus a seeded wobble so each seed still feels alive.

import { PITCH, MATCH_SECONDS } from './config.js';

export function shotFromQuery(search) {
  const shot = new URLSearchParams(search).get('shot');
  return shot === 'play' || shot === 'end' || shot === 'start' || shot === 'goal' ? shot : 'start';
}

function byRole(world, team, role, index = 0) {
  return world.players.filter((p) => p.team === team && p.role === role)[index] ?? null;
}

function place(p, x, y, facing = null) {
  if (!p) return;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.tvx = 0;
  p.tvy = 0;
  if (facing !== null) p.facing = facing;
}

function clearBall(world, x, y, vx = 0, vy = 0) {
  const b = world.ball;
  b.x = x;
  b.y = y;
  b.vx = vx;
  b.vy = vy;
  b.ownerId = null;
  b.lastKickerId = null;
  b.kickLock = 0;
  b.trail = [];
}

// Pre-seed the trail so the ball reads as moving even on the very first frame.
function seedTrail(world, points) {
  world.ball.trail = points.map(([x, y]) => ({ x, y }));
}

export function applyShot(world, shot) {
  const rng = world.rng;
  world.events = [];
  world.confetti = [];
  world.crowdFlash = 0;
  world.shake = 0;
  world.controlledId = null;

  if (shot === 'start') {
    world.phase = 'title';
    world.score = { home: 0, away: 0 };
    world.clock = MATCH_SECONDS;
    world.stats = { home: { shots: 0, possession: 0 }, away: { shots: 0, possession: 0 } };
    world.resetPositions('home');
    world.ball.x = PITCH.cx;
    world.ball.y = PITCH.cy;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.kickLock = 0;
    return;
  }

  if (shot === 'play') {
    world.phase = 'playing';
    world.score = { home: 1, away: 0 };
    world.clock = 72;
    world.stats = { home: { shots: 7, possession: 34 }, away: { shots: 4, possession: 29 } };

    const homeGK = byRole(world, 'home', 'GK');
    const homeDefL = byRole(world, 'home', 'DEF', 0);
    const homeDefR = byRole(world, 'home', 'DEF', 1);
    const homeMid = byRole(world, 'home', 'MID');
    const homeFwd = byRole(world, 'home', 'FWD');
    const awayGK = byRole(world, 'away', 'GK');
    const awayDefL = byRole(world, 'away', 'DEF', 0);
    const awayDefR = byRole(world, 'away', 'DEF', 1);
    const awayMid = byRole(world, 'away', 'MID');
    const awayFwd = byRole(world, 'away', 'FWD');

    place(homeGK, PITCH.left + 58, PITCH.cy);
    place(homeDefL, PITCH.left + 314, PITCH.cy - 177, 0.2);
    place(homeDefR, PITCH.left + 254, PITCH.cy + 167, -0.3);
    place(homeMid, PITCH.left + 640, PITCH.cy - 121, 0.1);
    place(homeFwd, PITCH.right - 224, PITCH.cy + 33, 0.08);
    place(awayGK, PITCH.right - 58, PITCH.cy);
    place(awayDefL, PITCH.right - 126, PITCH.cy - 51, Math.PI - 0.2);
    place(awayDefR, PITCH.right - 92, PITCH.cy + 68, Math.PI + 0.2);
    place(awayMid, PITCH.right - 280, PITCH.cy - 7, Math.PI);
    place(awayFwd, PITCH.left + 456, PITCH.cy - 107, Math.PI);

    for (const p of world.players) {
      p.stamina = p.team === 'home' ? 86 : 74;
      p.tired = false;
      p.think = rng.range(0.08, 0.3);
      p.kickCd = 0;
    }
    const human = homeFwd ?? homeMid;
    if (human) human.stamina = 78;

    const ballX = PITCH.right - 196;
    clearBall(world, ballX, PITCH.cy + 11, 210, -12);
    const trail = [];
    for (let i = 0; i < 12; i += 1) {
      const k = i / 11;
      trail.push([ballX - 55 + 55 * k, PITCH.cy + 18 - 7 * k]);
    }
    seedTrail(world, trail);

    world.chooseControlled();
    if (human) world.controlledId = human.id;
    return;
  }

  if (shot === 'goal') {
    world.phase = 'goal';
    world.score = { home: 1, away: 0 };
    world.clock = 45;
    world.stats = { home: { shots: 9, possession: 57 }, away: { shots: 5, possession: 41 } };

    const homeGK = byRole(world, 'home', 'GK');
    const homeDefL = byRole(world, 'home', 'DEF', 0);
    const homeDefR = byRole(world, 'home', 'DEF', 1);
    const homeMid = byRole(world, 'home', 'MID');
    const homeFwd = byRole(world, 'home', 'FWD');
    const awayGK = byRole(world, 'away', 'GK');
    const awayDefL = byRole(world, 'away', 'DEF', 0);
    const awayDefR = byRole(world, 'away', 'DEF', 1);
    const awayMid = byRole(world, 'away', 'MID');
    const awayFwd = byRole(world, 'away', 'FWD');

    // The scoring move is over: amber players peel away in celebration while
    // teal players are left around their box. The banner covers the middle.
    place(homeGK, PITCH.left + 58, PITCH.cy);
    place(homeDefL, PITCH.left + 300, PITCH.cy - 190, 0.1);
    place(homeDefR, PITCH.left + 430, PITCH.cy + 196, -0.2);
    place(homeMid, PITCH.right - 270, PITCH.cy - 205, 0.3);
    place(homeFwd, PITCH.right - 150, PITCH.cy + 132, 0.15);
    place(awayGK, PITCH.right - 58, PITCH.cy + 4, Math.PI);
    place(awayDefL, PITCH.right - 180, PITCH.cy + 148, Math.PI);
    place(awayDefR, PITCH.right - 250, PITCH.cy + 210, Math.PI);
    place(awayMid, PITCH.right - 360, PITCH.cy - 166, Math.PI);
    place(awayFwd, PITCH.right - 40, PITCH.cy - 212, Math.PI);

    for (const p of world.players) {
      p.stamina = p.team === 'home' ? 82 : 69;
      p.tired = false;
      p.think = rng.range(0.08, 0.3);
      p.kickCd = 0;
    }
    const scorer = homeFwd ?? homeMid;
    if (scorer) scorer.stamina = 74;

    clearBall(world, PITCH.right - 8, PITCH.cy + 10);
    const trail = [];
    for (let i = 0; i < 12; i += 1) {
      const k = i / 11;
      trail.push([PITCH.right - 104 + 116 * k, PITCH.cy + 2 + 11 * k]);
    }
    seedTrail(world, trail);

    // Reuse the normal scoring path for the banner, confetti, crowd flash and
    // ball-in-the-net placement; only the clock/score above are forced.
    world.lastGoalTeam = 'home';
    world.scoreGoal('home', world.ball);
    world.clock = 45;
    world.events = [];
    return;
  }

  // Full-time state: 3-2, a pitch scattered after the final whistle.
  world.phase = 'end';
  world.score = { home: 3, away: 2 };
  world.clock = 0;
  world.stats = { home: { shots: 12, possession: 62 }, away: { shots: 10, possession: 58 } };
  const home = world.players.filter((p) => p.team === 'home');
  const away = world.players.filter((p) => p.team === 'away');
  const homeSpots = [
    [PITCH.left + 62, PITCH.cy],
    [PITCH.left + 336, PITCH.cy - 88],
    [PITCH.left + 384, PITCH.cy + 166],
    [PITCH.cx + 8, PITCH.cy - 104],
    [PITCH.left + 704, PITCH.cy + 34],
  ];
  const awaySpots = [
    [PITCH.right - 62, PITCH.cy],
    [PITCH.right - 330, PITCH.cy - 150],
    [PITCH.right - 300, PITCH.cy + 122],
    [PITCH.right - 456, PITCH.cy - 36],
    [PITCH.right - 620, PITCH.cy + 96],
  ];
  home.forEach((p, i) => place(p, homeSpots[i][0], homeSpots[i][1], 0));
  away.forEach((p, i) => place(p, awaySpots[i][0], awaySpots[i][1], Math.PI));
  clearBall(world, PITCH.cx - 44, PITCH.cy + 76);
  world.ball.spin = 2;
  world.crowdFlash = 0.18;
}