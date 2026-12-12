// A helicopter crossing a few hundred metres out, a hundred metres up: it comes in from one side,
// often slows to hover a moment (and so slides back with the land), then dips its nose and goes.
// By day a small dark body with a blurred rotor disc, tail boom and skids; by night its lamps: red
// and green at its sides, white at the tail, and a red beacon that blinks on the beat when there is
// a tempo (on its own second when there is not). Style 'searchlight': by night a beam swept over the
// ground below it, a pool of light where it lands. Set in the land.
export const name = 'helicopter';
const LIVERIES = [[0.09, 0.09, 0.1], [0.7, 0.1, 0.08], [0.1, 0.18, 0.42], [0.78, 0.62, 0.08], [0.2, 0.22, 0.2]];
export function make(T, rng, ctx, strength, opt = {}) {
  const { S, sky, set, hide, block, blockShow, touched, smooth01, fract, CAMERA_HEIGHT } = T;
  const search = opt.style === 'searchlight', from = S.travelled, sp = Math.max(4, ctx.pace);
  const dir = rng() < 0.7 ? 1 : -1;                              // mostly the train's way: it stays longer in view
  const D = (dir > 0 ? 240 : 380) + 180 * rng(), W = ctx.tanHalfH * D, s = 1.35 * (1 + D / 900), px = D * 0.0021;
  const hover = rng() < 0.65, h = 55 + 55 * rng(), col = LIVERIES[Math.floor(rng() * LIVERIES.length)];
  const g = (x) => ctx.terrain.height(from + x, D);
  // Its speed over the ground, traced once: in, slowing to a hover (or not), then away and climbing.
  // dir 1: it gains on the train by `rel` m/s; dir -1: it flies at the land's speed the other way.
  const rel = 26 + 10 * rng(), vIn = dir > 0 ? sp + rel : -(14 + 8 * rng());
  const tHov = hover ? (dir > 0 ? (W * 1.0) / rel : 3.5) : 1e9, HOLD = 2.5 + 2 * rng();
  const DT = 0.05, path = [];
  {
    let x = dir > 0 ? -W - 12 * s : W + 12 * s, y = 0, vx = vIn, vy = 0;
    for (let i = 0; i <= 900; i++) {
      const t = i * DT;
      path.push([x, y, vx]);
      const target = t < tHov - 1.5 ? vIn : t < tHov + HOLD ? 0 : vIn * 1.25;
      vx += (target - vx) * Math.min(1, DT / 1.1);
      vy = t > tHov + HOLD ? Math.min(4, vy + 1.2 * DT) : 0;
      x += vx * DT; y += vy * DT;
    }
  }
  const at = (t) => { const f = Math.min(899.99, Math.max(0, t / DT)), i = Math.floor(f), a = f - i; return path[i].map((v, k) => v + (path[i + 1][k] - v) * a); };
  const sweepPh = rng() * 6.283;
  const BEAM = search ? 12 : 0, N = 22 + BEAM + 2;
  const B = block(N);
  return blockShow(B, (t, moved) => {
    B.mesh.position.x = -moved;
    const lt = sky.lightTint, lum = 0.3 * lt.r + 0.59 * lt.g + 0.11 * lt.b, dark = 1 - smooth01((lum - 0.35) / 0.25);
    const [x, climb, vx] = at(t), ax = (at(t + 0.1)[2] - vx) / 0.1;
    const gy = (g(x - 50) + g(x) + g(x + 50)) / 3;                 // it holds its height over the lie of the land, not every bump
    const yMax = CAMERA_HEIGHT + ctx.tanHalfV * D * 0.8;
    const y = Math.min(yMax, gy + h + climb) + 0.6 * Math.sin(1.3 * t), z = -D;
    const fade = Math.min(1, t / 0.8) * Math.min(1, Math.max(0, (34 - t) / 1));
    // it noses down to gain speed and rears to lose it
    const pitch = -Math.max(-0.2, Math.min(0.3, 0.02 * ax * dir + 0.003 * Math.abs(vx)));   // (negative: nose down)
    const cp = Math.cos(pitch), sn = Math.sin(pitch);
    const P = (dx, dy) => [x + (dx * cp - dy * sn) * s * dir, y + (dx * sn + dy * cp) * s];   // dx forward, dy up, in its own frame
    let i = 0;
    const put = (dx, dy, sx, sy, sz, c, a, rot = 0, dz = 0) => { const [px_, py] = P(dx, dy); set(B.packed, i++, px_, py, z + dz, sx * s, sy * s, sz * s, c[0], c[1], c[2], a * fade, dir * (rot + pitch)); };
    const dk = [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55], glass = [0.06, 0.07, 0.09];
    put(0.6, 0, 1.9, 0.95, 1.0, col, 1);                             // the cabin
    put(1.6, 0.15, 0.75, 0.6, 0.7, glass, 1, -0.5, 0.3);              // the canopy, raked
    put(-0.9, 0.35, 1.3, 0.55, 0.8, dk, 1);                           // the engine housing
    for (let k = 0; k < 4; k++) put(-2.4 - 1.35 * k, 0.4 + 0.08 * k, 0.75, Math.max(0.2, px / s * 0.8), 0.2, k < 2 ? col : dk, 1);   // the tail boom
    put(-7.6, 1.0, 0.35, 0.9, 0.15, col, 1, 0.35);                    // the fin
    put(-7.7, 0.55, 0.85, 0.85, 0.05, [0.4, 0.41, 0.43], 0.35 + 0.15 * Math.sin(40 * t));   // the tail rotor, a blur
    put(0.5, -1.35, 1.9, Math.max(0.07, px / s * 0.6), 0.6, [0.12, 0.12, 0.13], 1);   // the skids
    put(1.2, -1.05, 0.08, 0.3, 0.08, [0.12, 0.12, 0.13], 1); put(-0.3, -1.05, 0.08, 0.3, 0.08, [0.12, 0.12, 0.13], 1);
    put(-0.1, 1.05, 0.12, 0.3, 0.12, [0.15, 0.15, 0.16], 1);          // the mast
    // the main rotor: a flat, faint disc (seen from below it is an ellipse), and a blade's flicker across it
    put(-0.1, 1.3, 5.4, 0.08, 5.4, [0.3, 0.31, 0.33], 0.28);
    const bl = Math.abs(Math.cos(23 * t));
    put(-0.1, 1.32, 5.4 * bl + 0.3, Math.max(0.07, px / s * 0.5), 0.3, [0.16, 0.16, 0.17], 0.55);
    put(-0.1, 1.33, 0.3, Math.max(0.07, px / s * 0.5), 5.4 * (1 - bl) + 0.3, [0.16, 0.16, 0.17], 0.45);
    // the lamps (lights, so they keep their colour at night): the near side's in front, the far
    // side's behind and dimmer; flying right we see its starboard (green) side
    const lp = Math.max(px / s * 1.4, 0.3), on = 0.35 + 0.65 * dark;
    const near = dir > 0 ? [0.2, 1.0, 0.35] : [1.0, 0.12, 0.08], far = dir > 0 ? [1.0, 0.12, 0.08] : [0.2, 1.0, 0.35];
    put(0.4, -0.15, lp, lp, lp, near, on, 0, 1.4 * s);
    put(0.4, -0.15, lp * 0.8, lp * 0.8, lp, far, on * 0.45, 0, -1.4 * s);
    put(-8.1, 0.7, lp, lp, lp, [1.0, 1.0, 0.96], on);                   // the tail lamp
    // the beacon: on each beat while there is a tempo to believe, else on its own second
    const blink = S.chaseOn > 0.5 && S.bpm > 40 ? fract(S.chase) < 0.16 : t % 1.05 < 0.14;
    put(-0.6, -0.95, lp * 1.3, lp * 1.3, lp, [1.0, 0.1, 0.06], blink ? 1 : 0.05, 0, 1);
    put(-0.6, -0.95, lp * 4, lp * 4, lp, [1.0, 0.15, 0.1], blink ? 0.25 * dark : 0, 0, 0.9);
    while (i < 22) hide(B.packed, i++);
    // the searchlight: a beam from under the nose to the ground, swept slowly round below it, and
    // the pool where it lands (only by night: by day it cannot be seen)
    if (search) {
      const [lx, ly] = P(1.6, -0.9);
      const tx = x + 35 * Math.sin(0.45 * t + sweepPh) + 0.5 * vx, tdz = 60 + 45 * (0.5 + 0.5 * Math.sin(0.31 * t + 2 * sweepPh));
      const tz = z + tdz, ty = ctx.terrain.height(from + tx, D - tdz) + 0.3, R = 7 + 0.06 * Math.hypot(tx - lx, ty - ly);
      const a0 = dark * fade;
      for (let k = 0; k < BEAM; k++) {
        const f = (k + 0.5) / BEAM, bx = lx + (tx - lx) * f, by = ly + (ty - ly) * f, bz = z + (tz - z) * f;
        const segLen = Math.hypot(tx - lx, ty - ly, tz - z) / BEAM;
        set(B.packed, i++, bx, by, bz, Math.max(0.5, R * f * 0.8), segLen * 0.9, Math.max(0.5, R * f * 0.8), 1.0, 0.97, 0.88, a0 * (0.1 - 0.04 * f), Math.atan2(ty - ly, tx - lx) - 1.5708);
      }
      set(B.packed, i++, tx, ty, tz, R * 1.1, 0.4, R * 0.9, 1.0, 0.97, 0.86, 0.6 * a0);
      set(B.packed, i++, tx, ty + 0.5, tz, R * 2.1, 1.2, R * 1.8, 1.0, 0.95, 0.82, 0.14 * a0);
    } else { hide(B.packed, i++); hide(B.packed, i++); }
    touched(B.mesh, B.packed);
    const e = x - moved;                                           // where it is in the window
    return t < 35 && (t < 3 || Math.abs(e) < W + 20 * s);
  });
}
