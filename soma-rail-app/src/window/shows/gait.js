// How legs move, for the shows whose animals walk or run (the herd in events.js, caravan.js,
// rider.js). A gait is the order the feet come down in and how long each stays down. From a gait
// and a phase of the stride this gives, for each foot, where it is against its own hip: planted
// and carried back under the body at the body's own ground speed while it is down (so it does not
// skate), then lifted and swung forward. The leg itself is two bones from hip to foot, the joint
// between them found by `bones` and bent the way that leg bends: a foreleg's knee forward (the
// lower leg tucks back under as it swings), a hind leg's hock backward.
// Legs are numbered 0 near hind, 1 near fore, 2 far hind, 3 far fore (a biped uses 0 and 2).

const fract = (v) => v - Math.floor(v);
const hump = (p, a, b) => (p > a && p < b ? Math.sin((Math.PI * (p - a)) / (b - a)) : 0);
const wave = (p, peak, n = 1) => Math.cos(6.2831853 * n * (p - peak));

// at: the phase each foot comes down at; duty: the share of the stride it stays down (less when
// the stride is too long for the leg: see pose); lift: how high the swinging foot is carried, in
// hip heights; bob(p): the body's rise in hip heights; pitch(p): its tilt, nose up positive (rad);
// beat: the phase that falls on the music's beat where a show keeps time (the heaviest footfall);
// close: a horse's gaits, which have no moment in the air between the hinds and the fores (see stride).
export const GAITS = {
  // four beats, a foot at a time: near hind, near fore, far hind, far fore
  walk: { at: [0, 0.25, 0.5, 0.75], duty: 0.64, lift: 0.13, bob: (p) => 0.012 * wave(p, 0.19, 2), pitch: () => 0, beat: 0.04 },
  // a camel's walk: the two legs of a side almost together, the fore a moment after the hind
  pace: { at: [0, 0.08, 0.5, 0.58], duty: 0.6, lift: 0.12, bob: (p) => 0.014 * wave(p, 0.33, 2), pitch: () => 0, beat: 0.06 },
  // diagonal pairs, and a moment in the air between them
  trot: { at: [0, 0.5, 0.5, 0], duty: 0.4, lift: 0.2, bob: (p) => 0.03 * wave(p, 0.45, 2), pitch: () => 0, beat: 0.05 },
  // three beats: the far hind; the near hind with the far fore; the near fore (the lead); then the air
  canter: { at: [0.22, 0.5, 0, 0.22], close: 1, duty: 0.34, lift: 0.24, bob: (p) => 0.045 * wave(p, 0.93), pitch: (p) => 0.055 * wave(p, 0.08), beat: 0.3 },
  // a horse's gallop: hind, hind, fore, fore, then gathered in the air with all four under it
  gallop: { at: [0.1, 0.52, 0, 0.4], close: 1, duty: 0.22, lift: 0.3, bob: (p) => 0.035 * wave(p, 0.88), pitch: (p) => 0.05 * wave(p, 0.02), beat: 0.5 },
  // the gallop of a gazelle or a dog: the hinds close together, then stretched out in the air,
  // the fores, then gathered in the air
  rotary: { at: [0.06, 0.5, 0, 0.56], duty: 0.2, lift: 0.32, bob: (p) => 0.03 * wave(p, 0.88) + 0.035 * wave(p, 0.38, 2), pitch: (p) => 0.07 * wave(p, 0.12), beat: 0.55 },
  // a deer's bound: off both hinds, a long leap stretched out, down on the fores, gathered, and again
  bound: {
    at: [0.03, 0.64, 0, 0.61], duty: 0.2, lift: 0.3,
    bob: (p) => 0.34 * hump(p, 0.2, 0.62) - 0.03 * hump(p, 0.62, 0.84) + 0.03 * hump(p, 0.84, 1) - 0.03 * hump(p, 0, 0.2),
    pitch: (p) => (p > 0.2 && p < 0.62 ? 0.2 * Math.cos((Math.PI * (p - 0.2)) / 0.42) : -0.2 * Math.cos((Math.PI * fract(p - 0.62)) / 0.58)),
    beat: 0.66,
  },
  // two legs: a walk (always a foot down) and a run (a moment in the air between footfalls)
  stroll: { at: [0, 0, 0.5, 0], duty: 0.6, lift: 0.1, bob: (p) => 0.02 * wave(p, 0.28, 2), pitch: () => 0, beat: 0.03 },
  run: { at: [0, 0, 0.5, 0], duty: 0.3, lift: 0.42, bob: (p) => 0.04 * wave(p, 0.4, 2), pitch: () => 0, beat: 0.05 },
};

