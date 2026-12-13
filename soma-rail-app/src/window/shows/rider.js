// An ambient show: someone travelling the train's way on a path beside the line, 25 to 60 m out,
// going a little slower than the train, so it draws past them over a quarter of a minute (as the
// herd does): two or three cyclists, a rider at a canter, a dog sled, a runner, a scooter, a
// motorbike, a tuk-tuk or a camel at the trot (opt.style). Set in the land and SHARP: they barely
// move in the window. Each is drawn side on, larger than life, from small firm splats: wheels are
// rings, legs are thigh and shin. What runs does so by a gait (./gait.js) chosen by its speed (a
// horse beside a train at speed gallops; overtaking a slow one it trots or canters; a camel
// paces; the dogs trot or gallop), each foot planted and carried back under the body at the
// ground's speed, the stride as long as the ground covered in it. The pedalling or the stride
// keeps time with the music while there is a tempo to believe (a downstroke or a footfall on the
// beat), and by dusk and night they carry a lamp, whose halo swells a little on the beat.
import { GAITS, gaitAt, stride, foot, bones } from './gait.js';
export const name = 'rider';

const BRIGHT = [[0.8, 0.1, 0.08], [0.8, 0.68, 0.05], [0.05, 0.3, 0.75], [0.1, 0.6, 0.25], [0.8, 0.3, 0.55], [0.8, 0.4, 0.05], [0.05, 0.55, 0.6], [0.8, 0.8, 0.78]];
const SKIN = [[0.62, 0.44, 0.33], [0.45, 0.3, 0.2], [0.7, 0.53, 0.42], [0.32, 0.21, 0.14]];
const DARK = [0.06, 0.06, 0.065], LAMP = [1.0, 0.95, 0.82];
// Each style: how many figures and how far apart (m, before scaling), how far out, the gait's
// natural rate (footfalls or pedal strokes a second) and how many of them make a cycle of the
// legs, and where its lamp is (in the figure's own metres; it faces +x, its feet at y = 0).
const STYLES = {
  cyclists: { n: [2, 3], gap: 2.4, d: [25, 45], f0: 1.5, per: 2, lamp: [0.52, 0.92], tail: [-0.62, 0.86], splats: 48 },
  horse: { n: [1, 1], gap: 0, d: [30, 55], f0: 1.8, per: 1, lamp: [0.24, 2.42], splats: 36 },
  dogsled: { n: [1, 1], gap: 0, d: [30, 50], f0: 2.4, per: 1, lamp: [-0.84, 1.72], splats: 150 },
  runner: { n: [1, 2], gap: 1.6, d: [25, 38], f0: 2.8, per: 2, lamp: [0.2, 1.66], splats: 22 },
  scooter: { n: [1, 1], gap: 0, d: [25, 42], f0: 0, per: 1, lamp: [0.7, 1.06], tail: [-0.78, 0.6], splats: 52 },
  motorbike: { n: [1, 1], gap: 0, d: [25, 42], f0: 0, per: 1, lamp: [0.74, 0.98], tail: [-0.92, 0.9], splats: 52 },
  tuktuk: { n: [1, 1], gap: 0, d: [25, 42], f0: 0, per: 1, lamp: [0.94, 1.0], tail: [-1.02, 0.7], splats: 48 },
  camel: { n: [1, 2], gap: 3.4, d: [35, 60], f0: 1.6, per: 1, lamp: [0.3, 2.0], splats: 40 },
};

// The cycles of a gait t seconds in. While the beat clock is to be believed it runs from that
// clock, a whole number of footfalls to a beat or of beats to a footfall (whichever is nearest
// the gait's own rate), so the footfalls land on beats; otherwise at its own rate.
function gait(S, f0, per, t, ph) {
  if (S.chaseOn > 0.5 && S.bpm > 40) {
    const r = S.bpm / 60 / f0, k = r >= 1 ? 1 / Math.round(r) : Math.round(1 / r);   // footfalls a beat
    return (S.chase * k + ph) / per;
  }
  return (f0 * t + ph) / per;
}
// ...and how many of those cycles a second that is (the stride's length follows from it)
function cadence(S, f0, per) {
  if (S.chaseOn > 0.5 && S.bpm > 40) {
    const r = S.bpm / 60 / f0, k = r >= 1 ? 1 / Math.round(r) : Math.round(1 / r);
    return ((S.bpm / 60) * k) / per;
  }
  return f0 / per;
}

