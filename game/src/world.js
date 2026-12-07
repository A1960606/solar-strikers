// Simulation: players, AI, the ball, goals, the clock and presentation effects.
// The file is deliberately plain data + small helpers: every player is a circle,
// the ball is a circle, and the pitch is a rectangle. Render only reads this.

import {
  PITCH, GOAL, TEAMS, PLAYER_R, BALL_R, SPEED, BALL, MATCH_SECONDS,
  CELEBRATION_SECONDS, STAMINA, FORMATION, slotPoint, teamPlayers,
} from './config.js';
import { RNG } from './random.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => a + (b - a) * t;

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.rng = new RNG(seed);
    this.time = 0;
    this.score = { home: 0, away: 0 };
    this.clock = MATCH_SECONDS;
    this.phase = 'title';
    this.controlledId = null;
    this.kickoffTeam = 'home';
    this.celebration = 0;
    this.crowdFlash = 0;
    this.shake = 0;
    this.events = [];
    this.confetti = [];
    this.lastGoalTeam = 'home';
    this.stats = {
      home: { shots: 0, possession: 0 },
      away: { shots: 0, possession: 0 },
    };
    this.players = [...teamPlayers('home'), ...teamPlayers('away')].map((base) => {
      const point = slotPoint(base);
      return {
        ...base,
        x: point.x,
        y: point.y,
        vx: 0,
        vy: 0,
        tvx: 0,
        tvy: 0,
        facing: base.dir > 0 ? 0 : Math.PI,
        stamina: 100,
        tired: false,
        think: this.rng.range(0, 0.35),
        kickCd: 0,
      };
    });
    this.ball = {
      x: PITCH.cx,
      y: PITCH.cy,
      vx: 0,
      vy: 0,
      r: BALL_R,
      spin: 0,
      ownerId: null,
      lastKickerId: null,
      kickLock: 0,
      trail: [],
    };
    this.crowd = this.makeCrowd();
    this.resetPositions('home');
  }

  makeCrowd() {
    const colors = ['#ffd15c', '#ff8a4c', '#7ef4e2', '#79b7ff', '#f2f7ff', '#d4a8ff'];
    const dots = [];
    for (let i = 0; i < 260; i += 1) {
      const zone = i % 4;
      let x;
      let y;
      if (zone === 0) {
        x = this.rng.range(10, 56);
        y = this.rng.range(130, 790);
      } else if (zone === 1) {
        x = this.rng.range(1224, 1270);
        y = this.rng.range(130, 790);
      } else if (zone === 2) {
        x = this.rng.range(56, 1224);
        y = this.rng.range(748, 792);
      } else {
        x = this.rng.range(56, 1224);
        y = this.rng.range(772, 794);
      }
      dots.push({
        x, y,
        r: this.rng.range(1.4, 3.4),
        color: this.rng.pick(colors),
        phase: this.rng.range(0, TAU),
        bright: this.rng.range(0.25, 0.7),
      });
    }
    return dots;
  }

  resetPositions(kickoffTeam = this.kickoffTeam) {
    for (const p of this.players) {
      const point = slotPoint(p);
      p.x = point.x;
      p.y = point.y;
      p.vx = 0;
      p.vy = 0;
      p.tvx = 0;
      p.tvy = 0;
      p.facing = p.dir > 0 ? 0 : Math.PI;
      p.kickCd = 0;
      p.think = this.rng.range(0.05, 0.3);
    }
    // The team kicking off gets its midfield runner right over the ball.
    for (const p of this.players) {
      if (p.team !== kickoffTeam) continue;
      if (p.role === 'MID') {
        p.x = PITCH.cx - p.dir * 20;
        p.y = PITCH.cy;
        p.facing = p.dir > 0 ? 0 : Math.PI;
      } else if (p.role === 'FWD') {
        p.x = PITCH.cx + p.dir * 74;
        p.y = PITCH.cy - 34;
      }
    }
    this.ball.x = PITCH.cx;
    this.ball.y = PITCH.cy;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.ownerId = null;
    this.ball.lastKickerId = null;
    this.ball.kickLock = 0.25;
    this.ball.trail.length = 0;
    this.controlledId = null;
  }

  showTitle() {
    this.score = { home: 0, away: 0 };
    this.stats = { home: { shots: 0, possession: 0 }, away: { shots: 0, possession: 0 } };
    this.clock = MATCH_SECONDS;
    this.phase = 'title';
    this.controlledId = null;
    this.kickoffTeam = 'home';
    this.celebration = 0;
    this.crowdFlash = 0;
    this.shake = 0;
    this.confetti = [];
    this.events = [];
    this.resetPositions('home');
    for (const p of this.players) p.stamina = 100;
  }

  startMatch() {
    this.score = { home: 0, away: 0 };
    this.stats = { home: { shots: 0, possession: 0 }, away: { shots: 0, possession: 0 } };
    this.clock = MATCH_SECONDS;
    this.kickoffTeam = 'home';
    this.celebration = 0;
    this.crowdFlash = 0;
    this.confetti = [];
    this.phase = 'playing';
    this.resetPositions('home');
    for (const p of this.players) p.stamina = 100;
    this.events.push({ type: 'whistle', kind: 'kickoff' });
    this.chooseControlled();
  }

  pause() {
    if (this.phase === 'playing') this.phase = 'paused';
  }

  resume() {
    if (this.phase === 'paused') this.phase = 'playing';
  }

  endMatch() {
    this.clock = 0;
    this.phase = 'end';
    this.controlledId = null;
    this.events.push({ type: 'whistle', kind: 'fulltime' });
  }

  attackGoalX(team) {
    return team === 'home' ? PITCH.right : PITCH.left;
  }

  ownGoalX(team) {
    return team === 'home' ? PITCH.left : PITCH.right;
  }

  player(id) {
    return this.players.find((p) => p.id === id) ?? null;
  }

  controlledPlayer() {
    return this.player(this.controlledId);
  }

  nearestToBall(excludeGK = false) {
    let best = null;
    let bd = Infinity;
    for (const p of this.players) {
      if (excludeGK && p.role === 'GK') continue;
      const d = dist(p, this.ball);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return { player: best, distance: bd };
  }

  ownerPlayer() {
    const b = this.ball;
    if (b.ownerId) {
      const p = this.player(b.ownerId);
      if (p && dist(p, b) < BALL.controlR + 16) return p;
    }
    const near = this.nearestToBall();
    return near.player && near.distance < BALL.controlR + 4 ? near.player : null;
  }

  nearestOpponent(p) {
    let best = null;
    let bd = Infinity;
    for (const q of this.players) {
      if (q.team === p.team) continue;
      const d = dist(p, q);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }

  nearestOpponentDistance(p) {
    const q = this.nearestOpponent(p);
    return q ? dist(p, q) : 400;
  }

  chooseControlled() {
    const b = this.ball;
    const owner = this.ownerPlayer();
    if (owner && owner.team === 'home' && owner.role !== 'GK') {
      this.controlledId = owner.id;
      return;
    }
    let best = null;
    let bd = Infinity;
    for (const p of this.players) {
      if (p.team !== 'home' || p.role === 'GK') continue;
      const d = dist(p, b);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return;
    const current = this.controlledPlayer();
    if (current && current.role !== 'GK' && current.team === 'home') {
      const dc = dist(current, b);
      if (dc < bd + 42) {
        this.controlledId = current.id;
        return;
      }
    }
    this.controlledId = best.id;
  }

  update(dt, input) {
    dt = Math.min(dt, 1 / 30);
    this.updateEffects(dt);

    if (this.phase === 'goal') {
      this.celebration -= dt;
      if (this.celebration <= 0) {
        if (this.clock <= 0) {
          this.endMatch();
        } else {
          this.resetPositions(this.kickoffTeam);
          this.phase = 'playing';
          this.events.push({ type: 'whistle', kind: 'kickoff' });
        }
      }
      return;
    }
    if (this.phase !== 'playing') return;

    this.clock = Math.max(0, this.clock - dt);
    if (this.clock <= 0) {
      this.endMatch();
      return;
    }

    this.chooseControlled();
    this.userMovement(dt, input);
    for (const p of this.players) p.kickCd = Math.max(0, p.kickCd - dt);
    this.userActions(input);
    this.aiUpdate(dt);
    this.movePlayers(dt);
    this.separatePlayers();
    this.updateBall(dt);

    const owner = this.ownerPlayer();
    if (owner) this.stats[owner.team].possession += dt;
  }

  updateEffects(dt) {
    this.time += dt;
    this.crowdFlash = Math.max(0, this.crowdFlash - dt * 0.42);
    this.shake = Math.max(0, this.shake - dt * 18);
    for (const c of this.confetti) {
      c.vy += 250 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.life -= dt;
    }
    if (this.confetti.length > 0) this.confetti = this.confetti.filter((c) => c.life > 0);
  }

  userMovement(dt, input) {
    const p = this.controlledPlayer();
    if (!p || p.role === 'GK') return;
    const mv = input.moveVector();
    const moving = mv.x !== 0 || mv.y !== 0;
    const wantsSprint = moving && input.sprinting() && !p.tired && p.stamina > 2;
    let speed = SPEED.base;
    if (wantsSprint) {
      speed = SPEED.sprint;
      p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
      if (p.stamina <= 0.5) p.tired = true;
    } else {
      p.stamina = Math.min(STAMINA.max, p.stamina + (moving ? STAMINA.recover : STAMINA.idleRecover) * dt);
      if (p.tired && p.stamina > 28) p.tired = false;
    }
    p.tvx = mv.x * speed;
    p.tvy = mv.y * speed;
  }

  userActions(input) {
    const p = this.controlledPlayer();
    if (!p || p.role === 'GK') return;
    const b = this.ball;
    // Consume one-shot inputs even when the action cannot happen yet, so an
    // early press is not buffered and fired a second later once the ball is
    // close enough. Input should feel immediate, not delayed.
    const click = input.consumeClick();
    const shoot = input.take('Space', 'KeyK');
    const pass = input.take('KeyX', 'KeyJ');
    if (p.kickCd > 0) return;
    const close = dist(p, b) < BALL.controlR + 24 || b.ownerId === p.id;
    if (!close) return;
    const dir = TEAMS[p.team].dir;

    if (click) {
      const power = clamp(400 + dist(b, click) * 1.05, 500, 1000);
      this.kickBall(p, click.x, click.y, power, 'shot');
      return;
    }
    if (shoot) {
      let tx = this.attackGoalX(p.team) + dir * 24;
      let ty = PITCH.cy;
      if (input.mouse.inside && input.mouse.moved) {
        tx = input.mouse.x;
        ty = input.mouse.y;
      } else {
        ty = PITCH.cy + (b.y - PITCH.cy) * 0.22;
      }
      this.kickBall(p, tx, ty, input.sprinting() ? 840 : 790, 'shot');
      return;
    }
    if (pass) {
      const mate = this.choosePassTarget(p);
      if (mate) {
        const d = dist(p, mate);
        this.kickBall(p, mate.x + mate.vx * 0.25, mate.y + mate.vy * 0.25, clamp(390 + d * 0.82, 430, 810), 'pass');
      } else {
        this.kickBall(p, p.x + dir * 240, p.y, 520, 'pass');
      }
    }
  }

  choosePassTarget(p) {
    const dir = TEAMS[p.team].dir;
    let best = null;
    let bestScore = -Infinity;
    for (const q of this.players) {
      if (q.team !== p.team || q.id === p.id || q.role === 'GK') continue;
      const d = dist(p, q);
      if (d < 34) continue;
      const progress = (q.x - p.x) * dir;
      const openness = Math.min(this.nearestOpponentDistance(q), 230);
      const score = progress * 0.55 + openness * 0.9 - d * 0.1 + (q.role === 'FWD' ? 34 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = q;
      }
    }
    return best;
  }

  kickBall(p, tx, ty, power, kind) {
    const b = this.ball;
    let dx = tx - b.x;
    let dy = ty - b.y;
    let d = Math.hypot(dx, dy);
    if (d < 1) {
      dx = Math.cos(p.facing);
      dy = Math.sin(p.facing);
      d = 1;
    }
    b.vx = (dx / d) * power;
    b.vy = (dy / d) * power;
    b.kickLock = BALL.kickLock;
    b.ownerId = null;
    b.lastKickerId = p.id;
    p.kickCd = 0.26;
    p.facing = Math.atan2(dy, dx);
    if (kind === 'shot') this.stats[p.team].shots += 1;
    this.events.push({ type: 'kick', kind, team: p.team });
  }

  aiUpdate(dt) {
    const owner = this.ownerPlayer();
    const nearest = { home: null, away: null };
    const best = { home: Infinity, away: Infinity };
    for (const p of this.players) {
      if (p.role === 'GK') continue;
      const d = dist(p, this.ball);
      if (d < best[p.team]) {
        best[p.team] = d;
        nearest[p.team] = p;
      }
    }
    for (const p of this.players) {
      p.think -= dt;
      if (p.role === 'GK') {
        this.aiKeeper(p, dt, owner);
      } else if (!(p.team === 'home' && p.id === this.controlledId)) {
        // The human-controlled player is driven by input, never by the AI.
        this.aiOutfield(p, owner, nearest[p.team]);
      }
    }
  }

  aiOutfield(p, owner, teamNearest) {
    const b = this.ball;
    const dir = TEAMS[p.team].dir;
    const goalX = this.attackGoalX(p.team);
    const anchor = slotPoint(p);
    const isOwner = owner === p;
    const teamHasBall = owner !== null && owner.team === p.team;
    const opponentHasBall = owner !== null && owner.team !== p.team;
    let target;
    let speed = SPEED.ai;

    if (isOwner) {
      if (p.think <= 0) {
        p.think = this.rng.range(0.16, 0.34);
        this.aiOwnerDecision(p, goalX);
      }
      const opp = this.nearestOpponent(p);
      target = { x: goalX, y: PITCH.cy + (p.y - PITCH.cy) * 0.28 };
      if (opp && dist(p, opp) < 92) {
        target.y = clamp(p.y + Math.sign(p.y - opp.y || 1) * 125, PITCH.top + 42, PITCH.bottom - 42);
      }
      speed = SPEED.forward + 12;
    } else if (teamHasBall) {
      if (p.role === 'FWD') {
        target = {
          x: clamp(goalX - dir * 150, PITCH.left + 55, PITCH.right - 55),
          y: clamp(b.y + (anchor.y - PITCH.cy) * 0.55, PITCH.top + 38, PITCH.bottom - 38),
        };
        speed = SPEED.forward + 6;
      } else if (p.role === 'MID') {
        target = {
          x: clamp(b.x - dir * 86, PITCH.left + 48, PITCH.right - 48),
          y: clamp(b.y + (anchor.y - PITCH.cy) * 0.5, PITCH.top + 34, PITCH.bottom - 34),
        };
        speed = SPEED.ai + 8;
      } else {
        target = {
          x: clamp(b.x - dir * 205, PITCH.left + 45, PITCH.right - 45),
          y: lerp(anchor.y, b.y, 0.22),
        };
      }
    } else if (opponentHasBall) {
      if (p === teamNearest) {
        target = { x: b.x, y: b.y };
        speed = SPEED.ai + 26;
      } else if (p.role === 'DEF') {
        const opp = this.closestOpponentTo(p, anchor);
        if (opp) {
          target = {
            x: opp.x - dir * 28,
            y: clamp(lerp(opp.y, PITCH.cy, 0.18), PITCH.top + 34, PITCH.bottom - 34),
          };
        } else {
          target = { x: lerp(anchor.x, b.x, 0.3), y: lerp(anchor.y, b.y, 0.35) };
        }
        speed = SPEED.ai + 8;
      } else if (p.role === 'MID') {
        target = {
          x: clamp(b.x - dir * 125, PITCH.left + 50, PITCH.right - 50),
          y: clamp(lerp(anchor.y, b.y, 0.55), PITCH.top + 32, PITCH.bottom - 32),
        };
        speed = SPEED.ai + 12;
      } else {
        target = {
          x: clamp(b.x - dir * 52, PITCH.left + 50, PITCH.right - 50),
          y: clamp(lerp(anchor.y, b.y, 0.6), PITCH.top + 40, PITCH.bottom - 40),
        };
        speed = SPEED.ai + 10;
      }
    } else if (p === teamNearest) {
      target = { x: b.x, y: b.y };
      speed = SPEED.ai + 22;
    } else if (p.role === 'DEF') {
      target = { x: lerp(anchor.x, b.x, 0.18), y: lerp(anchor.y, b.y, 0.2) };
    } else if (p.role === 'MID') {
      target = { x: lerp(anchor.x, b.x, 0.36), y: lerp(anchor.y, b.y, 0.45) };
      speed = SPEED.ai + 4;
    } else {
      target = { x: lerp(anchor.x, b.x, 0.42), y: lerp(anchor.y, b.y, 0.5) };
      speed = SPEED.ai + 8;
    }
    this.setTarget(p, target, speed);
  }

  closestOpponentTo(p, point) {
    let best = null;
    let bd = Infinity;
    for (const q of this.players) {
      if (q.team === p.team) continue;
      const d = dist(q, point);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }

  aiOwnerDecision(p, goalX) {
    const dir = TEAMS[p.team].dir;
    const opp = this.nearestOpponent(p);
    const pressure = opp ? dist(p, opp) : 500;
    const distGoal = Math.abs(goalX - p.x);
    if (distGoal < 300 && this.rng.chance(0.88)) {
      this.aiShoot(p, goalX, 62);
    } else if (distGoal < 470 && this.rng.chance(0.28)) {
      this.aiShoot(p, goalX, 78);
    } else if (pressure < 58 && this.rng.chance(0.62)) {
      this.aiPass(p);
    } else if (distGoal < 720 && this.rng.chance(0.16)) {
      this.aiPass(p);
    } else if (distGoal < 650 && this.rng.chance(0.1)) {
      this.aiShoot(p, goalX, 100);
    }
    void dir;
  }

  aiShoot(p, goalX, spread) {
    const dir = TEAMS[p.team].dir;
    const ty = clamp(
      PITCH.cy + this.rng.range(-spread, spread),
      GOAL.top + 18,
      GOAL.bottom - 18,
    );
    this.kickBall(p, goalX + dir * 24, ty, 720 + this.rng.range(-30, 70), 'shot');
  }

  aiPass(p) {
    const mate = this.choosePassTarget(p);
    if (!mate) return;
    const d = dist(p, mate);
    this.kickBall(
      p,
      mate.x + mate.vx * 0.28,
      mate.y + mate.vy * 0.28,
      clamp(390 + d * 0.84, 450, 820),
      'pass',
    );
  }

  aiKeeper(p, dt, owner) {
    void dt;
    const b = this.ball;
    const ownX = this.ownGoalX(p.team);
    const dir = TEAMS[p.team].dir;
    // Keepers hold the line and cover the centre of the goal rather than
    // shadowing the ball from post to post. That leaves the corners honest
    // targets and stops every shot from being an automatic save.
    const target = {
      x: ownX + dir * 24,
      y: clamp(PITCH.cy + (b.y - PITCH.cy) * 0.5, GOAL.top + 18, GOAL.bottom - 18),
    };
    if (owner === p && p.think <= 0) {
      p.think = this.rng.range(0.3, 0.55);
      const tx = PITCH.cx + dir * 260;
      const ty = clamp(this.rng.range(PITCH.top + 90, PITCH.bottom - 90), PITCH.top + 50, PITCH.bottom - 50);
      this.kickBall(p, tx, ty, 720, 'clear');
    }
    this.setTarget(p, target, SPEED.keeper);
  }

  setTarget(p, target, speed) {
    let dx = target.x - p.x;
    let dy = target.y - p.y;
    let d = Math.hypot(dx, dy);
    if (d < 1) {
      p.tvx = 0;
      p.tvy = 0;
      return;
    }
    const scale = Math.min(1, d / 34);
    let vx = (dx / d) * speed * scale;
    let vy = (dy / d) * speed * scale;
    for (const q of this.players) {
      if (q === p) continue;
      const ox = p.x - q.x;
      const oy = p.y - q.y;
      const od = Math.hypot(ox, oy);
      if (od > 0 && od < 34) {
        vx += (ox / od) * (34 - od) * 2.4;
        vy += (oy / od) * (34 - od) * 2.4;
      }
    }
    p.tvx = vx;
    p.tvy = vy;
  }

  movePlayers(dt) {
    for (const p of this.players) {
      const k = Math.min(1, dt * (p.team === 'home' && p.id === this.controlledId ? 12 : SPEED.accel));
      p.vx += (p.tvx - p.vx) * k;
      p.vy += (p.tvy - p.vy) * k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.x = clamp(p.x, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
      p.y = clamp(p.y, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
      if (Math.hypot(p.vx, p.vy) > 12) p.facing = Math.atan2(p.vy, p.vx);
      p.tvx = 0;
      p.tvy = 0;
    }
  }

  separatePlayers() {
    for (let i = 0; i < this.players.length; i += 1) {
      for (let j = i + 1; j < this.players.length; j += 1) {
        const a = this.players[i];
        const b = this.players[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const min = PLAYER_R * 2 - 2;
        if (d >= min || d === 0) continue;
        const push = (min - d) / 2;
        dx /= d;
        dy /= d;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
    for (const p of this.players) {
      p.x = clamp(p.x, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
      p.y = clamp(p.y, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
    }
  }

  updateBall(dt) {
    const b = this.ball;
    b.kickLock = Math.max(0, b.kickLock - dt);
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > 12) b.trail.shift();
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const speed = Math.hypot(b.vx, b.vy);
    const damp = Math.pow(BALL.friction, dt);
    b.vx *= damp;
    b.vy *= damp;
    if (Math.hypot(b.vx, b.vy) < 5) {
      b.vx = 0;
      b.vy = 0;
    }
    b.spin += (b.vx * 0.007 + b.vy * 0.004) * dt;

    if (b.kickLock <= 0 && speed < 540) {
      const near = this.nearestToBall();
      if (near.player && near.distance < BALL.controlR) {
        const p = near.player;
        const fx = p.x + Math.cos(p.facing) * (PLAYER_R + BALL_R + 1);
        const fy = p.y + Math.sin(p.facing) * (PLAYER_R + BALL_R + 1);
        b.x += (fx - b.x) * Math.min(1, dt * 18);
        b.y += (fy - b.y) * Math.min(1, dt * 18);
        b.vx = p.vx * 1.05;
        b.vy = p.vy * 1.05;
        b.ownerId = p.id;
        b.lastKickerId = p.id;
      } else {
        b.ownerId = null;
      }
    } else {
      b.ownerId = null;
      if (speed > 300) {
        const near = this.nearestToBall();
        if (near.player && near.distance < PLAYER_R + BALL_R) {
          const p = near.player;
          const dx = b.x - p.x;
          const dy = b.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          b.vx = (dx / d) * speed * 0.62 + p.vx * 0.4;
          b.vy = (dy / d) * speed * 0.62 + p.vy * 0.4;
        }
      }
    }

    // Score when the leading edge of the ball reaches the line. Waiting for
    // the ball's centre to pass the wall clamp below made most shots bounce
    // off the end line before a goal could ever register.
    if (b.x - BALL_R < PITCH.left && b.y > GOAL.top && b.y < GOAL.bottom) {
      this.scoreGoal('away', b);
      return;
    }
    if (b.x + BALL_R > PITCH.right && b.y > GOAL.top && b.y < GOAL.bottom) {
      this.scoreGoal('home', b);
      return;
    }

    if (b.x - BALL_R < PITCH.left) {
      b.x = PITCH.left + BALL_R;
      b.vx = Math.abs(b.vx) * BALL.wallBounce;
      this.events.push({ type: 'post' });
    } else if (b.x + BALL_R > PITCH.right) {
      b.x = PITCH.right - BALL_R;
      b.vx = -Math.abs(b.vx) * BALL.wallBounce;
      this.events.push({ type: 'post' });
    }
    if (b.y - BALL_R < PITCH.top) {
      b.y = PITCH.top + BALL_R;
      b.vy = Math.abs(b.vy) * BALL.wallBounce;
      this.events.push({ type: 'post' });
    } else if (b.y + BALL_R > PITCH.bottom) {
      b.y = PITCH.bottom - BALL_R;
      b.vy = -Math.abs(b.vy) * BALL.wallBounce;
      this.events.push({ type: 'post' });
    }
  }

  scoreGoal(team, ball) {
    this.score[team] += 1;
    this.lastGoalTeam = team;
    this.kickoffTeam = team === 'home' ? 'away' : 'home';
    this.phase = 'goal';
    this.celebration = CELEBRATION_SECONDS;
    this.crowdFlash = 1;
    this.shake = 12;
    this.controlledId = null;
    ball.x = team === 'home' ? PITCH.right + 14 : PITCH.left - 14;
    ball.y = clamp(ball.y, GOAL.top + 14, GOAL.bottom - 14);
    ball.vx = 0;
    ball.vy = 0;
    ball.ownerId = null;
    ball.kickLock = 1;
    this.spawnConfetti(team);
    this.events.push({ type: 'goal', team });
  }

  spawnConfetti(team) {
    const colors = team === 'home'
      ? ['#ffb02e', '#ffe39b', '#fff7e1', '#ff8a3c']
      : ['#20c4b0', '#9affee', '#e6fffb', '#4d8cff'];
    for (let i = 0; i < 190; i += 1) {
      this.confetti.push({
        x: PITCH.cx + this.rng.range(-520, 520),
        y: PITCH.top - this.rng.range(0, 24),
        vx: this.rng.range(-120, 120),
        vy: this.rng.range(-90, 230),
        w: this.rng.range(3, 8),
        h: this.rng.range(6, 13),
        rot: this.rng.range(0, TAU),
        vr: this.rng.range(-7, 7),
        life: this.rng.range(2.2, 3.8),
        max: 3.8,
        color: this.rng.pick(colors),
      });
    }
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}