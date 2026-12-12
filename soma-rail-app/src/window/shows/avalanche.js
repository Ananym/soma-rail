// A powder avalanche on a far mountainside, 1 to 5 km out. The best fall line in view is found
// from the ground's own heights (the biome's ground() where it has one: under the alpine valleys
// the engine's terrain is flat): the highest start in sight with the longest steep run that faces
// the window. A slab lets go ON a beat; a white front runs down the line, gathering speed; behind
// and above it a powder cloud boils up (billows of soft pale splats, each rolling as it grows),
// spreads over the run-out at the bottom, hangs and thins. Every second beat after that a fresh
// surge pours down the track it made, and the billows breathe with the kick. Where the land offers
// nothing steep the best there is is used, and the whole thing is smaller. Set in the land (it is
// far, so it drifts slowly through the window over its half-minute).
// style 'dust': a rockfall off a desert cliff, ochre dust instead of snow.
export const name = 'avalanche';

// The fall line: -> { pts: [[wx, y, d], ...] every STEP metres down it, drop, steep, score } or null.
// G(wx, d) is the ground's height; X0 the eye's world x; tanH, tanTop the window's half-width and
// its top's height above the eye, per metre out; k how steep a slope must be (rise over run).
const STEP = 40;
export function findSlope(G, X0, tanH, tanTop, rng, k = 0.45) {
  const cand = [];
  // seen from the window: the sight line to a point on the ground clear of the ground before it
  const seen = (p) => { for (let f = 0.05; f < 0.97; f += 0.025) { const sy = 2.6 + (p[1] - 2.6) * f - (0.03 * p[2] + 100) * f * (1 - f); if (G(X0 + (p[0] - X0) * f, p[2] * f) > sy) return false; } return true; };
  for (let d = 600; d <= 5000; d += Math.max(150, 0.07 * d)) {
    const w = tanH * d;
    for (let j = 0; j < 9; j++) {
      const wx = X0 + w * (-0.15 + (0.95 * (j + 0.5 * rng())) / 9);
      const h = G(wx, d), h2 = G(wx, d - 160);
      if (h - 2.6 > 0.62 * tanTop * d || h - 2.6 < 0.02 * d) continue;   // the start well inside the window, above the valley floor
      if (h - h2 > k * 160 && seen([wx, h, d])) cand.push({ wx, d, h, rise: h - h2 });   // steep, rising away from the window, in sight
    }
  }
  // the highest few first (their own steepness breaks ties), each traced down
  cand.sort((a, b) => b.h + 2 * b.rise - (a.h + 2 * a.rise));
  let best = null;
  const e = 20;
  for (const c of cand.slice(0, 26)) {
    const pts = [[c.wx, c.h, c.d]];
    let wx = c.wx, d = c.d, y = c.h, steep = 0, flat = 0, toward = 0;
    for (let i = 0; i < 60; i++) {
      const gx = (G(wx + e, d) - G(wx - e, d)) / (2 * e), gd = (G(wx, d + e) - G(wx, d - e)) / (2 * e);
      const g = Math.hypot(gx, gd);
      if (g < 1e-4) break;
      // downhill, leaning toward the window a little (a fall line wandering along a face is still one)
      let ux = -gx / g, ud = -gd / g - 0.25;
      const ul = Math.hypot(ux, ud); ux /= ul; ud /= ul;
      const nx = wx + ux * STEP, nd = d + ud * STEP;
      if (nd < 250) break;
      const ny = G(nx, nd), dh = y - ny;
      if (dh / STEP > k * 0.93) steep += dh; else if (dh / STEP < 0.15) flat++;
      if (dh < -2) break;                                       // climbing again: a hollow
      toward += d - nd;
      wx = nx; d = nd; y = ny; pts.push([wx, y, d]);
      if (flat > 4 || pts.length * STEP > 1500) break;          // out on the run-out (or long enough)
    }
    // cut where the run goes out of sight (behind a nearer ridge or a forest on it): the cloud then
    // boils up from behind it, sized by the drop that can be seen
    for (let j = 3; j < pts.length; j += 3) if (!seen(pts[j])) { pts.length = Math.min(pts.length, j + 2); break; }
    if (pts.length < 5) continue;
    y = pts[pts.length - 1][1]; steep = 0; toward = pts[0][2] - pts[pts.length - 1][2];
    for (let j = 1; j < pts.length; j++) { const dh = pts[j - 1][1] - pts[j][1]; if (dh / STEP > k * 0.93) steep += dh; }
    const vis = 0.2 + (seen(pts[Math.floor(pts.length / 3)]) ? 0.4 : 0) + (seen(pts[Math.floor((2 * pts.length) / 3)]) ? 0.4 : 0);
    const face = toward / Math.max(1, (pts.length - 1) * STEP);
    const score = steep * vis * (0.4 + 0.6 * Math.min(1, face / 0.6)) * (0.5 + 0.5 * Math.min(1, c.h / 800));
    if (!best || score > best.score) best = { pts, drop: c.h - y, steep, score, vis, face };
  }
  return best;
}

