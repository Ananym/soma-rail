// Whales breaching out at sea, 400 to 1300 m off. First a blow, ON a beat: a back breaks the
// water and a plume of vapour goes up, the warning. A few beats later, ON a beat, a humpback bursts
// out of the sea two-thirds of its length (dark back, pale pleated throat and belly, the long pale
// flippers flung out), hangs, twists over and falls back into a great white splash that spreads,
// hangs as mist and settles into a raft of foam. On a later beat a second animal breaches, or the
// first slaps its tail down. The spray glitters with the hats and the mist puffs on the kick. The
// whale is drawn five to twelve times life size (so it reads at the distance), from small firm splats
// along its body. Set in the land: it slides past as the sea does.
// style 'dolphins': a pod running the train's way, each leaping in an arc once a beat.
// The sea comes from the biome (biome.seaAt(wx, terrain) -> { near, far, level } | null); with no
// open water in view the show ends at once.
export const name = 'breach';

const DARK = [0.09, 0.1, 0.12], BELLY = [0.74, 0.74, 0.72], FOAM = [0.8, 0.8, 0.8], MIST = [0.76, 0.78, 0.8];
const NS = 18, SPL = 80, FOAMN = 12, BLOWN = 9, STREAM = 10;

// Open water at about distance d ahead of the eye: -> { D, x (from where the eye is), level } or null.
function findSea(ctx, from, lead, ds, fr) {
  const sea = ctx.biome && ctx.biome.seaAt;
  if (!sea) return null;
  for (const d of ds) for (const f of fr) {
    const x = lead + ctx.tanHalfH * d * f;
    let ok = true, level = 0;
    for (const dx of [-50, 0, 50]) {
      const s = sea(from + x + dx, ctx.rawTerrain || ctx.terrain);
      if (!s || s.near > d - 40 || s.far < d + 40) { ok = false; break; }
      level = s.level;
    }
    if (ok) return { D: d, x, level };
  }
  return null;
}
const ended = () => ({ update: () => false, hideAll() {}, dispose() {}, splats: () => 0 });

export function make(T, rng, ctx, strength, opt = {}) {
  return opt.style === 'dolphins' ? makeDolphins(T, rng, ctx, strength, opt) : makeWhales(T, rng, ctx, strength, opt);
}

// the beat: times on whole beats of the director's clock (as the fireworks), or plain seconds
function beats(S) {
  const beatLen = S.bpm > 40 && S.chaseOn > 0.5 ? 60 / S.bpm : 0, chase0 = S.chase;
  const on = (t) => (beatLen ? (Math.ceil(chase0 + t / beatLen - 0.001) - chase0) * beatLen : t);   // the first beat at or after t
  let tw = 0, lastT = 0;
  const clock = (tPlain, pinned) => {
    if (pinned || !beatLen) tw = tPlain;
    else {
      const dt = Math.max(0, tPlain - lastT);
      tw += dt;
      if (S.chaseOn > 0.5) { let e = (S.chase - chase0) * beatLen - tw; e -= Math.round(e / beatLen) * beatLen; tw += e * Math.min(1, dt * 5); }
    }
    lastT = tPlain;
    return tw;
  };
  return { beatLen, on, clock };
}

