// The match simulation: no canvas, no DOM. Players, ball, clock, phases, AI, restarts.
// step() advances exactly one fixed tick so the match is deterministic for a given seed.

import { CFG, PITCH, GOAL, BOX, TEAMS, TEAM_ORDER } from './config.js';
import { makeRng } from './random.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

const other = (team) => (team === 'blue' ? 'red' : 'blue');

export function createWorld(seed = 1) {
  const w = {
    seed,
    rng: makeRng(seed >>> 0),
    time: CFG.matchLength,
    phase: 'title', // title | playing | goal | fulltime
    score: { blue: 0, red: 0 },
    players: [],
    ball: {
      x: PITCH.cx,
      y: PITCH.cy,
      vx: 0,
      vy: 0,
      r: CFG.ballR,
      spin: 0,
      angle: 0,
      lastTouch: null,
      free: 0,
    },
    control: -1,
    lastTouch: null,
    restart: null,
    kickCd: 0,
    goalTimer: 0,
    goalTeam: null,
    goalScorer: null,
    celebration: 0,
    flash: 0,
    events: [],
    tick: 0,
    lastGoal: null,
    matchNo: 0,
    winner: null,
  };
  buildPlayers(w);
  placeFormation(w);
  return w;
}

function buildPlayers(w) {
  for (const key of TEAM_ORDER) {
    const t = TEAMS[key];
    t.spots.forEach((spot, i) => {
      const [fx, fy, role] = spot;
      const homeX = key === 'blue' ? PITCH.left + fx * PITCH.w : PITCH.right - fx * PITCH.w;
      const homeY = PITCH.top + fy * PITCH.h;
      w.players.push({
        team: key,
        slot: i,
        name: t.players[i],
        num: t.nums[i],
        role,
        home: { x: homeX, y: homeY },
        x: homeX,
        y: homeY,
        vx: 0,
        vy: 0,
        r: role === 'GK' ? 16 : CFG.playerR,
        facing: { x: t.dir, y: 0 },
        kickAnim: 0,
        dive: 0,
        bob: i * 1.9,
        think: 0.4 + i * 0.17,
      });
    });
  }
}

/** Put everyone back on their starting shape, ball on the centre spot, clock untouched. */
export function placeFormation(w) {
  for (const p of w.players) {
    p.x = p.home.x;
    p.y = p.home.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = { x: TEAMS[p.team].dir, y: 0 };
    p.kickAnim = 0;
    p.dive = 0;
  }
  const b = w.ball;
  b.x = PITCH.cx;
  b.y = PITCH.cy;
  b.vx = 0;
  b.vy = 0;
  b.spin = 0;
  b.lastTouch = null;
  b.free = 0;
  w.lastTouch = null;
  w.control = -1;
  w.kickCd = 0.2;
  w.restart = null;
}

/** Full reset: 0-0, clock back to 2:00, kickoff. Used by Enter on the title and full-time cards. */
export function resetMatch(w, kickTeam = 'blue') {
  w.score.blue = 0;
  w.score.red = 0;
  w.time = CFG.matchLength;
  w.phase = 'playing';
  w.goalTimer = 0;
  w.goalTeam = null;
  w.goalScorer = null;
  w.celebration = 0;
  w.flash = 0;
  w.lastGoal = null;
  w.winner = null;
  w.matchNo += 1;
  w.events.length = 0;
  kickoff(w, kickTeam, false);
}

/** Kickoff from the centre spot. `whistle` false when staging a still shot. */
export function kickoff(w, kickTeam = 'blue', whistle = true) {
  placeFormation(w);
  const striker = w.players.find((p) => p.team === kickTeam && p.role === 'ST');
  if (striker) {
    striker.x = PITCH.cx - TEAMS[kickTeam].dir * 15;
    striker.y = PITCH.cy + 4;
    striker.facing = { x: TEAMS[kickTeam].dir, y: 0 };
  }
  w.restart = null;
  w.kickCd = 0.25;
  updateControl(w);
  if (whistle) w.events.push('whistle');
}

