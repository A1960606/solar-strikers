// Canvas 2D presentation: stadium, pitch markings, players, ball, HUD and the
// title / goal / pause / full-time screens. No images, no network, no fonts
// beyond what the desktop browser already has.

import {
  WIDTH, HEIGHT, PITCH, GOAL, HUD_H, CENTER_CIRCLE_R, PENALTY_BOX, CORNER_R,
  PLAYER_R, BALL_R, TEAMS, UI, MATCH_SECONDS,
} from './config.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function fillRR(ctx, x, y, w, h, r, fill) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = 700, family = UI.font) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function badge(ctx, team, cx, cy, r) {
  const t = TEAMS[team];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = t.color;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.strokeStyle = t.trim;
  ctx.stroke();
  ctx.fillStyle = t.dark;
  if (team === 'home') {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(r * 0.42, -r * 0.08, r * 0.42, r * 0.16);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, TAU);
    ctx.fill();
  } else {
    ctx.lineWidth = Math.max(1.4, r * 0.16);
    ctx.strokeStyle = t.dark;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.arc(0, i * r * 0.28, r * 0.55, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBackground(ctx, world) {
  const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  bg.addColorStop(0, '#04121a');
  bg.addColorStop(0.58, '#061a20');
  bg.addColorStop(1, '#020b10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Stadium bowl / stands.
  fillRR(ctx, 4, 108, WIDTH - 8, HEIGHT - 112, 14, '#07171d');
  ctx.save();
  ctx.globalAlpha = 0.85;
  for (const dot of world.crowd) {
    let alpha = dot.bright;
    if (world.crowdFlash > 0) {
      const flicker = 0.5 + 0.5 * Math.sin(world.time * 22 + dot.phase);
      alpha += world.crowdFlash * (0.35 + flicker * 0.65);
    }
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = world.crowdFlash > 0.2 && Math.sin(world.time * 15 + dot.phase) > 0
      ? '#fff7cf'
      : dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r * (1 + world.crowdFlash * 0.45), 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Advertising hoardings at the ends.
  drawBoards(ctx);

  // A soft floodlight wash over the turf.
  const wash = ctx.createRadialGradient(PITCH.cx, PITCH.top, 20, PITCH.cx, PITCH.cy, 720);
  wash.addColorStop(0, 'rgba(225, 255, 230, 0.12)');
  wash.addColorStop(0.55, 'rgba(120, 255, 200, 0.035)');
  wash.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.save();
  rr(ctx, PITCH.x, PITCH.y, PITCH.w, PITCH.h, 8);
  ctx.clip();
  ctx.fillStyle = wash;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.restore();
}

function drawBoards(ctx) {
  const labels = ['SOLAR STRIKERS', 'NIGHT LEAGUE', '5-A-SIDE', 'MAKE THE PLAY', 'SOLAR STRIKERS', 'FLOODLIGHT FOOTBALL'];
  // Bottom hoarding.
  for (let i = 0; i < 6; i += 1) {
    const x = PITCH.left + i * (PITCH.w / 6);
    const w = PITCH.w / 6;
    ctx.fillStyle = i % 2 === 0 ? '#0b2831' : '#0a222b';
    ctx.fillRect(x, 746, w, 22);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 176, 46, 0.18)' : 'rgba(32, 196, 176, 0.16)';
    ctx.fillRect(x + 2, 748, w - 4, 2);
    text(ctx, labels[i], x + w / 2, 761, 9, 'rgba(225, 247, 255, 0.55)', 'center', 700);
  }
  // Top strip, tucked between HUD and touchline.
  ctx.fillStyle = '#081d26';
  ctx.fillRect(PITCH.left, 111, PITCH.w, 21);
  ctx.fillStyle = 'rgba(255, 176, 46, 0.22)';
  ctx.fillRect(PITCH.left, 111, PITCH.w / 2, 2);
  ctx.fillStyle = 'rgba(32, 196, 176, 0.22)';
  ctx.fillRect(PITCH.cx, 111, PITCH.w / 2, 2);
  text(ctx, 'SOLAR STRIKERS   ·   NIGHT LEAGUE   ·   5-A-SIDE FOOTBALL', PITCH.cx, 126, 10, 'rgba(225, 247, 255, 0.52)', 'center', 700);
}

function drawPitch(ctx) {
  // Drop shadow under the playing surface.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 7;
  fillRR(ctx, PITCH.x - 6, PITCH.y - 6, PITCH.w + 12, PITCH.h + 12, 12, '#0b3a28');
  ctx.restore();

  ctx.save();
  rr(ctx, PITCH.x, PITCH.y, PITCH.w, PITCH.h, 8);
  ctx.clip();
  const turf = ctx.createLinearGradient(PITCH.x, PITCH.y, PITCH.x, PITCH.bottom);
  turf.addColorStop(0, '#116a47');
  turf.addColorStop(0.5, '#0f6040');
  turf.addColorStop(1, '#0c5238');
  ctx.fillStyle = turf;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    if (i % 2 === 1) continue;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.fillRect(PITCH.x + (i / stripes) * PITCH.w, PITCH.y, PITCH.w / stripes, PITCH.h);
  }
  // Faint mow lines the other way, for texture.
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 0, 0, 0.018)' : 'rgba(255, 255, 255, 0.012)';
    ctx.fillRect(PITCH.x, PITCH.y + (i / 8) * PITCH.h, PITCH.w, PITCH.h / 8);
  }
  const vign = ctx.createRadialGradient(PITCH.cx, PITCH.cy, 220, PITCH.cx, PITCH.cy, 760);
  vign.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vign.addColorStop(1, 'rgba(0, 14, 8, 0.38)');
  ctx.fillStyle = vign;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.restore();

  drawGoal(ctx, 'left');
  drawGoal(ctx, 'right');

  ctx.save();
  ctx.strokeStyle = 'rgba(236, 255, 246, 0.88)';
  ctx.fillStyle = 'rgba(236, 255, 246, 0.88)';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Halfway line + centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.cx, PITCH.top);
  ctx.lineTo(PITCH.cx, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, CENTER_CIRCLE_R, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 4, 0, TAU);
  ctx.fill();

  // Penalty areas, goal areas, penalty spots.
  const boxTop = PITCH.cy - PENALTY_BOX.h / 2;
  const areaTop = PITCH.cy - PENALTY_BOX.areaH / 2;
  ctx.strokeRect(PITCH.left, boxTop, PENALTY_BOX.w, PENALTY_BOX.h);
  ctx.strokeRect(PITCH.right - PENALTY_BOX.w, boxTop, PENALTY_BOX.w, PENALTY_BOX.h);
  ctx.strokeRect(PITCH.left, areaTop, PENALTY_BOX.areaW, PENALTY_BOX.areaH);
  ctx.strokeRect(PITCH.right - PENALTY_BOX.areaW, areaTop, PENALTY_BOX.areaW, PENALTY_BOX.areaH);
  for (const x of [PITCH.left + 130, PITCH.right - 130]) {
    ctx.beginPath();
    ctx.arc(x, PITCH.cy, 3.2, 0, TAU);
    ctx.fill();
  }

  // Corner arcs.
  const corners = [
    [PITCH.left, PITCH.top, 0, Math.PI / 2],
    [PITCH.right, PITCH.top, Math.PI / 2, Math.PI],
    [PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5],
    [PITCH.left, PITCH.bottom, Math.PI * 1.5, TAU],
  ];
  ctx.lineWidth = 2;
  for (const [x, y, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(x, y, CORNER_R, a0, a1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGoal(ctx, side) {
  const left = side === 'left';
  const x0 = left ? PITCH.left - GOAL.depth : PITCH.right;
  const x1 = left ? PITCH.left : PITCH.right + GOAL.depth;
  const lineX = left ? PITCH.left : PITCH.right;
  const w = GOAL.depth;
  const h = GOAL.mouth;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = 'rgba(215, 250, 240, 0.07)';
  ctx.fillRect(x0, GOAL.top, w, h);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(215, 250, 240, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i += 1) {
    const x = x0 + (w * i) / 6;
    ctx.beginPath();
    ctx.moveTo(x, GOAL.top);
    ctx.lineTo(x, GOAL.bottom);
    ctx.stroke();
  }
  for (let i = 1; i < 8; i += 1) {
    const y = GOAL.top + (h * i) / 8;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.35)';
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(lineX, GOAL.top);
  ctx.lineTo(lineX, GOAL.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x0, GOAL.top);
  ctx.lineTo(x1, GOAL.top);
  ctx.moveTo(x0, GOAL.bottom);
  ctx.lineTo(x1, GOAL.bottom);
  ctx.stroke();
  ctx.restore();
}

function drawShadow(ctx, x, y, rx, ry, alpha = 0.32) {
  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 10, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, p, controlled, world) {
  const t = TEAMS[p.team];
  const isGK = p.role === 'GK';
  const shirt = isGK ? t.gk : t.color;
  const trim = isGK ? t.gkDark : t.trim;
  drawShadow(ctx, p.x, p.y, PLAYER_R * 0.9, PLAYER_R * 0.55, 0.35);

  if (controlled) {
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(world.time * 7);
    ctx.strokeStyle = t.color2;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.55 + pulse * 0.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 7 + pulse * 2, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = t.color;
    const a = p.facing;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * (PLAYER_R + 17), p.y + Math.sin(a) * (PLAYER_R + 17));
    ctx.lineTo(p.x + Math.cos(a + 2.6) * (PLAYER_R + 9), p.y + Math.sin(a + 2.6) * (PLAYER_R + 9));
    ctx.lineTo(p.x + Math.cos(a - 2.6) * (PLAYER_R + 9), p.y + Math.sin(a - 2.6) * (PLAYER_R + 9));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Feet, offset opposite the run direction.
  const fa = p.facing + Math.PI;
  ctx.fillStyle = p.team === 'home' ? '#3b2508' : '#052d2a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(
      p.x + Math.cos(fa) * 7 + Math.cos(fa + Math.PI / 2) * 5 * side,
      p.y + Math.sin(fa) * 7 + Math.sin(fa + Math.PI / 2) * 5 * side,
      3.2, 2.3, p.facing, 0, TAU,
    );
    ctx.fill();
  }

  // Body.
  const g = ctx.createRadialGradient(p.x - 4, p.y - 5, 2, p.x, p.y, PLAYER_R + 2);
  g.addColorStop(0, isGK ? t.gk : t.color2);
  g.addColorStop(0.55, shirt);
  g.addColorStop(1, isGK ? t.gkDark : t.color);
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = trim;
  ctx.stroke();

  // A simple shirt number.
  text(ctx, String(p.no), p.x, p.y + 4.5, 10, t.dark, 'center', 800);

  // Head + hair, shifted toward the facing direction for a top-down read.
  const hx = p.x + Math.cos(p.facing) * 3.2;
  const hy = p.y + Math.sin(p.facing) * 3.2 - 1;
  ctx.beginPath();
  ctx.arc(hx, hy, 5.2, 0, TAU);
  ctx.fillStyle = p.team === 'home' ? '#f1c49a' : '#d6a477';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx + Math.cos(p.facing) * 1.6, hy + Math.sin(p.facing) * 1.6 - 1.1, 4.4, Math.PI, TAU);
  ctx.fillStyle = p.team === 'home' ? '#3a230d' : '#20201f';
  ctx.fill();

  // Tiny stamina bar over the human player.
  if (controlled) {
    const w = 42;
    const x = p.x - w / 2;
    const y = p.y - PLAYER_R - 18;
    fillRR(ctx, x - 1, y - 1, w + 2, 7, 3, 'rgba(0, 8, 12, 0.72)');
    const pct = p.stamina / 100;
    fillRR(ctx, x, y, w * pct, 5, 2.5, pct < 0.22 ? '#ff6b57' : pct < 0.5 ? '#ffd15c' : '#8dffc0');
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  // Trail.
  for (let i = 0; i < b.trail.length; i += 1) {
    const t = b.trail[i];
    const k = i / b.trail.length;
    ctx.globalAlpha = k * 0.3;
    ctx.fillStyle = '#eafff7';
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_R * (0.35 + k * 0.55), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawShadow(ctx, b.x, b.y, BALL_R * 0.95, BALL_R * 0.55, 0.4);

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.spin);
  const g = ctx.createRadialGradient(-3, -4, 1, 0, 0, BALL_R + 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.65, '#eef8f5');
  g.addColorStop(1, '#b8d6cd');
  ctx.beginPath();
  ctx.arc(0, 0, BALL_R, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(8, 33, 29, 0.65)';
  ctx.stroke();
  // Pentagon-ish panels.
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU;
    const cx = Math.cos(a) * BALL_R * 0.48;
    const cy = Math.sin(a) * BALL_R * 0.48;
    ctx.beginPath();
    for (let j = 0; j < 5; j += 1) {
      const aa = a + (j / 5) * TAU;
      const px = cx + Math.cos(aa) * 2.1;
      const py = cy + Math.sin(aa) * 2.1;
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(15, 39, 35, 0.82)';
    ctx.fill();
  }
  ctx.restore();
}

function drawAim(ctx, world, input) {
  if (!input || !input.mouse.inside || !input.mouse.moved) return;
  const p = world.controlledPlayer();
  if (!p) return;
  const b = world.ball;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 246, 208, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(input.mouse.x, input.mouse.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255, 246, 208, 0.7)';
  ctx.beginPath();
  ctx.arc(input.mouse.x, input.mouse.y, 8, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(input.mouse.x - 12, input.mouse.y);
  ctx.lineTo(input.mouse.x + 12, input.mouse.y);
  ctx.moveTo(input.mouse.x, input.mouse.y - 12);
  ctx.lineTo(input.mouse.x, input.mouse.y + 12);
  ctx.stroke();
  ctx.restore();
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life > 0.7 ? 1 : c.life / 0.7, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawHUD(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, HUD_H);
  grad.addColorStop(0, '#081f29');
  grad.addColorStop(0.72, '#06161e');
  grad.addColorStop(1, '#041017');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, HUD_H);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, HUD_H - 2, WIDTH, 1);
  ctx.fillStyle = 'rgba(255,176,46,0.9)';
  ctx.fillRect(0, 0, WIDTH / 2, 3);
  ctx.fillStyle = 'rgba(32,196,176,0.9)';
  ctx.fillRect(WIDTH / 2, 0, WIDTH / 2, 3);

  // Home identity.
  badge(ctx, 'home', 55, 48, 20);
  text(ctx, TEAMS.home.name, 88, 42, 21, '#fff4da', 'left', 800);
  text(ctx, 'HOME', 89, 59, 9, 'rgba(255, 209, 128, 0.72)', 'left', 800);
  const ctrl = world.controlledPlayer();
  const stam = ctrl ? ctrl.stamina : 100;
  text(ctx, 'STAMINA', 196, 59, 8, 'rgba(220, 242, 255, 0.5)', 'left', 700);
  fillRR(ctx, 198, 65, 146, 6, 3, 'rgba(0, 8, 12, 0.72)');
  fillRR(ctx, 199, 66, 144 * (stam / 100), 4, 2, stam < 25 ? '#ff6b57' : stam < 55 ? '#ffd15c' : '#8dffc0');

  // Away identity.
  badge(ctx, 'away', 1225, 48, 20);
  text(ctx, TEAMS.away.name, 1192, 42, 21, '#d8fffa', 'right', 800);
  text(ctx, 'AWAY', 1191, 59, 9, 'rgba(126, 244, 226, 0.72)', 'right', 800);
  text(ctx, '5 v 5 · NIGHT LEAGUE', 1084, 86, 9, 'rgba(200, 230, 238, 0.42)', 'right', 700);

  // Clock / score panel.
  fillRR(ctx, 499, 9, 282, 90, 14, 'rgba(2, 12, 17, 0.82)');
  rr(ctx, 499, 9, 282, 90, 14);
  ctx.strokeStyle = 'rgba(180, 226, 236, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const phaseLabel = world.phase === 'end'
    ? 'FULL TIME'
    : world.phase === 'paused'
      ? 'PAUSED'
      : world.phase === 'goal'
        ? 'GOAL!'
        : world.phase === 'title'
          ? '2 MINUTE MATCH'
          : 'LIVE · 2 MINUTE MATCH';
  text(ctx, phaseLabel, 640, 28, 9.5, 'rgba(198, 229, 237, 0.6)', 'center', 800);
  const secs = Math.ceil(world.clock);
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  text(ctx, `${mm}:${ss}`, 640, 54, 21, '#f4fbff', 'center', 800, 'ui-monospace, "Courier New", monospace');
  text(ctx, String(world.score.home), 604, 87, 33, TEAMS.home.score, 'right', 800);
  text(ctx, '–', 640, 85, 25, 'rgba(225, 244, 250, 0.48)', 'center', 700);
  text(ctx, String(world.score.away), 676, 87, 33, TEAMS.away.score, 'left', 800);

  // Match length dots, a tiny bit of visual rhythm.
  for (let i = 0; i < 10; i += 1) {
    const filled = world.clock <= (MATCH_SECONDS * (10 - i)) / 10;
    ctx.beginPath();
    ctx.arc(614 + i * 6, 96, 1.3, 0, TAU);
    ctx.fillStyle = filled ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.1)';
    ctx.fill();
  }
}

