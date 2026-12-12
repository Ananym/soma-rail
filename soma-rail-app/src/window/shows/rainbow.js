// A rainbow standing over the far country after a shower: the seven bands on an arc 42 degrees
// round the point opposite the sun (below the horizon, as far below as the sun is up), so with the
// sun at twenty to thirty-five degrees it spans most of the window; a fainter secondary bow outside
// it at 51 degrees, its colours the other way round. It fades in over several seconds, holds and
// fades out; along its length it is patchy as the rain is, fainter towards the top or with one foot
// gone to nothing. Soft lights at low opacity, so they tint the sky rather than paint over it. In
// the eye's frame (it is at no distance at all, and does not slide), with only a slow drift of its
// patches; its brightness lifts a little with the melody (S.mid). By day; at dusk it goes warm.
export const name = 'rainbow';
const BANDS = [[1.0, 0.16, 0.1], [1.0, 0.48, 0.08], [1.0, 0.9, 0.2], [0.3, 1.0, 0.3], [0.2, 0.62, 1.0], [0.32, 0.3, 1.0], [0.68, 0.3, 1.0]];
const BAND_A = [1, 0.95, 0.9, 0.85, 0.75, 0.55, 0.5];          // the blue end is fainter
export function make(T, rng, ctx, strength, opt = {}) {
  const { S, sky, set, hide, block, blockShow, touched, smooth01, CAMERA_HEIGHT } = T;
  const deg = Math.PI / 180;
  const D = 1500;                                                // (the plane it is drawn on: in front of the far hills, behind the near land)
  const e = (20 + 15 * rng()) * deg;                             // the sun's height
  const az = (rng() - 0.5) * 30 * deg;                           // where the antisolar point is, right of the middle of the window
  const DUR = 25 + 15 * rng(), IN = 6 + 2 * rng(), OUT = 8;
  const kind = opt.style || (rng() < 0.5 ? 'foot' : 'top');      // which way it is patchy
  const footSide = rng() < 0.5 ? -1 : 1, ph1 = rng() * 6.283, ph2 = rng() * 6.283;
  // the antisolar direction, and two directions square to it (u1 level, u2 upward)
  const A = [Math.sin(az) * Math.cos(e), -Math.sin(e), -Math.cos(az) * Math.cos(e)];
  let u1 = [-A[2], 0, A[0]]; { const l = Math.hypot(u1[0], u1[2]); u1 = [u1[0] / l, 0, u1[2] / l]; }
  let u2 = [u1[1] * A[2] - u1[2] * A[1], u1[2] * A[0] - u1[0] * A[2], u1[0] * A[1] - u1[1] * A[0]];
  if (u2[1] < 0) u2 = u2.map((v) => -v);
  // the point of the plane z = -D seen at angle rho from A, at angle phi round it (phi 90 degrees: the top)
  const at = (rho, phi) => {
    const c = Math.cos(rho), s = Math.sin(rho), cp = Math.cos(phi), sp = Math.sin(phi);
    const d = [c * A[0] + s * (cp * u1[0] + sp * u2[0]), c * A[1] + s * (cp * u1[1] + sp * u2[1]), c * A[2] + s * (cp * u1[2] + sp * u2[2])];
    if (-d[2] < 0.15) return null;
    const k = D / -d[2];
    return { x: d[0] * k, y: CAMERA_HEIGHT + d[1] * k, el: Math.asin(d[1]), az: Math.atan2(d[0], -d[2]) };
  };
  // Every splat is laid out once: a list of the bows' pieces that fall in the window.
  const list = [], hw = Math.atan(ctx.tanHalfH) + 4 * deg, hv = Math.atan(ctx.tanHalfV) + 4 * deg;
  const bow = (rho0, step, stepPhi, alpha, outer) => {
    for (let phi = -40 * deg; phi < 220 * deg; phi += stepPhi) {
      for (let b = 0; b < 7; b++) {
        const rho = rho0 + (outer ? b : -b) * step;             // primary: red outside; secondary: red inside
        const p = at(rho, phi), q = at(rho, phi + stepPhi), r = at(rho + step, phi);
        if (!p || !q || !r || p.el < -1.5 * deg || Math.abs(p.az) > hw || p.el > hv) continue;
        const ang = Math.atan2(q.y - p.y, q.x - p.x);
        list.push({ x: p.x, y: p.y, sx: Math.hypot(q.x - p.x, q.y - p.y) * 0.62, sy: Math.hypot(r.x - p.x, r.y - p.y) * 0.85, ang, b, phi, el: p.el, a: alpha * BAND_A[b] });
      }
    }
  };
  bow(42.3 * deg, 0.3 * deg, 1.5 * deg, 0.22, false);
  bow(50.4 * deg, 0.5 * deg, 2.0 * deg, 0.1, true);
  const B = block(list.length);
  return blockShow(B, (t) => {
    const lt = sky.lightTint, warm = smooth01((lt.r - lt.b) / 0.22);   // a low sun: the blue end goes and the red end glows
    const env = smooth01(t / IN) * smooth01((DUR - t) / OUT) * (1 + 0.2 * Math.max(0, Math.min(1, S.mid || 0)));
    list.forEach((o, i) => {
      // patchy along its length, the patches drifting slowly; one foot gone, or the top faint
      const patch = 0.6 + 0.4 * Math.sin(2.3 * o.phi + ph1 + 0.05 * t) * Math.sin(1.1 * o.phi + ph2 - 0.03 * t);
      const shape = kind === 'foot' ? smooth01((footSide * (Math.PI / 2 - o.phi)) / (70 * deg) + 0.8) : 1 - 0.55 * smooth01((o.el - 6 * deg) / (14 * deg));
      const foot = smooth01((o.el + 1.5 * deg) / (3 * deg));    // into the land at its feet
      const c = BANDS[o.b], wb = o.b < 3 ? 1 + 0.2 * warm : 1 - 0.6 * warm;
      const a = env * o.a * patch * shape * foot * wb;
      if (a < 0.004) { hide(B.packed, i); return; }
      set(B.packed, i, o.x, o.y, -D, o.sx, o.sy, 5, c[0], c[1], c[2], Math.min(1, a), o.ang);
    });
    touched(B.mesh, B.packed);
    return t < DUR;
  });
}