export function beginMatch(w) {
  w.phase = 'playing';
  resetMatch(w, 'blue');
}

export function endMatch(w) {
  w.phase = 'fulltime';
  w.ball.vx = 0;
  w.ball.vy = 0;
  w.celebration = 0;
  w.winner = w.score.blue === w.score.red ? null : w.score.blue > w.score.red ? 'blue' : 'red';
  w.events.push('fulltime');
}

// ---------------------------------------------------------------- control

function outfield(w, team) {
  return w.players.filter((p) => p.team === team && p.role !== 'GK');
}

function byBallDistance(w, team) {
  return outfield(w, team).sort(
    (a, b) => dist(a.x, a.y, w.ball.x, w.ball.y) - dist(b.x, b.y, w.ball.x, w.ball.y),
  );
}

function updateControl(w) {
  const sorted = byBallDistance(w, 'blue');
  if (sorted.length === 0) {
    w.control = -1;
    return;
  }
  const best = sorted[0];
  const current = w.control >= 0 ? w.players[w.control] : null;
  if (current && current.team === 'blue' && current.role !== 'GK') {
    const dCur = dist(current.x, current.y, w.ball.x, w.ball.y);
    const dBest = dist(best.x, best.y, w.ball.x, w.ball.y);
    if (dCur < dBest + 46) {
      w.control = w.players.indexOf(current);
      return;
    }
  }
  w.control = w.players.indexOf(best);
}

// ---------------------------------------------------------------- kicking

function kickBall(w, p, targetX, targetY, power, kind) {
  const b = w.ball;
  const dx = targetX - b.x;
  const dy = targetY - b.y;
  const d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * power;
  b.vy = (dy / d) * power;
  b.lastTouch = p.team;
  b.kicker = p.name;
  b.free = 0.09;
  w.lastTouch = p.team;
  w.kickCd = kind === 'shoot' ? 0.22 : 0.16;
  p.kickAnim = 0.24;
  w.events.push(kind === 'shoot' ? 'kick' : 'pass');
}