const LOOKS = {
  snow: { lit: [0.8, 0.8, 0.82], shade: [0.4, 0.45, 0.56], shadow: [0.22, 0.25, 0.32], head: [0.8, 0.8, 0.8] },
  dust: { lit: [0.76, 0.6, 0.42], shade: [0.5, 0.38, 0.27], shadow: [0.3, 0.22, 0.16], head: [0.62, 0.48, 0.34] },
};
const NB = 36, PUFF = 5, SURGE_N = 12, SURGE_P = 7, HANG = 10, HEAD = 6;

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, smooth01 } = T;
  const look = LOOKS[opt.style] || LOOKS.snow;
  const from = S.travelled, tanTop = ctx.tanHalfV * (1 + (ctx.shift || 0));
  const G = ctx.biome && ctx.biome.ground ? (wx, d) => ctx.biome.ground(wx, d, ctx.rawTerrain || ctx.terrain) : (wx, d) => ctx.terrain.height(wx, d);
  let line = findSlope(G, from, ctx.tanHalfH, tanTop, rng) || findSlope(G, from, ctx.tanHalfH, tanTop, rng, 0.15);
  if (!line) {
    // nothing at all: a short slide straight down toward the window from a point ahead
    const d0 = 2200, wx0 = from + 0.3 * ctx.tanHalfH * d0, pts = [];
    for (let i = 0; i < 12; i++) pts.push([wx0, G(wx0, d0 - i * STEP), d0 - i * STEP]);
    line = { pts, drop: Math.max(0, pts[0][1] - pts[11][1]) };
  }
  const P = line.pts, NP = P.length, L = (NP - 1) * STEP;
  const dMid = P[Math.floor(NP / 2)][2], px = dMid * 0.0021;
  const Rb = Math.max(4 * px, 0.016 * dMid, Math.min(0.03 * dMid, 0.1 * line.drop)) * (0.85 + 0.15 * Math.min(1, strength));   // big enough to read, never a white-out
  // a point s metres down the line: [x (from where the eye was), y, d]
  const at = (s, o) => {
    const f = Math.max(0, Math.min(NP - 1.001, s / STEP)), i = Math.floor(f), a = f - i, p = P[i], q = P[i + 1];
    o[0] = p[0] + (q[0] - p[0]) * a - from; o[1] = p[1] + (q[1] - p[1]) * a; o[2] = p[2] + (q[2] - p[2]) * a;
    return o;
  };
  const dir = Math.sign(P[NP - 1][0] - P[0][0]) || 1;          // which way along x it runs (the billows roll that way)
  // On the beat (as the fireworks): the release on the first beat after the start, surges every
  // second beat; without a tempo, on their own time. The clock is nudged onto the beat clock.
  const beatLen = S.bpm > 40 && S.chaseOn > 0.5 ? 60 / S.bpm : 0, chase0 = S.chase;
  const tRel = beatLen ? (Math.ceil(S.chase + 0.15) - S.chase) * beatLen : 0.35;
  const Trun = Math.max(4.5, Math.min(10, L / 85));
  const tThin = tRel + Trun + 6, END = tThin + 10;
  const gap = beatLen ? beatLen * (beatLen < 0.45 ? 2 : 1) * 2 : 1.9;
  const surges = [];
  for (let ts = tRel + 0.55 * Trun; ts < tThin - 2; ts += gap) surges.push(ts);
  const SLIFE = Math.min(gap * SURGE_P - 0.05, 0.55 * Trun + 3.2);
  // the billows: where along the line, and their own wobble
  const bill = [];
  for (let k = 0; k < NB; k++) {
    const u = (k + 0.3 + 0.4 * rng()) / NB;
    bill.push({ u, s: u * L, tb: tRel + Trun * Math.pow(u, 1 / 1.6), ph: rng() * 6.283, g: 0.6 + 0.8 * rng() * rng() + 0.25 * rng(), lat: (rng() - 0.5) * 0.6 });
  }
  const hang = [];
  for (let k = 0; k < HANG; k++) hang.push({ sx: (rng() - 0.5) * 2, h: rng(), ph: rng() * 6.283 });
  const total = NB * (PUFF + 1) + HEAD + HANG + SURGE_P * SURGE_N * 3;
  const B = T.block(total);
  const o = [0, 0, 0];
  let tw = 0, lastT = 0;
  // one rolling billow: PUFF splats round a centre, lit above and shaded below
  function billow(i, x, y, d, R, op, spin, n = PUFF) {
    for (let j = 0; j < n; j++) {
      const th = (j / n) * 6.283 + spin, c = Math.sin(th), m = 0.5 + 0.5 * c;
      const col = [look.shade[0] + (look.lit[0] - look.shade[0]) * m, look.shade[1] + (look.lit[1] - look.shade[1]) * m, look.shade[2] + (look.lit[2] - look.shade[2]) * m];
      T.set(B.packed, i + j, x + 0.55 * R * Math.cos(th), y + 0.45 * R * c, -(d - 0.3 * R * Math.cos(th + 1)), 0.52 * R, 0.46 * R, 0.45 * R, col[0], col[1], col[2], op);
    }
  }
  return T.blockShow(B, (tPlain, moved, pinned) => {
    // the show's clock, held to the beat clock while there is one to believe
    if (pinned || !beatLen) tw = tPlain;
    else {
      const dt = Math.max(0, tPlain - lastT);
      tw += dt;
      if (S.chaseOn > 0.5) { let e = (S.chase - chase0) * beatLen - tw; e -= Math.round(e / beatLen) * beatLen; tw += e * Math.min(1, dt * 5); }
    }
    lastT = tPlain;
    const t = tw;
    B.mesh.position.x = -moved;
    const breath = 1 + 0.14 * (S.beatBig || 0);
    const thin = (u) => 1 - smooth01((t - tThin - 3 * (1 - u)) / 6);
    let i = 0;
    // the main cloud
    for (const b of bill) {
      const a = t - b.tb;
      if (a < 0 || thin(b.u) <= 0.01) { for (let j = 0; j <= PUFF; j++) T.hide(B.packed, i + j); i += PUFF + 1; continue; }
      const foot = 1 + 0.7 * smooth01((b.u - 0.65) / 0.35);    // bigger over the run-out
      const R = Rb * b.g * foot * (0.25 + 1.0 * (1 - Math.exp(-a / 2)) + 0.03 * a) * breath;
      at(Math.min(L, b.s + Rb * 1.6 * (1 - Math.exp(-a / 2.2))), o);   // carried on a little down the line, then hanging
      const x = o[0] + b.lat * R * foot * foot + dir * 0.15 * R * Math.sin(0.4 * a + b.ph), y = o[1] + (0.45 + 0.5 * b.g) * R + 0.05 * Rb * Math.min(a, 8), d = o[2] - 0.7 * R;
      const op = 0.75 * smooth01(a / 0.3) * thin(b.u) * (1 - 0.55 * smooth01((a - 3) / 6) * (1 - b.u));   // the upper track settles first
      // its shadow on the snow beside and below it, the cue that shows a white cloud on a white face
      T.set(B.packed, i++, x - 0.8 * R, o[1] + 0.1 * R, -(o[2] - 0.2 * R), 1.0 * R, 0.45 * R, 0.6 * R, look.shadow[0], look.shadow[1], look.shadow[2], 0.4 * op);
      billow(i, x, y, d, R, op, dir * 0.7 * a + b.ph);
      i += PUFF;
    }
    // the front: a hard white head running down the line, gone into its own cloud at the bottom
    const ta = t - tRel, sf = L * Math.pow(Math.max(0, Math.min(1, ta / Trun)), 1.6);
    for (let j = 0; j < HEAD; j++) {
      if (ta < 0 || ta > Trun + 0.6) { T.hide(B.packed, i++); continue; }
      at(Math.max(0, sf - j * Rb * 0.35), o);
      const r = Rb * (0.22 + 0.07 * j) * (0.5 + 0.5 * Math.min(1, ta / 1.2)), f = 1 - smooth01((ta - Trun) / 0.6);
      T.set(B.packed, i++, o[0], o[1] + 0.5 * r, -(o[2] - 0.6 * r), r, r * 0.7, r, look.head[0], look.head[1], look.head[2], 0.95 * f * (1 - 0.1 * j));
    }
    // the cloud hanging over the run-out, spreading
    for (const h of hang) {
      const a = t - tRel - Trun;
      if (a < 0 || thin(1) <= 0.01) { T.hide(B.packed, i++); continue; }
      at(L, o);
      const sp = 1 - Math.exp(-a / 3), R = Rb * (1.3 + 1.3 * sp) * breath;
      T.set(B.packed, i++, o[0] + h.sx * Rb * 4.5 * sp, o[1] + R * (0.5 + 0.8 * h.h * sp), -(o[2] - R), R * 1.3, R * 0.8, R, look.lit[0] * 0.95, look.lit[1] * 0.95, look.lit[2] * 0.97, 0.3 * smooth01(a / 1.5) * thin(1));
    }
    // the surges: each a smaller front and a short train of billows of its own down the same track
    for (let p = 0; p < SURGE_P; p++) {
      let ts = -1;
      for (let m = p; m < surges.length; m += SURGE_P) if (surges[m] <= t) ts = surges[m];
      const a = ts < 0 ? -1 : t - ts;
      if (a < 0 || a > SLIFE) { for (let j = 0; j < SURGE_N * 3; j++) T.hide(B.packed, i + j); i += SURGE_N * 3; continue; }
      const Ts = 0.55 * Trun, f = Math.pow(Math.min(1, a / Ts), 1.3);
      for (let k = 0; k < SURGE_N; k++) {
        const u = (k + 0.5) / SURGE_N, ab = a - Ts * Math.pow(u, 1 / 1.3);
        if (ab < 0 || u > f + 0.02) { for (let j = 0; j < 3; j++) T.hide(B.packed, i + j); i += 3; continue; }
        at(u * L, o);
        const R = Rb * 0.6 * (0.4 + 0.8 * (1 - Math.exp(-ab / 1.2))) * breath;
        billow(i, o[0], o[1] + 0.8 * R, o[2] - 0.8 * R, R, 0.6 * smooth01(ab / 0.25) * (1 - smooth01((a - SLIFE + 1.6) / 1.6)), dir * a + k, 3);
        i += 3;
      }
    }
    T.touched(B.mesh, B.packed);
    return t < END;
  });
}