function drawTitle(ctx, world) {
  ctx.save();
  const shade = ctx.createLinearGradient(0, HUD_H, 0, HEIGHT);
  shade.addColorStop(0, 'rgba(2, 10, 15, 0.26)');
  shade.addColorStop(0.45, 'rgba(2, 10, 15, 0.42)');
  shade.addColorStop(1, 'rgba(2, 8, 12, 0.58)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, HUD_H, WIDTH, HEIGHT - HUD_H);

  // Solar halo behind the wordmark.
  const halo = ctx.createRadialGradient(640, 270, 10, 640, 270, 300);
  halo.addColorStop(0, 'rgba(255, 188, 62, 0.26)');
  halo.addColorStop(0.45, 'rgba(255, 140, 40, 0.08)');
  halo.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(300, 120, 680, 360);

  ctx.save();
  ctx.translate(640, 270);
  ctx.rotate(world.time * 0.08);
  ctx.strokeStyle = 'rgba(255, 194, 71, 0.2)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i += 1) {
    ctx.rotate(TAU / 16);
    ctx.beginPath();
    ctx.moveTo(0, 112);
    ctx.lineTo(0, 132);
    ctx.stroke();
  }
  ctx.restore();

  text(ctx, 'NIGHT LEAGUE  ·  5-A-SIDE', 640, 194, 12, 'rgba(255, 216, 150, 0.82)', 'center', 800);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `900 88px ${UI.font}`;
  const titleGrad = ctx.createLinearGradient(0, 208, 0, 300);
  titleGrad.addColorStop(0, '#fff8dd');
  titleGrad.addColorStop(0.48, '#ffcf63');
  titleGrad.addColorStop(1, '#ff8b2e');
  ctx.fillStyle = titleGrad;
  ctx.shadowColor = 'rgba(255, 137, 38, 0.5)';
  ctx.shadowBlur = 28;
  ctx.fillText('SOLAR STRIKERS', 640, 300);
  ctx.restore();
  text(ctx, 'Fast football under the floodlights. Two minutes. One winner.', 640, 342, 16, 'rgba(222, 242, 245, 0.78)', 'center', 500);

  const pulse = 0.66 + 0.34 * Math.sin(world.time * 3.2);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'Press Enter to kick off', 640, 406, 26, '#fff4cf', 'center', 800);
  ctx.restore();

  // Controls card.
  fillRR(ctx, 316, 456, 648, 218, 18, 'rgba(3, 17, 23, 0.78)');
  rr(ctx, 316, 456, 648, 218, 18);
  ctx.strokeStyle = 'rgba(255, 208, 130, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, 'CONTROLS', 348, 486, 10, 'rgba(255, 213, 143, 0.7)', 'left', 800);
  const rows = [
    ['WASD / ARROWS', 'Run'],
    ['SPACE / K', 'Shoot at goal or mouse'],
    ['X / J', 'Pass to a teammate'],
    ['SHIFT', 'Sprint (drains stamina)'],
    ['MOUSE CLICK', 'Shoot toward the pitch point'],
    ['ESC / P', 'Pause'],
  ];
  rows.forEach(([key, what], i) => {
    const col = i < 3 ? 0 : 1;
    const row = i % 3;
    const x = 348 + col * 306;
    const y = 520 + row * 46;
    fillRR(ctx, x, y - 19, 128, 26, 7, 'rgba(255, 220, 160, 0.1)');
    text(ctx, key, x + 9, y, 10.5, '#ffd88d', 'left', 800);
    text(ctx, what, x + 138, y, 12, 'rgba(228, 244, 247, 0.82)', 'left', 600);
  });
  text(ctx, 'AI teammates make the runs — find them, or take the shot yourself.', 640, 704, 12, 'rgba(196, 228, 235, 0.55)', 'center', 500);
  ctx.restore();
}

