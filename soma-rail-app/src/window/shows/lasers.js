// A laser show over the city at night (style 'festival': a stage out in open country, with strobes
// on its roof and the glow of a crowd in front of it). A rank of beam heads on the rooftops in the
// middle distance throws long coloured beams into the sky. The beams move in formation, a new
// figure every phrase of four or eight beats (a fan, scissors, all straight up, a chase from left to
// right, a tent, a wave); on every beat they snap to a new pose and colour, on the kick they flare
// wider and brighter, the melody opens the fan, and the hats strobe a white rank and sparkle along
// the beams. A beam is a chain of light splats drawn out along it, bright and thin at the head,
// wider and fainter as it climbs; where there is a low cloud the beams end in moving spots on it.
// Lights, set in the land: the rig slides past, its beams leaning towards the middle of the window.
// With no beat clock it keeps its own at the music's tempo (120 if none), moved on by the onsets.
export const name = 'lasers';
const COLS = [[0.1, 1.0, 0.25], [1.0, 0.12, 0.62], [0.2, 0.45, 1.0], [0.3, 1.0, 0.95], [1.0, 0.82, 0.2], [0.72, 0.25, 1.0], [1.0, 0.18, 0.12]];
const FORMS = ['fan', 'cross', 'up', 'chase', 'tent', 'wave'];
const K = 14;                           // splats along a beam
const LEAN = [0, 1, 0, -1];             // the fan's tilt, beat by beat

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, set, hide, smooth01, fract } = T;
  const fest = opt.style === 'festival';
  const N = Math.max(3, Math.min(16, opt.n || (fest ? 8 : 9 + Math.round(4 * Math.min(1, strength) * rng()))));
  const D = fest ? 420 + 230 * rng() : 520 + 340 * rng();
  const W = ctx.tanHalfH * D, from = S.travelled, px = D * 0.0021;
  const top = T.CAMERA_HEIGHT + ctx.tanHalfV * (1 + ctx.shift) * D;   // the top of the window at the rig
  // The rig starts well ahead, so it is in view for twenty seconds and more as the land carries it left.
  const x0 = 0.7 * W, span = fest ? 0.075 * D : 0.38 * W;
  const LIFE = Math.max(18, Math.min(28, ctx.pace > 1 ? (1.6 * W) / ctx.pace : 28));
  const ground = (x) => ctx.terrain.height(from + x, D);
  // the heads: in three groups on rooftops of their own height, or in a row along a stage's roof
  const G = fest ? 1 : 3, heads = [];
  for (let i = 0; i < N; i++) {
    const u = N > 1 ? i / (N - 1) - 0.5 : 0;
    heads.push({ u, g: Math.min(G - 1, Math.floor((u + 0.5) * G)), x: x0 + u * span + (fest ? 0 : (rng() - 0.5) * 0.03 * span), z: -D - (fest ? 0 : (rng() - 0.5) * 40), y: 0 });
  }
  const groups = [];
  for (let g = 0; g < G; g++) {
    const hs = heads.filter((h) => h.g === g), base = Math.max(...hs.map((h) => ground(h.x)));
    const y = base + (fest ? 18 : 30 + 55 * rng());
    hs.forEach((h) => { h.y = y; });
    groups.push({ x: hs.reduce((s, h) => s + h.x, 0) / hs.length, y, z: -D, w: span / G, first: heads.indexOf(hs[0]) });
  }
  // now and then a low cloud deck in the top of the window, which the beams end on
  const cloud = !fest && rng() < 0.45 ? top - (0.1 + 0.25 * rng()) * (top - groups[0].y) : 0;
  const P = rng() < 0.5 ? 4 : 8;        // beats to a phrase
  const order = FORMS.slice().sort(() => rng() - 0.5), salt = 100 * rng();
  const hh = (a, b) => fract(Math.sin(a * 127.1 + b * 311.7 + salt) * 43758.5453);
  const mod = (a, m) => ((a % m) + m) % m;

  // The pose of beam i on beat bi: its angle from the vertical (+ leans right) and how lit it is.
  function pose(bi, i, open) {
    const p = Math.floor(bi / P), j = bi - p * P, u = heads[i].u, alt = j % 2 ? 1 : -1;
    switch (order[mod(p, order.length)]) {
      case 'fan': return [2 * u * (j % 2 ? 0.75 : 0.42) * open + 0.2 * LEAN[j % 4], 1];
      case 'cross': return [(i % 2 ? 1 : -1) * alt * (0.32 + 0.12 * open) + 0.15 * u, 1];   // scissors, crossing on each beat
      case 'up': return [0.14 * u * open + 0.05 * alt, 1];
      case 'chase': { const on = Math.floor((u + 0.5) * 0.999 * P) === j; return [0.22 * u * open + (on ? 0.32 : -0.08), on ? 1 : 0.12]; }
      case 'tent': return [-2 * u * (j % 2 ? 0.5 : 0.28) * open, 1];   // all meeting over the middle of the rig
      default: return [0.42 * open * Math.sin(6.283 * (0.9 * u - j / P)), 1];   // a wave rolling along the rank
    }
  }
  // its colour on beat bi: one or two colours to a phrase, swapped on every beat, or a rainbow stepping along
  function colour(bi, i) {
    const p = Math.floor(bi / P), j = bi - p * P, a = Math.floor(hh(p, 2) * COLS.length), c1 = COLS[a], c2 = COLS[(a + 2 + Math.floor(hh(p, 3) * 4)) % COLS.length];
    const m = Math.floor(hh(p, 1) * 3);
    return m === 0 ? (j % 2 ? c2 : c1) : m === 1 ? ((i + j) % 2 ? c2 : c1) : COLS[mod(i + j + p, COLS.length)];
  }

  // The beat: the director's beat clock while it is to be believed (whole numbers on beats). Without
  // it, a clock of our own at the tempo (or 120), which an onset late in a beat moves on to the next,
  // so the poses still change with the music. Held for a still: S.chase as it is, or the plain clock.
  let bRun = 2 * rng(), tLast = 0, lastPulse = 0;
  function beatNow(t, pinned) {
    const on = S.chaseOn > 0.5 && S.bpm > 40;
    if (pinned) return on ? S.chase : 2 * t;
    const dt = Math.min(0.25, Math.max(0, t - tLast)); tLast = t;
    if (on) bRun = S.chase;
    else {
      bRun += dt * (S.bpm > 40 ? S.bpm / 60 : 2);
      if (S.beat > 0.8 && lastPulse < 0.5 && fract(bRun) > 0.45) bRun = Math.ceil(bRun);
    }
    lastPulse = S.beat;
    return bRun;
  }

  // the festival: a crowd's glow and the lights of its phones in front of the stage, a wash of
  // colour along the stage front, and strobes on its roof
  const crowd = [], phones = [];
  if (fest) {
    for (let k = 0; k < 8; k++) crowd.push({ x: x0 + (rng() - 0.5) * span * 2.2, z: -(D - 18 - 55 * rng()) });
    for (let k = 0; k < 16; k++) phones.push({ x: x0 + (rng() - 0.5) * span * 2.4, z: -(D - 15 - 60 * rng()) });
    crowd.forEach((c) => { c.y = ground(c.x) + 1.6; }); phones.forEach((c) => { c.y = ground(c.x) + 2 + rng(); });
  }
  const M = fest ? 6 : 8;               // the white strobes
  const per = K + 3;                    // a beam, its spot on the cloud, a sparkle and the head
  const B = T.block(N * per + G + M + (fest ? 3 + crowd.length + phones.length : 0));
  return T.blockShow(B, (t, moved, pinned) => {
    B.mesh.position.x = -moved;
    const b = beatNow(t, pinned), bi = Math.floor(b), f = b - bi, snap = smooth01(f / 0.12);
    const kick = S.beatBig, hat = S.beatSmall, flare = 1 + 0.9 * kick, open = 1 + 0.6 * S.mid;
    const env = smooth01(t / 0.8) * smooth01((LIFE - t) / 1.2);
    // (the rig's place in the window, -1 to 1: the beams lean towards the middle)
    const bias = -0.28 * Math.max(-1.3, Math.min(1.3, (x0 - moved) / W)), sway = 0.07 * Math.sin((b * Math.PI) / 4);
    let i = 0;
    heads.forEach((h, k) => {
      // switched on one after another from the left, off from the right at the end
      const on = smooth01((t - 0.3 - 0.12 * k) / 0.15) * smooth01((LIFE - 0.4 - 0.1 * (N - 1 - k) - t) / 0.15);
      const [a0, l0] = pose(bi - 1, k, open), [a1, l1] = pose(bi, k, open);
      const th = Math.max(-1.15, Math.min(1.15, a0 + (a1 - a0) * snap + bias + sway * (k % 2 ? 1 : 0.6)));
      const lit = (l0 + (l1 - l0) * snap) * on, c = colour(bi, k);
      const dx = Math.sin(th), dy = Math.cos(th), rot = Math.atan2(dy, dx);
      const L = Math.min(2.2 * D, cloud ? (cloud - h.y) / Math.max(0.3, dy) : 1.5 * D);
      if (lit < 0.01) { for (let j = 0; j < per; j++) hide(B.packed, i++); return; }
      for (let j = 0; j < K; j++) {
        const q = (j + 0.5) / K, s = L * q ** 1.4, ds = (L * 1.4 * q ** 0.4) / K;
        const w = Math.max(px * 0.7, 0.3 + 0.012 * s) * flare;
        const a = Math.min(1, lit * (0.95 * Math.exp(-2.2 * q) + 0.08) * (0.75 + 0.35 * kick));
        const wh = j === 0 ? 0.5 : j === 1 ? 0.2 : 0;           // whiter at the head
        set(B.packed, i++, h.x + dx * s, h.y + dy * s, h.z, 0.62 * ds + w, w, w, c[0] + (1 - c[0]) * wh, c[1] + (1 - c[1]) * wh, c[2] + (1 - c[2]) * wh, a, rot);
      }
      if (cloud) set(B.packed, i++, h.x + dx * L, h.y + dy * L, h.z - 2, (0.03 * D + w0(L)) * flare, 0.008 * D, 0.02 * D, c[0], c[1], c[2], 0.4 * lit);
      else hide(B.packed, i++);
      // a sparkle on the beam with the hats, now here and now there
      const qs = 0.35 + 0.5 * hh(k, bi * 2 + (f > 0.5 ? 1 : 0)), ss = L * qs ** 1.4;
      const spk = hat * lit * (hh(k + 50, bi * 4 + Math.floor(f * 4)) > 0.45 ? 1 : 0);
      if (spk > 0.02) set(B.packed, i++, h.x + dx * ss, h.y + dy * ss, h.z + 1, px * 2.2, px * 2.2, px, 1.0, 1.0, 1.0, Math.min(1, 1.3 * spk));
      else hide(B.packed, i++);
      set(B.packed, i++, h.x, h.y + 0.3, h.z + 1, px * 1.3 * (1 + 0.5 * kick), px * 1.3 * (1 + 0.5 * kick), px, c[0] + (1 - c[0]) * 0.6, c[1] + (1 - c[1]) * 0.6, c[2] + (1 - c[2]) * 0.6, on * (0.7 + 0.3 * kick));   // the head
    });
    // the haze lit where the beams leave the heads, swelling with the kick
    for (const g of groups) {
      const c = colour(bi, g.first);
      set(B.packed, i++, g.x, g.y + 0.02 * D, g.z + 3, g.w * 0.55 + 0.02 * D, 0.03 * D, 0.02 * D, c[0], c[1], c[2], (0.1 + 0.22 * kick) * env);
    }
    // the white rank, strobing with the hats, odd and even lamps in turn
    const sy = fest ? groups[0].y + 2 : groups[1 % G].y - 4, half = Math.floor(b * 2);
    for (let m = 0; m < M; m++) {
      const a = hat > 0.3 && (m + half) % 2 === 0 ? hat ** 1.3 * env : 0;
      if (a < 0.02) { hide(B.packed, i++); continue; }
      const x = x0 + ((m + 0.5) / M - 0.5) * span * (fest ? 1.1 : 0.9);
      set(B.packed, i++, x, fest ? sy : heads[Math.min(N - 1, Math.round(((m + 0.5) / M) * (N - 1)))].y - 4, -D + 2, px * 1.8, px * 1.8, px, 1.0, 1.0, 1.0, a);
    }
    if (fest) {
      const c = colour(bi, 0), g = groups[0];
      for (let m = 0; m < 3; m++) set(B.packed, i++, g.x + (m - 1) * span * 0.33, g.y - 6, -D + 4, span * 0.2, 3.5, 3, c[0], c[1], c[2], (0.35 + 0.4 * kick) * env);
      for (const o of crowd) set(B.packed, i++, o.x, o.y, o.z, span * 0.22, 2.2, 8, 1.0, 0.55, 0.3, (0.12 + 0.18 * S.beat) * env);
      phones.forEach((o, m) => {
        const a = hh(m + 200, bi) > 0.55 ? 0.8 * env : 0;
        if (a) set(B.packed, i++, o.x, o.y, o.z, px * 0.9, px * 0.9, px, 1.0, 1.0, 0.98, a); else hide(B.packed, i++);
      });
    }
    T.touched(B.mesh, B.packed);
    return t < LIFE;
  });
}
const w0 = (L) => 0.006 * L;            // the spot spreads with the length of the throw
