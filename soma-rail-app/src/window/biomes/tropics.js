// "Tropics": a railway along a tropical shore and through its jungle.
//
// The line follows the coast. In some stretches the sea is on the window's side: a white coral-sand
// beach a few tens of metres out with leaning coconut palms, then the lagoon (turquoise over sand,
// dark over coral heads), the white line of surf on the reef a few hundred metres out, deep blue
// beyond to a clean horizon, palm-topped islets and a far volcanic island. In others the shore swings
// away behind the jungle and the window looks inland: rainforest in layers, clearings with stilt
// houses, banana and pineapple plantations, a brown river with a rope bridge, waterfalls from
// forested cliffs, green volcanic hills and a tall cone with a plume far off. Afternoon showers pass
// over some stretches.
//
// Structure (as karst.js and himalaya.js): one pure layout of WORLD x and distance, cached per world
// seed and read by every band, so nothing jumps at a chunk seam or band border:
//   - coastT(wx): 0 inland .. 1 coast, from slow world noise (a stretch of either runs 1.5 to 4 km,
//     so both pass in one song); the shore lies 40-100 m out on the
//     coast and recedes smoothly to 5 km inland, so the coast curves away like a bay between them;
//   - the reef, headland points, islets and volcanic cones, all from world hashes;
//   - inland: the forest edge, fields, villages, the river, waterfall cliffs;
//   - showers: rain(wx), slow world noise.
// The biome's own height function (heightAt) is wrapped into a ctx copy (local()), so every kit call
// stands things on the beach, the hills and the cones. x-only quantities are tabulated once per chunk
// (xTable) on a world-x grid, so the fill reads them with one lookup and both chunks at a seam agree.
//
// Under the canopy the forest edge is filled with nameable plants: heliconias, torch gingers,
// elephant ears, birds-of-paradise, hibiscus and bougainvillea, small understorey trees, slender
// palms, cecropias, tree ferns, bromeliads and orchids on the trunks, lianas slung in loops, buttress
// roots, fallen logs with fungi. Its animals: monkeys on branches, in the palms and on the ground,
// sloths, perched toucans, hummingbirds, iguanas, capybaras, a jaguar or a tapir at a forest pool,
// morphos and clouds of butterflies; on the coast flamingos, ibis, egrets and herons wading, crabs,
// turtles, dolphins, flying fish, dogs; in the air macaws, parakeets, toucans, kingfishers and swifts
// (kit FLIGHT.FAST: they fly at about 0.6 of the train's speed), frigatebirds soaring, pelicans and
// herons. Boats: outrigger canoes drawn up on the beach (36 m out and more, never in the trackside
// band, where the blur smeared a hull into a red haze) and afloat in the lagoon, fishing boats with a
// cabin, sails beyond the reef; every hull is a face of small splats with a sheer line, never one
// long splat (see canoe()).
//
// The beat answers in turns (kit MOVE.GROVE, see PAIR): every tree, palm and big-leaved plant in every
// band takes one of a pair of groups by its world cell, the canopy's front row on one pair and the
// understorey and the row behind on the other; separate emergent crowns above the far canopy, green
// on one pair and flowering on the other. Flowers answer in a chorus (MOVE.CHORUS, see CH). The
// canopy's continuous fill stays still. Buildings (KIND.BUILDING) still swell together (beatKinds);
// boats, the ferry, stalls, nets and balls are rigid (MOVE.STILL); people and animals MOVE.FLASH
// (they brighten, they do not swell). Washing, pennants, hammocks and drying nets flutter
// (MOVE.FLAG); spray, smoke and the volcano's plume billow (MOVE.VAPOUR); rain falls (MOVE.FALL).
//
// Surreal dials (gated on scale / topology / logic, all 0 at level 0, so level 0 shows none of this):
//   scale     coconut palms as tall as radio masts; flowers the size of houses on the canopy
//   topology  islets floating clear of the sea on roots of rock; boats sailing a few metres up in the
//             air; a waterfall pouring out of a cloud
//   logic     a school of huge fish swimming through the air behind the trees
import { hashInts, hashString, makeRng, noise1, noise2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, cellsAround, detail, shade, jitter, mul3, mix3, smooth, clamp, lerp, norm3,
  quatYaw, quatPitch, quatMul, quatXTo, quatRoll, strut, lamp, blob, treeSplats, wires, flightCell, flyBody, flyWing, Q_ID, facetRock,
  grove, chorus, FLIGHT, FLY_CELL, swayStrut, swayBlob,
} from './kit.js';

// ---------------------------------------------------------------------------------------------
// Palette and constants
// ---------------------------------------------------------------------------------------------
const PAL = {
  ground: [0.3, 0.42, 0.34],        // backdrop below the horizon: between jungle green and sea
  foliage: [0.12, 0.26, 0.08],
  rock: [0.3, 0.28, 0.26],
  ballast: [0.46, 0.43, 0.38],
};

const C = {
  sand: [0.8, 0.77, 0.67],          // white coral sand (lit)
  sandBack: [0.76, 0.7, 0.56],
  wetSand: [0.58, 0.55, 0.47],
  wrack: [0.36, 0.3, 0.2],          // the line of seaweed and husks at high water
  shallow: [0.5, 0.8, 0.72],
  turq: [0.14, 0.62, 0.62],
  coral: [0.1, 0.3, 0.34],
  sandPatch: [0.44, 0.76, 0.7],
  reefFlat: [0.3, 0.66, 0.62],
  deep: [0.05, 0.22, 0.42],
  deepFar: [0.09, 0.27, 0.46],
  foam: [0.8, 0.8, 0.79],
  glint: [0.8, 0.8, 0.76],
  grass: [0.3, 0.46, 0.14],
  grassDry: [0.44, 0.48, 0.22],
  scrub: [0.18, 0.34, 0.1],
  soil: [0.42, 0.28, 0.18],         // red-brown laterite
  floor: [0.12, 0.17, 0.07],
  river: [0.44, 0.36, 0.24],
  riverLight: [0.56, 0.48, 0.34],
  bank: [0.34, 0.3, 0.18],
  // jungle
  j: [[0.07, 0.17, 0.06], [0.12, 0.27, 0.07], [0.2, 0.36, 0.09], [0.1, 0.22, 0.1], [0.27, 0.4, 0.11], [0.05, 0.14, 0.07]],
  under: [0.04, 0.09, 0.04],
  trunk: [0.42, 0.38, 0.32],
  bark: [0.3, 0.26, 0.21],
  flowers: [[0.78, 0.16, 0.08], [0.8, 0.42, 0.06], [0.8, 0.62, 0.1], [0.66, 0.16, 0.32]],
  // palms
  frond: [0.2, 0.36, 0.09],
  frondLit: [0.38, 0.52, 0.14],
  frondDead: [0.52, 0.42, 0.22],
  palmTrunk: [0.5, 0.45, 0.37],
  coconut: [0.32, 0.36, 0.1],
  banana: [0.3, 0.5, 0.12],
  // buildings
  thatch: [0.52, 0.42, 0.25],
  thatchDark: [0.36, 0.28, 0.16],
  tin: [0.5, 0.52, 0.54],
  rust: [0.48, 0.3, 0.18],
  plank: [0.42, 0.3, 0.2],
  bamboo: [0.62, 0.54, 0.36],
  post: [0.3, 0.23, 0.16],
  volcRock: [0.26, 0.23, 0.22],
  ash: [0.42, 0.38, 0.35],
};
const WALLS = [[0.62, 0.54, 0.36], [0.42, 0.3, 0.2], [0.3, 0.52, 0.56], [0.72, 0.66, 0.52], [0.66, 0.4, 0.3], [0.5, 0.58, 0.34]];
const WARM = [1.0, 0.76, 0.42];                       // lamplight: a light source (>= 0.97)
const LANTERNS = [[1.0, 0.32, 0.14], [1.0, 0.72, 0.2], [1.0, 0.5, 0.5], [0.4, 0.75, 1.0], [0.55, 1.0, 0.45]];

const SEA = -3.4;                                     // sea level: the line runs on a low embankment
const TERRAIN = { cutting: 1.2, roll: 2, rollScale: 300, rise: 0, hills: 120, hillScale: 2000, mountains: 0, mountainScale: 9000, mountainStart: 9000 };
const OFF = 0;    // a still splat
const B = MOVE.BEAT;      // lights (lanterns, lamps, flames) keep the beat
const ST = MOVE.STILL;    // rigid things: boats, stalls, nets, a ball: nothing on the beat
const F = MOVE.FLASH;     // people and animals

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function hourOf(ctx) { const h = ctx.hour != null ? ctx.hour : 12; return ((h % 24) + 24) % 24; }
// Lights are on from just before the dusk slot until just after the dawn one.
function lightsOn(ctx) { const h = hourOf(ctx); return h > 18.8 || h < 6.9; }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// Rotation whose local x axis is the unit vector a and local y axis b (made perpendicular to a).
function quatBasis(ax, ay, az, bx, by, bz) {
  const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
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
// A shaped splat: an ellipsoid with radius a along the direction (ux, uy, uz) and b, c across it.
function ell(out, x, y, z, a, b, c, ux, uy, uz, col, kind, move = OFF, o = 1) {
  const q = Math.abs(uy) > 0.98 * Math.hypot(ux, uy, uz) ? quatBasis(ux, uy, uz, 1, 0, 0) : quatBasis(ux, uy, uz, 0, 1, 0);
  out(x, y, z, a, b, c, col[0], col[1], col[2], o, q[0], q[1], q[2], q[3], kind, move);
}
// A thin straight member with a motion class (kit strut() has none). z is splat space (negative).
function strutM(out, ax, ay, az, bx, by, bz, r, c, n, kind, move = OFF, o = 1) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.5;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out(ax + dx * t, ay + dy * t, az + dz * t, Math.max(sl, r), r, r, c[0], c[1], c[2], o, q[0], q[1], q[2], q[3], kind, move);
  }
}
// Thickness for a limb, pole or rope at distance d: never much thinner than a pixel at 1080p.
const limb = (r, d) => Math.max(r, 0.0007 * d);
// Segments for a strut of length len whose splats are r thick: enough that the pieces overlap.
const segs = (len, r, cap = 12) => clamp(Math.ceil(len / Math.max(r * 6, 0.25)), 1, cap);
// Tone for a vertical face with outward normal (nx, nz) in splat space: the sunlit (-x) end, the
// camera-facing front and the shaded (+x) end come out clearly different, so corners read in motion.
function faceTone(c, nx, nz) {
  const k = 0.6 + 0.26 * Math.max(0, nz) + 0.4 * Math.max(0, -nx) - 0.06 * Math.max(0, nx) - 0.12 * Math.max(0, -nz);
  return [c[0] * k, c[1] * k * (1 + 0.02 * Math.max(0, nx)), c[2] * k * (1 + 0.06 * Math.max(0, nx))];
}
// Fill a parallelogram with splats on a jittered grid. o = corner, u/v = unit edge directions,
// lu/lv = edge lengths; colorAt(a, b) -> [r,g,b] (with .light for a lamp) or null for a hole.
function* panel(out, o, u, v, lu, lv, s, colorAt, kind, rng, thick = 0.12, move = OFF) {
  const nu = Math.max(1, Math.round(lu / (s * 1.4))), nv = Math.max(1, Math.round(lv / (s * 1.4)));
  const su = (lu / nu) * 0.64, sv = (lv / nv) * 0.64;
  const q = quatBasis(u[0], u[1], u[2], v[0], v[1], v[2]);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5 + (rng() - 0.5) * 0.25) / nu, b = (j + 0.5 + (rng() - 0.5) * 0.25) / nv;
      const c = colorAt(a, b);
      if (!c) continue;
      out(o[0] + u[0] * a * lu + v[0] * b * lv, o[1] + u[1] * a * lu + v[1] * b * lv, o[2] + u[2] * a * lu + v[2] * b * lv,
        su, sv, Math.max(0.02, s * thick), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], c.light ? KIND.LIGHT : kind, move);
      if (out.due()) yield;
    }
  }
}
const lit = (c) => { const l = [c[0], c[1], c[2]]; l.light = true; return l; };
// An out that tags every splat with a motion class.
function withMove(out, move) {
  const m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv != null && mv !== 0 ? mv : move);
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}

// An out that tags every splat MOVE.STILL except lights (KIND.LIGHT), which keep whatever tag they had.
function stillOut(out) {
  const m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, kind === KIND.LIGHT ? mv : mv != null && mv !== 0 ? mv : ST);
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}

// The split beat (kit MOVE.GROVE). Every tree, palm and big-leaved plant answers the beat in turns:
// each kind takes a pair of groups two apart (never lit on the same beat), and each individual one
// or the other from its world place (n: a world cell index), so that neighbours of a kind
// alternate. The pairs are set so that the layers alternate too: the canopy's front row on one
// pair, the row behind it and the understorey under it on the other. Every splat of a plant, its
// trunk, its crown and the lianas and epiphytes on it, goes through its own gOut().
const PAIR = { CANOPY: 0, BACK: 1, UNDER: 1, PALM: 0, PALM2: 1, GREEN: 0, BLOOM: 1, GIANT: 1 };
const gOf = (pair, n) => pair + 2 * (n & 1);
const gOut = (out, pair, n) => withMove(out, grove(gOf(pair, n)));
// Flowers answer in a chorus (kit MOVE.CHORUS), one group per kind and colour.
const CH = { HELI_RED: 0, HELI_ORANGE: 1, GINGER: 2, BOP: 3, HIBISCUS: 4, BOUGAIN: 5, ORCHID: 6, YELLOW: 7 };
// A count of the animals and people drawn, for census scripts: set globalThis.__tropicsTally = {}
// (and __tropicsLen to the chunk's length, so a thing standing at chunk-local x is counted once).
function tally(k, x) { const t = globalThis.__tropicsTally; if (t && x >= 0 && x < (globalThis.__tropicsLen || Infinity)) t[k] = (t[k] || 0) + 1; }

// ---------------------------------------------------------------------------------------------
// World layout (pure functions of world x and distance; cached per world seed)
// ---------------------------------------------------------------------------------------------
const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  W = { ws, misc: {}, xm: { wx: NaN, v: null } };
  W.H = (wx, d) => heightAt(W, wx, d);
  W.terr = { height: W.H, stretch: ctx.terrain.stretch, shape: ctx.terrain.shape };
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}
const locals = new WeakMap();
// A copy of ctx standing on this biome's terrain; every kit call must get this one.
function local(ctx) {
  let l = locals.get(ctx);
  if (!l) { const W = world(ctx); l = [{ ...ctx, terrain: W.terr }, W]; locals.set(ctx, l); }
  return l;
}
function cache(W, type, i, make) {
  const m = W.misc[type] || (W.misc[type] = new Map());
  let v = m.get(i);
  if (v === undefined) { v = make(); if (m.size > 20000) m.clear(); m.set(i, v); }
  return v;
}

// --- stretches along the line ---
// 1 where the sea is on the window's side, 0 inland; the change takes the best part of a kilometre.
// (2600 m a lattice step: a stretch of coast or of jungle runs 1.5 to 4 km, a minute or two at the
// train's pace; at 5200 the sea stayed in the window for up to 16 km, several songs long)
function coastT(W, wx) { return smooth(0.4, 0.6, noise1(wx / 2600, W.ws + 11)); }
// Showers: 0 dry .. 1 heavy rain.
function rainAt(W, wx) { return smooth(0.72, 0.86, noise1(wx / 2700, W.ws + 15)); }
// Headland points jutting out to sea, one chance per 2400 m: a lighthouse stands on most.
const PCELL = 2400;
function pointSite(W, i) {
  return cache(W, 'p', i, () => {
    const r = makeRng(hashInts(W.ws, 101, i));
    if (r() > 0.5) return null;
    return { i, wx: (i + 0.25 + 0.5 * r()) * PCELL, P: 150 + 180 * r(), w: 55 + 40 * r(), light: r() < 0.8, seed: hashInts(W.ws, 102, i) };
  });
}
function pointBump(W, wx) {
  const i = Math.floor(wx / PCELL);
  let b = 0;
  for (let k = i - 1; k <= i + 1; k++) {
    const p = pointSite(W, k);
    if (p) { const t = (wx - p.wx) / p.w; if (t * t < 9) b = Math.max(b, p.P * Math.exp(-t * t)); }
  }
  return b;
}
// The x-only layout at a world x: one object, recomputed only when x changes.
// coast, shore (distance of the waterline), beach (width of the dry beach), reef (the surf line),
// rain, edge (where the forest starts inland), river (near bank, 0 for none) and riverW, field kind.
function xinfo(W, wx, o = {}) {
  const c = coastT(W, wx);
  o.coast = c;
  const near = 40 + 46 * noise1(wx / 620, W.ws + 12) + 14 * noise1(wx / 150, W.ws + 13);
  const inl = 1 - c;
  o.shore = near + pointBump(W, wx) * c + inl * inl * 5200;
  // on the coast the beach runs from a few metres off the line to the water, with patches of scrub
  o.beach = lerp(30 + 22 * noise1(wx / 380, W.ws + 14), o.shore - 9 - 16 * smooth(0.55, 0.8, noise1(wx / 240, W.ws + 23)), c * c);
  o.reef = o.shore + 250 + 260 * noise1(wx / 800, W.ws + 16);
  o.rain = rainAt(W, wx);
  // inland: the forest edge comes and goes; open fields, villages and the river lie in front of it
  let edge = 26 + 135 * smooth(0.42, 0.78, noise1(wx / 560, W.ws + 17)) + 14 * noise1(wx / 80, W.ws + 18);
  // a village clears the forest back round itself; a meadow opens up to the foot of a waterfall
  edge = Math.max(edge, clearingAt(W, wx), fallsOpening(W, wx));
  const rv = inl * smooth(0.48, 0.6, noise1(wx / 2900, W.ws + 19));
  o.river = 0; o.riverW = 0;
  if (rv > 0.5) {
    o.riverW = 22 + 22 * noise1(wx / 900, W.ws + 20);
    o.river = Math.max(32, edge * 0.55) + 30 * noise1(wx / 450, W.ws + 21);
    edge = Math.max(edge, o.river + o.riverW + 8);
  }
  // on the coast the forest gives way to a belt of palms behind the beach
  const fEnd = o.shore - o.beach - 45;
  o.edge = edge;
  o.forest = fEnd > edge ? 1 : 0;
  o.fEnd = fEnd;
  // what the open ground in front of the forest is: 0 pasture, 1 bananas, 2 pineapples, 3 grass
  const fk = noise1(wx / 1300, W.ws + 22);
  o.field = fk < 0.3 ? 0 : fk < 0.5 ? 1 : fk < 0.68 ? 2 : 3;
  return o;
}
function xAt(W, wx) {
  const m = W.xm;
  if (m.wx !== wx) { m.wx = wx; m.v = xinfo(W, wx, m.v || {}); }
  return m.v;
}

// A per-chunk table of the x-only layout on a world-x grid (step metres), linearly interpolated.
const XF = ['coast', 'shore', 'beach', 'reef', 'rain', 'edge', 'river', 'riverW', 'forest', 'fEnd', 'field'];
function xTable(W, x0, len, step) {
  const i0 = Math.floor(x0 / step) - 2, i1 = Math.ceil((x0 + len) / step) + 2;
  const n = i1 - i0 + 1;
  const T = { i0, step, n };
  for (const f of XF) T[f] = new Float32Array(n);
  const o = {};
  for (let k = 0; k < n; k++) { xinfo(W, (i0 + k) * step, o); for (const f of XF) T[f][k] = o[f]; }
  return T;
}
// Interpolated value of field f at world x.
function xv(T, f, wx) {
  const u = wx / T.step - T.i0, k = Math.max(0, Math.min(T.n - 2, Math.floor(u))), t = u - k;
  const a = T[f]; return a[k] + (a[k + 1] - a[k]) * t;
}

// --- volcanic cones (far; islands where the sea is, peaks where the land is) ---
const VCELL = 15000;
function cone(W, i) {
  return cache(W, 'v', i, () => {
    const r = makeRng(hashInts(W.ws, 201, i));
    if (r() > 0.85) return null;
    const Hc = 700 + 1300 * r();
    return { i, wx: (i + 0.2 + 0.6 * r()) * VCELL, d: 6500 + 5000 * r(), Hc, R: Hc * (2.3 + 0.9 * r()), plume: r() < 0.75, salt: Math.floor(r() * 9999), seed: hashInts(W.ws, 202, i) };
  });
}
function coneH(W, wx, d) {
  if (d < 3000) return -1e9;
  const i = Math.floor(wx / VCELL);
  let y = -1e9;
  for (let k = i - 1; k <= i + 1; k++) {
    const v = cone(W, k);
    if (!v) continue;
    const dx = wx - v.wx, dd = (d - v.d) * 0.85;
    const rr2 = (dx * dx + dd * dd) / (v.R * v.R);
    if (rr2 >= 1) continue;
    const rr = Math.sqrt(rr2);
    const a = Math.atan2(dd, dx);
    // concave flanks, gullies running down them, a crater at the top
    let h = v.Hc * Math.pow(1 - rr, 1.6) * (1 + 0.12 * (noise2(a * 5, rr * 4, v.salt) - 0.5) * rr);
    if (rr < 0.06) h -= v.Hc * 0.06 * (1 - rr / 0.06);
    y = Math.max(y, SEA - 20 + h);
  }
  return y;
}
// --- islets: a sand cay with a few palms, in the lagoon and beyond the reef ---
const ICELL = 700;
function islet(W, i) {
  return cache(W, 'i', i, () => {
    const r = makeRng(hashInts(W.ws, 211, i));
    if (r() > 0.5) return null;
    const wx = (i + 0.2 + 0.6 * r()) * ICELL;
    const x = xinfo(W, wx);
    const d = x.shore + 260 + 2600 * Math.pow(r(), 1.6);
    if (x.coast < 0.5 || Math.abs(d - x.reef) < 60) return null;
    const R = 16 + 50 * r();
    return { i, wx, d, R, h: 1.2 + 1.8 * r(), palms: 2 + Math.floor(r() * (R / 8)), seed: hashInts(W.ws, 212, i) };
  });
}
function isletAt(W, wx, d) {
  if (d < 250) return null;
  const i = Math.floor(wx / ICELL);
  for (let k = i - 1; k <= i + 1; k++) {
    const s = islet(W, k);
    if (!s) continue;
    const dx = (wx - s.wx) / s.R, dd = (d - s.d) / (s.R * 0.8);
    if (dx * dx + dd * dd < 1) return s;
  }
  return null;
}
function isletH(s, wx, d) { const dx = (wx - s.wx) / s.R, dd = (d - s.d) / (s.R * 0.8); return SEA - 0.4 + (s.h + 0.4) * (1 - (dx * dx + dd * dd)); }

// The ground height at a world point, given the x-only layout there.
function heightX(W, wx, d, c, shore) {
  const bank = -(1.1 + 0.6 * c) * clamp((d - 2) / 6, 0, 1);
  const nf = clamp((d - 12) / 100, 0, 1);
  let y = bank;
  if (nf > 0) y += (noise2(wx / 260, d / 260, W.ws + 31) - 0.5) * 5 * nf;
  const hf = clamp((d - 220) / 1300, 0, 1);
  if (hf > 0) y += (noise2(wx / 2300, d / 1900, W.ws + 32) * 0.62 + noise2(wx / 780, d / 700, W.ws + 33) * 0.38) * 300 * hf * hf - 40 * hf;
  // the beach and the sea bed
  const u = shore - d;
  if (u < 600) {
    const beach = u > 0 ? SEA + 0.25 + 0.024 * u + 0.00035 * u * u : Math.max(SEA - 8, SEA + 0.25 + 0.03 * u);
    y = smin(y, beach, 1.5);
  }
  y = Math.max(y, coneH(W, wx, d));
  if (c < 0.3 && d > 230 && d < 2300) y += plateauH(W, wx, d);
  if (u < -150) { const s = isletAt(W, wx, d); if (s) y = Math.max(y, isletH(s, wx, d)); }
  return y;
}
function heightAt(W, wx, d) { const x = xAt(W, wx); return heightX(W, wx, d, x.coast, x.shore); }

// --- inland sites: villages of stilt houses, waterfall cliffs, rope bridges ---
const HCELL = 1100;
function clearing(W, i) {
  return cache(W, 'k', i, () => {
    const r = makeRng(hashInts(W.ws, 300, i));
    if (r() > 0.6) return null;
    return { cx: (i + 0.25 + 0.5 * r()) * HCELL, R: 45 + 45 * r(), depth: 95 + 70 * r() };
  });
}
function clearingAt(W, wx) {
  const i = Math.floor(wx / HCELL);
  let e = 0;
  for (let k = i - 1; k <= i + 1; k++) {
    const c = clearing(W, k);
    if (!c) continue;
    const t = (wx - c.cx) / (c.R + 30);
    if (t * t < 1) e = Math.max(e, c.depth * Math.sqrt(1 - t * t));
  }
  return e;
}
function village(W, i) {
  return cache(W, 'h', i, () => {
    const cl = clearing(W, i);
    if (!cl) return null;
    const r = makeRng(hashInts(W.ws, 301, i));
    const cx = cl.cx;
    const x = xinfo(W, cx);
    if (x.coast > 0.35 || x.edge < 85) return null;
    const room = (x.river ? x.river - 6 : x.edge - 10);
    if (room < 60) return null;
    const R = cl.R;
    const houses = [];
    const nh = 2 + Math.floor(r() * 5);
    for (let k = 0; k < nh; k++) {
      const wx = cx + (k / Math.max(1, nh - 1) - 0.5) * 2 * R + (r() - 0.5) * 12;
      const d = 42 + (room - 52) * r();
      houses.push({ wx, d, w: 6 + 3 * r(), dep: 5 + 2 * r(), tin: r() < 0.4, wall: WALLS[Math.floor(r() * WALLS.length)], yaw: (r() - 0.5) * 0.5 + (r() < 0.2 ? Math.PI / 2 : 0), stilt: 1.4 + 1.2 * r(), wash: r() < 0.55, seed: hashInts(W.ws, 302, i, k) });
    }
    const stall = r() < 0.6 ? { wx: cx + (r() - 0.5) * R, d: 36 + 10 * r(), seed: hashInts(W.ws, 303, i) } : null;
    return { i, cx, R, houses, stall, seed: hashInts(W.ws, 304, i) };
  });
}
const FCELL = 2600;
function falls(W, i) {
  return cache(W, 'f', i, () => {
    const r = makeRng(hashInts(W.ws, 311, i));
    if (r() > 0.6) return null;
    const wx = (i + 0.2 + 0.6 * r()) * FCELL;
    if (coastT(W, wx) > 0.15 || coastT(W, wx - 300) > 0.3 || coastT(W, wx + 300) > 0.3) return null;
    return { i, wx, d: 230 + 200 * r(), w: 100 + 80 * r(), h: 60 + 50 * r(), seed: hashInts(W.ws, 312, i) };
  });
}
// The forested plateau behind a waterfall's cliff, so the cliff is the edge of high ground.
function plateauH(W, wx, d) {
  const i = Math.floor(wx / FCELL);
  let h = 0;
  for (let k = i - 1; k <= i + 1; k++) {
    const f = falls(W, k);
    if (!f) continue;
    const a = 2 * (wx - f.wx) / f.w;
    if (a * a > 2.9) continue;
    const dFace = f.d + 0.18 * f.w * (1 - Math.min(1, a * a)) + 0.14 * f.h;
    if (d < dFace) continue;
    h = Math.max(h, f.h * (1 - 0.15 * a * a) * (1 - 0.92 * smooth(0.85, 1.7, Math.abs(a))) * smooth(dFace, dFace + 30, d) * (1 - smooth(f.d + 500, f.d + 1600, d)));
  }
  return h;
}
function fallsOpening(W, wx) {
  const i = Math.floor(wx / FCELL);
  let e = 0;
  for (let k = i - 1; k <= i + 1; k++) {
    const f = falls(W, k);
    if (!f) continue;
    const t = (wx - f.wx) / (f.w * 1.6);
    if (t * t < 1) e = Math.max(e, (f.d - 25) * Math.pow(1 - t * t, 0.35));
  }
  return e;
}
const BCELL = 900;
function ropeBridge(W, i) {
  return cache(W, 'b', i, () => {
    const r = makeRng(hashInts(W.ws, 321, i));
    if (r() > 0.55) return null;
    const wx = (i + 0.2 + 0.6 * r()) * BCELL;
    const x = xinfo(W, wx);
    if (!x.river) return null;
    return { wx, a: x.river - 4, b: x.river + x.riverW + 4, seed: hashInts(W.ws, 322, i) };
  });
}
// --- coast sites: jetties with overwater bungalows, beach bars, piers with a ferry ---
const JCELL = 1500;
function coastSite(W, i) {
  return cache(W, 'c', i, () => {
    const r = makeRng(hashInts(W.ws, 331, i));
    const wx = (i + 0.2 + 0.6 * r()) * JCELL;
    const x = xinfo(W, wx);
    if (x.coast < 0.7 || pointBump(W, wx) > 10) return null;
    const u = r();
    const kind = u < 0.42 ? 'resort' : u < 0.62 ? 'pier' : u < 0.9 ? 'bar' : null;
    if (!kind) return null;
    const s = { i, wx, kind, shore: x.shore, seed: hashInts(W.ws, 332, i) };
    if (kind === 'resort') {
      s.len = 70 + 90 * r();
      s.bungalows = [];
      for (let t = 26; t < s.len; t += 17 + 6 * r()) for (const sg of [-1, 1]) if (r() < 0.85) s.bungalows.push({ off: t, side: sg, seed: hashInts(s.seed, t | 0, sg) });
      s.bar = { wx: wx + (r() < 0.5 ? -1 : 1) * (30 + 20 * r()) };
    } else if (kind === 'pier') s.len = 140 + 110 * r();
    else s.bar = { wx };
    return s;
  });
}

// ---------------------------------------------------------------------------------------------
// The surface: what covers the ground at a world point, and its colour
// ---------------------------------------------------------------------------------------------
const T = { SAND: 0, WET: 1, WATER: 2, GRASS: 3, FOREST: 4, FIELD: 5, RIVER: 6, BANK: 7, ISLET: 8, CONE: 9, SCRUB: 10 };
const S = { t: 0, y: 0, u: 0 };
function surfaceT(W, X, wx, d) {
  const shore = xv(X, 'shore', wx), c = xv(X, 'coast', wx);
  const y = heightX(W, wx, d, c, shore);
  S.y = y; S.c = c;
  const u = shore - d;
  S.u = u;
  if (u < 0) {
    if (y > SEA + 0.05) { S.t = d > 3000 && y > SEA + 8 ? T.CONE : T.ISLET; return S; }
    S.t = T.WATER; S.y = SEA; return S;
  }
  if (u < 3) { S.t = T.WET; return S; }
  const beach = xv(X, 'beach', wx);
  if (u < beach) { S.t = T.SAND; return S; }
  if (d > 3000 && y > 60) { S.t = T.CONE; return S; }
  const rn = xv(X, 'river', wx);
  if (rn > 0) {
    const rw = xv(X, 'riverW', wx);
    if (d > rn && d < rn + rw) { S.t = T.RIVER; S.y = y - 0.9; return S; }
    if (d > rn - 5 && d < rn + rw + 5) { S.t = T.BANK; return S; }
  }
  if (u < beach + 45) { S.t = T.SCRUB; return S; }     // the palm belt behind the beach
  const edge = xv(X, 'edge', wx);
  if (d > edge && d < xv(X, 'fEnd', wx)) { S.t = T.FOREST; return S; }
  if (d > 8 && d < edge && c < 0.5) { S.t = T.FIELD; S.f = Math.round(xv(X, 'field', wx)); return S; }
  S.t = T.GRASS;
  return S;
}

// Cloud shadows drifting over land and sea: a slow darkening, 0.7..1.
function cloudShade(W, wx, d, k = 0.3) { return 1 - k * smooth(0.55, 0.75, noise2(wx / 640, d / 520, W.ws + 41)); }

function waterColor(W, X, wx, d, u, rng) {
  const reef = xv(X, 'reef', wx);
  const out = -u;                                   // metres out from the waterline
  let c;
  if (d < reef - 18) {
    // the lagoon: pale over the sand at the shore, turquoise further out, dark over coral heads
    c = mix3(C.shallow, C.turq, smooth(2, 110, out));
    // coral heads and sand patches: blotches some tens of metres across (seen this flat, finer
    // patterns turn into stripes)
    const cs = 24 + 0.06 * d;
    const coral = noise2(wx / (cs * 1.6), d / cs, W.ws + 42);
    c = mix3(c, C.coral, smooth(0.62, 0.78, coral) * smooth(25, 90, out) * 0.6);
    const sp = noise2(wx / (cs * 2.5), d / (cs * 1.2), W.ws + 43);
    c = mix3(c, C.sandPatch, smooth(0.6, 0.78, sp) * 0.5);
  } else if (d < reef + 25) {
    c = mix3(C.reefFlat, C.coral, 0.4 * noise2(wx / 9, d / 5, W.ws + 44));
  } else {
    c = mix3(C.deep, C.deepFar, smooth(reef, reef + 4000, d));
    c = mix3(c, [0.1, 0.34, 0.46], 0.4 * smooth(80, 0, d - reef - 25));     // the reef's outer slope
  }
  // wave lines: crests along the line, their spacing growing with distance (even on screen), broken
  const ph = 34 * Math.log(d) + 3 * noise1(wx / (25 + 0.15 * d), W.ws + 45);
  const w = Math.sin(ph);
  if (w > 0.6) {
    const brk = noise1(wx / (9 + 0.06 * d), W.ws + 46 + (ph / 6.283 | 0));
    c = mix3(c, [0.62, 0.78, 0.8], (w - 0.6) * 1.6 * smooth(0.35, 0.6, brk) * smooth(2500, 400, d) * 0.55);
  }
  c = mul3(c, cloudShade(W, wx, d));
  return jitter(c, rng, 0.03);
}

function landColor(W, X, s, wx, d, rng) {
  let c;
  switch (s.t) {
    case T.WET: c = mix3(C.wetSand, C.shallow, smooth(1.5, 0, s.u) * 0.4); break;
    case T.SAND: {
      const beach = xv(X, 'beach', wx);
      c = mix3(C.sand, C.sandBack, smooth(beach * 0.5, beach, s.u));
      // the wrack line at high water
      const wl = 7 + 2 * noise1(wx / 30, W.ws + 51);
      if (Math.abs(s.u - wl) < 0.5 + 0.004 * d) c = mix3(c, C.wrack, 0.5 * noise1(wx / 3, W.ws + 52) + 0.2);
      c = mul3(c, 0.95 + 0.08 * noise2(wx / 4, d / 3, W.ws + 53));
      // the sand's own relief: damp hollows the tide left, darker and greyer, between pale dry
      // crests the wind has combed; lens shapes lying along the shore, none like the next
      const hw = noise2(wx / 17, (d + 4 * noise1(wx / 11, W.ws + 74)) / 3.6, W.ws + 75);
      c = mix3(c, [0.6, 0.55, 0.43], smooth(0.57, 0.72, hw) * 0.6);
      c = mix3(c, [0.8, 0.79, 0.73], smooth(0.4, 0.24, hw) * 0.55);
      break;
    }
    case T.SCRUB: {
      // dune grass and creepers over the sand: tufty, never a flat wash of green
      const g = smooth(0.35, 0.65, noise2(wx / 9, d / 6, W.ws + 54)) * (0.55 + 0.45 * noise2(wx / 1.3, d / 1.1, W.ws + 67));
      c = mix3(C.sandBack, rng() < 0.3 ? C.scrub : [0.42, 0.46, 0.22], g);
      break;
    }
    case T.ISLET: c = s.y > SEA + 0.4 ? C.sand : mix3(C.shallow, C.sand, 0.5); break;
    case T.CONE: {
      const h = s.y - SEA;
      c = mix3(C.j[1], C.j[3], noise2(wx / 400, d / 300, W.ws + 55));
      c = mix3(c, C.ash, smooth(700, 1100, h + 200 * noise1(wx / 300, W.ws + 56)));
      c = mix3(c, C.volcRock, smooth(1200, 1700, h));
      break;
    }
    case T.RIVER: {
      c = mix3(C.river, C.riverLight, smooth(0.7, 0.9, noise2(wx / 60, d / 3, W.ws + 57)) * 0.6);
      break;
    }
    case T.BANK: c = mix3(C.bank, C.grass, noise2(wx / 5, d / 3, W.ws + 58) * 0.6); break;
    case T.FOREST: c = C.floor; break;
    case T.FIELD: c = fieldColor(W, s.f, wx, d); if (s.f === 0 || s.f === 3) c = vergeTone(W, c, wx, d); break;
    default: c = vergeTone(W, mul3(mix3(C.grass, C.grassDry, noise2(wx / 13, d / 9, W.ws + 59) * 0.7), 0.85 + 0.25 * noise2(wx / 2.5, d / 2, W.ws + 60)), wx, d);
  }
  return jitter(mul3(c, cloudShade(W, wx, d, 0.16)), rng, 0.06);
}
// Open grass near the line: drifts of dry and of lush grass lying along the track, and in stretches
// a red-earth footpath beside it. Lines along x keep their shape under the train's blur; the even
// green there was passed the window as a flat slab over the bottom third of the frame.
function vergeTone(W, c, wx, d) {
  if (d > 48) return c;
  // (drifts, not stripes: each still lies along the track, but it wanders in and out as it goes,
  // swells, thins and stops, and no two are of a length; the even bands 1.5 m deep and 50 m long
  // that were here read as a mown lawn)
  const wd = d + 5 * noise1(wx / 37, W.ws + 71) + 1.8 * noise1(wx / 7.3, W.ws + 72);
  const k = smooth(48, 30, d) * smooth(0.3, 0.52, noise2(wx / 23, d / 8, W.ws + 73)), st = noise2(wx / 31, wd / 3.4, W.ws + 68);
  if (st > 0.6) c = mix3(c, [0.5, 0.52, 0.24], smooth(0.6, 0.72, st) * 0.7 * k);
  else if (st < 0.38) c = mix3(c, [0.17, 0.33, 0.09], smooth(0.38, 0.26, st) * 0.7 * k);
  if (noise1(wx / 700, W.ws + 69) > 0.35) {
    const a = Math.abs(d - 12.5 - 6 * noise1(wx / 140, W.ws + 70));
    if (a < 1.1) c = mix3(c, C.soil, smooth(1.1, 0.6, a) * 0.85);
  }
  return c;
}
function fieldColor(W, f, wx, d) {
  if (f === 2) {
    // pineapples: grey-green rows running away from the line on red soil
    const row = Math.sin(wx * 4.4 + 2 * noise1(d / 40, W.ws + 61)) > -0.25;
    return row ? [0.3, 0.4, 0.24] : C.soil;
  }
  if (f === 1) return mix3([0.24, 0.38, 0.1], C.soil, 0.35 * noise2(wx / 3, d / 3, W.ws + 62));
  if (f === 0) return mul3(mix3(C.grass, [0.38, 0.5, 0.16], noise2(wx / 20, d / 14, W.ws + 63)), 0.82 + 0.3 * noise2(wx / 2.2, d / 1.8, W.ws + 65));
  return mul3(mix3(C.grass, C.grassDry, noise2(wx / 9, d / 7, W.ws + 64)), 0.82 + 0.3 * noise2(wx / 2.2, d / 1.8, W.ws + 66));
}

