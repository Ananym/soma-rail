// "Atlantic": a railway along the Atlantic edge of the Hebrides and the west of Ireland.
//
// THE HEIGHT. The line runs nine metres over the sea (SEA = -9) on a sea wall or a cliff top, so
// the window looks down onto the beach, the surf and the water, and the sea runs out to a real
// horizon (the far band reaches 14 km; the sea there is under a pixel below the eye line). The sea
// is one flat plane, darker and bluer with distance (hazeDist 14 km keeps the horizon a line).
//
// THE SECTIONS. The coast changes every kilometre or two (SEC-metre world cells with jittered ends,
// blended over TR metres, secType: no stretch runs into a second of its kind): an open STRAND
// (machair by the line, a dune scarp, a wide shell-sand beach, breakers in lines), a ROCKY shore
// (the line on a sea wall with its parapet, boulders and wrack below, skerries and seals), CLIFFS
// (a fenced turf top, the sea seen past the edge, headlands and stacks), a HARBOUR (a village on
// the flat below the bank, a stone pier, a breakwater, boats, a church), and CROFTS (strips running
// down to the shore between drystone dykes, white houses, peat stacks, haycocks, ruins, sheep).
// The ground falls from the line in two steps, a bank then the foreshore (typeParams, heightP),
// both facing out to sea, away from the window, so no step ever shows as a hole.
//
// THE ROCK IS PROPS. Stacks, skerries, headlands, near islands and the far islands low and blue on
// the horizon are all one prop, crag(): an irregular outline walked round the side a passing train
// sees, each column tiled from the sea bed to the top with flat splats lying in the face (strata,
// gullies, the black wet foot, guano under the ledges, a turf cap), a domed or hilly top where the
// top can be seen, foam at the foot. Pure function of its world description and the band, so it
// meets itself across chunk borders; cragFloor() coarsens the near parts first to fit nMax.
//
// THE SEA. fillSurf draws the water as flat splats drawn out along the line: pale green over sand,
// kelp-dark off rock, slate offshore, swell lines (spaced evenly on screen), chop, long slicks and
// ruffled lanes within 1.5 km, cloud shadow and silver where the sun breaks through, whitecaps
// (thicker further out). The swell lines are drawn again as broken crests standing just proud of
// the water out to 1 km (swellCrests()), each crest a chorus group by its number from the shore,
// so on each beat a band of three or four lit crests steps three crests toward the land: sets of
// swell coming in. By day sun glitter, small LIGHT flecks, lies thickest in the silver patches far
// out (glitter(): splats stand in the world, so a glitter path under the sun would slide past;
// none at night). Breakers (breakers()), the waterline wash (shoreLine()) and foam at every rock
// and crag foot stand proud of the water.
//
// THE SEA'S LIFE. Grey and common seals hauled out in threes to eights on skerries within 220 m
// (the banana pose, head and tail raised), more heads in the water by them; a pod of dolphins at
// 150-460 m, each a frozen moment of the leap (MOVE.RIDE carries them along at their own pace);
// a basking shark's fin and tail tip nearer in (RIDE too); a minke's back, a whale's blow or a
// humpback's fluke at 650-1150 m, still. Boats: strings of lobster-pot buoys off rock (each float a
// chorus group, so they bob in turns), a currach rowed by three, a trawler a mile out with gulls
// over her stern. All are drawn larger than life (1.5-5x) so they read at their distance.
//
// THE BEAT. Split, never in unison (beatKinds is only KIND.LIGHT): breaker lines take the group
// pairs 0/2 and 1/3 alternately and change group every 30-60 m along a line; the waterline, rock
// foam, crag foam and gannet splashes are grouped by place; swell crests, whitecaps out to 1.5 km
// and pot buoys are chorus groups; cottages take 1/3 by place, gorse and fuchsia 0/2, hawthorns
// 1/3, the rowan in a ruin 1/3; machair flowers and thrift are chorus groups by colour and place;
// marram sways; sheep, cattle, seals, people, rowers, dogs and the trawler's gulls FLASH; boats,
// creels, whales and peat stacks are STILL, pennants and washing FLAG; chimney smoke, spray, a
// whale's blow and the water off a fluke VAPOUR. The lighthouse lamp and its beam (dusk and night,
// centred on the lamp so the whole beam flares with it) are MOVE.CHASE, as are the quay and
// breakwater lamps (strung along the line, so they chase) and the far islands' lights by night.
// Lit windows carry the village and the crofts at night.
//
// THE HOUSES. Every house draws its roof first and sizes its splats to fit nMax (houseMax), so a
// band's prop allowance can never cut a roof off (it used to: houses were drawn last in a harbour
// chunk and the limit took their roofs, leaving gables standing bare). Slate roofs have pale
// verges and a dark ridge against the sea. A ruin (ruin()) is plainly a ruin: ragged wall heads,
// empty doors and windows, one gable standing with its chimney stump and the other fallen to a
// stub, rubble, nettles, often a rowan growing inside. The lighthouse keepers' cottages stand on
// the crag top beside the tower.
//
// BIRDS. Gannets glide (FLIGHT.SOAR) and dive (a folded white streak over a splash), herring gulls
// and fulmars glide too (SOAR); now and then a skein of geese (STEADY, within 84 m). The seabirds'
// wings are smooth arcs (seabirdWing()): six overlapping pieces along a bent line from the body to
// the swept tip, each lifted in proportion to its distance out, so the shader's whole-bird drop on
// the down-stroke bends the wing down through a curve rather than folding it at a joint. Gulls have
// a grey upper wing, black tips and a white trailing edge.
//
// No overhead line (a Hebridean branch has none): old timber telegraph poles and two wires instead.
//
// Level 1 (dials, all 0 at level 0): scale, sea stacks hundreds of metres tall (giantStacks);
// logic, a lighthouse every seventy metres along a stretch of shore, lamps chasing (lighthouseRow);
// topology, islands floating clear of the sea, falls pouring off them into spray (floatingIsles).
import { hashInts, hashString, makeRng, noise1, noise2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, cellsAround, detail, shade, jitter, mul3, mix3, smooth, clamp, lerp, norm3,
  quatYaw, quatUpTo, quatXTo, strut, facetRock, flightCell, rideCell, flyBody, flyWing, FLIGHT, grove, chorus, Q_ID,
  wires, swayStrut, church, floatingIsland,
} from './kit.js';

// ---------------------------------------------------------------------------------------------
// Palette and constants
// ---------------------------------------------------------------------------------------------
const PAL = {
  ground: [0.3, 0.36, 0.3],
  // what the engine draws below the horizon behind the splats: the sea's slate, so a thin spot in
  // the far water reads as more sea
  underlay: [0.2, 0.27, 0.32],
  foliage: [0.2, 0.3, 0.12],
  rock: [0.42, 0.41, 0.39],
  ballast: [0.42, 0.4, 0.37],
};

const C = {
  ballast: [0.42, 0.4, 0.37],
  cess: [0.34, 0.33, 0.28],
  // the sea
  shallow: [0.42, 0.66, 0.6],        // pale green over white shell sand
  aqua: [0.2, 0.47, 0.48],
  kelp: [0.1, 0.16, 0.13],           // the dark of kelp beds round the rocks
  inshore: [0.17, 0.3, 0.28],        // green-grey water off rock
  slate: [0.15, 0.24, 0.29],         // open water a few hundred metres out
  deep: [0.1, 0.17, 0.25],           // offshore: darker and bluer with distance
  far: [0.08, 0.14, 0.24],
  crest: [0.42, 0.52, 0.56],         // the lit back of a swell
  silver: [0.62, 0.67, 0.7],         // sun through a break in the cloud, on the water far out
  foam: [0.8, 0.8, 0.78],
  foamDim: [0.66, 0.72, 0.72],
  waveFace: [0.12, 0.3, 0.3],
  // the land
  sand: [0.8, 0.77, 0.68],           // white shell sand
  sandBack: [0.74, 0.7, 0.58],
  wetSand: [0.54, 0.52, 0.46],
  wrack: [0.24, 0.2, 0.12],
  marram: [0.56, 0.58, 0.36],
  machair: [0.34, 0.5, 0.2],
  grass: [0.3, 0.44, 0.18],
  grassDull: [0.36, 0.42, 0.24],
  rush: [0.32, 0.36, 0.18],
  heather: [0.3, 0.24, 0.2],
  peat: [0.16, 0.11, 0.08],
  bog: [0.4, 0.38, 0.24],
  gneiss: [0.46, 0.45, 0.43],
  gneissDark: [0.28, 0.27, 0.26],
  wetRock: [0.08, 0.08, 0.07],
  lichen: [0.66, 0.52, 0.2],
  guano: [0.8, 0.79, 0.74],
  turf: [0.28, 0.42, 0.16],
  tarmac: [0.24, 0.24, 0.25],
  quay: [0.46, 0.45, 0.42],
  harl: [0.8, 0.79, 0.75],           // white harled walls
  slateRoof: [0.22, 0.24, 0.27],
  thatch: [0.46, 0.38, 0.24],
  stone: [0.48, 0.46, 0.42],
};
const WARM = [1.0, 0.78, 0.45];        // lamplight and lit windows (a light source, >= 0.97)

const SEA = -9;                         // sea level: the line runs on a sea wall or a cliff top, nine metres up
const CAMY = 2.6;
const TERRAIN = { cutting: 1, roll: 0, rollScale: 300, rise: 0, hills: 0, hillScale: 2000, mountains: 0, mountainScale: 9000, mountainStart: 9000 };
const ST = MOVE.STILL, F = MOVE.FLASH, V = MOVE.VAPOUR;

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function hourOf(ctx) { const h = ctx.hour != null ? ctx.hour : 12; return ((h % 24) + 24) % 24; }
function lightsOn(ctx) { const h = hourOf(ctx); return h > 18.8 || h < 6.9; }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
// a cheap 0..1 hash of two integers (for jitter that must not depend on what else was drawn)
const h2 = (i, j) => { let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };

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
function ell(out, x, y, z, a, b, c, ux, uy, uz, col, kind, move = 0, o = 1) {
  const q = Math.abs(uy) > 0.98 * Math.hypot(ux, uy, uz) ? quatBasis(ux, uy, uz, 1, 0, 0) : quatBasis(ux, uy, uz, 0, 1, 0);
  out(x, y, z, a, b, c, col[0], col[1], col[2], o, q[0], q[1], q[2], q[3], kind, move);
}
// A thin straight member with a motion class (kit strut() has none). z is splat space (negative).
function strutM(out, ax, ay, az, bx, by, bz, r, c, n, kind, move = 0, o = 1) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.5;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out(ax + dx * t, ay + dy * t, az + dz * t, Math.max(sl, r), r, r, c[0], c[1], c[2], o, q[0], q[1], q[2], q[3], kind, move);
  }
}
const limb = (r, d) => Math.max(r, 0.0007 * d);
// Tone for a vertical face with outward normal (nx, nz) in splat space: the sunlit (-x) end, the
// camera-facing front and the shaded (+x) end come out clearly different, so corners read in motion.
function faceTone(c, nx, nz) {
  const k = 0.6 + 0.26 * Math.max(0, nz) + 0.4 * Math.max(0, -nx) - 0.06 * Math.max(0, nx) - 0.12 * Math.max(0, -nz);
  return [c[0] * k, c[1] * k * (1 + 0.02 * Math.max(0, nx)), c[2] * k * (1 + 0.06 * Math.max(0, nx))];
}
// Fill a parallelogram with splats on a jittered grid. o = corner, u/v = unit edge directions,
// lu/lv = edge lengths; colorAt(a, b) -> [r,g,b] (with .light for a lamp) or null for a hole.
function* panel(out, o, u, v, lu, lv, s, colorAt, kind, rng, move = 0, thick = 0.12) {
  const nu = Math.max(1, Math.round(lu / (s * 1.4))), nv = Math.max(1, Math.round(lv / (s * 1.4)));
  const su = (lu / nu) * 0.66, sv = (lv / nv) * 0.66;
  const q = quatBasis(u[0], u[1], u[2], v[0], v[1], v[2]);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5 + (rng() - 0.5) * 0.25) / nu, b = (j + 0.5 + (rng() - 0.5) * 0.25) / nv;
      const c = colorAt(a, b);
      if (!c) continue;
      out(o[0] + u[0] * a * lu + v[0] * b * lv, o[1] + u[1] * a * lu + v[1] * b * lv, o[2] + u[2] * a * lu + v[2] * b * lv,
        su, sv, Math.max(0.02, s * thick), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], c.light ? KIND.LIGHT : kind, c.light ? (c.move || 0) : move);
      if (out.due()) yield;
    }
  }
}
const lit = (c, move = 0) => { const l = [c[0], c[1], c[2]]; l.light = true; l.move = move; return l; };
// An out that tags every splat (except lights, which keep their own tag) with a motion class.
function tagOut(out, move) {
  const m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, kind === KIND.LIGHT ? mv : mv != null && mv !== 0 ? mv : move);
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}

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

// --- sections along the line -------------------------------------------------------------------
// The coast changes character every kilometre or two: an open strand, a rocky shore of skerries,
// cliffs and stacks, a harbour village, crofting land running down to the shore. Sections are world
// cells of about SEC metres with jittered ends; within TR metres of an end the shape blends.
const SEC = 1700, TR = 220;
const STRAND = 0, ROCKY = 1, CLIFF = 2, HARBOUR = 3, CROFT = 4;
const SEC_W = [0.24, 0.2, 0.23, 0.11, 0.22];
function rawType(W, i) {
  const u = (hashInts(W.ws, 501, i) >>> 0) / 4294967296;
  let acc = 0;
  for (let k = 0; k < SEC_W.length; k++) { acc += SEC_W[k]; if (u < acc) return k; }
  return CROFT;
}
// Even cells take their own draw (a harbour two cells after another becomes crofts); odd cells
// choose by weight among the types neither neighbour has, and never a harbour beside one. So no
// stretch runs on into a second of its kind, with no chain of look-ups along the line.
function evenType(W, i) { const t = rawType(W, i); return t === HARBOUR && rawType(W, i - 2) === HARBOUR ? CROFT : t; }
function secType(W, i) {
  if ((i & 1) === 0) return evenType(W, i);
  return cache(W, 's', i, () => {
    const a = evenType(W, i - 1), b = evenType(W, i + 1);
    let tot = 0;
    const w = SEC_W.map((v, k) => (k === a || k === b || (k === HARBOUR && (a === HARBOUR || b === HARBOUR)) ? 0 : v));
    for (const v of w) tot += v;
    let u = ((hashInts(W.ws, 502, i) >>> 0) / 4294967296) * tot;
    for (let k = 0; k < w.length; k++) { if (u < w[k]) return k; u -= w[k]; }
    return CROFT;
  });
}
function secEnd(W, i) { return i * SEC + ((hashInts(W.ws, 503, i) >>> 0) / 4294967296 - 0.5) * 700; }
function secAt(W, wx) {
  let i = Math.floor(wx / SEC);
  if (wx < secEnd(W, i)) i--; else if (wx >= secEnd(W, i + 1)) i++;
  return i;
}
// The shape numbers of a section type at a world x. The ground falls away from the line in two
// steps: a bank (a sea wall, a cliff, the scarp of the dunes, or on the crofts and in the village a
// long slope) from `top` at `e` metres out down to `foot` at e + drop, then the foreshore (a beach,
// rocks, a quay) down to the water at `shore`. Every face of it looks out to sea, away from the
// window, so no step in it ever shows as a hole; and with the line nine metres over the sea the
// window looks down onto the beach, the surf and the water.
//   e, drop, top, foot, shore   as above        beachW  width of the foreshore    bp  its profile
//   dune, rock, croft, cliff, wall, harb  0..1 how much of each the stretch has
const PF = ['e', 'drop', 'top', 'foot', 'shore', 'beachW', 'bp', 'dune', 'rock', 'croft', 'cliff', 'wall', 'harb'];
function typeParams(W, t, wx, o) {
  const n1 = noise1(wx / 340, W.ws + 21), n2 = noise1(wx / 95, W.ws + 22), n3 = noise1(wx / 900, W.ws + 23);
  o.dune = 0; o.rock = 0; o.croft = 0; o.cliff = 0; o.wall = 0; o.harb = 0; o.bp = 1.2;
  switch (t) {
    case STRAND: o.e = 9 + 6 * n1; o.drop = 8 + 6 * n2; o.top = -0.9; o.foot = SEA + 2.8; o.shore = o.e + o.drop + 55 + 75 * n3 + 10 * n2; o.dune = 1; o.rock = 0.06; o.bp = 1.1; break;
    case ROCKY: o.e = 6.4; o.drop = 1.2; o.top = -0.6; o.foot = SEA + 3 + 1.4 * n1; o.shore = o.e + 14 + 30 * n3 + 8 * n2; o.rock = 1; o.wall = 1; o.bp = 0.9; break;
    case CLIFF: o.e = 13 + 18 * n3 + 6 * n1; o.drop = 0.9; o.top = -0.5; o.foot = SEA + 0.4; o.shore = o.e + 1.4; o.rock = 0.4; o.cliff = 1; break;
    case HARBOUR: o.e = 5.5; o.top = -0.8; o.foot = SEA + 2.3; o.shore = 72 + 26 * n3; o.drop = 14 + 4 * n1; o.wall = 1; o.croft = 0.3; o.harb = 1; o.rock = 0.2; o.bp = 0.04; break;
    default: o.e = 5; o.top = -0.7; o.foot = SEA + 2.6; o.shore = 105 + 90 * n3 + 20 * n1; o.drop = o.shore - 30; o.croft = 1; o.rock = 0.5; break;
  }
  o.beachW = o.shore - o.e - o.drop;
  return o;
}
const TA = {}, TB = {};
// The x-only layout at a world x: blended shape numbers, plus the section types either side.
function xinfo(W, wx, o = {}) {
  const i = secAt(W, wx), e0 = secEnd(W, i), e1 = secEnd(W, i + 1);
  const t = secType(W, i);
  o.sec = i; o.type = t; o.t0 = e0; o.t1 = e1;
  typeParams(W, t, wx, o);
  // blend toward the neighbour within TR of an end
  let nb = -1, k = 0;
  if (wx - e0 < TR) { nb = secType(W, i - 1); k = 0.5 * (1 - smooth(-TR, TR, wx - e0)); }
  else if (e1 - wx < TR) { nb = secType(W, i + 1); k = 0.5 * (1 - smooth(-TR, TR, e1 - wx)); }
  if (nb >= 0 && k > 0) {
    typeParams(W, nb, wx, TB);
    for (const f of PF) o[f] = o[f] + (TB[f] - o[f]) * k;
  }
  return o;
}
function xAt(W, wx) {
  const m = W.xm;
  if (m.wx !== wx) { m.wx = wx; m.v = xinfo(W, wx, m.v || {}); }
  return m.v;
}
// A per-chunk table of the x-only layout on a world-x grid (step metres), linearly interpolated.
function xTable(W, x0, len, step) {
  const i0 = Math.floor(x0 / step) - 2, i1 = Math.ceil((x0 + len) / step) + 2;
  const n = i1 - i0 + 1;
  const T = { i0, step, n, type: new Int8Array(n) };
  for (const f of PF) T[f] = new Float32Array(n);
  const o = {};
  for (let k = 0; k < n; k++) { xinfo(W, (i0 + k) * step, o); for (const f of PF) T[f][k] = o[f]; T.type[k] = o.type; }
  return T;
}
function xv(T, f, wx) {
  const u = wx / T.step - T.i0, k = Math.max(0, Math.min(T.n - 2, Math.floor(u))), t = u - k;
  const a = T[f]; return a[k] + (a[k + 1] - a[k]) * t;
}
function xtype(T, wx) { const u = Math.round(wx / T.step - T.i0); return T.type[Math.max(0, Math.min(T.n - 1, u))]; }

// The ground height at a world point, given the x-only shape numbers there (an object with PF).
function heightP(W, wx, d, p) {
  const u = p.shore - d;
  if (u < 0) return SEA - 0.6 + 0.025 * u;                       // the sea bed (under the water plane)
  // the top, by the line: the verge, then machair, turf or fields, rolling a little
  let y = Math.min(p.top, -0.7 * clamp((d - 2.5) / 3, 0, 1));
  const nf = clamp((d - 6) / 20, 0, 1) * (1 - 0.6 * p.cliff - 0.6 * p.wall);
  if (nf > 0) y += (noise2(wx / 70, d / 50, W.ws + 31) - 0.5) * 1.6 * nf * (0.4 + 0.6 * p.croft);
  // the bank, down to its foot (smooth: a scarp, a cliff or a long slope by its width)
  if (d > p.e) y = lerp(y, p.foot, smooth(p.e, p.e + p.drop, d));
  // the foreshore, down to the water
  const fs = d - p.e - p.drop;
  if (fs > 0) {
    const f = clamp(u / Math.max(0.5, p.beachW), 0, 1);
    y = SEA + 0.15 + (p.foot - SEA - 0.15) * Math.pow(f, p.bp);
    // dunes: hummocks at the back of the strand, at the foot of the scarp
    if (p.dune > 0) {
      const db = smooth(0, 6, fs) * (1 - smooth(14, 30, fs));
      if (db > 0) y += p.dune * db * (0.3 + 2.2 * noise2(wx / 16, d / 10, W.ws + 32));
    }
  }
  return y;
}
function heightAt(W, wx, d) { return heightP(W, wx, d, xAt(W, wx)); }

// ---------------------------------------------------------------------------------------------
// The surface: what covers the ground at a world point, and its colour
// ---------------------------------------------------------------------------------------------
const T = { WATER: 0, WET: 1, SAND: 2, DUNE: 3, MACHAIR: 4, GRASS: 5, ROCK: 6, CROFT: 7, QUAY: 8, VERGE: 9 };
const S = { t: 0, y: 0, u: 0 };
const PX = {};
function tableParams(X, wx, o) { for (const f of PF) o[f] = xv(X, f, wx); return o; }
function surfaceT(W, X, wx, d) {
  const p = tableParams(X, wx, PX);
  const y = heightP(W, wx, d, p);
  const u = p.shore - d;
  S.y = y; S.u = u; S.p = p;
  if (u < 0 || y < SEA) { S.t = T.WATER; S.y = SEA; return S; }
  if (d < 6) { S.t = T.VERGE; return S; }
  const fs = d - p.e - p.drop;
  if (fs > 0) {
    // the foreshore
    if (p.harb > 0.5) { S.t = T.QUAY; return S; }
    if (p.dune > 0.5) { S.t = u < 3 + 0.04 * p.beachW ? T.WET : fs < 22 && y > p.foot - 0.4 ? T.DUNE : T.SAND; return S; }
    S.t = T.ROCK; return S;
  }
  if (d > p.e && p.drop < 20) { S.t = p.dune > 0.5 ? T.DUNE : T.ROCK; return S; }   // the scarp
  if (p.dune > 0.5) { S.t = T.MACHAIR; return S; }
  if (p.croft > 0.5) { S.t = T.CROFT; return S; }
  S.t = T.GRASS;
  return S;
}
// Broken cloud: shadows drifting over land and sea, and silver where the sun gets through.
function cloudK(W, wx, d) { return noise2(wx / 900, d / 700, W.ws + 41); }

function waterColor(W, p, wx, d, out, rng) {
  // near the shore: pale green over the sand of a strand, kelp-dark round rocks, grey-green elsewhere
  const sandy = clamp(p.dune + 0.4 * p.harb, 0, 1);
  let c = mix3(C.shallow, C.aqua, smooth(4, 70, out));
  c = mix3(c, C.slate, smooth(40, 260, out));
  let nc = mix3(C.slate, C.inshore, smooth(160, 10, out));
  nc = mix3(nc, C.kelp, 0.7 * smooth(0.45, 0.65, noise2(wx / 18, d / 12, W.ws + 42)) * smooth(120, 15, out) * (0.4 + 0.6 * p.rock));
  c = mix3(nc, c, sandy);
  // offshore: slate, darker and bluer with distance
  c = mix3(c, C.deep, smooth(300, 2500, d));
  c = mix3(c, C.far, smooth(3000, 10000, d));
  // the swell: long lines along the shore, the spacing growing with distance (even on screen),
  // the lit back of each crest paler and the trough darker, broken along their length
  const ph = 36 * Math.log(d + 20) + 2.2 * noise1(wx / (40 + 0.25 * d), W.ws + 45);
  const w = Math.sin(ph);
  const brk = noise1(wx / (14 + 0.08 * d), W.ws + 46 + ((ph / 6.283) | 0));
  if (w > 0.5) c = mix3(c, C.crest, (w - 0.5) * 2 * smooth(0.4, 0.7, brk) * 0.32 * smooth(9000, 300, d));
  else if (w < -0.6) c = mul3(c, 1 - 0.08 * (-w - 0.6) / 0.4);
  // chop: the wind's small waves, a mottle a few metres across
  c = mul3(c, 0.92 + 0.16 * noise2(wx / (4 + 0.03 * d), d / (1.6 + 0.012 * d), W.ws + 49));
  // slicks and cat's paws: long streaks down the wind, calm water a little paler and ruffled water
  // a little darker, so the open sea is not one flat field (drawn out along the line, as the eye
  // sees wind lanes from a shore)
  const sl = noise2(wx / (260 + 0.5 * d), d / (10 + 0.06 * d), W.ws + 44);
  const slk = smooth(50, 300, d) * smooth(1500, 700, d);            // (none far out: they paled the horizon)
  if (sl > 0.6) c = mix3(c, mul3(C.crest, 0.8), 0.2 * smooth(0.6, 0.76, sl) * slk);
  else if (sl < 0.32) c = mul3(c, 1 - 0.12 * smooth(0.32, 0.16, sl) * slk);
  // broken cloud: shadow, and silver where the sun breaks through, far out
  const ck = cloudK(W, wx, d);
  c = mul3(c, 0.86 + 0.22 * ck);
  if (d > 600) c = mix3(c, C.silver, 0.5 * smooth(0.72, 0.9, ck) * smooth(600, 2500, d));
  return jitter(c, rng, 0.04);
}
function landColor(W, s, wx, d, rng) {
  const p = s.p;
  let c;
  switch (s.t) {
    case T.VERGE: c = mix3(C.grassDull, C.cess, 0.45 * noise2(wx / 3, d, W.ws + 50)); break;
    case T.WET: c = mix3(C.wetSand, C.shallow, smooth(1.5, 0, s.u) * 0.3); break;
    case T.SAND: {
      c = mix3(C.sand, C.sandBack, smooth(p.beachW * 0.4, p.beachW, s.u));
      const wl = 5 + 2 * noise1(wx / 30, W.ws + 51);
      if (Math.abs(s.u - wl) < 0.5 + 0.004 * d) c = mix3(c, C.wrack, 0.5 * noise1(wx / 3, W.ws + 52) + 0.2);
      c = mul3(c, 0.95 + 0.08 * noise2(wx / 4, d / 3, W.ws + 53));
      break;
    }
    case T.DUNE: {
      const g = smooth(0.3, 0.6, noise2(wx / 7, d / 5, W.ws + 54));
      c = mix3(C.sandBack, rng() < 0.4 ? C.marram : mul3(C.marram, 0.8), g);
      break;
    }
    case T.MACHAIR: {
      c = mix3(C.machair, C.grass, noise2(wx / 30, d / 20, W.ws + 55));
      c = mul3(c, 0.86 + 0.24 * noise2(wx / 2.5, d / 2, W.ws + 56));
      break;
    }
    case T.ROCK: {
      c = mix3(C.gneiss, C.gneissDark, noise2(wx / 5, d / 4, W.ws + 57));
      if (s.u < 2.5) c = mix3(c, C.wetRock, 0.7);
      else if (noise2(wx / 1.5, d / 1.5, W.ws + 58) > 0.8) c = mix3(c, C.lichen, 0.3);
      c = mix3(c, C.turf, 0.6 * smooth(0.5, 0.7, noise2(wx / 9, d / 7, W.ws + 59)) * smooth(3, 8, s.u));
      break;
    }
    case T.QUAY: {
      // the quay and the shore road, then the village's gardens and greens up to the bank
      c = mix3(C.quay, C.tarmac, 0.5 * noise2(wx / 6, d / 4, W.ws + 60));
      if (s.u > 16) c = mix3(c, mul3(C.grass, 0.85 + 0.25 * noise2(wx / 3, d / 3, W.ws + 61)), smooth(16, 19, s.u) * (noise1(wx / 19, W.ws + 62) > 0.25 ? 1 : 0.2));
      break;
    }
    case T.CROFT: {
      // strips running down to the shore: each croft its own green, some rushes, some bog
      const strip = Math.floor((wx + 30 * noise1(d / 60, W.ws + 61)) / 46);
      const k = (hashInts(W.ws, 62, strip) & 255) / 255;
      c = k < 0.35 ? C.grass : k < 0.6 ? C.grassDull : k < 0.8 ? mix3(C.grass, C.machair, 0.5) : C.rush;
      c = mix3(c, C.bog, 0.4 * smooth(0.6, 0.8, noise2(wx / 20, d / 16, W.ws + 63)));
      // lazybeds: old ridges running down the slope, a few metres apart, on some strips
      if (k > 0.45) c = mul3(c, 0.9 + 0.12 * Math.sin((wx - strip * 46) * 2.3));
      c = mul3(c, 0.84 + 0.26 * noise2(wx / 2.2, d / 1.8, W.ws + 64));
      break;
    }
    default: {
      c = mix3(C.grass, C.grassDull, noise2(wx / 25, d / 18, W.ws + 65));
      c = mul3(c, 0.8 + 0.3 * noise2(wx / 1.4, d / 1.1, W.ws + 68));          // tussocks
      c = mix3(c, C.heather, 0.45 * smooth(0.55, 0.75, noise2(wx / 40, d / 30, W.ws + 66)));
      c = mul3(c, 0.85 + 0.25 * noise2(wx / 2.5, d / 2, W.ws + 67));
    }
  }
  return jitter(mul3(c, 0.9 + 0.14 * cloudK(W, wx, d)), rng, 0.06);
}

