// An ambient show: a string of animals walking in line across the middle distance, 120 to 400 m
// out, which the train passes: camels led by a walker, some ridden and some loaded; llamas with
// coloured tassels and packs; yaks with packs and their herders; a mule train with a rider at
// each end; or a few elephants with their mahouts (opt.style). Set in the land. They are drawn
// side on and larger than life so they read at that distance, their legs (two bones each) held to
// a floor on their thickness. The legs are moved by a gait (./gait.js): a four-beat walk, or a
// camel's and a llama's pace, each foot planted while the body passes over it, the stride as long
// as the ground covered in it. The walk keeps time with the music while there is a tempo to
// believe, a step to a beat (or two), and the heads nod with the steps.
import { GAITS, stride, foot, bones } from './gait.js';
export const name = 'caravan';

const BRIGHT = [[0.75, 0.1, 0.08], [0.8, 0.62, 0.05], [0.1, 0.3, 0.7], [0.1, 0.5, 0.25], [0.75, 0.25, 0.5], [0.8, 0.4, 0.05], [0.05, 0.5, 0.55]];
const SKIN = [[0.55, 0.38, 0.27], [0.42, 0.28, 0.18], [0.32, 0.21, 0.14]];
// Each style: how many animals, how far apart (m at life size), how far out, its natural rate of
// steps a second, and whether it paces (the legs of a side together) or walks (one leg at a time).
const STYLES = {
  camels: { n: [7, 12], gap: 3.4, d: [140, 330], f0: 1.6, pace: 1, v: 1.3, coats: [[0.62, 0.47, 0.3], [0.55, 0.4, 0.25], [0.7, 0.57, 0.4], [0.45, 0.33, 0.22]] },
  llamas: { n: [7, 11], gap: 2.2, d: [120, 260], f0: 2.0, pace: 1, v: 1.1, coats: [[0.78, 0.76, 0.72], [0.45, 0.3, 0.18], [0.12, 0.1, 0.09], [0.65, 0.5, 0.35], [0.55, 0.45, 0.4]] },
  yaks: { n: [6, 10], gap: 2.9, d: [120, 300], f0: 1.6, pace: 0, v: 1.0, coats: [[0.1, 0.08, 0.07], [0.2, 0.14, 0.1], [0.14, 0.12, 0.11], [0.32, 0.24, 0.18]] },
  mules: { n: [6, 10], gap: 2.8, d: [130, 320], f0: 1.8, pace: 0, v: 1.3, coats: [[0.32, 0.22, 0.15], [0.2, 0.15, 0.12], [0.45, 0.4, 0.36], [0.4, 0.28, 0.18]] },
  elephants: { n: [3, 5], gap: 5.6, d: [150, 360], f0: 1.2, pace: 0, column: 1, v: 1.1, coats: [[0.4, 0.38, 0.37], [0.35, 0.33, 0.33], [0.45, 0.42, 0.4]] },
};
const PER = 32;   // splats an animal or a person may use