function drawGoalBanner(ctx, world) {
  const team = world.lastGoalTeam;
  const colors = TEAMS[team];
  ctx.save();
  const band = ctx.createLinearGradient(0, 260, 0, 520);
  band.addColorStop(0, 'rgba(2, 8, 12, 0)');
  band.addColorStop(0.22, 'rgba(2, 8, 12, 0.7)');
  band.addColorStop(0.78, 'rgba(2, 8, 12, 0.7)');
  band.addColorStop(1, 'rgba(2, 8, 12, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 260, WIDTH, 260);
  const scale = 1 + Math.sin(world.time * 11) * 0.035;
  ctx.translate(640, 374);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.font = `900 112px ${UI.font}`;
  const g = ctx.createLinearGradient(0, -90, 0, 26);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.45, colors.color2);
  g.addColorStop(1, colors.color);
  ctx.fillStyle = g;
  ctx.shadowColor = colors.color;
  ctx.shadowBlur = 34;
  ctx.fillText('GOAL!', 0, 20);
  ctx.restore();

  text(ctx, `${colors.name}  ${world.score[team]} – ${world.score[team === 'home' ? 'away' : 'home']}`, 640, 430, 18, 'rgba(255,255,255,0.88)', 'center', 700);
  text(ctx, 'The crowd is on its feet.', 640, 458, 12, 'rgba(220, 241, 245, 0.55)', 'center', 500);
}

