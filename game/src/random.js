// A small seeded random generator, so a world built from one seed always
// comes out the same. The game never calls Math.random for gameplay: every
// spawn, gust of weather and particle uses the world's own generator, which
// is what makes the screenshot scenes reproducible.

/** mulberry32: a tiny deterministic generator from a 32-bit seed. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [min, max] from the generator. */
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** A float in [min, max) from the generator. */
export function floatBetween(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one item from an array with the generator. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