// ---------------------------------------------------------------------------------------------
// Fills
// ---------------------------------------------------------------------------------------------
// The surface fill of a band: one splat per sample, sized from the local density so it is opaque
// at any budget, landing exactly on the band's count. The water is flat splats drawn out along the
// line (crests and swell run along it, and so does the blur); now and then a whitecap far out.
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
  const caps = opts.caps || 0;
  for (let i = 0; i < n; i++) {
    const d = Math.pow(A + ((i + rng()) / n) * (Bp - A), 1 / a1);
    const x = rng() * L, wx = ctx.x0 + x;
    const dens = (n * Math.pow(d, -p) / Z) / L;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), minR * d, maxR * d);
    const s = surfaceT(W, X, wx, d);
    const ax = 0.8 + 0.5 * rng();
    if (s.t === T.WATER) {
      const c = waterColor(W, s.p, wx, d, -s.u, rng);
      out(x, SEA, -d, r * 1.45 * ax, r * 0.04, r * 0.72, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
      // a whitecap: a small white fleck on a crest, in the windier patches, a few more of them
      // further out. Out to 1.5 km each is on a chorus group by its place, so on every beat a
      // scattered half of them swell, rise and brighten: the sea flashing white in turns. (Beyond,
      // a fleck covers so much sea that a lit one is a pale smear: they stay still and dimmer.)
      if (caps && d > 120 && rng() < caps * (1 + d / 4000) && noise2(wx / 400, d / 300, W.ws + 48) > 0.47) {
        const k = 0.6 + 0.4 * rng(), mv = d < 1500 ? chorus((Math.floor(wx / 31) * 3 + Math.floor(d / 23)) & 7) : 0;
        out(x, SEA + 0.08 + r * 0.04, -d, r * 0.55 * k, r * 0.08, r * 0.18, C.foam[0] * k, C.foam[1] * k, C.foam[2] * k, 0.9, 0, 0, 0, 1, mv ? KIND.OTHER : KIND.GROUND, mv);
      }
    } else {
      const c = landColor(W, s, wx, d, rng);
      out(x, s.y, -d, r * ax, r * 0.12, r * (1.8 - ax), c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
}
// A dense strip along the track (ballast) for the trackside band.
function* fillStrip(ctx, out, n, dn, df, color, yAt) {
  const rng = ctx.rng, L = ctx.length;
  const r = Math.sqrt((4 * L * (df - dn)) / (Math.PI * Math.max(1, n)));
  for (let i = 0; i < n; i++) {
    const x = rng() * L, d = dn + rng() * (df - dn);
    const c = color(ctx.x0 + x, d, rng);
    out(x, yAt(ctx.x0 + x, d) + 0.02, -d, r * (0.8 + 0.5 * rng()), r * 0.12, r * 0.6, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// The sea's edge: breakers, the wash on the sand, foam round the rocks
// ---------------------------------------------------------------------------------------------
// The open water answering the music. The swell lines of the water's colour (waterColor: crests
// where 36 ln(d + 20), plus a slow wander, comes round to a quarter turn) are drawn again as
// broken pale crests standing just proud of the plane, out from the breakers to the horizon, and
// each crest takes a chorus group by its number counted out from the shore: crest n, group n & 7.
// The shader lights a run of three or four neighbouring groups on a beat and moves that run back
// three groups on the next (kit.js chorus, sparkPatch.js: group g answers when fract(g / 8 +
// 0.382 beat) <= 0.4), so a band of three or four lit crests steps in toward the shore, beat by
// beat, three crests at a time: sets of swell coming in. A long stretch of coast changes the count
// every 400 m, so the band is not one straight bar the width of the window.
// Whitecaps are thrown over the open water by fillSurf, each on a chorus group by its place.
function* swellCrests(ctx, out, W, X, dLo, dHi, kN) {
  const L = ctx.length, TAU = 2 * Math.PI, DMAX = 1000;
  // the crest numbers that can fall in this band (the wander moves a crest by up to a third of a turn)
  const nA = Math.floor((36 * Math.log(dLo + 20) - 2.3 - Math.PI / 2) / TAU), nB = Math.ceil((36 * Math.log(Math.min(dHi, DMAX) + 20) + 2.3 - Math.PI / 2) / TAU);
  // splats along a crest: a step that grows with distance (even on screen), coarser on a small budget
  const kS = 0.011 * Math.sqrt(1 / Math.max(0.25, out.density)) * (kN || 1);
  for (let n = nA; n <= nB; n++) {
    const dN = Math.exp((Math.PI / 2 + TAU * n) / 36) - 20, st = Math.max(0.8, kS * Math.max(dN, 20));
    for (let x = st * h2(n, 5); x < L; x += st) {
      const wx = ctx.x0 + x;
      // (the wander taken at the crest's own distance, as waterColor takes it)
      const d = Math.exp((Math.PI / 2 + TAU * n - 2.2 * noise1(wx / (40 + 0.25 * dN), W.ws + 45)) / 36) - 20;
      if (d < dLo || d >= dHi || d > DMAX) continue;
      if (d < xv(X, 'shore', wx) + lerp(40, 150, xv(X, 'dune', wx))) continue;   // inside the breakers
      // broken along its length, as the colour field breaks it
      const brk = noise1(wx / (14 + 0.08 * d), W.ws + 46 + n);
      if (brk < 0.46) continue;
      // (dimming into the offshore blue from 0.3 km and gone by 1 km: further out they piled into
      // a pale band along the horizon, as a crest a metre deep there covers sea twenty times that)
      const k = smooth(0.46, 0.7, brk), sw = noise1(wx / (90 + 0.6 * d), W.ws + 47 + n);
      const c = mix3(mul3(mix3(C.crest, C.foamDim, 0.2 * k * sw), 0.62 + 0.22 * k + 0.12 * sw), mix3(C.deep, C.crest, 0.3), smooth(300, DMAX, d));
      const g = (n + Math.floor(wx / 400)) & 7;
      out(x, SEA + 0.05 + 0.0012 * d, -d, st * (0.6 + 0.5 * k), 0.06 + 0.0011 * d * (0.6 + 0.4 * k), 0.12 + 0.0025 * d, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, chorus(g));
      if (out.due()) yield;
    }
  }
}
// Sun glitter: small bright flecks on the water far out (lights, KIND.LIGHT: they twinkle with the
// treble and pulse with the hats), by day only, since lights ignore the night's tint. A glitter
// path that followed the sun would need the flecks to move with the window, and splats stand in
// the world: a path drawn under the sun's place would slide past with the sea. So the flecks lie
// where the sun breaks through the broken cloud onto the sea (the silver patches of waterColor,
// themselves fixed in the world), thickest there and toward the horizon, a sparse scatter between;
// warm at the two ends of the day. n is the most flecks a chunk draws at the default budget.
function* glitter(ctx, out, W, dLo, dHi, n) {
  const h = hourOf(ctx);
  if (lightsOn(ctx)) return;
  const low = 1 - smooth(7.5, 9.5, h) * smooth(18.5, 16.5, h);   // morning and evening: warmer, fewer
  const col = mix3([1, 0.98, 0.9], [1, 0.84, 0.55], low);
  const rng = ctx.rng, L = ctx.length, N = Math.round(n * out.density * (1 - 0.5 * low));
  for (let i = 0; i < N; i++) {
    const x = rng() * L, d = dLo + (dHi - dLo) * Math.pow(rng(), 0.7), u = rng(), sz = 0.7 + 0.6 * rng();
    const wx = ctx.x0 + x, ck = cloudK(W, wx, d);
    if (u > 0.12 + 0.88 * smooth(0.62, 0.85, ck)) continue;
    if (xv0(W, wx).shore > d - 20) continue;
    const s = 0.0016 * d * sz;
    out(x, SEA + 0.1 + 0.0005 * d, -d, s * 2.2, s * 0.3, s * 0.8, col[0], col[1], col[2], 0.85, 0, 0, 0, 1, KIND.LIGHT);
    if (out.due()) yield;
  }
}
const xv0 = (W, wx) => xAt(W, wx);
// Breaker lines run along the shore at set distances out from the waterline (wider apart on a
// strand, close in on a rocky shore). Each is a broken line of white crest standing proud of the
// water, the green face of the wave under it toward the window, and the foam it leaves spread
// shoreward. The crests and the foam answer the kick in turns: the lines take the pairs of groups
// 0/2 and 1/3 alternately, and along a line the group changes every 30-60 m, so on every beat
// some stretches of some lines swell and light up and their neighbours do not.
const BREAK = [[6, 0.55], [20, 0.9], [44, 1.0], [80, 0.85], [130, 0.6]];
function* breakers(ctx, out, W, X, dLo, dHi) {
  const L = ctx.length;
  for (let li = 0; li < BREAK.length; li++) {
    const [off0, amp] = BREAK[li];
    let x = 0;
    while (x < L) {
      const wx = ctx.x0 + x;
      const sh = xv(X, 'shore', wx), dune = xv(X, 'dune', wx), rock = xv(X, 'rock', wx), cliff = xv(X, 'cliff', wx);
      // a strand has the full set far out; a rocky or cliffed shore only the inner lines, close in
      const reach = lerp(0.35, 1, dune);
      const off = off0 * reach * (0.85 + 0.3 * noise1(wx / 210, W.ws + 70 + li));
      const dd = sh + off + 3 * (noise1(wx / 50, W.ws + 71 + li) - 0.5);
      const st = Math.max(0.6, detail(out, dd, 1.5) * 1.2);
      const live = li < 2 || dune > 0.4 || (li < 3 && rock + cliff > 0.6);
      if (live && dd >= dLo && dd < dHi) {
        // where the line is breaking: long stretches of white, gaps between
        const brk = noise1(wx / (32 + 0.05 * dd), W.ws + 72 + li * 7);
        const thr = 0.42 - 0.12 * amp;
        if (brk > thr) {
          const k = smooth(thr, thr + 0.25, brk), h = (0.3 + 0.7 * k) * amp * lerp(0.7, 1.1, dune);
          const seg = Math.floor(wx / (30 + 30 * h2(li, Math.floor(wx / 60))));
          const g = ((li & 1) + 2 * (seg & 1)) & 3;
          const mv = grove(g);
          const ix = Math.floor(wx / st), j1 = h2(ix, li * 13 + 1), j2 = h2(ix, li * 13 + 2), j3 = h2(ix, li * 13 + 3);
          const cc = mul3(C.foam, 0.88 + 0.12 * j1);
          // the crest, standing proud (a flat strip parallel to the line would be under a pixel):
          // a white roll, and lumps of broken water tumbling on it, each its own size
          out(x, SEA + h * 0.6, -dd, st * 0.75, h * 0.42, Math.max(0.35, st * 0.35), cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, KIND.OTHER, mv);
          if (j2 < 0.6) { const lh = h * (0.25 + 0.5 * j3); out(x + (j1 - 0.5) * st, SEA + h * 0.85 + lh * 0.5, -(dd + 0.3), st * (0.35 + 0.4 * j2), lh * 0.6, 0.4, cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, KIND.OTHER, mv); }
          // the wave's face under it, toward the window: dark green, a little proud
          const fc = mix3(C.waveFace, C.aqua, 0.4 * dune);
          out(x, SEA + h * 0.22, -(dd - 0.7 - h * 0.5), st * 0.75, h * 0.28, 0.25, fc[0], fc[1], fc[2], 1, 0, 0, 0, 1, KIND.GROUND);
          // the foam it leaves, spread shoreward as lace: a few thin streaks at their own distances
          const fw = (3 + 10 * k) * amp * reach;
          for (let m = 0; m < 3; m++) {
            const hm = h2(ix + m * 7, li * 13 + 4 + m);
            if (hm > 0.35 + 0.4 * k) continue;
            const fd = dd - 1.2 - fw * (0.2 + 0.8 * h2(ix, li * 13 + 7 + m));
            const kc = 0.82 + 0.18 * hm;
            out(x, SEA + 0.05, -fd, st * (0.5 + 0.5 * hm), 0.04, 0.25 + 0.5 * fw * 0.12, C.foamDim[0] * kc, C.foamDim[1] * kc, C.foamDim[2] * kc, 0.9, 0, 0, 0, 1, KIND.OTHER, mv);
          }
          // spray blown back off the big crests
          if (k > 0.6 && li > 0 && h2(Math.floor(wx / 9), li) < 0.12) out(x, SEA + h + 0.7, -(dd + 0.5), 1.4 + dd * 0.004, 0.8, 1, 0.8, 0.8, 0.8, 0.32, 0, 0, 0, 1, KIND.OTHER, V);
        } else if (dune > 0.4 && brk > thr - 0.15) {
          // between breaking stretches: the swell humping up to break, a pale line
          const c2 = mix3(C.aqua, C.crest, 0.6);
          out(x, SEA + 0.12, -dd, st * 0.75, 0.12, 0.5, c2[0], c2[1], c2[2], 1, 0, 0, 0, 1, KIND.GROUND);
        }
      }
      x += st;
      if (out.due()) yield;
    }
  }
}
// The waterline itself: the last of each wave running up the sand (pale, thin, proud), or the
// white wash at the foot of rock and cliff. Grouped in stretches as the breakers are.
function* shoreLine(ctx, out, W, X, dLo, dHi) {
  const L = ctx.length;
  let x = 0;
  while (x < L) {
    const wx = ctx.x0 + x, sd = xv(X, 'shore', wx);
    const st = Math.max(0.35, detail(out, sd, 1.3));
    if (sd >= dLo && sd < dHi) {
      const k = noise1(wx / 6, W.ws + 84), hard = clamp(xv(X, 'rock', wx) + xv(X, 'cliff', wx) - xv(X, 'harb', wx), 0, 1);
      const g = 2 * (Math.floor(wx / 37) & 1) + (Math.floor(wx / 150) & 1);
      const mv = grove(g);
      out(x, SEA + 0.08 + (0.1 + 0.4 * hard) * k, -(sd + 0.5), st * 0.8, 0.07 + (0.08 + 0.3 * hard) * k, 0.5, 0.8, 0.8, 0.78, 1, 0, 0, 0, 1, KIND.OTHER, mv);
      if (k > 0.5) out(x, SEA + 0.1, -(sd + 2 + 5 * k), st * 0.8, 0.06, 1.2 + 1.5 * k, 0.7, 0.78, 0.76, 0.85, 0, 0, 0, 1, KIND.OTHER, mv);
      if (hard > 0.5 && k > 0.75 && h2(Math.floor(wx / 5), 3) < 0.2) out(x, SEA + 1.4, -(sd + 1), 1.2, 1.0, 0.8, 0.8, 0.8, 0.8, 0.3, 0, 0, 0, 1, KIND.OTHER, V);
    }
    x += st;
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Crags: the sea's rock as PROPS (a heightfield has no faces, and these are nearly all face)
// ---------------------------------------------------------------------------------------------
// One prop draws a sea stack, a skerry, a headland running out from the shore, or an island, near
// or on the horizon: a column of rock on an irregular outline in plan, a cliff all round from the
// sea bed to its top, narrowing upward, and (where it can be seen from the window) a domed top.
//   P = { x (chunk-local), d, a (half-length along the line), b (half-depth across it), H (cliff top
//         above the sea), dome (metres the top rises at its middle), taper (0..0.5), tilt (0..1: the
//         top falls toward the seaward end, a headland), lump (0..1, outline), rock (colour),
//         birds (0..1: ledges white with birds), grass (0..1: a cap of turf), surf (0..1), salt,
//         g (beat group pair base, 0 or 1), aerial (0..1, bake blue haze in), top (colour of the top) }
// How it is drawn, so it is a crisp solid at any distance and budget: the outline is walked round
// the side the window can see (every face a passing train can see over its pass, from 0.9 d to
// either side), in columns as wide as the splats at that column's distance; each column is tiled
// from the sea bed to the top with flat splats lying in the face (thin along its normal, which
// leans back with the taper), 0.68 of a cell across so neighbours overlap. Colour comes from
// features laid out in the rock's own metres: strata, gullies, the black wet foot, guano under
// the ledges, the turf cap. Everything is a pure function of P and the band (no rng draws), so a
// crag split by a chunk border is drawn identically by both chunks and the halves meet.
// nMax caps the splats: past it the whole crag is drawn coarser, never with fewer columns.
function cragShape(P) {
  if (P._s) return P._s;
  const ph1 = (P.salt % 628) / 100, ph2 = ((P.salt * 7) % 628) / 100;
  const lump = P.lump != null ? P.lump : 0.5;
  const rho = (th) => 1 + lump * (0.1 * Math.cos(2 * th + ph1) + 0.07 * Math.cos(3 * th + ph2) + 0.22 * (noise1(th * 2.6 + 10, P.salt) - 0.5) + 0.08 * (noise1(th * 9 + 3, P.salt + 1) - 0.5));
  const topAt = (th) => P.H * (1 - (P.tilt || 0) * 0.75 * (1 - Math.sin(th)) / 2) * (1 + 0.14 * (noise1(th * 5 + 7, P.salt + 2) - 0.5));
  P._s = { rho, topAt };
  return P._s;
}
// The coarsest a crag must be drawn to stay within nMax splats in this band: a floor under the
// splat size (so the near parts coarsen first and the far parts keep their detail), found by
// halving on an estimate from 64 points round the outline. Depends only on P and the band, so every
// chunk that draws a piece of the crag finds the same floor.
function cragFloor(P, base, dLo, dHi, nMax) {
  const { rho, topAt } = cragShape(P);
  const K = 64, len = [], span = [], dd = [];
  let topA = 0;
  for (let k = 0; k < K; k++) {
    const th = -Math.PI / 2 + (k + 0.5) / K * Math.PI * 2;
    const r = rho(th), ct = Math.cos(th), sn = Math.sin(th);
    const tx = -P.a * r * sn, tz = P.b * r * ct;
    const tl = Math.hypot(tx, tz) || 1, nx = tz / tl, nz = -tx / tl;
    const d = P.d - P.b * r * sn;
    if (d < dLo || d > dHi) continue;
    if (P.drawTop) topA += P.a * P.b * r * r * Math.PI / K;
    if (nz < -0.9 * Math.abs(nx) - 0.05) continue;
    len.push(tl * Math.PI * 2 / K); span.push(topAt(th) + 1.5); dd.push(Math.max(5, d));
  }
  const sTop = base(Math.max(dLo, P.d));
  const cost = (sF) => {
    let n = 0;
    for (let i = 0; i < len.length; i++) { const s = 1.3 * Math.max(base(dd[i]), sF); n += len[i] * span[i] / (s * s); }
    const st = 1.3 * Math.max(sTop, sF);
    return n + topA / (st * st);
  };
  if (cost(0) <= nMax) return 0;
  let lo = 0, hi = Math.max(P.a, P.b, P.H);
  for (let it = 0; it < 16; it++) { const m = (lo + hi) / 2; if (cost(m) > nMax) lo = m; else hi = m; }
  return hi;
}
const CRAG_Y0 = SEA - 1.5;
function* crag(ctx, out, P, nMax, kind = KIND.ROCK) {
  const { rho, topAt } = cragShape(P);
  const L = ctx.length, dLo = ctx.zNear - 0.06 * ctx.zFar, dHi = ctx.zFar * 1.04;
  // the top is seen only when it lies below the eye or swells into a dome
  P.drawTop = (P.dome || 0) > 0.04 * P.H || SEA + P.H * (1 - 0.7 * (P.tilt || 0)) < CAMY + 1.5;
  const base = (d) => Math.max(detail(out, d, 1.0), 0.0009 * d);
  const sF = cragFloor(P, base, dLo, dHi, nMax);
  const sOf = (d) => Math.max(base(d), sF);
  const rock = P.rock || C.gneiss, birds = P.birds || 0, grass = P.grass != null ? P.grass : 0.6;
  const aer = P.aerial || 0, AER = [0.42, 0.5, 0.6];
  const taper = P.taper || 0;
  const strH = 1.6 + P.H * 0.05;                         // strata spacing, metres
  const ledgeH = 3 + P.H * 0.06;
  const salt = P.salt;
  const topC = P.top || C.turf;
  const gA = P.g || 0;
  // (no dark core inside: splats are drawn in order of their centres, so a core as big as the crag
  // comes in front of the faces on its far flank; the columns overlap, which is what closes it)
  // walk the outline: theta from the back (-pi/2) round through the front (pi/2, toward the window)
  let th = -Math.PI / 2, col = 0;
  const TH1 = Math.PI * 1.5;
  while (th < TH1) {
    const r = rho(th), ct = Math.cos(th), sn = Math.sin(th);
    const px = P.x + P.a * r * ct, pd = P.d - P.b * r * sn;
    const tx = -P.a * r * sn, tz = P.b * r * ct;                  // the outline's tangent (splat space)
    const tl = Math.hypot(tx, tz) || 1;
    const s = sOf(Math.max(5, pd));
    const step = 1.3 * s;
    const dth = Math.min(0.3, step / tl);
    const nx = tz / tl, nz = -tx / tl;                            // outward normal
    col++;
    const seen = nz > -0.9 * Math.abs(nx) - 0.05;
    const margin = P.a * taper + step * 2;
    if (!seen || px < -margin || px > L + margin || pd < dLo - P.b * 0.2 || pd > dHi + P.b * 0.2) { th += dth; continue; }
    const yTop = SEA + topAt(th), span = yTop - CRAG_Y0;
    const rows = Math.max(1, Math.ceil(span / step)), rh = span / rows;
    // the face leans back by the taper: its normal tilts up
    const lean = taper * Math.min(P.a, P.b) * r / Math.max(1, span);
    const q = quatBasis(tx / tl, 0, tz / tl, -nx * lean, 1, -nz * lean);
    const u = th * (P.a + P.b) * 0.5;                              // metres round the outline
    const gully = noise1(u / (6 + P.H * 0.3), salt + 5);
    const capH = grass * (1.2 + 2.6 * noise1(u / 9, salt + 6)) * (0.5 + 0.5 * smooth(5, 25, P.H));
    const tone0 = faceTone(rock, nx, nz);
    for (let j = 0; j < rows; j++) {
      const v = (j + 0.5 + (h2(col, j) - 0.5) * 0.3) / rows;
      const y = CRAG_Y0 + v * span;
      const k = 1 - taper * v * v * 0.8 - 0.04 * smooth(SEA + 2.5, SEA + 0.5, y);   // narrowing up; the sea's notch at the foot
      const qx = P.x + P.a * r * k * ct, qd = P.d - P.b * r * k * sn;
      if (qx < -step || qx > L + step) continue;
      // colour: strata, gullies, the wet foot, guano under the ledges, the turf cap
      const hy = y - SEA;
      const strat = noise1((hy + 0.25 * u * 0.2) / strH, salt + 7);
      let c = mul3(tone0, 0.78 + 0.4 * strat);
      c = mul3(c, 1 - 0.3 * smooth(0.62, 0.8, gully));
      if (hy < 1.2 + 0.9 * noise1(u / 4, salt + 8)) c = mix3(c, C.wetRock, 0.85);
      else if (birds > 0) {
        const lf = (hy / ledgeH) - Math.floor(hy / ledgeH);
        const run = noise1(u / 5 + Math.floor(hy / ledgeH) * 3.1, salt + 9);
        if (lf > 0.82 && run > 0.55 - 0.25 * birds) c = mix3(c, C.guano, 0.85);
        else if (lf > 0.45 && run > 0.75 - 0.2 * birds && noise1(u * 1.3, salt + 10) > 0.6) c = mix3(c, C.guano, 0.5);
      }
      if (yTop - y < capH) c = mix3(c, faceTone(C.turf, nx, nz), 0.9);
      else if (hy > 4 && noise2(u / 3, hy / 2.5, salt + 11) > 0.78) c = mix3(c, C.lichen, 0.3);
      if (aer > 0) c = mix3(c, AER, aer);
      out(qx, y, -qd, step * 0.7, rh * 0.68, s * 0.12, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    // foam at the foot, standing a little proud: the swell breaking on the rock
    if ((P.surf || 0) > 0 && pd < dHi) {
      const f = noise1(u / 7, salt + 12);
      if (f > 0.5 - 0.3 * P.surf) {
        const mv = grove(gA + 2 * (Math.floor(u / 40) & 1));
        const hh = 0.3 + 0.9 * P.surf * f;
        out(px + nx * 0.6, SEA + hh * 0.5, -(pd - nz * 0.6), step * 0.75, hh * 0.5, 0.6, C.foam[0], C.foam[1], C.foam[2], 1, 0, 0, 0, 1, KIND.OTHER, mv);
        out(px + nx * 3, SEA + 0.06, -(pd - nz * 3), step * 0.8, 0.05, 2.5, C.foamDim[0], C.foamDim[1], C.foamDim[2], 0.7, 0, 0, 0, 1, KIND.OTHER, mv);
        if (f > 0.85 && h2(col, 7) < 0.35) out(px + nx, SEA + hh + 1.2, -(pd - nz), 1.5 + 0.004 * pd, 1.4, 1, 0.8, 0.8, 0.8, 0.3, 0, 0, 0, 1, KIND.OTHER, V);
      }
    }
    th += dth;
    if (out.due()) yield;
  }
  // the top: rings in from the rim to the middle, rising to the dome
  if (P.drawTop) {
    const s0 = sOf(P.d), R = Math.max(P.a, P.b);
    const rings = Math.max(1, Math.round(R * (1 - taper * 0.8) / (1.3 * s0)));
    for (let ri = 0; ri < rings; ri++) {
      const f = 1 - (ri + 0.5) / rings;                           // 1 at the rim
      let th2 = -Math.PI / 2, cI = 0;
      while (th2 < TH1) {
        const r = rho(th2) * (1 - taper * 0.8) * f, ct = Math.cos(th2), sn = Math.sin(th2);
        const px = P.x + P.a * r * ct, pd = P.d - P.b * r * sn;
        const tl = Math.max(0.5, Math.hypot(P.a * r * sn, P.b * r * ct));
        const s = sOf(Math.max(5, pd)), step = 1.3 * s;
        const dth = Math.min(0.5, step / tl);
        cI++;
        if (px > -step && px < L + step && pd > dLo && pd < dHi) {
          const rim = topAt(th2);
          // the hill on top: not a dome but summits and cols (noise in the crag's own plan, so
          // every chunk agrees), rising from the cliff top
          const ux = ct * r, uz = sn * r;
          const hill = (1 - f * f) * (0.35 + 1.1 * noise2(ux * 2.4 + 5, uz * 2.4 + 5, salt + 15)) * (0.75 + 0.5 * noise2(ux * 6 + 1, uz * 6 + 1, salt + 16));
          const hy = rim + (P.dome || 0) * hill * (1 - (P.tilt || 0) * 0.5 * (1 - sn) / 2);
          // the slope, for its shading and so the splats lie in it
          const sl = 2 * (P.dome || 0) * f / Math.max(1, R);
          const nn = norm3(ct * sl * (R / P.a), 1, sn * sl * (R / P.b));
          let c = mix3(topC, C.heather, 0.5 * smooth(0.5, 0.75, noise2(ux * 5, uz * 5, salt + 13)));
          if (P.top2 && noise2(ux * 3 + 9, uz * 3, salt + 14) > 0.6) c = mix3(c, P.top2, 0.6);
          // bare rock on the high ground
          if (P.dome > 30) c = mix3(c, mul3(rock, 0.9), smooth(0.6, 0.85, hill) * 0.6);
          c = shade(c, nn[0], nn[1], nn[2], 0.7, 0.4);
          if (aer > 0) c = mix3(c, AER, aer);
          const qq = quatUpTo(nn[0], nn[1], nn[2]);
          out(px, SEA + hy - 0.1, -pd, step * 0.75, s * 0.15, step * 0.75, c[0], c[1], c[2], 1, qq[0], qq[1], qq[2], qq[3], kind);
        }
        th2 += dth;
        if (out.due()) yield;
      }
    }
  }
}

// --- where the crags stand ---------------------------------------------------------------------
// Headlands: in cliffed and rocky stretches one runs out from the shore every few hundred metres,
// its flanks seen as the train passes, a stack or two off its tip. A wider island stands off now
// and then. All from world cells, so every band and chunk agrees.
const HCELL = 520;
function headland(W, i) {
  return cache(W, 'hd', i, () => {
    const r = makeRng(hashInts(W.ws, 601, i));
    const wx = (i + 0.2 + 0.6 * r()) * HCELL;
    const x = xinfo(W, wx);
    const want = x.cliff * 0.95 + x.rock * 0.45 + x.croft * 0.25 + x.dune * 0.12;
    if (r() > want) return null;
    const b = 60 + 180 * Math.pow(r(), 1.3), a = 22 + 30 * r() + b * 0.1;
    const H = (x.cliff > 0.5 ? 14 + 30 * r() : 6 + 12 * r());
    const P = { wx, d: Math.max(x.shore - 6, 55) + b * 0.92, a, b, H, dome: H * (0.15 + 0.3 * r()), taper: 0.1 + 0.15 * r(), tilt: 0.45 + 0.4 * r(), lump: 0.45 + 0.3 * r(),
      rock: ROCKS[Math.floor(r() * ROCKS.length)], birds: x.cliff > 0.5 ? 0.3 + 0.6 * r() : 0.1 * r(), grass: 0.7 + 0.3 * r(), surf: 0.8 + 0.2 * r(), salt: (hashInts(W.ws, 602, i) % 9000) + 1, g: (i & 1), top: C.turf };
    // stacks off its tip
    P.stacks = [];
    const ns = x.cliff > 0.5 ? Math.floor(r() * 3.2) : r() < 0.3 ? 1 : 0;
    for (let k = 0; k < ns; k++) {
      const sd = P.d + b * (0.9 + 0.5 * r()) + 30 * k, R = 6 + 12 * r();
      P.stacks.push({ wx: wx + (r() - 0.5) * a * 2.4, d: sd, a: R * (0.8 + 0.5 * r()), b: R, H: H * (0.6 + 0.7 * r()) + 6, dome: 0, taper: 0.15 + 0.2 * r(), tilt: 0, lump: 0.6 + 0.3 * r(),
        rock: P.rock, birds: 0.5 + 0.5 * r(), grass: 0.6 * r() + 0.3, surf: 1, salt: (hashInts(W.ws, 603, i, k) % 9000) + 1, g: (i + k + 1) & 1 });
    }
    return P;
  });
}
const ROCKS = [[0.46, 0.45, 0.43], [0.5, 0.42, 0.36], [0.4, 0.38, 0.37], [0.52, 0.48, 0.44], [0.34, 0.32, 0.31]];
// Free stacks and skerries out in the water: stacks off cliffs, skerries (low reefs of rock, seals
// on them) off the rocky shore and the crofts.
const KCELL = 140;
function skerry(W, i) {
  return cache(W, 'sk', i, () => {
    const r = makeRng(hashInts(W.ws, 611, i));
    const wx = (i + r()) * KCELL;
    const x = xinfo(W, wx);
    const u = r();
    const stackP = x.cliff * 0.28 + x.rock * 0.05, skP = x.rock * 0.55 + x.croft * 0.25 + x.cliff * 0.15 + x.harb * 0.2 + x.dune * 0.04;
    if (u < stackP) {
      const d = x.shore + 40 + 900 * Math.pow(r(), 1.5), R = 5 + 14 * r();
      return { wx, d, a: R * (0.8 + 0.5 * r()), b: R, H: 14 + 40 * r(), dome: 0, taper: 0.1 + 0.25 * r(), tilt: 0, lump: 0.6 + 0.3 * r(), rock: ROCKS[Math.floor(r() * ROCKS.length)],
        birds: 0.4 + 0.6 * r(), grass: 0.2 + 0.7 * r(), surf: 1, salt: (hashInts(W.ws, 612, i) % 9000) + 1, g: i & 1, stack: true };
    }
    if (u < stackP + skP) {
      const d = x.shore + 15 + 600 * Math.pow(r(), 1.7), R = 5 + 22 * r();
      return { wx, d, a: R * (1 + 0.8 * r()), b: R * (0.5 + 0.3 * r()), H: 0.8 + 3 * r(), dome: 0.5 + 1.2 * r(), taper: 0.4, tilt: 0, lump: 0.8, rock: ROCKS[Math.floor(r() * 3)],
        birds: r() < 0.3 ? 0.4 : 0, grass: 0, surf: 0.6 + 0.4 * r(), salt: (hashInts(W.ws, 613, i) % 9000) + 1, g: i & 1, top: C.gneissDark, top2: C.wetRock, seals: r() < 0.45, skerry: true };
    }
    return null;
  });
}
// Islands across the water at every depth: near ones a few hundred metres off, and far ones low
// and blue on the horizon (a green or brown hill over a band of cliff).
const ICELL = 2600;
function island(W, i, far) {
  return cache(W, far ? 'if' : 'in', i, () => {
    const r = makeRng(hashInts(W.ws, far ? 621 : 622, i));
    if (r() > (far ? 0.78 : 0.42)) return null;
    const cell = far ? 9000 : ICELL;
    const wx = (i + 0.15 + 0.7 * r()) * cell;
    const d = far ? 4200 + 8500 * r() : 450 + 2100 * Math.pow(r(), 1.2);
    const a = far ? 500 + 2600 * r() : 60 + 300 * r(), b = a * (0.35 + 0.35 * r());
    const H = far ? 15 + 50 * r() : 6 + 22 * r();
    return { wx, d, a, b, H, dome: far ? Math.min(a * 0.2, 40 + 380 * Math.pow(r(), 1.5)) : Math.min(a * 0.3, H * (0.4 + 1.6 * r())), taper: 0.12, tilt: 0, lump: 0.7, rock: ROCKS[Math.floor(r() * ROCKS.length)],
      birds: far ? 0 : 0.2 * r(), grass: 0.8, surf: far ? 0.3 : 0.8, salt: (hashInts(W.ws, 623, i, far ? 1 : 0) % 9000) + 1, g: i & 1, aerial: far ? 0.25 + 0.000025 * d : 0, top: r() < 0.5 ? C.turf : C.grassDull, top2: C.heather };
  });
}
function placeCrag(ctx, P) { return { ...P, x: P.wx - ctx.x0 }; }

function* crags(ctx, out, W, dLo, dHi, kN) {
  const L = ctx.length, nK = kN * out.density;
  const inBand = (P) => P.d + P.b * 1.2 > dLo && P.d - P.b * 1.2 < dHi;
  const near = (P, m) => P.wx + P.a * 1.3 > ctx.x0 - m && P.wx - P.a * 1.3 < ctx.x0 + L + m;
  for (const { i } of cellsAround(ctx, HCELL, 500)) {
    const P = headland(W, i);
    if (!P) continue;
    if (near(P, 0) && inBand(P)) yield* crag(ctx, out, placeCrag(ctx, P), nK * 6);
    for (const S2 of P.stacks) if (near(S2, 0) && inBand(S2)) yield* crag(ctx, out, placeCrag(ctx, S2), nK * 0.9);
  }
  for (const { i } of cellsAround(ctx, KCELL, 60)) {
    const P = skerry(W, i);
    if (!P || !near(P, 0) || !inBand(P)) continue;
    yield* crag(ctx, out, placeCrag(ctx, P), nK * (P.stack ? 0.9 : 0.35));
  }
  for (const { i } of cellsAround(ctx, ICELL, 600)) {
    const P = island(W, i, false);
    if (!P || !near(P, 0) || !inBand(P)) continue;
    yield* crag(ctx, out, placeCrag(ctx, P), nK * 1.6);
  }
}
function* farIslands(ctx, out, W, nK) {
  for (const { i } of cellsAround(ctx, 9000, 4000)) {
    const P = island(W, i, true);
    if (!P) continue;
    if (P.wx + P.a * 1.3 < ctx.x0 || P.wx - P.a * 1.3 > ctx.x0 + ctx.length) continue;
    yield* crag(ctx, out, placeCrag(ctx, P), nK * out.density);
  }
}

// ---------------------------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------------------------
// A croft house or a harbour cottage: white harled walls (or bare stone), a slate or a roped thatch
// roof, a chimney on each gable with peat smoke from one or both, a door and four-pane windows.
// Both roof pitches are drawn (the line runs above the village and looks down on the roofs), and
// the back wall whenever the house is turned from the line. Lit windows at night are lights.
//   o = { w, dep, h, roofH, yaw, wall, roof, thatch, doorK, night, smoke (0..2), storeys, sign, rng, ruin, seed }
const WALLS = [C.harl, C.harl, [0.78, 0.76, 0.68], [0.74, 0.74, 0.72], C.stone, [0.66, 0.7, 0.72]];
const ROOFS = [C.slateRoof, C.slateRoof, [0.3, 0.3, 0.32], [0.45, 0.2, 0.15], [0.22, 0.32, 0.26]];
const DOORS = [[0.62, 0.12, 0.1], [0.12, 0.25, 0.5], [0.15, 0.4, 0.25], [0.75, 0.6, 0.12], [0.2, 0.2, 0.22]];
// A village chunk holds twenty houses or more. Drawn at the band's full detail they overran its
// allowance (out.limit), and whatever was drawn last was dropped: the roofs, so a row of white
// boxes stood roofless along the quay (15 of 45 houses in one harbour at 600k, 25 at 300k). Now
// o.nMax caps a house's splats (the splat size grows to fit, the same in every chunk, so the two
// halves of a house on a chunk border still meet) and the roof is drawn first, so a house that
// still runs out loses its back wall, which the window cannot see, before its roof.
function cottageArea(o) {
  const hh = o.h + 0.3, sl = Math.hypot(o.roofH, o.dep / 2) + 0.5;
  return 2 * o.w * hh + 2 * o.dep * (hh + o.roofH / 2) + 2 * (o.w + 0.7) * sl;
}
function* cottage(ctx, out, x, d, o) {
  if (o.ruin) { yield* ruin(ctx, out, x, d, o); return; }
  const r = o.rng;
  const w = o.w, dep = o.dep, h = o.h, rh = o.roofH, yaw = o.yaw || 0;
  let s = Math.max(0.14, detail(out, d, 1.0));
  if (o.nMax) s = Math.max(s, Math.sqrt(cottageArea(o) / (1.96 * o.nMax)));
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const ex = [cy, 0, -sy], fz = [sy, 0, cy];                     // along the front; out of the front (splat space)
  // base: the lowest ground under the corners, a little below (walls reach down a sloping site)
  let base = Infinity;
  for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const px = x + ex[0] * a * w + fz[0] * b * dep, pz = -d + ex[2] * a * w + fz[2] * b * dep;
    base = Math.min(base, ctx.terrain.height(ctx.x0 + px, -pz));
  }
  base -= 0.3;
  // (a house standing on a crag, not on the terrain, is given its floor: the keepers' cottages)
  if (o.base != null) base = o.base;
  const P = (lx, ly, lz) => [x + ex[0] * lx + fz[0] * lz, base + ly, -d + ex[2] * lx + fz[2] * lz];
  const wall = o.wall, roof = o.roof, K = KIND.BUILDING;
  const win = [0.1, 0.11, 0.13], frame = [0.78, 0.78, 0.76];
  const glow = lit(WARM);
  const hh = h + 0.3, nWin = o.storeys === 2 ? 2 : 1;
  const winLit = (k) => o.night && ((hashInts(o.seed, k) & 3) !== 0);
  // the front: a door in the middle (or off-centre), a window either side (and above, two storeys)
  const doorA = 0.5 + (o.storeys === 2 ? 0 : (r() - 0.5) * 0.1);
  const front = (a, b, nx, nz, back) => {
    const yy = b * hh;
    const c = faceTone(wall, nx, nz);
    void a; void back; void yy;
    return mul3(c, 0.95 + 0.1 * b - (b > 0.92 ? 0.15 : 0) - (b < 0.07 ? 0.12 : 0));
  };
  // Doors and windows, drawn over the wall. (They were cells of the wall's own jittered grid, three
  // or four ragged dark splats each: blotches. Now each pane is a small flat rectangle standing
  // just proud of the wall, with a white frame, a glazing bar and a sill of thin struts round it,
  // and the door a painted leaf under a lintel with a step: edges the eye can find.)
  const yq = quatYaw(yaw), fr = Math.max(0.045, 0.0009 * d);
  const flat = (lx, ly, lz, hw, hy, c, isLight) => { const p = P(lx, ly, lz); out(p[0], p[1], p[2], hw, hy, 0.03, c[0], c[1], c[2], 1, yq[0], yq[1], yq[2], yq[3], isLight ? KIND.LIGHT : K); };
  const bar = (ax, ay, bx, by, lz, c, rr = fr) => { const p = P(ax, ay, lz), q = P(bx, by, lz); strutM(out, p[0], p[1], p[2], q[0], q[1], q[2], rr, c, 2, K); };
  const openings = (sg, back) => {
    const lz = sg * (dep / 2 + 0.07), hw = Math.min(0.55, 0.058 * w), wh = 1.2;
    const tone = faceTone([1, 1, 1], sg * fz[0], sg * fz[2])[0] / 0.86;
    for (let k = 0; k < nWin; k++) for (const wa of (back ? [0.3, 0.7] : [0.22, 0.78])) {
      const lx = (wa - 0.5) * w * (back ? -1 : 1), y0 = 0.95 + k * 2.7;
      const on = winLit(k * 4 + (wa > 0.5 ? 1 : 0) + (back ? 2 : 0));
      const pc = on ? WARM : mul3(win, tone);
      for (const ux of [-0.5, 0.5]) for (const uy of [0.25, 0.75]) flat(lx + ux * hw, y0 + uy * wh, lz, hw * 0.42, wh * 0.21, uy > 0.5 && !on ? mix3(pc, [0.3, 0.36, 0.44], 0.35) : pc, on);
      const fc = mul3(frame, tone), z2 = lz + sg * 0.03;
      bar(lx - hw, y0, lx - hw, y0 + wh, z2, fc); bar(lx + hw, y0, lx + hw, y0 + wh, z2, fc);
      bar(lx - hw, y0 + wh, lx + hw, y0 + wh, z2, fc); bar(lx - hw, y0 + wh * 0.5, lx + hw, y0 + wh * 0.5, z2, fc, fr * 0.7);
      bar(lx - hw - 0.12, y0 - 0.04, lx + hw + 0.12, y0 - 0.04, z2 + sg * 0.04, mul3([0.62, 0.61, 0.58], tone), fr * 1.5);
    }
    if (back) return;
    const dx = (doorA - 0.5) * w, dw = 0.5, dh = 2.05, on = o.night && winLit(99), dc = on ? WARM : mul3(DOORS[o.doorK], tone * 1.05);
    for (const uy of [0.2, 0.5, 0.8]) flat(dx, 0.3 + uy * dh, lz, dw * 0.8, dh * 0.15, uy > 0.7 && !on ? mul3(dc, 0.85) : dc, on);
    const fc = mul3(frame, tone);
    bar(dx - dw, 0.3, dx - dw, 0.3 + dh, lz + 0.03, fc); bar(dx + dw, 0.3, dx + dw, 0.3 + dh, lz + 0.03, fc);
    bar(dx - dw - 0.1, 0.36 + dh, dx + dw + 0.1, 0.36 + dh, lz + 0.03, fc, fr * 1.6);
    bar(dx - dw - 0.2, 0.3, dx + dw + 0.2, 0.3, lz + 0.2, mul3([0.5, 0.49, 0.46], tone), fr * 2);
  };
  // the roof first: both pitches; thatch is thicker, rounded at the eaves and held by ropes and
  // stones. A slate roof has a darker ridge and a pale line of mortar along the verges, so its
  // outline holds against the grey sea behind it as well as against the white walls under it.
  const pitch = Math.atan2(rh, dep / 2), sl = Math.hypot(rh, dep / 2) + (o.thatch ? 0.5 : 0.25);
  const ov = o.thatch ? 0.35 : 0.2;
  for (const sg of [1, -1]) {
    const nrm = [fz[0] * sg * Math.sin(pitch), Math.cos(pitch), fz[2] * sg * Math.sin(pitch)];
    const rc = shade(roof, nrm[0], nrm[1], nrm[2], 0.55, 0.5);
    const o0 = P(-w / 2 - ov, hh - (o.thatch ? 0.35 : 0.1), sg * (dep / 2 + (o.thatch ? 0.45 : 0.22)));
    const v = [-fz[0] * sg * Math.cos(pitch), Math.sin(pitch), -fz[2] * sg * Math.cos(pitch)];
    const vergeA = 0.3 / (w + 2 * ov);
    yield* panel(out, o0, ex, v, w + 2 * ov, sl, s, (a, b) => {
      if (o.thatch) {
        const rope = (a * (w + 2 * ov) / 0.9) % 1 < 0.12;
        return mul3(rc, (rope ? 0.7 : 1) * (0.9 + 0.15 * b));
      }
      if (a < vergeA || a > 1 - vergeA) return mix3(rc, [0.62, 0.6, 0.56], 0.55);
      return mul3(rc, 0.92 + 0.1 * noise1(a * 30, 3) + (b > 0.94 ? -0.25 : 0) + (b < 0.06 ? 0.1 : 0));
    }, K, r, 0, o.thatch ? 0.6 : 0.12);
  }
  // front and back walls
  yield* panel(out, P(-w / 2, 0, dep / 2), ex, [0, 1, 0], w, hh, s, (a, b) => front(a, b, fz[0], fz[2], false), K, r);
  openings(1, false);
  // gable ends with the triangle to the ridge
  for (const sg of [-1, 1]) {
    const nx = ex[0] * sg, nz = ex[2] * sg;
    const c0 = faceTone(wall, nx, nz);
    yield* panel(out, P(sg * w / 2, 0, dep / 2), [-fz[0], 0, -fz[2]], [0, 1, 0], dep, hh + rh, s, (a, b) => {
      const yy = b * (hh + rh);
      if (yy > hh && Math.abs(a - 0.5) * 2 > 1 - (yy - hh) / rh) return null;
      if (Math.abs(a - 0.5) < 0.1 && yy > 1 && yy < 2 && o.storeys === 2) return winLit(20 + sg) ? glow : win;
      return mul3(c0, 0.94 + 0.1 * b);
    }, K, r);
  }
  if (cy < 0.97) yield* panel(out, P(-w / 2, 0, -dep / 2), ex, [0, 1, 0], w, hh, s, (a, b) => front(a, b, -fz[0], -fz[2], true), K, r);
  if (cy < 0.97) openings(-1, true);
  // chimneys on the gables, smoke from one or both (peat smoke, blue-grey, billowing)
  const ch = [0.42, 0.4, 0.38];
  for (const sg of [-1, 1]) {
    const [px, py, pz] = P(sg * (w / 2 - 0.35), hh + rh - 0.1, 0);
    const cs = Math.max(0.32, s * 0.8);
    for (let k = 0; k < 3; k++) out(px, py + 0.2 + k * 0.38, pz, cs, 0.24, cs * 1.1, ch[0], ch[1], ch[2], 1, 0, 0, 0, 1, K);
    if (o.smoke > (sg > 0 ? 0 : 1)) smoke(out, px, py + 1.2, -pz, r, 0.9);
  }
  if (o.sign) {
    // the pub's board over the door, painted, and a lamp over it by night
    const [px, py, pz] = P((doorA - 0.5) * w, 2.75, dep / 2 + 0.08);
    const q = quatYaw(yaw);
    // (the board was one splat its own size: a yellow glow on the wall. Six small ones in a row make
    // a board with ends, and the lettering is a thin gold line along it.)
    for (let k = 0; k < 6; k++) { const p = P((doorA - 0.5) * w + (k - 2.5) * 0.52, 2.75, dep / 2 + 0.1); out(p[0], p[1], p[2], 0.2, 0.15, 0.03, 0.1, 0.17, 0.13, 1, q[0], q[1], q[2], q[3], K); }
    bar((doorA - 0.5) * w - 1.15, 2.75, (doorA - 0.5) * w + 1.15, 2.75, dep / 2 + 0.15, [0.78, 0.64, 0.2], fr * 1.3);
    void px; void pz;
    if (o.night) out(px, py + 0.55, pz + 0.25, 0.1, 0.1, 0.1, 1, 0.85, 0.55, 1, 0, 0, 0, 1, KIND.LIGHT);
  }
}
// The roofless ruin of an older house on the crofts (most townships have one: the family moved to
// the new house and the old one lost its thatch). It has to read at once as a ruin and not as a
// house whose roof failed to draw, which is what the old version (whole stone walls, both gables
// standing to their peaks, no roof) looked like. So: the walls stand to different heights and are
// broken down in places, the doorway and windows are open gaps, one gable still stands to its peak
// with the stump of a chimney while the other has fallen to a jagged stub, rubble lies at the foot
// of the broken stretches, nettles and grass fill the inside, and on most a rowan or an elder grows
// up out of it, its crown well above the wall heads (the tree takes a grove group as the hawthorns do).
function* ruin(ctx, out, x, d, o) {
  const r = o.rng;
  const w = o.w, dep = o.dep, hh = o.h + 0.3, rh = o.roofH, yaw = o.yaw || 0;
  let s = Math.max(0.14, detail(out, d, 1.0));
  if (o.nMax) s = Math.max(s, Math.sqrt(cottageArea(o) / (1.96 * o.nMax)));
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const ex = [cy, 0, -sy], fz = [sy, 0, cy];
  let base = Infinity;
  for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const px = x + ex[0] * a * w + fz[0] * b * dep, pz = -d + ex[2] * a * w + fz[2] * b * dep;
    base = Math.min(base, ctx.terrain.height(ctx.x0 + px, -pz));
  }
  base -= 0.3;
  const P = (lx, ly, lz) => [x + ex[0] * lx + fz[0] * lz, base + ly, -d + ex[2] * lx + fz[2] * lz];
  const K = KIND.BUILDING, sd = (o.seed & 1023) + 1;
  const tall = r() < 0.5 ? -1 : 1;                       // the gable that still stands to its peak
  const doorA = 0.4 + 0.2 * r();
  // the wall head along a wall (u metres along it): mostly 55-100% of the eaves, broken down to a
  // third in a gap or two
  const head = (u) => hh * (0.3 + 0.7 * smooth(0.22, 0.5, noise1(u * 0.32, sd))) * (0.88 + 0.12 * noise1(u * 2.1, sd + 1));
  const stoneAt = (nx, nz, u, yy) => {
    let c = mul3(faceTone(C.stone, nx, nz), 0.78 + 0.24 * noise2(u * 1.9, yy * 2.2, sd + 2));
    if (yy < 0.5 + 0.4 * noise1(u * 1.3, sd + 3)) c = mix3(c, [0.24, 0.32, 0.16], 0.45);   // moss and grass at the foot
    return c;
  };
  for (const back of [false, true]) {
    const sg = back ? -1 : 1, off = back ? 31 : 0;
    yield* panel(out, P(-w / 2, 0, sg * dep / 2), ex, [0, 1, 0], w, hh, s, (a, b) => {
      const u = a * w, yy = b * hh;
      if (yy > head(u + off)) return null;
      if (!back && Math.abs(a - doorA) < 0.06 && yy < 1.9) return null;                       // the doorway
      for (const wa of (back ? [0.3, 0.7] : [0.2, 0.8])) if (Math.abs(a - wa) < 0.06 && yy > 0.9 && yy < 1.85) return null;   // the windows
      return stoneAt(fz[0] * sg, fz[2] * sg, u + off, yy);
    }, K, r);
  }
  for (const sg of [-1, 1]) {
    const standing = sg === tall;
    yield* panel(out, P(sg * w / 2, 0, dep / 2), [-fz[0], 0, -fz[2]], [0, 1, 0], dep, hh + rh, s, (a, b) => {
      const yy = b * (hh + rh), u = a * dep;
      // the standing gable: its triangle, the slopes chewed; the fallen one: a jagged stub
      const lim = standing
        ? hh + rh * (1 - Math.abs(a - 0.5) * 2) - 0.5 * rh * smooth(0.5, 0.8, noise1(u * 1.4, sd + 4)) * smooth(0.06, 0.2, Math.abs(a - 0.5))
        : hh * (0.45 + 0.5 * noise1(u * 0.9, sd + 5));
      if (yy > lim) return null;
      return stoneAt(ex[0] * sg, ex[2] * sg, u + 60 + sg * 9, yy);
    }, K, r);
    if (standing) {
      // the chimney stump on the standing gable
      const [px, py, pz] = P(sg * (w / 2 - 0.3), hh + rh - 0.5, 0);
      const cs = Math.max(0.3, s * 0.8);
      for (let k = 0; k < 2; k++) out(px, py + 0.1 + k * 0.36, pz, cs, 0.22, cs, 0.4, 0.38, 0.35, 1, 0, 0, 0, 1, K);
    }
  }
  // rubble at the foot of the broken stretches, both sides of the wall, and the inside grown over
  const rs = Math.max(0.22, s * 1.4);
  for (let k = 0; k < 14; k++) {
    const back = k & 1, u = r() * w, low = head(u + (back ? 31 : 0)) < hh * 0.6;
    const lz = (back ? -1 : 1) * (dep / 2 + (r() - 0.3) * 1.2);
    if (!low) { r(); continue; }
    const [px, py, pz] = P(u - w / 2, 0.35, lz);
    const c = mul3(C.stone, 0.7 + 0.3 * r());
    out(px, py, pz, rs * 1.6, rs * 0.7, rs * 1.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, K);
  }
  const nN = clamp(Math.round(w * dep * 0.8 / (s * s * 1.6)), 10, 160);
  for (let k = 0; k < nN; k++) {
    const [px, py, pz] = P((r() - 0.5) * (w - 0.8), 0.3 + 0.7 * r(), (r() - 0.5) * (dep - 0.8));
    const c = jitter(r() < 0.3 ? [0.32, 0.36, 0.16] : [0.16, 0.26, 0.1], r, 0.15);
    out(px, py, pz, s * 1.2, s * 0.9, s * 1.2, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  }
  if (out.due()) yield;
  // the tree growing up out of it, from inside near the fallen gable
  if (r() < 0.75) {
    const g = 1 + 2 * (Math.floor((o.wx || 0) / 37) & 1), t = tagOut(out, grove(g));
    const elder = r() < 0.4;
    const H = elder ? 4.2 + 1.2 * r() : 5.5 + 2.5 * r(), R = elder ? 2.0 : 2.4 + 0.8 * r();
    const [tx, ty, tz] = P(-tall * (w / 2 - 1.6), 0, (r() - 0.5) * (dep - 2.5));
    strutM(t, tx, ty, tz, tx + 0.4, ty + H * 0.62, tz, limb(0.16, d), [0.26, 0.22, 0.18], 3, KIND.TREE);
    const cx = tx + 0.4, cyy = ty + H * 0.7, ts = Math.max(0.16, s * 1.1);
    const n = clamp(Math.round(R * R * 5 / (ts * ts)), 16, 420);
    const leaf = elder ? [0.2, 0.3, 0.12] : [0.17, 0.27, 0.1];
    for (let k = 0; k < n; k++) {
      let ux = r() * 2 - 1, uy = r() * 2 - 1, uz = r() * 2 - 1;
      const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      const rad = Math.pow(r(), 0.35);
      const berry = !elder && r() < 0.07 && uz > 0;                    // a rowan's red berries
      const c = berry ? [0.66, 0.14, 0.08] : jitter(shade(leaf, ux, uy, uz, 0.58, 0.55), r, 0.12);
      t(cx + ux * R * rad, cyy + uy * R * 0.7 * rad, tz - uz * R * 0.8 * rad, ts, ts * 0.8, ts, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE);
      if (out.due()) yield;
    }
  }
}
// Peat smoke from a chimney: a drifting, widening plume (MOVE.VAPOUR).
function smoke(out, x, y, d, r, k = 1) {
  const n = 5 + Math.floor(r() * 3), drift = 0.6 + 0.6 * r();
  const m = n + 5;
  for (let i = 0; i < m; i++) {
    const f = i / (m - 1), s = (0.24 + 1.15 * f) * k, wob = Math.sin(i * 2.4 + drift * 9) * 0.35 * f;
    const c = mix3([0.44, 0.46, 0.5], [0.72, 0.74, 0.76], f);
    out(x + (drift * f * f * 7 + wob) * k, y + 0.2 + f * 6.2 * k, -(d + 0.3 * f), s, s * 0.85, s * 0.7, c[0], c[1], c[2], 0.5 - 0.38 * f, 0, 0, 0, 1, KIND.OTHER, V);
  }
}
// A peat stack by a croft house: a long low heap of cut peats, built herringbone, dark brown.
function* peatStack(ctx, out, x, d, r) {
  const L = 3.2 + 2.4 * r(), Wd = 1.5 + 0.5 * r(), Hh = 1.3 + 0.4 * r(), yaw = (r() - 0.5) * 0.6;
  const y0 = ctx.terrain.height(ctx.x0 + x, d) - 0.1;
  const s = Math.max(0.12, detail(out, d, 1.1));
  const n = clamp(Math.round(L * Hh * 3 / (s * s)), 8, 220);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  for (let k = 0; k < n; k++) {
    const u = (r() - 0.5) * L, a = r() * Math.PI, v = Math.pow(r(), 0.7);
    // a ridged loaf: the section is a rounded arch
    const lz = Math.cos(a) * Wd * 0.5 * (1 - 0.15 * v), ly = Math.sin(a) * Hh * (1 - 0.1 * Math.abs(u) / L);
    const px = x + cy * u + sy * lz, pz = -d - sy * u + cy * lz;
    const nn = norm3(sy * Math.cos(a), Math.sin(a), cy * Math.cos(a));
    const c = jitter(shade((k & 3) ? C.peat : [0.24, 0.17, 0.12], nn[0], nn[1], nn[2], 0.6, 0.5), r, 0.15);
    out(px, y0 + ly, pz, s * 1.2, s * 0.55, s * 0.9, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, ST);
    if (out.due()) yield;
  }
}
// A haycock: a small rounded cone of hay, roped down.
function haycock(out, x, y0, d, r) {
  const Hh = 1.8 + 0.5 * r(), R = 1.0 + 0.3 * r();
  const c = jitter([0.62, 0.56, 0.3], r, 0.08);
  ell(out, x, y0 + Hh * 0.35, -d, R, Hh * 0.38, R, 0, 1, 0, shade(c, 0, 0.6, 0.8, 0.6, 0.45), KIND.OTHER, ST);
  ell(out, x - 0.15, y0 + Hh * 0.72, -d, R * 0.6, Hh * 0.28, R * 0.6, 0, 1, 0, mul3(c, 1.1), KIND.OTHER, ST);
  ell(out, x, y0 + Hh * 0.95, -d, R * 0.22, Hh * 0.12, R * 0.22, 0, 1, 0, mul3(c, 0.8), KIND.OTHER, ST);
}
// A drystone dyke along a path: grey stones, unmortared, in courses, with gaps where they have
// fallen. path(t) -> [x, d]; len metres; o = { h, salt }. Gaps and stones from world positions.
function* dyke(ctx, out, path, len, o = {}) {
  const H = o.h || 1.2, salt = o.salt || 0;
  const d0 = path(0.5)[1];
  const s = Math.max(0.16, detail(out, d0, 1.2));
  const n = Math.max(2, Math.round(len / (s * 1.3)));
  const [ax, ad] = path(0), [bx, bd] = path(1);
  const q = quatYaw(Math.atan2(-(bd - ad), bx - ax));
  const rows = Math.max(1, Math.round(H / (s * 1.2)));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, [x, d] = path(t);
    const wx = ctx.x0 + x;
    if (noise1(wx / 11 + d / 11, salt) < 0.1) continue;            // a gap
    const yb = ctx.terrain.height(wx, d) - 0.05;
    const hv = H * (0.85 + 0.3 * noise1((wx + d) / 4, salt + 1));
    const iw = Math.floor(wx * 3 + d * 3);
    for (let j = 0; j < rows; j++) {
      const v = (j + 0.5) / rows, k = h2(iw + salt, j);
      const c = mix3(C.stone, C.gneissDark, 0.6 * k), sh = (0.7 + 0.35 * (1 - v)) * (0.88 + 0.24 * h2(iw, j + 7));
      out(x + (k - 0.5) * s * 0.4, yb + v * hv, -d, s * 0.78, (hv / rows) * 0.7, s * 0.55, c[0] * sh, c[1] * sh, c[2] * sh, 1, q[0], q[1], q[2], q[3], KIND.OTHER);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// People and animals (1.6 times life size and more, so they read from 50-150 m). MOVE.FLASH: they
// brighten on the beat, they never swell.
// ---------------------------------------------------------------------------------------------
const CLOTH = [[0.78, 0.62, 0.1], [0.14, 0.18, 0.3], [0.6, 0.14, 0.1], [0.22, 0.34, 0.22], [0.5, 0.48, 0.44], [0.12, 0.12, 0.14], [0.7, 0.7, 0.66]];
const SKIN = [0.7, 0.52, 0.42];
function* person(out, x, y0, d, r, o = {}) {
  const K = KIND.OTHER, mv = F;
  const hgt = (1.7 + 0.12 * r()) * (o.k || 1.6), z = -d;
  const cl = o.cloth || CLOTH[Math.floor(r() * CLOTH.length)], legs = o.legs || [0.16, 0.17, 0.2];
  const lr = limb(0.075 * hgt / 1.7, d);
  const hip = y0 + 0.5 * hgt, sp = 0.09 * hgt, stride = o.walk ? 0.12 * hgt : 0;
  strutM(out, x - sp * 0.4, hip, z, x - sp * 0.6 - stride, y0 + 0.03, z, lr * 1.2, legs, 2, K, mv);
  strutM(out, x + sp * 0.4, hip, z, x + sp * 0.6 + stride, y0 + 0.03, z, lr * 1.2, mul3(legs, 0.8), 2, K, mv);
  ell(out, x, hip + 0.17 * hgt, z, 0.16 * hgt, 0.15 * hgt, 0.1 * hgt, 0, 1, 0, cl, K, mv);
  ell(out, x, hip + 0.42 * hgt, z, 0.065 * hgt, 0.07 * hgt, 0.065 * hgt, 0, 1, 0, SKIN, K, mv);
  if (o.hat) ell(out, x, hip + 0.47 * hgt, z, 0.075 * hgt, 0.035 * hgt, 0.075 * hgt, 1, 0, 0, o.hat, K, mv);
  const sh = hip + 0.3 * hgt;
  for (const sg of [-1, 1]) {
    const ex = x + sg * 0.13 * hgt + (o.carry && sg > 0 ? 0.08 * hgt : 0), ey = sh - 0.32 * hgt;
    strutM(out, x + sg * 0.11 * hgt, sh, z, ex, ey, z + 0.04, lr, cl, 2, K, mv);
  }
  if (out.due()) yield;
}
// A four-legged beast seen from the side: its body a silhouette filled with small splats in
// columns, three rows to a column (the back lit, the flank in its own colour, the belly in shade),
// between a top line and a belly line that are functions of u (-1 at the tail, 1 at the chest). So
// the outline has a rump, a back, withers and a belly instead of being a lozenge; the legs are
// struts that stand clear below the belly (near pair lit, far pair dark and set a little inboard),
// and a soft shadow lies under it. P is in metres at life size; K scales it.
function beastBody(out, x, y0, z, dir, K, P, mv) {
  const n = P.n, hl = P.len / 2, K_ = KIND.OTHER;
  out(x, y0 + 0.05, z, (hl + 0.15) * K, 0.02, P.depth * 1.5 * K, 0.07, 0.09, 0.06, 0.5, 0, 0, 0, 1, KIND.GROUND);
  if (P.legs) {
    const lr = limb(P.legR * K, -z);
    for (const far of [1, 0]) for (const lu of P.legs) {
      const u = lu + (far ? -0.1 * Math.sign(lu) : 0), lx = x + dir * u * hl * K, top = y0 + (P.bot(u) + 0.08) * K;
      const c = far ? mul3(P.leg, 0.6) : P.leg;
      strutM(out, lx, top, z + (far ? -1 : 1) * P.depth * 0.5 * K, lx + dir * (P.legLean || 0) * K, y0 + 0.02, z + (far ? -1 : 1) * P.depth * 0.5 * K, far ? lr * 0.85 : lr, c, 2, K_, mv);
    }
  }
  const sx = (P.len / n) * 0.6 * K;
  for (let k = 0; k < n; k++) {
    const u = ((k + 0.5) / n) * 2 - 1, t = P.top(u), b = P.bot(u), h = t - b, sy = (h / 3) * 0.6;
    const endK = 1 - 0.1 * u * u * (u < 0 ? 1 : 0.4);
    for (let j = 0; j < 3; j++) {
      const c = j === 2 ? P.lit : j === 1 ? P.coat : P.shadeC;
      out(x + dir * u * (hl - 0.5 * P.len / n * 0.5) * K, y0 + (b + sy * 0.9 + (h - 1.8 * sy) * (j / 2)) * K, z, sx, sy * K, P.depth * K, c[0] * endK, c[1] * endK, c[2] * endK, 1, 0, 0, 0, 1, K_, mv);
    }
  }
}
// A sheep: a cream fleece on dark legs, a black face (the Blackface of the islands) or a white one;
// sometimes lying down. About twice life size. (The fleece was ten splats in a rectangle: a white
// box. Now a rounded back that falls to the rump and the neck, a belly line the legs stand clear
// of, a head with ears on a neck, and a shadow.)
function sheep(out, x, y0, d, r, o = {}) {
  const K = KIND.OTHER, S = (o.k || 1.9) * (o.lamb ? 0.6 : 1) * clamp(d / 70, 0.62, 1), z = -d, dir = r() < 0.5 ? -1 : 1;
  const fl = jitter(o.lamb ? [0.8, 0.79, 0.74] : [0.76, 0.74, 0.66], r, 0.06), face = r() < 0.7 ? [0.1, 0.09, 0.09] : [0.72, 0.7, 0.64];
  const lie = r() < 0.25;
  const graze = !lie && r() < 0.6;
  const drop = lie ? 0.3 : 0;
  const P = {
    n: 5, len: 1.12, depth: 0.2, legR: 0.042, leg: mul3(face, face[0] > 0.5 ? 0.75 : 1.3), legs: lie ? null : [0.62, -0.66],
    top: (u) => 0.86 - drop - 0.1 * u * u - (u < -0.5 ? 0.1 * (-u - 0.5) : 0), bot: (u) => (lie ? 0.02 : 0.42 + 0.05 * u * u),
    lit: mul3(fl, 1.04), coat: mul3(fl, 0.9), shadeC: [fl[0] * 0.58, fl[1] * 0.6, fl[2] * 0.64],
  };
  beastBody(out, x, y0, z, dir, S, P, F);
  // the head: down in the grass, or carried a little above the back on a short neck
  const hx = x + dir * (graze ? 0.66 : 0.7) * S, hy = y0 + (graze ? 0.2 : 0.84 - drop) * S;
  if (!graze) ell(out, x + dir * 0.56 * S, hy - 0.1 * S, z, 0.13 * S, 0.1 * S, 0.1 * S, dir, 0.9, 0, mul3(fl, 0.92), K, F);
  else ell(out, x + dir * 0.6 * S, y0 + 0.36 * S, z, 0.15 * S, 0.08 * S, 0.09 * S, dir * 0.4, -1, 0, mul3(fl, 0.8), K, F);
  ell(out, hx, hy, z, 0.12 * S, 0.075 * S, 0.075 * S, dir, graze ? -1.1 : -0.35, 0, face, K, F);
  if (!graze) ell(out, hx - dir * 0.09 * S, hy + 0.07 * S, z + 0.05 * S, 0.07 * S, 0.028 * S, 0.03 * S, -dir, 0.25, 0, mul3(face, 1.2), K, F);   // an ear
}
// A seal hauled out on a rock, in the banana pose they hold there: a fat tapered body, the head
// and the hind flippers both lifted clear of the rock; grey seals dark or pale and spotted, common
// seals brown-grey and mottled; about twice life size (S is the scale). Or a head in the water: a
// dark round head looking about, a pale ring of ripple round it. They brighten on the beat (FLASH).
const SEAL_COATS = [[0.5, 0.49, 0.47], [0.62, 0.57, 0.48], [0.56, 0.54, 0.52], [0.3, 0.28, 0.26], [0.66, 0.6, 0.5], [0.5, 0.44, 0.36]];
function seal(out, x, y0, d, r, inWater, S = 2.0, dir0 = 0) {
  const K = KIND.OTHER, z = -d, dir = dir0 || (r() < 0.5 ? -1 : 1);
  const c = jitter(SEAL_COATS[Math.floor(r() * SEAL_COATS.length)], r, 0.08);
  if (inWater) {
    const hc = mul3(c, 0.75);
    ell(out, x, y0 + 0.16 * S, z, 0.12 * S, 0.15 * S, 0.12 * S, 0, 1, 0, shade(hc, 0, 0.6, 0.8, 0.7, 0.4), K, F);
    ell(out, x + dir * 0.13 * S, y0 + 0.2 * S, z, 0.07 * S, 0.05 * S, 0.06 * S, dir, -0.2, 0, mul3(hc, 0.85), K, F);     // the muzzle
    out(x, y0 + 0.03, z, 0.42 * S, 0.02, 0.26 * S, 0.62, 0.7, 0.7, 0.75, 0, 0, 0, 1, KIND.OTHER, F);                // the ring of ripple
    out(x, y0 + 0.04, z, 0.24 * S, 0.02, 0.14 * S, 0.12, 0.17, 0.2, 0.9, 0, 0, 0, 1, KIND.OTHER, F);                 // dark water inside it
    return;
  }
  const lift = 0.5 + 0.5 * r(), arch = 0.6 + 0.4 * r();
  // the body: three overlapping lobes along a shallow bowl, thickest at the shoulders
  const lobes = [[-0.42, 0.13 + 0.12 * lift * arch, 0.3, 0.14], [0, 0.2, 0.4, 0.21], [0.36, 0.2 + 0.06 * arch, 0.3, 0.19]];
  for (const [u, h, a, b] of lobes) ell(out, x + dir * u * S, y0 + h * S, z, a * S, b * S, 0.22 * S, dir, (u < 0 ? -0.25 : 0.12) * arch, 0, shade(c, 0, 0.75, 0.65, 0.7, 0.35), K, F);
  // mottling on the back, and the paler belly line along the rock
  for (let k = 0; k < 3; k++) ell(out, x + dir * (r() - 0.5) * 0.7 * S, y0 + (0.33 + 0.04 * r()) * S, z + 0.08 * S, 0.08 * S, 0.035 * S, 0.06 * S, dir, 0, 0, mul3(c, 0.6), K, F);
  ell(out, x, y0 + 0.07 * S, z + 0.1 * S, 0.55 * S, 0.05 * S, 0.12 * S, dir, 0, 0, mix3(c, [0.7, 0.66, 0.58], 0.4), K, F);
  // the head, up, and the muzzle
  ell(out, x + dir * 0.62 * S, y0 + (0.36 + 0.14 * lift) * S, z, 0.13 * S, 0.17 * S, 0.13 * S, dir, 1.2 * lift, 0, mul3(c, 0.95), K, F);      // the neck, raised
  ell(out, x + dir * 0.74 * S, y0 + (0.5 + 0.22 * lift) * S, z, 0.14 * S, 0.11 * S, 0.12 * S, dir, 0.3, 0, mul3(c, 0.9), K, F);       // the head
  ell(out, x + dir * 0.88 * S, y0 + (0.5 + 0.21 * lift) * S, z, 0.07 * S, 0.05 * S, 0.06 * S, dir, -0.1, 0, mul3(c, 0.55), K, F);    // the dark muzzle
  // the hind flippers, lifted
  ell(out, x - dir * 0.74 * S, y0 + (0.28 + 0.22 * lift * arch) * S, z, 0.17 * S, 0.06 * S, 0.13 * S, -dir, 1.1 * arch, 0, mul3(c, 0.62), K, F);
}
// A collie: black and white, low and quick, its tail carried out behind.
function dog(out, x, y0, d, r) {
  const K = KIND.OTHER, S = 1.8, z = -d, dir = r() < 0.5 ? -1 : 1, bl = [0.08, 0.08, 0.085];
  const P = {
    n: 4, len: 0.8, depth: 0.1, legR: 0.03, leg: [0.6, 0.59, 0.55], legs: [0.72, -0.75], legLean: 0.04,
    top: (u) => 0.56 + 0.03 * u, bot: (u) => 0.33 + 0.04 * (u < 0 ? -u : 0),
    lit: [0.17, 0.17, 0.18], coat: bl, shadeC: [0.05, 0.05, 0.05],
  };
  beastBody(out, x, y0, z, dir, S, P, F);
  ell(out, x + dir * 0.34 * S, y0 + 0.42 * S, z + 0.05 * S, 0.09 * S, 0.1 * S, 0.06 * S, dir * 0.3, 1, 0, [0.78, 0.77, 0.72], K, F);       // the white chest
  ell(out, x + dir * 0.46 * S, y0 + 0.64 * S, z, 0.11 * S, 0.075 * S, 0.07 * S, dir, 0.25, 0, bl, K, F);                               // the head
  ell(out, x + dir * 0.59 * S, y0 + 0.62 * S, z, 0.07 * S, 0.035 * S, 0.04 * S, dir, -0.1, 0, [0.7, 0.69, 0.64], K, F);                // the muzzle
  ell(out, x + dir * 0.4 * S, y0 + 0.72 * S, z + 0.03 * S, 0.035 * S, 0.05 * S, 0.02 * S, dir * 0.2, 1, 0, bl, K, F);                   // an ear, pricked
  strutM(out, x - dir * 0.4 * S, y0 + 0.52 * S, z, x - dir * 0.72 * S, y0 + 0.36 * S, z, limb(0.04 * S, d), bl, 2, K, F);
  ell(out, x - dir * 0.74 * S, y0 + 0.35 * S, z, 0.05 * S, 0.035 * S, 0.03 * S, dir, 0.4, 0, [0.76, 0.75, 0.7], K, F);                 // the tail's white tip
}
// A Highland cow: shaggy ginger (or black, or dun), long horns swept out and up. (It was twelve
// splats in a rectangle on four stubs: a lozenge. Now a level back from a square rump to the
// withers, the coat hanging to a ragged belly line that the legs stand well clear of, a low heavy
// head under its fringe, and horns that show from the side because they sweep up as well as out.)
function cow(out, x, y0, d, r) {
  const K = KIND.OTHER, S = 1.6, z = -d, dir = r() < 0.5 ? -1 : 1;
  const c = jitter(r() < 0.7 ? [0.58, 0.32, 0.14] : [0.2, 0.15, 0.12], r, 0.08);
  const wxi = Math.floor(((out.ctx ? out.ctx.x0 : 0) + x) * 3), hv = h2(wxi, 5), down = h2(wxi, 6) < 0.45;
  const P = {
    n: 8, len: 2.1, depth: 0.3, legR: 0.075, leg: mul3(c, 0.7), legs: [0.66, -0.7],
    top: (u) => 1.42 + 0.06 * Math.exp(-((u - 0.55) ** 2) / 0.05) - (u < -0.6 ? 0.9 * (-u - 0.6) ** 2 * 6 * 0.1 : 0) - (u > 0.8 ? 0.5 * (u - 0.8) : 0) + 0.03 * Math.sin(u * 9 + hv * 6),
    bot: (u) => 0.62 + 0.07 * Math.sin(u * 7 + hv * 9) - 0.1 * Math.exp(-((u - 0.1) ** 2) / 0.2) + (u < -0.75 ? 0.5 * (-u - 0.75) : 0),
    lit: shade(mul3(c, 1.12), 0, 0.75, 0.6, 0.72, 0.42), coat: mul3(c, 0.92), shadeC: mul3(c, 0.5),
  };
  beastBody(out, x, y0, z, dir, S, P, F);
  // the tail, hanging behind the rump to a tuft
  strutM(out, x - dir * 1.1 * S, y0 + 1.3 * S, z, x - dir * 1.16 * S, y0 + 0.62 * S, z, limb(0.035 * S, d), mul3(c, 0.6), 2, K, F);
  // the head: carried low ahead of the chest, or down in the grass; the neck joins it to the withers
  const hx = x + dir * (down ? 1.22 : 1.32) * S, hy = y0 + (down ? 0.5 : 1.08) * S;
  ell(out, x + dir * 1.08 * S, (hy + y0 + 1.22 * S) / 2, z, 0.3 * S, 0.24 * S, 0.24 * S, dir * (hx - x - dir * 0.95 * S) * dir, hy - y0 - 1.25 * S, 0, mul3(c, 0.84), K, F);
  ell(out, hx, hy, z, 0.24 * S, 0.19 * S, 0.19 * S, dir, down ? -1.4 : -0.5, 0, mul3(c, 1.0), K, F);
  ell(out, hx + dir * (down ? 0.08 : 0.2) * S, hy - (down ? 0.2 : 0.1) * S, z, 0.12 * S, 0.1 * S, 0.11 * S, dir, -0.6, 0, mul3(c, 0.62), K, F);   // the muzzle
  ell(out, hx - dir * 0.02 * S, hy + 0.15 * S, z + 0.06 * S, 0.2 * S, 0.09 * S, 0.16 * S, dir, -0.25, 0, mul3(c, 1.28), K, F);                    // the fringe over the eyes, catching the light
  // the horns: out to each side, then up to a point
  for (const sg of [-1, 1]) {
    const ax = hx - dir * 0.06 * S, ay = hy + 0.2 * S, az = z + sg * 0.12 * S;
    const mx = ax + dir * 0.06 * S + sg * 0.1 * S, my = ay + 0.12 * S, mz = z + sg * 0.42 * S;
    const hc = sg > 0 ? [0.78, 0.74, 0.62] : [0.6, 0.57, 0.48];
    strutM(out, ax, ay, az, mx, my, mz, limb(0.04 * S, d), hc, 2, K, F);
    strutM(out, mx, my, mz, mx + dir * 0.08 * S + sg * 0.1 * S, my + 0.3 * S, z + sg * 0.5 * S, limb(0.028 * S, d), hc, 2, K, F);
  }
}

// ---------------------------------------------------------------------------------------------
// Boats and the harbour's things: rigid (MOVE.STILL); pennants and washing flutter (MOVE.FLAG)
// ---------------------------------------------------------------------------------------------
const HULLS = [[0.14, 0.26, 0.5], [0.62, 0.14, 0.1], [0.2, 0.42, 0.3], [0.78, 0.76, 0.72], [0.18, 0.18, 0.2], [0.72, 0.58, 0.14]];
// A creel boat: a painted hull rising to the bow, a white wheelhouse forward, a mast with a
// pennant, creels aft; a lamp on the mast by night. y is the water (or the slip) level.
function* creelBoat(ctx, out0, x, y, d, r, night, o = {}) {
  const out = tagOut(out0, ST), K = KIND.OTHER;
  const dir = o.dir || (r() < 0.5 ? -1 : 1), L = (o.L || 9 + 4 * r()), Bm = L * 0.3;
  const body = HULLS[Math.floor(r() * HULLS.length)], trim = r() < 0.5 ? [0.78, 0.78, 0.76] : [0.12, 0.12, 0.12];
  const hs = Math.max(0.16, detail(out, d, 1.0));
  const xs = (u) => x + dir * u;
  for (const sg of [1, -1]) {
    const zc = -d + sg * Bm / 2;
    yield* panel(out, [Math.min(xs(-L / 2), xs(L / 2 - 1.2)), y - 0.2, zc], [1, 0, 0], [0, 1, 0], L - 1.2, 1.5, hs, (a, b) => faceTone(b < 0.2 ? [0.1, 0.1, 0.1] : b > 0.84 ? trim : body, 0, sg), K, r);
    // the bow: the two sides closing to the stem
    yield* panel(out, [xs(L / 2 - 1.2), y - 0.2, zc], [dir * 0.83, 0, -sg * 0.55], [0, 1, 0], 2.0, 1.7, hs, (a, b) => faceTone(b < 0.2 ? [0.1, 0.1, 0.1] : b > 0.84 ? trim : body, 0.6 * dir, sg * 0.8), K, r);
  }
  yield* panel(out, [xs(-L / 2), y - 0.2, -d - Bm / 2], [0, 0, 1], [0, 1, 0], Bm, 1.5, hs, () => faceTone(body, -dir, 0), K, r);
  // the deck, seen from above
  yield* panel(out, [Math.min(xs(-L / 2 + 0.2), xs(L / 2 - 1.4)), y + 1.15, -d - Bm / 2 + 0.2], [1, 0, 0], [0, 0, 1], L - 1.6, Bm - 0.4, hs, () => [0.42, 0.4, 0.36], K, r, 0, 0.12);
  if (y < SEA + 0.5) out(x, SEA + 0.03, -d, L * 0.62, 0.03, Bm * 0.9, 0.6, 0.68, 0.68, 0.7, 0, 0, 0, 1, KIND.GROUND);
  // the wheelhouse, forward
  const wx = xs(L * 0.12), wh = 2.1;
  for (const [ox, oz, nx, nz, a, b] of [[0, Bm * 0.32, 0, 1, 1.0, 0.04], [0, -Bm * 0.32, 0, -1, 1.0, 0.04], [-1.0, 0, -1, 0, 0.04, Bm * 0.32], [1.0, 0, 1, 0, 0.04, Bm * 0.32]]) {
    const c = faceTone([0.8, 0.8, 0.78], nx * dir, nz);
    out(wx + ox * dir, y + 1.3 + wh / 2, -d + oz, a + 0.06, wh / 2, b + 0.06, c[0], c[1], c[2], 1, 0, 0, 0, 1, K);
  }
  out(wx, y + 1.3 + wh + 0.05, -d, 1.15, 0.08, Bm * 0.36, 0.3, 0.3, 0.32, 1, 0, 0, 0, 1, K);
  out(wx + dir * 0.5, y + 1.3 + wh * 0.7, -d + Bm * 0.34, 0.35, 0.25, 0.03, night ? 1 : 0.1, night ? 0.8 : 0.13, night ? 0.5 : 0.16, 1, 0, 0, 0, 1, night ? KIND.LIGHT : K);
  // the mast and a pennant (the pennant flutters)
  const mx = xs(L * 0.12 - 0.4), mh = 5.5 + 2 * r();
  strutM(out, mx, y + 1.3 + wh, -d, mx, y + mh, -d, limb(0.06, d), [0.3, 0.3, 0.3], 3, K, ST);
  const pc = [[0.72, 0.14, 0.1], [0.75, 0.62, 0.12], [0.15, 0.3, 0.6]][Math.floor(r() * 3)];
  for (let k = 0; k < 3; k++) out0(mx - dir * (0.25 + 0.4 * k), y + mh - 0.25 - 0.04 * k, -d, 0.24, 0.13 - 0.03 * k, 0.03, pc[0], pc[1], pc[2], 1, 0, 0, 0, 1, K, MOVE.FLAG);
  // creels stacked aft
  if (r() < 0.7) for (let k = 0; k < 4; k++) out(xs(-L * 0.3 + (k % 2) * 0.9), y + 1.45 + 0.45 * Math.floor(k / 2), -d + (r() - 0.5) * Bm * 0.4, 0.42, 0.22, 0.3, 0.1, 0.18, 0.16, 1, 0, 0, 0, 1, K);
  if (night) { out0(mx, y + mh + 0.1, -d, 0.12, 0.12, 0.12, 1, 0.95, 0.85, 1, 0, 0, 0, 1, KIND.LIGHT); out0(mx, y + mh + 0.1, -d - 0.05, 0.5, 0.5, 0.3, 1, 0.9, 0.7, 0.15, 0, 0, 0, 1, KIND.LIGHT); }
  if (!o.empty && r() < 0.5) yield* person(out0, xs(-L * 0.2), y + 1.2, d, r, { cloth: [0.78, 0.62, 0.1] });
}
// A small open boat (a punt or a rowing boat), afloat or drawn up and turned over on the shore.
function dinghy(out, x, y, d, r, upturned) {
  const K = KIND.OTHER, L = 4 + 1.5 * r(), dir = r() < 0.5 ? -1 : 1;
  const c = HULLS[Math.floor(r() * HULLS.length)];
  if (upturned) {
    ell(out, x, y + 0.35, -d, L / 2, 0.4, 0.75, dir, 0.05, 0, shade(c, 0, 0.7, 0.7, 0.6, 0.45), K, ST);
    ell(out, x, y + 0.72, -d, L / 2 * 0.9, 0.08, 0.12, dir, 0.05, 0, mul3(c, 0.7), K, ST);
    return;
  }
  ell(out, x, y + 0.3, -d, L / 2, 0.32, 0.75, dir, 0.08, 0, faceTone(c, 0, 1), K, ST);
  ell(out, x, y + 0.5, -d, L / 2 * 0.86, 0.05, 0.6, dir, 0.08, 0, [0.42, 0.34, 0.24], K, ST);
  out(x, SEA + 0.03, -d, L * 0.6, 0.03, 1.4, 0.6, 0.68, 0.68, 0.6, 0, 0, 0, 1, KIND.GROUND);
}
// Creels stacked on a quay: rows of small dark netted pots, some ropes and orange floats.
function* creelStack(out, x, y0, d, r) {
  const rows = 2 + Math.floor(r() * 3), cols = 3 + Math.floor(r() * 4), K = KIND.OTHER;
  const net = [[0.08, 0.16, 0.14], [0.12, 0.14, 0.3], [0.08, 0.08, 0.08]][Math.floor(r() * 3)];
  for (let i = 0; i < cols; i++) {
    const hgt = 2 + Math.floor(r() * rows);
    for (let j = 0; j < hgt; j++) {
      const c = jitter(net, r, 0.15);
      out(x + i * 1.05, y0 + 0.3 + j * 0.62, -d, 0.45, 0.27, 0.32, c[0], c[1], c[2], 1, 0, 0, 0, 1, K, ST);
      out(x + i * 1.05, y0 + 0.55 + j * 0.62, -(d - 0.05), 0.42, 0.04, 0.3, 0.42, 0.36, 0.26, 1, 0, 0, 0, 1, K, ST);
    }
  }
  if (r() < 0.7) out(x + cols * 1.05, y0 + 0.4, -d, 0.35, 0.35, 0.35, 0.8, 0.42, 0.08, 1, 0, 0, 0, 1, K, ST);
  if (out.due()) yield;
}
// A washing line between two poles, the washing flapping (MOVE.FLAG).
function washing(out, x, y0, d, r) {
  const span = 5 + 2 * r(), K = KIND.OTHER;
  for (const u of [-0.5, 0.5]) strutM(out, x + u * span, y0, -d, x + u * span, y0 + 2.4, -d, limb(0.05, d), [0.4, 0.36, 0.3], 2, K);
  strutM(out, x - span / 2, y0 + 2.3, -d, x + span / 2, y0 + 2.3, -d, limb(0.015, d), [0.3, 0.3, 0.3], 4, K);
  const cols = [[0.8, 0.8, 0.78], [0.62, 0.14, 0.12], [0.2, 0.32, 0.6], [0.78, 0.66, 0.2], [0.3, 0.5, 0.36]];
  const n = 4 + Math.floor(r() * 4);
  for (let k = 0; k < n; k++) {
    const c = cols[Math.floor(r() * cols.length)], u = (k + 0.5) / n - 0.5;
    const gw = 0.3 + 0.1 * r(), gh = 0.32 + 0.12 * r(), sheet = (k * 7 + n) % 3 === 0, hw = sheet ? Math.min(gw * 1.6, span / n * 0.42) : gw * 0.8, hh = sheet ? gh * 1.5 : gh * 1.15;
    for (const [ux, uy, kk] of [[-0.45, 0.25, 1], [0.45, 0.25, 1], [-0.45, 0.75, 0.84], [0.45, 0.75, 0.84]])
      out(x + u * span + ux * hw, y0 + 2.26 - uy * hh * 2, -d, hw * 0.48, hh * 0.44, 0.03, c[0] * kk, c[1] * kk, c[2] * kk, 1, 0, 0, 0, 1, K, MOVE.FLAG);
  }
}

// ---------------------------------------------------------------------------------------------
// Placement. Everything below stands in world cells (hashed from world x), so each band and chunk
// draws exactly its own share of the same things.
// ---------------------------------------------------------------------------------------------
const inD = (d, lo, hi) => d >= lo && d < hi;
const inX = (ctx, wx, m) => wx >= ctx.x0 - m && wx < ctx.x0 + ctx.length + m;

// --- by the line -------------------------------------------------------------------------------
// Old timber telegraph poles every beat of world x, two wires (there is no overhead line on a
// Hebridean branch).
function* poles(ctx, out) {
  const beat = ctx.beatMetres || 56, PD = 4.6;
  const first = Math.ceil(ctx.x0 / beat), last = Math.floor((ctx.x0 + ctx.length) / beat);
  for (let k = first; k <= last; k++) {
    const x = k * beat - ctx.x0, y0 = ctx.terrain.height(ctx.x0 + x, PD) - 0.2;
    strut(out, x, y0, -PD, x, y0 + 7.2, -PD, 0.11, [0.3, 0.25, 0.2], 6, 1, KIND.MAST);
    strut(out, x - 0.7, y0 + 6.8, -PD, x + 0.7, y0 + 6.8, -PD, 0.06, [0.28, 0.23, 0.18], 3, 1, KIND.MAST);
    for (const u of [-0.55, 0.55]) out(x + u, y0 + 6.95, -PD, 0.05, 0.1, 0.05, 0.62, 0.62, 0.6, 1, 0, 0, 0, 1, KIND.MAST);
  }
  const yw = ctx.terrain.height(ctx.x0, PD) + 6.55;
  yield* wires(ctx, out, beat, [{ d: PD - 0.55 * 0, y: yw, sag: 0.5, r: 0.012 }, { d: PD + 0.01, y: yw + 0.05, sag: 0.55, r: 0.012 }]);
}
// What edges the top: on a sea wall its dressed coping, on a cliff a post-and-wire fence, by the
// crofts and the machair a drystone dyke. Each laid along world x, so it runs on across chunks.
function* lineEdge(ctx, out, W, X) {
  const L = ctx.length;
  // the sea wall's parapet: two courses of dressed stone and a coping, at the top of the wall
  {
    const st = 0.55;
    for (let x = st / 2; x < L; x += st) {
      const wx = ctx.x0 + x;
      if (xv(X, 'wall', wx) < 0.5) continue;
      const d = xv(X, 'e', wx) - 0.5, y0 = W.H(wx, d - 0.6) - 0.1;
      const ix = Math.floor(wx / st), k = 0.86 + 0.22 * h2(ix, 1);
      const c = mul3(mix3(C.stone, C.gneissDark, 0.25 * h2(ix, 2)), k);
      out(x, y0 + 0.3, -d, st * 0.62, 0.28, 0.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
      out(x, y0 + 0.75, -d, st * 0.62, 0.22, 0.28, c[0] * 0.95, c[1] * 0.95, c[2] * 0.95, 1, 0, 0, 0, 1, KIND.OTHER);
      const cc = mul3([0.6, 0.58, 0.54], k);
      out(x, y0 + 1.08, -d, st * 0.66, 0.1, 0.38, cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, KIND.OTHER);
      if (out.due()) yield;
    }
  }
  // the fence along the cliff top and the machair
  for (const { i, x } of cellsAround(ctx, 3.2, 0)) {
    const wx = ctx.x0 + x;
    if (xv(X, 'cliff', wx) < 0.5 && xv(X, 'dune', wx) < 0.5) continue;
    const d = Math.min(6.2, xv(X, 'e', wx) - 2), y0 = W.H(wx, d) - 0.1;
    const px = x + (h2(i, 3) - 0.5) * 0.3;
    strut(out, px, y0, -d, px + 0.05, y0 + 1.2, -d, 0.05, [0.32, 0.27, 0.2], 3, 1, KIND.FENCE);
    for (const fy of [0.45, 0.8, 1.1]) strut(out, px, y0 + fy, -d, px + 3.2, y0 + fy, -d, 0.008, [0.36, 0.36, 0.34], 4, 0.9, KIND.FENCE);
    if (out.due()) yield;
  }
  // the dyke along the crofts and the strand
  const seg = 25;
  for (const { i, x } of cellsAround(ctx, seg, 0)) {
    const wx = ctx.x0 + x + seg / 2;
    if (xv(X, 'wall', wx) > 0.5 || xv(X, 'cliff', wx) > 0.5 || xv(X, 'dune', wx) > 0.5) continue;
    const d = 5.6 + 0.3 * noise1(wx / 80, W.ws + 90);
    yield* dyke(ctx, out, (t) => [x + t * seg, d + 0.2 * noise1((ctx.x0 + x + t * seg) / 30, W.ws + 91)], seg, { h: 0.95, salt: (W.ws & 4095) + 7 });
    void i;
  }
}
// Flowers in the turf by the line: on the machair yellow, white, purple and blue, on the cliff tops
// and the sea wall thrift (sea pinks). A chorus: every colour two groups, a flower taking one or
// the other from its place, so on every beat three or so of the eight colours' halves swell.
const FLOWERS = [[0.8, 0.66, 0.08], [0.78, 0.78, 0.74], [0.5, 0.22, 0.58], [0.3, 0.38, 0.72]];
const THRIFT = [0.8, 0.42, 0.56];
function* flowers(ctx, out, W, X, dLo, dHi, per) {
  const L = ctx.length, rng = ctx.rng;
  const n = Math.round(per * L / 100 * Math.sqrt(out.density));
  for (let i = 0; i < n; i++) {
    const x = rng() * L, wx = ctx.x0 + x;
    const e = xv(X, 'e', wx), dune = xv(X, 'dune', wx), croft = xv(X, 'croft', wx), harb = xv(X, 'harb', wx);
    const top = Math.min(dHi, croft > 0.5 ? xv(X, 'shore', wx) - 15 : e - 0.6);
    const d = dLo + rng() * (top - dLo);
    if (d < 5.2 || d > top || harb > 0.5) { rng(); rng(); continue; }
    const thrift = dune < 0.5 && croft < 0.5;
    // flowers grow in drifts, thicker where the machair is best; few in the croft fields
    if (noise2(wx / 14, d / 9, W.ws + 92) < (thrift ? 0.5 : croft > 0.5 ? 0.62 : 0.35)) { rng(); rng(); continue; }
    const ci = thrift ? 0 : Math.floor(noise2(wx / 9, d / 7, W.ws + 93) * 3.99);
    const c = thrift ? THRIFT : FLOWERS[ci];
    const g = (thrift ? 0 : ci * 2) + ((Math.floor(wx / 3) + Math.floor(d / 3)) & 1);
    const y = W.H(wx, d), s = (thrift ? 0.07 : 0.06) * (0.8 + 0.5 * rng()) * Math.max(1, d / 22);
    out(x, y + s * 0.6 + 0.05, -d, s, s * 0.7, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, chorus(thrift ? g + 2 * (Math.floor(wx / 40) & 3) : g));
    if (out.due()) yield;
  }
}
// Marram grass on the dunes at the back of the strand: tufts of stiff blades that sway.
function* marram(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 3, 0)) {
    const r = makeRng(hashInts(W.ws, 701, i));
    const wx = wx0 + 3 * r(), x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    const p0 = xv(X, 'e', wx) + xv(X, 'drop', wx);
    if (xv(X, 'dune', wx) < 0.5) continue;
    const d = p0 + 2 + 22 * r();
    if (!inD(d, dLo, dHi) || noise2(wx / 12, d / 8, W.ws + 94) < 0.35) continue;
    const y0 = W.H(wx, d) - 0.05, nb = 4 + Math.floor(r() * 4), hb = 0.9 + 0.5 * r();
    for (let k = 0; k < nb; k++) {
      const a = (k / nb - 0.5) * 1.2 + (r() - 0.5) * 0.3;
      const c = jitter(k & 1 ? C.marram : [0.62, 0.6, 0.4], r, 0.1);
      swayStrut(out, x, y0, -d, x + Math.sin(a) * hb * 0.5, y0 + hb * (0.8 + 0.3 * r()), -(d + (r() - 0.5) * 0.4), limb(0.05, d), c, 2, y0);
    }
    if (out.due()) yield;
  }
}

// --- the foreshore -----------------------------------------------------------------------------
// Boulders and ledges of grey gneiss on a rocky shore and below the crofts, wet and black at the
// foot, bladder-wrack lying in heaps; on a strand, the tide's wrack line, a stranded fish box, kelp.
const BCELL = 9;
function* foreshore(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, BCELL, 8)) {
    const r = makeRng(hashInts(W.ws, 711, i));
    const wx = wx0 + BCELL * r(), x = wx - ctx.x0;
    const rock = xv(X, 'rock', wx), sh = xv(X, 'shore', wx), e = xv(X, 'e', wx), dr = xv(X, 'drop', wx), dune = xv(X, 'dune', wx), harb = xv(X, 'harb', wx);
    if (harb > 0.5 || rock < 0.3 || dune > 0.5) continue;
    const nB = Math.round(1 + 3 * rock * r());
    for (let k = 0; k < nB; k++) {
      // from the foot of the bank (or the slope) out into the first metres of water
      const f = r(), R = 0.6 + 2.6 * Math.pow(r(), 1.6) + 1.2 * rock * r();
      const foot = e + dr;
      const d = lerp(Math.max(foot + R, sh - 25), sh + 12, f);
      const bx = x + (r() - 0.5) * BCELL;
      if (!inD(d, dLo, dHi) || bx < -R || bx > ctx.length + R) { r(); r(); continue; }
      const y0 = Math.max(SEA - 0.4, W.H(ctx.x0 + bx, d));
      const wet = d > sh - 3;
      facetRock(out, bx, y0, d, R * (1 + 0.5 * r()), R * (0.5 + 0.4 * r()), R * 0.8, { color: wet ? mix3(C.gneiss, C.wetRock, 0.55) : C.gneiss, rng: makeRng(hashInts(W.ws, 712, i, k)), n: 120, lichen: wet ? 0 : 0.6, moss: 0, slab: 0.5 });
      if (out.due()) yield;
      // bladder-wrack round the foot of the rocks in the tide
      if (d > sh - 14) for (let j = 0; j < 3; j++) out(bx + (r() - 0.5) * R * 2.4, y0 + 0.12, -(d - R * 0.6 + (r() - 0.5)), 0.45 * R, 0.12, 0.35 * R, 0.24, 0.2, 0.08, 1, 0, 0, 0, 1, KIND.GROUND);
      // the swell breaking on the outer ones
      if (d > sh - 1) {
        const mv = grove(((i >> 1) & 1) * 2 + (k & 1));
        out(bx, SEA + 0.3, -(d - R * 0.7), R * 1.1, 0.3, 0.6, C.foam[0], C.foam[1], C.foam[2], 1, 0, 0, 0, 1, KIND.OTHER, mv);
        if (r() < 0.3) out(bx, SEA + R * 0.9 + 0.8, -(d - R * 0.3), R * 0.9 + 0.6, R * 0.6 + 0.4, 0.8, 0.8, 0.8, 0.8, 0.3, 0, 0, 0, 1, KIND.OTHER, V);
      } else r();
    }
    if (out.due()) yield;
  }
}
// The tide's line on the strand: kelp and wrack in a thin dark broken line, a fish box now and then.
function* wrackLine(ctx, out, W, X, dLo, dHi) {
  const L = ctx.length;
  let x = 0;
  while (x < L) {
    const wx = ctx.x0 + x;
    const st = 0.7;
    if (xv(X, 'dune', wx) > 0.5) {
      const sh = xv(X, 'shore', wx), bw = xv(X, 'beachW', wx);
      const d = sh - bw * (0.35 + 0.1 * noise1(wx / 60, W.ws + 95));
      if (inD(d, dLo, dHi) && noise1(wx / 4, W.ws + 96) > 0.45) {
        const y = W.H(wx, d) + 0.06;
        out(x, y, -d, st * 0.8, 0.07, 0.5 + 0.6 * noise1(wx / 2, W.ws + 97), 0.2, 0.17, 0.1, 1, 0, 0, 0, 1, KIND.GROUND);
      }
    }
    x += st;
    if (out.due()) yield;
  }
}

// --- what stands in the turf -------------------------------------------------------------------
// The first sixty metres of the crofts and the cliff tops were a plain green carpet. Now rushes
// stand in it in clumps (stiff dark stems with brown flower tufts; they sway), thick where the
// ground is boggy and thin elsewhere, and knobs of grey gneiss break through it, lichened, with a
// dark foot. From world cells, so both bands draw their own share of the same things.
const TURFCELL = 5;
function* turfThings(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, TURFCELL, 3)) {
    const r = makeRng(hashInts(W.ws, 741, i));
    for (let k = 0; k < 4; k++) {
      const wx = wx0 + TURFCELL * r(), x = wx - ctx.x0, u = r(), v = r(), w = r();
      if (x < -2 || x > ctx.length + 2) continue;
      const croft = xv(X, 'croft', wx), cliff = xv(X, 'cliff', wx);
      if ((croft < 0.5 && cliff < 0.5) || xv(X, 'harb', wx) > 0.5 || xv(X, 'dune', wx) > 0.5) continue;
      const top = Math.min(64, croft > 0.5 ? xv(X, 'shore', wx) - 16 : xv(X, 'e', wx) - 1.6);
      const d = 7.5 + (top - 7.5) * u;
      if (top < 10 || !inD(d, dLo, dHi)) continue;
      const y0 = W.H(wx, d), bog = noise2(wx / 20, d / 16, W.ws + 63), knoll = noise2(wx / 33, d / 21, W.ws + 77);
      if (k === 3) {
        // an outcrop: a low knob or two of gneiss
        if (v > 0.25 + 0.6 * smooth(0.45, 0.7, knoll)) continue;
        const R = 0.7 + 1.5 * w * w;
        facetRock(out, x, y0 - 0.2 * R, d, R * (1.1 + 0.5 * v), R * 0.8, R * 0.8, { color: C.gneiss, rng: makeRng(hashInts(W.ws, 742, i)), n: Math.round(150 + 110 * R), lichen: 0.7, moss: 0.25, slab: 0.3 });
        out(x, y0 + 0.06, -(d - R * 0.7), R * 1.3, 0.05, R * 0.4, 0.1, 0.15, 0.07, 0.8, 0, 0, 0, 1, KIND.GROUND);
      } else {
        if (v > 0.42 + 0.55 * smooth(0.5, 0.75, bog)) continue;
        // a clump of rushes
        const hb = (0.85 + 0.6 * w) * (1 + 0.012 * Math.min(d, 60)), rr = limb(0.03, d * 1.3), nc = 1 + Math.floor(w * 17 % 3);
        for (let q = 0; q < nc; q++) {
          const cx = x + (q ? (h2(i * 11 + k, q) - 0.5) * 1.8 : 0), cz = -(d + (q ? (h2(i * 11 + k, q + 9) - 0.5) * 1.2 : 0)), id = i * 7 + k + q * 131;
          const hq = hb * (q ? 0.7 + 0.25 * h2(id, 3) : 1), nb = 9 + Math.floor(h2(id, 4) * 5);
          const base = mul3(C.rush, 0.45);
          out(cx, y0 + 0.14, cz, 0.3 + 0.1 * w, 0.15, 0.24, base[0], base[1], base[2], 1, 0, 0, 0, 1, KIND.GROUND);
          for (let b = 0; b < nb; b++) {
            const a = ((b + 0.5) / nb - 0.5) * 0.8 + (h2(id, b) - 0.5) * 0.2, hh = hq * (0.7 + 0.4 * h2(id, b + 20));
            const tx = cx + Math.sin(a) * hh * 0.6, ty = y0 + hh, tz = cz + (h2(id, b + 40) - 0.5) * 0.5;
            const c = mul3(b & 1 ? [0.2, 0.27, 0.12] : [0.29, 0.36, 0.16], 0.8 + 0.4 * h2(id, b + 60));
            swayStrut(out, cx + Math.sin(a) * 0.15, y0 + 0.05, cz, tx, ty, tz, rr, c, 2, y0);
            if (b % 3 === 0) swayStrut(out, cx + Math.sin(a) * hh * 0.43, y0 + hh * 0.72, tz, cx + Math.sin(a) * hh * 0.52, y0 + hh * 0.86, tz, rr * 1.9, [0.2, 0.16, 0.09], 1, y0);
          }
        }
      }
      if (out.due()) yield;
    }
  }
}

// --- life --------------------------------------------------------------------------------------
// Sheep everywhere there is grass (the crofts, the cliff tops, the machair), in loose flocks; now
// and then Highland cattle on the machair; seals on the skerries and the rocks; people and dogs on
// the strand and the shore.
const LCELL = 8;
function* life(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, LCELL, 4)) {
    const r = makeRng(hashInts(W.ws, 721, i));
    const wx = wx0 + LCELL * r(), x = wx - ctx.x0;
    if (x < -3 || x > ctx.length + 3) continue;
    const xi = xAt(W, wx);
    const flock = noise1(wx / 140, W.ws + 98);
    const u = r();
    // sheep: the grassy top or the croft slopes
    const grassTo = xi.croft > 0.5 ? xi.shore - 14 : xi.harb > 0.5 ? 0 : xi.e - 1.5;
    const pS = (xi.croft * 0.9 + xi.cliff * 0.6 + xi.dune * 0.35 + xi.rock * 0.2) * smooth(0.22, 0.5, flock);
    if (u < pS && grassTo > 22) {
      const n = 1 + Math.floor(r() * 3.5);
      for (let k = 0; k < n; k++) {
        const d = 20 + (grassTo - 20) * Math.pow(r(), 0.8), sx = x + (r() - 0.5) * LCELL;
        if (inD(d, dLo, dHi) && sx >= 0 && sx < ctx.length) sheep(out, sx, W.H(ctx.x0 + sx, d), d, r, { lamb: r() < 0.2 });
        else { r(); r(); r(); r(); r(); }
      }
    } else if (u < pS + 0.02 * xi.dune && xi.dune > 0.5) {
      // Highland cattle on the strand, below the dunes
      const d = xi.e + xi.drop + 12 + (xi.beachW - 30) * r();
      if (inD(d, dLo, dHi)) cow(out, x, W.H(wx, d), d, r);
    } else if (u > 0.97 && xi.dune > 0.5) {
      // a walker on the strand, often with a dog
      const d = xi.shore - 4 - (xi.beachW * 0.6) * r();
      if (inD(d, dLo, dHi)) {
        yield* person(out, x, W.H(wx, d), d, r, { walk: true, hat: r() < 0.3 ? [0.6, 0.14, 0.1] : null });
        if (r() < 0.6) dog(out, x + 2 + 2 * r(), W.H(wx + 3, d + 1), d + 1, r);
      }
    } else if (u > 0.985 && (xi.rock > 0.5 || xi.croft > 0.5)) {
      // someone at the shore: gathering wrack, fishing from the rocks
      const d = xi.shore - 3 - 6 * r();
      if (inD(d, dLo, dHi)) yield* person(out, x, W.H(wx, d), d, r, { cloth: r() < 0.5 ? CLOTH[0] : CLOTH[1] });
    }
    if (out.due()) yield;
  }
}

// --- crofts ------------------------------------------------------------------------------------
// The crofting township: long strips running down to the shore, a drystone dyke between them, a
// house on some (white, slate or thatch, peat smoke), its peat stack, a haycock or two, washing out,
// now and then the roofless ruin of an older house.
const CROFTW = 52;
function croftCell(W, i) {
  return cache(W, 'cr', i, () => {
    const r = makeRng(hashInts(W.ws, 731, i));
    const wx0 = i * CROFTW + (r() - 0.5) * 10, wx1 = (i + 1) * CROFTW;
    const xi = xinfo(W, wx0 + CROFTW / 2);
    if (xi.croft < 0.5 || xi.harb > 0.5) return null;
    const c = { i, wx0, wx1, dyke: r() < 0.8, house: null, ruin: null, hay: [], seed: hashInts(W.ws, 732, i) };
    if (r() < 0.55) {
      const d = 22 + (Math.min(70, xi.shore - 40) - 22) * r();
      c.house = { wx: wx0 + 12 + (CROFTW - 24) * r(), d, w: 8 + 3 * r(), dep: 5.5 + r(), h: 2.6 + 0.6 * r(), thatch: r() < 0.22, yaw: (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.5, wall: WALLS[Math.floor(r() * WALLS.length)], roof: ROOFS[Math.floor(r() * ROOFS.length)], doorK: Math.floor(r() * 5), smoke: r() < 0.7 ? 1 + Math.floor(r() * 2) : 0, wash: r() < 0.35, seed: hashInts(W.ws, 733, i) };
      c.house.roofH = c.house.thatch ? 2.6 : 2.1 + 0.6 * r();
      if (c.house.thatch) c.house.roof = C.thatch;
      c.house.storeys = !c.house.thatch && r() < 0.3 ? 2 : 1;
      if (c.house.storeys === 2) c.house.h = 5.2;
    } else if (r() < 0.35) {
      const d = 30 + (Math.min(110, xi.shore - 30) - 30) * r();
      c.ruin = { wx: wx0 + 10 + (CROFTW - 20) * r(), d, w: 8 + 3 * r(), dep: 5 + r(), h: 2.2, roofH: 2.4, yaw: (r() - 0.5) * 1.2, wall: C.stone, roof: C.stone, ruin: true, seed: hashInts(W.ws, 734, i) };
    }
    const nh = r() < 0.4 ? 1 + Math.floor(r() * 3) : 0;
    for (let k = 0; k < nh; k++) c.hay.push({ wx: wx0 + 6 + (CROFTW - 12) * r(), d: 30 + (xi.shore - 60) * r() });
    return c;
  });
}
function* crofts(ctx, out, W, X, dLo, dHi, night) {
  for (const { i } of cellsAround(ctx, CROFTW, 30)) {
    const c = croftCell(W, i);
    if (!c) continue;
    const r = makeRng(c.seed);
    // the dyke at the cell's west end, from the line's dyke down to the shore
    if (c.dyke) {
      const x = c.wx0 - ctx.x0;
      if (x > -2 && x < ctx.length + 2) {
        const sh = xAt(W, c.wx0).shore - 10;
        const a = Math.max(dLo, 8), b = Math.min(dHi, sh);
        if (b > a + 2) yield* dyke(ctx, out, (t) => [x + 2.5 * noise1((a + t * (b - a)) / 40, c.i), a + t * (b - a)], b - a, { h: 1.25, salt: c.i & 4095 });
      }
    }
    const hs = c.house;
    if (hs && inD(hs.d, dLo, dHi) && inX(ctx, hs.wx, 15)) {
      const x = hs.wx - ctx.x0, g = croftGroup(hs.wx);
      const o = { ...hs, rng: makeRng(hs.seed), night, nMax: houseMax(out) };
      yield* cottage(ctx, tagOut(out, grove(g)), x, hs.d, o);
      // its peat stack beside it, and washing out
      const pr = makeRng(hs.seed + 1);
      yield* peatStack(ctx, out, x + (pr() < 0.5 ? -1 : 1) * (hs.w / 2 + 3 + 2 * pr()), hs.d + 2 + 3 * pr(), pr);
      if (hs.wash) washing(out, x + (pr() - 0.5) * 6, W.H(hs.wx, hs.d - 7), hs.d - 7, pr);
    }
    const rn = c.ruin;
    if (rn && inD(rn.d, dLo, dHi) && inX(ctx, rn.wx, 15)) yield* cottage(ctx, out, rn.wx - ctx.x0, rn.d, { ...rn, rng: makeRng(rn.seed), night: false, nMax: houseMax(out) });
    for (const hy of c.hay) {
      if (!inD(hy.d, dLo, dHi) || !inX(ctx, hy.wx, 3)) continue;
      haycock(out, hy.wx - ctx.x0, W.H(hy.wx, hy.d), hy.d, r);
    }
    if (out.due()) yield;
  }
}
// The most splats one house may take in this band (see cottage): about 2,100 by the line at 600k
// and 1,650 in the near band, half that on a phone. The same for every chunk of a band.
const houseMax = (out) => (out.ctx && out.ctx.layer === 'trackside' ? 2600 : 1500) * out.density;
// Cottages answer the beat in turns: houses take groups 1 and 3 by their place, so neighbours
// alternate (the foam has 0 to 3 as well, so a beat always lights some of each).
const croftGroup = (wx) => 1 + 2 * (Math.floor(wx / CROFTW) & 1);

// --- gorse, hawthorns, fuchsia -----------------------------------------------------------------
// The few woody things on this coast, and the ones that answer the beat in turns: gorse in dark
// cushions starred with yellow on the cliff tops and the rough ground (groups 0 and 2, by place),
// hawthorns crouched and swept landward by the wind by the dykes and the houses (1 and 3), fuchsia
// hedges red with flowers in the village gardens (0 and 2). Every splat of a bush takes its group.
const SHRUBCELL = 11;
function* shrubs(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, SHRUBCELL, 6)) {
    const r = makeRng(hashInts(W.ws, 781, i));
    const wx = wx0 + SHRUBCELL * r(), x = wx - ctx.x0;
    if (x < -4 || x > ctx.length + 4) continue;
    const xi = xAt(W, wx);
    if (xi.dune > 0.5) continue;
    const top = xi.croft > 0.5 ? xi.shore - 16 : xi.harb > 0.5 ? xi.e + xi.drop + 30 : xi.e - 2;
    const d = 12 + (top - 12) * r();
    if (top < 16 || !inD(d, dLo, dHi)) continue;
    const u = r(), patch = noise1(wx / 90, W.ws + 99);
    const y0 = W.H(wx, d);
    const s = Math.max(0.1, detail(out, d, 1.2));
    if (xi.harb > 0.5) {
      if (u > 0.5 || d < xi.e + xi.drop) continue;
      // fuchsia: a long hedge, dark leaves and red bells. (It was 4 to 8 m long and 1.5 m high with
      // a third of it red: from the line, nine metres up, a flat red-dotted patch on the lawn. Now
      // head-high and twice as long, dark at the foot and lit along the top, the bells a sprinkle.)
      const g = 2 * (Math.floor(wx / 30) & 1), o = tagOut(out, grove(g));
      const L = 8 + 7 * r(), Hh = 2.1 + 0.5 * r();
      const n = clamp(Math.round(L * (Hh + 1) * 3 / (s * s)), 16, 420);
      for (let k = 0; k < n; k++) {
        const v = Math.sqrt(r());
        const fx = x + (r() - 0.5) * L, fy = y0 + 0.15 + Hh * v * (0.85 + 0.15 * noise1((wx + fx - x) / 2.3, W.ws + 97)), fd = d + (r() - 0.5) * 1.3 * (1.15 - 0.5 * v);
        const red = r() < 0.13 && v > 0.3;
        const c = red ? [0.74, 0.1, 0.18] : jitter(mul3([0.15, 0.26, 0.1], 0.6 + 0.6 * v), r, 0.14);
        o(fx, fy, -fd, s * (red ? 0.55 : 1), s * (red ? 0.7 : 0.8), s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE);
      }
    } else if (u < 0.75 * smooth(0.25, 0.55, patch) * (xi.cliff + xi.rock * 0.8 + xi.croft * 0.5)) {
      // gorse
      const g = 2 * (Math.floor(wx / 23) & 1), o = tagOut(out, grove(g));
      const w = 1.6 + 1.6 * r(), h = 1.1 + 0.6 * r();
      const n = clamp(Math.round(w * h * 4 / (s * s)), 8, 320);
      for (let k = 0; k < n; k++) {
        let ux = r() * 2 - 1, uy = r(), uz = r() * 2 - 1;
        const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
        const rad = Math.pow(r(), 0.3);
        const flower = r() < 0.16 && uy > 0.2;
        let c = flower ? [0.8, 0.68, 0.1] : shade([0.13, 0.2, 0.08], ux, uy, uz, 0.6, 0.55);
        c = jitter(c, r, 0.12);
        o(x + ux * w * 0.5 * rad, y0 + uy * h * rad, -(d - uz * w * 0.4 * rad), s * (flower ? 0.7 : 1), s * 0.8, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE);
        if (out.due()) yield;
      }
    } else if (u > 0.93 && (xi.croft > 0.5 || xi.rock > 0.5)) {
      // a hawthorn, crouched and swept by the wind off the sea (toward the window and along the line)
      const g = 1 + 2 * (Math.floor(wx / 37) & 1), o = tagOut(out, grove(g));
      const H = 3 + 1.5 * r(), lean = 0.5 + 0.3 * r();
      const tc = [0.24, 0.2, 0.16];
      strutM(o, x, y0 - 0.2, -d, x + lean * 0.4 * H, y0 + H * 0.55, -(d - lean * 0.6 * H), limb(0.14, d), tc, 3, KIND.TREE);
      const cx = x + lean * 0.5 * H, cy = y0 + H * 0.62, cd = d - lean * 0.75 * H;
      const n = clamp(Math.round(H * H * 3 / (s * s)), 10, 380);
      for (let k = 0; k < n; k++) {
        let ux = r() * 2 - 1, uy = r() * 2 - 1, uz = r() * 2 - 1;
        const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
        const rad = Math.pow(r(), 0.35);
        const c = jitter(shade(r() < 0.1 ? [0.6, 0.58, 0.5] : [0.18, 0.26, 0.1], ux, uy, uz, 0.58, 0.55), r, 0.12);
        // a flat, wind-cut crown, drawn out landward and along the line
        o(cx + ux * H * 0.55 * rad, cy + uy * H * 0.22 * rad, -(cd - uz * H * 0.45 * rad), s, s * 0.8, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE);
        if (out.due()) yield;
      }
    }
    if (out.due()) yield;
  }
}

// --- the harbour -------------------------------------------------------------------------------
// One to a harbour stretch, at its middle: a stone pier running out from the quay, a breakwater of
// tumbled rock with a wall along its top turning across the harbour mouth, a beacon on its end;
// creel boats afloat in the basin and at the pier, small boats drawn up on the slip, creels and
// fish boxes on the quay; along the shore a row of cottages painted in colours, the pub with its
// board, a white church on the slope above; lamps along the quay and the breakwater (they chase).
const HARB_FRONTS = [[0.8, 0.78, 0.74], [0.78, 0.66, 0.24], [0.62, 0.76, 0.78], [0.78, 0.5, 0.5], [0.42, 0.56, 0.7], [0.8, 0.72, 0.56], [0.55, 0.7, 0.5]];
function harbourSite(W, i) {
  return cache(W, 'hb', i, () => {
    if (secType(W, i) !== HARBOUR) return null;
    const r = makeRng(hashInts(W.ws, 741, i));
    const a = secEnd(W, i), b = secEnd(W, i + 1);
    const wx = (a + b) / 2 + (r() - 0.5) * 200;
    const xi = xinfo(W, wx);
    const h = { i, wx, shore: xi.shore, e: xi.e, pierLen: 55 + 45 * r(), bwDir: r() < 0.5 ? -1 : 1, bwLen: 90 + 70 * r(), seed: hashInts(W.ws, 742, i), houses: [], boats: [] };
    // three rows: two on the flat below the bank, facing the line, and one along the quay road
    // (but not in front of the basin, which the window must see over the roofs)
    for (const row of [0, 1, 2]) {
      let x = wx - 170 - 40 * r();
      while (x < wx + 170 + 40 * r()) {
        const w = 7 + 3 * r();
        const xx = xinfo(W, x);
        const d = row === 2 ? xx.shore - 12 - 3 * r() : row === 0 ? 24 + 8 * r() : 42 + 10 * r();
        const keep = row === 2 ? Math.abs(x - wx) > 75 && r() < 0.9 : row === 0 ? r() < 0.7 : r() < 0.4;
        if (keep) {
          const pub = row === 0 && !h.pub && Math.abs(x - wx) < 80 && r() < 0.4;
          if (pub) h.pub = true;
          h.houses.push({ wx: x + w / 2, d, w: pub ? 12 : w, dep: 6 + r(), h: pub ? 5.4 : r() < 0.35 ? 5.2 : 2.7, storeys: pub ? 2 : 0, yaw: (r() - 0.5) * 0.12, wall: row !== 1 ? HARB_FRONTS[Math.floor(r() * HARB_FRONTS.length)] : WALLS[Math.floor(r() * WALLS.length)],
            roof: ROOFS[Math.floor(r() * 3)], doorK: Math.floor(r() * 5), smoke: r() < 0.5 ? 1 : 0, sign: pub, seed: hashInts(W.ws, 743, i, Math.floor(x)) });
          const hh = h.houses[h.houses.length - 1];
          hh.roofH = 2.2 + 0.4 * r();
          if (hh.h > 4) hh.storeys = 2;
        }
        x += w + 3 + 8 * r();
      }
    }
    h.church = { wx: wx + (r() < 0.5 ? -1 : 1) * (190 + 60 * r()), d: 30 + 15 * r() };
    // boats in the basin, at the pier and on the slip
    const nb = 3 + Math.floor(r() * 5);
    for (let k = 0; k < nb; k++) h.boats.push({ wx: wx + h.bwDir * (12 + (h.bwLen - 20) * r()), d: h.shore + 12 + (h.pierLen - 20) * r(), seed: hashInts(W.ws, 744, i, k) });
    return h;
  });
}
function* harbour(ctx, out, W, X, dLo, dHi, night) {
  const i0 = secAt(W, ctx.x0 - 300), i1 = secAt(W, ctx.x0 + ctx.length + 300);
  for (let i = i0; i <= i1; i++) {
    const h = harbourSite(W, i);
    if (!h) continue;
    if (!inX(ctx, h.wx, 520)) continue;
    const r = makeRng(h.seed);
    const px = h.wx - ctx.x0, yq = SEA + 2.4;
    const s = (d) => Math.max(0.16, detail(out, d, 1.1));
    const stoneAt = (a, b, nx, nz) => { const c = faceTone(mix3(C.stone, C.gneissDark, 0.3 * h2(Math.floor(a * 40), Math.floor(b * 6))), nx, nz); return b < 0.25 ? mix3(c, C.wetRock, 0.7) : c; };
    // the cottages, the pub and the church first: they are the village, and what comes after them
    // (the pier, the quay's clutter, the boats, the breakwater) is what may run short
    for (const hs of h.houses) {
      if (!inD(hs.d, dLo, dHi) || !inX(ctx, hs.wx, 12)) continue;
      const g = 1 + 2 * (Math.floor(hs.wx / 11) & 1);
      yield* cottage(ctx, tagOut(out, grove(g)), hs.wx - ctx.x0, hs.d, { ...hs, rng: makeRng(hs.seed), night, nMax: houseMax(out) });
    }
    const ch = h.church;
    if (inD(ch.d, dLo, dHi) && inX(ctx, ch.wx, 20)) yield* church(ctx, tagOut(out, grove(0)), ch.wx - ctx.x0, ch.d, { color: C.harl, roof: C.slateRoof, rng: makeRng(h.seed + 9), h: 13 });
    // the pier: two walls, the deck, bollards and lamps
    const d0 = h.shore - 3, d1 = h.shore + h.pierLen, pw = 7;
    if (d1 > dLo && d0 < dHi && inX(ctx, h.wx, 10)) {
      const da = Math.max(d0, dLo - 4), db = Math.min(d1, dHi + 4), sm = s((da + db) / 2);
      for (const sg of [-1, 1]) yield* panel(out, [px + sg * pw / 2, SEA - 1, -da], [0, 0, -1], [0, 1, 0], db - da, yq - SEA + 1, sm, (a, b) => stoneAt(a, b, sg, 0), KIND.BUILDING, r, ST);
      yield* panel(out, [px - pw / 2, yq, -da], [0, 0, -1], [1, 0, 0], db - da, pw, sm, (a, b) => mul3(C.quay, 0.92 + 0.12 * h2(Math.floor(a * 30), Math.floor(b * 4))), KIND.BUILDING, r, ST);
      for (let dd = Math.ceil(da / 12) * 12; dd < db; dd += 12) {
        for (const sg of [-1, 1]) out(px + sg * (pw / 2 - 0.4), yq + 0.35, -dd, 0.22, 0.35, 0.22, 0.12, 0.12, 0.13, 1, 0, 0, 0, 1, KIND.OTHER, ST);
        if ((dd / 12) % 2 === 0) {
          strut(out, px + 2.6, yq, -dd, px + 2.6, yq + 4.5, -dd, limb(0.07, dd), [0.25, 0.27, 0.3], 3, 1, KIND.MAST);
          if (night) { out(px + 2.6, yq + 4.6, -dd, 0.14, 0.14, 0.14, 1, 0.82, 0.5, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE); out(px + 2.6, yq + 4.6, -(dd - 0.05), 0.7, 0.7, 0.3, 1, 0.82, 0.5, 0.18, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE); }
        }
      }
      // creels on the pier, a man at them
      const cr = makeRng(h.seed + 5);
      const cd = h.shore + 10 + (h.pierLen - 20) * cr();
      if (inD(cd, dLo, dHi)) { yield* creelStack(out, px - 2.5, yq, cd, cr); yield* person(out, px + 1, yq, cd + 2, cr, { cloth: CLOTH[0] }); }
    }
    // the breakwater: a mound of rock along the line from the pier's end, a wall on its top
    const bd = d1 + 2, bx0 = Math.min(h.wx, h.wx + h.bwDir * h.bwLen), bx1 = Math.max(h.wx, h.wx + h.bwDir * h.bwLen);
    if (inD(bd, dLo - 10, dHi + 10) && bx1 > ctx.x0 - 10 && bx0 < ctx.x0 + ctx.length + 10) {
      const sb = s(bd);
      for (let wx = bx0; wx < bx1; wx += 3.2) {
        const x = wx - ctx.x0;
        if (x < -4 || x > ctx.length + 4) continue;
        const rr = makeRng(hashInts(h.seed, Math.floor(wx)));
        // tumbled rock on the seaward and harbour faces (their splats scale with the budget: at a
        // fixed forty a rock the breakwater alone took half a phone's near chunk)
        for (let k = 0; k < 2; k++) {
          const R = 1.4 + 1.2 * rr();
          facetRock(out, x + (rr() - 0.5) * 2, SEA - 0.5, bd + (k ? 4 : -3) + (rr() - 0.5) * 2, R * 1.2, R * 0.9 + 1.4, R, { color: mix3(C.gneiss, C.gneissDark, rr() * 0.5), rng: rr, n: Math.max(10, Math.round(34 * out.density)), seat: false });
        }
        // the wall on top (two courses and a coping), facing the window
        out(x, yq + 0.2, -bd, 1.9, 0.8, 1.2, ...faceTone(C.stone, 0, 1), 1, 0, 0, 0, 1, KIND.BUILDING, ST);
        out(x, yq + 1.25, -bd, 1.9, 0.15, 1.3, 0.58, 0.56, 0.52, 1, 0, 0, 0, 1, KIND.BUILDING, ST);
        // foam on the seaward side, answering the kick by stretches
        if (rr() < 0.7) out(x, SEA + 0.4, -(bd + 6), 2.2, 0.4, 1.2, C.foam[0], C.foam[1], C.foam[2], 1, 0, 0, 0, 1, KIND.OTHER, grove(2 * (Math.floor(wx / 24) & 1)));
        if (night && Math.floor(wx / 3.2) % 6 === 0) { out(x, yq + 2.4, -bd, 0.13, 0.13, 0.13, 1, 0.84, 0.52, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE); out(x, yq + 2.4, -(bd - 0.05), 0.7, 0.7, 0.3, 1, 0.84, 0.52, 0.18, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE); }
        if (out.due()) yield;
      }
      // the beacon at its end: a short white tower with a green light
      const ex = h.wx + h.bwDir * h.bwLen - ctx.x0;
      if (ex > -3 && ex < ctx.length + 3) {
        for (let k = 0; k < 6; k++) out(ex, yq + 1.4 + k * 0.5, -bd, 0.8, 0.3, 0.8, 0.8, 0.8, 0.78, 1, 0, 0, 0, 1, KIND.BUILDING, ST);
        out(ex, yq + 4.6, -bd, 0.35, 0.35, 0.35, 0.2, 1, 0.4, 1, 0, 0, 0, 1, KIND.LIGHT);
        if (night) out(ex, yq + 4.6, -(bd - 0.1), 1.6, 1.6, 0.6, 0.2, 1, 0.4, 0.2, 0, 0, 0, 1, KIND.LIGHT);
      }
    }
    // the quay front: its edge, lamps chasing along it, boxes and small boats drawn up
    for (let wx = Math.ceil((h.wx - 200) / 16) * 16; wx < h.wx + 200; wx += 16) {
      const x = wx - ctx.x0;
      if (x < -1 || x >= ctx.length + 1) continue;
      const sh = xAt(W, wx).shore, d = sh - 2.5;
      if (!inD(d, dLo, dHi)) continue;
      strut(out, x, yq - 0.1, -d, x, yq + 4.2, -d, limb(0.07, d), [0.24, 0.26, 0.28], 3, 1, KIND.MAST);
      if (night) { out(x, yq + 4.3, -d, 0.14, 0.14, 0.14, 1, 0.82, 0.5, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE); out(x, yq + 4.3, -(d - 0.05), 0.8, 0.8, 0.3, 1, 0.82, 0.5, 0.2, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE); }
      const rr = makeRng(hashInts(h.seed, wx, 7));
      const u = rr();
      if (u < 0.35) dinghy(out, x + 5, yq, sh - 6, rr, true);
      else if (u < 0.6) yield* creelStack(out, x + 3, yq, sh - 5, rr);
      else if (u < 0.75) yield* person(out, x + 6, yq, sh - 5, rr, {});
      if (out.due()) yield;
    }
    // the boats in the basin
    for (const b of h.boats) {
      if (!inD(b.d, dLo, dHi) || !inX(ctx, b.wx, 12)) continue;
      const br = makeRng(b.seed);
      if (br() < 0.75) yield* creelBoat(ctx, out, b.wx - ctx.x0, SEA, b.d, br, night);
      else dinghy(out, b.wx - ctx.x0, SEA, b.d, br, false);
    }
    // orange buoys in the mouth
    for (let k = 0; k < 6; k++) {
      const bx = h.wx + h.bwDir * (h.bwLen + 20 + 40 * r()), bdd = d1 + 10 + 60 * r();
      if (inD(bdd, dLo, dHi) && inX(ctx, bx, 0)) out(bx - ctx.x0, SEA + 0.25, -bdd, 0.35, 0.3, 0.35, 0.8, 0.4, 0.08, 1, 0, 0, 0, 1, KIND.OTHER, ST);
    }
  }
}

// --- the lighthouse ------------------------------------------------------------------------------
// One every few kilometres where the coast is rocky, cliffed or crofted: a white tower on its own
// low headland (a crag with a flat top), the black lantern and gallery, the keepers' cottages and
// their walled yard beside it. Its lamp is a light tagged MOVE.CHASE: once every two beats it
// flares, as a lighthouse flashes. At dusk and by night it throws a beam: pale light drawn out
// either side of the lamp, centred on it so the whole beam flares with it.
const LHCELL = 3600;
function lighthouseSite(W, i) {
  return cache(W, 'lh', i, () => {
    const r = makeRng(hashInts(W.ws, 751, i));
    const wx = (i + 0.25 + 0.5 * r()) * LHCELL;
    const xi = xinfo(W, wx);
    if (xi.dune > 0.4 || xi.harb > 0.3 || r() > 0.85) return null;
    const b = 60 + 50 * r(), a = 26 + 12 * r();
    const P = { wx, d: Math.max(xi.shore - 4, 55) + b * 0.92, a, b, H: 8 + 4 * r(), dome: 0, taper: 0.06, tilt: 0, lump: 0.45, rock: ROCKS[Math.floor(r() * 3)], birds: 0.2, grass: 0.9, surf: 1, salt: (hashInts(W.ws, 752, i) % 9000) + 1, g: i & 1, top: C.turf };
    return { i, P, tx: wx + (r() - 0.5) * a * 0.6, td: P.d + b * 0.45, TH: 20 + 6 * r(), band: r() < 0.4 ? [0.62, 0.14, 0.1] : r() < 0.5 ? [0.12, 0.12, 0.12] : null, seed: hashInts(W.ws, 753, i) };
  });
}
function* lighthouses(ctx, out, W, dLo, dHi, night, nK) {
  for (const { i } of cellsAround(ctx, LHCELL, 400)) {
    const L = lighthouseSite(W, i);
    if (!L) continue;
    const P = L.P;
    if (P.wx + P.a * 1.3 > ctx.x0 && P.wx - P.a * 1.3 < ctx.x0 + ctx.length && P.d + P.b * 1.2 > dLo && P.d - P.b * 1.2 < dHi) yield* crag(ctx, out, placeCrag(ctx, P), nK * out.density);
    if (inD(L.td, dLo, dHi) && inX(ctx, L.tx, 30)) yield* lighthouse(ctx, out, L.tx - ctx.x0, SEA + P.H * 0.93 - 0.3, L.td, makeRng(L.seed), L, night);
  }
}
function* lighthouse(ctx, out, x, y0, d, r, L, night) {
  const s = Math.max(0.14, detail(out, d, 0.9));
  const H = L.TH, R0 = 2.8, R1 = 2.0;
  const rows = Math.max(8, Math.round(H / (s * 1.3))), cols = Math.max(10, Math.round(2 * Math.PI * R0 / (s * 1.3)));
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows, rr = lerp(R0, R1, t), y = y0 + t * H;
    const bandOn = L.band && t > 0.42 && t < 0.62;
    for (let j = 0; j < cols; j++) {
      const a = (j + 0.5) / cols * Math.PI * 2, nx = Math.sin(a), nz = Math.cos(a);
      if (nz < -0.75) continue;
      let c = bandOn ? L.band : [0.8, 0.8, 0.78];
      c = faceTone(c, nx, nz);
      const q = quatYaw(a);
      out(x + nx * rr, y, -d + nz * rr, Math.PI * rr / cols * 1.35, H / rows * 0.68, 0.08, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.BUILDING, ST);
    }
    if (out.due()) yield;
  }
  // the gallery and rail, the lantern (glazing over a dark frame), the dome and vent
  const gy = y0 + H;
  for (let j = 0; j < 16; j++) {
    const a = (j + 0.5) / 16 * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a);
    out(x + sa * 2.5, gy + 0.1, -d + ca * 2.5, 0.65, 0.14, 0.2, 0.1, 0.1, 0.11, 1, 0, 0, 0, 1, KIND.BUILDING, ST);
    out(x + sa * 2.5, gy + 0.75, -d + ca * 2.5, 0.5, 0.04, 0.04, 0.1, 0.1, 0.11, 1, 0, 0, 0, 1, KIND.BUILDING, ST);
    const gl = night ? [0.95, 0.85, 0.55] : [0.42, 0.48, 0.5];
    out(x + sa * 1.3, gy + 1.25, -d + ca * 1.3, 0.34, 0.8, 0.34, gl[0], gl[1], gl[2], 1, 0, 0, 0, 1, KIND.BUILDING, ST);
    out(x + sa * 1.2, gy + 2.45, -d + ca * 1.2, 0.5, 0.32, 0.5, 0.12, 0.12, 0.12, 1, 0, 0, 0, 1, KIND.BUILDING, ST);
  }
  out(x, gy + 3.0, -d, 0.3, 0.45, 0.3, 0.12, 0.12, 0.12, 1, 0, 0, 0, 1, KIND.BUILDING, ST);
  // the lamp: a light that flares on every other beat (MOVE.CHASE), small by day
  const ly = gy + 1.25, CH = MOVE.CHASE;
  out(x, ly, -(d - 1.2), night ? 0.5 : 0.28, night ? 0.5 : 0.28, 0.3, 1, 0.96, 0.82, 1, 0, 0, 0, 1, KIND.LIGHT, CH);
  if (night) {
    out(x, ly, -(d - 1.3), 2.6, 2.2, 1.0, 1, 0.94, 0.75, 0.3, 0, 0, 0, 1, KIND.LIGHT, CH);
    // the beam: long pale lenses through the lamp, swung a little toward the window
    const yawB = 0.25 + 0.2 * r();
    for (const [len, th, o] of [[95, 1.0, 0.1], [55, 2.0, 0.12], [24, 3.2, 0.16]]) {
      const q = quatYaw(yawB);
      out(x, ly, -(d - 1.4), len, th, th * 0.6, 1, 0.95, 0.8, o, q[0], q[1], q[2], q[3], KIND.LIGHT, CH);
    }
  }
  // the keepers' cottages and their walled yard: a long white row under a dark slate roof. They
  // used to stand on the terrain, which out here is the sea bed, so the whole row was buried inside
  // the crag; now they stand on the crag's top as the tower does. (Their roof was pitched 1.2 m over
  // 7, flat enough to vanish edge-on from the line, level with the crag top; now 2.1 m.)
  if (L.keepers === false) return;
  const kr = makeRng(L.seed + 3);
  const kx = x + (kr() < 0.5 ? -1 : 1) * (9 + 3 * kr()), kd = d - 4 - 4 * kr();
  yield* cottage(ctx, out, kx, kd, { w: 14, dep: 7, h: 3, roofH: 2.1, yaw: 0, wall: C.harl, roof: [0.2, 0.21, 0.24], doorK: 4, smoke: 1, rng: kr, night, seed: L.seed, nMax: houseMax(out) * 1.6, base: y0 - 0.4 });
  for (let k = 0; k < 40; k++) {
    const a = k / 40 * Math.PI * 2, wx2 = x + Math.cos(a) * 16, wd = d + Math.sin(a) * 10;
    if (Math.sin(a) > 0.5) continue;
    out(wx2, y0 + 0.6, -wd, 1.3, 0.6, 0.25, 0.78, 0.78, 0.76, 1, 0, 0, 0, 1, KIND.BUILDING, ST);
  }
}

