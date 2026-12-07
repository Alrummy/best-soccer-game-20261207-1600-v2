// Painted top-down football. One baked field (grass, chalk, nets), a live crowd, hand-drawn
// figures, a scoreboard bar, and the title / goal / pause / full-time cards.
// No images, no fonts, no WebGL: just canvas 2D and seeded scatter.

import { CFG, PITCH, GOAL, BOX, SIX, PENALTY_SPOT, CENTRE_R, PAL, TEAMS } from './config.js';
import { makeRng } from './random.js';

const TAU = Math.PI * 2;

// ------------------------------------------------------------------ helpers

function rrect(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

function label(g, str, x, y, font, color, align = 'left', spacing = 0, base = 'alphabetic') {
  g.save();
  g.font = font;
  g.textAlign = align;
  g.textBaseline = base;
  if (spacing) {
    try {
      g.letterSpacing = `${spacing}px`;
    } catch (err) {
      /* older canvas: keep plain spacing */
    }
  }
  g.fillStyle = color;
  g.fillText(str, x, y);
  g.restore();
}

function bigLabel(g, str, x, y, font, fill, shadow = 'rgba(0,0,0,0.55)', offset = 3) {
  g.save();
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = shadow;
  g.fillText(str, x, y + offset);
  g.fillStyle = fill;
  g.fillText(str, x, y);
  g.restore();
}

function clockText(time) {
  const s = Math.max(0, Math.ceil(time));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ baked field

function bakeField(seed) {
  const c = document.createElement('canvas');
  c.width = CFG.width;
  c.height = CFG.height;
  const g = c.getContext('2d');
  const rnd = makeRng(seed * 131 + 17);

  // dark apron around the playing surface
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = 24;
  g.fillStyle = PAL.apron;
  g.fillRect(PITCH.left - 30, PITCH.top - 14, PITCH.w + 60, PITCH.h + 28);
  g.restore();
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(PITCH.left - 8, PITCH.top - 6, PITCH.w + 16, PITCH.h + 12);

  // grass
  const base = g.createLinearGradient(PITCH.left, PITCH.top, PITCH.right, PITCH.bottom);
  base.addColorStop(0, '#5c9741');
  base.addColorStop(0.48, '#4e8538');
  base.addColorStop(1, '#45742f');
  g.fillStyle = base;
  g.fillRect(PITCH.left, PITCH.top, PITCH.w, PITCH.h);

  // mown stripes
  const band = 52;
  for (let i = 0; i * band < PITCH.w; i += 1) {
    const x = PITCH.left + i * band;
    const wd = Math.min(band, PITCH.right - x);
    g.fillStyle = i % 2 === 0 ? 'rgba(238,255,214,0.055)' : 'rgba(8,28,8,0.06)';
    g.fillRect(x, PITCH.top, wd, PITCH.h);
  }
  // fine mower lines across the stripes
  g.fillStyle = 'rgba(255,255,255,0.02)';
  for (let y = PITCH.top; y < PITCH.bottom; y += 6) g.fillRect(PITCH.left, y, PITCH.w, 2);

  // worn patches: goalmouths, centre, penalty spots
  const worn = [
    [PITCH.left + 42, PITCH.cy, 78, 86, 0.13],
    [PITCH.right - 42, PITCH.cy, 78, 86, 0.13],
    [PITCH.cx, PITCH.cy, 130, 96, 0.07],
    [PITCH.left + PENALTY_SPOT, PITCH.cy, 34, 34, 0.12],
    [PITCH.right - PENALTY_SPOT, PITCH.cy, 34, 34, 0.12],
  ];
  for (const [x, y, rx, ry, a] of worn) {
    g.save();
    g.translate(x, y);
    g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    rg.addColorStop(0, `rgba(146,122,70,${a})`);
    rg.addColorStop(1, 'rgba(146,122,70,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, rx, 0, TAU);
    g.fill();
    g.restore();
  }

  // blades of grass
  for (let i = 0; i < 7200; i += 1) {
    const x = PITCH.left + rnd.range(0, PITCH.w);
    const y = PITCH.top + rnd.range(0, PITCH.h);
    const len = rnd.range(1.4, 4.4);
    const a = rnd.range(0.04, 0.15);
    g.strokeStyle = rnd.chance(0.48) ? `rgba(226,255,196,${a})` : `rgba(18,46,16,${a})`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rnd.range(-0.9, 0.9), y - len);
    g.stroke();
  }

  // chalk
  const chalk = (build, width = 3) => {
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(18,42,16,0.25)';
    g.lineWidth = width + 2.2;
    g.beginPath();
    build(g);
    g.stroke();
    g.strokeStyle = PAL.chalk;
    g.lineWidth = width;
    g.beginPath();
    build(g);
    g.stroke();
    g.restore();
  };

  chalk((p) => p.rect(PITCH.left, PITCH.top, PITCH.w, PITCH.h), 3);
  chalk((p) => {
    p.moveTo(PITCH.cx, PITCH.top);
    p.lineTo(PITCH.cx, PITCH.bottom);
  }, 3);
  chalk((p) => p.arc(PITCH.cx, PITCH.cy, CENTRE_R, 0, TAU), 3);

  for (const side of ['left', 'right']) {
    const dir = side === 'left' ? 1 : -1;
    const gx = side === 'left' ? PITCH.left : PITCH.right;
    chalk((p) => p.rect(Math.min(gx, gx + dir * BOX.depth), BOX.top, BOX.depth, BOX.bottom - BOX.top), 3);
    chalk((p) => p.rect(Math.min(gx, gx + dir * SIX.depth), SIX.top, SIX.depth, SIX.bottom - SIX.top), 2.4);
    const spotX = gx + dir * PENALTY_SPOT;
    g.fillStyle = PAL.chalk;
    g.beginPath();
    g.arc(spotX, PITCH.cy, 3.4, 0, TAU);
    g.fill();
    // the D outside the box
    const edge = gx + dir * BOX.depth;
    const r = 62;
    const a = Math.acos(Math.min(1, Math.abs(edge - spotX) / r));
    chalk((p) => {
      const start = dir === 1 ? -a : Math.PI - a;
      const end = dir === 1 ? a : Math.PI + a;
      p.arc(spotX, PITCH.cy, r, start, end);
    }, 3);
  }

  g.fillStyle = PAL.chalk;
  g.beginPath();
  g.arc(PITCH.cx, PITCH.cy, 3.6, 0, TAU);
  g.fill();

  // corner arcs
  const corner = (x, y, a0, a1) => chalk((p) => p.arc(x, y, 14, a0, a1), 2.6);
  corner(PITCH.left, PITCH.top, 0, Math.PI / 2);
  corner(PITCH.right, PITCH.top, Math.PI / 2, Math.PI);
  corner(PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5);
  corner(PITCH.left, PITCH.bottom, Math.PI * 1.5, TAU);

  // goals and nets
  for (const side of ['left', 'right']) {
    const dir = side === 'left' ? 1 : -1;
    const gx = side === 'left' ? PITCH.left : PITCH.right;
    const backX = gx - dir * GOAL.depth;
    const x0 = Math.min(gx, backX);
    const wd = GOAL.depth;

    g.fillStyle = 'rgba(8,22,12,0.42)';
    g.fillRect(x0, GOAL.top, wd, GOAL.mouth);

    g.save();
    g.strokeStyle = PAL.net;
    g.lineWidth = 1;
    for (let x = x0 + 3; x < x0 + wd; x += 5) {
      g.beginPath();
      g.moveTo(x, GOAL.top);
      g.lineTo(x, GOAL.top + GOAL.mouth);
      g.stroke();
    }
    for (let y = GOAL.top + 2; y < GOAL.top + GOAL.mouth; y += 6) {
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x0 + wd, y);
      g.stroke();
    }
    // net sag: faint diagonals
    g.strokeStyle = 'rgba(246,242,228,0.12)';
    for (let k = -12; k < 12; k += 1) {
      g.beginPath();
      g.moveTo(x0, GOAL.top + k * 13);
      g.lineTo(x0 + wd, GOAL.top + k * 13 + 26);
      g.stroke();
    }
    g.restore();

    // posts
    for (const py of [GOAL.top, GOAL.bottom]) {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.beginPath();
      g.arc(gx + 1.5, py + 2, 5.2, 0, TAU);
      g.fill();
      g.fillStyle = PAL.post;
      g.beginPath();
      g.arc(gx, py, 4.4, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(90,80,50,0.5)';
      g.lineWidth = 1.2;
      g.stroke();
    }
    // crossbar / back bar
    g.strokeStyle = 'rgba(242,236,218,0.75)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(backX, GOAL.top);
    g.lineTo(backX, GOAL.bottom);
    g.stroke();
  }

  // soft light from above
  const light = g.createRadialGradient(PITCH.cx, PITCH.top - 40, 60, PITCH.cx, PITCH.cy, 720);
  light.addColorStop(0, 'rgba(255,246,214,0.10)');
  light.addColorStop(0.55, 'rgba(255,246,214,0.03)');
  light.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = light;
  g.fillRect(PITCH.left, PITCH.top, PITCH.w, PITCH.h);

  return c;
}

// ------------------------------------------------------------------ crowd

function makeCrowd(seed, side) {
  const rnd = makeRng(seed + (side === 'top' ? 101 : 202));
  const rows = side === 'top' ? [80, 94, 108] : [662, 676, 690];
  const dots = [];
  for (const y of rows) {
    for (let x = 14; x < CFG.width - 10; x += 11) {
      if (rnd.chance(0.14)) continue;
      dots.push({
        x: x + rnd.range(-3, 3),
        y: y + rnd.range(-2.2, 2.2),
        r: rnd.range(2.4, 3.5),
        c: PAL.crowd[rnd.int(0, PAL.crowd.length - 1)],
        ph: rnd.range(0, TAU),
      });
    }
  }
  return dots;
}

function drawStand(g, dots, side, t, celebration) {
  const top = side === 'top';
  const y0 = top ? 70 : 636;
  const y1 = top ? 132 : 704;
  g.fillStyle = '#0c151d';
  g.fillRect(0, y0, CFG.width, y1 - y0);

  const bands = top ? [72, 86, 100] : [654, 668, 682];
  bands.forEach((y, i) => {
    g.fillStyle = i % 2 === 0 ? '#16222c' : '#121d26';
    g.fillRect(0, y, CFG.width, 13);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, y + 13, CFG.width, 2);
  });

  // hoardings at the pitch edge
  const hy = top ? 116 : 636;
  g.fillStyle = '#0a131b';
  g.fillRect(0, hy, CFG.width, 16);
  g.fillStyle = 'rgba(217,180,90,0.22)';
  g.fillRect(0, top ? hy : hy + 15, CFG.width, 1);
  for (let x = 14; x < CFG.width; x += 250) {
    label(g, 'HARBOUR LIGHTS DERBY  ·  PIER ROAD', x, hy + 11, `bold 8px ${CFG.font}`, 'rgba(217,180,90,0.34)', 'left', 2);
  }

  // banners
  if (top) {
    for (const [bx, col] of [[214, TEAMS.blue.color], [1052, TEAMS.red.color]]) {
      g.strokeStyle = '#3a4650';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(bx, 70);
      g.lineTo(bx, 104);
      g.stroke();
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(bx, 74);
      g.lineTo(bx + 26, 79);
      g.lineTo(bx + 26, 95);
      g.lineTo(bx, 100);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(244,238,218,0.75)';
      g.fillRect(bx + 4, 84, 16, 2);
    }
  }

  // crowd
  for (const d of dots) {
    const hop = celebration > 0 ? -Math.abs(Math.sin(t * 7 + d.ph)) * 5 * celebration : 0;
    const idle = Math.sin(t * 0.9 + d.ph) * 0.55;
    g.fillStyle = d.c;
    g.beginPath();
    g.arc(d.x, d.y + hop + idle, d.r, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.beginPath();
    g.arc(d.x - d.r * 0.3, d.y + hop + idle - d.r * 0.4, d.r * 0.4, 0, TAU);
    g.fill();
  }

  // front rail
  g.fillStyle = 'rgba(232,224,200,0.35)';
  g.fillRect(0, top ? 131 : 637, CFG.width, 1.5);
}

// ------------------------------------------------------------------ players

function drawPlayer(g, w, p, isControlled, t) {
  const team = TEAMS[p.team];
  const gk = p.role === 'GK';
  const shirt = gk ? team.keeper : team.color;
  const shade = gk ? team.keeperDark : team.dark;
  const shorts = gk ? '#22303a' : team.shorts;
  const skin = PAL.skin[(p.slot + (p.team === 'red' ? 2 : 0)) % PAL.skin.length];
  const hair = PAL.hair[(p.slot * 2 + (p.team === 'red' ? 1 : 0)) % PAL.hair.length];
  const speed = Math.hypot(p.vx, p.vy);
  const moving = Math.min(1, speed / 85);
  const stride = Math.sin(t * 12 + p.bob) * 2.4 * moving;
  const bob = Math.abs(Math.sin(t * 12 + p.bob)) * 1.2 * moving;

  g.save();
  g.translate(p.x, p.y);

  // shadow
  g.fillStyle = 'rgba(16,28,16,0.30)';
  g.beginPath();
  g.ellipse(1.5, 9, 15.5, 6.6, 0, 0, TAU);
  g.fill();

  if (isControlled) {
    g.strokeStyle = 'rgba(255,255,255,0.94)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.ellipse(0, 4, 21, 15.5, 0, 0, TAU);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 4; i += 1) {
      const a = i * (TAU / 4) + t * 0.6;
      g.beginPath();
      g.arc(Math.cos(a) * 21, 4 + Math.sin(a) * 15.5, 1.7, 0, TAU);
      g.fill();
    }
  }

  g.translate(0, -bob);
  if (gk && p.dive > 0) g.rotate((p.vy >= 0 ? 1 : -1) * 0.55 * p.dive);

  // boots (stride)
  g.fillStyle = '#191b22';
  g.beginPath();
  g.ellipse(stride, 12.5, 4.2, 2.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(-stride, 12.5, 4.2, 2.5, 0, 0, TAU);
  g.fill();

  // striking boot, extended along the facing direction
  if (p.kickAnim > 0.03) {
    const k = Math.min(1, p.kickAnim / 0.2);
    g.save();
    g.translate(p.facing.x * (8 + 6 * k), 6 + p.facing.y * (4 + 3 * k));
    g.rotate(Math.atan2(p.facing.y, p.facing.x));
    g.fillStyle = '#191b22';
    rrect(g, -3, -2.6, 13, 5.2, 2.6);
    g.fill();
    g.restore();
  }

  // shorts
  g.fillStyle = shorts;
  rrect(g, -7, 4, 14, 9, 3);
  g.fill();

  // sleeves
  g.fillStyle = shade;
  g.beginPath();
  g.arc(-10, -1, 3.8, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(10, -1, 3.8, 0, TAU);
  g.fill();

  // torso
  const grad = g.createLinearGradient(-9, -9, 9, 9);
  grad.addColorStop(0, shirt);
  grad.addColorStop(1, shade);
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(0, 0, 10.4, 11.4, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(10,16,22,0.55)';
  g.lineWidth = 1.1;
  g.stroke();

  // collar
  g.fillStyle = 'rgba(244,238,218,0.75)';
  g.beginPath();
  g.ellipse(0, -6.6, 4, 2, 0, 0, TAU);
  g.fill();

  // number
  label(g, String(p.num), 0, 2.6, `bold 8.5px ${CFG.font}`, 'rgba(255,255,255,0.95)', 'center', 0, 'middle');

  // head
  g.fillStyle = skin;
  g.beginPath();
  g.arc(0, -8.6, 6.1, 0, TAU);
  g.fill();
  g.fillStyle = hair;
  g.beginPath();
  g.arc(0, -9.2, 6.1, Math.PI * 1.02, Math.PI * 1.98);
  g.fill();

  // direction chevron at the feet
  const fx = p.facing.x;
  const fy = p.facing.y;
  const ang = Math.atan2(fy, fx);
  g.save();
  g.translate(fx * 15, 11 + fy * 4);
  g.rotate(ang);
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.moveTo(4, 0);
  g.lineTo(-2, -3.4);
  g.lineTo(-2, 3.4);
  g.closePath();
  g.fill();
  g.restore();

  if (gk) {
    g.fillStyle = '#f6f0dc';
    if (p.dive > 0.15) {
      g.strokeStyle = skin;
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-7, -2);
      g.lineTo(-14, -11);
      g.moveTo(7, -2);
      g.lineTo(14, -11);
      g.stroke();
      g.beginPath();
      g.arc(-14.5, -11.5, 3.2, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(14.5, -11.5, 3.2, 0, TAU);
      g.fill();
    }
    g.beginPath();
    g.arc(-10, 2.5, 3, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(10, 2.5, 3, 0, TAU);
    g.fill();
  }

  if (p.celebrate) {
    // arms up
    g.strokeStyle = skin;
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-8, -2);
    g.lineTo(-12, -13);
    g.moveTo(8, -2);
    g.lineTo(12, -13);
    g.stroke();
  }

  if (isControlled) {
    const name = p.name.toUpperCase();
    g.font = `bold 9px ${CFG.font}`;
    const tw = g.measureText(name).width + 11;
    g.fillStyle = 'rgba(9,17,23,0.82)';
    rrect(g, -tw / 2, -36, tw, 14, 4);
    g.fill();
    g.strokeStyle = 'rgba(244,238,218,0.35)';
    g.lineWidth = 1;
    g.stroke();
    label(g, name, 0, -25.5, `bold 9px ${CFG.font}`, PAL.cream, 'center');
    g.fillStyle = 'rgba(244,238,218,0.5)';
    g.fillRect(-0.75, -22, 1.5, 2);
  }

  g.restore();
}

function drawBall(g, w) {
  const b = w.ball;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 250) {
    for (let i = 1; i <= 3; i += 1) {
      const k = i * 0.016;
      g.strokeStyle = `rgba(255,252,240,${0.26 - i * 0.06})`;
      g.lineWidth = 2.2 - i * 0.45;
      g.beginPath();
      g.moveTo(b.x - b.vx * k, b.y - b.vy * k);
      g.lineTo(b.x - b.vx * k * 1.8, b.y - b.vy * k * 1.8);
      g.stroke();
    }
  }
  g.fillStyle = 'rgba(14,28,14,0.30)';
  g.beginPath();
  g.ellipse(b.x + 2.5, b.y + 5.5, 7.4, 4, 0, 0, TAU);
  g.fill();

  g.save();
  g.translate(b.x, b.y);
  g.rotate(b.angle);
  const rg = g.createRadialGradient(-2.6, -3, 1, 0, 0, 8);
  rg.addColorStop(0, '#ffffff');
  rg.addColorStop(0.6, '#f4f0e2');
  rg.addColorStop(1, '#cec6b0');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, 7.6, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(45,50,55,0.5)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = 'rgba(30,34,40,0.85)';
  g.beginPath();
  g.arc(0, 0, 1.9, 0, TAU);
  g.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = b.spin + (i * TAU) / 5;
    g.beginPath();
    g.arc(Math.cos(a) * 4.4, Math.sin(a) * 4.4, 1.5, 0, TAU);
    g.fill();
  }
  g.restore();
}

// ------------------------------------------------------------------ scoreboard

function drawTeamHeader(g, team, x, right) {
  const t = TEAMS[team];
  const sw = 7;
  const sx = right ? x - sw : x;
  g.fillStyle = t.color;
  rrect(g, sx, 17, sw, 32, 3);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.2)';
  g.fillRect(sx + 1, 18, 2, 30);
  if (right) {
    label(g, t.name, x - sw - 12, 38, `bold 18px ${CFG.font}`, PAL.cream, 'right', 1.6);
    label(g, t.tag, x - sw - 12, 53, `bold 9px ${CFG.font}`, 'rgba(217,180,90,0.8)', 'right', 2.4);
  } else {
    label(g, t.name, x + sw + 12, 38, `bold 18px ${CFG.font}`, PAL.cream, 'left', 1.6);
    label(g, t.tag, x + sw + 12, 53, `bold 9px ${CFG.font}`, 'rgba(217,180,90,0.8)', 'left', 2.4);
  }
}

function drawHud(g, w) {
  g.fillStyle = PAL.hud;
  g.fillRect(0, 0, CFG.width, CFG.hudHeight);
  for (let x = 0; x < CFG.width; x += 10) {
    g.fillStyle = x % 20 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.05)';
    g.fillRect(x, 0, 10, CFG.hudHeight);
  }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, 0, CFG.width, 3);
  g.fillStyle = 'rgba(217,180,90,0.5)';
  g.fillRect(0, CFG.hudHeight - 1, CFG.width, 1);

  drawTeamHeader(g, 'blue', 32, false);
  drawTeamHeader(g, 'red', 1248, true);

  // centre panel
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.5)';
  g.shadowBlur = 14;
  g.shadowOffsetY = 3;
  g.fillStyle = '#1a2836';
  rrect(g, 538, 6, 204, 56, 10);
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(217,180,90,0.35)';
  g.lineWidth = 1;
  rrect(g, 538, 6, 204, 56, 10);
  g.stroke();

  bigLabel(
    g,
    `${w.score.blue} – ${w.score.red}`,
    CFG.width / 2,
    36,
    `bold 32px ${CFG.font}`,
    PAL.cream,
    'rgba(0,0,0,0.55)',
    2,
  );
  label(g, clockText(w.time), CFG.width / 2, 54, `bold 13px ${CFG.mono}`, PAL.gold, 'center', 1.8);
}

