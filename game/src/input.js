// Keyboard + mouse, both first class. Keys move the player nearest the ball; the pointer aims.
// Edges (kick / start / pause / click) are collected and handed to the game once per frame.

import { CFG } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pointer = { x: CFG.width * 0.5, y: CFG.height * 0.5, inside: false };
    this.pending = { kick: false, start: false, pause: false, click: false };
    this.bind();
  }

  toLogical(event) {
    const r = this.canvas.getBoundingClientRect();
    const w = r.width || CFG.width;
    const h = r.height || CFG.height;
    return {
      x: ((event.clientX - r.left) / w) * CFG.width,
      y: ((event.clientY - r.top) / h) * CFG.height,
    };
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      const k = (event.key || '').toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'spacebar'].includes(k)) {
        event.preventDefault();
      }
      if (event.repeat) {
        this.keys.add(k);
        return;
      }
      this.keys.add(k);
      if (k === ' ' || k === 'spacebar') this.pending.kick = true;
      if (k === 'enter') this.pending.start = true;
      if (k === 'p' || k === 'escape') this.pending.pause = true;
    });

    window.addEventListener('keyup', (event) => {
      this.keys.delete((event.key || '').toLowerCase());
    });

    window.addEventListener('blur', () => this.keys.clear());

    this.canvas.addEventListener('pointermove', (event) => {
      const p = this.toLogical(event);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.inside = true;
    });

    this.canvas.addEventListener('pointerdown', (event) => {
      const p = this.toLogical(event);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.inside = true;
      if (event.button === 0) {
        this.pending.click = true;
        this.pending.kick = true;
      }
      event.preventDefault();
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
    });

    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  axis() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    return { x, y };
  }

  /** One frame's worth of intent; edges are cleared as they are handed over. */
  take() {
    const out = {
      axis: this.axis(),
      aim: { x: this.pointer.x, y: this.pointer.y },
      pointerInside: this.pointer.inside,
      kick: this.pending.kick,
      start: this.pending.start,
      pause: this.pending.pause,
      click: this.pending.click,
    };
    this.pending.kick = false;
    this.pending.start = false;
    this.pending.pause = false;
    this.pending.click = false;
    return out;
  }
}
