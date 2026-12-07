// Staged scenes for the three screenshots. Deterministic for a given seed: the world is built,
// positions/score/clock are set by hand, a few fixed ticks are run, then main paints it.

import { CFG, PITCH, GOAL, TEAMS } from './config.js';
import { createWorld, placeFormation, resetMatch, step } from './world.js';

function find(w, name) {
  return w.players.find((p) => p.name === name);
}

function spot(w, name, x, y, facingX, facingY) {
  const p = find(w, name);
  if (!p) return;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.facing = { x: facingX, y: facingY };
  p.kickAnim = 0;
  p.dive = 0;
}

export function stageShot(w, name, seed) {
  w.seed = seed;
  if (name === 'start') {
    placeFormation(w);
    w.phase = 'title';
    w.time = CFG.matchLength;
    w.score.blue = 0;
    w.score.red = 0;
    w.celebration = 0;
    w.flash = 0;
    w.restart = null;
    w.events.length = 0;
    w.ball.x = PITCH.cx;
    w.ball.y = PITCH.cy;
    w.ball.vx = 0;
    w.ball.vy = 0;
    w.ball.lastTouch = null;
    const st = w.players.find((p) => p.team === 'blue' && p.role === 'ST');
    w.control = st ? w.players.indexOf(st) : -1;
    step(w, CFG.tick, { axis: { x: 0, y: 0 } });
    w.time = CFG.matchLength;
    return w;
  }

  if (name === 'play') {
    resetMatch(w, 'blue');
    w.phase = 'playing';
    w.score.blue = 1;
    w.score.red = 0;
    w.time = 72;

    spot(w, 'Pip', 158, 396, 1, 0);
    spot(w, 'Moss', 700, 292, 1, 0);
    spot(w, 'Ada', 762, 498, 1, 0);
    spot(w, 'Kip', 902, 330, 1, -0.2);
    spot(w, 'Rosa', 998, 398, 1, 0);

    spot(w, 'Fenn', 1120, 396, -1, 0);
    spot(w, 'Bram', 1084, 300, -1, 0);
    spot(w, 'Ivo', 1090, 470, -1, 0);
    spot(w, 'Nia', 982, 356, -1, 0);
    spot(w, 'Tom', 812, 430, -1, 0);

    w.ball.x = 1040;
    w.ball.y = 386;
    w.ball.vx = 545;
    w.ball.vy = -26;
    w.ball.lastTouch = 'blue';
    w.lastTouch = 'blue';
    w.control = w.players.indexOf(find(w, 'Rosa'));
    w.kickCd = 0;

    for (let i = 0; i < 3; i += 1) step(w, CFG.tick, { axis: { x: 1, y: 0 } });

    w.time = 72;
    w.score.blue = 1;
    w.score.red = 0;
    w.phase = 'playing';
    const rosa = find(w, 'Rosa');
    if (rosa) {
      rosa.kickAnim = 0.2;
      rosa.facing = { x: 1, y: 0.02 };
    }
    const keeper = find(w, 'Fenn');
    if (keeper) {
      keeper.x = 1116;
      keeper.y = 388;
      keeper.dive = 0.9;
      keeper.facing = { x: -1, y: -0.15 };
    }
    const ball = w.ball;
    ball.x = Math.min(ball.x, 1052);
    ball.y = 384;
    ball.vx = 560;
    ball.vy = -18;
    ball.lastTouch = 'blue';
    return w;
  }

  if (name === 'end') {
    resetMatch(w, 'blue');
    w.phase = 'fulltime';
    w.time = 0;
    w.score.blue = 2;
    w.score.red = 1;
    w.winner = 'blue';
    w.celebration = 0.35;
    w.flash = 0;
    w.restart = null;
    w.events.length = 0;

    spot(w, 'Pip', 232, 392, 1, 0);
    spot(w, 'Moss', 470, 350, 1, -0.4);
    spot(w, 'Ada', 556, 466, 1, 0.3);
    spot(w, 'Kip', 742, 402, 0.3, -1);
    spot(w, 'Rosa', 690, 336, 0.4, -1);
    spot(w, 'Fenn', 1042, 392, -1, 0);
    spot(w, 'Bram', 946, 314, -1, 0.3);
    spot(w, 'Ivo', 1000, 470, -1, -0.2);
    spot(w, 'Nia', 866, 452, -1, -0.6);
    spot(w, 'Tom', 900, 360, -1, 0.2);

    const kip = find(w, 'Kip');
    const rosa = find(w, 'Rosa');
    const tom = find(w, 'Tom');
    if (kip) kip.celebrate = true;
    if (rosa) rosa.celebrate = true;
    if (tom) tom.slump = true;

    w.ball.x = 604;
    w.ball.y = 424;
    w.ball.vx = 0;
    w.ball.vy = 0;
    w.control = -1;
    step(w, CFG.tick, { axis: { x: 0, y: 0 } });
    w.time = 0;
    w.phase = 'fulltime';
    w.score.blue = 2;
    w.score.red = 1;
    return w;
  }

  if (name === 'goal') {
    resetMatch(w, 'blue');
    w.phase = 'goal';
    w.goalTimer = 2.2;
    w.goalTeam = 'blue';
    w.goalScorer = 'Rosa';
    w.celebration = 1;
    w.flash = 0.7;
    w.score.blue = 2;
    w.score.red = 1;
    w.time = 96;

    spot(w, 'Pip', 168, 392, 1, 0);
    spot(w, 'Moss', 512, 322, 0.4, -1);
    spot(w, 'Ada', 566, 458, 0.6, -1);
    spot(w, 'Kip', 842, 360, 0.2, -1);
    spot(w, 'Rosa', 1044, 404, 1, -0.2);
    spot(w, 'Fenn', 1132, 388, -1, 0);
    spot(w, 'Bram', 1092, 306, -1, 0);
    spot(w, 'Ivo', 1096, 470, -1, 0);
    spot(w, 'Nia', 968, 350, -1, 0);
    spot(w, 'Tom', 812, 436, -1, 0);
    const rosa = find(w, 'Rosa');
    const kip = find(w, 'Kip');
    if (rosa) rosa.celebrate = true;
    if (kip) kip.celebrate = true;

    w.ball.x = 1172;
    w.ball.y = 386;
    w.ball.vx = 0;
    w.ball.vy = 0;
    w.ball.lastTouch = 'blue';
    w.control = -1;
    step(w, CFG.tick, { axis: { x: 0, y: 0 } });
    w.phase = 'goal';
    w.goalTimer = 2.2;
    w.goalTeam = 'blue';
    w.goalScorer = 'Rosa';
    w.celebration = 1;
    w.flash = 0.7;
    w.time = 96;
    w.score.blue = 2;
    w.score.red = 1;
    return w;
  }

  // Unknown shot: a plain kickoff still.
  stageShot(w, 'start', seed);
  return w;
}

export { createWorld };