// ------------------------------------------------------------------ overlays

function drawTitle(g, w, t) {
  // top scrim
  const top = g.createLinearGradient(0, CFG.hudHeight, 0, 306);
  top.addColorStop(0, 'rgba(6,11,16,0.94)');
  top.addColorStop(0.5, 'rgba(6,11,16,0.72)');
  top.addColorStop(1, 'rgba(6,11,16,0)');
  g.fillStyle = top;
  g.fillRect(0, CFG.hudHeight, CFG.width, 306 - CFG.hudHeight);

  label(g, 'SUNDAY LEAGUE  ·  PIER ROAD  ·  FIVE-A-SIDE', CFG.width / 2, 98, `bold 10px ${CFG.font}`, 'rgba(217,180,90,0.9)', 'center', 4);
  bigLabel(g, 'HARBOUR LIGHTS DERBY', CFG.width / 2, 170, `900 52px ${CFG.font}`, PAL.cream, 'rgba(0,0,0,0.6)', 4);

  // painted underline
  g.strokeStyle = 'rgba(217,180,90,0.8)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(432, 190);
  g.lineTo(636, 188);
  g.lineTo(848, 191);
  g.stroke();
  g.strokeStyle = 'rgba(217,180,90,0.25)';
  g.beginPath();
  g.moveTo(470, 196);
  g.lineTo(810, 195);
  g.stroke();

  // teams
  label(g, 'HARBOUR LIGHTS', 470, 232, `bold 16px ${CFG.font}`, TEAMS.blue.light, 'right', 2);
  label(g, 'v', 640, 232, `italic 16px ${CFG.font}`, 'rgba(244,238,218,0.7)', 'center', 0);
  label(g, 'MARKET ROVERS', 810, 232, `bold 16px ${CFG.font}`, TEAMS.red.light, 'left', 2);
  g.fillStyle = TEAMS.blue.color;
  g.fillRect(392, 239, 78, 3);
  g.fillStyle = TEAMS.red.color;
  g.fillRect(810, 239, 78, 3);

  // bottom scrim
  const bot = g.createLinearGradient(0, 500, 0, CFG.height);
  bot.addColorStop(0, 'rgba(6,11,16,0)');
  bot.addColorStop(0.42, 'rgba(6,11,16,0.72)');
  bot.addColorStop(1, 'rgba(6,11,16,0.96)');
  g.fillStyle = bot;
  g.fillRect(0, 500, CFG.width, CFG.height - 500);

  const pulse = 0.7 + 0.3 * Math.sin(t * 3.4);
  g.save();
  g.globalAlpha = pulse;
  label(g, 'CLICK OR PRESS ENTER TO KICK OFF', CFG.width / 2, 578, `bold 21px ${CFG.font}`, PAL.cream, 'center', 2.4);
  g.restore();

  g.fillStyle = 'rgba(217,180,90,0.35)';
  g.fillRect(438, 596, 404, 1);

  label(g, 'WASD / ARROWS   MOVE', 400, 622, `12px ${CFG.font}`, 'rgba(244,238,218,0.85)', 'center', 0.8);
  label(g, 'SPACE   SHOOT · PASS', 640, 622, `12px ${CFG.font}`, 'rgba(244,238,218,0.85)', 'center', 0.8);
  label(g, 'MOUSE   AIM · CLICK', 884, 622, `12px ${CFG.font}`, 'rgba(244,238,218,0.85)', 'center', 0.8);

  label(g, '2 MINUTES  ·  FIRST TO THE FINAL WHISTLE  ·  P / ESC PAUSE', CFG.width / 2, 650, `10px ${CFG.font}`, 'rgba(217,180,90,0.7)', 'center', 2.2);
}

