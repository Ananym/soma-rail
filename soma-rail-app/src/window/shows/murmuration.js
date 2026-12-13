// A starling murmuration over the middle distance (150 to 500 m), at the end of the day: twelve
// hundred to two thousand birds as one dark cloud that folds, stretches into ribbons and pours
// through itself, flying along with the train so it stays in the window, then funnels down into
// its roost. The cloud is a ribbon: a spine traced each frame from a few slow harmonics (its
// heading curls into lobes and loops, its pace slows into dark knots and runs out into thin
// streams), and a width along it that swells into blobs. Each bird keeps its own place across the
// ribbon and drifts along it, so a frame costs one spine of 72 points and, per bird, a lookup and
// one splat. It must flow: nothing in it may move faster than a bird flies, so the spine the birds
// are drawn on is the traced one followed with a lag of about half a second, and the music only
// leans on it. On a kick the cloud draws in a little and darkens (an eased kick, not the raw one,
// which snapped the whole cloud in by a third and back every beat: a seizure); once a bar a band of
// density runs the length of it; the melody (S.mid) draws it out into a long ribbon; over each two
// bars it turns and folds a little. Each bird is one small firm dark splat with a
// floor on its size (about two pixels), so a thin part of the cloud is a speckle and a knot is
// black. Set in the land, tagged SHARP: the birds keep nearly the train's pace.
export const name = 'murmuration';

