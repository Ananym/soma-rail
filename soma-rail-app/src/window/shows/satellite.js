// A satellite crossing the night sky: a steady point of light going slowly in a straight line
// among the stars, which fades and reddens a little as it passes into the earth's shadow, partway
// across. Style 'flare': a glint off its panels, two seconds of a bright star swelling and going,
// its peak on a beat when there is a tempo. Style 'train': a string of twenty or so in a line, one
// after another, each going out at the same place in the sky as it reaches the shadow. In the eye's
// frame (it is far beyond anything that slides) and made of lights; tiny.
export const name = 'satellite';
export function make(T, rng, ctx, strength, opt = {}) {
  const { S, set, hide, block, blockShow, touched, smooth01, CAMERA_HEIGHT } = T;
  const flare = opt.style === 'flare', train = opt.style === 'train';
  const n = train ? Math.max(4, Math.round(opt.n || 18 + 6 * rng())) : 1;
  const D = 1800, px = D * 0.0021, W = ctx.tanHalfH * D, H = ctx.tanHalfV * D;
  const DUR = 20 + 10 * rng();
  // its line across the sky: from near one side to (beyond) the other, high up, at a slant
  const dir = rng() < 0.5 ? 1 : -1;
  const ya = CAMERA_HEIGHT + H * (0.45 + 0.5 * rng()), yb = CAMERA_HEIGHT + H * (0.3 + 0.6 * rng());
  const xa = -dir * W * (0.95 + 0.2 * rng()), xb = dir * W * 1.15;
  const span = Math.hypot(xb - xa, yb - ya), ux = (xb - xa) / span, uy = (yb - ya) / span;
  const shadow = span * (0.6 + 0.3 * rng()), v = shadow / DUR;   // how far along it goes into the shadow (it never makes the far edge), and its speed
  const gap = train ? 20 + 8 * rng() : 0;                        // the train's spacing, m (some 7 px)
  // the flare: its peak at about the middle of its run, moved onto a beat if there is a tempo
  const beatLen = S.bpm > 40 && S.chaseOn > 0.5 ? 60 / S.bpm : 0;
  let tF = DUR * (0.3 + 0.35 * rng());
  if (beatLen) tF += (Math.round(S.chase + tF / beatLen) - S.chase) * beatLen - tF;
  const chase0 = S.chase;
  const B = block(n + (flare ? 1 : 0));
  let tw = 0, lastT = 0;
  return blockShow(B, (tPlain, moved, pinned) => {
    // the flare's clock, nudged onto the beat clock while it is to be believed (as the fireworks')
    if (pinned || !beatLen) tw = tPlain;
    else {
      const dt = Math.max(0, tPlain - lastT);
      tw += dt;
      if (S.chaseOn > 0.5) { let e = (S.chase - chase0) * beatLen - tw; e -= Math.round(e / beatLen) * beatLen; tw += e * Math.min(1, dt * 2); }
    }
    lastT = tPlain;
    const t = tPlain, env = smooth01(t / 3);
    const fl = flare ? Math.exp(-(((tw - tF) / 0.5) ** 2)) : 0;   // two seconds, all told
    for (let k = 0; k < n; k++) {
      const s = v * t - k * gap;                                  // how far along its line
      const lit = smooth01((shadow - s) / (0.08 * span));          // into the shadow over the last few seconds
      if (s < -0.1 * span || lit <= 0) { hide(B.packed, k); continue; }
      const x = xa + ux * s, y = ya + uy * s, w = train ? 0.85 + 0.15 * Math.sin(k * 2.7) : 1;
      // white in the sun, warmer as the sunlight that reaches it goes red through the air at the edge of the shadow
      const r = 1.0, g = 0.98 - 0.25 * (1 - lit), b = 0.94 - 0.5 * (1 - lit);
      set(B.packed, k, x, y, -D, px * (0.8 + 2.2 * fl), px * (0.8 + 2.2 * fl), px, r, g, b, env * w * (0.25 + 0.6 * lit) * (train ? 0.9 : 1) + 0.4 * fl);
    }
    if (flare) {                                                   // the flare's glow round it
      const s = v * t, x = xa + ux * s, y = ya + uy * s;
      if (fl > 0.01) set(B.packed, n, x, y, -D + 1, px * 7 * fl + px, px * 7 * fl + px, px, 1.0, 0.98, 0.92, 0.35 * fl);
      else hide(B.packed, n);
    }
    touched(B.mesh, B.packed);
    return t < 45 && v * t - (n - 1) * gap < shadow + 0.01 * span;   // until the last of them is in the shadow
  });
}