function drawGoal(g, w, t) {
  if (w.flash > 0) {
    g.fillStyle = `rgba(255,250,232,${Math.min(0.5, w.flash * 0.45)})`;
    g.fillRect(0, 0, CFG.width, CFG.height);
  }
  const team = TEAMS[w.goalTeam || 'blue'];
  const alpha = Math.min(1, w.celebration * 3.2);
  g.save();
  g.globalAlpha = alpha;

  g.fillStyle = 'rgba(7,13,18,0.86)';
  g.fillRect(0, 286, CFG.width, 152);
  g.fillStyle = 'rgba(217,180,90,0.55)';
  g.fillRect(0, 286, CFG.width, 1.5);
  g.fillRect(0, 436, CFG.width, 1.5);

  g.save();
  g.font = `900 104px ${CFG.font}`;
  g.textAlign = 'center';
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.fillText('GOAL!', CFG.width / 2, 396);
  g.lineWidth = 9;
  g.strokeStyle = team.dark;
  g.strokeText('GOAL!', CFG.width / 2, 391);
  g.fillStyle = PAL.cream;
  g.fillText('GOAL!', CFG.width / 2, 391);
  g.restore();

  const line = w.goalScorer
    ? `${w.goalScorer.toUpperCase()}  ·  ${team.name}`
    : `${team.name}  ·  ${clockText(w.time)}`;
  label(g, line, CFG.width / 2, 424, `bold 14px ${CFG.font}`, PAL.gold, 'center', 3);
  g.restore();
}

