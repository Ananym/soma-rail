// Savannah (a draft): East African grassland under a big sky. A wide golden plain of tall grass
// that sways, flat-topped umbrella acacias alone and in open groves, baobabs, termite mounds,
// granite kopjes, a far escarpment and now and then a lone snow-capped volcano behind it; and in
// the middle distance the animals: giraffes among the acacias, elephants, zebra and wildebeest,
// gazelles, hippos and flamingos at the water, vultures and storks on the wing.
//
// The line passes through seven kinds of stretch, each 600 m to 2 km long, dealt so that no kind
// follows itself (seg(), kindAt()); the border between two is a ragged interleaving about 350 m wide:
//   PLAIN    open grass, lone acacias, the herds, termite mounds, a baobab
//   WOOD     acacia woodland in groves and glades: giraffes, elephants, antelope
//   RIVER    a muddy river 60 to 100 m out in a shallow valley, a gallery forest of figs and palms
//            on its far bank; wildebeest crossing, hippos, elephants at the bank
//   KOPJE    short pale grass and granite boulder piles, a lion on one, candelabra euphorbias
//   WATER    a pan of water with a green rim: elephants and zebra drinking, flamingos, storks
//   VILLAGE  a boma (thorn fence, round thatched huts, cattle, people in red), a red dirt road
//            with a safari truck, fields of maize; fires and lamps by night
//   BURN     black burnt ground with a flush of new green, charred trees, storks, smoke; by night
//            a line of fire out on the plain
//
// The ground is this biome's own: the shared terrain with the river's valley and the pan pressed
// into it (heightAt; `ground` below hands it to the shows). Everything that stands for more than a
// few metres is placed from world hashes; only grass tufts and far dots come from ctx.rng.
//
// The beat: every tree carries one grove group (acacias groups 0/2, everything else 1/3, by place,
// so neighbours alternate); grass sways (MOVE.SWAY); animals and people brighten (MOVE.FLASH) and
// never swell; flamingos, termite mounds and huts are chorus groups; vehicles are still.
// Dreamlike levels: giant baobabs (scale), floating kopjes (topology), giraffes with necks into
// the sky (logic).
//
// For scripts: _debug.layout(seed, x0, x1) lists the stretches and what stands in them.
import { hashInts, makeRng, noise1, noise2, fbm2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, FLIGHT, Q_ID, clamp, lerp, smooth, mix3, mul3, quatXTo, strut, flightCell, flyBody, flyWing,
  swayBlob, swayStrut, makeOut, worldSeed, cellsAround, detail, shade, jitter, fillGround, facetRock, grove,
  chorus, blob,
} from './kit.js';

const PAL = {
  ground: [0.62, 0.55, 0.3],
  underlay: [0.6, 0.53, 0.3],
  foliage: [0.24, 0.36, 0.15],
  scrub: [0.3, 0.34, 0.18],
};
const C = {
  gold: [0.74, 0.63, 0.31], straw: [0.8, 0.73, 0.47], deep: [0.6, 0.47, 0.22], dryGreen: [0.5, 0.52, 0.25],
  lush: [0.3, 0.47, 0.18], earth: [0.6, 0.36, 0.22], mud: [0.36, 0.29, 0.21], pale: [0.76, 0.71, 0.5],
  grit: [0.55, 0.51, 0.45], char: [0.17, 0.15, 0.13], ash: [0.42, 0.4, 0.36], flush: [0.36, 0.58, 0.2],
  road: [0.68, 0.43, 0.27], river: [0.45, 0.39, 0.26], glint: [0.6, 0.66, 0.68], pan: [0.34, 0.43, 0.5],
  maize: [0.34, 0.47, 0.19], tilled: [0.45, 0.29, 0.19], stubble: [0.76, 0.66, 0.42], farGrass: [0.6, 0.56, 0.34],
  ballast: [0.4, 0.36, 0.33],
  bark: [0.3, 0.24, 0.19], charBark: [0.06, 0.055, 0.05], acDark: [0.13, 0.2, 0.09], acLit: [0.4, 0.5, 0.2],
  fig: [0.12, 0.27, 0.11], palm: [0.24, 0.4, 0.16], baobab: [0.55, 0.46, 0.42], euph: [0.24, 0.38, 0.2],
  bush: [0.28, 0.33, 0.17], thorn: [0.3, 0.27, 0.22],
  granite: [0.56, 0.5, 0.44], mound: [0.62, 0.4, 0.26], pole: [0.26, 0.21, 0.17],
  zebra: [0.76, 0.74, 0.7], stripe: [0.09, 0.085, 0.085], gnu: [0.29, 0.265, 0.25], gazelle: [0.7, 0.5, 0.28],
  giraffe: [0.76, 0.62, 0.4], patch: [0.45, 0.27, 0.13], ele: [0.42, 0.39, 0.37], eleDust: [0.52, 0.4, 0.32],
  lion: [0.7, 0.54, 0.3], mane: [0.36, 0.22, 0.1], hippo: [0.25, 0.2, 0.21], white: [0.78, 0.78, 0.76],
  flamingo: [0.8, 0.5, 0.52], ivory: [0.78, 0.75, 0.64], skin: [0.24, 0.15, 0.1],
  hutWall: [0.5, 0.36, 0.26], thatch: [0.64, 0.54, 0.33], khaki: [0.6, 0.56, 0.4],
  smoke: [0.66, 0.64, 0.62],
  // the burn: black to charcoal ground, pale ash, the red earth under it, grass scorched but not burnt,
  // the new blades, dead leaves left on a scorched crown
  char0: [0.05, 0.046, 0.044], char1: [0.17, 0.155, 0.145], ashPale: [0.62, 0.6, 0.56], burnEarth: [0.46, 0.23, 0.14],
  scorch: [0.34, 0.24, 0.12], blade0: [0.15, 0.29, 0.07], blade1: [0.37, 0.55, 0.15], underFlush: [0.15, 0.24, 0.08],
  rust: [0.31, 0.2, 0.1], ember: [1.0, 0.42, 0.12],
  scarp: [0.36, 0.32, 0.3], scarpLit: [0.78, 0.66, 0.5], talus: [0.4, 0.39, 0.26], scarpSun: [0.68, 0.5, 0.36], scarpShade: [0.2, 0.19, 0.27], volcano: [0.33, 0.33, 0.38], snow: [0.8, 0.8, 0.8],
};
const SHUKA = [[0.7, 0.1, 0.08], [0.62, 0.12, 0.1], [0.2, 0.22, 0.55], [0.72, 0.16, 0.12], [0.5, 0.1, 0.3]];
const CATTLE = [[0.72, 0.7, 0.64], [0.4, 0.22, 0.12], [0.12, 0.1, 0.09], [0.6, 0.45, 0.3], [0.7, 0.66, 0.58]];
const TOURIST = [[0.76, 0.74, 0.7], [0.2, 0.34, 0.6], [0.7, 0.16, 0.12], [0.62, 0.58, 0.42], [0.2, 0.42, 0.3]];
const FIRE = [1.0, 0.58, 0.2], LAMP = [1.0, 0.8, 0.5];

const TERRAIN = { cutting: 0.9, roll: 2.2, rollScale: 300, rise: 0.008, hills: 34, hillScale: 2600, mountains: 0, mountainScale: 9000, mountainStart: 7000 };
const dials = (ctx) => ctx.dials || {};
const hourOf = (ctx) => (ctx.hour != null ? ((ctx.hour % 24) + 24) % 24 : 12);
const lightsOn = (ctx) => { const h = hourOf(ctx); return h >= 19.0 || h < 6.4; };
const U32 = 4294967296;

// ---------------------------------------------------------------------------------------------
// Small helpers (as mesa.js and dunes.js)
// ---------------------------------------------------------------------------------------------
function quatBasis(ax, ay, az, bx, by, bz) {
  const dt = ax * bx + ay * by + az * bz;
  bx -= dt * ax; by -= dt * ay; bz -= dt * az;
  const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
  const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
  const m00 = ax, m10 = ay, m20 = az, m01 = bx, m11 = by, m21 = bz, m02 = cx, m12 = cy, m22 = cz;
  const tr = m00 + m11 + m22;
  if (tr > 0) { const S2 = Math.sqrt(tr + 1) * 2; return [(m21 - m12) / S2, (m02 - m20) / S2, (m10 - m01) / S2, 0.25 * S2]; }
  if (m00 > m11 && m00 > m22) { const S2 = Math.sqrt(1 + m00 - m11 - m22) * 2; return [0.25 * S2, (m01 + m10) / S2, (m02 + m20) / S2, (m21 - m12) / S2]; }
  if (m11 > m22) { const S2 = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / S2, 0.25 * S2, (m12 + m21) / S2, (m02 - m20) / S2]; }
  const S2 = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / S2, (m12 + m21) / S2, 0.25 * S2, (m10 - m01) / S2];
}
// Thickness of a limb, leg or wire at distance d: never much under a pixel at 1080p.
const limb = (r, d) => Math.max(r, 0.0007 * d);
// A shaped splat: an ellipsoid with half-axes a along (ux, uy, uz), b and c across it (b the more
// upright of the two, or along x when a is upright). a, b, c are where the thing should END: a splat
// shows to about 1.6 of its scale, so the scale is ELL_K of the half-axis (a splat as large as the
// thing has a halo for an edge).
const ELL_K = 0.64;
function ell(out, x, y, z, a, b, c, ux, uy, uz, col, kind = KIND.OTHER, o = 1) {
  const ul = Math.hypot(ux, uy, uz) || 1;
  const q = Math.abs(uy / ul) > 0.98 ? quatBasis(ux / ul, uy / ul, uz / ul, 1, 0, 0) : quatBasis(ux / ul, uy / ul, uz / ul, 0, 1, 0);
  out(x, y, z, a * ELL_K, b * ELL_K, Math.max(c * ELL_K, 0.02), col[0], col[1], col[2], o, q[0], q[1], q[2], q[3], kind);
}
// An `out` that tags every splat with a motion class unless the splat brings its own; ground splats
// and lights are never tagged.
function withMove(out, move) {
  if (!move) return out;
  const m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv || (kind === KIND.GROUND || kind === KIND.LIGHT ? 0 : move));
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx; m.mag = out.mag;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}
// An `out` that magnifies whatever is drawn through it by k about (ax, ay, az): animals, people and
// huts are written in life-size metres and drawn larger than life so that they read.
function magOut(out, ax, ay, az, k, move = 0) {
  const m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) =>
    out(ax + (x - ax) * k, ay + (y - ay) * k, az + (z - az) * k, sx * k, sy * k, sz * k, r, g, b, o, qx, qy, qz, qw, kind, mv || (kind === KIND.GROUND || kind === KIND.LIGHT ? 0 : move));
  m.q = (x, y, z, sx, sy, sz, c, o, q, kind) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK / k; m.ctx = out.ctx;
  m.mag = (out.mag || 1) * k;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}
// The beat in turns: a thing takes its group from its world position, so it answers alike in every
// chunk that draws it. gPair(base): one of base and base + 2 (never lit together).
const bh = (salt, wx, d) => hashInts(salt, Math.round(wx * 2), Math.round(d * 2));
const gPair = (base, salt, wx, d) => grove(base + 2 * ((bh(salt, wx, d) >>> 7) & 1));
const gChorus = (salt, wx, d) => chorus((bh(salt, wx, d) >>> 7) & 7);
const FL = MOVE.FLASH, STL = MOVE.STILL;
function wallTone(nx, nz) { return 0.62 + 0.38 * Math.max(0, -nx) + 0.22 * Math.max(0, nz) - 0.06 * Math.max(0, nx); }
const sOf = (out, d, k = 0.9) => Math.max(0.1, detail(out, d, k));

// A flat rectangle: corner o, unit vectors e, f along its sides U and V metres long, splats about s
// apart. colorAt(u, v) -> colour or null for a hole.
function* panel(out, o, e, f, U, V, s, colorAt, kind, rng) {
  const nu = Math.max(1, Math.round(U / s)), nv = Math.max(1, Math.round(V / s));
  const q = quatBasis(e[0], e[1], e[2], f[0], f[1], f[2]);
  const th = Math.max(0.02, Math.min(U / nu, V / nv) * 0.15);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5 + (rng() - 0.5) * 0.2) / nu, b = (j + 0.5 + (rng() - 0.5) * 0.2) / nv;
      const c = colorAt(a * U, b * V);
      if (!c) continue;
      out(o[0] + e[0] * a * U + f[0] * b * V, o[1] + e[1] * a * U + f[1] * b * V, o[2] + e[2] * a * U + f[2] * b * V,
        (U / nu) * 0.72, (V / nv) * 0.72, th, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
}
// A closed box along the line: centre of its base (x, yb, d), L long, Wd deep, Hh high.
function* box(out, x, yb, d, L, Wd, Hh, col, s, kind, rng, o = {}) {
  const P = (a, b, h) => [x + a, yb + h, -(d + b)];
  const faces = [[P(-L / 2, -Wd / 2, 0), [1, 0, 0], L, 0, 1], [P(-L / 2, -Wd / 2, 0), [0, 0, -1], Wd, -1, 0], [P(L / 2, -Wd / 2, 0), [0, 0, -1], Wd, 1, 0]];
  for (let k = 0; k < 3; k++) {
    const [org, e, U, nx, nz] = faces[k], cc = mul3(col, wallTone(nx, nz));
    yield* panel(out, org, e, [0, 1, 0], U, Hh, s, o.colorAt ? (u, v) => o.colorAt(k, u, v, cc) : () => cc, kind, rng);
  }
  if (o.top !== false) { const tc = o.top || mul3(col, 1.1); yield* panel(out, P(-L / 2, -Wd / 2, Hh), [1, 0, 0], [0, 0, -1], L, Wd, s, () => tc, kind, rng); }
}
// A body of revolution all the way round: radius rad(t), t 0..1 up its height H. p: splat pitch;
// ny: how far the surface leans back (0 a wall, 0.6 a cone); tone(a, t) -> a brightness factor.
function* lathe(out, x, y0, d, H, rad, col, p, rng, kind = KIND.BUILDING, ny = 0.1, tone = null) {
  const Rm = Math.max(rad(0), rad(0.5), rad(1));
  const nh = clamp(Math.round(H / p), 2, 40), na = clamp(Math.round(6.283 * Rm / p), 6, 44);
  for (let j = 0; j < nh; j++) {
    const t = (j + 0.5) / nh, R = rad(t);
    if (R < 0.02) continue;
    const arc = Math.max(6.283 * R / na, 0.05) * 0.72, th = Math.max(0.03, arc * 0.3);
    for (let i = 0; i < na; i++) {
      const a = ((i + 0.5 + (j & 1) * 0.5) / na - 0.5) * 6.283, sa = Math.sin(a), ca = Math.cos(a);
      const c = jitter(mul3(shade(col, sa, ny, ca, 0.5, 0.6), tone ? tone(a, t) : 1), rng, 0.06);
      out(x + (R - th) * sa, y0 + t * H, -(d - (R - th) * ca), arc, (H / nh) * 0.66, th, c[0], c[1], c[2], 1, 0, Math.sin(a / 2), 0, Math.cos(a / 2), kind);
    }
    if (out.due()) yield;
  }
}
// A local frame on the ground: forward (fx, fd) in (x, distance); pz > 0 is the side away from the
// line. F(px, py, pz) -> splat-space point.
function frame(x, y0, d, fx, fd) {
  const fl = Math.hypot(fx, fd) || 1; fx /= fl; fd /= fl;
  let ax = -fd, ad = fx;
  if (ad < 0) { ax = -ax; ad = -ad; }
  const F = (px, py, pz = 0) => [x + fx * px + ax * pz, y0 + py, -(d + fd * px + ad * pz)];
  F.dir = (px, py, pz = 0) => [fx * px + ax * pz, py, -(fd * px + ad * pz)];
  return F;
}
// A thin member through several points, tapering from r0 to r1.
function poly(out, pts, r0, r1, c, kind = KIND.OTHER, per = 2) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], t = (i + 0.5) / (pts.length - 1);
    strut(out, a[0], a[1], a[2], b[0], b[1], b[2], r0 + (r1 - r0) * t, c, per, 1, kind);
  }
}

// ---------------------------------------------------------------------------------------------
// The world: the stretches along the line, and the ground with the river and the pan pressed in
// ---------------------------------------------------------------------------------------------
const K = { PLAIN: 0, WOOD: 1, RIVER: 2, KOPJE: 3, WATER: 4, VILLAGE: 5, BURN: 6 };
const KNAME = ['plain', 'wood', 'river', 'kopje', 'water', 'village', 'burn'];
const NK = 7;
const SEG = 1300, SEG_J = 700, BLEND = 175;    // a stretch is SEG +- SEG_J metres: 600 m to 2 km

function makeBase(seed, t) {
  return (x, dist) => {
    const bank = -t.cutting * Math.min(1, Math.max(0, (dist - 2) / 6));
    const nearFade = Math.min(1, Math.max(0, (dist - 8) / 60));
    const roll = nearFade > 0 ? (fbm2(x / t.rollScale, dist / t.rollScale, seed, 3) - 0.5) * 2 * t.roll * nearFade : 0;
    const rise = t.rise * Math.max(0, dist - 20);
    const hillFade = Math.min(1, Math.max(0, (dist - 250) / 900));
    const hills = hillFade > 0 ? fbm2(x / t.hillScale, dist / t.hillScale, seed + 7, 4) * t.hills * hillFade : 0;
    return bank + roll + rise + hills;
  };
}
// The ground without its rolling: what still water lies level with.
const trend = (d) => -TERRAIN.cutting * clamp((d - 2) / 6, 0, 1) + TERRAIN.rise * Math.max(0, d - 20);

const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W && (W.fast || ctx.seed == null)) return W;
  let base = ctx.terrain.height, fast = false;
  if (ctx.seed != null && ctx.terrain.shape && !ctx.terrain.shape.mountains) {
    const f = makeBase(ctx.seed, ctx.terrain.shape), r = makeRng(hashInts(ws, 77));
    let same = true;
    for (let k = 0; k < 24 && same; k++) {
      const x = (r() - 0.5) * 2e5, d = 2.5 + 14000 * Math.pow(r(), 2);
      if (Math.abs(f(x, d) - ctx.terrain.height(x, d)) > 1e-9) same = false;
    }
    if (same) { base = f; fast = true; }
  }
  if (W) { W.base = base; W.fast = fast; return W; }
  W = { ws, base, fast, segs: new Map(), perms: new Map(), places: new Map(), trees: new Map(), kopjes: new Map(), misc: new Map(), last: null };
  W.H = (wx, d) => heightAt(W, wx, d);
  W.terr = { height: W.H, stretch: ctx.terrain.stretch, shape: ctx.terrain.shape };
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}
// A copy of ctx standing on this biome's ground: every kit call gets this one.
function local(ctx) { const W = world(ctx); return [{ ...ctx, terrain: W.terr }, W]; }
const cache = (map, key, make) => { let v = map.get(key); if (v === undefined) { if (map.size > 6000) map.clear(); v = make(); map.set(key, v); } return v; };