// --- birds ---------------------------------------------------------------------------------------
// Gannets: big white birds with black wingtips, gliding on long straight wings (FLIGHT.SOAR), and
// out over the water folded into a white streak diving onto a splash (the splash answers the beat).
// Gulls about the harbour and the strand and fulmars stiff-winged along the cliffs, all gliding
// (FLIGHT.SOAR), and now and then a skein of geese low along the shore (a steady beat, within 84 m
// of the line).
//
// A wing is a curve, not a bent stick. The gull used to have two straight pieces a side meeting at
// a sharp elbow, drawn up in a V and dropped in bursts: it read as an angular stick. Now every wing
// is drawn by seabirdWing() from a list of stations from the shoulder to the tip, one short piece
// between each pair, neighbours overlapping and turning by no more than about 20 degrees, thinning
// to the tip, with a thin pale strand along the trailing edge and the hand in its own colour.
//
// How the shader moves it (sparkPatch.js, flight; kit.js FLIGHT): each piece is carried up and down
// by a multiple of its lift, which is its height above rootY. Here the lift is LAM times the piece's
// distance out from the body, so the beat shears the whole wing about the shoulder: the curve keeps
// its shape and only tilts. Worked out for the gull (stations below, LAM 0.45, k the bird's scale):
// drawn, the wing rises from the shoulder to the wrist (0.10 k up at 45% out) and droops to the
// tip (0.01 k below the shoulder), the hand swept back; at the top of a SOAR beat (+1/3 lift) the
// tip is 0.11 k up, a shallow raised gull wing; at the bottom (-1.15 lift) the wrist is 0.09 k and
// the tip 0.39 k below the shoulder, the wing bowed down in a smooth arc 29 degrees below level,
// which is a downstroke. Six pieces a side, 0.12 k long: neighbours then stand 0.06 k further apart
// in height than drawn, inside their overlap (the pieces are 0.11 to 0.05 k thick where they
// join), so the wing bends rather than parting into beads (seen pinned in the CPU preview).
// Why SOAR for the gulls (they were BURST): a gull over a shore spends most of its time gliding on
// the wind, wings held in that crooked arc, with a few slow deep beats now and then, and SOAR is
// exactly that (held as drawn, two slow beats every twelve seconds or so). STEADY (1.7 lift, twice a
// second without pause) is a goose's beat, and its deeper swing would break a curved wing into a
// zig-zag at the bottom of every stroke; BURST snaps between two frames, which is what made the
// old wing look mechanical.
const SB_LAM = 0.45;
// st: stations [forward, up, out] in units of k from the bird's middle (forward is along dir, out is
// across the line, mirrored for the far wing by sg); r0, r1 the thickness at shoulder and tip;
// col(i) the colour of piece i; te the trailing edge's [colour, offset back in k, pieces it runs].
function seabirdWing(out, x, y, z, dir, sg, k, st, r0, r1, col, te, flight, lam = SB_LAM) {
  const mv = MOVE.FLY | ((flight & 3) << 4), n = st.length - 1, o0 = st[0][2];
  const piece = (a, b, i, r, c, back) => {
    const ax = x + dir * (a[0] - back) * k, ay = y + a[1] * k, az = z + sg * a[2] * k;
    const bx = x + dir * (b[0] - back) * k, by = y + b[1] * k, bz = z + sg * b[2] * k;
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
    const q = quatXTo(dx / len, dy / len, dz / len);
    const lift = Math.max(0.02, lam * ((a[2] + b[2]) / 2 - o0) * k);
    out((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, len * 0.62, r, lift / 50, Math.min(c[0], 0.82), Math.min(c[1], 0.82), Math.min(c[2], 0.82), 1, q[0], q[1], q[2], q[3], KIND.OTHER, mv);
  };
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, r = lerp(r0, r1, t);
    piece(st[i], st[i + 1], i, r, col(i), 0);
    if (te && i < te[2]) piece(st[i], st[i + 1], i, r * 0.42, te[0], te[1] * (1 - 0.4 * t));
  }
}
// The stations of each kind of wing, shoulder to tip: [forward, up, out] in k.
const GULL_WING = [[0, 0.02, 0.06], [0.012, 0.065, 0.18], [0.022, 0.095, 0.3], [0.012, 0.1, 0.42], [-0.03, 0.08, 0.54], [-0.09, 0.045, 0.66], [-0.18, -0.01, 0.8]];
const GANNET_WING = [[-0.02, 0.02, 0.08], [-0.035, 0.04, 0.28], [-0.055, 0.055, 0.48], [-0.085, 0.063, 0.68], [-0.13, 0.065, 0.88], [-0.2, 0.058, 1.07], [-0.3, 0.045, 1.26]];
const FULMAR_WING = [[0, 0.01, 0.05], [-0.008, 0.022, 0.19], [-0.02, 0.03, 0.33], [-0.04, 0.028, 0.47], [-0.065, 0.018, 0.6], [-0.1, 0.0, 0.73], [-0.15, -0.03, 0.86]];
function gannet(out, x, y, d, dir, k = 2.4) {
  const K = KIND.OTHER, z = -d, SO = FLIGHT.SOAR, wht = [0.8, 0.8, 0.78], blk = [0.08, 0.08, 0.09];
  // (the body's sigma was 0.48 k: it showed nearly 2 k long against a 2.5 k span)
  flyBody(out, x, y, z, 0.32 * k, 0.075 * k, wht, Q_ID, K, SO);
  flyBody(out, x + dir * 0.4 * k, y + 0.02 * k, z, 0.11 * k, 0.05 * k, [0.8, 0.74, 0.5], Q_ID, K, SO);   // the golden head and the bill
  flyBody(out, x - dir * 0.44 * k, y, z, 0.15 * k, 0.035 * k, wht, Q_ID, K, SO);
  // long, narrow wings held nearly level, swept back from the wrist, the hand black
  // (a shallower beat than the gull's: its pieces are longer, and a deep one would part them)
  const th = Math.max(0.058 * k, 0.0008 * d);
  for (const sg of [-1, 1]) seabirdWing(out, x, y, z, dir, sg, k, GANNET_WING, th, Math.max(0.032 * k, 0.0007 * d), (i) => (i >= 5 ? blk : i === 4 ? [0.42, 0.42, 0.42] : wht), null, SO, 0.28);
}
// A herring gull: white head and body, pale grey back and wings with a white trailing edge and
// black tips; gliding (see above).
function gull(out, x, y, d, dir, k = 2.2) {
  const K = KIND.OTHER, z = -d, SO = FLIGHT.SOAR, wht = [0.8, 0.8, 0.79], grey = [0.6, 0.63, 0.68], blk = [0.07, 0.07, 0.08];
  // (a body sigma of 0.2 k, not 0.3 k: it showed 1.2 k long against a 1.6 k span)
  flyBody(out, x, y, z, 0.2 * k, 0.06 * k, wht, Q_ID, K, SO);
  flyBody(out, x + dir * 0.23 * k, y + 0.025 * k, z, 0.07 * k, 0.05 * k, wht, Q_ID, K, SO);                 // the head
  flyBody(out, x + dir * 0.32 * k, y + 0.018 * k, z, 0.04 * k, 0.016 * k, [0.8, 0.68, 0.12], Q_ID, K, SO);   // the yellow bill
  flyBody(out, x - dir * 0.27 * k, y + 0.01 * k, z, 0.09 * k, 0.03 * k, wht, Q_ID, K, SO);                 // the tail
  const th = Math.max(0.055 * k, 0.0008 * d);
  for (const sg of [-1, 1]) seabirdWing(out, x, y + 0.01 * k, z, dir, sg, k, GULL_WING, th, Math.max(0.024 * k, 0.0006 * d), (i) => (i === 5 ? blk : i === 4 ? mix3(grey, blk, 0.2) : grey), [wht, 0.07, 5], SO);
}
// A fulmar: a stiff-winged grey petrel gliding along the cliffs, wings straight and a little bowed.
function fulmar(out, x, y, d, dir, k = 2.4) {
  const K = KIND.OTHER, z = -d, SO = FLIGHT.SOAR, wht = [0.78, 0.78, 0.76], grey = [0.52, 0.54, 0.56];
  // (a body sigma of 0.17 k, not 0.26 k, and a tail: it was a soft lump as long as a wing)
  flyBody(out, x, y, z, 0.17 * k, 0.06 * k, wht, Q_ID, K, SO);
  flyBody(out, x + dir * 0.2 * k, y + 0.02 * k, z, 0.065 * k, 0.05 * k, wht, Q_ID, K, SO);
  flyBody(out, x - dir * 0.23 * k, y + 0.005 * k, z, 0.08 * k, 0.03 * k, grey, Q_ID, K, SO);
  const th = Math.max(0.05 * k, 0.0008 * d);
  for (const sg of [-1, 1]) seabirdWing(out, x, y, z, dir, sg, k, FULMAR_WING, th, Math.max(0.026 * k, 0.0006 * d), (i) => (i >= 5 ? mul3(grey, 0.7) : grey), null, SO, 0.4);
}
// A barnacle goose in a skein (k 2.5: span 6.25 m as drawn, as before): a slim grey-brown body, the
// black neck stretched out to a pale face, long wings drawn up (flier() below). It was a body
// sigma of 0.42 k, as long as a wing, under two thick round wings.
const GOOSE_FLY = { chord: 0.28, sweep: 0.16, tail: 'short', pose: 'up', up: 0.6, neck: 'long', body: [0.38, 0.34, 0.3], neckC: [0.1, 0.1, 0.1], head: [0.72, 0.7, 0.66], bill: [0.08, 0.08, 0.08], billL: 0.04, tailC: [0.14, 0.13, 0.12], wing: [0.38, 0.34, 0.3], hand: [0.24, 0.22, 0.2], tip: [0.12, 0.11, 0.1] };
function goose(out, x, y, d, dir, k = 2.5) {
  flier(out, x, y, -d, dir, { ...GOOSE_FLY, span: 2.5 * k, len: 1.32 * k }, FLIGHT.STEADY);
}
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
function* birds(ctx, out, W, X, dLo, dHi) {
  for (const { i } of cellsAround(ctx, FLY_CELL_ATL, 30)) {
    const fc = flightCell(i * FLY_CELL_ATL);
    const r = makeRng(hashInts(W.ws, 761, i));
    const u = r();
    const xi = xAt(W, fc.wx);
    const x = fc.wx - ctx.x0;
    if (x < -14 || x > ctx.length + 14) continue;
    if (u < 0.09) {
      // gannets gliding out over the water, one to three together
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const d = clamp(xi.shore + 10 + 70 * r(), 40, 115), y = SEA + 14 + 22 * r();
        if (inD(d, dLo, dHi)) gannet(out, x + (r() - 0.5) * 14, y, d, fc.dir);
      }
    } else if (u < 0.15 + 0.15 * xi.harb + 0.05 * xi.dune) {
      // gulls, a few together, lower
      const n = 1 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) {
        const d = clamp(xi.shore - 20 + 60 * r(), 14, 110), y = W.H(fc.wx, d) + 6 + 14 * r();
        if (inD(d, dLo, dHi)) gull(out, x + (r() - 0.5) * 16, y, d, fc.dir);
      }
    } else if (u < 0.21 && xi.cliff > 0.5) {
      // fulmars along the cliff edge, at the eye's height and below it, over the drop
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const d = xi.e + 6 + 50 * r(), y = SEA + 4 + 10 * r();
        if (inD(d, dLo, dHi)) fulmar(out, x + (r() - 0.5) * 14, y, d, fc.dir);
      }
    } else if (u > 0.992) {
      // a skein of geese low along the shore
      const d = clamp(xi.shore + 10, 30, 70), y = SEA + 18 + 10 * r(), n = 5 + Math.floor(r() * 6);
      if (inD(d, dLo, dHi)) for (let m = 0; m < n; m++) {
        const arm = m === 0 ? 0 : (m % 2 ? 1 : -1), rank = Math.ceil(m / 2);
        goose(out, x - fc.dir * rank * 1.6, y + 0.2 * rank, d + arm * rank * 1.5, fc.dir);
      }
    }
    if (out.due()) yield;
  }
}
const FLY_CELL_ATL = 24;
// Gannets diving: out over the water, a folded bird as a white streak with black tips, head down,
// above the splash it is about to make; the splash is grouped and answers the kick.
function* dives(ctx, out, W, X, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 70, 10)) {
    const r = makeRng(hashInts(W.ws, 771, i));
    if (r() > 0.22) continue;
    const wx = wx0 + 70 * r(), x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    const xi = xAt(W, wx);
    const d = xi.shore + 40 + 1400 * Math.pow(r(), 1.8);
    if (!inD(d, dLo, dHi)) continue;
    const k = 2.4 * Math.max(1, d / 300), mv = grove(Math.floor(wx / 70) & 3);
    // the splash, standing up off the water
    out(x, SEA + 0.6 * k, -d, 0.35 * k, 0.7 * k, 0.3 * k, 0.8, 0.8, 0.8, 0.9, 0, 0, 0, 1, KIND.OTHER, mv);
    out(x, SEA + 0.05, -d, 0.9 * k, 0.05, 0.6 * k, C.foam[0], C.foam[1], C.foam[2], 0.9, 0, 0, 0, 1, KIND.OTHER, mv);
    if (r() < 0.7) {
      // the bird, folded, falling
      const hgt = (3 + 14 * r()) * Math.max(1, d / 300), lean = (r() - 0.5) * 0.5;
      const q = quatXTo(lean, -1, 0);
      out(x - lean * hgt * 0.3, SEA + hgt, -d, 0.55 * k, 0.07 * k, 0.07 * k, 0.8, 0.8, 0.78, 1, q[0], q[1], q[2], q[3], KIND.OTHER, ST);
      out(x - lean * (hgt * 0.3 + 0.6 * k), SEA + hgt + 0.55 * k, -d, 0.12 * k, 0.05 * k, 0.05 * k, 0.08, 0.08, 0.09, 1, q[0], q[1], q[2], q[3], KIND.OTHER, ST);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Life in the sea: seals on the skerries, a pod of dolphins, a basking shark, a whale far out
// ---------------------------------------------------------------------------------------------
// All of it from world cells, drawn by whichever band holds it, each rare enough to be an event.
// Sizes follow the pixel rule (1158 h / d): the seals are twice life size at 40-220 m, the dolphins
// three and a half times at 150-460 m, the whales five times at 650-1150 m, so each is a shape and
// not a speck.

// The height of a crag's drawn top at plan fraction f (0 the middle, 1 the rim) and angle th, and
// where that is: the same sums crag() makes for its top, so a seal lies on the rock and not in it.
function cragTopAt(P, th, f) {
  const { rho, topAt } = cragShape(P);
  const taper = P.taper || 0, r = rho(th) * (1 - taper * 0.8) * f, ct = Math.cos(th), sn = Math.sin(th);
  const ux = ct * r, uz = sn * r;
  const hill = (1 - f * f) * (0.35 + 1.1 * noise2(ux * 2.4 + 5, uz * 2.4 + 5, P.salt + 15)) * (0.75 + 0.5 * noise2(ux * 6 + 1, uz * 6 + 1, P.salt + 16));
  const hy = topAt(th) + (P.dome || 0) * hill * (1 - (P.tilt || 0) * 0.5 * (1 - sn) / 2);
  return { wx: P.wx + P.a * r * ct, d: P.d - P.b * r * sn, y: SEA + hy - 0.1 };
}
// Seals: on about a quarter of the skerries between 40 and 220 m out (those the old layout marked
// for seals, which nothing then drew), a group of three to eight hauled out on the top, on the side
// toward the window, and one or two heads bobbing in the water off it.
function sealColony(W, i, P) {
  return cache(W, 'sc', i, () => {
    if (!P || !P.skerry || !P.seals || P.d < 40 || P.d > 220) return null;
    const r = makeRng(hashInts(W.ws, 901, i));
    if (r() > 0.55) return null;
    const n = 3 + Math.floor(r() * 6), list = [];
    for (let k = 0; k < n; k++) {
      const t = cragTopAt(P, 0.35 + 2.4 * r(), 0.25 + 0.55 * r());
      list.push({ ...t, seed: hashInts(W.ws, 902, i, k) });
    }
    const heads = [];
    const nh = 1 + Math.floor(r() * 2);
    for (let k = 0; k < nh; k++) heads.push({ wx: P.wx + (r() - 0.5) * P.a * 2.6, d: P.d - P.b * (1.3 + 0.5 * r()), seed: hashInts(W.ws, 903, i, k) });
    return { list, heads };
  });
}
function* seals(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, KCELL, 60)) {
    const P = skerry(W, i), C2 = P && sealColony(W, i, P);
    if (!C2) continue;
    for (const sl of C2.list) if (inD(sl.d, dLo, dHi) && inX(ctx, sl.wx, 3)) seal(out, sl.wx - ctx.x0, sl.y, sl.d, makeRng(sl.seed), false, 2.0);
    for (const hd of C2.heads) if (inD(hd.d, dLo, dHi) && inX(ctx, hd.wx, 2)) seal(out, hd.wx - ctx.x0, SEA, hd.d, makeRng(hd.seed), true, 2.8);
    if (out.due()) yield;
  }
}

