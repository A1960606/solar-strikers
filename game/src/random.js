// A tiny deterministic PRNG. Shots pass ?seed=N so every render of a shot
// state has the same crowd, bounces and AI choices.

export class RNG {
  constructor(seed = 1) {
    const n = Number(seed);
    this.state = (Number.isFinite(n) ? Math.floor(n) : 1) >>> 0;
    if (this.state === 0) this.state = 0x9e3779b9;
  }

  next() {
    // mulberry32
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + (max - min) * this.next();
  }

  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  chance(p) {
    return this.next() < p;
  }
}

export function seedFromQuery(search) {
  const params = new URLSearchParams(search);
  const raw = params.get('seed');
  const n = raw === null ? 1 : Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.abs(n) : 1;
}