// The canopy over the forest seen from outside: rounded crowns in many greens, lit from the left,
// with a dark volume under them so the forest has a body. Returns the crown-top colour; s.ch the height.
function canopyAt(W, wx, d, s) {
  const cs = 9 + 0.004 * d;                          // crown size grows a little with distance
  const a = noise2(wx / cs, d / cs, W.ws + 71), b = noise2((wx + cs * 0.35) / cs, d / cs, W.ws + 71);
  const g = noise2(wx / (cs * 4), d / (cs * 4), W.ws + 72);
  const k = Math.floor(g * 5.99);
  let c = C.j[k];
  // lit (-x) flank of each crown, the shaded flank and the dark gaps between crowns
  const lightK = 0.75 + 1.4 * (b - a) + 0.35 * a;
  c = mul3(c, clamp(lightK, 0.6, 1.35) * (0.7 + 0.45 * smooth(0.15, 0.6, a)));
  s.ch = 18 + 12 * a + 10 * g;
  return c;
}

// ---------------------------------------------------------------------------------------------
// Fills
// ---------------------------------------------------------------------------------------------
// The surface fill of a band: one splat per sample (or a canopy splat over the forest), sized from
// the local density so it is opaque at any budget, landing exactly on the band's count.
//   opts: n, dNear, dFar, power, cover, minR, maxR, canopyFrom (d beyond which forest is canopy),
//         grey (0..1 rain greying), glint (share of extra glints on the water)
function* fillSurf(ctx, out, W, X, opts = {}) {
  out.limit = Infinity;
  const n = Math.floor(opts.n != null ? opts.n : out.left());
  if (n <= 0) return;
  const rng = ctx.rng;
  const dn = opts.dNear != null ? opts.dNear : ctx.zNear, df = opts.dFar != null ? opts.dFar : ctx.zFar;
  const L = ctx.length;
  const p = opts.power != null ? opts.power : 1.5, cover = opts.cover || 3;
  const minR = opts.minR || 0.0015, maxR = opts.maxR || 0.08;
  const a1 = 1 - p;
  const A = Math.pow(dn, a1), Bp = Math.pow(df, a1);
  const Z = (Bp - A) / a1;
  const canopyFrom = opts.canopyFrom != null ? opts.canopyFrom : 1e9;
  const edgeBack = opts.edgeBack || 0;        // the edge rows of tree props stand in front of the filled canopy
  const greyK = opts.rainGrey || 0;
  const GREY = [0.52, 0.56, 0.58];
  for (let i = 0; i < n; i++) {
    const d = Math.pow(A + ((i + rng()) / n) * (Bp - A), 1 / a1);
    const x = rng() * L, wx = ctx.x0 + x;
    const dens = (n * Math.pow(d, -p) / Z) / L;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), minR * d, maxR * d);
    const s = surfaceT(W, X, wx, d);
    const ax = 0.8 + 0.5 * rng();
    let c, y = s.y, sx = r * ax, sy = r * 0.1, sz = r * (1.8 - ax), kind = KIND.GROUND;
    if (s.t === T.WATER) {
      c = waterColor(W, X, wx, d, s.u, rng);
      sx = r * 1.4 * ax; sy = r * 0.04; sz = r * 0.75;
      if (opts.glint && rng() < opts.glint) {
        // a glint of sun on a wave: small, bright, in patches
        const gz = noise2(wx / 300, d / 260, W.ws + 47);
        if (gz > 0.55) out(x, SEA + 0.05, -d, r * 0.5, r * 0.04, r * 0.12, C.glint[0], C.glint[1], C.glint[2], 0.9, 0, 0, 0, 1, KIND.GROUND);
      }
    } else if (s.t === T.FOREST && d > canopyFrom && d > xv(X, 'edge', wx) + edgeBack && d < xv(X, 'fEnd', wx) - 10) {
      c = canopyAt(W, wx, d, s);
      kind = KIND.HEDGE;
      if (rng() < 0.3) {
        // the dark body under the crowns: a tall stroke from the forest floor up to the canopy, so
        // where the forest ends or thins it is a wall and never a scatter of floating dots
        c = mul3(C.j[(wx * 0.37 + d * 0.21) & 3 ? 5 : 0], 0.55 + 0.3 * rng());
        y = s.y + s.ch * 0.42;
        sx = r * 1.5; sy = Math.max(s.ch * 0.28, r * 0.5); sz = r * 0.9;
      } else {
        y = s.y + s.ch - r * 0.35;
        sy = r * 0.75;
      }
    } else {
      c = landColor(W, X, s, wx, d, rng);
      // the banana plantation's leaf canopy, far off (near the line the plants themselves stand there)
      if (s.t === T.FIELD && s.f === 1) { y += 2.2 * smooth(110, 160, d); sy = r * 0.3; }
    }
    if (greyK > 0) { const g = xv(X, 'rain', wx); if (g > 0) c = mix3(c, GREY, greyK * g); }
    out(x, y, -d, sx, sy, sz, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    if (out.due()) yield;
  }
}

// A dense strip along the track (ballast, cess) for the trackside band.
function* fillStrip(ctx, out, n, dn, df, color, yAt, lift = 0) {
  const rng = ctx.rng, L = ctx.length;
  const r = Math.sqrt((4 * L * (df - dn)) / (Math.PI * Math.max(1, n)));
  for (let i = 0; i < n; i++) {
    const x = rng() * L, d = dn + rng() * (df - dn);
    const c = color(ctx.x0 + x, d, rng);
    out(x, yAt(ctx.x0 + x, d) + lift * rng() + 0.02, -d, r * (0.8 + 0.5 * rng()), r * 0.12, r * 0.6, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Props. Positions are chunk-local x, height y and distance d (z = -d); each takes its own rng.
// ---------------------------------------------------------------------------------------------

// A bilinear patch of splats through four corners (splat space [x, y, z]): roofs, hulls, cliff
// faces. Splats tile it on a jittered grid, each about 0.64 of its cell, so neighbours overlap.
// colorAt(a, b) -> [r,g,b] (with .light for a lamp) or null for a hole.
function* patch(out, p00, p10, p01, p11, s, colorAt, kind, rng, thick = 0.12, move = OFF) {
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const lu = Math.max(D(p00, p10), D(p01, p11)), lv = Math.max(D(p00, p01), D(p10, p11));
  const nu = Math.max(1, Math.round(lu / (s * 1.4))), nv = Math.max(1, Math.round(lv / (s * 1.4)));
  const P = (a, b, k) => (1 - a) * (1 - b) * p00[k] + a * (1 - b) * p10[k] + (1 - a) * b * p01[k] + a * b * p11[k];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5 + (rng() - 0.5) * 0.2) / nu, b = (j + 0.5 + (rng() - 0.5) * 0.2) / nv;
      const c = colorAt(a, b);
      if (!c) continue;
      const ha = 0.5 / nu, hb = 0.5 / nv;
      const ux = P(a + ha, b, 0) - P(a - ha, b, 0), uy = P(a + ha, b, 1) - P(a - ha, b, 1), uz = P(a + ha, b, 2) - P(a - ha, b, 2);
      const vx = P(a, b + hb, 0) - P(a, b - hb, 0), vy = P(a, b + hb, 1) - P(a, b - hb, 1), vz = P(a, b + hb, 2) - P(a, b - hb, 2);
      const lU = Math.hypot(ux, uy, uz), lV = Math.hypot(vx, vy, vz);
      const q = lU > 1e-5 ? quatBasis(ux, uy, uz, vx, vy, vz) : quatBasis(vx, vy, vz, 1, 0, 0);
      out(P(a, b, 0), P(a, b, 1), P(a, b, 2), Math.max(lU * 0.66, s * 0.3), Math.max(lV * 0.66, s * 0.3), Math.max(0.02, s * thick),
        c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], c.light ? KIND.LIGHT : kind, move);
      if (out.due()) yield;
    }
  }
}