// The kinds are dealt in shuffled hands of seven, so every kind comes round within about 9 km and
// none follows itself (a hand that would open with the last one's closing kind swaps its first two).
function permOf(W, b) {
  return cache(W.perms, b, () => {
    const r = makeRng(hashInts(W.ws, 4001, b)), p = [0, 1, 2, 3, 4, 5, 6];
    for (let i = NK - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    return p;
  });
}
function kindOf(W, k) {
  const b = Math.floor(k / NK), j = k - b * NK, p = permOf(W, b);
  if (j < 2 && p[0] === permOf(W, b - 1)[NK - 1]) return p[1 - j];
  return p[j];
}
const bound = (W, k) => k * SEG + (hashInts(W.ws, 4002, k) / U32 - 0.5) * SEG_J;
function seg(W, k) {
  let s = W.segs.get(k);
  if (s) return s;
  const lo = bound(W, k), hi = bound(W, k + 1), kind = kindOf(W, k), r = makeRng(hashInts(W.ws, 4003, k));
  s = { k, lo, hi, kind, len: hi - lo, mid: (lo + hi) / 2, seed: hashInts(W.ws, 4004, k), pk: kindOf(W, k - 1), nk: kindOf(W, k + 1), river: null, pan: null, road: null, bomas: [], fire: null };
  if (kind === K.RIVER) s.river = { d0: 60 + 8 * r(), w: 16 + 4 * r(), p1: r() * 6.283, p2: r() * 6.283 };
  else if (kind === K.WATER) s.pan = { x: s.mid + (r() - 0.5) * 0.2 * s.len, d: 70 + 12 * r(), rx: 48 + 20 * r(), rd: 21 + 6 * r() };
  else if (kind === K.VILLAGE) {
    s.road = { d0: 40 + 6 * r(), p1: r() * 6.283 };
    const nb = s.len > 1150 ? 2 : 1;
    for (let i = 0; i < nb; i++) {
      const bx = lo + s.len * (nb === 1 ? 0.36 + 0.28 * r() : i ? 0.64 + 0.12 * r() : 0.24 + 0.12 * r()), br = 20 + 6 * r();
      s.bomas.push({ x: bx, d: roadD(s, bx) + br + 8 + 6 * r(), r: br, seed: hashInts(s.seed, 31, i) });
    }
  } else if (kind === K.BURN) s.fire = { d: 520 + 500 * r(), p: r() * 6.283 };
  if (W.segs.size > 600) W.segs.clear();
  W.segs.set(k, s);
  return s;
}
function segAt(W, wx) {
  let s = W.last;
  if (s && wx >= s.lo && wx < s.hi) return s;
  const k = Math.floor(wx / SEG);
  s = seg(W, k);
  if (wx < s.lo) s = seg(W, k - 1); else if (wx >= s.hi) s = seg(W, k + 1);
  W.last = s;
  return s;
}
// The stretch of a given kind whose features reach wx: this one, or a neighbour within `reach`.
function featSeg(W, s, wx, kind, reach = 320) {
  if (s.kind === kind) return s;
  if (s.pk === kind && wx - s.lo < reach) return seg(W, s.k - 1);
  if (s.nk === kind && s.hi - wx < reach) return seg(W, s.k + 1);
  return null;
}
// The river's distance from the line: it comes in from the plain over the first 260 m of its
// stretch, runs along 60 to 100 m out, and swings away again at the end.
function riverD(s, wx) {
  const R = s.river, e = Math.min(wx - s.lo, s.hi - wx);
  if (e < -320) return 1e9;
  return R.d0 + 8 * Math.sin(wx / 110 + R.p1) + 4 * Math.sin(wx / 47 + R.p2) + (e < 260 ? 0.02 * Math.pow(260 - e, 1.75) : 0);
}
// The dirt road, likewise.
function roadD(s, wx) {
  const R = s.road, e = Math.min(wx - s.lo, s.hi - wx);
  if (e < -320) return 1e9;
  return R.d0 + 5 * Math.sin(wx / 130 + R.p1) + (e < 200 ? 0.03 * Math.pow(200 - e, 1.7) : 0);
}
// Which kind of country (wx, d) is. Inside a stretch, its kind; within BLEND of a border the two
// interleave in patches, more of the neighbour the nearer the border; and the border itself wanders
// with distance from the line, so it never runs square across the plain.
const KA = { kind: 0, s: null, e: 0, nb: 0 };
// How far out the burn's fire front stands at wx (burnFire draws it there; beyond it nothing has burnt).
const fireD = (s, wx) => s.fire.d + 90 * Math.sin(wx / 210 + s.fire.p) + 40 * Math.sin(wx / 67 + 2 * s.fire.p);
function kindAt(W, wx, d) {
  if (d > 60) wx += (noise1(d / 800, W.ws + 15) - 0.5) * Math.min(d, 2400) * 0.5;
  const s = segAt(W, wx), a = wx - s.lo, b = s.hi - wx;
  KA.s = s; KA.kind = s.kind; KA.e = a < b ? a : b; KA.nb = a < b ? s.pk : s.nk;
  if (a >= BLEND && b >= BLEND) return s.kind;
  const nz = noise2(wx / 75, d / 55, W.ws + 14);
  if (b < BLEND) { if (nz < 0.14 + 0.72 * (0.5 - 0.5 * b / BLEND)) KA.kind = s.nk; }
  else if (nz > 0.86 - 0.72 * (0.5 - 0.5 * a / BLEND)) KA.kind = s.pk;
  return KA.kind;
}
// The ground: the shared terrain, with the river's valley and the pan pressed into it. Each is a
// broad dip that begins at the line and deepens to the water, so the water is seen from the window
// over its own near bank; the far bank is short and steep (it faces the window).
function heightAt(W, wx, d) {
  let h = W.base(wx, d);
  if (d > 330 || d < 10) return h;
  const s = segAt(W, wx), rs = featSeg(W, s, wx, K.RIVER);
  if (rs) {
    const dr = riverD(rs, wx);
    if (dr < 300) {
      const hw = rs.river.w, k = d < dr - hw ? smooth(11, dr - hw, d) : d <= dr + hw ? 1 : 1 - smooth(dr + hw, dr + hw + 20, d);
      if (k > 0) h = lerp(h, trend(dr) - 3.3, k * smooth(300, 215, dr));
    }
  }
  const p = s.pan;
  if (p) {
    const ux = Math.abs(wx - p.x) / p.rx;
    if (ux < 2.2) {
      const rdx = ux < 1 ? p.rd * Math.sqrt(1 - ux * ux) : 0, dn = p.d - rdx - 3, df = p.d + rdx + 3;
      const kd = d < dn ? smooth(11, dn, d) : d <= df ? 1 : 1 - smooth(df, df + 18, d);
      if (kd > 0) h = lerp(h, trend(p.d) - 3.0, kd * (1 - smooth(1.0, 2.2, ux)));
    }
  }
  return h;
}
function field(W, wx, d) { return hashInts(W.ws, 4101, Math.floor(wx / 46), Math.floor(d / 34)) / U32; }

// The burnt ground. Black to charcoal, mottled; pale ash in streaks along the wind; the red earth
// showing where the grass was thin; islands the fire went round, gold with a scorched brown rim; and
// where the new grass is coming, only a dark green cast (the blades themselves are grass()'s). Near
// the line the pattern is laid out by pixel row (3000 / d) and long along the line, because the
// ground there is seen at a grazing angle and smeared along the line by the train's speed: bands
// read, spots do not. Beyond the fire front nothing has burnt yet.
function burnGround(W, wx, d, bs, c, rng) {
  const ws = W.ws, row = 3000 / d, ld = Math.log(d);
  if (bs.fire && d > 300 && d > fireD(bs, wx) - 4) return;
  const isl = noise2(wx / 64, ld * 1.5, ws + 16) + 0.1 * (noise2(wx / 7, row / 4, ws + 29) - 0.5);
  if (isl > 0.79) { setMix(c, c, C.scorch, 0.75 * (1 - smooth(0.79, 0.825, isl))); return; }
  // two sizes of pattern, the small one near the line and the large one further out (one size would
  // be specks far off or stripes the width of the window close by)
  const k = smooth(22, 60, d);
  let ash = 0, earth = 0;
  if (k < 1) {
    ash += (1 - k) * smooth(0.66, 0.77, noise2(wx / 4.5, row / 11, ws + 22));
    earth += (1 - k) * smooth(0.63, 0.75, noise2(wx / 7, row / 26, ws + 24));
  }
  if (k > 0) {
    ash += k * smooth(0.65, 0.78, noise2(wx / 26, row / 3.2, ws + 32));
    earth += k * smooth(0.6, 0.75, noise2(wx / 40, row / 8, ws + 34));
  }
  const m = rng ? rng() : 0.5;
  setMix(c, C.char0, C.char1, m * m);
  setMix(c, c, C.burnEarth, 0.85 * earth * (0.5 + 0.5 * m));
  setMix(c, c, C.ashPale, 0.85 * ash * smooth(0.2, 0.55, noise2(wx / 120, ld * 2.2, ws + 25)) * (0.4 + 0.6 * m));
  if (rng && d < 80) { const u = rng(); if (u < 0.07) setMix(c, c, C.ashPale, 0.5); else if (u < 0.13) setMix(c, c, C.burnEarth, 0.5); }
  const fl = smooth(0.43, 0.66, noise2(wx / 60, ld * 2.6, ws + 26)) * smooth(0.3, 0.62, noise2(wx / 12, row / 7, ws + 36)) * (bs.fire ? smooth(fireD(bs, wx) - 60, fireD(bs, wx) - 380, d) : 1);
  PA.fl = fl;
  setMix(c, c, C.underFlush, fl * (0.25 + 0.35 * smooth(90, 300, d)));
  if (isl > 0.74) setMix(c, c, C.scorch, 0.8 * smooth(0.74, 0.79, isl));
  PA.t = SF.CHAR;
}
// What the ground is at (wx, d) and its colour. PA.t says what kind of surface it is.
const SF = { GRASS: 0, WATER: 1, MUD: 2, ROAD: 3, CHAR: 4, FLUSH: 5, MAIZE: 6, BARE: 7, WET: 8 };
const PA = { t: 0, c: [0, 0, 0], kind: 0, far: false, fl: 0 };   // far: on the far side of the water; fl: how thick the burn's new grass is
function setMix(c, a, b, t) { c[0] = a[0] + (b[0] - a[0]) * t; c[1] = a[1] + (b[1] - a[1]) * t; c[2] = a[2] + (b[2] - a[2]) * t; }
function paint(W, wx, d, rng) {
  const c = PA.c, ws = W.ws;
  const n1 = noise2(wx / 31, d / 23, ws + 11), n2 = noise2(wx / 260, d / 190, ws + 12);
  let kind = kindAt(W, wx, d);
  // a burn's edge is ragged: tongues of black run out into the grass along the wind (the line's way)
  // and the grass runs back into the black, so the border is looked up a little way off, by a noise
  // that is long along the line and short across it
  if (KA.e < BLEND + 70 && (KA.s.kind === K.BURN || KA.nb === K.BURN)) {
    const row = 3000 / d;                                                   // (about the pixel row below the horizon)
    kind = kindAt(W, wx + (noise2(wx / 48, row / 16, ws + 27) - 0.5) * 130 + (noise2(wx / 9, row / 5, ws + 28) - 0.5) * 22, d);
  }
  const bs = KA.s, s = segAt(W, wx);
  PA.t = SF.GRASS; PA.kind = kind; PA.far = false; PA.fl = 0;
  setMix(c, C.gold, C.straw, n1);
  setMix(c, c, C.deep, 0.55 * smooth(0.5, 0.8, n2));
  if (kind === K.PLAIN) { if (n2 > 0.5 && noise2(wx / 64, d / 30, ws + 20) > 0.72) { setMix(c, c, C.earth, 0.6); PA.t = SF.BARE; } }
  else if (kind === K.WOOD) setMix(c, c, C.dryGreen, 0.3 + 0.4 * n2);
  else if (kind === K.KOPJE) { setMix(c, c, C.pale, 0.4); if (n1 > 0.72) { setMix(c, c, C.grit, 0.6); PA.t = SF.BARE; } }
  else if (kind === K.WATER) setMix(c, c, C.dryGreen, 0.35);
  else if (kind === K.RIVER) setMix(c, c, C.dryGreen, 0.3);
  else if (kind === K.VILLAGE) {
    setMix(c, c, C.earth, 0.22);
    if (d > 105 && d < 520) {
      const f = field(W, wx, d);
      if (f < 0.3) { setMix(c, C.maize, C.lush, n1 * 0.5); PA.t = SF.MAIZE; } else if (f < 0.48) { setMix(c, C.tilled, C.earth, n1 * 0.4); PA.t = SF.BARE; } else if (f < 0.62) setMix(c, C.stubble, C.straw, n1);
    }
  } else if (kind === K.BURN) burnGround(W, wx, d, bs, c, rng);
  if (d < 340) {
    const rs = featSeg(W, s, wx, K.RIVER);
    if (rs) {
      const dr = riverD(rs, wx), q = d - dr, hw = rs.river.w, aq = Math.abs(q);
      if (dr < 300) {
        if (aq < hw - 0.5) { setMix(c, C.river, C.glint, 0.75 * smooth(0.45, 0.75, noise2(wx / 9, d / 2.5, ws + 17))); PA.t = SF.WATER; }
        else if (aq < hw + 2.5) { setMix(c, C.mud, C.pale, q < 0 ? 0.5 * n1 : 0.1); PA.t = SF.MUD; }
        else if (q > 0 && q < hw + 6 + 8 * noise1(wx / 23, ws + 23)) { setMix(c, C.earth, C.mud, 0.3 * n1); if (noise2(wx / 6, d / 2, ws + 24) > 0.6) setMix(c, c, C.lush, 0.6); PA.t = SF.BARE; }
        else if (aq < 130) { setMix(c, c, C.lush, 0.85 * smooth(130, 20, aq)); if (aq < hw + 22) { PA.t = SF.WET; PA.far = q > 0; } }
      } else if (aq < 60) setMix(c, c, C.lush, 0.6);
    }
    const p = s.pan;
    if (p) {
      const ux = (wx - p.x) / p.rx, ud = (d - p.d) / p.rd, q = ux * ux + ud * ud;
      if (q < 1) { setMix(c, C.pan, C.glint, 0.8 * smooth(0.4, 0.75, noise2(wx / 10, d / 2.5, ws + 18))); PA.t = SF.WATER; }
      else if (q < 1.32) { setMix(c, C.mud, C.earth, 0.3 * n1); PA.t = SF.MUD; }
      else if (q < 7) { setMix(c, c, C.lush, 0.9 * smooth(7, 1.6, q)); if (q < 2.3) { PA.t = SF.WET; PA.far = ud > 0.3; } }
    }
    const vs = featSeg(W, s, wx, K.VILLAGE);
    if (vs) {
      const rd = roadD(vs, wx), q = Math.abs(d - rd);
      if (q < 3.2) { setMix(c, C.road, C.earth, Math.abs(q - 1.3) < 0.55 ? 0.7 : 0.15 * n1); PA.t = SF.ROAD; }
      else {
        for (const b of vs.bomas) {
          const rr = Math.hypot(wx - b.x, d - b.d) / b.r;
          if (rr < 1.5) { setMix(c, c, C.earth, 0.85 * smooth(1.5, 1.05, rr)); if (rr < 1.15) PA.t = SF.ROAD; }
        }
      }
    }
  } else if (d > 900) setMix(c, c, C.farGrass, 0.5 * smooth(900, 4000, d));
  if (rng) { const j = 0.9 + 0.2 * rng(); c[0] *= j; c[1] *= j; c[2] *= j; }
  return c;
}

// ---------------------------------------------------------------------------------------------
// Plants
// ---------------------------------------------------------------------------------------------
// An umbrella thorn: a short trunk forking into limbs that fan up and out under a wide, flat,
// lens-shaped canopy, lit on top and dark beneath. r: the tree's own rng.
function* acacia(ctx, out0, x, y0, d, H, Wd, r, o = {}) {
  const out = withMove(out0, o.move != null ? o.move : gPair(0, 301, ctx.x0 + x, d)), kind = o.kind != null ? o.kind : KIND.TREE;
  const bark = o.burnt || o.scorch ? C.charBark : C.bark, T = Wd * 0.12 + 0.6, cb = y0 + H - T, sheen = [0.24, 0.22, 0.2];
  const lean = (r() - 0.5) * 0.22 * H, forkY = y0 + H * (0.28 + 0.14 * r()), fx = x + lean * 0.35, cx = x + lean * 0.7;
  const rt = limb(0.02 * H + 0.06, d), ph = r() * 6.283;
  strut(out, x, y0 - 0.2, -d, fx, forkY, -d, rt, bark, 2, 1, kind);
  if (o.burnt || o.scorch) {
    // the lit side of a charred trunk has a grey sheen; the ash it stands in
    strut(out, x - rt * 0.55, y0, -(d - rt), fx - rt * 0.55, forkY, -(d - rt), rt * 0.4, sheen, 2, 1, kind);
    if (o.burnt) out0(x + Wd * 0.06, y0 + 0.06, -d, Wd * 0.2, 0.04, Wd * 0.1, C.ashPale[0], C.ashPale[1], C.ashPale[2], 0.8, 0, 0, 0, 1, KIND.GROUND);
  }
  const nl = 4 + Math.floor(r() * 3), lbark = o.scorch ? C.bark : bark;
  for (let i = 0; i < nl; i++) {
    const a = ((i + r()) / nl) * 6.283, rho = Wd * (0.2 + 0.24 * r()), ca = Math.cos(a), sa = Math.sin(a);
    const tx = cx + ca * rho, tz = -(d + sa * rho * 0.8), ty = cb + T * 0.35;
    const mx = fx + ca * rho * 0.42, mz = -(d + sa * rho * 0.34), my = forkY + (ty - forkY) * 0.62;
    strut(out, fx, forkY, -d, mx, my, mz, rt * 0.72, bark, 2, 1, kind);
    if (o.burnt) {
      // a burnt tree: some limbs broken off short, the rest ending in a spray of fine twigs that
      // still keeps the flat top's outline
      if (r() < 0.3) { strut(out, mx, my, mz, mx + (tx - mx) * 0.3, my + (ty - my) * 0.35, mz + (tz - mz) * 0.3, rt * 0.5, bark, 1, 1, kind); continue; }
      strut(out, mx, my, mz, tx, ty, tz, rt * 0.5, bark, 2, 1, kind);
      strut(out, mx - rt * 0.3, my, mz + rt, tx - rt * 0.2, ty, tz + rt, rt * 0.2, sheen, 1, 1, kind);
      for (let k = 0; k < 3; k++) {
        const b2 = a + (k - 1) * 0.9 + (r() - 0.5) * 0.5, l2 = Wd * (0.1 + 0.1 * r()), ex = tx + Math.cos(b2) * l2, ey = ty + T * (0.25 + 0.6 * r()), ez = tz - Math.sin(b2) * l2 * 0.8;
        strut(out, tx, ty, tz, ex, ey, ez, rt * 0.28, bark, 1, 1, kind);
        strut(out, ex, ey, ez, ex + Math.cos(b2) * l2 * 0.6, ey + T * 0.12, ez - Math.sin(b2) * l2 * 0.5, rt * 0.17, bark, 1, 1, kind);
      }
    } else strut(out, mx, my, mz, tx, ty, tz, rt * 0.5, lbark, 2, 1, kind);
  }
  if (out.due()) yield;
  if (o.burnt) {
    // one in three keeps its scorched leaves: a thin, broken, rust-brown top
    if (o.leaves) {
      // (small strokes in a few clumps at the limb ends, with sky between them: a whole lens of
      // brown is a pancake)
      const sz0 = clamp(detail(out, d, 1.1), 0.12, Wd * 0.032), nc = 4 + Math.floor(r() * 3), per = clamp(Math.round(110 * clamp(out.density, 0.5, 1.4) / nc), 5, 22);
      for (let q = 0; q < nc; q++) {
        const a = r() * 6.283, rho = 0.3 + 0.6 * r(), kx = cx + Math.cos(a) * rho * Wd * 0.5, kz = d + Math.sin(a) * rho * Wd * 0.4, kw = Wd * (0.1 + 0.08 * r());
        for (let i = 0; i < per; i++) {
          const k = 0.5 + 0.8 * r(), sz = sz0 * (0.7 + 0.6 * r()), v = r();
          out(kx + (r() - 0.5) * 2 * kw, cb + T * (0.35 + 0.55 * v), -(kz + (r() - 0.5) * kw), sz * 1.5, sz * 0.45, sz, C.rust[0] * k * (0.8 + 0.5 * v), C.rust[1] * k * (0.8 + 0.5 * v), C.rust[2] * k, 1, 0, 0, 0, 1, kind);
        }
      }
      if (out.due()) yield;
    }
    return;
  }
  const s = Math.max(0.14, detail(out, d, 1.25)), area = Wd * (T + 1.2) * 1.5;
  const n = clamp(Math.round(area / (s * s)), 8, Math.round(340 * clamp(out.density, 0.5, 1.6)));
  const ss = clamp(Math.sqrt(area / n), s, Wd * 0.22);
  const dk = mul3(C.acDark, 0.8);
  out(cx, cb + T * 0.45, -d, Wd * 0.36, T * 0.3, Wd * 0.3, dk[0], dk[1], dk[2], 1, 0, 0, 0, 1, kind);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, rho = Math.sqrt(r()), v = r(), ca = Math.cos(a), sa = Math.sin(a);
    const R = (Wd / 2) * rho * (1 + 0.14 * Math.sin(3 * a + ph) + 0.08 * Math.sin(5 * a + 2 * ph));
    const yb = cb + T * 0.25 * rho * rho, yt = cb + T * (0.35 + 0.65 * (1 - rho * rho));
    const k = (0.82 + 0.3 * r()) * (1 - 0.13 * ca) * (1 - 0.1 * sa);
    const lit = Math.pow(v, 1.3) * (0.6 + 0.4 * rho);
    const c0 = C.acDark, c1 = C.acLit, sz = ss * (0.75 + 0.5 * r());
    if (o.scorch && v < 0.42 + 0.25 * Math.sin(2 * a + ph)) { out(cx + ca * R, yb + (yt - yb) * v, -(d + sa * R * 0.85), sz * 1.5, sz * 0.42, sz, C.rust[0] * k * (0.7 + v), C.rust[1] * k * (0.7 + v), C.rust[2] * k * (0.7 + v), 1, 0, 0, 0, 1, kind); if (out.due()) yield; continue; }
    out(cx + ca * R, yb + (yt - yb) * v, -(d + sa * R * 0.85), sz * 1.5, sz * 0.42, sz, (c0[0] + (c1[0] - c0[0]) * lit) * k, (c0[1] + (c1[1] - c0[1]) * lit) * k, (c0[2] + (c1[2] - c0[2]) * lit) * k, 1, 0, 0, 0, 1, kind);
    if (out.due()) yield;
  }
}
// An acacia far off: a trunk, a dark flat canopy and a lit sliver along its top.
function acaciaFar(out, x, y0, d, H, Wd, mv, burnt = false) {
  const T = Math.max(Wd * 0.11 + 0.5, 0.0011 * d), rt = limb(0.2, d), kind = KIND.TREE;
  const b = burnt ? C.charBark : mul3(C.bark, 0.8);
  out(x, y0 + (H - T) * 0.5, -d, rt, (H - T) * 0.52, rt, b[0], b[1], b[2], 1, 0, 0, 0, 1, kind, mv);
  if (burnt) {
    const o2 = withMove(out, mv), fy = y0 + (H - T) * 0.62, lean = ((Math.round(x * 7 + d) & 3) - 1.5) * 0.06 * Wd;
    strut(o2, x, fy, -d, x - Wd * 0.3 + lean, y0 + H * 0.96, -d, rt * 0.6, b, 1, 1, kind);
    strut(o2, x, fy, -d, x + Wd * 0.26 + lean, y0 + H * 0.9, -d, rt * 0.6, b, 1, 1, kind);
    strut(o2, x, fy, -d, x + lean * 0.5, y0 + H, -d, rt * 0.5, b, 1, 1, kind);
    return;
  }
  out(x, y0 + H - T * 0.6, -d, Wd * 0.4, T * 0.5, Wd * 0.3, C.acDark[0], C.acDark[1], C.acDark[2], 1, 0, 0, 0, 1, kind, mv);
  out(x - Wd * 0.05, y0 + H - T * 0.2, -(d - 0.5), Wd * 0.32, T * 0.24, Wd * 0.2, C.acLit[0] * 0.9, C.acLit[1] * 0.9, C.acLit[2] * 0.9, 1, 0, 0, 0, 1, kind, mv);
}
// A baobab: a huge bottle of a trunk, fluted, and a crown of short thick limbs like roots in the air.
function* baobab(ctx, out0, x, y0, d, H, r, o = {}) {
  const out = withMove(out0, o.move != null ? o.move : gPair(1, 302, ctx.x0 + x, d)), kind = o.kind != null ? o.kind : KIND.TREE;
  const Ht = H * 0.56, R = H * 0.15, ph = r() * 6.283;
  const p = Math.max(detail(out, d, 1.3), Math.sqrt((6.283 * R * Ht) / (o.n || 800)));
  yield* lathe(out, x, y0 - 0.3, d, Ht, (t) => R * (1.1 - 0.28 * t + 0.2 * Math.exp(-t * 8) - 0.16 * smooth(0.82, 1, t)), C.baobab, p, r, kind, 0.08, (a) => 0.86 + 0.24 * Math.sin(a * 7 + ph) * Math.sin(a * 3 + ph));
  const nl = 6 + Math.floor(r() * 3), top = y0 + Ht * 0.96;
  const twigC = mul3(C.baobab, 0.8);
  for (let i = 0; i < nl; i++) {
    const a = ((i + 0.6 * r()) / nl) * 6.283, ca = Math.cos(a), sa = Math.sin(a) * 0.8;
    const L = H * (0.2 + 0.14 * r()), up = H * (0.2 + 0.2 * r());
    const bx = x + ca * R * 0.5, bz = -(d + sa * R * 0.5), ex = x + ca * (R * 0.5 + L), ez = -(d + sa * (R * 0.5 + L)), ey = top + up;
    const r0 = limb(R * 0.22, d);
    poly(out, [[bx, top - R * 0.2, bz], [(bx + ex) / 2, top + up * 0.35, (bz + ez) / 2], [ex, ey, ez]], r0, r0 * 0.6, C.baobab, kind);
    const nt = 2 + Math.floor(r() * 2);
    for (let k = 0; k < nt; k++) {
      const b2 = a + (r() - 0.5) * 1.6, l2 = L * (0.35 + 0.4 * r()), tx = ex + Math.cos(b2) * l2, tz = ez - Math.sin(b2) * l2 * 0.8, ty = ey + l2 * (0.2 + 0.7 * r());
      strut(out, ex, ey, ez, tx, ty, tz, r0 * 0.38, twigC, 2, 1, kind);
      strut(out, tx, ty, tz, tx + (r() - 0.5) * l2, ty + l2 * 0.5 * r(), tz + (r() - 0.5) * l2 * 0.6, r0 * 0.22, twigC, 1, 1, kind);
      if (!o.bare) { const g = mul3(C.acLit, 0.7 + 0.4 * r()), sz = H * 0.035; out(tx, ty + sz * 0.5, tz, sz * 1.4, sz * 0.8, sz, g[0], g[1], g[2], 1, 0, 0, 0, 1, kind); }
    }
    if (out.due()) yield;
  }
}
// A candelabra euphorbia: a short trunk and a round head of arms that curve out and straight up.
function euphorbia(out0, x, y0, d, H, r, wx) {
  const out = withMove(out0, gPair(1, 303, wx, d)), kind = KIND.TREE, rr = limb(0.035 * H, d);
  strut(out, x, y0 - 0.1, -d, x, y0 + H * 0.35, -d, rr * 1.5, C.bark, 2, 1, kind);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5 * r()) / n) * 6.283, rho = H * (0.14 + 0.2 * r()), ca = Math.cos(a), sa = Math.sin(a) * 0.8;
    const top = y0 + H * (1 - 0.9 * (rho / H) * (rho / H) * 4) * (0.92 + 0.08 * r());
    const c = mul3(C.euph, (0.8 + 0.3 * r()) * (1 - 0.15 * ca));
    poly(out, [[x, y0 + H * 0.33, -d], [x + ca * rho * 0.8, y0 + H * 0.45, -(d + sa * rho * 0.8)], [x + ca * rho, y0 + H * 0.62, -(d + sa * rho)], [x + ca * rho * 1.02, top, -(d + sa * rho * 1.02)]], rr, rr * 0.9, c, kind, 1);
  }
}
// A riverside fig: a short thick trunk and a broad, heavy crown of several dark lumps.
function* fig(ctx, out0, x, y0, d, H, r, wx) {
  const out = withMove(out0, gPair(1, 304, wx, d)), Wd = H * 1.25, rt = limb(0.05 * H, d), kind = KIND.TREE, bark = [0.34, 0.3, 0.26];
  const forkY = y0 + H * 0.3;
  strut(out, x, y0 - 0.2, -d, x, forkY, -d, rt, bark, 2, 1, kind);
  strut(out, x - rt * 0.5, y0, -(d - rt), x - rt * 0.5, forkY, -(d - rt), rt * 0.4, mul3(bark, 1.35), 2, 1, kind);
  const s0 = Math.max(0.2, detail(out, d, 1.3)), nTot = clamp(Math.round((Wd * H * 1.1) / (s0 * s0)), 24, Math.round(420 * clamp(out.density, 0.5, 1.6)));
  const nc = nTot < 60 ? 5 : 9, per = Math.max(4, Math.round(nTot / nc)), dk = mul3(C.fig, 0.5), lit = [0.3, 0.46, 0.16];
  // the shade inside the crown, so no sky shows between the clumps
  out(x, y0 + H * 0.66, -d, Wd * 0.3, H * 0.17, Wd * 0.24, dk[0], dk[1], dk[2], 1, 0, 0, 0, 1, kind);
  for (let i = 0; i < nc; i++) {
    // clumps round the rim and over the top: a wide dome with a broken outline
    const top = i >= nc - 3, a = ((i + 0.5 * r()) / (nc - 3)) * 6.283, rho = top ? 0.22 * r() + 0.12 * (i - nc + 3) : 0.62 + 0.3 * r();
    const kx = x + Math.cos(a) * rho * Wd * 0.5, kd = d + Math.sin(a) * rho * Wd * 0.4, ky = y0 + H * (top ? 0.8 + 0.08 * r() : 0.56 + 0.16 * r()), kr = Wd * (0.17 + 0.07 * r());
    strut(out, x, forkY, -d, kx, ky - kr * 0.3, -kd, rt * 0.45, bark, 2, 1, kind);
    const ss = clamp(Math.sqrt((kr * kr * 5) / per), s0 * 0.8, kr * 0.42);
    for (let k = 0; k < per; k++) {
      const b2 = r() * 6.283, v = r() * 2 - 1, hr = Math.sqrt(1 - v * v), ux = Math.cos(b2) * hr, uz = Math.sin(b2) * hr;
      // lit where it faces up and to the left (the sun), dark underneath
      const l = clamp(0.5 + 0.6 * v - 0.25 * ux - 0.12 * uz, 0, 1), kk = 0.85 + 0.3 * r(), sz = ss * (0.7 + 0.6 * r());
      out(kx + ux * kr, ky + v * kr * 0.62, -(kd + uz * kr * 0.8), sz * 1.25, sz * 0.6, sz, (dk[0] + (lit[0] - dk[0]) * l * l) * kk, (dk[1] + (lit[1] - dk[1]) * l * l) * kk, (dk[2] + (lit[2] - dk[2]) * l * l) * kk, 1, 0, 0, 0, 1, kind);
    }
    if (out.due()) yield;
  }
}
// A fan palm (doum, wild date): a slim leaning trunk and a ball of fronds.
function palm(out0, x, y0, d, H, r, wx) {
  const out = withMove(out0, gPair(1, 304, wx, d)), kind = KIND.TREE, rt = limb(0.16, d), lean = (r() - 0.5) * 0.3 * H;
  const tx = x + lean, ty = y0 + H * 0.82, z = -d;
  poly(out, [[x, y0 - 0.2, z], [x + lean * 0.35, y0 + H * 0.45, z], [tx, ty, z]], rt * 1.2, rt * 0.8, [0.34, 0.29, 0.23], kind);
  const n = 11, L = H * 0.3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + r(), el = -0.5 + 1.3 * r(), ca = Math.cos(a) * Math.cos(el), sa = Math.sin(a) * Math.cos(el) * 0.8, se = Math.sin(el);
    const c = mul3(C.palm, (0.7 + 0.5 * r()) * (0.85 + 0.3 * Math.max(0, se)));
    const mx = tx + ca * L * 0.6, my = ty + se * L * 0.6 + L * 0.15, mz = z - sa * L * 0.6;
    strut(out, tx, ty, z, mx, my, mz, limb(L * 0.09, d), c, 1, 1, kind);
    strut(out, mx, my, mz, tx + ca * L, ty + se * L - L * 0.25, z - sa * L, limb(L * 0.07, d), c, 1, 1, kind);
  }
  out(tx, ty, z, L * 0.3, L * 0.3, L * 0.3, C.palm[0] * 0.55, C.palm[1] * 0.55, C.palm[2] * 0.55, 1, 0, 0, 0, 1, kind);
}
// A thorn bush: a low dark dome, lit on top.
function shrub(out0, x, y0, d, w, h, r, mv, col = C.bush) {
  const out = withMove(out0, mv), s = Math.max(0.12, detail(out, d, 1.4)), n = clamp(Math.round((w * h * 2.2) / (s * s)), 3, 26);
  const dk = mul3(col, 0.5);
  out(x, y0 + h * 0.35, -d, w * 0.42, h * 0.38, w * 0.36, dk[0], dk[1], dk[2], 1, 0, 0, 0, 1, KIND.HEDGE);
  for (let i = 1; i < n; i++) {
    const a = r() * 6.283, v = Math.pow(r(), 0.6), rho = Math.sqrt(1 - v * v * 0.8) * (0.6 + 0.4 * r());
    const k = (0.55 + 0.6 * v) * (0.85 + 0.3 * r()), sz = Math.min(w * 0.3, Math.max(s, w * 0.16));
    out(x + Math.cos(a) * rho * w * 0.5, y0 + h * (0.15 + 0.85 * v), -(d + Math.sin(a) * rho * w * 0.4), sz * 1.2, sz * 0.7, sz, col[0] * k, col[1] * k, col[2] * k, 1, 0, 0, 0, 1, KIND.HEDGE);
  }
}
// A termite mound: a red earth spire with a turret or two.
function* mound(out0, x, y0, d, Hm, r, mv) {
  const out = withMove(out0, mv), p = Math.max(detail(out, d, 1.2), Hm * 0.12);
  const R = Hm * (0.2 + 0.08 * r()), ph = r() * 6.283;
  yield* lathe(out, x, y0 - 0.1, d, Hm, (t) => R * (Math.pow(1 - t, 0.7) + 0.12) * (1 + 0.12 * Math.sin(t * 9 + ph)), C.mound, p, r, KIND.ROCK, 0.3);
  const nt = 1 + Math.floor(r() * 2);
  for (let k = 0; k < nt; k++) {
    const a = r() * 6.283, h2 = Hm * (0.35 + 0.3 * r());
    yield* lathe(out, x + Math.cos(a) * R * 0.9, y0 - 0.1, d + Math.sin(a) * R * 0.6 - R * 0.3, h2, (t) => R * 0.5 * (Math.pow(1 - t, 0.7) + 0.12), C.mound, p, r, KIND.ROCK, 0.3);
  }
}
// What stands on burnt ground where a tuft of grass would: in the drifts of new growth a bunch of
// fine short green blades (they sway); elsewhere, near the line, the charred base of a tussock with
// a few stiff stalks, some ashen or scorched straw at the tip (they do not). fl: how thick the new
// growth is here (0..1).
function burnTuft(out, x, y0, d, u, v, fl, rng) {
  const grow = 1 + d / 260;
  if (v < fl * 0.92) {
    const h = (0.2 + 0.26 * u) * grow, rb = Math.max(0.018, 0.0011 * d), k = 0.8 + 0.4 * rng();
    const c0 = mul3(C.blade0, k), c1 = mul3(C.blade1, k);
    if (d < 90) {
      const nb = d < 40 ? 4 : 3;
      for (let i = 0; i < nb; i++) { const a = (i - (nb - 1) / 2) * 0.34 + (rng() - 0.5) * 0.3, hh = h * (0.7 + 0.5 * rng()), bx = x + (rng() - 0.5) * h * 0.7; swayStrut(out, bx, y0, -d, bx + Math.sin(a) * hh, y0 + Math.cos(a) * hh, -d, rb, i & 1 ? c1 : mix3(c0, c1, 0.4), 1, y0); }
    } else swayBlob(out, x, y0 + h * 0.5, -d, Math.max(0.3, 0.0034 * d) * (0.8 + u), h * 0.5, mix3(c0, c1, 0.3 + 0.5 * u), y0);
    return;
  }
  if (d > 120 || u < 0.35) return;
  const w = Math.max(0.07, 0.003 * d), h = (0.16 + 0.4 * rng()) * grow, rs = Math.max(0.02, 0.0012 * d);
  out(x, y0 + w * 0.3, -d, w * 1.5, w * 0.5, w, 0.04, 0.036, 0.034, 1, 0, 0, 0, 1, KIND.OTHER);
  const tipc = v > 0.95 ? mul3(C.ashPale, 0.8) : v > 0.74 ? C.scorch : [0.1, 0.09, 0.085], ns = 2 + Math.floor(rng() * 3), a0 = (rng() - 0.5) * 0.5;
  for (let i = 0; i < ns; i++) {
    const a = a0 + (i - (ns - 1) / 2) * 0.36 + (rng() - 0.5) * 0.4, hh = h * (0.35 + 0.9 * rng()), tx = x + Math.sin(a) * hh, ty = y0 + Math.cos(a) * hh;
    strut(out, x, y0, -d, (x + tx) / 2, (y0 + ty) / 2, -d, rs, [0.05, 0.045, 0.04], 1, 1, KIND.OTHER);
    strut(out, (x + tx) / 2, (y0 + ty) / 2, -d, tx, ty, -d, rs * 0.9, tipc, 1, 1, KIND.OTHER);
  }
}
// Tall grass that sways. Near the line a tuft is two blades and a pale head; further out one lit
// blob over the ground's own colour. Reeds where the ground is wet, maize in the fields, a short
// green flush on the burn, nothing on water, roads and bare earth.
function* grass(ctx, out, W, dLo, dHi, n) {
  const rng = ctx.rng, la = Math.log(dLo), lb = Math.log(dHi), tufts = Math.round(n / 2.6);
  for (let k = 0; k < tufts; k++) {
    const d = Math.exp(la + (lb - la) * rng()), x = rng() * ctx.length, wx = ctx.x0 + x, u = rng(), v = rng();
    const c = paint(W, wx, d, null), t = PA.t;
    if (t === SF.WATER || t === SF.ROAD || t === SF.BARE || t === SF.MUD) continue;
    if (t === SF.CHAR) { burnTuft(out, x, W.H(wx, d), d, u, v, PA.fl, rng); if (out.due()) yield; continue; }
    const y0 = W.H(wx, d);
    let h = (0.4 + 0.55 * u) * (1 + d / 400), tip, base;
    if (t === SF.WET && PA.far) { h *= 2.2; base = mul3(C.lush, 0.6); tip = mix3(C.lush, C.straw, 0.35 + 0.3 * v); }
    else if (t === SF.MAIZE) { h = 1.9 + 0.5 * u; base = mul3(C.maize, 0.6); tip = mix3(C.maize, C.straw, 0.3 * v); }
    else if (t === SF.FLUSH) { h *= 0.45; base = mul3(C.flush, 0.7); tip = mul3(C.flush, 1.15); }
    else { base = mul3(c, 0.78); tip = mix3(c, C.straw, 0.45 + 0.4 * v); tip[0] *= 1.08; tip[1] *= 1.06; }
    if (d < 6 + h * 2.5) h = Math.min(h, 1.2);
    const w = Math.max(0.06, 0.0034 * d);
    if (d < 75) {
      const lx = (v - 0.5) * h * 0.5;
      swayStrut(out, x - w, y0, -d, x - w + lx, y0 + h * 0.85, -d, w * 0.55, base, 2, y0);
      swayStrut(out, x + w, y0, -(d + w), x + w - lx * 0.6, y0 + h * 0.7, -(d + w), w * 0.55, mix3(base, tip, 0.5), 2, y0);
      swayBlob(out, x - w + lx, y0 + h, -d, w * 1.3, h * 0.2, tip, y0);
    } else {
      swayBlob(out, x, y0 + h * 0.55, -d, w * (1.2 + v), h * 0.42, mix3(base, tip, 0.35 + 0.65 * u), y0);
      if (u > 0.5) swayBlob(out, x + w, y0 + h * 0.95, -d, w * (0.8 + v), h * 0.16, tip, y0);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Animals and people (written life size, facing along (fx, fd); drawn through magOut)
// ---------------------------------------------------------------------------------------------
const BIG = { zebra: 2.1, gnu: 2.1, gazelle: 3.0, giraffe: 1.6, elephant: 1.5, cattle: 2.0, person: 1.9, lion: 2.4, hippo: 2.3, stork: 2.7, flamingo: 2.6, hut: 1.9, truck: 1.6, vulture: 2.8, mound: 1.5 };
// Four-legged animals: body half-length a, centre height by, radii rb (up) and rw (across), neck
// n0 -> n1, head hl, leg radius lr.
const BEASTS = {
  zebra: { a: 0.74, by: 1.08, rb: 0.36, rw: 0.3, n0: [0.58, 1.25], n1: [0.95, 1.7], nr: 0.17, hl: 0.33, lr: 0.06, tail: [-0.8, 1.25, -0.92, 0.6] },
  gnu: { a: 0.8, by: 1.05, rb: 0.36, rw: 0.28, n0: [0.66, 1.22], n1: [1.02, 1.3], nr: 0.19, hl: 0.36, lr: 0.05, tail: [-0.84, 1.2, -1.02, 0.35] },
  gazelle: { a: 0.46, by: 0.64, rb: 0.19, rw: 0.15, n0: [0.36, 0.76], n1: [0.56, 1.1], nr: 0.07, hl: 0.17, lr: 0.03, tail: [-0.5, 0.74, -0.56, 0.5] },
  cattle: { a: 0.82, by: 1.0, rb: 0.38, rw: 0.33, n0: [0.7, 1.1], n1: [1.02, 1.2], nr: 0.2, hl: 0.3, lr: 0.07, tail: [-0.86, 1.22, -0.94, 0.5] },
};
// The skin of a body: small flat splats lying in the surface of an ellipsoid a long (along the
// frame's forward, tilted by o.slope), rb high and rw wide about (cx, cy), in ni rings of nj, lit
// from above and dark beneath, over a core that fills the gaps. One splat the size of the body is a
// glow with no edge; this has one. colorAt(i, t, cn, sn): ring i at t (-1 the rear .. 1 the front),
// cn 1 on top and -1 underneath, sn > 0 on the side away from the line. o.prof(t) swells a ring,
// o.lift(t) raises it, o.minY drops what would lie under a height (water), o.tight < 1.3 leaves the
// rings apart (stripes).
function hull(out, F, cx, cy, a, rb, rw, ni, nj, colorAt, o = {}) {
  const slope = o.slope || 0, sl = Math.hypot(1, slope), u = F.dir(1 / sl, slope / sl, 0), minY = o.minY != null ? o.minY : -1e9;
  if (o.core) ell(out, ...F(cx, Math.max(cy, minY + rb * 0.55), 0), a * 0.8, rb * 0.7, rw * 0.7, u[0], u[1], u[2], o.core);
  const da = (a * 0.94 / ni) * (o.tight || 1.3);
  for (let i = 0; i < ni; i++) {
    const t = ((i + 0.5) / ni) * 2 - 1, k = Math.sqrt(1 - t * t * 0.9) * (o.prof ? o.prof(t) : 1);
    const px = cx + t * a * 0.94, py = cy + slope * t * a + (o.lift ? o.lift(t) : 0), tb = (3.1416 * (rb + rw) * 0.5 * k / nj) * 1.3;
    for (let j = 0; j < nj; j++) {
      const th = ((j + (i & 1) * 0.5) / nj) * 6.2832, cn = Math.cos(th), sn = Math.sin(th), y = py + rb * k * cn * 0.9;
      if (y < minY) continue;
      const c = colorAt(i, t, cn, sn), f = (cn > 0 ? 0.76 + 0.34 * cn : 0.76 + 0.32 * cn) * (1 - 0.1 * sn);
      const p = F(px, y, rw * k * sn * 0.9), tg = F.dir(0, -sn * rb, cn * rw), q = quatBasis(u[0], u[1], u[2], tg[0], tg[1], tg[2]);
      out(p[0], p[1], p[2], da * ELL_K, tb * ELL_K, Math.max(0.02, tb * 0.3 * ELL_K), c[0] * f, c[1] * f, c[2] * f, 1, q[0], q[1], q[2], q[3], KIND.OTHER);
    }
  }
}
// The shadow under a standing animal (the sun is high and to the left).
function shadow(out, x, y0, d, rx, rz) { out(x + rx * 0.25, y0 + 0.04, -d, rx, 0.03, rz, 0.2, 0.16, 0.08, 0.5, 0, 0, 0, 1, KIND.GROUND); }
function beast(out, x, y0, d, fx, fd, type, r, o = {}) {
  const B = BEASTS[type], F = frame(x, y0, d, fx, fd);
  const col = o.col || (type === 'zebra' ? C.zebra : type === 'gnu' ? jitter(C.gnu, r, 0.12) : type === 'gazelle' ? jitter(C.gazelle, r, 0.08) : CATTLE[Math.floor(r() * CATTLE.length)]);
  const cs = mul3(col, 0.66), cl = mul3(col, 1.12), dark = type === 'zebra' ? C.stripe : mul3(col, 0.4);
  const rl = limb(B.lr, d), st = r(), ly = B.by - B.rb * 0.6, graze = !!o.graze, wade = o.wade || 0, coarse = d > 105 || out.density < 0.55;
  if (!wade) shadow(out, x, y0, d, B.a * 1.25, B.rw * 1.5);
  for (const [lx, side] of wade ? [] : [[0.7, 1], [-0.76, 1], [0.76, -1], [-0.7, -1]]) {
    const sw = (side > 0 ? st - 0.5 : 0.5 - st) * (lx > 0 ? 0.3 : -0.3) * B.a;
    const top = F(lx * B.a, ly, side * B.rw * 0.55), knee = F(lx * B.a + sw * 0.4, ly * 0.45, side * B.rw * 0.55), foot = F(lx * B.a + sw, 0.02, side * B.rw * 0.55);
    const lc = type === 'zebra' ? (side > 0 ? [0.4, 0.39, 0.37] : [0.56, 0.55, 0.52]) : type === 'gnu' ? mul3(col, 0.7) : side > 0 ? mul3(cs, 0.8) : cs;
    strut(out, ...top, ...knee, rl * 1.3, lc, 1, 1, KIND.OTHER);
    strut(out, ...knee, ...foot, rl, lc, 1, 1, KIND.OTHER);
    // (a zebra's legs are banded across: the bands outlast the train's speed, which smears upright stripes)
    if (type === 'zebra' && !coarse) for (const q of [0.3, 0.62]) ell(out, lerp(top[0], foot[0], q), lerp(top[1], foot[1], q), lerp(top[2], foot[2], q), 0.035, rl * 1.7, rl * 1.7, 0, 1, 0, C.stripe);
  }
  const ni = type === 'zebra' ? 7 : coarse ? 4 : 6, nj = coarse ? 5 : 7, minY = wade ? wade : undefined;
  if (type === 'zebra') {
    // three broad black bands round the barrel, bands lying across the haunch, a white belly
    hull(out, F, 0, B.by, B.a, B.rb, B.rw, ni, nj, (i, t, cn) => (cn < -0.8 ? C.zebra : i === 0 ? ((Math.floor((cn + 1) * 2.6) & 1) ? C.stripe : C.zebra) : (i & 1) ? C.zebra : C.stripe), { core: [0.42, 0.41, 0.39], tight: 1.02, minY });
  } else if (type === 'gnu') {
    // high at the shoulder and falling away to the rump; a slate flank with a silver sheen, dark
    // brindle bars on the forequarters, a dark belly
    const g1 = mix3(col, [0.42, 0.4, 0.38], 0.55), g2 = mul3(col, 0.55);
    hull(out, F, 0, B.by, B.a, B.rb, B.rw, ni, nj, (i, t, cn) => (cn < -0.55 ? g2 : t > 0 && (i & 1) ? mul3(col, 0.75) : g1), { core: g2, minY, prof: (t) => 1 + 0.2 * smooth(-0.3, 0.6, t), lift: (t) => 0.16 * B.rb * smooth(-0.4, 0.6, t) * 2 - 0.1 * B.rb });
  } else if (type === 'gazelle') {
    // fawn above, the black band along the flank, white beneath and on the rump
    hull(out, F, 0, B.by, B.a, B.rb, B.rw, ni, nj, (i, t, cn) => (i === 0 && cn < 0.5 ? C.white : cn > -0.3 ? col : C.white), { core: mul3(col, 0.8), minY });
    for (const side of [-1, 1]) ell(out, ...F(0.02, B.by - B.rb * 0.36, side * B.rw * 0.93), B.a * 0.6, 0.05, 0.02, ...F.dir(1, 0.04, 0), [0.09, 0.07, 0.06]);
  } else {
    const pied = o.pied ? CATTLE[(o.pied + 1) % CATTLE.length] : null, ph = r() * 6.283;
    hull(out, F, 0, B.by, B.a, B.rb, B.rw, ni, nj, (i, t, cn, sn) => (pied && Math.sin(i * 2.1 + ph) * Math.cos(sn * 2 + cn * 3 + ph) > 0.2 ? pied : col), { core: cs, minY });
    hull(out, F, B.a * 0.5, B.by + B.rb * 0.95, 0.26, 0.2, 0.17, 2, 5, () => cl, {});      // the zebu's hump
  }
  if (wade) {
    // (wading: the water breaks white round the body)
    for (let k = 0; k < 5; k++) { const px = (k / 4 - 0.5) * 2.2 * B.a + (r() - 0.5) * 0.2, p = F(px, wade + 0.02, -B.rw * (0.9 + 0.5 * r())); out(p[0], p[1], p[2], 0.22 + 0.14 * r(), 0.035, 0.12, 0.74, 0.74, 0.7, 0.75, 0, 0, 0, 1, KIND.OTHER); }
  }
  const n1 = graze ? [B.n0[0] + (B.n1[1] - B.n0[1]) * 0.6 + 0.2 * B.a, B.by * 0.36] : B.n1;
  strut(out, ...F(B.n0[0], B.n0[1]), ...F(n1[0], n1[1]), limb(B.nr, d), type === 'gnu' ? mul3(col, 0.8) : col, 2, 1, KIND.OTHER);
  if (type === 'zebra') {
    for (const t of [0.25, 0.6]) ell(out, ...F(lerp(B.n0[0], n1[0], t), lerp(B.n0[1], n1[1], t)), 0.035, B.nr * 1.1, B.nr * 1.1, ...F.dir(n1[0] - B.n0[0], n1[1] - B.n0[1], 0), C.stripe);
    strut(out, ...F(B.n0[0] - 0.08, B.n0[1] + 0.16), ...F(n1[0] - 0.1, n1[1] + 0.12), limb(0.05, d), C.stripe, 2, 1, KIND.OTHER);
  }
  if (type === 'gnu') strut(out, ...F(B.n0[0] - 0.2, B.n0[1] + 0.22), ...F(n1[0] - 0.05, n1[1] + 0.16), limb(0.07, d), [0.07, 0.065, 0.06], 2, 1, KIND.OTHER);
  const hd = graze ? [0.25, -0.9] : type === 'gnu' ? [0.45, -0.9] : [0.75, -0.55];
  const hx = n1[0] + hd[0] * B.hl * 0.6, hy = n1[1] + hd[1] * B.hl * 0.6;
  ell(out, ...F(hx, hy), B.hl, B.hl * 0.36, B.hl * 0.3, ...F.dir(hd[0], hd[1], 0), type === 'gnu' ? [0.08, 0.075, 0.07] : type === 'zebra' ? [0.3, 0.29, 0.28] : cl);
  if (type === 'gnu') {
    strut(out, ...F(n1[0] + 0.05, n1[1] - 0.2), ...F(n1[0] - 0.02, n1[1] - 0.62), limb(0.06, d), [0.5, 0.47, 0.42], 1, 1, KIND.OTHER);   // the beard
    for (const side of [-1, 1]) poly(out, [F(n1[0], n1[1] + 0.1, side * 0.08), F(n1[0] + 0.02, n1[1] + 0.06, side * 0.36), F(n1[0] + 0.06, n1[1] + 0.3, side * 0.3)], limb(0.04, d), limb(0.025, d), [0.2, 0.19, 0.17], KIND.OTHER, 1);
  } else if (type === 'gazelle') {
    for (const side of [-1, 1]) strut(out, ...F(n1[0] + 0.02, n1[1] + 0.06, side * 0.04), ...F(n1[0] - 0.1, n1[1] + 0.42, side * 0.1), limb(0.018, d), [0.14, 0.12, 0.1], 1, 1, KIND.OTHER);
  } else if (type === 'cattle') {
    for (const side of [-1, 1]) strut(out, ...F(n1[0] + 0.02, n1[1] + 0.1, side * 0.1), ...F(n1[0] + 0.08, n1[1] + 0.46, side * 0.42), limb(0.03, d), C.ivory, 1, 1, KIND.OTHER);
  }
  if (!wade) strut(out, ...F(B.tail[0], B.tail[1]), ...F(B.tail[2], B.tail[3]), limb(type === 'gnu' ? 0.07 : 0.045, d), dark, 2, 1, KIND.OTHER);
  // ears: two small leaves behind the head (what tells a head from a lump at a glance)
  if (!coarse) for (const side of [-1, 1]) ell(out, ...F(n1[0] - 0.05, n1[1] + (graze ? 0.02 : 0.1), side * B.hl * 0.34), B.hl * 0.3, B.hl * 0.16, 0.03, ...F.dir(-0.4, 1, side * 0.9), type === 'zebra' ? [0.5, 0.49, 0.46] : type === 'gnu' ? [0.12, 0.11, 0.1] : cs);
}
// A giraffe: long legs, a back that slopes down from the shoulders, the neck, and the patches.
// neckK stretches the neck (the dreamlike "logic" dial).
function giraffe(out, x, y0, d, fx, fd, r, neckK = 1, browse = false) {
  const F = frame(x, y0, d, fx, fd), col = jitter(C.giraffe, r, 0.06), cs = mul3(col, 0.72), pt = jitter(C.patch, r, 0.1);
  const rl = limb(0.085, d), st = r() - 0.5;
  for (const [lx, ty, side] of [[0.62, 2.35, 1], [-0.62, 2.05, 1], [0.7, 2.35, -1], [-0.56, 2.05, -1]]) {
    const sw = st * side * (lx > 0 ? 0.3 : -0.3), lc = side > 0 ? cs : col;
    strut(out, ...F(lx, ty, side * 0.2), ...F(lx + sw * 0.4, ty * 0.48, side * 0.2), rl * 1.35, lc, 2, 1, KIND.OTHER);
    strut(out, ...F(lx + sw * 0.4, ty * 0.48, side * 0.2), ...F(lx + sw, 0.03, side * 0.2), rl, mix3(lc, C.pale, 0.35), 2, 1, KIND.OTHER);
  }
  // the body: a skin of patches and the pale net between them, deep at the shoulder
  const coarse = d > 105 || out.density < 0.55, gi = coarse ? 5 : 7, gj = coarse ? 6 : 8, cream = mix3(col, C.pale, 0.35);
  shadow(out, x, y0, d, 1.3, 0.7);
  hull(out, F, 0.05, 2.52, 1.02, 0.56, 0.4, gi, gj, (i, t, cn, sn) => (cn < -0.7 ? cream : ((i * 3 + Math.floor((Math.atan2(sn, cn) + 3.1416) * gj / 6.2832) * 5) % 7) < 4 ? pt : cream), { slope: 0.26, core: mul3(pt, 0.9), prof: (t) => 1 + 0.22 * smooth(-0.1, 0.8, t), tight: 1.15 });
  const nL = 2.25 * neckK, nd = browse ? [0.6, 0.8] : [0.4, 0.92], nx0 = 0.82, ny0 = 3.1, np = Math.max(4, Math.round(4 * neckK));
  for (let i = 0; i < np; i++) {
    const t = (i + 0.5) / np, rr = lerp(0.24, 0.12, t);
    ell(out, ...F(nx0 + nd[0] * nL * t, ny0 + nd[1] * nL * t), (nL / np) * 0.62, rr, rr * 0.8, ...F.dir(nd[0], nd[1], 0), col);
    for (const side of [-1, 1]) ell(out, ...F(nx0 + nd[0] * nL * t + 0.02, ny0 + nd[1] * nL * t, side * rr * 0.72), (nL / np) * 0.3, rr * 0.55, 0.03, ...F.dir(nd[0], nd[1], 0), pt);
  }
  strut(out, ...F(nx0 - 0.2, ny0 + 0.05), ...F(nx0 + nd[0] * nL - 0.14, ny0 + nd[1] * nL), limb(0.045, d), pt, np, 1, KIND.OTHER);
  const hx = nx0 + nd[0] * nL, hy = ny0 + nd[1] * nL;
  ell(out, ...F(hx + 0.2, hy + 0.02), 0.33, 0.12, 0.11, ...F.dir(1, -0.3, 0), col);
  for (const side of [-1, 1]) strut(out, ...F(hx + 0.02, hy + 0.1, side * 0.06), ...F(hx - 0.02, hy + 0.3, side * 0.07), limb(0.025, d), pt, 1, 1, KIND.OTHER);
  poly(out, [F(-0.95, 2.35), F(-1.06, 1.7), F(-1.04, 1.25)], limb(0.04, d), limb(0.05, d), [0.12, 0.1, 0.09], KIND.OTHER, 1);
  for (const side of [-1, 1]) ell(out, ...F(hx - 0.06, hy + 0.06, side * 0.13), 0.12, 0.06, 0.03, ...F.dir(-0.3, 0.4, side), cs);   // ears
}
// An elephant: the bulk, pillar legs, great flat ears, trunk and tusks. Dusted red by the earth.
function elephant(out, x, y0, d, fx, fd, r, o = {}) {
  const F = frame(x, y0, d, fx, fd), col = jitter(mix3(C.ele, C.eleDust, r()), r, 0.06), cs = mul3(col, 0.62), cl = mul3(col, 1.14);
  const lr = limb(0.25, d), coarse = d > 105 || out.density < 0.55, step = (r() - 0.5) * 0.5;
  // the hide: creased, so no two neighbouring pieces quite the same tone
  const hide = (i, t, cn, sn) => mul3(col, 0.9 + 0.07 * ((i * 5 + Math.round((cn + 1) * 2.5) * 3 + Math.round((sn + 1) * 2)) % 4));
  shadow(out, x, y0, d, 2.5, 1.4);
  for (const [lx, side, sw] of [[0.95, 1, step], [-1.0, 1, -step], [1.05, -1, -step], [-0.9, -1, step]]) {
    const lc = side > 0 ? mul3(cs, 0.82) : mul3(col, 0.8);
    strut(out, ...F(lx, 1.75, side * 0.48), ...F(lx + sw * 0.4, 0.9, side * 0.48), lr * 1.08, lc, 2, 1, KIND.OTHER);
    strut(out, ...F(lx + sw * 0.4, 0.9, side * 0.48), ...F(lx + sw, 0.12, side * 0.48), lr, lc, 2, 1, KIND.OTHER);
    ell(out, ...F(lx + sw + 0.06, 0.12, side * 0.48), 0.34, 0.13, 0.3, ...F.dir(1, 0, 0), mul3(lc, 0.85));        // the foot
  }
  hull(out, F, -0.1, 2.22, 1.72, 1.0, 0.86, coarse ? 5 : 7, coarse ? 6 : 8, hide, { core: cs, prof: (t) => 1 + 0.07 * Math.cos(t * 3.4), lift: (t) => 0.1 * Math.cos(t * 3.2) });
  hull(out, F, 1.9, 2.66, 0.68, 0.72, 0.56, coarse ? 3 : 4, 6, (i, t, cn, sn) => mul3(hide(i, t, cn, sn), 1.08), { slope: -0.5, core: col });
  // the ears: wide flat plates laid back along the shoulder, a paler edge, a shadow behind
  for (const side of [1, -1]) {
    const ec = side > 0 ? cs : mul3(col, 0.95);
    if (side < 0) ell(out, ...F(1.05, 2.45, side * 0.82), 0.75, 0.8, 0.06, ...F.dir(1, 0, side * 0.18), mul3(col, 0.5));
    for (const [ex, ey, ea, eb, k] of [[1.35, 3.0, 0.42, 0.34, 1.08], [0.98, 2.7, 0.4, 0.42, 1], [1.5, 2.5, 0.4, 0.4, 0.92], [1.0, 2.2, 0.36, 0.4, 0.94], [1.38, 2.0, 0.34, 0.34, 0.86], [0.72, 2.45, 0.2, 0.5, 1.12]])
      ell(out, ...F(ex, ey, side * (0.7 + (1.5 - ex) * 0.22)), ea, eb, 0.05, ...F.dir(1, 0, side * 0.2), mul3(ec, k));
  }
  const tr = o.up ? [F(2.4, 2.4), F(2.85, 2.3), F(3.1, 2.8), F(3.0, 3.35), F(2.8, 3.6)] : [F(2.4, 2.4), F(2.66, 1.75), F(2.7, 1.1), F(2.6, 0.55), F(2.38, 0.28)];
  poly(out, tr, limb(0.23, d), limb(0.1, d), col, KIND.OTHER, 2);
  if (!o.calf) for (const side of [-1, 1]) poly(out, [F(2.22, 2.0, side * 0.27), F(2.62, 1.66, side * 0.33), F(3.0, 1.7, side * 0.34)], limb(0.07, d), limb(0.04, d), C.ivory, KIND.OTHER, 2);
  poly(out, [F(-1.72, 2.5), F(-1.86, 1.9), F(-1.84, 1.3)], limb(0.05, d), limb(0.04, d), cs, KIND.OTHER, 1);
  ell(out, ...F(-1.84, 1.2, 0), 0.07, 0.14, 0.07, 0, 1, 0, [0.1, 0.09, 0.08]);
}
// A lion lying on a rock, head up: a tawny length, the dark mane.
function lion(out, x, y0, d, fx, fd, r) {
  const F = frame(x, y0, d, fx, fd), col = jitter(C.lion, r, 0.06), cs = mul3(col, 0.7);
  ell(out, ...F(0, 0.32, 0), 0.85, 0.3, 0.3, ...F.dir(1, 0.05, 0), col);
  ell(out, ...F(-0.55, 0.3, 0), 0.4, 0.32, 0.34, ...F.dir(1, 0, 0), cs);
  strut(out, ...F(0.6, 0.12, 0.12), ...F(1.25, 0.08, 0.14), limb(0.09, d), col, 2, 1, KIND.OTHER);
  ell(out, ...F(0.72, 0.62, 0), 0.4, 0.42, 0.38, ...F.dir(0.3, 1, 0), C.mane);
  ell(out, ...F(0.95, 0.82, 0), 0.22, 0.19, 0.18, ...F.dir(1, -0.2, 0), mul3(col, 1.1));
  poly(out, [F(-0.9, 0.3), F(-1.4, 0.12), F(-1.7, 0.3)], limb(0.04, d), limb(0.05, d), cs, KIND.OTHER, 1);
}
// A hippo in the water: the back, the head, ears and nostrils just clear of it. y0 is the water.
function hippo(out, x, y0, d, fx, r, mayYawn = false) {
  const F = frame(x, y0, d, fx, 0), col = jitter(C.hippo, r, 0.07), wet = mix3(col, C.glint, 0.5), pink = [0.58, 0.4, 0.38];
  const skin = (i, t, cn) => (cn > 0.7 ? wet : cn > 0.15 ? mul3(col, 1.3) : col), yawn = mayYawn && r() < 0.6;
  // rings on the water round it
  for (let k = 0; k < 5; k++) { const p = F((k / 4 - 0.5) * 5.4 + 0.6, 0.03, -(0.8 + 0.6 * r())); out(p[0], p[1], p[2], 0.6 + 0.5 * r(), 0.03, 0.12, C.glint[0], C.glint[1], C.glint[2], 0.7, 0, 0, 0, 1, KIND.OTHER); }
  hull(out, F, 0, 0.1, 1.55, 0.74, 0.85, 6, 7, skin, { core: col, minY: 0.03 });
  if (yawn) {
    // jaws wide: the pink mouth and the tusks say hippo from any distance
    hull(out, F, 1.75, 0.5, 0.6, 0.55, 0.55, 3, 6, skin, { core: col, minY: 0.03 });
    ell(out, ...F(2.3, 1.3), 0.78, 0.3, 0.46, ...F.dir(0.55, 1, 0), mul3(col, 1.2));
    ell(out, ...F(2.46, 1.2), 0.62, 0.15, 0.4, ...F.dir(0.55, 1, 0), pink);
    ell(out, ...F(2.65, 0.26), 0.72, 0.22, 0.46, ...F.dir(1, 0.12, 0), col);
    ell(out, ...F(2.62, 0.42), 0.58, 0.1, 0.4, ...F.dir(1, 0.12, 0), pink);
    ell(out, ...F(2.12, 0.72), 0.3, 0.36, 0.36, ...F.dir(0, 1, 0), [0.36, 0.17, 0.17]);
    for (const side of [-1, 1]) ell(out, ...F(3.02, 0.66, side * 0.26), 0.2, 0.05, 0.05, ...F.dir(-0.15, 1, 0), C.ivory);
  } else {
    hull(out, F, 2.0, 0.2, 0.85, 0.52, 0.56, 4, 6, skin, { core: col, minY: 0.03 });
    hull(out, F, 2.72, 0.22, 0.42, 0.36, 0.52, 2, 6, (i, t, cn) => (cn > 0.5 ? mix3(wet, pink, 0.4) : mix3(col, pink, 0.5)), { minY: 0.03 });
    for (const side of [-1, 1]) {
      ell(out, ...F(1.5, 0.8, side * 0.34), 0.09, 0.15, 0.07, 0, 1, 0, mul3(col, 0.75));
      ell(out, ...F(1.86, 0.72, side * 0.3), 0.12, 0.1, 0.1, 1, 0, 0, mul3(col, 1.2));
      ell(out, ...F(2.86, 0.56, side * 0.22), 0.1, 0.08, 0.1, 1, 0, 0, mul3(col, 0.9));
    }
  }
}
// A wading bird: a stork (white, black flight feathers) or a flamingo (pink, the neck in an S).
function wader(out, x, y0, d, fx, r, pink = false) {
  const F = frame(x, y0, d, fx, 0), col = pink ? jitter(C.flamingo, r, 0.08) : C.white, legH = pink ? 0.78 : 0.62, rl = Math.max(0.018, 0.00035 * d);   // (life-size legs: drawn through magOut, a limb() floor came out pillars)
  for (const dx of [-0.05, 0.07]) strut(out, ...F(dx, legH, 0), ...F(dx + 0.03, 0, 0), rl, pink ? mul3(col, 0.85) : [0.2, 0.17, 0.16], 2, 1, KIND.OTHER);
  ell(out, ...F(0, legH + 0.14, 0), 0.34, 0.18, 0.15, ...F.dir(1, 0.12, 0), col);
  if (pink) ell(out, ...F(-0.06, legH + 0.2, 0.06), 0.24, 0.09, 0.08, ...F.dir(1, 0.2, 0), mul3(col, 0.82));   // the folded wing, deeper pink
  if (!pink) ell(out, ...F(-0.2, legH + 0.12, 0), 0.2, 0.1, 0.13, ...F.dir(1, 0.3, 0), [0.1, 0.1, 0.11]);
  const feed = r() < 0.4;
  if (pink) poly(out, feed ? [F(0.22, legH + 0.2), F(0.42, legH + 0.3), F(0.5, legH - 0.2), F(0.44, legH - 0.62)] : [F(0.22, legH + 0.2), F(0.38, legH + 0.5), F(0.26, legH + 0.75), F(0.42, legH + 0.86)], limb(0.04, d), limb(0.035, d), col, KIND.OTHER, 1);
  else poly(out, [F(0.22, legH + 0.2), F(0.3, legH + 0.5), F(0.34, legH + 0.74)], limb(0.045, d), limb(0.04, d), col, KIND.OTHER, 1);
  const hy = pink ? (feed ? legH - 0.66 : legH + 0.88) : legH + 0.78, hx = pink ? 0.45 : 0.36;
  ell(out, ...F(hx, hy), 0.11, 0.09, 0.09, 1, 0, 0, col);
  strut(out, ...F(hx + 0.05, hy), ...F(hx + (pink ? 0.13 : 0.3), hy - (pink ? 0.1 : 0.16)), limb(pink ? 0.012 : 0.022, d) * (pink ? 0.6 : 1), pink ? [0.12, 0.1, 0.1] : [0.72, 0.5, 0.16], 1, 1, KIND.OTHER);
}
// A person in a red (or blue) shuka, with a staff.
function person(out, x, y0, d, fx, fd, r, o = {}) {
  const F = frame(x, y0, d, fx, fd), robe = o.robe || SHUKA[Math.floor(r() * SHUKA.length)], rl = limb(0.06, d);
  for (const side of [-1, 1]) strut(out, ...F(0, 0.8, side * 0.09), ...F(side * 0.05, 0.03, side * 0.1), rl, C.skin, 2, 1, KIND.OTHER);
  ell(out, ...F(0, 1.08, 0), 0.5, 0.2, 0.15, ...F.dir(0, 1, 0), robe);
  ell(out, ...F(0, 1.38, 0), 0.2, 0.1, 0.13, ...F.dir(0, 0, 1), mul3(robe, 1.1));
  strut(out, ...F(0.05, 1.42, -0.2), ...F(0.22, 1.0, -0.26), limb(0.045, d), C.skin, 2, 1, KIND.OTHER);
  ell(out, ...F(0.02, 1.66, 0), 0.11, 0.13, 0.11, 0, 1, 0, C.skin);
  if (!o.noStaff) strut(out, ...F(0.3, 0.02, -0.26), ...F(0.24, 2.0, -0.26), limb(0.02, d), [0.4, 0.32, 0.22], 3, 1, KIND.OTHER);
}
// How a bird on the wing (span Sp m, its middle at chunk-local x, y and distance d, flying dir along
// the line) sits in the air, from its own height and distance (no draw from the rng): a heading
// yaw0 to yaw1 radians off the line either way, a slight bank either way, and its wings' plane
// turned tau further towards the window than level. From the window, below and well out, a level
// bird flying along the line is edge on: its wings end on, and the body was all it showed.
// P(a, e, sg, c): the point a along the heading, e out along wing sg (-1, 1) and c up from the
// wings' plane (default: up in a V of dh radians), all shares of the span; q lays a splat along
// the heading, qd(A, B) along the way from A to B.
function birdPose(x, y, d, dir, Sp, dh, yaw0, yaw1, tau) {
  const h1 = ((Math.sin(y * 12.9898 + d * 78.233) * 43758.5453) % 1 + 1) % 1, h2 = ((Math.sin(y * 39.346 + d * 11.135) * 24634.6345) % 1 + 1) % 1;
  const yaw = (yaw0 + (yaw1 - yaw0) * h1) * (h2 < 0.5 ? 1 : -1), bank = (((h1 * 7.31 + h2 * 3.7) % 1) - 0.5) * 0.3;
  const cb = Math.cos(bank), sb = Math.sin(bank), ct = Math.cos(tau), st = Math.sin(tau);
  const R = (v) => [v[0], v[1] * ct + v[2] * st, v[2] * ct - v[1] * st];                // (the turn towards the window)
  const h = [dir * Math.cos(yaw), 0, Math.sin(yaw)];
  const f = R(h), s = R([-h[2] * cb, sb, h[0] * cb]), u = R([h[2] * sb, cb, -h[0] * sb]);
  const td = Math.tan(dh), z = -d;
  const P = (a, e, sg, cc = e * td) => [x + (f[0] * a + s[0] * sg * e + u[0] * cc) * Sp, y + (f[1] * a + s[1] * sg * e + u[1] * cc) * Sp, z + (f[2] * a + s[2] * sg * e + u[2] * cc) * Sp];
  const qd = (A, B) => { const v = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...v) || 1; return quatXTo(v[0] / l, v[1] / l, v[2] / l); };
  return { P, q: quatXTo(f[0], f[1], f[2]), qd };
}
// A big bird soaring (FLIGHT.SOAR), drawn in three dimensions like the raptors show's birds: a slim
// body with its head and tail along the heading, each wing an arm two pieces deep (the lining in
// front, the flight feathers behind) and a hand ending in splayed dark fingers, held in a shallow V
// and posed by birdPose. Sp is the span drawn. o: body, lining, wing, tip, head and tail colours;
// chord (the arm's depth, a share of the span), fingers, dh (the V), sweep (how far the hand is
// swept back: a kite's angled wing), fork (a forked tail), slim (the body's breadth). The wing
// pieces carry a lift in proportion to their distance out, which the shader's two slow beats use.
function soarBird(out, x, y, d, dir, Sp, o) {
  const Kd = KIND.OTHER, FL = FLIGHT.SOAR, { P, q, qd } = birdPose(x, y, d, dir, Sp, o.dh, 0.95, 1.35, 0.45);
  const ch = o.chord, sw = o.sweep || 0, bw = o.slim || 0.036;
  flyBody(out, ...P(-0.02, 0, 1), 0.085 * Sp, bw * Sp, o.body, q, Kd, FL);
  flyBody(out, ...P(0.15, 0, 1, 0.005), 0.034 * Sp, 0.6 * bw * Sp, o.head, q, Kd, FL);
  if (o.fork) for (const sg of [-1, 1]) { const A = P(-0.15, 0.004, sg, 0), B = P(-0.36, 0.028, sg, 0); flyBody(out, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2, 0.065 * Sp, 0.016 * Sp, o.tail, qd(A, B), Kd, FL); }
  else flyBody(out, ...P(-0.19, 0, 1), 0.05 * Sp, 0.7 * bw * Sp, o.tail, q, Kd, FL);
  const wing = (A, B, r, col, eMid) => flyWing(out, ...A, ...B, limb(r * Sp, d), col, 1, (A[1] + B[1]) / 2 - 0.35 * eMid * Sp, Kd, FL);
  for (const sg of [-1, 1]) {
    const wa = 0.04 + sw * 0.3;                                                          // the wrist (forward on a kite)
    wing(P(0.35 * ch, 0.03, sg), P(0.35 * ch + sw * 0.15, 0.14, sg), 0.19 * ch, o.lining, 0.09);
    wing(P(0.35 * ch + sw * 0.15, 0.13, sg), P(wa, 0.26, sg), 0.18 * ch, o.lining, 0.2);
    wing(P(-0.55 * ch, 0.05, sg), P(-0.5 * ch + sw * 0.2, 0.26, sg), 0.2 * ch, o.wing, 0.15);
    wing(P(wa - 0.35 * ch, 0.25, sg), P(-0.05 - sw, 0.39, sg), 0.21 * ch, o.wing, 0.32);
    for (let k = 0; k < o.fingers; k++) {                                                // the fingers, splayed
      const g = (k - (o.fingers - 1) / 2) / o.fingers;
      wing(P(-0.035 - sw + 0.06 * g, 0.37, sg), P(-0.045 - 1.3 * sw + 0.2 * g, 0.5 - 0.05 * Math.abs(g), sg), 0.008, o.tip, 0.44);
    }
  }
}
// A soaring vulture (white-backed): broad dark wings with pale linings in a shallow V, fingered,
// a short tail. S is its scale (the span is 2.6 S, as it was).
function vulture(out, x, y, d, dir, S) {
  soarBird(out, x, y, d, dir, 2.6 * S, { body: [0.3, 0.24, 0.18], lining: [0.6, 0.54, 0.44], wing: [0.2, 0.15, 0.11], tip: [0.07, 0.06, 0.05], head: [0.5, 0.44, 0.38], tail: [0.16, 0.12, 0.1], chord: 0.17, fingers: 4, dh: 0.1 });
}
// A bird on the wing that flaps: a stork in a skein (FLIGHT.STEADY: white, black flight feathers,
// the neck out with a red bill and red legs trailing) or a small bird in a flock (queleas, BURST).
// A slim body with head and tail along a heading near the line's (birdPose, 15 to 30 degrees off),
// each wing an arm and a hand drawn UP (the beat drops each piece 1.7 times its height above the
// root and brings it back). S is its scale (the span is 1.7 S, as it was).
function flier(out, x, y, d, dir, S, col, wing, flight) {
  const Sp = 1.7 * S, K = KIND.OTHER, stork = flight === FLIGHT.STEADY;
  const { P, q } = birdPose(x, y, d, dir, Sp, 0.55, 0.26, 0.52, 0.3);
  // (each wing piece lifted 0.55 of its distance out above the root, whatever the bank)
  const piece = (a0, e0, a1, e1, sg, r, c) => { const A = P(a0, e0, sg), B = P(a1, e1, sg); flyWing(out, ...A, ...B, limb(r * Sp, d), c, 1, (A[1] + B[1]) / 2 - 0.55 * (e0 + e1) / 2 * Sp, K, flight); };
  if (stork) {
    const red = [0.66, 0.24, 0.18];
    flyBody(out, ...P(0, 0, 1), 0.085 * Sp, 0.03 * Sp, col, q, K, flight);
    flyBody(out, ...P(0.17, 0, 1, -0.005), 0.075 * Sp, 0.016 * Sp, col, q, K, flight);       // the neck and head
    flyBody(out, ...P(0.28, 0, 1, -0.012), 0.035 * Sp, 0.008 * Sp, red, q, K, flight);       // the bill
    flyBody(out, ...P(-0.14, 0, 1), 0.04 * Sp, 0.02 * Sp, col, q, K, flight);                // the tail
    flyBody(out, ...P(-0.25, 0, 1, -0.012), 0.07 * Sp, 0.008 * Sp, red, q, K, flight);       // the legs trailing
    for (const sg of [-1, 1]) {
      piece(0.035, 0.03, 0.03, 0.25, sg, 0.026, col);                                    // the white arm
      piece(-0.05, 0.05, -0.05, 0.25, sg, 0.024, wing);                            // black flight feathers behind it
      piece(-0.01, 0.24, -0.04, 0.42, sg, 0.026, wing);                            // the black hand
      for (const g of [-0.25, 0.25]) piece(-0.03 + 0.04 * g, 0.4, -0.04 + 0.16 * g, 0.5, sg, 0.007, wing);   // fingers
    }
  } else {
    flyBody(out, ...P(0, 0, 1), 0.12 * Sp, 0.045 * Sp, col, q, K, flight);
    flyBody(out, ...P(0.2, 0, 1, 0.01), 0.045 * Sp, 0.035 * Sp, col, q, K, flight);           // the head
    flyBody(out, ...P(-0.24, 0, 1), 0.07 * Sp, 0.022 * Sp, mul3(col, 0.85), q, K, flight);   // the tail
    for (const sg of [-1, 1]) {
      piece(0.02, 0.04, -0.01, 0.24, sg, 0.05, wing);                              // the arm
      piece(-0.01, 0.23, -0.08, 0.48, sg, 0.03, mul3(wing, 0.8));                  // the hand, pointed
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Built things: the hut, the boma, the truck; smoke and fire
// ---------------------------------------------------------------------------------------------
// A round hut: a mud wall, a dark doorway on the side turned to the line, a cone of thatch.
function* hut(out, x, y0, d, r, lit) {
  const R = 2.3 + 0.5 * r(), Hw = 1.9, p = Math.max(0.22, sOf(out, d, 1.2)), da = (r() - 0.5) * 1.6;
  yield* lathe(out, x, y0 - 0.1, d, Hw, () => R, C.hutWall, p, r, KIND.BUILDING, 0.05, (a) => (Math.abs(a - da) < 0.3 ? 0.22 : 1));
  yield* lathe(out, x, y0 + Hw - 0.15, d, 2.5, (t) => R * 1.28 * (1 - t) + 0.08, C.thatch, p, r, KIND.BUILDING, 0.6, (a, t) => 0.72 + 0.38 * t);
  if (lit) { const lx = x + Math.sin(da) * (R + 0.05), lz = -(d - Math.cos(da) * (R + 0.05)); out(lx, y0 + 0.85, lz, 0.32, 0.6, 0.1, LAMP[0], LAMP[1], LAMP[2], 1, 0, 0, 0, 1, KIND.LIGHT); out(lx, y0 + 0.2, lz + 0.8, 1.2, 0.05, 0.9, LAMP[0], LAMP[1], LAMP[2], 0.2, 0, 0, 0, 1, KIND.LIGHT); }
}
// Smoke: a leaning column of soft grey puffs that billow.
function smoke(out, x, y0, d, Hs, r, n, k = 1) {
  for (let i = 0; i < n; i++) {
    const t = (i + r()) / n, s = (0.5 + 2.6 * t) * k * (Hs / 14), c = jitter(C.smoke, r, 0.08);
    out(x + Hs * 0.5 * t * t + (r() - 0.5) * s, y0 + Hs * t, -(d + (r() - 0.5) * s), s, s * 0.8, s * 0.8, c[0], c[1], c[2], 0.3 * (1 - 0.75 * t), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
}
// A thin thread of smoke from something smouldering: small pale puffs, leaning with the wind.
function wisp(out, x, y0, d, Hs, r, n) {
  for (let i = 0; i < n; i++) {
    const t = (i + r()) / n, sz = Math.max(0.0012 * d, 0.14 + Hs * 0.075 * t), c = jitter([0.7, 0.7, 0.72], r, 0.06);
    out(x + Hs * 0.45 * t * t + (r() - 0.5) * sz, y0 + Hs * t, -(d + (r() - 0.5) * sz), sz, sz * 1.25, sz, c[0], c[1], c[2], 0.34 * (1 - 0.8 * t), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
}
// A fallen trunk, burnt black, lying in the pale ash of what burnt off it; broken branch stubs. If
// it is still smouldering: a thread of smoke, and by night a few embers along it.
function burntLog(out, x, y0, d, L, r, smoulder, night) {
  const a = (r() - 0.5) * 1.1, ca = Math.cos(a), sa = Math.sin(a), rr = limb(0.14 + 0.13 * r(), d), tip = 0.15 + 0.5 * r();
  const ax = x - ca * L / 2, az = -(d - sa * L / 2), bx = x + ca * L / 2, bz = -(d + sa * L / 2), n = Math.max(2, Math.round(L / 1.3));
  out(x, y0 + 0.05, -d, L * 0.6, 0.035, 0.45 + rr * 3 + Math.abs(sa) * L * 0.3, C.ashPale[0], C.ashPale[1], C.ashPale[2], 0.85, 0, 0, 0, 1, KIND.GROUND);
  strut(out, ax, y0 + rr * 0.8, az, bx, y0 + rr * 0.7 + tip, bz, rr, C.charBark, n, 1, KIND.OTHER);
  strut(out, ax, y0 + rr * 1.5, az + rr * 0.4, bx, y0 + rr * 1.3 + tip, bz + rr * 0.4, rr * 0.3, [0.25, 0.23, 0.21], n, 1, KIND.OTHER);
  const nb = 2 + Math.floor(r() * 3);
  for (let i = 0; i < nb; i++) {
    const t = 0.25 + 0.7 * r(), px = ax + (bx - ax) * t, pz = az + (bz - az) * t, py = y0 + rr + tip * t, l2 = 0.5 + 1.1 * r(), b2 = r() * 6.283;
    strut(out, px, py, pz, px + Math.cos(b2) * l2 * 0.7, py + l2 * (0.4 + 0.6 * r()), pz + Math.sin(b2) * l2 * 0.4, rr * 0.42, C.charBark, 1, 1, KIND.OTHER);
  }
  if (smoulder) {
    wisp(out, x + ca * L * 0.2, y0 + rr * 2, d, 7 + 7 * r(), r, 7);
    if (night) for (let i = 0; i < 3; i++) { const t = r(), e = 0.1 + 0.08 * r(); out(ax + (bx - ax) * t, y0 + rr * 1.2 + tip * t, az + (bz - az) * t + rr, e * 1.6, e, e, C.ember[0], C.ember[1] * (0.7 + 0.6 * r()), C.ember[2], 1, 0, 0, 0, 1, KIND.LIGHT, chorus(i * 3)); }
  }
}
// A snag: what is left standing of a burnt trunk, broken off, with a stub of a limb.
function snag(out, x, y0, d, Hs, r) {
  const rr = limb(0.09 + 0.02 * Hs, d), lean = (r() - 0.5) * 0.3 * Hs, n = Math.max(2, Math.round(Hs / 1.2));
  out(x, y0 + 0.05, -d, 0.5 + Hs * 0.22, 0.03, 0.3 + Hs * 0.1, C.ashPale[0], C.ashPale[1], C.ashPale[2], 0.8, 0, 0, 0, 1, KIND.GROUND);
  strut(out, x, y0 - 0.1, -d, x + lean, y0 + Hs, -d, rr, C.charBark, n, 1, KIND.OTHER);
  strut(out, x - rr * 0.55, y0, -(d - rr), x + lean - rr * 0.5, y0 + Hs * 0.92, -(d - rr), rr * 0.35, [0.25, 0.23, 0.21], n, 1, KIND.OTHER);
  strut(out, x + lean, y0 + Hs, -d, x + lean + (r() - 0.5) * rr * 3, y0 + Hs + rr * 3.5, -d, rr * 0.45, C.charBark, 1, 1, KIND.OTHER);
  if (Hs > 1.6) { const sg = r() < 0.5 ? 1 : -1, hy = y0 + Hs * (0.45 + 0.3 * r()), l2 = Hs * (0.25 + 0.3 * r()); strut(out, x + lean * 0.6, hy, -d, x + lean * 0.6 + sg * l2, hy + l2 * 0.7, -(d + (r() - 0.5) * l2), rr * 0.5, C.charBark, 2, 1, KIND.OTHER); }
}
// What lies and stands about on a burn between the line and 300 m: fallen trunks (one in four still
// smouldering), snags, and stones the fire has bared. From world hashes, in cells of 22 m of line.
const BC2 = 22;
function* burnThings(ctx, out, W, dLo, dHi, night) {
  for (const { i } of cellsAround(ctx, BC2, 8)) {
    const k0 = segAt(W, i * BC2).kind, k1 = segAt(W, (i + 1) * BC2).kind;
    if (k0 !== K.BURN && k1 !== K.BURN) continue;
    const r = makeRng(hashInts(W.ws, 5501, i));
    for (let k = 0; k < 4; k++) {
      const u = r(), v = r(), ty = r(), sz = r(), seed = Math.floor(r() * U32) >>> 0;
      const wx = (i + u) * BC2, d = 9 + 280 * Math.pow(v, 1.8), x = wx - ctx.x0;
      if (d < dLo || d >= dHi || x < -6 || x > ctx.length + 6) continue;
      paint(W, wx, d, null);
      if (PA.t !== SF.CHAR || placeBusy(W, wx, d)) continue;
      const y0 = W.H(wx, d), r2 = makeRng(seed);
      if (ty < 0.42) burntLog(out, x, y0, d, (3 + 5 * sz) * (1 + d / 300), r2, ty < 0.11, night);
      else if (ty < 0.74) snag(out, x, y0, d, (0.9 + 3.2 * sz * sz) * (1 + d / 300), r2);
      else { const rs = (0.25 + 0.5 * sz) * (1 + d / 200); facetRock(out, x, y0, d, rs * 1.3, rs * 0.8, rs, { color: jitter([0.3, 0.27, 0.25], r2, 0.1), rng: r2, n: Math.round(14 * clamp(out.density, 0.5, 1.5)), sides: 6, slab: 0.1, lichen: 0, cracks: 0, kind: KIND.ROCK, sink: 0.2 * rs }); }
      if (out.due()) yield;
    }
  }
}
// A black kite quartering the burn: long angled wings (the hand swept back from a forward wrist),
// a long forked tail, a pale head (FLIGHT.SOAR). S is its scale (the span is 2.35 S, as it was).
function kite(out, x, y, d, dir, S) {
  soarBird(out, x, y, d, dir, 2.35 * S, { body: [0.3, 0.2, 0.12], lining: [0.34, 0.24, 0.15], wing: [0.24, 0.17, 0.11], tip: [0.07, 0.06, 0.05], head: [0.56, 0.5, 0.42], tail: [0.34, 0.22, 0.13], chord: 0.11, fingers: 3, dh: 0.05, sweep: 0.05, fork: 1, slim: 0.03 });
}
function kites(ctx, out, W, wx, d, r, n) {
  for (let k = 0; k < n; k++) {
    const fc = flightCell(wx + (k - (n - 1) / 2) * 48), fd = clamp(d + (r() - 0.5) * 40, ctx.zNear + 4, 116);
    kite(out, fc.wx - ctx.x0 + (r() - 0.5) * 8, W.H(fc.wx, fd) + 9 + 14 * r(), fd, fc.dir, 2.5);
  }
}
// A fire on the ground: a few tongues of light and the glow it throws around.
function fire(out, x, y0, d, S, r, glow = true) {
  for (let i = 0; i < 4; i++) { const h = S * (0.5 + 0.7 * r()); out(x + (r() - 0.5) * S * 0.6, y0 + h * 0.6, -(d + (r() - 0.5) * 0.3), S * 0.2, h * 0.5, S * 0.2, FIRE[0], FIRE[1] * (0.7 + 0.5 * r()), FIRE[2], 0.9, 0, 0, 0, 1, KIND.LIGHT, chorus(i * 2)); }
  if (glow) out(x, y0 + 0.1, -d, S * 5, 0.06, S * 3.5, FIRE[0], FIRE[1], FIRE[2], 0.16, 0, 0, 0, 1, KIND.LIGHT);
}
// The boma: a ring of cut thorn with a gate, huts round the inside, cattle in the middle, people,
// a fire. Every chunk it touches draws all of it from the boma's own seed and keeps its share.
function* boma(ctx, out, W, b, night) {
  const r = makeRng(b.seed), x = b.x - ctx.x0, R = b.r, gate = -1.57 + (r() - 0.5) * 0.8;
  const nf = Math.round((6.283 * R) / 1.5);
  for (let i = 0; i < nf; i++) {
    const a = (i / nf) * 6.283 - 3.1416, u = r(), v = r();
    if (Math.abs(a - gate) < 0.16) continue;
    const fx = x + Math.cos(a) * R, fd = b.d + Math.sin(a) * R * 0.8, y = W.H(ctx.x0 + fx, fd), k = 0.7 + 0.5 * u;
    out(fx, y + 0.5, -fd, 1.0, 0.55, 0.8, C.thorn[0] * 0.5 * k, C.thorn[1] * 0.5 * k, C.thorn[2] * 0.5 * k, 1, 0, 0, 0, 1, KIND.FENCE);
    out(fx + (v - 0.5) * 0.6, y + 1.1 + 0.4 * u, -(fd - 0.2), 0.75, 0.32, 0.6, C.thorn[0] * 1.2 * k, C.thorn[1] * 1.2 * k, C.thorn[2] * 1.15 * k, 1, 0, 0, 0, 1, KIND.FENCE);
    if (out.due()) yield;
  }
  const nh = 5 + Math.floor(r() * 3);
  for (let i = 0; i < nh; i++) {
    const a = (i / nh) * 6.283 + 0.5 + 0.3 * r(), hx = x + Math.cos(a) * R * 0.62, hd = b.d + Math.sin(a) * R * 0.5, y = W.H(ctx.x0 + hx, hd);
    const hr = makeRng(hashInts(b.seed, 7, i)), lit = night && hr() < 0.6;
    yield* hut(magOut(out, hx, y, -hd, BIG.hut, chorus(i & 7)), hx, y, hd, hr, lit);
  }
  const nc = 4 + Math.floor(r() * 5);
  for (let i = 0; i < nc; i++) {
    const cx = x + (r() - 0.5) * R * 0.7, cd = b.d + (r() - 0.5) * R * 0.3 - R * 0.1, y = W.H(ctx.x0 + cx, cd);
    beast(magOut(out, cx, y, -cd, BIG.cattle, FL), cx, y, cd, r() < 0.5 ? 1 : -1, (r() - 0.5) * 0.5, 'cattle', r, { graze: r() < 0.3 });
  }
  const np = 2 + Math.floor(r() * 3);
  for (let i = 0; i < np; i++) {
    const a = gate + (r() - 0.5) * 2.2, rr = R * (0.75 + 0.6 * r()), px = x + Math.cos(a) * rr, pd = b.d + Math.sin(a) * rr * 0.8, y = W.H(ctx.x0 + px, pd);
    person(magOut(out, px, y, -pd, BIG.person, FL), px, y, pd, r() < 0.5 ? 1 : -1, (r() - 0.5), r);
  }
  // the fire, outside the gate where the window sees it; lanterns hung on the fence by night
  const fxo = x + Math.cos(gate) * (R + 5), fdo = b.d + Math.sin(gate) * (R + 5) * 0.8, fy = W.H(ctx.x0 + fxo, fdo);
  if (night) {
    fire(out, fxo, fy, fdo, 2.4, r);
    for (let i = 0; i < 5; i++) { const a = gate + (i - 2) * 0.55 + 0.2 * r(), lx = x + Math.cos(a) * R, ld = b.d + Math.sin(a) * R * 0.8; out(lx, W.H(ctx.x0 + lx, ld) + 2.3, -(ld - 0.3), 0.16, 0.2, 0.16, LAMP[0], LAMP[1], LAMP[2], 1, 0, 0, 0, 1, KIND.LIGHT); out(lx, W.H(ctx.x0 + lx, ld) + 2.3, -(ld - 0.4), 0.9, 0.9, 0.4, LAMP[0], LAMP[1], LAMP[2], 0.16, 0, 0, 0, 1, KIND.LIGHT); }
  }
  smoke(out, fxo, fy + 0.5, fdo, 13, r, 9, night ? 0.6 : 1);
  if (out.due()) yield;
}
// A safari truck, side on: a khaki body, an open cabin under a canopy on posts, heads in the back,
// a spare wheel. Rigid. dir: the way it faces.
function* truck(out0, x, y0, d, dir, r, s, night) {
  const out = withMove(out0, STL), kind = KIND.OTHER, col = jitter(C.khaki, r, 0.08), dk = [0.1, 0.09, 0.09], yb = y0 + 0.5;
  yield* box(out, x, yb, d, 5.0, 1.9, 0.85, col, s, kind, r);
  yield* box(out, x + dir * 1.9, yb + 0.85, d, 1.2, 1.8, 0.28, mul3(col, 0.9), s, kind, r);
  yield* box(out, x - dir * 0.6, yb + 2.12, d, 3.5, 1.95, 0.16, mul3(col, 1.1), s, kind, r);
  for (const px of [-1.65, -0.5, 0.65, 1.2]) for (const side of [-1, 1]) strut(out, x - dir * 0.6 + px, yb + 0.85, -(d + side * 0.9), x - dir * 0.6 + px, yb + 2.15, -(d + side * 0.9), limb(0.045, d), dk, 2, 1, kind);
  for (let i = 0; i < 4; i++) {
    const px = x - dir * (1.6 - i * 0.85), shirt = TOURIST[Math.floor(r() * TOURIST.length)];
    ell(out, px, yb + 1.2, -(d - 0.3 + 0.5 * (i & 1)), 0.36, 0.27, 0.22, 0, 1, 0, shirt, kind);
    ell(out, px, yb + 1.7, -(d - 0.3 + 0.5 * (i & 1)), 0.16, 0.14, 0.14, 0, 1, 0, i & 1 ? C.skin : [0.62, 0.46, 0.36], kind);
  }
  for (const wx of [-1.65, 1.65]) for (const side of [-1, 1]) { const z = -(d + side * 0.98); ell(out, x + wx, y0 + 0.45, z, 0.45, 0.45, 0.13, 1, 0, 0, dk, kind); ell(out, x + wx, y0 + 0.45, z + (side < 0 ? 0.08 : -0.08), 0.2, 0.2, 0.06, 1, 0, 0, [0.42, 0.4, 0.37], kind); }
  ell(out, x - dir * 2.6, yb + 0.6, -d, 0.12, 0.42, 0.42, 1, 0, 0, dk, kind);
  if (night) {
    const fxp = x + dir * 2.55;
    for (const o of [-0.62, 0.62]) out(fxp, yb + 0.5, -(d + o), 0.17, 0.15, 0.15, 1, 0.94, 0.8, 1, 0, 0, 0, 1, KIND.LIGHT, STL);
    out(fxp + dir * 7, y0 + 0.08, -d, 6, 0.05, 1.8, 1, 0.9, 0.7, 0.3, 0, 0, 0, 1, KIND.LIGHT, STL);
    out(x - dir * 2.55, yb + 0.4, -(d - 0.75), 0.08, 0.08, 0.08, 1, 0.12, 0.08, 1, 0, 0, 0, 1, KIND.LIGHT, STL);
  }
}
function dust(out, x, y0, d, dir, r, n) {
  for (let k = 0; k < n; k++) {
    const t = k / n, s = 0.9 + 3.4 * t, c = jitter(mix3(C.road, C.pale, 0.5), r, 0.05);
    out(x - dir * (3.4 + 16 * t), y0 + 0.8 + s * 0.5, -(d + (r() - 0.5) * 2 + 1.5 * t), s, s * 0.7, s * 0.8, c[0], c[1], c[2], 0.4 * (1 - 0.7 * t), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
}

// ---------------------------------------------------------------------------------------------
// Kopjes: piles of rounded granite boulders, a tree in a cleft, sometimes a lion on top
// ---------------------------------------------------------------------------------------------
const KC = 260;
function kopjesIn(W, i) {
  return cache(W.kopjes, i, () => {
    const r = makeRng(hashInts(W.ws, 5301, i)), list = [];
    for (let k = 0; k < 3; k++) {
      const u = r(), v = r(), a = r(), sz = r(), seed = Math.floor(r() * U32) >>> 0;
      const wx = (i + 0.1 + 0.8 * u) * KC, kind = segAt(W, wx).kind;
      if (a > (kind === K.KOPJE ? 0.62 : kind === K.PLAIN ? 0.05 : 0)) continue;
      const near = k === 0 || v < 0.3, d = near ? 50 + 120 * v * (k === 0 ? 1 : 3.3) : 330 + 1300 * v * v;
      list.push(makeKopje({ wx, d, R: near ? 7 + 7 * sz : 16 + 26 * sz, seed, near }));
    }
    return list;
  });
}
function makeKopje(kp) {
  const r = makeRng(kp.seed), R = kp.R, rocks = [], nb = 3 + Math.floor(r() * 3);
  for (let i = 0; i < nb; i++) {
    const rr = R * (0.36 + 0.26 * r());
    rocks.push({ bx: (i / (nb - 1) - 0.5) * 1.5 * R + (r() - 0.5) * 0.3 * R, bd: (r() - 0.5) * 0.6 * R, y: 0, rx: rr * (1 + 0.3 * r()), ry: rr * (0.8 + 0.5 * r()), rz: rr * (0.8 + 0.3 * r()), seed: Math.floor(r() * U32) >>> 0 });
  }
  const nt = 1 + Math.floor(r() * 3);
  for (let i = 0; i < nt; i++) {
    const b = rocks[Math.floor(r() * nb)], rr = b.rx * (0.45 + 0.25 * r());
    rocks.push({ bx: b.bx + (r() - 0.5) * b.rx * 0.6, bd: b.bd - b.rz * 0.15, y: b.ry * 0.78, rx: rr * 1.1, ry: rr * (0.8 + 0.4 * r()), rz: rr, seed: Math.floor(r() * U32) >>> 0 });
  }
  const ns = 3 + Math.floor(r() * 4);
  for (let i = 0; i < ns; i++) {
    const rr = R * (0.08 + 0.1 * r());
    rocks.push({ bx: (r() - 0.5) * 2.6 * R, bd: -R * (0.3 + 0.5 * r()), y: 0, rx: rr * 1.2, ry: rr * 0.8, rz: rr, seed: Math.floor(r() * U32) >>> 0, small: true });
  }
  let top = rocks[0];
  for (const b of rocks) if (b.y + b.ry > top.y + top.ry) top = b;
  kp.rocks = rocks; kp.top = top; kp.lion = kp.near && r() < 0.5; kp.tree = r(); kp.rx = R * 1.4; kp.rd = R;
  return kp;
}
function* kopje(ctx, out, W, kp, o = {}) {
  const x = kp.wx - ctx.x0, lift = o.lift || 0, kind = o.kind != null ? o.kind : KIND.ROCK, mv = o.move || 0;
  if (x < -kp.R * 2 || x > ctx.length + kp.R * 2) return;
  const g0 = W.H(kp.wx, kp.d) + lift, nPer = Math.round((kp.near ? 200 : 46) * clamp(out.density, 0.4, 1.5));
  if (lift) {
    // (the dreamlike level) the earth it took with it: a root of red soil tapering down
    const r = makeRng(kp.seed ^ 77), n = Math.round(120 * clamp(out.density, 0.4, 1.5)), dep = kp.R * 1.5;
    for (let i = 0; i < n; i++) {
      const f = Math.pow(r(), 0.7), a = r() * 6.283, rr = kp.R * 1.25 * Math.pow(1 - f, 0.8) * (0.85 + 0.15 * r()), s = kp.R * 0.16 * (1.1 - 0.5 * f);
      const c = jitter(mul3(mix3(C.earth, C.mud, f), 0.9 - 0.3 * f - 0.2 * Math.cos(a)), r, 0.1);
      out(x + Math.cos(a) * rr, g0 - 0.2 - f * dep, -(kp.d + Math.sin(a) * rr * 0.7), s, s * 0.8, s * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL, MOVE.SOLID);
      if (out.due()) yield;
    }
  }
  for (const b of kp.rocks) {
    const bx = x + b.bx, bd = kp.d + b.bd, r = makeRng(b.seed);
    const y0 = lift ? g0 + b.y : (b.y ? W.H(kp.wx, kp.d) : Math.min(W.H(ctx.x0 + bx, bd), W.H(ctx.x0 + bx - b.rx * 0.7, bd), W.H(ctx.x0 + bx + b.rx * 0.7, bd))) + b.y;
    facetRock(out, bx, y0, bd, b.rx, b.ry, b.rz, { color: jitter(C.granite, r, 0.07), rng: r, n: b.small ? Math.round(nPer * 0.4) : nPer, sides: 7, slab: 0.1, lichen: 0.35, cracks: 1, kind, move: mv, sink: b.y ? 0.3 * b.ry : 0.15 * b.ry });
    if (out.due()) yield;
  }
  const r = makeRng(kp.seed ^ 91);
  if (kp.near) {
    const tx = x + (r() - 0.5) * kp.R * 0.8, td = kp.d + kp.R * 0.15, ty = g0 + kp.rocks[0].ry * 0.5;
    if (kp.tree < 0.55) euphorbia(out, tx, ty, td, 5 + 3 * r(), r, kp.wx);
    else yield* fig(ctx, out, tx, ty, td, 7 + 3 * r(), r, kp.wx);
    for (let i = 0; i < 4; i++) { const sx = x + (r() - 0.5) * kp.R * 2.6, sd = kp.d - kp.R * (0.5 + 0.4 * r()); shrub(out, sx, lift ? g0 : W.H(ctx.x0 + sx, sd), sd, 2 + 2 * r(), 1.2 + r(), r, gPair(1, 306, kp.wx + i, kp.d)); }
    if (kp.lion) { const t = kp.top, lx = x + t.bx, ld = kp.d + t.bd, ly = g0 + t.y + t.ry * 0.97; lion(magOut(out, lx, ly, -ld, BIG.lion, FL), lx, ly, ld, r() < 0.5 ? 1 : -1, 0, r); }
  }
  if (out.due()) yield;
}
function* kopjes(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, KC, 70)) for (const kp of kopjesIn(W, i)) if (kp.d >= dLo && kp.d < dHi) yield* kopje(ctx, out, W, kp);
}

// ---------------------------------------------------------------------------------------------
// Places: one chance per PC metres of line, by the kind of stretch
// ---------------------------------------------------------------------------------------------
const PC = 160;
const TABLE = [
  /* PLAIN   */ [['zebra', 2], ['gnu', 2.6], ['gazelle', 2], ['giraffe', 0.9], ['baobab', 0.8], ['mounds', 1.3], ['eles', 0.8], ['truck', 0.6], ['vultures', 0.9], ['', 0.8]],
  /* WOOD    */ [['giraffe', 3.2], ['eles', 1.8], ['gazelle', 1.6], ['zebra', 1], ['mounds', 1], ['', 0.8]],
  /* RIVER   */ [['crossing', 1.5], ['hippos', 2], ['drink', 1.7], ['storks', 1.4], ['giraffe', 0.6], ['', 0.6]],
  /* KOPJE   */ [['gazelle', 1.6], ['baobab', 1.2], ['zebra', 1], ['mounds', 0.8], ['vultures', 0.8], ['', 1.6]],
  /* WATER   */ [['zebra', 2], ['gnu', 2], ['eles', 1.4], ['gazelle', 1], ['giraffe', 0.7], ['', 0.8]],
  /* VILLAGE */ [['cattle', 2.6], ['baobab', 1.2], ['people', 1], ['truck', 1.4], ['', 1.2]],
  /* BURN    */ [['storks', 2.2], ['gazelle', 1.6], ['smoke', 1.6], ['zebra', 0.6], ['mounds', 0.6], ['', 1.4]],
];
const ROOM = { zebra: [40, 18], gnu: [48, 20], gazelle: [34, 16], giraffe: [8, 8], baobab: [9, 9], mounds: [10, 8], eles: [26, 14], truck: [8, 6], cattle: [30, 14], people: [8, 6], storks: [20, 10], crossing: [40, 34], hippos: [14, 8], drink: [20, 8], smoke: [6, 6], vultures: [0, 0] };
function placeIn(W, i) {
  return cache(W.places, i, () => {
    const r = makeRng(hashInts(W.ws, 5101, i));
    const xx = r(), dd = r(), kk = r(), seed = Math.floor(r() * U32) >>> 0;
    const wx = (i + 0.15 + 0.7 * xx) * PC, s = segAt(W, wx), tab = TABLE[s.kind];
    let tot = 0;
    for (const t of tab) tot += t[1];
    let a = kk * tot, type = '';
    for (const t of tab) { a -= t[1]; if (a <= 0) { type = t[0]; break; } }
    if (!type) return null;
    let d = 38 + 64 * dd;
    if (s.kind === K.RIVER) {
      const dr = riverD(s, wx), hw = s.river.w;
      if (dr > 190) return null;
      if (type === 'crossing' || type === 'hippos') d = dr;
      else if (type === 'drink') d = dr - hw - 3;
      else if (type === 'storks') d = dr - hw + 2.5;
      else d = lerp(34, dr - hw - 8, dd);
    } else if (s.kind === K.WATER) {
      if (Math.abs(wx - s.pan.x) < s.pan.rx * 1.6) return null;
    } else if (s.kind === K.VILLAGE) {
      const rd = roadD(s, wx);
      if (type === 'truck') { if (rd > 200) return null; d = rd; } else d = rd + 14 + 70 * dd;
      for (const b of s.bomas) if (Math.abs(wx - b.x) < b.r + 40 && Math.abs(d - b.d) < b.r + 20) return null;
    } else if (type === 'truck') d = 40 + 14 * dd;
    if (type === 'vultures') d = 50 + 60 * dd;
    const rm = ROOM[type];
    return { type, x: wx, d, seed, rx: rm[0], rd: rm[1], kind: s.kind };
  });
}
function placeBusy(W, wx, d) {
  const i = Math.floor(wx / PC);
  for (let k = i - 1; k <= i + 1; k++) { const p = placeIn(W, k); if (p && Math.abs(wx - p.x) < p.rx && Math.abs(d - p.d) < p.rd) return true; }
  return false;
}
// A herd of one kind: n animals over (sx, sd) metres, most facing one way, some grazing.
function* herd(ctx, out, W, type, x, d, n, sx, sd, r, o = {}) {
  const way = r() < 0.5 ? 1 : -1, big = BIG[type] || 1.9;
  for (let k = 0; k < n; k++) {
    const hx = x + (r() - 0.5) * 2 * sx, hd = Math.max(34, d + (r() - 0.5) * 2 * sd), y = W.H(ctx.x0 + hx, hd) + (o.sink || 0);
    const dir = r() < 0.8 ? way : -way, fd = (r() - 0.5) * 0.7, g = r() < (o.graze != null ? o.graze : 0.55), young = r() < 0.15;
    beast(magOut(out, hx, y, -hd, big * (young ? 0.6 : 1), FL), hx, y, hd, dir, fd, type, r, { graze: g, pied: type === 'cattle' && r() < 0.4 ? 1 + Math.floor(r() * 4) : 0 });
    if (out.due()) yield;
  }
}
function* places(ctx, out, W) {
  const night = lightsOn(ctx), neckK = 1 + 3.2 * (dials(ctx).logic || 0);
  for (const { i } of cellsAround(ctx, PC, 110)) {
    const p = placeIn(W, i);
    if (!p || p.d < ctx.zNear + 2 || p.d >= ctx.zFar) continue;
    const r = makeRng(p.seed), x = p.x - ctx.x0, d = p.d, y0 = W.H(p.x, d), t = p.type;
    if (t === 'zebra') yield* herd(ctx, out, W, 'zebra', x, d, 5 + Math.floor(r() * 6), 30, 12, r);
    else if (t === 'gnu') { yield* herd(ctx, out, W, 'gnu', x, d, 8 + Math.floor(r() * 9), 40, 14, r); if (r() < 0.5) yield* herd(ctx, out, W, 'zebra', x + 20, d + 6, 3, 18, 8, r); }
    else if (t === 'gazelle') yield* herd(ctx, out, W, 'gazelle', x, d * 0.8 + 8, 6 + Math.floor(r() * 7), 26, 10, r, { graze: 0.4 });
    else if (t === 'cattle') {
      yield* herd(ctx, out, W, 'cattle', x, d, 5 + Math.floor(r() * 6), 22, 9, r, { graze: 0.5 });
      const px = x + 26, py = W.H(ctx.x0 + px, d - 4); person(magOut(out, px, py, -(d - 4), BIG.person, FL), px, py, d - 4, -1, 0, r);
    } else if (t === 'people') {
      for (let k = 0; k < 3; k++) { const px = x + k * 3.2 + r(), pd = d + (r() - 0.5) * 3, py = W.H(ctx.x0 + px, pd); person(magOut(out, px, py, -pd, BIG.person, FL), px, py, pd, 1, (r() - 0.5) * 0.4, r, { noStaff: k === 1 }); }
    } else if (t === 'giraffe') {
      const n = 2 + Math.floor(r() * 3);
      // (giraffes stand among acacias: the place brings its own two)
      for (let k = 0; k < 2; k++) { const ax = x + (k ? 13 : -12) + 4 * r(), ad = d + 7 + 6 * r(), H = 11 + 3 * r(); yield* acacia(ctx, out, ax, W.H(ctx.x0 + ax, ad), ad, H, H * (1.3 + 0.3 * r()), makeRng(p.seed + k + 1)); }
      for (let k = 0; k < n; k++) {
        const gx = x + (k - (n - 1) / 2) * 7.5 + 3 * r(), gd = d - 2 + (r() - 0.5) * 9, y = W.H(ctx.x0 + gx, gd), young = k > 1 && r() < 0.5;
        giraffe(magOut(out, gx, y, -gd, BIG.giraffe * (young ? 0.62 : 1), FL), gx, y, gd, r() < 0.5 ? 1 : -1, (r() - 0.5) * 0.4, r, neckK, r() < 0.35);
      }
    } else if (t === 'eles' || t === 'drink') {
      const n = 3 + Math.floor(r() * 4), way = r() < 0.5 ? 1 : -1;
      for (let k = 0; k < n; k++) {
        const ex = x + (k - (n - 1) / 2) * 7.5 + 3 * r(), ed = Math.max(34, d + (t === 'drink' ? -4 * r() : (r() - 0.5) * 14)), y = W.H(ctx.x0 + ex, ed), calf = k > 1 && r() < 0.35;
        elephant(magOut(out, ex, y, -ed, BIG.elephant * (calf ? 0.5 : 0.85 + 0.2 * r()), FL), ex, y, ed, r() < 0.8 ? way : -way, t === 'drink' ? 0.5 + 0.4 * r() : (r() - 0.5) * 0.5, r, { calf, up: r() < 0.12 });
      }
    } else if (t === 'baobab') {
      yield* baobab(ctx, out, x, y0, d, 15 + 7 * r(), r);
      if (r() < 0.6) yield* herd(ctx, out, W, r() < 0.5 ? 'gazelle' : 'zebra', x + 22, d - 6, 3, 10, 5, r);
    } else if (t === 'mounds') {
      const n = 2 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) { const mx = x + (r() - 0.5) * 16, md = d + (r() - 0.5) * 12, my = W.H(ctx.x0 + mx, md); yield* mound(magOut(out, mx, my, -md, BIG.mound), mx, my, md, 2 + 1.6 * r(), r, gChorus(5102, p.x + k, d)); }
    } else if (t === 'truck') {
      const dir = r() < 0.5 ? 1 : -1;
      yield* truck(magOut(out, x, y0, -d, BIG.truck), x, y0 + 0.1, d, dir, r, sOf(out, d, 0.6), night);
      if (!night && p.kind === K.VILLAGE) dust(out, x, y0, d, dir, r, Math.max(4, Math.round(9 * Math.sqrt(Math.min(1, out.density)))));
    } else if (t === 'storks') {
      const n = 4 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) { const sx = x + (r() - 0.5) * 34, sd = d + (r() - 0.5) * (p.kind === K.RIVER ? 3 : 16), y = W.H(ctx.x0 + sx, sd); wader(magOut(out, sx, y, -sd, BIG.stork, FL), sx, y, sd, r() < 0.5 ? 1 : -1, r); }
      if (p.kind === K.BURN) kites(ctx, out, W, p.x, d, r, 2 + Math.floor(r() * 2));
    } else if (t === 'hippos') {
      const n = 3 + Math.floor(r() * 5), wy = W.H(p.x, d);
      for (let k = 0; k < n; k++) { const hx = x + (r() - 0.5) * 24, hd = d + (r() - 0.5) * 10; hippo(magOut(out, hx, wy, -hd, BIG.hippo * (0.8 + 0.3 * r()), FL), hx, wy, hd, r() < 0.5 ? 1 : -1, r, k === 0); }
    } else if (t === 'crossing') {
      // wildebeest crossing the river: a file in the water, shoulders out, more waiting on the far
      // bank and climbing out on this one
      const s = segAt(W, p.x), hw = s.river.w, n = 10 + Math.floor(r() * 8);
      for (let k = 0; k < n; k++) {
        const q = (k + r()) / n, dd = d + hw + 16 - q * (2 * hw + 30), gx = x + (q - 0.5) * 60 + (r() - 0.5) * 6, wet = Math.abs(dd - d) < hw - 1;
        const wade = wet ? 0.78 + 0.2 * r() : 0, y = W.H(ctx.x0 + gx, dd) - wade * BIG.gnu;
        beast(magOut(out, gx, y, -dd, BIG.gnu, FL), gx, y, dd, 0.8 + 0.3 * r(), -0.7, 'gnu', r, { wade });
        if (out.due()) yield;
      }
      yield* herd(ctx, out, W, 'gnu', x + 6, d + hw + 22, 6, 16, 5, r, { graze: 0.1 });
    } else if (t === 'smoke') {
      // a tree the fire brought down, still smouldering, beside one it left standing; kites over it
      const ld = d + 30, ly = W.H(p.x + 5, ld);
      yield* acacia(ctx, out, x - 6, W.H(p.x - 6, d + 36), d + 36, 9, 13, r, { burnt: true });
      burntLog(out, x + 5, ly, ld, 9 + 3 * r(), r, true, night);
      smoke(out, x + 6, ly + 0.5, ld + 1, 15, r, 9, 0.55);
      if (night) fire(out, x + 4, ly, ld - 0.5, 0.9, r, true);
      kites(ctx, out, W, p.x, d, r, 2);
    } else if (t === 'vultures') {
      for (let k = 0; k < 3; k++) { const fc = flightCell(p.x + (k - 1) * 48), fd = d + 20 * (k - 1) * (r() - 0.3); if (fd >= ctx.zNear && fd < 118) vulture(out, fc.wx - ctx.x0 + (r() - 0.5) * 8, W.H(fc.wx, fd) + 20 + 22 * r(), fd, fc.dir, BIG.vulture); }
    }
    if (out.due()) yield;
  }
}
const OC = 180;
const OUTK = [0.75, 0.3, 0.2, 0.45, 0.5, 0, 0.3];
function* outParties(ctx, out, W) {
  for (const { i } of cellsAround(ctx, OC, 40)) {
    const r = makeRng(hashInts(W.ws, 5601, i)), u = r(), v = r(), a = r(), ty = r(), wx = (i + 0.15 + 0.7 * u) * OC, d = 118 + 165 * v;
    const kind = kindAt(W, wx, d);
    if (a > OUTK[kind] || d >= ctx.zFar) continue;
    paint(W, wx, d, null);
    if (PA.t !== SF.GRASS && PA.t !== SF.CHAR) continue;
    const x = wx - ctx.x0, type = kind === K.BURN ? (ty < 0.6 ? 'gazelle' : 'zebra') : ty < 0.34 ? 'zebra' : ty < 0.62 ? 'gnu' : ty < 0.88 ? 'gazelle' : 'giraffe';
    if (type === 'giraffe') {
      const n = 2 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) { const gx = x + (k - (n - 1) / 2) * 9 + 3 * r(), gd = d + (r() - 0.5) * 12, y = W.H(ctx.x0 + gx, gd); giraffe(magOut(out, gx, y, -gd, BIG.giraffe, FL), gx, y, gd, r() < 0.5 ? 1 : -1, (r() - 0.5) * 0.4, r, 1 + 3.2 * (dials(ctx).logic || 0), r() < 0.3); if (out.due()) yield; }
    } else yield* herd(ctx, out, W, type, x, d, 3 + Math.floor(r() * 5), 22, 9, r, { graze: 0.6 });
  }
}
// The pan's own life: elephants and zebra at the near edge, flamingos in the far shallows, storks,
// a hippo or two, reeds along the far rim.
function* panLife(ctx, out, W) {
  for (const k of [Math.floor(ctx.x0 / SEG) - 1, Math.floor(ctx.x0 / SEG), Math.floor(ctx.x0 / SEG) + 1]) {
    const s = seg(W, k), p = s.pan;
    if (!p || p.x + p.rx * 2 < ctx.x0 || p.x - p.rx * 2 > ctx.x0 + ctx.length) continue;
    const r = makeRng(s.seed ^ 501), x = p.x - ctx.x0, wy = W.H(p.x, p.d);
    const edge = (u, k2) => p.d + k2 * p.rd * Math.sqrt(Math.max(0, 1 - u * u));
    const ne = 3 + Math.floor(r() * 3);
    for (let i = 0; i < ne; i++) {
      const u = -0.75 + 0.2 * i + 0.08 * r(), ex = x + u * p.rx, ed = edge(u, -1) - 2 - 3 * r(), y = W.H(ctx.x0 + ex, ed), calf = i > 1 && r() < 0.4;
      elephant(magOut(out, ex, y, -ed, BIG.elephant * (calf ? 0.5 : 0.9 + 0.15 * r()), FL), ex, y, ed, r() < 0.5 ? 1 : -1, 0.6 + 0.5 * r(), r, { calf });
    }
    const nz = 4 + Math.floor(r() * 5);
    for (let i = 0; i < nz; i++) {
      const u = 0.15 + 0.11 * i + 0.05 * r(), zx = x + u * p.rx, zd = edge(Math.min(u, 0.98), -1) - 1.5 - 2 * r(), y = W.H(ctx.x0 + zx, zd);
      beast(magOut(out, zx, y, -zd, BIG.zebra, FL), zx, y, zd, r() < 0.5 ? 1 : -1, 0.3 * r(), 'zebra', r, { graze: r() < 0.7 });
    }
    const nfl = 22 + Math.floor(r() * 22);
    for (let i = 0; i < nfl; i++) {
      const u = -0.7 + 1.4 * ((i + r()) / nfl), fx = x + u * p.rx, fd = edge(u, 0.55 + 0.3 * r()), fr = makeRng(hashInts(s.seed, 61, i));
      wader(magOut(out, fx, wy - 0.3, -fd, BIG.flamingo, chorus(i & 7)), fx, wy - 0.3, fd, r() < 0.6 ? 1 : -1, fr, true);
      if (out.due()) yield;
    }
    for (let i = 0; i < 4; i++) { const u = -0.2 + 0.9 * r(), sx = x + u * p.rx, sd = edge(u, -0.8 + 0.2 * r()); wader(magOut(out, sx, wy - 0.2, -sd, BIG.stork, FL), sx, wy - 0.2, sd, r() < 0.5 ? 1 : -1, r); }
    if (r() < 0.7) for (let i = 0; i < 3; i++) { const hx = x + (r() - 0.5) * p.rx * 0.8, hd = p.d + (r() - 0.5) * p.rd * 0.5; hippo(magOut(out, hx, wy, -hd, BIG.hippo, FL), hx, wy, hd, r() < 0.5 ? 1 : -1, r, i === 0); }
    // storks on the wing over the water (a short skein, FLIGHT.STEADY)
    const fc = flightCell(p.x + 60);
    for (let i = 0; i < 4; i++) { const fd = Math.min(112, p.d - 10 + 6 * i); flier(out, fc.wx - ctx.x0 - fc.dir * i * 4.5, wy + 16 + 1.5 * i, fd, fc.dir, 2.6, C.white, [0.12, 0.12, 0.13], FLIGHT.STEADY); }
    if (out.due()) yield;
  }
}
// Flocks of small birds low over the grass (queleas): a ball of them in one flight cell.
const BC = 420;
function* flocks(ctx, out, W) {
  for (const { i } of cellsAround(ctx, BC, 30)) {
    const r = makeRng(hashInts(W.ws, 5401, i));
    if (r() > 0.42) continue;
    const fc = flightCell((i + 0.2 + 0.6 * r()) * BC), d = 40 + 60 * r(), n = 10 + Math.floor(r() * 14);
    if (d < ctx.zNear || d >= ctx.zFar) continue;
    const y0 = W.H(fc.wx, d) + 5 + 9 * r();
    for (let k = 0; k < n; k++) flier(out, fc.wx - ctx.x0 + (r() - 0.5) * 18, y0 + (r() - 0.5) * 5, d + (r() - 0.5) * 12, fc.dir, 1.5, [0.2, 0.16, 0.13], [0.3, 0.24, 0.18], FLIGHT.BURST);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Trees: candidates in cells of world x, kept by how wooded the country is where they fall
// ---------------------------------------------------------------------------------------------
const TC = 50, TM = 44;
const DENS = [0.09, 0.62, 0.07, 0.06, 0.1, 0.05, 0.2];
function treesIn(W, i) {
  return cache(W.trees, i, () => {
    const r = makeRng(hashInts(W.ws, 6101, i)), list = [];
    cand: for (let k = 0; k < TM; k++) {
      const u = r(), v = r(), acc = r(), ty = r(), sz = r(), seed = Math.floor(r() * U32) >>> 0;
      const wx = (i + u) * TC, d = 34 + 1466 * Math.pow(v, 1.7);
      const kind = kindAt(W, wx, d), s = segAt(W, wx);
      let dens = DENS[kind] * (kind === K.WOOD ? 0.25 + 1.3 * noise2(wx / 170, d / 170, W.ws + 21) : 1), type = 'acacia';
      const rs = featSeg(W, s, wx, K.RIVER);
      if (rs) {
        const dr = riverD(rs, wx), q = d - dr, hw = rs.river.w;
        if (Math.abs(q) < hw + 4) continue;
        if (q > 0 && q < hw + 46) { dens = 0.95; type = ty < 0.72 ? 'fig' : 'palm'; }
        else if (q < 0 && q > -(hw + 26)) { dens = 0.06; type = 'palm'; }
        else if (q > 0 && q < 170) dens = Math.max(dens, 0.3);
      }
      const p = s.pan;
      if (p) {
        const ux = (wx - p.x) / p.rx, ud = (d - p.d) / p.rd, q = ux * ux + ud * ud;
        if (q < 1.5) continue;
        if (q < 6) { if (ud > 0.4) { dens = 0.55; type = ty < 0.35 ? 'palm' : ty < 0.55 ? 'fig' : 'acacia'; } else dens = 0.02; }
      }
      const vs = featSeg(W, s, wx, K.VILLAGE);
      if (vs) {
        if (Math.abs(d - roadD(vs, wx)) < 7) continue;
        for (const b of vs.bomas) if (Math.hypot(wx - b.x, d - b.d) < b.r + 7) continue cand;
      }
      if (acc > dens || placeBusy(W, wx, d)) continue;
      paint(W, wx, d, null);
      if (PA.t === SF.MAIZE) continue;
      let scorch = false;
      if (type === 'acacia') {
        if (PA.t !== SF.CHAR && (PA.kind === K.BURN || s.kind === K.BURN || s.pk === K.BURN || s.nk === K.BURN)) {
          // a living tree with burnt ground beside it has a black trunk and a browned underside
          scorch = PA.kind === K.BURN && !(d > 300);
          for (const o of [-22, 22]) if (!scorch) { paint(W, wx + o, d, null); scorch = PA.t === SF.CHAR; }
          paint(W, wx, d, null);
        }
        if (PA.t === SF.CHAR) type = ty < 0.75 ? 'burnt' : 'skip';
        else if (ty > (kind === K.WOOD ? 0.82 : 0.6)) type = 'bush';
        else if (kind === K.KOPJE && ty < 0.2) type = 'euphorbia';
      }
      if (type === 'skip') continue;
      const H = type === 'fig' ? 12 + 7 * sz : type === 'palm' ? 10 + 6 * sz : type === 'bush' ? 1.6 + 1.8 * sz : type === 'euphorbia' ? 5 + 3 * sz : 8.5 + 5 * sz;
      list.push({ wx, d, type, H, Wd: H * (1.25 + 0.5 * ((seed >>> 8) & 255) / 255), seed, scorch });
    }
    return list;
  });
}
function* trees(ctx, out, W, dLo, dHi, far) {
  for (const { i } of cellsAround(ctx, TC, 14)) {
    for (const t of treesIn(W, i)) {
      if (t.d < dLo || t.d >= dHi) continue;
      const x = t.wx - ctx.x0;
      if (x < -12 || x > ctx.length + 12) continue;
      const y0 = W.H(t.wx, t.d);
      if (far) {
        if (x < 0 || x >= ctx.length) continue;
        if (t.type === 'acacia' || t.type === 'burnt') acaciaFar(out, x, y0, t.d, t.H, t.Wd, gPair(0, 301, t.wx, t.d), t.type === 'burnt');
        else if (t.type === 'bush') { const k = 0.75; out(x, y0 + t.H * 0.4, -t.d, t.H, t.H * 0.45, t.H * 0.7, C.bush[0] * k, C.bush[1] * k, C.bush[2] * k, 1, 0, 0, 0, 1, KIND.HEDGE, gPair(1, 307, t.wx, t.d)); }
        else {
          const mv = gPair(1, 304, t.wx, t.d), c = t.type === 'palm' ? C.palm : C.fig, w = t.type === 'palm' ? t.H * 0.22 : t.H * 0.42, rt = limb(0.2, t.d);
          out(x, y0 + t.H * 0.3, -t.d, rt, t.H * 0.3, rt, 0.2, 0.17, 0.13, 1, 0, 0, 0, 1, KIND.TREE, mv);
          out(x, y0 + t.H * 0.68, -t.d, w, t.H * 0.3, w, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 1, 0, 0, 0, 1, KIND.TREE, mv);
          out(x - w * 0.25, y0 + t.H * 0.8, -(t.d - 0.5), w * 0.6, t.H * 0.14, w * 0.5, c[0] * 1.25, c[1] * 1.25, c[2] * 1.2, 1, 0, 0, 0, 1, KIND.TREE, mv);
        }
      } else {
        const r = makeRng(t.seed);
        if (t.type === 'acacia') yield* acacia(ctx, out, x, y0, t.d, t.H, t.Wd, r, t.scorch ? { scorch: true } : undefined);
        else if (t.type === 'burnt') yield* acacia(ctx, out, x, y0, t.d, t.H * 0.85, t.Wd * 0.8, r, { burnt: true, leaves: (t.seed & 3) === 0 });
        else if (t.type === 'fig') yield* fig(ctx, out, x, y0, t.d, t.H, r, t.wx);
        else if (t.type === 'palm') palm(out, x, y0, t.d, t.H, r, t.wx);
        else if (t.type === 'euphorbia') euphorbia(out, x, y0, t.d, t.H, r, t.wx);
        else shrub(out, x, y0, t.d, t.H * 1.5, t.H, r, gPair(1, 307, t.wx, t.d));
      }
      if (out.due()) yield;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The mid band's own: herds as files of dots, the burn's fire line and smoke, trees as dots far out
// ---------------------------------------------------------------------------------------------
const FHC = 520;
function* farHerds(ctx, out, W) {
  for (const { i } of cellsAround(ctx, FHC, 0)) {
    const r = makeRng(hashInts(W.ws, 6301, i)), wx0 = (i + r()) * FHC, k = segAt(W, wx0).kind;
    if (r() > (k === K.PLAIN ? 0.75 : k === K.WATER ? 0.6 : k === K.WOOD || k === K.KOPJE ? 0.25 : 0.1)) continue;
    const d0 = 320 + 700 * r() * r(), n = 30 + Math.floor(r() * 70), slope = (r() - 0.5) * 0.5, zeb = r() < 0.3;
    for (let j = 0; j < n; j++) {
      const t = j / n, wx = wx0 + (t - 0.5) * 320 + (r() - 0.5) * 10, d = d0 + (t - 0.5) * 320 * slope + (r() - 0.5) * (8 + 30 * r()), x = wx - ctx.x0;
      const s = (1.5 + 0.5 * r()) * Math.max(1, d / 520), c = zeb && (j & 1) ? [0.6, 0.59, 0.56] : mul3(C.gnu, 0.8 + 0.4 * r());
      if (x < 0 || x >= ctx.length || d < ctx.zNear) continue;
      const y = W.H(wx, d);
      const hd = (j * 7 + i) % 5 < 4 ? 1 : -1, low = (j * 3 + i) % 3 === 0;
      out(x, y + s * 0.7, -d, s * 0.62, s * 0.26, s * 0.4, c[0] * 1.15, c[1] * 1.15, c[2] * 1.15, 1, 0, 0, 0, 1, KIND.OTHER, FL);
      for (const o of [-0.38, 0.4]) out(x + o * s, y + s * 0.22, -d, s * 0.1, s * 0.26, s * 0.1, c[0] * 0.55, c[1] * 0.55, c[2] * 0.55, 1, 0, 0, 0, 1, KIND.OTHER, FL);
      out(x + hd * s * 0.78, y + s * (low ? 0.3 : 0.86), -d, s * 0.26, s * 0.15, s * 0.2, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 1, 0, 0, 0, 1, KIND.OTHER, FL);
    }
    if (out.due()) yield;
  }
}
function* burnFire(ctx, out, W, night) {
  const hr = hourOf(ctx), lit = night || hr >= 17 || hr < 7.2;
  for (const k of [Math.floor(ctx.x0 / SEG) - 1, Math.floor(ctx.x0 / SEG), Math.floor(ctx.x0 / SEG) + 1, Math.floor(ctx.x0 / SEG) + 2]) {
    const s = seg(W, k), f = s.fire;
    if (!f || s.hi < ctx.x0 || s.lo > ctx.x0 + ctx.length) continue;
    const r = makeRng(s.seed ^ 733), step = 7, a = Math.ceil((s.lo + 80) / step), b = Math.floor((s.hi - 80) / step);
    for (let j = a; j <= b; j++) {
      const wx = j * step, x = wx - ctx.x0, u = r(), v = r();
      if (x < 0 || x >= ctx.length) continue;
      const d = f.d + 90 * Math.sin(wx / 210 + f.p) + 40 * Math.sin(wx / 67 + 2 * f.p), y = W.H(wx, d);
      if (noise1(wx / 120, s.seed) < 0.36) continue;                      // the line is broken
      // (the black it leaves: a dark lip under the flame, so the line reads against gold by day)
      out(x, y + 0.5, -(d - 3), 4.5, 0.5, 2, C.char0[0], C.char0[1], C.char0[2], 1, 0, 0, 0, 1, KIND.OTHER);
      if (lit) {
        // low flame: a run of small tongues, each on its own turn of the beat, taller by night
        const h = (night ? 3.4 : 2.4) * (0.6 + 1.3 * u * u) * Math.max(1, d / 620);
        for (let q = 0; q < 2; q++) { const hh = h * (q ? 0.6 + 0.5 * v : 1), ox = (q ? 3.4 : 0) + (v - 0.5) * 2; out(x + ox, y + 0.6 + hh * 0.5, -d, 1.9, hh * 0.5, 1, FIRE[0], FIRE[1] * (0.55 + 0.55 * (q ? u : v)), FIRE[2] * (0.5 + 0.9 * v), 0.95, 0, 0, 0, 1, KIND.LIGHT, chorus((j * 2 + q) & 7)); }
        out(x, y + 0.5, -(d - 1), 4, 0.5, 1, 1, 0.3, 0.1, night ? 0.8 : 0.5, 0, 0, 0, 1, KIND.LIGHT);
        if (night && (j & 3) === 0) out(x, y + 9, -d, 18, 8, 2, FIRE[0], 0.4, 0.16, 0.13, 0, 0, 0, 1, KIND.LIGHT);
      } else if (u > 0.45) out(x, y + 0.9, -d, 2.2, 0.7, 1, 0.78, 0.36, 0.12, 0.85, 0, 0, 0, 1, KIND.OTHER, chorus(j & 7));
      if ((j % 5) === 0) smoke(out, x, y + 2, d + 4, 30 + 26 * u, r, 8, 1);
    }
    if (out.due()) yield;
  }
}
// Trees beyond the cells' reach: dark dots, thicker where the country is wooded.
function* dotTrees(ctx, out, W, n) {
  const rng = ctx.rng;
  for (let k = 0; k < n; k++) {
    const d = 1450 + (ctx.zFar - 1450) * Math.pow(rng(), 1.5), x = rng() * ctx.length, wx = ctx.x0 + x, a = rng(), u = rng();
    const kind = kindAt(W, wx, d);
    if (a > DENS[kind] * 2.2 + 0.1) continue;
    const s = 0.0034 * d * (0.7 + 0.6 * u), y = W.H(wx, d), k2 = 0.7 + 0.4 * u;
    out(x, y + s * 0.9, -d, s * 1.5, s * 0.45, s, C.acDark[0] * k2, C.acDark[1] * k2, C.acDark[2] * k2, 1, 0, 0, 0, 1, KIND.TREE, gPair(0, 308, Math.floor(wx / 60), Math.floor(d / 60)));
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// The far band: the escarpment and the lone volcano, each a wall of strokes on a world grid
// ---------------------------------------------------------------------------------------------
function scarpAt(W, wx) {
  const env = smooth(0.34, 0.56, noise1(wx / 15000, W.ws + 71));
  if (env <= 0) return null;
  const D = 7000 + 2000 * noise1(wx / 9000, W.ws + 72);
  const E = env * (430 + 340 * noise1(wx / 2600, W.ws + 73)) * (0.84 + 0.16 * noise1(wx / 430, W.ws + 74));
  return { D, E };
}
// The wall: a wooded foot slope, then a cliff in upright strokes (sharp across, long down), warm
// where a buttress catches the sun and blue-dark in the ravines between, under a pale rim. The
// ravines notch the rim. Without the light and shade it was a grey band, not a wall.
function* escarpment(ctx, out, W, share) {
  const s = Math.max(14, Math.sqrt((ctx.length * 560 * 1.6) / Math.max(200, share)));
  const a = Math.ceil(ctx.x0 / s), b = Math.floor((ctx.x0 + ctx.length - 1e-6) / s);
  for (let j = a; j <= b; j++) {
    const wx = j * s, sc = scarpAt(W, wx);
    if (!sc || sc.E < 12) continue;
    const but = noise1(wx / 230, W.ws + 75), fine = noise1(wx / 60, W.ws + 76), lit = smooth(0.3, 0.68, 0.6 * but + 0.4 * fine);
    const E = sc.E * (1 - 0.16 * smooth(0.4, 0.1, but)), x = wx - ctx.x0, y0 = W.base(wx, sc.D);
    const foot = 0.3 + 0.14 * fine, syc = Math.max(3, E * 0.022);
    const nt = Math.max(1, Math.round((E * foot) / (s * 0.8))), sy = ((E * foot) / nt) * 0.72;
    for (let i = 0; i < nt; i++) {
      const t = ((i + 0.5) / nt) * foot, h = hashInts(j, i) / U32;
      const c = h < 0.3 ? mul3(C.acDark, 1.2) : mul3(mix3(C.farGrass, C.talus, 0.4 + 0.6 * (t / foot)), 0.78 + 0.2 * lit + 0.12 * h);
      out(x, y0 + E * t, -(sc.D + 1.8 * E * t), s * 0.76, sy, s * 0.4, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.ROCK);
    }
    const ch = E * (1 - foot) - syc * 2, nc = Math.max(1, Math.round(ch / (s * 2.4))), cy = (ch / nc) * 0.5;
    for (let i = 0; i < nc; i++) {
      // (each stroke hangs from its place by its whole visible half-length, so none stands over the rim)
      const yc = E * foot + ch * ((i + 0.5) / nc), k = (0.8 + 0.3 * ((i + 0.5) / nc)) * (0.96 + 0.08 * hashInts(j, i, 3) / U32);
      const c = mul3(mix3(C.scarpShade, C.scarpSun, lit), k);
      out(x, y0 + yc - cy * 0.5, -(sc.D + 1.8 * E * foot + 0.35 * (yc - E * foot)), s * 0.7, cy * 0.9, s * 0.4, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.ROCK);
    }
    const rim = mul3(C.scarpLit, 0.72 + 0.28 * lit);
    out(x, y0 + E - syc * 2, -(sc.D + 1.8 * E * foot + 0.35 * ch), s * 0.8, syc, s * 0.4, rim[0], rim[1], rim[2], 1, 0, 0, 0, 1, KIND.ROCK);
    if (out.due()) yield;
  }
}
const VC = 34000;
function volcanoIn(W, i) {
  return cache(W.misc, 'v' + i, () => {
    const r = makeRng(hashInts(W.ws, 7101, i));
    if (r() > 0.62) return null;
    return { x: (i + 0.25 + 0.5 * r()) * VC, D: 12400 + 600 * r(), R: 6500 + 2500 * r(), H: 1050 + 500 * r(), flat: 0.1 + 0.08 * r(), seed: hashInts(W.ws, 7102, i) };
  });
}
function volcanoY(v, wx) {
  const u = Math.abs(wx - v.x) / v.R;
  if (u >= 1) return 0;
  const t = 1 - smooth(v.flat, 1, u);
  return v.H * Math.pow(t, 1.25) * (0.97 + 0.05 * noise1(wx / 900, v.seed)) - (u < v.flat ? v.H * 0.03 * (1 - u / v.flat) * noise1(wx / 300, v.seed + 1) : 0);
}
function* volcano(ctx, out, W, share) {
  for (const { i } of cellsAround(ctx, VC, 10000)) {
    const v = volcanoIn(W, i);
    if (!v) continue;
    const s = Math.max(36, Math.sqrt((2 * v.R * v.H * 0.5 * 1.3) / Math.max(200, share)));
    const a = Math.ceil(Math.max(ctx.x0, v.x - v.R) / s), b = Math.floor(Math.min(ctx.x0 + ctx.length - 1e-6, v.x + v.R) / s);
    for (let j = a; j <= b; j++) {
      const wx = j * s, P = volcanoY(v, wx);
      if (P < 8) continue;
      const x = wx - ctx.x0, y0 = W.base(wx, v.D), nr = Math.max(1, Math.round(P / (s * 0.8))), sy = (P / nr) * 0.72, top = P - sy * 1.9;
      const gul = 0.82 + 0.36 * noise1(wx / 420, v.seed + 2) * noise1(wx / 130, v.seed + 3), side = wx < v.x ? 1.08 : 0.9;
      const snowY = v.H * (0.8 + 0.07 * noise1(wx / 500, v.seed + 4));
      for (let k = 0; k < nr; k++) {
        const y = top * ((k + 0.5) / nr) + sy * 0.5, c = y > snowY ? mul3(C.snow, 0.9 + 0.1 * gul) : mul3(C.volcano, gul * side * (0.85 + 0.25 * (y / v.H)));
        out(x, y0 + y, -v.D, s * 0.76, sy, s * 0.4, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.ROCK);
      }
      if (out.due()) yield;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Dreamlike pieces
// ---------------------------------------------------------------------------------------------
function* giantBaobabs(ctx, out, W, amount) {
  for (const { i, wx0 } of cellsAround(ctx, 2600, 120)) {
    const r = makeRng(hashInts(W.ws, 7201, i));
    if (r() > amount) continue;
    const wx = wx0 + r() * 2600, d = 420 + 800 * r(), H = 90 + 70 * r();
    yield* baobab(ctx, out, wx - ctx.x0, W.H(wx, d), d, H, r, { kind: KIND.SURREAL, move: MOVE.SOLID, n: 700 });
  }
}
function* floatingKopjes(ctx, out, W, amount, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 640, 80)) {
    const r = makeRng(hashInts(W.ws, 7301, i));
    if (r() > amount * 1.2) continue;
    const near = r() < 0.5, d = near ? 80 + 170 * r() : 340 + 700 * r(), wx = wx0 + r() * 640, R = near ? 8 + 6 * r() : 22 + 22 * r(), seed = Math.floor(r() * U32) >>> 0;
    if (d < dLo || d >= dHi) continue;
    const kp = cache(W.misc, 'fk' + i, () => makeKopje({ wx, d, R, seed, near }));
    yield* kopje(ctx, out, W, kp, { lift: R * (2.2 + 2 * r()), kind: KIND.SURREAL, move: MOVE.SOLID });
  }
}

// ---------------------------------------------------------------------------------------------
// The trackside: a telegraph line on the beat, the ballast, the grass
// ---------------------------------------------------------------------------------------------
const POLE_D = 8.6, POLE_H = 7.2, SAG = 1.5;
function* poleLine(ctx, out, W) {
  const B = ctx.beatMetres || 56, k0 = Math.floor(ctx.x0 / B) - 1, k1 = Math.floor((ctx.x0 + ctx.length) / B);
  const lean = (k) => (hashInts(W.ws, 811, k) / U32 - 0.5) * 0.32, wire = [0.2, 0.19, 0.18];
  for (let k = k0; k <= k1; k++) {
    const wx = k * B, x = wx - ctx.x0, y = W.H(wx, POLE_D), l = lean(k);
    if (x >= 0 && x < ctx.length) {
      strut(out, x, y - 0.2, -POLE_D, x + l, y + POLE_H, -POLE_D, 0.085, C.pole, 4, 1, KIND.MAST);
      strut(out, x + l * 0.92, y + POLE_H - 0.5, -(POLE_D - 0.85), x + l * 0.92, y + POLE_H - 0.5, -(POLE_D + 0.85), 0.05, C.pole, 2, 1, KIND.MAST);
      for (const o of [-0.7, 0.7]) out(x + l * 0.92, y + POLE_H - 0.36, -(POLE_D + o), 0.05, 0.07, 0.05, 0.62, 0.66, 0.62, 1, 0, 0, 0, 1, KIND.MAST);
    }
    const y2 = W.H(wx + B, POLE_D), l2 = lean(k + 1), n = Math.max(8, Math.round(B / 3.5));
    for (const o of [-0.7, 0.7]) {
      for (let j = 0; j < n; j++) {
        const ta = j / n, tb = (j + 1) / n, sag = (t) => SAG * 4 * t * (1 - t);
        const ax = x + l * 0.92 + (B + (l2 - l) * 0.92) * ta, bx = x + l * 0.92 + (B + (l2 - l) * 0.92) * tb;
        strut(out, ax, lerp(y, y2, ta) + POLE_H - 0.3 - sag(ta), -(POLE_D + o), bx, lerp(y, y2, tb) + POLE_H - 0.3 - sag(tb), -(POLE_D + o), 0.0065, wire, 1, 1, KIND.WIRE);
      }
    }
    if (out.due()) yield;
  }
}
const groundColor = (W) => (wx, d, r) => paint(W, wx, d, r);

function* trackside(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { zMargin: 1, detailK: 1.2 });
  const N = ctx.count;
  out.limit = N * 0.4;
  yield* poleLine(ctx, out, W);
  // a bush or a small termite mound close by now and then
  for (const { i } of cellsAround(ctx, 37, 4)) {
    const r = makeRng(hashInts(W.ws, 821, i));
    if (r() > 0.4) continue;
    const wx = (i + r()) * 37, d = 13 + 14 * r(), x = wx - ctx.x0;
    paint(W, wx, d, null);
    if (PA.t !== SF.GRASS) continue;
    if (r() < 0.75) shrub(out, x, W.H(wx, d), d, 1.6 + 1.6 * r(), 0.9 + r(), r, gPair(1, 822, wx, d), PA.kind === K.BURN ? C.thorn : C.bush);
    else yield* mound(out, x, W.H(wx, d), d, 1.2 + 1.2 * r(), r, gChorus(823, wx, d));
  }
  yield* burnThings(ctx, out, W, 9, ctx.zFar, lightsOn(ctx));
  yield* grass(ctx, out, W, 6.5, ctx.zFar + 1, N * 0.24);
  out.limit = Infinity;
  const rest = out.left();
  yield* fillGround(ctx, out, { n: Math.round(rest * 0.05), dNear: 2.5, dFar: 4.4, power: 0, cover: 3.5, slope: false, color: (wx, d, r) => (d < 3.5 ? jitter(C.ballast, r, 0.25) : jitter(mix3(C.ballast, C.earth, 0.5), r, 0.2)) });
  yield* fillGround(ctx, out, { n: Math.round(rest * 0.08), dNear: 4.4, dFar: 6.6, power: 0, cover: 4, slope: false, flat: 0.4, color: (wx, d, r) => jitter(mix3(C.earth, C.gold, noise2(wx / 3, d, W.ws + 6)), r, 0.14) });
  yield* fillGround(ctx, out, { dNear: 6.4, dFar: ctx.zFar + 1, power: 1.3, cover: 4.5, maxR: 0.06, color: groundColor(W) });
}

function* near(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { detailK: 1.15 });
  const N = ctx.count, dz = dials(ctx), night = lightsOn(ctx), lo = ctx.zNear, hi = ctx.zFar;
  // the living things first: few splats each, and nothing after them may crowd them out
  out.limit = N * 0.36;
  if ((dz.topology || 0) > 0) yield* floatingKopjes(ctx, out, W, dz.topology, lo, hi);
  yield* places(ctx, out, W);
  yield* outParties(ctx, out, W);
  yield* panLife(ctx, out, W);
  for (const k of [Math.floor(ctx.x0 / SEG) - 1, Math.floor(ctx.x0 / SEG), Math.floor(ctx.x0 / SEG) + 1]) {
    for (const b of seg(W, k).bomas) if (b.x + b.r + 8 > ctx.x0 && b.x - b.r - 8 < ctx.x0 + ctx.length && b.d < hi) yield* boma(ctx, out, W, b, night);
  }
  yield* flocks(ctx, out, W);
  out.limit = Math.max(out.n, N * 0.2) + N * 0.24;
  yield* kopjes(ctx, out, W, lo, hi);
  out.limit = Math.max(out.n, N * 0.3) + N * 0.3;
  yield* trees(ctx, out, W, lo, hi, false);
  yield* burnThings(ctx, out, W, lo, hi, night);
  out.limit = Math.min(N * 0.86, out.n + N * 0.16);
  yield* grass(ctx, out, W, lo, 190, N * 0.16);
  yield* fillGround(ctx, out, { power: 1.4, cover: 3.2, maxR: 0.05, color: groundColor(W) });
}

function* mid(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { detailK: 1.5 });
  const N = ctx.count, dz = dials(ctx), lo = ctx.zNear, hi = ctx.zFar;
  out.limit = N * 0.3;
  if ((dz.scale || 0) > 0) yield* giantBaobabs(ctx, out, W, dz.scale);
  if ((dz.topology || 0) > 0) yield* floatingKopjes(ctx, out, W, dz.topology, lo, hi);
  yield* kopjes(ctx, out, W, lo, hi);
  yield* farHerds(ctx, out, W);
  yield* burnFire(ctx, out, W, lightsOn(ctx));
  out.limit = Math.max(out.n, N * 0.1) + N * 0.3;
  yield* trees(ctx, out, W, lo, 1500, true);
  out.limit = out.n + N * 0.1;
  yield* dotTrees(ctx, out, W, Math.round(N * 0.16));
  yield* fillGround(ctx, out, { power: 1.25, cover: 3, maxR: 0.03, slope: false, color: groundColor(W) });
}

function* far(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit);
  const N = ctx.count;
  out.limit = N * 0.62;
  yield* volcano(ctx, out, W, N * 0.22);
  yield* escarpment(ctx, out, W, N * 0.3);
  // woods as dark flecks on the plain below the wall
  const rng = ctx.rng;
  for (let k = 0; k < N * 0.08; k++) {
    const d = 3000 + 4500 * Math.pow(rng(), 1.3), x = rng() * ctx.length, wx = ctx.x0 + x, u = rng();
    if (noise2(wx / 1900, d / 1300, W.ws + 81) < 0.45 + 0.3 * u) continue;
    const s = 0.003 * d * (0.7 + 0.6 * u);
    out(x, W.base(wx, d) + s * 0.4, -d, s * 2.2, s * 0.4, s * 1.4, C.acDark[0] * 1.2, C.acDark[1] * 1.2, C.acDark[2] * 1.2, 1, 0, 0, 0, 1, KIND.TREE);
    if (out.due()) yield;
  }
  yield* fillGround(ctx, out, { power: 1.0, cover: 2.6, maxR: 0.03, slope: false, color: groundColor(W) });
}

export const savannahBiome = {
  name: 'savannah',
  palette: PAL,
  terrain: TERRAIN,
  hazeDist: 9500,
  shares: { trackside: 0.14, near: 0.42, mid: 0.28, far: 0.16 },
  // a country of low gold light: more dusk than most, and some night for the fires and the stars
  slots: { dawn: 0.16, day: 0.4, dusk: 0.34, night: 0.1 },
  // (every tree answers in turns through its own grove tag, the grass sways, animals brighten,
  // flamingos, mounds and huts are chorus groups: nothing is left to the plain beat but the lights)
  beatKinds: [],
  horizon: 0.08,
  sky: { stars: 1.3, deep: 0.8, milkyWay: 0.9, clear: 0.85 },
  generators: { trackside, near, mid, far },
  // where a show should stand here: this scenery's own ground (events.js)
  ground: (wx, d, terrain) => world({ terrain }).H(wx, d),
};

// ---------------------------------------------------------------------------------------------
// For scripts that look for things:
//   const { _debug } = await import('./src/window/biomes/savannah.js');
//   _debug.layout('7', 0, 20000)   -> { stretches: [{ kind, lo, hi }], things: [{ kind, x, d }] }
// `seed` is the numeric world seed or a string (hashed as the previews do). jump=<x> centres a thing.
// ---------------------------------------------------------------------------------------------
function layout(seed, x0, x1) {
  if (typeof seed === 'string') { let h = 2166136261 >>> 0; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } seed = h >>> 0; }
  const W = world({ terrain: makeTerrain(seed, TERRAIN), seed }), R = Math.round;
  const stretches = [], things = [];
  for (let k = Math.floor(x0 / SEG) - 1; k <= Math.floor(x1 / SEG) + 1; k++) {
    const s = seg(W, k);
    if (s.hi < x0 || s.lo >= x1) continue;
    stretches.push({ kind: KNAME[s.kind], lo: R(s.lo), hi: R(s.hi) });
    if (s.pan) things.push({ kind: 'pan', x: R(s.pan.x), d: R(s.pan.d) });
    if (s.river) things.push({ kind: 'river', x: R(s.mid), d: R(riverD(s, s.mid)) });
    if (s.fire) things.push({ kind: 'fire line', x: R(s.mid), d: R(s.fire.d) });
    for (const b of s.bomas) things.push({ kind: 'boma', x: R(b.x), d: R(b.d) });
  }
  for (let i = Math.floor(x0 / PC); i <= Math.floor(x1 / PC); i++) { const p = placeIn(W, i); if (p && p.x >= x0 && p.x < x1) things.push({ kind: p.type, x: R(p.x), d: R(p.d) }); }
  for (let i = Math.floor(x0 / KC); i <= Math.floor(x1 / KC); i++) for (const kp of kopjesIn(W, i)) if (kp.wx >= x0 && kp.wx < x1) things.push({ kind: kp.lion ? 'kopje+lion' : 'kopje', x: R(kp.wx), d: R(kp.d) });
  for (let i = Math.floor(x0 / VC) - 1; i <= Math.floor(x1 / VC) + 1; i++) { const v = volcanoIn(W, i); if (v) things.push({ kind: 'volcano', x: R(v.x), d: R(v.D) }); }
  things.sort((a, b) => a.x - b.x);
  return { stretches, things };
}
export const _debug = { world, layout, seg, segAt, kindAt, heightAt, paint, placeIn, kopjesIn, treesIn, scarpAt, volcanoIn, PC, SEG, K };