// A dolphin at one moment of its leap: its body laid along an arc of a circle whose top stands
// above the water, the part of the arc above the water drawn. ph says which part: 0.2 the beak and
// head just out (rising), 0.5 the back arched with the fin up (cresting), 0.8 the fin and the tail
// stock going down. A curved dorsal fin, swept back, where the middle of the back is out of the
// water; white water where the body breaks the surface, and a pale ring. K is the scale (3.5 is
// three and a half times life: a common dolphin two metres long drawn seven, 20 px at 300 m). Dark grey back, a paler
// flank. Every splat is MOVE.RIDE (see the pod below).
function dolphin(out, x, d, dir, ph, K, mv) {
  const z = -d, L = 2.1 * K, Rc = 0.45 * L, al = 0.75, yc = SEA - Rc * Math.cos(al);
  const back = [0.11, 0.12, 0.14], flank = [0.3, 0.32, 0.35];
  const th = (sv) => (ph - sv) * L / Rc;                      // angle from the arc's top of the body point sv
  const at = (sv) => { const t = th(sv); return [x + dir * Rc * Math.sin(t), yc + Rc * Math.cos(t), t]; };
  const girth = (sv) => K * (0.04 + 0.16 * Math.sin(Math.PI * Math.min(1, Math.pow(sv, 0.8) * 1.05)));
  const n = 9;
  for (let k = 0; k < n; k++) {
    const sv = (k + 0.5) / n, [px, py, t] = at(sv);
    if (Math.abs(t) > al + 0.05) continue;
    const g = girth(sv), tx = dir * Math.cos(t), ty = -Math.sin(t);
    const q = quatXTo(tx, ty, 0);
    out(px, py, z, L / n * 0.75, g, g * 0.9, back[0], back[1], back[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, mv);
    // the paler flank toward the window, low on the body
    out(px, py - g * 0.4, z + g * 0.6, L / n * 0.6, g * 0.5, g * 0.4, flank[0], flank[1], flank[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, mv);
  }
  // the dorsal fin at the middle of the back, curved and swept back
  const [fx, fy, ft] = at(0.48);
  if (Math.abs(ft) < al) {
    const nx = dir * Math.sin(ft), ny = Math.cos(ft), bx = -dir * Math.cos(ft), by = Math.sin(ft);   // up from the back, and back along it
    const g = girth(0.48);
    for (let k = 0; k < 3; k++) {
      const h = (k + 0.6) / 3, sw = 0.12 * K * h * h, wd = 0.13 * K * (1 - 0.7 * h);
      out(fx + nx * (g + 0.3 * K * h) + bx * sw, fy + ny * (g + 0.3 * K * h) + by * sw, z, wd, 0.06 * K, 0.03 * K, back[0], back[1], back[2], 1, 0, 0, 0, 1, KIND.OTHER, mv);
    }
  }
  // white water where the body enters and leaves the surface, and the ring spreading round it
  for (const sgn of [-1, 1]) {
    const ex = x + dir * sgn * Rc * Math.sin(al);
    const big = (sgn > 0) === (ph > 0.5);                     // the splash is where it is going in
    const sh = (big ? 0.35 : 0.18) * K;
    out(ex, SEA + sh * 0.6, z, sh * 0.8, sh * 0.7, sh * 0.5, 0.8, 0.8, 0.78, 0.9, 0, 0, 0, 1, KIND.OTHER, mv);
  }
  out(x, SEA + 0.04, z, L * 0.55, 0.03, L * 0.2, 0.62, 0.7, 0.72, 0.65, 0, 0, 0, 1, KIND.OTHER, mv);
}
// Marine cells along the line: in about one cell of five a pod of dolphins in the middle distance,
// in one of twelve a basking shark nearer in; never in a harbour.
const MCELL = 600;
function marineCell(W, i) {
  return cache(W, 'mc', i, () => {
    const r = makeRng(hashInts(W.ws, 911, i));
    const u = r(), wx = (i + 0.2 + 0.6 * r()) * MCELL, dd = r(), n = 3 + Math.floor(r() * 4), seed = hashInts(W.ws, 912, i);
    const xi = xinfo(W, wx);
    if (xi.harb > 0.3) return null;
    if (u < 0.18) return { pod: true, wx, d: clamp(xi.shore + 110 + 320 * dd, 150, 460), n, seed };
    // (the shark wants water the window can see: off a cliff top the near water is under the edge)
    if (u < 0.26) return { shark: true, wx, d: clamp(xi.shore + 60 + 140 * dd + 90 * xi.cliff, 80, 280), seed };
    return null;
  });
}
// A pod: three to six dolphins strung along the line, each at its own stage of the leap, a frozen
// moment (the surface cannot be animated through with the motion classes there are). They travel:
// MOVE.RIDE carries everything in a 24 m cell of the line along it at about a sixth of the train's
// speed, which is a dolphin's travelling speed, the way the cell's parity says. So the pod takes
// every other cell (cells of one parity go the same way), one or two animals to a cell, each within
// 8 m of its cell's middle (the rule for riders), side by side at different distances. Water is
// level, so the carry never lifts anything off the sea.
function* dolphins(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, MCELL, 300)) {
    const M = marineCell(W, i);
    if (!M || !M.pod) continue;
    const r = makeRng(M.seed);
    const c0 = rideCell(M.wx);
    let k = 0, cell = Math.round(M.wx / FLY_CELL_ATL);
    while (k < M.n) {
      const per = 1 + (r() < 0.5 ? 1 : 0);
      for (let j = 0; j < per && k < M.n; j++, k++) {
        const wx = cell * FLY_CELL_ATL + (r() - 0.5) * 6, d = M.d + (j ? 9 + 8 * r() : 0) + (r() - 0.5) * 12, ph = 0.15 + 0.7 * r(), K = 3.2 + 0.6 * r();
        if (inD(d, dLo, dHi) && inX(ctx, wx, 8)) dolphin(out, wx - ctx.x0, d, c0.dir, ph, K, MOVE.RIDE);
      }
      cell += 2;
    }
    if (out.due()) yield;
  }
}
// A basking shark cruising with its mouth at the surface: the tall dorsal fin, the tip of the tail
// fin a few metres behind it swaying out of the water, a pale wake off the snout. Dark grey-brown,
// two and a half times life size, a rider (MOVE.RIDE) inside one cell like the dolphins.
function* sharks(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, MCELL, 300)) {
    const M = marineCell(W, i);
    if (!M || !M.shark) continue;
    const c = rideCell(M.wx), wx = c.wx, d = M.d, dir = c.dir, mv = MOVE.RIDE, K = 2.4;
    if (!inD(d, dLo, dHi) || !inX(ctx, wx, 9)) continue;
    const x = wx - ctx.x0, z = -d, sk = [0.16, 0.15, 0.15];
    // the dorsal fin: a tall, slightly rounded triangle (stacked pieces narrowing upward)
    for (let k = 0; k < 5; k++) {
      const h = (k + 0.5) / 5;
      out(x - dir * 0.25 * K * h, SEA + 0.95 * K * h, z, 0.42 * K * (1 - 0.8 * h) + 0.04, 0.12 * K, 0.04 * K, sk[0], sk[1], sk[2], 1, 0, 0, 0, 1, KIND.OTHER, mv);
    }
    // the tail fin's upper lobe, leaning, 3 m behind
    const tx = x - dir * 3.2 * K, q = quatXTo(-dir * 0.5, 1, 0);
    out(tx, SEA + 0.35 * K, z, 0.42 * K, 0.07 * K, 0.04 * K, sk[0], sk[1], sk[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, mv);
    // the snout's wake: a pale V spreading back, and the dark of the back between, awash
    for (const sg of [-1, 1]) out(x + dir * 1.3 * K, SEA + 0.05, z + sg * 0.5 * K, 1.2 * K, 0.04, 0.12 * K, 0.7, 0.76, 0.76, 0.85, 0, 0, 0, 1, KIND.OTHER, mv);
    out(x - dir * 1.2 * K, SEA + 0.04, z, 2.2 * K, 0.04, 0.25 * K, 0.1, 0.12, 0.13, 0.85, 0, 0, 0, 1, KIND.OTHER, mv);
    out(x + dir * 1.6 * K, SEA + 0.12, z, 0.35 * K, 0.08 * K, 0.3 * K, 0.8, 0.8, 0.78, 0.9, 0, 0, 0, 1, KIND.OTHER, mv);
    if (out.due()) yield;
  }
}
// Far out, very occasionally (a cell in three of 3 km), a whale: a minke's long low back with its
// small hooked fin, the back of a bigger whale rolling with a blow going up off its head (a pale
// plume, MOVE.VAPOUR, so it billows), or a humpback's fluke lifted as it dives, water streaming off
// it. Five times life size at 650-1150 m (a minke's back, drawn 3 m high, is 3 to 5 px there; a
// blow 27 m tall, 30 px).
// They stay where they are drawn: a whale rolls and sounds in one place.
const WCELL = 3000;
function whaleSite(W, i) {
  return cache(W, 'wh', i, () => {
    const r = makeRng(hashInts(W.ws, 921, i));
    const u = r(), wx = (i + 0.15 + 0.7 * r()) * WCELL, d = 650 + 500 * r(), kind = r(), dir = r() < 0.5 ? -1 : 1;
    return u < 0.33 ? { wx, d, kind: kind < 0.4 ? 'minke' : kind < 0.75 ? 'blow' : 'fluke', dir } : null;
  });
}
function* whales(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, WCELL, 200)) {
    const S2 = whaleSite(W, i);
    if (!S2 || !inD(S2.d, dLo, dHi) || !inX(ctx, S2.wx, 120)) continue;
    const x = S2.wx - ctx.x0, z = -S2.d, dir = S2.dir, K = 5, ST2 = ST;
    const dark = [0.08, 0.09, 0.1];
    if (S2.kind === 'fluke') {
      // the tail stock rising out of the water, the two flukes spread across the top, white
      // undersides toward the window, water pouring off them
      const q = quatXTo(-dir * 0.3, 1, 0);
      out(x, SEA + 1.5 * K, z, 0.8 * K, 0.32 * K, 0.3 * K, dark[0], dark[1], dark[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, ST2);
      for (const sg of [-1, 1]) {
        const qf = quatXTo(sg, 0.35, 0);
        out(x + sg * 0.8 * K - dir * 0.45 * K, SEA + 3.0 * K + 0.3 * K, z, 0.8 * K, 0.2 * K, 0.06 * K, dark[0], dark[1], dark[2], 1, qf[0], qf[1], qf[2], qf[3], KIND.OTHER, ST2);
        out(x + sg * 0.75 * K - dir * 0.45 * K, SEA + 3.0 * K + 0.18 * K, z + 0.12 * K, 0.6 * K, 0.1 * K, 0.05 * K, 0.66, 0.66, 0.64, 1, qf[0], qf[1], qf[2], qf[3], KIND.OTHER, ST2);
        for (const [fy, fw, fo] of [[2.6, 0.07, 0.4], [1.5, 0.12, 0.28], [0.5, 0.2, 0.2]]) out(x + sg * (1.2 + 0.05 * fy) * K - dir * 0.45 * K, SEA + fy * K, z + 0.1 * K, fw * K, 0.5 * K, fw * K, 0.76, 0.8, 0.82, fo, 0, 0, 0, 1, KIND.OTHER, V);
      }
      out(x, SEA + 0.1, z, 2.2 * K, 0.05, 0.7 * K, 0.6, 0.68, 0.7, 0.5, 0, 0, 0, 1, KIND.OTHER, ST2);
    } else {
      // the back: a long low arc, the fin two-thirds of the way back (a minke's small and hooked,
      // a bigger whale's lower); a blow off the head for the rolling whale
      const L = (S2.kind === 'minke' ? 4.5 : 7) * K, hgt = (S2.kind === 'minke' ? 0.55 : 0.8) * K;
      for (let k = 0; k < 9; k++) {
        const t = (k + 0.5) / 9 - 0.5, y = SEA + hgt * Math.cos(t * Math.PI) - 0.1 * K;
        const q = quatXTo(1, -dir * hgt * Math.PI / L * Math.sin(t * Math.PI) * 2, 0);
        out(x + dir * t * L, y, z, L / 9 * 0.8, 0.28 * K, 0.4 * K, dark[0], dark[1], dark[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, ST2);
      }
      const fx = x - dir * 0.22 * L, fh = (S2.kind === 'minke' ? 0.55 : 0.4) * K;
      for (let k = 0; k < 3; k++) { const h = (k + 0.5) / 3; out(fx - dir * 0.25 * K * h * h, SEA + hgt * 0.9 + fh * h, z, 0.3 * K * (1 - 0.6 * h), 0.12 * K, 0.06 * K, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, KIND.OTHER, ST2); }
      out(x, SEA + 0.08, z, L * 0.7, 0.05, 0.9 * K, 0.6, 0.68, 0.7, 0.75, 0, 0, 0, 1, KIND.OTHER, ST2);
      if (S2.kind === 'blow') {
        const bx = x + dir * 0.42 * L;
        for (let k = 0; k < 5; k++) {
          const h = (k + 0.5) / 5, w = (0.5 + 1.4 * h) * K;
          out(bx + dir * 0.4 * K * h, SEA + hgt + 5.5 * K * h, z, w, 1.2 * K, w * 0.7, 0.8, 0.8, 0.8, 0.55 - 0.3 * h, 0, 0, 0, 1, KIND.OTHER, V);
        }
      }
    }
    if (out.due()) yield;
  }
}

// Working boats out on the water, one place in a 1.5 km cell of the line (never off a harbour,
// whose own boats are in the bay): a string of lobster-pot buoys, a currach being rowed, or a
// trawler working further out with gulls over her stern. About one in two cells has one.
const BOATCELL = 1500;
function boatCell(W, i) {
  return cache(W, 'bt', i, () => {
    const r = makeRng(hashInts(W.ws, 931, i));
    const u = r(), wx = (i + 0.15 + 0.7 * r()) * BOATCELL, dd = r(), n = 4 + Math.floor(r() * 4), seed = hashInts(W.ws, 932, i);
    const xi = xinfo(W, wx);
    if (xi.harb > 0.2) return null;
    // (pots are set off rock, outside the surf: none off a sand beach, whose breakers run far out)
    if (u < 0.22) return xi.dune > 0.4 ? null : { kind: 'buoy', wx, d: clamp(xi.shore + 45 + 110 * dd + 60 * xi.cliff, 55, 270), n, seed };
    if (u < 0.36) return { kind: 'currach', wx, d: clamp(xi.shore + 50 + 150 * dd + 60 * xi.cliff, 60, 280), seed };
    if (u < 0.56) return { kind: 'trawler', wx, d: 450 + 1000 * dd, seed };
    return null;
  });
}
// A string of pot buoys: orange and white floats a few metres apart out along a line from the
// shore, each with a short marker pole and a scrap of flag. Each float is a chorus group of its
// own along the string (kit.js chorus), so on a beat three or four of them bob up together and the
// next beat it is another few: the floats riding the swell. Three times life size (3 px at 180 m).
function* potBuoys(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, BOATCELL, 40)) {
    const B = boatCell(W, i);
    if (!B || B.kind !== 'buoy') continue;
    const r = makeRng(B.seed), sl = (r() - 0.5) * 0.8;
    for (let k = 0; k < B.n; k++) {
      const wx = B.wx + k * 6.5 + (r() - 0.5) * 2, d = B.d + k * 6.5 * sl + (r() - 0.5) * 3, col = r() < 0.65 ? [0.8, 0.36, 0.08] : [0.78, 0.78, 0.74], pole = r() < 0.4;
      if (!inD(d, dLo, dHi) || !inX(ctx, wx, 2)) continue;
      const x = wx - ctx.x0, z = -d, mv = chorus(k), K = KIND.OTHER;
      // (standing proud of the water's splats, which are a third of a metre thick here)
      out(x, SEA + 0.75, z, 0.55, 0.45, 0.55, col[0], col[1], col[2], 1, 0, 0, 0, 1, K, mv);
      out(x - 0.15, SEA + 0.95, z + 0.15, 0.24, 0.15, 0.18, Math.min(0.8, col[0] + 0.12), Math.min(0.8, col[1] + 0.12), Math.min(0.8, col[2] + 0.1), 1, 0, 0, 0, 1, K, mv);
      if (pole) {
        out(x, SEA + 2.0, z, 0.07, 1.2, 0.07, 0.2, 0.2, 0.2, 1, 0, 0, 0, 1, K, mv);
        out(x + 0.3, SEA + 3.0, z, 0.3, 0.2, 0.04, 0.12, 0.12, 0.12, 1, 0, 0, 0, 1, K, mv);
      }
      out(x, SEA + 0.45, z, 1.0, 0.05, 0.7, 0.62, 0.7, 0.7, 0.6, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
}
// A currach: the long, light, tarred-canvas boat of the west, black and high at the bow, three men
// rowing with long thin oars (each oar a stroke dipped in the water). The boat stands still
// (MOVE.STILL), the rowers are people (MOVE.FLASH). One and a half times life size.
function* currachs(ctx, out0, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, BOATCELL, 40)) {
    const B = boatCell(W, i);
    if (!B || B.kind !== 'currach' || !inD(B.d, dLo, dHi) || !inX(ctx, B.wx, 12)) continue;
    const r = makeRng(B.seed), dir = r() < 0.5 ? -1 : 1, S = 1.5, L = 7.5 * S, x = B.wx - ctx.x0, d = B.d, z = -d;
    const out = tagOut(out0, ST), K = KIND.OTHER, tar = [0.06, 0.06, 0.07];
    // the hull: a long low shape, its gunwale rising to the bow (a row of pieces lifting)
    for (let k = 0; k < 7; k++) {
      const t = (k + 0.5) / 7 - 0.5, rise = 0.25 * S * Math.max(0, t * 2) ** 2;
      out(x + dir * t * L, SEA + 0.28 * S + rise, z, L / 7 * 0.75, 0.24 * S + 0.4 * rise, 0.55 * S * (1 - 0.6 * t * t * 4), tar[0], tar[1], tar[2], 1, 0, 0, 0, 1, K);
    }
    out(x, SEA + 0.53 * S, z, L * 0.42, 0.03 * S, 0.4 * S, 0.24, 0.2, 0.15, 1, 0, 0, 0, 1, K);    // the gunwale's wood
    out(x, SEA + 0.03, z, L * 0.6, 0.03, 0.9 * S, 0.6, 0.68, 0.68, 0.6, 0, 0, 0, 1, KIND.GROUND);
    // the rowers sitting (people: flash on the beat), and their oars out both sides into the water
    for (let k = 0; k < 3; k++) {
      const px = x + dir * (k - 1) * 1.9 * S;
      // (sitting: the figure stands with its hips at the gunwale and its legs down inside the hull,
      // under the water plane)
      yield* person(out0, px, SEA + 0.9 * S - 0.85 * 1.1 * S * 1.75 * 0.5, d, r, { k: 1.1 * S, cloth: [[0.2, 0.22, 0.28], [0.34, 0.3, 0.24], [0.5, 0.48, 0.42]][k] });
      // the oars: from the thole pins out and back, low over the water, the blades just in it
      for (const sg of [-1, 1]) strutM(out, px + dir * 0.3 * S, SEA + 0.62 * S, z + sg * 0.3 * S, px - dir * 1.6 * S, SEA + 0.05, z + sg * 1.6 * S, limb(0.03, d), [0.62, 0.55, 0.42], 2, K, ST);
    }
    if (out.due()) yield;
  }
}
// A trawler working a mile out: a dark hull with a white wheelhouse forward, a gantry and nets
// aft, and a cloud of gulls over her stern following for the scraps (white flecks circling, each
// a bird too small to have wings at this range: people and animals flash, MOVE.FLASH). Life size
// and a half at 450-1450 m: a 20 m boat drawn 30, 24 to 75 px long.
function* trawlers(ctx, out0, W, dLo, dHi, night) {
  for (const { i } of cellsAround(ctx, BOATCELL, 60)) {
    const B = boatCell(W, i);
    if (!B || B.kind !== 'trawler' || !inD(B.d, dLo, dHi) || !inX(ctx, B.wx, 30)) continue;
    const r = makeRng(B.seed), dir = r() < 0.5 ? -1 : 1, x = B.wx - ctx.x0, d = B.d, z = -d;
    const out0s = (X, Y, Z, sx, sy, sz, ...rest) => out0(x + (X - x) * 1.5, SEA + (Y - SEA) * 1.5, z + (Z - z) * 1.5, sx * 1.5, sy * 1.5, sz * 1.5, ...rest);
    // (everything of the boat drawn half as big again about her waterline middle)
    out0s.due = out0.due; out0s.ctx = out0.ctx; out0s.density = out0.density; out0s.detailK = out0.detailK;
    Object.defineProperty(out0s, 'n', { get: () => out0.n });
    const L = 20, out = tagOut(out0s, ST), K = KIND.OTHER, hull = HULLS[Math.floor(r() * HULLS.length)];
    // the hull: dark below a painted band, its sheer rising to a high bow
    for (let k = 0; k < 6; k++) {
      const t = (k + 0.5) / 6 - 0.5, rise = 1.2 * Math.max(0, t * 2) ** 2;
      out(x + dir * t * L, SEA + 1.3 + 0.5 * rise, z, L / 6 * 0.72, 1.0 + 0.5 * rise, 2.2, hull[0], hull[1], hull[2], 1, 0, 0, 0, 1, K);
      out(x + dir * t * L, SEA + 2.3 + rise, z + 1.6, L / 6 * 0.72, 0.16, 0.3, 0.78, 0.78, 0.76, 1, 0, 0, 0, 1, K);   // the white sheer line
      out(x + dir * t * L, SEA + 0.5, z + 0.3, L / 6 * 0.72, 0.45, 2.2, 0.08, 0.08, 0.09, 1, 0, 0, 0, 1, K);
    }
    // the white wheelhouse forward and the mast above it, the gantry aft
    out(x + dir * 0.18 * L, SEA + 4.0, z, 2.2, 1.3, 1.8, 0.74, 0.74, 0.72, 1, 0, 0, 0, 1, K);
    out(x + dir * 0.18 * L, SEA + 4.5, z + 1.7, 1.8, 0.35, 0.1, 0.1, 0.12, 0.15, 1, 0, 0, 0, 1, K);
    strutM(out, x + dir * 0.18 * L, SEA + 5.4, z, x + dir * 0.18 * L, SEA + 10.5, z, limb(0.12, d), [0.3, 0.3, 0.3], 3, K, ST);
    strutM(out, x - dir * 0.42 * L, SEA + 2.2, z, x - dir * 0.4 * L, SEA + 7.5, z, limb(0.1, d), [0.5, 0.36, 0.14], 3, K, ST);
    strutM(out, x - dir * 0.42 * L, SEA + 7.5, z, x - dir * 0.2 * L, SEA + 2.4, z, limb(0.07, d), [0.5, 0.36, 0.14], 3, K, ST);
    out(x - dir * 0.3 * L, SEA + 2.8, z, 2.0, 0.8, 1.6, 0.2, 0.32, 0.3, 1, 0, 0, 0, 1, K);    // the nets heaped
    out(x, SEA + 0.3, z + 1, L * 0.6, 0.05, 2.5, 0.5, 0.58, 0.6, 0.6, 0, 0, 0, 1, KIND.GROUND);
    for (let k = 0; k < 4; k++) out(x - dir * (L * 0.55 + 7 * k), SEA + 0.3, z + 1 + (r() - 0.5) * 2, 5, 0.04, 1 + 0.5 * k, 0.46, 0.54, 0.56, 0.5 - 0.1 * k, 0, 0, 0, 1, KIND.GROUND);
    if (night) for (const [lx, ly, c] of [[0.18, 10.8, [1, 0.95, 0.85]], [0.2, 4.6, [1, 0.9, 0.7]], [-0.45, 2.4, dir > 0 ? [1, 0.2, 0.15] : [0.2, 1, 0.4]]]) out0s(x + dir * lx * L, SEA + ly, z + 0.5, 0.4, 0.4, 0.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.LIGHT);
    // the gulls: fourteen to twenty-eight flecks in a loose cloud astern, low over the wake
    const ng = night ? 0 : 14 + Math.floor(r() * 14);
    for (let k = 0; k < ng; k++) {
      const gx = x - dir * (L * 0.5 + 40 * r() * r()), gy = SEA + 5 + 22 * r() * r(), gz = z + (r() - 0.5) * 20, s = 0.0006 * d;
      const w = r() < 0.75 ? 0.8 : 0.42;
      out0(gx, gy, gz, s * 1.6, s * 0.45, s * 0.5, w, w, w + 0.02, 1, 0, 0, 0, 1, K, F);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Level 1 (all gated on the scale, topology and logic dials, which are 0 at level 0)
// ---------------------------------------------------------------------------------------------
// Scale: sea stacks of impossible height, needles of rock hundreds of metres tall standing out of
// the sea, ledges white with birds all the way up, a tuft of turf on top.
function* giantStacks(ctx, out, W, dLo, dHi, amount) {
  for (const { i, wx0 } of cellsAround(ctx, 900, 200)) {
    const r = makeRng(hashInts(W.ws, 801, i));
    if (r() > 0.55 * amount) continue;
    const wx = wx0 + 900 * r(), xi = xinfo(W, wx);
    const R = 12 + 18 * r();
    const P = { wx, d: Math.max(xi.shore + 120, 260 + 900 * r()), a: R * (0.8 + 0.4 * r()), b: R, H: 140 + 200 * r(), dome: 0, taper: 0.18 + 0.12 * r(), tilt: 0, lump: 0.7, rock: ROCKS[Math.floor(r() * ROCKS.length)],
      birds: 1, grass: 0.5, surf: 1, salt: (hashInts(W.ws, 802, i) % 9000) + 1, g: i & 1 };
    if (P.wx + P.a * 1.3 < ctx.x0 || P.wx - P.a * 1.3 > ctx.x0 + ctx.length || P.d + P.b < dLo || P.d - P.b > dHi) continue;
    yield* crag(ctx, out, placeCrag(ctx, P), 7000 * out.density, KIND.SURREAL);
  }
}
// Logic: in some stretches a lighthouse stands every seventy metres along the shore, each on its
// own rock, their lamps chasing one another down the line.
function* lighthouseRow(ctx, out, W, dLo, dHi, amount, night) {
  for (const { i, wx0 } of cellsAround(ctx, 2600, 600)) {
    const r = makeRng(hashInts(W.ws, 811, i));
    if (r() > 0.6 * amount) continue;
    const a = wx0 + 2600 * r(), len = 300 + 300 * r();
    for (let wx = Math.ceil(a / 70) * 70; wx < a + len; wx += 70) {
      if (!inX(ctx, wx, 12)) continue;
      const xi = xAt(W, wx), d = Math.max(xi.shore + 30, 70);
      if (!inD(d, dLo, dHi) || xi.harb > 0.5) continue;
      const lr = makeRng(hashInts(W.ws, 812, wx));
      facetRock(out, wx - ctx.x0, SEA - 0.5, d, 5, 2.4, 4.5, { color: C.gneiss, rng: lr, n: 90, kind: KIND.SURREAL });
      out(wx - ctx.x0, SEA + 0.3, -(d - 4), 5, 0.3, 0.8, C.foam[0], C.foam[1], C.foam[2], 1, 0, 0, 0, 1, KIND.OTHER, grove(Math.floor(wx / 70) & 3));
      yield* lighthouse(ctx, out, wx - ctx.x0, SEA + 1.7, d, lr, { TH: 14 + 3 * lr(), band: (Math.floor(wx / 70) & 1) ? [0.62, 0.14, 0.1] : null, seed: hashInts(W.ws, 813, wx), keepers: false }, night);
    }
  }
}
// Topology: an island floating clear of the sea, turf on top and a root of gneiss below, the sea
// pouring off its rim in falls that never reach the water before they turn to spray.
function* floatingIsles(ctx, out, W, dLo, dHi, amount) {
  for (const { i, wx0 } of cellsAround(ctx, 1900, 250)) {
    const r = makeRng(hashInts(W.ws, 821, i));
    if (r() > 0.6 * amount) continue;
    const wx = wx0 + 1900 * r(), x = wx - ctx.x0;
    if (x < -120 || x > ctx.length + 120) continue;
    const xi = xinfo(W, wx);
    const d = Math.max(xi.shore + 150, 300 + 600 * r());
    if (!inD(d, dLo - 60, dHi + 60)) continue;
    const R = 26 + 26 * r(), y = SEA + 55 + 50 * r();
    const ir = makeRng(hashInts(W.ws, 822, i));
    yield* floatingIsland(ctx, out, x, y, d, R, { n: Math.round(2600 * Math.sqrt(out.density)), top: C.turf, earth: [0.3, 0.26, 0.22], chalk: C.gneiss, rng: ir, trees: 0 });
    // the falls: strands of white from the rim, thinning and fraying as they fall
    const nf = 2 + Math.floor(r() * 3);
    for (let f = 0; f < nf; f++) {
      const a = Math.PI / 2 + (r() - 0.5) * 1.6, fx = x + Math.cos(a) * R * 0.95, fd = d - Math.sin(a) * R * 0.75;
      const drop = y - SEA, segs = 10;
      for (let k = 0; k < segs; k++) {
        const t = (k + 0.5) / segs, w = 1.2 + 3 * t;
        out(fx + (r() - 0.5) * t * 2, y - 1 - t * drop * 0.85, -fd, w, drop * 0.85 / segs * 0.75, 0.6, 0.8, 0.8, 0.8, 0.85 - 0.5 * t, 0, 0, 0, 1, KIND.SURREAL, k < 3 ? 0 : V);
      }
      // the spray where it fails to land, and the sea answering under it
      out(fx, SEA + 4, -fd, 8, 4, 4, 0.8, 0.8, 0.8, 0.25, 0, 0, 0, 1, KIND.SURREAL, V);
      out(fx, SEA + 0.1, -fd, 9, 0.12, 5, C.foam[0], C.foam[1], C.foam[2], 0.9, 0, 0, 0, 1, KIND.OTHER, grove(f & 3));
    }
    if (out.due()) yield;
  }
}
// The far islands' own lights by night: each carries a lighthouse on its point, a light that
// flares on every other beat (MOVE.CHASE), with a soft halo.
function* farLights(ctx, out, W) {
  for (const { i } of cellsAround(ctx, 9000, 4000)) {
    const P = island(W, i, true);
    if (!P) continue;
    const r = makeRng(hashInts(W.ws, 831, i));
    const side = r() < 0.5 ? -1 : 1;
    const wx = P.wx + side * P.a * (0.75 + 0.15 * r()), x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    const d = P.d - P.b * 0.3, y = SEA + P.H + 10;
    out(x, y, -d, 6, 6, 6, 1, 0.95, 0.8, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE);
    out(x, y, -(d - 20), 30, 22, 10, 1, 0.92, 0.7, 0.16, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE);
  }
}

// ---------------------------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------------------------
function* trackside(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { zMargin: 1.4, detailK: 1.2 });
  const X = xTable(W, ctx.x0, ctx.length, 1);
  out.limit = ctx.count * 0.45;
  yield* poles(ctx, out);
  yield* lineEdge(ctx, out, W, X);
  yield* flowers(ctx, out, W, X, 5, 30, 900);
  yield* foreshore(ctx, out, W, X, 6, 30);
  yield* life(ctx, out, W, X, 8, 30);
  yield* turfThings(ctx, out, W, X, 7, 30);
  yield* shrubs(ctx, out, W, X, 8, 30);
  yield* harbour(ctx, out, W, X, 6, 30, lightsOn(ctx));
  yield* birds(ctx, out, W, X, 6, 30);
  yield* crofts(ctx, out, W, X, 8, 30, lightsOn(ctx));
  yield* breakers(ctx, out, W, X, 6, 30);
  yield* shoreLine(ctx, out, W, X, 6, 30);
  out.limit = Infinity;
  const n0 = out.left();
  yield* fillStrip(ctx, out, Math.round(n0 * 0.07), 2.5, 4.2, (wx, d, rng) => jitter(C.ballast, rng, 0.25), W.H);
  yield* fillSurf(ctx, out, W, X, { dNear: 4.2, power: 1.1, cover: 4.2 });
}

function* near(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { detailK: 1.1 });
  const X = xTable(W, ctx.x0, ctx.length, 1);
  const lo = ctx.zNear, hi = ctx.zFar, night = lightsOn(ctx);
  out.limit = ctx.count * 0.62;
  // level 1 first, so the band's prop budget never squeezes it out
  const dz = ctx.dials || {};
  if ((dz.logic || 0) > 0) yield* lighthouseRow(ctx, out, W, lo, hi, dz.logic, night);
  if ((dz.topology || 0) > 0) yield* floatingIsles(ctx, out, W, lo, hi, dz.topology);
  if ((dz.scale || 0) > 0) yield* giantStacks(ctx, out, W, lo, hi, dz.scale);
  yield* harbour(ctx, out, W, X, lo, hi, night);
  // the sea's life early: a few hundred splats, and the crags after them can fill the allowance
  yield* seals(ctx, out, W, lo, hi);
  yield* dolphins(ctx, out, W, lo, hi);
  yield* sharks(ctx, out, W, lo, hi);
  yield* potBuoys(ctx, out, W, lo, hi);
  yield* currachs(ctx, out, W, lo, hi);
  yield* lighthouses(ctx, out, W, lo, hi, night, 2600);
  yield* crofts(ctx, out, W, X, lo, hi, night);
  yield* life(ctx, out, W, X, lo, hi);
  yield* turfThings(ctx, out, W, X, lo, hi);
  yield* shrubs(ctx, out, W, X, lo, hi);
  yield* crags(ctx, out, W, lo, hi, 2600);
  yield* foreshore(ctx, out, W, X, lo, hi);
  yield* marram(ctx, out, W, X, lo, hi);
  yield* wrackLine(ctx, out, W, X, lo, hi);
  yield* flowers(ctx, out, W, X, lo, hi, 600);
  yield* birds(ctx, out, W, X, lo, hi);
  yield* dives(ctx, out, W, X, lo, hi);
  yield* breakers(ctx, out, W, X, lo, hi);
  yield* shoreLine(ctx, out, W, X, lo, hi);
  out.limit = ctx.count * 0.97;
  // the swell's crests after the props' limit, so a chunk full of rock still has its moving sea
  yield* swellCrests(ctx, out, W, X, lo, hi);
  yield* fillSurf(ctx, out, W, X, { power: 1.5, cover: 3.2, caps: 0.02 });
}

function* mid(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { detailK: 1.4, zMargin: 140 });
  const X = xTable(W, ctx.x0, ctx.length, 4);
  const lo = ctx.zNear, hi = ctx.zFar;
  out.limit = ctx.count * 0.5;
  const dz = ctx.dials || {};
  if ((dz.topology || 0) > 0) yield* floatingIsles(ctx, out, W, lo, hi, dz.topology);
  if ((dz.scale || 0) > 0) yield* giantStacks(ctx, out, W, lo, hi, dz.scale);
  // the whales and dolphins before the crags: an island near by can take the whole allowance
  yield* dolphins(ctx, out, W, lo, hi);
  yield* whales(ctx, out, W, lo, hi);
  yield* trawlers(ctx, out, W, lo, hi, lightsOn(ctx));
  yield* lighthouses(ctx, out, W, lo, hi, lightsOn(ctx), 2600);
  yield* crags(ctx, out, W, lo, hi, 2600);
  yield* dives(ctx, out, W, X, lo, hi);
  yield* breakers(ctx, out, W, X, lo, hi);
  out.limit = Infinity;
  yield* swellCrests(ctx, out, W, X, lo, hi);
  yield* glitter(ctx, out, W, lo, hi, 260);
  yield* fillSurf(ctx, out, W, X, { power: 1.25, cover: 3, maxR: 0.05, caps: 0.04 });
}

