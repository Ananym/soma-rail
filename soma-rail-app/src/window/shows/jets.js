// A display team by day: five to nine jets in tight formation trailing coloured smoke (red, white
// and blue; style 'tricolore' green, white and red) cross the middle distance fast, come back the
// other way higher up, and then come in a third time and break: on the downbeat of a bar the
// formation bursts upward in a fan, each jet pulling round on its own arc, the smoke curving after
// them. Every pass crosses the window's edge on a beat, the smoke is beaded thicker on every beat (so
// the trails carry the beat after the jets have gone), puffs out with the kick at the jets' tails, and
// the wingtip strobes flash with the hats. Style 'pair': two jets, one pass, a thin white trail (or
// none, opt.smoke=0), further off: the quiet version, for an ambient show.
// In the eye's frame (they are fast and far): x is metres right of the eye. A trail is laid from the
// path function, never stored: each puff is where its jet was a moment ago, carried back by the
// train's speed since (the smoke hangs in the air while the land slides by), sagging and spreading.
// The jets are drawn larger than life, with a floor on their size, so they never shrink to nothing.
export const name = 'jets';
const STYLES = {
  arrows: { smoke: [[0.8, 0.1, 0.08], [0.8, 0.8, 0.8], [0.1, 0.22, 0.7]], body: [0.4, 0.07, 0.06] },
  tricolore: { smoke: [[0.1, 0.52, 0.22], [0.8, 0.8, 0.8], [0.76, 0.1, 0.08]], body: [0.16, 0.24, 0.42] },
  pair: { smoke: [[0.78, 0.78, 0.78]], body: [0.2, 0.21, 0.23], pair: true },
};

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, set, hide, fract, CAMERA_HEIGHT } = T;
  const K = STYLES[opt.style] || STYLES.arrows, pair = !!K.pair;
  const n = Math.max(1, Math.min(11, opt.n || (pair ? 2 : rng() < 0.25 + 0.5 * Math.min(1, strength) ? 9 : rng() < 0.6 ? 7 : 5)));
  const smoke = opt.smoke == null ? 1 : +opt.smoke;
  const D = pair ? 750 + 450 * rng() : 360 + 200 * rng();
  const W = ctx.tanHalfH * D, px = D * 0.0021, top = CAMERA_HEIGHT + ctx.tanHalfV * (1 + ctx.shift) * D;
  const L = Math.max(17, 0.042 * D);    // a jet's length as drawn (about 12 m in life): forty-odd pixels
  const v = 185 + 25 * rng(), sp0 = Math.max(0, ctx.pace);
  // clear of the ground under the passes (and of any hill in front of it) and low in the sky
  let gMax = -1e9;
  for (let k = -4; k <= 4; k++) gMax = Math.max(gMax, ctx.terrain.height(S.travelled + (k / 4) * W, D), ctx.terrain.height(S.travelled + (k / 4) * W * 0.6, D * 0.6));
  // The formation, seen from the side: an arrow, the lead at its point and the rest stepped back and
  // up or down from it. The upper ones smoke the first colour, the middle the second, the lower the third.
  const slots = [];
  for (let k = 0; k < n; k++) {
    if (pair) { slots.push({ back: k * 1.7 * L, up: -k * 0.4 * L, z: k * 8, ord: k ? -1 : 1, c: 0 }); continue; }
    const r = Math.ceil(k / 2), side = k === 0 ? 0 : k % 2 ? 1 : -1, rMax = Math.ceil((n - 1) / 2) || 1;
    slots.push({ back: r * 1.15 * L, up: side * r * 0.38 * L, z: side * r * 5, ord: (side * r) / rMax, c: r <= 1 ? 1 : side > 0 ? 0 : 2 });
  }
  const backMax = Math.max(...slots.map((s) => s.back)), m = 1.2 * L + 20, E = W + m + backMax;   // E: the jets are drawn while within E of the middle
  // (the lowest jet of the formation over the hedgerows' and woods' tops too: alt(f) is the lead's height)
  const floor = Math.max(CAMERA_HEIGHT + 0.06 * (top - CAMERA_HEIGHT), gMax + 0.04 * D + 12) + Math.max(0, ...slots.map((s) => -s.up));
  const alt = (f) => floor + Math.max(0.05 * D, top - floor) * f;

  // The timing: each pass crosses the window's edge on a beat, and the break falls on the first beat
  // of a bar. With a tempo, beats and bars are counted on the director's beat clock (chase0 is where it
  // stood when the show began; a bar is taken as eight beats above 166 bpm); without, on a steady 120.
  const tempo = S.bpm > 40 && S.chaseOn > 0.5, beatLen = tempo ? 60 / S.bpm : 0.5, chase0 = tempo ? S.chase : 0;
  const perBar = beatLen < 0.36 ? 8 : 4;
  const nextBar = (tm, per = perBar) => (Math.ceil((chase0 + tm / beatLen) / per - 1e-6) * per - chase0) * beatLen;
  const dir1 = rng() < 0.5 ? 1 : -1, vx = (dir) => dir * v - sp0;   // speed across the window: its own, less the train's
  const passes = [];
  {
    const p1 = { dir: dir1, y: alt(pair ? 0.25 + 0.3 * rng() : 0.08 + 0.14 * rng()), x0: -dir1 * W };
    p1.t0 = nextBar(m / Math.abs(vx(p1.dir)) + 0.2, perBar / 4);
    passes.push(p1);
    if (!pair) {
      const end = (p) => p.t0 + (W + E + backMax) / Math.abs(vx(p.dir));   // when its last jet has gone
      const p2 = { dir: -dir1, y: alt(0.3 + 0.18 * rng()), x0: dir1 * W };
      p2.t0 = nextBar(end(p1) + 0.2 + (E - W) / Math.abs(vx(p2.dir)), perBar / 4);   // (on a beat: they come straight back)
      passes.push(p2);
      // the break: the lead is a little short of the middle on the bar; it came in from the edge before it
      const p3 = { dir: dir1, y: alt(0.02 + 0.07 * rng()), xB: -dir1 * 0.12 * W, brk: true };
      p3.t0 = nextBar(end(p2) + 0.2 + (E - 0.12 * W) / Math.abs(vx(p3.dir)));   // (t0: the break)
      passes.push(p3);
    }
  }
  const brk = passes[2], tB = brk ? brk.t0 : 1e9;
  // each jet's pull-up at the break: from level flight round to its own heading in the fan
  const turns = slots.map((s) => {
    const ph0 = dir1 > 0 ? 0 : Math.PI, ph1 = Math.PI / 2 + dir1 * 1.25 * s.ord, Tt = 1.3 + 0.35 * Math.abs(s.ord);
    return { ph0, ph1, Tt, w: (ph1 - ph0) / Tt };
  });
  // Where jet k is at time t: [x, y, heading, dir] in the eye's frame, or null when it is not about.
  function at(k, t) {
    const s = slots[k];
    if (brk && t >= tB - (E - 0.12 * W) / Math.abs(vx(brk.dir))) {
      const x0 = brk.xB - brk.dir * s.back, y0 = brk.y + s.up, tau = t - tB;
      if (tau < 0) return [x0 + vx(brk.dir) * tau, y0, turns[k].ph0, brk.dir];
      const q = turns[k], ta = Math.min(tau, q.Tt), ph = q.ph0 + q.w * ta, R = v / q.w;
      const x = x0 + R * (Math.sin(ph) - Math.sin(q.ph0)) + v * (tau - ta) * Math.cos(q.ph1) - sp0 * tau;
      const y = y0 + R * (Math.cos(q.ph0) - Math.cos(ph)) + v * (tau - ta) * Math.sin(q.ph1);
      return y > top + 0.6 * D ? null : [x, y, ph, brk.dir];
    }
    for (let p = passes.length - 1; p >= 0; p--) {
      const P = passes[p];
      if (P.brk || t < P.t0 - (E - W) / Math.abs(vx(P.dir))) continue;
      const x = P.x0 + vx(P.dir) * (t - P.t0) - P.dir * s.back;
      if (Math.abs(x) > E) return null;
      return [x, P.y + s.up + 0.004 * D * Math.sin(0.8 * (t - P.t0)), P.dir > 0 ? 0 : Math.PI, P.dir];
    }
    return null;
  }
  const TRAIL = pair ? 3.5 : 4.6, M = pair ? 16 : 26, DA = TRAIL / M;   // seconds of smoke, puffs along it
  const END = (brk ? tB + 1.8 - 0.2 * TRAIL : passes[0].t0 + (W + E + backMax) / Math.abs(vx(dir1))) + TRAIL;
  const NB = pair ? 6 : 10, PER = 5 + M + NB;                   // (NB: the beads a trail can carry)
  const thick = (a) => (pair ? 0.5 + 0.9 * a : 1.4 + 2.6 * a);   // a trail's thickness (one sd, m) at age a
  const fade = (a) => smoke * (pair ? 0.55 : 0.85) * Math.max(0, 1 - a / TRAIL) ** 1.3;
  const pts = new Float64Array((M + 1) * 2), ok = new Uint8Array(M + 1);

  // The show's clock, kept on the beat as makeFireworks keeps its own (held for a still: the plain clock).
  let tw = 0, lastT = 0;
  const B = T.block(n * PER);
  return T.blockShow(B, (tPlain, moved, pinned) => {
    if (pinned || !tempo) tw = tPlain;
    else {
      const dt = Math.max(0, tPlain - lastT);
      tw += dt;
      if (S.chaseOn > 0.5) { let e = (S.chase - chase0) * beatLen - tw; e -= Math.round(e / beatLen) * beatLen; tw += e * Math.min(1, dt * 5); }
    }
    lastT = tPlain;
    const t = tw, kick = S.beatBig, hat = S.beatSmall, drift = S.speed;
    for (let k = 0; k < n; k++) {
      let i = k * PER;
      const s = slots[k], col = K.smoke[s.c % K.smoke.length], z = -D + s.z, J = at(k, t);
      // the jet: fuselage, wing, fin, canopy, and a strobe on the fin
      if (!J) for (let j = 0; j < 5; j++) hide(B.packed, i++);
      else {
        const [x, y, ph, dir] = J, fx = Math.cos(ph), fy = Math.sin(ph), ux = -dir * fy, uy = dir * fx, b = K.body;
        const thin = Math.max(0.075 * L, px * 0.9);
        set(B.packed, i++, x, y, z, 0.5 * L, thin, 0.1 * L, b[0], b[1], b[2], 1, ph);
        set(B.packed, i++, x - 0.05 * L * fx - 0.02 * L * ux, y - 0.05 * L * fy - 0.02 * L * uy, z + 0.5, 0.27 * L, Math.max(0.035 * L, px * 0.6), 0.1 * L, b[0] * 0.6, b[1] * 0.6, b[2] * 0.6, 1, ph);
        set(B.packed, i++, x - 0.38 * L * fx + 0.13 * L * ux, y - 0.38 * L * fy + 0.13 * L * uy, z, 0.1 * L, Math.max(0.1 * L, px * 0.8), 0.05 * L, b[0], b[1], b[2], 1, ph - dir * 0.5);
        set(B.packed, i++, x + 0.2 * L * fx + 0.065 * L * ux, y + 0.2 * L * fy + 0.065 * L * uy, z + 0.3, 0.1 * L, Math.max(0.035 * L, px * 0.6), 0.05 * L, 0.5, 0.56, 0.62, 1, ph);
        const st = hat > 0.5 ? (ctx.dusk ? 1 : 0.7) : 0;
        if (st) set(B.packed, i++, x - 0.42 * L * fx + 0.22 * L * ux, y - 0.42 * L * fy + 0.22 * L * uy, z + 1, px * 1.6, px * 1.6, px, 1.0, 1.0, 1.0, st);
        else hide(B.packed, i++);
      }
      // the smoke: where the jet was DA, 2 DA ... ago, carried back with the air past the train
      for (let j = 0; j <= M; j++) {
        const a = j * DA, P = smoke > 0 && t - a >= 0 ? at(k, t - a) : null;
        ok[j] = P ? 1 : 0;
        if (P) {
          const back = j ? 0 : 0.5 * L;                          // (the newest puff from the jet's tail)
          pts[j * 2] = P[0] - back * Math.cos(P[2]) - drift * a + 1.5 * a;
          pts[j * 2 + 1] = P[1] - back * Math.sin(P[2]) - 0.7 * a * a;
        }
      }
      for (let j = 0; j < M; j++) {
        if (!ok[j] || !ok[j + 1]) { hide(B.packed, i++); continue; }
        const a = (j + 0.5) * DA, te = t - a;
        const x0 = pts[j * 2], y0 = pts[j * 2 + 1], x1 = pts[j * 2 + 2], y1 = pts[j * 2 + 3], len = Math.hypot(x1 - x0, y1 - y0);
        // thicker at the tail with the kick now, and a great puff where they broke
        const puff = a < 0.8 ? 1 + 2 * kick * (1 - a / 0.8) : 1, burst = Math.abs(te - tB) < 0.3 ? 1.8 : 1;
        const w = Math.max(px * 0.8, thick(a) * puff * burst);
        set(B.packed, i++, (x0 + x1) / 2, (y0 + y1) / 2, z - 1, 0.5 * len + 0.6 * w, w, w, col[0], col[1], col[2], Math.min(1, fade(a) * (1 + 0.3 * (puff - 1))), Math.atan2(y1 - y0, x1 - x0));
      }
      // a bead of thicker smoke on every beat, bigger on the first of a bar: laid where the jet was
      // when the beat fell, so the trails carry the beat on after the jets have gone
      const bNow = Math.floor(chase0 + t / beatLen);
      for (let j = 0; j < NB; j++) {
        const bb = bNow - j, te = (bb - chase0) * beatLen, a = t - te, P = smoke > 0 && te >= 0 && a < TRAIL ? at(k, te) : null;
        if (!P) { hide(B.packed, i++); continue; }
        const w = Math.max(px * 1.2, thick(a) * ((bb % perBar + perBar) % perBar === 0 ? 2.2 : 1.7)) * (a < 0.3 ? 0.5 + a / 0.6 : 1);
        set(B.packed, i++, P[0] - drift * a + 1.5 * a, P[1] - 0.7 * a * a, z - 0.5, w * 1.5, w, w, col[0], col[1], col[2], Math.min(1, 0.95 * fade(a)), P[2]);
      }
    }
    T.touched(B.mesh, B.packed);
    return t < END;
  });
}
