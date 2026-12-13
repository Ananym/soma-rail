// An ambient show: one to three big birds soaring in a thermal, high and well out: wings held in
// a shallow V, banked into the turn, the circle drifting slowly; then one by one they slide out
// of it and glide away. Eagles, condors, vultures, red kites (forked tails), sea eagles (white
// tails), storks or cranes (opt.style). In the eye's frame and SHARP: they circle far off and
// should not whip past. Each bird is drawn in three dimensions and flattened onto its own depth,
// so the wings foreshorten as it turns and tilt as it banks: a body, head and tail, and each wing
// in an inner and an outer piece with dark fingered tips. On the odd beat (when there is a tempo
// to believe) one gives a single lazy flap, down on the beat.
export const name = 'raptors';

// span m (life; the kite's drawn a little over, or it is a speck), body, wing, tip and tail colours, head, how many fingers, the V (radians), the
// wing's breadth as a share of the span, and extras: a forked tail, a pale band along the inner
// wing, a white ruff, a neck and trailing legs, a bend at the wrist
const KINDS = {
  eagles: { span: 2.1, body: [0.24, 0.16, 0.1], wing: [0.26, 0.18, 0.11], tip: [0.08, 0.06, 0.05], tail: [0.3, 0.22, 0.14], head: [0.5, 0.36, 0.18], fingers: 4, dh: 0.14, chord: 0.24 },
  condors: { span: 3.0, body: [0.06, 0.06, 0.07], wing: [0.08, 0.08, 0.09], tip: [0.04, 0.04, 0.045], tail: [0.07, 0.07, 0.08], head: [0.55, 0.32, 0.28], fingers: 5, dh: 0.1, chord: 0.24, band: [0.62, 0.62, 0.6], ruff: [0.78, 0.77, 0.74] },
  vultures: { span: 2.5, body: [0.5, 0.38, 0.25], wing: [0.42, 0.32, 0.22], tip: [0.1, 0.08, 0.07], tail: [0.12, 0.1, 0.08], head: [0.7, 0.66, 0.58], fingers: 5, dh: 0.12, chord: 0.26, band: [0.12, 0.1, 0.08] },
  // (the red kite as it is seen from below: a rufous body and forewing, dark hind edge to the arm, a
  // white window in the hand before five black fingers, a pale grey head, and the long deeply forked
  // rusty tail it steers with)
  kites: { span: 2.1, body: [0.6, 0.26, 0.1], wing: [0.56, 0.26, 0.11], tip: [0.05, 0.04, 0.04], tail: [0.74, 0.36, 0.14], head: [0.74, 0.73, 0.7], fingers: 5, dh: 0.04, chord: 0.2, fork: 1.6, wrist: 1.8, band: [0.2, 0.13, 0.09], window: [0.86, 0.84, 0.78] },
  seaeagles: { span: 2.3, body: [0.22, 0.16, 0.11], wing: [0.2, 0.15, 0.1], tip: [0.06, 0.05, 0.05], tail: [0.8, 0.8, 0.77], head: [0.62, 0.56, 0.44], fingers: 5, dh: 0.08, chord: 0.3 },
  storks: { span: 2.0, body: [0.8, 0.8, 0.78], wing: [0.8, 0.8, 0.78], tip: [0.05, 0.05, 0.05], tail: [0.8, 0.8, 0.78], head: [0.8, 0.8, 0.78], fingers: 4, dh: 0.06, chord: 0.22, band: [0.06, 0.06, 0.06], neck: [0.75, 0.2, 0.1] },
  cranes: { span: 2.2, body: [0.55, 0.57, 0.58], wing: [0.55, 0.57, 0.58], tip: [0.07, 0.07, 0.07], tail: [0.2, 0.2, 0.21], head: [0.12, 0.12, 0.12], fingers: 4, dh: 0.06, chord: 0.2, band: [0.15, 0.15, 0.16], neck: [0.12, 0.12, 0.12] },
};
const PER = 28;

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, set, hide, block, blockShow, touched, smooth01, SHARP, CAMERA_HEIGHT, hashInts } = T;
  const K = KINDS[opt.style] || KINDS.eagles;
  const n = opt.n || 1 + Math.floor(rng() * 3), DUR = 25 + 15 * rng(), seed = Math.floor(rng() * 1e9);
  // (opt.d: about how far out, for a bird that hunts low and near; opt.k: drawn that much larger again)
  const rD = rng(), D = opt.d ? opt.d * (0.85 + 0.3 * rD) : 110 + 110 * rD, mag = 1.3 * (1 + D / 110) * (opt.k || 1), Sp = K.span * mag;   // (larger than life: the span m drawn)
  const W = ctx.tanHalfH * D, cy0 = CAMERA_HEIGHT + D * ((opt.d ? 0.2 : 0.27) + (opt.d ? 0.07 : 0.1) * rng());   // (high: seen from well below, the wings show their shape)
  const cx0 = W * (0.05 + 0.5 * rng()), drift = -(1 + 2 * rng()) * (D / 200);              // the thermal, drifting slowly left across the window
  const turn = rng() < 0.5 ? 1 : -1;
  const birds = [];
  for (let k = 0; k < n; k++) {
    const R = (22 + 18 * rng()) * (D / 180), v = 10 + 3 * rng();
    birds.push({ R, om: turn * v / R, th: rng() * 6.283, h: (k - (n - 1) / 2) * 0.05 * D + 4 * rng(), dz: (rng() - 0.5) * 0.3 * R, leave: DUR - 7 + 2.2 * k + rng(), v, wob: rng() * 6.283 });
  }
  const B = block(n * PER);
  const thin = Math.max(0.025 * Sp, D * 0.0018);
  let i = 0, bx = 0, by = 0, bz = 0, u = 0, w = 0, fade = 1;
  // a piece of the bird from A to B (offsets from its body, m) with breadth along the vector c,
  // flattened onto its depth: (dx, dy, dz) at depth D looks like (dx + u dz, dy + w dz) there
  const seg = (ax, ay, az, qx, qy, qz, cx, cy, cz, col, a = 1, minW = thin) => {
    const lx = (qx - ax) + u * (qz - az), ly = (qy - ay) + w * (qz - az), len = Math.hypot(lx, ly) || 1e-4;
    const px = cx + u * cz, py = cy + w * cz, wide = Math.abs(lx * py - ly * px) / len;
    set(B.packed, i++, bx + (ax + qx) / 2, by + (ay + qy) / 2, bz + (az + qz) / 2, Math.max(len * 0.32, thin), Math.max(wide * 0.5, minW), 0.05 * Sp, col[0], col[1], col[2], a * fade, Math.atan2(ly, lx), SHARP);
  };
  // a flap now? (0 if not; else 0..1 through the stroke). On the beat clock: a few beats in each
  // bird's own scattering, the stroke taking the beat. Without one: now and then, on its own time.
  const flapOf = (k) => {
    if (S.chaseOn > 0.5 && S.bpm > 40) {
      const b = Math.floor(S.chase);
      return hashInts(seed, k, b) / 4294967296 < (opt.flap ?? 0.16) ? S.chase - b : 0;   // (opt.flap: the share of beats with a flap)
    }
    return 0;
  };
  return blockShow(B, (t) => {
    let any = false;
    birds.forEach((o, k) => {
      i = k * PER;
      // round the thermal; after its time to leave, on along the tangent, gliding off and climbing
      const tl = Math.max(0, t - o.leave), tc = t - tl, th = o.th + o.om * tc;
      const cx = cx0 + drift * t, cyy = cy0 + o.h + (opt.d ? 0.15 : 0.8) * t;
      let x = cx + o.R * Math.cos(th), z = -D + o.dz + o.R * Math.sin(th);
      let fx = -Math.sin(th) * Math.sign(o.om), fz = Math.cos(th) * Math.sign(o.om);       // heading
      x += fx * o.v * 1.4 * tl; z += fz * o.v * 1.4 * tl;
      const y = cyy + 1.5 * tl + 0.02 * D * Math.sin(0.4 * t + o.wob);
      fade = Math.min(1, t / 2.5) * (1 - smooth01((tl - 2) / 4));
      if (fade <= 0 || z > -20) { while (i < (k + 1) * PER) hide(B.packed, i++); return; }
      any = true;
      bx = x; by = y; bz = z; const Dd = -z; u = x / Dd; w = (y - CAMERA_HEIGHT) / Dd;
      // the inner wing's way (towards the thermal's middle), banked down into the turn
      const rx = -Math.cos(th), rz = -Math.sin(th), bank = (tl > 0 ? 0.35 * Math.max(0, 1 - tl / 1.5) : 0.35) + 0.08 * Math.sin(0.7 * t + o.wob);
      const fl = flapOf(k), flap = fl ? -0.55 * Math.sin(fl * 6.283) * (fl < 0.5 ? 1 : 0.6) : 0;   // tips down on the beat, then back up
      const L = Sp * 0.5;
      // body, head, tail along the heading (fy: a little nose-down)
      const fy = -0.04;
      seg(-0.22 * Sp * fx, -0.22 * Sp * fy, -0.22 * Sp * fz, 0.2 * Sp * fx, 0.2 * Sp * fy, 0.2 * Sp * fz, rx * 0.06 * Sp, 0, rz * 0.06 * Sp, K.body);
      if (K.neck) {
        seg(0.15 * Sp * fx, 0, 0.15 * Sp * fz, 0.4 * Sp * fx, -0.02 * Sp, 0.4 * Sp * fz, 0, 0.012 * Sp, 0, K.head);
        seg(0.4 * Sp * fx, -0.02 * Sp, 0.4 * Sp * fz, 0.52 * Sp * fx, -0.03 * Sp, 0.52 * Sp * fz, 0, 0.008 * Sp, 0, K.neck);   // the bill
        seg(-0.2 * Sp * fx, -0.01 * Sp, -0.2 * Sp * fz, -0.5 * Sp * fx, -0.03 * Sp, -0.5 * Sp * fz, 0, 0.008 * Sp, 0, K.neck);   // the legs trailing
      } else {
        seg(0.17 * Sp * fx, 0.005 * Sp, 0.17 * Sp * fz, 0.27 * Sp * fx, -0.005 * Sp, 0.27 * Sp * fz, rx * 0.04 * Sp, 0, rz * 0.04 * Sp, K.head);
        if (K.ruff) seg(0.12 * Sp * fx, 0, 0.12 * Sp * fz, 0.17 * Sp * fx, 0, 0.17 * Sp * fz, rx * 0.06 * Sp, 0, rz * 0.06 * Sp, K.ruff);
      }
      if (K.fork) {
        const tl2 = 0.36 + 0.07 * K.fork, sp2 = 0.06 * K.fork, tw = 0.04 * Math.sin(0.9 * t + o.wob);   // (the tail twists as it steers)
        seg(-0.18 * Sp * fx, 0, -0.18 * Sp * fz, -0.3 * Sp * fx, 0, -0.3 * Sp * fz, rx * 0.05 * Sp, 0, rz * 0.05 * Sp, K.tail);
        for (const sd of [-1, 1]) seg(-0.27 * Sp * fx, 0, -0.27 * Sp * fz, -tl2 * Sp * fx + sd * rx * sp2 * Sp, sd * tw * Sp, -tl2 * Sp * fz + sd * rz * sp2 * Sp, rx * 0.028 * Sp, 0, rz * 0.028 * Sp, K.tail);
      }
      else seg(-0.2 * Sp * fx, 0, -0.2 * Sp * fz, -0.4 * Sp * fx, 0, -0.4 * Sp * fz, rx * 0.1 * Sp, 0, rz * 0.1 * Sp, K.tail);
      // the wings: inner (side 1) and outer (-1); each an arm, a hand and the fingers at its tip
      for (const side of [1, -1]) {
        const b = side * bank, ang = K.dh + flap;                                            // (the inner wing banked down)
        const sx = side * rx * Math.cos(b), sz = side * rz * Math.cos(b), sy = -Math.sin(b);
        const lift = Math.sin(ang);
        const at = (f, back = 0) => [sx * L * f - fx * back * Sp, (sy + lift) * L * f, sz * L * f - fz * back * Sp];
        const sweep = K.wrist ? 0.1 * K.wrist : 0.03;
        const s0 = at(0.05), s1 = at(0.5, 0.01), s2 = at(0.86, sweep), ch = K.chord * Sp;
        seg(...s0, ...s1, fx * ch, 0, fz * ch, K.wing);
        if (K.band) seg(...at(0.08, 0.35 * K.chord), ...at(0.8, 0.36 * K.chord + sweep), fx * ch * 0.3, 0, fz * ch * 0.3, K.band, 0.9);   // the pale (or dark) trailing edge
        seg(...s1, ...s2, fx * ch * 0.75, 0, fz * ch * 0.75, K.wing);
        if (K.window) seg(...at(0.56, 0.3 * K.chord + sweep * 0.3), ...at(0.84, 0.32 * K.chord + sweep), fx * ch * 0.42, 0, fz * ch * 0.42, K.window, 0.95);   // the pale window in the hand
        for (let f = 0; f < K.fingers; f++) {                                                // the fingers, splayed at the tip
          const g = (f - (K.fingers - 1) / 2) / K.fingers, tipA = at(0.8, sweep + 0.06 * g * K.chord * 4), tipB = at(1.04 - 0.08 * Math.abs(g), sweep + 0.3 * g * K.chord * 4 + 0.02);
          seg(...tipA, ...tipB, fx * ch * 0.06, 0, fz * ch * 0.06, K.tip, 0.85, thin * 0.5);
        }
      }
      while (i < (k + 1) * PER) hide(B.packed, i++);
    });
    touched(B.mesh, B.packed);
    return t < DUR + 6 && (any || t < 3);
  });
}