function* far(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { zMargin: 600 });
  const X = xTable(W, ctx.x0, ctx.length, 16);
  out.limit = ctx.count * 0.35;
  if (lightsOn(ctx)) yield* farLights(ctx, out, W);
  yield* farIslands(ctx, out, W, 3000);
  out.limit = Infinity;
  yield* swellCrests(ctx, out, W, X, ctx.zNear, ctx.zFar);
  yield* glitter(ctx, out, W, ctx.zNear, 10000, 220);
  yield* fillSurf(ctx, out, W, X, { power: 1.05, cover: 2.8, minR: 0.0012, maxR: 0.03 });
}

export const atlanticBiome = {
  name: 'atlantic',
  palette: PAL,
  terrain: TERRAIN,
  hazeDist: 14000,
  slots: { dawn: 0.26, day: 0.4, dusk: 0.24, night: 0.1 },
  shares: { trackside: 0.14, near: 0.42, mid: 0.27, far: 0.17 },
  beatKinds: [KIND.LIGHT],
  horizon: 0.18,
  sky: { overcast: 0.4 },
  generators: { trackside, near, mid, far },
  seaAt: (wx, terrain) => seaAt(world({ terrain }), wx),
  // where a show should stand here: this scenery's own ground (events.js)
  ground: (wx, d, terrain) => world({ terrain }).H(wx, d),
};