// --- Coconut palm ---------------------------------------------------------------------------------
// p = { x (chunk-local), y (base), d, H, lx, ld (lean per metre of height, in x and distance), seed }.
// The trunk curves: it leans out from the base and turns upward toward the crown.
function palmP(p, t) { const o = p.H * (1.4 * t - 0.4 * t * t); return [p.x + p.lx * o, p.y + p.H * t, p.d + p.ld * o]; }
// The crown: a dark core and 10-18 long fronds, each a rib (struts) with two drooping vanes of
// leaflets (flat splats either side of the rib, hanging down in a V), young fronds up, old ones
// drooping, now and then a dead one hanging brown; coconuts under it. Seen from any side the fronds
// stand out in 3D, so the crown keeps its shape across a pass.
function* coconutPalm(ctx, out, p, opts = {}) {
  const r = makeRng(p.seed);
  const d = p.d, H = p.H, kind = opts.kind != null ? opts.kind : KIND.TREE;
  const s = Math.max(0.035, detail(out, d, 1.0));
  const far = s > 0.7;
  const fk = opts.frondK || 1;
  if (out.n + (far ? 40 : 300) > out.limit) return;          // whole or not at all
  // trunk: a chain of struts, ringed, its lit (-x) side pale and its far side shaded
  const nT = clamp(Math.round(H / Math.max(0.9, s * 5)), 3, 14);
  const rt0 = Math.max(0.19 * (opts.thick || 1), s * 0.45), rt1 = Math.max(0.13 * (opts.thick || 1), s * 0.4);
  let a = palmP(p, 0);
  for (let i = 0; i < nT; i++) {
    const t = (i + 1) / nT, b = palmP(p, t), rr = lerp(rt0, rt1, t);
    const ring = (i & 1) ? 0.9 : 1.04;
    const c = mul3(C.palmTrunk, (0.78 + 0.28 * t) * ring);
    strut(out, a[0], a[1], -a[2], b[0], b[1], -b[2], rr, c, 1, 1, kind);
    if (!far) { const cs = mul3(c, 0.62); strut(out, a[0] + rr * 0.45, a[1], -(a[2] - rr * 0.2), b[0] + rr * 0.45, b[1], -(b[2] - rr * 0.2), rr * 0.6, cs, 1, 1, kind); }
    a = b;
  }
  if (out.due()) yield;
  const [tx, ty, td] = palmP(p, 1);
  // the crown's dark core, so the fronds radiate from a mass and not a point
  const core = mul3(C.frond, 0.42);
  out(tx, ty - 0.1, -td, Math.max(0.75, s), Math.max(0.55, s * 0.8), Math.max(0.75, s), core[0], core[1], core[2], 1, 0, 0, 0, 1, kind);
  out(tx, ty - 0.55, -td, 0.5, 0.45, 0.5, C.thatchDark[0], C.thatchDark[1], C.thatchDark[2], 1, 0, 0, 0, 1, kind);
  let nf = far ? 7 : d < 150 ? 13 + Math.floor(r() * 5) : 10;
  nf = Math.max(6, Math.round(nf * Math.min(1, 0.55 + 0.45 * out.density)));
  void nf;
  for (let f = 0; f < nf; f++) {
    const az = (f + 0.45 * r()) / nf * Math.PI * 2;
    const rank = r();
    const dead = rank > 0.9 && r() < 0.5;
    const e = dead ? -1.25 : lerp(0.95, -0.45, rank);
    const Lf = (3.4 + 1.6 * r()) * Math.pow(H / 12, 0.3) * fk * (dead ? 0.75 : 1);
    const g = dead ? 0.01 : (0.05 + 0.05 * r() + 0.06 * rank) / fk;
    const ca = Math.cos(az), sa = Math.sin(az);
    const ns = far ? 1 : clamp(Math.round(Lf / Math.max(0.5, s * 2.6)), 2, 7);
    const base = dead ? C.frondDead : mix3(C.frond, C.frondLit, clamp(0.55 - rank * 0.6 + 0.35 * (-ca) + 0.2 * r(), 0, 1));
    const ptAt = (L) => [tx + ca * L * Math.cos(e), ty + L * Math.sin(e) - g * L * L, td + sa * L * Math.cos(e)];
    for (let k = 0; k < ns; k++) {
      const L0 = Lf * k / ns, L1 = Lf * (k + 1) / ns, Lm = (L0 + L1) / 2;
      const p0 = ptAt(L0), p1 = ptAt(L1), pm = ptAt(Lm);
      const tH = Math.cos(e), tV = Math.sin(e) - 2 * g * Lm;
      const tl = Math.hypot(tH, tV);
      const t3 = [ca * tH / tl, tV / tl, -sa * tH / tl];          // splat space (z = -d)
      const lc = jitter(mul3(base, 0.85 + 0.25 * (1 - k / ns)), r, 0.06);
      // the rib
      strut(out, p0[0], p0[1], -p0[2], p1[0], p1[1], -p1[2], limb(far ? s * 0.4 : 0.04, d), mul3(lc, 0.8), 1, 1, kind);
      // the two vanes of leaflets, hanging down from the rib
      const sk = (k + 0.5) / ns;
      const lw = (0.95 - 0.5 * sk) * fk;
      const hang = dead ? 0.2 : 0.55 + 0.35 * sk;
      for (const sg of [-1, 1]) {
        // across the rib, horizontal, then turned down by `hang`
        let vx = -sa * sg * Math.cos(hang), vy = -Math.sin(hang), vz = -ca * sg * Math.cos(hang);
        const dt = vx * t3[0] + vy * t3[1] + vz * t3[2];
        vx -= dt * t3[0]; vy -= dt * t3[1]; vz -= dt * t3[2];
        const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
        const q = quatBasis(t3[0], t3[1], t3[2], vx, vy, vz);
        const up = vy > -0.5 ? 1 : 0.8;                          // the upper face of the vane catches the light
        const cc = mul3(lc, up * (sg > 0 ? 0.92 : 1.05));
        const hl = Math.max((Lf / ns) * 0.62, s * 0.5), hw = Math.max(lw * 0.5, s * 0.35);
        out(pm[0] + vx * hw, pm[1] + vy * hw, -pm[2] + vz * hw, hl, hw, Math.max(0.025, s * 0.1), cc[0], cc[1], cc[2], 1, q[0], q[1], q[2], q[3], kind);
      }
    }
    if (out.due()) yield;
  }
  if (!far && !opts.noNuts && r() < 0.85) {
    const nc = 3 + Math.floor(r() * 5);
    for (let k = 0; k < nc; k++) {
      const az = r() * Math.PI * 2;
      const c = r() < 0.6 ? C.coconut : [0.45, 0.33, 0.16];
      out(tx + Math.cos(az) * 0.42, ty - 0.45 - 0.25 * r(), -(td + Math.sin(az) * 0.42), 0.16, 0.18, 0.16, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    }
  }
}
// A palm descriptor from a world rng: leaning out toward the sea (away from the line) and sideways.
function palmDesc(r, x, y, d, seaward = 1, Hs = 1) {
  const H = (9 + 7 * r()) * Hs;
  const la = (r() - 0.5) * 2.2;
  const lean = (0.12 + 0.28 * r()) * (Hs > 1.5 ? 0.3 : 1);
  return { x, y, d, H, lx: Math.sin(la) * lean, ld: Math.abs(Math.cos(la)) * lean * seaward, seed: Math.floor(r() * 4294967295) };
}

// --- Jungle --------------------------------------------------------------------------------------
// A rainforest tree: a pale trunk and a crown of overlapping leaf masses round a dark solid core, so
// it is a mass from every side, not a cloud of loose splats. `flower` paints most of it in blossom.
//   o: { H, W, rng, col, kind, flower, n }
function* jungleTree(ctx, out, x, y0, d, o) {
  const r = o.rng, H = o.H, Wc = o.W, kind = o.kind != null ? o.kind : KIND.HEDGE;
  const rs = detail(out, d, 1.5);
  const n = o.n || clamp(Math.round((Wc * Wc * 0.9) / (rs * rs)), 24, (o.cap || 300) * out.density + 24);
  // a tree is drawn whole or not at all: one cut off by the band's prop budget would leave its core
  if (out.n + n * 1.05 > out.limit) return;
  const cy = y0 + H - Wc * 0.36;
  if (n > 40) {
    const tr = Math.max(0.2, H * 0.016);
    strut(out, x, y0, -d, x + (r() - 0.5) * 1.5, cy - Wc * 0.1, -d, tr, mul3(C.trunk, 0.8 + 0.2 * r()), segs(cy - y0, tr, 6), 1, kind);
    if (o.buttress) yield* buttress(out, x, y0, d, tr, 2.2 + 1.6 * r(), r);
  }
  // the core: few, large, dark, well inside the outline
  const core = mul3(o.col, 0.72);
  yield* blob(ctx, out, x, cy, d, Wc * 0.22, Wc * 0.18, Wc * 0.2, { n: Math.max(3, Math.round(n * 0.1)), size: Math.max(Wc * 0.14, rs), color: core, rng: r, kind, inner: 0.2, amb: 0.7, clump: 0 });
  const lumps = n < 30 ? 1 : 3 + Math.floor(r() * 3);
  const nl = Math.round(n * 0.9 / lumps);
  for (let i = 0; i < lumps; i++) {
    const a = (i / lumps) * Math.PI * 2 + r();
    const off = lumps === 1 ? 0 : Wc * 0.24;
    const lx = x + Math.cos(a) * off, ld = d + Math.sin(a) * off * 0.5, ly = cy + (i === 0 ? Wc * 0.12 : (r() - 0.45) * Wc * 0.2);
    const lr = Wc * (lumps === 1 ? 0.5 : 0.3 + 0.08 * r());
    let col = jitter(o.col, r, 0.12);
    if (o.flower && r() < 0.8) col = mix3(col, o.flower, 0.75);
    yield* blob(ctx, out, lx, ly, ld, lr, lr * 0.78, lr * 0.9, { n: nl, color: col, rng: r, kind, inner: 0.35, amb: 0.62, clump: 0.35 });
  }
}
// An emergent giant: a tall pale trunk with buttress roots and a few limbs, holding a wide, flat
// umbrella crown above the canopy.
function* giantTree(ctx, out, x, y0, d, r) {
  const H = 42 + 14 * r(), Wc = 22 + 10 * r(), kind = KIND.HEDGE;
  const tr = Math.max(0.6, H * 0.02), top = y0 + H - 6;
  const tc = mul3(C.trunk, 1.05);
  strut(out, x, y0, -d, x, top, -d, tr, tc, segs(top - y0, tr, 8), 1, kind);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + r();
    strut(out, x + Math.cos(a) * 3.2, y0, -(d + Math.sin(a) * 2.4), x, y0 + 5, -d, tr * 0.55, mul3(tc, 0.75), 3, 1, kind);
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + r();
    strut(out, x, top - 4, -d, x + Math.cos(a) * Wc * 0.35, top + 2, -(d + Math.sin(a) * Wc * 0.2), tr * 0.5, tc, 4, 1, kind);
  }
  if (out.due()) yield;
  const rs = detail(out, d, 1.5);
  const n = clamp(Math.round((Wc * Wc * 1.2) / (rs * rs)), 30, 500 * out.density + 30);
  const col = C.j[Math.floor(r() * 6)];
  yield* blob(ctx, out, x, top + 3, d, Wc * 0.36, 3.2, Wc * 0.3, { n: Math.round(n * 0.12), size: Math.max(Wc * 0.1, rs), color: mul3(col, 0.45), rng: r, kind, inner: 0.2, clump: 0 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r();
    yield* blob(ctx, out, x + Math.cos(a) * Wc * 0.25, top + 4 + r() * 2, d + Math.sin(a) * Wc * 0.15, Wc * 0.3, 3.5, Wc * 0.26, { n: Math.round(n * 0.22), color: jitter(col, r, 0.12), rng: r, kind, inner: 0.45, clump: 0.6 });
  }
}
// A banana plant: a green pseudostem and a fan of big, ragged leaves, each a blade of flat splats
// either side of a curving midrib, rising and then drooping, some torn into strips, the old ones
// yellowing.
function* bananaPlant(ctx, out, x, y0, d, r, opts = {}) {
  const H = (opts.H || 3.2 + 1.6 * r()), kind = opts.kind != null ? opts.kind : KIND.HEDGE;
  const s = Math.max(0.04, detail(out, d, 1.0));
  const st = y0 + H * 0.55;
  strut(out, x, y0, -d, x, st, -d, Math.max(0.13, s * 0.5), [0.32, 0.38, 0.16], 2, 1, kind);
  const nl = 6 + Math.floor(r() * 4);
  for (let k = 0; k < nl; k++) {
    const az = (k / nl) * Math.PI * 2 + r() * 0.6;
    const L = H * (0.6 + 0.25 * r());
    const old = r() < 0.12;
    const rise = old ? 0.45 : 1.0, droop = old ? 1.05 : 0.8;
    const ca = Math.cos(az), sa = Math.sin(az);
    const ns = clamp(Math.round(L / Math.max(0.4, s * 2.2)), 2, 5);
    const P = (f) => [x + ca * L * f, st + L * (rise * f - droop * f * f), d + sa * L * f * 0.9];
    const col = old ? mix3(C.banana, [0.46, 0.42, 0.16], 0.5) : jitter(mix3(C.banana, [0.36, 0.58, 0.14], r()), r, 0.1);
    const torn = r() < 0.5;
    for (let i = 0; i < ns; i++) {
      const f0 = i / ns, f1 = (i + 1) / ns, fm = (f0 + f1) / 2;
      const a = P(f0), b = P(f1), m = P(fm);
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = -(b[2] - a[2]);
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const bw = L * 0.2 * (0.45 + Math.sin(Math.PI * (0.15 + 0.8 * fm)));
      for (const sg of [-1, 1]) {
        if (torn && fm > 0.4 && r() < 0.35) continue;          // torn away in strips
        let vx = -sa * sg, vy = -0.35, vz = -ca * sg;
        const dt = vx * tx + vy * ty + vz * tz; vx -= dt * tx; vy -= dt * ty; vz -= dt * tz;
        const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
        const q = quatBasis(tx, ty, tz, vx, vy, vz);
        const c = shade(col, vx * 0.3, 0.8, -vz * 0.3 + 0.3, 0.62, 0.5);
        const hw = Math.max(bw * 0.5, s * 0.4) * (torn && fm > 0.5 ? 0.7 : 1);
        out(m[0] + vx * hw, m[1] + vy * hw, -m[2] + vz * hw, Math.max(tl * 0.62, s * 0.5), hw, Math.max(0.02, s * 0.08), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
      }
    }
    if (out.due()) yield;
  }
}
// A tree fern: a dark, slender trunk and a crown of arching, finely divided fronds.
function* treeFern(ctx, out, x, y0, d, r) {
  const H = 3 + 3.5 * r(), kind = KIND.HEDGE;
  const p = { x, y: y0, d, H, lx: (r() - 0.5) * 0.15, ld: (r() - 0.5) * 0.1, seed: Math.floor(r() * 4294967295) };
  const top = palmP(p, 1);
  strut(out, x, y0, -d, top[0], top[1], -top[2], 0.14, [0.18, 0.13, 0.09], 3, 1, kind);
  const s = Math.max(0.04, detail(out, d, 1.0));
  const nf = 9 + Math.floor(r() * 5);
  out(top[0], top[1], -top[2], 0.35, 0.25, 0.35, 0.12, 0.2, 0.06, 1, 0, 0, 0, 1, kind);
  for (let f = 0; f < nf; f++) {
    const az = (f + 0.4 * r()) / nf * Math.PI * 2, e = 0.5 - 0.6 * r(), L = 2 + 0.9 * r(), g = 0.12 + 0.06 * r();
    const ca = Math.cos(az), sa = Math.sin(az);
    const ns = clamp(Math.round(L / Math.max(0.35, s * 2.4)), 2, 5);
    const pt = (l) => [top[0] + ca * l * Math.cos(e), top[1] + l * Math.sin(e) - g * l * l, top[2] + sa * l * Math.cos(e)];
    for (let k = 0; k < ns; k++) {
      const l0 = L * k / ns, l1 = L * (k + 1) / ns, a = pt(l0), b = pt(l1), m = pt((l0 + l1) / 2);
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = -(b[2] - a[2]);
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const q = quatBasis(tx, ty, tz, -sa, 0.25, -ca);
      const c = jitter(mix3([0.2, 0.42, 0.1], [0.32, 0.52, 0.14], r()), r, 0.08);
      const hw = Math.max(0.42 * (1 - 0.6 * k / ns), s * 0.4);
      out(m[0], m[1], -m[2], Math.max(tl * 0.62, s * 0.5), hw, 0.03, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
}
// A liana hanging in a loop from a crown down toward the forest floor.
function liana(out, x, yTop, d, len, r) {
  const sw = (r() - 0.5) * 4, n = 6, rr = limb(0.05, d);
  let px = x, py = yTop;
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    const nx = x + sw * Math.sin(Math.PI * t), ny = yTop - len * t + 1.2 * Math.sin(Math.PI * t * 2) * (1 - t);
    strut(out, px, py, -d + 0.2, nx, ny, -d + 0.2, rr, [0.2, 0.2, 0.09], 1, 1, KIND.HEDGE);
    px = nx; py = ny;
  }
}
// A liana slung from one crown to the next in a sagging loop, now and then a passion flower on it.
function lianaLoop(out, ax, ay, ad, bx, by, bd, sag, r) {
  const n = 8, rr = limb(0.06, (ad + bd) / 2);
  let p = [ax, ay, ad];
  for (let k = 1; k <= n; k++) {
    const t = k / n, q = [lerp(ax, bx, t), lerp(ay, by, t) - sag * 4 * t * (1 - t), lerp(ad, bd, t) - 0.6 * Math.sin(Math.PI * t)];
    strut(out, p[0], p[1], -p[2], q[0], q[1], -q[2], rr, [0.22, 0.2, 0.1], 1, 1, KIND.HEDGE);
    if (k < n && r() < 0.2) ell(out, q[0], q[1] - 0.1, -(q[2] - 0.1), 0.16, 0.15, 0.04, 1, 0, 0,r() < 0.5 ? [0.6, 0.36, 0.72] : [0.78, 0.76, 0.74], KIND.OTHER, chorus(CH.ORCHID));
    p = q;
  }
}
// A leaf blade: flat splats along a midrib from a (splat space) along the unit direction t, length
// L and widest bw, its face turned by the unit vector v (across the blade). The midrib is paler.
function leafBlade(out, ax, ay, az, tx, ty, tz, vx, vy, vz, L, bw, col, ns, kind, d, rib = true) {
  const q = quatBasis(tx, ty, tz, vx, vy, vz), s = Math.max(0.04, 0.0012 * d);
  for (let i = 0; i < ns; i++) {
    const f = (i + 0.5) / ns, w = bw * (0.35 + 0.65 * Math.sin(Math.PI * (0.12 + 0.82 * f)));
    const c = mul3(col, 0.92 + 0.16 * (1 - f));
    out(ax + tx * L * f, ay + ty * L * f, az + tz * L * f, Math.max(L / ns * 0.62, s), Math.max(w * 0.5, s), Math.max(0.02, s * 0.1), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
  }
  if (rib && d < 90) strut(out, ax, ay, az + 0.02, ax + tx * L * 0.9, ay + ty * L * 0.9, az + tz * L * 0.9 + 0.02, limb(0.025, d), mul3(col, 1.35), 2, 1, kind);
}
// A heliconia clump: paddle leaves on long stalks fanning up and out, and the flower spikes, each a
// zigzag of waxy bracts (lobster claws): red tipped yellow, or orange, hanging (rostrata) or held
// up (bihai). The bracts are drawn twice life size, 0.3 to 0.5 m a head, in the chorus of their
// colour; the leaves answer as the plant's out does (its grove group). Now and then a hummingbird.
function* heliconia(ctx, out, x, y0, d, r) {
  const H = 2.6 + 1.6 * r(), K = KIND.HEDGE, z = -d;
  const leaf = jitter([0.2, 0.42, 0.1], r, 0.08);
  const nl = 5 + Math.floor(r() * 4);
  for (let k = 0; k < nl; k++) {
    const az = (k / nl) * Math.PI * 2 + r() * 0.5, ca = Math.cos(az), sa = Math.sin(az);
    const st = H * (0.35 + 0.25 * r()), ex = x + ca * 0.25, ez = z - sa * 0.25;
    strut(out, x, y0, z, ex, y0 + st, ez, limb(0.04, d), [0.24, 0.36, 0.12], 2, 1, K);
    const el = 0.9 + 0.4 * r(), L = H * 0.5;
    const tl = Math.hypot(ca * 0.5, el, sa * 0.5), tx = ca * 0.5 / tl, ty = el / tl, tz = -sa * 0.5 / tl;
    leafBlade(out, ex, y0 + st, ez, tx, ty, tz, -sa, 0, -ca, L, L * 0.3, leaf, 3, K, d);
  }
  const red = r() < 0.75, pend = r() < 0.5;
  const bc = red ? [0.8, 0.1, 0.06] : [0.8, 0.42, 0.06], tip = red ? [0.8, 0.7, 0.1] : [0.8, 0.66, 0.12];
  const g = chorus(red ? CH.HELI_RED : CH.HELI_ORANGE);
  const ns = 1 + Math.floor(r() * 3);
  for (let k = 0; k < ns; k++) {
    const fx = x + (r() - 0.5) * 1.2, fz = z + 0.4 + 0.4 * r(), top = y0 + H * (pend ? 0.85 : 0.75) + 0.3 * r();
    strutM(out, fx, y0, fz, fx, top, fz, limb(0.03, d), [0.3, 0.4, 0.14], 3, K);
    const nb = 6 + Math.floor(r() * 3), bl = 0.16;
    for (let b = 0; b < nb; b++) {
      const sg = b & 1 ? 1 : -1, yy = pend ? top - 0.12 - b * 0.15 : top + 0.1 + b * 0.13;
      const c = mix3(bc, tip, b === nb - 1 ? 0.7 : 0.15);
      ell(out, fx + sg * bl * 1.1, yy, fz + 0.05, bl * 1.6, bl * 0.55, bl * 0.5, sg, pend ? 0.5 : -0.5, 0.2, c, KIND.OTHER, g);
      ell(out, fx + sg * bl * 2.0, yy + (pend ? 0.05 : -0.05), fz + 0.08, bl * 0.4, bl * 0.25, bl * 0.25, sg, 0.8, 0, tip, KIND.OTHER, g);
    }
    if (k === 0 && r() < 0.3) hummingbird(out, fx + (r() < 0.5 ? -0.6 : 0.6), top + (pend ? -0.4 : 0.5), d - 0.4, r), tally('hummingbird', fx);
  }
  if (out.due()) yield;
}
// Torch ginger: canes of narrow leaves in a ladder, and beside them stalks topped with the torch,
// a waxy cone of pink-red bracts (twice life size) in its chorus group.
function* ginger(ctx, out, x, y0, d, r) {
  const K = KIND.HEDGE, z = -d, leaf = jitter([0.18, 0.38, 0.12], r, 0.08);
  const nc = 3 + Math.floor(r() * 3);
  for (let k = 0; k < nc; k++) {
    const cx = x + (r() - 0.5) * 1.6, cz = z + (r() - 0.5) * 0.8, H = 3 + 1.8 * r(), lean = (r() - 0.5) * 0.4;
    strut(out, cx, y0, cz, cx + lean, y0 + H, cz, limb(0.035, d), [0.26, 0.34, 0.14], 3, 1, K);
    for (let j = 0; j < 6; j++) {
      const f = 0.35 + 0.6 * j / 6, sg = j & 1 ? 1 : -1;
      const tl = Math.hypot(0.8, 0.35);
      leafBlade(out, cx + lean * f, y0 + H * f, cz, sg * 0.8 / tl, 0.35 / tl, 0.1, -0.35, sg * 0.8, 0, 0.9, 0.22, leaf, 2, K, d, false);
    }
  }
  const nt = 1 + Math.floor(r() * 3), tc = r() < 0.6 ? [0.8, 0.2, 0.28] : [0.8, 0.12, 0.1];
  for (let k = 0; k < nt; k++) {
    const tx = x + (r() - 0.5) * 2, tz = z + 0.5, th = 1.4 + 0.8 * r();
    strutM(out, tx, y0, tz, tx, y0 + th, tz, limb(0.025, d), [0.3, 0.32, 0.14], 2, K);
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * Math.PI * 2, rr = j < 5 ? 0.2 : 0.11, yy = y0 + th + (j < 5 ? 0.08 : 0.3);
      ell(out, tx + Math.cos(a) * rr, yy, tz + Math.sin(a) * rr * 0.7, 0.16, 0.2, 0.08, Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4, mul3(tc, j < 5 ? 0.9 : 1.05), KIND.OTHER, chorus(CH.GINGER));
    }
  }
  if (out.due()) yield;
}
// A bird-of-paradise plant: grey-green paddle leaves standing stiffly, and its flowers like the
// heads of birds, a green beak with an orange crest and a blue tongue, twice life size.
function* birdOfParadise(ctx, out, x, y0, d, r) {
  const K = KIND.HEDGE, z = -d, leaf = [0.24, 0.38, 0.22];
  const nl = 6 + Math.floor(r() * 4);
  for (let k = 0; k < nl; k++) {
    const az = (k / nl) * Math.PI * 2 + r(), ca = Math.cos(az), sa = Math.sin(az), st = 1.1 + 0.6 * r();
    const ex = x + ca * 0.3, ez = z - sa * 0.3;
    strut(out, x, y0, z, ex, y0 + st, ez, limb(0.03, d), [0.3, 0.4, 0.22], 2, 1, K);
    const tl = Math.hypot(ca * 0.3, 1, sa * 0.3);
    leafBlade(out, ex, y0 + st, ez, ca * 0.3 / tl, 1 / tl, -sa * 0.3 / tl, -sa, 0, -ca, 1.0, 0.34, leaf, 2, K, d);
  }
  const nf = 2 + Math.floor(r() * 3);
  for (let k = 0; k < nf; k++) {
    const fx = x + (r() - 0.5) * 1.4, fz = z + 0.5, fy = y0 + 1.5 + 0.6 * r(), dir = r() < 0.5 ? -1 : 1;
    strutM(out, fx, y0, fz, fx, fy, fz, limb(0.025, d), [0.3, 0.4, 0.22], 2, K);
    ell(out, fx + dir * 0.22, fy, fz, 0.3, 0.06, 0.06, dir, 0.1, 0, [0.3, 0.42, 0.3], KIND.OTHER, chorus(CH.BOP));
    for (let j = 0; j < 3; j++) ell(out, fx + dir * (0.12 + j * 0.06), fy + 0.18 + j * 0.03, fz + 0.03, 0.05, 0.2, 0.04, -dir * (0.4 - j * 0.3), 1, 0, [0.8, 0.5, 0.06], KIND.OTHER, chorus(CH.BOP));
    ell(out, fx + dir * 0.32, fy + 0.12, fz + 0.05, 0.1, 0.04, 0.03, dir, 1.2, 0, [0.16, 0.24, 0.72], KIND.OTHER, chorus(CH.BOP));
  }
  if (out.due()) yield;
}
// Elephant ears and philodendrons: three to six huge heart-shaped leaves on long stalks, dark and
// glossy with pale ribs, tipped down toward the window. 1.4 times life size.
function* elephantEar(ctx, out, x, y0, d, r) {
  const K = KIND.HEDGE, z = -d;
  const col = r() < 0.5 ? [0.16, 0.36, 0.1] : [0.1, 0.28, 0.1];
  const nl = 3 + Math.floor(r() * 4);
  for (let k = 0; k < nl; k++) {
    const az = -Math.PI / 2 + (r() - 0.5) * 2.6, ca = Math.cos(az), sa = Math.sin(az);    // mostly toward the window
    const st = 1.2 + 1.0 * r(), L = 1.6 + 0.9 * r();
    const bx = x + ca * 0.5, by = y0 + st, bz = z - sa * 0.5;
    strut(out, x, y0, z, bx, by, bz, limb(0.05, d), [0.3, 0.4, 0.16], 3, 1, K);
    // the blade hangs from the top of its stalk, tip down and out: two lobes and the point
    const dx = ca * 0.55, dy = -0.65, dz = -sa * 0.55, dl = Math.hypot(dx, dy, dz);
    const tx = dx / dl, ty = dy / dl, tz = dz / dl;
    const c = jitter(col, r, 0.06);
    const vx = -tz, vz = tx, vl = Math.hypot(vx, vz) || 1;
    leafBlade(out, bx, by, bz, tx, ty, tz, vx / vl, 0, vz / vl, L, L * 0.75, c, 3, K, d);
    for (const sg of [-1, 1]) ell(out, bx - tx * L * 0.12 + sg * vx / vl * L * 0.25, by - ty * L * 0.12 + 0.05, bz + sg * vz / vl * L * 0.25, L * 0.22, L * 0.2, 0.03, vx / vl, 0, vz / vl, mul3(c, 0.9), K);
  }
  if (out.due()) yield;
}
// A bromeliad on a trunk or a branch: a rosette of strap leaves with a red heart, twice life size.
function bromeliad(out, x, y, d, r) {
  const z = -(d - 0.1), n = 7, red = r() < 0.7;
  const lc = red ? [0.3, 0.42, 0.14] : [0.36, 0.46, 0.2], hc = red ? [0.8, 0.12, 0.1] : [0.8, 0.62, 0.1];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI + 0.2, ca = Math.cos(a), sa = Math.sin(a);
    ell(out, x + ca * 0.32, y + sa * 0.28, z + 0.05, 0.36, 0.08, 0.04, ca, sa * 0.8, 0.25, mul3(lc, 0.85 + 0.3 * sa), KIND.HEDGE);
  }
  ell(out, x, y + 0.12, z + 0.12, 0.16, 0.14, 0.08, 0, 1, 0, hc, KIND.HEDGE);
}
// A spray of orchids from a branch or a trunk: an arching stem and blossoms along it.
function orchidSpray(out, x, y, d, r) {
  const z = -(d - 0.15), dir = r() < 0.5 ? -1 : 1, L = 0.9 + 0.6 * r();
  const col = [[0.8, 0.78, 0.76], [0.7, 0.36, 0.72], [0.8, 0.66, 0.12], [0.8, 0.5, 0.62]][Math.floor(r() * 4)];
  strut(out, x, y, z, x + dir * L, y - L * 0.3, z, limb(0.015, d), [0.3, 0.36, 0.16], 2, 1, KIND.HEDGE);
  ell(out, x + dir * 0.2, y + 0.05, z, 0.3, 0.08, 0.04, dir, 0.3, 0.2, [0.24, 0.4, 0.14], KIND.HEDGE);
  for (let k = 0; k < 7; k++) {
    const f = 0.25 + 0.75 * k / 6;
    ell(out, x + dir * L * f, y - L * 0.3 * f * f - 0.06, z + 0.05, 0.12, 0.1, 0.04, 1, 0, 0, col, KIND.OTHER, chorus(CH.ORCHID));
  }
}
// A flowering shrub: hibiscus (big red, pink or yellow flowers, each a disc with a dark eye) or
// bougainvillea (a cascade of magenta over its green), the flowers in their chorus group.
function* floweringShrub(ctx, out, x, y0, d, r, kindOf) {
  const bs = detail(out, d, 1.3), w = 2.6 + 2 * r(), h = 1.8 + 1.4 * r();
  const bougain = kindOf === 'bougain';
  yield* blob(ctx, out, x, y0 + h * 0.45, d, w / 2, h * 0.55, w * 0.35, { n: clamp(Math.round(w * h * 1.4 / (bs * bs)), 8, 140), color: mul3(C.j[2], 0.8), rng: r, kind: KIND.HEDGE, inner: 0.45 });
  const fc = bougain ? [[0.74, 0.14, 0.46], [0.8, 0.26, 0.56]] : [[[0.8, 0.12, 0.1]], [[0.8, 0.4, 0.55]], [[0.8, 0.66, 0.1]]][Math.floor(r() * 3)];
  const g = chorus(bougain ? CH.BOUGAIN : fc[0][1] > 0.5 ? CH.YELLOW : CH.HIBISCUS);
  const nf = bougain ? 22 : 10 + Math.floor(r() * 6);
  for (let k = 0; k < nf; k++) {
    const a = r() * Math.PI, rr = 0.75 + 0.2 * r();
    const fx = x + Math.cos(a) * w * 0.5 * rr, fy = y0 + h * 0.45 + Math.sin(a) * h * 0.55 * rr, fd = d - w * 0.3 * (0.5 + 0.5 * r());
    const c = fc[Math.floor(r() * fc.length)];
    if (bougain) ell(out, fx, fy - 0.15, -fd, 0.34, 0.26, 0.12, 0, 1, 0.3, c, KIND.OTHER, g);
    else {
      ell(out, fx, fy, -fd, 0.26, 0.24, 0.05, 1, 0, 0, c, KIND.OTHER, g);
      ell(out, fx, fy, -(fd - 0.06), 0.07, 0.07, 0.03, 1, 0, 0, [0.4, 0.06, 0.08], KIND.OTHER, g);
    }
  }
  if (out.due()) yield;
}
// A fallen trunk on the forest floor: mossy bark, shelf fungi in orange and white, now and then an
// iguana basking on it.
function* fallenLog(ctx, out, x, y0, d, r) {
  const L = 5 + 4 * r(), rad = 0.35 + 0.25 * r(), a = (r() - 0.5) * 0.8;
  const ax = x - Math.cos(a) * L / 2, ad = d - Math.sin(a) * L / 2, bx = x + Math.cos(a) * L / 2, bd = d + Math.sin(a) * L / 2;
  strut(out, ax, y0 + rad * 0.8, -ad, bx, y0 + rad * 0.8, -bd, rad, [0.3, 0.24, 0.17], segs(L, rad, 8), 1, KIND.HEDGE);
  strut(out, ax, y0 + rad * 1.35, -(ad - 0.05), bx, y0 + rad * 1.35, -(bd - 0.05), rad * 0.45, [0.24, 0.34, 0.12], segs(L, rad * 0.45, 8), 1, KIND.HEDGE);
  for (let k = 0; k < 5; k++) {
    const t = 0.1 + 0.8 * r(), c = r() < 0.6 ? [0.8, 0.46, 0.12] : [0.78, 0.74, 0.66];
    ell(out, lerp(ax, bx, t), y0 + rad * (0.6 + 0.6 * r()), -(lerp(ad, bd, t) - rad * 0.9), 0.2, 0.05, 0.14, 1, 0, 0, c, KIND.HEDGE);
  }
  if (r() < 0.4) { iguana(out, x + (r() - 0.5) * L * 0.4, y0 + rad * 1.6, d - 0.1, r); tally('iguana', x); }
  if (out.due()) yield;
}
// Buttress roots: thin flared fins from the foot of a big trunk out over the ground.
function* buttress(out, x, y0, d, tr, h, r) {
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + r() * 0.8, reach = h * (0.7 + 0.4 * r());
    const fx = x + Math.cos(a) * reach, fz = -(d + Math.sin(a) * reach * 0.8);
    const c = mul3(C.trunk, 0.7 + 0.25 * Math.max(0, -Math.cos(a)) + 0.1 * Math.max(0, -Math.sin(a)));
    yield* patch(out, [x, y0, -d], [fx, y0, fz], [x, y0 + h, -d], [x + Math.cos(a) * tr, y0 + h * 0.15, -(d + Math.sin(a) * tr)], Math.max(0.4, 0.007 * d), () => c, KIND.HEDGE, r, 0.25);
  }
}
// A cecropia: a pale grey trunk, a few branches curving up like a candelabra, and at their tips
// umbrellas of big hand-shaped leaves, silvery beneath. Often a sloth hangs under a branch.
function* cecropia(ctx, out, x, y0, d, r, outA) {
  const H = 14 + 6 * r(), K = KIND.HEDGE, tc = [0.5, 0.49, 0.44];
  strut(out, x, y0, -d, x, y0 + H * 0.7, -d, limb(0.22, d), tc, segs(H * 0.7, 0.22, 6), 1, K);
  const nb = 3 + Math.floor(r() * 2);
  let slothDone = false;
  for (let k = 0; k < nb; k++) {
    const a = (k / nb) * Math.PI * 2 + r(), ca = Math.cos(a), sa = Math.sin(a), y1 = y0 + H * (0.55 + 0.12 * r());
    const ex = x + ca * 3.2, ez = d + sa * 2, ey = y1 + 1.4;
    const tx = x + ca * 3.8, tz = d + sa * 2.4, ty = y0 + H * (0.92 + 0.1 * r());
    strut(out, x, y1, -d, ex, ey, -ez, limb(0.12, d), tc, 3, 1, K);
    strut(out, ex, ey, -ez, tx, ty, -tz, limb(0.1, d), tc, 3, 1, K);
    // the umbrella: hand-shaped leaves radiating round the tip, drooping
    const bs = detail(out, d, 1.2);
    yield* blob(ctx, out, tx, ty - 0.2, tz, 2.0, 0.75, 1.7, { n: clamp(Math.round(9 / (bs * bs)), 8, 70), color: [0.22, 0.36, 0.14], rng: r, kind: K, inner: 0.3, clump: 0.5 });
    for (let j = 0; j < 6; j++) {
      const b = (j / 6) * Math.PI * 2 + r() * 0.4, cb = Math.cos(b), sb = Math.sin(b);
      const lc = r() < 0.5 ? [0.4, 0.48, 0.34] : [0.26, 0.42, 0.16];
      ell(out, tx + cb * 1.9, ty - 0.55, -(tz + sb * 1.5), 0.85, 0.5, 0.06, cb, -0.5, -sb, lc, K);
    }
    if (!slothDone && sa < 0 && r() < 0.6 && outA) {
      sloth(outA, lerp(x, ex, 0.6), lerp(y1, ey, 0.6) - 0.08, lerp(d, ez, 0.6) - 0.3, r);
      tally('sloth', x); slothDone = true;
    }
  }
  if (out.due()) yield;
}

// --- Buildings -----------------------------------------------------------------------------------
// A hut standing on a floor at yf: four walls with windows and a door, under a palm-thatch or tin
// roof, gabled (both slopes and both gable triangles) or hipped (four slopes). Every face a passing
// train sees is drawn, the front, the sunlit end and the shaded end in clearly different tones.
//   o: { w, dep, h, roof: 'gable'|'hip', tin, wall, yaw, lit (0..1), seed, s, kind, rng }
function* hut(ctx, out, x, yf, d, o) {
  const r = o.rng, w = o.w, dep = o.dep, h = o.h || 2.6;
  const yaw = o.yaw || 0, kind = o.kind != null ? o.kind : KIND.BUILDING;
  const s = o.s || Math.max(0.1, detail(out, d, 1.0));
  const ex = Math.cos(yaw), ez = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
  const Pt = (lx, ly, lz) => [x + ex * lx + fx * lz, yf + ly, -d + ez * lx + fz * lz];
  const wall = o.wall || C.bamboo, litShare = o.lit || 0;
  const lightOf = (i) => litShare > 0 && ((hashInts(o.seed || 1, i) & 1023) / 1023) < litShare;
  const win = [0.08, 0.07, 0.06], door = [0.16, 0.11, 0.08];
  const glow = lit(WARM);
  // walls: front, back, the two ends
  const faces = [
    [Pt(-w / 2, 0, dep / 2), [ex, 0, ez], w, [fx, fz], 0],
    [Pt(-w / 2, 0, -dep / 2), [ex, 0, ez], w, [-fx, -fz], 1],
    [Pt(-w / 2, 0, -dep / 2), [fx, 0, fz], dep, [-ex, -ez], 2],
    [Pt(w / 2, 0, -dep / 2), [fx, 0, fz], dep, [ex, ez], 3],
  ];
  for (const [o0, u, len, nrm, fi] of (o.noWalls ? [] : faces)) {
    const tone = faceTone(wall, nrm[0], nrm[1]);
    const nw = fi < 2 ? Math.max(1, Math.floor(len / 2.6)) : 1;
    yield* panel(out, o0, u, [0, 1, 0], len, h, s, (a, b) => {
      const y = b * h;
      if (y > h - 0.3) return mul3(tone, 0.55);                      // shadow under the eaves
      const f = a * nw, ix = f - Math.floor(f), col = Math.floor(f);
      if (fi === 0 && col === Math.floor(nw / 2) && ix > 0.3 && ix < 0.7 && y < 2.0) return door;
      if (ix > 0.3 && ix < 0.7 && y > 0.9 && y < 1.7) return lightOf(fi * 8 + col) ? glow : win;
      // woven or planked: faint horizontal courses
      return mul3(tone, 0.93 + 0.1 * ((Math.floor(y / 0.35) & 1)));
    }, kind, r);
  }
  // the roof
  const ov = 0.6, top = h + (o.roof === 'hip' ? dep * 0.62 : dep * 0.5);
  const rc = o.tin ? (o.rust ? C.rust : C.tin) : C.thatch;
  const tex = (a, b, nY) => {
    let c = shade(rc, 0, nY, 0.4, 0.6, 0.5);
    if (o.tin) c = mul3(c, 0.9 + 0.14 * ((Math.floor(a * w * 3) & 1)) * (1 - 0.3 * noise2(a * 6, b * 3, 9)));
    else c = mul3(c, 0.82 + 0.25 * noise2(a * w * 1.2, b * 7, o.seed & 255) - 0.12 * ((Math.floor(b * 7) & 1)));
    return b < 0.08 ? mul3(c, 0.7) : c;                                   // the shadowed eave edge
  };
  const E = [Pt(-w / 2 - ov, h - 0.15, dep / 2 + ov), Pt(w / 2 + ov, h - 0.15, dep / 2 + ov), Pt(-w / 2 - ov, h - 0.15, -dep / 2 - ov), Pt(w / 2 + ov, h - 0.15, -dep / 2 - ov)];
  if (o.roof === 'hip') {
    const rl = Math.max(0, (w - dep) / 2);
    const A = Pt(-rl, top, 0), Bq = Pt(rl, top, 0);
    yield* patch(out, E[0], E[1], A, Bq, s, (a, b) => tex(a, b, 0.75), kind, r);
    yield* patch(out, E[2], E[3], A, Bq, s, (a, b) => mul3(tex(a, b, 0.75), 0.82), kind, r);
    yield* patch(out, E[0], E[2], A, A, s, (a, b) => mul3(tex(a, b, 0.75), 1.08), kind, r);
    yield* patch(out, E[1], E[3], Bq, Bq, s, (a, b) => mul3(tex(a, b, 0.75), 0.7), kind, r);
  } else {
    const A = Pt(-w / 2 - ov, top, 0), Bq = Pt(w / 2 + ov, top, 0);
    yield* patch(out, E[0], E[1], A, Bq, s, (a, b) => tex(a, b, 0.7), kind, r);
    yield* patch(out, E[2], E[3], A, Bq, s, (a, b) => mul3(tex(a, b, 0.7), 0.8), kind, r);
    // the gable triangles at both ends
    for (const sg of [-1, 1]) {
      const tone = faceTone(o.tin ? wall : C.thatchDark, sg * ex, sg * ez);
      yield* patch(out, Pt(sg * w / 2, h, dep / 2), Pt(sg * w / 2, h, -dep / 2), Pt(sg * w / 2, top - 0.2, 0), Pt(sg * w / 2, top - 0.2, 0), s, () => tone, kind, r);
    }
    // the ridge
    strut(out, A[0], A[1] + 0.05, A[2], Bq[0], Bq[1] + 0.05, Bq[2], Math.max(0.1, s * 0.5), mul3(rc, 0.55), segs(w, s * 0.5, 8), 1, kind);
  }
}
// A stilt house in a clearing: posts, a floor a man's height up, a ladder, the hut, and often a line
// of washing in front of it. By night its windows glow.
function* stiltHouse(ctx, out, W, hs, x, d, night) {
  const r = makeRng(hs.seed);
  const s = Math.max(0.1, detail(out, d, 1.0));
  const y0 = W.H(hs.wx, d) - 0.2;
  const yf = y0 + hs.stilt;
  const yaw = hs.yaw, ex = Math.cos(yaw), ez = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
  const pr = limb(0.09, d), pc = C.post;
  for (const lx of [-0.5, 0, 0.5]) for (const lz of [-0.5, 0.5]) {
    const px = x + ex * lx * hs.w + fx * lz * hs.dep, pz = -d + ez * lx * hs.w + fz * lz * hs.dep;
    strut(out, px, y0, pz, px, yf, pz, pr, pc, 2, 1, KIND.BUILDING);
  }
  // the floor: a dark band of joists round the edge
  const ft = faceTone(C.plank, fx, fz);
  yield* panel(out, [x - ex * (hs.w / 2 + 0.3) + fx * (hs.dep / 2 + 0.3), yf - 0.3, -d + -ez * (hs.w / 2 + 0.3) + fz * (hs.dep / 2 + 0.3)], [ex, 0, ez], [0, 1, 0], hs.w + 0.6, 0.3, s, () => mul3(ft, 0.7), KIND.BUILDING, r);
  yield* hut(ctx, out, x, yf, d, { w: hs.w, dep: hs.dep, h: 2.5, roof: 'gable', tin: hs.tin, rust: hs.tin && r() < 0.5, wall: hs.wall, yaw, lit: night ? 0.7 : 0, seed: hs.seed, s, rng: r });
  // the ladder up to the door (a loose, rigid thing: MOVE.STILL)
  const lad = stillOut(out);
  const lx0 = x + fx * (hs.dep / 2 + 1.1), lz0 = -d + fz * (hs.dep / 2 + 1.1);
  for (const sg of [-0.35, 0.35]) strut(lad, lx0 + ex * sg, y0, lz0 + ez * sg, lx0 + ex * sg - fx * 1.0, yf, lz0 + ez * sg - fz * 1.0, limb(0.05, d), C.post, 2, 1, KIND.BUILDING);
  for (let k = 1; k < 4; k++) { const t = k / 4; strut(lad, lx0 - ex * 0.35 - fx * t, y0 + t * hs.stilt, lz0 - ez * 0.35 - fz * t, lx0 + ex * 0.35 - fx * t, y0 + t * hs.stilt, lz0 + ez * 0.35 - fz * t, limb(0.04, d), C.post, 1, 1, KIND.BUILDING); }
  if (night) yield* lamp(ctx, out, x + fx * (hs.dep / 2 + 0.2), yf + 2.2, d - fz * (hs.dep / 2 + 0.2), WARM, { size: 0.12, halo: 1, chase: false });
  if (hs.wash) yield* washing(out, x - ex * hs.w * 0.2, d - hs.dep / 2 - 4.5, W.H(hs.wx, d - hs.dep / 2 - 4.5), r);
}
// A line of washing on two posts: shirts, sarongs and towels that flutter (MOVE.FLAG).
function* washing(out, x, d, y0, r) {
  const span = 4 + 2 * r(), top = y0 + 1.9;
  strut(out, x - span / 2, y0, -d, x - span / 2, top + 0.1, -d, limb(0.05, d), C.post, 2, 1, KIND.OTHER);
  strut(out, x + span / 2, y0, -d, x + span / 2, top + 0.1, -d, limb(0.05, d), C.post, 2, 1, KIND.OTHER);
  strut(out, x - span / 2, top, -d, x + span / 2, top - 0.1, -d, limb(0.015, d), [0.25, 0.23, 0.2], 3, 1, KIND.OTHER);
  const n = 3 + Math.floor(r() * 4);
  const cols = [[0.78, 0.76, 0.72], [0.75, 0.2, 0.15], [0.2, 0.35, 0.65], [0.78, 0.62, 0.12], [0.3, 0.55, 0.35], [0.7, 0.35, 0.55]];
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n - 0.5 + (r() - 0.5) * 0.1, c = cols[Math.floor(r() * cols.length)];
    const hh = 0.35 + 0.45 * r(), ww = 0.25 + 0.2 * r();
    out(x + u * span, top - 0.05 - hh, -d, ww, hh, 0.03, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
  }
  if (out.due()) yield;
}
// An overwater bungalow: a thatched, hipped hut on a deck on stilts over the lagoon, with a ladder
// down into the water and, by night, lit windows and a lamp on the deck.
function* bungalow(ctx, out, x, d, r, night, side) {
  const s = Math.max(0.1, detail(out, d, 1.0));
  const yf = SEA + 2.1, w = 5.5 + 1.5 * r(), dep = 5 + r();
  const pr = limb(0.1, d);
  for (const lx of [-0.55, 0, 0.55]) for (const lz of [-0.55, 0.55]) strut(out, x + lx * (w + 2), SEA - 0.6, -(d - lz * (dep + 2)), x + lx * (w + 2), yf, -(d - lz * (dep + 2)), pr, C.post, 2, 1, KIND.BUILDING);
  // the deck: planks seen edge on, a broad veranda on the side facing the jetty
  yield* panel(out, [x - (w + 2) / 2, yf - 0.25, -(d - (dep + 2) / 2)], [1, 0, 0], [0, 1, 0], w + 2, 0.3, s, () => mul3(C.plank, 0.75), KIND.BUILDING, r);
  yield* panel(out, [x - (w + 2) / 2, yf, -(d - (dep + 2) / 2)], [1, 0, 0], [0, 0, -1], w + 2, dep + 2, s * 1.3, () => C.plank, KIND.BUILDING, r);
  yield* hut(ctx, out, x, yf, d, { w, dep, h: 2.6, roof: 'hip', wall: r() < 0.5 ? C.bamboo : WALLS[3], lit: night ? 0.8 : 0, seed: Math.floor(r() * 1e6), s, rng: r });
  if (night) yield* lamp(ctx, out, x + side * (w / 2 + 0.6), yf + 1.6, d - dep / 2 - 0.6, WARM, { size: 0.12, halo: 1, chase: false });
}
// A jetty running out from the beach with bungalows either side of it: boards on paired piles,
// a hand rope, lamps by night. Each band draws the pieces whose centres lie in it.
function* resort(ctx, out, W, site, dLo, dHi, night) {
  const x = site.wx - ctx.x0;
  if (x < -40 || x > ctx.length + 40) return;
  const r = makeRng(site.seed);
  const d0 = site.shore - 8, d1 = site.shore + site.len, yd = SEA + 2.0;
  const step = 3;
  for (let dd = d0; dd < d1; dd += step) {
    const dm = dd + step / 2;
    if (dm < dLo || dm >= dHi) continue;
    const s = Math.max(0.1, detail(out, dm, 1.0));
    const nb = Math.max(2, Math.round(step / (s * 1.3)));
    for (let k = 0; k < nb; k++) {
      const dk = dd + (k + 0.5) * step / nb;
      const yk = Math.max(yd, W.H(site.wx, dk) + 0.3);
      const c = jitter(C.plank, r, 0.08);
      out(x, yk, -dk, 1.15, 0.08, step / nb * 0.66, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
      out(x - 1.15, yk - 0.18, -dk, 0.06, 0.18, step / nb * 0.66, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, 1, 0, 0, 0, 1, KIND.BUILDING);
    }
    if (Math.round(dd / step) % 2 === 0) for (const sg of [-1, 1]) {
      strut(out, x + sg * 1.05, SEA - 0.6, -dd, x + sg * 1.05, yd + 0.9, -dd, limb(0.08, dm), C.post, 2, 1, KIND.BUILDING);
      strut(out, x + sg * 1.05, yd + 0.85, -dd, x + sg * 1.05, yd + 0.85, -(dd + step * 2), limb(0.025, dm), [0.45, 0.38, 0.26], 2, 1, KIND.BUILDING);
    }
    if (night && Math.round(dd / step) % 5 === 0) yield* lamp(ctx, out, x - 1.05, yd + 1.2, dd, WARM, { size: 0.1, halo: 1 });
    if (out.due()) yield;
  }
  for (const b of site.bungalows) {
    const bd = site.shore + b.off;
    if (bd < dLo || bd >= dHi) continue;
    const br = makeRng(b.seed);
    const bx = x + b.side * 9;
    yield* bungalow(ctx, out, bx, bd, br, night, -b.side);
    // a short boardwalk from the jetty to its deck
    const s = Math.max(0.1, detail(out, bd, 1.0));
    yield* panel(out, [Math.min(x, bx) + 1.1, yd, -(bd + 0.9)], [1, 0, 0], [0, 0, 1], 9 - 4.4, 1.8, s, () => C.plank, KIND.BUILDING, br);
  }
}
// A beach bar: an open pavilion of posts under a big hipped thatch, a counter, stools, a string of
// paper lanterns round the eaves (lit by night) and a few people.
function* beachBar(ctx, out, W, x, d, r, night) {
  const s = Math.max(0.1, detail(out, d, 1.0));
  const y0 = W.H(ctx.x0 + x, d) - 0.1;
  const w = 8 + 3 * r(), dep = 6 + r(), h = 2.7;
  const pr = limb(0.1, d);
  for (const lx of [-0.5, 0, 0.5]) for (const lz of [-0.5, 0.5]) strut(out, x + lx * w, y0, -(d - lz * dep), x + lx * w, y0 + h, -(d - lz * dep), pr, C.post, 2, 1, KIND.BUILDING);
  yield* hut(ctx, out, x, y0, d, { w, dep, h, roof: 'hip', wall: C.bamboo, s, rng: r, seed: 7, kind: KIND.BUILDING, noWalls: true });
  // the counter, open behind
  const ct = faceTone(C.bamboo, 0, 1);
  yield* panel(out, [x - w * 0.35, y0, -(d - dep * 0.2)], [1, 0, 0], [0, 1, 0], w * 0.7, 1.15, s, (a, b) => (b > 0.85 ? mul3(C.plank, 1.1) : mul3(ct, 0.9 + 0.12 * ((Math.floor(a * 18) & 1)))), KIND.BUILDING, r);
  for (const sg of [-1, 1]) yield* panel(out, [x + sg * w * 0.35, y0, -(d - dep * 0.2)], [0, 0, -1], [0, 1, 0], dep * 0.5, 1.15, s, () => faceTone(C.bamboo, sg, 0), KIND.BUILDING, r);
  const stools = stillOut(out);   // the stools are loose, rigid things: MOVE.STILL
  for (let k = 0; k < 4; k++) {
    const sx = x - w * 0.3 + k * w * 0.2;
    strut(stools, sx, y0, -(d - dep * 0.2 - 0.9), sx, y0 + 0.75, -(d - dep * 0.2 - 0.9), limb(0.04, d), [0.25, 0.2, 0.15], 1, 1, KIND.BUILDING);
    stools(sx, y0 + 0.78, -(d - dep * 0.2 - 0.9), 0.22, 0.05, 0.22, 0.6, 0.25, 0.15, 1, 0, 0, 0, 1, KIND.BUILDING);
  }
  // inside: bottles on a shelf, and a warm light by night
  if (night) yield* lamp(ctx, out, x, y0 + h - 0.4, d, WARM, { size: 0.16, halo: 1.6, chase: false });
  // the lanterns: a string sagging between the front posts
  const nlz = 7 + Math.floor(r() * 4);
  for (let k = 0; k < nlz; k++) {
    const u = (k + 0.5) / nlz, lx = x - w / 2 - 0.3 + u * (w + 0.6), ly = y0 + h - 0.35 - 0.35 * 4 * u * (1 - u);
    const lc = LANTERNS[(k + Math.floor(r() * 2)) % LANTERNS.length];
    if (night) {
      out(lx, ly, -(d - dep / 2 - 0.7), 0.17, 0.2, 0.17, lc[0], lc[1], lc[2], 1, 0, 0, 0, 1, KIND.LIGHT, B);
      out(lx, ly, -(d - dep / 2 - 0.65), 0.55, 0.55, 0.3, lc[0], lc[1], lc[2], 0.16, 0, 0, 0, 1, KIND.LIGHT, B);
    } else out(lx, ly, -(d - dep / 2 - 0.7), 0.17, 0.2, 0.17, lc[0] * 0.75, lc[1] * 0.75, lc[2] * 0.75, 1, 0, 0, 0, 1, KIND.OTHER, ST);   // (by day the lantern's body is rigid; lit at night it is a light)
  }
  strut(out, x - w / 2 - 0.3, y0 + h - 0.35, -(d - dep / 2 - 0.7), x + w / 2 + 0.3, y0 + h - 0.35, -(d - dep / 2 - 0.7), 0.015, [0.2, 0.18, 0.15], 4, 1, KIND.OTHER);
  // a few people at the counter and on the sand
  const np = 2 + Math.floor(r() * 3);
  for (let k = 0; k < np; k++) yield* person(out, x + (r() - 0.5) * w, y0, d - dep * 0.2 - 1.4 - r() * 3, r, {});
  if (out.due()) yield;
}
// A lighthouse on a rocky point: a white tower banded red, a dark gallery, the lantern room (lit by
// night) under a red cap, a keeper's hut, rocks round its foot. Drawn round its whole girth.
function* lighthouse(ctx, out, W, x, d, r, night) {
  const s = Math.max(0.12, detail(out, d, 1.0));
  const y0 = W.H(ctx.x0 + x, d) - 0.5;
  const H = 18 + 8 * r(), R0 = 2.4, R1 = 1.6;
  const rows = Math.max(6, Math.round(H / (s * 1.4))), cols = Math.max(8, Math.round(2 * Math.PI * R0 / (s * 1.4)));
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows, rr = lerp(R0, R1, t), y = y0 + t * H;
    const band = Math.floor(t * 5) % 2 === 1;
    for (let j = 0; j < cols; j++) {
      const a = (j + 0.5) / cols * Math.PI * 2, nx = Math.sin(a), nz = Math.cos(a);
      let c = band ? [0.72, 0.16, 0.12] : [0.8, 0.79, 0.76];
      c = shade(c, nx, 0.1, nz, 0.5, 0.6);
      const q = quatYaw(a);
      out(x + nx * rr, y, -d + nz * rr, Math.PI * rr / cols * 1.3, H / rows * 0.66, 0.08, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.BUILDING);
    }
    if (out.due()) yield;
  }
  // gallery, lantern room, cap
  const gy = y0 + H;
  for (let j = 0; j < 14; j++) {
    const a = (j + 0.5) / 14 * Math.PI * 2;
    out(x + Math.sin(a) * 2.3, gy + 0.1, -d + Math.cos(a) * 2.3, 0.6, 0.12, 0.15, 0.12, 0.12, 0.13, 1, 0, 0, 0, 1, KIND.BUILDING);
    const g = night ? [1, 0.92, 0.65] : [0.62, 0.66, 0.6];
    out(x + Math.sin(a) * 1.25, gy + 1.1, -d + Math.cos(a) * 1.25, 0.32, 0.8, 0.32, g[0], g[1], g[2], 1, 0, 0, 0, 1, night ? KIND.LIGHT : KIND.BUILDING);
    out(x + Math.sin(a) * 1.1, gy + 2.3, -d + Math.cos(a) * 1.1, 0.5, 0.35, 0.5, 0.62, 0.12, 0.1, 1, 0, 0, 0, 1, KIND.BUILDING);
  }
  if (night) {
    out(x, gy + 1.1, -d + 1.5, 2.6, 1.6, 1.0, 1, 0.92, 0.6, 0.22, 0, 0, 0, 1, KIND.LIGHT);
    out(x, gy + 1.1, -d + 1.6, 7, 4, 2, 1, 0.9, 0.6, 0.08, 0, 0, 0, 1, KIND.LIGHT);
  }
  yield* hut(ctx, out, x + 6, y0 + 0.4, d + 2, { w: 5, dep: 4, h: 2.6, roof: 'gable', tin: true, wall: [0.8, 0.78, 0.74], rng: r, s, seed: 3, lit: night ? 0.9 : 0 });
  for (let k = 0; k < 9; k++) {
    const a = r() * Math.PI * 2, rr = 4 + 5 * r(), R = 1.2 + 1.6 * r();
    // black volcanic boulders round the point: kit facetRock(), hard facets (they were soft blob()s)
    facetRock(out, x + Math.cos(a) * rr, y0, d + Math.sin(a) * rr * 0.6, R, R * 1.15, R * 0.8, { color: C.volcRock, rng: r, n: 250 });
    if (out.due()) yield;
  }
}
// A pier on piles with lamp posts, and a white inter-island ferry moored at its end.
function* pier(ctx, out, W, site, dLo, dHi, night) {
  const x = site.wx - ctx.x0;
  if (x < -60 || x > ctx.length + 60) return;
  const r = makeRng(site.seed);
  const d0 = site.shore - 6, d1 = site.shore + site.len, yd = SEA + 2.4;
  const step = 4;
  for (let dd = d0; dd < d1; dd += step) {
    const dm = dd + step / 2;
    if (dm < dLo || dm >= dHi) continue;
    const s = Math.max(0.12, detail(out, dm, 1.0));
    const nb = Math.max(2, Math.round(step / (s * 1.3)));
    for (let k = 0; k < nb; k++) {
      const dk = dd + (k + 0.5) * step / nb;
      const yk = Math.max(yd, W.H(site.wx, dk) + 0.3);
      out(x, yk, -dk, 1.7, 0.12, step / nb * 0.66, 0.55, 0.52, 0.46, 1, 0, 0, 0, 1, KIND.BUILDING);
      out(x - 1.7, yk - 0.3, -dk, 0.08, 0.3, step / nb * 0.66, 0.3, 0.29, 0.26, 1, 0, 0, 0, 1, KIND.BUILDING);
    }
    for (const sg of [-1, 1]) strut(out, x + sg * 1.5, SEA - 0.8, -dd, x + sg * 1.5, yd, -dd, limb(0.16, dm), [0.36, 0.34, 0.3], 2, 1, KIND.BUILDING);
    if (Math.round(dd / step) % 5 === 0) {
      strut(out, x + 1.5, yd, -dd, x + 1.5, yd + 4.2, -dd, limb(0.06, dm), [0.3, 0.3, 0.3], 2, 1, KIND.BUILDING);
      if (night) yield* lamp(ctx, out, x + 1.5, yd + 4.3, dd, WARM, { size: 0.12, halo: 1 });
    }
    if (out.due()) yield;
  }
  const fd = d1 + 7;
  if (fd >= dLo && fd < dHi) yield* ferry(ctx, out, x + 8, fd, r, night);
}
function* ferry(ctx, out0, x, d, r, night) {
  const out = stillOut(out0);   // a vessel: rigid, nothing on the beat (its lit windows keep their tag)
  const s = Math.max(0.12, detail(out, d, 1.0));
  const L = 30 + 10 * r(), Bm = 7;
  const hullC = [0.8, 0.79, 0.76], stripe = [[0.15, 0.3, 0.6], [0.7, 0.15, 0.12], [0.15, 0.45, 0.35]][Math.floor(r() * 3)];
  const K = KIND.BUILDING;
  // the hull: both long sides and the stern; a pointed bow at +x
  const hy0 = SEA - 0.3, hy1 = SEA + 2.6;
  for (const sg of [1, -1]) {
    const zc = -d + sg * Bm / 2;
    yield* patch(out, [x - L / 2, hy0, zc], [x + L / 2 - 4, hy0, zc], [x - L / 2, hy1, zc], [x + L / 2 - 4, hy1, zc], s, (a, b) => {
      const c = b > 0.55 && b < 0.72 ? stripe : b < 0.2 ? [0.3, 0.12, 0.1] : hullC;
      return faceTone(c, 0, sg);
    }, K, r);
    yield* patch(out, [x + L / 2 - 4, hy0, zc], [x + L / 2 + 2, hy0, -d], [x + L / 2 - 4, hy1, zc], [x + L / 2 + 3, hy1 + 0.4, -d], s, (a, b) => faceTone(b > 0.55 && b < 0.72 ? stripe : hullC, 0.7, sg * 0.7), K, r);
  }
  yield* patch(out, [x - L / 2, hy0, -d + Bm / 2], [x - L / 2, hy0, -d - Bm / 2], [x - L / 2, hy1, -d + Bm / 2], [x - L / 2, hy1, -d - Bm / 2], s, () => faceTone(hullC, -1, 0), K, r);
  // two decks of cabins with rows of windows, lit by night
  const glow = lit(WARM);
  for (let k = 0; k < 2; k++) {
    const l = L * (0.7 - 0.2 * k), y = hy1 + k * 2.4, xc = x - L * 0.08;
    for (const [o, u, len, nx, nz] of [[[xc - l / 2, y, -d + Bm * 0.42], [1, 0, 0], l, 0, 1], [[xc - l / 2, y, -d - Bm * 0.42], [1, 0, 0], l, 0, -1], [[xc - l / 2, y, -d - Bm * 0.42], [0, 0, 1], Bm * 0.84, -1, 0], [[xc + l / 2, y, -d - Bm * 0.42], [0, 0, 1], Bm * 0.84, 1, 0]]) {
      yield* panel(out, o, u, [0, 1, 0], len, 2.3, s, (a, b) => {
        const f = a * len / 1.6, ix = f - Math.floor(f);
        if (b > 0.4 && b < 0.75 && ix > 0.2 && ix < 0.8) return night && (hashInts(k, Math.floor(f), nz + 3) & 3) ? glow : [0.12, 0.16, 0.2];
        return faceTone(hullC, nx, nz);
      }, K, r);
    }
  }
  // funnel and mast
  yield* blob(ctx, out, x - L * 0.25, hy1 + 5.8, d, 0.9, 1.4, 0.9, { n: 14, color: stripe, rng: r, kind: K, inner: 0.2, clump: 0 });
  strut(out, x + L * 0.15, hy1 + 4.8, -d, x + L * 0.15, hy1 + 9, -d, limb(0.06, d), [0.3, 0.3, 0.3], 3, 1, K);
  if (night) {
    yield* lamp(ctx, out0, x + L * 0.15, hy1 + 9.1, d, [1, 0.95, 0.85], { size: 0.14, halo: 1, chase: false });
    yield* lamp(ctx, out0, x + L / 2 + 1, hy1 + 1, d - 1, [0.3, 1, 0.4], { size: 0.12, halo: 0.6, chase: false });
  }
}

// --- Boats ---------------------------------------------------------------------------------------
// A curved surface tiled with small splats: P(a, b) -> [x, y, z] for a, b in 0..1, nu by nv cells,
// each splat lying in the surface and about 0.66 of its cell (so neighbours overlap); colorAt(a, b)
// -> [r,g,b] or null. Hulls are drawn with it: a boat's side is a face, never one long splat (a
// splat shows to twice its scale, so one 3 m splat along a hull is a 12 m red haze, and the train's
// blur, about 0.55 m along x at any distance, adds to whatever length a splat already has).
function* sheet(out, P, nu, nv, colorAt, kind, move, thick = 0.03) {
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5) / nu, b = (j + 0.5) / nv;
      const c = colorAt(a, b);
      if (!c) continue;
      const p = P(a, b), pu0 = P(a - 0.5 / nu, b), pu1 = P(a + 0.5 / nu, b), pv0 = P(a, b - 0.5 / nv), pv1 = P(a, b + 0.5 / nv);
      const ux = pu1[0] - pu0[0], uy = pu1[1] - pu0[1], uz = pu1[2] - pu0[2], vx = pv1[0] - pv0[0], vy = pv1[1] - pv0[1], vz = pv1[2] - pv0[2];
      const lU = Math.hypot(ux, uy, uz), lV = Math.hypot(vx, vy, vz);
      const q = lU > 1e-5 ? quatBasis(ux, uy, uz, vx, vy, vz) : quatBasis(vx, vy, vz, 1, 0, 0);
      out(p[0], p[1], p[2], Math.max(lU * 0.66, 0.02), Math.max(lV * 0.66, 0.02), thick, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind, move);
      if (out.due()) yield;
    }
  }
}
// Colours for canoes: a hull, the stripe painted along it under the gunwale, and the sails that
// can go with it (never the hull's own colour: a red sail over a red hull read as one red smear).
const CANOE = [
  { hull: [0.26, 0.18, 0.11], stripe: [0.78, 0.72, 0.56], sails: [0, 1, 2] },     // tarred dark wood, a pale band
  { hull: [0.14, 0.3, 0.56], stripe: [0.8, 0.78, 0.7], sails: [0, 1, 2] },        // blue, white band
  { hull: [0.64, 0.17, 0.11], stripe: [0.78, 0.7, 0.18], sails: [0, 3] },         // red, yellow band
  { hull: [0.74, 0.72, 0.64], stripe: [0.16, 0.3, 0.58], sails: [1, 2] },         // white, blue band
  { hull: [0.15, 0.4, 0.33], stripe: [0.78, 0.74, 0.6], sails: [0, 1, 2] },       // green, pale band
];
const SAILS = [[0.78, 0.73, 0.6], [0.76, 0.58, 0.18], [0.66, 0.27, 0.13], [0.8, 0.78, 0.72]];   // cream, ochre, rust, white
// An outrigger canoe, drawn up on the sand (opts.beached) or afloat: a slim hull whose sheer line
// sweeps up to a raised point at each end, dark and shadowed below, the painted body, a pale band
// under a dark gunwale; the float on two booms with a stanchion down to it from each; a mast with a
// crab-claw sail (or, beached, a lowered sail furled along its yard); a shadow on the sand under it,
// or a dark waterline. Every face is many small splats short along x (sheet()), every spar a strut,
// all sized from distance; rigid (MOVE.STILL; a paddler afloat is MOVE.FLASH). y is the water (or
// sand) level. The splat count follows distance: about 600 at 50 m, a few dozen a kilometre out.
function* canoe(ctx, out, x, y, d, r, opts = {}) {
  const K = opts.kind != null ? opts.kind : KIND.OTHER, mv = opts.move != null ? opts.move : ST;
  const dir = r() < 0.5 ? -1 : 1, L = 5.5 + 2.5 * r();
  const P = CANOE[Math.floor(r() * CANOE.length)], hull = P.hull;
  const side = r() < 0.5 ? -1 : 1;            // the float's side: +1 toward the track
  const beached = !!opts.beached, z0 = -d;
  const sailUp = opts.sail || (beached ? r() < 0.45 : r() < 0.3);
  const sc = SAILS[P.sails[Math.floor(r() * P.sails.length)]];
  const fh = 4.2 + r(), paddle = !beached && opts.paddler !== false && r() < 0.75;
  // Shape: u -1..1 bow to stern. The keel runs level and curves up into the stems; the sheer rises
  // toward the ends and the stems meet it in a point well above the middle's gunwale.
  const hgt = 0.62, rise = 0.5, Bh = 0.34;
  const yb = beached ? y : y - 0.14;                       // afloat, the bottom is under the water
  const yk = (u) => yb + (hgt + rise - 0.06) * Math.pow(Math.max(0, (Math.abs(u) - 0.8) / 0.2), 1.6);
  const ys = (u) => yb + hgt + rise * Math.pow(Math.abs(u), 7);
  const wd = (u) => Bh * Math.pow(Math.max(0, 1 - u * u), 0.55);
  // Sizes from distance: rows a few pixels high; columns no finer than the blur resolves along x.
  const sp = Math.max(0.09, detail(out, d, 0.75));
  const nv = clamp(Math.round(hgt / sp), 2, 6), nu = clamp(Math.round(L / Math.max(0.28, sp * 1.3)), 6, 30);
  const dark = mul3(hull, 0.42), lower = mul3(hull, 0.68), cap = [0.2, 0.15, 0.1];
  const tone = (v) => (v < 0.22 ? dark : v < 0.42 ? lower : hull);
  for (const sg of [1, -1]) {
    // a side: from the keel (v 0) to the sheer (v 1), bellying out at the turn of the bilge
    yield* sheet(out, (a, v) => {
      const u = a * 2 - 1, w = wd(u) * (0.6 + 0.4 * Math.sin(Math.min(1, v * 1.6) * Math.PI / 2));
      return [x + dir * u * L / 2, yk(u) + (ys(u) - yk(u)) * v, z0 + sg * w];
    }, nu, nv, (a, v) => faceTone(tone(v), 0, sg), K, mv);
  }
  const cs = (L / nu) * 0.66, lr = limb(0.035, d);
  // the gunwale: the painted band just under it (a thin row of its own, so it stays a band at every
  // budget instead of taking a third of the side when the rows are few), a dark rail along each
  // sheer, and the dark inside of the hull seen over it
  if (d < 500) {
    const bh = Math.max(0.045, 0.0007 * d);
    for (const sg of [1, -1]) {
      const sc2 = faceTone(P.stripe, 0, sg);
      const sp3 = (u) => [x + dir * u * L / 2, yk(u) + (ys(u) - yk(u)) * 0.8, z0 + sg * (wd(u) + 0.02)];
      for (let i = 0; i < nu; i++) {
        const u = ((i + 0.5) / nu) * 2 - 1;
        if (Math.abs(u) > 0.94) continue;
        const p = sp3(u), a = sp3(u - 1 / nu), b = sp3(u + 1 / nu), q = quatBasis(b[0] - a[0], b[1] - a[1], b[2] - a[2], 0, 1, 0);
        out(p[0], p[1], p[2], Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.68, bh, 0.02, sc2[0], sc2[1], sc2[2], 1, q[0], q[1], q[2], q[3], K, mv);
      }
    }
    for (const sg of [1, -1]) strutRow(out, (u) => [x + dir * u * L / 2, ys(u) + 0.02, z0 + sg * wd(u)], nu, lr * 1.1, faceTone(cap, 0, sg), K, mv);
    for (let i = 0; i < nu; i++) {
      const u = ((i + 0.5) / nu) * 2 - 1;
      if (Math.abs(u) > 0.85) continue;
      out(x + dir * u * L / 2, ys(u) - 0.05, z0, cs, 0.02, wd(u) * 0.8, 0.14, 0.11, 0.08, 1, 0, 0, 0, 1, K, mv);
    }
  }
  // the raised ends: a stem post up each point, a shade darker, standing a little proud of the sheer
  for (const e of [1, -1]) {
    const tx = x + dir * e * L / 2;
    strutM(out, x + dir * e * L * 0.42, yb + 0.06, z0, tx + dir * e * 0.12, ys(e) + 0.1, z0, limb(0.05, d), mul3(hull, 0.7), 3, K, mv);
  }
  // the float: a slim log on the chosen side, pointed and lifted at its ends, lit above, dark below
  const D = 1.9, Lf = L * 0.62, rf = 0.15, fz = z0 + side * D, fy = (beached ? y : y - 0.04) + rf;
  const nf = clamp(Math.round(Lf / Math.max(0.28, sp * 1.3)), 4, 18), fc = [0.6, 0.56, 0.48];
  for (let i = 0; i < nf; i++) {
    const u = ((i + 0.5) / nf) * 2 - 1, k = Math.sqrt(Math.max(0.15, 1 - u * u * u * u)), lift = 0.12 * u * u * u * u;
    const fxp = x + dir * (u * Lf / 2 - 0.02 * L);
    out(fxp, fy + lift + rf * 0.35 * k, fz, (Lf / nf) * 0.62, rf * 0.55 * k, rf * k, ...faceTone(fc, 0, 1), 1, 0, 0, 0, 1, K, mv);
    out(fxp, fy + lift - rf * 0.4 * k, fz, (Lf / nf) * 0.62, rf * 0.5 * k, rf * k, ...mul3(fc, 0.5), 1, 0, 0, 0, 1, K, mv);
  }
  // the two booms: lashed across the top of the gunwales and out over the float, each with a pair
  // of stanchions down to it, so they stand clear of the hull against the sand or the water
  const bc = [0.5, 0.4, 0.27];
  for (const ub of [-0.26, 0.22]) {
    const bx = x + dir * ub * L, by = ys(ub) + 0.07;
    strutM(out, bx, by, z0 - side * wd(ub) * 1.4, bx, by - 0.04, fz + side * 0.2, lr * 1.4, bc, segs(D + 0.6, lr * 1.4, 10), K, mv);
    for (const o of [-0.16, 0.16]) strutM(out, bx + o, by - 0.04, fz, bx + o * 0.4, fy + rf * 0.6, fz, lr, mul3(bc, 0.7), 2, K, mv);
  }
  // under it: its shadow on the sand, or a dark waterline round it
  const sh = beached ? [0.42, 0.39, 0.33] : [0.05, 0.2, 0.25], so = beached ? 0.8 : 0.55;
  if (beached || y < SEA + 0.5) for (let i = 0; i < nu; i++) {
    const u = ((i + 0.5) / nu) * 2 - 1;
    if (Math.abs(u) > 0.92) continue;
    out(x + dir * u * L / 2 + 0.2, (beached ? y : SEA) + 0.03, z0 - 0.1, cs * 1.1, 0.02, wd(u) * 1.15 + 0.12, sh[0], sh[1], sh[2], so, 0, 0, 0, 1, beached ? KIND.GROUND : K, mv);
  }
  if (beached) for (let i = 0; i < nf; i++) {
    const u = ((i + 0.5) / nf) * 2 - 1;
    out(x + dir * (u * Lf / 2 - 0.02 * L) + 0.15, y + 0.03, fz - 0.06, (Lf / nf) * 0.66, 0.02, rf * 1.3, sh[0], sh[1], sh[2], so, 0, 0, 0, 1, KIND.GROUND, mv);
  }
  if (paddle) yield* person(out, x - dir * L * 0.15, yb + 0.38, d, r, { sit: true, kind: K });
  // the mast a little forward of the middle, and the crab-claw sail: two spars from its foot
  // spreading up and back, the sail between them. Beached and not sailing: the sail is down, rolled
  // along its yard, which lies from the mast's foot along the hull.
  const fx = x + dir * L * 0.1, foot = ys(0.2) - 0.25, mc = [0.38, 0.3, 0.2];
  if (sailUp) {
    const h = fh;
    strutM(out, fx, foot, z0, fx - dir * 1.2, y + h, z0, limb(0.04, d), mc, segs(h, limb(0.04, d), 6), K, mv);
    strutM(out, fx, foot, z0, fx - dir * 3.0, y + h * 0.55, z0, limb(0.04, d), mc, segs(3.5, limb(0.04, d), 6), K, mv);
    yield* patch(out, [fx, y + 0.9, z0], [fx - dir * 1.15, y + h - 0.2, z0], [fx, y + 0.9, z0], [fx - dir * 2.8, y + h * 0.58, z0], Math.max(0.2, detail(out, d, 1.0)), () => faceTone(sc, 0, 1), K, r, 0.12, mv);
  } else if (beached) {
    strutM(out, fx, foot, z0, fx, ys(0) + 1.6, z0, limb(0.045, d), mc, 3, K, mv);
    const ax = fx, ay = ys(0) + 0.15, bxs = fx - dir * L * 0.5, bys = ys(0.55) + 0.12;
    strutM(out, ax, ay, z0 + 0.05, bxs, bys, z0 + 0.05, limb(0.09, d), faceTone(sc, 0, 1), segs(L * 0.5, limb(0.09, d), 10), K, mv);
    strutM(out, ax, ay - 0.08, z0 + 0.09, bxs, bys - 0.07, z0 + 0.09, limb(0.04, d), mul3(sc, 0.6), segs(L * 0.5, limb(0.05, d), 10), K, mv);
  }
  if (out.due()) yield;
}
// A row of short struts along a curve c(u), u -1..1, in n pieces: a rail or a gunwale.
function strutRow(out, c, n, rr, col, kind, move) {
  for (let i = 0; i < n; i++) {
    const a = c((i / n) * 2 - 1), b = c(((i + 1) / n) * 2 - 1);
    strutM(out, a[0], a[1], a[2], b[0], b[1], b[2], rr, col, 1, kind, move);
  }
}
// A fishing boat: a painted plank hull with an upswept bow, a small cabin, a mast and now and then a
// sail; a lamp on the mast by night.
function* fishingBoat(ctx, out, x, y, d, r, night, opts = {}) {
  const K = opts.kind != null ? opts.kind : KIND.OTHER, mv = opts.move != null ? opts.move : ST;
  const dir = r() < 0.5 ? -1 : 1, L = 8 + 4 * r(), Bm = 2.4;
  const body = [[0.2, 0.42, 0.62], [0.75, 0.74, 0.7], [0.62, 0.18, 0.12], [0.2, 0.5, 0.4]][Math.floor(r() * 4)];
  const trim = [[0.78, 0.62, 0.12], [0.75, 0.74, 0.7], [0.2, 0.3, 0.55]][Math.floor(r() * 3)];
  // the hull's two sides: a dark boot top at the waterline, the painted body, a pale gunwale, rising
  // to the bow; then the bow and transom ends
  const hs = Math.max(0.2, detail(out, d, 1.0));
  for (const sg of [1, -1]) {
    const zc = -d + sg * Bm / 2;
    yield* patch(out, [x - dir * L / 2, y - 0.1, zc], [x + dir * (L / 2 - 1.2), y - 0.1, zc], [x - dir * L / 2, y + 1.1, zc], [x + dir * (L / 2 - 1.2), y + 1.35, zc], hs, (a, b) => {
      const c = b < 0.2 ? [0.12, 0.1, 0.1] : b > 0.8 ? trim : body;
      return faceTone(c, 0, sg);
    }, K, r, 0.12, mv);
    yield* patch(out, [x + dir * (L / 2 - 1.2), y - 0.1, zc], [x + dir * (L / 2 + 0.6), y + 0.3, -d], [x + dir * (L / 2 - 1.2), y + 1.35, zc], [x + dir * (L / 2 + 1.0), y + 1.9, -d], hs, (a, b) => faceTone(b < 0.2 ? [0.12, 0.1, 0.1] : b > 0.8 ? trim : body, 0.6 * dir, sg * 0.8), K, r, 0.12, mv);
  }
  yield* patch(out, [x - dir * L / 2, y - 0.1, -d + Bm / 2], [x - dir * L / 2, y - 0.1, -d - Bm / 2], [x - dir * L / 2, y + 1.1, -d + Bm / 2], [x - dir * L / 2, y + 1.1, -d - Bm / 2], hs, () => faceTone(body, -dir, 0), K, r, 0.12, mv);
  // the ripple round it (not under a boat in the air): a row of short flat splats, not one long one
  // (a single splat L long shows as a pale haze twice the boat's length)
  if (y < SEA + 0.5) for (let i = 0; i < 8; i++) {
    const u = (i + 0.5) / 8 - 0.5;
    out(x + u * L * 1.05, y + 0.02, -d, L * 0.09, 0.03, Bm * 0.75 * Math.sqrt(1 - 3 * u * u), 0.72, 0.8, 0.78, 0.6, 0, 0, 0, 1, KIND.GROUND);
  }
  // the cabin: a white box of small splats (four walls and a roof in the trim colour) with a dark
  // window on the side facing the line. One splat per wall had shown as a soft white cloud.
  const cx = x - dir * L * 0.15, cw = 1.2, cdz = 0.9, cy0 = y + 1.05, cy1 = y + 2.4, wc = [0.78, 0.76, 0.7];
  for (const [ax, az, bx, bz, nx, nz] of [[-cw, cdz, cw, cdz, 0, 1], [-cw, -cdz, cw, -cdz, 0, -1], [-cw, -cdz, -cw, cdz, -1, 0], [cw, -cdz, cw, cdz, 1, 0]]) {
    const win = nz > 0;
    yield* patch(out, [cx + ax, cy0, -d + az], [cx + bx, cy0, -d + bz], [cx + ax, cy1, -d + az], [cx + bx, cy1, -d + bz], hs, (a, b) => (win && b > 0.5 && b < 0.82 && Math.abs(a - 0.5 - 0.25 * dir) < 0.17 ? [0.12, 0.15, 0.2] : faceTone(wc, nx, nz)), K, r, 0.12, mv);
  }
  yield* patch(out, [cx - cw - 0.15, cy1 + 0.04, -d + cdz + 0.15], [cx + cw + 0.15, cy1 + 0.04, -d + cdz + 0.15], [cx - cw - 0.15, cy1 + 0.04, -d - cdz - 0.15], [cx + cw + 0.15, cy1 + 0.04, -d - cdz - 0.15], hs, () => trim, K, r, 0.12, mv);
  const mx = x + dir * L * 0.2, mh = 6 + 2 * r();
  strutM(out, mx, y + 1, -d, mx, y + mh, -d, limb(0.06, d), [0.35, 0.3, 0.24], 4, K, mv);
  if (opts.sail || r() < 0.4) {
    const sc = [[0.78, 0.74, 0.64], [0.66, 0.3, 0.14], [0.7, 0.55, 0.3]][Math.floor(r() * 3)];
    yield* patch(out, [mx - dir * 0.2, y + 1.8, -d], [mx - dir * L * 0.45, y + 1.6, -d], [mx - dir * 0.2, y + mh - 0.3, -d], [mx - dir * L * 0.35, y + mh * 0.75, -d], Math.max(0.25, detail(out, d, 1.0)), () => faceTone(sc, 0, 1), K, r, 0.12, mv);
  }
  if (night) {
    out(mx, y + mh * 0.7, -d, 0.12, 0.12, 0.12, 1, 0.9, 0.62, 1, 0, 0, 0, 1, KIND.LIGHT, B);
    out(mx, y + mh * 0.7, -(d - 0.1), 0.5, 0.5, 0.3, 1, 0.9, 0.62, 0.16, 0, 0, 0, 1, KIND.LIGHT, B);
  }
  if (r() < 0.7) yield* person(out, x + dir * L * 0.25, y + 0.9, d, r, { kind: K });
  if (out.due()) yield;
}