function makeWhales(T, rng, ctx, strength, opt) {
  const { S, smooth01 } = T;
  const from = S.travelled, Bt = beats(S);
  const tB = Bt.on(0.6), tR = Bt.on(tB + 3.2), tR2 = Bt.on(tR + 6.4);
  const spot = findSea(ctx, from, ctx.pace * (tR + 1), [500, 440, 600, 720, 860, 1050, 1300], [0.15, 0.35, 0, 0.5, -0.15]);
  if (!spot) return ended();
  const { D, level } = spot, X = spot.x;
  const mag = Math.max(5, D / 105), Lw = 14 * mag, px = D * 0.0021;
  const dir = rng() < 0.5 ? -1 : 1;                             // which way it leans as it rises
  const second = opt.second || (rng() < 0.5 ? 'slap' : 'breach');
  const X2 = X + dir * (0.07 + 0.05 * rng()) * ctx.tanHalfH * D;
  const END = tR2 + 7;
  // the splash's drops: a crown thrown up and out, then falling; the foam they leave
  const drops = [];
  for (let k = 0; k < SPL; k++) {
    const a = rng() * 6.283, up = rng();
    drops.push({ vx: Math.cos(a) * (0.3 + 0.7 * rng()), vz: Math.sin(a) * (0.3 + 0.7 * rng()), vy: 0.55 + 0.6 * up * up, s: 0.5 + 0.8 * rng(), ph: rng() * 6.283 });
  }
  const foams = [];
  for (let k = 0; k < FOAMN; k++) foams.push({ a: rng() * 6.283, r: rng(), s: 0.6 + 0.6 * rng() });
  const blows = [];
  for (let k = 0; k < BLOWN; k++) blows.push({ h: (k + rng()) / BLOWN, w: rng() - 0.5 });
  // splats: two whales' bodies (two per station, four flippers' worth, a fluke pair), their streams,
  // two splashes and the blow
  const BODY = NS * 2 + 8 + 4;
  const total = 2 * BODY + 2 * STREAM + 2 * (SPL + FOAMN) + BLOWN + 6;
  const B = T.block(total);
  const set = (i, x, y, z, sx, sy, sz, c, a, rot = 0) => T.set(B.packed, i, x, y, z, sx, sy, sz, c[0], c[1], c[2], a, rot);
  const hideN = (i, n) => { for (let j = 0; j < n; j++) T.hide(B.packed, i + j); return i + n; };

  // A whale out of the water. x0: where its axis meets the sea; e: metres of it out along the axis;
  // phi: the axis's angle from the horizontal (toward lean); roll: 0 side on, pi/2 belly to the eye.
  function whale(i, x0, e, phi, roll, lean, k) {
    if (e <= 0.3) return hideN(i, BODY);
    const ax = lean * Math.cos(phi), ay = Math.sin(phi);         // along the body, head first
    const nx = lean * Math.sin(phi), ny = -Math.cos(phi);         // across it, toward the back (the far side from the belly when side on)
    const hx = x0 + ax * e, hy = level + ay * e, z = -D;
    const bw = Math.cos(roll), front = Math.sin(roll);           // how far round the belly has come
    for (let j = 0; j < NS; j++) {
      const s = (j + 0.5) / NS, l = s * Lw;
      const cx = hx - ax * l, cy = hy - ay * l;
      if (l > e + 0.2 * Lw * 0.1 || cy < level - 0.5) { i = hideN(i, 2); continue; }
      const r = Lw * (s < 0.12 ? 0.045 + 0.55 * s : 0.115 * Math.pow(Math.sin(Math.PI * Math.min(1, (s + 0.02) / 1.02)), 0.7) + 0.012);
      const sl = (Lw / NS) * 0.75, ang = Math.atan2(ay, ax);
      const out = Math.min(1, (e - l) / (0.6 * r + 0.1));       // just leaving the water: flattened into it
      set(i++, cx, cy, z, sl, Math.max(px, r * out), r, DARK, 1, ang);
      // the pale pleated throat and belly: a band on the belly side, slid toward the middle as it rolls
      if (s < 0.62) {
        const off = -r * 0.5 * bw, w = r * (0.34 + 0.3 * Math.abs(front)) * (1 - 0.6 * smooth01((s - 0.45) / 0.17));
        const pleat = j % 2 ? 0.86 : 1;                          // the grooves, every other station a shade darker
        set(i++, cx + nx * off, cy + ny * off, z + 0.3 * r * front, sl, Math.max(px * 0.8, w * out), r * 0.6, [BELLY[0] * pleat, BELLY[1] * pleat, BELLY[2] * pleat], 1, ang);
      } else i = hideN(i, 1);
    }
    // the flippers: a third of its length, flung out from a quarter of the way down, pale
    for (const side of [-1, 1]) {
      const l0 = 0.27 * Lw;
      if (l0 > e) { i = hideN(i, 4); continue; }
      const sx0 = hx - ax * l0, sy0 = hy - ay * l0;
      const spread = side * (0.9 + 0.35 * Math.sin(2.2 * k)) + 0.25 * front;   // swinging as it hangs
      const fa = Math.atan2(ay, ax) + Math.PI + spread * 0.9, fl = 0.32 * Lw;
      const near = side * Math.sign(-bw || 1) > 0 ? 1 : 0.78;
      for (let q = 0; q < 4; q++) {
        const f = (q + 0.5) / 4, fx = sx0 + Math.cos(fa) * fl * f, fy = sy0 + Math.sin(fa) * fl * f;
        if (fy < level) { T.hide(B.packed, i++); continue; }
        set(i++, fx, fy, z + side * 0.2 * Lw * 0.1, fl * 0.16, Math.max(px * 0.8, Lw * 0.028 * (1.2 - f)), Lw * 0.02, q < 1 ? DARK : [BELLY[0] * near, BELLY[1] * near, BELLY[2] * near], 1, fa);
      }
    }
    // knobs on the head (tubercles) and the chin, catching the light
    for (let q = 0; q < 4; q++) {
      const l = (0.03 + 0.04 * q) * Lw;
      if (l > e) { T.hide(B.packed, i++); continue; }
      set(i++, hx - ax * l - nx * Lw * 0.035, hy - ay * l - ny * Lw * 0.035, z + 0.5, px * 1.2, px * 1.2, px, [0.2, 0.2, 0.22], 1);
    }
    return i;
  }
  // water streaming off the body as it rises, and the white skirt where it leaves the sea
  function stream(i, x0, e, phi, lean, a, t) {
    if (e <= 0.3 || a > 3.2) return hideN(i, STREAM);
    const ax = lean * Math.cos(phi), ay = Math.sin(phi);
    for (let q = 0; q < STREAM; q++) {
      const f = (q + 0.5) / STREAM, l = e * (1 - f);
      const op = Math.max(0, 0.75 - 0.25 * a) * (q < 3 ? 1 : 0.7);
      if (q < 3) { set(i++, x0 + (q - 1) * Lw * 0.12, level + 0.3 + 0.2 * mag, -D + 2, Lw * 0.16, Math.max(px, 0.35 * mag), Lw * 0.1, FOAM, op); continue; }
      set(i++, x0 + ax * l + Math.sin(9 * t + q) * Lw * 0.04, level + ay * l, -D + 1.5, px * 1.4, Lw * 0.05, px, FOAM, op * 0.7 * (1 + 0.6 * (S.beatSmall || 0)));
    }
    return i;
  }
  // the splash: a white crown thrown up and out at a, then the drops falling, mist hanging, foam spreading
  function splash(i, x0, a, big) {
    const H = 0.75 * Lw * big, g = 2 * H / 1.1 / 1.1;            // up to H in 1.1 s
    const sparkle = 1 + 0.5 * (S.beatSmall || 0), puff = 1 + 0.18 * (S.beatBig || 0);
    for (const d of drops) {
      if (a < 0 || a > 4.2) { T.hide(B.packed, i++); continue; }
      const v = d.vy * 2 * H / 1.1, x = x0 + d.vx * Lw * 0.55 * big * (1 - Math.exp(-a / 0.8)), y = level + Math.max(0, v * a - 0.5 * g * a * a);
      const life = 1 - smooth01((a - 1.4 - d.s) / 1.6), mist = smooth01((a - 0.8) / 1.5);   // the drops turn to hanging mist
      const s = (Lw * 0.05 * d.s * (1 + 2.2 * mist)) * puff;
      set(i++, x, y + mist * H * 0.1, -D + d.vz * Lw * 0.3, s, s * (1 + 0.8 * (1 - mist)), s, mist > 0.5 ? MIST : FOAM, Math.min(1, 0.9 * life * (1 - 0.45 * mist) * sparkle));
    }
    for (const f of foams) {
      if (a < 0.3 || a > 9) { T.hide(B.packed, i++); continue; }
      const sp = 1 - Math.exp(-(a - 0.3) / 1.6), R = Lw * (0.25 + 0.6 * sp) * big;
      set(i++, x0 + Math.cos(f.a) * R * f.r, level + 0.15, -D + Math.sin(f.a) * R * f.r * 0.5, R * 0.45 * f.s, Math.max(px * 0.6, 0.2 * mag), R * 0.3 * f.s, FOAM, 0.75 * (1 - smooth01((a - 4) / 5)));
    }
    return i;
  }
  return T.blockShow(B, (tPlain, moved, pinned) => {
    const t = Bt.clock(tPlain, pinned);
    B.mesh.position.x = -moved;
    let i = 0;
    // whale one: rises ON the beat, hangs, twists over and falls back
    const TA = 2.5;
    {
      const a = t - tR;
      const e = a < 0 || a > TA ? 0 : 0.68 * Lw * Math.sin((Math.PI * a) / TA) ** 0.8;
      const phi = 1.38 - 0.95 * smooth01((a - 0.7) / (TA - 0.7)), roll = 2.6 * smooth01((a - 0.3) / 1.7);
      i = whale(i, X + dir * 0.1 * Lw * smooth01(a / TA), e, phi, roll, dir, a);
      i = stream(i, X, e, phi, dir, a, t);
    }
    // the second: another animal breaching beside it, or the first slapping its flukes down
    {
      const a = t - tR2;
      if (second === 'breach') {
        const e = a < 0 || a > TA * 0.9 ? 0 : 0.55 * Lw * Math.sin((Math.PI * a) / (TA * 0.9)) ** 0.8;
        const phi = 1.3 - 1.0 * smooth01((a - 0.6) / (TA * 0.9 - 0.6)), roll = -2.2 * smooth01((a - 0.3) / 1.5);
        i = whale(i, X2, e, phi, roll, -dir, a);
        i = stream(i, X2, e, phi, -dir, a, t);
      } else {
        // the tail: the stock and flukes swing up out of the water a beat before, and come down ON it
        const up = Bt.beatLen ? Math.max(1.2, 2 * Bt.beatLen) : 1.4, b = a + up;
        const lift = b < 0 || a > 0.35 ? 0 : a < 0 ? smooth01(b / (up * 0.8)) : 1 - smooth01(a / 0.3);
        i = hideN(i, BODY - 12);
        const th = 1.2 + 0.9 * (a < 0 ? Math.min(1, b / up) : 1);  // the stock swinging over
        for (let q = 0; q < 6; q++) {
          const f = (q + 0.5) / 6, l = 0.3 * Lw * f * lift;
          set(i++, X2 + dir * Math.cos(th) * l, level + Math.sin(th) * l, -D, Lw * 0.03, Lw * 0.035 * (1.3 - f), Lw * 0.03, DARK, lift > 0.05 ? 1 : 0, th);
        }
        const fx = X2 + dir * Math.cos(th) * 0.3 * Lw * lift, fy = level + Math.sin(th) * 0.3 * Lw * lift;
        for (const sd of [-1, 1]) for (let q = 0; q < 3; q++) {   // the flukes, pale beneath, ragged edged
          const f = (q + 0.5) / 3;
          set(i++, fx + sd * f * Lw * 0.14, fy + Lw * 0.02 * f, -D, Lw * 0.05, Lw * 0.03, Lw * 0.02, q === 2 ? BELLY : DARK, lift > 0.05 ? 1 : 0, sd * 0.25);
        }
        i = hideN(i, STREAM);
      }
    }
    // the splashes: whale one's as it falls back, the second's
    i = splash(i, X + dir * 0.35 * Lw, t - tR - TA * 0.82, 1);
    i = splash(i, X2 + (second === 'breach' ? -dir * 0.3 * Lw : dir * 0.25 * Lw), second === 'breach' ? t - tR2 - TA * 0.75 : t - tR2, second === 'breach' ? 0.8 : 0.55);
    // the blow: a dark back breaking the water, and a plume of vapour going up off it ON the beat
    {
      const a = t - tB;
      for (const b of blows) {
        if (a < 0 || a > 3.6) { T.hide(B.packed, i++); continue; }
        const h = b.h * Lw * 0.45 * Math.min(1, a / 0.6), s = Lw * (0.03 + 0.07 * b.h) * (1 + 0.6 * a);
        set(i++, X - dir * 0.2 * Lw + b.w * s + 0.03 * Lw * a, level + 0.5 * mag + h, -D + 1, s, s * 1.2, s, MIST, 0.7 * (1 - smooth01((a - 0.8) / 2.6)) * (1 + 0.15 * (S.beatBig || 0)));
      }
      for (let q = 0; q < 6; q++) {
        const back = Math.max(0, Math.sin((Math.PI * (a + 0.5)) / 3.2)), f = (q + 0.5) / 6;
        if (a < -0.5 || a > 2.7) { T.hide(B.packed, i++); continue; }
        set(i++, X - dir * (0.2 + 0.08 * q) * Lw, level + back * Lw * 0.05 * Math.sin(Math.PI * f) - 0.1, -D, Lw * 0.06, Math.max(px, back * Lw * 0.045), Lw * 0.04, DARK, back > 0.1 ? 1 : 0, dir * 0.08);
      }
    }
    T.touched(B.mesh, B.packed);
    return t < END;
  });
}