// For the shows (events.js): the open sea at world x, as distances out from the line. near: past
// the shore, its breakers and any headland or stack off it there; far: short of any near island;
// level: the water's height. null where there is no open water to speak of. Pure; draws nothing.
function seaAt(W, wx) {
  const x = xinfo(W, wx, {});
  let near = x.shore + lerp(50, 170, x.dune), far = 14000;
  for (let i = Math.floor(wx / HCELL) - 1; i <= Math.floor(wx / HCELL) + 1; i++) {
    const P = headland(W, i);
    if (!P) continue;
    if (Math.abs(wx - P.wx) < P.a * 1.3 + 30) near = Math.max(near, P.d + P.b * 1.2 + 40);
    for (const s of P.stacks) if (Math.abs(wx - s.wx) < s.a * 1.5 + 30) near = Math.max(near, s.d + s.b + 40);
  }
  for (let i = Math.floor(wx / ICELL) - 1; i <= Math.floor(wx / ICELL) + 1; i++) {
    const P = island(W, i, false);
    if (P && Math.abs(wx - P.wx) < P.a * 1.3 + 40) far = Math.min(far, P.d - P.b * 1.2 - 40);
  }
  return far > near + 60 ? { near, far, level: SEA } : null;
}

// ---------------------------------------------------------------------------------------------
// For scripts that inspect the layout
// ---------------------------------------------------------------------------------------------
function at(seedStr) {
  const terrain = makeTerrain(hashString(String(seedStr)), TERRAIN);
  return world({ terrain });
}
function sections(seedStr, x0, x1) {
  const W = at(seedStr), res = [];
  for (let i = Math.floor(x0 / SEC); i <= Math.floor(x1 / SEC); i++) res.push({ i, from: Math.round(secEnd(W, i)), type: ['strand', 'rocky', 'cliff', 'harbour', 'croft'][secType(W, i)] });
  return res;
}
function sites(seedStr, x0, x1) {
  const W = at(seedStr), res = { lighthouses: [], harbours: [] };
  for (let i = Math.floor(x0 / LHCELL); i <= Math.floor(x1 / LHCELL); i++) { const L = lighthouseSite(W, i); if (L) res.lighthouses.push({ wx: Math.round(L.tx), d: Math.round(L.td) }); }
  for (let i = Math.floor(x0 / SEC); i <= Math.floor(x1 / SEC); i++) { const h = harbourSite(W, i); if (h) res.harbours.push({ wx: Math.round(h.wx), shore: Math.round(h.shore), houses: h.houses.length }); }
  // level 1 (at the dreamlike level's dials): where the lighthouse rows and the floating islands are
  res.rows = []; res.isles = []; res.stacks = [];
  for (let i = Math.floor(x0 / KCELL); i <= Math.floor(x1 / KCELL); i++) { const k = skerry(W, i); if (k && k.stack) res.stacks.push({ wx: Math.round(k.wx), d: Math.round(k.d), H: Math.round(k.H) }); }
  for (let i = Math.floor(x0 / 2600); i <= Math.floor(x1 / 2600); i++) { const r = makeRng(hashInts(W.ws, 811, i)); if (r() <= 0.6 * 0.3) res.rows.push(Math.round(i * 2600 + 2600 * r())); }
  for (let i = Math.floor(x0 / 1900); i <= Math.floor(x1 / 1900); i++) { const r = makeRng(hashInts(W.ws, 821, i)); if (r() <= 0.6 * 0.6) res.isles.push(Math.round(i * 1900 + 1900 * r())); }
  return res;
}
export const _debug = { world, at, sections, sites, xinfo, heightAt, secAt, secType, secEnd, harbourSite, croftCell, lighthouseSite, skerry, headland, island, sealColony, marineCell, whaleSite, boatCell, BOATCELL, TYPES: ['strand', 'rocky', 'cliff', 'harbour', 'croft'] };
