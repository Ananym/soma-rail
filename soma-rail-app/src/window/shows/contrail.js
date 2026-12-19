// A jet high over the country drawing a contrail across the sky: a tiny bright glint, and behind it
// a white line that is crisp where it is new and widens, sags, breaks into puffs and fades with age.
// When the light is low the trail is lit pink and gold. In the eye's frame (far too high to slide)
// and made of lights, so it keeps its colour against the tinted land; the glint twinkles a little
// with the hats, and that is all it does for the music.
export const name = 'contrail';
export function make(T, rng, ctx, strength, opt = {}) {
  const { S, sky, set, hide, block, blockShow, touched, smooth01, fract, CAMERA_HEIGHT, SHARP } = T;
  const D = 2200 + 700 * rng(), px = D * 0.0021, dir = rng() < 0.5 ? 1 : -1;
  const DUR = 30 + 15 * rng(), CROSS = DUR - 7;                 // the jet is out of the window 7 s before the end
  const W = ctx.tanHalfH * D * 1.12, top = ctx.tanHalfV * (1 + (ctx.shift || 0)) * D;
  const y0 = CAMERA_HEIGHT + top * (0.8 + 0.1 * rng()), slope = (rng() - 0.5) * 0.07;   // at the very top of the window (lower, it was taken for a plane about to land), a gentle slant
  const v = (2 * W) / CROSS;                                     // m/s across the window
  const wind = (rng() - 0.5) * 6, sag = 0.6 + 0.6 * rng();       // how the old trail drifts and sinks, m/s
  const seedv = rng() * 100;
  const len = Math.hypot(1, slope), ux = dir / len, uy = (slope * dir) / len, nx = -uy, ny = ux;   // along the path, and across it
  const jet = (s) => [dir * (-W + v * s), y0 + slope * v * s];  // where the jet was s seconds in
  // The trail is a piece of air left behind at every DS seconds of the jet's flight: two splats
  // each (the two engines' lines, which run together after a few seconds), kept in a ring.
  const AGE = 20, DS = 0.22, NS = Math.ceil(AGE / DS) + 2;
  const B = block(NS * 2 + 2);
  const hash = (k, m) => fract(Math.sin(k * 12.9898 + m * 78.233 + seedv) * 43758.5453);
  return blockShow(B, (t) => {
    const lt = sky.lightTint, lum = 0.3 * lt.r + 0.59 * lt.g + 0.11 * lt.b;
    const warm = smooth01((lt.r - lt.b) / 0.22) * smooth01((lum - 0.3) / 0.15);   // low sun: pink and gold
    const dark = 1 - smooth01((lum - 0.3) / 0.2);                // by night only a faint grey trace, if it is run at all
    const env = smooth01(t / 1.5) * smooth01((DUR - t) / 5);
    const k1 = Math.floor(Math.min(t, CROSS) / DS), k0 = Math.max(0, Math.ceil((t - AGE) / DS));
    for (let slot = 0; slot < NS; slot++) {
      // the element in this slot: the newest k with k % NS == slot
      const k = k1 - ((((k1 - slot) % NS) + NS) % NS);
      const i = slot * 2;
      const s = k * DS, tau = t - s;
      if (k < k0 || k < 0 || tau < 0.15) { hide(B.packed, i); hide(B.packed, i + 1); continue; }
      const [jx, jy] = jet(s);
      const young = smooth01(tau / 3.5), old = smooth01((tau - 5) / 8);
      const w = px * 0.4 + 0.55 * tau;                             // its half-width grows as it spreads
      const h1 = hash(k, 1), h2 = hash(k, 2), h3 = hash(k, 3);
      // breaking up: lumps of different strength, and gaps between them as it ages
      // (a smooth noise along the trail, a puff every five or six elements, so the lumps are bigger than the steps)
      const q = k / 5.5, q0 = Math.floor(q), vn = hash(q0, 4) + (hash(q0 + 1, 4) - hash(q0, 4)) * smooth01(q - q0);
      const lump = 1 - old * (1 - Math.max(0, Math.min(1.25, 1.9 * vn - 0.35 + 0.3 * h1)));
      let a = env * Math.min(1, (tau - 0.15) / 0.35) * Math.exp(-tau / 13) * lump * 0.95;
      a *= 1 - 0.75 * dark;
      const cx = jx + wind * tau + nx * (h2 - 0.5) * 6 * old * tau * 0.3, cy = jy - sag * tau + ny * (h2 - 0.5) * 6 * old * tau * 0.3;
      // colour: white by day; at dusk gold where new, rose where old
      const c = dark > 0.5 ? [0.55, 0.57, 0.62] : [1.0, 1.0 - 0.12 * warm - 0.22 * warm * young, 0.99 - 0.42 * warm + 0.08 * warm * young];
      const along = DS * v * (0.75 + 0.35 * old * h3), ang = Math.atan2(uy, ux);
      for (const side of [-1, 1]) {
        const off = side * px * 1.1 * (1 - young);               // the two lines, merging
        set(B.packed, i + (side > 0), cx + nx * off, cy + ny * off, -D, along * (1 - 0.35 * old) + w * old * 0.6, w * (1 - 0.35 * (1 - young)), w,
          c[0], c[1], c[2], a * (0.75 + 0.25 * young), ang + old * (h3 - 0.5) * 0.3, SHARP);
      }
    }
    // the jet: a glint of sun on it, and a faint halo that brightens on the hats
    const j = 2 * NS;
    if (t < CROSS + 0.5) {
      const [jx, jy] = jet(Math.min(t, CROSS + 0.5)), tw = S.beatSmall || 0;
      const g = dark > 0.5 ? [1.0, 0.2, 0.15] : [1.0, 1.0 - 0.15 * warm, 0.95 - 0.35 * warm];   // (by night: only its beacon)
      set(B.packed, j, jx, jy, -D + 5, px * (1.5 + 0.3 * tw), px * (0.8 + 0.2 * tw), px, g[0], g[1], g[2], env * (0.85 + 0.15 * tw), Math.atan2(uy, ux), SHARP);
      set(B.packed, j + 1, jx, jy, -D + 6, px * (2.4 + 1.6 * tw), px * (2.4 + 1.6 * tw), px, g[0], g[1], g[2], env * (0.1 + 0.3 * tw), 0, SHARP);
    } else { hide(B.packed, j); hide(B.packed, j + 1); }
    touched(B.mesh, B.packed);
    return t < DUR;
  });
}