// --- People and animals (about 1.3 times life size, so they read from 50-100 m) ---------------------
const CLOTH = [[0.78, 0.76, 0.7], [0.72, 0.2, 0.14], [0.2, 0.32, 0.6], [0.78, 0.6, 0.14], [0.25, 0.5, 0.35], [0.62, 0.3, 0.5], [0.12, 0.12, 0.14]];
const SKIN = [[0.42, 0.28, 0.18], [0.32, 0.2, 0.13], [0.5, 0.35, 0.24]];
// A person standing (or sitting): legs, a torso, arms and a head; opts: { h, arms ('up', 'cast',
// 'carry'), sit, hat, kind, move, cloth }. Legs and arms are struts, the rest shaped splats.
function* person(out, x, y0, d, r, opts = {}) {
  tally('person', x);
  const K = opts.kind != null ? opts.kind : KIND.OTHER, mv = opts.move != null ? opts.move : F;
  const hgt = (opts.h || 1.65 + 0.15 * r()) * 1.3, z = -d;
  const cl = opts.cloth || CLOTH[Math.floor(r() * CLOTH.length)], sk = SKIN[Math.floor(r() * SKIN.length)];
  const lr = limb(0.07 * hgt / 1.7, d);
  const hip = opts.sit ? y0 + 0.25 * hgt : y0 + 0.5 * hgt;
  if (!opts.sit) {
    const sp = 0.1 * hgt;
    strutM(out, x - sp * 0.5, hip, z, x - sp, y0 + 0.02, z, lr * 1.2, mul3(cl, 0.55), 2, K, mv);
    strutM(out, x + sp * 0.5, hip, z, x + sp, y0 + 0.02, z, lr * 1.2, mul3(cl, 0.5), 2, K, mv);
  } else ell(out, x, y0 + 0.1 * hgt, z, 0.28 * hgt, 0.07 * hgt, 0.12 * hgt, 1, 0, 0, mul3(cl, 0.55), K, mv);
  const ty = hip + 0.17 * hgt;
  ell(out, x, ty, z, 0.17 * hgt, 0.13 * hgt, 0.09 * hgt, 0, 1, 0, cl, K, mv);
  const hy = hip + 0.43 * hgt;
  ell(out, x, hy, z, 0.065 * hgt, 0.07 * hgt, 0.065 * hgt, 0, 1, 0, sk, K, mv);
  if (opts.hat) ell(out, x, hy + 0.05 * hgt, z, 0.16 * hgt, 0.025 * hgt, 0.16 * hgt, 1, 0, 0, [0.74, 0.64, 0.42], K, mv);
  const sh = hip + 0.31 * hgt, ar = lr;
  const arms = opts.arms;
  for (const sg of [-1, 1]) {
    let ex, ey;
    if (arms === 'up') { ex = x + sg * 0.22 * hgt; ey = sh + 0.38 * hgt; }
    else if (arms === 'cast') { ex = x + 0.4 * hgt; ey = sh + (sg > 0 ? 0.15 : 0.05) * hgt; }
    else if (arms === 'carry') { ex = x + sg * 0.05 * hgt; ey = sh + 0.32 * hgt; }
    else { ex = x + sg * 0.12 * hgt; ey = sh - 0.34 * hgt; }
    strutM(out, x + sg * 0.1 * hgt, sh, z, ex, ey, z + 0.05, ar, sk, 2, K, mv);
  }
  if (out.due()) yield;
}
// Children playing in the shallows: up to the knees in the lagoon, arms up, splashing.
function* children(ctx, out, x, d, r) {
  const n = 2 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const cx = x + (r() - 0.5) * 7, cd = d + (r() - 0.5) * 4;
    yield* person(out, cx, SEA - 0.35, cd, r, { h: 1.0 + 0.3 * r(), arms: r() < 0.6 ? 'up' : null });
    for (let j = 0; j < 3; j++) out(cx + (r() - 0.5) * 1.2, SEA + 0.2 + 0.4 * r(), -(cd - 0.3), 0.18 + 0.15 * r(), 0.25 + 0.2 * r(), 0.12, 0.8, 0.8, 0.8, 0.8, 0, 0, 0, 1, KIND.OTHER, B);
    out(cx, SEA + 0.03, -cd, 0.9, 0.04, 0.6, 0.72, 0.8, 0.78, 0.8, 0, 0, 0, 1, KIND.GROUND);      // the ripple ring
  }
  if (r() < 0.6) out(x + (r() - 0.5) * 4, SEA + 1.2 + r(), -d, 0.2, 0.2, 0.2, 0.78, 0.6, 0.12, 1, 0, 0, 0, 1, KIND.OTHER, ST);   // a ball in the air
}
// A fisherman knee-deep in the lagoon casting a round net: the net opens in the air in front of him
// as a ring of weighted edge with lines running back to his hands.
function* netCaster(ctx, out, x, d, r) {
  const y0 = SEA - 0.45, dir = r() < 0.5 ? -1 : 1;
  yield* person(out, x, y0, d, r, { arms: 'cast', hat: r() < 0.5, cloth: [0.2, 0.3, 0.5] });
  const hx = x + dir * 0.65, hy = y0 + 1.9;
  const cx = x + dir * 3.2, cy = SEA + 1.3 + 0.8 * r(), R = 1.7 + 0.5 * r();
  const nc = 12, nr = limb(0.02, d), col = [0.3, 0.28, 0.22];
  for (let k = 0; k < nc; k++) {
    const a0 = (k / nc) * Math.PI * 2, a1 = ((k + 1) / nc) * Math.PI * 2;
    const p0 = [cx + Math.cos(a0) * R, cy + Math.sin(a0) * R * 0.25, -(d + Math.sin(a0) * R * 0.9)];
    const p1 = [cx + Math.cos(a1) * R, cy + Math.sin(a1) * R * 0.25, -(d + Math.sin(a1) * R * 0.9)];
    strutM(out, p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], nr * 1.6, col, 1, KIND.OTHER, ST);
    if (k % 2 === 0) strutM(out, hx, hy, -d, p0[0], p0[1], p0[2], nr, col, 2, KIND.OTHER, ST, 0.7);
  }
  out(x, SEA + 0.03, -d, 1.1, 0.04, 0.8, 0.72, 0.8, 0.78, 0.8, 0, 0, 0, 1, KIND.GROUND);
}
// Nets hung to dry on a line between poles at the back of the beach: strands draped in a sag,
// fluttering in the breeze, floats along the top.
function* dryingNets(ctx, out, W, x, d, r) {
  const y0 = W.H(ctx.x0 + x, d) - 0.1, span = 8 + 6 * r(), np = 3;
  const col = [[0.2, 0.36, 0.42], [0.42, 0.3, 0.2], [0.3, 0.42, 0.24]][Math.floor(r() * 3)];
  for (let k = 0; k < np; k++) strut(out, x - span / 2 + k * span / (np - 1), y0, -d, x - span / 2 + k * span / (np - 1), y0 + 2.6, -d, limb(0.06, d), C.post, 2, 1, KIND.OTHER);
  // the net hangs in separate folds (thin strands with gaps between), never as a sheet
  const ns = Math.round(span / 0.6);
  strut(out, x - span / 2, y0 + 2.45, -d, x + span / 2, y0 + 2.45, -d, limb(0.02, d), [0.25, 0.22, 0.18], 4, 1, KIND.OTHER);
  for (let k = 0; k < ns; k++) {
    const u = (k + 0.5) / ns, xx = x - span / 2 + u * span;
    const top = y0 + 2.45, len = 1.3 + 0.6 * r(), sw = (r() - 0.5) * 0.3;
    strutM(out, xx, top, -d, xx + sw, top - len, -(d + 0.05), limb(0.05, d), mul3(col, 0.8 + 0.3 * r()), 3, KIND.OTHER, MOVE.FLAG);
    if (k % 2 === 0) out(xx, top, -(d - 0.05), 0.09, 0.09, 0.09, 0.78, 0.55, 0.12, 1, 0, 0, 0, 1, KIND.OTHER);
  }
  if (out.due()) yield;
}
// A hammock slung between two palm trunks: a sagging cloth in stripes on short ropes.
function* hammock(out, a, b, d, r) {
  const n = 7, sag = 0.7;
  const cols = [[0.72, 0.2, 0.14], [0.78, 0.62, 0.14], [0.2, 0.42, 0.6], [0.75, 0.74, 0.7]];
  const c0 = cols[Math.floor(r() * 4)], c1 = cols[Math.floor(r() * 4)];
  strutM(out, a[0], a[1], -a[2], lerp(a[0], b[0], 0.15), a[1] - sag * 0.6, -lerp(a[2], b[2], 0.15), limb(0.02, d), [0.3, 0.28, 0.22], 2, KIND.OTHER);
  strutM(out, b[0], b[1], -b[2], lerp(a[0], b[0], 0.85), b[1] - sag * 0.6, -lerp(a[2], b[2], 0.85), limb(0.02, d), [0.3, 0.28, 0.22], 2, KIND.OTHER);
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.7;
  for (let k = 0; k < n; k++) {
    const t = 0.15 + 0.7 * (k + 0.5) / n;
    const px = lerp(a[0], b[0], t), pz = lerp(a[2], b[2], t), py = lerp(a[1], b[1], t) - sag * (0.6 + 1.6 * t * (1 - t));
    const c = k % 2 ? c0 : c1;
    out(px, py, -pz, L / n * 0.7, 0.08, 0.45, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
  }
  if (out.due()) yield;
}
// A frigatebird soaring (black, long angled wings, forked tail) or a pelican flying low (heavy body,
// broad wings, long pale bill). They fly (MOVE.FLY): `dir` is the way their flight cell goes, from
// kit flightCell(), and their wings are drawn up, to be flapped by the shader.
// Frigatebirds soar (FLIGHT.SOAR: wings held, two slow beats now and then); pelicans and herons
// beat steadily (FLIGHT.STEADY), so they keep within 84 m of the track. A heron flies with its
// neck folded back and its legs trailing.
function* seabird(out, x, y, d, r, type, dir) {
  const K = KIND.OTHER, z = -d, qd = Q_ID;
  tally(type, x);
  // (each as large as it was drawn before, tip to tip; the bodies were one splat nearly as long as
  // the span, the pelican's 1.4 m thick, under thick round wings: now flier() below)
  if (type === 'frigate') {
    const FL = FLIGHT.SOAR;
    flier(out, x, y, z, dir, SEA_FLY.frigate, FL);
    // now and then a male, his red throat pouch blown up
    if (r() < 0.3) flyBody(out, x + dir * 0.32, y - 0.1, z + 0.02, 0.16, 0.12, [0.78, 0.12, 0.08], qd, K, FL);
  } else if (type === 'heron') flier(out, x, y, z, dir, SEA_FLY.heron, FLIGHT.STEADY);
  else flier(out, x, y, z, dir, SEA_FLY.pelican, FLIGHT.STEADY);
}
// span and len (bill to tail) in metres as drawn.
const SEA_FLY = {
  // a magnificent frigatebird: black, long narrow wings crooked at the wrist and swept back, a long
  // deep fork to the tail, a pale hooked bill
  frigate: { span: 5.1, len: 2.1, chord: 0.17, sweep: 0.34, tail: 'fork', pose: 'glide', dh: 0.02, m: 0.12, lam: 0.35, bw: 0.12, body: [0.08, 0.08, 0.09], bill: [0.5, 0.48, 0.46], billL: 0.1, wing: [0.08, 0.08, 0.09], hand: [0.06, 0.06, 0.07], tip: [0.05, 0.05, 0.06] },
  // a grey heron: neck drawn back, legs trailing, broad bowed wings with black flight feathers
  heron: { span: 5.1, len: 2.1, chord: 0.34, sweep: 0.12, fingers: 3, tail: 'short', pose: 'up', up: 0.55, neck: 'fold', legs: [0.36, 0.32, 0.24], body: [0.5, 0.52, 0.56], head: [0.72, 0.72, 0.72], bill: [0.7, 0.58, 0.2], billL: 0.12, wing: [0.44, 0.46, 0.5], hand: [0.28, 0.29, 0.32], tip: [0.1, 0.1, 0.11], broad: 1 },
  // a brown pelican: a heavy body, the head back on the shoulders and the long bill along the neck,
  // broad wings with dark flight feathers, a short tail
  pelican: { span: 6.7, len: 3.0, chord: 0.32, sweep: 0.1, fingers: 4, tail: 'short', pose: 'up', up: 0.45, neck: 'fold', bw: 0.24, body: [0.5, 0.48, 0.44], head: [0.74, 0.72, 0.62], bill: [0.75, 0.6, 0.28], billL: 0.28, wing: [0.42, 0.4, 0.37], hand: [0.26, 0.25, 0.23], tip: [0.12, 0.11, 0.1], broad: 1, trail: [0.3, 0.28, 0.26] },
};
// A bird on the wing in proportion (after the soaring birds of shows/raptors.js): a slim body with
// a small head and bill ahead and the tail behind, all along the heading, and each wing an arm, a
// hand and a dark tip or splayed fingers, long against the body. Metres as drawn: P.span tip to
// tip, P.len bill to tail (span / len about 2.2 to 2.8 for gulls, herons, kites; 1.5 to 1.8 for
// small birds and geese), P.chord the wing's breadth as a share of the half span (gull 0.22, eagle
// 0.33), P.sweep how far back the tip sits (share of the half span), P.bw the body's thickness.
// P.pose 'glide' (FLIGHT.SOAR: held as drawn, in a V of P.dh radians, a gull's crook with P.m;
// each piece's lift in proportion to its distance out, P.lam) or 'up' (the beating kinds: drawn
// raised at P.up radians, lift its height above the root, so the shader's drop mirrors it below).
// The shader gives every flying splat a depth equal to its height (sparkPatch.js), so each piece is
// a round tube r thick: the chord comes from r, and a broad wing from a second, trailing strand.
// P.neck 'long' (geese), 'fold' (herons: the head drawn back on the shoulders), P.legs (trailing),
// P.tail 'wedge' | 'fork' | 'short', P.fingers (0: one dark tip), P.broad (a trailing strand).
// Colours: body, head, bill, neckC, tailC, wing, hand, tip, trail.
function flier(out, x, y, z, dir, P, flight) {
  const d = -z, mv = MOVE.FLY | ((flight & 3) << 4), fl = Math.max(0.0006 * d, 0.025);
  const L = P.len, half = P.span / 2, bw = Math.max(P.bw || P.span * 0.028, fl);
  const piece = (ax, ay, az, bx, by, bz, r, c, lift) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6, q = quatXTo(dx / len, dy / len, dz / len);
    out((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, len * 0.4, Math.max(r, fl), Math.max(0.02, lift) / 50, Math.min(c[0], 0.82), Math.min(c[1], 0.82), Math.min(c[2], 0.82), 1, q[0], q[1], q[2], q[3], KIND.OTHER, mv);
  };
  const B = (u0, h0, u1, h1, r, c, v = 0) => piece(x + dir * u0 * L, y + h0 * L, z, x + dir * u1 * L, y + h1 * L, z + v * L, r, c, 0);
  const body = P.body, head = P.head || body, tailC = P.tailC || body;
  B(-0.2, 0, 0.2, 0.012, bw, body);                                                       // the body
  if (P.neck === 'long') { B(0.16, 0.012, 0.4, 0.025, bw * 0.42, P.neckC || head); B(0.4, 0.025, 0.48, 0.027, bw * 0.6, head); }
  else if (P.neck === 'fold') B(0.16, 0.0, 0.3, 0.01, bw * 0.8, P.neckC || head);       // the head drawn back on the shoulders
  else B(0.2, 0.014, 0.32, 0.02, bw * 0.62, head);
  const hx = P.neck === 'long' ? 0.49 : P.neck === 'fold' ? 0.31 : 0.33, hy = P.neck === 'long' ? 0.026 : 0.012;
  if (P.bill) B(hx, hy, hx + (P.billL || 0.08), hy - 0.012, bw * 0.24, P.bill);
  if (P.tail === 'fork') for (const s of [-1, 1]) B(-0.2, 0.004, -0.56, -0.01, bw * 0.28, tailC, s * 0.06);
  else B(-0.18, 0.004, P.tail === 'short' ? -0.34 : -0.46, 0.008, bw * (P.tail === 'short' ? 0.5 : 0.55), tailC);
  if (P.legs) B(-0.24, -0.02, -0.62, -0.035, bw * 0.22, P.legs);
  // the wings: the far one darker
  const glide = P.pose === 'glide', ch = P.chord * half, sw = (P.sweep || 0.12) * half, lam = P.lam || 0.4;
  const far = fl > ch * 0.3, nf = far ? 0 : Math.min(P.fingers || 0, 4);
  for (const sg of [-1, 1]) {
    const k = sg < 0 ? 0.78 : 1, cc = (c) => [c[0] * k, c[1] * k, c[2] * k];
    const at = (t, back = 0) => {
      const v = t * half, h = glide ? Math.tan(P.dh || 0) * v + (P.m ? P.m * half * (t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.5) : 0) : Math.tan(P.up || 0.7) * v;
      const u = 0.03 * L * (1 - t) - sw * Math.pow(Math.max(0, t - 0.3) / 0.7, 1.3) - back;
      return [x + dir * u, y + h, z + sg * v, glide ? lam * v : h];
    };
    const W = (t0, t1, r, c, back0 = 0, back1 = back0) => { const a = at(t0, back0), b = at(t1, back1); piece(a[0], a[1], a[2], b[0], b[1], b[2], r, cc(c), (a[3] + b[3]) / 2); };
    const r0 = Math.max(ch * 0.22, fl), hand = P.hand || P.wing, tip = P.tip || hand;
    W(0.04, 0.46, r0, P.wing);
    W(0.42, 0.7, r0 * 0.82, hand);
    W(0.66, 0.88, r0 * 0.62, hand);
    if (P.broad && !far) W(0.06, 0.6, r0 * 0.5, P.trail || P.wing, ch * 0.45, ch * 0.3);
    if (!nf) W(0.84, 1.0, r0 * 0.42, tip);
    else for (let f = 0; f < nf; f++) {
      const g = (f - (nf - 1) / 2) / nf;
      W(0.84, 1.03 - 0.07 * Math.abs(g), Math.max(r0 * 0.24, fl), tip, 0.1 * g * ch, 0.7 * g * ch);
    }
  }
}
// A water buffalo: a heavy dark body on four legs, head low, swept-back horns.
function* buffalo(out, x, y0, d, r, wet) {
  tally('buffalo', x);
  const K = KIND.OTHER, S = 1.3, dir = r() < 0.5 ? -1 : 1, z = -d;
  const c = jitter([0.16, 0.15, 0.15], r, 0.1), cs = mul3(c, 0.7);
  const X = (u) => x + dir * u * S;
  for (const [lx, side] of [[0.75, -1], [-0.7, -1], [0.75, 1], [-0.7, 1]]) {
    if (wet) break;
    strutM(out, X(lx), y0 + 0.85 * S, z + side * 0.25, X(lx + 0.05), y0 + 0.02, z + side * 0.25, limb(0.09, d), side < 0 ? cs : c, 2, K, F);
  }
  ell(out, X(0), y0 + 1.05 * S, z, 1.15 * S, 0.5 * S, 0.5 * S, dir, 0.04, 0, c, K, F);
  ell(out, X(0.4), y0 + 1.35 * S, z, 0.5 * S, 0.3 * S, 0.42 * S, 1, 0, 0, mul3(c, 1.1), K, F);    // the withers
  ell(out, X(1.35), y0 + 0.85 * S, z, 0.32 * S, 0.2 * S, 0.22 * S, dir, -0.5, 0, c, K, F);
  for (const sg of [-1, 1]) {
    strutM(out, X(1.25), y0 + 1.05 * S, z + sg * 0.15, X(1.0), y0 + 1.2 * S, z + sg * 0.7 * S, limb(0.06, d), [0.5, 0.46, 0.38], 2, K, F);
    strutM(out, X(1.0), y0 + 1.2 * S, z + sg * 0.7 * S, X(0.85), y0 + 1.45 * S, z + sg * 0.45 * S, limb(0.05, d), [0.5, 0.46, 0.38], 1, K, F);
  }
  strutM(out, X(-1.1), y0 + 1.2 * S, z, X(-1.25), y0 + 0.5 * S, z, limb(0.03, d), cs, 1, K, F);
  if (wet) out(x, y0 + 0.5, z, 1.8, 0.05, 0.8, 0.5, 0.42, 0.3, 0.8, 0, 0, 0, 1, KIND.GROUND);
  if (r() < 0.3) {
    // a cattle egret on its back: a small upright body, a round head forward, a yellow bill (it was one white ball)
    const ex = X(-0.2), ey = y0 + 1.68 * S;
    ell(out, ex, ey, z, 0.13, 0.08, 0.08, dir, 0.5, 0, [0.78, 0.78, 0.74], K, F);
    ell(out, ex + dir * 0.1, ey + 0.13, z, 0.05, 0.045, 0.045, 1, 0, 0, [0.8, 0.78, 0.72], K, F);
    ell(out, ex + dir * 0.17, ey + 0.12, z, 0.045, 0.012, 0.012, dir, -0.2, 0, [0.8, 0.62, 0.12], K, F);
  }
  if (out.due()) yield;
}
// A monkey, twice life size: a capuchin's dark body with a pale face and shoulders, a long tail.
// pose 'sit' (hunched on the ground or a branch, the tail hanging), 'walk' (on all fours, the tail
// up in a curl) or 'hang' (from a branch by an arm and the tail, body below). y0 is what it sits
// or walks on, or for 'hang' the branch. Tagged MOVE.FLASH.
function monkey(out, x, y0, d, r, pose = 'sit') {
  tally('monkey', x);
  const K = KIND.OTHER, S = 2, dir = r() < 0.5 ? -1 : 1, z = -d;
  const c = jitter(r() < 0.6 ? [0.13, 0.1, 0.08] : [0.36, 0.26, 0.16], r, 0.1), pale = [0.78, 0.68, 0.52], lr = limb(0.035 * S, d);
  if (pose === 'hang') {
    // an arm up to the branch, the tail wrapped over it, the body and legs hanging below
    strutM(out, x, y0 - 0.02, z, x + dir * 0.05 * S, y0 - 0.32 * S, z, lr, c, 2, K, F);
    ell(out, x + dir * 0.06 * S, y0 - 0.52 * S, z, 0.12 * S, 0.22 * S, 0.12 * S, 0.15 * dir, 1, 0, c, K, F);
    ell(out, x + dir * 0.13 * S, y0 - 0.34 * S, z + 0.04, 0.09 * S, 0.09 * S, 0.08 * S, 0, 1, 0, c, K, F);
    ell(out, x + dir * 0.18 * S, y0 - 0.35 * S, z + 0.1, 0.055 * S, 0.06 * S, 0.03 * S, 0, 1, 0, pale, K, F);
    for (const sg of [-1, 1]) strutM(out, x + dir * 0.04 * S, y0 - 0.68 * S, z + sg * 0.04, x + dir * (0.04 + sg * 0.08) * S, y0 - 0.98 * S, z + sg * 0.04, lr, c, 2, K, F);
    strutM(out, x - dir * 0.02 * S, y0 - 0.7 * S, z, x - dir * 0.3 * S, y0 - 0.25 * S, z, lr * 0.8, c, 2, K, F);
    strutM(out, x - dir * 0.3 * S, y0 - 0.25 * S, z, x - dir * 0.22 * S, y0 + 0.03, z, lr * 0.8, c, 2, K, F);
    return;
  }
  if (pose === 'walk') {
    for (const [u, sg] of [[0.2, 1], [0.2, -1], [-0.2, 1], [-0.2, -1]]) strutM(out, x + dir * u * S, y0 + 0.26 * S, z + sg * 0.04, x + dir * (u + 0.04) * S, y0 + 0.02, z + sg * 0.04, lr, sg < 0 ? mul3(c, 0.7) : c, 2, K, F);
    ell(out, x, y0 + 0.32 * S, z, 0.26 * S, 0.1 * S, 0.1 * S, dir, 0.1, 0, c, K, F);
    ell(out, x + dir * 0.22 * S, y0 + 0.36 * S, z + 0.03, 0.08 * S, 0.08 * S, 0.07 * S, 0, 1, 0, pale, K, F);
    ell(out, x + dir * 0.34 * S, y0 + 0.4 * S, z, 0.085 * S, 0.08 * S, 0.08 * S, 0, 1, 0, c, K, F);
    ell(out, x + dir * 0.39 * S, y0 + 0.39 * S, z + 0.05, 0.05 * S, 0.055 * S, 0.03 * S, 0, 1, 0, pale, K, F);
    strutM(out, x - dir * 0.24 * S, y0 + 0.34 * S, z, x - dir * 0.52 * S, y0 + 0.62 * S, z, lr * 0.8, c, 3, K, F);
    strutM(out, x - dir * 0.52 * S, y0 + 0.62 * S, z, x - dir * 0.42 * S, y0 + 0.78 * S, z, lr * 0.8, c, 2, K, F);
    return;
  }
  // sitting up: a dark body leaning forward, the arms down to its feet, a dark cap over the pale
  // face and throat, pale shoulders; the long tail along the perch behind and curled up at the end
  ell(out, x, y0 + 0.22 * S, z, 0.12 * S, 0.19 * S, 0.12 * S, dir * 0.4, 1, 0, c, K, F);
  ell(out, x - dir * 0.04 * S, y0 + 0.08 * S, z + 0.02, 0.13 * S, 0.08 * S, 0.11 * S, dir, 0.2, 0, mul3(c, 0.85), K, F);   // the haunches
  for (const sg of [-1, 1]) ell(out, x + dir * 0.06 * S, y0 + 0.33 * S, z + sg * 0.07 * S, 0.035 * S, 0.035 * S, 0.03 * S, 0, 1, 0, pale, K, F);
  strutM(out, x + dir * 0.08 * S, y0 + 0.3 * S, z + 0.05, x + dir * 0.15 * S, y0 + 0.03, z + 0.05, lr, c, 2, K, F);
  ell(out, x + dir * 0.1 * S, y0 + 0.46 * S, z, 0.075 * S, 0.075 * S, 0.075 * S, 0, 1, 0, c, K, F);
  ell(out, x + dir * 0.135 * S, y0 + 0.44 * S, z + 0.05, 0.045 * S, 0.05 * S, 0.025 * S, 0, 1, 0, pale, K, F);       // the face
  ell(out, x + dir * 0.15 * S, y0 + 0.45 * S, z + 0.075, 0.03 * S, 0.008 * S + 0.01, 0.01, 1, 0, 0, [0.06, 0.05, 0.04], K, F);   // the eyes
  strutM(out, x - dir * 0.12 * S, y0 + 0.04 * S, z, x - dir * 0.5 * S, y0 + 0.02 * S, z, lr * 0.75, c, 3, K, F);
  strutM(out, x - dir * 0.5 * S, y0 + 0.02 * S, z, x - dir * 0.62 * S, y0 + 0.2 * S, z, lr * 0.75, c, 2, K, F);
  strutM(out, x - dir * 0.62 * S, y0 + 0.2 * S, z, x - dir * 0.52 * S, y0 + 0.3 * S, z, lr * 0.7, c, 2, K, F);
}
// A three-toed sloth hanging under a branch by its long arms and legs: a shaggy grey-brown body, a
// round pale head with a dark mask. Twice life size. y0 is the branch; MOVE.FLASH.
function sloth(out, x, y0, d, r) {
  const K = KIND.OTHER, S = 2, z = -d, c = jitter([0.42, 0.38, 0.3], r, 0.06), lr = limb(0.04 * S, d);
  ell(out, x, y0 - 0.3 * S, z, 0.3 * S, 0.17 * S, 0.15 * S, 1, -0.08, 0, c, K, F);
  ell(out, x - 0.08 * S, y0 - 0.36 * S, z + 0.04, 0.22 * S, 0.1 * S, 0.1 * S, 1, -0.05, 0, mul3(c, 1.12), K, F);
  for (const [u, v] of [[-0.25, -0.32], [-0.12, -0.18], [0.14, 0.2], [0.24, 0.32]]) strutM(out, x + u * S, y0 - 0.28 * S, z, x + v * S, y0 - 0.01, z, lr, mul3(c, 0.85), 2, K, F);
  ell(out, x + 0.34 * S, y0 - 0.38 * S, z + 0.03, 0.09 * S, 0.085 * S, 0.08 * S, 0, 1, 0, [0.66, 0.6, 0.48], K, F);
  ell(out, x + 0.36 * S, y0 - 0.37 * S, z + 0.08, 0.07 * S, 0.025 * S, 0.02 * S, 1, 0, 0, [0.12, 0.09, 0.07], K, F);
}
// A toucan perched: black, a yellow bib, the great orange bill, a red patch under the tail.
// Twice life size. y0 is the perch; MOVE.FLASH.
function toucanPerched(out, x, y0, d, r) {
  const K = KIND.OTHER, S = 2, dir = r() < 0.5 ? -1 : 1, z = -d;
  ell(out, x, y0 + 0.16 * S, z, 0.09 * S, 0.17 * S, 0.08 * S, -dir * 0.25, 1, 0, [0.05, 0.05, 0.06], K, F);
  ell(out, x - dir * 0.1 * S, y0 - 0.04 * S, z, 0.04 * S, 0.14 * S, 0.04 * S, -dir * 0.3, -1, 0, [0.05, 0.05, 0.06], K, F);   // the tail
  ell(out, x - dir * 0.02 * S, y0 + 0.02 * S, z + 0.04, 0.04 * S, 0.03 * S, 0.02 * S, 1, 0, 0, [0.72, 0.08, 0.06], K, F);
  ell(out, x + dir * 0.04 * S, y0 + 0.27 * S, z + 0.05, 0.06 * S, 0.06 * S, 0.03 * S, 0, 1, 0, [0.8, 0.72, 0.1], K, F);     // the bib
  ell(out, x + dir * 0.03 * S, y0 + 0.34 * S, z, 0.065 * S, 0.06 * S, 0.06 * S, 0, 1, 0, [0.05, 0.05, 0.06], K, F);
  ell(out, x + dir * 0.18 * S, y0 + 0.33 * S, z + 0.03, 0.12 * S, 0.035 * S, 0.03 * S, dir, -0.15, 0, [0.8, 0.52, 0.06], K, F);
  ell(out, x + dir * 0.29 * S, y0 + 0.31 * S, z + 0.035, 0.03 * S, 0.025 * S, 0.02 * S, 1, 0, 0, [0.14, 0.08, 0.06], K, F);
}
// A hummingbird hovering at a flower: a glinting green body and a haze of wings. 2.5 times life
// size (still small: it reads as a spark of green by the red bracts). MOVE.FLASH.
function hummingbird(out, x, y, d, r) {
  const K = KIND.OTHER, S = 2.5, dir = r() < 0.5 ? -1 : 1, z = -d;
  ell(out, x, y, z, 0.05 * S, 0.022 * S, 0.02 * S, dir, -0.5, 0, [0.12, 0.58, 0.36], K, F);
  ell(out, x + dir * 0.06 * S, y + 0.03 * S, z, 0.04 * S, 0.006 * S + 0.01, 0.01, dir, -0.3, 0, [0.1, 0.08, 0.06], K, F);
  ell(out, x - dir * 0.01 * S, y + 0.03 * S, z + 0.02, 0.05 * S, 0.02 * S, 0.01, 0.2, 1, 0, [0.62, 0.66, 0.62], K, F, 0.6);
}
// A capybara: a barrel of a body, a blunt square head, no tail. Twice life size; MOVE.FLASH.
function capybara(out, x, y0, d, r) {
  const K = KIND.OTHER, S = 2, dir = r() < 0.5 ? -1 : 1, z = -d, c = jitter([0.46, 0.33, 0.2], r, 0.08), lr = limb(0.04 * S, d);
  for (const [u, sg] of [[0.22, 1], [0.22, -1], [-0.24, 1], [-0.24, -1]]) strutM(out, x + dir * u * S, y0 + 0.2 * S, z + sg * 0.08 * S, x + dir * u * S, y0 + 0.01, z + sg * 0.08 * S, lr, sg < 0 ? mul3(c, 0.7) : c, 2, K, F);
  ell(out, x, y0 + 0.3 * S, z, 0.38 * S, 0.17 * S, 0.17 * S, dir, 0.04, 0, c, K, F);
  ell(out, x + dir * 0.42 * S, y0 + 0.34 * S, z, 0.15 * S, 0.1 * S, 0.09 * S, dir, -0.15, 0, mul3(c, 0.92), K, F);
  ell(out, x + dir * 0.36 * S, y0 + 0.45 * S, z + 0.04, 0.025 * S, 0.03 * S, 0.02 * S, 0, 1, 0, mul3(c, 0.6), K, F);
}
// A tapir: a heavy dark body, a short trunk of a snout, pale-rimmed ears. Twice life size; FLASH.
function tapir(out, x, y0, d, r, drink = true) {
  const K = KIND.OTHER, S = 2, dir = r() < 0.5 ? -1 : 1, z = -d, c = [0.12, 0.11, 0.11], lr = limb(0.07 * S, d);
  for (const [u, sg] of [[0.4, 1], [0.4, -1], [-0.45, 1], [-0.45, -1]]) strutM(out, x + dir * u * S, y0 + 0.45 * S, z + sg * 0.14 * S, x + dir * u * S, y0 + 0.01, z + sg * 0.14 * S, lr, sg < 0 ? mul3(c, 0.7) : c, 2, K, F);
  ell(out, x, y0 + 0.6 * S, z, 0.7 * S, 0.3 * S, 0.27 * S, dir, 0.04, 0, c, K, F);
  const hy = drink ? 0.25 : 0.55;
  ell(out, x + dir * 0.75 * S, y0 + hy * S, z, 0.2 * S, 0.14 * S, 0.12 * S, dir, drink ? -0.9 : -0.2, 0, c, K, F);
  ell(out, x + dir * 0.9 * S, y0 + (hy - 0.12) * S, z, 0.1 * S, 0.04 * S, 0.04 * S, dir, -1.2, 0, c, K, F);
  ell(out, x + dir * 0.66 * S, y0 + (hy + 0.15) * S, z + 0.06, 0.04 * S, 0.06 * S, 0.02 * S, 0, 1, 0, [0.7, 0.68, 0.62], K, F);
}
// A green iguana basking: a long body, a crest along the back, a banded tail longer than the
// rest of it. Twice life size. y0 is the log or rock it lies on; MOVE.FLASH.
function iguana(out, x, y0, d, r) {
  const K = KIND.OTHER, S = 2, dir = r() < 0.5 ? -1 : 1, z = -d;
  const c = jitter([0.34, 0.5, 0.16], r, 0.08), dark = [0.2, 0.28, 0.1];
  ell(out, x, y0 + 0.08 * S, z, 0.22 * S, 0.07 * S, 0.08 * S, dir, 0, 0, c, K, F);
  ell(out, x + dir * 0.28 * S, y0 + 0.1 * S, z, 0.09 * S, 0.055 * S, 0.05 * S, dir, 0.1, 0, c, K, F);
  ell(out, x + dir * 0.23 * S, y0 + 0.06 * S, z + 0.04, 0.04 * S, 0.035 * S, 0.02 * S, 0, 1, 0, [0.7, 0.66, 0.4], K, F);   // the dewlap
  for (let u = -0.15; u <= 0.25; u += 0.08) ell(out, x + dir * u * S, y0 + 0.16 * S, z, 0.02 * S, 0.035 * S, 0.01 * S, 0, 1, 0, dark, K, F);
  for (let k = 0; k < 4; k++) {
    const u0 = -0.2 - k * 0.15, u1 = u0 - 0.15;
    strutM(out, x + dir * u0 * S, y0 + 0.07 * S, z, x + dir * u1 * S, y0 + 0.04 * S, z, limb(0.035 * S * (1 - k * 0.2), d), k & 1 ? dark : c, 1, K, F);
  }
}
// A wading bird standing in the shallows: a flamingo (pink, a long S of a neck, a bent bill), a
// scarlet ibis (red, a curved bill), or an egret (white) or heron (grey). About twice life size.
// y0 is the water. MOVE.FLASH.
const WADERS = {
  flamingo: { h: 1.3, body: [0.8, 0.46, 0.5], neck: [0.8, 0.5, 0.54], leg: [0.72, 0.38, 0.42], bill: [0.12, 0.1, 0.1], S: 1.8 },
  ibis: { h: 0.65, body: [0.8, 0.16, 0.1], neck: [0.8, 0.18, 0.12], leg: [0.62, 0.18, 0.12], bill: [0.3, 0.12, 0.08], S: 2 },
  egret: { h: 0.95, body: [0.8, 0.8, 0.78], neck: [0.8, 0.8, 0.78], leg: [0.12, 0.12, 0.12], bill: [0.72, 0.6, 0.1], S: 2 },
  heron: { h: 1.1, body: [0.5, 0.52, 0.55], neck: [0.7, 0.7, 0.7], leg: [0.4, 0.36, 0.26], bill: [0.62, 0.52, 0.2], S: 2 },
};
function wader(out, x, y0, d, r, sp) {
  const K = KIND.OTHER, S = sp.S, dir = r() < 0.5 ? -1 : 1, z = -d, h = sp.h * S, lr = limb(0.012 * S, d);
  const feed = r() < 0.35;
  const leg = h * 0.48, by = y0 + leg + h * 0.08;
  for (const sg of [-1, 1]) strutM(out, x + sg * 0.03 * S, by, z + sg * 0.02, x + sg * 0.05 * S, y0 - 0.1, z + sg * 0.02, lr, sp.leg, 3, K, F);
  ell(out, x, by + h * 0.04, z, h * 0.2, h * 0.09, h * 0.09, dir, 0.12, 0, sp.body, K, F);
  ell(out, x - dir * h * 0.16, by + h * 0.02, z + 0.02, h * 0.08, h * 0.05, h * 0.05, dir, -0.3, 0, mul3(sp.body, 0.75), K, F);
  // the neck: up and forward, or down to the water when it feeds
  const nx = x + dir * h * (feed ? 0.3 : 0.14), ny = feed ? y0 + h * 0.08 : by + h * 0.42;
  const mx = x + dir * h * (feed ? 0.26 : 0.05), my = feed ? by + h * 0.12 : by + h * 0.24;
  strutM(out, x + dir * h * 0.14, by + h * 0.05, z, mx, my, z, limb(0.022 * S, d), sp.neck, 3, K, F);
  strutM(out, mx, my, z, nx, ny, z, limb(0.02 * S, d), sp.neck, 3, K, F);
  ell(out, nx, ny, z, h * 0.04, h * 0.035, h * 0.035, 0, 1, 0, sp.neck, K, F);
  strutM(out, nx, ny, z + 0.01, nx + dir * h * 0.12, ny - h * (feed ? 0.06 : 0.04), z + 0.01, limb(0.012 * S, d), sp.bill, 2, K, F);
  out(x, y0 + 0.02, z, h * 0.25, 0.02, h * 0.12, 0.7, 0.82, 0.8, 0.7, 0, 0, 0, 1, KIND.GROUND);     // the ripple round its legs
}
// A crab on the sand: a red or orange shell, two claws held up, legs splayed. Three times life
// size (a speck of colour that scuttles nowhere: MOVE.FLASH).
function crab(out, x, y0, d, r) {
  const K = KIND.OTHER, S = 3, z = -d, c = [[0.78, 0.22, 0.08], [0.8, 0.46, 0.1], [0.72, 0.62, 0.4]][Math.floor(r() * 3)];
  ell(out, x, y0 + 0.05 * S, z, 0.07 * S, 0.035 * S, 0.05 * S, 1, 0, 0, c, K, F);
  for (const sg of [-1, 1]) {
    ell(out, x + sg * 0.09 * S, y0 + 0.08 * S, z + 0.02, 0.03 * S, 0.025 * S, 0.02 * S, sg, 0.6, 0, mul3(c, 1.1), K, F);
    strutM(out, x + sg * 0.05 * S, y0 + 0.04 * S, z, x + sg * 0.12 * S, y0, z, limb(0.008 * S, d), mul3(c, 0.7), 1, K, F);
  }
}
// A sea turtle hauled out on the sand: a domed shell with pale-edged plates, the head and the
// front flippers out, and the furrow it dragged up the beach behind it. Twice life size; FLASH.
function turtle(out, x, y0, d, r, shore) {
  const K = KIND.OTHER, S = 2, dir = r() < 0.5 ? -1 : 1, z = -d, c = jitter([0.36, 0.3, 0.16], r, 0.06);
  ell(out, x, y0 + 0.16 * S, z, 0.5 * S, 0.17 * S, 0.4 * S, 1, 0, 0, c, K, F);
  for (const u of [-0.25, 0, 0.25]) ell(out, x + u * S, y0 + 0.26 * S, z + 0.12 * S, 0.1 * S, 0.06 * S, 0.12 * S, 1, 0, 0, mul3(c, 1.3), K, F);
  ell(out, x + dir * 0.6 * S, y0 + 0.12 * S, z + 0.04, 0.13 * S, 0.09 * S, 0.09 * S, dir, 0.1, 0, [0.42, 0.38, 0.28], K, F);
  for (const sg of [-1, 1]) ell(out, x + dir * 0.25 * S, y0 + 0.05 * S, z + sg * 0.4 * S, 0.28 * S, 0.03 * S, 0.1 * S, dir, 0, sg * 0.6, mul3(c, 0.8), K, F);
  // the track down to the water: a darker furrow on the sand
  for (let dd = d + 1.2; dd < shore; dd += 0.9) out(x + (r() - 0.5) * 0.3, y0 + 0.03, -dd, 0.5, 0.02, 0.4, 0.62, 0.58, 0.48, 0.8, 0, 0, 0, 1, KIND.GROUND);
}
// A dolphin's back breaking the surface: a dark grey arc with the fin standing up, and the
// white of the water it breaks. Twice life size. MOVE.FLASH.
function dolphin(out, x, d, r, dir) {
  const K = KIND.OTHER, S = 2, z = -d, c = [0.22, 0.26, 0.3], up = 0.3 + 0.3 * r();
  for (let k = 0; k < 4; k++) {
    const u = (k - 1.5) / 1.5, h = up * (1 - u * u);
    ell(out, x + dir * u * 0.9 * S, SEA + h * S - 0.05, z, 0.32 * S, 0.12 * S, 0.14 * S, dir, -u * 0.6, 0, mul3(c, 1 - 0.12 * k), K, F);
  }
  ell(out, x - dir * 0.05 * S, SEA + (up + 0.18) * S, z, 0.1 * S, 0.16 * S, 0.02 * S, -dir, 1.4, 0, mul3(c, 0.8), K, F);   // the fin, raked back
  for (const sg of [-1, 1]) out(x + sg * 1.1 * S, SEA + 0.06, z, 0.5 * S, 0.06, 0.25 * S, 0.78, 0.8, 0.8, 0.9, 0, 0, 0, 1, KIND.GROUND);
}
// A flying fish gliding a metre over the lagoon on stiff silver fins (FLIGHT.SOAR: held, not
// beaten). Three times life size.
function flyingFish(out, x, y, d, dir) {
  const K = KIND.OTHER, S = 3, z = -d, FL = FLIGHT.SOAR, c = [0.5, 0.6, 0.72];
  flyBody(out, x, y, z, 0.13 * S, limb(0.025 * S, d), [0.2, 0.32, 0.5], Q_ID, K, FL);
  for (const sg of [-1, 1]) flyWing(out, x + dir * 0.02 * S, y, z, x - dir * 0.05 * S, y + 0.01, z + sg * 0.14 * S, limb(0.04 * S, d), c, 1, y, K, FL);
  flyBody(out, x - dir * 0.15 * S, y - 0.01, z, 0.04 * S, limb(0.03 * S, d), c, quatRoll(0.5), K, FL);
}
// A dog: a fisherman's yellow or black village dog, standing or trotting. Twice life size; FLASH.
function dog(out, x, y0, d, r) {
  const K = KIND.OTHER, S = 2, dir = r() < 0.5 ? -1 : 1, z = -d, lr = limb(0.025 * S, d);
  const c = [[0.62, 0.46, 0.26], [0.12, 0.1, 0.09], [0.72, 0.64, 0.5], [0.42, 0.28, 0.16]][Math.floor(r() * 4)];
  for (const [u, sg] of [[0.2, 1], [0.2, -1], [-0.2, 1], [-0.2, -1]]) strutM(out, x + dir * u * S, y0 + 0.3 * S, z + sg * 0.06 * S, x + dir * (u + (sg > 0 ? 0.04 : -0.03)) * S, y0 + 0.01, z + sg * 0.06 * S, lr, sg < 0 ? mul3(c, 0.7) : c, 2, K, F);
  ell(out, x, y0 + 0.36 * S, z, 0.27 * S, 0.1 * S, 0.09 * S, dir, 0.03, 0, c, K, F);
  ell(out, x + dir * 0.3 * S, y0 + 0.5 * S, z, 0.07 * S, 0.075 * S, 0.06 * S, 0, 1, 0, c, K, F);
  ell(out, x + dir * 0.39 * S, y0 + 0.47 * S, z, 0.06 * S, 0.035 * S, 0.035 * S, dir, -0.1, 0, mul3(c, 0.9), K, F);
  ell(out, x + dir * 0.27 * S, y0 + 0.59 * S, z + 0.02, 0.025 * S, 0.04 * S, 0.02 * S, -dir, 1.6, 0, mul3(c, 0.7), K, F);
  strutM(out, x - dir * 0.26 * S, y0 + 0.42 * S, z, x - dir * 0.4 * S, y0 + 0.58 * S, z, lr * 0.8, c, 2, K, F);
}
// Fast fliers (kit FLIGHT.FAST): macaws, parakeets, toucans, kingfishers and swifts. Going the
// train's way they hang in the window for seconds, sharp against the smeared forest, so they are
// drawn with care and big: twice life size (swifts three times), every piece within 50 m of the
// track and 10 m of its flight cell's middle (see fastFlocks). Seen from the side and a little
// below: a back over a paler belly, a head with its face and bill, a tail that is half the bird in
// the macaws, and two wings drawn UP (the shader beats them without a pause), each an inner piece
// in the covert colour and an outer one in the flight feathers'.
//   len and span are life size (m); the colours are back, belly, head, face, bill, inner wing,
//   outer wing, tail, tail tip; tailF the share of the length that is tail.
const FASTB = {
  scarlet: { len: 0.85, span: 1.0, tailF: 0.52, S: 2, back: [0.78, 0.08, 0.05], belly: [0.72, 0.07, 0.05], head: [0.8, 0.12, 0.06], face: [0.8, 0.79, 0.75], bill: [0.78, 0.74, 0.62], wIn: [0.8, 0.68, 0.08], wOut: [0.1, 0.26, 0.72], tail: [0.76, 0.1, 0.06], tip: [0.12, 0.3, 0.75] },
  greenwing: { len: 0.9, span: 1.1, tailF: 0.5, S: 2, back: [0.66, 0.06, 0.08], belly: [0.62, 0.06, 0.07], head: [0.7, 0.08, 0.08], face: [0.8, 0.79, 0.75], bill: [0.78, 0.74, 0.62], wIn: [0.16, 0.5, 0.2], wOut: [0.1, 0.22, 0.66], tail: [0.66, 0.08, 0.08], tip: [0.1, 0.26, 0.7] },
  blueyellow: { len: 0.85, span: 1.05, tailF: 0.52, S: 2, back: [0.1, 0.36, 0.74], belly: [0.8, 0.62, 0.06], head: [0.14, 0.48, 0.42], face: [0.8, 0.8, 0.78], bill: [0.06, 0.06, 0.06], wIn: [0.12, 0.42, 0.76], wOut: [0.08, 0.26, 0.62], tail: [0.1, 0.34, 0.72], tip: [0.75, 0.58, 0.08] },
  parakeet: { len: 0.36, span: 0.5, tailF: 0.5, S: 2.2, back: [0.24, 0.6, 0.12], belly: [0.42, 0.7, 0.2], head: [0.26, 0.62, 0.14], face: [0.7, 0.2, 0.1], bill: [0.78, 0.66, 0.5], wIn: [0.2, 0.56, 0.12], wOut: [0.12, 0.34, 0.5], tail: [0.26, 0.58, 0.14], tip: [0.5, 0.62, 0.16] },
  toucan: { len: 0.55, span: 0.6, tailF: 0.3, S: 2, back: [0.05, 0.05, 0.06], belly: [0.06, 0.05, 0.06], head: [0.05, 0.05, 0.06], face: [0.8, 0.7, 0.08], bill: [0.8, 0.5, 0.06], wIn: [0.06, 0.06, 0.07], wOut: [0.04, 0.04, 0.05], tail: [0.05, 0.05, 0.06], tip: [0.72, 0.08, 0.06], toucan: true },
  kingfisher: { len: 0.32, span: 0.5, tailF: 0.25, S: 2.2, back: [0.12, 0.46, 0.5], belly: [0.72, 0.38, 0.14], head: [0.1, 0.38, 0.42], face: [0.8, 0.78, 0.72], bill: [0.08, 0.08, 0.08], wIn: [0.1, 0.44, 0.5], wOut: [0.08, 0.3, 0.38], tail: [0.1, 0.38, 0.44], tip: [0.08, 0.3, 0.36], longBill: true },
  swift: { len: 0.18, span: 0.5, tailF: 0.3, S: 3, back: [0.1, 0.1, 0.11], belly: [0.16, 0.15, 0.15], head: [0.1, 0.1, 0.11], face: [0.5, 0.48, 0.44], bill: [0.06, 0.06, 0.06], wIn: [0.1, 0.1, 0.11], wOut: [0.08, 0.08, 0.09], tail: [0.1, 0.1, 0.11], tip: [0.08, 0.08, 0.09], swift: true },
};
function fastBird(out, x, y, d, r, dir, sp) {
  const K = KIND.OTHER, z = -d, FL = FLIGHT.FAST, S = sp.S;
  const L = sp.len * S, Lb = L * (1 - sp.tailF), half = sp.span * S / 2;
  const t = (k) => limb(k, d);
  // the tail: long and tapering, a little down from the body, its tip in the second colour
  const tl = L * sp.tailF, tq = quatXTo(-dir, -0.12, 0);
  if (tl > 0.05) {
    flyBody(out, x - dir * (Lb * 0.45 + tl * 0.3), y - tl * 0.05, z, tl * 0.32, t(Lb * 0.08), sp.tail, tq, K, FL);
    flyBody(out, x - dir * (Lb * 0.45 + tl * 0.75), y - tl * 0.1, z, tl * 0.26, t(Lb * 0.05), sp.tip, tq, K, FL);
    if (sp.toucan) flyBody(out, x - dir * Lb * 0.4, y - Lb * 0.02, z + 0.01, Lb * 0.1, Lb * 0.08, sp.tip, Q_ID, K, FL);   // the red rump
  }
  // the body: the back over a paler belly, the belly nearer the eye and lower
  // (a sigma of a third of the body's length, not half: at half the body showed twice its length,
  // a long fat sausage under short wings)
  flyBody(out, x, y, z, Lb * 0.32, t(Lb * 0.13), sp.back, quatRoll(dir * 0.06), K, FL);
  flyBody(out, x + dir * Lb * 0.06, y - Lb * 0.05, z + 0.01, Lb * 0.26, t(Lb * 0.1), sp.belly, quatRoll(dir * 0.1), K, FL);
  // the head, the face (a macaw's bare white cheek, a toucan's yellow bib) and the bill
  const hx = x + dir * Lb * 0.52, hy = y + Lb * 0.06;
  flyBody(out, hx, hy, z, t(Lb * 0.12), t(Lb * 0.11), sp.head, Q_ID, K, FL);
  if (!sp.swift) flyBody(out, hx + dir * Lb * 0.04, hy - Lb * 0.02, z + 0.015, t(Lb * 0.08), t(Lb * 0.08), sp.face, Q_ID, K, FL);
  if (sp.toucan) {
    // the great bill, as long as the head and body together, orange with a dark tip
    flyBody(out, hx + dir * Lb * 0.45, hy - Lb * 0.03, z + 0.01, Lb * 0.32, t(Lb * 0.1), sp.bill, quatRoll(-dir * 0.12), K, FL);
    flyBody(out, hx + dir * Lb * 0.75, hy - Lb * 0.08, z + 0.012, t(Lb * 0.06), t(Lb * 0.05), [0.12, 0.08, 0.06], Q_ID, K, FL);
    flyBody(out, hx - dir * Lb * 0.05, hy - Lb * 0.12, z + 0.02, t(Lb * 0.14), t(Lb * 0.1), sp.face, Q_ID, K, FL);
  } else if (sp.longBill) flyBody(out, hx + dir * Lb * 0.36, hy - Lb * 0.01, z + 0.01, Lb * 0.22, t(Lb * 0.04), sp.bill, Q_ID, K, FL);
  else if (!sp.swift) flyBody(out, hx + dir * Lb * 0.17, hy - Lb * 0.05, z + 0.012, t(Lb * 0.07), t(Lb * 0.07), sp.bill, Q_ID, K, FL);
  // the wings, drawn up and swept back: the far one first, so the near one lies over the body
  const sweep = sp.swift ? 0.45 : 0.22;
  for (const sg of [-1, 1]) {
    const ex = x - dir * half * sweep * 0.4, ey = y + half * 0.42, ez = z + sg * half * 0.48;
    const tx = x - dir * half * sweep, ty = y + half * 0.72, tz = z + sg * half * 0.9;
    const k = sg < 0 ? 0.78 : 1;
    flyWing(out, x + dir * Lb * 0.08, y + Lb * 0.04, z, ex, ey, ez, t(half * (sp.swift ? 0.09 : 0.12)), mul3(sp.wIn, k), 2, y, K, FL);
    flyWing(out, ex, ey, ez, tx, ty, tz, t(half * (sp.swift ? 0.06 : 0.09)), mul3(sp.wOut, k), 2, y, K, FL);
  }
  void r;
}
// A morpho: a big butterfly of the forest edge, its wings a flash of electric blue with dark
// margins, in short bursts of beating (FLIGHT.BURST). Three times life size, so it reads close to
// the line. Or, with col, a smaller one of another colour (yellow, orange, white) over the flowers.
function butterfly(out, x, y, d, r, dir, col, S = 3) {
  const K = KIND.OTHER, z = -d, FL = FLIGHT.BURST;
  const c = col || [0.12, 0.48, 0.82], edge = col ? mul3(col, 0.55) : [0.04, 0.06, 0.1];
  flyBody(out, x, y, z, 0.04 * S, limb(0.012 * S, d), [0.08, 0.07, 0.06], quatRoll(dir * 0.3), K, FL);
  // seen from the side the wings stand up over the body: the fore wing raised and leaning forward,
  // the hind wing lower and back, the near pair over the far one; each a broad piece (it shows
  // its width along the line) tipped with the dark margin
  for (const sg of [-1, 1]) {
    const k = sg < 0 ? 0.7 : 1, zz = z + sg * 0.012 * S;
    flyWing(out, x, y, zz, x + dir * 0.05 * S, y + 0.085 * S, zz, limb(0.024 * S, d), mul3(c, k), 1, y, K, FL);
    flyWing(out, x + dir * 0.05 * S, y + 0.085 * S, zz, x + dir * 0.065 * S, y + 0.11 * S, zz, limb(0.016 * S, d), mul3(edge, k), 1, y, K, FL);
    flyWing(out, x - dir * 0.01 * S, y, zz + sg * 0.004, x - dir * 0.055 * S, y + 0.045 * S, zz + sg * 0.004, limb(0.02 * S, d), mul3(c, 0.85 * k), 1, y, K, FL);
  }
  void r;
}
// A market stall: a table of fruit under a striped awning on four poles, a vendor and a customer.
function* marketStall(ctx, out0, W, x, d, r) {
  const out = stillOut(out0);   // the stall and its goods are rigid; the people go through out0
  const s = Math.max(0.1, detail(out, d, 1.0));
  const y0 = W.H(ctx.x0 + x, d) - 0.05, w = 3.2 + r(), dep = 2;
  const aw = [[0.72, 0.16, 0.12], [0.2, 0.42, 0.62], [0.75, 0.6, 0.12], [0.3, 0.5, 0.3]][Math.floor(r() * 4)];
  for (const [lx, lz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) strut(out, x + lx * w, y0, -(d + lz * dep), x + lx * w, y0 + 2.4 + (lz < 0 ? 0.3 : 0), -(d + lz * dep), limb(0.05, d), C.post, 2, 1, KIND.BUILDING);
  yield* patch(out, [x - w / 2 - 0.2, y0 + 2.25, -(d - dep / 2 - 0.4)], [x + w / 2 + 0.2, y0 + 2.25, -(d - dep / 2 - 0.4)], [x - w / 2 - 0.2, y0 + 2.75, -(d + dep / 2)], [x + w / 2 + 0.2, y0 + 2.75, -(d + dep / 2)], s, (a) => ((Math.floor(a * 7) & 1) ? aw : [0.78, 0.76, 0.7]), KIND.BUILDING, r);
  yield* panel(out, [x - w / 2, y0, -(d - dep * 0.3)], [1, 0, 0], [0, 1, 0], w, 0.85, s, () => faceTone(C.plank, 0, 1), KIND.BUILDING, r);
  const fruit = [[0.78, 0.55, 0.08], [0.75, 0.3, 0.06], [0.3, 0.5, 0.1], [0.7, 0.62, 0.12], [0.55, 0.15, 0.2]];
  for (let k = 0; k < 8; k++) {
    const c = fruit[Math.floor(r() * fruit.length)];
    out(x - w * 0.42 + k * w * 0.12, y0 + 0.95, -(d - dep * 0.2 + (r() - 0.5) * 0.6), 0.22, 0.14, 0.22, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
  }
  yield* person(out0, x + (r() - 0.5) * w * 0.6, y0, d + 0.6, r, { hat: r() < 0.5 });
  yield* person(out0, x + (r() - 0.5) * w, y0, d - dep - 1.0, r, { arms: 'carry' });
}
// Smoke from a cooking fire, rising and spreading (MOVE.VAPOUR).
function smoke(out, x, y, d, r, k = 1) {
  const n = 5 + Math.floor(r() * 3), drift = 0.5 + 0.5 * r();
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), s = (0.4 + 1.6 * f) * k;
    const c = mix3([0.6, 0.6, 0.6], [0.74, 0.75, 0.76], f);
    out(x + drift * f * f * 6 * k, y + 0.4 + f * 8 * k, -(d + 0.3 * f), s, s * 0.8, s * 0.7, c[0], c[1], c[2], 0.32 - 0.2 * f, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
}
// A fire on the beach (or in a yard): a few flames that are lights, embers, smoke, people round it.
function* fire(ctx, out, x, y, d, r, night) {
  for (let k = 0; k < 5; k++) out(x + (r() - 0.5) * 0.8, y + 0.1, -(d + (r() - 0.5) * 0.6), 0.35, 0.08, 0.06, 0.25, 0.18, 0.12, 1, 0, 0, 0, 1, KIND.OTHER);
  if (night) {
    for (let k = 0; k < 4; k++) out(x + (r() - 0.5) * 0.5, y + 0.3 + 0.35 * r(), -d, 0.14 + 0.1 * r(), 0.3 + 0.2 * r(), 0.14, 1, 0.45 + 0.3 * r(), 0.12, 1, 0, 0, 0, 1, KIND.LIGHT, B);
    out(x, y + 0.6, -(d - 0.1), 1.6, 1.3, 0.8, 1, 0.55, 0.2, 0.16, 0, 0, 0, 1, KIND.LIGHT);
  }
  smoke(out, x, y + 0.5, d, r, 0.7);
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) {
    const a = (k / 4) * Math.PI * 2 + r();
    yield* person(out, x + Math.cos(a) * 1.8, y, d + Math.sin(a) * 1.4, r, { sit: true });
  }
}

// --- The beach's small things (trackside, 9 to 28 m) ---------------------------------------------------
// All lie low and along the line, so the window's blur keeps them. Each has a shade on the sand
// beside it (the sun is on the left): on white sand that is what makes a thing stand on the beach.
const BLEACH = [0.66, 0.62, 0.54];
function sandShade(out, x, y, d, a, b, o = 0.34) { out(x + a * 0.25, y + 0.03, -(d - 0.05), a, 0.02, b, 0.36, 0.33, 0.3, o, 0, 0, 0, 1, KIND.GROUND, ST); }
// Driftwood: a bleached trunk the sea threw up, a root plate at one end and two or three stubs of
// branch standing off it, pale along its top and dark underneath.
function driftwood(out, x, y0, d, r) {
  const L = 2.4 + 3 * r(), tr = 0.13 + 0.08 * r(), dir = r() < 0.5 ? -1 : 1, tilt = (r() - 0.5) * 0.8, y = y0 + tr * 0.9;
  const ax = x - dir * L / 2, bx = x + dir * L / 2, ad = d - tilt, bd = d + tilt;
  sandShade(out, x, y0, d, L * 0.5, 0.3 + Math.abs(tilt) * 0.4);
  strutM(out, ax, y - tr * 0.35, -ad, bx, y - tr * 0.2, -bd, tr * 0.9, mul3(BLEACH, 0.5), 5, KIND.OTHER, ST);
  strutM(out, ax, y + tr * 0.25, -ad, bx, y + tr * 0.5, -bd, tr * 0.7, mul3(BLEACH, 1.12), 5, KIND.OTHER, ST);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + r(), rl = 0.35 + 0.3 * r(); strutM(out, ax, y, -ad, ax - dir * 0.15 + Math.cos(a) * 0.1, y + Math.sin(a) * rl, -ad + Math.cos(a) * rl * 0.6, tr * 0.4, mul3(BLEACH, 0.8), 2, KIND.OTHER, ST); }
  const nb = 2 + Math.floor(r() * 2);
  for (let k = 0; k < nb; k++) {
    const t = 0.3 + 0.6 * (k + r()) / nb, px = lerp(ax, bx, t), pd = lerp(ad, bd, t), bl = 0.5 + 0.7 * r();
    strutM(out, px, y, -pd, px + dir * bl * 0.6, y + bl * 0.75, -pd - (r() - 0.5) * 0.4, tr * 0.34, BLEACH, 3, KIND.OTHER, ST);
  }
}
// Beach morning glory: runners out over the sand from one root, pairs of round leaves along them
// and pink trumpets here and there (the flowers answer in the bougainvillea's chorus).
function creeper(out, x, y0, d, r) {
  const nr = 4 + Math.floor(r() * 4), g = chorus(CH.BOUGAIN), y = y0 + 0.06;
  for (let k = 0; k < nr; k++) {
    const a = (k / nr) * Math.PI * 2 + r(), L = 1.2 + 2.2 * r(), ex = Math.cos(a) * L, ed = Math.sin(a) * L * 0.45;
    strutM(out, x, y, -d, x + ex, y, -(d + ed), 0.035, [0.3, 0.36, 0.16], 3, KIND.HEDGE, ST);
    const nl = Math.round(L * 2.4);
    for (let j = 0; j < nl; j++) {
      const t = (j + 0.6) / nl, c = mul3([0.2, 0.42, 0.14], 0.8 + 0.45 * r());
      out(x + ex * t + (r() - 0.5) * 0.2, y + 0.05, -(d + ed * t + (r() - 0.5) * 0.25), 0.15, 0.03, 0.11, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.HEDGE, ST);
      if (r() < 0.22) out(x + ex * t, y + 0.13, -(d + ed * t), 0.085, 0.07, 0.085, 0.78, 0.36, 0.62, 1, 0, 0, 0, 1, KIND.OTHER, g);
    }
  }
}
// Dune grass: a few tussocks of stiff blades, pale at the tips, that bend with the music (kit
// MOVE.SWAY), each with its shade.
function beachGrass(out, x, y0, d, r) {
  const nt = 2 + Math.floor(r() * 3);
  for (let t = 0; t < nt; t++) {
    const tx = x + (r() - 0.5) * 3.4, td = d + (r() - 0.5) * 1.4, h = 0.5 + 0.5 * r(), nb = 6 + Math.floor(r() * 4);
    sandShade(out, tx + 0.2, y0, td, 0.45, 0.2, 0.3);
    for (let k = 0; k < nb; k++) {
      const a = (k / (nb - 1) - 0.5) * 1.7, hh = h * (0.6 + 0.4 * r()), c = mix3([0.3, 0.42, 0.16], [0.62, 0.6, 0.34], r());
      swayStrut(out, tx + Math.sin(a) * 0.08, y0, -td, tx + Math.sin(a) * hh * 0.7, y0 + hh * Math.cos(a * 0.7), -td - (r() - 0.5) * 0.3, 0.03, c, 2, y0, KIND.HEDGE);
    }
  }
}
// A palm frond the wind brought down: a brown rib along the sand, dry leaflets off both sides.
function fallenFrond(out, x, y0, d, r) {
  const L = 2.6 + 1.4 * r(), dir = r() < 0.5 ? -1 : 1, tilt = (r() - 0.5) * 0.9, y = y0 + 0.07, n = 11;
  sandShade(out, x, y0, d, L * 0.5, 0.35, 0.22);
  strutM(out, x - dir * L / 2, y, -(d - tilt), x + dir * L / 2, y + 0.12, -(d + tilt), 0.04, [0.4, 0.3, 0.16], 4, KIND.OTHER, ST);
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, px = x + dir * L * (t - 0.5), pd = d + tilt * (2 * t - 1), ll = 0.55 * (1 - 0.6 * Math.abs(2 * t - 1)) + 0.15;
    const c = mix3([0.5, 0.42, 0.2], [0.36, 0.4, 0.16], r());
    for (const sg of [-1, 1]) strutM(out, px, y + 0.04, -pd, px + dir * 0.18, y + 0.03 + (sg > 0 ? 0.1 : 0), -(pd + sg * ll), 0.035, c, 1, KIND.OTHER, ST);
  }
}
// Fireflies, by night, along the forest's edge and over the verge in front of it: points of
// yellow-green light at every height from the grass to the lower boughs, in loose swarms, each a
// light source (it ignores the night's tint and pulses with the music's hats). Away from a village
// the inland night was black from the track to the skyline.
const FIREFLY = [0.78, 1.0, 0.3];
function* fireflies(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 6, 4)) {
    const r = makeRng(hashInts(W.ws, 497, i));
    const wx = wx0 + 6 * r(), x = wx - ctx.x0;
    if (x < -4 || x >= ctx.length + 4 || xv(X, 'coast', Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx))) > 0.5) continue;
    const sw = noise1(wx / 55, W.ws + 498);
    if (r() > 0.25 + 0.75 * smooth(0.35, 0.65, sw)) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    const edge = xv(X, 'forest', cw) > 0.5 ? xv(X, 'edge', cw) : 40 + 30 * r();
    const n = 6 + Math.floor(r() * 8);
    for (let k = 0; k < n; k++) {
      // (most of them over the verge and against the edge; a few up among the lower boughs)
      const d = Math.max(9, lerp(10, edge + 8, r()));
      const fx = x + (r() - 0.5) * 8, hy = 0.3 + (r() < 0.25 ? 12 * r() : 3.5 * r() * r()), o = 0.7 + 0.3 * r();
      if (d < dLo || d >= dHi || fx < 0 || fx >= ctx.length) continue;
      const sz = Math.max(0.05, 0.0016 * d);
      out(fx, W.H(wx, d) + hy, -d, sz, sz, sz, FIREFLY[0], FIREFLY[1], FIREFLY[2], o, 0, 0, 0, 1, KIND.LIGHT, B);
    }
    if (out.due()) yield;
  }
}
// Beach torches, by night: a bamboo pole stuck in the sand with a flame in a cup at its top (a
// light source, on the beat) and a pool of warm light on the sand round its foot. They stand in
// ones and twos along the back of the beach, between the palms.
function* torches(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 18, 3)) {
    const r = makeRng(hashInts(W.ws, 499, i));
    if (r() > 0.8) continue;
    const wx = wx0 + 18 * r(), x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length || xv(X, 'coast', wx) < 0.7) continue;
    const sd = xv(X, 'shore', wx), d = Math.max(31, sd - 12 - 26 * r());
    if (d < dLo || d >= dHi || d > sd - 5) continue;
    const y = W.H(wx, d), h = 2.3 + 0.5 * r(), lean = (r() - 0.5) * 0.3, k0 = Math.max(1, d / 38);
    strutM(out, x, y - 0.1, -d, x + lean, y + h, -d, 0.05 * k0, C.bamboo, 4, KIND.OTHER, ST);
    out(x + lean, y + h + 0.05, -d, 0.12 * k0, 0.1 * k0, 0.12, 0.2, 0.15, 0.1, 1, 0, 0, 0, 1, KIND.OTHER, ST);
    for (let k = 0; k < 3; k++) out(x + lean + (r() - 0.5) * 0.08, y + h + (0.2 + 0.15 * k) * k0, -d, (0.11 - 0.02 * k) * k0, 0.17 * k0, 0.1, 1, 0.5 + 0.18 * k, 0.12, 1, 0, 0, 0, 1, KIND.LIGHT, B);
    out(x + lean, y + h + 0.3, -(d - 0.1), 0.9 * k0, 0.9 * k0, 0.5, 1, 0.55, 0.2, 0.16, 0, 0, 0, 1, KIND.LIGHT);
    // (the pool on the sand: metres deep, or the ground's foreshortening leaves a hairline)
    for (let k = 0; k < 6; k++) out(x + (r() - 0.5) * 5, y + 0.16, -(d + (r() - 0.5) * 9), 2.2, 0.03, 3.2, 1, 0.62, 0.3, 0.2, 0, 0, 0, 1, KIND.LIGHT);
    if (out.due()) yield;
  }
}

