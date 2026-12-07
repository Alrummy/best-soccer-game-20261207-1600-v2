// Small seeded RNG (mulberry32). Every scattered detail in the artwork and every AI wobble
// draws from one of these, so a given ?seed= paints the same pitch and stages the same scene.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const r = mulberry32(seed);
  return {
    raw: r,
    next: r,
    range(a, b) {
      return a + (b - a) * r();
    },
    int(a, b) {
      return Math.floor(a + (b - a + 1) * r());
    },
    pick(list) {
      return list[Math.floor(r() * list.length)];
    },
    chance(p) {
      return r() < p;
    },
    sign() {
      return r() < 0.5 ? -1 : 1;
    },
  };
}

export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
