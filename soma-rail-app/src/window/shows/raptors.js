// Big birds on the wing: one to three of them soaring in a thermal, high and well out, wings held in
// a shallow V, banked into the turn, the circle drifting slowly; then one by one they slide out of
// it and glide away. Every scenery's eagles, vultures, kites, storks and frigatebirds are these
// (events.js BIRDS: they keep a clock of their own). Gulls (K.wander) do not circle: each wanders on
// its own looping path, rising and sinking, banking as it turns, beating when it climbs and gliding
// when it falls, so no gull flies in a straight line.
// In the eye's frame and SHARP: they circle far off and should not whip past. Each bird is drawn in
// three dimensions and flattened onto its own depth, so the wings foreshorten as it turns and tilt
// as it banks. A wing is laid out as a bird's is: the arm reaches FORWARD to the wrist, the hand
// goes straight out or a little back from there, and the tip ends in spread fingers or a point. (It
// used to run straight back from the shoulder, and on the kite the hand was swept back by half its
// own length: with the body out in front and the long tail behind, the bird seemed to fly
// backwards.) The wing is a skin of small splats in three rows, the leading edge, the middle and the
// trailing edge, so its edges are edges. Now and then, on the beat where there is one, a soaring
// bird takes a single slow stroke.
export const name = 'raptors';