function drawPause(g) {
  g.fillStyle = 'rgba(6,11,16,0.62)';
  g.fillRect(0, 0, CFG.width, CFG.height);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = 30;
  g.fillStyle = '#16222e';
  rrect(g, 448, 286, 384, 152, 12);
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(217,180,90,0.45)';
  g.lineWidth = 1.5;
  rrect(g, 448, 286, 384, 152, 12);
  g.stroke();
  bigLabel(g, 'PAUSED', CFG.width / 2, 348, `900 40px ${CFG.font}`, PAL.cream, 'rgba(0,0,0,0.5)', 3);
  label(g, 'P / ESC  TO RESUME', CFG.width / 2, 386, `bold 12px ${CFG.font}`, PAL.gold, 'center', 3);
  label(g, 'CLICK TO RESUME', CFG.width / 2, 408, `11px ${CFG.font}`, 'rgba(244,238,218,0.6)', 'center', 2);
}

function makeConfetti(seed) {
  const rnd = makeRng(seed + 909);
  const pieces = [];
  const colors = ['#f4eeda', '#d9b45a', '#2c6bdc', '#9dc6ff', '#d8452f', '#ffb0a0', '#57c6a4'];
  for (let i = 0; i < 190; i += 1) {
    pieces.push({
      x: rnd.range(0, CFG.width),
      y: rnd.range(-40, CFG.height),
      vy: rnd.range(38, 96),
      vx: rnd.range(-24, 24),
      size: rnd.range(3, 7),
      color: colors[rnd.int(0, colors.length - 1)],
      ph: rnd.range(0, TAU),
      spin: rnd.range(-3, 3),
      round: rnd.chance(0.35),
    });
  }
  return pieces;
}