// --- Water furniture ------------------------------------------------------------------------------
// The surf on the reef: a broken line of white standing proud of the water (a flat strip parallel to
// the track would be thinner than a pixel), the pale wash behind it, spray (MOVE.VAPOUR).
function* surfLine(ctx, out, W, X, dLo, dHi) {
  const L = ctx.length;
  let x = 0;
  while (x < L) {
    const wx = ctx.x0 + x;
    const rf = xv(X, 'reef', wx), c = xv(X, 'coast', wx);
    const st = Math.max(0.8, detail(out, rf, 1.6) * 1.4);
    if (rf >= dLo && rf < dHi && c > 0.3) {
      const brk = noise1(wx / (25 + 0.02 * rf), W.ws + 81);
      if (brk > 0.3) {
        const k = smooth(0.3, 0.55, brk), h = 0.35 + 0.6 * k;
        const dd = rf + 4 * (noise1(wx / 60, W.ws + 82) - 0.5);
        const cc = mul3(C.foam, 0.92 + 0.08 * noise1(wx / 7, W.ws + 83));
        out(x, SEA + h * 0.6, -dd, st * 0.75, h * 0.6, Math.max(0.5, st * 0.4), cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, KIND.GROUND);
        out(x, SEA + 0.05, -(dd - 6 - 3 * k), st * 0.75, 0.05, 4 + 3 * k, 0.5, 0.74, 0.72, 0.9, 0, 0, 0, 1, KIND.GROUND);
        if (brk > 0.7 && ((wx / st) | 0) % 7 === 0) out(x, SEA + h + 0.6, -(dd + 1), 1.6 + rf * 0.002, 0.9, 1.2, 0.8, 0.8, 0.8, 0.35, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
      }
    }
    x += st;
    if (out.due()) yield;
  }
}
// The waterline: a thin line of foam where small waves break on the sand, standing a little proud.
function* shoreLine(ctx, out, W, X, dLo, dHi) {
  const L = ctx.length, glow = lightsOn(ctx);
  let x = 0;
  while (x < L) {
    const wx = ctx.x0 + x, sd = xv(X, 'shore', wx);
    const st = Math.max(0.35, detail(out, sd, 1.4));
    if (sd >= dLo && sd < dHi) {
      const k = noise1(wx / 6, W.ws + 84);
      out(x, SEA + 0.08 + 0.1 * k, -(sd + 0.6), st * 0.8, 0.07 + 0.08 * k, 0.5, 0.8, 0.8, 0.78, 1, 0, 0, 0, 1, KIND.GROUND);
      if (k > 0.55) out(x, SEA + 0.2, -(sd + 3 + 4 * k), st * 0.8, 0.12, 0.25, 0.68, 0.84, 0.8, 0.9, 0, 0, 0, 1, KIND.GROUND);
      // by night the breaking edge shines of itself (the sea's phosphorescence): broken runs of
      // blue-green light along the wash, on the beat
      if (glow && noise1(wx / 11, W.ws + 85) > 0.42) out(x, SEA + 0.12 + 0.1 * k, -(sd + 0.5 + (k > 0.55 ? 3.4 : 0)), st * 0.8, 0.05 + 0.05 * k, 0.3, 0.3, 0.86, 1.0, 0.55 + 0.4 * k, 0, 0, 0, 1, KIND.LIGHT, B);
    }
    x += st;
    if (out.due()) yield;
  }
}
// Rain: thin streaks falling through a 16 m slab of air (kit MOVE.FALL), each at its own distance.
function* rain(ctx, out, X, dLo, dHi, per) {
  const rng = ctx.rng, L = ctx.length;
  let amt = 0;
  for (let k = 0; k <= 8; k++) amt += xv(X, 'rain', ctx.x0 + L * k / 8) / 9;
  if (amt < 0.02) return;
  const n = Math.round(per * amt * out.density);
  for (let i = 0; i < n; i++) {
    const x = rng() * L;
    if (rng() > xv(X, 'rain', ctx.x0 + x)) continue;
    const d = dLo + (dHi - dLo) * Math.pow(rng(), 1.6);
    // short, fine drops, as the monsoon's (a splat shows to about twice its size each way: at 0.25 + 0.012 d
    // a streak was a line four to nine metres tall, and a line that long falling through a 16 m column
    // looks like a scratch standing still on the glass), fainter with distance
    const w = Math.max(0.01, 0.0009 * d - 0.0004 * Math.max(0, d - 25)), h = Math.max(w * 3.2, 0.14 + 0.006 * d);
    out(x, -3.4 + 16 * rng(), -d, w, h, w, 0.72, 0.75, 0.78, 0.4 * (1 - 0.7 * smooth(18, 100, d)), 0, 0, 0, 1, KIND.OTHER, MOVE.FALL);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Placement: world cells, shared by the bands (each draws what its centre puts in the band)
// ---------------------------------------------------------------------------------------------
// Coconut palms along the shore: clumps of one to three per 9 m of beach, leaning out over the sand
// toward the water, and groves behind the beach where the coast turns away. Now and then a hammock
// is slung between two of them.
const PALMCELL = 9;
function palmCell(W, i) {
  return cache(W, 'pm', i, () => {
    const r = makeRng(hashInts(W.ws, 401, i));
    const wx0 = i * PALMCELL;
    const x = xinfo(W, wx0 + PALMCELL / 2);
    if (x.coast < 0.2 || r() > 0.72) return null;
    const dB = x.shore - 2, dA = Math.max(26, x.shore - x.beach * 0.5 - 60 * (1 - x.coast) - 12);
    if (dB < dA + 2) return null;
    const n = 1 + (r() < 0.45 ? 1 : 0) + (r() < 0.15 ? 1 : 0);
    const palms = [];
    for (let k = 0; k < n; k++) {
      const wx = wx0 + r() * PALMCELL, d = dA + (dB - dA) * Math.pow(r(), 0.6);
      palms.push({ wx, d, ...palmDesc(r, 0, 0, d) });
    }
    let hm = null;
    if (n >= 2 && r() < 0.4) {
      const a = palms[0], b = palms[1], dx = Math.abs(a.wx - b.wx), dd = Math.abs(a.d - b.d);
      if (dx > 3 && dx < 8 && dd < 3) hm = { a: 0, b: 1, seed: hashInts(W.ws, 402, i) };
    }
    return { palms, hm };
  });
}
function* palms(ctx, out, W, dLo, dHi, opts = {}) {
  for (const { i } of cellsAround(ctx, PALMCELL, 12)) {
    const c = palmCell(W, i);
    if (!c) continue;
    const descs = [];
    for (let k = 0; k < c.palms.length; k++) {
      const p = c.palms[k];
      if (p.d < dLo || p.d >= dHi) { descs.push(null); continue; }
      const q = { ...p, x: p.wx - ctx.x0, y: W.H(p.wx, p.d) - 0.25 };
      descs.push(q);
      // the first palm of a clump on one pair of groups, the others on the other; cell by cell
      // they alternate within the pair
      yield* coconutPalm(ctx, gOut(out, k === 0 ? PAIR.PALM : PAIR.PALM2, i), q);
      // its shade on the sand (the sun is high on the left): the crown's ragged blot a little to
      // the right of its foot. Without it the palms stood on the beach like cut-outs. (Seen from
      // 2.6 m up at 60 m the ground is foreshortened fifteen times: the blot is metres deep, and a
      // trunk's line of shade would be a fifth of a pixel, so there is none.)
      if (p.d < 160 && !opts.noShade) {
        const sr = makeRng(hashInts(W.ws, 405, i, k)), top = palmP(q, 1), sx = top[0] + p.H * 0.42, sdp = top[2] + p.H * 0.06, gy = W.H(ctx.x0 + sx, sdp) + 0.14;
        if (gy > SEA + 0.3) {
          for (let f = 0; f < 7; f++) {
            const a = (f / 7) * Math.PI * 2 + sr(), fl = p.H * (0.16 + 0.1 * sr());
            out(sx + Math.cos(a) * fl, gy, -(sdp + Math.sin(a) * fl * 0.8), fl * 0.75, 0.02, fl * 0.6, 0.36, 0.34, 0.31, 0.42, 0, 0, 0, 1, KIND.GROUND, ST);
          }
        }
      }
      // now and then a monkey or two in the crown, or one halfway up the trunk
      const mr = makeRng(hashInts(W.ws, 403, i, k));
      if (mr() < 0.12 && p.d < 150) {
        const top = palmP(q, 0.97), nm = 1 + Math.floor(mr() * 2);
        for (let j = 0; j < nm; j++) monkey(out, top[0] + (mr() - 0.5) * 1.6, top[1] - 0.55, top[2] - 0.6, mr, mr() < 0.3 ? 'hang' : 'sit');
      } else if (mr() < 0.03 && p.d < 120) { const m = palmP(q, 0.5); monkey(out, m[0] - 0.25, m[1], m[2] - 0.35, mr, 'sit'); }
    }
    if (c.hm && descs[c.hm.a] && descs[c.hm.b]) {
      const a = palmP(descs[c.hm.a], 0.12), b = palmP(descs[c.hm.b], 0.12);
      yield* hammock(out, a, b, (a[2] + b[2]) / 2, makeRng(c.hm.seed));
    }
  }
}

// Things on the beach and in the lagoon, one world cell at a time.
function* beachLife(ctx, out, W, X, dLo, dHi, night) {
  const xi = {};
  for (const { i, wx0 } of cellsAround(ctx, 50, 30)) {
    const r = makeRng(hashInts(W.ws, 411, i));
    const wx = wx0 + 50 * r(), x = wx - ctx.x0;
    if (x < -27 || x > ctx.length + 27) continue;
    // the shore and the coast at the thing's own world x (not clamped to the chunk), so the two
    // chunks either side of a seam place it alike
    xinfo(W, wx, xi);
    const sd = xi.shore, c = xi.coast;
    if (c < 0.6) continue;
    const u = r();
    if (u < 0.28) {
      // an outrigger canoe drawn up on the sand above the water's edge, never closer than 36 m (the
      // blur eats a hull inside about 30 m); now and then a second one beside it
      const d = Math.max(36, sd - 5 - 14 * r());
      if (d >= dLo && d < dHi && d < sd - 3) {
        yield* canoe(ctx, out, x, W.H(wx, d) + 0.02, d, r, { beached: true });
        const r2 = makeRng(hashInts(W.ws, 409, i));
        if (r2() < 0.4) {
          const x2 = x + (r2() < 0.5 ? -1 : 1) * (9 + 4 * r2()), d2 = Math.max(36, d + (r2() - 0.5) * 6);
          if (d2 < sd - 3) yield* canoe(ctx, out, x2, W.H(x2 + ctx.x0, d2) + 0.02, d2, r2, { beached: true });
        }
      }
    } else if (u < 0.4) {
      const d = Math.max(34, sd - 10 - 14 * r());
      if (d >= dLo && d < dHi && d < sd - 3) yield* fire(ctx, out, x, W.H(wx, d), d, r, night);
    } else if (u < 0.52) {
      const d = Math.max(34, sd - 12 - 12 * r());
      if (d >= dLo && d < dHi && d < sd - 3) yield* dryingNets(ctx, out, W, x, d, r);
    } else if (u < 0.75) {
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const d = Math.max(30, sd - 2 - 9 * r());
        if (d >= dLo && d < dHi) yield* person(out, x + k * 1.6, W.H(wx, d), d, r, { hat: r() < 0.3 });
      }
      // a dog or two with them, or trotting along the waterline on its own
      if (r() < 0.6) {
        const d = Math.max(30, sd - 1.5 - 5 * r());
        if (d >= dLo && d < dHi) { dog(out, x + 3 + 4 * r(), W.H(wx, d), d, r); tally('dog', x); }
      }
    }
  }
  // children in the shallows, fishermen casting nets
  for (const { i, wx0 } of cellsAround(ctx, 110, 10)) {
    const r = makeRng(hashInts(W.ws, 412, i));
    const wx = wx0 + 110 * r(), x = wx - ctx.x0;
    if (x < -10 || x > ctx.length + 10) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) < 0.7) continue;
    const sd = xv(X, 'shore', cw);
    const u = r();
    if (u < 0.35) { const d = sd + 3 + 6 * r(); if (d >= dLo && d < dHi) yield* children(ctx, out, x, d, r); }
    else if (u < 0.65) { const d = sd + 6 + 10 * r(); if (d >= dLo && d < dHi) yield* netCaster(ctx, out, x, d, r); }
  }
  // boats in the lagoon, at anchor or under way
  for (const { i, wx0 } of cellsAround(ctx, 45, 10)) {
    const r = makeRng(hashInts(W.ws, 413, i));
    if (r() > 0.32) continue;
    const wx = wx0 + 45 * r(), x = wx - ctx.x0;
    if (x < -8 || x > ctx.length + 8) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) < 0.6) continue;
    const sd = xv(X, 'shore', cw), rf = xv(X, 'reef', cw);
    const d = sd + 14 + (Math.min(rf - 30, 290) - sd - 14) * r();
    if (d < dLo || d >= dHi || d > rf - 25) continue;
    const air = airLift(ctx, W, wx, d);
    if (r() < 0.55) yield* canoe(ctx, out, x, SEA + air, d, r, air ? { kind: KIND.SURREAL } : {});
    else yield* fishingBoat(ctx, out, x, SEA + air, d, r, night, air ? { kind: KIND.SURREAL } : {});
  }
  // birds: frigatebirds soaring high, pelicans in a line low over the water, a heron crossing. Each
  // flock in its own flight cell, within 10 m of its middle; soarers within 120 m of the track,
  // steady fliers (pelicans, herons) within 84 m
  for (const { i, wx0 } of cellsAround(ctx, 90, 40)) {
    const r = makeRng(hashInts(W.ws, 414, i));
    if (r() > 0.9) continue;
    const fc = flightCell(wx0 + 90 * r());
    const wx = fc.wx, x = wx - ctx.x0;
    if (x < -40 || x > ctx.length + 40) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) < 0.5) continue;
    const sd = xv(X, 'shore', cw), u = r();
    if (u < 0.4) {
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) { const d = 55 + 60 * r(), bx = x + (r() - 0.5) * 14, by = Math.min(20 + 30 * r(), 2 + 0.38 * d); if (d >= dLo && d < dHi) yield* seabird(out, bx, by, d, r, 'frigate', fc.dir); }
    } else if (u < 0.85) {
      const n = 3 + Math.floor(r() * 4), d = Math.min(76, Math.max(40, sd + 5) + 30 * r()), y = SEA + 3 + 3 * r();
      // a line astern, the leader in front
      if (d >= dLo && d < dHi) for (let k = 0; k < n; k++) yield* seabird(out, x + fc.dir * (6.5 - k * 2.4), y + 0.3 * k, d + k * 0.8, r, 'pelican', fc.dir);
    } else {
      const d = 40 + 36 * r(), y = SEA + 5 + 6 * r();
      if (d >= dLo && d < dHi) yield* seabird(out, x, y, d, r, 'heron', fc.dir);
    }
  }
  // in the shallows: flamingos or scarlet ibis in a flock, an egret or a heron alone
  for (const { i, wx0 } of cellsAround(ctx, 100, 20)) {
    const r = makeRng(hashInts(W.ws, 416, i));
    if (r() > 0.65) continue;
    const wx = wx0 + 100 * r(), x = wx - ctx.x0;
    if (x < -20 || x > ctx.length + 20) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) < 0.6) continue;
    const sd = xv(X, 'shore', cw), u = r();
    const sp = u < 0.35 ? WADERS.flamingo : u < 0.6 ? WADERS.ibis : u < 0.85 ? WADERS.egret : WADERS.heron;
    const n = sp === WADERS.flamingo ? 5 + Math.floor(r() * 8) : sp === WADERS.ibis ? 4 + Math.floor(r() * 6) : 1 + Math.floor(r() * 2);
    const d0 = sd + 4 + 18 * r();
    for (let k = 0; k < n; k++) {
      const bx = x + (r() - 0.5) * (n > 2 ? 16 : 4), bd = d0 + (r() - 0.5) * 5;
      if (bd >= dLo && bd < dHi && bd > 30) { wader(out, bx, SEA, bd, r, sp); tally(sp === WADERS.flamingo ? 'flamingo' : sp === WADERS.ibis ? 'ibis' : 'egret/heron (wading)', bx); }
    }
    if (out.due()) yield;
  }
  // on the sand: crabs near the water, now and then a turtle hauled out
  for (const { i, wx0 } of cellsAround(ctx, 30, 6)) {
    const r = makeRng(hashInts(W.ws, 417, i));
    const wx = wx0 + 30 * r(), x = wx - ctx.x0;
    if (x < -6 || x > ctx.length + 6) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) < 0.6) continue;
    const sd = xv(X, 'shore', cw), u = r();
    if (u < 0.45) {
      const n = 3 + Math.floor(r() * 6);
      for (let k = 0; k < n; k++) {
        const cx = x + (r() - 0.5) * 8, cd = sd - 1 - 5 * r();
        if (cd >= dLo && cd < dHi && cd > 30) { crab(out, cx, W.H(ctx.x0 + cx, cd), cd, r); tally('crab', cx); }
      }
    } else if (u < 0.55) {
      const td = sd - 6 - 6 * r();
      if (td >= dLo && td < dHi && td > 30) { turtle(out, x, W.H(wx, td) - 0.05, td, r, sd); tally('turtle', x); }
    }
  }
  // in the lagoon: dolphins' backs breaking the water, flying fish skimming it
  for (const { i, wx0 } of cellsAround(ctx, 160, 20)) {
    const r = makeRng(hashInts(W.ws, 418, i));
    const wx = wx0 + 160 * r(), x = wx - ctx.x0;
    if (x < -20 || x > ctx.length + 20) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) < 0.6) continue;
    const sd = xv(X, 'shore', cw), rf = xv(X, 'reef', cw), u = r();
    if (u < 0.4) {
      const n = 2 + Math.floor(r() * 3), d0 = sd + 25 + (Math.min(rf - 30, 260) - sd - 25) * r(), dir = r() < 0.5 ? -1 : 1;
      for (let k = 0; k < n; k++) {
        const bx = x + dir * k * (3 + 2 * r()), bd = d0 + (r() - 0.5) * 6;
        if (bd >= dLo && bd < dHi && bd < rf - 20) { dolphin(out, bx, bd, r, dir); tally('dolphin', bx); }
      }
    } else if (u < 0.7 && sd < 95) {
      const fc = flightCell(wx), fx = fc.wx - ctx.x0, n = 3 + Math.floor(r() * 4), d0 = Math.max(sd + 6, 32) + 12 * r();
      for (let k = 0; k < n; k++) {
        const bd = Math.min(112, d0 + (r() - 0.5) * 8), by = SEA + 0.4 + 0.9 * r(), bx = fx + (r() - 0.5) * 12;
        if (bd >= dLo && bd < dHi) { flyingFish(out, bx, by, bd, fc.dir); tally('flying fish', bx); }
      }
    }
    if (out.due()) yield;
  }
}
// Jetties, piers and beach bars; lighthouses on the points.
function* coastSites(ctx, out, W, X, dLo, dHi, night) {
  for (const { i } of cellsAround(ctx, JCELL, 300)) {
    const s = coastSite(W, i);
    if (!s) continue;
    if (s.kind === 'resort') yield* resort(ctx, out, W, s, dLo, dHi, night);
    if (s.kind === 'pier') yield* pier(ctx, out, W, s, dLo, dHi, night);
    if (s.bar) {
      const x = s.bar.wx - ctx.x0;
      if (x > -12 && x < ctx.length + 12) {
        const sd = xinfo(W, s.bar.wx).shore, d = Math.max(32, sd - 20);
        if (d >= dLo && d < dHi && d < sd - 5) yield* beachBar(ctx, out, W, x, d, makeRng(hashInts(s.seed, 5)), night);
      }
    }
  }
  for (const { i } of cellsAround(ctx, PCELL, 100)) {
    const p = pointSite(W, i);
    if (!p || !p.light) continue;
    const x = p.wx - ctx.x0;
    if (x < -20 || x > ctx.length + 20) continue;
    const xi = xinfo(W, p.wx);
    if (xi.coast < 0.7) continue;
    const d = xi.shore - 22;
    if (d >= dLo && d < dHi) yield* lighthouse(ctx, out, W, x, d, makeRng(p.seed), night);
  }
}
// Islets: a cay of white sand with a fringe of shallow water, and palms.
function* islets(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, ICELL, 80)) {
    const s = islet(W, i);
    if (!s || s.d < dLo || s.d >= dHi) continue;
    const r = makeRng(s.seed);
    for (let k = 0; k < s.palms; k++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * s.R * 0.55;
      const wx = s.wx + Math.cos(a) * rr, d = s.d + Math.sin(a) * rr * 0.8;
      const p = palmDesc(r, wx - ctx.x0, isletH(s, wx, d) - 0.2, d, 1);
      p.ld = (r() - 0.5) * 0.4;
      if (p.x > -15 && p.x < ctx.length + 15) yield* coconutPalm(ctx, gOut(out, PAIR.PALM2, i + k), p);
    }
    // bushes on the crown of the cay
    const bs = detail(out, s.d, 1.2);
    yield* blob(ctx, out, s.wx - ctx.x0, SEA + s.h + 1.2, s.d, s.R * 0.45, 1.8, s.R * 0.3, { n: clamp(Math.round(s.R * 6 / (bs * bs)), 8, 300), color: C.scrub, rng: r, kind: KIND.HEDGE, inner: 0.4 });
  }
}
// Boats far out beyond the reef: sails and fishing boats.
function* farBoats(ctx, out, W, X, dLo, dHi, night) {
  for (const { i, wx0 } of cellsAround(ctx, 220, 20)) {
    const r = makeRng(hashInts(W.ws, 415, i));
    if (r() > 0.5) continue;
    const wx = wx0 + 220 * r(), x = wx - ctx.x0;
    if (x < -10 || x > ctx.length + 10) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) < 0.6) continue;
    const d = xv(X, 'reef', cw) + 60 + 1800 * r();
    if (d < dLo || d >= dHi) continue;
    const air = airLift(ctx, W, wx, d);
    if (r() < 0.5) yield* canoe(ctx, out, x, SEA + air, d, r, { sail: true, ...(air ? { kind: KIND.SURREAL } : {}) });
    else yield* fishingBoat(ctx, out, x, SEA + air, d, r, night, { sail: true, ...(air ? { kind: KIND.SURREAL } : {}) });
  }
}