function drawPause(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(2, 10, 15, 0.72)';
  ctx.fillRect(0, HUD_H, WIDTH, HEIGHT - HUD_H);
  text(ctx, 'PAUSED', 640, 330, 74, '#fff4d2', 'center', 900);
  text(ctx, 'Press P or Esc to resume', 640, 386, 18, 'rgba(230, 247, 250, 0.8)', 'center', 600);
  text(ctx, 'R restarts the match', 640, 416, 14, 'rgba(200, 228, 235, 0.55)', 'center', 500);
  text(ctx, `SOLAR STRIKERS ${world.score.home} – ${world.score.away} HARBOUR CITY`, 640, 480, 16, 'rgba(255, 210, 130, 0.78)', 'center', 700);
  ctx.restore();
}

function resultLine(world) {
  if (world.score.home > world.score.away) return 'SOLAR STRIKERS WIN';
  if (world.score.away > world.score.home) return 'HARBOUR CITY WIN';
  return 'HONOURS EVEN';
}

function drawEnd(ctx, world) {
  ctx.save();
  const shade = ctx.createRadialGradient(640, 400, 40, 640, 430, 740);
  shade.addColorStop(0, 'rgba(3, 16, 22, 0.78)');
  shade.addColorStop(1, 'rgba(1, 7, 10, 0.95)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, HUD_H, WIDTH, HEIGHT - HUD_H);

  text(ctx, 'FULL TIME', 640, 216, 12, 'rgba(255, 214, 143, 0.76)', 'center', 800);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `900 104px ${UI.font}`;
  const g = ctx.createLinearGradient(0, 248, 0, 344);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#ffe7ac');
  g.addColorStop(1, '#ffb02e');
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(255, 176, 46, 0.32)';
  ctx.shadowBlur = 26;
  ctx.fillText(`${world.score.home} – ${world.score.away}`, 640, 334);
  ctx.restore();
  text(ctx, 'SOLAR STRIKERS', 462, 370, 14, TEAMS.home.score, 'right', 800);
  text(ctx, 'HARBOUR CITY', 818, 370, 14, TEAMS.away.score, 'left', 800);

  const line = resultLine(world);
  fillRR(ctx, 440, 398, 400, 42, 21, 'rgba(255, 208, 130, 0.1)');
  text(ctx, line, 640, 426, 19, '#fff1cb', 'center', 800);

  const possTotal = world.stats.home.possession + world.stats.away.possession;
  const homePoss = possTotal > 0 ? Math.round((world.stats.home.possession / possTotal) * 100) : 50;
  fillRR(ctx, 350, 470, 580, 74, 14, 'rgba(5, 22, 29, 0.72)');
  text(ctx, 'SHOTS', 410, 497, 9, 'rgba(195, 228, 235, 0.52)', 'center', 800);
  text(ctx, `${world.stats.home.shots}  –  ${world.stats.away.shots}`, 410, 526, 19, '#effcff', 'center', 800);
  text(ctx, 'POSSESSION', 640, 497, 9, 'rgba(195, 228, 235, 0.52)', 'center', 800);
  text(ctx, `${homePoss}%  –  ${100 - homePoss}%`, 640, 526, 19, '#effcff', 'center', 800);
  text(ctx, 'MATCH', 870, 497, 9, 'rgba(195, 228, 235, 0.52)', 'center', 800);
  text(ctx, '2:00', 870, 526, 19, '#effcff', 'center', 800);

  const pulse = 0.62 + 0.38 * Math.sin(world.time * 3.4);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'Press R to play again', 640, 614, 28, '#fff4cf', 'center', 800);
  ctx.restore();
  text(ctx, 'Enter returns to the title screen', 640, 648, 12, 'rgba(205, 232, 238, 0.55)', 'center', 500);
  ctx.restore();
}