function drawConfetti(g, pieces, t) {
  for (const p of pieces) {
    const y = ((p.y + t * p.vy) % (CFG.height + 80)) - 40;
    const x = p.x + Math.sin(t * 1.6 + p.ph) * 16 + p.vx * t * 0.4;
    g.save();
    g.translate(x, y);
    g.rotate(p.ph + t * p.spin);
    g.fillStyle = p.color;
    g.globalAlpha = 0.9;
    if (p.round) {
      g.beginPath();
      g.arc(0, 0, p.size * 0.5, 0, TAU);
      g.fill();
    } else {
      g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    }
    g.restore();
  }
}

function winnerLine(w) {
  if (w.score.blue === w.score.red) return 'Honours even at the harbour';
  return w.score.blue > w.score.red ? 'Harbour Lights win the derby!' : 'Market Rovers win the derby!';
}

function drawFulltime(g, w, t, confetti) {
  g.fillStyle = 'rgba(6,11,16,0.6)';
  g.fillRect(0, CFG.hudHeight, CFG.width, CFG.height - CFG.hudHeight);
  drawConfetti(g, confetti, t);

  const x = 324;
  const y = 164;
  const wd = 632;
  const ht = 392;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.65)';
  g.shadowBlur = 46;
  g.shadowOffsetY = 16;
  g.fillStyle = '#f2ead4';
  rrect(g, x, y, wd, ht, 14);
  g.fill();
  g.restore();

  // torn-paper edge shadow
  g.strokeStyle = 'rgba(110,92,54,0.35)';
  g.lineWidth = 1.5;
  rrect(g, x, y, wd, ht, 14);
  g.stroke();

  // colour header split
  g.save();
  rrect(g, x, y, wd, ht, 14);
  g.clip();
  g.fillStyle = TEAMS.blue.color;
  g.fillRect(x, y, wd / 2, 9);
  g.fillStyle = TEAMS.red.color;
  g.fillRect(x + wd / 2, y, wd / 2, 9);
  g.fillStyle = 'rgba(110,92,54,0.12)';
  g.fillRect(x, y + 9, wd, 1);
  g.restore();

  label(g, 'FULL TIME', CFG.width / 2, y + 44, `bold 12px ${CFG.font}`, '#8e7434', 'center', 5);
  label(g, 'HARBOUR LIGHTS', CFG.width / 2 - 128, y + 86, `bold 12px ${CFG.font}`, '#2358bb', 'center', 2.4);
  label(g, 'MARKET ROVERS', CFG.width / 2 + 128, y + 86, `bold 12px ${CFG.font}`, '#b4392a', 'center', 2.4);

  bigLabel(g, `${w.score.blue} – ${w.score.red}`, CFG.width / 2, y + 164, `900 78px ${CFG.font}`, '#131c24', 'rgba(19,28,36,0.16)', 4);

  g.fillStyle = 'rgba(110,92,54,0.3)';
  g.fillRect(x + 150, y + 186, wd - 300, 1);

  bigLabel(g, winnerLine(w), CFG.width / 2, y + 236, `bold 25px ${CFG.font}`, '#1b2833', 'rgba(27,40,51,0.12)', 2);
  label(g, 'A Sunday-league classic on the harbour pitch.', CFG.width / 2, y + 264, `italic 14px ${CFG.font}`, 'rgba(32,46,58,0.7)', 'center');

  // prompt chip
  g.fillStyle = '#1b2833';
  rrect(g, CFG.width / 2 - 176, y + 300, 352, 38, 19);
  g.fill();
  label(g, 'PRESS ENTER OR CLICK TO PLAY AGAIN', CFG.width / 2, y + 325, `bold 11px ${CFG.font}`, '#f2ead4', 'center', 2.2);

  label(g, 'FINAL SCORE  ·  PIER ROAD', CFG.width / 2, y + 366, `10px ${CFG.font}`, 'rgba(110,92,54,0.75)', 'center', 3);
}