// --- inland ---
// The forest edge: a front row of rounded crowns in many greens down to the ground, a second row
// behind, now and then a giant standing above them, tree ferns, banana plants and dark shrubs in
// front, lianas hanging from the crowns, flowering trees in red and orange.
const ECELL = 7;
// A liana may be slung to the next crown along only where the forest edge goes on level there.
function loopOk(W, wx, edge) { const o = xinfo(W, wx); return o.forest > 0.5 && Math.abs(o.edge - edge) < 6; }
function* forestEdge(ctx, out, W, X, dLo, dHi) {
  const scale = (ctx.dials && ctx.dials.scale) || 0;
  for (const { i, wx0 } of cellsAround(ctx, ECELL, 10)) {
    const r = makeRng(hashInts(W.ws, 421, i));
    const wx = wx0 + ECELL * r(), x = wx - ctx.x0;
    if (x < -10 || x > ctx.length + 10) { continue; }
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'forest', cw) < 0.5) continue;
    const edge = xv(X, 'edge', cw);
    const fEnd = xv(X, 'fEnd', cw);
    const ground = (d) => W.H(wx, d) - 0.3;
    const list = [];
    list.push(['tree', edge + 3 + 4 * r(), 15 + 12 * r(), 9 + 6 * r()]);
    if (r() < 0.75) list.push(['tree', edge + 12 + 6 * r(), 20 + 14 * r(), 11 + 6 * r()]);
    if (r() < 0.04) list.push(['giant', edge + 16 + 22 * r()]);
    if (r() < 0.35) list.push(['fern', edge - 1 + 3 * r()]);
    if (r() < 0.3) list.push(['banana', edge - 3 + 2 * r()]);
    if (r() < 0.6) list.push(['shrub', edge - 1 + 2 * r()]);
    if (r() < 0.35) list.push(['shrub', edge + 1 + 3 * r()]);
    // the understorey and the edge's face: small trees, slender palms, a cecropia, and in front of
    // them heliconias, gingers, elephant ears, a bird-of-paradise, flowering shrubs, a fallen log
    // (at a small budget fewer of them, so the band's props stay inside its share)
    const q = clamp(0.3 + 0.7 * out.density, 0.5, 1);
    if (r() < 0.4 * q) list.push(['under', edge + 1 + 3 * r(), 6 + 4 * r(), 4 + 3 * r()]);
    if (r() < q * 0.25) list.push(['apalm', edge + 3 * r()]);
    if (r() < 0.07) list.push(['cecropia', edge - 1 + 3 * r()]);
    if (r() < q * 0.6) list.push(['helic', edge - 3 + 3 * r()]);
    if (r() < q * 0.3) list.push(['helic', edge - 1 + 2 * r()]);
    if (r() < q * 0.28) list.push(['ginger', edge - 2 + 3 * r()]);
    if (r() < 0.06) list.push(['bop', edge - 3.5 + 2 * r()]);
    if (r() < q * 0.5) list.push(['ear', edge - 3 + 3 * r()]);
    if (r() < q * 0.12) list.push(['shrubF', edge - 4 + 3 * r()]);
    if (r() < 0.07) list.push(['log', edge - 5 + 4 * r()]);
    const lia = r() < 0.3, fl = r() < 0.08 ? C.flowers[Math.floor(r() * 4)] : null, col = C.j[Math.floor(r() * 6)];
    const epi = r(), perch = r(), loop = r() < 0.25;
    let front = true;
    for (const [t, d, H, Wc] of list) {
      if (d < dLo || d >= dHi || d > fEnd) { if (t === 'tree') front = false; continue; }
      const tr = makeRng(hashInts(W.ws, 422, i, Math.round(d)));
      if (t === 'tree' && scale > 0 && d < edge + 10 && (hashInts(W.ws, 423, i) & 1023) / 1023 < 0.3 * scale) {
        const fr = makeRng(hashInts(W.ws, 424, i));
        const R = 5.5 + 4 * fr();
        bigFlower(out, x, ground(d) + H - 1 + R * 0.35, d - Wc * 0.25, R, fr);
      }
      // each plant through its own grove group: the front row on one pair, everything behind and
      // under it on the other, neighbours (cell by cell) alternating
      const isFront = t === 'tree' && front;
      const go = t === 'tree' ? (isFront ? gOut(out, PAIR.CANOPY, i) : gOut(out, PAIR.BACK, i + 1)) : t === 'giant' ? gOut(out, PAIR.CANOPY, i + 1) : gOut(out, PAIR.UNDER, i);
      const y0 = ground(d);
      if (t === 'tree') {
        front = false;
        yield* jungleTree(ctx, go, x, y0, d, { H, W: Wc, rng: tr, col, flower: fl, cap: d < edge + 8 ? 300 : 160, buttress: isFront && H > 21 && d < 140 });
        if (lia && Wc < 13) liana(go, x + (tr() - 0.5) * Wc * 0.5, y0 + H * 0.62, d - Wc * 0.3, H * 0.55, tr);
        if (!isFront || d > 160) continue;
        const cb = y0 + H - 0.7 * Wc;                // the underside of the crown
        // a liana slung from this crown to the next along the line
        if (loop && d < 120 && loopOk(W, wx + ECELL + 2, edge)) lianaLoop(go, x + Wc * 0.2, cb + 1.5, d - Wc * 0.25, x + ECELL + 2, cb + 0.5 + 2 * tr(), d - Wc * 0.2, 2.5 + 3 * tr(), tr);
        // bromeliads and orchids on the trunk, on the side facing the line
        if (epi < 0.5 && cb > y0 + 4) {
          const ne = 1 + Math.floor(tr() * 3);
          for (let k = 0; k < ne; k++) {
            const ey = y0 + 2.5 + (cb - y0 - 3) * tr(), ed = d - Math.max(0.25, H * 0.016) - 0.1;
            if (tr() < 0.7) bromeliad(go, x + (tr() - 0.5) * 0.5, ey, ed, tr); else orchidSpray(go, x, ey, ed, tr);
          }
        }
        // a bare branch reaching out toward the line under the crown, with monkeys or a toucan on it
        if (perch < 0.24 && cb > y0 + 5 && d < 130) {
          const sg = tr() < 0.5 ? -1 : 1, by = y0 + (cb - y0) * (0.6 + 0.2 * tr()), bl = 3 + 2 * tr();
          const ex = x + sg * bl * 0.8, ey = by + 0.7, ed = d - bl * 0.6;
          strut(go, x, by, -d, ex, ey, -ed, limb(0.13, d), mul3(C.trunk, 0.8), 4, 1, KIND.HEDGE);
          if (perch < 0.16) {
            const nm = 1 + Math.floor(tr() * 3);
            for (let k = 0; k < nm; k++) {
              const f = 0.4 + 0.55 * (k + tr() * 0.5) / nm;
              monkey(out, lerp(x, ex, f), lerp(by, ey, f) + 0.08, lerp(d, ed, f) - 0.15, tr, tr() < 0.3 ? 'hang' : 'sit');
            }
          } else { toucanPerched(out, lerp(x, ex, 0.8), lerp(by, ey, 0.8) + 0.08, lerp(d, ed, 0.8) - 0.15, tr); tally('toucan (perched)', x); }
        }
      } else if (t === 'giant') yield* giantTree(ctx, go, x, y0, d, tr);
      else if (t === 'fern') yield* treeFern(ctx, go, x, y0, d, tr);
      else if (t === 'banana') yield* bananaPlant(ctx, go, x, y0, d, tr);
      else if (t === 'under') yield* jungleTree(ctx, go, x, y0, d, { H, W: Wc, rng: tr, col: mix3(C.j[Math.floor(tr() * 6)], C.j[4], 0.3), cap: 160 });
      else if (t === 'apalm') yield* coconutPalm(ctx, go, { x, y: y0 - 0.1, d, H: 8 + 6 * tr(), lx: (tr() - 0.5) * 0.12, ld: (tr() - 0.5) * 0.08, seed: Math.floor(tr() * 4294967295) }, { frondK: 0.72, thick: 0.55, noNuts: true });
      else if (t === 'cecropia') yield* cecropia(ctx, go, x, y0, d, tr, out);
      else if (t === 'helic') yield* heliconia(ctx, go, x, y0, d, tr);
      else if (t === 'ginger') yield* ginger(ctx, go, x, y0, d, tr);
      else if (t === 'bop') yield* birdOfParadise(ctx, go, x, y0, d, tr);
      else if (t === 'ear') yield* elephantEar(ctx, go, x, y0, d, tr);
      else if (t === 'shrubF') yield* floweringShrub(ctx, go, x, y0, d, tr, tr() < 0.4 ? 'bougain' : 'hibiscus');
      else if (t === 'log') yield* fallenLog(ctx, go, x, y0, d, tr);
      else {
        const sw = 5 + 4 * tr(), sh = 3 + 3 * tr();
        const bs = detail(out, d, 1.4);
        yield* blob(ctx, go, x, y0 + sh * 0.45, d, sw / 2, sh * 0.6, sw * 0.35, { n: clamp(Math.round(sw * sh * 1.6 / (bs * bs)), 6, 6 + 150 * out.density), color: mul3(C.j[Math.floor(tr() * 6)], 0.75), rng: tr, kind: KIND.HEDGE, inner: 0.5, amb: 0.5 });
      }
    }
  }
}
// The open ground in front of the forest: banana plantations, pasture with buffalo, lone trees.
function* fields(ctx, out, W, X, dLo, dHi) {
  // banana plantations: plants on a grid, near the line
  const G = 5.5;
  for (const { i, wx0 } of cellsAround(ctx, G, 4)) {
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx0 + G / 2));
    if (Math.round(xv(X, 'field', cw)) !== 1 || xv(X, 'coast', cw) > 0.5) continue;
    const edge = xv(X, 'edge', cw), rn = xv(X, 'river', cw);
    const dMax = Math.min(rn > 0 ? rn - 4 : edge - 5, 95);
    for (let j = Math.ceil(Math.max(dLo, 11) / G); j * G < Math.min(dHi, dMax); j++) {
      const r = makeRng(hashInts(W.ws, 431, i, j));
      if (r() < 0.12) continue;
      const wx = wx0 + G * (0.3 + 0.4 * r()), d = j * G + G * (0.3 + 0.4 * r());
      if (d < dLo || d >= dHi || (dHi <= 30 && d > 27)) continue;
      if (villageAt(W, wx, d)) continue;
      yield* bananaPlant(ctx, gOut(out, PAIR.UNDER, i + j), wx - ctx.x0, W.H(wx, d) - 0.1, d, r, { H: 3.4 + 1.4 * r() });
    }
  }
  // pasture: buffalo grazing; lone trees and palms on the open ground
  for (const { i, wx0 } of cellsAround(ctx, 80, 10)) {
    const r = makeRng(hashInts(W.ws, 432, i));
    const wx = wx0 + 80 * r(), x = wx - ctx.x0;
    if (x < -10 || x > ctx.length + 10) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) > 0.4) continue;
    const f = Math.round(xv(X, 'field', cw)), edge = xv(X, 'edge', cw), rn = xv(X, 'river', cw);
    const open = rn > 0 ? rn - 6 : edge - 8;
    if (open < 50) continue;
    const d = 40 + (Math.min(open, 140) - 40) * r();
    if (d < dLo || d >= dHi || villageAt(W, wx, d)) continue;
    if (f === 0 && r() < 0.7) {
      const n = 1 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) yield* buffalo(out, x + (r() - 0.5) * 14, W.H(wx, d) - 0.05, d + (r() - 0.5) * 8, r, false);
    } else if (f !== 1 && r() < 0.5) {
      const tr = makeRng(hashInts(W.ws, 433, i));
      if (tr() < 0.4) yield* coconutPalm(ctx, gOut(out, PAIR.PALM, i), palmDesc(tr, x, W.H(wx, d) - 0.2, d, 0.3));
      else yield* jungleTree(ctx, gOut(out, PAIR.CANOPY, i), x, W.H(wx, d) - 0.3, d, { H: 12 + 8 * tr(), W: 10 + 6 * tr(), rng: tr, col: C.j[Math.floor(tr() * 6)], flower: tr() < 0.3 ? C.flowers[Math.floor(tr() * 4)] : null });
    } else if (f === 2 && r() < 0.6) yield* person(out, x, W.H(wx, d), d, r, { hat: true, arms: 'carry' });
  }
}
function* meadow(ctx, out, W, X, dLo, dHi) {
  // The open grass between the line and the forest (pasture and rough grass): clumps of tall
  // plumed grass, flowering shrubs, tree ferns and fallen logs scattered over it. Bare, it passed
  // the window as a flat green slab from the cess to the trees, half the frame deep. (Drawn before
  // the forest edge, which takes what is left of the band's prop allowance.)
  const MG = 11;
  for (const { i, wx0 } of cellsAround(ctx, MG, 4)) {
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx0 + MG / 2));
    // (also where the coast turns away and the grass runs on to the palm belt behind the beach)
    const f = Math.round(xv(X, 'field', cw)), co = xv(X, 'coast', cw);
    if (co > 0.75 || (co <= 0.5 && (f === 1 || f === 2))) continue;
    const edge = xv(X, 'edge', cw), rn = xv(X, 'river', cw), fEnd = xv(X, 'fEnd', cw);
    const dMax = Math.min(dHi, rn > 0 ? rn - 6 : fEnd > edge ? edge - 6 : Math.min(fEnd - 6, 220));
    for (let j = Math.ceil(Math.max(dLo, 30) / MG); j * MG < dMax; j++) {
      const r = makeRng(hashInts(W.ws, 436, i, j)), u = r();
      if (u > 0.56) continue;
      const wx = wx0 + MG * r(), d = j * MG + MG * r(), x = wx - ctx.x0;
      if (!(x >= 0 && x < ctx.length) || d < dLo || d >= dMax || villageAt(W, wx, d)) continue;
      const y = W.H(wx, d) - 0.05;
      if (u < 0.28) {
        // a tussock of tall grass: a mound of arching leaves (a body wide enough to outlast the
        // train's blur at 40 m, where single blades smear to nothing), upright blades over it and
        // pale plumes on the tallest
        const nb = 6 + Math.floor(r() * 5), th = Math.max(0.09, 0.0015 * d), R = 0.8 + 0.5 * r();
        for (let k = 0; k < 4; k++) {
          const c = jitter(mix3([0.3, 0.46, 0.14], [0.5, 0.54, 0.24], r()), r, 0.08), a = (k / 4) * Math.PI * 2;
          out(x + Math.cos(a) * R * 0.45, y + R * 0.5, -(d + Math.sin(a) * R * 0.35), R * 0.55, R * 0.55, R * 0.45, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.HEDGE);
        }
        for (let k = 0; k < nb; k++) {
          const h = R * (1.5 + 1.3 * r()), bx = x + (r() - 0.5) * R * 1.6, bd = d + (r() - 0.5) * R, c = jitter(mix3([0.34, 0.5, 0.16], [0.52, 0.56, 0.26], r()), r, 0.1);
          out(bx, y + h * 0.5, -bd, th * (1 + r()), h * 0.5, th, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.HEDGE);
          if (k < 3) out(bx + 0.05, y + h * 1.02, -bd, Math.max(th * 2.2, 0.16), 0.34, th * 1.5, 0.72, 0.68, 0.5, 1, 0, 0, 0, 1, KIND.HEDGE);
        }
      } else if (u < 0.44) yield* floweringShrub(ctx, out, x, y, d, r, r() < 0.3 ? 'bougain' : 'hibiscus');
      else if (u < 0.5) yield* treeFern(ctx, gOut(out, PAIR.UNDER, i + j), x, y, d, r);
      else yield* fallenLog(ctx, out, x, y, d, r);
      if (out.due()) yield;
    }
  }
}
function villageAt(W, wx, d) {
  const i = Math.floor(wx / HCELL);
  for (let k = i - 1; k <= i + 1; k++) {
    const v = village(W, k);
    if (!v) continue;
    for (const h of v.houses) if (Math.abs(wx - h.wx) < h.w * 0.8 + 3 && Math.abs(d - h.d) < h.dep * 0.8 + 6) return v;
  }
  return null;
}
function* villages(ctx, out, W, dLo, dHi, night) {
  for (const { i } of cellsAround(ctx, HCELL, 150)) {
    const v = village(W, i);
    if (!v) continue;
    for (const hs of v.houses) {
      if (hs.d < dLo || hs.d >= dHi) continue;
      const x = hs.wx - ctx.x0;
      if (x < -15 || x > ctx.length + 15) continue;
      yield* stiltHouse(ctx, out, W, hs, x, hs.d, night);
      const r = makeRng(hashInts(hs.seed, 9));
      if (r() < 0.3) smoke(out, x + hs.w * 0.3, W.H(hs.wx, hs.d) + hs.stilt + 4.5, hs.d, r);
      if (r() < 0.35) { const n = 2 + Math.floor(r() * 3); for (let k = 0; k < n; k++) monkey(out, x + (r() - 0.5) * hs.w, W.H(hs.wx, hs.d) + hs.stilt + 0.1, hs.d - hs.dep / 2 - 0.8, r); }
      if (r() < 0.4) yield* person(out, x + hs.w * 0.7, W.H(hs.wx, hs.d - hs.dep), hs.d - hs.dep, r, { arms: r() < 0.3 ? 'carry' : null });
      if (r() < 0.25) yield* fire(ctx, out, x - hs.w, W.H(hs.wx, hs.d - 5), hs.d - 5, r, night);
    }
    if (v.stall && v.stall.d >= dLo && v.stall.d < dHi) {
      const x = v.stall.wx - ctx.x0;
      if (x > -10 && x < ctx.length + 10) {
        const r = makeRng(v.stall.seed);
        yield* marketStall(ctx, out, W, x, v.stall.d, r);
        if (night) yield* lamp(ctx, out, x, W.H(v.stall.wx, v.stall.d) + 2.1, v.stall.d - 0.6, WARM, { size: 0.12, halo: 1.2, chase: false });
      }
    }
  }
}
// A big cat walking along the forest edge: a tiger (orange, striped, white beneath) or, now and
// then, a black panther; or (jag) a jaguar, golden with dark rosettes. Long body, low head, a long
// tail curling up at the tip. Tagged MOVE.FLASH.
function bigCat(out, x, y0, d, r, jag = false) {
  tally(jag ? 'jaguar' : 'bigCat', x);
  const K = KIND.OTHER, S = 1.75, dir = r() < 0.5 ? -1 : 1, z = -d, black = r() < 0.2 && !jag;
  const c = black ? [0.07, 0.07, 0.08] : jitter(jag ? [0.76, 0.54, 0.2] : [0.74, 0.4, 0.09], r, 0.08), dark = black ? [0.04, 0.04, 0.05] : [0.1, 0.07, 0.05];
  const pale = black ? [0.12, 0.12, 0.13] : [0.76, 0.72, 0.62], shade = mul3(c, 0.72);
  const X = (u) => x + dir * u * S, lr = limb(0.055 * S, d);
  // legs, mid-stride: the far pair a little darker
  for (const [lx, fx, side] of [[0.62, 0.74, -1], [-0.6, -0.76, -1], [0.56, 0.4, 1], [-0.66, -0.5, 1]]) {
    strutM(out, X(lx), y0 + 0.62 * S, z + side * 0.13 * S, X((lx + fx) / 2 + 0.03), y0 + 0.32 * S, z + side * 0.13 * S, lr * 1.25, side < 0 ? shade : c, 2, K, F);
    strutM(out, X((lx + fx) / 2 + 0.03), y0 + 0.32 * S, z + side * 0.13 * S, X(fx), y0 + 0.03, z + side * 0.13 * S, lr, side < 0 ? shade : c, 2, K, F);
  }
  // belly first (pale), then the body over it, the shoulders and the haunch
  if (!black) ell(out, X(0), y0 + 0.6 * S, z + 0.02, 0.48 * S, 0.1 * S, 0.14 * S, dir, 0, 0, pale, K, F);
  ell(out, X(0), y0 + 0.74 * S, z, 0.5 * S, 0.17 * S, 0.17 * S, dir, 0.03, 0, c, K, F);
  ell(out, X(0.5), y0 + 0.78 * S, z, 0.24 * S, 0.2 * S, 0.18 * S, dir, 0.1, 0, c, K, F);
  ell(out, X(-0.52), y0 + 0.76 * S, z, 0.24 * S, 0.19 * S, 0.18 * S, dir, -0.1, 0, c, K, F);
  // stripes: thin dark bands round the body, closer on the haunch
  if (jag) for (let k = 0; k < 22; k++) {
    // rosettes: dark open rings of spots over the flank and the haunch
    const u = 0.68 - 1.36 * (k + r() * 0.6) / 22, v = (r() - 0.5) * 0.26;
    ell(out, X(u), y0 + (0.76 + v) * S, z + 0.17 * S * Math.sqrt(1 - 4 * v * v) * 0.9, 0.035 * S, 0.03 * S, 0.02 * S, 1, 0, 0, dark, K, F);
  }
  else if (!black) for (const u of [0.62, 0.42, 0.24, 0.07, -0.1, -0.27, -0.42, -0.56, -0.68]) {
    ell(out, X(u + (r() - 0.5) * 0.04), y0 + 0.78 * S, z + 0.03, 0.022 * S, 0.17 * S * (0.75 + 0.3 * r()), 0.17 * S, dir, (r() - 0.5) * 0.5, 0, dark, K, F);
  }
  // neck and head, carried low and forward; white muzzle and cheeks, dark ears
  ell(out, X(0.82), y0 + 0.78 * S, z, 0.2 * S, 0.13 * S, 0.13 * S, dir, -0.05, 0, c, K, F);
  ell(out, X(1.06), y0 + 0.76 * S, z, 0.15 * S, 0.13 * S, 0.13 * S, dir, 0, 0, c, K, F);
  ell(out, X(1.18), y0 + 0.71 * S, z + 0.02, 0.07 * S, 0.06 * S, 0.09 * S, dir, 0, 0, pale, K, F);
  for (const sg of [-1, 1]) ell(out, X(1.0), y0 + 0.9 * S, z + sg * 0.09 * S, 0.035 * S, 0.045 * S, 0.035 * S, 0, 1, 0, dark, K, F);
  if (!black && !jag) for (const u of [0.92, 1.02]) ell(out, X(u), y0 + 0.82 * S, z + 0.03, 0.016 * S, 0.08 * S, 0.12 * S, dir, 0.3, 0, dark, K, F);
  // the tail: down behind the hocks, then curling up, dark towards the tip
  strutM(out, X(-0.74), y0 + 0.74 * S, z, X(-1.08), y0 + 0.36 * S, z, lr * 0.9, c, 3, K, F);
  strutM(out, X(-1.08), y0 + 0.36 * S, z, X(-1.38), y0 + 0.3 * S, z, lr * 0.8, c, 2, K, F);
  strutM(out, X(-1.38), y0 + 0.3 * S, z, X(-1.52), y0 + 0.5 * S, z, lr * 0.8, dark, 2, K, F);
}
// A crocodile: basking on the bank (belly down, legs splayed, sometimes gaping) or lying in the
// river with only its back, head and eyes above the water. Tagged MOVE.FLASH.
function crocodile(out, x, y0, d, r, afloat) {
  tally('crocodile', x);
  const K = KIND.OTHER, S = 1.9, dir = r() < 0.5 ? -1 : 1, z = -d, bend = (r() - 0.5) * 0.5;
  const c = jitter([0.3, 0.37, 0.17], r, 0.1), dark = mul3(c, 0.68), pale = [0.66, 0.64, 0.42];
  const X = (u) => x + dir * u * S, Z = (u) => z + bend * u * u * 0.25 * S, lr = limb(0.05 * S, d);
  // the back's height above the ground or the water (well clear of it: the flat discs of the
  // surface are sorted with these splats and would otherwise lie over the body)
  const h = afloat ? 0.2 * S : 0.3 * S;
  if (!afloat) {
    ell(out, X(0), y0 + 0.1 * S, Z(0), 0.62 * S, 0.06 * S, 0.2 * S, dir, 0, 0, pale, K, F);          // the pale flank low down
    for (const [u, sg] of [[0.5, 1], [0.5, -1], [-0.55, 1], [-0.55, -1]]) strutM(out, X(u), y0 + 0.12 * S, Z(u), X(u + 0.12), y0 + 0.02, Z(u) + sg * 0.42 * S, lr, c, 2, K, F);
  }
  ell(out, X(0), y0 + h, Z(0) + 0.3, 0.66 * S, afloat ? 0.14 * S : 0.18 * S, 0.24 * S, dir, 0, 0, c, K, F);
  ell(out, X(0), y0 + h * 0.6, Z(0) + 0.16 * S, 0.6 * S, 0.05 * S, 0.06 * S, dir, 0, 0, pale, K, F);        // the pale edge of the flank towards us
  // the tail, tapering, a third of the animal; the ridge of scutes along the back
  strutM(out, X(-0.9), y0 + h * 0.9, Z(-0.9) + 0.3, X(-1.75), y0 + h * 0.6, Z(-1.75) + 0.3, Math.max(0.12 * S, lr), c, 4, K, F);
  strutM(out, X(-1.75), y0 + h * 0.6, Z(-1.75) + 0.3, X(-2.45), y0 + h * 0.35, Z(-2.45) + 0.3, Math.max(0.06 * S, lr), dark, 3, K, F);
  for (let u = -0.55; u <= 0.6; u += 0.23) ell(out, X(u), y0 + h + (afloat ? 0.12 : 0.16) * S, Z(u) + 0.3, 0.07 * S, 0.035 * S, 0.06 * S, dir, 0, 0, dark, K, F);
  // the head: broad at the back, a long snout, eyes and nostrils standing proud
  const gape = !afloat && r() < 0.4 ? 0.2 : 0;
  ell(out, X(1.02), y0 + h * 0.95, Z(1.02) + 0.3, 0.26 * S, 0.12 * S, 0.19 * S, dir, 0, 0, c, K, F);
  if (gape) {
    ell(out, X(1.5), y0 + h * 0.55, Z(1.5), 0.3 * S, 0.035 * S, 0.1 * S, dir, 0, 0, pale, K, F);           // the lower jaw and the pale mouth
    ell(out, X(1.46), y0 + h * 0.95 + gape * 0.5 * S, Z(1.46), 0.3 * S, 0.045 * S, 0.1 * S, dir, gape * 1.4, 0, c, K, F);
  } else { ell(out, X(1.5), y0 + h * 0.85, Z(1.5) + 0.3, 0.32 * S, 0.08 * S, 0.12 * S, dir, 0, 0, c, K, F); ell(out, X(1.5), y0 + h * 0.55, Z(1.5) + 0.07 * S, 0.3 * S, 0.025 * S, 0.03 * S, dir, 0, 0, pale, K, F); }
  for (const sg of [-1, 1]) ell(out, X(1.0), y0 + h + 0.1 * S, Z(1.0) + sg * 0.09 * S, 0.045 * S, 0.04 * S, 0.04 * S, 1, 0, 0, dark, K, F);
  if (afloat) out(x, y0 + 0.01, z + 0.25, 2.6 * S, 0.02, 0.5 * S, 0.5, 0.46, 0.34, 0.5, 0, 0, 0, 1, KIND.GROUND);   // the water parting round it
}
// The rarer animals: a big cat at the forest edge now and then, crocodiles on and in the river.
function* rareAnimals(ctx, out, W, X, dLo, dHi) {
  const log = globalThis.__tropicsLog;                     // for scripts that look for them
  for (const { i, wx0 } of cellsAround(ctx, 1100, 10)) {
    const r = makeRng(hashInts(W.ws, 461, i));
    if (r() > 0.4) continue;
    const wx = wx0 + 1100 * r(), x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    if (xv(X, 'coast', wx) > 0.45) continue;
    const d = xv(X, 'edge', wx) - 4 - 5 * r();
    if (d < 34 || d > 130 || d < dLo || d >= dHi) continue;
    const rn = xv(X, 'river', wx);
    if (rn && d > rn - 3 && d < rn + xv(X, 'riverW', wx) + 3) continue;      // not in the river
    bigCat(out, x, W.H(wx, d) - 0.03, d, r);
    if (log) log.push({ kind: 'cat', wx: Math.round(wx), d: Math.round(d) });
  }
  // a forest pool in front of the edge, dark and still, ferns round it; a jaguar or a tapir come
  // down to drink, or a heron fishing (one stretch in three or so of 700 m)
  for (const { i, wx0 } of cellsAround(ctx, 700, 20)) {
    const r = makeRng(hashInts(W.ws, 463, i));
    if (r() > 0.4) continue;
    const wx = wx0 + 700 * r(), x = wx - ctx.x0;
    if (x < -12 || x > ctx.length + 12) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) > 0.4 || xv(X, 'forest', cw) < 0.5) continue;
    const edge = xv(X, 'edge', cw), d = edge - 7, rn = xv(X, 'river', cw);
    if (d < 34 || d > 140 || d < dLo || d >= dHi || (rn && d > rn - 8)) continue;
    const y = W.H(wx, d) + 0.04, R = 6 + 4 * r();
    const s = Math.max(0.3, detail(out, d, 1.2));
    for (let k = 0; k < Math.round(R * R * 1.2 / (s * s)) + 12; k++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * R;
      const c = mix3([0.12, 0.16, 0.13], [0.42, 0.5, 0.48], 0.25 * smooth(0.4, 0.9, noise1(wx * 0.3 + k, 7)) + 0.15 * (Math.sin(a) > 0.3 ? 1 : 0));
      out(x + Math.cos(a) * rr, y + 0.02, -(d + Math.sin(a) * rr * 0.45), s * 1.2, 0.03, s * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
    }
    const u = r();
    if (u < 0.35) bigCat(out, x + (r() - 0.5) * R, y, d - R * 0.45 - 1, r, true);
    else if (u < 0.75) tapir(out, x + (r() - 0.5) * R, y, d - R * 0.45 - 1.2, r, true), tally('tapir', x);
    else wader(out, x + (r() - 0.5) * R * 0.6, y, d - R * 0.2, r, WADERS.heron), tally('heron (wading)', x);
    if (log) log.push({ kind: 'pool', wx: Math.round(wx), d: Math.round(d) });
  }
  for (const { i, wx0 } of cellsAround(ctx, 90, 6)) {
    const r = makeRng(hashInts(W.ws, 462, i));
    if (r() > 0.3) continue;
    const wx = wx0 + 90 * r(), x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    const rn = xv(X, 'river', wx);
    if (!rn) continue;
    const rw = xv(X, 'riverW', wx), n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const afloat = r() < 0.5, cx = x + (r() - 0.5) * 14;
      const d = afloat ? rn + rw * (0.12 + 0.45 * r()) : rn - 1.6 - 1.6 * r();
      if (d < dLo || d >= dHi || d < 31) continue;
      crocodile(out, cx, afloat ? W.H(ctx.x0 + cx, d) - 0.9 + 0.03 : W.H(ctx.x0 + cx, d) - 0.02, d, r, afloat);
      if (log) log.push({ kind: afloat ? 'croc in the river' : 'croc on the bank', wx: Math.round(ctx.x0 + cx), d: Math.round(d) });
    }
    if (out.due()) yield;
  }
}
// Animals at the forest edge: troops of monkeys on the ground in front of it.
function* wildlife(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 150, 30)) {
    const r = makeRng(hashInts(W.ws, 441, i));
    const wx = wx0 + 150 * r(), x = wx - ctx.x0;
    if (x < -30 || x > ctx.length + 30) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) > 0.45) continue;
    const edge = xv(X, 'edge', cw);
    if (r() < 0.55) {
      const d = edge - 3 - 3 * r();
      if (d >= dLo && d < dHi && d > 30) { const n = 3 + Math.floor(r() * 4); for (let k = 0; k < n; k++) monkey(out, x + (r() - 0.5) * 12, W.H(wx, d) - 0.05, d + (r() - 0.5) * 3, r); }
    }
    if (out.due()) yield;
  }
}
// The fast fliers: in about a third of the flight cells inland (fewer on the coast) a pair of
// macaws, a party of parakeets or swifts, a toucan or two, or a kingfisher low over the water,
// 14 to 45 m out (in front of the forest wall), from just above the bottom of the window to its
// top, staggered in height and depth. Each band draws the birds whose middle lies in it (a bird's
// wings reach a metre either side, inside the band's margin). Everything of a bird keeps within
// 50 m of the track and within 10 m of its cell's middle along the line (kit FLIGHT.FAST).
function* fastFlocks(ctx, out, W, X, dLo, dHi) {
  for (const { i } of cellsAround(ctx, FLY_CELL, 12)) {
    const fc = flightCell(i * FLY_CELL);
    const x = fc.wx - ctx.x0;
    if (x < -12 || x > ctx.length + 12) continue;
    const r = makeRng(hashInts(W.ws, 501, i));
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, fc.wx));
    const c = xv(X, 'coast', cw), inland = c < 0.5;
    if (r() > (inland ? 0.36 : 0.22)) continue;
    const edge = xv(X, 'edge', cw), shore = xv(X, 'shore', cw), rn = xv(X, 'river', cw);
    // how far out they may fly: in front of the forest wall inland, anywhere on the coast
    const dMax = Math.min(45, inland && xv(X, 'forest', cw) > 0.5 ? edge - 4 : 45), dMin = 14;
    if (dMax < dMin + 2) continue;
    const u = r();
    let sp, n;
    if (inland) {
      if (rn > 0 && rn < 40 && u < 0.3) { sp = FASTB.kingfisher; n = 1 + (r() < 0.3 ? 1 : 0); }
      else if (u < 0.3) { sp = r() < 0.6 ? FASTB.scarlet : FASTB.greenwing; n = r() < 0.6 ? 2 : 3 + Math.floor(r() * 3); }
      else if (u < 0.48) { sp = FASTB.blueyellow; n = r() < 0.6 ? 2 : 3 + Math.floor(r() * 2); }
      else if (u < 0.72) { sp = FASTB.parakeet; n = 4 + Math.floor(r() * 4); }
      else if (u < 0.88) { sp = FASTB.toucan; n = 1 + Math.floor(r() * 3); }
      else { sp = FASTB.swift; n = 3 + Math.floor(r() * 5); }
    } else {
      if (u < 0.3 && shore < 44) { sp = FASTB.kingfisher; n = 1; }
      else if (u < 0.6) { sp = FASTB.swift; n = 3 + Math.floor(r() * 5); }
      else if (u < 0.82) { sp = FASTB.parakeet; n = 4 + Math.floor(r() * 4); }
      else { sp = r() < 0.5 ? FASTB.scarlet : FASTB.blueyellow; n = 2; }
    }
    const d0 = dMin + (dMax - dMin) * r();
    for (let k = 0; k < n; k++) {
      // (every random value is drawn before the band test, so both bands agree on each bird)
      const along = (n === 1 ? 0 : (k / (n - 1) - 0.5) * 11) + (r() - 0.5) * 2;
      const d = clamp(d0 + (r() - 0.5) * 9, dMin, dMax);
      const g = W.H(fc.wx + along, d);
      // from just above the window's bottom edge (or the ground) to near its top
      const lo = Math.max(g + 2.2, 2.6 - 0.44 * d + 1.5), hi = 2.6 + 0.4 * d - 1.5;
      let y = sp === FASTB.kingfisher ? lo + 0.15 * (hi - lo) * r() : sp === FASTB.swift ? lo + (hi - lo) * (0.55 + 0.45 * r()) : lo + (hi - lo) * r();
      y = Math.min(y, hi);
      if (d < dLo || d >= dHi) continue;
      fastBird(out, x + clamp(along, -7.5, 7.5), y, d, r, fc.dir, sp);
      tally(sp === FASTB.scarlet || sp === FASTB.greenwing || sp === FASTB.blueyellow ? 'macaw' : sp === FASTB.parakeet ? 'parakeet' : sp === FASTB.toucan ? 'toucan (flying)' : sp === FASTB.swift ? 'swift' : 'kingfisher', x);
    }
    if (out.due()) yield;
  }
}
// Butterflies near the line: a morpho or two flashing blue along the forest edge and the verge, and
// clouds of small yellow, orange and white ones over the flowers (FLIGHT.BURST: they drift along
// the line at about 0.4 of the train's speed, so each keeps within 10 m of its cell's middle and 120 m of
// the track).
function* butterflies(ctx, out, W, X, dLo, dHi) {
  for (const { i } of cellsAround(ctx, FLY_CELL, 12)) {
    const fc = flightCell(i * FLY_CELL);
    const x = fc.wx - ctx.x0;
    if (x < -12 || x > ctx.length + 12) continue;
    const r = makeRng(hashInts(W.ws, 502, i));
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, fc.wx));
    const c = xv(X, 'coast', cw);
    if (r() > (c < 0.5 ? 0.4 : 0.15)) continue;
    const edge = c < 0.5 ? xv(X, 'edge', cw) : 40;
    const morpho = r() < 0.5;
    const n = morpho ? 1 + Math.floor(r() * 2) : 5 + Math.floor(r() * 7);
    const d0 = morpho ? 9 + Math.min(edge - 10, 30) * r() : Math.max(9, Math.min(edge - 2, 40) - 6 * r());
    const cols = [[0.8, 0.72, 0.1], [0.8, 0.45, 0.08], [0.8, 0.79, 0.74], [0.78, 0.62, 0.12]];
    const col = cols[Math.floor(r() * cols.length)];
    for (let k = 0; k < n; k++) {
      const along = (r() - 0.5) * (morpho ? 10 : 6), d = d0 + (r() - 0.5) * (morpho ? 4 : 3);
      const y = W.H(fc.wx + along, d) + (morpho ? 1.2 + 2.5 * r() : 0.8 + 2.2 * r());
      const cc = r() < 0.3 ? cols[Math.floor(r() * cols.length)] : col;
      if (d < dLo || d >= dHi) continue;
      butterfly(out, x + along, y, d, r, fc.dir, morpho ? null : cc, morpho ? 3 : 2.5);
      tally(morpho ? 'morpho' : 'butterfly', x);
    }
    if (out.due()) yield;
  }
}
// The river: reeds and bushes on its banks, rope bridges over it, buffalo wallowing.
function* riverSide(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 14, 6)) {
    const r = makeRng(hashInts(W.ws, 451, i));
    const wx = wx0 + 14 * r(), x = wx - ctx.x0;
    if (x < -6 || x > ctx.length + 6) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    const rn = xv(X, 'river', cw);
    if (!rn) continue;
    const d = rn - 3.5 + r();
    if (d >= dLo && d < dHi && r() < 0.6) {
      const bs = detail(out, d, 1.4), w = 3 + 3 * r(), h = 1.4 + 1.6 * r();
      yield* blob(ctx, out, x, W.H(wx, d) + h * 0.4, d, w / 2, h * 0.6, w * 0.3, { n: clamp(Math.round(w * h * 1.6 / (bs * bs)), 6, 120), color: mix3(C.j[2], C.grassDry, 0.3 * r()), rng: r, kind: KIND.HEDGE, inner: 0.4 });
    }
    if (r() < 0.04) {
      const rw = xv(X, 'riverW', cw), bd = rn + rw * (0.2 + 0.5 * r());
      if (bd >= dLo && bd < dHi) yield* buffalo(out, x, W.H(wx, bd) - 0.9 - 0.4, bd, r, true);
    }
    // capybaras grazing on the near bank, a family at a time; egrets and herons in the shallows
    if (r() < 0.07) {
      const n = 2 + Math.floor(r() * 4), bd = rn - 2 - 2 * r();
      for (let k = 0; k < n; k++) {
        const cd = bd + (r() - 0.5) * 2, cx = x + (r() - 0.5) * 9;
        if (cd >= dLo && cd < dHi && cd > 30) { capybara(out, cx, W.H(ctx.x0 + cx, cd) - 0.02, cd, r); tally('capybara', cx); }
      }
    } else if (r() < 0.05) {
      const bd = rn + 1 + 2 * r();
      if (bd >= dLo && bd < dHi && bd > 30) { wader(out, x, W.H(wx, bd) - 0.9, bd, r, r() < 0.6 ? WADERS.egret : WADERS.heron); tally('egret/heron (wading)', x); }
    }
  }
  for (const { i } of cellsAround(ctx, BCELL, 40)) {
    const b = ropeBridge(W, i);
    if (!b) continue;
    const dm = (b.a + b.b) / 2;
    if (dm < dLo || dm >= dHi) continue;
    const x = b.wx - ctx.x0;
    if (x < -10 || x > ctx.length + 10) continue;
    yield* bridge(ctx, out, W, x, b, makeRng(b.seed));
  }
}
// A rope bridge across the river: posts on each bank, a sagging deck of slats laid edge to edge,
// hand ropes above it and the hangers between them.
function* bridge(ctx, out, W, x, b, r) {
  const wx = ctx.x0 + x, ya = W.H(wx, b.a) + 0.3, yb = W.H(wx, b.b) + 0.3;
  const span = b.b - b.a, sag = span * 0.07, half = 0.65;
  const pc = C.post, rc = [0.4, 0.34, 0.24];
  const deckY = (t) => lerp(ya, yb, t) - sag * 4 * t * (1 - t);
  for (const [dd, y] of [[b.a, ya], [b.b, yb]]) for (const sg of [-1, 1]) strut(out, x + sg * half, y - 0.4, -dd, x + sg * half, y + 1.5, -dd, limb(0.1, dd), pc, 2, 1, KIND.BUILDING);
  const n = Math.max(8, Math.round(span / 0.55));
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, dd = lerp(b.a, b.b, t), y = deckY(t);
    const c = jitter(C.plank, r, 0.1);
    out(x, y, -dd, half, 0.05, span / n * 0.5, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
  }
  for (const sg of [-1, 1]) {
    let prev = null;
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, dd = lerp(b.a, b.b, t), y = deckY(t) + 1.1 + sag * 0.4 * 4 * t * (1 - t);
      const p = [x + sg * half, y, -dd];
      if (prev) strut(out, prev[0], prev[1], prev[2], p[0], p[1], p[2], limb(0.03, dd), rc, 1, 1, KIND.BUILDING);
      if (k > 0 && k < 10) strut(out, p[0], p[1], p[2], p[0], deckY(t), p[2], limb(0.015, dd), rc, 1, 1, KIND.BUILDING);
      prev = p;
    }
  }
  if (r() < 0.6) yield* person(out, x, deckY(0.4), lerp(b.a, b.b, 0.4), r, { arms: 'carry' });
  if (out.due()) yield;
}
// A waterfall pouring from the lip of a forested cliff into a pool: a concave face of dark wet rock
// streaked with moss, ledges of green, crowns along the top; the fall a column of white; spray
// billowing at its foot (MOVE.VAPOUR).
function* waterfall(ctx, out, W, f, r, fromCloud = false) {
  const x = f.wx - ctx.x0, d = f.d, Wd = f.w, Hh = f.h;
  const y0 = W.H(f.wx, d) - 1;
  const s = Math.max(0.3, detail(out, d, 1.3));
  const salt = Math.floor(r() * 9999);
  const AM = 1.7;                                      // the face spans |a| < 1; forested shoulders beyond
  const hAt = (a) => Hh * (1 - 0.15 * a * a) * (1 - smooth(0.85, AM, Math.abs(a)) * 0.92);
  const P = (a, t) => [x + a * Wd / 2, y0 + t * hAt(a), -(d + (1 - Math.min(1, a * a)) * Wd * 0.18 + t * hAt(a) * 0.14)];
  if (!fromCloud) {
    const nu = Math.max(6, Math.round(Wd * AM * 1.2 / (s * 1.3))), nv = Math.max(3, Math.round(Hh / (s * 1.3)));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = (((i + 0.5 + (r() - 0.5) * 0.3) / nu) * 2 - 1) * AM, t = (j + 0.5 + (r() - 0.5) * 0.3) / nv;
        const p = P(a, t), aa = Math.abs(a);
        const slope = smooth(0.8, 1.3, aa);              // 0 on the cliff, 1 on the wooded shoulders
        let c = mix3(C.volcRock, [0.2, 0.2, 0.19], noise1(a * 9, salt));
        // dark wet streaks down the face, moss in patches, green ledges across it
        c = mul3(c, 0.75 + 0.45 * noise1(a * 22, salt + 4));
        const moss = noise2(a * 6, t * 3, salt + 1);
        if (moss > 0.58 || Math.abs(Math.sin(t * 11 + a * 2)) < 0.1 || t > 0.93) c = mix3(c, C.j[1 + (j % 3)], 0.85);
        if (slope > 0) c = mix3(c, mul3(C.j[(i + j) % 6], 0.9 + 0.3 * noise2(a * 5, t * 4, salt + 5)), slope);
        const nx = -Math.sign(a) * (0.3 + 0.6 * slope), ny = 0.1 + 0.6 * slope, nz = 0.6;
        c = shade(mul3(c, 0.9 + 0.2 * noise2(a * 14, t * 8, salt + 2)), nx, ny, nz, 0.5, 0.6);
        const q = quatBasis(1, 0, -a * 0.4, 0, 1, -0.14 - 0.5 * slope);
        out(p[0], p[1], p[2], Wd * AM / nu * 0.8, hAt(a) / nv * 0.72 + s * 0.3, s * 0.2, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], slope > 0.5 ? KIND.HEDGE : KIND.ROCK);
        if (out.due()) yield;
      }
    }
    // the forest on the plateau above, standing back from the lip; a mass of crowns along it
    const nTop = Math.max(4, Math.round(Wd * 1.4 / 13));
    for (let k = 0; k < nTop; k++) {
      const a = ((k + 0.5) / nTop * 2 - 1) * 1.3, p = P(a, 1);
      const tr = makeRng(hashInts(salt, k));
      yield* jungleTree(ctx, gOut(out, PAIR.CANOPY, k), p[0], p[1] - 3, -p[2] + 5 + 6 * tr(), { H: 15 + 8 * tr(), W: 13 + 6 * tr(), rng: tr, col: C.j[Math.floor(tr() * 6)] });
    }
    const top = P(0, 1);
    yield* blob(ctx, out, x, top[1] + 8, -top[2] + 45, Wd * 0.75, 9, 35, { n: clamp(Math.round(Wd * 60 / (s * s)), 40, 900), color: C.j[3], rng: r, kind: KIND.HEDGE, inner: 0.4, clump: 0.4 });
  }
  // the fall: a column of white, broken and widening as it drops, just in front of the face
  const top = fromCloud ? f.top : P(0, 1)[1] + 0.8;
  const fall = top - y0;
  const nf = Math.max(8, Math.round(fall / (s * 1.1)));
  for (let k = 0; k < nf; k++) {
    const t = (k + 0.5) / nf, w = (fromCloud ? 3 : 2.6) + 3 * t;
    const fz = fromCloud ? -d : P(0, 1 - t)[2] + 2.5;
    for (const u of [-0.5, 0, 0.5]) {
      const c = mul3(C.foam, 0.86 + 0.14 * noise1(t * 20 + u * 3, salt + 3));
      out(x + u * w, top - t * fall, fz + 0.05 * u, w * 0.45, Math.max(fall / nf * 0.8, s), 0.3, c[0], c[1], c[2], 0.94, 0, 0, 0, 1, fromCloud ? KIND.SURREAL : KIND.OTHER);
    }
    if (out.due()) yield;
  }
  // the pool and the spray
  const bz = fromCloud ? -d : P(0, 0)[2] + 3;
  for (let k = 0; k < 8; k++) {
    const a = r() * Math.PI * 2, rr = 3 + 8 * r(), sp = 3 + 5 * r();
    out(x + Math.cos(a) * rr, y0 + 1 + sp * 0.5, bz + 2 + Math.sin(a) * 2, sp, sp * 0.7, sp * 0.6, 0.8, 0.8, 0.8, 0.32, 0, 0, 0, 1, fromCloud ? KIND.SURREAL : KIND.OTHER, MOVE.VAPOUR);
  }
  out(x, y0 + 0.9, bz + 4, Wd * 0.2, 0.1, 7, 0.5, 0.6, 0.56, 1, 0, 0, 0, 1, fromCloud ? KIND.SURREAL : KIND.GROUND);
}
function* waterfalls(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, FCELL, 120)) {
    const f = falls(W, i);
    if (!f || f.d < dLo || f.d >= dHi) continue;
    if (f.wx < ctx.x0 - f.w || f.wx > ctx.x0 + ctx.length + f.w) continue;
    yield* waterfall(ctx, out, W, f, makeRng(f.seed));
  }
}
// Giants standing above the canopy further off.
function* giants(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 120, 20)) {
    const r = makeRng(hashInts(W.ws, 461, i));
    if (r() > 0.35) continue;
    const wx = wx0 + 120 * r(), x = wx - ctx.x0;
    if (x < -15 || x > ctx.length + 15) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    const d = dLo + (dHi - dLo) * Math.pow(r(), 1.5);
    if (xv(X, 'forest', cw) < 0.5 || d < xv(X, 'edge', cw) + 30 || d > xv(X, 'fEnd', cw) - 30) continue;
    yield* giantTree(ctx, gOut(out, PAIR.GIANT, i), x, W.H(wx, d), d, r);
  }
}
// Emergent crowns standing clear above the canopy, from behind the edge rows to a kilometre and a
// half: separate crowns (a shaded body under a lit cap, a dark gap round it), so the distant forest
// answers the beat crown by crown while its continuous mass (the fill) stays still. Green ones on
// one pair of groups, flowering ones (yellow ipe, pink, flame orange) on the other; neighbours along
// a row alternate. Rows of distance are fixed in the world (ROWS), so near and mid agree.
const ROWS = (() => { const a = []; for (let d = 45; d < 3000; d += 14 + 0.04 * d) a.push(d); return a; })();
const BLOOMS = [[0.8, 0.7, 0.1], [0.8, 0.45, 0.62], [0.8, 0.36, 0.08], [0.74, 0.3, 0.5]];
function* emergents(ctx, out, W, X, dLo, dHi) {
  for (let k = 0; k < ROWS.length; k++) {
    const d0 = ROWS[k];
    if (d0 < dLo - 30 || d0 >= dHi) continue;
    const cs = 14 + 0.04 * d0;
    for (const { i, wx0 } of cellsAround(ctx, cs, cs)) {
      const r = makeRng(hashInts(W.ws, 520, k, i));
      if (r() > 0.3) continue;
      const wx = wx0 + cs * (0.15 + 0.7 * r()), x = wx - ctx.x0, d = d0 + cs * (r() - 0.5) * 0.6;
      if (d < dLo || d >= dHi || x < -cs || x > ctx.length + cs) continue;
      const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
      if (xv(X, 'forest', cw) < 0.5 || d < xv(X, 'edge', cw) + 22 || d > xv(X, 'fEnd', cw) - 20) continue;
      const bloom = r() < 0.14;
      const col = bloom ? BLOOMS[Math.floor(r() * BLOOMS.length)] : mix3(C.j[Math.floor(r() * 6)], C.j[4], 0.25 * r());
      const go = gOut(out, bloom ? PAIR.BLOOM : PAIR.GREEN, i + k);
      const Wc = (9 + 7 * r()) * (1 + d / 2500), y = W.H(wx, d) + 30 + 9 * r() + Wc * 0.25;
      const px = 1158 * Wc / d;                                   // its width on screen, pixels at 1080p
      const n = clamp(Math.round(px * px / 50 * out.density), 5, 90);
      // a trunk only where it shows (near), then the shaded body and the lit cap
      if (d < 300) strut(go, x, y - Wc * 0.9, -d, x, y - Wc * 0.2, -d, Math.max(0.35, 0.0015 * d), mul3(C.trunk, 0.9), 3, 1, KIND.TREE);
      yield* blob(ctx, go, x, y, d, Wc * 0.44, Wc * 0.26, Wc * 0.36, { n: Math.max(3, Math.round(n * 0.55)), color: mul3(col, 0.62), rng: r, kind: KIND.TREE, inner: 0.3, clump: 0.3 });
      yield* blob(ctx, go, x - Wc * 0.06, y + Wc * 0.12, d - Wc * 0.08, Wc * 0.36, Wc * 0.16, Wc * 0.28, { n: Math.max(2, Math.round(n * 0.45)), color: mul3(col, 1.12), rng: r, kind: KIND.TREE, inner: 0.15, clump: 0.4 });
    }
    if (out.due()) yield;
  }
}
// Flowering shrubs in the scrub between the line and the beach: hibiscus and bougainvillea, and
// sea grape, in grove groups that contrast with the palms (their flowers in the chorus).
function* coastFlowers(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 22, 6)) {
    const r = makeRng(hashInts(W.ws, 419, i));
    if (r() > 0.45) continue;
    const wx = wx0 + 22 * r(), x = wx - ctx.x0;
    if (x < -6 || x > ctx.length + 6) continue;
    const cw = Math.min(ctx.x0 + ctx.length, Math.max(ctx.x0, wx));
    if (xv(X, 'coast', cw) < 0.6) continue;
    const back = xv(X, 'shore', cw) - xv(X, 'beach', cw);            // where the sand ends, toward the line
    const d = back - 2 - 20 * r();
    if (d < 9 || d < dLo || d >= dHi) continue;
    const u = r();
    const go = gOut(out, PAIR.UNDER, i);
    if (u < 0.7) yield* floweringShrub(ctx, go, x, W.H(wx, d) - 0.1, d, r, r() < 0.45 ? 'bougain' : 'hibiscus');
    else {
      const bs = detail(out, d, 1.3), w = 3 + 3 * r(), h = 2 + 2 * r();
      yield* blob(ctx, go, x, W.H(wx, d) + h * 0.45, d, w / 2, h * 0.55, w * 0.35, { n: clamp(Math.round(w * h * 1.6 / (bs * bs)), 8, 160), color: [0.26, 0.42, 0.14], rng: r, kind: KIND.HEDGE, inner: 0.4, clump: 0.6 });
    }
  }
}
// The volcano's plume: puffs rising from the crater and leaning off downwind (MOVE.VAPOUR).
function* plumes(ctx, out, W, rainK) {
  for (const { i } of cellsAround(ctx, VCELL, 4000)) {
    const v = cone(W, i);
    if (!v || !v.plume) continue;
    const x = v.wx - ctx.x0;
    if (x < -3000 || x > ctx.length + 3000) continue;
    const r = makeRng(v.seed);
    const top = SEA - 20 + v.Hc * 0.94, n = 14;
    for (let k = 0; k < n; k++) {
      const f = k / (n - 1), sz = 60 + 260 * f;
      const c = mix3([0.62, 0.6, 0.58], [0.78, 0.78, 0.78], f);
      const px = x + 900 * f * f + (r() - 0.5) * 80, py = top + 40 + 700 * f + (r() - 0.5) * 60;
      if (px < 0 || px >= ctx.length) continue;
      out(px, py, -(v.d + 100 * f), sz, sz * 0.7, sz * 0.6, c[0], c[1], c[2], 0.55 - 0.3 * f, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
    }
    void rainK;
  }
}

// ---------------------------------------------------------------------------------------------
// Level 1 (all gated on the scale, topology and logic dials, which are 0 at level 0)
// ---------------------------------------------------------------------------------------------
// Topology: boats sailing through the air a few metres up. Returns the lift for a boat at (wx, d).
function airLift(ctx, W, wx, d) {
  const t = (ctx.dials && ctx.dials.topology) || 0;
  if (t <= 0) return 0;
  const h = (hashInts(W.ws, 471, Math.floor(wx), Math.floor(d)) & 1023) / 1023;
  return h < 0.5 * t ? 3 + 7 * h / (0.5 * t) : 0;
}
// Scale: coconut palms as tall as radio masts, standing on sand cays out in the lagoon, or rising
// out of the forest inland: far enough off that the whole height is in the window.
function* tallPalms(ctx, out, W, dLo, dHi, amount) {
  for (const { i, wx0 } of cellsAround(ctx, 160, 40)) {
    const r = makeRng(hashInts(W.ws, 481, i));
    if (r() > 0.5 * amount) continue;
    const wx = wx0 + 160 * r(), x = wx - ctx.x0;
    if (x < -40 || x > ctx.length + 40) continue;
    const xi = xinfo(W, wx);
    const sea = xi.coast > 0.5;
    const d = sea ? xi.shore + 160 + 500 * r() : Math.max(xi.edge + 60, 220) + 400 * r();
    if (d < dLo || d >= dHi || (!sea && d > xi.fEnd)) continue;
    const y = sea ? SEA + 0.6 : W.H(wx, d) - 0.3;
    if (sea) {
      // the cay it stands on
      const sz = detail(out, d, 1.2);
      for (let k = 0; k < 14; k++) { const a = r() * Math.PI * 2, rr = 9 * Math.sqrt(r()); out(x + Math.cos(a) * rr, SEA + 0.4, -(d + Math.sin(a) * rr * 0.7), Math.max(3, sz), 0.4, Math.max(2, sz), C.sand[0], C.sand[1], C.sand[2], 1, 0, 0, 0, 1, KIND.SURREAL); }
    }
    const p = palmDesc(r, x, y, d, 1, 8 + 3 * r());
    p.ld = (r() - 0.5) * 0.1;
    yield* coconutPalm(ctx, gOut(out, PAIR.PALM, i), p, { kind: KIND.SURREAL, frondK: 4.5, thick: 4.5 });
  }
}
// Scale: flowers the size of houses opening on top of the forest-edge crowns: five broad petals,
// each a pair of shaped splats, round a gold heart with stamens.
function bigFlower(out, x, y, d, R, r) {
  const col = [[0.8, 0.12, 0.2], [0.8, 0.4, 0.62], [0.8, 0.62, 0.08], [0.8, 0.26, 0.05], [0.6, 0.28, 0.78]][Math.floor(r() * 5)];
  const inner = r() < 0.5 ? [0.8, 0.78, 0.7] : [0.8, 0.7, 0.2];
  // the flower faces up and toward the window (axis n, splat space); petals lie in its plane
  const tilt = 1.0 + 0.3 * r(), rot = r() * 6.28;
  const nx = 0, ny = Math.cos(tilt), nz = Math.sin(tilt);
  const e1 = [1, 0, 0], e2 = [0, -nz, ny];             // two unit vectors in the flower's plane
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + rot, ca = Math.cos(a), sa = Math.sin(a);
    const ux = e1[0] * ca + e2[0] * sa, uy = e1[1] * ca + e2[1] * sa + 0.15, uz = e1[2] * ca + e2[2] * sa;
    const bx = ny * uz - nz * uy, by = nz * ux - nx * uz, bz = nx * uy - ny * ux;   // n x u: across the petal
    const q = quatBasis(ux, uy, uz, bx, by, bz);
    const c = mul3(col, 0.9 + 0.15 * ca);
    for (const [f, k2, cc] of [[0.55, 1, c], [0.24, 0.5, inner]]) {
      out(x + ux * R * f, y + uy * R * f, -d + uz * R * f, R * 0.55 * k2, R * 0.42 * k2, 0.15, cc[0], cc[1], cc[2], 1, q[0], q[1], q[2], q[3], KIND.SURREAL);
    }
  }
  ell(out, x, y + R * 0.15, -d, R * 0.16, R * 0.16, R * 0.16, 0, 1, 0, [0.8, 0.66, 0.12], KIND.SURREAL);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; strutM(out, x, y + R * 0.15, -d, x + Math.cos(a) * R * 0.25, y + R * 0.55, -(d + Math.sin(a) * R * 0.2), Math.max(0.1, R * 0.015), [0.78, 0.7, 0.3], 2, KIND.SURREAL); }
}
// Topology: islets floating clear of the sea, sand on top, a root of dark volcanic rock below.
function* floatingIslets(ctx, out, W, X, dLo, dHi, amount) {
  for (const { i, wx0 } of cellsAround(ctx, 600, 100)) {
    const r = makeRng(hashInts(W.ws, 483, i));
    if (r() > 0.55 * amount) continue;
    const wx = wx0 + 600 * r(), x = wx - ctx.x0;
    if (x < -100 || x > ctx.length + 100) continue;
    const xi = xinfo(W, wx);
    const d = Math.max(xi.shore + 120, 260 + 900 * r());
    if (d < dLo || d >= dHi) continue;
    const R = 14 + 22 * r(), y = (xi.coast > 0.5 ? SEA : W.H(wx, d) + 20) + 22 + 50 * r();
    const s = Math.max(0.3, detail(out, d, 1.2));
    const n = clamp(Math.round(R * R * 6 / (s * s)), 60, 2500 * out.density + 60);
    // the sand top (seen from below: its rim) and the root
    for (let k = 0; k < n; k++) {
      const top = k < n * 0.35;
      const a = r() * Math.PI * 2;
      if (top) {
        const rr = R * (0.85 + 0.15 * r());
        const c = jitter(mix3(C.sand, C.sandBack, r()), r, 0.05);
        out(x + Math.cos(a) * rr, y - r() * 1.2, -(d + Math.sin(a) * rr * 0.8), s * 1.2, s * 0.6, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL);
      } else {
        const f = Math.pow(r(), 0.8), rr = R * Math.pow(1 - f, 1.2) * (0.9 + 0.15 * r());
        // layered rock: bands of pale tuff and dark basalt, a green fringe of creepers at the rim
        let c = mix3(C.volcRock, [0.5, 0.44, 0.36], 0.5 + 0.5 * Math.sin(f * 22 + Math.sin(a * 3) * 1.5));
        if (f < 0.12 && r() < 0.6) c = C.j[2];
        c = shade(c, Math.cos(a), 0.1, Math.sin(a), 0.62, 0.45);
        out(x + Math.cos(a) * rr, y - 1.5 - f * R * 1.6, -(d - Math.abs(Math.sin(a)) * rr * 0.8), s * 1.3, s * 1.1, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL);
      }
      if (out.due()) yield;
    }
    // a lagoon-blue rim of shallows on top, and palms
    for (let k = 0; k < 2 + Math.floor(R / 9); k++) {
      const a = r() * Math.PI * 2, rr = r() * R * 0.5;
      const p = palmDesc(r, x + Math.cos(a) * rr, y - 0.3, d + Math.sin(a) * rr * 0.7, 1);
      p.ld = (r() - 0.5) * 0.3;
      yield* coconutPalm(ctx, gOut(out, PAIR.PALM2, i + k), p, { kind: KIND.SURREAL });
    }
  }
}
// Topology: a waterfall pouring out of a cloud into the forest or the lagoon.
function* cloudFalls(ctx, out, W, dLo, dHi, amount) {
  for (const { i, wx0 } of cellsAround(ctx, 1800, 200)) {
    const r = makeRng(hashInts(W.ws, 484, i));
    if (r() > 0.6 * amount) continue;
    const wx = wx0 + 1800 * r(), x = wx - ctx.x0;
    if (x < -60 || x > ctx.length + 60) continue;
    const d = 320 + 500 * r();
    if (d < dLo || d >= dHi) continue;
    const top = 110 + 60 * r();
    // the cloud: a heap of white puffs, billowing
    for (let k = 0; k < 22; k++) {
      const a = r() * Math.PI * 2, rr = 30 * Math.sqrt(r()), sz = 14 + 16 * r();
      const c = shade([0.8, 0.8, 0.8], Math.cos(a) * 0.3, 0.7, 0.5, 0.75, 0.3);
      out(x + Math.cos(a) * rr * 1.4, top + 8 + Math.sin(a) * rr * 0.4 + 10 * r(), -(d + (r() - 0.5) * 20), sz, sz * 0.7, sz * 0.7, c[0], c[1], c[2], 0.85, 0, 0, 0, 1, KIND.SURREAL, MOVE.VAPOUR);
    }
    yield* waterfall(ctx, out, W, { wx, d, w: 40, h: 0, top }, r, true);
  }
}
// Logic: a school of huge fish swimming through the air behind the trees.
function* skyFish(ctx, out, W, X, dLo, dHi, amount) {
  for (const { i, wx0 } of cellsAround(ctx, 900, 200)) {
    const r = makeRng(hashInts(W.ws, 485, i));
    if (r() > 0.7 * amount + 0.2) continue;
    const wx = wx0 + 900 * r(), x = wx - ctx.x0;
    if (x < -150 || x > ctx.length + 150) continue;
    const d0 = 200 + 250 * r(), dir = r() < 0.5 ? -1 : 1;
    const y0 = Math.max(0, W.H(wx, d0)) + 80 + 40 * r();             // above the treeline, so the window sees them
    const n = 6 + Math.floor(r() * 7);
    for (let k = 0; k < n; k++) {
      // (every random value is drawn before the band test, so near and mid agree on each fish)
      const fx = x + (r() - 0.5) * 160, fd = d0 + (r() - 0.5) * 70, fy = y0 + (r() - 0.5) * 25;
      const L = 12 + 10 * r(), Hf = L * 0.22;
      if (fd < dLo || fd >= dHi) continue;
      const back = [0.24, 0.36, 0.48], belly = [0.75, 0.76, 0.74];
      const z = -fd, X0 = (u) => fx + dir * u;
      ell(out, X0(0), fy + Hf * 0.15, z, L * 0.5, Hf * 0.5, Hf * 0.35, dir, 0.02, 0, back, KIND.SURREAL);
      ell(out, X0(0.05 * L), fy - Hf * 0.2, z + 0.1, L * 0.42, Hf * 0.32, Hf * 0.3, dir, 0, 0, belly, KIND.SURREAL);
      ell(out, X0(-0.55 * L), fy + Hf * 0.35, z, L * 0.14, Hf * 0.45, 0.1, -dir, 1.2, 0, back, KIND.SURREAL);    // the tail fin
      ell(out, X0(-0.55 * L), fy - Hf * 0.2, z, L * 0.14, Hf * 0.45, 0.1, -dir, -1.2, 0, back, KIND.SURREAL);
      ell(out, X0(-0.05 * L), fy + Hf * 0.62, z, L * 0.12, Hf * 0.3, 0.08, -dir, 0.8, 0, back, KIND.SURREAL);   // the dorsal fin
      ell(out, X0(0.38 * L), fy + Hf * 0.18, z + Hf * 0.3, 0.25, 0.25, 0.1, 0, 1, 0, [0.06, 0.06, 0.07], KIND.SURREAL);
      for (let j = 0; j < 3; j++) ell(out, X0((0.2 - j * 0.2) * L), fy - Hf * 0.02, z + Hf * 0.34, L * 0.08, Hf * 0.05, 0.05, dir, 0, 0, [0.5, 0.66, 0.7], KIND.SURREAL);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------------------------
// Old wooden telegraph poles beside the line, every beat of world x, with two wires.
function* poles(ctx, out) {
  const beat = ctx.beatMetres || 56, PD = 5.4;
  const first = Math.ceil(ctx.x0 / beat), last = Math.floor((ctx.x0 + ctx.length) / beat);
  for (let k = first; k <= last; k++) {
    const x = k * beat - ctx.x0, y0 = groundYd(ctx, x, PD) - 0.2;
    strut(out, x, y0, -PD, x, y0 + 7.4, -PD, 0.11, [0.32, 0.26, 0.2], 6, 1, KIND.MAST);
    strut(out, x - 0.7, y0 + 7.0, -PD, x + 0.7, y0 + 7.0, -PD, 0.06, [0.3, 0.24, 0.18], 3, 1, KIND.MAST);
    for (const u of [-0.55, 0.55]) out(x + u, y0 + 7.15, -PD, 0.05, 0.1, 0.05, 0.6, 0.62, 0.6, 1, 0, 0, 0, 1, KIND.MAST);
  }
  yield* wires(ctx, out, beat, [{ d: PD, y: groundYd(ctx, 0, PD) + 6.95, sag: 0.5, r: 0.012 }, { d: PD + 0.02, y: groundYd(ctx, 0, PD) + 6.95, sag: 0.55, r: 0.012 }].map((w, j) => ({ ...w, d: PD + j * 0.01 })));
}
const groundYd = (ctx, x, d) => ctx.terrain.height(ctx.x0 + x, d);

function* trackside(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { zMargin: 1.4, detailK: 1.2 });
  const X = xTable(W, ctx.x0, ctx.length, 1);
  const night = lightsOn(ctx);
  out.limit = ctx.count * 0.5;
  yield* poles(ctx, out);
  yield* rain(ctx, out, X, 6, 30, 5000);
  // the forest edge and what stands in front of it, where it comes close
  // the fast fliers and the butterflies first (a few splats each, never squeezed out)
  yield* fastFlocks(ctx, out, W, X, 14, 30);
  yield* butterflies(ctx, out, W, X, 8, 30);
  if (night) yield* fireflies(ctx, out, W, X, 8, 30);
  yield* forestEdge(ctx, out, W, X, 8, 29);
  yield* coastFlowers(ctx, out, W, X, 8, 29);
  yield* fields(ctx, out, W, X, 8, 29);
  // low things on the beach and the verge (blur-friendly: lying along the line or low and round)
  for (const { i, wx0 } of cellsAround(ctx, 8, 2)) {
    const r = makeRng(hashInts(W.ws, 491, i));
    const wx = wx0 + 8 * r(), x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    const c = xv(X, 'coast', wx), sd = xv(X, 'shore', wx);
    const d = 9 + 19 * r();
    const u = r();
    if (c > 0.5 && d < sd - 3) {
      // (no canoes here any more: at 9 to 28 m the blur smeared a hull into a red haze; they lie
      // further up the beach, 36 m out and more, in beachLife)
      if (u < 0.06) { /* bare sand */ }
      else if (u < 0.16) driftwood(out, x, W.H(wx, d), d, r);
      else if (u >= 0.5 && u < 0.74) creeper(out, x, W.H(wx, d), d, r);
      else if (u >= 0.74 && u < 0.92) beachGrass(out, x, W.H(wx, d), d, r);
      else if (u >= 0.92) fallenFrond(out, x, W.H(wx, d), d, r);
      else if (u < 0.4 && d < sd - xv(X, 'beach', wx) + 6) {
        const bs = detail(out, d, 1.3), w = 2 + 3 * r(), h = 0.7 + 0.7 * r();
        yield* blob(ctx, out, x, W.H(wx, d) + h * 0.35, d, w / 2, h * 0.6, w * 0.35, { n: clamp(Math.round(w * h * 1.8 / (bs * bs)), 8, 200), color: mix3(C.scrub, [0.3, 0.42, 0.12], r()), rng: r, kind: KIND.HEDGE, inner: 0.4 });
      } else if (u < 0.5) for (let k = 0; k < 3; k++) out(x + (r() - 0.5) * 2, W.H(wx, d) + 0.12, -(d + r()), 0.14, 0.12, 0.14, 0.4, 0.3, 0.16, 1, 0, 0, 0, 1, KIND.OTHER);   // husks
    } else if (c < 0.5) {
      const edge = xv(X, 'edge', wx);
      if (d > edge - 2) continue;
      if (u < 0.3) {
        // ferns and broad-leaved plants on the verge
        const bs = detail(out, d, 1.3), w = 1.5 + 2 * r(), h = 0.8 + 1.0 * r();
        yield* blob(ctx, out, x, W.H(wx, d) + h * 0.35, d, w / 2, h * 0.6, w * 0.35, { n: clamp(Math.round(w * h * 1.8 / (bs * bs)), 8, 160), color: mix3(C.j[2], C.j[4], r()), rng: r, kind: KIND.HEDGE, inner: 0.4 });
      } else if (u < 0.38 && d > 12 && Math.round(xv(X, 'field', wx)) !== 1) yield* bananaPlant(ctx, gOut(out, PAIR.UNDER, i), x, W.H(wx, d) - 0.1, d, r);
    }
    if (out.n > out.limit) break;
  }
  if ((ctx.dials.topology || 0) > 0) { /* floating things stand further out */ }
  // ground: ballast, then the beach, the verge and the fields
  out.limit = Infinity;
  const n0 = out.left();
  yield* fillStrip(ctx, out, Math.round(n0 * 0.06), 2.5, 4.3, (wx, d, rng) => jitter(PAL.ballast, rng, 0.25), W.H);
  yield* fillSurf(ctx, out, W, X, { dNear: 4.3, power: 1.1, cover: 4.2 });
}

function* near(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { detailK: 1.1 });
  const X = xTable(W, ctx.x0, ctx.length, 1);
  const night = lightsOn(ctx), dz = ctx.dials || {};
  const lo = ctx.zNear, hi = ctx.zFar;
  out.limit = ctx.count * 0.62;
  // level 1 first, so the band's prop budget never squeezes it out
  if ((dz.scale || 0) > 0) yield* tallPalms(ctx, out, W, lo, hi, dz.scale);
  if ((dz.logic || 0) > 0) yield* skyFish(ctx, out, W, X, lo, hi, dz.logic);
  // the coast
  yield* coastSites(ctx, out, W, X, lo, hi, night);
  if (night) { yield* torches(ctx, out, W, X, lo, hi); yield* fireflies(ctx, out, W, X, lo, 120); }
  yield* palms(ctx, out, W, lo, hi);
  yield* beachLife(ctx, out, W, X, lo, hi, night);
  yield* surfLine(ctx, out, W, X, lo, hi);
  yield* shoreLine(ctx, out, W, X, lo, hi);
  // inland
  yield* villages(ctx, out, W, lo, hi, night);
  // animals before the forest, so the band's prop budget never squeezes them out
  yield* fastFlocks(ctx, out, W, X, lo, 50);
  yield* butterflies(ctx, out, W, X, lo, 45);
  yield* wildlife(ctx, out, W, X, lo, hi);
  yield* rareAnimals(ctx, out, W, X, lo, hi);
  yield* riverSide(ctx, out, W, X, lo, hi);
  yield* meadow(ctx, out, W, X, 30, hi);
  yield* forestEdge(ctx, out, W, X, 29, hi);
  yield* coastFlowers(ctx, out, W, X, 29, hi);
  yield* fields(ctx, out, W, X, 29, hi);
  yield* emergents(ctx, out, W, X, lo, hi);
  // level 1
  if ((dz.scale || 0) > 0) yield* tallPalms(ctx, out, W, lo, hi, dz.scale);
  if ((dz.logic || 0) > 0) yield* skyFish(ctx, out, W, X, lo, hi, dz.logic);
  out.limit = ctx.count * 0.97;
  yield* rain(ctx, out, X, 30, 160, 2500);
  yield* fillSurf(ctx, out, W, X, { power: 1.5, cover: 3.2, canopyFrom: 0, edgeBack: 14, glint: 0.02 });
}

function* mid(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { detailK: 1.5, zMargin: 200 });
  const X = xTable(W, ctx.x0, ctx.length, 4);
  const night = lightsOn(ctx), dz = ctx.dials || {};
  const lo = ctx.zNear, hi = ctx.zFar;
  out.limit = ctx.count * 0.55;
  if ((dz.topology || 0) > 0) { yield* floatingIslets(ctx, out, W, X, lo, hi, dz.topology); yield* cloudFalls(ctx, out, W, lo, hi, dz.topology); }
  if ((dz.scale || 0) > 0) yield* tallPalms(ctx, out, W, lo, hi, dz.scale);
  if ((dz.logic || 0) > 0) yield* skyFish(ctx, out, W, X, lo, hi, dz.logic);
  yield* coastSites(ctx, out, W, X, lo, hi, night);
  yield* islets(ctx, out, W, lo, hi);
  yield* palms(ctx, out, W, lo, hi);
  yield* farBoats(ctx, out, W, X, lo, hi, night);
  yield* surfLine(ctx, out, W, X, lo, hi);
  yield* waterfalls(ctx, out, W, 200, hi);     // (all of them: the cliffs stand 230 m out and more)
  yield* giants(ctx, out, W, X, lo, 1400);
  yield* emergents(ctx, out, W, X, lo, 1600);
  out.limit = Infinity;
  yield* fillSurf(ctx, out, W, X, { power: 1.25, cover: 3, maxR: 0.05, canopyFrom: 0, glint: 0.03, rainGrey: 0.35 });
}