function drawHint(ctx) {
  fillRR(ctx, 356, 722, 568, 20, 10, 'rgba(2, 12, 17, 0.68)');
  text(ctx, 'WASD RUN  ·  SPACE SHOOT  ·  X PASS  ·  SHIFT SPRINT  ·  CLICK TO AIM  ·  ESC PAUSE', 640, 736, 9.5, 'rgba(214, 239, 244, 0.64)', 'center', 700);
}

export function render(ctx, world, input) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawBackground(ctx, world);
  drawPitch(ctx);

  const shake = world.shake > 0 ? Math.sin(world.time * 70) * world.shake * 0.45 : 0;
  ctx.save();
  ctx.translate(shake, Math.cos(world.time * 61) * world.shake * 0.25);

  // Players back-to-front so lower players overlap correctly.
  const ordered = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of ordered) {
    drawPlayer(ctx, p, p.id === world.controlledId && (world.phase === 'playing' || world.phase === 'paused'), world);
  }
  drawBall(ctx, world);
  if (world.phase === 'playing' || world.phase === 'paused') drawAim(ctx, world, input);
  drawConfetti(ctx, world);
  ctx.restore();

  if (world.phase === 'goal') drawGoalBanner(ctx, world);
  if (world.phase === 'paused') drawPause(ctx, world);
  if (world.phase === 'end') drawEnd(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);

  // HUD is drawn last so the scoreboard and clock are always readable.
  drawHUD(ctx, world);
  if (world.phase === 'playing') drawHint(ctx);

  // A subtle frame vignette over the whole broadcast.
  const edge = ctx.createRadialGradient(640, 420, 380, 640, 420, 790);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = edge;
  ctx.fillRect(0, HUD_H, WIDTH, HEIGHT - HUD_H);
  ctx.restore();
}