// ------------------------------------------------------------------ renderer

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const field = bakeField(seed);
  const crowd = [makeCrowd(seed, 'top'), makeCrowd(seed, 'bottom')];
  const confetti = makeConfetti(seed);

  function draw(w, ui) {
    const t = ui.time || 0;
    const paused = !!ui.paused;
    ctx.clearRect(0, 0, CFG.width, CFG.height);

    // backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, CFG.height);
    bg.addColorStop(0, '#070d12');
    bg.addColorStop(1, '#0b141c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CFG.width, CFG.height);

    ctx.drawImage(field, 0, 0);
    drawStand(ctx, crowd[0], 'top', t, w.celebration);
    drawStand(ctx, crowd[1], 'bottom', t, w.celebration);

    // aim indicator
    const ctrl = w.control >= 0 ? w.players[w.control] : null;
    const aim = ui.pointer;
    if (aim && aim.inside && w.phase === 'playing' && !paused && ctrl) {
      ctx.save();
      ctx.setLineDash([7, 8]);
      ctx.lineDashOffset = -t * 24;
      ctx.strokeStyle = 'rgba(244,238,218,0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ctrl.x, ctrl.y);
      ctx.lineTo(aim.x, aim.y);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(217,180,90,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, 9, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(aim.x - 14, aim.y);
      ctx.lineTo(aim.x - 5, aim.y);
      ctx.moveTo(aim.x + 5, aim.y);
      ctx.lineTo(aim.x + 14, aim.y);
      ctx.moveTo(aim.x, aim.y - 14);
      ctx.lineTo(aim.x, aim.y - 5);
      ctx.moveTo(aim.x, aim.y + 5);
      ctx.lineTo(aim.x, aim.y + 14);
      ctx.stroke();
    }

    drawBall(ctx, w);

    const order = w.players.slice().sort((a, b) => a.y - b.y);
    for (const p of order) {
      drawPlayer(ctx, w, p, ctrl === p, t);
    }

    // restart tag
    if (w.restart) {
      const kind = w.restart.kind === 'throw' ? 'THROW-IN' : 'GOAL KICK';
      const bx = w.restart.x;
      const by = w.restart.y;
      ctx.font = `bold 10px ${CFG.font}`;
      const tw = ctx.measureText(kind).width + 14;
      const ty = w.restart.y < PITCH.top + 10 ? by + 34 : by - 26;
      ctx.fillStyle = 'rgba(9,17,23,0.8)';
      rrect(ctx, bx - tw / 2, ty - 9, tw, 17, 5);
      ctx.fill();
      label(ctx, kind, bx, ty + 3, `bold 10px ${CFG.font}`, PAL.gold, 'center', 1.6);
    }

    // vignette
    const vig = ctx.createRadialGradient(CFG.width / 2, CFG.height / 2, 300, CFG.width / 2, CFG.height / 2, 780);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,6,10,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, CFG.width, CFG.height);

    drawHud(ctx, w);

    if (w.phase === 'title') drawTitle(ctx, w, t);
    if (w.phase === 'goal') drawGoal(ctx, w, t);
    if (w.phase === 'fulltime') drawFulltime(ctx, w, t, confetti);
    if (paused && w.phase !== 'title') drawPause(ctx);
  }

  return { draw };
}
