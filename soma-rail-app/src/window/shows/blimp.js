// An airship drifting over the city or the coast, high and half a kilometre out, taking half a
// minute or so to cross the window against the land: a fat envelope built in slices (lit from above,
// shadowed below), a gondola slung under its front half, four fins at the tail. By night either it
// glows from within (style 'glow') or it carries a sign band along its side (style 'sign') whose
// lamps chase along it on the beat clock (S.chase; on its own two steps a second with no tempo), and
// a slow red beacon blinks on top. Set in the land, drifting a little with the wind.
export const name = 'blimp';
const SKINS = [
  { env: [0.78, 0.78, 0.77], band: [0.1, 0.22, 0.5], fin: [0.1, 0.22, 0.5] },    // white, a blue band
  { env: [0.7, 0.71, 0.73], band: [0.12, 0.12, 0.14], fin: [0.7, 0.71, 0.73] },  // silver
  { env: [0.8, 0.78, 0.72], band: [0.72, 0.12, 0.08], fin: [0.72, 0.12, 0.08] }, // cream, a red band
  { env: [0.76, 0.77, 0.78], band: [0.78, 0.58, 0.08], fin: [0.15, 0.3, 0.2] },  // white, a gold band
];
const SIGN_COLS = [[1.0, 0.82, 0.3], [0.35, 0.9, 1.0], [1.0, 0.35, 0.55], [0.5, 1.0, 0.45]];
export function make(T, rng, ctx, strength, opt = {}) {
  const { S, sky, set, hide, block, blockShow, touched, smooth01, fract, pick, CAMERA_HEIGHT } = T;
  const sign = opt.style ? opt.style === 'sign' : rng() < 0.6, skin = pick(rng, SKINS), lamp = pick(rng, SIGN_COLS);
  const from = S.travelled, sp = ctx.pace;
  const D = 420 + 220 * rng(), W = ctx.tanHalfH * D, s = 1 + D / 1400;   // a little larger than life, the further the more
  const L = 72 * s, R = 11 * s;                                  // length, and the envelope's greatest radius
  // its own speed over the land, chosen so it crosses the window (right to left, against the land)
  // in 30 to 45 s; at a train's speed that is a few m/s the train's way, nose to the right
  const cross = 30 + 12 * rng(), rel = (2 * W + L + 20) / cross, vx = sp - rel;
  const dir = Math.abs(vx) > 1.5 ? Math.sign(vx) : rng() < 0.5 ? 1 : -1;
  const x0 = W + L / 2 + 8;
  const g = ctx.terrain.height(from + x0, D);
  const y0 = Math.max(g + 90 * s, CAMERA_HEIGHT + ctx.tanHalfV * D * (0.4 + 0.25 * rng())), ph = rng() * 6.283;
  // the envelope: NS slices along its length, five rows down each (top lightest)
  const NS = 22, ROWS = 5, SIGNC = 24, SIGNR = 3;
  const prof = (u) => Math.sqrt(Math.max(0, 1 - u * u)) * (u > 0 ? 1 : 1 - 0.18 * u * u);   // u: 1 the nose, -1 the tail (a fuller nose)
  const N = NS * ROWS + 12 + SIGNC * SIGNR + 6;
  const B = block(N);
  return blockShow(B, (t, moved) => {
    B.mesh.position.x = -moved;
    const lt = sky.lightTint, lum = 0.3 * lt.r + 0.59 * lt.g + 0.11 * lt.b, dark = 1 - smooth01((lum - 0.35) / 0.25);
    const x = x0 + vx * t, y = y0 + 2 * Math.sin(0.22 * t + ph), z = -D;
    const pitch = 0.025 * Math.sin(0.17 * t + ph), cp = Math.cos(pitch), sn = Math.sin(pitch);
    const fade = Math.min(1, t / 1.5) * Math.min(1, Math.max(0, (55 - t) / 2));
    // P: a point in its own frame (f forward from the middle, h up) into the world
    const P = (f, h) => [x + (f * cp - h * sn) * dir, y + f * sn + h * cp];
    let i = 0;
    const put = (f, h, sx, sy, sz, c, a, rot = 0, dz = 0) => { const [px, py] = P(f, h); set(B.packed, i++, px, py, z + dz, sx, sy, sz, c[0], c[1], c[2], a * fade, dir * (rot + pitch)); };
    const glow = !sign && dark > 0.05;
    for (let k = 0; k < NS; k++) {
      const u = -1 + (2 * (k + 0.5)) / NS, r = R * prof(u), f = (u * L) / 2;
      for (let j = 0; j < ROWS; j++) {
        const hv = -0.78 + (1.56 * j) / (ROWS - 1), sh = 0.55 + 0.45 * (j / (ROWS - 1)) + (j === ROWS - 1 ? 0.06 : 0);
        let c = skin.env.map((v) => Math.min(0.8, v * sh));
        if (j === 1 && Math.abs(u) < 0.75) c = skin.band.map((v) => v * (0.85 + 0.15 * sh));   // the livery's band
        let a = 1;
        if (glow) {                                              // lit from within: a warm lantern of a thing, brightest in the middle
          const m = (1 - hv * hv * 0.6) * (1 - u * u * 0.5);
          c = [1.0, 0.9 + 0.05 * m, 0.72 + 0.1 * m]; a = dark * (0.35 + 0.4 * m) + (1 - dark);
        }
        put(f, hv * r, (L / NS) * 0.85, Math.max(0.8, r * 0.32), r * 0.8, c, a);
      }
    }
    // the fins at the tail: above and below, and the one on this side seen edge on
    const ft = -0.43 * L, fc = skin.fin.map((v) => v * 0.9);
    put(ft, R * 0.62, 3.6 * s, 3.8 * s, 0.4 * s, fc, 1, 0.55);
    put(ft - 2.2 * s, R * 0.95, 1.8 * s, 2.4 * s, 0.4 * s, fc, 1, 0.3);
    put(ft, -R * 0.62, 3.6 * s, 3.8 * s, 0.4 * s, fc, 1, -0.55);
    put(ft - 2.2 * s, -R * 0.95, 1.8 * s, 2.4 * s, 0.4 * s, fc, 1, -0.3);
    put(ft - 1 * s, 0, 4.2 * s, 0.6 * s, 0.4 * s, fc, 1, 0, R * 0.9);
    // the gondola under its front half, windows dark by day and lit by night
    const gc = [0.3, 0.3, 0.32], gy = -R - 1.4 * s;
    put(0.12 * L, gy, 5.2 * s, 1.3 * s, 1.5 * s, gc, 1);
    put(0.12 * L + 4.8 * s, gy + 0.2 * s, 1.4 * s, 1.0 * s, 1.2 * s, gc, 1, -0.3);
    const win = dark > 0.4 ? [1.0, 0.86, 0.6] : [0.08, 0.09, 0.11];
    for (let k = 0; k < 4; k++) put(0.12 * L + (k - 1.2) * 2.4 * s, gy + 0.25 * s, 0.8 * s, 0.35 * s, 0.3 * s, win, dark > 0.4 ? 0.9 : 1, 0, 1.4 * s);
    put(0.12 * L, gy - 1.1 * s, 0.25 * s, 0.25 * s, 0.25 * s, [0.12, 0.12, 0.12], 1);   // the landing wheel
    // the sign band along its side: by day a dark panel; by night lamps that chase along it, a step a beat
    const clock = S.chaseOn > 0.5 && S.bpm > 40 ? S.chase : 2 * t;
    const step = Math.floor(clock), into = clock - step;
    for (let k = 0; k < SIGNC; k++) {
      for (let j = 0; j < SIGNR; j++) {
        if (!sign) { hide(B.packed, i++); continue; }
        const f = (-0.32 + (0.62 * (k + 0.5)) / SIGNC) * L, h = (-0.2 + 0.17 * j) * R;
        const cw = (0.62 * L) / SIGNC;
        if (dark < 0.3) { put(f, h, cw * 0.6, 0.09 * R, 0.3, [0.1, 0.1, 0.12], 0.9, 0, R * 0.95); continue; }
        // a run of lit columns that moves a step along the band on each beat (the way it flies),
        // over lamps that are always faintly on; it flashes a little brighter just on the beat
        const pos = ((((k - 2 * step) % 8) + 8) % 8), on = pos < 3 ? 1 : 0;
        const c = j === 1 && on ? [1.0, 1.0, 0.95] : lamp;
        put(f, h, cw * 0.42, 0.06 * R, 0.3, c, dark * (on ? 0.85 + 0.15 * (1 - into) : 0.3), 0, R * 0.95);
      }
    }
    // the beacons: red, slow, top and bottom (every other beat with a tempo; else every 1.8 s)
    const bl = (S.chaseOn > 0.5 && S.bpm > 40 ? fract(S.chase / 2) < 0.18 : t % 1.8 < 0.3) ? 1 : 0;
    const bp = Math.max(0.45, D * 0.0021);
    put(0.05 * L, R + 0.4 * s, bp, bp, bp, [1.0, 0.1, 0.06], 0.08 + 0.92 * bl);
    put(0.05 * L, R + 0.4 * s, bp * 4, bp * 4, bp, [1.0, 0.15, 0.1], 0.25 * bl * dark, 0, 1);
    put(0.12 * L - 3 * s, gy - 0.6 * s, bp, bp, bp, [1.0, 0.1, 0.06], 0.08 + 0.92 * bl, 0, 1.6 * s);
    // a red and a green lamp at its sides (the near one in front), and a white one at the tail
    put(0.12 * L, gy, bp * 0.8, bp * 0.8, bp, dir > 0 ? [0.2, 1.0, 0.35] : [1.0, 0.12, 0.08], 0.3 + 0.7 * dark, 0, 1.8 * s);
    put(-0.5 * L, 0, bp * 0.8, bp * 0.8, bp, [1.0, 1.0, 0.95], 0.3 + 0.7 * dark, 0, 0.5);
    while (i < N) hide(B.packed, i++);
    touched(B.mesh, B.packed);
    return t < 57 && (t < 3 || x - moved > -W - L / 2 - 10) && x - moved < W + L + 30;
  });
}