// A pod of dolphins running the train's way at the edge of the open water, each leaping once a beat.
function makeDolphins(T, rng, ctx, strength, opt) {
  const { S, smooth01 } = T;
  const from = S.travelled, Bt = beats(S);
  const near = ctx.biome && ctx.biome.seaAt ? ctx.biome.seaAt(from, ctx.rawTerrain || ctx.terrain) : null;
  const d0 = near ? Math.max(260, near.near + 30) : 300;
  const spot = findSea(ctx, from, 0, [d0, d0 + 80, d0 + 180, d0 + 320], [0.3, 0.1, 0.5]);
  if (!spot) return ended();
  const { D, level } = spot;
  const n = Math.round(opt.n || 7 + 6 * Math.min(1, strength) * rng()), mag = Math.max(4, D / 70), Lw = 2.4 * mag, px = D * 0.0021;
  const FOLLOW = 0.86, DUR = 15 + 3 * rng();
  const pod = [];
  for (let k = 0; k < n; k++) pod.push({ dx: (rng() - 0.5) * 0.9 * ctx.tanHalfH * D * 0.5, dz: (rng() - 0.5) * 40, off: Math.floor(rng() * 4) / 4, h: 0.8 + 0.4 * rng(), ph: rng() * 6.283 });
  const PER = 9, B = T.block(n * PER);
  const DK = [0.24, 0.27, 0.3], PALE = [0.66, 0.67, 0.66];
  return T.blockShow(B, (tPlain, moved, pinned) => {
    const t = Bt.clock(tPlain, pinned);
    B.mesh.position.x = -moved;
    const beat = Bt.beatLen ? t / Bt.beatLen : t / 0.55, fade = smooth01(t / 1.5) * smooth01((DUR - t) / 1.5);
    let i = 0;
    pod.forEach((o) => {
      // each leaps once a beat, on its own quarter of it; in the air for six tenths of a beat
      const u = beat - o.off, p = u - Math.floor(u), air = p < 0.6 ? p / 0.6 : -1;
      const cx = spot.x + o.dx + FOLLOW * moved + 0.08 * D * Math.sin(0.1 * t + o.ph), z = -(D + o.dz);
      if (air < 0 || fade <= 0.01 || Math.floor(u) < 1) { for (let j = 0; j < PER; j++) T.hide(B.packed, i++); return; }
      const H = 0.9 * Lw * o.h, span = 2.6 * Lw;
      const x = cx + (air - 0.5) * span, y = level + 4 * H * air * (1 - air) - 0.15 * Lw;
      const slope = (4 * H * (1 - 2 * air)) / span, ang = Math.atan(slope);   // nose along the arc
      const ux = Math.cos(ang), uy = Math.sin(ang);
      for (let q = 0; q < 5; q++) {                              // the body: back above, pale below
        const f = (q - 2) / 4, bx = x + ux * f * Lw, by = y + uy * f * Lw, r = Lw * (0.13 - 0.06 * Math.abs(f + 0.1) * 2);
        if (by < level) { T.hide(B.packed, i++); continue; }
        set(i++, bx, by, z, Lw * 0.16, Math.max(px, r), r, q === 1 || q === 2 ? (q === 2 ? PALE : DK) : DK, fade, ang);
      }
      const fy = y + uy * 0.05 * Lw + Lw * 0.12;                   // the dorsal fin
      if (fy > level) set(i++, x - ux * 0.05 * Lw, fy, z, Lw * 0.05, Lw * 0.08, Lw * 0.03, DK, fade, ang - 0.5); else T.hide(B.packed, i++);
      const tx = x - ux * 0.55 * Lw, ty = y - uy * 0.55 * Lw;     // the flukes
      if (ty > level) set(i++, tx, ty, z, Lw * 0.12, Math.max(px, Lw * 0.03), Lw * 0.05, DK, fade, ang); else T.hide(B.packed, i++);
      // the water it leaves and the water it goes into, a white burst each (the hats glitter them)
      const sp = 1 + 0.5 * (S.beatSmall || 0);
      const s0 = Math.max(0, 1 - air / 0.25), s1 = Math.max(0, (air - 0.8) / 0.2);
      set(i++, cx - 0.5 * span, level + 0.3 * Lw * s0, z + 1, Lw * 0.22, Lw * 0.18 * (0.3 + s0), Lw * 0.1, FOAM, Math.min(1, 0.8 * s0 * fade * sp));
      set(i++, cx + 0.5 * span, level + 0.2 * Lw * s1, z + 1, Lw * 0.25, Lw * 0.2 * (0.3 + s1), Lw * 0.1, FOAM, Math.min(1, 0.8 * s1 * fade * sp));
    });
    T.touched(B.mesh, B.packed);
    return t < DUR;
  });
  function set(i, x, y, z, sx, sy, sz, c, a, rot = 0) { T.set(B.packed, i, x, y, z, sx, sy, sz, c[0], c[1], c[2], a, rot); }
}
