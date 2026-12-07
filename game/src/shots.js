// The three deterministic screenshot states selected by ?shot=. They set up
// the same World the interactive game uses, with fixed scores, clocks and
// spread-out players, plus a seeded wobble so each seed still feels alive.

import { PITCH, MATCH_SECONDS } from './config.js';

export function shotFromQuery(search) {
  const shot = new URLSearchParams(search).get('shot');
  return shot === 'play' || shot === 'end' || shot === 'start' ? shot : 'start';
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
    place(homeDefL, PITCH.left + 290, PITCH.cy - 156, 0.2);
    place(homeDefR, PITCH.left + 272, PITCH.cy + 142, -0.3);
    place(homeMid, PITCH.left + 508, PITCH.cy - 38, 0.1);
    place(homeFwd, PITCH.left + 690, PITCH.cy + 10, 0);
    place(awayGK, PITCH.right - 58, PITCH.cy);
    place(awayDefL, PITCH.right - 312, PITCH.cy - 118, Math.PI - 0.2);
    place(awayDefR, PITCH.right - 286, PITCH.cy + 138, Math.PI + 0.2);
    place(awayMid, PITCH.right - 412, PITCH.cy + 62, Math.PI);
    place(awayFwd, PITCH.left + 430, PITCH.cy - 8, Math.PI);

    for (const p of world.players) {
      p.stamina = p.team === 'home' ? 86 : 74;
      p.tired = false;
      p.think = rng.range(0.08, 0.3);
      p.kickCd = 0;
    }
    const human = homeFwd ?? homeMid;
    if (human) human.stamina = 78;

    clearBall(world, PITCH.cx + 62, PITCH.cy + 18, 34, -9);
    world.chooseControlled();
    if (human) world.controlledId = human.id;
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