// The cycles of a walk t seconds in (two steps a cycle). While the beat clock is to be believed it
// runs from that clock, a whole number of steps to a beat or of beats to a step (whichever is
// nearest the walk's own rate), so the steps land on beats; otherwise at its own rate.
function walk(S, f0, t, ph) {
  if (S.chaseOn > 0.5 && S.bpm > 40) {
    const r = S.bpm / 60 / f0, k = r >= 1 ? 1 / Math.round(r) : Math.round(1 / r);
    return (S.chase * k + ph) / 2;
  }
  return (f0 * t + ph) / 2;
}
// ...and how many of those cycles a second that is (the stride's length follows from it)
function cadence(S, f0) {
  if (S.chaseOn > 0.5 && S.bpm > 40) {
    const r = S.bpm / 60 / f0, k = r >= 1 ? 1 / Math.round(r) : Math.round(1 / r);
    return ((S.bpm / 60) * k) / 2;
  }
  return f0 / 2;
}

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, set, hide, block, blockShow, touched, pick } = T;
  const style = STYLES[opt.style] ? opt.style : 'camels', K = STYLES[style];
  const n = opt.n || K.n[0] + Math.floor(rng() * (K.n[1] - K.n[0] + 1));
  const d = opt.d || K.d[0] + (K.d[1] - K.d[0]) * rng(), s = opt.s || 1 + d / 65, from = S.travelled;
  const dir = rng() < 0.5 ? 1 : -1, W = ctx.tanHalfH * d;
  // the column, front first: who walks where (dx along the line, m at life size, ahead of the
  // column's middle), what they are and how they are dressed or loaded
  const units = [];
  const person = (dx, dz, lamp) => units.push({ kind: 'walker', dx, dz, c1: pick(rng, style === 'yaks' ? [[0.4, 0.08, 0.08], [0.25, 0.12, 0.1], [0.5, 0.2, 0.1]] : style === 'llamas' ? BRIGHT : [[0.75, 0.73, 0.68], [0.15, 0.2, 0.42], [0.45, 0.3, 0.2]]), c2: pick(rng, BRIGHT), skin: pick(rng, SKIN), lamp });
  let x = 0;
  if (style === 'mules') { units.push({ kind: 'horse', dx: x, dz: 0, coat: pick(rng, [[0.33, 0.18, 0.09], [0.2, 0.12, 0.08]]), c1: pick(rng, BRIGHT), skin: pick(rng, SKIN), lamp: 1 }); x -= K.gap + 0.6; }
  else if (style !== 'elephants') { person(x + 0.4, style === 'yaks' ? 1.2 : 0.4, 1); x -= K.gap * 0.75; }
  for (let k = 0; k < n; k++) {
    units.push({ kind: style, dx: x, dz: (rng() - 0.5) * 0.8, coat: pick(rng, K.coats), ph: rng() * 0.5, rider: style === 'camels' ? rng() < 0.35 : style === 'elephants', load: pick(rng, BRIGHT), load2: pick(rng, [[0.62, 0.55, 0.42], [0.45, 0.32, 0.2], [0.7, 0.68, 0.62]]), c1: pick(rng, [[0.75, 0.73, 0.68], [0.15, 0.2, 0.42], [0.45, 0.3, 0.2], [0.6, 0.12, 0.1]]), skin: pick(rng, SKIN), patch: rng() < 0.3 });
    x -= K.gap * (0.9 + 0.25 * rng());
    if (style === 'yaks' && k === (n >> 1)) person(x + K.gap * 0.5, 1.6, 0);
  }
  if (style === 'mules') units.push({ kind: 'horse', dx: x + 0.4, dz: 0, coat: pick(rng, [[0.33, 0.18, 0.09], [0.42, 0.36, 0.3]]), c1: pick(rng, BRIGHT), skin: pick(rng, SKIN) });
  else if (style === 'yaks' || style === 'camels') person(x + K.gap * 0.6, 0.6, 0);
  const mid = x / 2, len = -x * s;
  units.forEach((u) => { u.dx -= mid; });
  // Where the column starts: wholly beyond the right of the window, so the train comes up on it
  // (or, with the train standing, across the middle of the view).
  const x0 = ctx.pace > 5 ? W + len / 2 + 4 * s : W * (0.1 + 0.3 * rng());
  const v = K.v * s * dir;
  const B = block(units.length * PER);
  const thin = d * 0.0017, firm = d * 0.0021;
  let i = 0, X0 = 0, Y0 = 0, Z0 = 0, fade = 1;
  // a splat at (x, y) in the figure's own metres (facing its way, feet at y = 0), dz towards the eye; a limb
  const P = (x, y, dz, sx, sy, c, rot = 0, a = 1, floor = thin) => set(B.packed, i++, X0 + dir * x * s, Y0 + y * s, Z0 + dz * s, Math.max(sx * s, floor), Math.max(sy * s, floor), 0.1 * s, c[0], c[1], c[2], a * fade, dir * rot);
  const L = (x1, y1, x2, y2, w, dz, c, a = 1, floor = thin) => { const dx = x2 - x1, dy = y2 - y1; P((x1 + x2) / 2, (y1 + y2) / 2, dz, Math.hypot(dx, dy) * 0.3 + w * 0.3, w, c, Math.atan2(dy, dx), a, floor); };
  const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // The stride now: its phase p, the ground covered in one (step, in the figure's own metres), the
  // body's rise with it (bob, in hip heights). Set for each figure in the update below.
  const GAIT = GAITS[K.pace ? 'pace' : 'walk'], ft = {}, bn = [];
  let p = 0, step = 1, bob = 0;
  // the four legs: the far pair behind the body, darker. Each is two bones from the hip (lx, hy)
  // to a foot the gait places: planted and carried back under the body while it is down, lifted
  // and swung forward, the fore knee folding forward as it comes through, the hock back (an
  // elephant's legs are columns, and both pairs bend at a knee). up, lo: the bones' share of the leg.
  const legs = (fx, hx, hy, up, lo, wd, col, near) => {
    const St = stride(GAIT, step, 0.8 * hy, 0.3), k = hy / (up + lo), col2 = near ? col : dim(col, 0.62), dz = near ? 0.3 : -0.3;
    for (const j of near ? [0, 1] : [2, 3]) {
      const fore = j % 2, lx = (fore ? fx : hx) + (near ? 0 : 0.05);
      foot(St, j, p, ft);
      if (fore) bones(lx, hy, lx + ft.x, hy * ft.y, up * k * 1.01, lo * k * 1.01, 1, 0.08, ft.down, bn);
      else if (K.column) bones(lx, hy, lx + ft.x, hy * ft.y, up * k * 1.01, lo * k * 1.01, 1, 0.08, ft.down, bn);
      else bones(lx, hy, lx + ft.x, hy * ft.y, up * k * 1.08, lo * k * 1.04, -1, 0, 0, bn);
      L(lx, hy, bn[0], bn[1], wd, dz, col2, 1, firm); L(bn[0], bn[1], bn[2], bn[3], wd * (K.column ? 0.85 : 0.6), dz, col2, 1, firm);
      P(bn[2] + 0.03, bn[3] + 0.02, dz, wd * (K.column ? 0.6 : 0.55), wd * 0.3, dim(col2, 0.6));
    }
  };
  // a person on foot (a robe or a poncho, a staff) or seated (legs forward, on an animal's back at y)
  const walker = (u) => {
    const St = stride(GAITS.stroll, step, 0.75, 0.3), bob = 0.9 * GAITS.stroll.bob(p);
    for (const [j, dz, k] of [[2, -0.15, 0.6], [0, 0.15, 1]]) {
      foot(St, j, p, ft); bones(0, 0.9 + bob, ft.x, 0.9 * ft.y, 0.46, 0.46, 1, 0.06, ft.down, bn);
      L(0, 0.9 + bob, bn[0], bn[1], 0.07, dz, dim([0.15, 0.13, 0.12], k), 1, firm); L(bn[0], bn[1], bn[2], bn[3], 0.06, dz, dim([0.15, 0.13, 0.12], k), 1, firm);
    }
    L(0, 0.75 + bob, 0.05, 1.45 + bob, 0.17, 0, u.c1, 1, firm); P(0.03, 1.0 + bob, 0.01, 0.17, 0.2, u.c1);
    P(0.08, 1.62 + bob, 0, 0.09, 0.1, u.skin); P(0.07, 1.72 + bob, 0.01, 0.13, 0.06, u.c2);
    L(0.35, 0.02, 0.3, 1.75 + bob, 0.02, 0.2, [0.3, 0.22, 0.14], 1, thin);                 // the staff (or the lead rope's hand)
    L(0.06, 1.4 + bob, 0.32, 1.1 + bob, 0.05, 0.2, u.c1, 1, thin);
  };
  const sitter = (x, y, u, lean = 0) => {
    L(x, y, x + 0.3, y - 0.08, 0.08, 0.25, u.c1, 1, thin); L(x + 0.3, y - 0.08, x + 0.34, y - 0.45, 0.06, 0.25, u.c1, 1, thin);
    L(x, y, x + 0.05 + lean, y + 0.58, 0.15, 0.05, u.c1, 1, thin);
    P(x + 0.09 + lean, y + 0.74, 0.05, 0.09, 0.1, u.skin); P(x + 0.08 + lean, y + 0.83, 0.06, 0.12, 0.06, u.c2 || [0.78, 0.77, 0.74]);
  };

  const DRAW = {
    walker,
    camels(u, w, nod) {
      const col = u.coat, by = 1.72 + 1.5 * bob;
      legs(0.5, -0.5, by - 0.25, 0.68, 0.82, 0.1, col, false);
      P(0, by, 0, 0.66, 0.27, col); P(-0.04, by + 0.3, 0.01, 0.3, 0.22, col);
      L(0.55, by + 0.02, 0.95, by - 0.3 + 0.5 * nod, 0.14, 0.02, col); L(0.95, by - 0.3 + 0.5 * nod, 1.18, by + 0.22 + nod, 0.11, 0.02, col);
      P(1.33, by + 0.26 + nod, 0.03, 0.19, 0.085, dim(col, 0.75), -0.25); P(1.18, by + 0.37 + nod, 0.03, 0.03, 0.04, dim(col, 0.6));
      L(-0.62, by + 0.05, -0.68, by - 0.4, 0.03, -0.05, dim(col, 0.6));
      if (u.rider) { P(-0.04, by + 0.45, 0.05, 0.34, 0.07, u.load); sitter(0, by + 0.52, u); }
      else {                                                                                // a load slung over the hump: a bright blanket, bundles hanging either side
        P(-0.05, by + 0.44, 0.04, 0.42, 0.08, u.load); P(-0.12, by + 0.05, 0.4, 0.22, 0.3, u.load2); P(0.18, by + 0.62, 0.05, 0.2, 0.12, dim(u.load2, 0.8));
      }
      legs(0.5, -0.5, by - 0.25, 0.68, 0.82, 0.1, col, true);
      L(1.35, by + 0.2 + nod, 2.8, by + 0.05, 0.012, 0.1, [0.25, 0.2, 0.14], 0.5, thin * 0.7);   // the lead rope to the camel ahead
    },
    llamas(u, w, nod) {
      const col = u.coat, by = 1.02 + 0.9 * bob;
      legs(0.32, -0.32, by - 0.12, 0.42, 0.48, 0.065, col, false);
      P(0, by, 0, 0.42, 0.18, col); P(-0.45, by + 0.1, 0, 0.05, 0.08, col, -0.5);
      L(0.3, by + 0.05, 0.45 + 0.4 * nod, by + 0.72 + nod, 0.1, 0.02, col);
      P(0.58 + 0.4 * nod, by + 0.73 + nod, 0.03, 0.13, 0.065, col, -0.2);
      for (const e of [0, 1]) L(0.42 + 0.4 * nod + e * 0.06, by + 0.78 + nod, 0.4 + 0.4 * nod + e * 0.06, by + 0.95 + nod, 0.025, 0.04 - e * 0.08, dim(col, 0.8));
      P(0.47 + 0.4 * nod, by + 0.92 + nod, 0.06, 0.02, 0.025, u.load);                    // the tassels on the ears
      P(-0.06, by + 0.17, 0.06, 0.24, 0.07, u.load); P(-0.06, by + 0.04, 0.3, 0.18, 0.09, u.load2); P(-0.06, by + 0.06, 0.32, 0.19, 0.02, dim(u.load, 0.6));   // the striped packs
      legs(0.32, -0.32, by - 0.12, 0.42, 0.48, 0.065, col, true);
    },
    yaks(u, w, nod) {
      const col = u.coat, by = 1.15 + bob;
      legs(0.48, -0.5, by - 0.18, 0.4, 0.55, 0.12, col, false);
      P(0, by, 0, 0.72, 0.33, col); P(0.38, by + 0.3, 0.01, 0.3, 0.2, col);                 // the body and the hump at the shoulders
      P(0.02, by - 0.3, 0.02, 0.66, 0.15, dim(col, 0.8)); P(-0.3, by - 0.38, 0.03, 0.3, 0.1, dim(col, 0.8)); P(0.35, by - 0.38, 0.03, 0.28, 0.1, dim(col, 0.8));   // the long skirt of hair
      L(0.6, by + 0.1, 0.92, by - 0.12 + nod, 0.18, 0.02, col);
      P(1.02, by - 0.15 + nod, 0.03, 0.17, 0.13, u.patch ? [0.75, 0.73, 0.7] : col);
      L(0.95, by - 0.02 + nod, 1.12, by + 0.22 + nod, 0.03, 0.05, [0.72, 0.68, 0.6], 1, firm);   // a horn
      L(-0.7, by + 0.05, -0.85, by - 0.5, 0.08, -0.05, dim(col, 0.8));
      P(-0.05, by + 0.32, 0.04, 0.42, 0.07, u.load); P(-0.1, by + 0.05, 0.4, 0.26, 0.24, u.load2); P(0.1, by + 0.5, 0.05, 0.18, 0.12, dim(u.load, 0.8));
      legs(0.48, -0.5, by - 0.18, 0.4, 0.55, 0.12, col, true);
    },
    mules(u, w, nod, horse) {
      const col = u.coat, by = (horse ? 1.32 : 1.2) + 1.1 * bob, dk = dim(col, 0.7);
      legs(0.42, -0.45, by - 0.15, 0.48, 0.6, 0.09, col, false);
      L(-0.55, by, 0.55, by + 0.05, 0.28, 0, col); P(-0.42, by + 0.02, 0.01, 0.24, 0.24, col);
      L(0.5, by + 0.15, 0.8, by + 0.55 + 0.5 * nod, 0.13, 0.02, col);
      L(0.78, by + 0.6 + 0.5 * nod, 1.05, by + 0.35 + nod, 0.085, 0.03, dk);
      if (horse) { L(0.48, by + 0.25, 0.75, by + 0.65 + 0.5 * nod, 0.04, -0.02, dim(col, 0.4)); L(-0.6, by + 0.1, -0.78, by - 0.4, 0.06, -0.05, dim(col, 0.4)); }
      else { L(0.76, by + 0.68 + 0.5 * nod, 0.68, by + 0.92 + 0.5 * nod, 0.03, 0.04, dk); L(-0.6, by + 0.05, -0.68, by - 0.35, 0.03, -0.05, dk); }   // the long ears; a thin tail
      if (horse) { P(0, by + 0.3, 0.05, 0.22, 0.05, u.c1); sitter(0, by + 0.34, { ...u, c2: [0.35, 0.25, 0.15] }); }
      else { P(-0.02, by + 0.15, 0.4, 0.36, 0.22, u.load2); P(-0.02, by + 0.42, 0.05, 0.3, 0.1, dim(u.load2, 0.75)); P(0.0, by + 0.55, 0.06, 0.18, 0.08, u.load); }   // panniers and a top load
      legs(0.42, -0.45, by - 0.15, 0.48, 0.6, 0.09, col, true);
    },
    horse(u, w, nod) { DRAW.mules(u, w, nod, true); },
    elephants(u, w, nod) {
      const col = u.coat, dk = dim(col, 0.78), by = 2.0 + 1.6 * bob;
      legs(0.68, -0.72, by - 0.4, 0.75, 0.82, 0.22, col, false);
      P(0, by, 0, 1.05, 0.62, col); P(-0.15, by + 0.45, 0.01, 0.75, 0.25, col);
      P(1.15, by + 0.25 + 0.3 * nod, 0.02, 0.4, 0.45, col);                                     // the head, the ear over it flapping a little
      P(0.95, by + 0.18 + 0.3 * nod, 0.06, 0.26 + 0.03 * Math.sin(w * 2), 0.38, dk);
      const sw = 0.15 * Math.sin(w * 2);
      let tx = 1.45, ty = by + 0.05 + 0.3 * nod;                                                  // the trunk, three pieces swinging
      for (let k = 0; k < 3; k++) { const a = -1.35 - k * 0.08 + sw * (k + 1) * 0.5, l = 0.55 - k * 0.05, nx = tx + l * Math.cos(a), ny = ty + l * Math.sin(a); L(tx, ty, nx, ny, 0.13 - k * 0.025, 0.07, col, 1, firm); tx = nx; ty = ny; }
      L(1.4, by - 0.2 + 0.3 * nod, 1.58, by - 0.28 + 0.3 * nod, 0.025, 0.08, [0.72, 0.7, 0.62], 1, thin * 0.8);   // a tusk
      L(-1.0, by + 0.2, -1.1, by - 0.5, 0.04, -0.05, dk);
      P(-0.1, by + 0.62, 0.05, 0.55, 0.12, u.load); P(-0.1, by + 0.42, 0.06, 0.5, 0.045, [0.8, 0.62, 0.1]);   // a bright cloth with a gold fringe
      sitter(0.75, by + 0.72, u, 0.05);
      legs(0.68, -0.72, by - 0.4, 0.75, 0.82, 0.22, col, true);
    },
  };

  return blockShow(B, (t, moved) => {
    B.mesh.position.x = -moved;
    fade = Math.min(1, t / 1.5);
    let any = false;
    units.forEach((u, k) => {
      i = k * PER;
      const X = x0 + dir * u.dx * s + v * t;
      const c = walk(S, K.f0, t, u.ph || 0), w = c * 6.283, nod = 0.06 * Math.sin(2 * w + 0.6);
      p = c + GAIT.beat; step = K.v / cadence(S, K.f0); bob = GAIT.bob(p);
      X0 = X; Z0 = -(d + u.dz * s); Y0 = ctx.terrain.height(from + X, d + u.dz * s) + 0.05 * s;
      DRAW[u.kind](u, w, nod);
      // a lantern carried at the front by dusk and night
      if (u.lamp && ctx.dusk) {
        const px = d * 0.0021, lx = u.kind === 'horse' ? 0.5 : 0.36, ly = u.kind === 'horse' ? 2.0 : 1.2;
        set(B.packed, i++, X0 + dir * lx * s, Y0 + ly * s, Z0 + 0.4 * s, px * 1.4, px * 1.4, px, 1.0, 0.82, 0.5, fade);
        set(B.packed, i++, X0 + dir * lx * s, Y0 + ly * s, Z0 + 0.3 * s, 0.6 * s * (1 + 0.3 * S.beat), 0.6 * s * (1 + 0.3 * S.beat), 0.3 * s, 1.0, 0.75, 0.4, 0.18 * fade);
      }
      while (i < (k + 1) * PER) hide(B.packed, i++);
      if (X - moved > -W - 8 * s) any = true;
    });
    touched(B.mesh, B.packed);
    return any && t < 60;
  });
}