export function make(T, rng, ctx, strength, opt = {}) {
  const { S, set, block, blockShow, touched, SHARP, pick } = T;
  const style = STYLES[opt.style] ? opt.style : 'cyclists', K = STYLES[style];
  const n = opt.n || K.n[0] + Math.floor(rng() * (K.n[1] - K.n[0] + 1));
  const d = opt.d || K.d[0] + (K.d[1] - K.d[0]) * rng(), s = opt.s || 1.1 * (1 + d / 200), from = S.travelled;
  const W = ctx.tanHalfH * d, len = (n - 1) * K.gap * s + 8 * s;
  // In view for 12 to 20 s: the train gains on them by the window's width and their own length in
  // that time. If the train is too slow for that (standing, or just starting), they overtake it
  // instead, coming in from the left.
  const dur = 12 + 8 * rng(), vr = (2 * W + len) / dur;
  const behind = ctx.pace - vr < 3, v = behind ? ctx.pace + vr : ctx.pace - vr;
  const x0 = behind ? -W - 4 * s : W + len;
  // What has legs: its speed over the ground in its own metres, the gait that goes with it, and
  // (each frame, in the update) the ground one stride covers. A runner keeping up with a train
  // takes a sprinter's quick steps rather than its own easy ones.
  const pace = Math.abs(v) / s, DOG = 1.3;
  const f0 = style === 'runner' ? Math.min(4.4, Math.max(K.f0, pace / 2.3)) : K.f0;
  const GAIT = GAITS[style === 'horse' ? gaitAt(pace, 1.15) : style === 'camel' ? 'pace' : style === 'dogsled' ? (gaitAt(pace / DOG, 0.45, 'trot') === 'trot' ? 'trot' : 'rotary') : 'run'];
  const ft = {}, bn = [];
  let span = 1;
  const figs = [];
  for (let k = 0; k < n; k++) {
    figs.push({
      dx: -k * K.gap * s * (1 + 0.15 * rng()), dz: (k % 2 ? 0.8 : 0) + 0.6 * rng(), ph: k ? rng() * 2 : 0, wob: rng() * 6.283,
      c1: pick(rng, BRIGHT), c2: pick(rng, BRIGHT), skin: pick(rng, SKIN), two: rng() < 0.45, k,
    });
  }
  const per = K.splats, B = block(n * per);
  const lit = ctx.dusk;
  let i = 0, X0 = 0, Y0 = 0, Z0 = 0, fade = 1;
  const thin = Math.max(0.035 * s, d * 0.0016);
  // a splat at (x, y) in the figure's own metres, dz towards the eye; and a limb between two points
  const P = (x, y, dz, sx, sy, c, rot = 0, a = 1) => set(B.packed, i++, X0 + x * s, Y0 + y * s, Z0 + dz * s, Math.max(sx * s, thin), Math.max(sy * s, thin), 0.05 * s, c[0], c[1], c[2], a * fade, rot, SHARP);
  const L = (x1, y1, x2, y2, w, dz, c, a = 1) => { const dx = x2 - x1, dy = y2 - y1; P((x1 + x2) / 2, (y1 + y2) / 2, dz, Math.hypot(dx, dy) * 0.3 + w * 0.3, w, c, Math.atan2(dy, dx), a); };
  // a wheel: a ring of ten short pieces of tyre and its hub
  const wheel = (cx, cy, r, dz, hub = [0.5, 0.5, 0.52]) => {
    for (let k = 0; k < 10; k++) { const a = k * 0.6283; P(cx + r * Math.cos(a), cy + r * Math.sin(a), dz, r * 0.33, 0.03, DARK, a + 1.5708); }
    P(cx, cy, dz + 0.01, 0.04, 0.04, hub);
  };
  // the knee of a leg from hip to foot (two bones, L1 and L2), bent forward (fwd 1) or back (-1)
  const knee = (hx, hy, fx, fy, L1, L2, fwd = 1) => {
    const dx = fx - hx, dy = fy - hy, D = Math.max(1e-3, Math.min(L1 + L2 - 1e-3, Math.hypot(dx, dy)));
    const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy), a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    return [hx + ux * a - fwd * uy * h, hy + uy * a + fwd * ux * h];
  };
  const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // a seated rider's figure: hip, knee and foot, torso to the shoulder, head and helmet or hat, an arm to the hands
  const sitter = (hip, kn, ft, sh, hands, body, legs, skin, hat, dz = 0.2) => {
    L(hip[0], hip[1], kn[0], kn[1], 0.08, dz, legs); L(kn[0], kn[1], ft[0], ft[1], 0.065, dz, legs);
    L(hip[0], hip[1], sh[0], sh[1], 0.14, 0, body);
    P(sh[0] + 0.05, sh[1] + 0.15, 0, 0.085, 0.09, skin);
    P(sh[0] + 0.04, sh[1] + 0.21, 0.01, 0.1, 0.065, hat);
    const el = [(sh[0] + hands[0]) / 2 + 0.02, (sh[1] + hands[1]) / 2 - 0.08];
    L(sh[0], sh[1], el[0], el[1], 0.06, 0.25, body); L(el[0], el[1], hands[0], hands[1], 0.05, 0.25, skin);
  };

  const DRAW = {
    cyclists(o, c) {
      const th = c * 6.283, bob = 0.012 * Math.sin(2 * th);
      wheel(-0.52, 0.34, 0.34, 0); wheel(0.52, 0.34, 0.34, 0);
      const bike = o.k % 2 ? [0.75, 0.75, 0.74] : o.c2;
      const bb = [-0.05, 0.3], seat = [-0.17, 0.84], head = [0.4, 0.8], hb = [0.44, 0.62];
      L(bb[0], bb[1], seat[0], seat[1], 0.03, 0, bike); L(seat[0], seat[1], head[0], head[1], 0.028, 0, bike);
      L(bb[0], bb[1], hb[0], hb[1], 0.032, 0, bike); L(bb[0], bb[1], -0.52, 0.34, 0.024, 0, bike);
      L(seat[0], seat[1], -0.52, 0.34, 0.022, 0, bike); L(0.42, 0.72, 0.52, 0.34, 0.024, 0, bike);
      L(0.38, 0.86, 0.5, 0.86, 0.025, 0.05, DARK); P(-0.2, 0.88, 0.05, 0.1, 0.025, DARK);
      const hip = [-0.19, 0.95 + bob], sh = [0.22, 1.33 + bob], cr = 0.17;
      // the far leg behind the bike, the near one in front
      for (const side of [1, 0]) {
        // (the bike faces +x: the pedals turn clockwise as the window sees them, the top going forward)
        const a = -th + side * Math.PI, ft = [bb[0] + cr * Math.cos(a), bb[1] + cr * Math.sin(a)], kn = knee(hip[0], hip[1], ft[0], ft[1], 0.47, 0.47);
        const dz = side ? -0.25 : 0.25, k = side ? 0.6 : 1;
        L(hip[0], hip[1], kn[0], kn[1], 0.085, dz, dim([0.05, 0.05, 0.06], 1)); L(kn[0], kn[1], ft[0], ft[1], 0.06, dz, dim(o.skin, k));
        P(ft[0] + 0.04, ft[1], dz, 0.06, 0.03, side ? DARK : [0.75, 0.75, 0.74]);
      }
      L(hip[0], hip[1], sh[0], sh[1], 0.15, 0.05, o.c1); P(hip[0] + 0.15, hip[1] + 0.2, 0.06, 0.16, 0.11, o.c1, 0.75);
      P(sh[0] + 0.12, sh[1] + 0.1, 0.05, 0.085, 0.085, o.skin);
      P(sh[0] + 0.1, sh[1] + 0.16, 0.06, 0.12, 0.065, o.c2, -0.15);
      L(sh[0], sh[1], 0.34, 1.08, 0.06, 0.3, o.c1); L(0.34, 1.08, 0.47, 0.88, 0.05, 0.3, o.skin);
    },
    horse(o, c) {
      const w = c * 6.283, p = c + GAIT.beat, H = 1.15, rise = H * GAIT.bob(p), rock = GAIT.pitch(p), col = o.coat, dk = dim(col, 0.65);
      const by = 1.3 + rise, St = stride(GAIT, span, 1.05 * H, 0.14), nod = 0.7 * rock;
      // the legs, the far pair first (darker, behind): two bones from hip to hoof, the fore knee
      // folding forward as the leg comes through, the hock back; a foot in the air comes up with the body
      for (const j of [2, 3, 0, 1]) {
        const fore = j % 2, near = j < 2, hx = (fore ? 0.5 : -0.52) + (near ? 0 : 0.05), hy = by - 0.15 + hx * rock;
        foot(St, j, p, ft);
        const fy = H * ft.y + (1 - ft.down) * Math.max(0, 0.85 * rise);
        if (fore) bones(hx, hy, hx + 0.04 + ft.x, fy, 0.505 * H, 0.505 * H, 1, 0.1, ft.down, bn);
        else bones(hx, hy, hx - 0.04 + ft.x, fy, 0.6 * H, 0.5 * H, -1, 0, 0, bn);
        const dz = near ? 0.3 : -0.3, cc = near ? col : dk;
        L(hx, hy, bn[0], bn[1], fore ? 0.1 : 0.12, dz, cc); L(bn[0], bn[1], bn[2], bn[3], 0.055, dz, dim(cc, 0.8));
        P(bn[2] + 0.02, bn[3] + 0.02, dz, 0.055, 0.035, dim(cc, 0.4));
      }
      L(-0.62, by + 0.05, 0.62, by + 0.05 + 1.24 * rock, 0.3, 0, col);                    // the body
      P(-0.45, by + 0.06, 0.02, 0.26, 0.26, col); P(0.45, by + 0.04, 0.02, 0.24, 0.26, col);
      L(0.55, by + 0.2, 0.92, by + 0.72 + nod, 0.15, 0.02, col);                           // the neck (it nods with the stride), and the mane along it
      L(0.5, by + 0.32, 0.86, by + 0.8 + nod, 0.05, -0.02, o.mane);
      L(0.9, by + 0.8 + nod, 1.18, by + 0.58 + 1.4 * nod, 0.09, 0.03, dk);                 // the head
      P(0.86, by + 0.88 + nod, 0.03, 0.025, 0.06, dk);
      L(-0.66, by + 0.12, -0.86, by - 0.35 + 0.08 * Math.sin(w), 0.06, -0.05, o.mane);   // the tail
      // the rider, rising and falling with the horse
      const sy = by + 0.33;
      P(0.02, sy - 0.02, 0.06, 0.2, 0.05, o.c2);                                           // the saddle cloth
      sitter([0, sy], [0.24, sy - 0.25], [0.18, sy - 0.62], [0.12, sy + 0.55], [0.58, by + 0.62], o.c1, [0.55, 0.5, 0.42], o.skin, DARK, 0.32);
    },
    dogsled(o, c) {
      // the sled and its musher at the back, the team in pairs on the gangline ahead
      const wood = [0.36, 0.24, 0.13];
      L(-1.3, 0.06, 1.0, 0.06, 0.025, 0.2, wood); L(1.0, 0.06, 1.24, 0.34, 0.025, 0.2, wood);
      L(-0.85, 0.32, 0.95, 0.32, 0.04, 0.15, wood); L(-0.6, 0.08, -0.6, 0.32, 0.02, 0.15, wood); L(0.5, 0.08, 0.5, 0.32, 0.02, 0.15, wood);
      P(-0.05, 0.47, 0.1, 0.5, 0.14, o.c2); P(-0.15, 0.58, 0.11, 0.3, 0.08, dim(o.c2, 0.8));   // the load
      L(-1.18, 0.08, -0.95, 1.02, 0.025, 0.2, wood);                                       // the handlebar
      const bob = 0.02 * Math.sin(c * 12.566);
      for (const [fx, dz] of [[-1.2, -0.15], [-1.0, 0.15]]) L(-1.08, 0.95 + bob, fx, 0.12, 0.08, dz, [0.12, 0.12, 0.14]);
      L(-1.08, 0.95 + bob, -0.92, 1.5 + bob, 0.18, 0, o.c1);                                 // the parka
      P(-0.86, 1.66 + bob, 0, 0.12, 0.12, [0.7, 0.66, 0.6]); P(-0.84, 1.66 + bob, 0.02, 0.07, 0.075, o.skin);   // the hood's fur round the face
      L(-0.92, 1.42 + bob, -0.95, 1.02, 0.07, 0.25, o.c1);
      // (the dogs drawn a third over the sled's scale: life size, a team reads as a smudge)
      const nd = o.dogs, g = 1.3, lead = 2.1 + (nd / 2 - 1) * 1.25 * g;
      L(1.2, 0.38, lead + 0.3, 0.5 * g, 0.012, 0, [0.15, 0.13, 0.1], 0.8);                 // the gangline
      for (let k = 0; k < nd; k++) {
        const pr = k >> 1, far = k % 2 === 0, x = 2.1 + pr * 1.25 * g + (far ? 0.3 : 0), dz = far ? -0.7 : 0.35;
        // (each pair a little behind the pair ahead in its stride, and the two of a pair not quite together)
        const pd = c + GAIT.beat + pr * 0.11 + (far ? 0.055 : 0), w = pd * 6.283, col = dim(o.coats[k], far ? 0.75 : 1), dk = dim(col, 0.6), lt = far ? [0.6, 0.6, 0.58] : [0.78, 0.78, 0.76];
        const H = 0.45 + (o.ys[k] || 0), rise = 1.5 * H * GAIT.bob(pd), tilt = GAIT.pitch(pd), St = stride(GAIT, span / g, 0.95 * H, 0.14);
        const by = (0.05 + H + rise) * g, D = (dx, dy, sx, sy, cc, rot = 0, zz = 0) => P(x + dx * g, by + dy * g, dz + zz, sx * g, sy * g, cc, rot);
        for (const j of [2, 3, 0, 1]) {
          const fore = j % 2, nr = j < 2, hx = fore ? 0.24 : -0.25, HL = H + 0.05, hy = HL + rise + hx * tilt;   // (the hip up inside the body)
          foot(St, j, pd, ft);
          const fy = H * ft.y + (1 - ft.down) * Math.max(0, 0.85 * rise);
          if (fore) bones(hx, hy, hx + 0.02 + ft.x, fy, 0.51 * HL, 0.51 * HL, 1, 0.1, ft.down, bn);
          else bones(hx, hy, hx - 0.02 + ft.x, fy, 0.6 * HL, 0.5 * HL, -1, 0, 0, bn);
          const zz = dz + (nr ? 0.08 : -0.08), cc = nr ? dk : dim(dk, 0.75);
          L(x + hx * g, hy * g, x + bn[0] * g, bn[1] * g, 0.04 * g, zz, cc); L(x + bn[0] * g, bn[1] * g, x + bn[2] * g, bn[3] * g, 0.028 * g, zz, cc);
        }
        D(0, 0, 0.36, 0.12, col, tilt); D(-0.02, 0.08, 0.28, 0.05, dk, 0, 0.01);
        D(0.18, -0.07, 0.16, 0.06, lt, 0, 0.01);
        D(0.45, 0.15, 0.12, 0.09, col); D(0.57, 0.11, 0.07, 0.04, lt, 0, 0.01); D(0.42, 0.27, 0.03, 0.055, dk, 0, 0.01);
        D(-0.4, 0.16, 0.1, 0.045, col, 1.0 + 0.2 * Math.sin(w));
      }
    },
    runner(o, c) {
      const p = c + GAIT.beat, H = 0.93, bob = H * GAIT.bob(p), St = stride(GAIT, span, 0.9, 0.16);
      const hip = [0, 0.95 + bob], sh = [0.1, 1.45 + bob];
      // a leg (thigh and shin to a foot the gait places, the heel kicked up behind as it comes
      // through) and the arm of that side, swinging against it
      const limbs = (j, dz, k) => {
        foot(St, j, p, ft); bones(hip[0], hip[1], ft.x - 0.05, H * ft.y + 0.02, 0.47, 0.48, 1, 0.04, ft.down, bn);
        L(hip[0], hip[1], bn[0], bn[1], 0.08, dz, dim(o.c2, k)); L(bn[0], bn[1], bn[2], bn[3], 0.06, dz, dim(o.skin, k));
        P(bn[2] + 0.07, bn[3], dz, 0.08, 0.035, dim([0.78, 0.78, 0.78], k));
        const ua = -0.6 * Math.max(-1.1, Math.min(1.1, (2 * ft.x) / St.span)), el = [sh[0] + 0.3 * Math.sin(ua), sh[1] - 0.3 * Math.cos(ua)], fa = ua + 1.4;
        L(sh[0], sh[1], el[0], el[1], 0.055, dz, dim(o.skin, k)); L(el[0], el[1], el[0] + 0.26 * Math.sin(fa), el[1] - 0.26 * Math.cos(fa), 0.05, dz, dim(o.skin, k));
      };
      limbs(2, -0.2, 0.6);
      L(hip[0], hip[1], sh[0], sh[1], 0.14, 0, o.c1); P(hip[0], hip[1], 0.01, 0.12, 0.1, o.c2);
      P(sh[0] + 0.05, sh[1] + 0.17, 0, 0.085, 0.095, o.skin); P(sh[0] + 0.06, sh[1] + 0.24, 0.01, 0.1, 0.045, o.c2, -0.1);
      limbs(0, 0.2, 1);
    },
    scooter(o) {
      const body = o.paint;
      wheel(-0.52, 0.24, 0.24, 0); wheel(0.64, 0.24, 0.24, 0);
      // the rounded cowl over the engine, the flat floor, the leg shield rising to the headset
      P(-0.42, 0.56, 0.04, 0.32, 0.19, body); P(-0.62, 0.46, 0.04, 0.16, 0.15, body); P(-0.2, 0.44, 0.04, 0.14, 0.1, body);
      L(-0.08, 0.3, 0.44, 0.3, 0.05, 0.04, body); L(0.44, 0.3, 0.58, 1.0, 0.085, 0.04, body);
      P(0.64, 0.5, 0.05, 0.17, 0.055, body, -0.15); P(0.6, 1.06, 0.04, 0.11, 0.065, body);
      L(0.5, 1.1, 0.68, 1.1, 0.025, 0.05, DARK); P(-0.36, 0.78, 0.05, 0.3, 0.05, [0.12, 0.1, 0.09]);
      if (o.two) sitter([-0.58, 0.88], [-0.2, 0.9], [-0.14, 0.42], [-0.53, 1.4], [-0.18, 1.06], o.c2, [0.2, 0.22, 0.3], o.skin, [0.25, 0.15, 0.1], 0.25);
      sitter([-0.2, 0.86], [0.22, 0.88], [0.3, 0.36], [-0.12, 1.41], [0.52, 1.1], o.c1, [0.25, 0.27, 0.32], o.skin, [0.78, 0.76, 0.7], 0.3);
    },
    motorbike(o) {
      wheel(-0.68, 0.31, 0.31, 0); wheel(0.72, 0.31, 0.31, 0);
      P(-0.02, 0.45, 0.02, 0.25, 0.15, [0.2, 0.2, 0.21]); P(0.18, 0.84, 0.03, 0.26, 0.1, o.paint);
      P(-0.32, 0.86, 0.03, 0.3, 0.055, DARK); P(-0.68, 0.86, 0.02, 0.2, 0.06, o.paint, 0.15);
      L(0.55, 1.05, 0.72, 0.31, 0.035, 0.03, [0.6, 0.6, 0.62]); L(-0.2, 0.33, -0.8, 0.42, 0.04, 0.05, [0.6, 0.6, 0.62]);
      L(0.46, 1.08, 0.62, 1.1, 0.025, 0.05, DARK);
      if (o.two) sitter([-0.6, 0.98], [-0.3, 0.86], [-0.4, 0.5], [-0.55, 1.5], [-0.25, 1.15], o.c2, [0.2, 0.22, 0.3], o.skin, [0.2, 0.15, 0.1], 0.25);
      sitter([-0.28, 0.95], [0.15, 0.86], [-0.02, 0.46], [0.02, 1.45], [0.55, 1.1], o.c1, [0.2, 0.2, 0.24], o.skin, o.c2, 0.3);
    },
    tuktuk(o) {
      const body = o.paint, hood = [0.08, 0.09, 0.08];
      wheel(-0.7, 0.2, 0.2, 0); wheel(0.85, 0.2, 0.2, 0);
      // the passengers behind, and the driver, seen through the open sides
      for (const hx of [-0.6, -0.32]) { L(hx, 0.85, hx + 0.03, 1.3, 0.13, -0.1, dim(o.c2, 0.6)); P(hx + 0.04, 1.44, -0.1, 0.08, 0.09, dim(o.skin, 0.7)); }
      L(0.38, 0.95, 0.42, 1.38, 0.13, -0.05, o.c1); P(0.45, 1.52, -0.05, 0.08, 0.09, o.skin);
      P(-0.35, 0.58, 0.05, 0.62, 0.2, body); L(-0.95, 0.5, -0.95, 1.2, 0.12, 0.05, body);
      L(0.55, 0.35, 0.86, 1.2, 0.13, 0.05, body); P(0.86, 0.36, 0.06, 0.2, 0.06, body, -0.2);
      L(0.86, 1.2, 0.75, 1.72, 0.04, 0.06, [0.3, 0.35, 0.38], 0.6);                        // the windscreen
      L(-0.98, 1.78, 0.78, 1.78, 0.07, 0, hood); L(-0.98, 1.78, -0.98, 1.0, 0.03, 0.06, hood); L(0.35, 1.76, 0.4, 0.95, 0.03, 0.06, hood);
      P(-0.2, 1.84, 0.02, 0.5, 0.03, dim(body, 0.8));
    },
    camel(o, c) {
      const w = c * 6.283, p = c + GAIT.beat, H = 1.6, bob = 2.5 * H * GAIT.bob(p), col = o.coat, dk = dim(col, 0.65), by = 1.85 + bob;
      // a pace: the two legs of a side together, the far side first (darker, behind). At speed
      // each side is down only briefly and it flies between them.
      const St = stride(GAIT, span, 0.85 * H, 0.14);
      for (const j of [2, 3, 0, 1]) {
        const fore = j % 2, near = j < 2, hx = (fore ? 0.48 : -0.45) + (near ? 0 : 0.05), hy = by - 0.25;
        foot(St, j, p, ft);
        const fy = H * ft.y + (1 - ft.down) * Math.max(0, 0.85 * bob);
        if (fore) bones(hx, hy, hx + 0.04 + ft.x, fy, 0.44 * H, 0.57 * H, 1, 0.1, ft.down, bn);
        else bones(hx, hy, hx - 0.04 + ft.x, fy, 0.52 * H, 0.58 * H, -1, 0, 0, bn);
        const dz = near ? 0.3 : -0.3, cc = near ? col : dk;
        L(hx, hy, bn[0], bn[1], 0.1, dz, cc); L(bn[0], bn[1], bn[2], bn[3], 0.055, dz, dim(cc, 0.85)); P(bn[2] + 0.04, bn[3] + 0.03, dz, 0.07, 0.035, dim(cc, 0.6));
      }
      P(0, by, 0, 0.62, 0.28, col); P(-0.04, by + 0.3, 0.01, 0.3, 0.22, col);          // the body and its hump
      L(0.55, by + 0.02, 0.95, by - 0.28, 0.14, 0.02, col); L(0.95, by - 0.28, 1.2, by + 0.25 + 0.04 * Math.sin(2 * w), 0.11, 0.02, col);   // the neck, down and up
      P(1.34, by + 0.3 + 0.04 * Math.sin(2 * w), 0.03, 0.19, 0.085, dk, -0.25); P(1.2, by + 0.4, 0.03, 0.025, 0.04, dk);
      L(-0.6, by + 0.05, -0.68, by - 0.4, 0.03, -0.05, dk);
      // the rider on the hump, on a bright saddle cloth; a rope rein to the head
      P(-0.04, by + 0.45, 0.04, 0.32, 0.07, o.c2);
      sitter([0, by + 0.52], [0.3, by + 0.44], [0.36, by + 0.12], [0.05, by + 1.06], [0.42, by + 0.72], o.robe, o.robe, o.skin, o.cloth, 0.32);
      L(0.42, by + 0.72, 1.3, by + 0.28, 0.012, 0.1, [0.2, 0.15, 0.1], 0.7);
    },
  };
  const COATS = { horse: [[0.2, 0.12, 0.08], [0.1, 0.08, 0.07], [0.42, 0.36, 0.3], [0.33, 0.18, 0.09], [0.6, 0.58, 0.55]], camel: [[0.62, 0.48, 0.3], [0.55, 0.4, 0.24], [0.68, 0.56, 0.38]] };
  const DOGS = [[0.25, 0.24, 0.24], [0.16, 0.15, 0.14], [0.42, 0.32, 0.22], [0.34, 0.34, 0.36], [0.1, 0.09, 0.09]];   // (dark saddles: pale dogs vanish on snow and salt)
  const PAINT = { scooter: [[0.55, 0.75, 0.66], [0.8, 0.76, 0.62], [0.7, 0.1, 0.08], [0.45, 0.62, 0.75], [0.8, 0.65, 0.15]], motorbike: [[0.7, 0.08, 0.06], [0.08, 0.1, 0.12], [0.1, 0.25, 0.6], [0.75, 0.75, 0.74]], tuktuk: [[0.55, 0.65, 0.08], [0.1, 0.45, 0.2], [0.8, 0.62, 0.05], [0.15, 0.35, 0.65]] };
  for (const o of figs) {
    if (COATS[style]) o.coat = pick(rng, COATS[style]);
    o.mane = dim(o.coat || DARK, 0.5);
    if (PAINT[style]) o.paint = pick(rng, PAINT[style]);
    o.robe = pick(rng, [[0.75, 0.73, 0.68], [0.15, 0.2, 0.42], [0.45, 0.3, 0.2]]); o.cloth = pick(rng, [[0.78, 0.77, 0.74], [0.12, 0.18, 0.45], [0.7, 0.15, 0.1]]);
    o.dogs = opt.dogs || 6 + 2 * Math.floor(rng() * 2); o.coats = Array.from({ length: 8 }, () => pick(rng, DOGS)); o.ys = Array.from({ length: 8 }, () => 0.04 * (rng() - 0.5));
  }

  return blockShow(B, (t, moved) => {
    B.mesh.position.x = -moved;
    fade = Math.min(1, t / 1);
    let any = false;
    for (const o of figs) {
      i = o.k * per;
      const X = x0 + o.dx + v * t;
      const cyc = K.f0 ? gait(S, f0, K.per, t, o.ph) : 0;
      if (K.f0) span = pace / cadence(S, f0, K.per);
      X0 = X; Z0 = -(d + o.dz); Y0 = ctx.terrain.height(from + X, d + o.dz) + 0.08 * s + 0.02 * s * Math.sin(1.3 * t + o.wob) * (K.f0 ? 0 : 1);   // (lifted clear of the ground's own splats; a motor shivers over the bumps)
      DRAW[style](o, cyc);
      // the lamp: a bright point and its halo (swelling a little on the beat), the ground lit ahead, a red tail light
      if (lit) {
        const [lx, ly] = K.lamp, px = d * 0.0021, sw = 1 + 0.35 * S.beat;
        P(lx, ly, 0.4, Math.max(0.05, px * 1.4 / s), Math.max(0.05, px * 1.4 / s), LAMP);
        P(lx + 0.1, ly, 0.35, 0.45 * sw, 0.4 * sw, [1.0, 0.86, 0.6], 0, 0.2 * (ctx.night ? 1 : 0.6));
        set(B.packed, i++, X0 + (lx + 2.6) * s, Y0 + 0.05, Z0 + 0.5, 2.2 * s, 0.08, 0.9 * s, 1.0, 0.9, 0.72, (ctx.night ? 0.3 : 0.15) * fade, 0, SHARP);
        if (K.tail) P(K.tail[0], K.tail[1], 0.3, Math.max(0.04, px / s), Math.max(0.04, px / s), [1.0, 0.1, 0.06]);
      }
      while (i < (o.k + 1) * per) T.hide(B.packed, i++);
      if (behind ? X - moved < W + 12 * s : X - moved > -W - 12 * s) any = true;
    }
    touched(B.mesh, B.packed);
    return any && t < 45;
  });
}