function nearestTeammate(w, p, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const q of w.players) {
    if (q === p || q.team !== p.team) continue;
    const d = dist(q.x, q.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best ? { player: best, d: bestD } : null;
}

function tryUserKick(w, p, input) {
  if (w.kickCd > 0) return;
  if (dist(p.x, p.y, w.ball.x, w.ball.y) > CFG.controlRadius + 4) return;
  const goalX = p.team === 'blue' ? PITCH.right : PITCH.left;
  const goalY = PITCH.cy;
  const aimActive = input.aimActive !== undefined ? input.aimActive : !!input.aim;
  const aim = aimActive && input.aim ? input.aim : { x: goalX, y: goalY };
  const goalDist = dist(aim.x, aim.y, goalX, goalY);
  const mate = nearestTeammate(w, p, aim.x, aim.y);

  if (goalDist > 240 && mate && mate.d < 140 && mate.player.role !== 'GK') {
    const lead = 0.16;
    const tx = mate.player.x + mate.player.vx * lead;
    const ty = mate.player.y + mate.player.vy * lead;
    const d = dist(w.ball.x, w.ball.y, tx, ty);
    const power = clamp(d * 1.85, CFG.passMin, CFG.passMax);
    kickBall(w, p, tx, ty, power, 'pass');
    return;
  }
  // Shot: aim at the goal mouth, nudged toward where the cursor is.
  const mouthY = clamp(aim.y, GOAL.top + 22, GOAL.bottom - 22);
  const tx = goalX + (goalX > PITCH.cx ? -6 : 6);
  const ty = goalY + (mouthY - goalY) * 0.8;
  kickBall(w, p, tx, ty, CFG.kickPower, 'shoot');
}

// ---------------------------------------------------------------- AI

function keeperTarget(w, p) {
  const t = TEAMS[p.team];
  const gx = t.dir === 1 ? PITCH.left : PITCH.right; // own goal line
  const lineX = gx + t.dir * 24;
  const b = w.ball;
  let tx = lineX;
  let ty = PITCH.cy + (b.y - PITCH.cy) * 0.7;

  const closing = -b.vx * t.dir; // positive while the ball travels at our goal
  const inFront = (b.x - gx) * t.dir; // positive while the ball is on our side of the line
  if (closing > 150 && inFront > -20 && inFront < 520) {
    const timeToLine = Math.abs((lineX - b.x) / (b.vx || 0.001));
    if (timeToLine < 1.5) {
      const crossY = b.y + b.vy * Math.min(timeToLine, 1.0);
      if (crossY > GOAL.top - 34 && crossY < GOAL.bottom + 34) {
        p.dive = Math.max(p.dive, 0.85);
        ty = crossY;
        tx = lineX + t.dir * clamp(26 - timeToLine * 18, 0, 26);
      }
    }
  }

  const inBox = Math.abs(b.x - gx) < BOX.depth && Math.abs(b.y - PITCH.cy) < 168;
  if (inBox && p.dive <= 0) {
    tx = gx + t.dir * clamp(20 + Math.abs(b.x - gx) * 0.22, 22, 54);
    ty = PITCH.cy + (b.y - PITCH.cy) * 0.6;
  }
  ty = clamp(ty, GOAL.top + 13, GOAL.bottom - 13);
  return { x: tx, y: ty, urgent: p.dive > 0 };
}

function buildPlan(w) {
  const plan = new Map();
  const ball = w.ball;
  for (const team of TEAM_ORDER) {
    const mine = byBallDistance(w, team);
    if (mine.length === 0) continue;
    const foe = byBallDistance(w, other(team));
    const defending = w.lastTouch !== team && w.ball.lastTouch !== team;
    // opponents ranked by how close they are to *our* goal
    const t = TEAMS[team];
    const gx = t.dir === 1 ? PITCH.left : PITCH.right;
    const threats = [...foe].sort(
      (a, b) => Math.abs(a.x - gx) - Math.abs(b.x - gx),
    );
    mine.forEach((p, i) => {
      let mode = 'shape';
      let mark = null;
      if (i === 0) mode = 'chase';
      else if (defending && i <= 2 && threats[i - 1]) {
        mode = 'mark';
        mark = threats[i - 1];
      } else if (!defending && i <= 2) {
        mode = 'support';
      }
      plan.set(p, { mode, mark, rank: i, team });
    });
  }
  return plan;
}

function aiTarget(w, p, plan) {
  const t = TEAMS[p.team];
  const b = w.ball;
  const entry = plan.get(p) || { mode: 'shape' };
  const bx = (b.x - PITCH.cx) / (PITCH.w * 0.5);
  const by = (b.y - PITCH.cy) / (PITCH.h * 0.5);

  if (entry.mode === 'chase') {
    return {
      x: b.x + b.vx * 0.14,
      y: b.y + b.vy * 0.14,
    };
  }

  if (entry.mode === 'mark' && entry.mark) {
    const m = entry.mark;
    const gx = t.dir === 1 ? PITCH.left : PITCH.right;
    const gd = dist(m.x, m.y, gx, PITCH.cy) || 1;
    // sit a stride goal-side of the player being marked
    return {
      x: m.x + ((gx - m.x) / gd) * 34,
      y: m.y + ((PITCH.cy - m.y) / gd) * 22,
    };
  }

  if (entry.mode === 'support') {
    if (p.role === 'ST') {
      const wing = p.home.y < PITCH.cy ? -1 : 1;
      return {
        x: clamp(b.x + t.dir * 135, PITCH.left + 30, PITCH.right - 30),
        y: clamp(b.y + wing * 74, PITCH.top + 40, PITCH.bottom - 40),
      };
    }
    return {
      x: clamp(p.home.x + bx * 120 + t.dir * 60, PITCH.left + 30, PITCH.right - 30),
      y: clamp(p.home.y + by * 66, PITCH.top + 40, PITCH.bottom - 40),
    };
  }

  // shape: drift with the ball, keep the line compact
  let tx = p.home.x + bx * 74 + t.dir * 26;
  let ty = p.home.y + by * 86;
  if (p.role === 'ST') {
    tx += t.dir * 26;
  }
  return {
    x: clamp(tx, PITCH.left + 26, PITCH.right - 26),
    y: clamp(ty, PITCH.top + 26, PITCH.bottom - 26),
  };
}

function aiKick(w, p) {
  if (w.kickCd > 0) return;
  if (dist(p.x, p.y, w.ball.x, w.ball.y) > 30) return;
  const t = TEAMS[p.team];
  const goalX = p.team === 'blue' ? PITCH.right : PITCH.left;
  const goalDist = dist(p.x, p.y, goalX, PITCH.cy);
  const pressure = w.players.some(
    (q) => q.team !== p.team && dist(q.x, q.y, p.x, p.y) < 34,
  );

  if (goalDist < 245 && w.ball.x > PITCH.left + 40 && w.ball.x < PITCH.right - 40) {
    // shoot at a corner of the mouth, a little seeded variation
    const corner = w.rng.chance(0.5) ? 1 : -1;
    const aimY = clamp(PITCH.cy + corner * 44 + w.rng.range(-10, 10), GOAL.top + 20, GOAL.bottom - 20);
    kickBall(w, p, goalX + (p.team === 'blue' ? 8 : -8), aimY, 520 + w.rng.range(-40, 60), 'shoot');
    return;
  }
  if (pressure) {
    const mate = nearestTeammate(w, p, p.x + t.dir * 120, PITCH.cy);
    if (mate) {
      const lead = 0.2;
      const d = dist(w.ball.x, w.ball.y, mate.player.x, mate.player.y);
      kickBall(
        w,
        p,
        mate.player.x + mate.player.vx * lead,
        mate.player.y + mate.player.vy * lead,
        clamp(d * 1.7, 280, 520),
        'pass',
      );
    }
  }
}

// ---------------------------------------------------------------- motion

function steer(p, target, speed, dt) {
  if (!target) {
    p.vx *= Math.max(0, 1 - dt * 8);
    p.vy *= Math.max(0, 1 - dt * 8);
    return;
  }
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy);
  let wantX = 0;
  let wantY = 0;
  if (d > 4) {
    wantX = (dx / d) * speed;
    wantY = (dy / d) * speed;
  }
  // slow down on arrival so players settle on their spot
  const ease = clamp(d / 42, 0.25, 1);
  wantX *= ease;
  wantY *= ease;
  const k = Math.min(1, CFG.playerAccel * dt / 220);
  p.vx += (wantX - p.vx) * k;
  p.vy += (wantY - p.vy) * k;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > speed) {
    p.vx = (p.vx / sp) * speed;
    p.vy = (p.vy / sp) * speed;
  }
}

