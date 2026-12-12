// An ambient show: a dust devil wandering across dry ground 250 to 600 m out. A thin column of
// pale dust, wider at the top, leaning and wobbling, its dust swirling round it in rings; a skirt
// of dust at its foot and specks of debris circling. It rises out of the ground, wanders with the
// wind (the train's way, a little, so it stays in view the longer), and dies away from the foot
// up, in twenty to thirty seconds. Set in the land. opt.style: 'sand' (dunes, mesa), 'salt' (a
// white one, on the salt flat), 'snow' (a snow devil: winter, the Himalaya). On a kick it draws
// in tighter and brightens a little; with the melody it swells.
export const name = 'dustdevil';

const COLS = {
  sand: { dust: [0.78, 0.62, 0.42], dark: [0.55, 0.4, 0.25], speck: [0.25, 0.18, 0.1] },
  salt: { dust: [0.8, 0.8, 0.77], dark: [0.62, 0.62, 0.6], speck: [0.35, 0.33, 0.3] },
  snow: { dust: [0.8, 0.82, 0.85], dark: [0.62, 0.66, 0.72], speck: [0.4, 0.42, 0.45] },
};
const LEVELS = 22, RING = 7, SKIRT = 16, SPECKS = 18;

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, set, hide, block, blockShow, touched, smooth01 } = T;
  const C = COLS[opt.style] || (ctx.biome.name === 'saltflat' ? COLS.salt : ctx.biome.name === 'winter' || ctx.biome.name === 'himalaya' ? COLS.snow : COLS.sand);
  // It drifts the train's way with the wind, and is set far enough out that the land does not
  // carry it across the window before it has died: it rises near the right edge (anywhere, with
  // the train standing) and dies before the left.
  const wind = 5 + 4 * rng(), rel = Math.max(0, ctx.pace - wind);
  let DUR = 20 + 10 * rng();
  const d = opt.d || Math.min(650, Math.max(250 + 350 * rng(), (rel * DUR) / (1.7 * ctx.tanHalfH))), from = S.travelled, W = ctx.tanHalfH * d;
  DUR = Math.max(12, Math.min(DUR, (1.7 * W) / Math.max(1, rel)));
  const x0 = ctx.pace > 5 ? W * 0.85 : W * (rng() - 0.5) * 0.8;
  const H = Math.min(0.32 * d, 90 + 70 * rng()) * (0.8 + 0.4 * Math.min(1, strength));   // its full height, m (larger than life at the far end)
  const R0 = 0.022 * H + 0.0035 * d, R1 = 0.11 * H;                                       // its radius at the foot and the top
  const spin = (rng() < 0.5 ? 1 : -1) * (1.6 + 0.8 * rng());                               // radians a second at the foot
  const ph = rng() * 6.283, lean = (rng() - 0.3) * 0.35, px = d * 0.0021;
  const specks = Array.from({ length: SPECKS }, () => ({ h: 0.03 + 0.4 * rng() * rng(), r: 1.2 + 0.9 * rng(), a: rng() * 6.283, w: 0.7 + 0.8 * rng(), s: 0.6 + 0.8 * rng() }));
  const skirt = Array.from({ length: SKIRT }, () => ({ a: rng() * 6.283, r: 0.5 + rng(), h: rng(), s: 0.7 + 0.6 * rng(), w: 0.3 + 0.5 * rng() }));
  const jit = Array.from({ length: LEVELS * RING }, () => rng());
  const B = block(LEVELS * (RING + 1) + SKIRT + SPECKS);
  return blockShow(B, (t, moved) => {
    B.mesh.position.x = -moved;
    // its life: rising out of the ground over five seconds, full, then dying from the foot up
    const grow = smooth01(t / 5), die = smooth01((t - (DUR - 6)) / 6), alive = 1 - die;
    const cx = x0 + wind * t + 0.03 * d * Math.sin(0.23 * t + ph), g = ctx.terrain.height(from + cx, d);
    const kick = S.beatBig, swell = 1 + 0.25 * Math.max(0, S.mid);
    const tight = (1 - 0.12 * kick) * swell, bright = 1 + 0.12 * kick;
    const lean1 = lean + 0.12 * Math.sin(0.31 * t + ph), top = H * (0.25 + 0.75 * grow);
    let i = 0;
    // the column: at each level a soft core and a ring of puffs going round it, the axis bending
    // in a slow S as the wind takes the top one way and the foot another
    for (let l = 0; l < LEVELS; l++) {
      const f = (l + 0.5) / LEVELS, h = f * top;
      const gone = smooth01((die * 1.25 - f * 0.5) * 3);                                  // (the foot goes first)
      const a = (0.55 + 0.45 * Math.sin(f * 3.1)) * (0.75 + 0.25 * Math.sin(f * 15 - 3 * t + ph)) * (1 - gone) * Math.min(1, t / 1.5) * (1 - f * 0.45);
      if (a < 0.01) { for (let k = 0; k <= RING; k++) hide(B.packed, i++); continue; }
      const ax = cx + lean1 * h + 0.04 * H * Math.sin(2.2 * f + 0.9 * t + ph) * f + 0.015 * H * Math.sin(5 * f - 2.3 * t);
      const R = (R0 + (R1 - R0) * Math.pow(f, 1.4)) * tight * (1 + 0.4 * die * f);
      const y = g + h;
      const sh = 0.82 + 0.18 * f;                                                           // the lit side of the dust is paler higher up
      const c = [Math.min(0.8, C.dust[0] * sh * bright), Math.min(0.8, C.dust[1] * sh * bright), Math.min(0.8, C.dust[2] * sh * bright)];
      set(B.packed, i++, ax, y, -d, Math.max(R * 0.6, px), Math.max(top / LEVELS * 0.9, px), R * 0.5, c[0], c[1], c[2], 0.2 * a);
      for (let k = 0; k < RING; k++) {
        const j = jit[l * RING + k], ang = k * (6.283 / RING) + spin * t * (1.2 - 0.5 * f) + j * 1.2 + l * 0.7;
        const rr = R * (0.85 + 0.3 * j), front = Math.sin(ang);                             // (front: towards the eye)
        const cc = front > 0 ? c : C.dark;
        // (each puff a streak drawn out along its way round, tilted up the helix; some faint, so the column is wispy)
        const pw = Math.max(px, R * 0.45), ph2 = Math.max(px, top / LEVELS * (0.25 + 0.3 * j));
        set(B.packed, i++, ax + rr * Math.cos(ang), y + (j - 0.5) * top / LEVELS, -d + rr * front, pw * (1 + 1.2 * Math.abs(front)), ph2, pw, cc[0], cc[1], cc[2], a * (0.3 + 0.35 * j) * (0.7 + 0.3 * front), 0.3 * Math.cos(ang) * Math.sign(spin));
      }
    }
    // the skirt of dust thrown up round its foot, rolling outward and settling
    for (const o of skirt) {
      const a = (o.a + spin * 0.6 * t) % 6.283, r = R0 * (2 + 3 * o.r) * (0.8 + 0.2 * Math.sin(o.w * t + o.a)) * swell, rise = 0.03 * H * (0.3 + o.h);
      const al = 0.28 * grow * (1 - smooth01((die - 0.6) * 2.5)) * (0.7 + 0.3 * Math.sin(a));
      if (al < 0.01) { hide(B.packed, i++); continue; }
      set(B.packed, i++, cx + r * Math.cos(a), g + rise, -d + r * Math.sin(a), Math.max(px, R0 * 1.6 * o.s), Math.max(px, 0.03 * H * o.s), R0 * o.s, C.dust[0] * 0.92, C.dust[1] * 0.92, C.dust[2] * 0.92, al);
    }
    // the debris: specks circling in the lower half, flung out a little wider on the kick
    for (const o of specks) {
      const h = o.h * top, f = h / H, a = o.a + spin * o.w * t * 1.3;
      const ax = cx + lean1 * h + 0.04 * H * Math.sin(2.2 * f + 0.9 * t + ph) * f;
      const r = (R0 + (R1 - R0) * Math.pow(f, 1.4)) * o.r * (1 + 0.2 * kick);
      const al = alive * grow * Math.min(1, t / 2);
      if (al < 0.02) { hide(B.packed, i++); continue; }
      set(B.packed, i++, ax + r * Math.cos(a), g + h + 0.02 * H * Math.sin(3 * a), -d + r * Math.sin(a), px * 0.6 * o.s, px * 0.6 * o.s, px, C.speck[0], C.speck[1], C.speck[2], 0.7 * al);
    }
    touched(B.mesh, B.packed);
    return t < DUR;
  });
}