// span m (life), colours, how many fingers (0: a pointed wing), dh the V (radians), chord the wing's
// breadth and fwd how far the wrist stands ahead of the shoulder (both shares of the span), back how
// far the tip falls behind the wrist, crook: the hand droops from a raised wrist (a gull's M),
// taper: the tip's breadth against the wrist's. Extras: trail the colour of the trailing edge,
// lining of the leading edge, window a pale patch in the hand, fork (0..1) a forked tail, tailL its
// length, ruff, neck and legs (they stretch out ahead and behind), bill.
const KINDS = {
  eagles: { span: 2.1, body: [0.22, 0.15, 0.09], wing: [0.23, 0.16, 0.1], lining: [0.34, 0.25, 0.15], trail: [0.16, 0.12, 0.08], tip: [0.07, 0.06, 0.05], tail: [0.26, 0.19, 0.12], head: [0.56, 0.42, 0.22], fingers: 5, dh: 0.16, chord: 0.2, fwd: 0.03, back: 0.03 },
  baldeagles: { span: 2.1, body: [0.17, 0.12, 0.08], wing: [0.18, 0.13, 0.09], trail: [0.12, 0.09, 0.07], tip: [0.06, 0.05, 0.05], tail: [0.8, 0.8, 0.77], head: [0.8, 0.8, 0.78], bill: [0.8, 0.64, 0.12], fingers: 5, dh: 0.04, chord: 0.22, fwd: 0.02, back: 0.02 },
  seaeagles: { span: 2.3, body: [0.24, 0.18, 0.12], wing: [0.22, 0.16, 0.11], lining: [0.3, 0.23, 0.15], trail: [0.14, 0.11, 0.08], tip: [0.06, 0.05, 0.05], tail: [0.8, 0.8, 0.77], tailL: 0.1, head: [0.6, 0.53, 0.4], bill: [0.78, 0.66, 0.2], fingers: 6, dh: 0.05, chord: 0.225, fwd: 0.02, back: 0.02 },
  ospreys: { span: 1.6, body: [0.74, 0.72, 0.68], wing: [0.5, 0.46, 0.4], lining: [0.72, 0.7, 0.65], trail: [0.24, 0.19, 0.15], tip: [0.1, 0.08, 0.07], tail: [0.5, 0.45, 0.38], head: [0.78, 0.77, 0.73], fingers: 4, dh: 0.05, chord: 0.15, fwd: 0.06, back: 0.07, crook: 0.05 },
  buzzards: { span: 1.3, body: [0.34, 0.24, 0.15], wing: [0.4, 0.3, 0.2], lining: [0.3, 0.21, 0.13], trail: [0.14, 0.1, 0.08], tip: [0.07, 0.06, 0.05], tail: [0.46, 0.36, 0.25], head: [0.32, 0.23, 0.15], fingers: 5, dh: 0.16, chord: 0.22, fwd: 0.03, back: 0.03, window: [0.68, 0.6, 0.48] },
  condors: { span: 3.0, body: [0.06, 0.06, 0.07], wing: [0.08, 0.08, 0.09], trail: [0.62, 0.62, 0.6], tip: [0.04, 0.04, 0.045], tail: [0.07, 0.07, 0.08], tailL: 0.1, head: [0.55, 0.32, 0.28], fingers: 6, dh: 0.1, chord: 0.2, fwd: 0.02, back: 0.01, ruff: [0.78, 0.77, 0.74] },
  vultures: { span: 2.5, body: [0.46, 0.35, 0.23], wing: [0.42, 0.32, 0.22], lining: [0.5, 0.4, 0.28], trail: [0.13, 0.1, 0.08], tip: [0.07, 0.06, 0.05], tail: [0.12, 0.1, 0.08], tailL: 0.1, head: [0.7, 0.66, 0.58], fingers: 6, dh: 0.11, chord: 0.205, fwd: 0.02, back: 0.02 },
  turkeyvultures: { span: 1.8, body: [0.1, 0.08, 0.07], wing: [0.11, 0.09, 0.08], trail: [0.46, 0.45, 0.44], tip: [0.07, 0.06, 0.06], tail: [0.13, 0.11, 0.1], head: [0.6, 0.16, 0.12], fingers: 5, dh: 0.24, chord: 0.2, fwd: 0.03, back: 0.03 },
  lammergeiers: { span: 2.7, body: [0.62, 0.44, 0.25], wing: [0.18, 0.17, 0.17], lining: [0.12, 0.11, 0.11], trail: [0.24, 0.23, 0.22], tip: [0.08, 0.08, 0.08], tail: [0.15, 0.14, 0.14], tailL: 0.22, wedge: 1, head: [0.74, 0.64, 0.46], fingers: 0, taper: 0.3, dh: 0.03, chord: 0.15, fwd: 0.04, back: 0.06 },
  // (the red kite: rufous, the arm's hind edge dark, a white window in the hand before five black
  // fingers, a pale grey head and a long forked rusty tail)
  kites: { span: 1.8, body: [0.44, 0.21, 0.1], wing: [0.36, 0.19, 0.1], lining: [0.5, 0.25, 0.12], trail: [0.14, 0.1, 0.08], tip: [0.05, 0.045, 0.045], tail: [0.58, 0.29, 0.13], tailL: 0.17, head: [0.66, 0.64, 0.6], fingers: 5, dh: 0.07, chord: 0.155, fwd: 0.06, back: 0.05, fork: 1, window: [0.74, 0.71, 0.65] },
  blackkites: { span: 1.5, body: [0.28, 0.2, 0.13], wing: [0.25, 0.18, 0.12], lining: [0.34, 0.25, 0.16], trail: [0.15, 0.11, 0.08], tip: [0.07, 0.06, 0.05], tail: [0.32, 0.23, 0.15], tailL: 0.16, head: [0.5, 0.45, 0.38], fingers: 5, dh: 0.05, chord: 0.165, fwd: 0.05, back: 0.04, fork: 0.5 },
  storks: { span: 2.0, body: [0.8, 0.8, 0.78], wing: [0.8, 0.8, 0.78], trail: [0.06, 0.06, 0.06], tip: [0.05, 0.05, 0.05], tail: [0.8, 0.8, 0.78], tailL: 0.06, head: [0.8, 0.8, 0.78], fingers: 5, dh: 0.06, chord: 0.19, fwd: 0.02, back: 0.02, neck: [0.8, 0.8, 0.78], bill: [0.75, 0.2, 0.1], legs: [0.75, 0.2, 0.1] },
  cranes: { span: 2.2, body: [0.6, 0.61, 0.62], wing: [0.6, 0.61, 0.62], trail: [0.18, 0.18, 0.19], tip: [0.07, 0.07, 0.07], tail: [0.2, 0.2, 0.21], tailL: 0.06, head: [0.7, 0.2, 0.16], fingers: 5, dh: 0.06, chord: 0.18, fwd: 0.02, back: 0.02, neck: [0.14, 0.14, 0.15], bill: [0.4, 0.38, 0.3], legs: [0.12, 0.12, 0.12] },
  frigates: { span: 2.3, body: [0.08, 0.08, 0.09], wing: [0.08, 0.08, 0.09], trail: [0.06, 0.06, 0.07], tip: [0.05, 0.05, 0.06], tail: [0.07, 0.07, 0.08], tailL: 0.2, head: [0.09, 0.09, 0.1], bill: [0.5, 0.48, 0.46], fingers: 0, taper: 0.22, dh: 0.03, chord: 0.115, fwd: 0.08, back: 0.14, crook: 0.12, fork: 0.7 },
  // (a herring gull: white, pale grey above with a white hind edge, black tips, a yellow bill)
  gulls: { span: 1.4, body: [0.8, 0.8, 0.79], wing: [0.5, 0.53, 0.58], lining: [0.6, 0.63, 0.67], trail: [0.8, 0.8, 0.79], tip: [0.08, 0.08, 0.09], tail: [0.8, 0.8, 0.79], tailL: 0.09, head: [0.8, 0.8, 0.79], bill: [0.7, 0.6, 0.25], fingers: 0, taper: 0.3, dh: 0.1, chord: 0.125, fwd: 0.055, back: 0.1, crook: 0.14, wander: 1, n: [4, 8] },
  gannets: { span: 1.8, body: [0.8, 0.8, 0.78], wing: [0.8, 0.8, 0.78], trail: [0.78, 0.78, 0.76], tip: [0.06, 0.06, 0.07], tail: [0.8, 0.8, 0.78], tailL: 0.13, wedge: 1, head: [0.8, 0.73, 0.48], bill: [0.56, 0.6, 0.64], fingers: 0, taper: 0.28, dh: 0.05, chord: 0.1, fwd: 0.05, back: 0.1, crook: 0.08, wander: 0.8, n: [2, 4] },
};
// the spans a wing is cut at (shares of its length): the arm, the wrist at 0.46, the hand
const STN = [0.05, 0.19, 0.33, 0.46, 0.6, 0.72, 0.83], WRIST = 0.46;
const TIP = [0.83, 0.92, 1.01];                     // a pointed wing goes on to its tip
const PER = 2 * ((STN.length - 1) * 3 + 6) + 14;

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, set, hide, block, blockShow, touched, smooth01, SHARP, CAMERA_HEIGHT, hashInts } = T;
  const K = KINDS[opt.style] || KINDS.eagles, wander = K.wander || 0;
  const nr = K.n || [1, 3], n = opt.n || nr[0] + Math.floor(rng() * (nr[1] - nr[0] + 1));
  const DUR = wander ? 32 + 16 * rng() : 25 + 15 * rng(), seed = Math.floor(rng() * 1e9);
  // (opt.d: about how far out, opt.k: drawn that much larger again)
  const rD = rng(), D = opt.d ? opt.d * (0.85 + 0.3 * rD) : wander ? 60 + 50 * rD : 110 + 110 * rD;
  const mag = 1.25 * (1 + D / 110) * (opt.k || 1), Sp = K.span * mag;   // (larger than life: the span m drawn)
  // (high, for what soars: seen from well below, the wings show their shape. Gulls keep nearer the eye's height)
  const W = ctx.tanHalfH * D, cy0 = CAMERA_HEIGHT + D * (wander ? 0.13 : 0.24 + 0.1 * rng());
  const cx0 = wander ? 0 : W * (0.05 + 0.5 * rng()), drift = wander ? 0 : -(1 + 2 * rng()) * (D / 200);   // the thermal, drifting slowly left across the window
  const turn = rng() < 0.5 ? 1 : -1;
  const birds = [];
  for (let k = 0; k < n; k++) {
    const R = (22 + 18 * rng()) * (D / 180), v = 10 + 3 * rng();
    const o = { R, om: turn * v / R, th: rng() * 6.283, h: (k - (n - 1) / 2) * 0.05 * D + 4 * rng(), dz: (rng() - 0.5) * 0.3 * R, leave: DUR - 7 + (wander ? 0.5 : 2.2) * k + rng(), v, wob: rng() * 6.283 };
    if (wander) {
      // a wandering path: three slow swings along the window, two in depth and two in height, none
      // of them in step, about a place of its own
      const sg = () => (rng() < 0.5 ? -1 : 1);
      o.px = W * (rng() - 0.5) * 1.1; o.pz = (rng() - 0.5) * 0.3 * D; o.py = (rng() - 0.35) * 0.16 * D;
      o.X = [[0.42 * W, 0.16 + 0.06 * rng()], [0.2 * W, 0.33 + 0.1 * rng()], [0.07 * W, 0.71 + 0.2 * rng()]].map(([a, w]) => [a * (0.7 + 0.6 * rng()), w * sg(), rng() * 6.283]);
      o.Z = [[0.2 * D, 0.27 + 0.08 * rng()], [0.07 * D, 0.62 + 0.2 * rng()]].map(([a, w]) => [a * (0.7 + 0.5 * rng()), w * sg(), rng() * 6.283]);
      o.Y = [[0.045 * D, 0.38 + 0.12 * rng()], [0.018 * D, 0.85 + 0.2 * rng()]].map(([a, w]) => [a, w, rng() * 6.283]);
      o.hz = 2.6 + 0.6 * rng(); o.out = sg();
    }
    birds.push(o);
  }
  const swing = (list, t) => { let p = 0, v = 0, a = 0; for (const [A, w, ph] of list) { const q = w * t + ph; p += A * Math.sin(q); v += A * w * Math.cos(q); a -= A * w * w * Math.sin(q); } return [p, v, a]; };
  const B = block(n * PER);
  const thin = Math.max(0.012 * Sp, D * 0.0009);
  let i = 0, bx = 0, by = 0, bz = 0, u = 0, w = 0, fade = 1;
  // a piece of the bird from A to B (offsets from its body, m) with breadth along the vector c,
  // flattened onto its depth: (dx, dy, dz) at depth D looks like (dx + u dz, dy + w dz) there
  const seg = (a, b, cx, cy, cz, col, minW = thin) => {
    const lx = (b[0] - a[0]) + u * (b[2] - a[2]), ly = (b[1] - a[1]) + w * (b[2] - a[2]), len = Math.hypot(lx, ly) || 1e-4;
    const px = cx + u * cz, py = cy + w * cz, wide = Math.abs(lx * py - ly * px) / len, along = Math.abs(lx * px + ly * py) / len;
    set(B.packed, i++, bx + (a[0] + b[0]) / 2, by + (a[1] + b[1]) / 2, bz + (a[2] + b[2]) / 2, Math.max(len * 0.36 + along * 0.2, thin), Math.max(wide * 0.36, minW), 0.05 * Sp, col[0], col[1], col[2], fade, Math.atan2(ly, lx), SHARP);
  };
  // a soaring bird's stroke now, over two beats (0 if none): the wing's angle, down and back up
  const strokeOf = (k, t) => {
    const c = S.chaseOn > 0.5 && S.bpm > 40 ? S.chase / 2 : t / 1.1, b = Math.floor(c);
    return hashInts(seed, k, b) / 4294967296 < (opt.flap ?? 0.1) ? c - b : 0;
  };
  return blockShow(B, (t) => {
    let any = false;
    birds.forEach((o, k) => {
      i = k * PER;
      const tl = Math.max(0, t - o.leave), tc = t - tl;
      let x, y, z, fx, fz, fy, bank, rx, rz, flap, lag;   // place; heading; the bank; the right wing's way; the wings' beat
      if (wander) {
        const [ax, vx, qx] = swing(o.X, t), [az, vz, qz] = swing(o.Z, t), [ay, vy] = swing(o.Y, t);
        x = o.px + ax + o.out * 1.6 * tl * tl; z = -D + o.pz + az; y = cy0 + o.py + ay;
        const hvx = vx + o.out * 3.2 * tl, v = Math.hypot(hvx, vz) || 1e-3;
        fx = hvx / v; fz = vz / v; fy = Math.max(-0.35, Math.min(0.35, vy / Math.max(6, v)));
        rx = -fz; rz = fx;
        // it leans into its turn by as much as the turn is sharp
        bank = Math.max(-0.9, Math.min(0.9, (qx * rx + qz * rz) / 7));
        // beating as it climbs, gliding as it sinks
        const work = smooth01((vy / (0.02 * D) + 0.25 + 0.3 * Math.sin(0.43 * t + o.wob)) / 0.7);
        flap = 0.5 * work * Math.sin(6.283 * o.hz * t + o.wob); lag = -0.35 * work * Math.sin(6.283 * o.hz * t + o.wob - 1.2);
        fade = Math.min(1, t / 2) * (1 - smooth01((tl - 2) / 4));
      } else {
        // round the thermal; after its time to leave, on along the tangent, gliding off and climbing
        const th = o.th + o.om * tc, sg = Math.sign(o.om);
        x = cx0 + drift * t + o.R * Math.cos(th); z = -D + o.dz + o.R * Math.sin(th);
        fx = -Math.sin(th) * sg; fz = Math.cos(th) * sg; fy = -0.04;
        x += fx * o.v * 1.4 * tl; z += fz * o.v * 1.4 * tl;
        y = cy0 + o.h + (opt.d ? 0.15 : 0.5) * t + 1.5 * tl + 0.02 * D * Math.sin(0.4 * t + o.wob);
        rx = -fz; rz = fx;
        bank = sg * 0.38 * Math.max(0, 1 - tl / 1.5) + 0.07 * Math.sin(0.7 * t + o.wob);   // (positive: the right wing down; it turns to the right when sg is 1)
        const p = strokeOf(k, t), env = Math.sin(Math.PI * p);
        flap = -0.5 * env * Math.sin(6.283 * p); lag = 0.25 * env * Math.sin(6.283 * p - 1);
        fade = Math.min(1, t / 2.5) * (1 - smooth01((tl - 2) / 4));
      }
      if (fade <= 0 || z > -20) { while (i < (k + 1) * PER) hide(B.packed, i++); return; }
      any = true;
      bx = x; by = y; bz = z; const Dd = -z; u = x / Dd; w = (y - CAMERA_HEIGHT) / Dd;
      const L = Sp * 0.5, at = (f, s = 0, h = 0) => [(fx * f + rx * s) * Sp, (fy * f + h) * Sp, (fz * f + rz * s) * Sp];
      const along = (f0, f1, half, col, h = 0) => seg(at(f0, 0, h), at(f1, 0, h), rx * half * 2 * Sp, half * 1.4 * Sp, rz * half * 2 * Sp, col);
      // the wings, the far one first
      const ch = K.chord, taper = K.taper ?? 0.58;
      const order = rz > 0 ? [-1, 1] : [1, -1];
      for (const side of order) {
        const cb = Math.cos(bank), sb = Math.sin(bank), near = side === order[1] ? 1 : 0.86;
        // a point of the wing: s out along it (0..1 of its length), f ahead of the shoulder (shares of the span)
        const P = (s, f) => {
          const inn = Math.min(s, WRIST), hand = Math.max(0, s - WRIST);
          const a1 = K.dh + (K.crook || 0) + flap, a2 = K.dh - (K.crook || 0) * 1.4 + flap + lag;
          const o1 = (inn * Math.cos(a1) + hand * Math.cos(a2)) * L, h1 = (inn * Math.sin(a1) + hand * Math.sin(a2)) * L;
          const out = side * o1 * cb + h1 * sb, up = -side * o1 * sb + h1 * cb;
          return [rx * out + fx * f * Sp, up + fy * f * Sp, rz * out + fz * f * Sp];
        };
        // the leading edge's place and the breadth of the wing at s
        const lead = (s) => ch * 0.42 + (s < WRIST ? K.fwd * (s / WRIST) : K.fwd - (K.fwd + K.back) * ((s - WRIST) / (1 - WRIST)) ** 1.3);
        const broad = (s) => ch * (s < WRIST ? 0.8 + 0.28 * Math.sin(Math.PI * Math.min(1, s / WRIST) * 0.75) : 1 - (1 - taper) * ((s - WRIST) / (1 - WRIST)));
        const shade = (c) => [c[0] * near, c[1] * near, c[2] * near];
        for (let j = 0; j + 1 < STN.length; j++) {
          const s0 = STN[j], s1 = STN[j + 1], sm = (s0 + s1) / 2, b = broad(sm);
          for (let r = 0; r < 3; r++) {
            const q = (r + 0.5) / 3;
            const dark = !K.fingers && !K.wander && sm > 0.76, pane = K.window && sm > 0.52 && sm < 0.74 && r > 0;
            const col = dark ? K.tip : pane ? K.window : r === 0 ? K.lining || K.wing : r === 1 ? K.wing : K.trail || K.wing;
            seg(P(s0, lead(s0) - q * broad(s0)), P(s1, lead(s1) - q * broad(s1)), fx * (b / 3) * 1.25 * Sp, fy * (b / 3) * 1.25 * Sp, fz * (b / 3) * 1.25 * Sp, shade(col));
          }
        }
        if (K.fingers) for (let f = 0; f < 6; f++) {
          // the fingers, from along the cut end of the hand, the hinder ones turned back and shorter
          if (f >= K.fingers) { hide(B.packed, i++); continue; }
          const q = (f + 0.5) / K.fingers, s0 = 0.81, f0 = lead(s0) - q * broad(s0);
          seg(P(s0, f0), P(1.08 - 0.14 * q * q - 0.04 * (f === 0 ? 1 : 0), f0 + 0.03 - 0.12 * q), fx * ch * 0.085 * Sp, 0, fz * ch * 0.085 * Sp, shade(K.tip), thin * 0.75);
        } else for (let f = 0; f < 6; f++) {
          // the point: two lengths, two rows of them, drawing in
          if (f >= 4) { hide(B.packed, i++); continue; }
          const s0 = TIP[f >> 1], s1 = TIP[(f >> 1) + 1], q = f & 1 ? 0.62 : 0.28, k2 = f >> 1 ? 0.45 : 0.8;
          seg(P(s0, lead(s0) - q * broad(s0)), P(s1, lead(s1) - q * broad(s1) * k2), fx * broad(s0) * 0.5 * k2 * Sp, 0, fz * broad(s0) * 0.5 * k2 * Sp, shade(K.tip), thin * 0.8);
        }
      }
      // the tail: a fan, a wedge or a fork
      const tl0 = -0.15, tl1 = tl0 - (K.tailL || 0.13), spread = K.fork ? 0.05 * K.fork + 0.012 : K.wedge ? 0.012 : 0.036, tw = K.fork ? 0.02 * Math.sin(0.9 * t + o.wob) : 0;   // (a kite steers by twisting it)
      for (const sd of [-1, 0, 1]) {
        const end = K.fork && !sd ? tl1 + 0.45 * (tl0 - tl1) : K.wedge && sd ? tl1 + 0.3 * (tl0 - tl1) : tl1;
        seg(at(tl0, sd * 0.012), at(end, sd * spread * 1.5, sd * tw), rx * 0.04 * Sp, 0, rz * 0.04 * Sp, K.tail);
      }
      // the body, in four lengths along the heading, the head and the bill
      along(-0.2, -0.1, 0.017, K.body); along(-0.11, 0.02, 0.028, K.body); along(-0.02, 0.11, 0.03, K.body);
      if (K.ruff) along(0.1, 0.13, 0.026, K.ruff); else along(0.08, 0.15, 0.022, K.body);
      if (K.neck) {
        along(0.13, 0.22, 0.01, K.neck, 0.004); along(0.2, 0.29, 0.009, K.neck, 0.004); along(0.28, 0.32, 0.013, K.head, 0.004);
        along(0.32, 0.41, 0.005, K.bill); along(-0.2, -0.32, 0.005, K.legs); along(-0.3, -0.42, 0.005, K.legs);
      } else {
        along(0.13, 0.19, 0.02, K.head, 0.003);
        if (K.bill) along(0.19, 0.225, 0.008, K.bill);
      }
      while (i < (k + 1) * PER) hide(B.packed, i++);
    });
    touched(B.mesh, B.packed);
    return t < DUR + 6 && (any || t < 3);
  });
}