// The gait a four-legged animal takes at a speed: by its Froude number (speed squared over g
// times the hip's height, both in the animal's own metres), as animals of any size do.
export function gaitAt(speed, hip, slowest = 'walk') {
  const fr = (speed * speed) / (9.8 * hip);
  return fr < 0.6 ? slowest : fr < 2.2 ? 'trot' : fr < 5 ? 'canter' : 'gallop';
}

// A stride laid out: G a gait, len the ground covered in one stride (speed over strides a second),
// reach the furthest a foot can be carried back under the body while it is down. Stride length
// times stride rate is the ground speed, so a foot that is down for `duty` of the stride travels
// duty * len back against the body. Where that is more than the leg can reach, the foot stays down
// for less of the stride (the gait opens out and the animal is in the air for longer); only below
// `least` does it slip. In a horse's canter and gallop the footfalls then come closer together too,
// so that the fores are still down before the hinds have left and all the time in the air is spent
// gathered.
export function stride(G, len, reach, least = 0.12) {
  const duty = Math.min(G.duty, Math.max(least, reach / Math.max(1e-3, len))), span = Math.min(reach, duty * len);
  const k = G.close ? 0.4 + 0.6 * (duty / G.duty) : 1;
  return { G, duty, span, at: k < 1 ? G.at.map((a) => a * k) : G.at, lift: G.lift * Math.min(1, 0.35 + span / Math.max(1e-3, reach)) };
}

// Foot k of stride St at phase p (0..1): out.x how far ahead of the middle of its stance it is,
// out.y how high off the ground (in hip heights), out.down 1 while it is planted, falling to 0 a
// little way into the swing and rising again before it lands. `out` is reused if given.
export function foot(St, k, p, out = {}) {
  const q = fract(p - St.at[k]), d = St.duty, span = St.span;
  if (q < d) { out.x = span * (0.5 - q / d); out.y = 0; out.down = 1; return out; }
  const u = (q - d) / (1 - d), u2 = u * u, u3 = u2 * u;
  // a curve that leaves the ground going back as fast as the ground does and comes down the same,
  // so the foot trails out behind before it is brought through, and is already moving back as it lands
  const m = -Math.min(1.5, (1 - d) / d) * span;
  out.x = (2 * u3 - 3 * u2 + 1) * (-span / 2) + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * (span / 2) + (u3 - u2) * m;
  out.y = St.lift * Math.sin(Math.PI * Math.pow(u, 0.8));
  out.down = Math.max(0, 1 - Math.min(u, 1 - u) / 0.18);
  return out;
}

// The two bones of a leg from the hip (hx, hy) to a foot wanted at (fx, fy): -> out = [joint x,
// joint y, foot x, foot y]. bend 1: the joint ahead of the line from hip to foot (a knee, and a
// foreleg's); -1: behind it (a hock). give: how far the bones may lengthen or shorten (a share of
// their length) to stand as a straight column while the foot is down, as a foreleg does with the
// shoulder sliding over it; `down` (0..1) is how much of that is taken. A foot out of reach is
// drawn at the full stretch of the leg, towards where it was wanted.
export function bones(hx, hy, fx, fy, L1, L2, bend = 1, give = 0, down = 0, out = []) {
  let dx = fx - hx, dy = fy - hy;
  const D0 = Math.max(1e-4, Math.hypot(dx, dy)), ux = dx / D0, uy = dy / D0;
  if (give > 0 && down > 0) {
    const k = 1 + down * (Math.min(1 + give, Math.max(1 - give, D0 / (0.995 * (L1 + L2)))) - 1);
    L1 *= k; L2 *= k;
  }
  const D = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, D0));
  const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  out[0] = hx + ux * a - bend * uy * h; out[1] = hy + uy * a + bend * ux * h;
  out[2] = hx + ux * D; out[3] = hy + uy * D;
  return out;
}