function movePlayers(w, dt, input, plan, ctrl) {
  for (const p of w.players) {
    let target = null;
    let speed = CFG.aiSpeed;

    if (p.role === 'GK') {
      const kt = keeperTarget(w, p);
      target = kt;
      speed = kt.urgent || p.dive > 0 ? CFG.keeperDiveSpeed : CFG.keeperSpeed;
    } else if (ctrl && p === ctrl) {
      const ax = input.axis ? input.axis.x : 0;
      const ay = input.axis ? input.axis.y : 0;
      const mag = Math.hypot(ax, ay);
      const carrying = dist(p.x, p.y, w.ball.x, w.ball.y) < CFG.dribbleRadius + 12;
      speed = CFG.playerSpeed * (carrying ? 0.93 : 1);
      if (mag > 0.08) {
        target = { x: p.x + (ax / mag) * 60, y: p.y + (ay / mag) * 60 };
        p.facing = { x: ax / mag, y: ay / mag };
      } else {
        target = null;
        if (dist(p.x, p.y, w.ball.x, w.ball.y) < 90) {
          const dx = w.ball.x - p.x;
          const dy = w.ball.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          p.facing = { x: dx / d, y: dy / d };
        }
      }
    } else {
      target = aiTarget(w, p, plan);
    }

    steer(p, target, speed, dt);

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.left + 8, PITCH.right - 8);
    p.y = clamp(p.y, PITCH.top + 8, PITCH.bottom - 8);
    p.kickAnim = Math.max(0, p.kickAnim - dt * 4.2);
    p.dive = Math.max(0, p.dive - dt * 0.8);
    if (p.role !== 'GK' && Math.hypot(p.vx, p.vy) > 24) {
      const sp = Math.hypot(p.vx, p.vy);
      p.facing = { x: p.vx / sp, y: p.vy / sp };
    }
  }

  // players never overlap
  for (let i = 0; i < w.players.length; i += 1) {
    for (let j = i + 1; j < w.players.length; j += 1) {
      const a = w.players[i];
      const b = w.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.r + b.r - 3;
      if (d > 0.0001 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// ---------------------------------------------------------------- restarts

function setRestart(w, spec) {
  w.restart = spec;
  w.ball.x = spec.x;
  w.ball.y = spec.y;
  w.ball.vx = 0;
  w.ball.vy = 0;
  w.ball.free = 0;
  w.ball.lastTouch = spec.team;
  w.lastTouch = spec.team;
  w.kickCd = 0;
  const taker = byBallDistance(w, spec.team)[0];
  if (taker) {
    // stand the taker a stride off the ball, on the pitch side of it
    taker.x = spec.x - spec.dir.x * 20;
    taker.y = spec.y + spec.dir.y * 20;
    taker.vx = 0;
    taker.vy = 0;
    taker.facing = { x: spec.dir.x, y: spec.dir.y };
    w.control = w.players.indexOf(taker);
  }
  // opponents give the thrower room, like the two-metre rule
  for (const p of w.players) {
    if (p.team === spec.team) continue;
    const dx = p.x - spec.x;
    const dy = p.y - spec.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 48) {
      p.x += (dx / d) * (48 - d);
      p.y += (dy / d) * (48 - d);
    }
  }
  w.events.push('whistleShort');
}

function throwIn(w, side) {
  const last = w.ball.lastTouch;
  const team = last === 'blue' ? 'red' : last === 'red' ? 'blue' : 'blue';
  const top = side === 'top';
  const x = clamp(w.ball.x, PITCH.left + 50, PITCH.right - 50);
  const y = top ? PITCH.top + 6 : PITCH.bottom - 6;
  setRestart(w, {
    kind: 'throw',
    team,
    x,
    y,
    dir: { x: 0, y: top ? 1 : -1 },
    timer: 0.85,
    power: 330,
  });
}

function goalKick(w, side) {
  const team = side === 'left' ? 'blue' : 'red';
  const gx = side === 'left' ? PITCH.left : PITCH.right;
  const dirX = side === 'left' ? 1 : -1;
  const y = PITCH.cy + (w.ball.y < PITCH.cy ? -62 : 62);
  setRestart(w, {
    kind: 'goalKick',
    team,
    x: gx + dirX * 92,
    y,
    dir: { x: dirX, y: 0 },
    timer: 0.9,
    power: 430,
  });
}

function tickRestart(w, dt) {
  const r = w.restart;
  r.timer -= dt;
  if (r.timer <= 0) {
    const b = w.ball;
    // the taker looks for a teammate up the pitch, otherwise drives it infield
    let taker = byBallDistance(w, r.team)[0];
    let tx = b.x + r.dir.x * 260;
    let ty = b.y + r.dir.y * 260;
    if (!taker) taker = w.players.find((p) => p.team === r.team) || w.players[0];
    const open = bestOpenTeammate(w, taker, b.x + r.dir.x * 220, b.y + r.dir.y * 220);
    if (open) {
      tx = open.x + r.dir.x * 26;
      ty = open.y + r.dir.y * 26;
    }
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = Math.hypot(dx, dy) || 1;
    b.vx = (dx / d) * r.power;
    b.vy = (dy / d) * r.power;
    b.lastTouch = r.team;
    b.free = 0.22;
    w.lastTouch = r.team;
    w.kickCd = 0.14;
    w.restart = null;
    w.events.push('kick');
    updateControl(w);
  }
}

function bestOpenTeammate(w, taker, nearX, nearY) {
  let best = null;
  let bestScore = -Infinity;
  for (const q of w.players) {
    if (q === taker || q.team !== taker.team || q.role === 'GK') continue;
    const d = dist(q.x, q.y, nearX, nearY);
    const pressure = w.players.some(
      (o) => o.team !== q.team && dist(o.x, o.y, q.x, q.y) < 42,
    );
    const score = -d - (pressure ? 120 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = q;
    }
  }
  return best;
}

// ---------------------------------------------------------------- ball + goal

function goalFor(w) {
  const b = w.ball;
  const insideMouth = b.y - b.r > GOAL.top && b.y + b.r < GOAL.bottom;
  if (!insideMouth) return null;
  if (b.x + b.r < PITCH.left) return 'red';
  if (b.x - b.r > PITCH.right) return 'blue';
  return null;
}

function scoreGoal(w, team) {
  w.score[team] += 1;
  w.phase = 'goal';
  w.goalTimer = 2.7;
  w.goalTeam = team;
  w.celebration = 1;
  w.flash = 1;
  const scorerTeam = w.ball.lastTouch;
  w.goalScorer = scorerTeam === team ? (w.ball.kicker || null) : null;
  w.lastGoal = { team, minute: Math.ceil(w.time) };
  const b = w.ball;
  b.vx = 0;
  b.vy = 0;
  const gx = team === 'blue' ? PITCH.right : PITCH.left;
  b.x = gx + (team === 'blue' ? 12 : -12);
  b.y = clamp(b.y, GOAL.top + 10, GOAL.bottom - 10);
  w.events.push('goal');
}

function ballStep(w, dt) {
  const b = w.ball;
  const drag = Math.exp(-CFG.ballDrag * dt);
  b.vx *= drag;
  b.vy *= drag;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const sp = Math.hypot(b.vx, b.vy);
  b.spin += sp * dt * 0.055;
  b.angle += sp * dt * 0.02;

  const free = b.free > 0;

  // players push / strike the ball
  if (!free) {
    for (const p of w.players) {
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const d = Math.hypot(dx, dy);
      const rr = p.r + b.r + (p.role === 'GK' ? 2 + p.dive * 6 : 2);
      if (d > 0.001 && d < rr) {
        const nx = dx / d;
        const ny = dy / d;
        const overlap = rr - d;
        b.x += nx * overlap;
        b.y += ny * overlap;
        const pv = p.vx * nx + p.vy * ny;
        const bv = b.vx * nx + b.vy * ny;
        if (bv < pv) {
          // closing: bounce the ball off the body (keepers parry it away)
          const closing = pv - bv;
          const rest = p.role === 'GK' ? 0.62 : 0.34;
          const target = pv + closing * rest + (p.role === 'GK' ? 55 : 28);
          b.vx += nx * (target - bv);
          b.vy += ny * (target - bv);
          if (p.role === 'GK') {
            const flank = b.y >= PITCH.cy ? 1 : -1;
            b.vy += flank * 95;
            b.vx *= 0.92;
            b.free = 0.06;
            w.events.push('save');
          }
        }
        b.lastTouch = p.team;
        w.lastTouch = p.team;
      }
    }
  }

  // dribbling: the nearest player to a slow ball keeps it at their feet
  if (!free && w.kickCd <= 0 && Math.hypot(b.vx, b.vy) < 300) {
    let carrier = null;
    let best = CFG.dribbleRadius + 6;
    for (const p of w.players) {
      if (p.role === 'GK') continue;
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < best) {
        best = d;
        carrier = p;
      }
    }
    if (carrier) {
      const aheadX = carrier.x + carrier.facing.x * 17;
      const aheadY = carrier.y + carrier.facing.y * 17;
      const wantVX = carrier.vx + (aheadX - b.x) * 7.5;
      const wantVY = carrier.vy + (aheadY - b.y) * 7.5;
      const blend = Math.min(1, dt * 14);
      b.vx += (wantVX - b.vx) * blend;
      b.vy += (wantVY - b.vy) * blend;
      const cap = 330;
      const s = Math.hypot(b.vx, b.vy);
      if (s > cap) {
        b.vx = (b.vx / s) * cap;
        b.vy = (b.vy / s) * cap;
      }
      b.lastTouch = carrier.team;
      w.lastTouch = carrier.team;
    }
  }

  // goals, net, touchlines
  const g = goalFor(w);
  if (g) {
    scoreGoal(w, g);
    return;
  }

  const insideMouth = b.y > GOAL.top + 1 && b.y < GOAL.bottom - 1;
  if (b.x < PITCH.left) {
    if (insideMouth) {
      if (b.x - b.r < PITCH.left - GOAL.depth) {
        b.x = PITCH.left - GOAL.depth + b.r;
        b.vx = Math.abs(b.vx) * 0.28;
        b.vy *= 0.6;
        w.events.push('net');
      }
    } else if (b.x + b.r < PITCH.left) {
      goalKick(w, 'left');
      return;
    }
  }
  if (b.x > PITCH.right) {
    if (insideMouth) {
      if (b.x + b.r > PITCH.right + GOAL.depth) {
        b.x = PITCH.right + GOAL.depth - b.r;
        b.vx = -Math.abs(b.vx) * 0.28;
        b.vy *= 0.6;
        w.events.push('net');
      }
    } else if (b.x - b.r > PITCH.right) {
      goalKick(w, 'right');
      return;
    }
  }

  if (b.y + b.r < PITCH.top) {
    throwIn(w, 'top');
    return;
  }
  if (b.y - b.r > PITCH.bottom) {
    throwIn(w, 'bottom');
    return;
  }
}

// ---------------------------------------------------------------- step

export function step(w, dt, input = {}) {
  w.tick += 1;
  w.flash = Math.max(0, w.flash - dt * 1.5);
  w.celebration = Math.max(0, w.celebration - dt * 0.32);

  if (w.phase === 'goal') {
    w.goalTimer -= dt;
    if (w.goalTimer <= 0) {
      const conceded = w.goalTeam === 'blue' ? 'red' : 'blue';
      w.phase = 'playing';
      w.flash = 0;
      kickoff(w, conceded, true);
    }
    return;
  }

  if (w.phase !== 'playing') return;

  w.time = Math.max(0, w.time - dt);
  if (w.time <= 0) {
    endMatch(w);
    return;
  }

  w.kickCd = Math.max(0, w.kickCd - dt);
  w.ball.free = Math.max(0, w.ball.free - dt);
  updateControl(w);

  const ctrl = w.control >= 0 ? w.players[w.control] : null;

  if (w.restart) {
    tickRestart(w, dt);
    const plan = buildPlan(w);
    movePlayers(w, dt, input, plan, w.control >= 0 ? w.players[w.control] : null);
    return;
  }

  if (ctrl && input.kick) {
    tryUserKick(w, ctrl, input);
  }

  const plan = buildPlan(w);
  movePlayers(w, dt, input, plan, ctrl);

  // AI carriers decide to dribble, pass or shoot
  for (const team of TEAM_ORDER) {
    const nearest = byBallDistance(w, team)[0];
    if (!nearest || nearest === ctrl) continue;
    if (dist(nearest.x, nearest.y, w.ball.x, w.ball.y) < 26) {
      aiKick(w, nearest);
    }
  }

  ballStep(w, dt);
}

/** Everything a renderer or a shot stager needs, without reaching into internals by hand. */
export function snapshot(w) {
  return {
    phase: w.phase,
    time: w.time,
    score: { ...w.score },
    ball: { ...w.ball },
    control: w.control,
    restart: w.restart ? { ...w.restart } : null,
  };
}

export { other, dist, clamp };