function* far(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { zMargin: 600 });
  const X = xTable(W, ctx.x0, ctx.length, 16);
  out.limit = ctx.count * 0.1;
  yield* plumes(ctx, out, W);
  out.limit = Infinity;
  yield* fillSurf(ctx, out, W, X, { power: 1.05, cover: 2.8, minR: 0.0012, maxR: 0.03, canopyFrom: 0, glint: 0.04, rainGrey: 0.55 });
}

export const tropicsBiome = {
  name: 'tropics',
  palette: PAL,
  // the shape numbers are unused: the shore, hills and cones come from heightAt() through local()
  terrain: TERRAIN,
  hazeDist: 8000,
  // dawn and dusk come round often here: the lanterns, fires and lit windows are part of it
  slots: { dawn: 0.3, day: 0.38, dusk: 0.32 },
  // the trackside is mostly beach or verge below the window; the sea and the forest need the rest
  shares: { trackside: 0.15, near: 0.43, mid: 0.26, far: 0.16 },
  // buildings swell together on the beat; every tree, palm and big-leaved plant answers in turns
  // through its own grove group (gOut), so KIND.TREE is not here: a tree splat left untagged stays
  // still rather than swelling in unison. The land stays still. Lights always answer.
  beatKinds: [KIND.BUILDING],
  sky: { stars: 1.15, deep: 0.4, milkyWay: 0.5 },
  generators: { trackside, near, mid, far },
  // For the shows (events.js): the open sea at world x, as distances out from the line: near, past
  // the surf on the reef; far, the horizon; level, the water's height. null inland. (The lagoon
  // inside the reef starts at `shore`.) Pure; draws nothing.
  seaAt(wx, terrain) {
    const x = xinfo(world({ terrain }), wx, {});
    return x.coast > 0.6 ? { near: x.reef + 60, far: 8000, level: SEA, shore: x.shore + 20 } : null;
  },
  // where a show should stand here: this scenery's own ground (events.js)
  ground: (wx, d, terrain) => world({ terrain }).H(wx, d),
};