const K = 72;                                   // samples along the spine
const tri = (v) => Math.abs((((v % 2) + 2) % 2) - 1);   // 0..1..0: a bird drifting along the ribbon turns back at its ends

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, CAMERA_HEIGHT, SHARP, smooth01 } = T;
  const n = Math.max(200, Math.min(2000, Math.round(opt.n || 1200 + 800 * Math.min(1, strength) * (0.6 + 0.4 * rng()))));
  const from = S.travelled, salt = Math.floor(rng() * 1e9);
  const ground = ctx.biome && ctx.biome.ground ? (wx, d) => ctx.biome.ground(wx, d, ctx.rawTerrain || ctx.terrain) : (wx, d) => ctx.terrain.height(wx, d);
  const D = 170 + 280 * rng();                  // the cloud's distance
  const x0 = ctx.tanHalfH * D * (0.12 + 0.3 * rng());   // a little ahead of the middle: it falls back slowly
  const FOLLOW = 0.9;                           // of the train's way it keeps up with: over 25 s it slips back a fifth of the window
  const g0 = ground(from + x0, D);
  const yC = Math.max(g0 + 0.1 * D, CAMERA_HEIGHT + D * (0.21 + 0.06 * rng()));
  const L = D * (1.5 + 0.4 * rng()), W0 = L * 0.06, px = D * 0.0021;
  const DUR = 23 + 5 * rng(), ROOST = DUR - 6.8;
  // the spine's harmonics: the heading curls (amplitude, cycles along it, phase, drift a second)
  const curls = [0, 1, 2].map((k) => ({ c: [0.85, 0.5, 0.3][k] * (0.8 + 0.4 * rng()), f: [0.7, 1.6, 2.9][k] * (0.85 + 0.3 * rng()), p: rng() * 6.283, w: (rng() < 0.5 ? -1 : 1) * [0.13, 0.2, 0.3][k] }));
  const paces = [0, 1].map((k) => ({ a: [0.55, 0.32][k], f: [1.3, 2.7][k] * (0.85 + 0.3 * rng()), p: rng() * 6.283, w: (rng() < 0.5 ? -1 : 1) * [0.16, 0.26][k] }));
  const blob = { f: 0.9 + 0.5 * rng(), p: rng() * 6.283, w: 0.23 * (rng() < 0.5 ? -1 : 1) };
  const twist = { f: 0.6 + 0.6 * rng(), p: rng() * 6.283, w: 0.3 * (rng() < 0.5 ? -1 : 1) };
  const th0 = (rng() - 0.5) * 0.6;
  // a bar's turn and fold: the heading it swings to and the phase its biggest curl jumps by
  const hsh = (i, k) => (T.hashInts(salt, i, k) >>> 0) / 4294967296;
  const turnOf = (i) => (hsh(i, 1) - 0.5) * 1.1, foldOf = (i) => (hsh(i, 2) - 0.5) * 1.6;
  const eased = (fn, v) => { const i = Math.floor(v); return fn(i) + (fn(i + 1) - fn(i)) * smooth01(v - i); };
  // the birds: a place along the ribbon, one across it (bunched to the middle), depth, flutter
  const bu = new Float32Array(n), ba = new Float32Array(n), bz = new Float32Array(n), bp = new Float32Array(n), bs = new Float32Array(n), bd = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    bu[i] = (i + rng()) / n; ba[i] = (rng() + rng() + rng() - 1.5) * 0.9; bz[i] = (rng() - 0.5) * 2;
    bp[i] = rng() * 6.283; bs[i] = 0.85 + 0.3 * rng(); bd[i] = rng();
  }
  // the spine, traced each frame: position, normal, width at K points
  const PX = new Float32Array(K), PY = new Float32Array(K), NX = new Float32Array(K), NY = new Float32Array(K), WW = new Float32Array(K);
  // ... and the spine the birds are on, which follows it with a lag
  const QX = new Float32Array(K), QY = new Float32Array(K), QW = new Float32Array(K);
  let kickE = 0;
  const B = T.block(n);
  let mid = 0, lastT = -1, mR = null;
  return T.blockShow(B, (t, moved, pinned) => {
    B.mesh.position.x = -moved;
    // the melody, eased (held as it is for a still)
    if (pinned || lastT < 0) mid = S.mid || 0;
    else mid += ((S.mid || 0) - mid) * Math.min(1, Math.max(0, t - lastT) * 2.5);
    const dt = pinned || lastT < 0 ? -1 : Math.max(0, Math.min(0.1, t - lastT));
    lastT = t;
    // the kick, eased: up in about a tenth of a second, away over most of one
    const kRaw = S.beatBig || 0;
    kickE = dt < 0 ? kRaw : kickE + (kRaw - kickE) * (1 - Math.exp(-dt / (kRaw > kickE ? 0.18 : 0.6)));
    const kick = kickE;
    const clock = S.chaseOn > 0.5 && S.bpm > 40;
    const bar = clock ? S.chase / 4 : t / 2.1;
    const turn = eased(turnOf, bar / 2), fold = eased(foldOf, bar / 2);
    const stretch = 1 + 0.6 * mid, curlK = 1 - 0.55 * mid, thin = 1 - 0.45 * mid;
    // trace the spine: the heading curls, the pace (birds per metre) slows into knots
    let x = 0, y = 0, mx = 0, my = 0, x0b = 0, x1b = 0, y0b = 0, y1b = 0, wMax = 0;
    for (let j = 0; j < K; j++) {
      const u = j / (K - 1);
      let th = th0 + turn;
      for (let k = 0; k < 3; k++) { const c = curls[k]; th += c.c * curlK * Math.sin(6.283 * c.f * u + c.p + c.w * t + (k === 0 ? fold : 0)); }
      let pace = 1;
      for (const q of paces) pace += q.a * Math.sin(6.283 * q.f * u + q.p + q.w * t);
      pace = Math.max(0.12, pace);
      const step = (L * stretch * pace) / (K - 1);
      const cx = Math.cos(th), sy = Math.sin(th);
      PX[j] = x; PY[j] = y; NX[j] = -sy; NY[j] = cx;
      // the width: swelling into blobs, and narrowed where the sheet of birds turns edge-on to the
      // eye (a fold: the same birds in a thin dark line)
      const bl = Math.max(0, Math.sin(6.283 * blob.f * u + blob.p + blob.w * t));
      const edge = 0.12 + 0.88 * Math.abs(Math.cos(6.283 * twist.f * u + twist.p + twist.w * t + 0.7 * fold));
      WW[j] = W0 * thin * (0.4 + 1.8 * bl * bl) * edge * (0.75 + 0.5 * Math.min(1.6, pace));
      x += cx * step; y += sy * step * 0.62;
      if (WW[j] > wMax) wMax = WW[j];
      if (x < x0b) x0b = x; if (x > x1b) x1b = x; if (y < y0b) y0b = y; if (y > y1b) y1b = y;
    }
    // held to a size, each way by itself: at most about two thirds of the window wide and three tenths
    // of the distance tall (one factor for both made a tall coil shrink the whole cloud to a tenth of
    // the window, too small to be seen to flow)
    const kx = Math.min(1, (1.1 * ctx.tanHalfH * D) / Math.max(1, x1b - x0b + wMax)), ky = Math.min(1, (0.3 * D) / Math.max(1, y1b - y0b + wMax)), k = Math.sqrt(kx * ky);
    // (about its own middle: the mean of the spine, which moves less than the middle of its bounds)
    for (let j = 0; j < K; j++) { mx += PX[j] / K; my += PY[j] / K; }
    const lag = dt < 0 ? 1 : 1 - Math.exp(-dt / 0.5);
    for (let j = 0; j < K; j++) {
      QX[j] += ((PX[j] - mx) * kx - QX[j]) * lag; QY[j] += ((PY[j] - my) * ky - QY[j]) * lag; QW[j] += (WW[j] * Math.sqrt(k) - QW[j]) * lag;
    }
    for (let j = 0; j < K; j++) {
      const a = Math.max(0, j - 1), b = Math.min(K - 1, j + 1), tx = QX[b] - QX[a], ty = QY[b] - QY[a], tl = Math.hypot(tx, ty) || 1;
      PX[j] = QX[j]; PY[j] = QY[j]; WW[j] = QW[j]; NX[j] = -ty / tl; NY[j] = tx / tl;
    }
    mx = 0; my = 0;
    // the kick: the whole cloud pulled in toward its middle, and the birds' splats a little larger
    const pull = 1 - 0.04 * kick;
    // forming at the start: a loose scatter tightening; the roost at the end, poured into the reeds
    const form = smooth01(t / 3.2), loose = 1 + 1.3 * (1 - form);
    const cxW = x0 + FOLLOW * moved + 0.03 * D * Math.sin(0.11 * t), cyW = yC + 0.04 * D * Math.sin(0.17 * t + 1);
    if (t >= ROOST && mR == null) mR = pinned ? S.speed * ROOST : moved;
    const xR = x0 + FOLLOW * (mR == null ? 0 : mR) + 0.12 * D, yR = mR == null ? 0 : ground(from + xR, D) + 1.5;
    // (the band crosses in a bar and comes back the next, running on a little past each end)
    const wave = (bar - Math.floor(bar)) * 1.3 - 0.15, wdir = Math.floor(bar) & 1, wAmp = 0.3 + 0.2 * Math.min(1, strength);
    const fadeIn = Math.min(1, t / 1.4);
    const sz0 = Math.max(0.2, px * 0.52);
    let any = false;
    for (let i = 0; i < n; i++) {
      const u = tri(bu[i] + 0.03 * t * bs[i]), f = u * (K - 1), j = Math.min(K - 2, f | 0), a = f - j;
      // a band of density running along the ribbon, one a bar (from either end, by the bar)
      const du = (wdir ? 1 - u : u) - wave, g = Math.exp(-du * du * 70) * wAmp;
      const w = (WW[j] + (WW[j + 1] - WW[j]) * a) * (1 - 0.55 * g);
      const nx = NX[j] + (NX[j + 1] - NX[j]) * a, ny = NY[j] + (NY[j + 1] - NY[j]) * a;
      let ox = PX[j] + (PX[j + 1] - PX[j]) * a - mx + nx * ba[i] * w, oy = PY[j] + (PY[j + 1] - PY[j]) * a - my + ny * ba[i] * w;
      // each bird's own slow wander about its place
      const fl = 0.9;
      ox = (ox * loose + fl * Math.sin(1.1 * bs[i] * t + bp[i])) * pull;
      oy = (oy * loose + fl * 0.7 * Math.cos(0.9 * bs[i] * t + 2 * bp[i])) * pull;
      let X = cxW + ox, Y = cyW + oy, alpha = 0.92 * fadeIn;
      if (mR != null) {
        // down into the roost: the head of the ribbon first, a funnel narrowing as it falls
        const p = smooth01((t - ROOST - 0.3 - 3.6 * (0.6 * u + 0.4 * bd[i])) / 2.1);
        if (p > 0) {
          const q = 1 - p, sw = 0.05 * D * p * q * Math.sin(5 * p + bp[i]);
          X = xR + (X - xR) * q * q + sw; Y = yR + (Y - yR) * Math.pow(q, 0.8);
          alpha *= Math.min(1, q / 0.18);
        }
      }
      if (alpha <= 0.01) { T.hide(B.packed, i); continue; }
      any = true;
      const s = sz0 * bs[i] * (1 + 0.25 * kick + 0.5 * g);
      T.set(B.packed, i, X, Y, -(D + bz[i] * 0.06 * D), s, s * 0.8, s, 0.05, 0.05, 0.06, alpha, 0, SHARP);
    }
    T.touched(B.mesh, B.packed);
    return t < DUR && (any || t < ROOST);
  });
}