// ---------------------------------------------------------------------------------------------
// For scripts that inspect the layout, e.g.
//   const { _debug } = await import('./src/window/biomes/tropics.js');
//   _debug.layout('7', 0, 20000)
// Each entry has world x (wx) and, where it has one, distance (d); jump=<wx> in the previewer centres it.
// ---------------------------------------------------------------------------------------------
function at(seedStr) {
  const terrain = makeTerrain(hashString(String(seedStr)), TERRAIN);
  return world({ terrain });
}
function layout(seedStr, x0, x1) {
  const W = at(seedStr);
  const list = (cell, fn, map) => { const res = []; for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) { const o = fn(W, i); if (o) res.push(...[].concat(map(o))); } return res; };
  // stretches: runs of coast / inland / mixed and of showers, sampled every 50 m
  const runs = (f) => {
    const res = []; let cur = null;
    for (let wx = x0; wx <= x1; wx += 50) {
      const v = f(wx);
      if (!cur || cur.kind !== v) { if (cur) res.push(cur); cur = { kind: v, from: wx, to: wx }; } else cur.to = wx;
    }
    if (cur) res.push(cur);
    return res.filter((r) => r.kind);
  };
  return {
    stretches: runs((wx) => { const c = coastT(W, wx); return c > 0.8 ? 'coast' : c < 0.2 ? 'inland' : 'turning'; }),
    showers: runs((wx) => (rainAt(W, wx) > 0.3 ? 'shower' : null)),
    points: list(PCELL, pointSite, (p) => ({ wx: Math.round(p.wx), d: Math.round(xinfo(W, p.wx).shore), lighthouse: p.light && coastT(W, p.wx) > 0.7 })),
    coastSites: list(JCELL, coastSite, (s) => ({ wx: Math.round(s.wx), d: Math.round(s.shore), kind: s.kind, len: Math.round(s.len || 0), bungalows: s.bungalows ? s.bungalows.length : 0 })),
    islets: list(ICELL, islet, (s) => ({ wx: Math.round(s.wx), d: Math.round(s.d), R: Math.round(s.R) })),
    cones: list(VCELL, cone, (v) => ({ wx: Math.round(v.wx), d: Math.round(v.d), H: Math.round(v.Hc) })),
    villages: list(HCELL, village, (v) => ({ wx: Math.round(v.cx), houses: v.houses.map((h) => ({ wx: Math.round(h.wx), d: Math.round(h.d) })), stall: v.stall ? { wx: Math.round(v.stall.wx), d: Math.round(v.stall.d) } : null })),
    falls: list(FCELL, falls, (f) => ({ wx: Math.round(f.wx), d: Math.round(f.d), h: Math.round(f.h) })),
    bridges: list(BCELL, ropeBridge, (b) => ({ wx: Math.round(b.wx), d: Math.round((b.a + b.b) / 2) })),
    palms: list(PALMCELL, palmCell, (c) => c.palms.map((p) => ({ wx: Math.round(p.wx), d: Math.round(p.d), H: Math.round(p.H) }))).slice(0, 60),
    boats: lagoonBoats(W, x0, x1).slice(0, 60),
    beached: beachedCanoes(W, x0, x1).slice(0, 60),
  };
}
// The canoes drawn up on the beach (beachLife's first loop, the first canoe of each cell only).
function beachedCanoes(W, x0, x1) {
  const res = [];
  for (let i = Math.floor(x0 / 50); i <= Math.floor(x1 / 50); i++) {
    const r = makeRng(hashInts(W.ws, 411, i));
    const wx = i * 50 + 50 * r(), xi = xinfo(W, wx);
    if (xi.coast < 0.6 || r() >= 0.28) continue;
    const d = Math.max(36, xi.shore - 5 - 14 * r());
    if (d < xi.shore - 3 && d < 300) res.push({ wx: Math.round(wx), d: Math.round(d) });
  }
  return res;
}
// The lagoon boats (beachLife's third loop, replayed without drawing).
function lagoonBoats(W, x0, x1) {
  const res = [];
  for (let i = Math.floor(x0 / 45); i <= Math.floor(x1 / 45); i++) {
    const r = makeRng(hashInts(W.ws, 413, i));
    if (r() > 0.32) continue;
    const wx = i * 45 + 45 * r(), xi = xinfo(W, wx);
    if (xi.coast < 0.6) continue;
    const d = xi.shore + 14 + (Math.min(xi.reef - 30, 290) - xi.shore - 14) * r();
    if (d > xi.reef - 25) continue;
    res.push({ wx: Math.round(wx), d: Math.round(d), kind: r() < 0.55 ? 'canoe' : 'fishing boat' });
  }
  return res;
}
export const _debug = { world, at, layout, xinfo, heightAt, coastT, rainAt };
